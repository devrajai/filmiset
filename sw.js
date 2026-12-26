/* FilmiSet service worker.
   - data/*.json   -> stale-while-revalidate  (fresh catalogue, instant when offline)
   - navigations   -> network-first           (a new deploy shows up immediately)
   - posters/*     -> cache-first             (they never change)
   Bump CACHE whenever the shell changes. */
const CACHE = 'filmiset-v7-2026-12-26b';
const POSTER_CACHE = 'filmiset-posters-v1';
const MAX_POSTERS = 150;
const SHELL = [
  './', './index.html', './manifest.webmanifest', './icon.svg',
  './js/00-prelude.js', './js/10-core.js', './js/20-state.js', './js/30-rails.js',
  './js/40-filters.js', './js/50-meta.js', './js/60-social.js', './js/70-mood.js',
  './js/75-engage.js', './js/80-data.js', './js/85-share.js', './js/90-pari.js',
  './js/95-render.js'
];

async function trimCache(name, max){
  try{
    const c = await caches.open(name);
    const keys = await c.keys();
    if(keys.length > max){
      const extra = keys.length - max;
      for(let i = 0; i < extra; i++) await c.delete(keys[i]);
    }
  }catch(_){}
}

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== POSTER_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  /* The catalogue data lives on Cloudflare, not on this origin, and the old rule skipped every
     cross-origin request — so once the data moved there it got no offline caching at all, and the site
     stopped working on a weak connection. Our own data hosts are cached; anything else (fonts, images
     from other sites) still goes straight to the network. */
  /* every host the page actually fetches from, and both the plain and gzipped forms. */
  const DATA_HOSTS = /(^|\.)(filmiset-(data|act|ep|poster|ov|en|gem|intent|word|gp|yt|lang|sim|pp|cal|cast|gu|gu2|health|ott|ottfill|people|reg|songs)\.pages\.dev)$/;
  if (url.origin !== self.location.origin && !DATA_HOSTS.test(url.hostname)) return;

  const path = url.pathname;

  /* 1. catalogue JSON — works both at /  and at /filmiset/ */
  if ((path.includes('/data/') || path.includes('/pari-kb/')) && /\.json(\.gz)?$/.test(path)) {
    e.respondWith(
      caches.open(CACHE).then(cache =>
        cache.match(req).then(hit => {
          const net = fetch(req)
            .then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; })
            .catch(() => hit || caches.match(req));
          return hit || net;                             // instant from cache, refresh behind
        })
      )
    );
    return;
  }

  /* 2. the page itself — always try the network first so updates land */
  const isHTML = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  if (isHTML) {
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  /* 3. posters — immutable, cache-first with bounded cache size */
  if (path.includes('/posters/')) {
    e.respondWith(
      caches.open(POSTER_CACHE).then(cache =>
        cache.match(req).then(hit => hit || fetch(req).then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            cache.put(req, copy).then(() => trimCache(POSTER_CACHE, MAX_POSTERS)).catch(() => {});
          }
          return res;
        }))
      )
    );
    return;
  }

  /* 4. everything else (including versioned JS assets) — network, fall back to exact or path cache */
  e.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok && url.origin === self.location.origin && path.includes('/js/')) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match(url.pathname, { ignoreSearch: true })))
  );
});
