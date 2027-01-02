/* FilmiSet — 20-state.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
const DEMO = [
  // --- Gujarati Movies ---
  {t:'Chhello Divas',y:2015,cat:'gujarati-movie',type:'Movie',g:['Comedy','Drama'],m:['Feel-Good','Comedy','Nostalgic'],a:['Gujarati'],o:['ShemarooMe','JioHotstar'],poster:'posters/chhello-divas-gujarati-film-poster.jpg'},
  {t:'Chaal Jeevi Laiye',y:2019,cat:'gujarati-movie',type:'Movie',g:['Comedy','Drama'],m:['Feel-Good','Emotional','Family'],a:['Gujarati'],o:['ShemarooMe','JioHotstar'],poster:'posters/chaal-jeevi-laiye-poster.jpg'},
  {t:'Hellaro',y:2019,cat:'gujarati-movie',type:'Movie',g:['Drama'],m:['Emotional','Nostalgic'],a:['Gujarati'],o:['JioHotstar','ShemarooMe'],poster:'posters/hellaro-film-poster.jpg'},
  {t:'Fakt Purusho Maate',y:2024,cat:'gujarati-movie',type:'Movie',g:['Comedy','Drama'],m:['Comedy','Feel-Good'],a:['Gujarati'],o:['JOJO','ShemarooMe'],poster:'posters/fakt-purusho-maate-official-poster.jpg'},
  {t:'Vash',y:2023,cat:'gujarati-movie',type:'Movie',g:['Thriller','Horror'],m:['Thriller','Horror'],a:['Gujarati'],o:['ShemarooMe'],poster:'posters/vash-film-poster.jpg'},
  {t:'Love Ni Bhavai',y:2017,cat:'gujarati-movie',type:'Movie',g:['Romance','Comedy'],m:['Romantic','Feel-Good'],a:['Gujarati'],o:['ShemarooMe'],poster:'posters/love-ni-bhavai-poster.jpg'},
  {t:'Kamthaan',y:2024,cat:'gujarati-movie',type:'Movie',g:['Comedy','Crime'],m:['Comedy','Thriller'],a:['Gujarati'],o:['ShemarooMe'],poster:'posters/kamthaan-poster.jpg'},

  // --- Gujarati Natak ---
  {t:'Bluffmaster Gujjubhai',y:2025,cat:'gujarati-natak',type:'Natak',g:['Comedy'],m:['Comedy','Feel-Good'],a:['Gujarati'],o:['ShemarooMe','JOJO']},
  {t:'Vaat Vaat Ma',y:2024,cat:'gujarati-natak',type:'Natak',g:['Comedy'],m:['Comedy'],a:['Gujarati'],o:['ShemarooMe']},
  {t:'Sada Che Ni Bus',y:2024,cat:'gujarati-natak',type:'Natak',g:['Drama'],m:['Emotional','Family'],a:['Gujarati'],o:['ShemarooMe']},
  {t:'Naadi Dosh',y:2022,cat:'gujarati-natak',type:'Natak',g:['Comedy'],m:['Comedy','Family'],a:['Gujarati'],o:['ShemarooMe'],poster:'posters/naadi-dosh.jpg'},
  {t:'Ok Boss',y:2024,cat:'gujarati-natak',type:'Natak',g:['Comedy'],m:['Comedy','Feel-Good'],a:['Gujarati'],o:['ShemarooMe','JOJO']},
  {t:'Mummy Ni Dhamaal, Pappa Ni Kamaa',y:2026,cat:'gujarati-natak',type:'Natak',g:['Comedy'],m:['Family','Comedy'],a:['Gujarati'],o:['ShemarooMe']},
  {t:'Tuition',y:2023,cat:'gujarati-natak',type:'Natak',g:['Drama'],m:['Emotional'],a:['Gujarati'],o:['ShemarooMe']},

  // --- Hindi ---
  {t:'3 Idiots',y:2009,cat:'hindi',type:'Movie',g:['Comedy','Drama'],m:['Feel-Good','Comedy','Nostalgic'],a:['Hindi'],o:['Prime Video','Netflix'],poster:'posters/3-idiots-poster.jpg'},
  {t:'Dangal',y:2016,cat:'hindi',type:'Movie',g:['Drama','Sport'],m:['Emotional','Family'],a:['Hindi'],o:['JioHotstar','Netflix'],poster:'posters/dangal-poster.jpg'},
  {t:'Andhadhun',y:2018,cat:'hindi',type:'Movie',g:['Thriller','Mystery','Comedy'],m:['Thriller','Mystery'],a:['Hindi'],o:['Prime Video','JioHotstar'],poster:'posters/andhadhun-poster.jpg'},
  {t:'Gully Boy',y:2019,cat:'hindi',type:'Movie',g:['Drama','Music'],m:['Emotional'],a:['Hindi'],o:['Prime Video','JioHotstar'],poster:'posters/gully-boy-poster.jpg'},
  {t:'Zindagi Na Milegi Dobara',y:2011,cat:'hindi',type:'Movie',g:['Drama','Comedy'],m:['Feel-Good','Nostalgic'],a:['Hindi'],o:['Prime Video','JioHotstar'],poster:'posters/zindagi-na-milegi-dobara.jpg'},
  {t:'Queen',y:2014,cat:'hindi',type:'Movie',g:['Comedy','Drama'],m:['Feel-Good','Emotional'],a:['Hindi'],o:['Netflix','JioHotstar'],poster:'posters/queenmovieposter7thmarch.jpg'},
  {t:'Tumbbad',y:2018,cat:'hindi',type:'Movie',g:['Horror','Mystery'],m:['Horror','Mystery'],a:['Hindi'],o:['Prime Video','JioHotstar'],poster:'posters/tumbbad-poster.jpg'},
  {t:'Drishyam',y:2015,cat:'hindi',type:'Movie',g:['Thriller','Mystery'],m:['Thriller','Mystery'],a:['Hindi'],o:['JioHotstar'],poster:'posters/drishyammovie.jpg'},

  // --- South · Hindi Dubbed ---
  {t:'KGF: Chapter 1',y:2018,cat:'south-dubbed',type:'Movie',g:['Action','Drama'],m:['Action'],a:['Hindi (dub)','Kannada'],o:['Prime Video','JioHotstar'],poster:'posters/k-g-f-chapter-1-poster.jpg'},
  {t:'Baahubali: The Beginning',y:2015,cat:'south-dubbed',type:'Movie',g:['Action','Fantasy'],m:['Action','Emotional'],a:['Hindi (dub)','Telugu'],o:['JioHotstar','Prime Video'],poster:'posters/baahubali-the-beginning-poster.jpg'},
  {t:'RRR',y:2022,cat:'south-dubbed',type:'Movie',g:['Action','Drama'],m:['Action','Emotional'],a:['Hindi (dub)','Telugu'],o:['Netflix','JioHotstar'],poster:'posters/rrr-poster.jpg'},
  {t:'Jailer',y:2023,cat:'south-dubbed',type:'Movie',g:['Action','Thriller'],m:['Action'],a:['Hindi (dub)','Tamil'],o:['Prime Video'],poster:'posters/jailer-2023-tamil-film-poster.jpg'},
  {t:'Vikram',y:2022,cat:'south-dubbed',type:'Movie',g:['Action','Thriller'],m:['Action','Thriller'],a:['Hindi (dub)','Tamil'],o:['JioHotstar'],poster:'posters/vikram-2022-poster.jpg'},
  {t:'Kantara',y:2022,cat:'south-dubbed',type:'Movie',g:['Action','Drama'],m:['Action','Nostalgic'],a:['Hindi (dub)','Kannada'],o:['Netflix'],poster:'posters/kantara-poster.jpg'},
  {t:'Ponniyin Selvan: Part 1',y:2022,cat:'south-dubbed',type:'Movie',g:['Action','Drama'],m:['Action','Emotional'],a:['Hindi (dub)','Tamil'],o:['Prime Video']},
  {t:'Lokah Chapter 1: Chandra',y:2025,cat:'south-dubbed',type:'Movie',g:['Fantasy','Thriller'],m:['Thriller','Action'],a:['Hindi (dub)','Malayalam'],o:['JioHotstar'],poster:'posters/lokah-chapter-1-chandra-poster.jpg'},
  {t:'Thudarum',y:2025,cat:'south-dubbed',type:'Movie',g:['Thriller','Drama'],m:['Thriller','Emotional'],a:['Hindi (dub)','Malayalam'],o:['JioHotstar'],poster:'posters/thudarum-film.jpg'},
  {t:'Mirai',y:2025,cat:'south-dubbed',type:'Movie',g:['Action','Fantasy'],m:['Action'],a:['Hindi (dub)','Telugu'],o:['JioHotstar'],poster:'posters/mirai-2025-film-poster.jpg'},

  // --- English · Hindi Dubbed ---
  {t:'Inception',y:2010,cat:'english-dubbed',type:'Movie',g:['Thriller','Sci-Fi'],m:['Thriller','Mystery'],a:['Hindi (dub)','English'],o:['JioHotstar','Prime Video'],poster:'posters/inception-2010-theatrical-poster.jpg'},
  {t:'Interstellar',y:2014,cat:'english-dubbed',type:'Movie',g:['Sci-Fi','Drama'],m:['Emotional','Mystery'],a:['Hindi (dub)','English'],o:['JioHotstar','Prime Video'],poster:'posters/interstellar-film-poster.jpg'},
  {t:'The Dark Knight',y:2008,cat:'english-dubbed',type:'Movie',g:['Action','Thriller'],m:['Action','Thriller'],a:['Hindi (dub)','English'],o:['JioHotstar'],poster:'posters/the-dark-knight-2008-film.jpg'},
  {t:'Avengers: Endgame',y:2019,cat:'english-dubbed',type:'Movie',g:['Action','Fantasy'],m:['Action'],a:['Hindi (dub)','English'],o:['JioHotstar'],poster:'posters/avengers-endgame-poster.jpg'},
  {t:'Spider-Man: No Way Home',y:2021,cat:'english-dubbed',type:'Movie',g:['Action','Adventure'],m:['Action','Feel-Good'],a:['Hindi (dub)','English'],o:['JioHotstar'],poster:'posters/spider-man-no-way-home-poster.jpg'},
  {t:'John Wick',y:2014,cat:'english-dubbed',type:'Movie',g:['Action','Thriller'],m:['Action'],a:['Hindi (dub)','English'],o:['Prime Video'],poster:'posters/john-wick-teaserposter.jpg'},

  // --- Korean · Hindi Dubbed ---
  {t:'Itaewon Class',y:2020,cat:'korean-dubbed',type:'Series',g:['Drama','Romance'],m:['Emotional'],a:['Hindi (dub)','Korean'],o:['MX Player','Netflix'],poster:'posters/itaewon-class.jpg'},
  {t:'Goblin',y:2016,cat:'korean-dubbed',type:'Series',g:['Fantasy','Romance'],m:['Romantic','Emotional'],a:['Hindi (dub)','Korean'],o:['MX Player']},
  {t:'Crash Landing on You',y:2019,cat:'korean-dubbed',type:'Series',g:['Romance','Comedy'],m:['Romantic','Feel-Good'],a:['Hindi (dub)','Korean'],o:['Netflix'],poster:'posters/crash-landing-on-you-poster.jpg'},
  {t:'Doctor Stranger',y:2014,cat:'korean-dubbed',type:'Series',g:['Thriller','Romance'],m:['Thriller'],a:['Hindi (dub)','Korean'],o:['MX Player'],poster:'posters/doctor-stranger.jpg'},
  {t:'Room No. 9',y:2018,cat:'korean-dubbed',type:'Series',g:['Mystery','Thriller'],m:['Mystery','Thriller'],a:['Hindi (dub)','Korean'],o:['MX Player'],poster:'posters/room-no-9.jpg'},
  {t:'Vincenzo',y:2021,cat:'korean-dubbed',type:'Series',g:['Crime','Comedy'],m:['Thriller','Comedy'],a:['Hindi (dub)','Korean'],o:['Netflix']},
  {t:'Money Heist: Korea',y:2022,cat:'korean-dubbed',type:'Series',g:['Crime','Thriller'],m:['Thriller','Action'],a:['Hindi (dub)','Korean'],o:['Netflix'],poster:'posters/money-heist-korea-joint-economic-area.jpg'},
];

const state = {cat:new Set(), moods:new Set(), type:new Set(), era:'all', occasion:'all', rel:'thisweek', dub:false, src:'all', ott:new Set(), coll:'all', fr:'all', sort:'new', rt:'all', gems:false, endsStrong:false, noBadEnds:false, minRating:0, only:null, topN:0, gemsMode:false, vibe:null, hitflop:'all', fresh:'all', genres:new Set(), olang:new Set(), cert:new Set(), freeOnly:false, subsOnly:false, situation:null, safe:false, company:'all', hideWatched:true, gq:'', savedOnly:false, wlTag:'', q:''};
const FAMILY_CERTS = ['U','UA','U/A','U/A 7+','U/A 13+','G','PG','PG-13','TV-PG','TV-G','TV-Y7'];
const CUR_YEAR = new Date().getFullYear();
const _now = new Date();
const _ym = (y,m)=> y+'-'+String(m+1).padStart(2,'0');
const CUR_YM = _ym(_now.getFullYear(), _now.getMonth());
const _prevM = new Date(_now.getFullYear(), _now.getMonth()-1, 1);
const PREV_YM = _ym(_prevM.getFullYear(), _prevM.getMonth());
const REL_LABEL = {thisweek:'This week', lastweek:'Last week', lastmonth:'Last month',
                   latest:'Last 2 months', month:'This month', year:'This year', upcoming:'Upcoming'};
const PAGE = 60;                 // render this many cards at a time (fast on mobile)
let shownLimit = PAGE, lastKey = '';

/* ---- reading the browser's memory without trusting it ----
   These two lines parsed storage at module load with no guard. Corrupted storage, a strict privacy mode,
   or an in-app WebView that throws on access took the whole page down before it drew anything — a blank
   screen with no way to recover except clearing site data the person does not know exists.
   A saved list is worth less than a working page, so a bad read starts empty. */
