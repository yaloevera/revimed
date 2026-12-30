#!/usr/bin/env node
/* Vérifie data/index.json et tous les chapitres. Aucune dépendance.
   node tools/validate.js          → rapport (code de sortie 1 s'il y a des erreurs)
   node tools/validate.js --fix    → met aussi à jour les compteurs (counts) et versions de index.json
   node tools/validate.js --strict → exige un extrait justificatif sur chaque carte */
"use strict";
const fs = require("fs"), path = require("path");
const S = require("../js/schema.js");
const ROOT = path.join(__dirname, ".."), DATA = path.join(ROOT, "data");
const fix = process.argv.includes("--fix"), strict = process.argv.includes("--strict");
let errors = 0, warnings = 0, changed = false;
const out = (lvl, msg) => { if (lvl === "E") errors++; else warnings++; console.log(`${lvl === "E" ? "ERREUR " : "avert. "} ${msg}`); };

let index;
try { index = JSON.parse(fs.readFileSync(path.join(DATA, "index.json"), "utf8")); } catch (e) { console.error("index.json illisible :", e.message); process.exit(1); }
if (index.schema !== S.VERSION) out("E", `index.json : schema doit valoir ${S.VERSION}`);
const ids = new Set(), chapIds = new Set(), seenY = new Set();
let nQ = 0, nO = 0, nF = 0;
const domIds = new Set((index.domains || []).map((d) => d.id));
if (index.domains && !index.domains.every((d) => d.id && d.name)) out("E", "index.json : chaque domaine doit avoir un id et un name");
for (const y of index.years || []) {
  if (!y.id || seenY.has(y.id)) out("E", `année « ${y.id} » : id manquant ou en double`); seenY.add(y.id);
  if (y.domain && domIds.size && !domIds.has(y.domain)) out("E", `année « ${y.id} » : domaine « ${y.domain} » absent de la liste domains`);
  const seenS = new Set(), inYear = new Set((y.subjects || []).flatMap((s) => (s.chapters || []).map((c) => c.id)));
  for (const f of y.folders || []) {
    if (!f.id || !f.name || !Array.isArray(f.chapters)) { out("E", `${y.id} : dossier « ${f.id} » incomplet (id, name, chapters)`); continue; }
    f.chapters.filter((c) => !inYear.has(c)).forEach((c) => out("E", `${y.id} : dossier « ${f.id} » : chapitre « ${c} » inconnu`));
  }
  for (const s of y.subjects || []) {
    if (!s.id || seenS.has(s.id)) out("E", `${y.id} : matière « ${s.id} » id manquant ou en double`); seenS.add(s.id);
    for (const c of s.chapters || []) {
      const where = `${y.id}/${s.id}/${c.id}`;
      if (chapIds.has(c.id)) out("E", `${where} : id de chapitre en double`); chapIds.add(c.id);
      if (!c.file || /^(\/|[a-z]+:)|\.\./i.test(c.file)) { out("E", `${where} : chemin « ${c.file} » invalide (relatif, sans ..)`); continue; }
      let ch;
      try { ch = JSON.parse(fs.readFileSync(path.join(DATA, c.file), "utf8")); } catch (e) { out("E", `${where} : ${c.file} illisible (${e.message})`); continue; }
      if (ch.id !== c.id) out("E", `${where} : l'id du fichier (${ch.id}) diffère de l'index`);
      const r = S.checkChapter(ch, { ids, strict });
      r.errors.forEach((m) => out("E", `${c.file} : ${m}`)); r.warnings.forEach((m) => out("W", `${c.file} : ${m}`));
      if (!Array.isArray(ch.cards)) continue;
      /* indice visuel : une parenthèse ou un « : » présent seulement dans la ou les bonnes réponses */
      for (const cd of ch.cards) {
        if (cd.type !== "qcm" || !Array.isArray(cd.o)) continue;
        const n = cd.n || 1, good = cd.o.slice(0, n), bad = cd.o.slice(n);
        for (const [nom, re] of [["parenthèse", /\(/], ["deux-points", /:/]])
          if (good.some((x) => re.test(x)) && !bad.some((x) => re.test(x))) out("W", `${c.file} : ${cd.id} : seule la bonne réponse contient une ${nom} (donne la réponse) ; en mettre aussi dans un distracteur`);
      }
      const k = S.counts(ch); nQ += k.qcm; nO += k.open; nF += k.fiche;
      const same = c.counts && c.counts.qcm === k.qcm && (c.counts.cm || 0) === k.cm && c.counts.open === k.open && c.counts.fiche === k.fiche;
      if (!same || c.v !== ch.v || c.title !== ch.title) {
        if (fix) { c.counts = k; c.v = ch.v; c.title = ch.title; changed = true; }
        else out("E", `${where} : counts/v/title de index.json périmés (lance avec --fix)`);
      }
      console.log(`  ${where.padEnd(28)} QCM ${String(k.qcm).padStart(4)} (dont ${k.cm} multiples) · ouvertes ${String(k.open).padStart(3)} · fiches ${k.fiche}`);
    }
  }
}
if (changed) { fs.writeFileSync(path.join(DATA, "index.json"), JSON.stringify(index, null, 1) + "\n"); console.log("index.json mis à jour."); }
console.log(`\nTotal : ${nQ} QCM, ${nO} questions ouvertes, ${nF} fiches · ${errors} erreur(s), ${warnings} avertissement(s)`);
process.exit(errors ? 1 : 0);
