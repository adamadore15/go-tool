// Lets the phone raid page open with no signal: keeps the page's files, and refreshes them whenever online.
// Sprites are kept as they get shown. GitHub (the sync) is never cached.
const CACHE = 'gotool-raid-v1';
const CORE = ['raid.html', 'styles.css', 'dex.js', 'moves.js', 'dex-extra.js', 'sprites/index.js', 'store.js', 'sync.js', 'raids.js', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // network first (fresh files), the saved copy when offline
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
