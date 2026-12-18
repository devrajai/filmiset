/* FilmiSet — 95-render.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
let DATA = [];
let RAIL_BUILT = false;

function boot(){
  const st=document.getElementById('s-total'); if(st) st.textContent = DATA.length;
  const sc=document.getElementById('s-classic'); if(sc) sc.textContent = DATA.filter(d => Number(d.y) < 2000).length;
  render();
  renderVibe();
  // deep link: ?t=3-idiots-2009 opens that title's detail window straight away
  try{
    const s=new URL(location.href).searchParams.get('t');
    if(s){ const d=findBySlug(s); if(d) openModal(d, true); }
  }catch(e){}
}

function normKey(s){ return (s||'').toLowerCase().replace(/[^a-z0-9]/g,''); }
/* ---- sanitise at the funnel ----
   Every row — curated, TMDB, Jikan, IMDb, sheet — goes through mergeSets(). Cleaning there covers
   all of them at once, rather than chasing dozens of interpolation points and missing the next one
   somebody adds. Angle brackets are removed rather than escaped so the words survive and search
   still matches. Poster and trailer URLs are restricted to real schemes, because a javascript: or
   data: URL in an src or href executes even when the surrounding text is escaped. */
function stripAngles(v){ return typeof v === 'string' ? v.replace(/[<>]/g, '') : v; }
function stripList(a){ return Array.isArray(a) ? a.map(stripAngles) : a; }
function sanitizeRow(d){
  if(!d || typeof d !== 'object') return d;
  d.t       = stripAngles(d.t);
  d.type    = stripAngles(d.type);
  d.ov      = stripAngles(d.ov);
  d.note    = stripAngles(d.note);
  d.channel = stripAngles(d.channel);
  d.cert    = stripAngles(d.cert);
  d.dir     = stripAngles(d.dir);
  d.prod    = stripAngles(d.prod);
  d.irt     = stripAngles(d.irt);
  // tr is a YouTube video id and nothing else: strip it to the characters an id can contain,
  // because it is interpolated straight into an href and a quote would break out of the attribute
  d.tr      = typeof d.tr === 'string' ? d.tr.replace(/[^A-Za-z0-9_\-]/g, '') : d.tr;
  d.channel = typeof d.channel === 'string' ? d.channel.replace(/[<>]/g,'') : d.channel;
  d.rtg     = stripAngles(d.rtg);
  d.g       = stripList(d.g);
  d.m       = stripList(d.m);
  d.a       = stripList(d.a);
  d.o       = stripList(d.o);
  d.cast    = stripList(d.cast);
  d.poster  = typeof safeUrl === 'function' ? safeUrl(d.poster) : d.poster;
  d.trailer = typeof safeUrl === 'function' ? safeUrl(d.trailer) : d.trailer;
  return d;
}

function mergeSets(list){
  const idx = new Map();
  DATA.forEach((d,i)=> idx.set(normKey(d.t), i));
  (list||[]).forEach(c0 => {
    const c = sanitizeRow(c0);
    if(!c || !c.t) return;
    const k = normKey(c.t);
    if(idx.has(k)){
      const cur = DATA[idx.get(k)];
      if(!cur.poster && c.poster) cur.poster = c.poster;
      if((!cur.g || !cur.g.length) && c.g && c.g.length) cur.g = c.g;
      if((!cur.m || !cur.m.length) && c.m && c.m.length) cur.m = c.m;
      if((!cur.o || !cur.o.length) && c.o && c.o.length) cur.o = c.o;
      return;
    }
    idx.set(k, DATA.length); DATA.push(c);
  });
}

/* ---- live catalogue: Google Sheet shards ----
   A spreadsheet caps at 10,000,000 cells, so the catalogue is split across several sheets.
   The site asks each shard for just the rows it needs (gviz supports server-side SQL). */
