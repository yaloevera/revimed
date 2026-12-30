# RéviMed

Site de révision pour les études de médecine : QCM, questions ouvertes (corrigées par Claude ou par soi-même) et fiches de révision, rangés par **année › matière › chapitre**. Tout est généré **uniquement à partir de tes cours**.

100 % statique : pas de serveur, pas d'étape de build, chemins relatifs, aucune dépendance externe obligatoire (les polices Google ont un repli système).

## Lancer le site

| Où | Comment |
|---|---|
| En ligne | GitHub Pages (voir plus bas) |
| Sur ton ordinateur | `serve.bat` (Windows, double-clic) ou `./serve.sh` (Mac/Linux), puis http://localhost:8000 |
| Dans Claude | publier le dossier comme artifact : la correction et la génération passent par ton compte Claude, sans clé |

Un double-clic sur `index.html` (adresse `file://`) **ne marche pas** : le navigateur bloque la lecture des fichiers `data/*.json`. Le site l'explique à l'écran.

## Appli sur téléphone (hors connexion)

Sur l'adresse GitHub Pages (https), le site s'installe comme une appli :
- **Android / Chrome** : bandeau « Installer l'appli » en haut de la page (ou menu ⋮ › Installer l'application).
- **iPhone / Safari** : bouton Partager › « Sur l'écran d'accueil » (le site l'explique dans un bandeau).

Après une première visite avec du réseau, le site et **tous les chapitres** de `data/index.json` sont enregistrés sur l'appareil : QCM, questions ouvertes (auto-correction), fiches et progression marchent sans connexion. La correction par Claude et l'import de cours demandent le réseau.
Mises à jour : en ligne, le site va toujours chercher la dernière version (le cache ne sert qu'en secours), donc un `git push` suffit. Augmente `VERSION` dans `sw.js` seulement si tu ajoutes un fichier JS ou CSS (et ajoute-le à la liste `SHELL`).
Ne marche pas en `file://` ni dans un artifact Claude (le site reste utilisable, sans mode hors connexion).

## Structure

```
index.html
manifest.webmanifest nom, couleurs et icônes de l'appli installable
sw.js                service worker : site et cours disponibles hors connexion
icons/               icônes de l'appli (192, 512, maskable, Apple)
js/pwa.js            enregistrement du service worker, bouton « Installer l'appli », bandeau hors connexion
css/style.css        mise en page, fiches dans le site, import, bibliothèque
css/themes.css       les 11 thèmes de la boutique
js/schema.js         schéma des données + vérifications (partagé avec tools/validate.js)
js/data.js           chargement des chapitres (data/) + contenu perso (IndexedDB) + export/import
js/store.js          progression (localStorage « apflash.v2 »), migration depuis « apflash.v1 »
js/app.js            bibliothèque, séries QCM/ouvertes, boutique, mode Fiche
js/fiche.js          rendu des fiches, code couleur, export HTML/PDF, édition
js/zip.js            lecteur zip minimal (les .pptx sont des zip)
js/import.js         lecture .pptx / PDF / .txt / .md / texte collé
js/gen.js            consignes envoyées à Claude, lecture stricte du JSON, vérification des extraits, fusion
js/importer.js       écran « Importer des cours »
js/ai.js             accès à Claude (artifact ou clé API) : correction et génération
js/themes.js         thèmes (décors, gadgets, radio lofi)
vendor/pdfjs/        pdf.js 6.2.108 (Apache-2.0), copié localement, pas de CDN
data/index.json      index : années > matières > chapitres (+ compteurs)
data/<année>/<matière>/<chapitre>.json   un fichier par chapitre
data/legacy-v1.json  ancien ordre des cartes → id (migration, ne pas modifier)
tools/validate.js    vérification des données (Node, sans dépendance)
```

## Format des données (schéma 1)

### `data/index.json`
```json
{ "schema": 1, "app": "revimed",
  "years": [ { "id": "a2", "name": "2e année",
    "subjects": [ { "id": "anat", "name": "Anatomie",
      "chapters": [ { "id": "reins", "title": "Reins", "file": "a2/anat/reins.json", "v": 2,
                      "source": "Cours « Rétropéritoine / Reins »", "counts": { "qcm": 98, "cm": 4, "open": 21, "fiche": 2 } } ] } ] } ] }
```
Une année peut avoir des dossiers d'examen, affichés en premier : `"folders": [ { "id": "ex_hyg", "name": "Hygiène : examen", "note": "", "cut": "Test 2 · ", "chapters": ["hygr_air"] } ]`. Un chapitre peut être dans plusieurs dossiers, `cut` retire ce début des titres, `"done": true` range le dossier dans « Examens déjà passés », et les chapitres sans dossier vont dans « Autres cours ».

`counts`, `v` et `title` sont recopiés depuis le chapitre par `node tools/validate.js --fix`.

### Domaines (page d'accueil)
L'accueil propose un bouton par domaine, listés dans `domains` de `index.json` :
```json
"domains": [ { "id": "med", "name": "Médecine", "ic": "🩺" },
             { "id": "info", "name": "Informatique", "ic": "💻" },
             { "id": "eco", "name": "Économie", "ic": "📈" } ]
```
Chaque année porte son domaine (`"domain": "med"`, valeur par défaut si absent). Un domaine sans chapitre s'affiche « Bientôt ».
Pour ajouter de l'informatique ou de l'économie : une année avec `"domain": "info"` (ou `"eco"`), un id d'année unique (ex. `info-a1`),
et des fichiers rangés dans `data/info/…` ou `data/eco/…`. Les cours importés dans le site vont dans le domaine ouvert à ce moment-là.

### Un chapitre
```json
{ "schema": 1, "id": "reins", "v": 2, "title": "Reins", "h1": "…", "lead": "…", "source": "…",
  "sections": ["1. Fonctions", "2. Configuration externe"],
  "axes": ["Définition", "Description", "Rapports", "Chiffres"],
  "docs": [ { "id": "reins-c1", "name": "Reins (parties 1 à 3)", "file": "reins.pptx", "kind": "pptx", "sec": null,
              "slides": [ { "n": 1, "title": "…", "text": "…", "notes": "…", "images": 0 } ] } ],
  "cards": [ … ],
  "fiches": { "long": { … }, "short": { … } } }
```
- `id` du chapitre : minuscules, chiffres, `_` (**pas de tiret**). Unique dans tout le site.
- `v` : version du contenu. L'augmenter efface les étoiles **de ce chapitre seulement** (à faire si tu changes le sens de cartes existantes ; inutile pour en ajouter).
- `sections` : parties du chapitre (anciennes « catégories »). `axes` : types de question.
- `docs` : texte des cours. `sec` = partie concernée (`null` = tout le chapitre). C'est la **seule source** donnée à Claude pour corriger, et le texte dans lequel les extraits sont vérifiés.

### Une carte
```json
{ "id": "reins-q001", "type": "qcm", "c": 1, "t": 1,
  "q": "Question", "o": ["bonne réponse", "faux", "faux", "faux"], "h": "indice", "e": "explication",
  "tags": [], "source": { "doc": "reins-c1", "slide": 3, "quote": "extrait mot pour mot du cours" } }
```
- `id` = `<id du chapitre>-<suite>`, **jamais réutilisé ni renuméroté** : la progression y est attachée.
- `type` : `qcm` (4 options, la **bonne en premier**, le site mélange) ou `open` (`a` = points attendus, pas de `o`/`e`).
- QCM à **complément multiple** (format des grile) : ajoute `"n"` = nombre de bonnes réponses (2 ou plus), avec 4 ou 5 options dont les `n` bonnes **en premier**, et au moins une fausse. Sans `n`, c'est un complément simple (4 options, une juste). Exemple : `{ "id": "pv-m002", "type": "qcm", "n": 3, "o": ["juste", "juste", "juste", "faux", "faux"], … }`. Dans une série, on coche puis on valide ; les étoiles demandent un sans-faute, et la note partielle (propositions bien jugées) s'affiche après chaque carte et dans le bilan. L'indice retire une seule mauvaise réponse. Un filtre « Format des QCM » apparaît dès qu'un chapitre en contient.
- `c` : numéro de partie (1 = première de `sections`) ; `t` : numéro d'axe (1 = premier de `axes`).
- `source.quote` : facultatif pour les cartes écrites à la main, **obligatoire** pour le contenu généré ; s'il est présent, il doit exister dans le cours (comparaison sans accents, casse ni ponctuation ; chiffres, décimales et ≤ ≥ < > conservés).

### Une fiche
```json
{ "format": "long", "title": "…", "date": "2026-11-29",
  "blocks": [ { "k": "h2", "t": "1. Généralités", "sec": 1 },
              { "k": "def", "t": "**Hile** : dépression du bord médial…", "items": ["puce"], "src": { "doc": "reins-c1", "slide": 4, "quote": "…" } },
              { "k": "table", "cap": "Titre", "head": ["A", "B"], "rows": [["…", "…"]], "cat": "val" },
              { "k": "list", "t": "Titre", "items": ["…"], "cat": "piege" },
              { "k": "mnemo", "t": "…", "hc": true },
              { "k": "conflict", "t": "Cours A : … / Cours B : …", "refs": [ { "doc": "…", "slide": 2, "quote": "…" } ] } ] }
```
Types d'encadré et code couleur (identique partout, avec une étiquette texte et une bordure différente pour rester lisible en noir et blanc) :
`def` définition (bleu) · `val` valeur chiffrée (violet) · `meca` mécanisme (vert) · `clin` clinique (rouge) · `piege` piège / à ne pas confondre (orange) · `mnemo` mnémotechnique (rose, `hc: true` = « hors cours ») · `note` à retenir (gris) · `conflict` contradiction entre cours (jaune).
`image` : `{ "k": "image", "img": "oeil1", "t": "légende", "wide": true }` ; l'image est dans `images` à la racine du chapitre (`{ "oeil1": "data:image/jpeg;base64,…" }`), donc disponible hors connexion et dans l'export.
`sec` sur un `h2` relie la partie de fiche aux cartes de la même partie (lien « Revoir ce point dans la fiche »). Mise en forme autorisée dans les textes : `**gras**` uniquement.

## Ajouter un cours à la main

1. Crée `data/<année>/<matière>/<chapitre>.json` en partant d'un fichier existant (copie `data/a2/anat/reins.json`, vide `cards` et `fiches`).
2. Colle le texte du cours dans `docs[0].slides[…].text` (une entrée par diapo si tu veux des références de diapo).
3. Écris les cartes (ids `<chapitre>-q001`, `-q002`… ; `-o001`… pour les ouvertes).
4. Ajoute le chapitre dans `data/index.json` (année et matière existantes ou nouvelles).
5. `node tools/validate.js --fix` : compte les cartes, met l'index à jour, signale les erreurs (code de sortie 1 s'il y en a).

Plus simple : importe le cours dans le site (bouton « Importer des cours »), relis, enregistre, puis Boutique › Sauvegarde › « Mes cours » › **Exporter**. Le fichier exporté contient, pour chaque chapitre, son chemin conseillé (`meta.file`) : copie l'objet `chapter` dans ce fichier du dépôt, ajoute l'entrée dans `index.json`, lance `node tools/validate.js --fix`.

## Import et génération

- Entrées : `.pptx` (texte, titres, tableaux, notes de l'orateur, ordre des diapos), PDF, `.txt`, `.md`, texte collé ; 10 fichiers max par import. `.ppt` : message demandant un enregistrement en `.pptx` ou PDF.
- Diapos surtout faites d'images : listées avec leur numéro. Pour chacune : lecture visuelle par Claude (mode clé API ou copier-coller), saisie du texte, ou « Ignorer » (choix explicite).
- Trois modes Claude : artifact (compte Claude, sans clé), clé API personnelle (gardée dans le navigateur, jamais dans le dépôt), copier-coller (le site affiche la consigne, tu recolles la réponse).
- Chaque cours est traité séparément (cartes, fiche longue, fiche courte), puis les fiches sont fusionnées (doublons retirés, contradictions signalées dans un encadré « ⇄ COURS », jamais tranchées). Une étape en échec se relance seule. L'import est gardé dans IndexedDB : on peut fermer la page et reprendre.
- Le JSON reçu est lu strictement ; chaque carte et chaque bloc doit citer un extrait du cours que le site retrouve dans le texte importé. Sinon : signalé en rouge et décoché à la relecture.
- Modèles réglables dans Boutique › Correction par IA (correction : `claude-haiku-5-5` ; génération : `claude-sonnet-5-5` par défaut, champ `genModel`).

## Données personnelles et sauvegardes

- Progression : `localStorage` (`apflash.v2`). L'ancienne sauvegarde `apflash.v1` est convertie au premier lancement et **laissée intacte**.
- Cours créés ou modifiés dans le site : IndexedDB (base `revimed`). Un chapitre du dépôt modifié ici devient une « surcharge » locale (étiquette « modifié ») ; l'original du dépôt ne change pas.
- La progression est liée à l'adresse du site : **avant de passer à GitHub Pages**, Boutique › Sauvegarde › Progression › Exporter, puis Importer sur la nouvelle adresse.

## Mise en ligne sur GitHub Pages

1. Crée un dépôt (public, ou privé avec un compte qui permet Pages) et pousse tout le dossier à la racine.
2. Settings › Pages › Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. Adresse : `https://<ton-compte>.github.io/<dépôt>/`. Chemins relatifs : rien à configurer.
4. Ne mets **jamais** de clé API dans le dépôt : chacun colle la sienne dans la boutique, elle reste dans son navigateur.
5. Après chaque ajout de cours : `node tools/validate.js --fix`, commit, push.

## Vérifier

```
node tools/validate.js           # données
for f in js/*.js tools/*.js; do node --check "$f"; done
```
