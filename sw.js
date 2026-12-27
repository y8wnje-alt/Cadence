/* Hors connexion. publier.bat augmente VERSION à chaque mise à jour. */
const VERSION = "cadence-v4";
const FILES = ["./", "index.html", "style.css", "core.js", "mouvements.js", "app.js", "manifest.webmanifest", "sora.woff2", "manrope.woff2", "icon-192.png", "icon-512.png", "icon-maskable-512.png"];
const fill = () => caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))));
self.addEventListener("install", e => { e.waitUntil(fill().then(() => self.skipWaiting())); });
/* Ne supprime que les anciens caches de Cadence, jamais ceux des autres applis de la même adresse */
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("cadence-v") && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener("message", e => {
  if (e.data === "verifier-cache") e.waitUntil(caches.open(VERSION).then(c => c.keys()).then(k => k.length < FILES.length ? fill() : null).catch(() => {}));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