function readList(key){
  try{
    const raw = localStorage.getItem(key);
    if(!raw) return [];
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter(function(x){ return typeof x === 'string'; }) : [];
  }catch(e){ return []; }
}
function writeList(key, arr){
  try{ localStorage.setItem(key, JSON.stringify(arr)); return true; }catch(e){ return false; }
}

const watchlist = new Set(readList('filmiset_watchlist'));
function persistWatchlist(){ writeList('filmiset_watchlist', [...watchlist]); }
/* titles marked as already seen */
const watched = new Set(readList('filmiset_watched'));
function persistWatched(){ writeList('filmiset_watched', [...watched]); }

/* restore filters from the URL so a shared link reopens the same view */
(function readUrl(){
  const p=new URLSearchParams(location.search);
  if(p.get('cat')) p.get('cat').split(',').filter(Boolean).forEach(v=>state.cat.add(v));
  if(p.get('type')) p.get('type').split(',').filter(Boolean).forEach(v=>state.type.add(v));
  if(p.get('era')) state.era=p.get('era');
  if(p.get('hf')) state.hitflop=p.get('hf');
  if(p.get('fresh')) state.fresh=p.get('fresh');
  if(p.get('lang')) p.get('lang').split(',').filter(Boolean).forEach(v=>state.olang.add(v));
  if(p.get('g')) p.get('g').split(',').filter(Boolean).forEach(v=>state.genres.add(v));
  if(p.get('min')) state.minRating=Number(p.get('min'))||0;
  if(p.get('cert')) p.get('cert').split(',').filter(Boolean).forEach(v=>state.cert.add(v));
  if(p.get('free')==='1') state.freeOnly=true;
  if(p.get('occ')) state.occasion=p.get('occ');
  if(p.get('rel')) state.rel=p.get('rel');
  if(p.get('dub')==='1') state.dub=true;
  if(p.get('src')) state.src=p.get('src');
  if(p.get('ott')) p.get('ott').split(',').filter(Boolean).forEach(v=>state.ott.add(v));
  if(p.get('coll')) state.coll=p.get('coll');
  if(p.get('fr')) state.fr=p.get('fr');
  if(p.get('sort')) state.sort=p.get('sort');
  if(p.get('rt')) state.rt=p.get('rt');
  if(p.get('comp')) state.company=p.get('comp');
  if(p.get('gems')==='1') state.gems=true;
  if(p.get('safe')==='1') state.safe=true;
  if(p.get('hidew')==='0') state.hideWatched=false;
  if(p.get('q')){ state.q=p.get('q').toLowerCase(); document.getElementById('q').value=p.get('q'); }
  if(p.get('moods')) p.get('moods').split('|').filter(Boolean).forEach(m=>state.moods.add(m));
  if(p.get('saved')==='1') state.savedOnly=true;
  // a shared link that pins a category/OTT should show the whole set, not just this month
  if(!p.get('rel') && (state.cat.size || state.ott.size || (state.coll!=='all') || (state.fr!=='all'))) state.rel='all';
})();