let SHEET_SHARDS = [], liveResults = [], liveQuery = '', liveTimer = null;
let IMDB_POSTERS = null;
/* the poster map is only loaded the first time someone searches, so it costs nothing otherwise */
function loadPostersSoon(){
  // no setTimeout here: the fetch is async, so the first paint wins the race on its own, and the
  // 120ms that used to sit here was pure delay before the request even started.
  loadPosters();
}
function loadPosters(){
  if(IMDB_POSTERS !== null) return;
  IMDB_POSTERS = {};
  // the poster map may arrive plain or gzipped, depending on how big it got
  // the plain file is ~1.9 MB; the gzipped one is roughly a quarter of that, so try it first
  gunzipJson('data/imdb_posters.json.gz')
    .then(g => {
      if(g){ IMDB_POSTERS = g; applyPosters(); patchPosters(); return true; }
      return fetch('data/imdb_posters.json').then(r => r.ok ? r.json() : null)
        .then(m => { if(m){ IMDB_POSTERS = m; applyPosters(); patchPosters(); } });
    })
    .catch(() => {});
}

/* ---- poster buckets ----
   imdb_posters.json covers about 24,000 titles. The rest come from the poster workflow, which writes
   one bucket per hundred ids into Cloudflare: p_<XX>.json.gz mapping titleId to an image URL.
   This fills whatever the first file missed, one bucket at a time, for the rows actually on screen —
   not all 832,677. */
/* ---- enrichment: poster, synopsis and trailer by exact IMDb id ----
   The poster job matched on title and year and stalled at 75,000 of 832,000, because for Indian
   regional titles the string in TMDB is often not the string in IMDb. enrich_tmdb resolves each
   title through /find/{imdb_id}, which is exact, and pulls all three in one detail call. This reads
   that output. Same bucketing as the poster files, so one small fetch per title. */
/* ---- verified free full movies ----
   The button is drawn only when the link has been proven: the channel is on the repo's own list of
   rights holders, YouTube's oEmbed endpoint reports a video title that matches the catalogue title,
   and the page's own duration says it is a feature rather than a clip. Anything else gets no button,
   because a link that opens the wrong film is worse than no link at all. */
const YT_BASE = 'https://filmiset-yt.pages.dev/';
let YT_MAP = null, YT_LOADING = false;

