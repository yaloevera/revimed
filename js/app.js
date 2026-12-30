/* RéviMed — logique du jeu (aucune dépendance). Thèmes : themes.js · sauvegarde : store.js · données : data.js + schema.js */
(() => {
  "use strict";

  /* ---------- Données : chapitres chargés à la demande (data.js), cartes indexées par id ---------- */
  const CH = {};                                             // id → chapitre complet déjà chargé
  const CARD = new Map();                                    // id → carte
  const BY = {};                                             // chapitre → { qcm:[ids], open:[ids] }
  const tag = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: false, configurable: true, writable: true });
  function register(ch) {
    if (BY[ch.id]) BY[ch.id].qcm.concat(BY[ch.id].open).forEach((id) => CARD.delete(id));
    CH[ch.id] = ch; BY[ch.id] = { qcm: [], open: [] };
    ch.cards.forEach((c) => { if (!c || !c.id || CARD.has(c.id) || !BY[ch.id][c.type]) return; tag(c, "chap", ch.id); CARD.set(c.id, c); BY[ch.id][c.type].push(c.id); });
    if (PROG.syncVersion(ch.id, ch.v)) S = PROG.S;
    let gone = false; Object.keys(S.err).forEach((id) => { if (id.startsWith(ch.id + "-") && !CARD.has(id)) { delete S.err[id]; gone = true; } });   // cartes disparues du chapitre
    if (gone) PROG.save();
  }
  async function ensure(id) { if (CH[id] && DATA.cached(id) === CH[id]) return CH[id]; const ch = await DATA.load(id); register(ch); return ch; }
  const chOf = (c) => CH[c.chap];
  const secName = (c) => { const ch = chOf(c); return (ch && ch.sections[c.c - 1]) || "—"; };
  const axeName = (c) => { const ch = chOf(c); return (ch && ch.axes[c.t - 1]) || "—"; };
  const coursFor = (c) => { const ch = chOf(c); return ch ? SCHEMA.coursOf(ch, c.c) : ""; };
  const SERIE = 10;                       // cartes par série
  const GAIN = { open: 14, first: 10, streakStep: 2, streakMax: 5, hint: 6, retry: 4, bonus: 20 };
  const PREVIEW_S = 20;                   // durée d'un aperçu de thème, en secondes
  const ITEMS = [
    { id: "h1", k: "hints", ic: "💡", n: "1 indice", d: "Un coup de pouce + 2 mauvaises réponses retirées.", q: 1, p: 25 },
    { id: "h3", k: "hints", ic: "💡", n: "Pack de 3 indices", d: "Trois indices pour le prix de 2,4.", q: 3, p: 60 },
    { id: "b1", k: "shields", ic: "🛡️", n: "Bouclier de série", d: "Une erreur ne casse pas ta série 🔥 (à partir de 2). La carte ratée revient quand même au rattrapage.", q: 1, p: 40 },
    { id: "x2", k: "boost", ic: "✨", n: "Doubleur d'RéviCoins", d: "RéviCoins ×2 pendant ta prochaine série. Rentable seulement si tu réponds bien.", q: 1, p: 120 }
  ];
  const STOCK = { hints: ["indice", "indices"], shields: ["bouclier", "boucliers"], boost: ["doubleur", "doubleurs"] };
  const theme = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

  /* ---------- Sauvegarde : voir store.js (ids stables, migration v1, version par chapitre) ---------- */
  let S = PROG.S;
  const save = () => { PROG.S = S; S = PROG.S; PROG.save(); };
  if (!THEMES.some((t) => t.id === S.skin)) S.skin = "clinique";
  if (S.mode !== "open" && S.mode !== "fiche") S.mode = "qcm";
  const R = () => CH[S.chap];
  const fixSel = () => { if (S.cat > R().sections.length) S.cat = 0; S.cats = (S.cats || []).filter((k) => k <= R().sections.length); if (S.axe > R().axes.length) S.axe = 0; };

  /* ---------- Outils ---------- */
  const $ = (s) => document.querySelector(s);
  const app = $("#app"), root = document.documentElement, fx = $("#fx");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /* cat = 0 : toutes les sections ; axe = null : pas de filtre d'axe (bandeau, totaux) */
  const fit = (c, cat, axe) => (!cat || c.c === cat) && (!axe || c.t === axe);
  const list = (type, cat, axe, chap = S.chap) => BY[chap][type].filter((id) => fit(CARD.get(id), cat, axe));
  /* Format des QCM : 0 = tous, 1 = complément simple, 2 = complément multiple */
  const fmtOk = (id) => !S.qf || (SCHEMA.isMulti(CARD.get(id)) ? S.qf === 2 : S.qf === 1);
  const hasMulti = (chap = S.chap) => !!BY[chap] && BY[chap].qcm.some((id) => SCHEMA.isMulti(CARD.get(id)));
  const pool = (cat) => (S.mode === "open" ? list("open", cat, S.axe) : list("qcm", cat, S.axe).filter((id) => !hasMulti() || fmtOk(id)));
  /* parties choisies (plusieurs possibles ; aucune = tout le chapitre) */
  const poolSel = () => (S.cats && S.cats.length ? [...new Set(S.cats.flatMap((k) => pool(k)))] : pool(0));
  const goodTxt = (c) => c.o.slice(0, SCHEMA.goods(c)).join(" · ");
  const starsOf = (list) => list.reduce((n, i) => n + (S.best[i] || 0), 0);
  const coinHTML = '<span class="coin" aria-hidden="true"></span>';

  /* ---------- Effets partagés avec les thèmes ---------- */
  let toastT = 0;
  function say(t, ms = 2600) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("on"), ms); }
  function burstAt(n, sym, el) {
    const r = el ? el.getBoundingClientRect() : null;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span"), a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 170;
      p.className = "p"; p.textContent = sym;
      if (r) { p.style.left = r.left + r.width / 2 + "px"; p.style.top = r.top + r.height / 2 + "px"; }
      p.style.setProperty("--dx", Math.cos(a) * d + "px"); p.style.setProperty("--dy", Math.sin(a) * d + "px"); p.style.setProperty("--r", (Math.random() * 240 - 120) + "deg");
      fx.appendChild(p); setTimeout(() => p.remove(), 1000);
    }
  }
  function floatAt(sym, x, y) {
    const p = document.createElement("span"); p.className = "fl"; p.textContent = sym;
    p.style.left = x + "px"; p.style.top = y + "px"; p.style.setProperty("--dx", (Math.random() * 90 - 45) + "px");
    fx.appendChild(p); setTimeout(() => p.remove(), 1850);
  }
  /* Rappel du thème Médecin : un fait du chapitre en cours (question → bonne réponse) */
  const rappel = () => { const l = BY[S.chap] ? BY[S.chap].qcm : []; if (!l.length) return ""; const c = CARD.get(l[Math.floor(Math.random() * l.length)]); return `${c.q} → ${goodTxt(c)}`; };
  const ctx = { root, say, burstAt, floatAt, rappel,
    burst: (n, sym) => burstAt(n, sym),
    float: (sym, el) => { const r = el.getBoundingClientRect(); floatAt(sym, r.left + r.width * (.25 + Math.random() * .5), r.top + r.height * .3); } };

  /* ---------- Application d'un thème ---------- */
  let live = null, previewT = 0, previewId = null;
  const skinId = () => previewId || S.skin;
  function skinFont(gf) {
    let lk = $("#skinFont");
    if (!lk) { lk = document.createElement("link"); lk.id = "skinFont"; lk.rel = "stylesheet"; document.head.appendChild(lk); }
    const href = "https://fonts.googleapis.com/css2?" + gf + "&display=swap";
    if (lk.getAttribute("href") !== href) lk.setAttribute("href", href);
  }
  /* Page d'accueil : aucun thème (ni décor ni objet), seulement les couleurs et polices du thème Cozy lofi.
     Le thème choisi reste chargé en arrière-plan (la radio lofi continue) et revient dès qu'on quitte l'accueil. */
  function homeSkin(on) {
    if (on) { root.dataset.skin = "home"; skinFont(theme("cozy").gf); }
    else if (root.dataset.skin === "home") { const t = theme(skinId()); root.dataset.skin = t.id; skinFont(t.gf); }
  }
  function applySkin() {
    if (live && live.off) live.off(ctx);
    const t = theme(skinId()); live = t;
    root.dataset.skin = t.id;
    skinFont(t.gf);
    const decor = $("#decor"), old = $("#gadget"), gadget = old.cloneNode(false); // nouveau bouton = anciens écouteurs retirés
    decor.className = ""; decor.innerHTML = `<div class="extra">${t.extra || ""}</div><div class="illu">${t.illu}</div>`;
    gadget.className = t.hang ? "hang" : ""; gadget.removeAttribute("style");
    gadget.innerHTML = t.gadget; gadget.setAttribute("aria-label", t.label); gadget.removeAttribute("title");
    old.replaceWith(gadget);
    t.init({ gadget, illu: decor.querySelector(".illu"), extra: decor.querySelector(".extra") }, ctx);
    if (typeof lofiBtn === "function") try { lofiBtn(); } catch (e) { /* boutique lofi pas encore prête au premier affichage */ }
    if (G && t.on) t.on("streak", { streak: G.streak });
    if (VIEW === "home") homeSkin(true);
  }
  /* Mode sombre : automatique (réglage du téléphone ou de l'ordinateur), ou forcé dans la boutique */
  const darkMQ = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  function applyDark() {
    const on = S.dark === "on" || (S.dark !== "off" && !!darkMQ && darkMQ.matches);
    root.dataset.dark = on ? "1" : "0";
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", on ? "#0f1a1f" : "#0e7c86");
  }
  if (darkMQ) { const f = () => applyDark(); if (darkMQ.addEventListener) darkMQ.addEventListener("change", f); else if (darkMQ.addListener) darkMQ.addListener(f); }
  applyDark();
  const emit = (evt, d) => { if (live && live.on) live.on(evt, d || {}); };
  function preview(id) {
    if (VIEW === "home") library();   // l'aperçu d'un thème ne se voit pas sur l'accueil
    clearTimeout(previewT); previewId = id; applySkin();
    say(`Aperçu du thème « ${theme(id).n} » pendant ${PREVIEW_S} secondes.`, 5000);
    previewT = setTimeout(() => { previewId = null; applySkin(); say("Fin de l'aperçu."); }, PREVIEW_S * 1000);
  }
  function stopPreview() { if (previewId) { clearTimeout(previewT); previewId = null; } }

  function hud(bumpId) {
    $("#starCount").textContent = VIEW !== "chap" ? DATA.ids().reduce((n, id) => n + PROG.starsOfChap(id), 0)
      : BY[S.chap] ? starsOf(list("qcm", 0, 0).concat(list("open", 0, 0))) : 0;   // bibliothèque : tout ; chapitre : tout le chapitre, sans filtre d'axe
    $("#starCount").parentElement.title = VIEW !== "chap" ? "Étoiles gagnées (tous les cours)" : "Étoiles gagnées dans ce chapitre";
    $("#hintCount").textContent = S.hints;
    $("#coinCount").textContent = S.coins;
    $("#shopCoins").textContent = S.coins; $("#lofiCoins").textContent = S.coins;
    if (bumpId) { const el = $(bumpId); el.classList.remove("bump"); void el.offsetWidth; el.classList.add("bump"); }
  }
  const celebrate = (n) => burstAt(n, theme(skinId()).burst || "★");

  /* ---------- Accueil ---------- */
  let G = null; // série en cours

  let VIEW = "lib";
  function home() {
    micStop();
    VIEW = "chap"; homeSkin(false);
    if (IMPORTER.active) IMPORTER.close();
    if (G && G.ctl) G.ctl.abort();
    G = null; emit("streak", { streak: 0 });
    const mode = S.mode, open = mode === "open", fiche = mode === "fiche";
    const modeBtn = (m, t, d) => `<button type="button" class="mode${mode === m ? " on" : ""}" data-mode="${m}" aria-pressed="${mode === m}"><b>${t}</b><span>${d}</span></button>`;
    app.innerHTML = `
      <section class="panel${fiche ? " fiche-panel" : ""}">
        <div class="no-print">
        <nav class="crumbs" aria-label="Fil d'Ariane"><button type="button" class="link" data-lib="1">← Bibliothèque</button>${(() => { const e = DATA.entry(S.chap); return e ? ` <span>${esc(e.yearName)} › ${esc(e.subjectName)}</span>` : ""; })()}</nav>
        <div class="chap-head"><h1>${esc(R().h1 || R().title)}</h1><button type="button" class="buy own" id="impOpen">＋ Importer des cours</button></div>
        <p class="lead">${esc(R().lead || "Questions tirées uniquement de tes cours.")}${fiche ? "" : " Chaque bonne réponse rapporte des étoiles et des RéviCoins à dépenser dans la boutique."}</p>
        <div class="modes three" role="group" aria-label="Mode de révision">
          ${modeBtn("qcm", "QCM", hasMulti() ? "Complément simple ou multiple" : "4 réponses, une seule est juste")}
          ${modeBtn("open", "Réponse ouverte", AI.active() ? "Tu écris, Claude corrige" : "Tu écris, puis tu te corriges")}
          ${modeBtn("fiche", "Fiche", "Longue ou courte, à imprimer")}
        </div>
        </div>
        ${fiche ? ficheHTML() : playHTML(open)}
      </section>`;
    hud();
    if (fiche && FE.focus != null) { const el = app.querySelector(`.fiche [data-i="${FE.focus}"]`); FE.focus = null; if (el) { el.classList.add("hit"); setTimeout(() => el.scrollIntoView({ block: "center" }), 30); } }
  }

  /* ---------- Page d'accueil : choix du domaine (Médecine, puis Informatique, Économie…) ---------- */
  const dom = () => DATA.domains.find((d) => d.id === S.dom) || DATA.domains[0];
  function welcome() {
    micStop();
    VIEW = "home"; homeSkin(true);
    if (IMPORTER.active) IMPORTER.close();
    if (G && G.ctl) G.ctl.abort();
    G = null; emit("streak", { streak: 0 });
    const info = (d) => { const ids = DATA.ids().filter((id) => (DATA.entry(id).domain || "med") === d.id), got = ids.reduce((n, id) => n + PROG.starsOfChap(id), 0), mx = ids.reduce((n, id) => n + maxStars(DATA.entry(id)), 0); return { n: ids.length, got, mx }; };
    const ds = DATA.domains.map((d) => Object.assign({ d }, info(d))), main = ds.find((x) => x.d.id === "med") || ds[0];
    const card = ({ d, n, got, mx }, big) => n
      ? `<button type="button" class="dom${big ? " dom-main" : ""}" data-dom="${esc(d.id)}"><span class="dom-ic" aria-hidden="true">${esc(d.ic || "📚")}</span><b>${esc(d.name)}</b><span class="dom-s">${n} chapitre${n > 1 ? "s" : ""} · ★ ${got}/${mx}</span>${big ? `<span class="meter"><i style="width:${pct(got, mx)}%"></i></span>` : ""}</button>`
      : `<div class="dom dom-soon" aria-disabled="true"><span class="dom-ic" aria-hidden="true">${esc(d.ic || "📚")}</span><b>${esc(d.name)}</b><span class="dom-s">Bientôt</span></div>`;
    app.innerHTML = `<section class="panel welcome">
      <p class="w-kick">Bienvenue sur</p><h1 class="w-title">RéviMed</h1>
      <p class="lead">Que veux-tu réviser aujourd'hui ?</p>
      ${card(main, true)}
      <div class="dom-more">${ds.filter((x) => x !== main).map((x) => card(x)).join("")}</div></section>`;
    hud();
  }

  /* ---------- Bibliothèque : années > matières > chapitres, recherche, progression ---------- */
  const LIB = { q: "", all: null, loading: false, t: 0, pick: false, sel: new Set(), mode: "qcm" };
  const maxStars = (c) => ((c.counts && c.counts.qcm) || 0) * 3 + ((c.counts && c.counts.open) || 0) * 3;
  const pct = (a, b) => (b ? Math.min(100, a / b * 100) : 0).toFixed(1);
  function library() {
    micStop();
    VIEW = "lib"; homeSkin(false);
    if (IMPORTER.active) IMPORTER.close();
    if (G && G.ctl) G.ctl.abort();
    G = null; emit("streak", { streak: 0 });
    const last = DATA.entry(S.chap), dm = dom();
    app.innerHTML = `<section class="panel lib">
      <nav class="crumbs" aria-label="Fil d'Ariane"><button type="button" class="link" data-welcome="1">← Accueil</button></nav>
      <div class="chap-head"><h1>${esc(dm.ic || "")} ${esc(dm.name)}</h1><button type="button" class="buy own" id="impOpen">＋ Importer des cours</button></div>
      ${last && (last.domain || "med") === S.dom ? `<p class="lead">Reprendre : <button type="button" class="link" data-chap="${esc(last.id)}">${esc(last.subjectName)} › ${esc(last.title)}</button></p>` : ""}
      ${toolsBarHTML()}
      <div class="search"><label class="sr" for="libQ">Rechercher</label><input id="libQ" type="search" class="inp" placeholder="Rechercher un chapitre, une notion, une question…" value="${esc(LIB.q)}" autocomplete="off"></div>
      <div id="libRes" aria-live="polite"></div>
      <div id="libTree">${treeHTML()}</div></section>`;
    hud();
    if (LIB.q) runSearch();
  }
  /* ---------- Carnet d'erreurs, révision mélangée, cartes signalées ---------- */
  const chapOfId = (id) => String(id).split("-")[0];
  const inDom = (id) => { const e = DATA.entry(chapOfId(id)); return !!e && (e.domain || "med") === S.dom; };
  const errIds = () => Object.keys(S.err).filter(inDom);
  const flagIds = () => Object.keys(S.flags).filter((id) => DATA.has(chapOfId(id)));
  function toolsBarHTML() {
    const ne = errIds().length, nf = flagIds().length;
    const sel = [...LIB.sel].filter((id) => DATA.has(id)), k = (c, m) => (c.counts && c.counts[m]) || 0;
    const n = sel.reduce((s, id) => s + k(DATA.entry(id), LIB.mode === "open" ? "open" : "qcm"), 0);
    return `<div class="lib-tools">
        <button type="button" class="ltool" id="carnet">📕 Carnet d'erreurs <b>${ne}</b></button>
        <button type="button" class="ltool${LIB.pick ? " on" : ""}" data-libsel="1" aria-pressed="${LIB.pick}">🔀 ${LIB.pick ? "Terminer la sélection" : "Révision mélangée"}</button>
        ${nf ? `<button type="button" class="ltool" id="flags">🚩 Cartes signalées <b>${nf}</b></button>` : ""}
      </div>
      ${LIB.pick ? `<div class="mix-bar" role="region" aria-label="Révision mélangée">
        <p>Coche les chapitres à mélanger ci-dessous (${sel.length} choisi${sel.length > 1 ? "s" : ""}).</p>
        <div class="axes" role="group" aria-label="Type de questions">${[["qcm", "QCM"], ["open", "Questions ouvertes"]].map(([m, t]) => `<button type="button" class="axe${LIB.mode === m ? " on" : ""}" data-mixmode="${m}" aria-pressed="${LIB.mode === m}">${t}</button>`).join("")}</div>
        <button type="button" class="btn wide" id="mixGo"${n ? "" : " disabled"}>${n ? `Lancer une série de ${Math.min(SERIE, n)} cartes mélangées (${n} disponibles)` : "Choisis au moins un chapitre"}</button></div>` : ""}`;
  }
  async function loadAll(ids) {
    for (const id of new Set(ids)) { if (!DATA.has(id)) continue; try { await ensure(id); } catch (e) { say("Chapitre impossible à charger : " + (e.message || e), 4000); } }
  }
  async function mixStart() {
    const chaps = [...LIB.sel].filter((id) => DATA.has(id)), mode = LIB.mode; if (!chaps.length) return;
    await loadAll(chaps);
    const ids = chaps.flatMap((id) => (BY[id] ? BY[id][mode] : []));
    const titles = chaps.map((id) => DATA.entry(id).title).join(", ");
    run(ids, mode, { label: "Retour à la bibliothèque", back: library, again: () => { LIB.sel = new Set(chaps); LIB.mode = mode; mixStart(); } });
    if (G) say(`Série mélangée : ${titles}.`, 3500);
  }
  async function carnet() {
    VIEW = "lib"; homeSkin(false);
    if (G && G.ctl) G.ctl.abort(); G = null;
    await loadAll(errIds().map(chapOfId));
    const ids = errIds().filter((id) => CARD.has(id)), q = ids.filter((id) => cardOf(id).type === "qcm"), o = ids.filter((id) => cardOf(id).type === "open");
    const per = {}; ids.forEach((id) => { const c = chapOfId(id); per[c] = (per[c] || 0) + 1; });
    app.innerHTML = `<section class="panel lib">
      <nav class="crumbs" aria-label="Fil d'Ariane"><button type="button" class="link" data-lib="1">← Bibliothèque</button></nav>
      <h1>📕 Carnet d'erreurs</h1>
      <p class="lead">Les cartes que tu as ratées, tous chapitres confondus. Une carte sort du carnet quand tu la réussis du premier coup.</p>
      ${ids.length ? `<div class="stats"><div class="stat"><b>${q.length}</b><span>QCM ratés</span></div><div class="stat"><b>${o.length}</b><span>questions ouvertes ratées</span></div></div>
        <div class="acts" style="display:grid;gap:8px">
          <button type="button" class="btn wide" data-cmode="qcm"${q.length ? "" : " disabled"}>Revoir mes QCM ratés</button>
          <button type="button" class="btn ghost wide" data-cmode="open"${o.length ? "" : " disabled"}>Revoir mes questions ouvertes ratées</button></div>
        <h2 class="h">Par chapitre</h2><ul class="rules">${Object.entries(per).map(([c, n]) => `<li>${esc(DATA.entry(c).subjectName)} › ${esc(DATA.entry(c).title)} : <b>${n}</b></li>`).join("")}</ul>`
      : `<p class="lead"><b>Ton carnet est vide.</b> Les cartes ratées s'y ajouteront toutes seules.</p>`}</section>`;
    hud();
  }
  function carnetRun(mode) {
    const ids = errIds().filter((id) => CARD.has(id) && cardOf(id).type === mode);
    run(ids, mode, { label: "Retour au carnet", back: carnet, again: () => carnetRun(mode) });
  }
  async function flagsView() {
    VIEW = "lib"; homeSkin(false);
    if (G && G.ctl) G.ctl.abort(); G = null;
    await loadAll(flagIds().map(chapOfId));
    const ids = flagIds();
    app.innerHTML = `<section class="panel lib">
      <nav class="crumbs" aria-label="Fil d'Ariane"><button type="button" class="link" data-lib="1">← Bibliothèque</button></nav>
      <h1>🚩 Cartes signalées</h1>
      <p class="lead">Copie la liste et envoie-la à Claude : il vérifiera chaque carte avec ton cours.</p>
      ${ids.length ? `<div class="acts2" style="margin:12px 0"><button type="button" class="buy own" id="flagsCopy">Copier la liste</button><button type="button" class="try" id="flagsClear">Tout effacer</button></div>
        <ul class="hits">${ids.map((id) => { const c = CARD.get(id), e = DATA.entry(chapOfId(id)), f = S.flags[id];
          return `<li><div class="hit-b"><span class="mut">${esc(e.title)} · ${esc(id)} · ${esc(f.d)}</span><b>${esc(c ? c.q : "(carte introuvable)")}</b>${f.n ? `<span>🚩 ${esc(f.n)}</span>` : ""}<button type="button" class="link" data-unflag="${esc(id)}" style="justify-self:start">Retirer</button></div></li>`; }).join("")}</ul>`
      : `<p class="lead">Aucune carte signalée.</p>`}</section>`;
    hud();
  }
  function flagsCopy() {
    const txt = "Cartes signalées sur RéviMed :\n\n" + flagIds().map((id) => { const c = CARD.get(id), f = S.flags[id];
      return `- ${id} (${DATA.entry(chapOfId(id)).title})\n  Question : ${c ? c.q : "?"}\n  Réponse du site : ${c ? (c.o ? goodTxt(c) : (c.a || []).join(" ; ")) : "?"}\n  Remarque : ${f.n || "(aucune)"}`; }).join("\n\n");
    const ok = () => say("Liste copiée : colle-la dans ta discussion avec Claude.");
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, () => download("cartes-signalees.txt", txt, "text/plain"));
    else download("cartes-signalees.txt", txt, "text/plain");
  }

  const chapBtn = (c, cut) => { const st = PROG.starsOfChap(c.id), mc = maxStars(c), k = c.counts || {};
              const picked = LIB.pick && LIB.sel.has(c.id);
              return `<button type="button" class="cat chap${picked ? " on" : ""}" data-chap="${esc(c.id)}"${LIB.pick ? ` aria-pressed="${picked}"` : ""}><span class="n">${LIB.pick ? `<span class="tick" aria-hidden="true">${picked ? "☑" : "☐"}</span> ` : ""}${esc(cut && c.title.startsWith(cut) ? c.title.slice(cut.length) : c.title)}${c.user ? ' <span class="tagu">perso</span>' : c.override ? ' <span class="tagu">modifié</span>' : ""}</span>
                <span class="s">${k.qcm || 0} QCM${k.cm ? ` (dont ${k.cm} multiples)` : ""} · ${k.open || 0} ouvertes · ${k.fiche ? k.fiche + " fiche" + (k.fiche > 1 ? "s" : "") : "pas de fiche"} · ★ ${st}/${mc}</span>
                <span class="meter"><i style="width:${pct(st, mc)}%"></i></span></button>`; };
  const sumStars = (chs) => ({ g: chs.reduce((n, c) => n + PROG.starsOfChap(c.id), 0), m: chs.reduce((n, c) => n + maxStars(c), 0) });
  const subjHTML = ({ sb, chapters }) => { const { g, m } = sumStars(chapters);
    return `<div class="subj"><div class="subj-h"><h2>${esc(sb.name)}</h2><span class="mut">★ ${g}/${m}</span></div>
      <span class="meter" role="img" aria-label="Progression ${esc(sb.name)} : ${Math.round(pct(g, m))} %"><i style="width:${pct(g, m)}%"></i></span>
      <div class="chaps">${chapters.map((c) => chapBtn(c)).join("")}</div></div>`; };
  /* Dossiers d'examen (index.json, years[].folders) : un chapitre peut être dans plusieurs dossiers ; le reste va dans « Autres cours » */
  function foldersHTML(y, subjects) {
    const fs = y.folders || [];
    if (!fs.length) return subjects.map(subjHTML).join("");
    const all = new Map(subjects.flatMap((x) => x.chapters).map((c) => [c.id, c])), used = new Set(fs.flatMap((f) => f.chapters));
    const box = (id, name, note, chs, body) => { const { g, m } = sumStars(chs), op = LIB.q || (LIB.open && LIB.open.has(id));
      return `<details class="folder" data-folder="${esc(id)}"${op ? " open" : ""}><summary><span class="f-ic" aria-hidden="true"></span><span class="f-n"><b>${esc(name)}</b>${note ? `<span class="mut">${esc(note)}</span>` : ""}</span><span class="mut f-k">${chs.length} chapitre${chs.length > 1 ? "s" : ""} · ★ ${g}/${m}</span></summary>${body}</details>`; };
    const part = (done) => fs.filter((f) => !!f.done === done).map((f) => { const chs = f.chapters.map((id) => all.get(id)).filter(Boolean);
      return chs.length ? box(f.id, f.name, f.note, chs, `<div class="chaps">${chs.map((c) => chapBtn(c, f.cut)).join("")}</div>`) : ""; }).join("");
    const ex = part(false), past = part(true);
    const rest = subjects.map((x) => ({ sb: x.sb, chapters: x.chapters.filter((c) => !used.has(c.id)) })).filter((x) => x.chapters.length);
    return `${ex ? `<h2 class="f-t">Examens à venir</h2>${ex}` : ""}${past ? `<h2 class="f-t">Examens déjà passés</h2>${past}` : ""}${rest.length ? `<h2 class="f-t">Autres cours</h2>${box("autres", rest.map((x) => x.sb.name).join(", "), "", rest.flatMap((x) => x.chapters), rest.map(subjHTML).join(""))}` : ""}`;
  }
  document.addEventListener("toggle", (e) => { const d = e.target; if (!d.dataset || !d.dataset.folder || LIB.q) return;
    LIB.open = LIB.open || new Set(); if (d.open) LIB.open.add(d.dataset.folder); else LIB.open.delete(d.dataset.folder); }, true);
  function treeHTML() {
    const q = SCHEMA.flat(LIB.q);
    const match = (y, sb, c) => !q || SCHEMA.flat([y.name, sb.name, c.title, c.source].join(" ")).includes(q);
    const years = DATA.years(S.dom).map((y) => ({ y, subjects: y.subjects.map((sb) => ({ sb, chapters: sb.chapters.filter((c) => match(y, sb, c)) })).filter((x) => x.chapters.length) })).filter((x) => x.subjects.length);
    if (!years.length) return `<p class="lead">${LIB.q ? "Aucun chapitre ne correspond." : "Aucun cours pour l'instant : importe tes premiers cours."}</p>`;
    return years.map(({ y, subjects }) => {
      const ys = subjects.flatMap((x) => x.chapters), got = ys.reduce((n, c) => n + PROG.starsOfChap(c.id), 0), mx = ys.reduce((n, c) => n + maxStars(c), 0);
      return `<details class="year" open><summary><b>${esc(y.name)}</b> <span class="mut">★ ${got}/${mx}</span></summary>
        ${foldersHTML(y, subjects)}</details>`;
    }).join("");
  }
  /* Recherche plein texte (questions, réponses, fiches) : charge tous les chapitres une fois */
  async function runSearch() {
    const res = $("#libRes"); if (!res) return;
    const q = SCHEMA.flat(LIB.q);
    if (q.length < 3) { res.innerHTML = ""; return; }
    if (!LIB.all) {
      if (LIB.loading) return; LIB.loading = true; res.innerHTML = `<p class="mut">Recherche dans tous les cours…</p>`;
      const out = {}; await Promise.all(DATA.ids().map((id) => DATA.load(id).then((ch) => { out[id] = ch; }, () => {}))); LIB.all = out; LIB.loading = false;
      if (VIEW !== "lib") return;
    }
    const hits = [];
    for (const [id, ch] of Object.entries(LIB.all)) {
      const e = DATA.entry(id); if (!e || (e.domain || "med") !== S.dom) continue;
      ch.cards.forEach((c) => { const txt = [c.q, ...(c.o ? c.o.slice(0, SCHEMA.goods(c)) : c.a || [])].join(" "); if (SCHEMA.flat(txt).includes(q)) hits.push({ id, e, kind: c.type === "qcm" ? "QCM" : "Ouverte", t: c.q, a: c.o ? goodTxt(c) : (c.a || []).join(" · ") }); });
      ["long", "short"].forEach((f) => { const fi = ch.fiches && ch.fiches[f]; if (!fi) return; fi.blocks.forEach((b, i) => { const txt = [b.t, b.cap, ...(b.items || []), ...((b.rows || []).flat())].filter(Boolean).join(" · "); if (b.k !== "h2" && b.k !== "h3" && SCHEMA.flat(txt).includes(q)) hits.push({ id, e, kind: "Fiche " + (f === "long" ? "longue" : "courte"), t: txt.slice(0, 160), fiche: f, i }); }); });
    }
    const box = $("#libRes"); if (!box || SCHEMA.flat(LIB.q) !== q) return;
    box.innerHTML = hits.length ? `<h2 class="h">${hits.length > 60 ? "60 premiers résultats sur " + hits.length : hits.length + " résultat" + (hits.length > 1 ? "s" : "")}</h2>
      <ul class="hits">${hits.slice(0, 60).map((h) => `<li><button type="button" class="hit-b" data-chap="${esc(h.id)}"${h.fiche ? ` data-ff="${h.fiche}:${h.i}"` : ` data-fq="1"`}>
        <span class="mut">${esc(h.e.subjectName)} › ${esc(h.e.title)} · ${esc(h.kind)}</span><b>${esc(h.t)}</b>${h.a ? `<span>→ ${esc(h.a)}</span>` : ""}</button></li>`).join("")}</ul>`
      : `<p class="mut">Aucune question ni fiche ne contient « ${esc(LIB.q)} ».</p>`;
  }
  function playHTML(open) {
    const all = pool(0), tot = starsOf(all), mastered = all.filter((i) => S.best[i] === 3).length;
    return `
        <div class="stats">
          <div class="stat"><b>${tot}<small> / ${all.length * 3}</small></b><span>étoiles${open ? " (ouvert)" : " (QCM)"}</span></div>
          <div class="stat"><b>${mastered}<small> / ${all.length}</small></b><span>cartes maîtrisées</span></div>
          <div class="stat"><b>${S.owned.length}<small> / ${THEMES.length}</small></b><span>thèmes débloqués</span></div>
        </div>
        ${!open && hasMulti() ? `<h2 style="font-size:1rem">Format des QCM</h2>
        <div class="axes" role="group" aria-label="Format des QCM">
          ${["Tous", "Complément simple", "Complément multiple"].map((n, k) => `<button type="button" class="axe${(S.qf || 0) === k ? " on" : ""}" data-qf="${k}" aria-pressed="${(S.qf || 0) === k}">${n}</button>`).join("")}
        </div>` : ""}
        <h2 style="font-size:1rem">${esc(R().axT || "Type de question")}</h2>
        <div class="axes" role="group" aria-label="Type de question">
          ${["Tous", ...R().axes].map((n, k) => `<button type="button" class="axe${S.axe === k ? " on" : ""}" data-axe="${k}" aria-pressed="${S.axe === k}">${esc(n)}</button>`).join("")}
        </div>
        <h2 style="font-size:1rem">Choisis une ou plusieurs parties</h2>
        <div class="cats" role="group" aria-label="Partie du chapitre">
          ${["Tout", ...R().sections].map((n, k) => { const l = pool(k), s = starsOf(l), m = l.length * 3, on = k ? S.cats.includes(k) : !S.cats.length;
            return `<button type="button" class="cat${on ? " on" : ""}" data-cat="${k}" aria-pressed="${on}">
              <span class="n">${k ? `<span class="tick" aria-hidden="true">${on ? "☑" : "☐"}</span>` : ""}${esc(n)}</span><span class="s">${l.length} cartes · ★ ${s}/${m}</span>
              <span class="meter"><i style="width:${m ? (s / m * 100).toFixed(1) : 0}%"></i></span></button>`; }).join("")}
        </div>
        <button type="button" class="btn wide" id="go"${poolSel().length ? "" : " disabled"}>Lancer une série de ${Math.min(SERIE, poolSel().length)} cartes${S.cats.length > 1 ? ` (${S.cats.length} parties mélangées)` : ""}</button>
        <ul class="rules">
          <li><b>★★★</b> bonne réponse du premier coup · <b>★★</b> avec un indice · <b>★</b> au rattrapage</li>
          ${open ? (AI.active() ? "<li>Écris ta réponse et envoie-la : Claude la compare point par point à la correction, avec ton cours comme seule source.</li>" : `<li>Écris ta réponse, envoie-la, puis compare-la à la correction et dis honnêtement si tu avais juste.${AI.usable() ? "" : " Pour une correction automatique : Boutique, « Correction par IA »."}</li>`) : ""}
          ${S.boost ? `<li>✨ Doubleur prêt : RéviCoins ×2 sur la prochaine série.</li>` : ""}
          ${!open && hasMulti() ? "<li><b>Complément multiple</b> : coche toutes les réponses justes (au moins une, jamais toutes), puis valide. Les étoiles demandent un sans-faute ; la note partielle (propositions bien jugées) s'affiche après chaque carte et dans le bilan.</li>" : ""}
          <li>Une carte ratée revient à la fin de la série. Les cartes les moins réussies sortent en premier.</li>
        </ul>`;
  }

  /* ---------- Fiches ---------- */
  const FE = { fmt: "long", edit: false, open: -1 };
  const fichesOf = (ch) => (ch && ch.fiches) || {};
  const curFiche = () => { const f = fichesOf(R()); return f[FE.fmt] || f[FE.fmt === "long" ? "short" : "long"] || null; };
  function ficheHTML() {
    const f = fichesOf(R()), has = { long: !!f.long, short: !!f.short };
    if (!has[FE.fmt] && has[FE.fmt === "long" ? "short" : "long"]) FE.fmt = FE.fmt === "long" ? "short" : "long";
    const cur = curFiche();
    const fmtBtn = (k, n) => `<button type="button" class="axe${FE.fmt === k ? " on" : ""}" data-fmt="${k}" aria-pressed="${FE.fmt === k}"${has[k] ? "" : " disabled"}>${n}</button>`;
    return `<div class="no-print fiche-bar">
        <div class="axes" role="group" aria-label="Format de la fiche">${fmtBtn("long", "Fiche longue")}${fmtBtn("short", "Fiche courte")}</div>
        ${cur ? `<div class="fiche-acts"><button type="button" class="buy own" id="fSaveHtml">Enregistrer sous… (HTML)</button><button type="button" class="buy own" id="fPdf">PDF / imprimer</button>
          <button type="button" class="try" id="fEdit" aria-pressed="${FE.edit}">${FE.edit ? "Terminer les modifications" : "Modifier"}</button></div>` : ""}
      </div>
      ${cur ? FICHE.render(cur, R(), { edit: FE.edit }) : `<p class="lead">Pas encore de fiche pour ce chapitre. Importe tes cours (bouton « Importer des cours ») et coche « fiche longue » ou « fiche courte ».</p>`}`;
  }
  async function saveChap(msg) {
    try { await DATA.save(R()); if (msg) say(msg); } catch (e) { say("Enregistrement impossible : " + (e.message || e), 5000); }
  }
  /* Formulaire d'édition d'un bloc, à la place du bloc */
  function editBlock(i) {
    const f = curFiche(), b = f.blocks[i], el = app.querySelector(`.fiche [data-i="${i}"]`); if (!el) return;
    const kinds = [["h2", "Titre"], ["h3", "Sous-titre"], ["def", "Définition"], ["val", "Valeur chiffrée"], ["meca", "Mécanisme"], ["clin", "Clinique"], ["piege", "Piège"], ["mnemo", "Mnémotechnique"], ["note", "À retenir"], ["list", "Liste"], ["table", "Tableau"], ["conflict", "Contradiction"]].concat(b.k === "image" ? [["image", "Image"]] : []);
    const form = document.createElement("div"); form.className = "fe-form no-print";
    form.innerHTML = `<label>Type <select id="feK">${kinds.map(([k, n]) => `<option value="${k}"${k === b.k ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="fe-hc"><input type="checkbox" id="feHc"${b.hc ? " checked" : ""}> hors cours</label>
      <label class="sr" for="feT">Contenu</label><textarea id="feT" rows="${Math.min(14, 3 + FICHE.toText(b).split("\n").length)}">${esc(FICHE.toText(b))}</textarea>
      <p class="kbd">Puces : une ligne « - … ». Tableau : 1re ligne « # titre » (facultatif), puis en-tête et lignes séparées par « | ». **gras** autorisé.</p>
      <div class="send-row"><button type="button" class="btn" data-fe="ok" data-i="${i}">Valider</button><button type="button" class="link" data-fe="cancel">Annuler</button></div>`;
    el.replaceWith(form); FE.open = i;
    const ta = form.querySelector("textarea"); ta.focus();
  }
  async function ficheAction(t) {
    const act = t.dataset.fe, i = +t.dataset.i, f = curFiche(); if (!f) return;
    if (act === "edit") return editBlock(i);
    if (act === "cancel") { FE.open = -1; return home(); }
    if (act === "ok") {
      const k = $("#feK").value, b = FICHE.fromText(k, $("#feT").value, f.blocks[i]);
      if ($("#feHc").checked) b.hc = true; else delete b.hc;
      const r = { errors: [] }; SCHEMA.checkFiche({ format: f.format, blocks: [b] }, R(), r.errors, [], "bloc");
      if (r.errors.length) { say(r.errors[0].replace(/^fiche bloc, bloc 1 : /, "Bloc : "), 4000); return; }
      f.blocks[i] = b; FE.open = -1; await saveChap("Bloc enregistré."); return home();
    }
    if (act === "del") { if (!confirmDel(t)) return; f.blocks.splice(i, 1); await saveChap("Bloc supprimé."); return home(); }
    if (act === "up" && i > 0) { [f.blocks[i - 1], f.blocks[i]] = [f.blocks[i], f.blocks[i - 1]]; await saveChap(); return home(); }
    if (act === "down" && i < f.blocks.length - 1) { [f.blocks[i + 1], f.blocks[i]] = [f.blocks[i], f.blocks[i + 1]]; await saveChap(); return home(); }
    if (act === "add") { f.blocks.splice(i + 1, 0, { k: "note", t: "Nouveau bloc" }); await saveChap(); home(); return editBlock(i + 1); }
  }
  /* Suppression en deux clics (pas de boîte de dialogue bloquante) */
  function confirmDel(t) { if (t.dataset.arm) return true; t.dataset.arm = "1"; t.textContent = "Sûr ?"; setTimeout(() => { if (t.isConnected) { delete t.dataset.arm; t.textContent = "✕"; } }, 3000); return false; }
  async function ficheSaveHtml() {
    const f = curFiche(); if (!f) return;
    const name = `${DATA.slug(R().title)}-fiche-${f.format === "short" ? "courte" : "longue"}.html`;
    const r = await FICHE.saveAs(name, FICHE.standalone(f, R()), "text/html", "html");
    if (r !== "cancel") say(r === "picker" ? "Fiche enregistrée." : "Fiche téléchargée (" + name + ").");
  }
  /* Depuis une carte ratée : la fiche s'ouvre par-dessus la série, au bon passage */
  const ficheDlg = $("#ficheDlg");
  function ficheLinkHTML(c) { const f = fichesOf(chOf(c)); return f.long || f.short ? `<p style="text-align:center;margin:8px 0 0"><button type="button" class="link" id="toFiche">📄 Revoir ce point dans la fiche</button></p>` : ""; }
  function showFicheFor(c) {
    const ch = chOf(c), fs = fichesOf(ch), f = fs.long || fs.short; if (!f) return;
    const i = FICHE.locate(f, c);
    $("#ficheBody").innerHTML = FICHE.render(f, ch);
    if (typeof ficheDlg.showModal === "function") ficheDlg.showModal(); else ficheDlg.setAttribute("open", "");
    const el = i >= 0 ? $("#ficheBody").querySelector(`[data-i="${i}"]`) : null;
    if (el) { el.classList.add("hit"); setTimeout(() => el.scrollIntoView({ block: "center" }), 30); }
  }
  const closeFicheDlg = () => { if (typeof ficheDlg.close === "function") ficheDlg.close(); else ficheDlg.removeAttribute("open"); const b = $("#toFiche"); if (b) b.focus(); };
  ficheDlg.addEventListener("click", (e) => { if (e.target === ficheDlg || e.target.closest("#ficheClose")) closeFicheDlg(); });

  function start() { run(poolSel(), S.mode, null); }
  /* Série sur une liste de cartes (un chapitre, plusieurs chapitres, ou le carnet d'erreurs).
     mix = { again(), back(), label } pour une série hors chapitre */
  function run(ids, mode, mix) {
    const p = shuffle(ids).sort((a, b) => (S.best[a] || 0) - (S.best[b] || 0)).slice(0, SERIE);
    if (!p.length) return;
    if (mix) VIEW = "mix";
    G = { mix, mode, queue: shuffle(p), i: 0, n: p.length, streak: 0, first: 0, coins: 0, stars: 0, retry: new Set(), hint: false, done: false, sent: false, opts: null, pick: null, multiN: 0, multiSum: 0, text: "", x2: false, snap: null, ctl: null };
    if (S.boost > 0) { S.boost--; G.x2 = true; save(); say("✨ Doubleur activé : RéviCoins ×2 sur cette série."); }
    emit("streak", { streak: 0 });
    card();
  }

  /* ---------- Carte ---------- */
  const cardOf = (id) => CARD.get(id);
  const isOpen = (id) => cardOf(id).type === "open";
  const hudHTML = () => `
      <div class="hud">
        <span>Carte ${G.i + 1} / ${G.queue.length}</span>
        <span class="bar"><i style="width:${(G.i / G.queue.length * 100).toFixed(1)}%"></i></span>
        <span class="streak">${streakTxt()}</span>
      </div>`;
  const toolsHTML = (id) => `
          <div class="hint-box" id="hintBox" hidden></div>
          <div class="tools">
            <button type="button" class="hint-btn" id="hintBtn">💡 Utiliser un indice (${S.hints})</button>
            <span class="best">Meilleur score : ${"★".repeat(S.best[id] || 0) || "aucun"}</span>
          </div>`;

  /* ---------- Réponse ouverte à l'oral (reconnaissance vocale du navigateur, en français) ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let rec = null;
  function micStop() { if (rec) { const r = rec; rec = null; try { r.stop(); } catch (e) {} } const b = $("#micBtn"); if (b) { b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); b.textContent = "🎤 Répondre à l'oral"; } const l = $("#micLive"); if (l) l.hidden = true; }
  function mic() {
    if (rec) return micStop();
    if (!SR || !G || G.sent) return;
    const ta = $("#ansText"), b = $("#micBtn"), live = $("#micLive"); if (!ta) return;
    const r = new SR(); rec = r;
    r.lang = "fr-FR"; r.continuous = true; r.interimResults = true;
    const base = () => (ta.value && !/\s$/.test(ta.value) ? ta.value + " " : ta.value);
    r.onresult = (e) => {
      let fin = "", tmp = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) fin += t; else tmp += t; }
      if (fin) ta.value = base() + fin.trim();
      live.hidden = !tmp; live.textContent = tmp ? "… " + tmp : "";
    };
    r.onerror = (e) => { const m = { "not-allowed": "Micro refusé : autorise-le dans le navigateur.", "no-speech": "Je n'ai rien entendu.", "network": "La dictée a besoin d'une connexion internet." }[e.error]; if (m) say(m, 4000); };
    r.onend = () => { if (rec === r) micStop(); };
    try { r.start(); } catch (e) { rec = null; say("Dictée impossible sur ce navigateur.", 4000); return; }
    b.classList.add("on"); b.setAttribute("aria-pressed", "true"); b.textContent = "⏹ Arrêter la dictée"; live.hidden = false; live.textContent = "Parle, je t'écoute…";
  }

  function card() {
    micStop();
    const id = G.queue[G.i], c = cardOf(id), isRetry = G.retry.has(id);
    G.hint = false; G.done = false; G.sent = false; G.text = "";
    const multi = SCHEMA.isMulti(c); G.pick = multi ? new Set() : null;
    const head = `${G.mix && DATA.entry(c.chap) ? `<span class="tag">${esc(DATA.entry(c.chap).title)}</span> ` : ""}<span class="tag">${esc(secName(c))}</span> <span class="tag axe-t">${esc(axeName(c))}</span>${isOpen(id) ? '<span class="tag retry">Réponse ouverte</span>' : ""}${multi ? '<span class="tag multi">Complément multiple</span>' : ""}${isRetry ? '<span class="tag retry">Rattrapage</span>' : ""}<h2 class="q">${esc(c.q)}</h2>`;
    let body;
    if (isOpen(id)) {
      body = `<label class="sr" for="ansText">Ta réponse</label>
          <div class="bubble-in"><textarea id="ansText" rows="6" placeholder="Écris ta réponse ici, avec tes mots…"></textarea></div>
          <div class="send-row"><button type="button" class="btn" id="send">Envoyer ma réponse</button>${SR ? `<button type="button" class="try mic" id="micBtn" aria-pressed="false">🎤 Répondre à l'oral</button>` : ""}<button type="button" class="link" id="idk">Je ne sais pas</button><span class="kbd">Ctrl + Entrée pour envoyer</span></div>
          <p class="mic-live" id="micLive" aria-live="polite" hidden></p>`;
    } else {
      const n = SCHEMA.goods(c);
      G.opts = shuffle(c.o.map((t, k) => ({ t, ok: k < n })));
      body = multi
        ? `<p class="multi-ask">Coche toutes les réponses justes, puis valide.</p>
          <div class="opts multi" role="group" aria-label="Propositions (plusieurs réponses possibles)">${G.opts.map((o, k) => `<button type="button" class="opt" data-o="${k}" aria-pressed="false"><span class="k">${"ABCDE"[k]}</span><span>${esc(o.t)}</span></button>`).join("")}</div>
          <div class="send-row"><button type="button" class="btn" id="checkMulti" disabled>Valider mes réponses</button><span class="kbd">Lettres pour cocher · Entrée pour valider</span></div>`
        : `<div class="opts">${G.opts.map((o, k) => `<button type="button" class="opt" data-o="${k}"><span class="k">${"ABCD"[k]}</span><span>${esc(o.t)}</span></button>`).join("")}</div>`;
    }
    app.innerHTML = `${hudHTML()}
      <div class="flip" id="flip"><div class="flip-in">
        <section class="face front">${head}${body}${toolsHTML(id)}</section>
        <section class="face back" id="back"></section>
      </div></div>`;
    hud();
    if (app.getBoundingClientRect().top < 0) window.scrollTo(0, 0);   // la carte commence en haut de l'écran
    if (isOpen(id)) setTimeout(() => { const t = $("#ansText"); if (t) t.focus({ preventScroll: true }); }, 60);
  }

  const streakTxt = () => `🔥 ${G.streak}${S.shields ? ` · 🛡️ ${S.shields}` : ""}${G.x2 ? " · ✨×2" : ""}`;
  function streakHud() { const st = app.querySelector(".hud .streak"); if (st && G) st.textContent = streakTxt(); }

  function useHint() {
    if (!G || G.done || G.sent || G.hint) return;
    if (S.hints < 1) { openShop("Tu n'as plus d'indice. Achètes-en un ici."); return; }
    S.hints--; G.hint = true; save();
    const id = G.queue[G.i], c = cardOf(id), box = $("#hintBox");
    box.hidden = false; box.innerHTML = "<b>Indice :</b> " + esc(c.h);
    if (!isOpen(id)) {
      const wrong = shuffle(G.opts.map((o, k) => k).filter((k) => !G.opts[k].ok)).slice(0, G.pick ? 1 : 2);   // multiple : une seule fausse retirée
      wrong.forEach((k) => { const b = app.querySelector(`[data-o="${k}"]`); b.disabled = true; b.classList.add("gone"); b.setAttribute("aria-pressed", "false"); if (G.pick) G.pick.delete(k); });
      if (G.pick) multiBtn();
    } else box.innerHTML += `<br><b>Points attendus :</b> ${c.a.length}`;
    const hb = $("#hintBtn"); hb.disabled = true; hb.textContent = "💡 Indice utilisé";
    hud("#hintCount");
  }

  /* Calcule et enregistre la récompense d'une carte */
  function score(id, ok) {
    const isRetry = G.retry.has(id), base = isOpen(id) ? GAIN.open : GAIN.first;
    let stars = 0, coins = 0, shield = false;
    if (ok) {
      stars = isRetry ? 1 : G.hint ? 2 : 3;
      coins = (isRetry ? GAIN.retry : G.hint ? GAIN.hint : base + GAIN.streakStep * Math.min(G.streak, GAIN.streakMax)) * (G.x2 ? 2 : 1);
      if (!isRetry) { G.streak++; G.first++; delete S.err[id]; }   // réussie du premier coup : sort du carnet d'erreurs
      S.best[id] = Math.max(S.best[id] || 0, stars);
      S.coins += coins; G.coins += coins; G.stars += stars;
    } else {
      S.err[id] = Date.now();
      if (G.streak >= 2 && S.shields > 0) { S.shields--; shield = true; } else G.streak = 0;
      if (!isRetry) { G.retry.add(id); G.queue.push(id); }
    }
    save();
    return { stars, coins, isRetry, shield };
  }
  const resultHTML = (ok, r) => `
      ${ok ? `<div class="stars3" aria-label="${r.stars} étoile${r.stars > 1 ? "s" : ""} sur 3">${[1, 2, 3].map((n) => `<span class="${n <= r.stars ? "f" : ""}">★</span>`).join("")}</div>` : ""}
      ${ok ? `<div class="gain"><span class="pill"><span class="star">★</span>+${r.stars}</span><span class="pill">${coinHTML}+${r.coins} RéviCoins${G.x2 ? " ✨" : ""}</span>${G.streak > 1 && !r.isRetry ? `<span class="pill">🔥 série de ${G.streak}</span>` : ""}</div>`
           : `<p class="expl" style="color:var(--mut)">${r.isRetry ? "Cette carte reviendra dans une prochaine série." : "Cette carte reviendra à la fin de la série pour un rattrapage."}${r.shield ? ` <b>🛡️ Bouclier utilisé : ta série de ${G.streak} est préservée.</b>` : ""}</p>`}
      <button type="button" class="btn wide" id="next">${G.i + 1 >= G.queue.length ? "Voir le bilan" : "Carte suivante"}</button>${ok ? "" : ficheLinkHTML(cardOf(G.queue[G.i]))}${flagHTML(G.queue[G.i])}`;
  /* Signaler une carte douteuse (note gardée dans la progression, liste exportable depuis la bibliothèque) */
  const flagHTML = (id) => `<div class="flag-zone" id="flagZone">${S.flags[id] ? `<p class="flag-done">🚩 Carte signalée${S.flags[id].n ? ` : « ${esc(S.flags[id].n)} »` : ""} · <button type="button" class="link" id="flagUndo">Annuler</button></p>`
      : `<button type="button" class="link flag-btn" id="flagOpen">🚩 Signaler une erreur dans cette carte</button>`}</div>`;
  function flagForm() {
    const z = $("#flagZone"); if (!z) return;
    z.innerHTML = `<label class="sr" for="flagNote">Ce qui ne va pas</label><textarea id="flagNote" class="inp" rows="2" maxlength="500" placeholder="Ce qui ne va pas (facultatif) : réponse fausse, question ambiguë…"></textarea>
      <div class="send-row"><button type="button" class="try" id="flagSend">Signaler</button><button type="button" class="link" id="flagCancel">Annuler</button></div>`;
    $("#flagNote").focus();
  }
  function flagSet(on) {
    const id = G && G.queue[G.i]; if (!id) return;
    if (on) { S.flags[id] = { n: ($("#flagNote") ? $("#flagNote").value.trim() : "").slice(0, 500), d: new Date().toISOString().slice(0, 10) }; say("Carte signalée. La liste est dans la bibliothèque, « Cartes signalées »."); }
    else delete S.flags[id];
    save(); const z = $("#flagZone"); if (z) z.outerHTML = flagHTML(id);
  }
  function after(ok, r) {
    if (ok) { celebrate(r.stars * 6); hud("#coinCount"); emit("correct", { stars: r.stars, streak: G.streak }); } else { hud(); emit("wrong"); }
    emit("streak", { streak: G.streak }); streakHud();
    setTimeout(() => { const n = $("#next"); if (n) n.focus({ preventScroll: true }); }, 350);
  }

  /* Complément multiple : on coche, puis on valide */
  function multiBtn() { const b = $("#checkMulti"); if (b) b.disabled = !G.pick.size || G.pick.size === G.opts.length; }
  function toggle(k) {
    if (!G || G.done || !G.pick) return;
    const b = app.querySelector(`[data-o="${k}"]`); if (!b || b.disabled) return;
    if (G.pick.has(k)) G.pick.delete(k); else G.pick.add(k);
    b.setAttribute("aria-pressed", String(G.pick.has(k))); b.classList.toggle("picked", G.pick.has(k));
    multiBtn();
  }
  function checkMulti() {
    if (!G || G.done || !G.pick || !G.pick.size || G.pick.size === G.opts.length) return;
    G.done = true;
    const id = G.queue[G.i], c = cardOf(id);
    const right = G.opts.filter((o, k) => o.ok === G.pick.has(k)).length, tot = G.opts.length, ok = right === tot;
    if (!G.retry.has(id)) { G.multiN++; G.multiSum += right / tot; }
    const r = score(id, ok);
    const line = (o, k) => { const p = G.pick.has(k), cls = o.ok ? (p ? "ok" : "miss") : (p ? "ko" : "na");
      const lab = o.ok ? (p ? "✓ juste, cochée" : "○ juste, oubliée") : (p ? "✗ fausse, cochée" : "· fausse, non cochée");
      return `<li class="mres ${cls}"><span class="k">${"ABCDE"[k]}</span><span>${esc(o.t)}</span><small>${lab}</small></li>`; };
    $("#back").innerHTML = `
      <div class="verdict ${ok ? "ok" : "ko"}">${ok ? "Sans faute !" : right >= tot - 1 ? "Presque : une proposition mal jugée" : "Pas tout à fait"}</div>
      <p class="mnote">Note partielle : <b>${right} / ${tot}</b> propositions bien jugées · ${SCHEMA.goods(c)} réponses justes</p>
      <ul class="mlist">${G.opts.map(line).join("")}</ul>
      <p class="expl">${esc(c.e)}</p>${resultHTML(ok, r)}`;
    turn();
    after(ok, r);
  }

  function answer(k) {
    if (!G || G.done || G.mode === "open") return;
    if (G.pick) return toggle(k);
    G.done = true;
    const id = G.queue[G.i], c = cardOf(id), ok = G.opts[k].ok, r = score(id, ok);
    $("#back").innerHTML = `
      <div class="verdict ${ok ? "ok" : "ko"}">${ok ? "Bonne réponse !" : "Pas tout à fait"}</div>
      ${ok ? "" : `<div class="ans ko"><small>Ta réponse</small>${esc(G.opts[k].t)}</div>`}
      <div class="ans ok"><small>La bonne réponse</small>${esc(c.o[0])}</div>
      <p class="expl">${esc(c.e)}</p>${resultHTML(ok, r)}`;
    turn();
    after(ok, r);
  }

  /* Réponse ouverte : on envoie, puis Claude corrige (ou on se note soi-même si l'IA est coupée) */
  const manualHTML = (msg) => `${msg ? `<p class="ai-note ko">${esc(msg)} Note-toi toi-même, ou <button type="button" class="link" id="aiRetry" style="padding:0;font-size:inherit">réessaie la correction</button>.</p>` : ""}<p class="ask">Compare avec la correction. Avais-tu juste ?</p>
        <div class="grade"><button type="button" class="g-ok" data-grade="1">✓ J'avais juste</button><button type="button" class="g-ko" data-grade="0">✗ J'avais faux</button></div>
        <p class="kbd" style="text-align:center">Juste = les idées essentielles y sont, même avec d'autres mots.</p>`;
  const corrHTML = (c, pts) => `<div class="corr${pts ? " ai" : ""}"><small>La correction · ${c.a.length} points attendus</small><ul>${c.a.map((p, i) => {
      const e = pts ? pts[i].etat : "";
      return `<li${e ? ` class="pt ${e}"` : ""}>${e ? `<span class="mk" aria-hidden="true">${{ ok: "✓", partiel: "◐", absent: "✗" }[e]}</span><span class="sr">${{ ok: "Présent : ", partiel: "Incomplet : ", absent: "Manquant : " }[e]}</span>` : ""}${esc(p)}</li>`; }).join("")}</ul></div>`;
  const focusGrade = () => setTimeout(() => { const b = app.querySelector("[data-grade]"); if (b) b.focus({ preventScroll: true }); }, 350);

  const waitHTML = `<div class="ai-wait" role="status"><span class="spin" aria-hidden="true"></span>Claude corrige ta réponse…</div><p style="text-align:center;margin:0"><button type="button" class="link" id="aiSkip">Me corriger moi-même</button></p>`;
  function aiRetry() {
    if (!G || !G.sent || G.done || !G.text || G.ctl || !AI.active()) return;
    $("#corrZone").innerHTML = ""; $("#gradeZone").innerHTML = waitHTML;
    aiGrade(cardOf(G.queue[G.i]), G.text);
  }
  function send(skip) {
    if (!G || G.sent || G.mode !== "open") return;
    const ta = $("#ansText"), txt = skip ? "" : (ta ? ta.value.trim() : "");
    if (!skip && !txt) { ta.focus(); ta.classList.remove("shake"); void ta.offsetWidth; ta.classList.add("shake"); return; }
    micStop();
    G.sent = true; G.text = txt; G.snap = null;
    const c = cardOf(G.queue[G.i]), ai = !!txt && AI.active();
    $("#back").innerHTML = `
      <div class="ans mine"><small>Ta réponse</small>${txt ? esc(txt).replace(/\n/g, "<br>") : "<i>Pas de réponse</i>"}</div>
      <div id="corrZone">${ai ? "" : corrHTML(c)}</div>
      <div id="gradeZone">${ai ? waitHTML
        : txt ? manualHTML("") : `<div class="grade"><button type="button" class="g-ko" data-grade="0">Compris, carte suivante</button></div>`}</div>`;
    turn();
    if (ai) aiGrade(c, txt); else focusGrade();
  }

  /* Retourne la carte ; la face avant sort du parcours clavier et des lecteurs d'écran */
  function turn() { $("#flip").classList.add("turned"); const f = app.querySelector(".face.front"); if (f) { f.inert = true; f.setAttribute("aria-hidden", "true"); } }

  /* Demande la correction à Claude, puis applique son verdict */
  async function aiGrade(c, txt) {
    const g = G, i = G.i, ctl = new AbortController();
    G.ctl = ctl;
    let res = null, err = null;
    try { res = await AI.grade(c, txt, ctl.signal, coursFor(c)); } catch (e) { err = e || {}; }
    if (G !== g || G.i !== i || G.done || !$("#gradeZone")) return;   // la carte a changé entre-temps
    G.ctl = null;
    if (!res) {
      $("#corrZone").innerHTML = corrHTML(c);
      $("#gradeZone").innerHTML = manualHTML(err.code === "cancelled" ? "" : AI.why(err));
      return focusGrade();
    }
    const n = res.points.filter((p) => p.etat === "ok").length, half = res.points.filter((p) => p.etat === "partiel").length;
    /* photo de l'état avant la note, pour pouvoir contester le verdict */
    G.snap = { S: JSON.stringify(S), streak: G.streak, first: G.first, coins: G.coins, stars: G.stars, queue: G.queue.slice(), retry: [...G.retry] };
    G.done = true;
    const ok = res.juste, r = score(G.queue[G.i], ok);
    $("#corrZone").innerHTML = corrHTML(c, res.points)
      + (res.erreurs.length ? `<div class="errs"><small>Contredit le cours</small><ul>${res.erreurs.map((e) => `<li>${e.dit ? `Tu as écrit « ${esc(e.dit)} ». ` : ""}Le cours dit : « ${esc(e.cours)} »</li>`).join("")}</ul></div>` : "");
    $("#gradeZone").innerHTML = `<div class="verdict ${ok ? "ok" : "ko"}">${ok ? "Bien joué !" : "Pas encore"} <span class="pts">${n} / ${c.a.length} points${half ? ` · ${half} incomplet${half > 1 ? "s" : ""}` : ""}</span></div>${resultHTML(ok, r)}
      <p style="text-align:center;margin:10px 0 0"><button type="button" class="link" id="aiUndo">Pas d'accord avec Claude ? Me noter moi-même</button></p>`;
    after(ok, r);
  }
  /* Annule la note donnée par Claude et rend la main */
  function aiUndo() {
    if (!G || !G.snap) return;
    const p = G.snap; G.snap = null;
    PROG.S = JSON.parse(p.S); S = PROG.S; save();
    Object.assign(G, { streak: p.streak, first: p.first, coins: p.coins, stars: p.stars, queue: p.queue, retry: new Set(p.retry), done: false });
    $("#gradeZone").innerHTML = manualHTML("");
    hud(); streakHud(); emit("streak", { streak: G.streak }); focusGrade();
  }
  function grade(ok) {
    if (!G || !G.sent || G.done) return;
    G.done = true;
    const r = score(G.queue[G.i], ok);
    $("#gradeZone").innerHTML = `<div class="verdict ${ok ? "ok" : "ko"}">${ok ? "Bien joué !" : "Ce sera pour la prochaine fois"}</div>${resultHTML(ok, r)}`;
    after(ok, r);
  }

  function next() {
    G.i++;
    if (G.i >= G.queue.length) end(); else card();
  }

  /* ---------- Bilan ---------- */
  function end() {
    const pct = Math.round(G.first / G.n * 100), bonus = pct >= 80 ? GAIN.bonus * (G.x2 ? 2 : 1) : 0;
    if (bonus) { S.coins += bonus; G.coins += bonus; save(); celebrate(14); }
    const mix = G.mix;
    const msg = pct === 100 ? "Sans faute. Tu es prêt." : pct >= 80 ? "Très solide." : pct >= 50 ? "Ça rentre. Refais une série." : "Les cartes ratées reviendront en priorité.";
    app.innerHTML = `
      <section class="panel end">
        <h1>Série terminée</h1>
        <p class="big">${G.first} / ${G.n}</p>
        <p class="lead" style="margin:0 auto">du premier coup · ${msg}</p>
        <div class="row">
          <span class="pill big"><span class="star">★</span>+${G.stars}</span>
          <span class="pill big">${coinHTML}+${G.coins} RéviCoins</span>
          ${bonus ? `<span class="pill big">Bonus 80 % : +${bonus}</span>` : ""}
          ${G.multiN ? `<span class="pill big" title="Moyenne des propositions bien jugées, au premier passage">Note des QCM multiples : ${Math.round(G.multiSum / G.multiN * 100)} %</span>` : ""}
        </div>
        <div class="acts">
          <button type="button" class="btn wide" id="${mix ? "mixAgain" : "go"}">Nouvelle série</button>
          <button type="button" class="btn ghost wide" id="${mix ? "mixBack" : "toHome"}">${mix ? esc(mix.label) : "Retour au chapitre"}</button>
        </div>
      </section>`;
    G = null; LASTMIX = mix;
    hud("#coinCount");
  }
  let LASTMIX = null;

  /* ---------- Boutique ---------- */
  const shop = $("#shop");
  let armed = 0;

  function drawShop() {
    const sw = (k) => `<span style="width:100%;height:100%;display:grid;place-items:center;background:${k.sw[0]};color:${k.sw[1]};font-size:1.5rem;line-height:1">${k.sym}</span>`;
    $("#shopBody").innerHTML = `
      <div class="sec"><h3>Objets · 💡 ${S.hints} · 🛡️ ${S.shields} · ✨ ${S.boost}</h3><div class="items">
        ${ITEMS.map((it) => `<div class="item"><span class="ic">${it.ic}</span><div><div class="nm">${it.n}</div><div class="ds">${it.d}</div></div>
          <button type="button" class="buy" data-buy="${it.id}" ${S.coins < it.p ? "disabled" : ""}>${coinHTML}${it.p}</button></div>`).join("")}
      </div></div>
      <div class="sec"><h3>Affichage</h3><div class="items"><div class="item"><span class="ic">🌙</span><div><div class="nm">Mode sombre</div>
          <div class="ds">« Auto » suit le réglage de ton téléphone ou de ton ordinateur. S'applique aux thèmes Clinique et Cozy lofi, et à l'accueil.</div></div>
          <div class="axes dark-sw" role="group" aria-label="Mode sombre">${[["auto", "Auto"], ["off", "Clair"], ["on", "Sombre"]].map(([v, t]) => `<button type="button" class="axe${S.dark === v ? " on" : ""}" data-dark="${v}" aria-pressed="${S.dark === v}">${t}</button>`).join("")}</div></div></div></div>
      ${aiHTML()}
      <div class="sec"><h3>Thèmes · ${S.owned.length} sur ${THEMES.length}</h3><div class="items">
        ${THEMES.map((k) => { const own = S.owned.includes(k.id), cur = S.skin === k.id;
          return `<div class="item${cur ? " cur" : ""}"><span class="ic">${sw(k)}</span>
            <div><div class="nm">${k.n}</div><div class="ds">${k.d}</div></div>
            <div class="acts2">${cur ? `<button type="button" class="buy own" disabled>Actif</button>`
              : own ? `<button type="button" class="buy own" data-skin="${k.id}">Activer</button>`
              : `<button type="button" class="buy" data-buyskin="${k.id}" ${S.coins < k.p ? `disabled title="Il te manque ${k.p - S.coins} RéviCoins"` : ""}>${coinHTML}${k.p}</button><button type="button" class="try" data-try="${k.id}">Aperçu</button>`}</div></div>`; }).join("")}
      </div></div>`;
    hud();
  }
  /* Boutique lofi (dialogue à part) : albums, ambiances et options achetés avec les RéviCoins (js/lofi.js).
     Son bouton n'existe que si le thème Cozy lofi est acheté ET actif (pas pendant un aperçu). */
  const lofiShop = $("#lofiShop");
  const lofiOK = () => typeof LOFI !== "undefined" && !previewId && S.skin === "cozy" && S.owned.includes("cozy");
  function lofiNote(t) { const m = $("#lofiMsg"); m.hidden = !t; m.textContent = t || ""; }
  function drawLofi() {
    if (!lofiOK()) return;
    const own = (id) => (S.lofi || []).includes(id), n = LOFI.SHOP.filter((x) => own(x.id)).length;
    const grp = (k, h) => `<div class="sec"><h3>${h}</h3><div class="items">${LOFI.SHOP.filter((x) => x.k === k).map((it) => { const o = own(it.id), pv = LOFI.previewing === it.id;
        return `<div class="item"><span class="ic">${it.ic}</span><div><div class="nm">${it.n}</div><div class="ds">${it.d}</div></div>
          <div class="acts2">${o ? `<button type="button" class="buy own" disabled>Acquis</button>` : `<button type="button" class="buy" data-buylofi="${it.id}" ${S.coins < it.p ? `disabled title="Il te manque ${it.p - S.coins} RéviCoins"` : ""}>${coinHTML}${it.p}</button>`}${it.k !== "up" ? `<button type="button" class="try" data-lofipre="${it.id}">${pv ? "■ Stop" : "▶ Extrait"}</button>` : ""}</div></div>`; }).join("")}</div></div>`;
    $("#lofiBody").innerHTML = `<p class="lofi-note">${n} sur ${LOFI.SHOP.length} acquis. Clique sur la platine pour lancer la radio ; « Extrait » fait écouter 20 secondes avant d'acheter.</p>
      ${grp("st", "Albums")}${grp("amb", "Ambiances")}${grp("up", "Options")}`;
    hud();
  }
  function openLofi() {
    if (!lofiOK()) return;
    if (G && G.snap) { G.snap = null; const u = $("#aiUndo"); if (u) u.remove(); }   // un achat fige la note
    lofiNote(""); drawLofi();
    if (typeof lofiShop.showModal === "function") { if (!lofiShop.open) lofiShop.showModal(); } else lofiShop.setAttribute("open", "");
  }
  function closeLofi() {
    if (LOFI.previewing) LOFI.stop();
    if (typeof lofiShop.close === "function") { if (lofiShop.open) lofiShop.close(); } else lofiShop.removeAttribute("open");
  }
  function lofiBtn() { const ok = lofiOK(); $("#lofiBtn").hidden = !ok; if (!ok && lofiShop.open) closeLofi(); }
  lofiShop.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) { if (e.target === lofiShop) closeLofi(); return; }
    if (t.id === "lofiClose") return closeLofi();
    if (t.dataset.buylofi) {
      const it = LOFI.SHOP.find((x) => x.id === t.dataset.buylofi);
      if (!it || S.coins < it.p || (S.lofi || []).includes(it.id)) return;
      S.coins -= it.p; S.lofi = [...(S.lofi || []), it.id]; save();
      lofiNote(`« ${it.n} » ajouté à ta radio lofi.`); window.dispatchEvent(new Event("lofi-owned")); drawLofi(); celebrate(10);
    } else if (t.dataset.lofipre) {
      if (LOFI.preview(t.dataset.lofipre, () => { if (lofiShop.open) drawLofi(); }) === false) lofiNote("Arrête d'abord la radio pour écouter un extrait.");
      drawLofi();
    }
  });
  lofiShop.addEventListener("cancel", (e) => { e.preventDefault(); closeLofi(); });
  $("#lofiBtn").addEventListener("click", openLofi);
  /* Réglages de la correction par IA (gratuits, rangés dans la boutique) */
  function aiHTML() {
    const art = AI.mode() === "artifact", ok = AI.usable();
    const sw = `<button type="button" class="buy own" id="aiToggle">${AI.on ? "Désactiver" : "Activer"}</button>`;
    return `<div class="sec"><h3>Correction par IA · ${AI.active() ? "active" : "inactive"}</h3><div class="items">
        <div class="item${AI.active() ? " cur" : ""}"><span class="ic">🤖</span>
          <div><div class="nm">Claude corrige tes réponses ouvertes</div>
            <div class="ds">${art ? (ok ? "Passe par ton compte Claude, sans clé. Une autorisation t'est demandée à la première correction." : "Indisponible dans cette vue : ouvre la page depuis Claude.")
              : ok ? "Clé API enregistrée dans ce navigateur uniquement." : "Colle une clé API Anthropic (console.anthropic.com). Elle reste dans ce navigateur."}</div></div>
          ${ok ? sw : ""}</div>
        ${art ? "" : `<div class="keyrow"><label class="sr" for="aiKey">Clé API Anthropic</label><input id="aiKey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" value="${esc(AI.key)}">
          <button type="button" class="buy" id="aiSave">Enregistrer et tester</button>${AI.key ? `<button type="button" class="try" id="aiDel">Effacer</button>` : ""}</div>
        <div class="keyrow"><label for="aiModel" style="flex:none;font-size:.85rem">Modèle (correction)</label>${modelSel("aiModel", AI.model)}
          <button type="button" class="try" id="aiModelSave">Appliquer</button></div>
        <div class="keyrow"><label for="aiGenModel" style="flex:none;font-size:.85rem">Modèle (génération des cours)</label>${modelSel("aiGenModel", AI.genModel)}
          <button type="button" class="try" id="aiGenModelSave">Appliquer</button></div>
`}
      </div></div>
      <div class="sec"><h3>Sauvegarde</h3><div class="items">
        <div class="item"><span class="ic">💾</span><div><div class="nm">Exporter / importer ma progression</div>
          <div class="ds">Étoiles, RéviCoins, objets et thèmes dans un fichier JSON. Utile pour changer d'adresse (GitHub Pages) ou d'appareil.</div></div>
          <div class="acts2"><button type="button" class="buy own" id="progExp">Exporter</button><button type="button" class="try" id="progImp">Importer</button></div></div>
        <div class="item"><span class="ic">📚</span><div><div class="nm">Mes cours (créés ou modifiés ici)</div>
          <div class="ds">${mine().length ? mine().length + " chapitre(s) dans ce navigateur." : "Aucun pour l'instant."} Le fichier sert de sauvegarde, se partage entre amis et se dépose dans le dépôt GitHub (voir README).</div></div>
          <div class="acts2"><button type="button" class="buy own" id="packExp"${mine().length ? "" : " disabled"}>Exporter</button><button type="button" class="try" id="packImp">Importer</button></div></div>
      </div></div>`;
  }
  const mine = () => DATA.ids().filter((id) => { const e = DATA.entry(id); return e.user || e.override; });
  const download = (name, text, type) => {
    const b = new Blob([text], { type: type || "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const pickFile = (accept, cb) => { const inp = document.createElement("input"); inp.type = "file"; inp.accept = accept; inp.onchange = () => { if (inp.files[0]) cb(inp.files[0]); }; inp.click(); };
  /* Liste déroulante des modèles (+ valeur actuelle si elle n'y est pas) */
  const modelSel = (id, cur) => `<select id="${id}" class="msel">${[...new Set([...AI.SUGGEST, cur])].map((m) => `<option value="${esc(m)}"${m === cur ? " selected" : ""}>${esc(m)}</option>`).join("")}</select>`;
  function note(t) { const m = $("#shopMsg"); m.hidden = !t; m.textContent = t || ""; }
  function openShop(msg) {
    if (G && G.snap) { G.snap = null; const u = $("#aiUndo"); if (u) u.remove(); }   // un achat fige la note
    note(msg || ""); drawShop(); disarm();
    if (typeof shop.showModal === "function") { if (!shop.open) shop.showModal(); } else shop.setAttribute("open", "");
  }
  function closeShop() {
    if (typeof shop.close === "function") shop.close(); else shop.removeAttribute("open");
    const hb = $("#hintBtn"); if (hb && G && !G.hint && !G.done) hb.textContent = `💡 Utiliser un indice (${S.hints})`;
    streakHud();
    if (!G && !$(".end") && !IMPORTER.active && R()) { if (VIEW === "lib") library(); else if (VIEW === "home") welcome(); else home(); }
  }
  function disarm() { clearTimeout(armed); armed = 0; const r = $("#resetBtn"); r.classList.remove("arm"); r.textContent = "Réinitialiser ma progression"; }

  shop.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) { if (e.target === shop) closeShop(); return; }
    if (t.id === "shopClose") return closeShop();
    if (t.id === "resetBtn") {
      if (!armed) { t.classList.add("arm"); t.textContent = "Tout effacer ? Clique encore pour confirmer"; armed = setTimeout(disarm, 4000); return; }
      disarm(); stopPreview(); const cur = S.chap; PROG.reset(); S = PROG.S; S.chap = cur; Object.values(CH).forEach((ch) => PROG.syncVersion(ch.id, ch.v)); S = PROG.S; fixSel(); save(); applySkin(); note("Progression remise à zéro."); drawShop(); if (!G && R()) home(); return;
    }
    if (t.dataset.dark) { S.dark = t.dataset.dark; save(); applyDark(); drawShop(); return; }
    if (t.dataset.buy) {
      const it = ITEMS.find((x) => x.id === t.dataset.buy);
      if (S.coins < it.p) return;
      S.coins -= it.p; S[it.k] = (S[it.k] || 0) + it.q; save(); note(`${it.n} ajouté. Tu as ${S[it.k]} ${STOCK[it.k][S[it.k] > 1 ? 1 : 0]}.`); drawShop();
    } else if (t.id === "aiToggle") {
      AI.on = !AI.on; note(AI.on ? "Correction par IA activée." : "Correction par IA désactivée : tu te notes toi-même."); drawShop();
    } else if (t.id === "aiModelSave") {
      const v = $("#aiModel").value.trim();
      if (!AI.okModel(v)) { note("Nom de modèle invalide."); return; }
      AI.model = v; note(`Modèle de correction : ${AI.model}.`); drawShop();
    } else if (t.id === "aiGenModelSave") {
      const v = $("#aiGenModel").value.trim();
      if (!AI.okModel(v)) { note("Nom de modèle invalide."); return; }
      AI.genModel = v; note(`Modèle de génération : ${AI.genModel}.`); drawShop();
    } else if (t.id === "progExp") {
      download("progression-revimed-" + new Date().toISOString().slice(0, 10) + ".json", PROG.exportJSON());
      note("Progression exportée.");
    } else if (t.id === "packExp") {
      DATA.exportPack(mine()).then((txt) => { download("cours-revimed-" + new Date().toISOString().slice(0, 10) + ".json", txt); note("Cours exportés."); }, (e) => note("Export impossible : " + e.message));
    } else if (t.id === "packImp") {
      pickFile(".json,application/json", (f) => f.text().then((txt) => DATA.importPack(txt)).then((rep) => {
        rep.filter((r) => r.ok).forEach((r) => { delete CH[r.id]; }); LIB.all = null;
        const ok = rep.filter((r) => r.ok).length, ko = rep.filter((r) => !r.ok);
        note(`${ok} chapitre(s) importé(s).` + (ko.length ? ` Refusé(s) : ${ko.map((r) => (r.id || "?") + " (" + r.errors[0] + ")").join(" ; ")}` : ""));
        drawShop(); if (!G) openChap(S.chap);
      }, (e) => note(e.message)));
    } else if (t.id === "progImp") {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json";
      inp.onchange = () => { const f = inp.files[0]; if (!f) return; f.text().then((txt) => {
        const cur = S.chap; try { PROG.importJSON(txt); (PROG.pendingV1 ? legacy().then((l) => PROG.finishV1(l)) : Promise.resolve()).then(() => { S = PROG.S; Object.values(CH).forEach((ch) => { PROG.syncVersion(ch.id, ch.v); }); S = PROG.S; if (!CH[S.chap]) S.chap = cur; fixSel(); save(); applySkin(); note("Progression importée."); drawShop(); if (!G) home(); }); }
        catch (e) { note("Fichier non reconnu : ce n'est pas une sauvegarde de progression."); } }); };
      inp.click();
    } else if (t.id === "aiDel") {
      AI.key = ""; note("Clé API effacée de ce navigateur."); drawShop();
    } else if (t.id === "aiSave") {
      const v = $("#aiKey").value.trim();
      if (!v) { note("Colle d'abord ta clé API."); return; }
      AI.key = v; t.disabled = true; t.textContent = "Test en cours…";
      AI.test().then((err) => {
        if (err) { note("Test raté : " + err); } else { AI.on = true; note("Clé valide. Claude corrigera tes réponses ouvertes."); }
        if (shop.open) drawShop();
      });
    } else if (t.dataset.buyskin) {
      const k = theme(t.dataset.buyskin);
      if (S.coins < k.p || S.owned.includes(k.id)) return;
      stopPreview(); S.coins -= k.p; S.owned.push(k.id); S.skin = k.id; save(); applySkin(); note(`Thème « ${k.n} » débloqué et activé.`); drawShop(); celebrate(16);
    } else if (t.dataset.skin) {
      if (!S.owned.includes(t.dataset.skin)) return;
      stopPreview(); S.skin = t.dataset.skin; save(); applySkin(); note(`Thème « ${theme(S.skin).n} » activé.`); drawShop();
    } else if (t.dataset.try) { closeShop(); preview(t.dataset.try); }
  });
  shop.addEventListener("cancel", (e) => { e.preventDefault(); closeShop(); });

  /* ---------- Événements ---------- */
  $("#shopBtn").addEventListener("click", () => openShop());
  $("#homeBtn").addEventListener("click", () => { if (DATA.ids().length) welcome(); });
  /* ---------- Import de cours (importer.js) ---------- */
  IMPORTER.bind(app);
  function openImporter() {
    if (G && G.ctl) G.ctl.abort();
    G = null; emit("streak", { streak: 0 });
    const from = VIEW; homeSkin(false);
    IMPORTER.open(app, { say, current: from === "chap" ? S.chap : null, domain: S.dom,
      back: () => (from === "lib" ? library() : home()),
      after: (id) => { delete CH[id]; LIB.all = null; S.mode = "fiche"; FE.edit = false; openChap(id); } });
  }

  app.addEventListener("click", (e) => {
    if (IMPORTER.active) return;
    const t = e.target.closest("button"); if (!t) return;
    if (t.id === "impOpen") return openImporter();
    if (t.dataset.lib) return library();
    if (t.dataset.welcome) return welcome();
    if (t.dataset.dom) { S.dom = t.dataset.dom; LIB.q = ""; save(); return library(); }
    if (t.dataset.chap && LIB.pick && t.classList.contains("chap") && VIEW === "lib") { const id = t.dataset.chap; if (LIB.sel.has(id)) LIB.sel.delete(id); else LIB.sel.add(id); return library(); }
    if (t.dataset.chap) { if (t.dataset.ff) { const [f, i] = t.dataset.ff.split(":"); S.mode = "fiche"; FE.fmt = f; FE.focus = +i; FE.edit = false; } else if (t.dataset.fq && S.mode === "fiche") S.mode = "qcm"; openChap(t.dataset.chap); }
    else if (t.dataset.cat !== undefined) { const k = +t.dataset.cat; S.cat = 0; S.cats = !k ? [] : S.cats.includes(k) ? S.cats.filter((x) => x !== k) : [...S.cats, k].sort((a, b) => a - b); save(); home(); }
    else if (t.dataset.axe !== undefined) { S.axe = +t.dataset.axe; save(); home(); }
    else if (t.dataset.qf !== undefined) { S.qf = +t.dataset.qf; save(); home(); }
    else if (t.id === "go") start();
    else if (t.id === "mixAgain") { if (LASTMIX) LASTMIX.again(); }
    else if (t.id === "mixBack") { if (LASTMIX) LASTMIX.back(); else library(); }
    else if (t.id === "flagOpen") flagForm();
    else if (t.id === "flagSend") flagSet(true);
    else if (t.id === "flagCancel" || t.id === "flagUndo") { if (t.id === "flagUndo") flagSet(false); else { const z = $("#flagZone"); if (z) z.outerHTML = flagHTML(G.queue[G.i]); } }
    else if (t.id === "micBtn") mic();
    else if (t.dataset.libsel !== undefined) { LIB.pick = !LIB.pick; if (!LIB.pick) LIB.sel.clear(); library(); }
    else if (t.dataset.mixmode) { LIB.mode = t.dataset.mixmode; library(); }
    else if (t.id === "mixGo") mixStart();
    else if (t.id === "carnet") carnet();
    else if (t.id === "flags") flagsView();
    else if (t.dataset.cmode) { carnetRun(t.dataset.cmode); }
    else if (t.id === "flagsCopy") flagsCopy();
    else if (t.dataset.unflag) { delete S.flags[t.dataset.unflag]; save(); flagsView(); }
    else if (t.id === "flagsClear") { if (confirmDel(t)) { S.flags = {}; save(); flagsView(); } }
    else if (t.id === "toHome") home();
    else if (t.id === "hintBtn") useHint();
    else if (t.id === "next") next();
    else if (t.id === "send") send(false);
    else if (t.id === "idk") send(true);
    else if (t.id === "aiSkip") { if (G && G.ctl) G.ctl.abort(); }
    else if (t.id === "aiUndo") aiUndo();
    else if (t.id === "aiRetry") aiRetry();
    else if (t.dataset.grade !== undefined) grade(t.dataset.grade === "1");
    else if (t.dataset.mode) { S.mode = t.dataset.mode; FE.edit = false; save(); home(); }
    else if (t.dataset.fmt) { FE.fmt = t.dataset.fmt; home(); }
    else if (t.dataset.fe) ficheAction(t);
    else if (t.id === "fEdit") { FE.edit = !FE.edit; home(); }
    else if (t.id === "fSaveHtml") ficheSaveHtml();
    else if (t.id === "fPdf") FICHE.print();
    else if (t.id === "toFiche") { const id = G && G.queue[G.i]; if (id) showFicheFor(cardOf(id)); }
    else if (t.id === "checkMulti") checkMulti();
    else if (t.dataset.o !== undefined) answer(+t.dataset.o);
  });
  app.addEventListener("input", (e) => {
    if (e.target.id !== "libQ") return;
    LIB.q = e.target.value; const tr = $("#libTree"); if (tr) tr.innerHTML = treeHTML();
    clearTimeout(LIB.t); LIB.t = setTimeout(runSearch, 250);
  });
  document.addEventListener("keydown", (e) => {
    if (shop.open || ficheDlg.open || lofiShop.open || !G) return;
    if (e.target && e.target.id === "flagNote") return;
    if (G.mode === "open") { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !G.sent) { e.preventDefault(); send(false); } return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (G.pick && e.key === "Enter" && !G.done && e.target.id !== "checkMulti") { e.preventDefault(); checkMulti(); return; }
    const k = (G.pick ? "abcde" : "abcd").indexOf(e.key.toLowerCase());
    if (k >= 0 && !G.done) { const b = app.querySelector(`[data-o="${k}"]`); if (b && !b.disabled) answer(k); }
  });

  /* ---------- Démarrage : index, migration éventuelle, chapitre en cours ---------- */
  const legacy = () => fetch("data/legacy-v1.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  async function openChap(id) {
    if (!DATA.has(id)) return;
    try { await ensure(id); } catch (e) { say("Chapitre impossible à charger : " + (e.message || e), 5000); return; }
    if (S.chap !== id) { S.chap = id; S.cat = 0; S.cats = []; S.axe = 0; }
    S.dom = DATA.entry(id).domain || "med";
    fixSel(); save(); home();
  }
  function offlineHTML() {
    const file = DATA.why === "file";
    app.innerHTML = `<section class="panel"><h1>Cours introuvables</h1>
      <p class="lead">${file ? "La page est ouverte directement depuis un fichier (file://) : le navigateur bloque la lecture des cours (data/*.json)."
        : !navigator.onLine ? "Tu es hors connexion et les cours ne sont pas encore enregistrés sur cet appareil. Ouvre le site une fois avec du réseau : ensuite, il marchera sans."
        : "Le fichier data/index.json n'a pas pu être lu (" + esc(DATA.why) + ")."}</p>
      <ul class="rules"><li><b>En ligne</b> : ouvre l'adresse GitHub Pages du site.</li>
        <li><b>Sur ton ordinateur</b> : double-clique sur <code>serve.bat</code> (Windows) ou lance <code>./serve.sh</code> (Mac/Linux), puis ouvre <code>http://localhost:8000</code>.</li>
        ${DATA.ids().length ? "" : "<li>Les cours créés dans ce navigateur restent dans IndexedDB : ils réapparaîtront.</li>"}</ul></section>`;
  }
  applySkin();
  app.innerHTML = `<section class="panel"><p class="lead" role="status">Chargement des cours…</p></section>`;
  (async () => {
    await DATA.init();
    if (!DATA.ids().length) { offlineHTML(); return; }
    if (PROG.pendingV1 && !DATA.offline) { PROG.finishV1(await legacy()); S = PROG.S; }
    DATA.ids().forEach((id) => { const e = DATA.entry(id); if (e && e.v) PROG.syncVersion(id, e.v); }); S = PROG.S;   // versions lues dans l'index : pas besoin de charger les chapitres
    if (!DATA.has(S.chap)) S.chap = DATA.ids()[0];
    try { await ensure(S.chap); } catch (e) { S.chap = DATA.ids()[0]; try { await ensure(S.chap); } catch (x) { offlineHTML(); return; } }
    fixSel(); save(); applySkin(); welcome();
    if (AI.mode() === "artifact") AI.ready.then(() => { if (!G && !shop.open && !IMPORTER.active) { if (VIEW === "lib") library(); else if (VIEW === "home") welcome(); else home(); } });   // Claude répond après le premier affichage
  })();
})();