/* ---- build filter UI ---- */
const catRow = document.getElementById('catRow');
const allPill = document.createElement('button');
allPill.className='pill'+(state.cat.size?'':' on'); allPill.dataset.cat='all'; allPill.textContent='All titles';
catRow.appendChild(allPill);
Object.entries(CATS).forEach(([k,v])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.cat.has(k)?' on':''); b.dataset.cat=k;
  b.innerHTML='<span class="dot" style="background:'+esc(v.color||'#6b6255')+'"></span>'+esc(v.label);
  catRow.appendChild(b);
});
catRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  const k=b.dataset.cat;
  if(k==='all') state.cat.clear();
  else if(state.cat.has(k)) state.cat.delete(k);
  else state.cat.add(k);
  syncRow('catRow','cat',state.cat);
  if(state.cat.size && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
  render();
});

/* OTT platform filter */
const OTTS = ['Netflix','Prime Video','JioHotstar','ZEE5','SonyLIV','HBO Max','Apple TV+','Crunchyroll',
              'MX Player','YouTube','Aha','Sun NXT','ShemarooMe','JOJO'];
const JW_SLUG = {'Netflix':'netflix','Prime Video':'amazon-prime-video','JioHotstar':'hotstar','ZEE5':'zee5',
  'SonyLIV':'sonyliv','HBO Max':'hbo-max','Apple TV+':'apple-tv-plus','Crunchyroll':'crunchyroll',
  'MX Player':'mx-player','YouTube':'youtube','Aha':'aha','Sun NXT':'sun-nxt','ShemarooMe':'shemaroome','JOJO':'jojo'};
const ottRow=document.getElementById('ottRow');
[['all','All OTT']].concat(OTTS.map(o=>[o,o])).forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+((k==='all' ? !state.ott.size : state.ott.has(k))?' on':''); b.dataset.ott=k; b.textContent=label;
  ottRow.appendChild(b);
});
ottRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  const k=b.dataset.ott;
  if(k==='all') state.ott.clear();
  else if(state.ott.has(k)) state.ott.delete(k);
  else state.ott.add(k);
  syncRow('ottRow','ott',state.ott);
  if(state.ott.size && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
  render();
});

