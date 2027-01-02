/* FilmiSet service worker.
   - catalogue data (same-origin data/*.json.gz and our Cloudflare buckets) -> stale-while-revalidate
   - navigations   -> network-first           (a new deploy shows up immediately)
   - posters/*     -> cache-first             (they never change)
   Bump CACHE whenever the shell changes. */
const CACHE = 'filmiset-v10-2026-12-29a';
const DATA_CACHE = 'filmiset-data-v1';
const POSTER_CACHE = 'filmiset-posters-v1';
const MAX_POSTERS = 150;
const MAX_DATA = 260;
const SHELL = [
  './', './index.html', './manifest.webmanifest', './icon.svg',
  './js/00-prelude.js', './js/10-core.js', './js/20-state.js', './js/30-rails.js',
  './js/40-filters.js', './js/50-meta.js', './js/60-social.js', './js/70-mood.js',
  './js/75-engage.js', './js/80-data.js', './js/85-share.js', './js/90-pari.js',
  './js/95-render.js'
];

/* every data host the page actually fetches from. Their buckets live at the root
   (/ix_ab.json.gz, /en_07.json.gz, /ep/ep_07.json.gz …), not under /data/. */
const DATA_HOSTS = /(^|\.)(filmiset-(data|act|ep|poster|ov|en|gem|intent|word|gp|yt|lang|sim|pp|cal|cast|gu|gu2|health|ott|ottfill|people|reg|songs))\.pages\.dev$/;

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
  const keep = new Set([CACHE, DATA_CACHE, POSTER_CACHE]);
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !keep.has(k)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isJson(path){ return /\.json(\.gz)?$/.test(path); }

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  const sameOrigin = url.origin === self.location.origin;
  const path = url.pathname;

  /* Only our own hosts are cached. Google/YouTube/TMDB images go straight to the network. */
  if (!sameOrigin && !DATA_HOSTS.test(url.hostname)) return;

  /* 1. catalogue JSON, on our origin under /data/ or on a Cloudflare bucket host.
        This used to check only for /data/ in the path, so after the buckets moved to
        filmiset-data.pages.dev nothing was cached and offline search died. */
  const dataPath = (sameOrigin && (path.includes('/data/') || path.includes('/pari-kb/'))) ||
                   (!sameOrigin && DATA_HOSTS.test(url.hostname));
  if (isJson(path) && dataPath) {
    e.respondWith(
      caches.open(DATA_CACHE).then(cache =>
        cache.match(req).then(hit => {
          const net = fetch(req)
            .then(res => {
              if (res && res.ok) {
                cache.put(req, res.clone()).then(() => trimCache(DATA_CACHE, MAX_DATA)).catch(() => {});
              }
              return res;
            })
            .catch(() => hit || Response.error());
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
