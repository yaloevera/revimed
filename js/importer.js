/* Écran « Importer des cours » : fichiers → diagnostic (diapos en image) → destination et options →
   génération cours par cours (reprise possible) → fusion → relecture élément par élément → enregistrement.
   L'import en cours est gardé dans IndexedDB (magasin « jobs ») : on peut fermer la page et reprendre. */
const IMPORTER = (() => {
  "use strict";
  let host = null, ctx = null, J = null, view = "files", busy = false, ctl = null, manual = null, tab = "cards";
  const files = [];                                          // cours lus, avant lancement
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (s) => host.querySelector(s);
  const base = (n) => String(n).replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();
  const persist = () => (J ? DATA.idb.put("jobs", JSON.parse(JSON.stringify(J))).catch(() => {}) : Promise.resolve());
  const modes = () => [
    AI.mode() === "artifact" && AI.usable() ? ["artifact", "Claude (ton compte, sans clé)"] : null,
    AI.mode() === "key" && AI.usable() ? ["key", "Clé API personnelle"] : null,
    ["manual", "Copier-coller (sans clé) : le site affiche la consigne, tu recolles la réponse de Claude"]].filter(Boolean);

  /* ---------- Entrée ---------- */
  async function open(container, c) {
    host = container; ctx = c; view = "files"; files.length = 0; J = null; manual = null;
    const jobs = await DATA.idb.all("jobs");
    J = jobs.sort((a, b) => (b.created || "").localeCompare(a.created || ""))[0] || null;
    if (J) view = J.stage === "review" ? "review" : "run";
    render();
  }
  function render() {
    if (!host) return;
    host.innerHTML = `<section class="panel imp">${view === "files" ? filesHTML() : view === "run" ? runHTML() : reviewHTML()}</section>`;
    if (view === "review") decorateReview();
  }

  /* ---------- 1. Fichiers ---------- */
  function filesHTML() {
    const tree = DATA.tree, m = modes();
    const imgs = files.flatMap((f, fi) => f.ok ? f.c.slides.filter((s) => s.imgOnly || s.imgNote).map((s) => ({ f, fi, s })) : []);
    return `<h1>Importer des cours</h1>
      <p class="lead">.pptx (de préférence), PDF, .txt, .md ou texte collé · jusqu'à ${IMPORT.MAX_FILES} fichiers. Claude ne se sert que de ces cours.</p>
      <div class="drop" id="drop" tabindex="0" role="button" aria-label="Déposer des fichiers ou cliquer pour choisir">
        <b>Glisse tes fichiers ici</b><span>ou clique pour choisir</span>
        <input type="file" id="impFiles" multiple accept=".pptx,.ppt,.pdf,.txt,.md,.markdown" hidden>
      </div>
      <details class="paste"><summary>Coller du texte</summary>
        <label class="sr" for="pasteName">Titre</label><input id="pasteName" placeholder="Titre du cours" class="inp">
        <label class="sr" for="pasteTxt">Texte</label><textarea id="pasteTxt" rows="6" class="inp" placeholder="Colle le texte du cours ici"></textarea>
        <button type="button" class="try" id="pasteAdd">Ajouter ce texte</button></details>
      ${files.length ? `<h2 class="h">Cours (${files.length})</h2><ol class="flist">${files.map((f, i) => `<li class="${f.ok ? "" : "ko"}">
          <b>${esc(f.name)}</b> ${f.ok ? `<span class="mut">· ${f.c.slides.length} ${GEN.unitOf(f.c).toLowerCase()}${f.c.slides.length > 1 ? "s" : ""}${f.c.slides.some((s) => s.notes) ? " · notes de l'orateur lues" : ""}${f.c.slides.some((s) => s.pics && !s.imgOnly) ? ` · ${f.c.slides.filter((s) => s.pics && !s.imgOnly).length} avec images en plus du texte` : ""}</span>` : `<span class="err">${esc(f.err)}</span>`}
          <button type="button" class="link" data-rm="${i}">Retirer</button></li>`).join("")}</ol>` : ""}
      ${imgs.length ? `<h2 class="h">⚠ Diapos surtout faites d'images (${imgs.length})</h2>
        <p class="mut">Leur contenu n'est pas lisible comme du texte. Choisis pour chacune : lecture visuelle par Claude, saisie à la main, ou ignorer (décision explicite).</p>
        <div class="imgs">${imgs.map(({ f, fi, s }) => { const k = `${fi}-${s.n}`, ch = s.choice || (s.imgs && AI.canVision() ? "vision" : "text");
          return `<div class="imgslide"><div><b>${esc(base(f.name))} — ${GEN.unitOf(f.c)} ${s.n}</b>${s.title ? " · " + esc(s.title) : ""}${s.imgNote ? `<br><span class="err">${esc(s.imgNote)}</span>` : ""}
            ${s.imgs ? `<div class="thumbs">${s.imgs.slice(0, 3).map((im) => `<img alt="Diapo ${s.n}" src="data:${esc(im.mime)};base64,${im.data}">`).join("")}</div>` : ""}</div>
            <div class="ch" role="radiogroup" aria-label="Diapo ${s.n}">
              <label><input type="radio" name="c${k}" value="vision" data-img="${k}"${ch === "vision" ? " checked" : ""}${s.imgs ? "" : " disabled"}> Lecture visuelle${AI.canVision() ? "" : " (copier-coller ou clé API)"}</label>
              <label><input type="radio" name="c${k}" value="text" data-img="${k}"${ch === "text" ? " checked" : ""}> Saisir le texte</label>
              <label><input type="radio" name="c${k}" value="skip" data-img="${k}"${ch === "skip" ? " checked" : ""}> Ignorer</label>
              ${ch === "text" ? `<textarea class="inp" rows="3" data-imgtxt="${k}" placeholder="Texte de la diapo ${s.n}">${esc(s.typed || "")}</textarea>` : ""}</div></div>`; }).join("")}</div>` : ""}
      ${files.some((f) => f.ok) ? destHTML(tree) + `
      <h2 class="h">À générer (par cours)</h2>
      <div class="opts2">
        <label><input type="checkbox" id="wLong" checked> Fiche longue</label>
        <label><input type="checkbox" id="wShort" checked> Fiche courte</label>
        <label>QCM <input type="number" id="wQcm" min="0" max="60" value="15" class="num"></label>
        <label>Questions ouvertes <input type="number" id="wOpen" min="0" max="30" value="5" class="num"></label>
      </div>
      <h2 class="h">Claude</h2>
      <div class="opts2 col">${m.map(([k, n], i) => `<label><input type="radio" name="gmode" value="${k}"${i === 0 ? " checked" : ""}> ${esc(n)}</label>`).join("")}</div>
      ${AI.mode() === "key" && !AI.usable() ? `<p class="mut">Pour la génération automatique, enregistre ta clé API dans Boutique › Correction par IA (modèle de génération : ${esc(AI.genModel)}).</p>` : ""}
      <p class="err" id="impErr" role="alert"></p>
      <button type="button" class="btn wide" id="impGo">Lancer la génération</button>` : ""}
      <p><button type="button" class="link" id="impBack">← Retour</button></p>`;
  }
  function destHTML(tree) {
    const y = DATA.years(ctx.domain || "med"), sel = (id, list, cur, neu) => `<select id="${id}" class="inp">${list.map(([v, n]) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(n)}</option>`).join("")}<option value="__new"${cur === "__new" ? " selected" : ""}>${neu}</option></select>`;
    const st = destState();
    const ys = y.map((x) => [x.id, x.name]), year = y.find((x) => x.id === st.year);
    const ss = year ? year.subjects.map((x) => [x.id, x.name]) : [], subj = year && year.subjects.find((x) => x.id === st.subject);
    const cs = subj ? subj.chapters.map((x) => [x.id, x.title]) : [];
    const chap = st.chap !== "__new" && DATA.cached(st.chap);
    return `<h2 class="h">Ranger dans</h2>
      <div class="dest">
        <label>Année ${sel("dYear", ys, st.year, "Nouvelle année…")}</label>${st.year === "__new" ? `<input id="dYearN" class="inp" placeholder="ex. 3e année" value="${esc(st.yearN || "")}">` : ""}
        <label>Matière ${sel("dSubj", ss, st.subject, "Nouvelle matière…")}</label>${st.subject === "__new" ? `<input id="dSubjN" class="inp" placeholder="ex. Cardiologie" value="${esc(st.subjN || "")}">` : ""}
        <label>Chapitre ${sel("dChap", cs, st.chap, "Nouveau chapitre…")}</label>${st.chap === "__new" ? `<input id="dChapN" class="inp" placeholder="Titre du chapitre" value="${esc(st.chapN || "")}">` : ""}
      </div>
      <h3 class="h3">Partie du chapitre pour chaque cours</h3>
      <div class="secmap">${files.map((f, i) => f.ok ? `<label>${esc(base(f.name))} → <select class="inp" data-sec="${i}">${chap ? chap.sections.map((n, k) => `<option value="${k + 1}"${f.sec === String(k + 1) ? " selected" : ""}>${esc(n)}</option>`).join("") : ""}<option value="new"${!f.sec || f.sec === "new" ? " selected" : ""}>Nouvelle partie « ${esc(f.secName || base(f.name))} »</option></select></label>` : "").join("")}</div>
      ${chap && chap.fiches && (chap.fiches.long || chap.fiches.short) ? `<label class="mut"><input type="checkbox" id="dMerge" checked> Fusionner avec la fiche existante du chapitre (sinon elle est remplacée)</label>` : ""}`;
  }
  let DS = null;
  function destState() {
    if (!DS) {
      const e = ctx.current && DATA.entry(ctx.current);
      DS = e ? { year: e.year, subject: e.subject, chap: e.id } : { year: (DATA.years(ctx.domain || "med")[0] || {}).id || "__new", subject: "__new", chap: "__new" };
    }
    return DS;
  }
  function readDest() {
    const v = (id) => { const el = $("#" + id); return el ? el.value : undefined; };
    if (v("dYear") !== undefined) DS.year = v("dYear");
    if (v("dYearN") !== undefined) DS.yearN = v("dYearN");
    if (v("dSubj") !== undefined) DS.subject = v("dSubj");
    if (v("dSubjN") !== undefined) DS.subjN = v("dSubjN");
    if (v("dChap") !== undefined) DS.chap = v("dChap");
    if (v("dChapN") !== undefined) DS.chapN = v("dChapN");
    host.querySelectorAll("[data-sec]").forEach((s) => { files[+s.dataset.sec].sec = s.value; });
  }

  async function addFiles(list) {
    const arr = [...list];
    const room = IMPORT.MAX_FILES - files.length;
    if (arr.length > room) ctx.say(`Maximum ${IMPORT.MAX_FILES} fichiers par import : ${arr.length - Math.max(room, 0)} ignoré(s).`, 4500);
    for (const f of arr.slice(0, Math.max(room, 0))) {
      const it = { name: f.name, ok: false, err: "Lecture…" }; files.push(it); render();
      try { it.c = await IMPORT.readFile(f); it.ok = true; it.err = ""; it.secName = base(f.name); }
      catch (e) { it.err = e.message || String(e); }
      render();
    }
  }

  /* Vérifie les choix et crée l'import (plan + étapes) */
  async function launch() {
    readDest();
    const err = (m) => { const el = $("#impErr"); if (el) el.textContent = m; };
    const ok = files.filter((f) => f.ok);
    if (!ok.length) return err("Aucun cours lisible.");
    for (const f of ok) for (const s of f.c.slides) if (s.imgOnly || s.imgNote) {
      const ch = s.choice || (s.imgs && AI.canVision() ? "vision" : "text");
      if (ch === "text" && !(s.typed || "").trim()) return err(`${base(f.name)}, ${GEN.unitOf(f.c).toLowerCase()} ${s.n} : saisis son texte, choisis la lecture visuelle, ou « Ignorer ».`);
      if (ch === "vision" && !s.imgs) return err(`${base(f.name)}, ${GEN.unitOf(f.c).toLowerCase()} ${s.n} : pas d'image exploitable pour la lecture visuelle.`);
    }
    const want = { long: $("#wLong").checked, short: $("#wShort").checked, qcm: Math.max(0, Math.min(60, +$("#wQcm").value || 0)), open: Math.max(0, Math.min(30, +$("#wOpen").value || 0)) };
    if (!want.long && !want.short && !want.qcm && !want.open) return err("Coche au moins une chose à générer.");
    const mode = (host.querySelector("[name=gmode]:checked") || {}).value || "manual";
    const d = DS;
    if (d.year === "__new" && !(d.yearN || "").trim()) return err("Nom de la nouvelle année ?");
    if (d.subject === "__new" && !(d.subjN || "").trim()) return err("Nom de la nouvelle matière ?");
    if (d.chap === "__new" && !(d.chapN || "").trim()) return err("Titre du nouveau chapitre ?");
    let chapter;
    if (d.chap !== "__new") chapter = JSON.parse(JSON.stringify(await DATA.load(d.chap)));
    else { chapter = DATA.blank(d.chapN.trim(), []); chapter.sections = []; }
    const yearName = d.year === "__new" ? d.yearN.trim() : (DATA.tree.years.find((y) => y.id === d.year) || {}).name;
    const yr = DATA.tree.years.find((y) => y.id === d.year);
    const subjName = d.subject === "__new" ? d.subjN.trim() : ((yr && yr.subjects.find((s) => s.id === d.subject)) || {}).name;
    const dom = (yr && yr.domain) || ctx.domain || "med";
    const meta = { year: d.year === "__new" ? (dom === "med" ? "" : dom + "_") + DATA.slug(yearName) : d.year, yearName, subject: d.subject === "__new" ? DATA.slug(subjName) : d.subject, subjectName: subjName, domain: dom };
    // documents : un par cours ; texte saisi à la main ajouté à sa diapo
    let k = (chapter.docs || []).length;
    const courses = ok.map((f) => {
      let sec = f.sec && f.sec !== "new" ? +f.sec : null;
      if (!sec) { chapter.sections.push(f.secName || base(f.name)); sec = chapter.sections.length; }
      let docId; do { k++; docId = `${chapter.id}-d${k}`; } while ((chapter.docs || []).some((x) => x.id === docId));
      const slides = f.c.slides.map((s) => {
        const o = { n: s.n, title: s.title || "", text: s.text || "", notes: s.notes || "", images: s.pics || 0 };
        if (s.imgOnly || s.imgNote) {
          const ch = s.choice || (s.imgs && AI.canVision() ? "vision" : "text");
          o.choice = ch;
          if (ch === "text") { o.text = [o.text, "[Saisie manuelle] " + s.typed.trim()].filter(Boolean).join("\n"); o.manual = true; }
          if (ch === "vision") o.imgs = s.imgs;
          if (ch === "skip") o.skipped = true;
        }
        return o;
      });
      return { name: f.name, kind: f.c.kind, sec, docId, slides, steps: {} };
    });
    if (!chapter.sections.length) chapter.sections = ["Cours"];
    const mergeExisting = !!($("#dMerge") && $("#dMerge").checked);
    J = { id: "job-" + Date.now().toString(36), created: new Date().toISOString(), stage: "run", mode, want, meta, isNew: d.chap === "__new",
      chapter, courses, mergeExisting, merge: {}, review: null };
    courses.forEach((c) => {
      if (c.slides.some((s) => s.choice === "vision")) c.steps.vision = { st: "todo" };
      if (want.qcm || want.open) c.steps.cards = { st: "todo" };
      if (want.long) c.steps.long = { st: "todo" };
      if (want.short) c.steps.short = { st: "todo" };
    });
    await persist();
    view = "run"; render(); run();
  }

  /* ---------- 2. Génération ---------- */
  const docOfCourse = (c) => ({ id: c.docId, name: base(c.name), file: c.name, kind: c.kind, sec: c.sec, slides: c.slides.filter((s) => !s.skipped).map((s) => { const o = { n: s.n, title: s.title, text: s.text, notes: s.notes, images: s.images }; if (s.ocr) o.ocr = true; if (s.manual) o.manual = true; return o; }) });
  /* Chapitre de travail : base + documents importés (sert à vérifier les extraits) */
  const draft = () => Object.assign({}, J.chapter, { docs: [...(J.chapter.docs || []), ...J.courses.map(docOfCourse)] });
  const asCourse = (c) => ({ name: c.name, kind: c.kind, slides: c.slides.filter((s) => !s.skipped) });
  const STEP_N = { vision: "Lecture visuelle", cards: "Cartes", long: "Fiche longue", short: "Fiche courte" };

  /* Appel à Claude : automatique, ou copier-coller (attend que tu recolles la réponse) */
  function call(prompt, opt) {
    opt = opt || {};
    if (J.mode === "manual") return new Promise((res, rej) => { manual = { prompt, images: opt.images || null, res, rej, label: opt.label, text: !!opt.text }; render(); });
    ctl = new AbortController();
    return AI.generate(prompt, { signal: ctl.signal, images: opt.images, maxTokens: opt.maxTokens });
  }

  async function runStep(c, kind) {
    const s = c.steps[kind]; s.st = "run"; s.err = ""; render();
    try {
      if (kind === "vision") {
        for (const sl of c.slides.filter((x) => x.choice === "vision" && !x.ocr)) {
          const t = await call(GEN.promptVision(asCourse(c), sl), { images: sl.imgs, label: `${base(c.name)} — transcription ${GEN.unitOf(c).toLowerCase()} ${sl.n}`, text: true, maxTokens: 4000 });
          const clean = String(t || "").trim(); if (!clean) throw { message: "Transcription vide." };
          sl.text = [sl.text, "[Transcription de l'image] " + clean].filter(Boolean).join("\n"); sl.ocr = true; delete sl.imgs;
          await persist();
        }
      } else {
        const course = asCourse(c), ch = draft(), cx = { chap: J.chapter.id, sec: c.sec, doc: c.docId, axes: ch.axes.length, chapter: ch };
        if (c.slides.some((x) => x.choice === "vision" && !x.ocr)) throw { message: "Lecture visuelle à terminer d'abord." };
        const prompt = kind === "cards" ? GEN.promptCards(course, J.want.qcm, J.want.open, ch.axes) : GEN.promptFiche(course, kind);
        const obj = GEN.extractJSON(await call(prompt, { label: `${base(c.name)} — ${STEP_N[kind]}` }));
        if (kind === "cards") s.res = GEN.toCards(obj, cx);
        else s.res = GEN.toBlocks(obj, cx, () => c.docId);
      }
      s.st = "ok";
    } catch (e) {
      s.st = "err"; s.err = e && e.code ? AI.why(e) + (e.message && e.code === "invalid_json" ? " (" + e.message + ")" : "") : (e && e.message) || String(e);
    }
    manual = null; ctl = null; await persist(); render();
  }
  function needMerge(fmt) { return J.want[fmt] && (J.courses.length > 1 || (J.mergeExisting && J.chapter.fiches && J.chapter.fiches[fmt])); }
  async function runMerge(fmt) {
    const m = J.merge[fmt] = J.merge[fmt] || {}; m.st = "run"; m.err = ""; render();
    try {
      const inputs = J.courses.filter((c) => c.steps[fmt] && c.steps[fmt].res).map((c) => ({ cours: base(c.name), doc: c.docId, blocks: c.steps[fmt].res.map((b) => Object.assign({}, b, b.src ? { doc: b.src.doc, slide: b.src.slide, quote: b.src.quote } : {}, { src: undefined })) }));
      if (J.mergeExisting && J.chapter.fiches && J.chapter.fiches[fmt]) inputs.unshift({ cours: "Fiche existante", blocks: J.chapter.fiches[fmt].blocks.map((b) => Object.assign({}, b, b.src ? { doc: b.src.doc, slide: b.src.slide, quote: b.src.quote } : {}, { src: undefined })) });
      const docs = new Set(draft().docs.map((d) => d.id));
      const obj = GEN.extractJSON(await call(GEN.promptMerge(inputs, fmt), { label: `Fusion — fiche ${fmt === "long" ? "longue" : "courte"}` }));
      m.res = secs(GEN.toBlocks(obj, { sec: null }, (r) => (docs.has(r.doc) ? r.doc : "")));
      m.st = "ok";
    } catch (e) { m.st = "err"; m.err = e && e.code ? AI.why(e) + (e.message && e.code === "invalid_json" ? " (" + e.message + ")" : "") : (e && e.message) || String(e); }
    manual = null; ctl = null; await persist(); render();
  }
  /* Section d'un titre h2 fusionné : celle du document du premier bloc qui le suit */
  function secs(blocks) {
    const ch = draft();
    blocks.forEach((b, i) => { if (b.k !== "h2") return; const nx = blocks.slice(i + 1).find((x) => x.k === "h2" ? true : x.src && x.src.doc); const d = nx && nx.src && ch.docs.find((x) => x.id === nx.src.doc); if (d && d.sec) b.sec = d.sec; });
    return blocks;
  }
  async function run() {
    if (busy || !J) return; busy = true;
    try {
      for (const c of J.courses) for (const k of ["vision", "cards", "long", "short"]) {
        if (!J || view !== "run") return;
        if (c.steps[k] && (c.steps[k].st === "todo" || c.steps[k].st === "run")) {
          if (k !== "vision" && c.steps.vision && c.steps.vision.st !== "ok") continue;
          await runStep(c, k);
        }
      }
      const allOk = J.courses.every((c) => Object.values(c.steps).every((s) => s.st === "ok"));
      if (allOk) for (const fmt of ["long", "short"]) if (needMerge(fmt) && (!J.merge[fmt] || J.merge[fmt].st === "todo" || J.merge[fmt].st === "run")) await runMerge(fmt);
    } finally { busy = false; render(); }
  }
  const stIcon = { todo: "○", run: "◌", ok: "✓", err: "✗" };
  function runHTML() {
    const steps = J.courses.flatMap((c, ci) => Object.keys(c.steps).map((k) => ({ c, ci, k, s: c.steps[k] })));
    const done = steps.filter((x) => x.s.st === "ok").length, failed = steps.filter((x) => x.s.st === "err");
    const merges = ["long", "short"].filter(needMerge);
    const allOk = !failed.length && done === steps.length && merges.every((f) => J.merge[f] && J.merge[f].st === "ok");
    return `<h1>Génération</h1>
      <p class="lead">${esc(J.chapter.title)} · ${J.courses.length} cours · ${J.mode === "manual" ? "copier-coller" : "Claude automatique"}</p>
      <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${steps.length + merges.length}" aria-valuenow="${done}"><i style="width:${((done + merges.filter((f) => J.merge[f] && J.merge[f].st === "ok").length) / (steps.length + merges.length) * 100).toFixed(1)}%"></i></div>
      <ol class="steps">${J.courses.map((c, ci) => `<li><b>${esc(base(c.name))}</b><ul>${Object.keys(c.steps).map((k) => { const s = c.steps[k];
          return `<li class="st-${s.st}"><span aria-hidden="true">${stIcon[s.st]}</span> ${STEP_N[k]}${s.st === "ok" && s.res ? ` · ${k === "cards" ? s.res.length + " cartes" : s.res.length + " blocs"}` : ""}${s.st === "run" ? " · en cours…" : ""}
            ${s.st === "err" ? `<span class="err"> ${esc(s.err)}</span> <button type="button" class="try" data-retry="${ci}:${k}">Réessayer ce cours</button>` : ""}</li>`; }).join("")}</ul></li>`).join("")}
        ${merges.map((f) => { const m = J.merge[f] || { st: "todo" }; return `<li><b>Fusion · fiche ${f === "long" ? "longue" : "courte"}</b> <span class="st-${m.st}">${stIcon[m.st]}</span>${m.st === "err" ? ` <span class="err">${esc(m.err)}</span> <button type="button" class="try" data-remerge="${f}">Réessayer</button> <button type="button" class="link" data-naive="${f}">Fusion simple sans Claude</button>` : ""}</li>`; }).join("")}</ol>
      ${manual ? manualHTML() : ""}
      ${busy && !manual ? `<p><button type="button" class="link" id="impStop">Arrêter</button></p>` : ""}
      ${!busy && !allOk && !failed.length ? `<button type="button" class="btn" id="impResume">Reprendre</button>` : ""}
      ${allOk ? `<button type="button" class="btn wide" id="impReview">Relire et valider</button>` : ""}
      <p class="imp-foot"><button type="button" class="link" id="impAbandon">Abandonner cet import</button> · <button type="button" class="link" id="impBack">← Retour (l'import reste en attente)</button></p>`;
  }
  function manualHTML() {
    const m = manual;
    return `<div class="manual" role="region" aria-label="Copier-coller">
      <h2 class="h">${esc(m.label || "Étape")}</h2>
      <ol class="mut"><li>Copie la consigne et colle-la dans une conversation avec Claude${m.images ? ", en joignant les images ci-dessous" : ""}.</li><li>Colle ici sa réponse ${m.text ? "(texte)" : "(objet JSON)"}.</li></ol>
      ${m.images ? `<div class="thumbs">${m.images.map((im, i) => `<a download="diapo-${i + 1}.${im.mime.split("/")[1]}" href="data:${esc(im.mime)};base64,${im.data}"><img alt="Image ${i + 1}" src="data:${esc(im.mime)};base64,${im.data}"></a>`).join("")}</div><p class="mut">Clique sur une image pour la télécharger.</p>` : ""}
      <label class="sr" for="mPrompt">Consigne</label><textarea id="mPrompt" class="inp mono" rows="8" readonly>${esc(m.prompt)}</textarea>
      <button type="button" class="try" id="mCopy">Copier la consigne</button>
      <label class="sr" for="mAns">Réponse de Claude</label><textarea id="mAns" class="inp mono" rows="8" placeholder="Colle ici la réponse de Claude"></textarea>
      <button type="button" class="btn" id="mOk">Valider cette réponse</button></div>`;
  }

  /* ---------- 3. Relecture ---------- */
  function buildReview() {
    const ch = draft(), cards = GEN.dedupeCards(J.courses.flatMap((c) => (c.steps.cards && c.steps.cards.res) || []));
    const R = { cards: cards.map((c) => { const x = GEN.check(c, ch); return { card: c, keep: x._v.found && !x._v.errors.length }; }), fiches: {} };
    ["long", "short"].forEach((f) => {
      if (!J.want[f]) return;
      const blocks = needMerge(f) ? (J.merge[f] && J.merge[f].res) || [] : ((J.courses[0].steps[f] && J.courses[0].steps[f].res) || []);
      R.fiches[f] = { keepAll: true, blocks: blocks.map((b) => ({ b, keep: GEN.blockVerdict(b, ch) === true })) };
    });
    J.review = R; J.stage = "review";
  }
  function reviewHTML() {
    const R = J.review, ch = draft(), nk = R.cards.filter((x) => x.keep).length;
    const tabs = [["cards", `Cartes (${nk}/${R.cards.length})`], ...Object.keys(R.fiches).map((f) => [f, `Fiche ${f === "long" ? "longue" : "courte"}`])];
    if (!tabs.some((t) => t[0] === tab)) tab = tabs[0][0];
    let body = "";
    if (tab === "cards") {
      body = `<p class="mut">✓ = extrait retrouvé dans le cours. Les cartes non vérifiées sont décochées : corrige l'extrait ou supprime-les.</p>
        <p><button type="button" class="try" id="rAllOk">Cocher toutes les cartes vérifiées</button> <button type="button" class="link" id="rDropBad">Supprimer les non vérifiées</button></p>
        <ol class="rcards">${R.cards.map((x, i) => cardHTML(x, i, ch)).join("")}</ol>`;
    } else {
      const F = R.fiches[tab], f = { format: tab, title: "Générée à partir de tes cours", date: new Date().toISOString().slice(0, 10), blocks: F.blocks.map((x) => x.b) };
      const bad = F.blocks.filter((x) => GEN.blockVerdict(x.b, ch) !== true).length;
      body = `<p class="mut">${bad ? `${bad} bloc(s) sans extrait vérifié, encadrés en rouge et retirés par défaut.` : "Tous les blocs ont un extrait vérifié."} Coche/décoche chaque bloc ; tu pourras aussi modifier la fiche après l'enregistrement (mode Fiche › Modifier).</p>
        <label><input type="checkbox" id="rFicheOn"${F.keepAll ? " checked" : ""}> Enregistrer cette fiche${J.chapter.fiches && J.chapter.fiches[tab] ? (needMerge(tab) && J.mergeExisting ? " (fusionnée avec l'existante)" : " (remplace l'existante)") : ""}</label>
        <div class="rfiche">${FICHE.render(f, ch)}</div>`;
    }
    return `<h1>Relecture</h1><p class="lead">${esc(J.chapter.title)} — rien n'est enregistré avant « Enregistrer ».</p>
      <div class="axes" role="tablist">${tabs.map(([k, n]) => `<button type="button" role="tab" class="axe${tab === k ? " on" : ""}" aria-selected="${tab === k}" data-rtab="${k}">${esc(n)}</button>`).join("")}</div>
      ${body}
      <div class="rsave"><button type="button" class="btn wide" id="rSave">Enregistrer dans « ${esc(J.chapter.title)} »</button>
      <p class="imp-foot"><button type="button" class="link" id="impAbandon">Abandonner cet import</button> · <button type="button" class="link" id="impBack">← Retour (relecture gardée)</button></p></div>`;
  }
  function cardHTML(x, i, ch) {
    const c = x.card, v = GEN.check(c, ch)._v, unit = (ch.docs.find((d) => d.id === c.source.doc) || {}).kind === "pdf" ? "page" : "diapo";
    const st = v.found && !v.errors.length ? `<span class="ok">✓ extrait vérifié</span>` : `<span class="err">✗ ${esc((v.errors[0] || "extrait introuvable dans le cours").replace(/^carte [^:]+ : /, ""))}</span>`;
    const f = (k, val, rows, lab) => `<label class="rf"><span>${lab}</span><textarea class="inp" rows="${rows || 1}" data-cf="${i}:${k}">${esc(val)}</textarea></label>`;
    return `<li class="rcard${x.keep ? "" : " off"}"><div class="rhead"><label><input type="checkbox" data-keep="${i}"${x.keep ? " checked" : ""}> ${c.type === "qcm" ? (SCHEMA.isMulti(c) ? `QCM multiple (${c.n} justes)` : "QCM") : "Ouverte"} · ${esc(ch.sections[c.c - 1] || "")} · ${esc(ch.axes[c.t - 1] || "")}</label> ${st}
        <button type="button" class="link" data-del="${i}">Supprimer</button></div>
      ${f("q", c.q, 2, "Question")}
      ${c.type === "qcm" ? c.o.map((o, k) => f("o" + k, o, 1, k < SCHEMA.goods(c) ? "✔ Bonne réponse" : "✘ Distracteur")).join("") + f("h", c.h, 1, "Indice") + f("e", c.e, 2, "Explication")
        : f("a", c.a.join("\n"), Math.min(8, c.a.length + 1), "Points attendus (un par ligne)") + f("h", c.h, 1, "Indice")}
      ${f("quote", c.source.quote, 2, `Extrait du cours (${unit} ${c.source.slide == null ? "?" : c.source.slide})`)}
      ${v.warnings.length ? `<p class="warn">⚠ ${v.warnings.map(esc).join(" · ")}</p>` : ""}</li>`;
  }
  /* Encadre en rouge les blocs non vérifiés et ajoute une case par bloc */
  function decorateReview() {
    if (tab === "cards" || !J.review.fiches[tab]) return;
    const ch = draft(), F = J.review.fiches[tab];
    host.querySelectorAll(".rfiche [data-i]").forEach((el) => {
      const i = +el.dataset.i, x = F.blocks[i]; if (!x) return;
      const v = GEN.blockVerdict(x.b, ch);
      if (v !== true) el.classList.add("rbad");
      if (!x.keep) el.classList.add("off");
      const lab = document.createElement("label"); lab.className = "rkeep no-print";
      lab.innerHTML = `<input type="checkbox" data-bkeep="${i}"${x.keep ? " checked" : ""}> garder${v !== true ? ` <span class="err">(${esc(v)})</span>` : ""}`;
      el.prepend(lab);
    });
  }
  function editCard(i, k, val) {
    const c = J.review.cards[i].card;
    if (k === "q" || k === "h" || k === "e") c[k] = val.trim();
    else if (/^o\d$/.test(k)) c.o[+k[1]] = val.trim();
    else if (k === "a") c.a = val.split("\n").map((x) => x.trim()).filter(Boolean);
    else if (k === "quote") c.source.quote = val.trim();
  }

  async function save() {
    const R = J.review, ch = JSON.parse(JSON.stringify(J.chapter));
    const d = draft();
    ch.docs = d.docs.map((x) => JSON.parse(JSON.stringify(x)));
    const keep = R.cards.filter((x) => x.keep).map((x) => x.card);
    const bad = keep.filter((c) => { const v = GEN.check(c, d)._v; return !v.found || v.errors.length; });
    if (bad.length) { ctx.say(`${bad.length} carte(s) cochée(s) sans extrait vérifié : corrige-les ou décoche-les.`, 5000); return; }
    ch.cards = [...(ch.cards || []), ...keep.map((c) => JSON.parse(JSON.stringify(c)))];
    ch.fiches = ch.fiches || { long: null, short: null };
    for (const f of Object.keys(R.fiches)) {
      const F = R.fiches[f]; if (!F.keepAll) continue;
      const blocks = F.blocks.filter((x) => x.keep && GEN.blockVerdict(x.b, d) === true).map((x) => x.b);
      if (blocks.length) ch.fiches[f] = { format: f, title: "Générée à partir de tes cours", date: new Date().toISOString().slice(0, 10), blocks };
    }
    ch.source = [ch.source, ...J.courses.map((c) => c.name)].filter(Boolean).join(" · ").slice(0, 400);
    const r = SCHEMA.checkChapter(ch);
    if (r.errors.length) { ctx.say("Enregistrement refusé : " + r.errors[0], 6000); return; }
    try { await DATA.save(ch, J.meta); } catch (e) { ctx.say("Enregistrement impossible : " + (e.message || e), 6000); return; }
    await DATA.idb.del("jobs", J.id).catch(() => {});
    const id = ch.id; J = null;
    ctx.say(`Enregistré : ${keep.length} carte(s)${Object.keys(R.fiches).length ? " et la fiche" : ""}.`, 4000);
    ctx.after(id);
  }

  /* ---------- Événements ---------- */
  async function onClick(e) {
    const t = e.target.closest("button, [data-rtab], #drop"); if (!t || !host || !host.contains(t)) return;
    if (t.id === "drop") return $("#impFiles").click();
    if (t.id === "impBack") return ctx.back();
    if (t.dataset.rm !== undefined) { files.splice(+t.dataset.rm, 1); return render(); }
    if (t.id === "pasteAdd") {
      const txt = $("#pasteTxt").value, name = ($("#pasteName").value || "Texte collé").trim();
      if (!txt.trim()) return ctx.say("Colle d'abord du texte.");
      if (files.length >= IMPORT.MAX_FILES) return ctx.say(`Maximum ${IMPORT.MAX_FILES} cours par import.`);
      try { const c = IMPORT.plain(txt, name, "paste"); files.push({ name, ok: true, c, secName: name }); } catch (x) { ctx.say(x.message); }
      return render();
    }
    if (t.id === "impGo") return launch();
    if (t.id === "impStop") { if (ctl) ctl.abort(); if (manual) manual.rej({ code: "cancelled" }); return; }
    if (t.id === "impResume") return run();
    if (t.dataset.retry) { const [ci, k] = t.dataset.retry.split(":"); J.courses[+ci].steps[k].st = "todo"; if (k === "vision") Object.keys(J.courses[+ci].steps).forEach((x) => { if (J.courses[+ci].steps[x].st === "err") J.courses[+ci].steps[x].st = "todo"; }); await persist(); return run(); }
    if (t.dataset.remerge) { J.merge[t.dataset.remerge].st = "todo"; await persist(); return run(); }
    if (t.dataset.naive) {
      const f = t.dataset.naive, lists = J.courses.map((c) => (c.steps[f] && c.steps[f].res) || []);
      if (J.mergeExisting && J.chapter.fiches && J.chapter.fiches[f]) lists.unshift(J.chapter.fiches[f].blocks);
      J.merge[f] = { st: "ok", res: GEN.naiveMerge(lists), naive: true }; await persist();
      ctx.say("Fusion simple : doublons exacts retirés, contradictions NON détectées.", 5000); return render();
    }
    if (t.id === "impReview") { buildReview(); await persist(); view = "review"; return render(); }
    if (t.id === "impAbandon") {
      if (!t.dataset.arm) { t.dataset.arm = "1"; t.textContent = "Tout abandonner ? Clique encore"; setTimeout(() => { if (t.isConnected) { delete t.dataset.arm; t.textContent = "Abandonner cet import"; } }, 3500); return; }
      if (ctl) ctl.abort(); if (manual) manual.rej({ code: "cancelled" });
      await DATA.idb.del("jobs", J.id).catch(() => {}); J = null; view = "files"; files.length = 0; return render();
    }
    if (t.id === "mCopy") { const ta = $("#mPrompt"); ta.select(); try { await navigator.clipboard.writeText(ta.value); ctx.say("Consigne copiée."); } catch (x) { document.execCommand("copy"); ctx.say("Consigne sélectionnée : Ctrl+C si besoin."); } return; }
    if (t.id === "mOk") { const v = $("#mAns").value; if (!v.trim()) return ctx.say("Colle d'abord la réponse de Claude."); const m = manual; manual = null; m.res(v); return; }
    if (t.dataset.rtab) { tab = t.dataset.rtab; return render(); }
    if (t.id === "rAllOk") { const d = draft(); J.review.cards.forEach((x) => { const v = GEN.check(x.card, d)._v; x.keep = v.found && !v.errors.length; }); await persist(); return render(); }
    if (t.id === "rDropBad") { const d = draft(); J.review.cards = J.review.cards.filter((x) => { const v = GEN.check(x.card, d)._v; return v.found && !v.errors.length; }); await persist(); return render(); }
    if (t.dataset.del !== undefined) { J.review.cards.splice(+t.dataset.del, 1); await persist(); return render(); }
    if (t.id === "rSave") return save();
  }
  async function onChange(e) {
    const t = e.target; if (!host || !host.contains(t)) return;
    if (t.id === "impFiles") { await addFiles(t.files); t.value = ""; return; }
    if (t.dataset.img) { const [fi, n] = t.dataset.img.split("-"); const s = files[+fi].c.slides.find((x) => x.n === +n); s.choice = t.value; readDest(); return render(); }
    if (t.dataset.imgtxt) { const [fi, n] = t.dataset.imgtxt.split("-"); files[+fi].c.slides.find((x) => x.n === +n).typed = t.value; return; }
    if (["dYear", "dSubj", "dChap"].includes(t.id)) {
      readDest();
      if (t.id === "dYear") { DS.subject = "__new"; DS.chap = "__new"; const y = DATA.tree.years.find((x) => x.id === DS.year); if (y && y.subjects[0]) { DS.subject = y.subjects[0].id; DS.chap = "__new"; } }
      if (t.id === "dSubj") DS.chap = "__new";
      if (t.id === "dChap" && DS.chap !== "__new") { try { await DATA.load(DS.chap); } catch (x) {} files.forEach((f) => { f.sec = "new"; }); }
      return render();
    }
    if (t.dataset.keep !== undefined) { J.review.cards[+t.dataset.keep].keep = t.checked; await persist(); return render(); }
    if (t.dataset.bkeep !== undefined) { J.review.fiches[tab].blocks[+t.dataset.bkeep].keep = t.checked; await persist(); return render(); }
    if (t.id === "rFicheOn") { J.review.fiches[tab].keepAll = t.checked; await persist(); return; }
    if (t.dataset.cf) { const [i, k] = t.dataset.cf.split(":"); editCard(+i, k, t.value); await persist(); return render(); }
  }
  function bind(root) {
    root.addEventListener("click", onClick);
    root.addEventListener("change", onChange);
    root.addEventListener("input", (e) => { const t = e.target; if (t.dataset && t.dataset.imgtxt) { const [fi, n] = t.dataset.imgtxt.split("-"); files[+fi].c.slides.find((x) => x.n === +n).typed = t.value; } });
    root.addEventListener("keydown", (e) => { if (e.target.id === "drop" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); $("#impFiles").click(); } });
    root.addEventListener("dragover", (e) => { const d = e.target.closest && e.target.closest("#drop"); if (d) { e.preventDefault(); d.classList.add("over"); } });
    root.addEventListener("dragleave", (e) => { const d = e.target.closest && e.target.closest("#drop"); if (d) d.classList.remove("over"); });
    root.addEventListener("drop", (e) => { const d = e.target.closest && e.target.closest("#drop"); if (!d) return; e.preventDefault(); d.classList.remove("over"); if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); });
  }
  return { open, bind, get active() { return !!host; }, close() { host = null; if (ctl) ctl.abort(); if (manual) { const m = manual; manual = null; m.rej({ code: "cancelled" }); } }, _state: () => ({ J, files, view, manual }) };
})();