/* Collections (genre-based) + Sort */
const COLLECTIONS = [
  {k:'heist',    label:'Heist',              g:['heist','robbery','caper','burglar','larceny','getaway']},
  {k:'suspense', label:'Suspense & Mystery', g:['suspense','mystery']},
  {k:'thriller', label:'Thriller',           g:['thriller']},
  {k:'crime',    label:'Crime',              g:['crime']},
  {k:'horror',   label:'Horror',             g:['horror']},
  {k:'teen',     label:'Teen',               g:['teen','coming-of-age','coming of age','high school','young adult']},
  {k:'romance',  label:'Romance',            g:['romance','romantic']},
  {k:'scifi',    label:'Sci-Fi',             g:['science fiction','sci-fi','sci fi']},
  {k:'action',   label:'Action',             g:['action']},
  {k:'comedy',   label:'Comedy',             g:['comedy']},
  {k:'adult',    label:'18+ (Adult)',        g:['erotic','adult','pornographic']},
  {k:'popular',  label:'Most Popular',       g:null},
];
const collRow=document.getElementById('collRow');
[['all','All collections']].concat(COLLECTIONS.map(c=>[c.k,c.label])).forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.coll===k?' on':''); b.dataset.coll=k; b.textContent=label;
  collRow.appendChild(b);
});
collRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  collRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.coll=b.dataset.coll;
  if(state.coll!=='all'){
    if(state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
    state.sort='pop'; setPillRow('sortRow','sort','pop');
  }
  render();
});

const sortRow=document.getElementById('sortRow');
[['new','Newest'],['pop','Most popular'],['rating','Highest rated'],['finale','Best finale'],['binge','Quick binge'],['votes','Most voted'],['oldest','Oldest first']].forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.sort===k?' on':''); b.dataset.sort=k; b.textContent=label;
  sortRow.appendChild(b);
});
sortRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  sortRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.sort=b.dataset.sort; render();
});

/* Franchises — always shown in release order (= story sequence) */
const FRANCHISES = [
  ['Marvel Cinematic Universe','Marvel (MCU)'], ['DC Extended Universe','DC'],
  ['James Bond','James Bond'], ['Fast & Furious','Fast & Furious'],
  ['Harry Potter','Harry Potter'], ['Star Wars','Star Wars'],
  ['Mission: Impossible','Mission: Impossible'], ['Jurassic Park','Jurassic Park'],
  ['Transformers','Transformers'], ['Pirates of the Caribbean','Pirates'],
  ['The Hunger Games','Hunger Games'], ['The Twilight Saga','Twilight'],
  ['Fifty Shades','Fifty Shades'], ['The Lord of the Rings','Lord of the Rings'],
];
/* Optional enrichment produced by the daily Action:
   data/watch_providers.json — the Indian platforms a title really streams on (+ a JustWatch link)
   data/tvmaze.json          — seasons, episode count and network for every series */
let WATCH_PROVIDERS = {}, TVMAZE = {};
/* same key normalisation as fetch_watch_providers.py / fetch_tvmaze.py: lowercase, & → and,
   punctuation to spaces, then drop articles. Without the article step "The Dark Knight" looked
   up "the dark knight" while the JSON stored "dark knight", so half the platforms never matched. */
function extKey(t){
  return String(t || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
function applyExternalData(){
  DATA.forEach(d => {
    const k = extKey(d.t);
    const wp = WATCH_PROVIDERS[k];
    if(wp){
      // TMDB is the authority on where something streams; the curated lists were hand-written
      // and had wrong platforms, so TMDB replaces them whenever it knows the title.
      if(wp.p && wp.p.length) d.o = wp.p.slice(0, 4);
      else if((!d.o || !d.o.length) && wp.p && wp.p.length) d.o = wp.p.slice(0, 4);
      if(wp.jw) d.jw = wp.jw;
      d.ottSrc = 'tmdb';
    }
    const tv = TVMAZE[k];
    if(tv && (tv.seasons || tv.eps)){
      d.tv = (tv.seasons ? tv.seasons + (tv.seasons > 1 ? ' seasons' : ' season') : '')
           + (tv.eps ? (tv.seasons ? ' · ' : '') + tv.eps + ' episodes' : '');
      if(tv.net && (!d.o || !d.o.length)) d.o = [tv.net];
    }
  });
}
fetch('data/watch_providers.json').then(r => r.ok ? r.json() : null)
  .then(m => { if(m){ WATCH_PROVIDERS = m; applyExternalData(); render(); } }).catch(()=>{});
fetch('data/tvmaze.json').then(r => r.ok ? r.json() : null)
  .then(m => { if(m){ TVMAZE = m; applyExternalData(); render(); } }).catch(()=>{});
/* cast / director / overview for the IMDb rows, produced by the daily Action and stored in the
   repo, so the site never asks TMDB for anything */
function gunzipJson(url){
  return fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(buf => {
    if(!buf || typeof DecompressionStream === 'undefined') return null;
    return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }).catch(()=>null);
}
/* cast + director for every title, built from IMDb's own bulk files (no API involved) */
gunzipJson('data/imdb_cast.json.gz').then(m => {
  if(!m) return;
  let n = 0;
  DATA.forEach(d => {
    const k = d.imdb || d.id || d.iid;
    const x = k ? m[k] : null;
    if(!x) return;
    if(x.d && !d.dir) d.dir = x.d;
    if(x.c && x.c.length && (!d.cast || !d.cast.length)) d.cast = x.c;
    n++;
  });
  if(n) render();
});
fetch('data/imdb_details.json.gz').then(r => r.ok ? r.arrayBuffer() : null)
  .then(buf => {
    if(!buf) return;
    if(typeof DecompressionStream === 'undefined') return;
    const ds = new DecompressionStream('gzip');
    return new Response(new Blob([buf]).stream().pipeThrough(ds)).json();
  })
  .then(m => {
    if(!m) return;
    let n = 0;
    DATA.forEach(d => {
      const k = d.imdb || d.id || d.iid;
      const x = k ? m[k] : null;
      if(!x) return;
      if(x.d && !d.dir) d.dir = x.d;
      if(x.c && x.c.length && (!d.cast || !d.cast.length)) d.cast = x.c;
      if(x.o && !d.ov) d.ov = x.o;
      if(x.r && !d.rt) d.rt = x.r;
      n++;
    });
    if(n) render();
  }).catch(()=>{});

/* In-universe chronological watch order, curated from the MCU/DC compendium. When a franchise
   is selected the grid follows THIS order instead of release date. */
let WATCH_ORDER = {};
function wtKey(t){
  return String(t || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
}
fetch('data/watch_order.json').then(r => r.ok ? r.json() : null).then(m => {
  if(!m) return;
  Object.keys(m).forEach(f => {
    const idx = {};
    (m[f] || []).forEach((t, i) => { const k = wtKey(t); if(!(k in idx)) idx[k] = i; });
    WATCH_ORDER[f] = idx;
  });
  if(state.fr !== 'all') render();
}).catch(() => {});

const frRow=document.getElementById('frRow');
[['all','All franchises']].concat(FRANCHISES).forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.fr===k?' on':''); b.dataset.fr=k; b.textContent=label;
  frRow.appendChild(b);
});
frRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  frRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.fr=b.dataset.fr;
  if(state.fr!=='all' && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
  render();
});

