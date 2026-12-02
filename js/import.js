/* Lecture des cours dans le navigateur : .pptx (zip de XML), PDF (pdf.js copié dans vendor/),
   .txt, .md, texte collé. Chaque cours devient { name, kind, slides:[{ n, title, text, notes, pics, imgOnly, imgs, imgNote }] }.
   imgs (images en base64 pour la lecture visuelle) reste en mémoire / IndexedDB, jamais dans les JSON du dépôt. */
const IMPORT = (() => {
  "use strict";
  const MAX_FILES = 10;
  const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp" };
  const kids = (el, name) => [...(el ? el.children : [])].filter((c) => c.localName === name);
  const kid = (el, name) => kids(el, name)[0] || null;
  const all = (el, name) => (el ? [...el.getElementsByTagName("*")].filter((c) => c.localName === name) : []);
  const attr = (el, name) => { if (!el) return null; for (const a of el.attributes) if (a.localName === name) return a.value; return null; };
  /* r:id (espace de noms « relationships »), à ne pas confondre avec l'attribut id numérique */
  const rid = (el) => { for (const a of el.attributes) if (a.localName === "id" && a.namespaceURI && /relationships/.test(a.namespaceURI)) return a.value; return null; };
  const xml = (t) => new DOMParser().parseFromString(t, "application/xml");
  const norm = (p) => { const out = []; p.split("/").forEach((x) => { if (x === "..") out.pop(); else if (x && x !== ".") out.push(x); }); return out.join("/"); };
  const dir = (p) => p.slice(0, p.lastIndexOf("/") + 1);
  const ext = (n) => (n.split(".").pop() || "").toLowerCase();

  /* Rels d'une partie : Id → { type, target (chemin complet) } */
  async function rels(z, part) {
    const p = dir(part) + "_rels/" + part.slice(dir(part).length) + ".rels", t = await z.text(p), m = new Map();
    if (!t) return m;
    all(xml(t).documentElement, "Relationship").forEach((r) => m.set(r.getAttribute("Id"), { type: r.getAttribute("Type") || "", target: /^[a-z]+:/i.test(r.getAttribute("Target") || "") ? null : norm(dir(part) + r.getAttribute("Target")) }));
    return m;
  }
  const paraText = (p) => {
    let s = "";
    for (const n of p.getElementsByTagName("*")) { if (n.localName === "t" && n.parentElement && (n.parentElement.localName === "r" || n.parentElement.localName === "fld")) s += n.textContent; else if (n.localName === "br") s += "\n"; }
    return s.replace(/[ \t ]+/g, " ").trim();
  };
  const SKIP = ["sldNum", "dt", "ftr", "hdr", "sldImg"];

  /* Texte d'un arbre de formes, dans l'ordre du document (groupes inclus) */
  function shapes(tree, out, size) {
    for (const el of tree.children) {
      const ln = el.localName;
      if (ln === "grpSp") shapes(el, out, size);
      else if (ln === "sp") {
        const ph = all(el, "ph")[0], type = ph ? ph.getAttribute("type") || "body" : "";
        if (SKIP.includes(type)) continue;
        const body = kid(el, "txBody"); if (!body) continue;
        const lines = kids(body, "p").map((p) => { const t = paraText(p); if (!t) return ""; const lvl = +(attr(kid(p, "pPr"), "lvl") || 0); return type === "title" || type === "ctrTitle" ? t : "  ".repeat(lvl) + t; }).filter(Boolean);
        if (!lines.length) continue;
        if ((type === "title" || type === "ctrTitle") && !out.title) out.title = lines.join(" ");
        else out.text.push(lines.join("\n"));
      } else if (ln === "graphicFrame") {
        const tbl = all(el, "tbl")[0];
        if (tbl) out.text.push(kids(tbl, "tr").map((tr) => kids(tr, "tc").map((tc) => kids(kid(tc, "txBody"), "p").map(paraText).filter(Boolean).join(" ")).join(" | ")).join("\n"));
        else if (all(el, "chart").length || all(el, "relIds").length) { out.pics++; out.area += areaOf(el, size); }
      } else if (ln === "pic") {
        out.pics++; out.area += areaOf(el, size);
        const blip = all(el, "blip")[0], id = attr(blip, "embed"); if (id) out.blips.push(id);
      }
    }
  }
  function areaOf(el, size) { const e = all(el, "ext")[0]; if (!e || !size) return 0; return (+e.getAttribute("cx") || 0) * (+e.getAttribute("cy") || 0) / size; }

  async function pptx(buf, name, opt) {
    const z = ZIP.open(buf);
    const presT = await z.text("ppt/presentation.xml"); if (!presT) throw new Error("ppt/presentation.xml absent : ce n'est pas une présentation PowerPoint.");
    const pres = xml(presT).documentElement, prels = await rels(z, "ppt/presentation.xml");
    const sz = all(pres, "sldSz")[0], size = sz ? (+sz.getAttribute("cx")) * (+sz.getAttribute("cy")) : 0;
    const order = all(pres, "sldId").map((s) => prels.get(rid(s))).filter((r) => r && r.target);
    const slides = [];
    for (let i = 0; i < order.length; i++) {
      const part = order[i].target, x = await z.text(part); if (!x) continue;
      const doc = xml(x).documentElement, tree = all(doc, "spTree")[0];
      const hidden = doc.getAttribute("show") === "0";
      const out = { title: "", text: [], pics: 0, area: 0, blips: [] };
      if (tree) shapes(tree, out, size);
      const r = await rels(z, part);
      let notes = "";
      for (const v of r.values()) if (/\/notesSlide$/.test(v.type) && v.target) {
        const nt = await z.text(v.target);
        if (nt) { const o = { title: "", text: [], pics: 0, area: 0, blips: [] }; const nd = xml(nt).documentElement; const ntree = all(nd, "spTree")[0]; if (ntree) shapes(ntree, o, 0); notes = o.text.join("\n").trim(); }
      }
      const text = out.text.join("\n").trim(), n = i + 1;
      const imgOnly = out.pics > 0 && (text.length < 40 || (out.area >= 0.4 && text.length < 200));
      const s = { n, title: out.title, text, notes, pics: out.pics, imgOnly, hidden };
      if (out.pics) {
        s.imgs = []; const bad = [];
        for (const id of out.blips) {
          const rr = r.get(id); if (!rr || !rr.target) continue;
          const e = ext(rr.target);
          if (!MIME[e]) { bad.push(e.toUpperCase()); continue; }
          if (opt && opt.images === false) continue;
          const b = await z.bytes(rr.target); if (b) s.imgs.push(await shrink(b, MIME[e]));
        }
        if (bad.length) s.imgNote = `Image(s) ${[...new Set(bad)].join(", ")} non lisible(s) par Claude : saisis le texte.`;
        if (!s.imgs.length) delete s.imgs;
      }
      slides.push(s);
    }
    if (!slides.length) throw new Error("Aucune diapo trouvée dans ce fichier.");
    return { name, kind: "pptx", slides };
  }

  /* Image → base64, réduite si trop lourde (max ~1600 px, JPEG) pour la lecture visuelle */
  async function shrink(bytes, mime) {
    const blob = new Blob([bytes], { type: mime });
    try {
      if (bytes.length > 900000 && typeof createImageBitmap === "function") {
        const bm = await createImageBitmap(blob), k = Math.min(1, 1600 / Math.max(bm.width, bm.height));
        const c = document.createElement("canvas"); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height);
        return { mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] };
      }
    } catch (e) { /* on garde l'original */ }
    return { mime, data: await b64(blob) };
  }
  const b64 = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1]); fr.onerror = rej; fr.readAsDataURL(blob); });

  /* ---------- PDF ---------- */
  let pdfjs = null;
  async function loadPdfjs() {
    if (pdfjs) return pdfjs;
    const base = new URL("vendor/pdfjs/", document.baseURI).href;
    try { pdfjs = await import(base + "pdf.min.mjs"); } catch (e) { throw new Error("Lecteur PDF indisponible (vendor/pdfjs). Ouvre le site par http(s), pas en file://."); }
    pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    return pdfjs;
  }
  async function pdf(buf, name, opt) {
    const lib = await loadPdfjs(), base = new URL("vendor/pdfjs/", document.baseURI).href;
    const task = lib.getDocument({ data: new Uint8Array(buf), cMapUrl: base + "cmaps/", cMapPacked: true, standardFontDataUrl: base + "standard_fonts/", wasmUrl: base + "wasm/", isEvalSupported: false }), doc = await task.promise;
    const slides = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i), tc = await page.getTextContent();
      const lines = []; let cur = "", y = null;
      tc.items.forEach((it) => {
        if (!("str" in it)) return;
        const yy = Math.round(it.transform[5]);
        if (y !== null && Math.abs(yy - y) > 2 && cur.trim()) { lines.push(cur.trim()); cur = ""; }
        cur += (cur && !cur.endsWith(" ") && it.str && !it.str.startsWith(" ") ? " " : "") + it.str; y = yy;
        if (it.hasEOL) { if (cur.trim()) lines.push(cur.trim()); cur = ""; y = null; }
      });
      if (cur.trim()) lines.push(cur.trim());
      const text = lines.join("\n").replace(/[ \t]+/g, " ").trim();
      const ops = await page.getOperatorList(); let pics = 0;
      for (const f of ops.fnArray) if (f === lib.OPS.paintImageXObject || f === lib.OPS.paintInlineImageXObject || f === lib.OPS.paintImageMaskXObject) pics++;
      const imgOnly = text.length < 40 && pics > 0;
      const s = { n: i, title: "", text, notes: "", pics, imgOnly };
      if (!text && !pics) s.empty = true;
      if (imgOnly && !(opt && opt.images === false)) {
        try {
          const vp = page.getViewport({ scale: Math.min(2, 1600 / page.getViewport({ scale: 1 }).width) });
          const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          await page.render({ canvasContext: c.getContext("2d"), viewport: vp, background: "#fff" }).promise;
          s.imgs = [{ mime: "image/jpeg", data: c.toDataURL("image/jpeg", 0.85).split(",")[1] }];
        } catch (e) { s.imgNote = "Page impossible à convertir en image : saisis le texte."; }
      }
      slides.push(s);
      page.cleanup();
    }
    try { await task.destroy(); } catch (e) {}
    return { name, kind: "pdf", slides };
  }

  /* ---------- Texte (.txt, .md, collé) : découpé en parties numérotées ---------- */
  function plain(text, name, kind) {
    text = String(text).replace(/\r\n?/g, "\n").trim();
    if (!text) throw new Error("Texte vide.");
    let parts = [];
    if (kind === "md" && /^#{1,3}\s/m.test(text)) {
      let cur = null;
      text.split("\n").forEach((l) => { const m = /^(#{1,3})\s+(.*)$/.exec(l); if (m) { if (cur) parts.push(cur); cur = { title: m[2].trim(), lines: [] }; } else { if (!cur) cur = { title: "", lines: [] }; cur.lines.push(l); } });
      if (cur) parts.push(cur);
      parts = parts.map((p) => ({ title: p.title, text: p.lines.join("\n").trim() })).filter((p) => p.title || p.text);
    } else {
      let buf = [];
      text.split(/\n\s*\n/).forEach((blk) => { buf.push(blk.trim()); if (buf.join("\n\n").length > 1500) { parts.push({ title: "", text: buf.join("\n\n") }); buf = []; } });
      if (buf.length) parts.push({ title: "", text: buf.join("\n\n") });
    }
    return { name, kind, slides: parts.map((p, i) => ({ n: i + 1, title: p.title, text: p.text, notes: "", pics: 0, imgOnly: false })) };
  }

  /* Point d'entrée : un File → cours lu, ou erreur explicite */
  async function readFile(file, opt) {
    const e = ext(file.name);
    if (e === "ppt") throw new Error("Ancien format .ppt non lisible dans le navigateur. Ouvre-le dans PowerPoint (ou LibreOffice) et enregistre-le en .pptx ou en PDF.");
    if (e === "pptx") return pptx(await file.arrayBuffer(), file.name, opt);
    if (e === "pdf") return pdf(await file.arrayBuffer(), file.name, opt);
    if (e === "txt" || e === "md" || e === "markdown") return plain(await file.text(), file.name, e === "txt" ? "txt" : "md");
    if (e === "key" || e === "odp") throw new Error(`Format .${e} non géré : exporte-le en .pptx ou en PDF.`);
    throw new Error(`Format .${e} non géré (accepté : .pptx, .pdf, .txt, .md).`);
  }
  /* Texte d'un cours pour Claude, avec repères de diapos */
  function asPrompt(c) {
    const unit = c.kind === "pptx" ? "Diapo" : c.kind === "pdf" ? "Page" : "Partie";
    return c.slides.filter((s) => !s.skip).map((s) => `[${unit} ${s.n}${s.title ? " — " + s.title : ""}]\n${s.text || ""}${s.notes ? `\n[Notes de l'orateur, ${unit.toLowerCase()} ${s.n}]\n${s.notes}` : ""}`).join("\n\n");
  }
  return { MAX_FILES, readFile, pptx, pdf, plain, asPrompt, ext };
})();
