/* FilmiSet — 90-pari.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
let IX_TYPES = null, IX_GENRES = null;
const IX_GROUPS = ['ab','cd','ef','gh','ij','kl','mn','op','qr','st','uv','wx','yz'];
const IX_CACHE = {};

function ixNorm(t){
  let s = String(t || '').toLowerCase().replace(/&/g, 'and');
  s = s.replace(/[^a-z0-9]+/g, ' ');
  s = s.replace(/\b(the|a|an)\b/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
/* ================= typo tolerance =================
   "Drishyamm" found nothing, which is a bad answer to a question that had an obvious intent. A search box
   that only works when the spelling is right is a search box for people who already know the title.
   Two edits away is the useful threshold: enough to absorb a doubled letter, a missing vowel or a
   transposition, not so wide that unrelated titles start matching.
   The scan is bounded, because comparing against eight hundred thousand titles on every keystroke would
   cost more than it is worth. */
function editDistance(a, b, max){
  const m = a.length, n = b.length;
  if(Math.abs(m - n) > max) return max + 1;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for(let j = 0; j <= n; j++) prev[j] = j;
  for(let i = 1; i <= m; i++){
    cur[0] = i;
    let best = cur[0];
    for(let j = 1; j <= n; j++){
      const cost = a[i-1] === b[j-1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j-1] + 1, prev[j-1] + cost);
      if(cur[j] < best) best = cur[j];
    }
    if(best > max) return max + 1;          // no cell in this row can recover
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}

/* the closest titles to a misspelt query, best first */
function fuzzyTitles(q, limit){
  const want = ixNorm(q);
  if(!want || want.length < 4) return [];
  const max = want.length <= 6 ? 1 : 2;     // a short word tolerates less, or it matches everything
  const out = [];
  const cap = Math.min(DATA.length, 40000);
  for(let i = 0; i < cap; i++){
    const d = DATA[i];
    if(!d || !d.t) continue;
    const t = ixNorm(d.t);
    if(!t) continue;
    // a title starting with the same letters is a much better candidate than one that merely scores well
    const dist = editDistance(want, t, max + (t.length > want.length + 3 ? 1 : 0));
    if(dist <= max) out.push({ d: d, dist: dist, boost: t.indexOf(want) === 0 ? -1 : 0 });
  }
  out.sort(function(a, b){ return (a.dist + a.boost) - (b.dist + b.boost); });
  return out.slice(0, limit || 6).map(function(x){ return x.d; });
}