/* Watching with */
const compRow=document.getElementById('compRow');
[['all','Anyone'],['solo','Solo'],['family','Family'],['date','Date night'],['friends','Friends'],['kids','With kids']].forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.company===k?' on':''); b.dataset.comp=k; b.textContent=label;
  compRow.appendChild(b);
});
compRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  compRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.company=b.dataset.comp;
  if(state.company!=='all' && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
  render();
});

/* How much time do I have */
const rtRow=document.getElementById('rtRow');
[['all','Any length'],['u90','Under 1½ hr'],['u120','Under 2 hrs'],['p120','2 hrs +']].forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.rt===k?' on':''); b.dataset.rt=k; b.textContent=label;
  rtRow.appendChild(b);
});
rtRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  rtRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.rt=b.dataset.rt;
  if(state.rt!=='all' && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
  render();
});

/* Quality toggles */
const qualRow=document.getElementById('qualRow');
[['gems','Hidden gems'],['safe','Family-safe'],['endsStrong','Ends strong'],['noBadEnds','No bad endings']].forEach(([k,label])=>{
  const on=!!state[k];
  const b=document.createElement('button');
  b.className='pill'+(on?' on':''); b.dataset.qual=k; b.textContent=label;
  qualRow.appendChild(b);
});
qualRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  const k=b.dataset.qual;
  if(!(k in state)) return;
  state[k]=!state[k];
  b.classList.toggle('on', state[k]);
  if(k==='endsStrong' && state.endsStrong){ state.noBadEnds=false; const nb=qualRow.querySelector('[data-qual="noBadEnds"]'); if(nb) nb.classList.remove('on'); }
  if(k==='noBadEnds' && state.noBadEnds){ state.endsStrong=false; const es=qualRow.querySelector('[data-qual="endsStrong"]'); if(es) es.classList.remove('on'); }
  if((state.gems||state.safe||state.endsStrong||state.noBadEnds) && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
  if((k==='endsStrong'||k==='noBadEnds') && typeof loadSeriesHealth === 'function'){ loadSeriesHealth().then(()=>{ RENDER_SIG=''; render(); }).catch(()=>{}); }
  render();
});

/* Library */
const libRow=document.getElementById('libRow');
(function(){
  const b=document.createElement('button');
  b.className='pill'+(state.hideWatched?' on':''); b.textContent='Hide watched';
  libRow.appendChild(b);
  b.addEventListener('click',()=>{ state.hideWatched=!state.hideWatched; b.classList.toggle('on', state.hideWatched); render(); });
})();

const moodRow=document.getElementById('moodRow');
MOODS.forEach(m=>{
  const b=document.createElement('button');
  b.className='pill'+(state.moods.has(m)?' on':''); b.dataset.mood=m; b.textContent=m;
  moodRow.appendChild(b);
});
moodRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  b.classList.toggle('on');
  b.classList.contains('on')?state.moods.add(b.dataset.mood):state.moods.delete(b.dataset.mood);
  render();
});

const typeRow=document.getElementById('typeRow');
['all','Movie','Natak','Series','Short'].forEach(t=>{
  const b=document.createElement('button');
  b.className='pill'+((t==='all' ? !state.type.size : state.type.has(t))?' on':''); b.dataset.type=t;
  b.textContent = t==='all'?'All types':t+'s';
  typeRow.appendChild(b);
});
typeRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  const k=b.dataset.type;
  if(k==='all') state.type.clear();
  else if(state.type.has(k)) state.type.delete(k);
  else state.type.add(k);
  syncRow('typeRow','type',state.type);
  render();
});


/* ---- feedback ----
   A mailto link rather than a form: no backend, no database, no third party, and it works on every
   device. The subject carries the view the person was looking at, so a report about "no posters in
   1990s Marathi" arrives with enough context to reproduce. */
(function(){
  const b = document.getElementById('feedbackBtn');
  if(!b) return;
  b.addEventListener('click', function(){
    const bits = [];
    if(state.q) bits.push('search: ' + state.q);
    if(state.era && state.era !== 'all') bits.push('era: ' + state.era);
    if(state.olang && state.olang.size) bits.push('language: ' + [...state.olang].join(','));
    if(state.ott && state.ott.size) bits.push('ott: ' + [...state.ott].join(','));
    if(state.genres && state.genres.size) bits.push('genre: ' + [...state.genres].join(','));
    if(state.type && state.type.size) bits.push('type: ' + [...state.type].join(','));
    const ctx = bits.length ? ' [' + bits.join(' | ') + ']' : '';
    const body = 'What is wrong or missing?\n\n\n'
      + '---\n'
      + 'View: ' + location.href + '\n'
      + 'Filters: ' + (bits.join(', ') || 'none') + '\n'
      + 'Titles on screen: ' + (DATA ? DATA.length : 0) + '\n'
      + 'Browser: ' + navigator.userAgent;
    const title = encodeURIComponent('Feedback' + ctx);
    const issueBody = encodeURIComponent(body);
    window.open('https://github.com/devrajai/filmiset/issues/new?title=' + title + '&body=' + issueBody, '_blank', 'noopener');
  });
})();


/* the what's-new row */
(function(){
  const row = document.getElementById('freshRow');
  if(!row) return;
  row.addEventListener('click', async function(e){
    const b = e.target.closest('.pill'); if(!b) return;
    row.querySelectorAll('.pill').forEach(function(p){ p.classList.remove('on'); });
    b.classList.add('on');
    state.fresh = b.dataset.fresh;
    if(state.fresh !== 'all'){ await loadFresh(); }
    render();
  });
})();

/* the backdrop closes the panel */
(function(){
  const b = document.getElementById('backdrop');
  if(b) b.addEventListener('click', function(){ if(typeof closeFilters === 'function') closeFilters(); });
})();

const eraRow=document.getElementById('eraRow');
/* Decades as well as the two broad eras. The year is already on every row, so this needs no new
   data — it is one comparison in the filter below. 1950s onwards, because anything earlier is a
   handful of titles. */
const ERAS = [['all','All eras'],['classic','Pre-2000'],['modern','2000+'],
              ['2020s','2020s'],['2010s','2010s'],['2000s','2000s'],['1990s','1990s'],
              ['1980s','1980s'],['1970s','1970s'],['1960s','1960s'],['1950s','1950s']];
ERAS.forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.era===k?' on':''); b.dataset.era=k; b.textContent=label;
  eraRow.appendChild(b);
});
eraRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  eraRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.era=b.dataset.era; render();
});

/* ---- hit, flop, and the middle ----
   Every row already carries a rating and a vote count, so this is arithmetic on data the catalogue
   already has. The vote floor matters: a 9.4 from eleven people is not a hit, it is eleven people.
   Thresholds are deliberately conservative — a "hit" is 7.5 or better from five thousand votes,
   a "flop" is under 5.5 from a thousand, and everything else stays in the middle where most films
   belong. */
