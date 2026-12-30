/* Fiches de révision : rendu HTML sûr, code couleur + légende, export HTML autonome / PDF (impression),
   édition bloc par bloc, lien carte → passage de la fiche. Tout le texte passe par esc().
   Le code couleur n'est jamais seul porteur du sens : chaque encadré a une étiquette texte et un
   style de bordure différent, lisibles en noir et blanc. */
const FICHE = (() => {
  "use strict";
  const C = SCHEMA.CATS;
  const TAG = { def: "DÉF", val: "VAL", meca: "MÉCA", clin: "CLIN", piege: "PIÈGE", mnemo: "MNÉMO", note: "NB", conflict: "⇄ COURS" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* Mise en forme minimale : **gras**, retours à la ligne. Rien d'autre n'est interprété. */
  const inl = (s) => esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");

  const CSS = `
.fiche{--f-ink:#15202b;--f-mut:#55606b;--f-line:#cfd6dd;--f-paper:#fff;
 --c-def:#1d5fb4;--b-def:#e8f0fb;--c-val:#6b3fb0;--b-val:#f1ebfa;--c-meca:#1c7a4a;--b-meca:#e6f4ec;--c-clin:#b3362b;--b-clin:#fbeae8;
 --c-piege:#a35a00;--b-piege:#fdf1e1;--c-mnemo:#a8327a;--b-mnemo:#fbe9f4;--c-note:#4a5561;--b-note:#f0f2f4;--c-conflict:#7a6400;--b-conflict:#fff7cc;
 background:var(--f-paper);color:var(--f-ink);font:15px/1.45 "Segoe UI",system-ui,-apple-system,Roboto,Arial,sans-serif;padding:18px 16px 28px;border-radius:14px;max-width:900px;margin:0 auto;text-align:left}
.fiche *{box-sizing:border-box}
.fiche h1{font-size:1.45rem;margin:0 0 4px;line-height:1.2}
.fiche .f-meta{color:var(--f-mut);font-size:.82rem;margin:0 0 10px}
.fiche h2{font-size:1.12rem;margin:20px 0 8px;padding:5px 10px;border-radius:8px;background:var(--f-ink);color:#fff;line-height:1.25;break-after:avoid;page-break-after:avoid}
.fiche h3{font-size:1rem;margin:14px 0 6px;padding-bottom:3px;border-bottom:2px solid var(--f-line);break-after:avoid;page-break-after:avoid}
.fiche ul{margin:4px 0 8px;padding-left:20px}.fiche li{margin:1px 0}
.fiche b{font-weight:700}
.fb{position:relative;margin:8px 0;padding:7px 10px 7px 12px;border-left:5px solid var(--c);background:var(--b);border-radius:0 8px 8px 0;break-inside:avoid;page-break-inside:avoid}
.fb>ul{margin:2px 0 0}
.ft{display:inline-block;font:700 .68rem/1.4 system-ui,sans-serif;letter-spacing:.04em;padding:0 6px;margin-right:6px;border:1.5px solid var(--c);border-radius:4px;color:var(--c);background:#fff;vertical-align:1px}
.hc{font:italic 600 .7rem/1 system-ui,sans-serif;color:var(--f-mut);margin:0 6px 0 0}
.k-def{--c:var(--c-def);--b:var(--b-def)}
.k-val{--c:var(--c-val);--b:var(--b-val);border-left-style:double;border-left-width:7px}
.k-meca{--c:var(--c-meca);--b:var(--b-meca);border-left-style:dashed}
.k-clin{--c:var(--c-clin);--b:var(--b-clin);border-left-width:8px}
.k-piege{--c:var(--c-piege);--b:var(--b-piege);border-left-style:dotted;border-left-width:7px}
.k-mnemo{--c:var(--c-mnemo);--b:var(--b-mnemo);border-left-style:groove;border-left-width:7px}
.k-note{--c:var(--c-note);--b:var(--b-note)}
.k-conflict{--c:var(--c-conflict);--b:var(--b-conflict);border:2px dashed var(--c);border-radius:8px}
ul.fli{list-style:none;padding-left:0}ul.fli>li{position:relative;padding-left:16px}ul.fli>li::before{content:"▸";position:absolute;left:2px;color:var(--c,#55606b)}
ul.fli.kk{border-left:4px solid var(--c);padding:3px 0 3px 8px;background:var(--b)}
.ftw{margin:8px 0 10px;overflow-x:auto;-webkit-overflow-scrolling:touch}
.fiche table{border-collapse:collapse;width:100%;font-size:.9rem;break-inside:auto}
.fiche caption{text-align:left;font-weight:700;padding:0 0 4px;font-size:.9rem}
.fiche th,.fiche td{border:1px solid var(--f-line);padding:5px 7px;vertical-align:top;text-align:left}
.fiche thead th{background:#e9edf1;font-weight:700}
.fiche tbody th{background:#f6f8fa;font-weight:700}
.fiche tr{break-inside:avoid;page-break-inside:avoid}
.fiche thead{display:table-header-group}
.ftw.kk table{border-left:4px solid var(--c)}
.refs{font-size:.82rem;margin:4px 0 0;padding-left:18px}
.fimg{display:inline-block;box-sizing:border-box;vertical-align:top;width:calc(50% - 8px);margin:4px 2px;padding:6px;border:1px solid var(--f-line);border-radius:8px;background:#fff;color:#000;text-align:center;break-inside:avoid;page-break-inside:avoid}
.fimg.wide{width:calc(100% - 4px)}
.fimg figcaption{font-weight:700;font-size:.9rem;margin:0 0 4px}
.fimg img{display:block;width:100%;height:auto;max-height:440px;object-fit:contain;margin:0 auto}
.legend{display:flex;flex-wrap:wrap;gap:5px 10px;margin:0 0 12px;padding:8px 10px;border:1px solid var(--f-line);border-radius:10px;font-size:.78rem}
.legend span{display:inline-flex;align-items:center}
.f-src{font-size:.75rem;color:var(--f-mut);margin-top:16px;border-top:1px solid var(--f-line);padding-top:6px}
.fiche .hit{outline:3px solid #f2a900;outline-offset:2px;animation:fhit 2.4s ease-out}
@keyframes fhit{0%{background:#fff3c4}100%{}}
@media (max-width:560px){
 .fiche{padding:14px 10px 22px;font-size:14.5px}
 .fimg{width:100%;margin:4px 0}
 .fiche table.ftab thead{display:none}
 .fiche table.ftab,.fiche table.ftab tbody,.fiche table.ftab tr,.fiche table.ftab td,.fiche table.ftab th{display:block;width:100%}
 .fiche table.ftab tr{border:1px solid var(--f-line);border-radius:8px;margin:0 0 8px;padding:4px 0;background:#fff}
 .fiche table.ftab td,.fiche table.ftab th{border:0;border-bottom:1px dotted var(--f-line);padding:3px 8px}
 .fiche table.ftab td:last-child{border-bottom:0}
 .fiche table.ftab td[data-l]::before{content:attr(data-l) " : ";font-weight:700;color:var(--f-mut)}
 .fiche table.ftab tbody th{background:#eef2f6}
 .fiche table.ftab caption{display:block;width:100%}
}
@media print{
 @page{margin:12mm 11mm}
 .fiche{max-width:none;padding:0;font-size:10.5pt;border-radius:0}
 .fiche h2{background:none!important;color:#000;border:2px solid #000}
 .fb,.legend,.fiche table,.fiche thead th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
 .ftw{overflow:visible}
 .fiche table.ftab thead{display:table-header-group}
 .fiche .hit{outline:0;animation:none}
 .no-print{display:none!important}
}`;
  (function inject() { if (typeof document === "undefined" || document.getElementById("ficheCSS")) return; const st = document.createElement("style"); st.id = "ficheCSS"; st.textContent = CSS; document.head.appendChild(st); })();

  const docName = (opt, id) => { const d = opt && opt.ch && (opt.ch.docs || []).find((x) => x.id === id); return d ? d.name || d.file || id : id; };
  const tagHTML = (k, hc) => `<span class="ft" title="${esc(C[k] ? C[k].n : k)}">${esc(TAG[k] || k)}</span>${hc ? '<span class="hc">hors cours</span>' : ""}`;
  const items = (arr) => `<ul>${arr.map((x) => `<li>${inl(x)}</li>`).join("")}</ul>`;
  const legendHTML = () => `<div class="legend" aria-label="Légende du code couleur">${Object.keys(TAG).map((k) => `<span style="--c:var(--c-${k})">${tagHTML(k)}${esc(C[k].n)}</span>`).join("")}</div>`;

  /* Une table : en-têtes répétés à l'impression, lignes empilées sur téléphone (étiquettes de colonne) */
  function table(b) {
    const head = b.head || [], firstIsHead = head.length > 2;
    return `<div class="ftw${b.cat ? " kk k-" + esc(b.cat) : ""}"><table${head.length >= 3 ? ' class="ftab"' : ""}>${b.cap ? `<caption>${b.cat ? tagHTML(b.cat) : ""}${inl(b.cap)}</caption>` : ""}
      ${head.length ? `<thead><tr>${head.map((h) => `<th scope="col">${inl(h)}</th>`).join("")}</tr></thead>` : ""}
      <tbody>${(b.rows || []).map((r) => `<tr>${r.map((x, i) => i === 0 && firstIsHead ? `<th scope="row">${inl(x)}</th>` : `<td${head[i] ? ` data-l="${esc(head[i])}"` : ""}>${inl(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function block(b, i, edit, opt) {
    const id = `fb-${i}`, tools = edit ? `<span class="fe no-print"><button type="button" data-fe="edit" data-i="${i}" aria-label="Modifier ce bloc">✎</button><button type="button" data-fe="up" data-i="${i}" aria-label="Monter">↑</button><button type="button" data-fe="down" data-i="${i}" aria-label="Descendre">↓</button><button type="button" data-fe="del" data-i="${i}" aria-label="Supprimer ce bloc">✕</button><button type="button" data-fe="add" data-i="${i}" aria-label="Ajouter un bloc après">＋</button></span>` : "";
    switch (b.k) {
      case "h2": return `<h2 id="${id}" data-i="${i}">${inl(b.t)}${tools}</h2>`;
      case "h3": return `<h3 id="${id}" data-i="${i}">${inl(b.t)}${tools}</h3>`;
      case "list": return `<div id="${id}" data-i="${i}">${tools}<ul class="fli${b.cat ? " kk k-" + esc(b.cat) : ""}">${b.t ? `<li><b>${inl(b.t)}</b></li>` : ""}${(b.items || []).map((x) => `<li>${inl(x)}</li>`).join("")}</ul></div>`;
      case "table": return `<div id="${id}" data-i="${i}">${tools}${table(b)}</div>`;
      case "image": {
        const im = (opt && opt.ch && opt.ch.images || {})[b.img], ok = typeof im === "string" && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(im);
        return `<figure class="fimg${b.wide ? " wide" : ""}" id="${id}" data-i="${i}">${tools}<figcaption>${inl(b.t)}</figcaption>${ok ? `<img src="${im}" alt="${esc(b.t)}">` : ""}</figure>`;
      }
      default: return `<div class="fb k-${esc(b.k)}" id="${id}" data-i="${i}">${tools}${tagHTML(b.k, b.hc)}${b.t ? inl(b.t) : ""}${b.items && b.items.length ? items(b.items) : ""}${b.refs && b.refs.length ? `<ul class="refs">${b.refs.map((r) => `<li>${esc(docName(opt, r.doc))}${r.slide != null ? ", diapo " + esc(r.slide) : ""} : « ${esc(r.quote)} »</li>`).join("")}</ul>` : ""}</div>`;
    }
  }
  /* Rendu complet. opt : { edit, chapter, standalone } */
  function render(f, ch, opt) {
    opt = opt || {};
    const docs = (ch.docs || []).map((d) => d.name || d.file || d.id);
    return `<article class="fiche" lang="fr">
      <h1>${esc(ch.title)} · fiche ${f.format === "short" ? "courte" : "longue"}</h1>
      <p class="f-meta">${esc(f.title || "")}${f.date ? " · " + esc(f.date) : ""}</p>
      ${legendHTML()}
      ${f.blocks.map((b, i) => block(b, i, opt.edit, Object.assign({ ch }, opt))).join("\n")}
      ${opt.edit ? `<p class="no-print"><button type="button" class="btn ghost" data-fe="add" data-i="${f.blocks.length - 1}">＋ Ajouter un bloc à la fin</button></p>` : ""}
      <p class="f-src">Sources : ${docs.map(esc).join(" · ") || "—"}${f.blocks.some((b) => b.hc) ? " · « hors cours » = moyen mnémotechnique ajouté, absent des cours." : ""}</p>
    </article>`;
  }
  function standalone(f, ch) {
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(ch.title)} — fiche ${f.format === "short" ? "courte" : "longue"}</title><style>body{margin:0;background:#eef1f4;padding:14px}${CSS}</style></head>
<body>${render(f, ch)}</body></html>`;
  }

  /* Section de chaque bloc (héritée du dernier titre h2 qui porte sec) */
  function secs(f) { let cur = null; return f.blocks.map((b) => { if (b.k === "h2") cur = b.sec == null ? cur : b.sec; return b.sec != null ? b.sec : cur; }); }
  const words = (s) => new Set(SCHEMA.flat(s).split(" ").filter((w) => w.length >= 4));
  const blockText = (b) => [b.t, b.cap, ...(b.items || []), ...(b.head || []), ...((b.rows || []).flat())].filter(Boolean).join(" ");
  /* Passage de la fiche le plus proche d'une carte : même section, plus grand recouvrement de mots */
  function locate(f, card) {
    if (!f || !f.blocks.length) return -1;
    if (card.fiche != null) { const i = f.blocks.findIndex((b) => b.id === card.fiche); if (i >= 0) return i; }
    const s = secs(f), W = words([card.q, ...(card.o ? card.o.slice(0, SCHEMA.goods(card)) : []), ...(card.a || []), card.e].join(" "));
    let best = -1, score = 0;
    f.blocks.forEach((b, i) => {
      if (b.k === "h2" || b.k === "h3" || (s[i] != null && s[i] !== card.c)) return;
      const bw = words(blockText(b)); let n = 0; bw.forEach((w) => { if (W.has(w)) n++; });
      const sc = n / Math.sqrt(bw.size + 4);
      if (sc > score) { score = sc; best = i; }
    });
    if (best >= 0 && score > 0.25) return best;
    const h = f.blocks.findIndex((b, i) => b.k === "h2" && s[i] === card.c);
    return h >= 0 ? h : best;
  }

  /* ---------- Édition d'un bloc : syntaxe texte simple ---------- */
  function toText(b) {
    if (b.k === "table") return [b.cap ? "# " + b.cap : "", (b.head || []).join(" | "), ...(b.rows || []).map((r) => r.join(" | "))].filter((x, i) => x || i > 0).join("\n");
    if (b.k === "list") return [b.t ? "# " + b.t : "", ...(b.items || []).map((x) => "- " + x)].filter(Boolean).join("\n");
    return [b.t || "", ...(b.items || []).map((x) => "- " + x)].filter(Boolean).join("\n");
  }
  function fromText(k, txt, old) {
    const lines = String(txt).split("\n").map((l) => l.trim()).filter(Boolean);
    const keep = { sec: old && old.sec, src: old && old.src, id: old && old.id, hc: old && old.hc, cat: old && old.cat };
    const clean = (o) => { Object.keys(o).forEach((x) => { if (o[x] === undefined || o[x] === null || o[x] === "") delete o[x]; }); return o; };
    if (k === "table") {
      const cap = lines[0] && lines[0].startsWith("# ") ? lines.shift().slice(2) : "";
      const rows = lines.map((l) => l.split("|").map((x) => x.trim()));
      const head = rows.shift() || [];
      return clean(Object.assign({ k, cap, head, rows: rows.map((r) => head.map((_, i) => r[i] || "")) }, keep));
    }
    if (k === "list") {
      const t = lines[0] && lines[0].startsWith("# ") ? lines.shift().slice(2) : "";
      return clean(Object.assign({ k, t, items: lines.map((l) => l.replace(/^[-•▸]\s*/, "")) }, keep));
    }
    const text = lines.filter((l) => !/^[-•▸]\s/.test(l)).join("\n"), its = lines.filter((l) => /^[-•▸]\s/.test(l)).map((l) => l.replace(/^[-•▸]\s*/, ""));
    const o = clean(Object.assign({ k, t: text }, keep)); if (k === "image" && old) { o.img = old.img; if (old.wide) o.wide = true; } if (its.length) o.items = its; return o;
  }

  /* ---------- Enregistrer sous ---------- */
  async function saveAs(name, text, mime, ext) {
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: ext.toUpperCase(), accept: { [mime]: ["." + ext] } }] });
        const w = await h.createWritable(); await w.write(new Blob([text], { type: mime })); await w.close(); return "picker";
      } catch (e) { if (e && e.name === "AbortError") return "cancel"; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); return "download";
  }
  /* PDF : impression de la fiche seule (le reste de la page est masqué par la classe printing) */
  function print() {
    document.documentElement.classList.add("printing");
    const off = () => { document.documentElement.classList.remove("printing"); window.removeEventListener("afterprint", off); };
    window.addEventListener("afterprint", off); setTimeout(() => { window.print(); setTimeout(off, 1500); }, 50);
  }

  return { CSS, TAG, render, standalone, locate, toText, fromText, saveAs, print, secs, legendHTML };
})();
