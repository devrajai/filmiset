/* FilmiSet — 40-filters.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
const legend=document.getElementById('legend');
if(legend) Object.values(CATS).forEach(v=>{
  const s=document.createElement('span');
  s.className='pill';
  s.innerHTML='<span class="dot" style="background:'+(v.color||'#6b6255')+'"></span>'+v.label;
  legend.appendChild(s);
});

/* ---- helpers ---- */
function initials(t){
  const w=t.replace(/[^\w\s]/g,'').split(/\s+/).filter(Boolean);
  return (w[0]?.[0]||'')+(w[1]?.[0]||'');
}
function justwatch(t){return 'https://www.justwatch.com/in/search?q='+encodeURIComponent(t);}
function fmtDate(iso){ try{ return new Date(iso+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}); }catch(e){ return iso; } }
/* esc() and safeUrl() live in js/00-prelude.js so earlier modules (like 20-state.js) can use them. */
/* ---- official OTT websites: clicking "Available on X" opens that platform ---- */
const OTT_URL = {
  'Netflix':        'https://www.netflix.com/search?q=',
  'Prime Video':    'https://www.primevideo.com/search?phrase=',
  'JioHotstar':     'https://www.hotstar.com/in/search?q=',
  'ZEE5':           'https://www.zee5.com/search?q=',
  'SonyLIV':        'https://www.sonyliv.com/search?q=',
  'HBO Max':        'https://www.max.com/search?q=',
  'Apple TV+':      'https://tv.apple.com/search?term=',
  'Crunchyroll':    'https://www.crunchyroll.com/search?q=',
  'MX Player':      'https://www.mxplayer.in/search?q=',
  'Aha':            'https://www.aha.video/search?q=',
  'Sun NXT':        'https://www.sunnxt.com/search?q=',
  'ShemarooMe':     'https://www.shemaroome.com/search?q=',
  'JioCinema':      'https://www.jiocinema.com/search/',
  'Lionsgate Play': 'https://www.lionsgateplay.com/search?q=',
  'Hoichoi':        'https://www.hoichoi.tv/search?q=',
  'Discovery+':     'https://www.discoveryplus.in/search?q=',
};
/* the platform's own search page for this title, so the user lands on the right place.
   When we know the real platform id (d.nf = the Netflix title id) we deep-link straight to it. */