/* Named for what it measures. "Hit or flop" reads as box office to anyone in India, but this is a
   rating from IMDb voters — a film can be a flop at the box office and loved by the people who saw
   it, and the old labels said otherwise. Loved and Disliked are what the numbers actually mean. */
const HITFLOP = [
  ['all',    'All'],
  ['hit',    '\u2b06 Loved'],
  ['flop',   '\u2b07 Disliked'],
  ['mid',    'Mixed'],
];
const hfRow = document.getElementById('hfRow');
if(hfRow){
  HITFLOP.forEach(([k,label])=>{
    const b=document.createElement('button');
    b.className='pill'+(state.hitflop===k?' on':''); b.dataset.hf=k; b.textContent=label;
    hfRow.appendChild(b);
  });
  hfRow.addEventListener('click',e=>{
    const b=e.target.closest('.pill'); if(!b)return;
    hfRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
    b.classList.add('on'); state.hitflop=b.dataset.hf; render();
  });
}
function hitFlopOf(d){
  const r = Number(d.irt || d.rtg || 0);
  const v = Number(d.ivot || d.vot || 0);
  if(!r || !v) return 'unknown';
  if(r >= 7.5 && v >= 5000) return 'hit';
  if(r < 5.5 && v >= 1000) return 'flop';
  return 'mid';
}

/* Occasion -> mood/genre mapping. Match if a title has ANY listed mood or genre. */
const OCCASIONS = [
  {k:'diwali',       label:'Diwali',           moods:['Family','Feel-Good','Comedy'],     genres:['Musical','Devotional','Family']},
  {k:'holi',         label:'Holi',             moods:['Comedy','Feel-Good','Romantic'],   genres:[]},
  {k:'weekend',      label:'Weekend',          moods:['Action','Thriller','Comedy'],      genres:[]},
  {k:'familynight',  label:'Family Night',     moods:['Family','Feel-Good'],              genres:['Family','Musical']},
  {k:'independence', label:'Independence Day', moods:['Emotional','Action'],              genres:['Historical','Social']},
  {k:'newyear',      label:'New Year',         moods:['Feel-Good','Comedy','Romantic'],   genres:[]},
  {k:'rainy',        label:'Rainy Day',        moods:['Romantic','Nostalgic','Emotional'],genres:[]},
];
const occRow=document.getElementById('occRow');
[['all','All occasions']].concat(OCCASIONS.map(o=>[o.k,o.label])).forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.occasion===k?' on':''); b.dataset.occ=k; b.textContent=label;
  occRow.appendChild(b);
});
occRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  occRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.occasion=b.dataset.occ; render();
});

const relRow=document.getElementById('relRow');
[['thisweek','This week'],['lastweek','Last week'],['lastmonth','Last month'],['latest','Last 2 months'],['upcoming','Upcoming'],['all','All']].forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.rel===k?' on':''); b.dataset.rel=k; b.textContent=label;
  relRow.appendChild(b);
});
/* the chips are built before the URL is read, so a link like ?rel=all left "This week" painted as the
   active one while the feed was showing everything. Repainting after the URL is parsed keeps the chip and
   the feed telling the same story. */
function paintRelChips(){
  const row = document.getElementById('relRow');
  if(!row) return;
  row.querySelectorAll('.pill').forEach(function(p){
    p.classList.toggle('on', p.dataset.rel === state.rel);
  });
}

relRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  relRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.rel=b.dataset.rel; render();
});

const audRow=document.getElementById('audRow');
[['all','All audio'],['dub','Hindi Dubbed']].forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+((k==='dub')===state.dub?' on':''); b.dataset.aud=k; b.textContent=label;
  audRow.appendChild(b);
});
audRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  audRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.dub=(b.dataset.aud==='dub'); render();
});

const srcRow=document.getElementById('srcRow');
[['all','All sources'],['catalogue','Catalogue'],['wikidata','Wikidata'],['tmdb','TMDB']].forEach(([k,label])=>{
  const b=document.createElement('button');
  b.className='pill'+(state.src===k?' on':''); b.dataset.src=k; b.textContent=label;
  srcRow.appendChild(b);
});
srcRow.addEventListener('click',e=>{
  const b=e.target.closest('.pill'); if(!b)return;
  srcRow.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
  b.classList.add('on'); state.src=b.dataset.src; render();
});

/* mobile filter drawer */
document.addEventListener('click', function(e){
  if(e.target.closest && e.target.closest('.railclose')){ if(typeof closeFilters === 'function') closeFilters(); }
});

function openFilters(){
  document.body.classList.add('filters-open');
  const r = document.querySelector('.rail'); if(r) r.classList.add('open');
  const b = document.getElementById('backdrop'); if(b) b.style.display = 'block';
}
function closeFilters(){
  document.body.classList.remove('filters-open');
  const r = document.querySelector('.rail'); if(r) r.classList.remove('open');
  const b = document.getElementById('backdrop'); if(b) b.style.display = 'none';
}