async function loadYt(){
  if(YT_MAP) return YT_MAP;
  if(YT_LOADING) return null;
  YT_LOADING = true;
  try{
    let r = await fetch('data/yt_verified.json.gz');
    if(!r.ok) r = await fetch(YT_BASE + 'yt_verified.json.gz');
    if(!r.ok){ YT_MAP = {}; return YT_MAP; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    YT_MAP = (d && d.items) || {};
  }catch(e){ YT_MAP = {}; }
  finally{ YT_LOADING = false; }
  return YT_MAP;
}

function ytFor(d){
  if(!YT_MAP || !d || !d.id) return null;
  const k = String(d.id).replace(/^tt0*/, '');
  return YT_MAP[k] || null;
}

/* ---- languages inferred from the cast ----
   Half the catalogue had no language because IMDb's akas file is the only thing that ever carried one.
   infer_language builds a profile per person from the titles we do know and reads the cast of the ones
   we do not, so a film with five Tamil actors becomes a Tamil film. Only confident inferences are in
   this map — the build refuses to guess when the cast is split. */
const LANGINF_BASE = 'https://filmiset-lang.pages.dev/';
let LANG_INF = null, LANG_INF_LOADING = false;

async function loadLangInferred(){
  if(LANG_INF) return LANG_INF;
  if(LANG_INF_LOADING) return null;
  LANG_INF_LOADING = true;
  try{
    let r = await fetch('data/lang_inferred.json.gz');
    if(!r.ok) r = await fetch(LANGINF_BASE + 'lang_inferred.json.gz');
    if(!r.ok){ LANG_INF = {}; return LANG_INF; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    LANG_INF = (d && d.items) || {};
  }catch(e){ LANG_INF = {}; }
  finally{ LANG_INF_LOADING = false; }
  return LANG_INF;
}

function inferredLangFor(d){
  if(!LANG_INF || !d || !d.id) return '';
  const k = String(d.id).replace(/^tt0*/, '');
  const v = LANG_INF[k];
  return v && v.l ? v.l : '';
}

/* ---- what the model said ----
   Gemini reads ten titles at a time and returns a mood list, the situation each suits, and one sentence
   saying why to watch it. That sentence is the thing the rules could never produce: specific to the
   film, not a genre label. Nothing here is trusted blindly — a missing record simply means the card
   shows what it showed before. */
const GEM_BASE = 'https://filmiset-gem.pages.dev/';
let GEM = null, GEM_LOADING = false;

async function loadGem(){
  if(GEM) return GEM;
  if(GEM_LOADING) return null;
  GEM_LOADING = true;
  try{
    let r = await fetch('data/gem_tags.json.gz');
    if(!r.ok) r = await fetch(GEM_BASE + 'gem_tags.json.gz');
    if(!r.ok){ GEM = {}; return GEM; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    GEM = (d && d.items) || {};
  }catch(e){ GEM = {}; }
  finally{ GEM_LOADING = false; }
  return GEM;
}

function gemFor(d){
  if(!GEM || !d || !d.id) return null;
  return GEM[String(d.id).replace(/^tt0*/, '')] || null;
}

const EN_BASE = 'https://filmiset-en.pages.dev/';
const EN_CACHE = {};

async function loadEnBucket(id){
  const b = (typeof idBucket === 'function') ? idBucket(id) : null;
  if(!b) return null;
  if(EN_CACHE[b]) return EN_CACHE[b];
  try{
    const r = await fetch(EN_BASE + 'en_' + b + '.json.gz');
    if(!r.ok) return null;
    EN_CACHE[b] = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return EN_CACHE[b];
  }catch(e){ return null; }
}

async function enrichOne(d){
  if(!d || !d.id) return false;
  const m = await loadEnBucket(d.id);
  if(!m) return false;
  const k = String(d.id).replace(/^tt0*/, '');
  const e = m[k];
  if(!e) return false;
  let changed = false;
  if(!d.poster && e.p){ d.poster = e.p; changed = true; }
  if(!d.ov && e.o){ d.ov = e.o; changed = true; }
  if(!d.tr && e.t){ d.tr = e.t; changed = true; }
  if(!d.runtime && e.rt){ d.runtime = e.rt; changed = true; }
  return changed;
}

/* background fill for the cards on screen, the same way posters are filled */
async function fillEnrichment(){
  if(!DATA || !DATA.length) return 0;
  const need = DATA.filter(function(d){ return d.id && (!d.poster || !d.ov || !d.tr); });
  if(!need.length) return 0;
  const byBucket = {};
  for(const d of need){
    const b = (typeof idBucket === 'function') ? idBucket(d.id) : null;
    if(b) (byBucket[b] = byBucket[b] || []).push(d);
  }
  let n = 0;
  await Promise.all(Object.keys(byBucket).map(async function(b){
    await loadEnBucket('tt' + String(byBucket[b][0].id).replace(/^tt0*/, ''));
    for(const d of byBucket[b]){
      const k = String(d.id).replace(/^tt0*/, '');
      const e = (EN_CACHE[b] || {})[k];
      if(!e) continue;
      if(!d.poster && e.p){ d.poster = e.p; n++; }
      if(!d.ov && e.o){ d.ov = e.o; n++; }
      if(!d.tr && e.t){ d.tr = e.t; n++; }
      if(!d.runtime && e.rt){ d.runtime = e.rt; n++; }
    }
  }));
  return n;
}

const POSTER_BASE = 'https://filmiset-poster.pages.dev/';
const OV_BASE = 'https://filmiset-ov.pages.dev/';
const POSTER_CACHE = {};

async function loadPosterBucket(id){
  const b = (typeof idBucket === 'function') ? idBucket(id) : null;
  if(!b) return null;
  if(POSTER_CACHE[b]) return POSTER_CACHE[b];
  try{
    const r = await fetch(POSTER_BASE + 'posters/p_' + b + '.json.gz');
    if(!r.ok) return null;
    POSTER_CACHE[b] = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return POSTER_CACHE[b];
  }catch(e){ return null; }
}
/* fill posters for whatever is in DATA and still has none */
async function fillPostersFromBuckets(){
  if(!DATA || !DATA.length) return 0;
  const missing = DATA.filter(function(d){ return !d.poster && d.id; });
  if(!missing.length) return 0;
  const buckets = {};
  for(const d of missing){
    const b = (typeof idBucket === 'function') ? idBucket(d.id) : null;
    if(b) (buckets[b] = buckets[b] || []).push(d);
  }
  let filled = 0;
  const keys = Object.keys(buckets);
  await Promise.all(keys.map(async function(b){
    const m = await loadPosterBucket('tt' + String(buckets[b][0].id).replace(/^tt0*/, ''));
    if(!m) return;
    for(const d of buckets[b]){
      const k = String(d.id).replace(/^tt0*/, '');
      if(m[k] && !d.poster){ d.poster = m[k]; filled++; }
    }
  }));
  if(filled){
    try{ IMDB_POSTERS = Object.assign({}, IMDB_POSTERS || {}); }catch(e){}
    applyPosters(); patchPosters();
  }
  return filled;
}

/* at boot, pull the most-voted titles from every shard, so the popular shows and films
   (Game of Thrones, Breaking Bad, Squid Game …) are browsable straight away, not only via search */
function loadPopular(){
  if(!SHEET_SHARDS.length) return;
  loadPostersSoon();
  ixInit();
  /* Load the fresh shelf at boot, not just when its filter is tapped. It is fifteen kilobytes and it
     is the only place a title released today exists — the search buckets are rebuilt weekly, so
     without this a film that came out yesterday could not be found by name until Monday. Merging it
     here puts the week's new releases into DATA, which means search, the filters and the cards all
     see them immediately. */
  if(typeof loadFresh === 'function') loadFresh().then(function(){
    if(typeof loadWikidata === 'function'){
      loadWikidata().then(function(n){ if(n){ render(); } else if(DATA && DATA.length){ render(); } })
                    .catch(function(){ if(DATA && DATA.length) render(); });
    } else if(DATA && DATA.length){ render(); }
  }).catch(function(){});
  /* both sources settle at different times; fold the duplicates once the catalogue is in */
  try{ applyDataSaver(); }catch(e){}
  try{
    const n = readWatchlistFromUrl();
    if(n){ setTimeout(function(){ render(); }, 400); }
    readBlendFromUrl();
  }catch(e){}

  /* ?vs=A|B opens the comparison directly, so the link the copy button produces works */
  try{
    const vs = new URLSearchParams(location.search).get('vs');
    if(vs && vs.indexOf('|') > 0){
      const parts = vs.split('|');
      setTimeout(function(){ openCompare(decodeURIComponent(parts[0]), decodeURIComponent(parts[1])); }, 1500);
    }
  }catch(e){}

  setTimeout(function(){ const n = mergeDuplicates(); if(n){ try{ render(); }catch(e){} } }, 2500);
  setTimeout(function(){ const n = mergeDuplicates(); if(n){ try{ render(); }catch(e){} } }, 6000);
  setTimeout(function(){ if(typeof fillPostersFromBuckets === 'function') fillPostersFromBuckets(); }, 1200);
  setTimeout(function(){ if(typeof loadYt === 'function') loadYt(); }, 5200);
  if(typeof loadLangInferred === 'function') loadLangInferred().then(function(){ try{ render(); }catch(e){} });
  if(typeof loadGem === 'function') loadGem();
  if(typeof loadIntents === 'function') setTimeout(function(){ loadIntents(); }, 3000);
  if(typeof loadWordbank === 'function') setTimeout(function(){ loadWordbank(); }, 4200);
  if(typeof loadKB === 'function') setTimeout(function(){ loadKB(); }, 2600);
  if(typeof notifyCheck === 'function') setTimeout(function(){ notifyCheck(); }, 7000);
  if(typeof loadGemGp === 'function') setTimeout(function(){ loadGemGp(); }, 5000);
  /* Gujarati comes in early — it is the shelf most likely to look empty, and it is the one the site
     was built for */
  if(typeof loadGujarati === 'function') setTimeout(function(){ loadGujarati(); }, 1800);
  if(typeof loadGuNatak === 'function') setTimeout(function(){ loadGuNatak(); }, 2400);
  if(typeof loadXlsx === 'function') setTimeout(function(){ loadXlsx(); }, 3000);
  if(typeof loadLearned === 'function') setTimeout(function(){ loadLearned(); }, 3400);
  if(typeof loadPeople === 'function') setTimeout(function(){ loadPeople(); }, 4200);
  if(typeof loadOttSheet === 'function'){
    setTimeout(function(){
      loadOttSheet()
        .then(function(){ return loadOttFilled(); })
        .then(function(){
          const n = applyOttSheet();
          if(n){ try{ render(); }catch(e){} }
        });
    }, 3200);
  }
  if(typeof loadSeriesHealth === 'function') setTimeout(function(){ loadSeriesHealth(); }, 3600);
  if(typeof loadWdCast === 'function'){
    setTimeout(function(){
      loadWdCast().then(function(){
        const n = applyWdCast();
        if(n){ try{ render(); }catch(e){} }
      });
    }, 3800);
  }
  if(typeof loadRegional === 'function'){
    setTimeout(function(){
      loadRegional().then(function(){
        const n = applyRegional();
        if(n){ try{ render(); }catch(e){} }
      });
    }, 3200);
  }
  setTimeout(function(){ if(typeof fillEnrichment === 'function') fillEnrichment().then(function(n){ if(n) try{ render(); }catch(e){} }); }, 4000);
  Promise.all(SHEET_SHARDS.map(s => gviz(s, 'select A,B,C,E,G,H order by H desc limit 200')))
    .then(lists => {
      const seen = new Set(DATA.map(x => x.t.toLowerCase()));
      let added = 0;
      [].concat.apply([], lists).forEach(d => {
        if(d.t && !seen.has(d.t.toLowerCase())){ seen.add(d.t.toLowerCase()); DATA.push(d); added++; }
      });
      if(added){ render(); renderVibe(); }
    }).catch(() => {});
}
fetch('data/sheet_shards.json').then(r => r.ok ? r.json() : null)
  .then(m => { if(m && Array.isArray(m.shards)){ SHEET_SHARDS = m.shards.filter(s => s.kind === 'imdb'); loadPopular(); } })
  .catch(() => {});

function gviz(shard, tq){
  const url = 'https://docs.google.com/spreadsheets/d/'+shard.sheet_id+'/gviz/tq?tqx=out:json&sheet='
    + encodeURIComponent(shard.tab || 'Titles') + '&tq=' + encodeURIComponent(tq);
  return fetch(url).then(r => r.text()).then(t => {
    const i = t.indexOf('{'), j = t.lastIndexOf('}');
    if(i < 0 || j < 0) return [];
    const d = JSON.parse(t.slice(i, j + 1));
    return (((d.table || {}).rows) || []).map(row => {
      const c = row.c || [];
      const v = k => (c[k] && c[k].v != null) ? c[k].v : '';
      const tconst = String(v(0) || '');
      const g = String(v(3) || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 3);
      return { t: String(v(1) || ''), y: Number(v(2)) || '', cat: 'imdb', type: 'Movie',
               g: g.length ? g : ['Drama'], m: [], a: ['Hindi (dub)', 'English'], o: [],
               poster: (IMDB_POSTERS && IMDB_POSTERS[tconst]) || '',
               src: 'imdb', status: 'released', irt: v(4) || '', ivot: Number(v(5)) || 0, live: true };
    }).filter(x => x.t);
  }).catch(() => []);
}
function fetchLive(q){
  if(!SHEET_SHARDS.length || !q || q.length < 3){
    if(liveResults.length){ liveResults = []; liveQuery = ''; render(); }
    return;
  }
  loadPosters();
  const safe = q.replace(/'/g, '');
  const words = q.split(/[^a-z0-9]+/).filter(w => w.length >= 3);
  const dedupe = list => {
    const seen = new Set();
    return list.filter(x => { const k = x.t.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; });
  };
  const phraseQ = s => "select A,B,C,E,G,H where B contains '" + s.replace(/'/g, '') + "' limit 25";
  Promise.all(SHEET_SHARDS.map(s => gviz(s, phraseQ(safe))))
    .then(lists => {
      const hit = dedupe([].concat.apply([], lists));
      if(hit.length){ liveResults = hit; liveQuery = q; render(); return; }
      if(words.length < 2){ liveResults = []; liveQuery = q; render(); return; }
      /* nothing for the whole phrase (often a typo) — ask for each word, then keep the rows
         that pass the same tolerant test the local results use */
      return Promise.all(words.map(w => Promise.all(SHEET_SHARDS.map(s => gviz(s, phraseQ(w))))))
        .then(per => {
          const all = dedupe([].concat.apply([], [].concat.apply([], per)));
          liveResults = all.filter(x => fuzzyHit(x.t, q)).slice(0, 40);
          liveQuery = q; render();
        });
    });
}

/* ---- PWA: installable + offline shell ---- */
/* build stamp — so we can always tell which version a device is actually running */
const BUILD = '2026-11-30-vercel-api';
document.documentElement.setAttribute('data-build', BUILD);
console.log('FilmiSet build', BUILD);

if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
  /* if a NEW service worker takes over, reload once so the device leaves the old version.
     This is what stops a phone showing a stale copy of the site. */
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if(reloading) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.update().catch(() => {});                       // check for a new sw.js right away
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);   // and hourly
    }).catch(err => console.warn('SW registration failed:', err));
  });
}
/* the app is still installable — just through the browser's own menu, no button here */

