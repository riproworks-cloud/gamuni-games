// Offline support. The site itself: answer from the cache, refresh it in the background (stale-while-revalidate).
// Fonts and three.js come from other hosts and never change under the same URL, so they are kept in their own cache.
// Bump VERSION on every publish and never use a number twice: pages opened after the update are then new at once.
// What earlier versions had stored stays as a spare that answers only when the network fails, so a game played
// before still opens offline.
const VERSION = 'v35';
const CACHE = `gamuni-${VERSION}`;
const SHARED = 'gamuni-shared-1';
const SHARED_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com'];
const PRECACHE = [
  './',
  './about.html',
  './manifest.webmanifest',
  './assets/css/base.css',
  './assets/js/core.js',
  './assets/js/ads.js',
  './assets/img/icon.svg',
  './games/registry.js',
];
const OFFLINE_PAGE = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>通信できません - Gamuni Games</title><style>
body { margin: 0; min-height: 100vh; display: grid; place-content: center; justify-items: center; gap: 12px; padding: 24px; box-sizing: border-box; text-align: center;
  background: #13111b; color: #eeeaf6; font: 1rem/1.7 "DotGothic16", "BIZ UDPGothic", "Hiragino Sans", sans-serif; }
h1 { margin: 0; font-size: 1.2rem; font-weight: 400; color: #ffd84a; } p { margin: 0; } a { color: #5ef0ff; padding: 12px; }
</style></head><body><h1>いまは通信できません</h1><p>一度開いたゲームは、電波がなくても遊べます。</p><a href="${self.registration.scope}">トップへ</a></body></html>`;

// A redirected response cannot answer a page load (some hosts turn about.html into /about), so keep a plain copy.
const plain = (res) => (res.redirected ? new Response(res.body, { status: res.status, headers: res.headers }) : res);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (path) => {
      const res = await fetch(path, { cache: 'reload' });
      if (!res.ok) throw new Error(`${path}: ${res.status}`);
      await cache.put(path, plain(res));
    }));
    await self.skipWaiting();
  })());
});

// Of what earlier versions stored, keep one spare per file (the newest); this version's own files need none.
const file = (req) => req.url.split(/[?#]/)[0];
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const seen = new Set((await (await caches.open(CACHE)).keys()).map(file));
    const older = (await caches.keys()).filter((k) => k.startsWith('gamuni-') && k !== CACHE && k !== SHARED).reverse();
    for (const name of older) {
      const cache = await caches.open(name);
      const extra = [];
      let left = 0;
      for (const req of [...await cache.keys()].reverse()) {
        if (seen.has(file(req))) extra.push(req); else { seen.add(file(req)); left++; }
      }
      await (left ? Promise.all(extra.map((req) => cache.delete(req))) : caches.delete(name));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  const shared = SHARED_HOSTS.includes(url.host);
  if (req.method !== 'GET' || (!shared && url.origin !== location.origin)) return;
  // Unity WebGL builds are large and cache themselves (IndexedDB); leave them to the network.
  if (url.pathname.includes('/play/')) return;
  const stored = caches.open(shared ? SHARED : CACHE).then(async (cache) => ({ cache, cached: await cache.match(req) }));
  // <script> and @import ask without CORS; asking with it keeps the answers readable (opaque ones count as megabytes).
  const refresh = async (cache, cached) => {
    const res = await (shared ? fetch(req.url, { mode: 'cors', credentials: 'omit' }) : fetch(req));
    // Where /about.html redirects to /about, a page load only gets the redirect: fetch the page itself to renew the stored copy.
    const copy = cached && res.type === 'opaqueredirect' ? plain(await fetch(req.url)) : res.clone();
    if (copy.ok) await cache.put(req, copy).catch(() => {});   // full storage must not spoil a good answer
    return res;
  };
  const fresh = stored.then(({ cache, cached }) => (cached && shared ? cached : refresh(cache, cached)));
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(stored.then(({ cached }) => cached || fresh).catch(async (err) => {
    const spare = !shared && await caches.match(req, { ignoreSearch: true });
    if (spare) return spare;
    if (req.mode !== 'navigate') throw err;
    return new Response(OFFLINE_PAGE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }));
});