/* permanent platform ids we know (title -> id), filled from the curated data at boot */
let PLATFORM_IDS = {};
function pidKey(t){ return String(t || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim(); }
function ottLink(name, title, d){
  const nfId = (d && d.nf) || PLATFORM_IDS[pidKey(title)];
  if(name === 'Netflix' && nfId) return 'https://www.netflix.com/title/' + nfId;
  const base = OTT_URL[name];
  const q = encodeURIComponent(title || '');
  if(base) return base + q;
  return 'https://www.google.com/search?q=' + encodeURIComponent(name + ' ' + (title || '') + ' watch');
}
function ottLinks(list, title, d){
  // the platform name goes in as text and the href through safeUrl: this string was the one that
  // actually ran the payload in testing
  return (list || []).map(function(p){
    const url = safeUrl(ottLink(p, title, d));
    return url ? '<a class="ottl" target="_blank" rel="noopener" href="' + esc(url) + '">' + esc(p) + '</a>' : '';
  }).filter(Boolean).join(' · ');
}

/* ---- title modal (Surprise me / Aaj ka vibe / details) ---- */
/* ---- deep links: every title has a stable ?t= URL, and the og tags follow it ---- */
function slugify(s){ return String(s==null?'':s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }
function titleSlug(d){ return slugify(d.t)+'-'+(d.y||''); }
function findBySlug(s){
  if(!s) return null;
  return DATA.find(d=>titleSlug(d)===s) || DATA.find(d=>slugify(d.t)===s) || null;
}
function setMeta(prop, val){
  let m=document.querySelector('meta[property="'+prop+'"]');
  if(!m){ m=document.createElement('meta'); m.setAttribute('property',prop); document.head.appendChild(m); }
  m.setAttribute('content', val||'');
}
function setOg(d){
  setMeta('og:title', d ? dispTitle(d.t)+(d.y?' ('+d.y+')':'')+' \u2014 FilmiSet' : 'FilmiSet \u2014 Kya Dekhein?');
  setMeta('og:description', d ? (d.ov || gList(d).join(', ') || 'FilmiSet') : 'Mood bolo, aa jao, me bata dunga.');
  try{ setMeta('og:url', location.href.split('#')[0]); }catch(e){}
  let img='';
  try{ img = (d && d.poster) ? new URL(d.poster, location.href).href : ''; }catch(e){}
  setMeta('og:image', img);
  document.title = d ? d.t+(d.y?' ('+d.y+')':'')+' \u2014 FilmiSet' : 'FilmiSet \u2014 Kya Dekhein?';
}
function pushTitle(d){
  /* Back must close whatever is open, never drop the visitor out of the site. A hash is used
     because it always pushes a history entry, even in contexts where searchParams throws. */
  try{
    const slug = d ? titleSlug(d) : null;
    if(d){
      history.pushState({ modal: 1, t: slug }, '', '#t=' + encodeURIComponent(slug));
    }else if(history.state && history.state.modal){
      history.back();                       // let the browser unwind our own entry
    }
  }catch(e){ /* sandboxed context — ignore */ }
}
/* open/close the filter rail and the talk panel also get an entry, so Back closes them first */
function pushPanel(name){
  try{ history.pushState({ panel: name }, '', '#p=' + name); }catch(e){}
}

/* how long the thing is: a film shows minutes, a series shows seasons + episode count
   (a series' runtimeMinutes from IMDb is per-episode and reads as nonsense next to a title) */
/* ---- about this title ----
   Two sources, in order. If the row carries a real synopsis — TMDB's overview, or a curated note —
   that is shown as-is, because a human wrote it. Otherwise one is composed from what the catalogue
   actually knows: genre, year, runtime, director, cast, rating with its standing, language, dub and
   platform. Every clause is a fact from the record; nothing is invented, which matters when this
   appears under eight hundred thousand titles and there is no editor to catch a wrong plot point.
   The video-review depth some sites have is one person writing about one film — no dataset carries
   that at this scale, and a made-up plot is worse than a plain one. */
/* ---- real synopses ----
   fetch-overviews writes o_<XX>.json.gz on Cloudflare, one bucket per hundred ids. The modal renders
   the composed paragraph first, then this looks the id up and swaps in the written overview if TMDB
   had one. Nothing waits on it: if the bucket is missing the composed text simply stays. */
const OV_CACHE = {};
async function loadOverviewBucket(id){
  const b = (typeof idBucket === 'function') ? idBucket(id) : null;
  if(!b) return null;
  if(OV_CACHE[b]) return OV_CACHE[b];
  try{
    const r = await fetch(OV_BASE + 'o_' + b + '.json.gz');
    if(!r.ok) return null;
    OV_CACHE[b] = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return OV_CACHE[b];
  }catch(e){ return null; }
}
async function overviewFor(id){
  const m = await loadOverviewBucket(id);
  if(!m) return '';
  const k = String(id || '').replace(/^tt0*/, '');
  return m[k] || '';
}

/* A fresh row used to carry cat:'fresh', which the badge code did not know, so every card fell back
   to Hollywood — Ramayana Part One showed as Hollywood. The language TMDB returns is a better label
   than a placeholder, and it is what the category pills already mean. */
/* ---- new Indian titles from Wikidata ----
   TMDB's Indian television coverage is thin and IMDb can take days to index a brand-new Indian
   series, so a show that started on JioHotstar this morning can be missing from both. Wikidata is
   faster: a Wikipedia page appears within a day or two of a notable release and every such page
   carries the IMDb id in P345. These rows are merged into DATA with the Indian tag, so they appear
   in the feed and in search even when the catalogue has not caught up yet. Anything already present,
   matched on the IMDb id or the normalised title, is skipped. */
let WD_LOADED = false;

async function loadWikidata(){
  if(WD_LOADED) return 0;
  WD_LOADED = true;
  try{
    const r = await fetch('data/wd_new.json.gz');
    if(!r.ok) return 0;
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    const items = (d && d.items) || [];
    if(!items.length) return 0;

    const haveId = new Set(), haveTitle = new Set();
    for(const x of (DATA || [])){
      if(x.id) haveId.add(String(x.id).replace(/^tt0*/, ''));
      haveTitle.add(ixNorm(x.t));
    }

    const today = new Date().toISOString().slice(0, 10);
    let added = 0;
    for(const it of items){
      if(!it.t) continue;
      const key = it.imdb ? String(it.imdb).replace(/^tt0*/, '') : '';
      if(key && haveId.has(key)) continue;
      if(haveTitle.has(ixNorm(it.t))) continue;
      haveTitle.add(ixNorm(it.t));

      DATA.push({
        t: it.t, y: it.y || '', date: it.date || '',
        ov: '', r: 0, rtg: '', vot: '', ivot: 0,
        poster: '', type: it.kind || 'Movie',
        cat: catOfLang2(it.lang), g: [], m: [], a: [],
        o: [], lang: '', id: it.imdb || ('wd' + (it.wd || '')),
        src: 'wikidata',
        status: (it.date && it.date > today) ? 'upcoming' : 'released',
        fresh: 'indian'
      });
      added++;
    }
    return added;
  }catch(e){ return 0; }
}

/* Wikidata gives a language name, not a code — "Hindi", "Tamil" — so map by name */
function catOfLang2(name){
  const n = String(name || '').toLowerCase();
  if(!n) return 'hindi';
  if(n.includes('hindi')) return 'hindi';
  if(n.includes('tamil')) return 'tamil';
  if(n.includes('telugu')) return 'telugu';
  if(n.includes('malayalam')) return 'malayalam';
  if(n.includes('kannada')) return 'kannada';
  if(n.includes('bengali')) return 'bengali';
  if(n.includes('marathi')) return 'marathi';
  if(n.includes('punjabi')) return 'punjabi';
  if(n.includes('gujarati')) return 'gujarati-movie';
  if(n.includes('odia') || n.includes('oriya')) return 'odia';
  if(n.includes('assamese')) return 'assamese';
  if(n.includes('urdu')) return 'hindi';
  return 'regional';
}

/* ---- duplicate merge ----
   The catalogue and the fresh shelf load in parallel and either can finish first. When the fresh row
   arrives before the catalogue row, enrich() finds nothing to merge into and adds it as its own row;
   the catalogue row then arrives and a second card appears for the same film — which is what put Yeh
   Prem Mol Liya on screen twice, once with its poster and date and once bare. This runs after both
   have settled and folds duplicates together, keeping the richer record: the catalogue's rating,
   votes and IMDb id, plus the fresh row's date, poster and platform.

   Keyed on title and year, so a remake is still its own film. */
function mergeDuplicates(){
  if(!Array.isArray(DATA) || DATA.length < 2) return 0;
  const byKey = new Map();
  const out = [];
  let merged = 0;

  /* The first row seen for a key stays in the list and every later one is folded into it. Swapping
     for the richer row instead looked tidier and was wrong: when the newcomer won, the row already
     in the list was spliced out and the newcomer was never added, so both disappeared. */
  const fold = function(a, b){
    if(!a.date && b.date) a.date = b.date;
    if(!a.poster && b.poster) a.poster = b.poster;
    if(!a.ov && b.ov) a.ov = b.ov;
    if(!Number(a.irt || a.rtg || 0) && Number(b.irt || b.rtg || 0)){ a.irt = b.irt; a.rtg = b.rtg; }
    if(!Number(a.ivot || a.vot || 0) && Number(b.ivot || b.vot || 0)){ a.ivot = b.ivot; a.vot = b.vot; }
    if(!a.tmdb && b.tmdb) a.tmdb = b.tmdb;
    if(!a.id && b.id) a.id = b.id;
    if(!a.lang && b.lang) a.lang = b.lang;
    if((!a.g || !a.g.length) && b.g && b.g.length) a.g = b.g;
    if((!a.m || !a.m.length) && b.m && b.m.length) a.m = b.m;
    if((!a.o || !a.o.length) && b.o && b.o.length) a.o = b.o;
    if(a.cat === 'fresh' && b.cat && b.cat !== 'fresh') a.cat = b.cat;
    if(a.date){
      const t = new Date().toISOString().slice(0,10);
      a.status = a.date > t ? 'upcoming' : 'released';
    }
  };

  for(const d of DATA){
    const key = ixNorm(d.t) + '|' + (d.y || '');
    const prev = byKey.get(key);
    if(!prev){ byKey.set(key, d); out.push(d); continue; }
    fold(prev, d);
    merged++;
  }
  if(merged){
    DATA.length = 0;
    for(const d of out) DATA.push(d);
  }
  return merged;
}

/* ---- why am I seeing this ----
   A card that says only "7.8 · Drama" asks the user to trust a number. Every card now carries one
   short line saying why it is here, built from the same fields the filters use: the mood that matched,
   the genre, the language, the rating band, or the fact that it is new this week. Nothing is invented
   — if there is no honest reason to give, the line is not drawn at all. */
function whyLine(d){
  if(!d) return '';
  const bits = [];
  const r = Number(d.irt || d.rtg || 0);

  // the mood or genre that the active filter is looking for
  if(state.moods && state.moods.size){
    const hit = (d.m || []).filter(function(x){ return state.moods.has(x); });
    if(hit.length) bits.push(esc(hit[0]) + ' mood');
  }
  if(state.gq){
    const g = gList(d).filter(function(x){ return String(x).toLowerCase() === String(state.gq).toLowerCase(); });
    if(g.length) bits.push(esc(g[0]));
  }
  if(state.cat && state.cat.size){
    const l = langOf(d);
    if(l && [...state.cat].some(function(c){ return catOfLang(l) === c; })) bits.push(esc(l));
  }

  // a rating worth naming, but only a real one
  if(r >= 8 && Number(d.ivot || d.vot || 0) >= 1000) bits.push('★ ' + esc(d.irt || d.rtg) + ' from ' + Number(d.ivot || d.vot).toLocaleString('en-IN') + ' votes');
  else if(r >= 7.5) bits.push('★ ' + esc(d.irt || d.rtg) + ' — well rated');

  // newness, which is the whole reason the fresh shelf exists
  if(d.date){
    const age = Math.floor((Date.now() - new Date(d.date + 'T00:00:00').getTime()) / 86400000);
    if(age >= 0 && age <= 7) bits.push(age === 0 ? 'out today' : 'out ' + age + (age === 1 ? ' day' : ' days') + ' ago');
    else if(age < 0) bits.push('releasing ' + fmtDate(d.date));
  }
  if(d.fresh === 'indian') bits.push('new Indian release');

  // the person's own rating outranks every other reason to show a title
  if(RATINGS && RATINGS[d.t]){
    const stars = '★'.repeat(RATINGS[d.t]) + '☆'.repeat(5 - RATINGS[d.t]);
    bits.unshift('aapne ' + stars);
  }
  // curated AI one-line reason (gem_tags.w covers ~26k titles) when we have room
  if(bits.length < 2 && typeof gemFor === 'function'){
    const gem = gemFor(d);
    if(gem && typeof gem.w === 'string' && gem.w.trim()){
      bits.push(esc(gem.w.trim().slice(0, 96)));
    }
  }
  if(!bits.length) return '';
  return '<div class="why">' + bits.slice(0, 2).join(' · ') + '</div>';
}

/* ---- the search box understands a sentence ----
   "Drishyam" is a title, and the box finds it. "90s Gujarati comedy" is not a title, and the box used
   to return nothing — the filter parser that already existed behind Pari AI was never reachable from
   the place people actually type. This hands anything that looks like a request rather than a name to
   that parser: a decade, a language, a genre, a rating floor, or a mood word. A plain name still gets
   the plain search, because that is what most typing is. */
const NL_HINTS = /\b(19|20)\d0s\b|\b(19|20)\d{2}\b|\b(\d{1,2})\s*\+|top\s*\d+|best\b|latest\b|new\b|old\b|classic\b|underrated\b|\b(hindi|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|gujarati|odia|assamese|urdu|english|korean|japanese)\b|\b(comedy|thriller|action|drama|romance|horror|scifi|sci-fi|mystery|documentary|anime|natak)\b|\b(calm|akela|family|date|friends|weekend|rainy|night)\b/i;

function looksLikeRequest(q){
  const s = String(q || '').trim();
  if(s.split(/\s+/).length < 2) return false;      // one word is a name until proven otherwise
  return NL_HINTS.test(s);
}

function catOfLang(code){
  const c = String(code || '').toLowerCase().trim();
  if(!c) return 'fresh';
  /* Accept both a two-letter code and the English language name. langOf() returns the label —
     "Gujarati", "Hindi" — while TMDB and the language map return a code, and this only understood
     codes, so every category filter built on a language silently matched nothing. */
  const BY_NAME = {
    'english':'english-dubbed', 'hindi':'hindi', 'tamil':'tamil', 'telugu':'telugu',
    'malayalam':'malayalam', 'kannada':'kannada', 'bengali':'bengali', 'marathi':'marathi',
    'punjabi':'punjabi', 'gujarati':'gujarati-movie', 'odia':'odia', 'oriya':'odia',
    'assamese':'assamese', 'bhojpuri':'bhojpuri', 'urdu':'hindi',
    'korean':'korean-dubbed', 'japanese':'anime', 'chinese':'anime'
  };
  if(BY_NAME[c]) return BY_NAME[c];
  if(c === 'en') return 'english-dubbed';
  if(c === 'hi') return 'hindi';
  if(c === 'ta') return 'tamil';
  if(c === 'te') return 'telugu';
  if(c === 'ml') return 'malayalam';
  if(c === 'kn') return 'kannada';
  if(c === 'bn') return 'bengali';
  if(c === 'mr') return 'marathi';
  if(c === 'pa') return 'punjabi';
  if(c === 'gu') return 'gujarati-movie';
  if(c === 'or') return 'odia';
  if(c === 'as') return 'assamese';
  if(c === 'ko') return 'korean-dubbed';
  if(c === 'ja') return 'anime';
  return 'fresh';
}

function aboutFor(d){
  if(d.ov && String(d.ov).trim().length > 40) return { text: String(d.ov).trim(), kind: 'synopsis' };

  const g = gList(d);
  const y = d.y || (d.date ? String(d.date).slice(0,4) : '');
  const isSeries = /series/i.test(d.type || '') || d.fresh === 'series';
  const noun = isSeries ? 'series' : 'film';
  const parts = [];

  /* what it is */
  /* genres arrive capitalised for the pills, which reads wrong mid-sentence: "Action and Comedy
     film" — so everything after the first word is lowercased here. */
  const gs = g.slice(0,2).map(function(x, i){
    const s = String(x);
    return i === 0 ? s : s.toLowerCase();
  }).join(' and ');
  let s1 = '';
  if(g.length && y)      s1 = gs + ' ' + noun + ' from ' + y + '.';
  else if(g.length)      s1 = 'A ' + gs + ' ' + noun + '.';
  else if(y)             s1 = 'A ' + noun + ' from ' + y + '.';
  if(s1) parts.push(s1);

  /* who made it */
  const cast = (d.cast || []).slice(0,3).filter(Boolean);
  if(d.dir && cast.length){
    parts.push('Directed by ' + d.dir + ', with ' + cast.slice(0,2).join(', ')
      + (cast.length > 2 ? ' and ' + cast[2] : '') + '.');
  } else if(d.dir){
    parts.push('Directed by ' + d.dir + '.');
  } else if(cast.length){
    parts.push('With ' + cast.slice(0,2).join(', ')
      + (cast.length > 2 ? ' and ' + cast[2] : '') + '.');
  }

  /* how it stands — rating band, stated as a band rather than a rank we cannot verify */
  const r = parseFloat(d.irt || d.rtg || 0);
  const v = parseInt(d.ivot || d.vot || 0, 10) || 0;
  if(r > 0 && v >= 50){
    let band = '';
    if(r >= 8.5 && v >= 25000)      band = 'one of the highest-rated titles here';
    else if(r >= 8.0)               band = 'among the best-rated releases of its year';
    else if(r >= 7.5)               band = 'well rated';
    else if(r >= 7.0)               band = 'above average';
    else if(r >= 6.0)               band = 'middling';
    else if(r >= 5.0)               band = 'below average';
    else                            band = 'poorly rated';
    parts.push('Rated ' + r.toFixed(1) + ' by ' + v.toLocaleString('en-IN')
      + ' people' + (band ? ' \u2014 ' + band : '') + '.');
  } else if(d.fresh === 'upcoming'){
    parts.push('Not released yet \u2014 no rating until it opens.');
  } else {
    parts.push('Too few votes for a rating to mean anything yet.');
  }

  /* language, dub, where */
  const tail = [];
  /* d.lang is often the two-letter ISO code, which langLabel does not know — it was built for the
     longer codes in lang.json. Without this fallback "Tamil original" silently vanished from every
     composed summary, leaving a bare "Hindi dub" with nothing it was a dub of. */
  const L2 = {hi:'Hindi',en:'English',ta:'Tamil',te:'Telugu',ml:'Malayalam',kn:'Kannada',bn:'Bengali',
    gu:'Gujarati',mr:'Marathi',pa:'Punjabi',or:'Odia',as:'Assamese',ur:'Urdu',ne:'Nepali',si:'Sinhala',
    ko:'Korean',ja:'Japanese',zh:'Chinese',fr:'French',es:'Spanish',de:'German',it:'Italian',
    pt:'Portuguese',ru:'Russian',ar:'Arabic',fa:'Persian',tr:'Turkish',th:'Thai',id:'Indonesian',
    ms:'Malay',vi:'Vietnamese',he:'Hebrew',pl:'Polish',nl:'Dutch',sv:'Swedish',da:'Danish',
    no:'Norwegian',fi:'Finnish',cs:'Czech',hu:'Hungarian',el:'Greek',uk:'Ukrainian',ro:'Romanian'};
  let lang = '';
  if(d.lang){
    const code = String(d.lang).toLowerCase();
    if(code.length === 2 && L2[code]) lang = L2[code];
    else if(typeof langLabel === 'function') lang = langLabel(d.lang) || '';
  }
  if(lang) tail.push(lang + ' original');
  const audio = (d.a || []).filter(function(x){ return /dub/i.test(String(x)); }).slice(0,2);
  /* keep the case the data uses: lowercasing the whole list turned "Hindi (dub)" into "hindi dub" */
  if(audio.length) tail.push(audio.map(function(x){ return String(x).replace(/ \(dub\)/i, ''); }).join(' and ') + ' dub');
  if(d.o && d.o.length) tail.push('streaming on ' + d.o.slice(0,2).join(' and '));
  if(tail.length) parts.push(tail.join(', ').replace(/^([a-z])/, function(m){ return m.toUpperCase(); }) + '.');

  return { text: parts.join(' '), kind: 'composed' };
}

function lengthLabel(d){
  if(d.tv) return d.tv;
  const isSeries = /series/i.test(d.type || '');
  if(d.rt && !isSeries) return d.rt + ' min';
  return '';
}


/* ---- episodes ----
   The workflow writes one bucket per hundred series, keyed by the last two digits of the IMDb id.
   Curated rows often carry a slug or a TMDB id instead of an IMDb one, so when the id does not
   resolve the title is looked up in the catalogue first and the episodes are fetched with whatever
   id comes back. That is why the top five shows were showing nothing. */
const EP_CACHE = {};
/* The episode buckets are not in the repo — 68 MB of them live on Cloudflare Pages, so this is the
   one fetch on the site that goes somewhere other than its own origin. Everything else stays on
   Vercel. If Cloudflare is unreachable the fetch simply fails and the modal shows no episodes. */
const EP_BASE = 'https://filmiset-ep.pages.dev/';

function epBucket(id){
  const k = String(id || '').replace(/^tt0*/, '');
  if(!/^\d+$/.test(k)) return null;
  return ('0' + (parseInt(k, 10) % 100)).slice(-2);
}
function _gzText(buf){
  if(buf[0] === 0x1f && buf[1] === 0x8b){
    const st = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(st).text();
  }
  return Promise.resolve(new TextDecoder().decode(buf));
}
async function epLoad(id){
  const b = epBucket(id);
  if(!b) return null;
  if(EP_CACHE[b]) return EP_CACHE[b];
  try{
    const r = await fetch(EP_BASE + 'ep/ep_' + b + '.json.gz');
    if(!r.ok) return null;
    EP_CACHE[b] = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return EP_CACHE[b];
  }catch(e){ return null; }
}
async function epFor(id){
  const m = await epLoad(id);
  if(!m) return null;
  return m[String(id || '').replace(/^tt0*/, '')] || null;
}
async function epForTitle(title){
  if(!title) return null;
  try{
    const rows = await ixSearch(title, 6);
    for(const r of rows){
      const eps = await epFor(r.id);
      if(eps && eps.length) return eps;
    }
  }catch(e){}
  return null;
}
async function epResolve(d){
  const direct = await epFor(d.id || d.imdb || '');
  if(direct && direct.length) return direct;
  return epForTitle(d.t);
}
function epHtml(eps){
  if(!eps || !eps.length) return '';
  const bySeason = {};
  for(const e of eps) (bySeason[e[0]] = bySeason[e[0]] || []).push(e);
  const seasons = Object.keys(bySeason).sort((a,b) => Number(a) - Number(b));
  let out = '<div class="epwrap"><h6>Episodes <span class="m">' + eps.length + '</span></h6>';
  for(const s of seasons){
    const list = bySeason[s];
    out += '<div class="epseason"><b>' + (Number(s) ? 'Season ' + s : 'Specials') + '</b>'
         + '<span class="m">' + list.length + '</span></div><ol class="eplist">';
    for(const e of list){
      const r = e[5] ? (e[5] / 10).toFixed(1) : '';
      out += '<li><span class="epn">E' + (e[1] || '?') + '</span>'
           + '<span class="ept">' + esc(e[2] || 'Untitled') + '</span>'
           + (e[3] ? '<span class="m">' + esc(e[3]) + '</span>' : '')
           + (r ? '<span class="epr">\u2605 ' + r + '</span>' : '')
           + '</li>';
    }
    out += '</ol>';
  }
  return out + '</div>';
}


/* ---- copy a ready-to-post caption ----
   People share screenshots; giving them the words as well makes sharing a two-tap job. The text is
   built from what we know about the title, and the hashtags are the ones an Indian film account
   would actually use. Nothing is sent anywhere — navigator.clipboard writes to the device. */
function captionFor(d){
  const bits = [];
  const y = d.y || '';
  const g = (typeof gList === 'function' ? gList(d) : (d.g || [])).slice(0, 2).join(', ');
  const r = d.irt || d.rtg || '';
  bits.push('🎬 ' + (d.t || '') + (y ? ' (' + y + ')' : ''));
  if(g) bits.push('• ' + g);
  if(r) bits.push('• ⭐ ' + r + '/10');
  if(d.lang && typeof langLabel === 'function'){
    const l = langLabel(d.lang); if(l) bits.push('• ' + l);
  }
  const ott = (d.o && d.o.length) ? d.o.slice(0, 2).join(' / ') : '';
  if(ott) bits.push('• 📺 ' + ott);
  bits.push('');
  bits.push('FilmiSet par 8 lakh titles — mood bolo, hum dikha denge.');
  bits.push('https://filmiset.vercel.app');
  bits.push('');
  const tags = ['#FilmiSet', '#Movies', '#Bollywood'];
  if(/hindi/i.test(String(d.lang || '') + ' ' + (d.a || []).join(' '))) tags.push('#HindiMovies');
  if(/anime/i.test(String(d.cat || '') + ' ' + g)) tags.push('#Anime');
  if(/hollywood|english/i.test(String(d.cat || ''))) tags.push('#Hollywood');
  if(ott) tags.push('#' + ott.replace(/[^A-Za-z0-9]/g, ''));
  bits.push(tags.join(' '));
  return bits.filter(function(x, i, arr){ return !(x === '' && arr[i-1] === ''); }).join('\n');
}
function copyText(txt){
  if(navigator.clipboard && navigator.clipboard.writeText){
    return navigator.clipboard.writeText(txt).then(function(){ return true; }).catch(function(){ return false; });
  }
  /* older browsers and non-secure origins */
  try{
    const ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return Promise.resolve(ok);
  }catch(e){ return Promise.resolve(false); }
}
document.addEventListener('click', function(e){
  const fd = e.target.closest('[data-feed]');
  if(fd){
    const url = fd.getAttribute('data-feed');
    try{
      const w = url.replace(/^https?:/, 'webcal:');
      window.location.href = w;
    }catch(err){}
    if(navigator.clipboard) navigator.clipboard.writeText(url).catch(function(){});
    fd.textContent = '✓ Copied';
    return;
  }
  const cmp = e.target.closest('[data-compare]');
  if(cmp){
    const t = cmp.getAttribute('data-compare');
    const other = (DATA.find(function(x){ return x.t !== t && Number(x.irt || x.rtg || 0) >= 7; }) || {}).t;
    if(other) openCompare(t, other);
    return;
  }
  const b = e.target.closest('[data-caption]');
  if(!b) return;
  e.preventDefault(); e.stopPropagation();
  const title = b.getAttribute('data-caption');
  const d = (DATA || []).find(function(x){ return x.t === title; }) || {t: title};
  copyText(captionFor(d)).then(function(ok){
    const was = b.textContent;
    b.textContent = ok ? '✓ Copied' : '✗ Copy failed';
    b.disabled = true;
    setTimeout(function(){ b.textContent = was; b.disabled = false; }, 1600);
  });
});


/* ---- what is new ----
   fresh.json.gz is written weekly by the refresh-fresh workflow from TMDB: what is in Indian
   cinemas, what is coming, and what arrived on each platform in the last month. The rows are shaped
   like catalogue rows, so they go straight into DATA with a "fresh" tag and the existing filters and
   cards work on them unchanged. */
let FRESH = null, FRESH_LOADED = false;

async function loadFresh(){
  if(FRESH_LOADED) return FRESH;
  FRESH_LOADED = true;
  try{
    /* the repo copy first — refresh-fresh commits it on every run, so it is always the newest;
       Cloudflare is only a fallback for the case where the commit step failed */
    let r = await fetch('data/fresh.json.gz');
    if(!r.ok) r = await fetch(DATA_BASE + 'fresh.json.gz');
    if(!r.ok) return null;
    FRESH = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
  }catch(e){ return null; }

  /* flatten into DATA, tagging where each row came from */
  /* TMDB carries duplicates and working titles: it lists "Jailer 3" as upcoming with a poster that
     says JAILER 2, while the catalogue already has the real "Jailer 2" from IMDb with the right
     rating and twelve thousand votes. Anything whose normalised title already exists, or whose title
     differs from an existing one by a single trailing digit, is dropped — the catalogue row is the
     better record and two cards for one film is worse than one. */
  const haveTitles = new Set();
  const haveStems = new Map();
  for(const d of (DATA || [])){
    const k = ixNorm(d.t);
    haveTitles.add(k);
    const stem = k.replace(/\s*\d+$/, '').trim();
    if(stem) haveStems.set(stem, d.t);
  }
  const dup = function(t){
    const k = ixNorm(t);
    if(haveTitles.has(k)) return true;
    const stem = k.replace(/\s*\d+$/, '').trim();
    if(stem && haveStems.has(stem)){
      const a = k.match(/\d+$/), b = String(haveStems.get(stem)).toLowerCase().match(/\d+$/);
      if(a && b && Math.abs(parseInt(a[0],10) - parseInt(b[0],10)) <= 2) return true;
    }
    return false;
  };
  /* TMDB returns the same film under several queries — a title in cinemas that is also on Netflix
     arrives twice, once from cinema and once from ott, with different tags. Without this the grid
     shows it twice. Keyed on the TMDB id, which is the only stable identity these rows have. */
  const seenIds = new Set();
  /* A release date in the past means released, whatever list it came from. TMDB keeps handing back
     last month's premieres under "upcoming", so a film that opened three weeks ago still said
     "Upcoming" and hid its watch links. The date decides, not the list. */
  const today = new Date().toISOString().slice(0, 10);
  const statusOf = function(d, tag){
    if(tag === 'upcoming'){
      return (d.date && d.date <= today) ? 'released' : 'upcoming';
    }
    return 'released';
  };

  /* A catalogue row and a fresh row are usually the same film, and the catalogue row has no release
     date at all — only the fresh one does. Dropping the fresh row as a duplicate therefore threw away
     the only date we had, and the title could never appear in This week: Dhindora is in the IMDb
     catalogue from 2021 and its second season arrived on 20 November 2026, so the season was discarded
     and the 2021 row sat dateless. The catalogue row is still the better record for rating and votes,
     so the fresh row is merged into it rather than replacing it. */
  const byTitleYear = new Map();
  const byTitleNoYear = new Map();
  for(const d of (DATA || [])){
    const nt = ixNorm(d.t);
    if(d.y) byTitleYear.set(nt + '|' + String(d.y).slice(0, 4), d);
    else if(!byTitleNoYear.has(nt)) byTitleNoYear.set(nt, d);
  }

  const enrich = function(existing, d, platform){
    if(!existing.date && d.date) existing.date = d.date;
    if(!existing.y && d.y) existing.y = d.y;
    if(!existing.poster && d.poster) existing.poster = d.poster;
    if(!existing.ov && d.ov) existing.ov = d.ov;
    if(!existing.lang && d.lang) existing.lang = d.lang;
    if(!existing.tmdb && d.tmdb) existing.tmdb = d.tmdb;
    if(platform){
      existing.o = existing.o || [];
      if(existing.o.indexOf(platform) < 0) existing.o.push(platform);
    }
    if(d.date){
      const t = new Date().toISOString().slice(0,10);
      existing.status = d.date > t ? 'upcoming' : 'released';
    }
  };

  const add = function(list, tag, platform){
    for(const d of (list || [])){
      if(!d || !d.t) continue;
      if(d.tmdb){
        if(seenIds.has(d.tmdb)) continue;
        seenIds.add(d.tmdb);
      }
      const nt = ixNorm(d.t);
      const yr = d.y ? String(d.y).slice(0, 4) : (d.date ? String(d.date).slice(0, 4) : '');
      const existing = (yr ? byTitleYear.get(nt + '|' + yr) : null) || (!yr ? byTitleNoYear.get(nt) : null);
      if(existing && tag !== 'upcoming'){ enrich(existing, d, platform); continue; }
      if(tag !== 'upcoming' && dup(d.t) && !yr) continue;
      const row = {
        t: d.t, y: d.y || '', date: d.date || '', ov: d.ov || '',
        r: d.r || 0, rtg: d.r || '', vot: d.v || '', ivot: d.v || 0,
        poster: d.poster || '', type: d.type || 'Movie', cat: catOfLang(d.lang),
        g: [], m: [], a: [], o: platform ? [platform] : [],
        lang: d.lang || '',
        id: d.tmdb ? ('tmdb' + d.tmdb) : ('f' + Math.random().toString(36).slice(2,9)),
        src: 'tmdb', status: statusOf(d, tag),
        fresh: tag, platform: platform || ''
      };
      DATA.push(typeof sanitizeRow === 'function' ? sanitizeRow(row) : row);
      if(yr) byTitleYear.set(nt + '|' + yr, row);
    }
  };
  add(FRESH.cinema, 'cinema');
  add(FRESH.upcoming, 'upcoming');
  for(const [name, rows] of Object.entries(FRESH.ott || {})) add(rows, 'ott', name);
  for(const [name, rows] of Object.entries(FRESH.series || {})) add(rows, 'series', name);
  /* series with an episode this week, and new Indian releases by language — the two lists that
     matter most to an Indian viewer and were missing entirely */
  for(const [name, rows] of Object.entries(FRESH.tvnow || {})) add(rows, 'series', '');
  for(const [name, rows] of Object.entries(FRESH.bylang || {})) add(rows, 'indian', '');
  return FRESH;
}
function freshCount(tag, platform){
  if(!FRESH) return 0;
  if(tag === 'cinema') return (FRESH.cinema || []).length;
  if(tag === 'upcoming') return (FRESH.upcoming || []).length;
  if(tag === 'ott') return platform ? ((FRESH.ott || {})[platform] || []).length
                                    : Object.values(FRESH.ott || {}).reduce(function(s, v){ return s + v.length; }, 0);
  if(tag === 'series') return platform ? ((FRESH.series || {})[platform] || []).length
                                       : Object.values(FRESH.series || {}).reduce(function(s, v){ return s + v.length; }, 0);
  return 0;
}

/* ================= batch 2 ================= */

/* ---- 1. data saver ----
   navigator.connection.saveData is the browser's own answer to "is this person paying per megabyte",
   and effectiveType names the connection class. Either one being tight is enough to drop the posters,
   which are the whole cost of the page. */
function dataSaverActive(){
  try{
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if(!c) return false;
    if(c.saveData) return true;
    return /(^|-)2g$/.test(String(c.effectiveType || '')) || c.effectiveType === 'slow-2g';
  }catch(e){ return false; }
}

function applyDataSaver(){
  const on = dataSaverActive();
  document.body.classList.toggle('data-saver', on);
  if(!on) return;
  const bar = document.createElement('div');
  bar.className = 'saverbar';
  bar.innerHTML = '<b>Data saver on</b> — posters are off. This page uses about 0.1 MB.';
  const anchor = document.getElementById('relRow');
  if(anchor && anchor.parentNode) anchor.parentNode.insertBefore(bar, anchor.nextSibling);
}

/* ---- 2. tip-of-the-tongue finder ----
   The question people actually ask is not "show me good films", it is "there was one with that actor,
   around 2015, in Tamil, about a village". Every one of those is a field we already hold: cast buckets,
   year, language, genres and the synopsis text. This narrows the catalogue on all of them at once. */
function openFinder(){
  const m = document.getElementById('modal');
  const years = [];
  for(let y = CUR_YEAR; y >= 1950; y--) years.push(y);
  m.innerHTML = '<div class="box">'
    + '<h3>Naam yaad nahi aa raha?</h3>'
    + '<p class="m">Jo bhi yaad hai bhar do — ek bhi field kaafi hai.</p>'
    + '<div class="ap-chips" style="flex-direction:column;align-items:stretch;gap:9px;margin:12px 0">'
    +   '<input id="fCast" class="finderin" placeholder="Actor ya director ka naam" autocomplete="off">'
    +   '<input id="fPlot" class="finderin" placeholder="Plot ka ek shabd — gaon, shaadi, police…" autocomplete="off">'
    +   '<div style="display:flex;gap:8px">'
    +     '<select id="fFrom" class="cal-sel" style="flex:1"><option value="">Kab se</option>'
    +       years.map(function(y){ return '<option value="'+y+'">'+y+'</option>'; }).join('') + '</select>'
    +     '<select id="fTo" class="cal-sel" style="flex:1"><option value="">Kab tak</option>'
    +       years.map(function(y){ return '<option value="'+y+'">'+y+'</option>'; }).join('') + '</select>'
    +   '</div>'
    +   '<select id="fLang" class="cal-sel"><option value="">Koi bhi bhasha</option>'
    +     ['Hindi','Tamil','Telugu','Malayalam','Kannada','Bengali','Marathi','Punjabi','Gujarati','Odia','Assamese','English']
          .map(function(l){ return '<option value="'+l+'">'+l+'</option>'; }).join('') + '</select>'
    +   '<select id="fVerdict" class="cal-sel"><option value="">Koi bhi</option>'
    +     '<option value="good">Loved (7.5+)</option><option value="mid">Mixed (5.5–7.5)</option>'
    +     '<option value="bad">Disliked (under 5.5)</option></select>'
    +   '<button class="hbtn" id="fGo" style="justify-content:center">Dhundo</button>'
    + '</div>'
    + '<div id="fOut"></div>'
    + '</div>';
  m.hidden = false; document.body.classList.add('modal-open');
  document.getElementById('fGo').onclick = runFinder;
  ['fCast','fPlot'].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.addEventListener('keydown', function(e){ if(e.key === 'Enter') runFinder(); });
  });
}

