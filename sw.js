// Caches only this site's own static files. Prompts, sign-in and AI calls
// go to other origins and are never touched by this worker.
const CACHE = "arai-lab-v2";
const SHELL = [
  "./", "index.html", "privacy.html", "manifest.webmanifest",
  "assets/css/styles.css",
  "assets/js/app.js", "assets/js/auth.js", "assets/js/config.js", "assets/js/data.js",
  "assets/js/demo.js", "assets/js/gemini.js", "assets/js/lib.js", "assets/js/render.js",
  "assets/js/store.js",
  "assets/js/labs/check.js", "assets/js/labs/common.js", "assets/js/labs/memory.js",
  "assets/js/labs/prompt.js", "assets/js/labs/rules.js",
  "assets/img/arai-logo-64.png", "assets/img/arai-logo-128.png", "assets/img/arai-logo-256.png",
  "assets/img/icon-192.png", "assets/img/icon-512.png", "assets/img/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first so a new deploy shows up right away; cache is the offline fallback.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("index.html")))
  );
});
