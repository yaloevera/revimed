/* RéviMed — service worker : le site et les cours restent disponibles sans connexion.
   Stratégie :
   - pages, scripts, styles et cours (data/*.json) : réseau d'abord (délai 4 s), copie en cache en secours.
     En ligne, on a donc toujours la dernière version poussée sur GitHub ; hors ligne, la dernière vue.
   - pdf.js (vendor/) : cache d'abord (gros fichiers qui ne changent pas), chargé seulement à la première utilisation.
   - polices Google : copie en cache, rafraîchie en arrière-plan.
   À l'installation, tout le site et TOUS les chapitres listés dans data/index.json sont mis en cache.
   Augmenter VERSION seulement si la liste SHELL change (les contenus, eux, se mettent à jour seuls). */
const VERSION = "revimed-v5";
const SHELL = [
  "./", "index.html", "manifest.webmanifest",
  "css/style.css", "css/themes.css",
  "js/schema.js", "js/data.js", "js/store.js", "js/ai.js", "js/lofi.js", "js/themes.js", "js/fiche.js",
  "js/zip.js", "js/import.js", "js/gen.js", "js/importer.js", "js/app.js", "js/pwa.js",
  "data/index.json", "data/legacy-v1.json",
  "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"
];
const TIMEOUT = 4000;

async function cacheChapters(cache) {
  try {
    const r = await fetch("data/index.json", { cache: "no-cache" });
    if (!r.ok) return;
    await cache.put("data/index.json", r.clone());
    const idx = await r.json(), files = [];
    (idx.years || []).forEach((y) => (y.subjects || []).forEach((s) => (s.chapters || []).forEach((c) => {
      if (typeof c.file === "string" && !/^(\/|[a-z]+:)|\.\./i.test(c.file)) files.push("data/" + c.file);
    })));
    await Promise.all(files.map((f) => fetch(f, { cache: "no-cache" }).then((x) => (x.ok ? cache.put(f, x) : null)).catch(() => null)));
  } catch (e) { /* hors ligne pendant l'installation : les chapitres seront mis en cache à la première lecture */ }
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: "reload" })).catch(() => null)));
    await cacheChapters(cache);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* La page peut demander une remise à jour complète des cours (bouton « Télécharger tous les cours ») */
self.addEventListener("message", (e) => {
  if (e.data === "refresh-courses") e.waitUntil(caches.open(VERSION).then(cacheChapters).then(() => {
    if (e.source) e.source.postMessage("courses-ready");
  }));
});


async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  const net = fetch(req).then((r) => { if (r && r.ok && r.type === "basic") cache.put(req, r.clone()); return r; });
  const timer = new Promise((res) => setTimeout(res, TIMEOUT, null));
  try {
    const r = await Promise.race([net, timer]);
    if (r) return r;
  } catch (e) { /* réseau en échec : on tente le cache */ }
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  if (req.mode === "navigate") { const home = await cache.match("index.html"); if (home) return home; }
  return net;   // ni cache ni réseau rapide : on attend le réseau (ou son erreur)
}
async function cacheFirst(req) {
  const cache = await caches.open(VERSION), hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req); if (r && r.ok) cache.put(req, r.clone()); return r;
}
async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION), hit = await cache.match(req);
  const net = fetch(req).then((r) => { if (r && (r.ok || r.type === "opaque")) cache.put(req, r.clone()); return r; }).catch(() => null);
  return hit || (await net) || Response.error();
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    if (u.pathname.includes("/vendor/")) e.respondWith(cacheFirst(req));
    else e.respondWith(networkFirst(req));
  } else if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) e.respondWith(staleWhileRevalidate(req));
  /* le reste (API Claude, etc.) passe directement par le réseau */
});
