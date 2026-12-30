/* Schéma des données (version 1) — partagé entre le site (window.SCHEMA) et tools/validate.js (Node).
   Un chapitre : { schema:1, id, v, title, h1?, lead?, source, sections[], axes[], axT?, docs[], cards[], fiches{long,short} }
   Une carte   : { id, type:"qcm"|"open", c, t, q, o?[4|5], n?, h, e?, a?[], tags[], source{doc, slide, quote}, fiche? }
                 n = nombre de bonnes réponses d'un QCM (1 par défaut = complément simple ; 2 ou plus = complément multiple),
                 les n bonnes réponses sont toujours placées EN PREMIER dans o.
   Une fiche   : { format:"long"|"short", title, date?, blocks:[{ id, k, ... }] }  (détail dans le README) */
(function (root) {
  "use strict";
  const VERSION = 1;
  const KINDS = ["h2", "h3", "def", "val", "meca", "clin", "piege", "mnemo", "note", "list", "table", "conflict", "image"];
  const CATS = {
    def:    { n: "Définition", ic: "≡" },
    val:    { n: "Valeur chiffrée", ic: "#" },
    meca:   { n: "Mécanisme", ic: "⚙" },
    clin:   { n: "Clinique", ic: "✚" },
    piege:  { n: "Piège / à ne pas confondre", ic: "⚠" },
    mnemo:  { n: "Mnémotechnique", ic: "✎" },
    note:   { n: "À retenir", ic: "›" },
    conflict: { n: "Contradiction entre cours", ic: "⇄" }
  };
  const ID_CHAP = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;          // pas de tiret : il sépare chapitre et carte
  const ID_CARD = /^[a-z0-9_]+-[a-z0-9_]+$/;
  const ID_DOC = /^[a-z0-9_]+-[a-z0-9_.]+$/;
  const BANNED = /\b(toutes les (réponses|propositions)|aucune des (réponses|propositions)|toutes les réponses ci-dessus|tout ce qui précède)\b/i;

  /* Texte à plat pour comparer : sans accents, casse ni ponctuation ; garde ≤ ≥ < > % + et les décimales */
  function flat(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/>=/g, "≥").replace(/<=/g, "≤")
      .replace(/(\d)\s*[.,]\s*(\d)/g, "$1§$2").replace(/[^a-z0-9≥≤<>%+§α-ωµ]+/g, " ").replace(/§/g, ".").trim();
  }
  const str = (x) => typeof x === "string" && x.trim().length > 0;
  const docText = (doc, slide) => (doc && Array.isArray(doc.slides) ? doc.slides : [])
    .filter((s) => slide == null || s.n === slide)
    .map((s) => [s.title, s.text, s.notes].filter(Boolean).join("\n")).join("\n\n");
  /* Texte de cours d'une section (docs de la section + docs communs), utilisé pour la correction IA */
  function coursOf(ch, sec) {
    const ds = (ch.docs || []).filter((d) => d.sec === sec || d.sec == null || d.sec === undefined)
      .sort((a, b) => (a.sec == null) - (b.sec == null));
    return ds.map((d) => docText(d)).join("\n\n");
  }
  /* L'extrait existe-t-il dans le document (et la diapo si précisée) ? */
  function quoteFound(ch, src) {
    if (!src || !str(src.quote)) return false;
    const d = (ch.docs || []).find((x) => x.id === src.doc); if (!d) return false;
    const q = flat(src.quote); if (q.length < 6) return false;
    if (flat(docText(d, src.slide == null ? null : src.slide)).includes(q)) return true;
    return src.slide != null && flat(docText(d)).includes(q) ? "autre-diapo" : false;
  }
  /* Nombre de bonnes réponses d'un QCM (1 = complément simple) */
  const goods = (card) => (card && card.n !== undefined ? card.n : 1);
  const isMulti = (card) => !!card && card.type === "qcm" && goods(card) > 1;
  /* Indice involontaire : la bonne réponse nettement plus longue que les distracteurs */
  function lengthBias(card) {
    if (isMulti(card) || !Array.isArray(card.o) || card.o.length !== 4) return false;
    const l = card.o.map((x) => String(x).length), mx = Math.max(l[1], l[2], l[3]);
    return l[0] > mx * 1.3 && l[0] - mx >= 8;
  }
  const normQ = (s) => flat(s).replace(/ /g, "");

  function checkCard(c, ch, E, W, ctx) {
    const at = `carte ${c && c.id ? c.id : "?"}`;
    if (!c || typeof c !== "object") return E.push("carte invalide");
    if (!ID_CARD.test(c.id || "")) E.push(`${at} : id invalide (attendu « ${ch.id}-xxx »)`);
    else if (!c.id.startsWith(ch.id + "-")) E.push(`${at} : l'id doit commencer par « ${ch.id}- »`);
    if (ctx.ids.has(c.id)) E.push(`${at} : id en double`); ctx.ids.add(c.id);
    if (c.type !== "qcm" && c.type !== "open") E.push(`${at} : type doit valoir "qcm" ou "open"`);
    if (!Number.isInteger(c.c) || c.c < 1 || c.c > (ch.sections || []).length) E.push(`${at} : c hors des sections (1 à ${(ch.sections || []).length})`);
    if (!Number.isInteger(c.t) || c.t < 1 || c.t > (ch.axes || []).length) E.push(`${at} : t hors des axes (1 à ${(ch.axes || []).length})`);
    if (!str(c.q)) E.push(`${at} : question vide`);
    if (!str(c.h)) E.push(`${at} : indice (h) vide`);
    if (c.type === "qcm") {
      const n = goods(c);
      if (!Number.isInteger(n) || n < 1) E.push(`${at} : n (nombre de bonnes réponses) doit être un entier ≥ 1`);
      else if (n === 1 && (!Array.isArray(c.o) || c.o.length !== 4 || !c.o.every(str))) E.push(`${at} : il faut exactement 4 options non vides`);
      else if (n > 1 && (!Array.isArray(c.o) || (c.o.length !== 4 && c.o.length !== 5) || !c.o.every(str))) E.push(`${at} : complément multiple : il faut 4 ou 5 options non vides`);
      else if (n >= c.o.length) E.push(`${at} : n doit laisser au moins une mauvaise réponse (n < ${c.o.length})`);
      else {
        if (new Set(c.o.map((x) => x.trim().toLowerCase())).size !== c.o.length) E.push(`${at} : options en double`);
        if (c.o.some((x) => BANNED.test(x))) E.push(`${at} : option du type « toutes / aucune des réponses »`);
        if (lengthBias(c)) W.push(`${at} : bonne réponse nettement plus longue que les distracteurs`);
        const h = flat(c.h);
        if (c.o.slice(0, n).some((g) => { g = flat(g); return g.length >= 6 && h.includes(g); })) W.push(`${at} : l'indice contient une bonne réponse`);
      }
      if (!str(c.e)) E.push(`${at} : explication (e) vide`);
      if (/\bne\b[^.?!]*\bpas\b[^.?!]*\bne\b[^.?!]*\bpas\b/i.test(c.q)) W.push(`${at} : double négation probable`);
    }
    if (c.type === "open" && c.n !== undefined) E.push(`${at} : n est réservé aux QCM`);
    if (c.type === "open" && (!Array.isArray(c.a) || !c.a.length || !c.a.every(str))) E.push(`${at} : points attendus (a) manquants`);
    if (c.tags !== undefined && (!Array.isArray(c.tags) || !c.tags.every((x) => typeof x === "string"))) E.push(`${at} : tags doit être une liste de textes`);
    const s = c.source;
    if (!s || typeof s !== "object") E.push(`${at} : source manquante`);
    else {
      if (!(ch.docs || []).some((d) => d.id === s.doc)) E.push(`${at} : source.doc « ${s.doc} » introuvable`);
      if (str(s.quote)) { const f = quoteFound(ch, s); if (!f) E.push(`${at} : extrait introuvable dans le cours`); else if (f === "autre-diapo") W.push(`${at} : extrait trouvé, mais pas sur la diapo indiquée`); }
      else if (ctx.strict) E.push(`${at} : extrait justificatif (source.quote) obligatoire`);
    }
    const k = c.type + normQ(c.q); if (ctx.qs.has(k)) W.push(`${at} : question en double de ${ctx.qs.get(k)}`); else ctx.qs.set(k, c.id);
  }

  function checkFiche(f, ch, E, W, name) {
    if (f == null) return;
    const at = `fiche ${name}`;
    if (typeof f !== "object" || !Array.isArray(f.blocks)) return E.push(`${at} : blocks manquant`);
    if (f.format !== "long" && f.format !== "short") E.push(`${at} : format doit valoir "long" ou "short"`);
    const ids = new Set();
    f.blocks.forEach((b, i) => {
      const bt = `${at}, bloc ${i + 1}`;
      if (!b || !KINDS.includes(b.k)) return E.push(`${bt} : type « ${b && b.k} » inconnu`);
      if (b.id !== undefined) { if (ids.has(b.id)) E.push(`${bt} : id en double`); ids.add(b.id); }
      if (b.k === "list") { if (!Array.isArray(b.items) || !b.items.every(str)) E.push(`${bt} : items doit être une liste de textes`); if (b.cat && !CATS[b.cat]) E.push(`${bt} : cat inconnue`); }
      else if (b.k === "table") {
        if (!Array.isArray(b.head) || !b.head.every((x) => typeof x === "string")) E.push(`${bt} : head invalide`);
        if (!Array.isArray(b.rows) || !b.rows.every((r) => Array.isArray(r) && r.every((x) => typeof x === "string"))) E.push(`${bt} : rows invalide`);
        else if (Array.isArray(b.head) && b.rows.some((r) => r.length !== b.head.length)) E.push(`${bt} : lignes de longueurs différentes de l'en-tête`);
      } else if (b.k === "image") {
        const im = ch.images && ch.images[b.img];
        if (!str(b.img) || !str(im)) E.push(`${bt} : image « ${b.img} » absente de ch.images`);
        else if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(im)) E.push(`${bt} : image « ${b.img} » : format non accepté`);
        if (!str(b.t)) E.push(`${bt} : légende (t) obligatoire`);
      } else if (!str(b.t) && !(Array.isArray(b.items) && b.items.length)) E.push(`${bt} : texte vide`);
      if (b.sec !== undefined && b.sec !== null && (!Number.isInteger(b.sec) || b.sec < 1 || b.sec > (ch.sections || []).length)) E.push(`${bt} : sec hors des sections`);
      if (b.src && str(b.src.quote)) { const ok = quoteFound(ch, b.src); if (!ok) E.push(`${bt} : extrait introuvable dans le cours`); }
      if (b.refs !== undefined) {
        if (!Array.isArray(b.refs)) E.push(`${bt} : refs doit être une liste`);
        else b.refs.forEach((r, j) => { if (!r || !quoteFound(ch, r)) E.push(`${bt} : référence ${j + 1} introuvable dans le cours`); });
      }
      if (b.k === "mnemo" && !b.hc && !(b.src && str(b.src.quote))) W.push(`${bt} : mnémotechnique sans source ni mention « hors cours »`);
    });
  }

  /* Vérifie un chapitre. strict = contenu généré : chaque carte doit porter un extrait vérifié. */
  function checkChapter(ch, opt) {
    opt = opt || {};
    const E = [], W = [];
    if (!ch || typeof ch !== "object") return { errors: ["chapitre illisible"], warnings: [] };
    if (ch.schema !== VERSION) E.push(`schema doit valoir ${VERSION}`);
    if (!ID_CHAP.test(ch.id || "")) E.push(`id de chapitre invalide « ${ch.id} » (minuscules, chiffres, _ ; pas de tiret)`);
    if (!Number.isInteger(ch.v) || ch.v < 1) E.push("v (version) doit être un entier ≥ 1");
    if (!str(ch.title)) E.push("title vide");
    if (!Array.isArray(ch.sections) || !ch.sections.length || !ch.sections.every(str)) E.push("sections : liste de textes non vide attendue");
    if (!Array.isArray(ch.axes) || !ch.axes.length || !ch.axes.every(str)) E.push("axes : liste de textes non vide attendue");
    if (!Array.isArray(ch.docs)) E.push("docs : liste attendue");
    else {
      const ds = new Set();
      ch.docs.forEach((d) => {
        if (!d || !ID_DOC.test(d.id || "")) E.push(`doc « ${d && d.id} » : id invalide`);
        else if (ds.has(d.id)) E.push(`doc ${d.id} en double`); else ds.add(d.id);
        if (!d || !Array.isArray(d.slides)) E.push(`doc ${d && d.id} : slides manquant`);
        if (d && d.sec != null && (!Number.isInteger(d.sec) || d.sec < 1 || d.sec > (ch.sections || []).length)) E.push(`doc ${d.id} : sec hors des sections`);
      });
      if (Array.isArray(ch.sections)) ch.sections.forEach((n, i) => { if (!coursOf(ch, i + 1).trim()) W.push(`section ${i + 1} « ${n} » sans cours associé`); });
    }
    const ctx = { ids: opt.ids || new Set(), qs: new Map(), strict: !!opt.strict };
    if (!Array.isArray(ch.cards)) E.push("cards : liste attendue"); else ch.cards.forEach((c) => checkCard(c, ch, E, W, ctx));
    if (ch.fiches && typeof ch.fiches === "object") { checkFiche(ch.fiches.long, ch, E, W, "longue"); checkFiche(ch.fiches.short, ch, E, W, "courte"); }
    else if (ch.fiches !== undefined) E.push("fiches doit être un objet { long, short }");
    return { errors: E, warnings: W };
  }
  const counts = (ch) => ({ qcm: ch.cards.filter((c) => c.type === "qcm").length, open: ch.cards.filter((c) => c.type === "open").length,
    cm: ch.cards.filter(isMulti).length,
    fiche: (ch.fiches && ch.fiches.long ? 1 : 0) + (ch.fiches && ch.fiches.short ? 1 : 0) });

  const api = { VERSION, KINDS, CATS, ID_CHAP, goods, isMulti, flat, docText, coursOf, quoteFound, lengthBias, checkChapter, checkCard, checkFiche, counts, normQ };
  if (typeof module === "object" && module.exports) module.exports = api; else root.SCHEMA = api;
})(typeof window !== "undefined" ? window : globalThis);