async function runFinder(){
  const cast = (document.getElementById('fCast').value || '').trim();
  const plot = (document.getElementById('fPlot').value || '').trim().toLowerCase();
  const from = parseInt(document.getElementById('fFrom').value, 10) || 0;
  const to   = parseInt(document.getElementById('fTo').value, 10) || 9999;
  const lang = document.getElementById('fLang').value || '';
  const verdict = document.getElementById('fVerdict').value || '';
  const out = document.getElementById('fOut');
  out.innerHTML = '<p class="m">Dhundh raha hoon…</p>';

  if(!cast && !plot && !from && !to && !lang && !verdict){
    out.innerHTML = '<p class="m">Kuch to batao — ek field bhi kaafi hai.</p>'; return;
  }

  let pool = DATA.slice();
  if(from) pool = pool.filter(function(d){ return Number(d.y) >= from; });
  if(to)   pool = pool.filter(function(d){ return Number(d.y) <= to; });
  if(lang) pool = pool.filter(function(d){ return langOf(d) === lang; });
  if(verdict){
    pool = pool.filter(function(d){
      const r = Number(d.irt || d.rtg || 0);
      if(!r) return false;
      if(verdict === 'good') return r >= 7.5;
      if(verdict === 'mid')  return r >= 5.5 && r < 7.5;
      return r < 5.5;
    });
  }
  if(plot){
    pool = pool.filter(function(d){
      const hay = (String(d.ov || '') + ' ' + gList(d).join(' ')).toLowerCase();
      return hay.indexOf(plot) >= 0;
    });
  }

  /* match actor/director across DATA.cast, DATA.dir, and PEOPLE->actorFor filmography */
  if(cast){
    const q = cast.toLowerCase();
    let titles = null;
    try{
      if(typeof loadPeople === 'function') await loadPeople();
      if(typeof PEOPLE === 'object' && PEOPLE && typeof actorFor === 'function'){
        for(const pid in PEOPLE){
          const nm = String((PEOPLE[pid] && PEOPLE[pid].n) || '').toLowerCase();
          if(nm && (nm === q || nm.indexOf(q) >= 0)){
            const who = await actorFor(pid);
            if(who && who.films && who.films.length){
              titles = new Set(who.films.map(function(f){ return ixNorm(f[1] || f.t || ''); }));
              break;
            }
          }
        }
      }
    }catch(e){}
    pool = pool.filter(function(d){
      if(titles && titles.has(ixNorm(d.t))) return true;
      if(String(d.dir || '').toLowerCase().indexOf(q) >= 0) return true;
      return (d.cast || []).some(function(c){ return String(c).toLowerCase().indexOf(q) >= 0; });
    });
  }

  pool.sort(function(a, b){ return Number(b.ivot || b.vot || 0) - Number(a.ivot || a.vot || 0); });
  const top = pool.slice(0, 40);

  if(!top.length){
    out.innerHTML = '<p class="m">Kuch nahi mila. Ek filter hata ke dekhiye.</p>'; return;
  }
  out.innerHTML = '<p class="m">' + top.length + ' mile — sabse mashhoor pehle.</p>'
    + '<div class="finderlist">' + top.map(function(d){
        const fp = safeUrl(d.poster);
        return '<button class="cal-row" data-finder="' + esc(d.t) + '">'
          + (fp ? '<img src="' + esc(fp) + '" alt="" loading="lazy" onerror="this.remove()">' : '<span class="cal-no"></span>')
          + '<span class="cal-t"><b>' + esc(dispTitle(d.t)) + '</b><i>'
          + esc(String(d.y || '')) + (Number(d.irt || d.rtg) ? ' · ★ ' + esc(d.irt || d.rtg) : '')
          + (langOf(d) ? ' · ' + esc(langOf(d)) : '') + '</i></span></button>';
      }).join('') + '</div>';

  out.querySelectorAll('[data-finder]').forEach(function(b){
    b.onclick = function(){
      const t = b.getAttribute('data-finder');
      const d = DATA.find(function(x){ return x.t === t; });
      if(d){ closeModal(); openModal(d); }
    };
  });
}

