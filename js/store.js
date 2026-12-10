/* Sauvegarde de la progression (localStorage).
   v2 : étoiles indexées par id de carte (« chapitre-xxx »), version par chapitre. L'ancienne clé apflash.v1
   n'est jamais modifiée ni effacée : elle reste en secours. La table index → id (data/legacy-v1.json) est
   chargée par app.js seulement si une migration est en attente (PROG.pendingV1). */
const PROG = (() => {
  "use strict";
  const KEY = "apflash.v2", OLD = "apflash.v1";
  const RUB2CHAP = { ap: "pv", reins: "reins", micro: "bact" };
  const fresh = () => ({ schema: 2, coins: 0, hints: 2, shields: 0, boost: 0, best: {}, ver: {}, owned: ["clinique"], skin: "clinique", lofi: [], dom: "med", err: {}, flags: {}, cats: [], dark: "auto",
    chap: "pv", cat: 0, axe: 0, qf: 0, mode: "qcm", migrated: null });
  const num = (v, d) => (Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : d);

  /* Remet d'aplomb un objet lu sur disque (types vérifiés un par un) */
  function sanitize(r) {
    const S = fresh();
    if (!r || typeof r !== "object") return S;
    ["coins", "hints", "shields", "boost", "cat", "axe", "qf"].forEach((k) => { S[k] = num(r[k], S[k]); });
    if (r.best && typeof r.best === "object" && !Array.isArray(r.best))
      for (const [k, v] of Object.entries(r.best)) { const n = num(v, 0); if (n >= 1 && n <= 3) S.best[String(k)] = n; }
    if (r.ver && typeof r.ver === "object") for (const [k, v] of Object.entries(r.ver)) S.ver[String(k)] = num(v, 0);
    if (Array.isArray(r.owned)) S.owned = [...new Set(["clinique", ...r.owned.filter((x) => typeof x === "string")])];
    if (Array.isArray(r.lofi)) S.lofi = [...new Set(r.lofi.filter((x) => typeof x === "string"))];
    if (S.qf > 2) S.qf = 0;
    /* carnet d'erreurs : id → date du dernier échec ; cartes signalées : id → { n: note, d: date } */
    if (r.err && typeof r.err === "object" && !Array.isArray(r.err)) for (const [k, v] of Object.entries(r.err)) if (Number.isFinite(+v)) S.err[String(k)] = +v;
    if (r.flags && typeof r.flags === "object" && !Array.isArray(r.flags)) for (const [k, v] of Object.entries(r.flags)) if (v && typeof v === "object") S.flags[String(k)] = { n: String(v.n || "").slice(0, 500), d: String(v.d || "").slice(0, 10) };
    if (Array.isArray(r.cats)) S.cats = [...new Set(r.cats.map((x) => num(x, 0)).filter((x) => x > 0))].sort((a, b) => a - b);
    if (r.dark === "on" || r.dark === "off") S.dark = r.dark;
    if (typeof r.skin === "string") S.skin = r.skin;
    if (typeof r.chap === "string") S.chap = r.chap;
    if (typeof r.dom === "string") S.dom = r.dom;
    if (r.mode === "open" || r.mode === "qcm" || r.mode === "fiche") S.mode = r.mode;
    if (typeof r.migrated === "string") S.migrated = r.migrated;
    return S;
  }

  /* v1 → v2 : index de tableau → id stable (table figée LEGACY_V1), rubrique → chapitre */
  function fromV1(o, legacy) {
    const S = sanitize(o);
    S.best = {};
    if (o && o.deck === 2 && o.best && typeof o.best === "object" && legacy) {
      for (const [k, v] of Object.entries(o.best)) {
        const n = num(v, 0); if (n < 1 || n > 3) continue;
        const id = /^o\d+$/.test(k) ? legacy.o[+k.slice(1)] : /^\d+$/.test(k) ? legacy.q[+k] : null;
        if (id) S.best[id] = Math.max(S.best[id] || 0, n);
      }
    }
    S.chap = RUB2CHAP[o && o.rub] || "pv";
    S.migrated = "v1@" + new Date().toISOString().slice(0, 10);
    return S;
  }

  let S = fresh(), pendingV1 = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) S = sanitize(JSON.parse(raw));
    else { const old = localStorage.getItem(OLD); if (old) { pendingV1 = JSON.parse(old); S = fromV1(pendingV1, null); } }
  } catch (e) { /* stockage indisponible ou illisible : partie en mémoire */ }

  const save = () => { if (pendingV1) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  /* Termine la migration v1 une fois la table chargée (null = table introuvable : étoiles non reprises) */
  function finishV1(legacy) {
    if (!pendingV1) return;
    const keep = { chap: S.chap };
    S = fromV1(pendingV1, legacy); Object.assign(S, keep); pendingV1 = null; save();
  }
  if (!pendingV1) save();

  /* Version d'un chapitre : si elle change, seules les étoiles de CE chapitre sont effacées */
  const own = (chap) => (id) => id.startsWith(chap + "-");
  function syncVersion(chap, v) {
    v = num(v, 1);
    if (S.ver[chap] === v) return false;
    if (S.ver[chap] !== undefined) Object.keys(S.best).filter(own(chap)).forEach((id) => { delete S.best[id]; });
    S.ver[chap] = v; save(); return true;
  }
  /* Étoiles d'un chapitre sans le charger (les ids commencent par l'id du chapitre) */
  const starsOfChap = (chap) => Object.keys(S.best).filter(own(chap)).reduce((n, id) => n + S.best[id], 0);

  return {
    get S() { return S; }, set S(v) { S = sanitize(v); },
    fresh, sanitize, fromV1, save, syncVersion, starsOfChap, finishV1, get pendingV1() { return !!pendingV1; },
    reset() { S = fresh(); save(); },
    exportJSON() { return JSON.stringify({ app: "revimed-progress", schema: 2, date: new Date().toISOString(), data: S }, null, 1); },
    importJSON(txt) {
      const o = JSON.parse(txt);
      if (o && o.app === "revimed-progress" && o.data) S = sanitize(o.data);
      else if (o && ("deck" in o || "rub" in o)) { pendingV1 = o; S = fromV1(o, null); return S; }   // copie brute d'une sauvegarde v1 : app.js termine
      else throw new Error("format");
      save(); return S;
    }
  };
})();