function ixGroup(q){
  const k = ixNorm(q);
  if(!k || !/^[a-z0-9]/.test(k[0])) return 'num';
  if(/[0-9]/.test(k[0])) return 'num';
  for(const g of IX_GROUPS) if(g.indexOf(k[0]) >= 0) return g;
  return 'num';
}
function ixGenres(mask){
  if(!IX_GENRES || !mask) return [];
  const out = [];
  for(let b = 0; b < IX_GENRES.length; b++) if(Math.floor(mask / Math.pow(2, b)) % 2 === 1) out.push(IX_GENRES[b]);
  return out;
}
async function ixLoad(q){
  const g = ixGroup(q);
  if(IX_CACHE[g]) return IX_CACHE[g];
  try{
    const r = await fetch(DATA_BASE + 'ix_' + g + '.json.gz');
    if(!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    let text;
    if(buf[0] === 0x1f && buf[1] === 0x8b){
      const st = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
      text = await new Response(st).text();
    } else {
      text = new TextDecoder().decode(buf);
    }
    IX_CACHE[g] = JSON.parse(text);
    return IX_CACHE[g];
  }catch(e){ return null; }
}

/* ---- read Devanagari, Tamil, Telugu, Gujarati, Bengali, Kannada, Malayalam, Punjabi ----
   Indian users type the same word three ways: "pyaar", "pyar", "प्यार". The catalogue holds the
   romanised form, because that is how IMDb stores it, so a native-script query found nothing at
   all. This transliterates the query to Latin before matching. It is a character map, not a
   library — a few kilobytes instead of a few hundred, and no network request.

   It is deliberately lossy. "प्यार" becomes "pyaar", which matches "Pyaar Ka Punchnama" on the
   first four letters. It will not match "प्यार" to "Pyar" perfectly, which is why the query is
   also tried with the doubled vowels collapsed. */
const DEVA = {
  'अ':'a','आ':'aa','इ':'i','ई':'i','उ':'u','ऊ':'u','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au',
  'क':'k','ख':'kh','ग':'g','घ':'gh','ङ':'n',
  'च':'ch','छ':'chh','ज':'j','झ':'jh','ञ':'n',
  'ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n',
  'त':'t','थ':'th','द':'d','ध':'dh','न':'n',
  'प':'p','फ':'ph','ब':'b','भ':'bh','म':'m',
  'य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h','ळ':'l','क़':'q','ख़':'kh',
  'ग़':'g','ज़':'z','ड़':'r','ढ़':'rh','फ़':'f','य़':'y',
  'ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au','ॉ':'o','ॅ':'e','ॆ':'e','ॊ':'o',
  'ं':'n','ँ':'n','ः':'h','्':'','़':'','ॐ':'om',
  '०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9'
};
/* the same for the other scripts Indian users type in, kept small on purpose */
const TAMIL = {'அ':'a','ஆ':'aa','இ':'i','ஈ':'i','உ':'u','ஊ':'u','எ':'e','ஏ':'e','ஐ':'ai','ஒ':'o','ஓ':'o','ஔ':'au',
  'க':'k','ங':'ng','ச':'ch','ஜ':'j','ஞ':'n','ட':'t','ண':'n','த':'th','ந':'n','ப':'p','ம':'m',
  'ய':'y','ர':'r','ல':'l','வ':'v','ழ':'zh','ள':'l','ற':'r','ன':'n','ஶ':'sh','ஷ':'sh','ஸ':'s','ஹ':'h',
  'ா':'a','ி':'i','ீ':'i','ு':'u','ூ':'u','ெ':'e','ே':'e','ை':'ai','ொ':'o','ோ':'o','ௌ':'au','்':''};
const TELUGU = {'అ':'a','ఆ':'aa','ఇ':'i','ఈ':'i','ఉ':'u','ఊ':'u','ఎ':'e','ఏ':'e','ఐ':'ai','ఒ':'o','ఓ':'o','ఔ':'au',
  'క':'k','ఖ':'kh','గ':'g','ఘ':'gh','చ':'ch','ఛ':'chh','జ':'j','ఝ':'jh','ట':'t','ఠ':'th','డ':'d','ఢ':'dh','ణ':'n',
  'త':'t','థ':'th','ద':'d','ధ':'dh','న':'n','ప':'p','ఫ':'ph','బ':'b','భ':'bh','మ':'m','య':'y','ర':'r','ల':'l',
  'వ':'v','శ':'sh','ష':'sh','స':'s','హ':'h','ళ':'l','ా':'a','ి':'i','ీ':'i','ు':'u','ూ':'u','ె':'e','ే':'e',
  'ై':'ai','ొ':'o','ో':'o','ౌ':'au','ం':'n','్':''};
const GUJARATI = {'અ':'a','આ':'aa','ઇ':'i','ઈ':'i','ઉ':'u','ઊ':'u','એ':'e','ઐ':'ai','ઓ':'o','ઔ':'au',
  'ક':'k','ખ':'kh','ગ':'g','ઘ':'gh','ચ':'ch','છ':'chh','જ':'j','ઝ':'jh','ટ':'t','ઠ':'th','ડ':'d','ઢ':'dh','ણ':'n',
  'ત':'t','થ':'th','દ':'d','ધ':'dh','ન':'n','પ':'p','ફ':'ph','બ':'b','ભ':'bh','મ':'m','ય':'y','ર':'r','લ':'l',
  'વ':'v','શ':'sh','ષ':'sh','સ':'s','હ':'h','ળ':'l','ા':'a','િ':'i','ી':'i','ુ':'u','ૂ':'u','ે':'e','ૈ':'ai',
  'ો':'o','ૌ':'au','ં':'n','્':''};
const BENGALI = {'অ':'a','আ':'aa','ই':'i','ঈ':'i','উ':'u','ঊ':'u','এ':'e','ঐ':'ai','ও':'o','ঔ':'au',
  'ক':'k','খ':'kh','গ':'g','ঘ':'gh','চ':'ch','ছ':'chh','জ':'j','ঝ':'jh','ট':'t','ঠ':'th','ড':'d','ঢ':'dh','ণ':'n',
  'ত':'t','থ':'th','দ':'d','ধ':'dh','ন':'n','প':'p','ফ':'ph','ব':'b','ভ':'bh','ম':'m','য':'j','র':'r','ল':'l',
  'শ':'sh','ষ':'sh','স':'s','হ':'h','া':'a','ি':'i','ী':'i','ু':'u','ূ':'u','ে':'e','ৈ':'ai','ো':'o','ৌ':'au','ং':'n','্':''};
const KANNADA = {'ಅ':'a','ಆ':'aa','ಇ':'i','ಈ':'i','ಉ':'u','ಊ':'u','ಎ':'e','ಏ':'e','ಐ':'ai','ಒ':'o','ಓ':'o','ಔ':'au',
  'ಕ':'k','ಖ':'kh','ಗ':'g','ಘ':'gh','ಚ':'ch','ಛ':'chh','ಜ':'j','ಝ':'jh','ಟ':'t','ಠ':'th','ಡ':'d','ಢ':'dh','ಣ':'n',
  'ತ':'t','ಥ':'th','ದ':'d','ಧ':'dh','ನ':'n','ಪ':'p','ಫ':'ph','ಬ':'b','ಭ':'bh','ಮ':'m','ಯ':'y','ರ':'r','ಲ':'l',
  'ವ':'v','ಶ':'sh','ಷ':'sh','ಸ':'s','ಹ':'h','ಳ':'l','ಾ':'a','ಿ':'i','ೀ':'i','ು':'u','ೂ':'u','ೆ':'e','ೇ':'e',
  'ೈ':'ai','ೊ':'o','ೋ':'o','ೌ':'au','ಂ':'n','್':''};
const MALAYALAM = {'അ':'a','ആ':'aa','ഇ':'i','ഈ':'i','ഉ':'u','ഊ':'u','എ':'e','ഏ':'e','ഐ':'ai','ഒ':'o','ഓ':'o','ഔ':'au',
  'ക':'k','ഖ':'kh','ഗ':'g','ഘ':'gh','ച':'ch','ഛ':'chh','ജ':'j','ഝ':'jh','ട':'t','ഠ':'th','ഡ':'d','ഢ':'dh','ണ':'n',
  'ത':'t','ഥ':'th','ദ':'d','ധ':'dh','ന':'n','പ':'p','ഫ':'ph','ബ':'b','ഭ':'bh','മ':'m','യ':'y','ര':'r','ല':'l',
  'വ':'v','ശ':'sh','ഷ':'sh','സ':'s','ഹ':'h','ള':'l','ാ':'a','ി':'i','ീ':'i','ു':'u','ൂ':'u','െ':'e','േ':'e',
  'ൈ':'ai','ൊ':'o','ോ':'o','ൗ':'au','ം':'n','്':''};
const GURMUKHI = {'ਅ':'a','ਆ':'aa','ਇ':'i','ਈ':'i','ਉ':'u','ਊ':'u','ਏ':'e','ਐ':'ai','ਓ':'o','ਔ':'au',
  'ਕ':'k','ਖ':'kh','ਗ':'g','ਘ':'gh','ਚ':'ch','ਛ':'chh','ਜ':'j','ਝ':'jh','ਟ':'t','ਠ':'th','ਡ':'d','ਢ':'dh','ਣ':'n',
  'ਤ':'t','ਥ':'th','ਦ':'d','ਧ':'dh','ਨ':'n','ਪ':'p','ਫ':'ph','ਬ':'b','ਭ':'bh','ਮ':'m','ਯ':'y','ਰ':'r','ਲ':'l',
  'ਵ':'v','ਸ਼':'sh','ਸ':'s','ਹ':'h','ਾ':'a','ਿ':'i','ੀ':'i','ੁ':'u','ੂ':'u','ੇ':'e','ੈ':'ai','ੋ':'o','ੌ':'au','ੰ':'n','੍':''};
const SCRIPTS = [DEVA, TAMIL, TELUGU, GUJARATI, BENGALI, KANNADA, MALAYALAM, GURMUKHI];

function hasNativeScript(s){
  return /[\u0900-\u0DFF\u0A00-\u0AFF\u0B80-\u0BFF]/.test(String(s || ''));
}
function transliterate(s){
  let out = '';
  for(const ch of String(s || '')){
    let mapped = ch;
    for(const table of SCRIPTS){
      if(table[ch] !== undefined){ mapped = table[ch]; break; }
    }
    out += mapped;
  }
  return out;
}
/* the variants worth trying for an Indian query: the transliteration, and the same with doubled
   vowels and doubled consonants collapsed, because "pyaar"/"pyar" and "chh"/"ch" are the same word */
function queryVariants(q){
  const raw = String(q || '');
  const out = new Set([raw]);
  if(hasNativeScript(raw)){
    const tr = transliterate(raw);
    out.add(tr);
    out.add(tr.replace(/([aeiou])\1+/g, '$1').replace(/([bcdfghjklmnpqrstvwxyz])\1+/g, '$1'));
  } else {
    out.add(raw.replace(/([aeiou])\1+/g, '$1').replace(/([bcdfghjklmnpqrstvwxyz])\1+/g, '$1'));
  }
  return [...out].map(function(x){ return ixNorm(x); }).filter(Boolean);
}


/* ---- language and native titles ----
   lang.json.gz carries a language code for 413,040 titles and the labels for 55 languages;
   native.json.gz carries the original-script name for 177,704. Both come from Cloudflare and load
   on first use, because between them they are 4 MB. */
/* ---- where the data lives ----
   Vercel's free tier counts every deployment against 10 GB of storage and it is full. The three
   big files — fourteen title buckets at 13.9 MB, the language map at 1.2 MB and the native-title
   map at 2.9 MB — are served from Cloudflare Pages, which has no such limit. Everything else is
   small enough to stay here: the curated lists, the mood tags, the poster index. Episodes were
   already on Cloudflare. If Cloudflare is unreachable these fetches fail and the site falls back
   to its curated catalogue rather than breaking. */
const DATA_BASE = 'https://filmiset-data.pages.dev/';
let IX_LANG = null, IX_NATIVE = null, _langP = null, _nativeP = null;

/* The episode host stopped resolving, and both of these fetched from it alone — so native-script search
   and language labels were dead for every visitor while the same two files sat on Vercel, unrequested.
   Same origin is tried first now, because it is the copy that is actually deployed. */
async function _fetchGzFirst(host, name){
  for(const url of ['data/' + name, host + name]){
    try{
      const r = await fetch(url);
      if(r.ok) return JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    }catch(e){}
  }
  return null;
}
async function ixLoadLang(){
  if(IX_LANG) return IX_LANG;
  if(_langP) return _langP;
  _langP = (async function(){
    IX_LANG = await _fetchGzFirst(EP_BASE, 'lang.json.gz');
    return IX_LANG;
  })();
  return _langP;
}
async function ixLoadNative(){
  if(IX_NATIVE) return IX_NATIVE;
  if(_nativeP) return _nativeP;
  _nativeP = (async function(){
    IX_NATIVE = await _fetchGzFirst(EP_BASE, 'native.json.gz');
    return IX_NATIVE;
  })();
  return _nativeP;
}
function langLabel(code){
  if(!code || !IX_LANG || !IX_LANG.names) return '';
  return IX_LANG.names[code] || code;
}
function nativeOf(id){
  if(!IX_NATIVE) return '';
  return IX_NATIVE[String(id || '').replace(/^tt0*/, '')] || '';
}

async function ixSearch(q, limit){
  const variants = queryVariants(q);
  const k = variants[0] || ixNorm(q);
  if(!k || k.length < 2) return [];
  const d = await ixLoad(k);
  if(!d || !d.t) return [];
  const words = k.split(' ');
  /* the other variants are matched too, so "प्यार" and "pyar" and "pyaar" all land on the same rows */
  const altWords = variants.slice(1).map(function(v){ return v.split(' '); });
  const out = [];
  for(let i = 0; i < d.t.length; i++){
    const nt = ixNorm(d.t[i]);
    let hit = true;
    for(const w of words){ if(nt.indexOf(w) < 0){ hit = false; break; } }
    if(!hit){
      for(const alt of altWords){
        let a = true;
        for(const w of alt){ if(nt.indexOf(w) < 0){ a = false; break; } }
        if(a){ hit = true; break; }
      }
    }
    if(!hit && IX_NATIVE){
      const nat = nativeOf('tt' + String(d.i[i]).padStart(7, '0'));
      if(nat){
        const nn = ixNorm(nat);
        let nh = true;
        for(const w of words){ if(nn.indexOf(w) < 0){ nh = false; break; } }
        if(nh) hit = true;
      }
    }
    if(hit) out.push(i);
    if(out.length > 400) break;
  }
  out.sort((a, b) => (d.v[b] || 0) - (d.v[a] || 0));
  return out.slice(0, limit || 60).map(function(i){
    const rid = 'tt' + String(d.i[i]).padStart(7, '0');
    const row = {
      t: d.t[i], y: d.y[i] || '', cat: 'imdb',
      type: (IX_TYPES && IX_TYPES[d.k[i]]) || 'Movie',
      g: ixGenres(d.g[i]), m: [], a: [], o: [],
      r: (d.r[i] || 0) / 10, irt: ((d.r[i] || 0) / 10) || '',
      ivot: d.v[i] || 0, id: rid, src: 'imdb', status: 'released'
    };
    return typeof sanitizeRow === 'function' ? sanitizeRow(row) : row;
  });
}
/* pull catalogue rows for a query into DATA so the existing render shows them */
async function ixMerge(q){
  let rows;
  try{ rows = await ixSearch(q, 120); }catch(e){ return 0; }
  if(!rows || !rows.length) return 0;
  const have = new Set((DATA || []).map(function(d){ return ixNorm(d.t); }));
  let added = 0;
  for(const r of rows){
    const k = ixNorm(r.t);
    if(!have.has(k)){ have.add(k); DATA.push(r); added++; }
  }
  return added;
}

async function ixInit(){
  try{
    const r = await fetch(DATA_BASE + 'ix_manifest.json');
    if(!r.ok) return;
    const m = await r.json();
    IX_TYPES = m.types || null;
    IX_GENRES = m.genres || null;
  }catch(e){}
}

let _posterTimer = null;
function queuePosterFill(){
  clearTimeout(_posterTimer);
  _posterTimer = setTimeout(function(){
    if(typeof fillPostersFromBuckets === 'function') fillPostersFromBuckets();
  }, 350);
}

let RENDER_SIG = '';
let forcePaint = false;

function render(){
  if(typeof paintRelChips === 'function') paintRelChips();
  if(typeof dedupeData === 'function' && DATA.length !== (window._dedupeLen || 0)){
    dedupeData();
    window._dedupeLen = DATA.length;
  }
  const out=DATA.filter(d=>{
    if(d.src==='youtube') return false;            // YouTube is a knowledge source only, never in the feed
    /* Match on the language too. The 832,000 catalogue rows carry no cat at all — only the curated
       rows and the daily fresh rows do — so a category filter could never reach the catalogue. Asking
       for Gujarati returned a dozen hand-picked films while the catalogue held thousands, because
       nothing connected the two. catOfLang(langOf(d)) is that connection, and it fixes Hindi, Tamil,
       Telugu and the rest at the same time. */
    if(state.cat.size && ![...state.cat].some(c=>d.cat===c || (d.cats||[]).includes(c) || catOfLang(langOf(d))===c)) return false;
    if(state.type.size && !state.type.has(d.type)) return false;
    if(state.minRating && Number(d.irt||d.rtg||0) < state.minRating) return false;
    if(state.only && !state.only.has(String(d.t||'').toLowerCase())) return false;
    if(state.vibe && state.vibe.length){
      const g=(d.g||[]).map(x=>String(x).toLowerCase());
      const m=state.vibe.filter(v=>g.some(x=>x.indexOf(String(v).toLowerCase())>=0)).length;
      const r=Number(d.irt||d.rtg||0);
      if(!(m>=2 || (m>=1 && r>=7.8))) return false;      // two tag hits, or one plus a high rating
    }
    if(state.situation && state.situation.length){
      if(state.situation.indexOf(String(d.t||'').toLowerCase())<0) return false;
    }
    if(state.genres.size){
      const gl=gList(d).map(x=>String(x).toLowerCase());
      if(![...state.genres].some(g=>gl.some(x=>x.indexOf(g.toLowerCase())>=0))) return false;
    }
    if(state.olang.size && !state.olang.has(langOf(d))) return false;
    if(state.cert.size){
      const c=String(d.cert||'').toUpperCase().replace(/\s/g,'');
      if(![...state.cert].some(x=>c.indexOf(x.toUpperCase().replace(/\s/g,''))>=0)) return false;
    }
    if(state.freeOnly){
      const o=(d.o||[]).map(x=>String(x).toLowerCase());
      if(!o.some(x=>x==='youtube'||x==='mx player'||x.indexOf('free')>=0)) return false;
    }
    if(state.subsOnly){
      const o=(d.o||[]).map(x=>String(x).toLowerCase());
      if(!o.some(x=>x && x!=='youtube' && x!=='mx player' && x!=='theatrical')) return false;
    }
    if(state.gemsMode){
      const r=Number(d.irt||d.rtg||0), v=Number(d.ivot||d.vot||0);
      if(!(r>=7.6 && v>=1000 && v<=50000)) return false;      // high rating, modest vote count
    }
    if(state.fresh && state.fresh !== 'all'){
      if(d.fresh !== state.fresh) return false;
    }
    if(state.hitflop && state.hitflop !== 'all'){
      if(hitFlopOf(d) !== state.hitflop) return false;
    }
    if(state.era !== 'all'){
      const y = Number(d.y) || 0;
      if(state.era === 'classic'){ if(!(y && y < 2000)) return false; }
      else if(state.era === 'modern'){ if(!(y >= 2000)) return false; }
      else if(/^\d{4}s$/.test(state.era)){
        const dec = parseInt(state.era, 10);
        if(!(y >= dec && y < dec + 10)) return false;
      }
    }
    if(state.savedOnly && !watchlist.has(d.t)) return false;
    /* a search looks across the WHOLE catalogue — the release window must not hide old titles
       (searching "breaking bad" while "This month" is active used to return nothing) */
    /* "All" used to skip the date window entirely, so a film opening in February 2027 sat in a feed with
       no heading to explain it. All means everything that has come out, not everything that ever will —
       a future release belongs under Upcoming, which is a tab of its own. */
    if(state.rel==='all' && !state.q && d.date){
      const ahead = Math.floor((new Date(d.date + 'T00:00:00').getTime() - Date.now()) / 86400000);
      if(ahead > 0) return false;
    }
    if(state.src!=='youtube' && state.rel!=='all' && !state.q){
      if(d.src==='youtube') return false;              // videos aren't movie releases
      const ym=(d.date||'').slice(0,7);
      /* The window decides, not the status. A film opening on the 25th of this month belongs in
         "this month" — it is what the user means by recent. A film opening in February 2027 does
         not, and used to, because "latest" admitted anything flagged upcoming regardless of date.
         That is how Narnia 2027 and Avengers December sat in a feed headed "last two months". */
      if(state.rel==='upcoming'){
        if(d.status!=='upcoming') return false;
      } else {
        /* Days, not calendar months, for the two week windows — "this week" means the last seven
           days, which straddles a month boundary on the third of any month. */
        const age = d.date ? Math.floor((Date.now() - new Date(d.date + 'T00:00:00').getTime()) / 86400000) : null;
        const inWindow =
            state.rel==='thisweek' ? (age !== null && age >= 0 && age <= 7)
          : state.rel==='lastweek' ? (age !== null && age > 7 && age <= 14)
          : state.rel==='lastmonth' ? (ym===PREV_YM)
          : state.rel==='latest'   ? (ym===CUR_YM || ym===PREV_YM)
          : state.rel==='year'     ? (Number(d.y) >= CUR_YEAR)
          : false;
        if(!inWindow) return false;
      }
    }
    if(state.dub && !(d.a||[]).some(x=>/hindi \(dub\)/i.test(x))) return false;
    if(state.src==='youtube' && d.src!=='youtube') return false;
    if(state.src==='catalogue' && d.src==='youtube') return false;
    if(state.src==='wikidata' && d.src!=='wikidata') return false;
    if(state.src==='tmdb' && d.src!=='tmdb') return false;
    if(state.src==='jikan' && d.src!=='jikan') return false;
    if(state.ott.size && ![...state.ott].some(o=>(d.o||[]).includes(o))) return false;
    if(state.coll!=='all'){
      const co=COLLECTIONS.find(c=>c.k===state.coll);
      if(co && co.g){ const gl=(d.g||[]).join(' ').toLowerCase(); if(!co.g.some(k=>gl.includes(k))) return false; }
    }
    if(state.fr!=='all' && d.franchise!==state.fr) return false;
    if(state.gq && !(d.g||[]).join(' ').toLowerCase().includes(state.gq.toLowerCase())) return false;
    if(state.rt!=='all'){ const r=Number(d.rt||0); if(!r) return false;
      if(state.rt==='u90' && !(r<=90)) return false; if(state.rt==='u120' && !(r<=120)) return false; if(state.rt==='p120' && !(r>120)) return false; }
    if(state.gems && !((Number(d.rtg||0)>=7) && (Number(d.vot||0)>0) && (Number(d.vot||0)<5000))) return false;
    if(state.safe && !(d.cert && FAMILY_CERTS.indexOf(d.cert)>=0)) return false;
    if(state.company!=='all'){
      const gm=(d.g||[]).join(' ').toLowerCase(), mm=(d.m||[]).join(' ').toLowerCase();
      const map={solo:['thriller','mystery','emotional','drama'],family:['family','feel-good'],date:['romantic','romance','feel-good'],friends:['comedy','action'],kids:['family','animation']};
      if(!(map[state.company]||[]).some(k=>gm.includes(k)||mm.includes(k))) return false;
    }
    if(typeof familyOn === 'function' && familyOn()){
      const c = String(d.cert || '').toUpperCase().replace(/\s/g, '');
      if(c && !['U','UA','U/A','U/A7+','U/A13+','G','PG','PG-13','TV-PG','TV-G','TV-Y7'].includes(c)) return false;
    }
    if(state.hideWatched && watched.has(d.t)) return false;
    if(typeof hiddenTitles !== 'undefined' && hiddenTitles.has(d.t)) return false;
    if(state.wlTag && typeof getWlTag === 'function' && getWlTag(d.t) !== state.wlTag) return false;
    if((state.endsStrong || state.noBadEnds) && typeof healthFor === 'function'){
      const h = healthFor(d);
      if(state.endsStrong && (!h || h.v !== 'ends strong')) return false;
      if(state.noBadEnds && h && (h.v === 'ends badly' || h.v === 'ends weak' || h.v === 'ends poorly')) return false;
    }
    if(state.occasion!=='all'){
      const oc=OCCASIONS.find(o=>o.k===state.occasion);
      if(oc){
        const list=(d.occ && d.occ.length) ? d.occ : deriveOcc(d);
        if(!list.includes(oc.label)) return false;
      }
    }
    if(state.moods.size && ![...state.moods].every(m=>moodOf(d).includes(m))) return false;
    if(state.q && !fuzzyHit(d.t, state.q)) return false;
    return true;
  });

  const byPop = state.sort==='pop' || state.coll==='popular';
  out.sort((a,b)=>{
    const ad=String(a.date||''), bd=String(b.date||'');
    const au=a.status==='upcoming', bu=b.status==='upcoming';
    if(state.fr!=='all'){                                 // franchise
      const ord = WATCH_ORDER[state.fr];
      if(ord){
        const ai = ord[wtKey(a.t)], bi = ord[wtKey(b.t)];
        const av = (ai === undefined ? 9999 : ai), bv = (bi === undefined ? 9999 : bi);
        if(av !== bv) return av - bv;                     // in-universe chronological order
      }
      return (ad||'9999').localeCompare(bd||'9999');      // titles outside the list: release order
    }
    if(state.rel==='upcoming') return (ad||'9999').localeCompare(bd||'9999');
    if(byPop){ const pa=a.pop||0, pb=b.pop||0; if(pb!==pa) return pb-pa; return bd.localeCompare(ad); }
    if(state.sort==='rating'){ const ra=Number(a.irt||a.rtg||0), rb=Number(b.irt||b.rtg||0); if(rb!==ra) return rb-ra; }
    if(state.sort==='finale' && typeof healthFor === 'function'){
      const ha = healthFor(a), hb = healthFor(b);
      const ga = ha ? Number(ha.gap) : -99, gb = hb ? Number(hb.gap) : -99;
      if(gb!==ga) return gb-ga;
      const ra=Number(a.irt||a.rtg||0), rb=Number(b.irt||b.rtg||0); if(rb!==ra) return rb-ra;
    }
    if(state.sort==='binge' && typeof healthFor === 'function'){
      const ha = healthFor(a), hb = healthFor(b);
      const ea = (ha && ha.h > 0) ? Number(ha.h) : 9999;
      const eb = (hb && hb.h > 0) ? Number(hb.h) : 9999;
      if(ea!==eb) return ea-eb;
      const ra=Number(a.irt||a.rtg||0), rb=Number(b.irt||b.rtg||0); if(rb!==ra) return rb-ra;
    }
    if(state.sort==='votes'){ const va=Number(a.ivot||a.vot||0), vb=Number(b.ivot||b.vot||0); if(vb!==va) return vb-va; }
    if(state.sort==='oldest'){ const ya=Number(a.y||9999), yb=Number(b.y||9999); if(ya!==yb) return ya-yb; }
    if(au!==bu) return au ? 1 : -1;                  // released first, upcoming last
    if(au) return (ad||'9999').localeCompare(bd||'9999');   // soonest first
    return bd.localeCompare(ad);                      // newest first
  });

  let label = state.cat.size ? [...state.cat].map(c=>CATS[c]?CATS[c].label:c).join(' + ') : 'All titles';
  if(state.rel!=='all') label = (REL_LABEL[state.rel]||'') + (state.cat.size ? ' · '+label : ' releases');
  if(state.coll!=='all'){ const co=COLLECTIONS.find(c=>c.k===state.coll); if(co) label = (state.coll==='popular' ? 'Most Popular' : 'Top '+co.label); }
  if(state.fr!=='all') label = state.fr + (WATCH_ORDER[state.fr] ? ' — watch order' : ' — in sequence');
  if(state.trendOnly) label = state.trendOnly;      // named collections announce themselves
  if(state.gq) label = 'More like '+state.gq;
  if(state.occasion!=='all'){ const oc=OCCASIONS.find(o=>o.k===state.occasion); if(oc) label += ' · ' + oc.label; }
  if(resTitle) resTitle.textContent = label;
  if(typeof queuePosterFill === 'function') queuePosterFill();
  // the bar is only useful once the list has actually been narrowed
  (function(){
    const bar=document.querySelector('.resultbar'); if(!bar) return;
    const narrowed = !!(state.q || state.cat.size || state.moods.size || state.type.size ||
      state.only || state.gq || state.topN || state.minRating || state.genres.size ||
      state.olang.size || state.ott.size || state.cert.size || state.dub || state.freeOnly ||
      state.subsOnly || state.era!=='all' || state.rel!=='all' || state.rt!=='all' ||
      state.company!=='all' || state.savedOnly || state.wlTag || state.endsStrong || state.noBadEnds || state.situationKey || state.trendOnly);
    bar.classList.toggle('on', narrowed);
  })();
  renderActiveChips();
  renderDiary();
  (function(){ const g=document.getElementById('sitGuard'); if(g) g.innerHTML = (state.situationKey && SENSITIVE_SITUATIONS.indexOf(state.situationKey)>=0) ? guardHtml(null) : ''; })();
  const key = JSON.stringify([[...state.cat].sort(),[...state.moods].sort(),[...state.type].sort(),state.era,state.occasion,state.rel,state.dub,state.src,[...state.ott].sort(),state.coll,state.fr,state.sort,state.savedOnly,state.wlTag,state.endsStrong,state.noBadEnds,state.q,state.topN,state.gemsMode,state.vibe,[...state.genres].sort(),[...state.olang].sort(),[...state.cert].sort(),state.freeOnly,state.subsOnly,(state.situation||[]).length,(typeof familyOn === 'function' && familyOn()),(typeof hiddenTitles !== 'undefined' ? hiddenTitles.size : 0),(typeof SH !== 'undefined' && SH ? 1 : 0)]);
  if(state._boost && state._boost.size){
    const b = state._boost;
    out.sort(function(x, y){
      const bx = b.has(x.t) ? 1 : 0, by = b.has(y.t) ? 1 : 0;
      return by - bx;
    });
  }
  if(typeof paintTodayPick === 'function'){ try{ paintTodayPick(); }catch(e){} }
  if(typeof renderRecent === 'function'){ try{ renderRecent(); }catch(e){} }
  if(typeof renderForYou === 'function'){ try{ renderForYou(); }catch(e){} }
  if(key!==lastKey){ lastKey=key; shownLimit=PAGE; }
  if(window._crisis){ out.length = 0; }
  const gr0=document.getElementById('grid'); if(gr0) gr0.removeAttribute('data-loading');
  const shown = out.slice(0, state.topN ? Math.min(state.topN, out.length) : shownLimit);
  if(!out.length && DATA.length > 0 && !state.q && !activeFilters().length && !state._fellBack){
    const steps = { thisweek: 'lastweek', lastweek: 'latest', latest: 'year' };
    const next = steps[state.rel];
    if(next){
      state._fellBack = true;
      state.rel = next;
      try{ setPillRow('relRow','rel',next); }catch(e){}
      render();
      return;
    }
  }
  state._fellBack = false;
  syncUrl();
  updateSavedBtn();
  updateFilterCount();

  if(!out.length){
    const act=activeFilters();
    // esc-safe: every item in act is passed through esc() before wrapping in static <strong>
    const whyHtml = act.length
      ? 'Active filters: <strong>'+act.map(esc).join(' · ')+'</strong>. Inhe hata ke dekhiye — search saare titles par chalta hai, sirf active category par nahi.'
      : 'Is search ke liye kuch nahi mila. Spelling check kijiye ya doosra naam try kijiye.';
    const guess = state.q ? closestTitle(state.q) : '';
    if(!DATA || !DATA.length){
      grid.setAttribute('data-loading','1');
      grid.innerHTML='';
      const rc0=document.getElementById('resCount'); if(rc0) rc0.textContent='';
      return;
    }
    if(!state._widened && state.rel && state.rel !== 'all'){
      const relaxed = DATA.filter(function(d){ return d.src !== 'youtube'; }).length;
      if(relaxed){
        state._widened = true;
        state.rel = 'all';
        try{ render(); }catch(e){}
        setTimeout(function(){ state._widened = false; }, 4000);
        return;
      }
    }
    if(state.q && state.q.length >= 4){
      const near = fuzzyTitles(state.q, 6);
      if(near.length){
        grid.innerHTML = '<div class="empty"><b>Shayad ye chahiye tha?</b>'
          + '<div class="fuzzrow">' + near.map(function(d){
              return '<button class="fuzzpill" data-fuzz="' + esc(d.t) + '">'
                + esc(dispTitle(d.t)) + (d.y ? ' <i>' + esc(String(d.y)) + '</i>' : '') + '</button>';
            }).join('') + '</div></div>';
        grid.querySelectorAll('[data-fuzz]').forEach(function(b){
          b.onclick = function(){
            const t = b.getAttribute('data-fuzz');
            const d = DATA.find(function(x){ return x.t === t; });
            if(d){ const q = document.getElementById('q'); if(q) q.value = d.t;
                   state.q = ixNorm(d.t); try{ render(); }catch(e){} }
          };
        });
        return;
      }
    }

    // esc-safe: whyHtml escapes every interpolated filter token above
    grid.innerHTML='<div class="empty"><b>Kuch nahi mila</b>'+whyHtml
      + (guess && guess.toLowerCase() !== state.q ? '<br>Shayad aap <b>'+esc(guess)+'</b> chahte the? <button class="hbtn" id="didYouMeanBtn">'+esc(guess)+'</button>' : '')
      + (act.length ? '<br><button class="hbtn" id="clearAllBtn">Saare filters clear karein</button>' : '')+'</div>';
    const ca=document.getElementById('clearAllBtn'); if(ca) ca.onclick=clearAllFilters;
    const dy=document.getElementById('didYouMeanBtn');
    if(dy) dy.onclick=()=>{ const q=document.getElementById('q'); q.value=guess; state.q=guess.toLowerCase(); render(); };
    return;
  }

  const SIG = shown.length + '|' + shown.slice(0, 40).map(d => d.t).join(',') + '|' + state.rel
            + '|' + state.sort + '|' + state.q + '|' + state.wlTag + '|' + (state.endsStrong ? 1 : 0)
            + '|' + (state.noBadEnds ? 1 : 0) + '|' + (typeof SH !== 'undefined' && SH ? 1 : 0)
            + '|' + (typeof familyOn === 'function' && familyOn());
  if(SIG === RENDER_SIG && !forcePaint) return;
  RENDER_SIG = SIG;

  grid.innerHTML = shown.map((d,i)=>{
    const catKey = (d.cat && CATS[d.cat]) ? d.cat : (catOfLang(langOf(d)) || d.cat);
    const c = CATS[catKey] || {label:d.cat||'Other', color:'#6b6255'};
    const isUp = d.status==='upcoming';
    const isYT = d.src==='youtube';
    const grad='linear-gradient(150deg,'+esc(c.color)+' 0%, color-mix(in srgb,'+esc(c.color)+' 45%, #120c07) 100%)';
    const audio = (d.a||[]).map(x=>'<span class="tag audio">'+esc(x)+'</span>').join('');
    const moods = (d.m||[]).slice(0,3).map(x=>'<span class="tag mood">'+esc(x)+'</span>').join('');
    const pUrl = safeUrl(d.poster);
    const trId = typeof d.tr === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(d.tr) ? d.tr : '';
    const trUrl = safeUrl(d.trailer);
    const mRating = d.irt ? ('IMDb ' + String(d.irt)) : (d.rtg ? ('\u2605 ' + String(d.rtg)) : '');
    const mGenre = gList(d).slice(0, 1).join('');
    return '<article class="card" data-title="'+esc(d.t)+'" style="animation-delay:'+(Math.min(i,12)*35)+'ms">'
      + '<div class="poster" style="background:'+grad+'">'
        + '<div class="mposter" aria-hidden="true">'
          + '<span class="mp-bar"></span>'
          + (mGenre ? '<span class="mp-g">'+esc(mGenre)+'</span>' : '')
          + '<span class="mp-t">'+esc(dispTitle(d.t))+'</span>'
          + '<span class="mp-m">'+esc([d.y ? String(d.y) : '', mRating].filter(Boolean).join(' · '))+'</span>'
        + '</div>'
        + (pUrl ? '<img class="poster-img" src="'+esc(pUrl)+'" alt="' + esc(dispTitle(d.t)) + ' poster" loading="lazy" onerror="this.remove()">' : '')
        + '<span class="type-badge">'+esc(d.type)+'</span>'
        + (d.awards && d.awards.length
            ? '<span class="award-badge" title="' + esc(d.awards.slice(0, 3).join(' · ')) + '">🏆</span>'
            : '')
        + '<span class="lang-badge">'+esc(c.label.split(' · ')[0])+'</span>'
        + (isYT ? '<span class="yt-badge">YouTube</span>' : (isUp ? '<span class="upcoming-badge">Upcoming</span>' : (Number(d.y) < 2000 ? '<span class="classic-badge">Classic</span>' : '')))
        + '<button class="save-btn'+(watchlist.has(d.t)?' on':'')+'" data-title="'+esc(d.t)+'" aria-label="Save to watchlist">'+(watchlist.has(d.t)?'♥':'♡')+'</button>'
      + '</div>'
      + '<div class="cardbody">'
        + '<h4>'+esc(dispTitle(d.t))+'</h4>'
        + (d.estVerdict ? '<div class="why est">~ ' + esc(d.estVerdict) + ' (andaza)</div>' : '')
        + whyLine(d)
        + (typeof healthBadgeHtml === 'function' ? healthBadgeHtml(d) : '')
        + '<div class="meta">'+esc((d.date && !isYT) ? fmtDate(d.date) : String(d.y||''))+(lengthLabel(d)?' · '+esc(lengthLabel(d)):'')+(d.irt?' · IMDb '+esc(d.irt):(d.rtg?' · \u2605'+esc(d.rtg):''))+(d.cert?' · '+esc(d.cert):'')+' · '+(isYT && d.channel ? esc(d.channel)+' · ' : '')+esc(gList(d).join(', '))+'</div>'
        + (d.ov? '<div class="sum">'+esc(d.ov)+'</div>':'')
        + '<div class="tags">'+moods+'</div>'
        + '<div class="tags">'+audio+'</div>'
        + (trUrl
            ? '<a class="watch yt" href="'+esc(trUrl)+'" target="_blank" rel="noopener">Watch on YouTube</a>'
            : (isUp
              ? '<div class="watch soon">Releasing '+esc(d.date?fmtDate(d.date):'soon')+'</div>'
              : ((d.o && d.o.length)
                ? '<div class="watch avail">Available on '+ottLinks(d.o, d.t, d)+'</div>'
                : (trId ? '<div class="watch none"><a class="ottl" target="_blank" rel="noopener" data-trplay="'+esc(trId)+'" data-trtitle="'+esc(dispTitle(d.t))+'" href="https://www.youtube.com/watch?v='+esc(trId)+'">\u25B6 Trailer</a></div>' : ''))))
        + '<div class="cardacts">'
          + (trId? '<a class="mini yt" target="_blank" rel="noopener" data-trplay="'+esc(trId)+'" data-trtitle="'+esc(dispTitle(d.t))+'" href="https://www.youtube.com/watch?v='+esc(trId)+'">\u25b6 Trailer</a>' : '')
          + '<button class="mini'+(watched.has(d.t)?' on':'')+'" data-seen="'+esc(d.t)+'">'+(watched.has(d.t)?'\u2713 Seen':'Mark seen')+'</button>'
          + '<button class="mini" data-more="'+esc(d.t)+'">More like this</button>'
        + '</div>'
      + '</div>'
    + '</article>';
  }).join('') + (out.length > shownLimit
      ? '<div class="more-wrap"><button class="hbtn" id="moreBtn">Load more ('+(out.length-shownLimit)+' more)</button></div>'
      : '');
}

/* ---- "Because you liked X" personalized home rail (local only, zero login) ---- */
function renderForYou(){
  const host = document.getElementById('forYouBox');
  if(!host) return;
  const narrowed = !!(state.q || state.cat.size || state.moods.size || state.type.size || state.genres.size ||
    state.olang.size || state.ott.size || state.savedOnly || state.wlTag || state.endsStrong || state.noBadEnds);
  if(narrowed || typeof DATA === 'undefined' || !DATA.length){ host.innerHTML = ''; return; }
  const seedTitle = (typeof RATINGS !== 'undefined' && RATINGS
    ? Object.keys(RATINGS).filter(k => Number(RATINGS[k]) >= 4).sort((a, b) => Number(RATINGS[b]) - Number(RATINGS[a]))[0]
    : '') || (typeof watched !== 'undefined' && watched.size ? [...watched][watched.size - 1] : '');
  if(!seedTitle){ host.innerHTML = ''; return; }
  const seed = DATA.find(x => x.t === seedTitle);
  if(!seed){ host.innerHTML = ''; return; }
  const sg = new Set(gList(seed).map(x => String(x).toLowerCase()));
  const sm = new Set((typeof moodsOf === 'function' ? moodsOf(seed) : (seed.m || [])).map(x => String(x).toLowerCase()));
  const sl = typeof langOf === 'function' ? langOf(seed) : '';
  const picks = [];
  const seen = new Set([seed.t.toLowerCase()]);
  for(const d of DATA){
    if(!d || !d.t) continue;
    const k = d.t.toLowerCase();
    if(seen.has(k) || watched.has(d.t) || (typeof hiddenTitles !== 'undefined' && hiddenTitles.has(d.t))) continue;
    if(d.status === 'upcoming') continue;
    let sc = 0;
    gList(d).forEach(g => { if(sg.has(String(g).toLowerCase())) sc += 2; });
    (d.m || []).forEach(m => { if(sm.has(String(m).toLowerCase())) sc += 2; });
    if(sl && typeof langOf === 'function' && langOf(d) === sl) sc += 1.5;
    if(sc < 3) continue;
    sc += Math.min(2, Number(d.irt || d.rtg || 0) / 5);
    picks.push({ d, sc });
    seen.add(k);
  }
  picks.sort((a, b) => b.sc - a.sc);
  const top = picks.slice(0, 6).map(x => x.d);
  if(top.length < 3){ host.innerHTML = ''; return; }
  host.innerHTML = '<div class="fybar">'
    + '<div class="fyhead">Because you liked <b>'+esc(dispTitle(seed.t))+'</b></div>'
    + '<div class="fyrow">'
    + top.map(d => {
        const pu = safeUrl(d.poster);
        const rt = d.irt || d.rtg || '';
        const ck = (d.cat && CATS[d.cat]) ? d.cat : (catOfLang(langOf(d)) || d.cat);
        const cc = (CATS[ck] && CATS[ck].color) || '#6b6255';
        const grad = 'linear-gradient(155deg,' + esc(cc) + ' 0%, color-mix(in srgb,' + esc(cc) + ' 42%, #120c07) 100%)';
        const gn = gList(d).slice(0, 1).join('');
        return '<button class="fycard" type="button" data-rcopen="'+esc(d.t)+'">'
          + '<span class="fyimg" style="background:'+grad+'"><span class="fyposter" aria-hidden="true">'
          + (gn ? '<i class="fyp-g">'+esc(gn)+'</i>' : '')
          + '<b class="fyp-t">'+esc(dispTitle(d.t))+'</b></span>'
          + (pu ? '<img src="'+esc(pu)+'" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : '')
          + '</span>'
          + '<span class="fyt">'+esc(dispTitle(d.t))+'</span>'
          + '<span class="fym">'+esc([d.y ? String(d.y) : '', rt ? ('★ ' + rt) : ''].filter(Boolean).join(' · '))+'</span>'
          + '</button>';
      }).join('')
    + '</div></div>';
}