/* data/movies.json  = curated catalog (from the Google Sheet)
   data/catalog.json = auto-collected catalog (Wikidata, refreshed daily by a GitHub Action)
   data/tmdb.json    = TMDB discover (trending / popular / per-language)
   data/jikan.json   = anime from MyAnimeList
   data/youtube.json = videos from the YouTube channels
   All optional — the embedded demo set is the fallback. */
/* IMDb's own rows (id/title/year/type/genres/rating) are reshaped into the site's schema */
function normImdbRows(rows){
  return (rows || []).filter(r => r && r.t).map(r => ({
    t: r.t, y: r.y, cat: 'imdb', type: r.type || 'Movie',
    g: (r.g && r.g.length) ? r.g : ['Drama'], m: [], a: ['Hindi (dub)'], o: [],
    poster: (IMDB_POSTERS && IMDB_POSTERS[r.id]) || '',
    src: 'imdb', status: 'released', irt: r.irt || '', ivot: r.ivot || 0,
    rt: r.rt || '', imdb: r.id || ''
  }));
}
Promise.all([
  Promise.resolve(null),   // movies.json is loaded after the first paint, see below
  fetch('data/catalog.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  Promise.resolve(null),   // tmdb.json is loaded after the first paint, see below
  Promise.resolve(null),   // jikan.json is loaded after the first paint, see below
  Promise.resolve(null),   // imdb_indian.json is loaded after the first paint, see below
  fetch('data/curated_hindi.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_hollywood.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_series.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_hollywood_series.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_anime.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_netflix.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_netflix_series.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_netflix_hollywood.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_prime.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_hotstar.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_sonyliv_zee5.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_gujarati.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_multiott.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_canons.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_shortfilms.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_india1.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_india2.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_india_all.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_youtube_free.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_youtube_free2.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_indian_starter.json').then(r => r.ok ? r.json() : null).catch(()=>null),
  fetch('data/curated_situations.json').then(r => r.ok ? r.json() : null).catch(()=>null),
]).then(([curated, auto, tmdbRows, jikanRows, indianRows, classicsHindi, hollywoodHindi, hindiSeries, hollywoodSeries, animeHindi, netflixHindi, netflixSeries, netflixHollywood, primeCatalog, hotstarCatalog, sonylivZee5, gujaratiCat, multiOtt, canons, shortfilms, india1, india2, indiaAll, ytFree, ytFree2, indianStarter, sitTitles]) => {
  mergeSets(curated);
  mergeSets(auto);
  mergeSets(tmdbRows);
  mergeSets(jikanRows);
  loadPosters();
  mergeSets(normImdbRows(indianRows));
  mergeSets(classicsHindi);          // curated landmark Hindi films
  mergeSets(hollywoodHindi);         // curated Hollywood films dubbed in Hindi
  mergeSets(hindiSeries);            // curated Hindi web series (one row per show)
  mergeSets(hollywoodSeries);        // curated Hollywood series with Hindi dubs
  mergeSets(animeHindi);             // curated anime with Hindi dubs
  mergeSets(netflixHindi);           // Netflix Hindi Film Directory (director + cast + Netflix)
  (netflixSeries || []).forEach(r => { if(r && r.nf && r.t) PLATFORM_IDS[pidKey(r.t)] = r.nf; });
  mergeSets(netflixSeries);          // Netflix Hindi Web Series Directory (creators + cast + deep links)
  mergeSets(netflixHollywood);       // Netflix Hollywood English & Hindi-Dubbed Catalog
  mergeSets(primeCatalog);           // Amazon Prime Video master catalog
  mergeSets(hotstarCatalog);         // Disney+ Hotstar master catalog
  mergeSets(sonylivZee5);            // SonyLIV + ZEE5 master catalog
  mergeSets(gujaratiCat);            // Shemaroo Gujarati nataks + cinema + web series
  mergeSets(multiOtt);               // MX Player, VDesi, Aha, Sun NXT, Hoichoi, Apple TV+
  mergeSets(canons);                 // Seven Canons: Marathi, regional, era, genre, world dubs, docs
  mergeSets(shortfilms);             // Seven Neglected Canons: Kannada/Punjabi/Bhojpuri/NE + short films
  mergeSets(india1);                 // India Complete Catalog Part 1: Hindi, Marathi, Bengali, Tamil
  mergeSets(india2);                 // India Complete Catalog Part 2: Telugu, Malayalam, Kannada, Punjabi
  mergeSets(indiaAll);               // All-Regions PDF, IMDb-verified rows only (191 of 280)
  mergeSets(ytFree);                 // YouTube Free Master Edition — 64 titles free to watch on YouTube
  mergeSets(ytFree2);                // YouTube Free Master Edition Volume 2 — 74 more
  mergeSets(indianStarter);          // Indian titles starter list — 523 rows that matched IMDb
  mergeSets(sitTitles);              // the life-situation lists, IMDb-verified
  applyMoodTags();                   // hand-written mood tags, applied once the catalogue exists
  /* these 64 are free to watch on YouTube. Many already exist in the catalogue from another
     source, so instead of adding a duplicate, tag the existing row: it gains the category and
     YouTube is added to its platform list. */
  (function tagYoutubeFree(){
    const byTitle = {};
    (ytFree||[]).concat(ytFree2||[]).forEach(r => { if(r && r.t) byTitle[r.t.toLowerCase()] = r; });
    let tagged = 0;
    DATA.forEach(d => {
      const r = byTitle[String(d.t||'').toLowerCase()];
      if(!r) return;
      if(!Array.isArray(d.cats)) d.cats = [];
      if(d.cats.indexOf('youtube-free') < 0) d.cats.push('youtube-free');
      if(!Array.isArray(d.o)) d.o = [];
      if(d.o.indexOf('YouTube') < 0) d.o.push('YouTube');
      if(!d.dir && r.dir) d.dir = r.dir;
      if((!d.cast || !d.cast.length) && r.cast) d.cast = r.cast;
      tagged++;
    });
    return tagged;
  })();
  applyExternalData();               // TMDB watch providers + TVmaze, when those files exist
  boot();
}).catch(boot);

/* ---- wave two: the heavy sets, after the first paint ----
   imdb_indian.json alone is 3.4 MB; with tmdb.json, jikan.json and movies.json the four are about
   5.9 MB of the 9.63 MB the site used to fetch before drawing anything. They widen the catalogue
   rather than start it, so they load once the landing page is on screen. requestIdleCallback waits
   for a quiet moment; the timeout makes sure it still happens on a busy page. */
(function loadWaveTwo(){
  const go = window.requestIdleCallback
    ? function(fn){ requestIdleCallback(fn, {timeout: 1500}); }
    : function(fn){ setTimeout(fn, 300); };
  go(function(){
    Promise.all([
      fetch('data/movies.json').then(r => r.ok ? r.json() : null).catch(()=>null),
      fetch('data/tmdb.json').then(r => r.ok ? r.json() : null).catch(()=>null),
      fetch('data/jikan.json').then(r => r.ok ? r.json() : null).catch(()=>null),
      fetch('data/imdb_indian.json').then(r => r.ok ? r.json() : null).catch(()=>null),
    ]).then(function(w2){
      const [movies, tmdb, jikan, indian] = w2;
      if(movies)  mergeSets(movies);
      if(tmdb)    mergeSets(tmdb);
      if(jikan)   mergeSets(jikan);
      if(indian && typeof normImdbRows === 'function') mergeSets(normImdbRows(indian));
      render();
      if(typeof renderVibe === 'function') renderVibe();
      if(typeof patchPosters === 'function') patchPosters();
    }).catch(function(){});
  });
})();