/* ---- 3. episode rating heatmap ----
   Episode tuple from build_episodes.py: [season, episode, title, year, runtime, rating*10, votes]. */
function heatHtml(eps){
  if(!eps || !eps.length) return '';
  const bySeason = {};
  for(const e of eps){
    const s = Number(e[0]) || 1;
    (bySeason[s] = bySeason[s] || []).push(e);
  }
  const seasons = Object.keys(bySeason).map(Number).sort(function(a, b){ return a - b; });
  if(seasons.length > 12) return '';
  const maxEps = Math.max.apply(null, seasons.map(function(s){ return bySeason[s].length; }));
  if(maxEps > 30) return '';

  const colour = function(r){
    if(!r) return 'var(--surface-2)';
    const t = Math.max(0, Math.min(1, (r - 50) / 45));   // 5.0 -> 9.5
    const a = 0.15 + t * 0.85;
    return 'color-mix(in srgb, var(--accent) ' + Math.round(a * 100) + '%, var(--surface-2))';
  };

  let best = null;
  for(const e of eps){
    const r = Number(e[5]) || 0;
    if(r && (!best || r > Number(best[5]))) best = e;
  }

  let html = '<div class="heat"><table><tr><th></th>';
  for(let i = 1; i <= maxEps; i++) html += '<th>' + i + '</th>';
  html += '</tr>';
  for(const s of seasons){
    html += '<tr><td class="s">S' + s + '</td>';
    for(let i = 1; i <= maxEps; i++){
      const e = bySeason[s].find(function(x){ return Number(x[1]) === i; });
      const r = e ? (Number(e[5]) || 0) : 0;
      html += '<td style="background:' + colour(r) + '" title="'
        + esc(e ? ('S' + s + 'E' + i + ' · ' + (e[2] || '') + ' · ' + (r ? (r / 10).toFixed(1) : 'no rating')) : 'no episode')
        + '"></td>';
    }
    html += '</tr>';
  }
  html += '</table></div>';
  if(best){
    html += '<div class="heatbest">Best rated: <b>S' + esc(String(best[0])) + 'E' + esc(String(best[1])) + '</b>'
      + (best[2] ? ' — ' + esc(best[2]) : '') + ' · ★ ' + (Number(best[5]) / 10).toFixed(1)
      + ' · yahin se shuru kijiye.</div>';
  }
  return html;
}

