/* Accès aux données : chapitres du dépôt (data/*.json, chargés à la demande) + contenu créé par
   l'utilisateur (IndexedDB, base « revimed »). Un chapitre du dépôt modifié dans le site est gardé
   en « surcharge » locale : la version locale l'emporte, l'original du dépôt reste intact.
   DATA.init() → arbre années > matières > chapitres ; DATA.load(id) → chapitre complet. */
const DATA = (() => {
  "use strict";
  const DB = "revimed", VER = 1;
  let db = null, tree = { years: [], domains: [] }, offline = false, why = "";
  /* Domaines (page d'accueil) : chaque année appartient à un domaine ; « med » par défaut */
  const DOMAINS = [{ id: "med", name: "Médecine", ic: "🩺" }, { id: "info", name: "Informatique", ic: "💻" }, { id: "eco", name: "Économie", ic: "📈" }];
  const cache = new Map(), entries = new Map();     // id → chapitre complet ; id → entrée d'index (+ année, matière)

  const slug = (s) => String(s || "").replace(/œ/g, "oe").replace(/Œ/g, "Oe").replace(/æ/g, "ae").replace(/Æ/g, "Ae").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "x";
  const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------- IndexedDB (promesses) ---------- */
  function open() {
    return new Promise((res) => {
      if (!("indexedDB" in window)) return res(null);
      let rq; try { rq = indexedDB.open(DB, VER); } catch (e) { return res(null); }
      rq.onupgradeneeded = () => {
        const d = rq.result;
        if (!d.objectStoreNames.contains("chapters")) d.createObjectStore("chapters", { keyPath: "id" });
        if (!d.objectStoreNames.contains("jobs")) d.createObjectStore("jobs", { keyPath: "id" });
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    });
  }
  const tx = (store, mode, fn) => new Promise((res, rej) => {
    if (!db) return rej(new Error("IndexedDB indisponible"));
    const t = db.transaction(store, mode), s = t.objectStore(store); let out;
    const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
  const idb = {
    all: (store) => tx(store, "readonly", (s) => s.getAll()).catch(() => []),
    get: (store, id) => tx(store, "readonly", (s) => s.get(id)).catch(() => undefined),
    put: (store, v) => tx(store, "readwrite", (s) => s.put(v)),
    del: (store, id) => tx(store, "readwrite", (s) => s.delete(id))
  };

  /* ---------- Arbre ---------- */
  function place(yearId, yearName, subjId, subjName, entry, dom) {
    let y = tree.years.find((x) => x.id === yearId);
    if (!y) { y = { id: yearId, name: yearName || yearId, domain: dom || "med", subjects: [] }; tree.years.push(y); }
    let s = y.subjects.find((x) => x.id === subjId);
    if (!s) { s = { id: subjId, name: subjName || subjId, chapters: [] }; y.subjects.push(s); }
    const i = s.chapters.findIndex((c) => c.id === entry.id);
    if (i >= 0) s.chapters[i] = Object.assign({}, s.chapters[i], entry); else s.chapters.push(entry);
    entries.set(entry.id, Object.assign({}, entry, { year: y.id, yearName: y.name, subject: s.id, subjectName: s.name, domain: y.domain }));
  }
  function unplace(id) {
    tree.years.forEach((y) => y.subjects.forEach((s) => { s.chapters = s.chapters.filter((c) => c.id !== id); }));
    tree.years.forEach((y) => { y.subjects = y.subjects.filter((s) => s.chapters.length); });
    tree.years = tree.years.filter((y) => y.subjects.length);
    entries.delete(id);
  }
  const sortTree = () => {
    const num = (s) => { const m = /\d+/.exec(s); return m ? +m[0] : 99; };
    tree.years.sort((a, b) => num(a.name) - num(b.name) || a.name.localeCompare(b.name, "fr"));
    tree.years.forEach((y) => y.subjects.sort((a, b) => a.name.localeCompare(b.name, "fr")));
  };
  const entryOf = (ch, extra) => Object.assign({ id: ch.id, title: ch.title, v: ch.v, source: ch.source || "", counts: SCHEMA.counts(ch) }, extra);

  async function init() {
    db = await open();
    try {
      const r = await fetch("data/index.json", { cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const idx = await r.json();
      if (idx.schema !== SCHEMA.VERSION) throw new Error("schéma " + idx.schema);
      if (Array.isArray(idx.domains) && idx.domains.length) tree.domains = idx.domains;
      (idx.years || []).forEach((y) => (y.subjects || []).forEach((s) => (s.chapters || []).forEach((c) => place(y.id, y.name, s.id, s.name, Object.assign({}, c, { repo: true }), y.domain))));
      (idx.years || []).forEach((y) => { const t = tree.years.find((x) => x.id === y.id); if (t && Array.isArray(y.folders)) t.folders = y.folders; });
    } catch (e) {
      offline = true;
      why = location.protocol === "file:" ? "file" : String(e.message || e);
    }
    (await idb.all("chapters")).forEach((rec) => {
      if (!rec || !rec.chapter) return;
      const base = entries.get(rec.id), m = rec.meta || {};
      if (base && base.repo) place(base.year, base.yearName, base.subject, base.subjectName, entryOf(rec.chapter, { repo: true, override: true, file: base.file }), base.domain);
      else place(m.year || "perso", m.yearName || "Mes cours", m.subject || "divers", m.subjectName || "Divers", entryOf(rec.chapter, { user: true }), m.domain);
    });
    if (!tree.domains.length) tree.domains = DOMAINS;
    sortTree();
    return tree;
  }

  async function load(id) {
    if (cache.has(id)) return cache.get(id);
    const e = entries.get(id); if (!e) throw new Error("Chapitre inconnu : " + id);
    let ch = null;
    if (e.user || e.override) { const rec = await idb.get("chapters", id); if (rec) ch = rec.chapter; }
    if (!ch) {
      if (!e.file) throw new Error("Chapitre local introuvable dans ce navigateur");
      const r = await fetch("data/" + e.file, { cache: "no-cache" });
      if (!r.ok) throw new Error("data/" + e.file + " : HTTP " + r.status);
      ch = await r.json();
    }
    const v = SCHEMA.checkChapter(ch);
    if (v.errors.length) { try { console.warn("[données] " + id, v.errors); } catch (x) {} }
    cache.set(id, ch);
    return ch;
  }

  /* Enregistre un chapitre créé ou modifié dans le site (IndexedDB) */
  async function save(ch, meta) {
    const e = entries.get(ch.id), rec = { id: ch.id, chapter: ch, updated: new Date().toISOString(), meta: null };
    if (e && e.repo) rec.meta = { override: true };
    else {
      const m = Object.assign({}, e ? { year: e.year, yearName: e.yearName, subject: e.subject, subjectName: e.subjectName, domain: e.domain } : {}, meta || {});
      rec.meta = { year: m.year || slug(m.yearName), yearName: m.yearName || "Mes cours", subject: m.subject || slug(m.subjectName), subjectName: m.subjectName || "Divers", domain: m.domain || "med" };
    }
    await idb.put("chapters", rec);
    cache.set(ch.id, ch);
    if (e && e.repo) place(e.year, e.yearName, e.subject, e.subjectName, entryOf(ch, { repo: true, override: true, file: e.file }), e.domain);
    else { if (e) unplace(ch.id); place(rec.meta.year, rec.meta.yearName, rec.meta.subject, rec.meta.subjectName, entryOf(ch, { user: true }), rec.meta.domain); }
    sortTree();
  }
  /* Supprime un chapitre local, ou la surcharge locale d'un chapitre du dépôt (retour à l'original) */
  async function remove(id) {
    const e = entries.get(id); if (!e) return;
    await idb.del("chapters", id); cache.delete(id);
    if (e.override) place(e.year, e.yearName, e.subject, e.subjectName, Object.assign({}, e, { override: false }), e.domain);
    else unplace(id);
  }
  /* Nouveau chapitre vide, prêt à recevoir des cours importés */
  function blank(title, sections, axes) {
    let id = slug(title).replace(/_+/g, "_").slice(0, 24) || "chap";
    while (entries.has(id)) id = slug(title).slice(0, 18) + "_" + Math.random().toString(36).slice(2, 5);
    return { schema: SCHEMA.VERSION, id, v: 1, title: String(title).trim(), source: "", sections: sections && sections.length ? sections : ["Cours"],
      axes: axes && axes.length ? axes : ["Définition", "Mécanisme", "Clinique", "Chiffres"], docs: [], cards: [], fiches: { long: null, short: null } };
  }

  /* ---------- Paquet d'échange (sauvegarde, partage, dépôt GitHub) ---------- */
  async function exportPack(ids) {
    const chapters = [];
    for (const id of ids) {
      const ch = await load(id), e = entries.get(id);
      chapters.push({ meta: { year: e.year, yearName: e.yearName, subject: e.subject, subjectName: e.subjectName, domain: e.domain, file: `${e.year}/${e.subject}/${ch.id}.json` }, chapter: ch });
    }
    return JSON.stringify({ app: "revimed-pack", schema: SCHEMA.VERSION, date: new Date().toISOString(), chapters }, null, 1);
  }
  async function importPack(text) {
    let o; try { o = JSON.parse(text); } catch (e) { throw new Error("Fichier JSON illisible."); }
    let list;
    if (o && o.app === "revimed-pack" && Array.isArray(o.chapters)) list = o.chapters;
    else if (o && o.schema === SCHEMA.VERSION && Array.isArray(o.cards)) list = [{ meta: {}, chapter: o }];   // un fichier de chapitre du dépôt
    else throw new Error("Ce fichier n'est ni un paquet de cours ni un chapitre.");
    const report = [];
    for (const it of list) {
      const ch = it && it.chapter, r = SCHEMA.checkChapter(ch);
      if (r.errors.length) { report.push({ id: ch && ch.id, ok: false, errors: r.errors.slice(0, 8) }); continue; }
      await save(ch, it.meta || {});
      report.push({ id: ch.id, title: ch.title, ok: true, warnings: r.warnings.length });
    }
    return report;
  }

  return {
    init, load, save, remove, blank, exportPack, importPack, slug, uid, idb,
    get tree() { return tree; }, get domains() { return tree.domains.length ? tree.domains : DOMAINS; },
    years: (dom) => tree.years.filter((y) => (y.domain || "med") === dom), get offline() { return offline; }, get why() { return why; }, get hasDB() { return !!db; },
    entry: (id) => entries.get(id), has: (id) => entries.has(id), ids: () => [...entries.keys()], cached: (id) => cache.get(id)
  };
})();
