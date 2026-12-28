// Offline support: serves files from the cache straight away and refreshes them
// in the background, so a new version shows up on the next launch.
// Add each new game's files to FILES.

const CACHE = "nost-games-v7";
const FILES = [
  "./",
  "index.html",
  "games.js",
  "home.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
  "games/shared/phone.css",
  "games/shared/install.js",
  "games/shared/lcd.js",
  "games/snake/",
  "games/snake/index.html",
  "games/snake/snake.js",
  "games/bricks/",
  "games/bricks/index.html",
  "games/bricks/bricks.js",
  "games/star-patrol/",
  "games/star-patrol/index.html",
  "games/star-patrol/star-patrol.js",
  "games/worries/",
  "games/worries/index.html",
  "games/worries/worries.css",
  "games/worries/cover.png",
  "games/worries/worries.js",
  "games/worries/levels/cant-fix-it.js",
  "games/still-right/",
  "games/still-right/index.html",
  "games/still-right/still-right.css",
  "games/still-right/level.js",
  "games/still-right/still-right.js",
  "games/still-right/cover.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      event.waitUntil(network);
      return cached || network;
    })
  );
});
