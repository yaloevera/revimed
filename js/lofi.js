/* RéviMed — Radio lofi : moteur audio, stations, ambiances et objets de la boutique.
   Toute la musique est originale et composée en direct par le navigateur (Web Audio) :
   aucun fichier audio, donc elle marche aussi hors connexion.
   Chaque piste a un style (instruments, rythme, effets) et une mélodie qui lui est propre
   (générateur pseudo-aléatoire initialisé avec le titre : la même piste sonne toujours pareil).
   Les achats sont rangés dans la progression (PROG.S.lofi, voir store.js). */
const LOFI = (() => {
  "use strict";
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const f = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rng = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const IV = { m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], M7: [0, 4, 7, 11], M9: [0, 4, 7, 11, 14], "9": [0, 4, 10, 14],
    m11: [0, 3, 10, 14, 17], "69": [0, 4, 9, 14], M7s11: [0, 4, 11, 14, 18] };
  const KICK = [[0, 10], [0, 7, 10], [0, 3, 10], [0, 11], [0, 6, 9]];
  const SC = { pmin: [0, 3, 5, 7, 10], pmaj: [0, 2, 4, 7, 9], dor: [0, 2, 3, 5, 7, 9, 10], ion: [0, 2, 4, 5, 7, 9, 11] };
  const STABS = [[0, 6, 10], [0, 3, 8, 11], [0, 7, 10, 13], [2, 6, 12]];
  const COMPS = [[[0, 3], [7, 4]], [[0, 2], [6, 2], [10, 4]], [[2, 3], [10, 5]], [[0, 5], [11, 4]]];

  /* Styles : ch = instrument des accords, cr = façon de jouer les accords, bs = basse, ld = instrument de la mélodie,
     dens = densité de la mélodie, dr = batterie, cut = filtre général, wow = pleurage de bande, crk = craquement vinyle,
     rv = réverbération, dl = écho, sw = swing, lcut = filtre de la mélodie */
  const STY = {
    classic:  { ch: "keys",   cr: "hold",   bs: "root",  ld: "tri",     dens: .32, dr: "classic", cut: 3200, wow: 7, crk: .6,  rv: .12, dl: .08, sw: .1,  lcut: 2300 },
    rhodes:   { ch: "rhodes", cr: "comp",   bs: "root",  ld: "rhodes",  dens: .3,  dr: "classic", cut: 3800, wow: 5, crk: .45, rv: .18, dl: .14, sw: .16, lcut: 2600 },
    piano:    { ch: "piano",  cr: "broken", bs: "root",  ld: "piano",   dens: .34, dr: "soft",    cut: 3000, wow: 6, crk: .7,  rv: .25, dl: .05, sw: .1,  lcut: 2600 },
    boombap:  { ch: "keys",   cr: "stab",   bs: "root",  ld: "vibes",   dens: .22, dr: "boombap", cut: 2800, wow: 9, crk: .9,  rv: .1,  dl: .16, sw: .2,  lcut: 3000 },
    jazz:     { ch: "rhodes", cr: "comp",   bs: "walk",  ld: "vibes",   dens: .45, g: .85, dr: "brush",   cut: 4500, wow: 3, crk: .4,  rv: .22, dl: 0,   sw: .3,  lcut: 3600, swU: 2, sc: "modal" },
    guitare:  { ch: "guitar", cr: "arp",    bs: "root",  ld: "guitar",  dens: .26, g: 1.1, dr: "rim",     cut: 4200, wow: 4, crk: .35, rv: .2,  dl: .2,  sw: .14, lcut: 3600 },
    neon:     { ch: "saw",    cr: "hold",   bs: "sub",   ld: "square",  dens: .3,  g: .85, dr: "trap",    cut: 5200, wow: 3, crk: .2,  rv: .25, dl: .3,  sw: .05, lcut: 1900, pump: 1 },
    jardin:   { ch: "pad",    cr: "hold",   bs: "root",  ld: "kalimba", ld2: "flute", dens: .4, g: 1.1, dr: "soft", cut: 3800, wow: 4, crk: .25, rv: .35, dl: .25, sw: .08, lcut: 4200 },
    nocturne: { ch: "piano",  cr: "flow",   bs: "drone", ld: "piano",   dens: .24, g: 1.25, dr: "soft",    cut: 3200, wow: 4, crk: .5,  rv: .42, dl: .1,  sw: .06, lcut: 3000 },
    sommeil:  { ch: "pad",    cr: "hold",   bs: "drone", ld: "kalimba", dens: .16, g: 1.7, dr: "none",    cut: 2400, wow: 5, crk: .3,  rv: .5,  dl: .3,  sw: 0,   lcut: 3400, len: 239 }
  };
  const T = (n, s, bpm, k, min, p, d, x) => Object.assign({ n, s, bpm, k, min, d: d || 0, p: p.split(" ").map((c) => { const i = c.indexOf(":"); return [+c.slice(0, i), c.slice(i + 1)]; }) }, x || {});

  const STATIONS = [
    { id: "radio", n: "Radio RéviMed", ic: "📻", d: "20 pistes : claviers, Rhodes, piano et boom-bap.", t: [
      T("Pluie sur l'internat", "piano", 74, 50, 1, "0:m9 5:m9 10:M7 3:M9", 0),
      T("Café froid, fiches chaudes", "rhodes", 82, 53, 0, "2:m9 7:9 0:M9 9:m7", 1),
      T("Garde de trois heures", "classic", 70, 48, 1, "0:m7 8:M7 3:M9 10:9", 2),
      T("Sous la lampe de bureau", "rhodes", 78, 55, 0, "5:M9 4:m7 2:m9 0:M7", 0),
      T("Stéthoscope et vinyle", "boombap", 88, 51, 0, "9:m9 2:m7 7:9 0:M9", 1),
      T("Le chat dort sur les cours", "piano", 72, 57, 1, "0:m9 3:M7 8:M9 7:m7", 2),
      T("Dernier tram", "classic", 80, 52, 0, "0:M7 9:m9 5:M7 4:m7", 0),
      T("Tension 120/80", "boombap", 86, 49, 1, "0:m7 5:m9 7:m7 3:M9", 1),
      T("Le thé qui refroidit", "rhodes", 68, 54, 0, "2:m7 7:9 4:m7 9:m9", 2),
      T("Aube avant l'examen", "classic", 84, 50, 0, "5:M9 7:9 4:m7 9:m9", 0),
      T("Couloirs de l'hôpital à minuit", "piano", 71, 52, 1, "0:m11 10:69 8:M7 7:m7", 3),
      T("Atlas d'anatomie ouvert", "rhodes", 79, 55, 0, "0:69 4:m7 9:m9 5:M7s11", 4),
      T("Neige sur Bucarest", "classic", 66, 50, 1, "0:m9 8:M7s11 3:69 5:m11", 3),
      T("Lame et lamelle", "boombap", 90, 49, 0, "0:M9 2:m11 4:m7 5:69", 4),
      T("Pause de midi à la fac", "rhodes", 77, 53, 0, "5:M7s11 4:m9 2:m11 7:9", 0),
      T("Grile jusqu'à l'aube", "boombap", 84, 56, 1, "0:m11 5:m9 3:M9 8:69", 2),
      T("Le microscope ronronne", "classic", 69, 51, 1, "0:m9 3:69 10:9 5:m11", 3),
      T("Bibliothèque presque vide", "piano", 76, 48, 0, "0:69 9:m11 2:m9 7:9", 4),
      T("Carnet de garde", "boombap", 92, 54, 1, "0:m7 8:M9 10:69 7:m9", 1),
      T("Lumière du matin sur les fiches", "classic", 86, 52, 0, "0:M7s11 9:m9 4:m11 5:69", 4)
    ] },
    { id: "jazz", n: "Jazz café", ic: "🎷", p: 300, d: "Contrebasse qui marche, balais, vibraphone et Rhodes, avec du swing.", t: [
      T("Expresso entre deux cours", "jazz", 92, 53, 0, "2:m9 7:9 0:M9 9:m9"),
      T("Ronde de nuit au club", "jazz", 86, 50, 1, "0:m9 5:9 10:M9 3:M7"),
      T("Contrebasse et caféine", "jazz", 96, 55, 0, "0:M9 9:m7 2:m9 7:9"),
      T("Vibraphone de minuit", "jazz", 88, 51, 1, "0:m11 5:9 0:m9 7:9"),
      T("Le serveur connaît mes fiches", "jazz", 90, 48, 0, "5:M9 4:m7 2:m9 7:9"),
      T("Dernière commande", "jazz", 82, 54, 1, "0:m9 8:M7 2:m7 7:9")
    ] },
    { id: "guitare", n: "Guitare au coin du feu", ic: "🎸", p: 300, d: "Arpèges de guitare nylon, percussions légères et écho chaud.", t: [
      T("Braises et bouquins", "guitare", 76, 52, 0, "0:M7 9:m7 5:M7 7:9", 0),
      T("Cordes de nylon", "guitare", 72, 55, 1, "0:m7 5:m7 10:M7 3:M7", 3),
      T("Veillée avant les partiels", "guitare", 80, 50, 0, "0:69 4:m7 5:M7 7:9", 0),
      T("Chalet dans les Carpates", "guitare", 70, 53, 1, "0:m9 8:M7 10:9 7:m7", 3),
      T("Feu de camp en sourdine", "guitare", 78, 49, 0, "5:M7 7:9 4:m7 9:m7", 0),
      T("La guitare de l'interne", "guitare", 74, 54, 0, "0:M7 2:m7 4:m7 5:69", 3)
    ] },
    { id: "neon", n: "Néons de nuit", ic: "🌃", p: 300, d: "Nappes synthé, grosse basse 808, clap et charleston qui roule : lofi de ville la nuit.", t: [
      T("Garde de nuit en néon", "neon", 88, 50, 1, "0:m9 8:M7 3:M9 10:9"),
      T("Boulevard désert", "neon", 84, 52, 1, "0:m7 10:9 8:M7 7:m7"),
      T("Écran du moniteur", "neon", 92, 49, 1, "0:m11 3:M7 5:m9 8:M7s11"),
      T("Taxi de 4 heures", "neon", 80, 55, 0, "0:M7s11 9:m9 5:M7 7:9"),
      T("Pixels et pansements", "neon", 90, 51, 1, "0:m9 5:m7 8:M9 7:m7"),
      T("Ville qui ne dort pas", "neon", 86, 53, 1, "0:m7 3:M9 10:69 8:M7")
    ] },
    { id: "jardin", n: "Jardin japonais", ic: "🎋", p: 300, d: "Kalimba, flûte et nappes douces sur gamme pentatonique.", t: [
      T("Pétales sur le cahier", "jardin", 72, 52, 0, "0:69 9:m7 5:M7s11 7:9", 0),
      T("Pont de bois", "jardin", 68, 55, 1, "0:m11 5:m9 3:69 10:9", 3),
      T("Thé vert et sémiologie", "jardin", 74, 50, 0, "5:M9 7:69 9:m7 0:69", 0),
      T("Carpes dans le bassin", "jardin", 66, 53, 1, "0:m9 10:69 8:M7s11 7:m11", 3),
      T("Bambous sous le vent", "jardin", 76, 49, 0, "0:M9 2:m11 5:69 7:9", 0),
      T("Lanterne de papier", "jardin", 70, 54, 1, "0:m7 8:69 3:M9 5:m9", 3)
    ] },
    { id: "nocturne", n: "Nocturnes au piano", ic: "🎹", p: 300, d: "Piano qui coule en arpèges, grande réverbération, batterie discrète ou absente.", t: [
      T("Hôpital sous la neige", "nocturne", 64, 50, 1, "0:m9 8:M7 3:M9 10:9", 0, { dr: "none" }),
      T("Lettre à un futur médecin", "nocturne", 70, 53, 0, "0:M9 9:m9 5:M7s11 7:9", 0),
      T("Ondée sur la vitre", "nocturne", 66, 48, 1, "0:m11 5:m9 8:M7 7:m7", 3),
      T("Salle de garde, 2 h du matin", "nocturne", 60, 55, 1, "0:m9 3:69 8:M7s11 7:m7", 0, { dr: "none" }),
      T("Valse des globules", "nocturne", 72, 51, 0, "0:69 4:m7 5:M9 7:9", 3),
      T("Dernière page du polycopié", "nocturne", 68, 54, 0, "5:M7s11 4:m9 2:m11 0:M9", 0)
    ] },
    { id: "sommeil", n: "Avant de dormir", ic: "🌙", p: 250, d: "Ambient sans batterie, très lent, pour relire ses fiches avant de dormir.", t: [
      T("Respiration lente", "sommeil", 56, 50, 0, "0:M9 5:M7s11 0:69 7:9"),
      T("Fréquence cardiaque au repos", "sommeil", 58, 53, 1, "0:m9 8:M7 5:m11 3:69"),
      T("Nuages de coton", "sommeil", 60, 48, 0, "0:69 9:m11 5:M9 4:m7"),
      T("Lune au-dessus de l'internat", "sommeil", 56, 52, 1, "0:m11 10:69 8:M7s11 5:m9"),
      T("Paupières lourdes", "sommeil", 54, 55, 0, "5:M9 0:69 2:m11 7:9"),
      T("Sommeil paradoxal", "sommeil", 58, 50, 1, "0:m9 3:M9 10:69 8:M7")
    ] }
  ];
  const AMB = [
    { id: "pluie", n: "Pluie", ic: "🌧️", p: 120, d: "Pluie sur la fenêtre, en fond sous la musique.", lv: .35 },
    { id: "feu", n: "Feu de cheminée", ic: "🔥", p: 150, d: "Grondement doux et crépitements du bois.", lv: .4 },
    { id: "cafe", n: "Café", ic: "☕", p: 150, d: "Murmure de salle et tasses qui tintent.", lv: .85 },
    { id: "oiseaux", n: "Oiseaux du matin", ic: "🐦", p: 120, d: "Petits chants d'oiseaux de temps en temps.", lv: .6 },
    { id: "orage", n: "Orage lointain", ic: "⛈️", p: 180, d: "Tonnerre qui gronde au loin (va bien avec la pluie).", lv: .8 }
  ];
  const UPG = [
    { id: "shuffle", n: "Lecture aléatoire", ic: "🔀", p: 80, d: "Mélange l'ordre des pistes de la station." },
    { id: "pomodoro", n: "Minuteur Pomodoro", ic: "🍅", p: 250, d: "25 min de révision, 5 min de pause : la musique s'efface pendant la pause, un carillon marque chaque étape." },
    { id: "or", n: "Vinyle doré", ic: "💿", p: 500, d: "La platine du thème Cozy lofi passe au disque d'or. Purement pour la frime." }
  ];
  const SHOP = [
    ...STATIONS.filter((s) => s.p).map((s) => ({ id: s.id, k: "st", n: s.n, ic: s.ic, p: s.p, d: `${s.t.length} pistes · ${s.d}` })),
    ...AMB.map((a) => ({ id: a.id, k: "amb", n: `Ambiance ${a.n.toLowerCase()}`, ic: a.ic, p: a.p, d: a.d })),
    ...UPG.map((u) => ({ id: u.id, k: "up", n: u.n, ic: u.ic, p: u.p, d: u.d }))
  ];
  const owned = () => { try { return (PROG.S && PROG.S.lofi) || []; } catch (e) { return []; } };
  /* les achats ne servent que dans le thème Cozy lofi acheté et actif (pas pendant l'aperçu du thème) */
  const cozy = () => { try { return PROG.S.skin === "cozy" && PROG.S.owned.includes("cozy"); } catch (e) { return false; } };
  const has = (id) => id === "radio" || (cozy() && owned().includes(id));

  /* ---------------- moteur ---------------- */
  let ac = null, N = {}, noise, crkBuf, PW, ks = {}, timer = 0;
  let list = [], order = [], oi = 0, tr = null, sty = null, cur = null, sp = .2, len = 179, bars = 1, tStart = 0, next = 0, step = 0;
  let stationId = store.get("revimed.lofiStation", "radio"), shuffle = !!store.get("revimed.lofiShuffle", false);
  let vol = store.get("revimed.lofiVol", 0.8), ambSet = new Set(store.get("revimed.lofiAmb", [])), ducked = false;
  let previewing = null, pvTimer = 0, pvCb = null, pvAmb = null, nb = 0, nc = 0, nt = 0;

  const gn = (dest, v) => { const g = ac.createGain(); if (v !== undefined) g.gain.value = v; if (dest) g.connect(dest); return g; };
  const filt = (type, fq, dest, q) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = fq; if (q) b.Q.value = q; if (dest) b.connect(dest); return b; };
  function osc(type, fr, t, end, dest, wobble) {
    const x = ac.createOscillator(); if (typeof type === "string") x.type = type; else x.setPeriodicWave(type);
    x.frequency.value = fr; x.connect(dest);
    if (wobble !== false) { N.wow.connect(x.detune); x.onended = () => { try { N.wow.disconnect(x.detune); } catch (e) {} }; }
    x.start(t); x.stop(end + .1); return x;
  }
  /* enveloppe « nappe » : attaque, petite chute, extinction à la fin */
  function envAD(g, t, a, peak, end) {
    const d = end - t; a = Math.min(a, d * .3);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(peak * .35, t + a + Math.min(.7, d * .5)); g.gain.exponentialRampToValueAtTime(0.0001, end);
  }
  /* enveloppe « pincée » : attaque sèche puis décroissance (tau en s) */
  function envP(g, t, peak, tau, end) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .006);
    g.gain.setTargetAtTime(0.0001, t + .006, tau); g.gain.setTargetAtTime(0.0001, Math.max(t + .01, end - .05), .015);
  }
  function nz(t, len, type, fq, v, q, dest) {
    const s = ac.createBufferSource(), fl = filt(type, fq, null, q), g = gn(dest || N.bus);
    s.buffer = noise; s.connect(fl); fl.connect(g);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.start(t, Math.random() * .5); s.stop(t + len + .05);
  }
  function ksBuf(m) {   // corde pincée (Karplus-Strong), calculée une fois par note
    if (ks[m]) return ks[m];
    const sr = ac.sampleRate, P = Math.max(2, Math.round(sr / f(m))), L = Math.floor(sr * 2.4), b = ac.createBuffer(1, L, sr), d = b.getChannelData(0);
    let prev = 0; for (let i = 0; i < P; i++) { const r = Math.random() * 2 - 1; d[i] = (r + prev) * .5; prev = r; }
    const k = m < 52 ? .998 : .996;
    for (let i = P; i < L; i++) d[i] = k * .5 * (d[i - P] + d[i - P + 1 < i ? i - P + 1 : i - P]);
    return (ks[m] = b);
  }

  /* ---- instruments : m = note MIDI, d = durée (s), v = volume relatif, out = destination ---- */
  const INST = {
    keys(m, t, d, v, out) { const a = gn(out); envAD(a, t, .02, .05 * v, t + d); osc("sine", f(m), t, t + d, a); const b = gn(out); envAD(b, t, .02, .01 * v, t + d * .45); osc("triangle", f(m + 12), t, t + d * .45, b); },
    rhodes(m, t, d, v, out) {
      const a = gn(out); envP(a, t, .075 * v, .9, t + d); const c = osc("sine", f(m), t, t + d, a);
      const mg = gn(c.frequency); mg.gain.setValueAtTime(f(m) * 1.6, t); mg.gain.setTargetAtTime(f(m) * .08, t, .25); osc("sine", f(m), t, t + d, mg, false);
    },
    piano(m, t, d, v, out) { const a = gn(out); envP(a, t, .085 * v, m < 60 ? 1.3 : .75, t + d); osc(PW, f(m), t, t + d, a); },
    guitar(m, t, d, v, out) {
      const s = ac.createBufferSource(), a = gn(out, .16 * v); s.buffer = ksBuf(m); s.connect(a);
      if (s.detune) { N.wow.connect(s.detune); s.onended = () => { try { N.wow.disconnect(s.detune); } catch (e) {} }; }
      a.gain.setValueAtTime(.16 * v, t); a.gain.setTargetAtTime(0.0001, Math.max(t + .01, t + d - .06), .02);
      s.start(t); s.stop(t + Math.min(d, 2.3) + .05);
    },
    saw(m, t, d, v, out) { [-8, 8].forEach((dt) => { const a = gn(out); envAD(a, t, .35, .022 * v, t + d); osc("sawtooth", f(m) * Math.pow(2, dt / 1200), t, t + d, a); }); },
    pad(m, t, d, v, out) { const a = gn(out); envAD(a, t, .7, .045 * v, t + d); osc("sine", f(m), t, t + d, a); const b = gn(out); envAD(b, t, .9, .012 * v, t + d); osc("triangle", f(m + 12), t, t + d, b); },
    vibes(m, t, d, v, out) { const a = gn(out); envP(a, t, .06 * v, 1.1, t + d); osc("sine", f(m), t, t + d, a); const b = gn(out); envP(b, t, .012 * v, .12, t + Math.min(d, .5)); osc("sine", f(m) * 4, t, t + Math.min(d, .5), b, false); },
    kalimba(m, t, d, v, out) { const a = gn(out); envP(a, t, .08 * v, .5, t + d); osc("sine", f(m), t, t + d, a, false); const b = gn(out); envP(b, t, .02 * v, .05, t + .3); osc("sine", f(m) * 5.4, t, t + .3, b, false); },
    flute(m, t, d, v, out) {
      const a = gn(out); envAD(a, t, .08, .045 * v, t + d); const x = osc("sine", f(m), t, t + d, a); N.vib.connect(x.detune);
      const s = ac.createBufferSource(), bp = filt("bandpass", f(m) * 1.5, null, 1.5), g = gn(out); s.buffer = noise; s.loop = true; s.connect(bp); bp.connect(g);
      envAD(g, t, .06, .012 * v, t + d); s.start(t, Math.random() * .5); s.stop(t + d + .05);
    },
    tri(m, t, d, v, out) { const a = gn(out); envAD(a, t, .02, .045 * v, t + d); osc("triangle", f(m), t, t + d, a); },
    square(m, t, d, v, out) { const a = gn(out); envAD(a, t, .02, .02 * v, t + d); osc("square", f(m), t, t + d, a); }
  };
  const DEST = { keys: "keys", rhodes: "trem", vibes: "trem", piano: "piano", guitar: "piano", saw: "pad", pad: "pad", kalimba: "bus", flute: "bus", tri: "keys", square: "keys" };
  const voice = (inst, m, t, d, lead, v) => INST[inst](m, t, d, v || 1, lead ? N.lead : N[DEST[inst]]);

  /* ---- batterie ---- */
  function kick(t, v, hi, lo, dec) {
    const o = ac.createOscillator(), g = gn(N.bus); o.type = "sine";
    o.frequency.setValueAtTime(hi || 118, t); o.frequency.exponentialRampToValueAtTime(lo || 44, t + (dec ? .09 : .12));
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (dec || .42));
    o.connect(g); o.start(t); o.stop(t + (dec || .42) + .05);
    if (sty.pump) { const p = N.pump.gain; p.cancelScheduledValues(t); p.setValueAtTime(.25, t); p.linearRampToValueAtTime(1, t + sp * 3.5); }
  }
  function snare(t, v) { nz(t, .2, "bandpass", 1900, v, .7); const o = ac.createOscillator(), g = gn(N.bus); o.type = "triangle"; o.frequency.value = 185; g.gain.setValueAtTime(v * .5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .1); o.connect(g); o.start(t); o.stop(t + .12); }
  const hat = (t, l, v) => nz(t, l, "highpass", 7500, v);
  function ride(t, v) {
    const hp = filt("highpass", 7000, null), g = gn(N.bus); hp.connect(g);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .55);
    [263, 400, 421, 474, 587, 845].forEach((fq) => { const o = ac.createOscillator(); o.type = "square"; o.frequency.value = fq * 2.1; o.connect(hp); o.start(t); o.stop(t + .6); });
  }
  function clap(t, v) { [0, .012, .024].forEach((dt, i) => nz(t + dt, i === 2 ? .18 : .02, "bandpass", 1400, v, 1.1)); }
  function rim(t, v) { const o = ac.createOscillator(), g = gn(N.bus); o.type = "triangle"; o.frequency.value = 1750; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .045); o.connect(g); o.start(t); o.stop(t + .06); nz(t, .03, "bandpass", 3500, v * .6, 2); }

  function drums(kit, s, b, t) {
    const kp = KICK[tr.d] || KICK[0];
    if (kit === "classic") {
      if (kp.includes(s)) kick(t, .9);
      if (s === 4 || s === 12) snare(t, .32);
      if (tr.d === 2 && s === 15) snare(t, .07);
      if (s % 2 === 0) hat(t + (s % 4 === 2 ? sp * .33 : 0), s === 14 && b % 2 ? .2 : .05, s % 4 === 0 ? .06 : .04);
    } else if (kit === "soft") {
      if (kp.includes(s)) kick(t, .55, 100, 46);
      if (s === 4 || s === 12) { nz(t, .16, "bandpass", 1300, .16, .8); rim(t, .03); }
      if (s % 2 === 0) hat(t, .04, s % 4 === 0 ? .035 : .022);
    } else if (kit === "boombap") {
      if ([0, 7, 10].includes(s) || (s === 14 && b % 2)) kick(t, 1, 125, 42, .45);
      if (s === 4 || s === 12) { snare(t, .42); nz(t, .12, "lowpass", 900, .12); }
      if (s === 7 && b % 2 === 0) snare(t, .05);
      if (s % 2 === 0) hat(t, s === 14 && b % 2 === 0 ? .3 : .05, s % 4 === 0 ? .07 : .045);
    } else if (kit === "brush") {
      if (s === 0 || s === 8) kick(t, .35, 90, 45);
      if (s % 4 === 0) nz(t, sp * 3.6, "bandpass", 2600, .03, .5);
      if (s === 4 || s === 12) nz(t, .26, "bandpass", 3000, .12, .4);
      if ([0, 4, 6, 8, 12, 14].includes(s)) ride(t, s % 4 === 2 ? .028 : .045);
    } else if (kit === "rim") {
      if (kp.includes(s)) kick(t, .6, 105, 45);
      if (s === 4 || s === 12) rim(t, .12);
      hat(t, .035, s % 4 === 2 ? .045 : .018);
    } else if (kit === "trap") {
      if (s === 0 || s === (b % 2 ? 10 : 11)) kick(t, .95, 150, 40, .8);
      if (s === 8) clap(t, .3);
      if (b % 4 === 3 && s >= 12) { hat(t, .03, .035); hat(t + sp / 2, .03, .03); }
      else if (s % 2 === 0) hat(t, .04, s % 4 === 0 ? .05 : .035);
    }
  }

  /* ---- mélodie : deux motifs de 2 mesures par piste, joués selon un plan A A B A · B A ---- */
  function motif(r, dens) {
    const m = []; let deg = 3 + Math.floor(r() * 3);
    for (let s = 0; s < 32; s += r() < .2 ? 1 : 2) if (r() < dens) { deg = Math.max(0, Math.min(10, deg + [-2, -1, -1, 0, 1, 1, 2][Math.floor(r() * 7)])); m.push([s, deg, 0]); }
    m.forEach((x, i) => { x[2] = (i + 1 < m.length ? m[i + 1][0] : 32) - x[0]; });
    return m;
  }
  const PLAN = ["A", "A", "B", "A", "", "B", "A", ""];
  function lead(s, b, t) {
    if (b < 4 || b >= bars - 3) return;
    const ph = PLAN[Math.floor((b - 4) / 2) % PLAN.length]; if (!ph) return;
    const off = ((b - 4) % 2) * 16 + s, L = cur.sc.length, inst = cur.alt && Math.floor((b - 4) / 16) % 2 ? sty.ld2 : sty.ld;
    for (const [st, deg, du] of cur[ph]) if (st === off) {
      const mm = tr.k + 12 + cur.sc[deg % L] + 12 * Math.floor(deg / L);
      voice(inst, mm, t, Math.min(sp * du * 1.1, 1.8), true);
    }
  }

  function play(st, t) {
    const s = st % 16, b = Math.floor(st / 16);
    if (b >= bars) return;
    const kit = tr.dr || sty.dr, dOn = kit !== "none" && b >= 2 && b < bars - 2 && b % 16 < 14;
    const [off, ty] = tr.p[b % 4], ch = IV[ty]; let r = tr.k + off; while (r > 55) r -= 12;
    /* accords */
    switch (sty.cr) {
      case "hold": if (s === 0) ch.forEach((iv, i) => voice(sty.ch, r + iv, t + i * .02, sp * 15.5)); break;
      case "comp": for (const [cs, cd] of COMPS[(b * 7 + cur.seed) % COMPS.length]) if (s === cs) ch.forEach((iv, i) => voice(sty.ch, r + iv, t + i * .012, sp * cd * 1.6)); break;
      case "stab": if (cur.stab.includes(s)) ch.forEach((iv, i) => voice(sty.ch, r + iv, t + i * .008, sp * 2.2, false, 1.3)); if (s === 0 && b % 4 === 0) ch.forEach((iv) => voice("pad", r + iv, t, sp * 60, false, .5)); break;
      case "arp": { const tn = ch.map((iv) => r + 12 + iv); if (s === 0) voice(sty.ch, r, t, sp * 15); if (s % 2 === 0) { const k = [0, 1, 2, 3, 2, 1, 3, 2][(s / 2) % 8]; voice(sty.ch, tn[k % tn.length], t, sp * 6, false, .8); } break; }
      case "broken": if (s === 0) ch.slice(0, 3).forEach((iv, i) => voice(sty.ch, r + iv, t + i * .015, sp * 15)); if (s === 6 || s === 10 || s === 14) voice(sty.ch, r + 12 + ch[(s / 2 - 2) % ch.length], t, sp * 6, false, .8); break;
      case "flow": if (s % 2 === 0) { const tn = [...ch.map((iv) => r + iv), ...ch.map((iv) => r + 12 + iv)], k = [0, 2, 4, 6, 7, 5, 3, 1][(s / 2) % 8]; voice(sty.ch, tn[k % tn.length], t, sp * 8, false, .75); } break;
    }
    /* basse */
    const bo = (m, d, v, inst) => { const a = gn(N.bass); if (inst === "up") { envP(a, t, v, .28, t + d); osc("triangle", f(m), t, t + d, a); } else { envAD(a, t, .02, v, t + d); osc("sine", f(m), t, t + d, a); } };
    if (sty.bs === "root") { if (s === 0) bo(r - 12, sp * 7, .24); if (s === 10 && dOn) bo(r - 12, sp * 4, .18); }
    else if (sty.bs === "walk") {
      if (!dOn) { if (s === 0) bo(r - 12, sp * 14, .2); }
      else if (s % 4 === 0) { const [no] = tr.p[(b + 1) % 4]; let rn = tr.k + no; while (rn > 55) rn -= 12;
        const m = [r - 12, r - 12 + ch[1], r - 12 + ch[2], rn - 12 + (rn > r ? -1 : 1)][s / 4]; bo(m, sp * 3.8, .42, "up"); }
    } else if (sty.bs === "sub") { if (s === 0) bo(r - 12, sp * (dOn ? 9 : 15), .34); if (s === (b % 2 ? 10 : 11) && dOn) bo(r - 12, sp * 5, .3); }
    else if (sty.bs === "drone") { if (s === 0 && b % 2 === 0) { const a = gn(N.bass); envAD(a, t, .8, .16, t + sp * 31); osc("sine", f(r - 12), t, t + sp * 31, a); } }
    if (dOn) drums(kit, s, b, t);
    lead(s, b, t);
  }

  /* ---- ambiances ---- */
  function buffers() {
    const sr = ac.sampleRate, mk = (sec, fn) => { const b = ac.createBuffer(1, Math.floor(sr * sec), sr); fn(b.getChannelData(0), sr); return b; };
    N.rainB = mk(6, (d, sr) => { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * .1848) * .11; }
      for (let k = 0; k < 6 * 40; k++) { const p = Math.floor(Math.random() * (d.length - 400)), a = .15 + Math.random() * .5; for (let j = 0; j < 300; j++) d[p + j] += a * (Math.random() * 2 - 1) * Math.exp(-j / 40); } });
    N.brownB = mk(6, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.2; } });
    N.fireB = mk(7, (d, sr) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 2; }
      for (let k = 0; k < 7 * 9; k++) { const p = Math.floor(Math.random() * (d.length - 600)), a = Math.random() < .15 ? .9 : .15 + Math.random() * .35, w = 20 + Math.random() * 80; for (let j = 0; j < 500; j++) d[p + j] += a * (Math.random() * 2 - 1) * Math.exp(-j / w); } });
    N.cafeB = mk(8, (d, sr) => { let e = 0, tg = 0; for (let i = 0; i < d.length; i++) { if (i % Math.floor(sr / 7) === 0) tg = Math.random() < .3 ? .1 : .4 + Math.random() * .6; e += (tg - e) * .0006; d[i] = (Math.random() * 2 - 1) * e * .5; } });
  }
  function ambBuild() {
    N.amb = gn(N.vg, 1); N.ambG = {};
    AMB.forEach((a) => { N.ambG[a.id] = gn(N.amb, 0); });
    const loop = (buf, chain) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(chain); s.start(); };
    loop(N.rainB, filt("highpass", 350, filt("lowpass", 5500, N.ambG.pluie)));
    loop(N.fireB, filt("lowpass", 5000, N.ambG.feu));
    loop(N.cafeB, filt("bandpass", 650, N.ambG.cafe, .7));
    AMB.forEach((a) => { if (ambActive(a.id)) N.ambG[a.id].gain.value = a.lv; });
  }
  const ambActive = (id) => (pvAmb ? pvAmb === id : ambSet.has(id) && has(id));
  function ambTick(now) {
    if (ambActive("oiseaux") && now > nb) { birds(now + .05); nb = now + 1.5 + Math.random() * 5; }
    if (ambActive("cafe") && now > nc) { clink(now + .05); nc = now + 4 + Math.random() * 9; }
    if (ambActive("orage") && now > nt) { thunder(now + .05); nt = now + 18 + Math.random() * 35; }
  }
  function birds(t) {
    const n = 2 + Math.floor(Math.random() * 4), base = 2300 + Math.random() * 1500;
    for (let j = 0; j < n; j++) {
      const t0 = t + j * (.09 + Math.random() * .07), o = ac.createOscillator(), g = gn(N.ambG.oiseaux); o.type = "sine"; o.connect(g);
      o.frequency.setValueAtTime(base, t0); o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * .4), t0 + .05); o.frequency.exponentialRampToValueAtTime(base * .9, t0 + .09);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(.15, t0 + .015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + .09);
      o.start(t0); o.stop(t0 + .1);
    }
  }
  function clink(t) { const b = 2700 + Math.random() * 600; [1, 1.47].forEach((r) => { const o = ac.createOscillator(), g = gn(N.ambG.cafe); o.frequency.value = b * r; o.connect(g); g.gain.setValueAtTime(.03 / r, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .35); o.start(t); o.stop(t + .4); }); }
  function thunder(t) {
    const s = ac.createBufferSource(), lp = filt("lowpass", 160 + Math.random() * 120, null), g = gn(N.ambG.orage); s.buffer = N.brownB; s.connect(lp); lp.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(.9, t + .35 + Math.random() * .5); g.gain.setTargetAtTime(0.0001, t + 1.2, 1.3);
    s.start(t, Math.random() * 2); s.stop(t + 6);
  }

  /* ---- graphe audio ---- */
  function build(ctx) {
    ac = ctx; ks = {}; N = {};
    const sr = ac.sampleRate;
    noise = ac.createBuffer(1, sr, sr); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    PW = ac.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, .42, .22, .12, .06, .03]));
    N.vg = gn(ac.destination, vol * vol); N.duck = gn(N.vg, ducked ? 0.0001 : 1); N.mg = gn(N.duck);
    N.mg.gain.setValueAtTime(0.0001, ac.currentTime); N.mg.gain.exponentialRampToValueAtTime(.75, ac.currentTime + 2.5);
    N.comp = ac.createDynamicsCompressor(); N.comp.connect(N.mg);
    N.lp = filt("lowpass", 3200, N.comp);
    const sh = ac.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) cv[i] = Math.tanh(1.6 * (i / 511.5 - 1)); sh.curve = cv; sh.connect(N.lp);
    N.bus = gn(sh, .8);
    /* réverbération (réponse impulsionnelle générée) et écho */
    const ir = ac.createBuffer(2, Math.floor(sr * 2.8), sr); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    N.conv = ac.createConvolver(); N.conv.buffer = ir; N.conv.connect(N.lp); N.rv = gn(N.conv, .12); N.bus.connect(N.rv);
    N.dly = ac.createDelay(2); N.dly.delayTime.value = .5; const fb = gn(N.dly, .38), dlf = filt("lowpass", 2200, N.lp); N.dly.connect(fb); N.dly.connect(dlf);
    N.dl = gn(N.dly, .1);
    N.keys = filt("lowpass", 1500, N.bus); N.piano = filt("lowpass", 2600, N.bus); N.bass = filt("lowpass", 900, N.bus);
    N.pump = gn(N.bus, 1); N.pad = filt("lowpass", 1100, N.pump);
    N.trem = gn(N.keys, .8); const tl = ac.createOscillator(), td = gn(N.trem.gain, .2); tl.frequency.value = 4.6; tl.connect(td); tl.start();
    N.lead = filt("lowpass", 2300, N.bus); N.lead.connect(N.dl);
    const lfo = ac.createOscillator(); lfo.frequency.value = .45; N.wow = gn(null, 7); lfo.connect(N.wow); lfo.start();
    const vl = ac.createOscillator(); vl.frequency.value = 5.2; N.vib = gn(null, 9); vl.connect(N.vib); vl.start();
    /* craquements de vinyle */
    crkBuf = ac.createBuffer(1, sr * 4, sr); const cd = crkBuf.getChannelData(0);
    for (let i = 0; i < cd.length; i++) cd[i] = (Math.random() * 2 - 1) * .006 + (Math.random() < .0005 ? (Math.random() * 2 - 1) * (.25 + Math.random() * .5) : 0);
    const cs = ac.createBufferSource(); cs.buffer = crkBuf; cs.loop = true; N.crk = gn(N.comp, .6); cs.connect(filt("highpass", 900, N.crk)); cs.start();
    buffers(); ambBuild();
  }
  function setTrack(i, t0) {
    oi = i; tr = list[order[oi]]; sty = STY[tr.s];
    const r = rng(hash(tr.n));
    sp = 60 / tr.bpm / 4; len = tr.len || sty.len || 179; bars = Math.floor(len / (sp * 16));
    cur = { seed: Math.floor(r() * 1000), sc: sty.sc === "modal" ? (tr.min ? SC.dor : SC.ion) : (tr.min ? SC.pmin : SC.pmaj),
      A: motif(r, sty.dens), B: motif(r, sty.dens * .85), stab: STABS[Math.floor(r() * STABS.length)], alt: !!sty.ld2 };
    const set = (p, v) => p.setTargetAtTime(v, t0, .4);
    set(N.lp.frequency, sty.cut); set(N.bus.gain, .8 * (sty.g || 1)); set(N.wow.gain, sty.wow); set(N.crk.gain, sty.crk); set(N.rv.gain, sty.rv); set(N.dl.gain, sty.dl); set(N.lead.frequency, sty.lcut);
    N.dly.delayTime.setValueAtTime(Math.min(1.9, sp * 3), t0);
    tStart = t0; next = t0; step = 0;
  }
  const swingOff = (st) => { const u = sty.swU || 1; return st % (2 * u) === u ? (tr.sw !== undefined ? tr.sw : sty.sw) * sp * u : 0; };
  function schedule(until) {
    while (next < until) {
      if (next >= tStart + len) { advance(tStart + len + 1); continue; }
      play(step, next + swingOff(step)); next += sp; step++;
    }
  }
  function advance(t0) { let i = oi + 1; if (i >= list.length) { i = 0; if (shuffle) mkOrder(); } setTrack(i, t0); }
  function tick() { if (!ac) return; const now = ac.currentTime; schedule(now + (document.hidden ? 1.5 : .2)); ambTick(now); }
  function mkOrder(keepFirst) {
    order = list.map((_, i) => i);
    if (shuffle) { for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      if (keepFirst !== undefined) { order.splice(order.indexOf(keepFirst), 1); order.unshift(keepFirst); } }
  }
  const station = (id) => STATIONS.find((s) => s.id === id) || STATIONS[0];
  function load(id) { if (!has(id)) id = "radio"; stationId = id; list = station(id).t; mkOrder(); }

  function start(id) {
    stop();
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    load(id || stationId); build(new AC());
    setTrack(0, ac.currentTime + .3); nb = nc = nt = 0;
    timer = setInterval(tick, 25);
    return true;
  }
  function stop() {
    clearInterval(timer); timer = 0; clearTimeout(pvTimer);
    if (ac) { const a = ac, g = N.mg, am = N.amb; ac = null; try { [g, am].forEach((x) => { x.gain.cancelScheduledValues(a.currentTime); x.gain.setTargetAtTime(0.0001, a.currentTime, .12); }); } catch (e) {} setTimeout(() => { try { a.close(); } catch (e) {} }, 600); }
    const cb = pvCb; previewing = null; pvAmb = null; pvCb = null; if (cb) cb();
  }
  function jump(i) { if (!ac) return; setTrack(Math.max(0, Math.min(list.length - 1, i)), ac.currentTime + .25); }

  /* Extrait de 20 s depuis la boutique (station ou ambiance), seulement si la radio ne joue pas */
  function preview(id, cb) {
    if (ac && !previewing) return false;
    if (previewing === id) { stop(); return true; }
    stop();
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    const st = STATIONS.find((s) => s.id === id);
    if (st) { list = st.t; order = list.map((_, i) => i); }
    else { pvAmb = id; list = station("radio").t; order = list.map((_, i) => i); }
    build(new AC());
    setTrack(0, ac.currentTime + .2);
    if (st) { step = 64; tStart = next - 64 * sp; } else { N.duck.gain.value = 0.0001; }
    nb = nc = nt = 0; previewing = id; pvCb = cb || null;
    timer = setInterval(tick, 25); pvTimer = setTimeout(stop, 20000);
    return true;
  }

  /* Rendu hors ligne, pour les tests : niveaux d'une piste (crête et RMS) */
  async function _render(id, i, secs, amb, solo) {
    const sr = 22050, ctx = new OfflineAudioContext(1, sr * secs, sr);
    list = station(id).t; order = list.map((_, k) => k); pvAmb = amb || null;
    build(ctx); setTrack(i, .1); step = 64; tStart = next - 64 * sp; if (solo) N.duck.gain.value = 0.0001;
    for (let t = 0; t < secs; t += .25) { schedule(t + .25); ambTick(t); }
    const buf = await ctx.startRendering(); ac = null; pvAmb = null;
    const d = buf.getChannelData(0); let pk = 0, sq = 0, nan = 0; for (const x of d) { if (x !== x) nan++; else { pk = Math.max(pk, Math.abs(x)); sq += x * x; } }
    return { name: list[order[i]].n, style: list[order[i]].s, peak: +pk.toFixed(3), rms: +Math.sqrt(sq / d.length).toFixed(4), nan };
  }

  return {
    STATIONS, AMB, UPG, SHOP, has, start, stop,
    get running() { return !!ac && !previewing; }, get previewing() { return previewing; },
    stations: () => STATIONS.filter((s) => has(s.id)),
    get station() { return stationId; },
    setStation(id) { if (!has(id)) return; store.set("revimed.lofiStation", id); load(id); if (ac && !previewing) jump(0); },
    get shuffle() { return shuffle; },
    setShuffle(on) { shuffle = !!on && has("shuffle"); store.set("revimed.lofiShuffle", shuffle); const c = order[oi]; mkOrder(c); oi = Math.max(0, order.indexOf(c)); },
    ambOn: (id) => ambSet.has(id) && has(id),
    setAmb(id, on) {
      if (on) ambSet.add(id); else ambSet.delete(id); store.set("revimed.lofiAmb", [...ambSet]);
      const a = AMB.find((x) => x.id === id); if (ac && a && !pvAmb) N.ambG[id].gain.setTargetAtTime(on && has(id) ? a.lv : 0, ac.currentTime, .4);
      if (on) { nb = nc = nt = 0; }
    },
    get vol() { return vol; },
    setVol(v) { vol = Math.max(0, Math.min(1, v)); store.set("revimed.lofiVol", vol); if (ac) N.vg.gain.setTargetAtTime(vol * vol, ac.currentTime, .03); },
    duck(on) { ducked = !!on; if (ac) N.duck.gain.setTargetAtTime(on ? 0.0001 : 1, ac.currentTime, .8); },
    chime() {
      if (!ac) return; const t = ac.currentTime + .05;
      [[880, 0], [1318.5, .18], [1760, .36]].forEach(([fq, dt]) => { const o = ac.createOscillator(), g = gn(N.vg); o.frequency.value = fq; o.connect(g); g.gain.setValueAtTime(0.0001, t + dt); g.gain.exponentialRampToValueAtTime(.12, t + dt + .01); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 2); o.start(t + dt); o.stop(t + dt + 2.1); });
    },
    toggle() { if (!ac) return; if (ac.state === "running") ac.suspend(); else ac.resume(); },
    next() { if (ac) jump((oi + 1) % list.length); },
    prev() { if (!ac) return; jump(ac.currentTime - tStart > 5 ? oi : oi - 1); },
    state() {
      if (!ac || !tr) return null;
      const L = (k) => (list[order[k]].len || STY[list[order[k]].s].len || 179) + 1;
      let before = 0; for (let k = 0; k < oi; k++) before += L(k);
      let total = 0; for (let k = 0; k < list.length; k++) total += L(k);
      const inT = Math.max(0, Math.min(len, ac.currentTime - tStart));
      return { i: oi, n: list.length, name: tr.n, style: tr.s, station: station(stationId).n, elapsed: before + inT, total, paused: ac.state !== "running" };
    },
    preview, _render
  };
})();
