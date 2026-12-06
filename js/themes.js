/* RéviMed — les thèmes.
   Chaque thème a : ses polices (gf = familles Google Fonts), une illustration (illu),
   un objet interactif (gadget) et une propriété spéciale (init + on).
   ctx = { say(texte), float(symbole, element), burst(n, symbole), root, rappel() } fourni par app.js ;
   rappel() renvoie un fait tiré du chapitre en cours (ou rien) */
const THEMES = (() => {
  "use strict";
  const svg = (vb, inner) => `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${inner}</svg>`;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const retrigger = (el, cls) => { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };
  const HEART = "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";
  /* dessin en pixels à partir d'une grille de caractères */
  const pix = (rows, s, fill, ox = 0, oy = 0) => rows.map((r, y) => [...r].map((c, x) => c === "X" ? `<rect class="px" x="${ox + x * s}" y="${oy + y * s}" width="${s}" height="${s}" fill="${fill}"/>` : "").join("")).join("");
  /* roue dentée */
  function gear(cx, cy, r, n, fill, dark) {
    const P = (a, rad) => (cx + Math.cos(a) * rad).toFixed(1) + " " + (cy + Math.sin(a) * rad).toFixed(1), w = Math.PI / n, pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; pts.push(P(a - w * .5, r), P(a - w * .3, r + 7), P(a + w * .3, r + 7), P(a + w * .5, r)); }
    let holes = ""; for (let k = 0; k < 5; k++) { const a = k / 5 * 2 * Math.PI; holes += `<circle cx="${(cx + Math.cos(a) * r * .55).toFixed(1)}" cy="${(cy + Math.sin(a) * r * .55).toFixed(1)}" r="${(r * .15).toFixed(1)}" fill="#2b1d14"/>`; }
    return `<g class="gear" style="transform-origin:${cx}px ${cy}px"><path d="M${pts.join("L")}Z" fill="${fill}" stroke="${dark}" stroke-width="2" stroke-linejoin="round"/><circle cx="${cx}" cy="${cy}" r="${(r * .8).toFixed(1)}" fill="none" stroke="${dark}" stroke-width="2" opacity=".55"/>${holes}<circle cx="${cx}" cy="${cy}" r="${(r * .2).toFixed(1)}" fill="${dark}"/><circle cx="${cx}" cy="${cy}" r="${(r * .08).toFixed(1)}" fill="${fill}"/></g>`;
  }
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

  const RAPPELS = [
    "FC normale : 60 à 100 bpm.", "FR de l'adulte : 12 à 20 par minute.", "Saturation normale : 97 à 100 %.",
    "Température normale : 36 à 37,5 °C.", "Hypotension : moins de 90/60 mmHg.", "Hypertension : à partir de 140/90 mmHg.",
    "Brassard trop petit : PA surestimée.", "Avant la PA : 30 min sans tabac, caféine, repas ni exercice.",
    "3 mesures, 1 minute d'écart, moyenne des 2 dernières.", "Pouls irrégulier : 1 minute, puis pouls apexien.",
    "Apex : milieu de la ligne claviculaire, 5ᵉ espace intercostal.", "Hypotension orthostatique : PAS en baisse de 20 mmHg ou plus.",
    "Blouse blanche : élevée au cabinet, normale en dehors.", "HTA masquée : normale au cabinet, élevée en dehors.",
    "Sous 90 % de saturation : hypoxémie importante.", "Oreille : tirer le pavillon vers l'arrière et le haut.",
    "Kussmaul : respiration profonde, acidocétose diabétique.", "Diagnostic en une visite seulement si PA ≥ 180/110."
  ];

  /* Messages du gros cœur (thème Rose) : un message par tranche de 10 clics, majuscules à partir de 80 */
  const COEURS = [
    "Un petit cœur pour toi",                                   /* 1 à 9 */
    "Tu travailles bien, continue comme ça",                    /* 10 à 19 */
    "Fier de toi, tu es fait pour ça !",                        /* 20 à 29 */
    "Tu es incroyable, tu vas réussir !",                       /* 30 à 39 */
    "Ton examen n'a qu'à bien se tenir !!",                     /* 40 à 49 */
    "Tu es une légende en devenir !!",                          /* 50 à 59 */
    "Rien ne peut t'arrêter, tu es phénoménal !!!",             /* 60 à 69 */
    "Tu es un génie, mon cœur va exploser !!!",                 /* 70 à 79 */
    "TU ES UNE LÉGENDE !!!!",                                   /* 80 à 89 */
    "TU ES SURHUMAIN, LE DIPLÔME T'APPELLE !!!!!",              /* 90 à 99 */
    "TON EXAMEN EST DÉJÀ EN POCHE, DOCTEUR !!!!!!!" /* 100 et plus */
  ];

  /* Radio RéviMed : musique lofi hip-hop originale, générée en direct par le navigateur (20 pistes × 3 min = 1 h) */
  const Lofi = (() => {
    const TR = [
      { n: "Pluie sur l'internat", bpm: 74, k: 50, min: 1, p: [[0, "m9"], [5, "m9"], [10, "M7"], [3, "M9"]], d: 0 },
      { n: "Café froid, fiches chaudes", bpm: 82, k: 53, min: 0, p: [[2, "m9"], [7, "9"], [0, "M9"], [9, "m7"]], d: 1 },
      { n: "Garde de trois heures", bpm: 70, k: 48, min: 1, p: [[0, "m7"], [8, "M7"], [3, "M9"], [10, "9"]], d: 2 },
      { n: "Sous la lampe de bureau", bpm: 78, k: 55, min: 0, p: [[5, "M9"], [4, "m7"], [2, "m9"], [0, "M7"]], d: 0 },
      { n: "Stéthoscope et vinyle", bpm: 85, k: 51, min: 0, p: [[9, "m9"], [2, "m7"], [7, "9"], [0, "M9"]], d: 1 },
      { n: "Le chat dort sur les cours", bpm: 72, k: 57, min: 1, p: [[0, "m9"], [3, "M7"], [8, "M9"], [7, "m7"]], d: 2 },
      { n: "Dernier tram", bpm: 80, k: 52, min: 0, p: [[0, "M7"], [9, "m9"], [5, "M7"], [4, "m7"]], d: 0 },
      { n: "Tension 120/80", bpm: 76, k: 49, min: 1, p: [[0, "m7"], [5, "m9"], [7, "m7"], [3, "M9"]], d: 1 },
      { n: "Le thé qui refroidit", bpm: 68, k: 54, min: 0, p: [[2, "m7"], [7, "9"], [4, "m7"], [9, "m9"]], d: 2 },
      { n: "Aube avant l'examen", bpm: 84, k: 50, min: 0, p: [[5, "M9"], [7, "9"], [4, "m7"], [9, "m9"]], d: 0 },
      { n: "Couloirs de l'hôpital à minuit", bpm: 71, k: 52, min: 1, p: [[0, "m11"], [10, "69"], [8, "M7"], [7, "m7"]], d: 3 },
      { n: "Atlas d'anatomie ouvert", bpm: 79, k: 55, min: 0, p: [[0, "69"], [4, "m7"], [9, "m9"], [5, "M7s11"]], d: 4 },
      { n: "Neige sur Bucarest", bpm: 66, k: 50, min: 1, p: [[0, "m9"], [8, "M7s11"], [3, "69"], [5, "m11"]], d: 3 },
      { n: "Lame et lamelle", bpm: 83, k: 49, min: 0, p: [[0, "M9"], [2, "m11"], [4, "m7"], [5, "69"]], d: 4 },
      { n: "Pause de midi à la fac", bpm: 77, k: 53, min: 0, p: [[5, "M7s11"], [4, "m9"], [2, "m11"], [7, "9"]], d: 0 },
      { n: "Grile jusqu'à l'aube", bpm: 74, k: 56, min: 1, p: [[0, "m11"], [5, "m9"], [3, "M9"], [8, "69"]], d: 2 },
      { n: "Le microscope ronronne", bpm: 69, k: 51, min: 1, p: [[0, "m9"], [3, "69"], [10, "9"], [5, "m11"]], d: 3 },
      { n: "Bibliothèque presque vide", bpm: 81, k: 48, min: 0, p: [[0, "69"], [9, "m11"], [2, "m9"], [7, "9"]], d: 4 },
      { n: "Carnet de garde", bpm: 75, k: 54, min: 1, p: [[0, "m7"], [8, "M9"], [10, "69"], [7, "m9"]], d: 1 },
      { n: "Lumière du matin sur les fiches", bpm: 86, k: 52, min: 0, p: [[0, "M7s11"], [9, "m9"], [4, "m11"], [5, "69"]], d: 4 }
    ];
    const TD = 179, GAP = 1, SLOT = TD + GAP;
    const IV = { m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], M7: [0, 4, 7, 11], M9: [0, 4, 7, 11, 14], "9": [0, 4, 10, 14],
      m11: [0, 3, 10, 14, 17], "69": [0, 4, 9, 14], M7s11: [0, 4, 11, 14, 18] };
    /* motifs de grosse caisse : 0-2 d'origine, 3 = lent et lourd, 4 = sautillant */
    const KICK = [[0, 10], [0, 7, 10], [0, 3, 10], [0, 11], [0, 6, 9]];
    const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    let ac = null, bus, keys, lead, mg, vg, wow, vol = store.get("revimed.lofiVol", 0.8), noise, timer = 0, ti = 0, tStart = 0, next = 0, step = 0, onEnd = null;

    function env(g, t, a, peak, end) {
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(peak * .35, t + a + Math.min(.7, (end - t) * .5)); g.gain.exponentialRampToValueAtTime(0.0001, end);
    }
    function tone(type, fr, t, dur, vol, dest) {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = fr;
      wow.connect(o.detune); o.onended = () => { try { wow.disconnect(o.detune); } catch (e) {} };
      o.connect(g); g.connect(dest); env(g, t, .02, vol, t + dur); o.start(t); o.stop(t + dur + .05);
    }
    function nz(t, len, type, fq, vol, q) {
      const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise; fl.type = type; fl.frequency.value = fq; if (q) fl.Q.value = q;
      s.connect(fl); fl.connect(g); g.connect(bus);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.start(t, Math.random() * .5); s.stop(t + len + .05);
    }
    function kick(t) {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine";
      o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(44, t + .12);
      g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .42);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + .45);
    }
    function snare(t, v) { nz(t, .2, "bandpass", 1900, v, .7); const o = ac.createOscillator(), g = ac.createGain(); o.type = "triangle"; o.frequency.value = 185; g.gain.setValueAtTime(v * .5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .1); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .12); }

    function play(step, t) {
      const tr = TR[ti], s = step % 16, b = Math.floor(step / 16), sp = 60 / tr.bpm / 4, bars = Math.floor(TD / (sp * 16));
      if (b >= bars) return;
      const drums = b >= 2 && b < bars - 2 && b % 16 < 14;
      const [off, ty] = tr.p[b % 4]; let r = tr.k + off; while (r > 55) r -= 12;
      if (s === 0) {
        IV[ty].forEach((iv, i) => { tone("sine", f(r + iv), t + i * .02, sp * 15, .05, keys); tone("triangle", f(r + iv + 12), t + i * .02, sp * 6, .01, keys); });
        tone("sine", f(r - 12), t, sp * 7, .24, bus);
      }
      if (s === 10 && drums) tone("sine", f(r - 12), t, sp * 4, .18, bus);
      if (drums) {
        if (KICK[tr.d].includes(s)) kick(t);
        if (s === 4 || s === 12) snare(t, .32);
        if ((tr.d === 2 || tr.d === 4) && s === 15) snare(t, .07);
        if (tr.d === 3 && s === 7 && b % 2) snare(t, .05);
        if (s % 2 === 0) nz(t + (s % 4 === 2 ? sp * .33 : 0), s === 14 && b % 2 ? .2 : .05, "highpass", 7500, s % 4 === 0 ? .06 : .04);
        if (b >= 4 && s % 2 === 0 && Math.random() < .22) {
          const sc = tr.min ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
          tone("triangle", f(tr.k + 24 + sc[Math.floor(Math.random() * 5)] + (Math.random() < .25 ? 12 : 0)), t, sp * (2 + Math.random() * 3), .045, lead);
        }
      }
    }
    function tick() {
      if (!ac) return;
      while (next < ac.currentTime + .15) {
        if (next >= tStart + TD) {
          if (ti + 1 >= TR.length) { const cb = onEnd; stop(); if (cb) cb(); return; }
          ti++; tStart = tStart + SLOT; next = tStart; step = 0; continue;
        }
        play(step, next); next += 60 / TR[ti].bpm / 4; step++;
      }
    }
    function start(end) {
      stop(); onEnd = end;
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      ac = new AC(); const sr = ac.sampleRate;
      noise = ac.createBuffer(1, sr, sr); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      bus = ac.createGain(); bus.gain.value = .8;
      const sh = ac.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(1.6 * x); } sh.curve = cv;
      const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200;
      const comp = ac.createDynamicsCompressor(); mg = ac.createGain(); mg.gain.setValueAtTime(0.0001, ac.currentTime); mg.gain.exponentialRampToValueAtTime(.75, ac.currentTime + 2.5);
      bus.connect(sh); sh.connect(lp); lp.connect(comp); comp.connect(mg); vg = ac.createGain(); vg.gain.value = vol * vol; mg.connect(vg); vg.connect(ac.destination);
      keys = ac.createBiquadFilter(); keys.type = "lowpass"; keys.frequency.value = 1500; keys.connect(bus);
      lead = ac.createBiquadFilter(); lead.type = "lowpass"; lead.frequency.value = 2300; lead.connect(bus);
      const lfo = ac.createOscillator(); lfo.frequency.value = .45; wow = ac.createGain(); wow.gain.value = 7; lfo.connect(wow); lfo.start();
      const cb = ac.createBuffer(1, sr * 4, sr), cd = cb.getChannelData(0);
      for (let i = 0; i < cd.length; i++) cd[i] = (Math.random() * 2 - 1) * .006 + (Math.random() < .0005 ? (Math.random() * 2 - 1) * (.25 + Math.random() * .5) : 0);
      const cs = ac.createBufferSource(), chp = ac.createBiquadFilter(), cg = ac.createGain(); cs.buffer = cb; cs.loop = true; chp.type = "highpass"; chp.frequency.value = 900; cg.gain.value = .6;
      cs.connect(chp); chp.connect(cg); cg.connect(comp); cs.start();
      ti = 0; tStart = ac.currentTime + .3; next = tStart; step = 0;
      timer = setInterval(tick, 25);
      return true;
    }
    function stop() {
      clearInterval(timer); timer = 0; onEnd = null;
      if (ac) { const a = ac, g = mg; ac = null; try { g.gain.cancelScheduledValues(a.currentTime); g.gain.setTargetAtTime(0.0001, a.currentTime, .12); } catch (e) {} setTimeout(() => { try { a.close(); } catch (e) {} }, 600); }
    }
    function jump(i) { if (!ac) return; ti = Math.max(0, Math.min(TR.length - 1, i)); tStart = ac.currentTime + .25; next = tStart; step = 0; }
    return {
      start, stop, n: TR.length, total: TR.length * SLOT,
      get vol() { return vol; },
      setVol(v) { vol = Math.max(0, Math.min(1, v)); store.set("revimed.lofiVol", vol); if (ac && vg) vg.gain.setTargetAtTime(vol * vol, ac.currentTime, .03); },
      toggle() { if (!ac) return; if (ac.state === "running") ac.suspend(); else ac.resume(); },
      next() { if (ti + 1 < TR.length) jump(ti + 1); },
      prev() { if (!ac) return; jump(ac.currentTime - tStart > 5 ? ti : ti - 1); },
      state() { if (!ac) return null; const inT = Math.max(0, Math.min(TD, ac.currentTime - tStart)); return { i: ti, name: TR[ti].n, elapsed: ti * SLOT + inT, paused: ac.state !== "running" }; }
    };
  })();
  const mmss = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");

  return [
  /* ============ 1. CLINIQUE ============ */
  { id: "clinique", n: "Clinique", d: "Le thème de départ, clair et net.", sp: "Clique sur le moniteur : il prend un pouls.", p: 0, sw: ["#eef4f5", "#0e7c86"], sym: "✚", burst: "★",
    gf: "family=IBM+Plex+Sans:wght@400;600;700", label: "Moniteur cardiaque",
    illu: "",   /* presse-papiers retiré à la demande */
    gadget: svg("0 0 140 110", `<rect x="6" y="6" width="128" height="80" rx="10" fill="#dfe9eb" stroke="#0e7c86" stroke-width="3"/><rect x="14" y="14" width="112" height="56" rx="5" fill="#0b2a30"/>
      <path d="M14 42h112M14 28h112M14 56h112M42 14v56M70 14v56M98 14v56" stroke="#17434b" stroke-width="1"/>
      <path class="ecg" pathLength="100" d="M16 46h18l5-6 5 6h8l4 10 6-34 6 30 4-6h10l6-8 6 8h22" fill="none" stroke="#3ef0c0" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
      <text class="bpm" x="121" y="27" text-anchor="end" fill="#3ef0c0" font-size="12" font-weight="700" font-family="monospace">72</text>
      <circle cx="24" cy="78" r="3" fill="#1e8e5a"/><circle cx="35" cy="78" r="3" fill="#f2a900"/><rect x="56" y="86" width="28" height="10" fill="#b9cace"/><rect x="38" y="96" width="64" height="7" rx="3.5" fill="#8fa6ab"/>`),
    init(el, ctx) {
      const run = (talk) => { const b = Math.round(rnd(52, 112)); el.gadget.querySelector(".bpm").textContent = b; retrigger(el.gadget, "beat");
        if (talk) ctx.say(`${b} bpm : ${b <= 60 ? "bradycardie (≤ 60)" : b >= 100 ? "tachycardie (≥ 100)" : "fréquence normale (60–100)"}`); };
      el.gadget.onclick = () => run(true); this._run = run;
    }, on(evt) { if (evt === "correct" && this._run) this._run(false); } },

  /* ============ 2. GARDE DE NUIT ============ */
  { id: "nuit", n: "Garde de nuit", d: "Ciel étoilé au-dessus de l'hôpital.", sp: "Clique sur la lune : elle change de phase et une étoile filante passe.", p: 150, sw: ["#0f1420", "#7aa2ff"], sym: "☾", burst: "✦",
    gf: "family=Space+Grotesk:wght@400;600;700", label: "La lune",
    illu: svg("0 0 260 150", `<g fill="#182238"><rect x="0" y="70" width="46" height="80"/><rect x="50" y="40" width="60" height="110"/><rect x="114" y="84" width="40" height="66"/><rect x="158" y="56" width="52" height="94"/><rect x="214" y="96" width="46" height="54"/></g>
      <rect x="70" y="24" width="20" height="18" fill="#182238"/><path d="M77 28h6v4h4v6h-4v4h-6v-4h-4v-6h4z" transform="translate(0 -6) scale(1)" fill="#ff8585"/>
      <g class="wins" fill="#ffd257">${[[8, 80], [26, 80], [8, 100], [58, 54], [76, 54], [94, 54], [58, 74], [94, 74], [76, 94], [58, 114], [94, 114], [122, 94], [138, 112], [166, 66], [184, 66], [166, 88], [200, 88], [184, 110], [222, 106], [240, 122]].map(([x, y], i) => `<rect class="w${i % 4}" x="${x}" y="${y}" width="9" height="11" rx="1"/>`).join("")}</g>`),
    gadget: svg("0 0 120 120", `<defs><clipPath id="mclip"><circle cx="60" cy="60" r="36"/></clipPath></defs><circle cx="60" cy="60" r="52" fill="#7aa2ff" opacity=".12"/><circle cx="60" cy="60" r="44" fill="#7aa2ff" opacity=".14"/>
      <circle cx="60" cy="60" r="36" fill="#f6e9b8"/><circle cx="46" cy="50" r="6" fill="#e6d596"/><circle cx="70" cy="74" r="8" fill="#e6d596"/><circle cx="72" cy="44" r="4" fill="#e6d596"/>
      <g clip-path="url(#mclip)"><circle class="shade" cx="84" cy="52" r="38" fill="#0f1420"/></g>`),
    extra: `<div class="sky"></div>`,
    init(el, ctx) {
      const sky = el.extra.querySelector(".sky"); let h = "";
      for (let i = 0; i < 70; i++) h += `<i class="st" style="left:${rnd(0, 100).toFixed(1)}%;top:${rnd(0, 100).toFixed(1)}%;--s:${rnd(1, 3).toFixed(1)}px;animation-delay:${rnd(0, 4).toFixed(1)}s"></i>`;
      sky.innerHTML = h;
      const ph = [84, 104, 150, 16]; let k = 0;
      const shoot = () => { const s = document.createElement("i"); s.className = "shoot"; s.style.top = rnd(5, 40) + "%"; s.style.left = rnd(10, 60) + "%"; sky.appendChild(s); setTimeout(() => s.remove(), 1300); };
      el.gadget.onclick = () => { k = (k + 1) % 4; el.gadget.querySelector(".shade").setAttribute("cx", ph[k]); shoot(); };
      this._shoot = shoot;
    }, on(evt, d) { if (evt === "correct" && d.stars === 3 && this._shoot) this._shoot(); } },

  /* ============ 3. BLOC OPÉRATOIRE ============ */
  { id: "bloc", n: "Bloc opératoire", d: "Vert chirurgical et plateau d'instruments.", sp: "Clique sur le scialytique pour allumer la lumière du bloc.", p: 150, sw: ["#dff0e7", "#1f8a55"], sym: "✚", burst: "✚",
    gf: "family=Barlow:wght@400;600;700&family=Barlow+Condensed:wght@700", label: "Scialytique", hang: true,
    illu: svg("0 0 230 120", `<rect x="6" y="34" width="218" height="78" rx="14" fill="#b9c7cf"/><rect x="14" y="42" width="202" height="62" rx="9" fill="#dde6ea"/>
      <g stroke-linecap="round"><path d="M34 92L92 56" stroke="#8795a0" stroke-width="7"/><path d="M92 56l22-14-6 20z" fill="#f4f8fa" stroke="#8795a0" stroke-width="2"/>
      <path d="M120 96l48-40M168 96l-48-40" stroke="#8795a0" stroke-width="5"/><circle cx="116" cy="97" r="8" fill="none" stroke="#8795a0" stroke-width="4"/><circle cx="172" cy="97" r="8" fill="none" stroke="#8795a0" stroke-width="4"/><circle cx="144" cy="76" r="3" fill="#5f6d78"/>
      <path d="M190 56v40M202 56v40" stroke="#8795a0" stroke-width="4"/><path d="M190 96q6 8 12 0" fill="none" stroke="#8795a0" stroke-width="4"/></g>`),
    gadget: svg("0 0 170 120", `<rect x="80" y="0" width="10" height="34" fill="#8fb3a0"/><circle cx="85" cy="36" r="9" fill="#6f9783"/>
      <path class="cone" d="M40 76L8 120h154L130 76z" fill="#fff6b0" opacity="0"/>
      <ellipse cx="85" cy="60" rx="70" ry="24" fill="#cfe3d8" stroke="#6f9783" stroke-width="3"/><ellipse cx="85" cy="66" rx="58" ry="15" fill="#a9c9b8"/>
      <g class="bulbs">${[[48, 66], [68, 71], [85, 73], [102, 71], [122, 66]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="5"/>`).join("")}</g>`),
    init(el, ctx) {
      el.gadget.onclick = () => { ctx.root.dataset.lit = ctx.root.dataset.lit === "1" ? "0" : "1"; };
    }, off(ctx) { delete ctx.root.dataset.lit; } },

  /* ============ 4. COUCHER DE SOLEIL ============ */
  { id: "sunset", n: "Coucher de soleil", d: "Plage, palmier et dégradé orange.", sp: "Clique sur le soleil : il se couche, la nuit tombe, puis l'aube revient.", p: 200, sw: ["#ffc1c1", "#d9480f"], sym: "☀", burst: "✺",
    gf: "family=Fraunces:opsz,wght@9..144,600;9..144,800&family=Karla:wght@400;600;700", label: "Le soleil",
    illu: svg("0 0 190 220", `<g fill="none" stroke="#3a1d2e" stroke-linecap="round"><path d="M96 218C90 170 96 120 112 84" stroke-width="11"/>
      <path d="M112 84C92 60 60 56 34 70M112 84C96 50 70 30 44 28M112 84C116 52 136 30 164 28M112 84C136 66 162 70 180 88M112 84C128 84 146 98 152 118M112 84C92 86 74 100 70 122" stroke-width="7"/></g>
      <circle cx="108" cy="90" r="6" fill="#3a1d2e"/><circle cx="118" cy="92" r="5" fill="#3a1d2e"/>
      <path d="M20 150q6-7 12 0q6-7 12 0M40 124q5-6 10 0q5-6 10 0" fill="none" stroke="#3a1d2e" stroke-width="2.5" stroke-linecap="round"/><path d="M0 218q60-18 190 0z" fill="#3a1d2e"/>`),
    gadget: svg("0 0 170 130", `<defs><clipPath id="sclip"><rect x="0" y="0" width="170" height="84"/></clipPath><linearGradient id="sung" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset="1" stop-color="#ff6b35"/></linearGradient></defs>
      <g clip-path="url(#sclip)"><g class="sun"><circle cx="85" cy="58" r="42" fill="#ffb347" opacity=".25"/><circle cx="85" cy="58" r="30" fill="url(#sung)"/></g>
      <g class="moon2"><circle cx="118" cy="30" r="13" fill="#f6e9b8"/><circle cx="124" cy="26" r="11" fill="var(--bg)"/></g></g>
      <rect x="0" y="84" width="170" height="46" rx="6" fill="#6b3fa0" opacity=".55"/>
      <g fill="none" stroke="#ffe0b8" stroke-width="3" stroke-linecap="round" opacity=".8"><path d="M62 96h46M48 108h74M70 120h30"/></g>`),
    init(el, ctx) {
      let k = 0; ctx.root.dataset.phase = "0";
      el.gadget.onclick = () => { k = (k + 1) % 4; ctx.root.dataset.phase = k; };
    }, off(ctx) { delete ctx.root.dataset.phase; } },

  /* ============ 5. ROSE CŒURS ============ */
  { id: "rose", n: "Rose cœurs", d: "Tout rose, avec des petits cœurs partout.", sp: "Clique sur le gros cœur ou sur le fond : des cœurs s'envolent.", p: 250, sw: ["#ffd6e5", "#e83e8c"], sym: "♥", burst: "♥",
    gf: "family=Pacifico&family=Quicksand:wght@500;700", label: "Le gros cœur",
    illu: svg("0 0 160 230", `<g fill="none" stroke="#ff8fb8" stroke-width="2"><path d="M44 78Q60 150 78 214M112 62Q96 140 80 214M80 100Q76 160 79 214"/></g>
      <g transform="translate(6 6) scale(3)"><path d="${HEART}" fill="#ff9fc4"/></g><g transform="translate(76 0) scale(2.8)"><path d="${HEART}" fill="#e83e8c"/></g><g transform="translate(46 40) scale(2.9)"><path d="${HEART}" fill="#ffcfe0" stroke="#ff8fb8" stroke-width=".6"/></g>
      <ellipse cx="30" cy="30" rx="5" ry="9" fill="#fff" opacity=".6" transform="rotate(-30 30 30)"/><ellipse cx="98" cy="22" rx="4" ry="8" fill="#fff" opacity=".5" transform="rotate(-30 98 22)"/>
      <path d="M66 214q14-12 28 0q-14 10-28 0z" fill="#e83e8c"/>`),
    gadget: svg("0 0 130 120", `<defs><radialGradient id="hg" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff9fc4"/><stop offset="1" stop-color="#e83e8c"/></radialGradient></defs>
      <g class="bigheart"><g transform="translate(5 2) scale(5)"><path d="${HEART}" fill="url(#hg)"/></g><ellipse cx="42" cy="36" rx="9" ry="15" fill="#fff" opacity=".55" transform="rotate(-35 42 36)"/></g>`),
    init(el, ctx) {
      let n = store.get("apflash.coeurs", 0);
      el.gadget.onclick = () => {
        n++; store.set("apflash.coeurs", n); retrigger(el.gadget, "beat");
        const many = Math.min(40, Math.round(4 * Math.pow(1.03, n)));
        for (let i = 0; i < many; i++) setTimeout(() => ctx.float(pick(["♥", "♡", "❥"]), el.gadget), i * Math.max(25, 90 - n));
        if (n === 100) ctx.burstAt(60, "♥", el.gadget);
        const m = COEURS[Math.min(COEURS.length - 1, Math.floor(n / 10))];
        ctx.say(`${n} ♥ ${m}`, n >= 80 ? 3200 : 2600);
      };
      this._bg = (e) => { if (e.target.closest("button,dialog,.panel,.face,.top")) return; ctx.floatAt("♥", e.clientX, e.clientY); };
      document.addEventListener("click", this._bg);
    }, off() { document.removeEventListener("click", this._bg); } },

  /* ============ 6. RÉTRO ============ */
  { id: "retro", n: "Rétro arcade", d: "Pixels, néons et écran cathodique.", sp: "Clique sur l'alien pour le faire exploser et marquer des points. Une erreur te coûte un cœur.", p: 300, sw: ["#1a1033", "#ff3fa4"], sym: "▚", burst: "■",
    gf: "family=Press+Start+2P&family=VT323", label: "Alien à pixels",
    illu: svg("0 0 200 90", `<g class="lives">${[0, 1, 2].map((i) => `<g class="life">${pix([".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."], 6, "#ff3fa4", 8 + i * 54, 6)}</g>`).join("")}</g>
      <text class="blink" x="100" y="74" text-anchor="middle" fill="#ffe14d" font-family="'Press Start 2P',monospace" font-size="11">INSERT COIN</text>`),
    gadget: svg("0 -30 132 130", `<text class="hi" x="66" y="-10" text-anchor="middle" fill="#ffe14d" font-family="'Press Start 2P',monospace" font-size="11">000000</text><g class="alien">${pix(["...XXXXX...", "..XXXXXXX..", ".XX.XXX.XX.", ".XXXXXXXXX.", "..X.XXX.X..", ".X.X...X.X.", "X.........X", ".X.......X."], 12, "currentColor")}</g>`),
    extra: `<div class="scan"></div>`,
    init(el) {
      const cols = ["#3ff0ff", "#ffe14d", "#8dff6a", "#ff3fa4", "#b388ff"]; let score = 0, busy = false, lives = 3;
      const al = el.gadget.querySelector(".alien"), hi = el.gadget.querySelector(".hi"); el.gadget.style.color = cols[0];
      el.gadget.onclick = () => { if (busy) return; busy = true; score += 100;
        hi.textContent = String(score).padStart(6, "0"); el.gadget.classList.add("scored"); retrigger(hi, "flash");
        al.querySelectorAll(".px").forEach((p) => { p.style.setProperty("--x", rnd(-70, 70) + "px"); p.style.setProperty("--y", rnd(-70, 70) + "px"); });
        al.classList.add("boom");
        setTimeout(() => { al.classList.remove("boom"); el.gadget.style.color = pick(cols); busy = false; }, 650); };
      this._life = (d) => { lives = Math.max(0, Math.min(3, lives + d)); el.illu.querySelectorAll(".life").forEach((g, i) => g.classList.toggle("lost", i >= lives)); if (!lives) { lives = 3; setTimeout(() => this._life(0), 1500); } };
    }, on(evt) { if (!this._life) return; if (evt === "correct") this._life(1); if (evt === "wrong") this._life(-1); } },

  /* ============ 7. STEAMPUNK ============ */
  { id: "steampunk", n: "Steampunk", d: "Laiton, cuir et vapeur.", sp: "Clique sur les rouages pour les faire tourner. Le manomètre monte avec ta série de bonnes réponses.", p: 400, sw: ["#2b1d14", "#b8862b"], sym: "⚙", burst: "⚙",
    gf: "family=Cinzel:wght@700;900&family=IM+Fell+English", label: "Les rouages",
    illu: svg("0 0 160 170", `<defs><radialGradient id="brs" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#f0d27a"/><stop offset="1" stop-color="#8a5f17"/></radialGradient></defs>
      <rect x="70" y="128" width="20" height="42" fill="#7a4a21"/><rect x="58" y="160" width="44" height="10" rx="3" fill="#8a5f17"/>
      <circle cx="80" cy="78" r="70" fill="url(#brs)"/><circle cx="80" cy="78" r="58" fill="#f1e3c6" stroke="#5a3b10" stroke-width="2"/>
      <path class="redz" d="M118 121A58 58 0 0 0 138 78" fill="none" stroke="#b5442d" stroke-width="9"/>
      <g stroke="#3b2a1a" stroke-width="2.4" stroke-linecap="round">${Array.from({ length: 9 }, (_, i) => { const a = (150 + i * 30) * Math.PI / 180; return `<path d="M${(80 + Math.cos(a) * 50).toFixed(1)} ${(78 + Math.sin(a) * 50).toFixed(1)}L${(80 + Math.cos(a) * 42).toFixed(1)} ${(78 + Math.sin(a) * 42).toFixed(1)}"/>`; }).join("")}</g>
      <text x="80" y="112" text-anchor="middle" font-family="Cinzel,serif" font-weight="700" font-size="9" fill="#5a3b10">PRESSION</text>
      <g class="needle" style="transform-origin:80px 78px"><path d="M80 82L76 78 80 30l4 48z" fill="#b5442d"/></g><circle cx="80" cy="78" r="7" fill="#5a3b10"/><circle cx="80" cy="78" r="3" fill="#f0d27a"/>`),
    gadget: svg("-12 -6 222 182", `<g class="steam"><circle cx="186" cy="150" r="7"/><circle cx="194" cy="140" r="9"/><circle cx="184" cy="128" r="11"/></g>
      <rect x="176" y="150" width="20" height="26" rx="3" fill="#7a4a21" stroke="#3b2a1a" stroke-width="2"/><rect x="172" y="146" width="28" height="7" rx="3" fill="#b8862b"/>
      ${gear(88, 104, 52, 16, "#c9a03d", "#6b4a12")}${gear(163, 52, 32, 10, "#b5673a", "#5c2f17")}${gear(20, 65, 20, 6, "#d9b95a", "#6b4a12")}`),
    init(el) {
      const g = el.gadget.querySelectorAll(".gear"), nd = el.illu.querySelector(".needle"); let a = 0;
      const turn = (d) => { a += d; g[0].style.transform = `rotate(${a}deg)`; g[1].style.transform = `rotate(${-a * 1.6 + 18}deg)`; g[2].style.transform = `rotate(${-a * 16 / 6 + 30}deg)`; retrigger(el.gadget, "puff"); };
      /* Manomètre : la pression suit les clics par seconde (CPS).
         Courbe 1 - e^(-k·cps) : facile au début, de plus en plus dur ensuite.
         Il faut ≈ 12 CPS pour tenir l'aiguille dans la zone rouge (≥ 87,5 % de la course). */
      const K = -Math.log(1 - .875) / 12, WIN = 1500; let clicks = [], lvl = 0, raf = 0;
      nd.style.transition = "none";
      const loop = () => {
        const now = performance.now(); clicks = clicks.filter((t) => now - t < WIN);
        const cps = clicks.length / (WIN / 1000), target = Math.min(.985, 1 - Math.exp(-K * cps));
        lvl += (target - lvl) * (target > lvl ? .1 : .045);
        nd.style.transform = `rotate(${(-120 + 240 * lvl).toFixed(2)}deg)`;
        el.illu.classList.toggle("hot", lvl >= .875);
        if (lvl > .002 || clicks.length) raf = requestAnimationFrame(loop); else { raf = 0; lvl = 0; nd.style.transform = "rotate(-120deg)"; }
      };
      el.gadget.onclick = () => { clicks.push(performance.now()); turn(67.5); if (!raf) raf = requestAnimationFrame(loop); };
      turn(0); el.gadget.classList.remove("puff"); nd.style.transform = "rotate(-120deg)";
      this._turn = turn; this._stop = () => { cancelAnimationFrame(raf); raf = 0; };
    }, on(evt, d) { if (evt === "correct" && this._turn) this._turn(22.5 * d.stars); }, off() { if (this._stop) this._stop(); } },

  /* ============ 8. COZY / LOFI ============ */
  { id: "cozy", n: "Cozy lofi", d: "Fenêtre sous la pluie, chat et tasse fumante.", sp: "Clique sur la platine : le vinyle tourne et la lumière passe en mode soirée.", p: 350, sw: ["#f3e9dc", "#c8795a"], sym: "♪", burst: "♪",
    gf: "family=Caveat:wght@700&family=Lora:wght@400;600;700", label: "La platine vinyle",
    illu: svg("0 0 220 230", `<defs><linearGradient id="ngt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27304f"/><stop offset="1" stop-color="#54507c"/></linearGradient><clipPath id="wclip"><rect x="26" y="16" width="168" height="150" rx="6"/></clipPath></defs>
      <rect x="16" y="6" width="188" height="170" rx="12" fill="#8a6a52"/><rect x="26" y="16" width="168" height="150" rx="6" fill="url(#ngt)"/>
      <g clip-path="url(#wclip)"><circle cx="150" cy="50" r="16" fill="#f6e9b8" opacity=".9"/><g class="rain" stroke="#b9c6ee" stroke-width="2" stroke-linecap="round" opacity=".7">${Array.from({ length: 22 }, (_, i) => { const x = 30 + (i * 37) % 165, y = (i * 53) % 150; return `<path d="M${x} ${y}l-4 14M${x} ${y + 170}l-4 14"/>`; }).join("")}</g></g>
      <path d="M110 16v150M26 90h168" stroke="#8a6a52" stroke-width="7"/><rect x="4" y="172" width="212" height="14" rx="5" fill="#6f523f"/>
      <g fill="#2b2530"><ellipse cx="66" cy="158" rx="26" ry="16"/><circle cx="46" cy="138" r="13"/><path d="M36 130l2-14 10 9zM50 125l8-11 3 14z"/><path class="tail" d="M90 162q22 4 24-18" fill="none" stroke="#2b2530" stroke-width="7" stroke-linecap="round"/></g>
      <path d="M150 172v-10q-12-10-6-26q8 8 6 22q4-16 16-18q0 16-12 24v8z" fill="#6f9a6b"/><path d="M140 172h30l-4 22h-22z" fill="#c8795a"/>
      <g transform="translate(176 186)"><path d="M0 4h26v18q0 10-13 10T0 22z" fill="#fffaf2" stroke="#c8795a" stroke-width="2.5"/><path d="M26 10q10 0 10 8t-10 8" fill="none" stroke="#c8795a" stroke-width="2.5"/><g class="vap" fill="none" stroke="#b7a59a" stroke-width="2.5" stroke-linecap="round"><path d="M8 -2q-4-6 0-10t0-10"/><path d="M18 -2q-4-6 0-10t0-10"/></g></g>`),
    gadget: svg("0 0 180 140", `<rect x="6" y="24" width="168" height="110" rx="14" fill="#b98a63"/><rect x="6" y="110" width="168" height="24" rx="10" fill="#96694a"/><circle cx="78" cy="76" r="50" fill="#3b3340"/>
      <g class="vinyl" style="transform-origin:78px 76px"><circle cx="78" cy="76" r="45" fill="#201b25"/><g fill="none" stroke="#4a4152" stroke-width="1.5"><circle cx="78" cy="76" r="38"/><circle cx="78" cy="76" r="31"/><circle cx="78" cy="76" r="24"/></g>
      <circle cx="78" cy="76" r="16" fill="#c8795a"/><path d="M78 62a14 14 0 0 1 14 14h-14z" fill="#e9b08f"/><circle cx="78" cy="76" r="3" fill="#fffaf2"/></g>
      <circle cx="150" cy="44" r="10" fill="#e9dccb" stroke="#6f523f" stroke-width="3"/><g class="arm" style="transform-origin:150px 44px"><path d="M150 44L126 104" stroke="#e9dccb" stroke-width="5" stroke-linecap="round"/><rect x="117" y="98" width="16" height="12" rx="3" fill="#6f523f" transform="rotate(22 125 104)"/></g>
      <circle cx="150" cy="118" r="5" fill="#fffaf2"/><circle class="led" cx="132" cy="118" r="4"/>`),
    init(el, ctx) {
      let on = false, ft = 0, ut = 0, panel = null;
      const eq = "<span class='eq' aria-hidden='true'><i></i><i></i><i></i><i></i></span>";
      const upd = () => {
        const s = Lofi.state(); if (!s || !panel) return;
        panel.querySelector(".r-n").textContent = s.name;
        panel.querySelector(".r-i").textContent = `Piste ${s.i + 1} / ${Lofi.n}`;
        panel.querySelector(".r-t").textContent = `${mmss(s.elapsed)} / ${mmss(Lofi.total)}`;
        panel.querySelector(".r-bar i").style.width = (s.elapsed / Lofi.total * 100).toFixed(2) + "%";
        const pp = panel.querySelector("[data-r=pp]"); pp.textContent = s.paused ? "▶" : "❚❚"; pp.setAttribute("aria-label", s.paused ? "Lecture" : "Pause");
        panel.classList.toggle("paused", s.paused); el.gadget.classList.toggle("paused", s.paused);
      };
      const stopAll = () => {
        on = false; Lofi.stop(); clearInterval(ft); clearInterval(ut);
        if (panel) { panel.remove(); panel = null; }
        el.gadget.classList.remove("play", "paused"); ctx.root.dataset.cozy = "jour";
      };
      const startAll = () => {
        if (!Lofi.start(stopAll)) return;
        on = true; el.gadget.classList.add("play"); ctx.root.dataset.cozy = "soir";
        panel = document.createElement("section"); panel.className = "radio"; panel.setAttribute("aria-label", "Lecteur de musique lofi");
        panel.innerHTML = `<div class="r-top"><span class="live">EN DIRECT</span><span class="r-st">Radio RéviMed · lofi pour réviser</span>${eq}</div>
          <div class="r-tr"><b class="r-n"></b><span class="r-i"></span></div><div class="r-bar"><i></i></div>
          <div class="r-row"><span class="r-t"></span><span class="r-btns"><button type="button" data-r="prev" aria-label="Piste précédente">⏮</button><button type="button" data-r="pp" aria-label="Pause">❚❚</button><button type="button" data-r="next" aria-label="Piste suivante">⏭</button><button type="button" data-r="x" aria-label="Arrêter la radio">✕</button></span></div>
          <label class="r-vol"><span class="r-vi" aria-hidden="true">🔉</span><input type="range" min="0" max="100" step="1" aria-label="Volume de la musique"><span class="r-vp"></span></label>`;
        const vin = panel.querySelector(".r-vol input"), showVol = () => { const v = Math.round(Lofi.vol * 100); vin.value = v; vin.style.setProperty("--v", v + "%");
          panel.querySelector(".r-vp").textContent = v + " %"; panel.querySelector(".r-vi").textContent = v === 0 ? "🔇" : v < 50 ? "🔉" : "🔊"; };
        vin.addEventListener("input", () => { Lofi.setVol(vin.value / 100); showVol(); });
        panel.querySelector(".r-vi").addEventListener("click", (e) => { e.preventDefault(); Lofi.setVol(Lofi.vol > 0 ? 0 : 0.8); showVol(); });
        showVol();
        panel.addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (!b) return; const r = b.dataset.r;
          if (r === "pp") Lofi.toggle(); else if (r === "next") Lofi.next(); else if (r === "prev") Lofi.prev(); else if (r === "x") return stopAll(); setTimeout(upd, 60); });
        document.body.appendChild(panel); upd(); ut = setInterval(upd, 500);
        ft = setInterval(() => { const s = Lofi.state(); if (s && !s.paused) ctx.float(pick(["♪", "♫", "♩"]), el.gadget); }, 1100);
      };
      el.gadget.onclick = () => (on ? stopAll() : startAll());
      this._stop = stopAll;
    }, off(ctx) { if (this._stop) this._stop(); delete ctx.root.dataset.cozy; } },

  /* ============ 9. CHEWING-GUM ============ */
  { id: "gum", n: "Chewing-gum", d: "Rose bonbon, menthe et distributeur de boules.", sp: "Clique sur la bulle : elle gonfle, gonfle... et éclate au 4ᵉ clic.", p: 300, sw: ["#bff3e6", "#ff5fa8"], sym: "●", burst: "●",
    gf: "family=Chewy&family=Fredoka:wght@400;600", label: "La bulle de chewing-gum",
    illu: svg("0 0 150 220", `<g class="mach"><path d="M40 150h70l10 60H30z" fill="#ff4d6d"/><rect x="24" y="204" width="102" height="14" rx="7" fill="#c9184a"/>
      <rect x="44" y="166" width="26" height="26" rx="5" fill="#3b3b58"/><g class="knob"><circle cx="57" cy="179" r="9" fill="#ffd166" stroke="#c9184a" stroke-width="2"/><rect x="55" y="171" width="4" height="16" rx="2" fill="#c9184a"/></g>
      <path d="M82 182h24v16a6 6 0 0 1-6 6h-12a6 6 0 0 1-6-6z" fill="#3b3b58"/><path d="M84 184h20v6h-20z" fill="#5a5a7e"/>
      <rect x="34" y="138" width="82" height="16" rx="8" fill="#c9184a"/><circle cx="75" cy="78" r="64" fill="#e9fbff" stroke="#9ad7e6" stroke-width="4"/>
      ${[[46, 104, "#ff5fa8"], [70, 112, "#7de3c8"], [96, 106, "#ffd166"], [112, 86, "#9b8cff"], [34, 82, "#7de3c8"], [58, 86, "#ffd166"], [84, 88, "#ff5fa8"], [48, 60, "#9b8cff"], [74, 62, "#7de3c8"], [100, 62, "#ff5fa8"], [62, 40, "#ffd166"], [88, 38, "#9b8cff"]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="13" fill="${c}"/><circle cx="${x - 4}" cy="${y - 5}" r="3.5" fill="#fff" opacity=".7"/>`).join("")}
      <path d="M26 54q10-30 40-38" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8"/><rect x="58" y="6" width="34" height="12" rx="6" fill="#c9184a"/></g>
      <g class="drop"><circle cx="94" cy="194" r="9"/><circle cx="91" cy="190" r="2.6" fill="#fff" opacity=".7"/></g>`),
    gadget: svg("0 0 150 160", `<defs><radialGradient id="gg" cx=".35" cy=".3" r=".8"><stop offset="0" style="stop-color:var(--gum-l,#ffc2dd)"/><stop offset="1" style="stop-color:var(--gum,#ff5fa8)"/></radialGradient></defs>
      <path d="M52 150q23-18 46 0q-23 12-46 0z" style="fill:var(--gum,#ff5fa8)"/>
      <g class="bubble" style="transform-origin:75px 146px"><circle cx="75" cy="88" r="58" fill="url(#gg)" opacity=".92"/><ellipse cx="52" cy="62" rx="12" ry="20" fill="#fff" opacity=".6" transform="rotate(-35 52 62)"/><circle cx="96" cy="118" r="5" fill="#fff" opacity=".4"/></g>
      <g class="pop"><path d="M75 30l10 26 28-10-14 26 26 14-28 8 8 28-26-14-16 24-6-28-28 6 16-24-24-16 28-4-6-28 24 16z" fill="#ffd166" stroke="#ff5fa8" stroke-width="4" stroke-linejoin="round"/><text x="76" y="97" text-anchor="middle" font-family="Chewy,cursive" font-size="26" fill="#c9184a">POP!</text></g>`),
    init(el, ctx) {
      const b = el.gadget.querySelector(".bubble"), sz = [.42, .62, .82, 1]; let k = 0, busy = false;
      const set = () => { b.style.transform = `scale(${sz[k]})`; }; set();
      const blow = () => { if (busy) return; if (k < 3) { k++; set(); return; }
        busy = true; el.gadget.classList.add("popped"); ctx.burstAt(14, "●", el.gadget);
        setTimeout(() => { k = 0; set(); el.gadget.classList.remove("popped"); busy = false; }, 800); };
      el.gadget.onclick = blow; this._blow = blow;
      /* Distributeur : tourner la molette fait tomber une boule et change la couleur du chewing-gum */
      const GUMS = [["#ff5fa8", "#ffc2dd"], ["#2ec4a6", "#c9f7ec"], ["#ffbe0b", "#fff0bf"], ["#8b7bff", "#dcd6ff"], ["#3aa7f0", "#cbe9ff"], ["#ff7a3d", "#ffd6c0"], ["#e63946", "#ffc9cd"]];
      let gi = Math.min(GUMS.length - 1, Math.max(0, store.get("apflash.gum", 0))), mbusy = false;
      const paint = () => { el.gadget.style.setProperty("--gum", GUMS[gi][0]); el.gadget.style.setProperty("--gum-l", GUMS[gi][1]); };
      paint();
      const ill = el.illu, drop = ill.querySelector(".drop");
      ill.classList.add("click"); ill.setAttribute("role", "button"); ill.setAttribute("tabindex", "0"); ill.setAttribute("aria-label", "Distributeur de chewing-gums");
      ill.removeAttribute("aria-hidden"); ctx.root.querySelector("#decor").removeAttribute("aria-hidden");
      const crank = () => {
        if (mbusy) return; mbusy = true;
        let ni; do { ni = Math.floor(Math.random() * GUMS.length); } while (ni === gi);
        drop.style.fill = GUMS[ni][0]; retrigger(ill, "crank");
        setTimeout(() => { gi = ni; store.set("apflash.gum", gi); paint(); retrigger(el.gadget, "newgum"); }, 1250);
        setTimeout(() => { ill.classList.remove("crank"); mbusy = false; }, 1900);
      };
      ill.onclick = crank; ill.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); crank(); } };
      this._unhook = () => { ill.onclick = null; ill.onkeydown = null; ctx.root.querySelector("#decor").setAttribute("aria-hidden", "true"); };
    }, on(evt) { if (evt === "correct" && this._blow) this._blow(); }, off() { if (this._unhook) this._unhook(); } },

  /* ============ 10. JUNGLE ============ */
  { id: "jungle", n: "Jungle sauvage", d: "Lianes, grandes feuilles et toucan.", sp: "Clique sur le singe : il se balance au bout de sa liane.", p: 350, sw: ["#0f3d2a", "#f08a24"], sym: "❦", burst: "🍌",
    gf: "family=Carter+One&family=Nunito:wght@500;700;800", label: "Le singe sur sa liane", hang: true,
    illu: svg("0 0 230 190", `<path d="M0 150q110-22 230 4" fill="none" stroke="#6b4423" stroke-width="13" stroke-linecap="round"/>
      <g fill="#2f9e5b"><path d="M176 146q26-34 54-24q-18 28-54 24z"/><path d="M30 148q-22-28-4-52q22 20 4 52z"/></g>
      <path d="M96 138q-30-70 16-98q44 20 22 98z" fill="#16181d"/><path d="M104 60q26-16 36 14q-4 34-26 34q-18-18-10-48z" fill="#fff"/>
      <path d="M118 52q40-22 78 2q-20 34-70 22z" fill="#ffb703"/><path d="M118 62q44 0 74-6q-22 26-70 20z" fill="#fb5607"/><path d="M178 50q12 2 18 6l-8 10z" fill="#16181d"/>
      <circle cx="112" cy="54" r="9" fill="#8ecae6"/><circle cx="113" cy="54" r="4.5" fill="#16181d"/><circle cx="115" cy="52" r="1.5" fill="#fff"/>
      <path d="M100 140l-6 14M116 142l2 14" stroke="#577590" stroke-width="5" stroke-linecap="round"/><path d="M104 132q-16 28-34 36q4-26 22-44z" fill="#16181d"/>`),
    gadget: svg("0 0 140 250", `<g class="swing" style="transform-origin:70px 0px"><path d="M70 0q-8 40 0 80t0 76" fill="none" stroke="#3f8f3a" stroke-width="7" stroke-linecap="round"/>
      <g fill="#58b368"><path d="M68 34q-22-4-26-22q22 0 26 22z"/><path d="M72 76q22-6 28-24q-24 2-28 24z"/><path d="M68 112q-20-2-26-18q20-2 26 18z"/></g>
      <path d="M86 214q30 6 30-18q0-14-12-12" fill="none" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>
      <path d="M56 190Q44 164 68 146M84 190Q98 166 72 150" fill="none" stroke="#8b5a2b" stroke-width="9" stroke-linecap="round"/>
      <ellipse cx="70" cy="206" rx="22" ry="26" fill="#8b5a2b"/><ellipse cx="70" cy="210" rx="13" ry="17" fill="#d9b382"/>
      <path d="M56 228q-6 12 2 18M84 228q6 12-2 18" fill="none" stroke="#8b5a2b" stroke-width="9" stroke-linecap="round"/>
      <circle cx="49" cy="170" r="9" fill="#8b5a2b"/><circle cx="91" cy="170" r="9" fill="#8b5a2b"/><circle cx="49" cy="170" r="4.5" fill="#d9b382"/><circle cx="91" cy="170" r="4.5" fill="#d9b382"/>
      <circle cx="70" cy="172" r="20" fill="#8b5a2b"/><path d="M70 160q-13-4-15 8q-1 14 15 15q16-1 15-15q-2-12-15-8z" fill="#e8c9a0"/>
      <circle cx="63" cy="170" r="2.8" fill="#2b1d14"/><circle cx="77" cy="170" r="2.8" fill="#2b1d14"/><path d="M62 178q8 7 16 0" fill="none" stroke="#2b1d14" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="70" cy="175" rx="2.5" ry="1.6" fill="#7a4a21"/></g>`),
    extra: `<div class="leaf l1">${svg("0 0 200 200", `<path d="M0 0h150q30 60-10 110q-40 46-140 60z" fill="#1c6b43"/><path d="M0 0q70 50 120 150M30 0q50 40 96 96M0 40q50 30 86 110" fill="none" stroke="#0f4a2d" stroke-width="4"/><path d="M0 0h90q20 40-20 76q-30 26-70 34z" fill="#2f9e5b" opacity=".7"/>`)}</div><div class="leaf l2">${svg("0 0 200 200", `<path d="M200 0H60q-36 50-4 104q34 50 144 66z" fill="#17583a"/><path d="M200 0q-60 40-110 140M170 0q-44 34-84 90M200 46q-44 22-80 96" fill="none" stroke="#0f4a2d" stroke-width="4"/>`)}</div><div class="flies"></div>`,
    init(el) {
      const sw = () => retrigger(el.gadget, "go");
      el.gadget.onclick = sw; this._sw = sw;
      let h = ""; for (let i = 0; i < 14; i++) h += `<i class="fly" style="left:${rnd(2, 98).toFixed(1)}%;top:${rnd(20, 95).toFixed(1)}%;animation-delay:${rnd(0, 6).toFixed(1)}s;animation-duration:${rnd(5, 9).toFixed(1)}s"></i>`;
      el.extra.querySelector(".flies").innerHTML = h;
    }, on(evt) { if (evt === "correct" && this._sw) this._sw(); } },

  /* ============ 11. MÉDECIN ============ */
  { id: "medecin", n: "Médecin", d: "Blouse blanche, papier ECG et sacoche du docteur.", sp: "Clique sur le stéthoscope : auscultation, tracé ECG et un rappel de cours à chaque fois.", p: 600, sw: ["#f4f7fb", "#1b4f9c"], sym: "⚕", burst: "✚",
    gf: "family=DM+Serif+Display&family=DM+Sans:wght@400;600;700", label: "Le stéthoscope",
    illu: svg("0 0 230 190", `<defs><linearGradient id="lth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4a2b"/><stop offset="1" stop-color="#4f2c17"/></linearGradient></defs>
      <path d="M62 66q0-44 48-44t48 44" fill="none" stroke="#3b2414" stroke-width="10" stroke-linecap="round"/>
      <path d="M20 84q0-22 24-22h132q24 0 24 22v74q0 20-20 20H40q-20 0-20-20z" fill="url(#lth)"/><path d="M20 96q90 26 180 0" fill="none" stroke="#3b2414" stroke-width="4"/>
      <rect x="98" y="84" width="24" height="22" rx="4" fill="#d9b95a" stroke="#8a5f17" stroke-width="2"/><circle cx="110" cy="140" r="24" fill="#fff"/><path d="M103 124h14v9h9v14h-9v9h-14v-9h-9v-14h9z" fill="#d62839"/>
      <g transform="translate(184 118) rotate(18)"><rect x="0" y="0" width="14" height="62" rx="7" fill="#fff" stroke="#9fb3c8" stroke-width="2"/><rect x="4.5" y="14" width="5" height="40" rx="2.5" fill="#d62839"/><circle cx="7" cy="54" r="5" fill="#d62839"/></g>
      <g transform="translate(4 124)"><rect x="0" y="12" width="28" height="42" rx="5" fill="#ffb703"/><rect x="2" y="2" width="24" height="12" rx="3" fill="#fff" stroke="#9fb3c8" stroke-width="2"/><rect x="4" y="26" width="20" height="14" fill="#fff"/><path d="M8 33h12M14 28v10" stroke="#1b4f9c" stroke-width="2.5"/></g>`),
    gadget: svg("0 0 170 190", `<defs><radialGradient id="stl" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#f4f7fb"/><stop offset="1" stop-color="#8e9db3"/></radialGradient></defs>
      <g fill="none" stroke="#24344f" stroke-width="6" stroke-linecap="round"><path d="M50 16Q40 60 62 82T86 104M118 16Q128 60 106 82T86 104"/><path d="M86 104Q84 150 54 148T32 112T70 96" stroke="#1b4f9c"/><path d="M70 96Q110 92 122 128"/></g>
      <ellipse cx="50" cy="12" rx="8" ry="6" fill="#24344f"/><ellipse cx="118" cy="12" rx="8" ry="6" fill="#24344f"/>
      <g class="rings" fill="none" stroke="#d62839" stroke-width="3"><circle cx="124" cy="150" r="26"/><circle cx="124" cy="150" r="26"/></g>
      <g class="chest" style="transform-origin:124px 150px"><circle cx="124" cy="150" r="26" fill="url(#stl)" stroke="#5d6c84" stroke-width="3"/><circle cx="124" cy="150" r="17" fill="#eef2f8" stroke="#9fb3c8" stroke-width="2"/><path d="M124 141v18M115 150h18" stroke="#d62839" stroke-width="4" stroke-linecap="round"/></g>`),
    extra: `<svg class="strip" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true"><path pathLength="100" d="M0 36h140l14-10 14 10h40l10 16 16-50 16 46 10-12h110l14-10 14 10h40l10 16 16-50 16 46 10-12h110l14-10 14 10h40l10 16 16-50 16 46 10-12h110l14-10 14 10h40l10 16 16-50 16 46 10-12h144" fill="none" stroke="#d62839" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`,
    init(el, ctx) {
      let pool = [];
      /* Le tracé ECG n'apparaît qu'avec le rappel de cours, le temps de la notification */
      const listen = (talk) => { retrigger(el.gadget, "lub"); retrigger(ctx.root, "thump");
        if (talk) { retrigger(el.extra, "sweep"); const rp = ctx.rappel && ctx.rappel(); if (rp) ctx.say("℞ " + rp, 4200); else { if (!pool.length) pool = RAPPELS.slice().sort(() => Math.random() - .5); ctx.say("℞ " + pool.pop(), 4200); } } };
      el.gadget.onclick = () => listen(true); this._l = listen;
    }, on(evt) { if (evt === "correct" && this._l) this._l(false); }, off(ctx) { ctx.root.classList.remove("thump"); } }
  ];
})();
