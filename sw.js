// Keeps the app opening instantly and offline. Scores are never cached here.
// New files are used as soon as the network answers, so a push shows up on
// the next open without changing any version number.
const CACHE = "sports-v4-shell";
const SHELL = ["./", "css/app.css", "manifest.json", "icons/app.svg", "icons/app-180.png",
  ...["app", "api", "clean", "draw", "highlights", "leaguebar", "leagues", "odds", "onscreen", "parts", "store", "threads", "tracks", "util", "watch", "views/board", "views/game", "views/live", "views/news", "views/recap", "views/tables", "views/teams"].map((f) => `js/${f}.js`),
  ...["BarlowCondensed-SemiBold", "BarlowCondensed-Bold"].map((f) => `fonts/${f}.woff2`)];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("sports-v4-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  const key = request.mode === "navigate" ? new URL("./", self.registration.scope).href : request;
  const saved = () => caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true }));
  if (/\.(woff2|png|svg)$/.test(url.pathname)) return e.respondWith(saved().then((r) => r || fetch(request)));
  // Network first, but don't wait more than 2.5 s on a bad signal.
  e.respondWith((async () => {
    const net = fetch(request, { cache: "no-cache" }).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return r; });
    const slow = new Promise((ok) => setTimeout(ok, 2500)).then(saved);
    try { return (await Promise.race([net, slow])) || (await net); } catch { return (await saved()) || Response.error(); }
  })());
});