(function themeToggle(){
  var bind = function(){
    var b = document.getElementById('themeBtn');
    if(!b || b._wired) return;
    b._wired = true;
    var set = function(dark){
      if(dark) document.documentElement.setAttribute('data-theme','dark');
      else document.documentElement.removeAttribute('data-theme');
      try{ localStorage.setItem('filmiset_theme', dark ? 'dark' : 'light'); }catch(e){}
      b.textContent = dark ? '\u2600 Light pink' : '\u{1F319} Dark pink';
    };
    var isDark = function(){ return document.documentElement.getAttribute('data-theme') === 'dark'; };
    // label it for the theme we are actually in, and watch for outside changes
    var sync = function(){ b.textContent = isDark() ? '\u2600 Light pink' : '\u{1F319} Dark pink'; };
    sync();
    new MutationObserver(sync).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
    b.addEventListener('click', function(){ set(!isDark()); });
  };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();

function goHome(){
  try{ closeFilters(); }catch(e){}
  const a=document.getElementById('actorPop'); if(a) a.hidden=true;
  const t=document.getElementById('talkPop'); if(t) t.hidden=true;
  const f=document.getElementById('talkFab'); if(f) f.classList.remove('open');
  const m=document.getElementById('modal'); if(m && !m.hidden && typeof closeModal==='function') closeModal();
  clearAllFilters(); state.rel='all'; render();
  window.scrollTo({top:0, behavior:'smooth'});
}
function goBack(){
  const a=document.getElementById('actorPop'); if(a && !a.hidden){ a.hidden=true; return; }
  const t=document.getElementById('talkPop'); if(t && !t.hidden){ t.hidden=true; const f=document.getElementById('talkFab'); if(f) f.classList.remove('open'); return; }
  const m=document.getElementById('modal'); if(m && !m.hidden){ if(typeof closeModal==='function') closeModal(); return; }
  if(document.body.classList.contains('filters-open')){ closeFilters(); return; }
  try{ history.back(); }catch(e){}
}
document.getElementById('filtersBtn').addEventListener('click',openFilters);
document.getElementById('filtersClose').addEventListener('click',closeFilters);
(function wireNav(){
  var bind=function(id,fn){ var el=document.getElementById(id); if(el) el.addEventListener('click',fn); };
  bind('railBack',function(){ closeFilters(); window.scrollTo({top:0,behavior:'smooth'}); });
  bind('railHome',goHome);
  bind('talkBack',function(){ var t=document.getElementById('talkPop'); if(t) t.hidden=true; var f=document.getElementById('talkFab'); if(f) f.classList.remove('open'); });
  bind('actorBack',function(){ var a=document.getElementById('actorPop'); if(a) a.hidden=true; });
  bind('actorHome',goHome);
})();
const _bdEl = document.getElementById('backdrop');
if(_bdEl) _bdEl.addEventListener('click',closeFilters);

/* ---- recently viewed (local only, max 12) ---- */
const RECENT_KEY = 'filmiset_recent';
var recentTitles = [];
try{
  const rawR = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  if(Array.isArray(rawR)) recentTitles = rawR.filter(x => typeof x === 'string' && x.trim()).slice(0, 12);
}catch(e){}
function persistRecent(){ try{ localStorage.setItem(RECENT_KEY, JSON.stringify(recentTitles)); }catch(e){} }
function recordRecent(title){
  const t = String(title || '').trim();
  if(!t) return;
  recentTitles = [t].concat(recentTitles.filter(x => x !== t)).slice(0, 12);
  persistRecent();
  renderRecent();
}
function clearRecent(){ recentTitles = []; persistRecent(); renderRecent(); }
function renderRecent(){
  const host = document.getElementById('recentBox');
  if(!host) return;
  if(!recentTitles.length || (typeof DATA !== 'undefined' && !DATA.length)){ host.innerHTML = ''; return; }
  const items = recentTitles.slice(0, 10);
  host.innerHTML = '<div class="recentbar">'
    + '<span class="rclabel">Recently viewed</span>'
    + '<div class="recentrow">'
    + items.map(t => '<button class="rcpill" type="button" data-rcopen="' + esc(t) + '">' + esc(typeof dispTitle === 'function' ? dispTitle(t) : t) + '</button>').join('')
    + '</div>'
    + '<button class="rcclr" type="button" data-rcclr="1" title="Clear history" aria-label="Clear recently viewed">×</button>'
    + '</div>';
}
document.addEventListener('click', e => {
  const ro = e.target.closest && e.target.closest('[data-rcopen]');
  if(ro){
    const d = (typeof DATA !== 'undefined' ? DATA : []).find(x => x.t === ro.getAttribute('data-rcopen'));
    if(d && typeof openModal === 'function') openModal(d);
    return;
  }
  if(e.target.closest && e.target.closest('[data-rcclr]')){ clearRecent(); }
});

/* ---- not interested / hide title (local only) ---- */
const HIDDEN_KEY = 'filmiset_hidden';
var hiddenTitles = new Set();
try{
  const rawH = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]');
  if(Array.isArray(rawH)) hiddenTitles = new Set(rawH.filter(x => typeof x === 'string' && x.trim()));
}catch(e){}
function persistHidden(){ try{ localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hiddenTitles])); }catch(e){} }
function updateHiddenBtn(){
  const b = document.getElementById('resetHiddenBtn');
  if(!b) return;
  b.hidden = !hiddenTitles.size;
  b.textContent = 'Show hidden (' + hiddenTitles.size + ')';
}

/* ---- watchlist shelves / tags (local only) ---- */
const WL_TAGS_KEY = 'filmiset_wl_tags';
const WL_TAGS = ['Weekend', 'Family', 'Rewatch', 'Friends'];
var wlTags = {};
try{
  const rawT = JSON.parse(localStorage.getItem(WL_TAGS_KEY) || '{}');
  if(rawT && typeof rawT === 'object' && !Array.isArray(rawT)){
    Object.keys(rawT).slice(0, 2000).forEach(k => {
      if(WL_TAGS.indexOf(rawT[k]) >= 0) wlTags[k] = rawT[k];
    });
  }
}catch(e){}
function persistWlTags(){ try{ localStorage.setItem(WL_TAGS_KEY, JSON.stringify(wlTags)); }catch(e){} }
function getWlTag(t){ return (wlTags && wlTags[t]) || ''; }
function updateWlShelfCounts(){
  const counts = {};
  if(wlTags && typeof wlTags === 'object'){
    Object.keys(wlTags).forEach(t => {
      const tg = wlTags[t];
      if(tg) counts[tg] = (counts[tg] || 0) + 1;
    });
  }
  document.querySelectorAll('#libRow [data-wlshelf]').forEach(btn => {
    const tag = btn.dataset.wlshelf;
    const n = counts[tag] || 0;
    btn.textContent = '🏷 ' + tag + (n ? ' (' + n + ')' : '');
  });
}
function setWlTag(t, tag){
  if(!t) return;
  if(!tag || wlTags[t] === tag) delete wlTags[t];
  else if(WL_TAGS.indexOf(tag) >= 0) wlTags[t] = tag;
  persistWlTags();
  updateWlShelfCounts();
}

