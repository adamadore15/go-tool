// Lets the phone raid page open with no signal: keeps the page's files, and refreshes them whenever online.
// Sprites are kept as they get shown. GitHub (the sync) is never cached.
const CACHE = 'gotool-raid-v8';
const CORE = ['raid.html', 'styles.css', 'dex.js', 'moves.js', 'dex-extra.js', 'sprites/index.js', 'store.js', 'img/raids/egg-1.webp', 'img/raids/egg-3.webp', 'img/raids/egg-mega.webp', 'img/raids/egg-legendary.webp', 'img/raids/ultra-wormhole.webp', 'img/weather/sunny.webp', 'img/weather/rainy.webp', 'img/weather/partly.webp', 'img/weather/cloudy.webp', 'img/weather/windy.webp', 'img/weather/snow.webp', 'img/weather/fog.webp', 'img/kinds/shadow.webp', 'img/effects/blade.webp', 'img/effects/bash.webp', 'img/effects/dpunch.webp', 'img/effects/blade-banner.webp', 'img/effects/bash-banner.webp', 'img/effects/dpunch-banner.webp', 'img/types/bug.webp', 'img/types/dark.webp', 'img/types/dragon.webp', 'img/types/electric.webp', 'img/types/fairy.webp', 'img/types/fighting.webp', 'img/types/fire.webp', 'img/types/flying.webp', 'img/types/ghost.webp', 'img/types/grass.webp', 'img/types/ground.webp', 'img/types/ice.webp', 'img/types/normal.webp', 'img/types/poison.webp', 'img/types/psychic.webp', 'img/types/rock.webp', 'img/types/steel.webp', 'img/types/water.webp', 'sync.js', 'raids.js', 'bosses.js', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
// drop older versions' copies
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // network first (fresh files), the saved copy when offline. 'no-cache' asks GitHub Pages whether the file changed
  // instead of reusing the browser's own copy for up to 10 minutes, so an update shows on the next open.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