/* ---- 4. head to head ----
   Pairs are what people argue about, and every pair is a link worth sharing. */
function openCompare(aTitle, bTitle){
  const a = DATA.find(function(x){ return x.t === aTitle; });
  const b = DATA.find(function(x){ return x.t === bTitle; });
  if(!a || !b) return;
  const m = document.getElementById('modal');

  const num = function(d){ return Number(d.irt || d.rtg || 0); };
  const votes = function(d){ return Number(d.ivot || d.vot || 0); };
  const side = function(d){
    const sp = safeUrl(d.poster);
    return '<div class="side">'
      + (sp ? '<img src="' + esc(sp) + '" alt="" onerror="this.remove()">' : '')
      + '<b>' + esc(dispTitle(d.t)) + '</b><i>' + esc(String(d.y || '')) + '</i></div>';
  };
  const row = function(label, av, bv, better){
    const aw = better === 'a' ? ' class="win"' : '';
    const bw = better === 'b' ? ' class="win"' : '';
    return '<div class="row"><span' + aw + '>' + esc(String(av)) + '</span><span>' + esc(String(label)) + '</span><span' + bw + '>' + esc(String(bv)) + '</span></div>';
  };

  const ar = num(a), br = num(b);
  const av = votes(a), bv = votes(b);

  m.innerHTML = '<div class="box">'
    + '<button class="modal-x" type="button" data-mclose="1" aria-label="Close">×</button>'
    + '<h3>Head to head</h3>'
    + '<div class="h2h">' + side(a) + '<div style="align-self:center;font-family:var(--font-display);color:var(--muted)">vs</div>' + side(b)
    + row('rating', ar ? ar : '—', br ? br : '—', ar > br ? 'a' : (br > ar ? 'b' : ''))
    + row('votes', av ? av.toLocaleString('en-IN') : '—', bv ? bv.toLocaleString('en-IN') : '—', av > bv ? 'a' : (bv > av ? 'b' : ''))
    + row('year', a.y || '—', b.y || '—', '')
    + row('runtime', lengthLabel(a) || '—', lengthLabel(b) || '—', '')
    + row('language', langOf(a) || '—', langOf(b) || '—', '')
    + '</div>'
    + '<div id="sharedCast"></div>'
    + '<button class="hbtn vsbtn" id="copyVs">📋 Copy this comparison link</button>'
    + '</div>';

  m.hidden = false; document.body.classList.add('modal-open');

  (async function(){
    try{
      const ca = (await castFor(a.id)) || [];
      const cb = (await castFor(b.id)) || [];
      const names = function(list){ return list.map(function(x){ return typeof x === 'string' ? x : (x.name || x[1] || ''); }).filter(Boolean); };
      const sa = names(ca.length ? ca : (a.cast || []));
      const sb = new Set(names(cb.length ? cb : (b.cast || [])));
      const shared = [...new Set(sa.filter(function(n){ return sb.has(n); }))];
      const box = document.getElementById('sharedCast');
      if(box){
        box.innerHTML = shared.length
          ? '<div class="castrow"><h6>Shared cast (' + shared.length + ')</h6>'
            + shared.slice(0, 10).map(function(n){ return '<span class="ap-item">' + esc(n) + '</span>'; }).join('')
            + '</div>'
          : '<p class="m" style="margin-top:8px">Koi shared cast nahi.</p>';
      }
    }catch(e){}
  })();

  const cp = document.getElementById('copyVs');
  if(cp) cp.onclick = function(){
    const url = location.origin + location.pathname + '?vs=' + encodeURIComponent(a.t) + '|' + encodeURIComponent(b.t);
    navigator.clipboard.writeText(url).then(function(){ cp.textContent = '✓ Copied'; })
      .catch(function(){ cp.textContent = url; });
  };
}

/* ---- similar titles, and people, from the weekly build ----
   Both come from build_extras, computed over buckets the site already publishes. "More like this"
   used to match on genre, which is a weak signal: every Hindi drama is like every other Hindi drama.
   The ten titles that share the most credited people is a real answer, and it is the kind of
   connection a genre filter can never make. */