/* ---- local JSON backup & restore (zero server) ---- */
function exportBackup(){
  const safeParse = (k, fb) => { try{ const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? fb : v; }catch(e){ return fb; } };
  const payload = {
    app: 'FilmiSet',
    version: 2,
    exported: new Date().toISOString(),
    watchlist: (typeof watchlist !== 'undefined' ? [...watchlist] : safeParse('filmiset_wl', [])),
    wlTags: wlTags,
    watched: (typeof watched !== 'undefined' ? [...watched] : safeParse('filmiset_seen', [])),
    ratings: (typeof RATINGS !== 'undefined' ? RATINGS : safeParse('filmiset_ratings', {})),
    diary: safeParse('filmiset_diary', {}),
    learn: safeParse('filmiset_pari_learn', {}),
    evo: safeParse('filmiset_pari_evo', {}),
    hidden: [...hiddenTitles],
    recent: recentTitles,
    theme: (document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light')
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'filmiset-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function importBackup(){
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if(!f) return;
    if(f.size > 5 * 1024 * 1024){ alert('Backup file bahut badi hai (max 5 MB).'); return; }
    const rd = new FileReader();
    rd.onload = () => {
      try{
        const j = JSON.parse(String(rd.result || '{}'));
        if(!j || typeof j !== 'object' || j.app !== 'FilmiSet') throw new Error('Invalid backup');
        const cleanArr = a => Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.length <= 200).slice(0, 2000) : [];
        let counts = [];
        const wl = cleanArr(j.watchlist);
        if(wl.length && typeof watchlist !== 'undefined'){
          wl.forEach(t => watchlist.add(t));
          try{ persistWatchlist(); }catch(e){}
          counts.push(wl.length + ' saved');
        }
        if(j.wlTags && typeof j.wlTags === 'object' && !Array.isArray(j.wlTags)){
          Object.keys(j.wlTags).slice(0, 2000).forEach(k => {
            if(WL_TAGS.indexOf(j.wlTags[k]) >= 0) wlTags[k] = j.wlTags[k];
          });
          persistWlTags();
          updateWlShelfCounts();
        }
        const wt = cleanArr(j.watched);
        if(wt.length && typeof watched !== 'undefined'){
          wt.forEach(t => watched.add(t));
          try{ persistWatched(); }catch(e){}
          counts.push(wt.length + ' seen');
        }
        if(j.ratings && typeof j.ratings === 'object' && !Array.isArray(j.ratings) && typeof RATINGS !== 'undefined'){
          let rn = 0;
          Object.keys(j.ratings).slice(0, 2000).forEach(k => {
            const v = Number(j.ratings[k]);
            if(v >= 1 && v <= 5){ RATINGS[k] = Math.round(v); rn++; }
          });
          try{ localStorage.setItem('filmiset_ratings', JSON.stringify(RATINGS)); }catch(e){}
          if(rn) counts.push(rn + ' ratings');
        }
        if(j.diary && typeof j.diary === 'object' && !Array.isArray(j.diary)){
          const cur = (typeof diaryLoad === 'function') ? diaryLoad() : {};
          Object.keys(j.diary).slice(0, 2000).forEach(k => {
            const it = j.diary[k];
            if(it && typeof it === 'object' && typeof it.feel === 'string') cur[k] = { feel: it.feel.slice(0, 30), at: String(it.at || '').slice(0, 20) };
          });
          try{ localStorage.setItem('filmiset_diary', JSON.stringify(cur)); }catch(e){}
        }
        const hd = cleanArr(j.hidden);
        if(hd.length){ hd.forEach(t => hiddenTitles.add(t)); persistHidden(); updateHiddenBtn(); counts.push(hd.length + ' hidden'); }
        const rc = cleanArr(j.recent);
        if(rc.length){ recentTitles = [...new Set(rc.concat(recentTitles))].slice(0, 12); persistRecent(); renderRecent(); }
        if(j.theme === 'dark'){ document.documentElement.setAttribute('data-theme', 'dark'); try{ localStorage.setItem('filmiset_theme', 'dark'); }catch(e){} }
        else if(j.theme === 'light'){ document.documentElement.removeAttribute('data-theme'); try{ localStorage.setItem('filmiset_theme', 'light'); }catch(e){} }
        if(typeof render === 'function') render();
        alert('Backup restore ho gaya' + (counts.length ? ': ' + counts.join(', ') : '.'));
      }catch(err){
        alert('Backup file invalid hai. FilmiSet JSON backup file chuno.');
      }
    };
    rd.readAsText(f);
  };
  inp.click();
}
function copyFilterLink(btn){
  const url = location.href;
  const done = () => {
    if(typeof showToast === 'function') showToast('Filter link copy ho gaya!');
    if(btn){ const old = btn.textContent; btn.textContent = '✓ Copied'; setTimeout(() => { btn.textContent = old; }, 1600); }
  };
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(url).then(done).catch(() => { try{ prompt('Copy filter link:', url); }catch(e){} });
  } else {
    try{ prompt('Copy filter link:', url); }catch(e){}
  }
}
(function wireBackupUi(){
  const host = document.getElementById('libRow');
  if(!host) return;
  const mk = (id, label, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.className = 'pill'; b.textContent = label;
    b.addEventListener('click', fn);
    host.appendChild(b);
    return b;
  };
  mk('wrappedBtn', '📊 Wrapped', function(){ if(typeof openWrapped === 'function') openWrapped(); });
  mk('shareWlBtn', '🔗 Share list', function(){ if(typeof shareWatchlistLink === 'function') shareWatchlistLink(); });
  const cfBtn = mk('copyFilterBtn', '🔗 Copy view', function(){ copyFilterLink(cfBtn); });
  mk('backupBtn', '💾 Backup', exportBackup);
  mk('restoreBtn', '📂 Restore', importBackup);
  const rh = mk('resetHiddenBtn', 'Show hidden', () => { hiddenTitles.clear(); persistHidden(); updateHiddenBtn(); if(typeof render === 'function') render(); });
  rh.hidden = !hiddenTitles.size;
  updateHiddenBtn();
  WL_TAGS.forEach(tag => {
    const tb = document.createElement('button');
    tb.type = 'button'; tb.className = 'pill' + (state.wlTag === tag ? ' on' : '');
    tb.dataset.wlshelf = tag; tb.textContent = '🏷 ' + tag;
    tb.addEventListener('click', () => {
      state.wlTag = (state.wlTag === tag) ? '' : tag;
      host.querySelectorAll('[data-wlshelf]').forEach(p => p.classList.toggle('on', p.dataset.wlshelf === state.wlTag));
      if(state.wlTag && state.rel !== 'all'){ state.rel = 'all'; setPillRow('relRow', 'rel', 'all'); }
      if(typeof render === 'function') render();
    });
    host.appendChild(tb);
  });
  updateWlShelfCounts();
})();

/* ---- offline status indicator ---- */
(function wireOfflineBar(){
  const bar = document.getElementById('offlineBar');
  if(!bar) return;
  const sync = () => { bar.hidden = navigator.onLine !== false; };
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  sync();
})();

/* ---- keyboard shortcuts: / focuses search, Escape closes overlays/blurs ---- */
document.addEventListener('keydown', e => {
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
  const editing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
  const qEl = document.getElementById('q');
  if(e.key === '/' && qEl && !editing && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault();
    qEl.focus();
    try{ qEl.select(); }catch(err){}
  } else if(e.key === 'Escape'){
    if(qEl && document.activeElement === qEl){ qEl.blur(); return; }
    const tp = document.getElementById('talkPop');
    if(tp && !tp.hidden){ tp.hidden = true; return; }
    if(document.body.classList.contains('filters-open')){
      document.body.classList.remove('filters-open');
      const r = document.getElementById('rail'); if(r) r.classList.remove('open');
    }
  }
});
