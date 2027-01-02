/* FilmiSet — 60-social.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
const _sCache=cachedJson('data/situations.json');
(_sCache?Promise.resolve(_sCache):fetch('data/situations.json').then(r=>r.ok?r.json():null).then(m=>{ if(m) rememberJson('data/situations.json',m); return m; })).then(m=>{
  if(!m) return; SITUATIONS=m; buildSitPicks();
}).catch(()=>{});



/* ---- talk to the site ----
   A plain word list, no AI and no key. The user writes the way they actually speak — "breakup ke
   baad kuch halka dekhna hai" — and we read it into filters. The crisis check runs FIRST and, if
   it fires, nothing else on this page matters. */
const CRISIS = ['jeena nahi','nahi jeena','marna chahta','marna chahti','khudkhushi','suicide',
  'end my life','kill myself','want to die','jaan de','zindagi khatam','mujhe marna','self harm',
  'hurt myself','nahi rehna','jeene ka mann nahi','khatam kar'];
const TALK = {
  /* every group the rail has, so the box can set anything a tap can */
  situations: [
    ['Breakup / move on', ['breakup','break up','toot','alag ho','move on','dumped','dhokha','bewafa','bichhad']],
    ['Healing',          ['heal','sukoon','calm','shant','relax','thak gaya','stress','burnout','pareshan','mental']],
    ['Self growth',      ['motivat','grow','improve','khud ko','better person','seekh','career badal','inspir']],
    ['Life lessons',     ['life lesson','sikh','zindagi ka','meaning of life','philosoph']],
    ['Sci-fi / Space',   ['sci-fi','scifi','space','future','robots','antariks','alien','spacecraft']],
    ['Mind hit',         ['mind bending','mind-bending','twist ending','brain','confus','sochna','puzzle','raaz']],
    ['Doctor life',      ['doctor','hospital','medical','nurse','surgeon']],
    ['Student life',     ['student','exam','padhai','study','college exam','iit','neet','school']],
    ['College life',     ['college','hostel','campus','fresher']],
    ['Job life',         ['job','office','boss','corporate','naukri','career','startup','salary']],
    ['Lawyer life',      ['lawyer','court','vakeel','case','legal','advocate']],
    ['Couple life',      ['couple','marriage','shadi','pati','patni','wife','husband','relationship','sasural']],
    ['Long distance',    ['long distance','door','separation','videsh','abroad','pardes']],
    ['Friendship',       ['friend','dost','yaar','gang','buddies','sang']],
    ['Hindi TV classics',['sitcom','tv show','purana show','khichdi','comedy show','doordarshan','serial']],
  ],
  /* genres, straight onto the Genre filter */
  genres: ['Comedy','Thriller','Horror','Romance','Crime','Drama','Sci-Fi','Action','Mystery',
           'Documentary','Animation','Biopic','Sports','Mythology','Musical','Family'],
  /* a big word list per genre, across Hindi, Hinglish and English */
  genreWords: {
    'Comedy':      ['comedy','funny','hasa','hans','mazedaar','mazak','comic','halka-fulka','lol'],
    'Thriller':    ['thriller','suspense','edge of seat','khoon','murder','crime','gangster','mafia','police','detective'],
    'Horror':      ['horror','bhoot','daraw','darr','scary','ghost','zombie','pret'],
    'Romance':     ['romance','romantic','love','pyaar','pyar','ishq','mohabbat','prem'],
    'Crime':       ['crime','criminal','heist','dacoit','loot','drugs'],
    'Drama':       ['drama','gahara','heavy','serious','family drama','samajik'],
    'Sci-Fi':      ['sci-fi','scifi','science fiction','space','robot','future','time travel'],
    'Action':      ['action','josh','dhamaka','fight','mast','mass','adrenaline','fast','high octane'],
    'Mystery':     ['mystery','mysterious','raaz','puzzle','whodunit'],
    'Documentary': ['documentary','docs','real story','sachchi kahani','factual'],
    'Animation':   ['animation','animated','cartoon','anime'],
    'Biopic':      ['biopic','biography','real life','jivani','true story'],
    'Sports':      ['sports','cricket','football','khel','boxing','running'],
    'Mythology':   ['mythology','mythological','pauranik','ramayan','mahabharat','devta'],
    'Musical':     ['musical','music','sangeet','gaana','dance','naach'],
    'Family':      ['family','parivar','ghar-wale','sab ke saath'],
  },
  /* languages, onto the Original language filter */
  langWords: {
    'Hindi':     ['hindi','bollywood','desi','hindustani'],
    'Gujarati':  ['gujarati','gujrati','gujju'],
    'Tamil':     ['tamil','tamizh','kollywood'],
    'Telugu':    ['telugu','tollywood'],
    'Malayalam': ['malayalam','mollywood','mallu'],
    'Kannada':   ['kannada','sandalwood'],
    'Bengali':   ['bengali','bangla','bangladesh'],
    'Marathi':   ['marathi'],
    'Punjabi':   ['punjabi','gurmukhi'],
    'English':   ['english','hollywood','angrezi','america','usa','british'],
    'Korean':    ['korean','kdrama','k-drama','korea','k dram'],
    'Japanese':  ['japanese','japan','anime'],
  },
  /* platforms, onto the OTT filter */
  ottWords: {
    'Netflix':    ['netflix'],
    'Prime Video':['prime','amazon','prime video'],
    'JioHotstar': ['hotstar','jiohotstar','jio hotstar','disney'],
    'ZEE5':       ['zee5','zee 5'],
    'SonyLIV':    ['sonyliv','sony liv','sony'],
    'Aha':        ['aha'],
    'Sun NXT':    ['sun nxt','sunnxt'],
    'Hoichoi':    ['hoichoi'],
    'MX Player':  ['mx player','mxplayer','mx'],
    'ShemarooMe': ['shemaroome','shemaroo'],
    'Apple TV+':  ['apple tv','appletv'],
    'Crunchyroll':['crunchyroll','crunchy'],
    'YouTube':    ['youtube','yt'],
  },
  light:  ['halka','halki','light','easy','fun','khush','happy','feel good','feelgood','timepass','comfort'],
  heavy:  ['gahara','gehra','heavy','sad','rona','cry','emotional','dukhi','tragic','bhaavuk'],
  alone:  ['akela','akeli','alone','solo','by myself','khud','akele'],
  family: ['family','ghar','parents','maa','papa','mummy','bachche','kids','grandparents','dada','dadi','nani','sab ke saath'],
  partner:['partner','wife','husband','girlfriend','boyfriend','pati','patni','date night','couple'],
  friends:['friends','dost','yaar','gang','group','sang'],
  shortTime: ['short','chhota','chhoti','kam time','time nahi','jaldi','under 2','2 ghante','90 min'],
  longTime:  ['lambi','long','3 ghante','bada'],
  freeWords: ['free','muft','mukt','bina paise'],
  subsWords: ['subscription','paid','subscribe'],
  kidsSafe:  ['kids','bachche','bachchon','baccho','bacche','children','family safe','clean','safe','sab ke saath'],
  adultOnly: ['adult','18+','a-rated'],
  seriesOnly:['series','web series','show','season','episodes','serial'],
  movieOnly: ['movie','film','picture','cinema'],
  dubbed:    ['dubbed','dub','hindi mein','hindi me'],
  popular:   ['popular','famous','hit','best','top rated','highest rated','sabse'],
  newest:    ['new','latest','naya','nayi','recent','fresh','abhi'],
  oldest:    ['old','purani','purana','classic','vintage','90s','80s','retro'],
  upcoming:  ['upcoming','aane wali','release hone wali','soon'],
};

function crisisIn(txt){
  const t=String(txt||'').toLowerCase();
  return CRISIS.some(w=>t.indexOf(w)>=0);
}
function crisisCard(){
  return '<div class="guard crisis"><div class="gt">Pehle ye padho</div>'
    + '<p>Jo aapne likha hai, wo kisi film se badi baat hai. Aap akele nahi hain, aur baat karne se madad milti hai. '
    + 'Please kisi se baat karein — kisi apne se, ya in numbers par.</p>'
    + '<p class="gl"><b>Tele-MANAS (Govt. of India, free, 24x7)</b> — <a href="tel:14416">14416</a><br>'
    + '<b>KIRAN mental health helpline (free)</b> — <a href="tel:18005990019">1800-599-0019</a></p>'
    + '<p class="gl">Emergency mein <b><a href="tel:112">112</a></b> par call karein.</p>'
    + '<p class="gl">Yahan hum sirf film suggestions de sakte hain — hum doctor nahi hain.</p></div>';
}
function readTalk(txt){
  /* Devanagari, Tamil, Telugu and the rest have to be romanised before the punctuation strip below,
     because \w is ASCII-only in JavaScript and would delete the whole query. */
  let src = String(txt || '');
  if(typeof hasNativeScript === 'function' && hasNativeScript(src)){
    src = transliterate(src);
  }
  const t=' '+src.toLowerCase().replace(/[^\w\s+]/g,' ')+' ';
  const has=arr=>arr.some(function(w){
    const q = String(w).toLowerCase();
    if(q.indexOf(' ') >= 0) return t.indexOf(q) >= 0;
    return new RegExp('(^|[^a-z0-9])' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)').test(t);
  });
  const out={situation:null, notes:[], apply:{}, said:[]};
  // situation
  for(const [sit,words] of TALK.situations){ if(has(words)){ out.situation=sit; break; } }
  // genre — collect every genre mentioned, not just the first
  const gs=[];
  for(const g of TALK.genres){ const w=TALK.genreWords[g]; if(w && has(w)) gs.push(g); }
  if(gs.length) out.apply.genres=gs;
  // language
  for(const lang in TALK.langWords){ if(has(TALK.langWords[lang])){ out.apply.olang=lang; break; } }
  // platform
  for(const p in TALK.ottWords){ if(has(TALK.ottWords[p])){ out.apply.ott=p; break; } }
  // how many — "top 5", "best 20", "top100"
  const tn = /(?:top|best|sabse achh|sabse achhi|sabse best)\s*(\d{1,3})/.exec(t);
  if(tn){ out.apply.topN = Math.min(100, Math.max(1, parseInt(tn[1],10))); out.apply.sort='rating'; }
  else if(has(['top rated','highest rated','best of all','sabse best','best movies','best films'])){
    out.apply.topN=10; out.apply.sort='rating';
  }
  // rating — "8+", "8 se upar", "8 rating"
  const rn = /(\d(?:\.\d)?)\s*(?:\+|se upar|se zyada|rating|rated)/.exec(t);
  if(rn){ const v=parseFloat(rn[1]); if(v>=1 && v<=10) out.apply.minRating=v; }
  else if(has(['highly rated','high rating','achhi rating','acchi rating','top rated'])) out.apply.minRating=8;
  // era — supports "1990s", "90s", and specific years like "1995"
  const dec = /\b((?:19|20)\d0|\d0)s\b/.exec(t) || /\b((?:19[2-9]|20[0-2])\d)\b/.exec(t);
  if(dec){
    const tok = dec[1];
    const yy = tok.length === 2 ? (parseInt(tok, 10) >= 30 ? 1900 + parseInt(tok, 10) : 2000 + parseInt(tok, 10)) : parseInt(tok, 10);
    out.apply.era = Math.floor(yy/10)*10 + 's';
  } else if(has(TALK.oldest)){
    out.apply.era='classic';
  }
  if(has(['hit','hits','superhit','blockbuster'])) out.apply.hitflop='hit';
  if(has(['flop','flops','bakwas','worst'])) out.apply.hitflop='flop';
  if(has(TALK.newest) && !out.apply.era) out.apply.sort='new';
  // age / safety
  if(has(TALK.kidsSafe)) { out.apply.company='family'; out.apply.cert='U'; }
  if(has(TALK.adultOnly)) out.apply.cert='A';
  // who with
  if(!out.apply.company){
    if(has(TALK.alone)) out.apply.company='solo';
    else if(has(TALK.family)) out.apply.company='family';
    else if(has(TALK.partner)) out.apply.company='date';
    else if(has(TALK.friends)) out.apply.company='friends';
  }
  // length
  if(has(TALK.shortTime)) out.apply.rt='u120';
  else if(has(TALK.longTime)) out.apply.rt='p120';
  // availability
  if(has(TALK.freeWords)) out.apply.free=true;
  else if(has(TALK.subsWords)) out.apply.subs=true;
  // type
  if(has(TALK.seriesOnly)) out.apply.type='Series';
  else if(has(TALK.movieOnly)) out.apply.type='Movie';
  if(has(TALK.dubbed)) out.apply.dub=true;
  // sort
  if(has(TALK.popular) && !out.apply.sort) out.apply.sort='pop';
  if(has(TALK.upcoming)) out.apply.rel='upcoming';
  // mood / vibe
  if(has(TALK.light)) out.apply.vibe=['Comedy','Family','Music'];
  else if(has(TALK.heavy)) out.apply.vibe=['Drama','Romance','Biography'];
  if(has(TALK.heavy)) out.notes.push('something heavy');
  if(has(TALK.light)) out.notes.push('something light');
  return out;
}

/* ================= Pari AI learns =================
   There is no server and no model here, so "learning" means something specific and modest: remembering
   which filters a phrase produced, and which title the person actually opened afterwards. That is
   enough to get better with use. The second time someone types "akela hoon kuch calm", the saved
   filter set is applied straight away instead of being parsed again, and the titles that were opened
   for that phrase rank first — because the person already told us, by clicking, what they meant.

   All of it lives in localStorage. Nothing is uploaded, and a cleared cache simply starts over. */
const LEARN_KEY = 'filmiset_pari_learn';
let LEARN = {};
try{ LEARN = JSON.parse(localStorage.getItem(LEARN_KEY) || '{}') || {}; }catch(e){ LEARN = {}; }

let lastTalkQuery = '';

function learnSave(){
  try{ localStorage.setItem(LEARN_KEY, JSON.stringify(LEARN)); }catch(e){}
}

function learnKey(q){
  return String(q || '').toLowerCase().trim().replace(/\s+/g, ' ').slice(0, 80);
}

/* the parts of the state a phrase controls — the ones worth remembering */
function learnSnapshot(){
  return {
    moods: [...(state.moods || [])],
    cat: [...(state.cat || [])],
    type: [...(state.type || [])],
    genres: [...(state.genres || [])],
    era: state.era || 'all',
    rel: state.rel || 'thisweek',
    minRating: state.minRating || 0,
    hitflop: state.hitflop || 'all',
    sort: state.sort || 'new',
    occasion: state.occasion || 'all'
  };
}

function learnApply(snap){
  if(!snap) return false;
  try{
    state.moods = new Set(snap.moods || []);
    state.cat = new Set(snap.cat || []);
    state.type = new Set(snap.type || []);
    state.genres = new Set(snap.genres || []);
    state.era = snap.era || 'all';
    state.rel = snap.rel || 'thisweek';
    state.minRating = snap.minRating || 0;
    state.hitflop = snap.hitflop || 'all';
    state.sort = snap.sort || 'new';
    state.occasion = snap.occasion || 'all';
    state.q = '';
    return true;
  }catch(e){ return false; }
}

/* remembered after the parser has run, so what is stored is what it actually did */
function learnRemember(query){
  const k = learnKey(query);
  if(!k) return;
  const rec = LEARN[k] || { f: null, c: [], n: 0 };
  rec.f = learnSnapshot();
  rec.n = (rec.n || 0) + 1;
  LEARN[k] = rec;
  learnSave();
}

/* a card opened while a phrase was active is a vote for that phrase */
function learnClick(title){
  if(!lastTalkQuery) return;
  const k = learnKey(lastTalkQuery);
  const rec = LEARN[k] || { f: null, c: [], n: 0 };
  rec.c = rec.c || [];
  if(rec.c.indexOf(title) < 0) rec.c.unshift(title);
  rec.c = rec.c.slice(0, 12);
  LEARN[k] = rec;
  learnSave();
}

/* how many phrases it has picked up — shown in the panel so the growth is visible */
function learnCount(){ return Object.keys(LEARN).length; }

function learnForget(){
  LEARN = {};
  learnSave();
  try{ render(); }catch(e){}
}

/* ================= moods, derived =================
   The recommender matched on d.m, the mood list — but only the hand-curated rows carry one. That is a
   few hundred titles out of 832,677, so mood matching was silently doing nothing for almost the whole
   catalogue and every "kuch calm" answer came from the same tiny shelf.

   A mood is a reading of a film, not a field, so it is derived here from what the row does hold: the
   genres, the certification, the rating, the runtime and the words in the synopsis. The rules are
   conservative — a film gets a mood only when the evidence is there — and anything already tagged
   keeps its own list, because a person wrote that. */
const MOOD_RULES = [
  ['Comedy',      function(g, t){ return g.indexOf('comedy') >= 0 || /comedy|hasi|mazaa|laugh/.test(t); }],
  ['Thrilling',   function(g, t){ return g.indexOf('thriller') >= 0 || g.indexOf('crime') >= 0
                                     || /murder|chase|kidnap|conspiracy|detective|investigat/.test(t); }],
  ['Horror',      function(g, t){ return g.indexOf('horror') >= 0 || /ghost|haunted|demon|bhoot|curse/.test(t); }],
  ['Romantic',    function(g, t){ return g.indexOf('romance') >= 0 || /love|romance|marriage|wedding/.test(t); }],
  ['Emotional',   function(g, t){ return g.indexOf('drama') >= 0 || /family|loss|grief|struggle|tears/.test(t); }],
  ['Feel-Good',   function(g, t){ return g.indexOf('comedy') >= 0 || g.indexOf('family') >= 0
                                     || g.indexOf('musical') >= 0; }],
  ['Mind-bending',function(g, t){ return g.indexOf('sci-fi') >= 0 || g.indexOf('mystery') >= 0
                                     || /memory|dream|time|reality|twist/.test(t); }],
  ['Action',      function(g, t){ return g.indexOf('action') >= 0 || g.indexOf('adventure') >= 0
                                     || g.indexOf('war') >= 0; }],
  ['Calm',        function(g, t, d){ const r = Number(d.runtime) || 0;
                                     return g.indexOf('documentary') >= 0
                                     || (r > 0 && r <= 100 && g.indexOf('drama') >= 0
                                         && Number(d.irt || d.rtg || 0) >= 7.5); }],
  ['Inspiring',   function(g, t){ return g.indexOf('biography') >= 0 || g.indexOf('sport') >= 0
                                     || g.indexOf('history') >= 0 || /inspir|true story|journey|triumph/.test(t); }],
  ['Family',      function(g, t){ return g.indexOf('family') >= 0 || g.indexOf('animation') >= 0
                                     || g.indexOf('kids') >= 0; }],
];

function moodsOf(d){
  if(!d) return [];
  if(d.m && d.m.length) return d.m;                 // a person wrote this one; leave it alone
  const gem = (typeof gemFor === 'function') ? gemFor(d) : null;
  if(gem && Array.isArray(gem.m) && gem.m.length && gem.m.every(function(x){ return typeof x === 'string' && x.length > 2; })) return gem.m;    // ignore corrupted single-char arrays
  const g = gList(d).map(function(x){ return String(x).toLowerCase(); });
  const t = (String(d.ov || '') + ' ' + g.join(' ')).toLowerCase();
  const out = [];
  for(const rule of MOOD_RULES){
    try{ if(rule[1](g, t, d)) out.push(rule[0]); }catch(e){}
    if(out.length >= 4) break;                       // four is plenty; more stops meaning anything
  }
  return out;
}

/* ---- the intent table ----
   A model wrote thousands of ways of asking for the same thing, in nine languages and three scripts,
   and they are stored here. An incoming sentence is matched against that table by word overlap, which
   is how "kuch aisa jo dimaag hila de" becomes the Mind-bending mood without the phrase ever being
   added by hand. The table is data, so it keeps working if the model is never called again. */
const INTENT_BASE = 'https://filmiset-intent.pages.dev/';
let INTENTS = null, INTENT_KEYS = null, INTENT_LOADING = false;

async function loadIntents(){
  if(INTENTS) return INTENTS;
  if(INTENT_LOADING) return null;
  INTENT_LOADING = true;
  try{
    let r = await fetch('data/gem_intents.json.gz');
    if(!r.ok) r = await fetch(INTENT_BASE + 'gem_intents.json.gz');
    if(!r.ok){ INTENTS = {}; return INTENTS; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    INTENTS = (d && d.phrases) || {};
    INTENT_KEYS = Object.keys(INTENTS);
  }catch(e){ INTENTS = {}; }
  finally{ INTENT_LOADING = false; }
  return INTENTS;
}

function intentTokens(s){
  /* \p{M} keeps the vowel signs. Devanagari and the other Indic scripts write their vowels as
     combining marks — strip them and सुकून becomes सकन, which matches nothing, including itself. */
  return String(s || '').toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    /* a one-character token is usually noise, but "3" in "3 idiots" is the whole point of the phrase */
    .filter(function(w){ return w.length > 1 || /^[0-9]$/.test(w); });
}

/* best match by how much of the incoming sentence the stored phrase covers */
const INTENT_CONSTRAINT_RE = /\b(hindi|gujarati|tamil|telugu|malayalam|kannada|bengali|marathi|punjabi|odia|assamese|bhojpuri|urdu|english|hollywood|korean|kdrama|japanese|anime|netflix|prime|amazon|hotstar|jiohotstar|zee5|sonyliv|jiocinema|mx player|aha|hoichoi|series|web series|show|shows|natak|play|classic|old|purani|latest|new|nayi|\d0s|(?:19|20)\d{2})\b/i;

function matchIntent(text, allowConstrained){
  if(!INTENTS || !INTENT_KEYS || !INTENT_KEYS.length) return null;
  const raw = String(text || '');
  const q = intentTokens(raw);
  if(!q.length) return null;
  const hasQueryConstraint = INTENT_CONSTRAINT_RE.test(raw);
  const qset = new Set(q);
  let best = null, bestScore = 0;

  for(const key of INTENT_KEYS){
    const t = intentTokens(key);
    if(!t.length) continue;
    let hit = 0;
    for(const w of t){ if(qset.has(w)) hit++; }
    if(!hit) continue;
    // precision matters more than recall: a two-word phrase matching both words beats a long one
    // matching two of eight
    const score = (hit / t.length) * 0.6 + (hit / q.length) * 0.4;
    if(score > bestScore){ bestScore = score; best = key; }
  }
  if(!best || bestScore < 0.55) return null;
  const rec = INTENTS[best];
  // Do not let a generic intent (e.g. "comedy movies") swallow "gujarati comedy" or "90s thriller"
  if(hasQueryConstraint && !allowConstrained){
    const recHasConstraint = !!(rec && (rec.lang || rec.ott || rec.era || rec.type));
    if(!recHasConstraint && !INTENT_CONSTRAINT_RE.test(best)) return null;
  }
  return { phrase: best, rec: rec, score: bestScore };
}

/* ---- the word bank ----
   The intent table matches whole phrasings, which works until someone writes something nobody thought
   of. A word bank fixes that where language actually composes: each word maps to a concept, so an
   unknown sentence is read by adding up what its words mean. It is a file, not a model, so it keeps
   working after any free tier ends — and it grows every week from the phrases the model writes. */
const WB_BASE = 'https://filmiset-word.pages.dev/';
let WORDBANK = null, WB_LOADING = false;

async function loadWordbank(){
  if(WORDBANK) return WORDBANK;
  if(WB_LOADING) return null;
  WB_LOADING = true;
  try{
    let r = await fetch('data/wordbank.json.gz');
    if(!r.ok) r = await fetch(WB_BASE + 'wordbank.json.gz');
    if(!r.ok){ WORDBANK = {}; return WORDBANK; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    WORDBANK = (d && d.words) || {};
  }catch(e){ WORDBANK = {}; }
  finally{ WB_LOADING = false; }
  return WORDBANK;
}

/* read a sentence word by word: the concepts that the most words agree on win */
function readWords(text){
  if(!WORDBANK) return null;
  const toks = intentTokens(text);
  if(!toks.length) return null;
  const votes = { m: {}, g: {}, t: {} };
  let found = 0;

  for(const w of toks){
    const e = WORDBANK[w] || WORDBANK[w.toLowerCase()];
    if(!e) continue;
    found++;
    for(const k of ['m','g','t']){
      for(const v of (e[k] || [])) votes[k][v] = (votes[k][v] || 0) + 1;
    }
  }
  if(!found) return null;

  const top = function(bag, n){
    return Object.keys(bag).sort(function(a, b){ return bag[b] - bag[a]; }).slice(0, n);
  };
  const out = { m: top(votes.m, 3), g: top(votes.g, 3), t: top(votes.t, 2) };
  if(!out.m.length && !out.g.length && !out.t.length) return null;
  return out;
}

/* ---- the lines the catalogue was missing ----
   An episode id is built the same way on both sides — series, season, episode — so a line written in a
   workflow can be found from the page without a lookup table. A person is keyed by their id. Neither
   load blocks anything: if the file is not there, the page shows what it showed before. */
const GP_BASE = 'https://filmiset-gp.pages.dev/';
let GEM_EPS = null, GEM_PEOPLE = null, GP_LOADING = false;

async function loadGemGp(){
  if(GEM_EPS && GEM_PEOPLE) return;
  if(GP_LOADING) return;
  GP_LOADING = true;
  try{
    for(const [file, setter] of [['gem_eps.json.gz', function(v){ GEM_EPS = v; }],
                                 ['gem_people.json.gz', function(v){ GEM_PEOPLE = v; }]]){
      /* A missing local file can come back as 200 index.html (the SPA fallback), so a failed parse
         must also fall through to the host that actually has the gzipped data. */
      let items = null;
      for(const url of ['data/' + file, GP_BASE + file]){
        try{
          const r = await fetch(url);
          if(!r.ok) continue;
          const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
          items = (d && d.items) || {};
          break;
        }catch(e){}
      }
      setter(items || {});
    }
  }catch(e){ GEM_EPS = GEM_EPS || {}; GEM_PEOPLE = GEM_PEOPLE || {}; }
  finally{ GP_LOADING = false; }
}

function epLine(seriesId, season, ep){
  if(!GEM_EPS) return null;
  return GEM_EPS[String(seriesId).replace(/^tt0*/, '') + '-' + season + '-' + ep] || null;
}

function personLine(pid){
  if(!GEM_PEOPLE) return null;
  return GEM_PEOPLE[String(pid).replace(/^tt0*/, '')] || null;
}

/* ---- Gujarati, from the only source that has it ----
   TMDB carries almost nothing in Gujarati, so the language never appeared in a fresh build of eleven
   others and the Gujarati shelf was empty while the films were plainly releasing. Wikidata has them
   keyed by country of origin plus a Gujarati original-language statement. They are merged into the same
   catalogue rows the rest of the site uses, so every filter, the recency strip and the quick picks all
   work on them without knowing where they came from. */
const GU_BASE = 'https://filmiset-gu.pages.dev/';
const GU2_BASE = 'https://filmiset-gu2.pages.dev/';
let GU_LOADED = false;

async function loadGujarati(){
  if(GU_LOADED) return 0;
  GU_LOADED = true;
  try{
    let r = null;
    try{ r = await fetch('data/gujarati.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(GU_BASE + 'gujarati.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok) return 0;
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    const items = (d && d.items) || {};
    let added = 0;
    const have = new Set(DATA.map(function(x){ return ixNorm(x.t) + '|' + (x.y || ''); }));

    for(const k in items){
      const it = items[k];
      if(!it || !it.t) continue;
      const key = ixNorm(it.t) + '|' + (it.y || '');
      if(have.has(key)) continue;            // already in the catalogue; do not duplicate
      have.add(key);
      const row = {
        t: it.t, y: it.y || 0, date: it.date || '', cat: 'gujarati-movie',
        type: 'Movie', g: [], m: [], a: [], o: [], lang: 'Gujarati',
        src: 'gujarati', id: it.id || ('gu:' + k), irt: '', ivot: '0',
        ov: it.dir ? ('Directed by ' + it.dir + '.') : ''
      };
      DATA.push(typeof sanitizeRow === 'function' ? sanitizeRow(row) : row);
      added++;
    }
    if(added){
      try{ mergeDuplicates && mergeDuplicates(); }catch(e){}
      try{ render(); }catch(e){}
    }
    return added;
  }catch(e){ return 0; }
}

/* natak and web series come from YouTube, where the rights holders publish them openly — no film
   database carries a Gujarati play. Same merge, different file. */
async function loadGuNatak(){
  try{
    let r = null;
    try{ r = await fetch('data/gu_natak.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(GU2_BASE + 'gu_natak.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok) return 0;
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    const items = (d && d.items) || {};
    const have = new Set(DATA.map(function(x){ return ixNorm(x.t) + '|' + (x.y || ''); }));
    let added = 0;
    for(const k in items){
      const it = items[k];
      if(!it || !it.t) continue;
      const key = ixNorm(it.t) + '|' + (it.y || '');
      if(have.has(key)) continue;
      have.add(key);
      const row = {
        t: it.t, y: it.y || 0, date: it.date || '', cat: 'gujarati-natak',
        type: it.type || 'Natak', g: [], m: [], a: [], o: [], lang: 'Gujarati',
        src: 'youtube', id: it.id, channel: it.channel || '', tr: it.tr || '',
        irt: '', ivot: '0', ov: ''
      };
      DATA.push(typeof sanitizeRow === 'function' ? sanitizeRow(row) : row);
      added++;
    }
    if(added){ try{ render(); }catch(e){} }
    return added;
  }catch(e){ return 0; }
}

/* ---- what the model filled in for the regional shelves ----
   These films arrive from Wikidata as a title and a date. The model supplies genre, cast, director and a
   line about the story, which is what makes them filterable and recommendable at all. Its reading of how
   a film was received is kept separately and labelled as an estimate, because a model's guess is not a
   box-office figure and should never be shown as one. */
const REG_BASE = 'https://filmiset-reg.pages.dev/';
let REG_DATA = null, REG_LOADING = false;

async function loadRegional(){
  if(REG_DATA) return REG_DATA;
  if(REG_LOADING) return null;
  REG_LOADING = true;
  try{
    let r = null;
    try{ r = await fetch('data/gem_regional.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(REG_BASE + 'gem_regional.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok){ REG_DATA = {}; return REG_DATA; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    REG_DATA = (d && d.items) || {};
  }catch(e){ REG_DATA = {}; }
  finally{ REG_LOADING = false; }
  return REG_DATA;
}

/* apply what the model said to the rows already in the catalogue */
function applyRegional(){
  if(!REG_DATA) return 0;
  const cleanStr = function(x){ return String(x == null ? '' : x).replace(/[<>]/g, '').trim(); };
  const cleanArr = function(a){ return Array.isArray(a) ? a.map(cleanStr).filter(Boolean) : []; };
  let n = 0;
  for(const d of DATA){
    if(d.src !== 'gujarati' && d.src !== 'youtube') continue;
    const r = REG_DATA[String(d.id || '')] || REG_DATA[String(d.guKey || '')];
    if(!r) continue;
    if(r.g && r.g.length && (!d.g || !d.g.length)){ d.g = cleanArr(r.g); n++; }
    if(r.m && r.m.length && (!d.m || !d.m.length)){ d.m = cleanArr(r.m); n++; }
    if(r.c && r.c.length && (!d.cast || !d.cast.length)){ d.cast = cleanArr(r.c); n++; }
    if(r.s && !d.ov){ d.ov = cleanStr(r.s); n++; }
    if(r.d && !d.dir){ d.dir = cleanStr(r.d); n++; }
    /* kept apart from any real verdict field, and named so the card can say it is a reading rather
       than a figure */
    if(r.v){ d.estVerdict = cleanStr(r.v); n++; }
  }
  return n;
}

/* ================= age confirmation =================
   An 18+ filter with no confirmation is not a filter, it is a label. The first time an adult title or the
   A-rated filter is reached, the person is asked once and the answer is remembered on the device. This is
   a confirmation, not verification — there is no account and no ID — but it is the difference between a
   site that asks and one that assumes, and every streaming service asks.
   Saying no keeps the adult titles out of the grid and out of every recommendation. */
let AGE_OK = false;
try{ AGE_OK = localStorage.getItem('filmiset_age_ok') === 'yes'; }catch(e){}

function ageGate(){
  return new Promise(function(resolve){
    if(AGE_OK){ resolve(true); return; }
    const m = document.getElementById('modal');
    m.innerHTML = '<div class="box">'
      + '<h3>Ye section 18+ hai</h3>'
      + '<p class="m">Adult (A-rated) titles dikhane se pehle confirm karna zaroori hai. '
      + 'Aapki umar 18 ya usse zyada hai?</p>'
      + '<p class="ap-note">Ye jawab sirf is device par yaad rahega.</p>'
      + '<div class="ap-chips" style="gap:8px;margin-top:12px">'
      + '<button class="hbtn" id="ageYes" style="flex:1;justify-content:center">Haan, 18+ hoon</button>'
      + '<button class="hbtn" id="ageNo" style="flex:1;justify-content:center">Nahi</button>'
      + '</div></div>';
    m.hidden = false; document.body.classList.add('modal-open');
    const yes = document.getElementById('ageYes'), no = document.getElementById('ageNo');
    if(yes) yes.onclick = function(){
      AGE_OK = true;
      try{ localStorage.setItem('filmiset_age_ok', 'yes'); }catch(e){}
      closeModal(); resolve(true);
    };
    if(no) no.onclick = function(){
      AGE_OK = false;
      try{ localStorage.setItem('filmiset_age_ok', 'no'); }catch(e){}
      closeModal(); resolve(false);
    };
  });
}

/* anything adult stays out until the question has been answered yes */
function adultAllowed(){
  if(!AGE_OK) return false;
  if(isLocked()) return false;
  return true;
}

/* ================= aaj kya dekhein =================
   One card, chosen for today. Not a random pick: the time of day and the day of the week narrow it, the
   taste profile leans it, and anything already watched is out. It is deliberately one card rather than a
   row, because the question is "kya dekhein" — a list of forty is not an answer to that.
   The choice is seeded by the date, so it is stable through the day and changes tomorrow. */
function todayPick(){
  if(!DATA || !DATA.length) return null;
  const now = new Date();
  const day = now.getDay();            // 0 Sunday
  const hour = now.getHours();

  // what the evening looks like decides the mood more than anything the person typed
  const moods = [];
  if(hour >= 22 || hour < 5) moods.push('Thrilling', 'Calm');
  else if(day === 0 || day === 6) moods.push('Feel-Good', 'Family');
  else if(hour >= 18) moods.push('Comedy', 'Feel-Good');
  else moods.push('Calm', 'Comedy');

  const minutes = hour >= 22 ? 110 : 0;   // late at night, do not hand someone a three-hour film

  const avoid = [...watched];
  let picks = smartPick({ moods: moods, minutes: minutes, avoid: avoid }, 20);
  if(!picks.length) picks = smartPick({ moods: moods, avoid: avoid }, 20);
  if(!picks.length) return null;

  // seeded by the date so it does not shuffle on every render
  const seed = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  return picks[seed % Math.min(picks.length, 8)] || picks[0];
}

function paintTodayPick(){
  const box = document.getElementById('todayPick');
  if(!box) return;
  const d = todayPick();
  if(!d){ box.innerHTML = ''; return; }
  const hour = new Date().getHours();
  const when = hour >= 22 || hour < 5 ? 'raat ke liye' : (hour >= 18 ? 'aaj shaam' : 'aaj ke liye');
  const tp = (typeof safeUrl === 'function' && d.poster) ? safeUrl(d.poster) : '';
  box.innerHTML = '<div class="pickcard" data-pick="' + esc(d.t) + '">'
    + '<span class="picklabel">' + esc(when) + '</span>'
    + '<div class="pickbody">'
    + (tp ? '<img src="' + esc(tp) + '" alt="" loading="lazy" onerror="this.remove()">' : '')
    + '<div><b>' + esc(dispTitle(d.t)) + '</b>'
    + '<i>' + esc(String(d.y || '')) + (Number(d.irt || d.rtg) ? ' · ★ ' + esc(d.irt || d.rtg) : '')
    + (lengthLabel(d) ? ' · ' + esc(lengthLabel(d)) : '') + '</i>'
    + (d.ov ? '<span class="picksum">' + esc(d.ov.slice(0, 110)) + '</span>' : '')
    + '</div></div></div>';
  const c = box.querySelector('[data-pick]');
  if(c) c.onclick = function(){ openModal(d); };
}

/* ================= family lock =================
   A four-digit PIN that hides 18+ titles and nothing else. It is not security — anyone who can read the
   page can read the JSON — it is a speed bump for a shared phone, which is the actual problem. The PIN is
   stored hashed so it is not sitting in localStorage in plain sight. */
let LOCK = null;
try{ LOCK = JSON.parse(localStorage.getItem('filmiset_lock') || 'null'); }catch(e){ LOCK = null; }

function lockHash(pin){
  let h = 0;
  const s = 'fs' + pin;
  for(let i = 0; i < s.length; i++){ h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
  return String(h);
}

function isLocked(){ return !!(LOCK && LOCK.on && !LOCK.open); }

function openLock(){
  const m = document.getElementById('modal');
  if(LOCK && LOCK.on && LOCK.h){
    m.innerHTML = '<div class="box"><h3>Family lock</h3>'
      + '<p class="m">PIN daalo — 18+ titles unlock ho jaayenge.</p>'
      + '<input class="finderin" id="lockPin" type="tel" inputmode="numeric" maxlength="4" '
      + 'placeholder="4 digit" style="letter-spacing:.5em;text-align:center;margin:10px 0">'
      + '<button class="hbtn" id="lockGo" style="width:100%;justify-content:center">Unlock karo</button>'
      + '<button class="hbtn" id="lockOff" style="width:100%;justify-content:center;margin-top:8px">'
      + 'Lock hatao</button></div>';
  } else {
    m.innerHTML = '<div class="box"><h3>Family lock banao</h3>'
      + '<p class="m">4 digit PIN chuno. 18+ titles chhup jaayenge — phone share karte ho to kaam aayega.</p>'
      + '<input class="finderin" id="lockPin" type="tel" inputmode="numeric" maxlength="4" '
      + 'placeholder="4 digit" style="letter-spacing:.5em;text-align:center;margin:10px 0">'
      + '<button class="hbtn" id="lockGo" style="width:100%;justify-content:center">Lock banao</button></div>';
  }
  m.hidden = false; document.body.classList.add('modal-open');

  const go = document.getElementById('lockGo');
  if(go) go.onclick = function(){
    const pin = (document.getElementById('lockPin').value || '').trim();
    if(!/^\d{4}$/.test(pin)){ alert('4 digit daalo'); return; }
    if(LOCK && LOCK.on && LOCK.h){
      if(lockHash(pin) !== LOCK.h){ alert('PIN galat'); return; }
      LOCK.open = true;
    } else {
      LOCK = { on: true, h: lockHash(pin), open: false };
    }
    try{ localStorage.setItem('filmiset_lock', JSON.stringify(LOCK)); }catch(e){}
    closeModal();
    try{ render(); }catch(e){}
  };
  const off = document.getElementById('lockOff');
  if(off) off.onclick = function(){
    const pin = (document.getElementById('lockPin').value || '').trim();
    if(lockHash(pin) !== LOCK.h){ alert('PIN galat'); return; }
    LOCK = null;
    try{ localStorage.removeItem('filmiset_lock'); }catch(e){}
    closeModal();
    try{ render(); }catch(e){}
  };
}

/* ================= what a title is for =================
   The catalogue tells us genre and certification; it does not say "this is what you watch after a
   breakup" or "this teaches you something". Those are the reasons people actually pick something, so
   they are derived here from three signals we do hold: the genres, the certification, and the words in
   the synopsis. Nothing is invented — a title only carries a tag when there is a real basis for it, and
   the tag list stays short enough to be honest.

   The adult tag is a certification filter, the same one every streaming service has. It is not a
   recommendation goal and it is never combined with "surprise me". */
const CONTENT_WORDS = {
  educational: ['documentary','history','science','nature','explained','learn','education','space','wildlife'],
  biopic:       ['biography','biographical','life of','based on the life','true story'],
  selfhelp:     ['self-help','motivat','inspir','discipline','habit','mindset','success','journey within'],
  breakup:      ['breakup','heartbreak','moving on','separation','divorce','letting go','heal'],
  family:       ['family','children','kids','father','mother','son','daughter','together'],
  thriller:     ['murder','investigat','kidnap','chase','conspiracy','detective']
};

function contentTags(d){
  if(!d) return [];
  const g = gList(d).map(function(x){ return String(x).toLowerCase(); });
  const text = (String(d.ov || '') + ' ' + g.join(' ')).toLowerCase();
  const cert = String(d.cert || '').toUpperCase();
  const out = [];

  if(cert === 'A' || cert === '18+' || cert === 'R') out.push('18+');
  if(g.indexOf('documentary') >= 0) out.push('educational');
  if(g.indexOf('biography') >= 0 || g.indexOf('history') >= 0) out.push('biopic');
  if(g.indexOf('family') >= 0 || g.indexOf('animation') >= 0) out.push('family');

  for(const tag in CONTENT_WORDS){
    if(out.indexOf(tag) >= 0) continue;
    for(const w of CONTENT_WORDS[tag]){
      if(text.indexOf(w) >= 0){ out.push(tag); break; }
    }
  }
  return out;
}

/* ================= the recommender =================
   Everything the person has told us, scored in one place: the mood they picked, how much time they
   have, what they have already watched, which actors and genres they keep choosing, and how good the
   thing actually is. The weights are a judgement, not a model — but they are written down, and each
   contribution is visible, so the answer can be explained rather than asserted.

   opts = { moods:[], minutes:0, tags:[], actors:[], genres:[], avoid:[], minRating:0 } */
function tasteProfile(){
  const p = { actors: {}, genres: {}, langs: {} };
  const add = function(bag, k, w){ if(k) bag[k] = (bag[k] || 0) + w; };
  for(const t of watched){
    const d = DATA.find(function(x){ return x.t === t; });
    if(!d) continue;
    (d.cast || []).slice(0, 4).forEach(function(a){ add(p.actors, a, 1); });
    gList(d).forEach(function(g){ add(p.genres, g, 1); });
    const l = langOf(d); if(l) add(p.langs, l, 1);
  }
  for(const t of watchlist){
    const d = DATA.find(function(x){ return x.t === t; });
    if(!d) continue;
    (d.cast || []).slice(0, 4).forEach(function(a){ add(p.actors, a, 1.5); });
    gList(d).forEach(function(g){ add(p.genres, g, 1.5); });
  }
  for(const t in RATINGS){
    const d = DATA.find(function(x){ return x.t === t; });
    if(!d) continue;
    const w = RATINGS[t] >= 4 ? 2 : (RATINGS[t] <= 2 ? -2 : 0);
    if(!w) continue;
    (d.cast || []).slice(0, 4).forEach(function(a){ add(p.actors, a, w); });
    gList(d).forEach(function(g){ add(p.genres, g, w); });
  }
  return p;
}

function smartPick(opts, limit){
  opts = opts || {};
  limit = limit || 12;
  const taste = tasteProfile();
  const tags = opts.tags || [];
  const moods = (opts.moods || []).map(function(x){ return String(x).toLowerCase(); });
  const actors = (opts.actors || []).map(function(x){ return String(x).toLowerCase(); });
  const genres = (opts.genres || []).map(function(x){ return String(x).toLowerCase(); });
  const wantLang = String(opts.lang || '').toLowerCase().trim();
  const wantOtt = String(opts.ott || '').toLowerCase().trim();
  const wantType = String(opts.type || '').toLowerCase().trim();
  const wantEra = String(opts.era || '').toLowerCase().trim();
  const minRating = Number(opts.minRating) || 0;
  const avoid = new Set(opts.avoid || []);
  const maxMin = Number(opts.minutes) || 0;

  let eraMin = 0, eraMax = 0;
  if(wantEra === 'classic') eraMax = 1999;
  else if(wantEra === 'modern') eraMin = 2000;
  else if(/^\d{4}\+$/.test(wantEra)) eraMin = parseInt(wantEra, 10);
  else if(/^(?:19|20)\d0s$/.test(wantEra)){ eraMin = parseInt(wantEra, 10); eraMax = eraMin + 9; }
  else if(/^\d0s$/.test(wantEra)){ const dec = parseInt(wantEra, 10); eraMin = dec >= 30 ? 1900 + dec : 2000 + dec; eraMax = eraMin + 9; }
  else if(/^(?:19|20)\d{2}$/.test(wantEra)){ eraMin = parseInt(wantEra, 10); eraMax = eraMin; }

  const scored = [];
  for(const d of DATA){
    if(avoid.has(d.t)) continue;
    if(watched.has(d.t)) continue;                 // already seen; not a suggestion
    if(typeof hiddenTitles !== 'undefined' && hiddenTitles.has(d.t)) continue;
    if(d.src === 'youtube' && wantType !== 'natak') continue;
    if(d.status === 'upcoming') continue;

    if(wantLang){
      const dl = (typeof langOf === 'function' ? String(langOf(d) || '') : String(d.lang || '')).toLowerCase();
      if(dl !== wantLang && String(d.cat || '').toLowerCase().indexOf(wantLang) < 0) continue;
    }
    if(wantType){
      const dt = String(d.type || '').toLowerCase();
      if(wantType === 'series' && dt.indexOf('series') < 0 && dt.indexOf('show') < 0) continue;
      else if(wantType !== 'series' && dt !== wantType && dt.indexOf(wantType) < 0) continue;
    }
    if((opts.endsStrong || opts.maxHours) && typeof healthFor === 'function'){
      const sh = healthFor(d);
      if(opts.endsStrong && (!sh || sh.v !== 'ends strong')) continue;
      if(opts.maxHours && (!sh || !(sh.h > 0 && sh.h <= opts.maxHours))) continue;
    }
    if(wantOtt){
      const otts = (d.o || []).map(function(x){ return String(x).toLowerCase(); });
      if(!otts.some(function(x){ return x.indexOf(wantOtt) >= 0 || wantOtt.indexOf(x) >= 0; })) continue;
    }
    if(eraMin || eraMax){
      const y = Number(d.y) || 0;
      if(!y) continue;
      if(eraMin && y < eraMin) continue;
      if(eraMax && y > eraMax) continue;
    }

    const g = gList(d).map(function(x){ return String(x).toLowerCase(); });
    const m = moodsOf(d).map(function(x){ return String(x).toLowerCase(); });
    const r = Number(d.irt || d.rtg || 0);
    const v = Number(d.ivot || d.vot || 0);

    // a floor, so a suggestion is never something nobody liked (or enforce caller's minRating)
    if(minRating && r < minRating) continue;
    if(!minRating && r && r < 5.5) continue;
    if(typeof contentTags === 'function' && contentTags(d).indexOf('18+') >= 0 && !adultAllowed()) continue;
    if(!wantLang && !r && v < 50) continue;

    // time: a two-and-a-half-hour film is not an answer to "ek ghanta hai"
    const mins = Number(d.runtime) || (function(){
      const L = lengthLabel(d);
      if(!L) return 0;
      const mm = L.match(/(\d+)h/), nn = L.match(/(\d+)m/);
      return (mm ? Number(mm[1]) * 60 : 0) + (nn ? Number(nn[1]) : 0);
    })();
    if(maxMin && mins && mins > maxMin) continue;

    let score = 0;

    // how good it is, damped so a 9.0 with 200 votes does not beat an 8.2 with 200,000
    score += Math.min(3, r / 3) + Math.min(2, Math.log10(1 + v) / 2);

    /* a mood or genre that was asked for is a requirement, not a bonus. Scoring alone let a murder
       thriller rank third for "kuch calm" because its rating carried it — which is not what the person
       asked for. If nothing matches, the caller widens and says so. */
    if(moods.length && !m.some(function(x){ return moods.indexOf(x) >= 0; })) continue;
    if(genres.length && !g.some(function(x){ return genres.indexOf(x) >= 0; })) continue;

    // what they asked for
    if(moods.length) score += m.filter(function(x){ return moods.indexOf(x) >= 0; }).length * 4;
    if(genres.length) score += g.filter(function(x){ return genres.indexOf(x) >= 0; }).length * 4;
    if(actors.length){
      const cast = (d.cast || []).map(function(x){ return String(x).toLowerCase(); });
      if(!cast.some(function(x){ return actors.some(function(a){ return x.indexOf(a) >= 0; }); })) continue;
      score += cast.filter(function(x){ return actors.some(function(a){ return x.indexOf(a) >= 0; }); }).length * 8;
    }
    if(tags.length && typeof contentTags === 'function'){
      const ct = contentTags(d);
      score += ct.filter(function(x){ return tags.indexOf(x) >= 0; }).length * 5;
    }

    // what they have liked before
    (d.cast || []).slice(0, 3).forEach(function(a){ if(taste.actors[a] > 0) score += Math.min(4, taste.actors[a]); });
    g.forEach(function(x){
      const t = taste.genres[x];
      if(t) score += Math.min(3, t * 0.6);
    });

    // time fit: closer to what they have is better than far under
    if(maxMin && mins) score += Math.max(0, 2 - Math.abs(maxMin - mins) / 40);

    scored.push({ d: d, score: score });
  }

  scored.sort(function(a, b){ return b.score - a.score; });
  const seenKeys = new Set();
  const seenIds = new Set();
  const out = [];
  for(const x of scored){
    const rawId = String(x.d.imdb || x.d.id || '').trim();
    if(rawId && seenIds.has(rawId)) continue;
    const norm = typeof ixNorm === 'function' ? ixNorm(x.d.t) : String(x.d.t || '').toLowerCase().trim();
    const yr = x.d.y || '';
    const k = norm + '|' + yr;
    const base = String(x.d.t || '').split(':')[0].trim();
    const baseNorm = typeof ixNorm === 'function' ? ixNorm(base) : base.toLowerCase();
    const bk = (yr && baseNorm.length >= 4) ? (baseNorm + '|' + yr) : '';
    if(seenKeys.has(k) || (bk && seenKeys.has(bk))) continue;
    seenKeys.add(k);
    if(bk) seenKeys.add(bk);
    if(rawId) seenIds.add(rawId);
    out.push(x.d);
    if(out.length >= limit) break;
  }
  return out;
}

/* what the recommender heard, said back — so a suggestion can be argued with */
function smartWhy(opts){
  const bits = [];
  if(opts.lang) bits.push(opts.lang);
  if(opts.type) bits.push(opts.type);
  if(opts.ott) bits.push(opts.ott);
  if(opts.era) bits.push(opts.era);
  if(opts.minRating) bits.push('★ ' + opts.minRating + '+');
  if(opts.moods && opts.moods.length) bits.push(opts.moods.join(' + ') + ' mood');
  if(opts.genres && opts.genres.length) bits.push(opts.genres.join(' + '));
  if(opts.actors && opts.actors.length) bits.push(opts.actors.join(', '));
  if(opts.tags && opts.tags.length) bits.push(opts.tags.join(' + '));
  if(opts.minutes) bits.push(opts.minutes + ' min ke andar');
  if(watched.size) bits.push(watched.size + ' dekhi hui chhod di');
  return bits.join(' · ');
}

/* ================= regional scripts =================
   People do not type "gujarati comedy" — they type ગુજરાતી કોમેડી, and until now that produced nothing.
   Two layers fix it. First a word map: the hundred-odd words that actually appear in film queries,
   written in nine scripts, each pointing at the Latin concept the lexicon already understands. That is
   precise where it applies. Second a character transliteration, so a name typed in Devanagari still
   becomes something searchable rather than being dropped.

   Neither is a translation engine, and neither pretends to be: an unknown word in an unknown script
   produces a best-effort Latin string, and if that finds nothing the screen says so. */
const SCRIPT_WORDS = {
  // Hindi / Marathi (Devanagari)
  'हिंदी':'hindi','हिन्दी':'hindi','बॉलीवुड':'bollywood','तमिल':'tamil','तेलुगु':'telugu',
  'मलयालम':'malayalam','कन्नड़':'kannada','बंगाली':'bengali','मराठी':'marathi','पंजाबी':'punjabi',
  'गुजराती':'gujarati','उर्दू':'urdu','अंग्रेजी':'english','कोरियन':'korean',
  'कॉमेडी':'comedy','हास्य':'comedy','थ्रिलर':'thriller','एक्शन':'action','ड्रामा':'drama',
  'रोमांस':'romance','रोमांटिक':'romantic','हॉरर':'horror','डरावनी':'horror','रहस्य':'mystery',
  'साइंस':'sci-fi','एनिमेशन':'animation','एनिमे':'anime','डॉक्यूमेंटरी':'documentary',
  'फिल्म':'film','मूवी':'movie','सीरीज':'series','वेबसीरीज':'web series','नाटक':'natak',
  'पुरानी':'old','पुराना':'old','नई':'new','नया':'new','लेटेस्ट':'latest',
  'अच्छी':'achhi','अच्छा':'achha','बढ़िया':'badhiya','बेस्ट':'best','टॉप':'top',
  'अकेला':'akela','अकेले':'akela','बोर':'bore','मज़ेदार':'mazedaar','मजेदार':'mazedaar',
  'परिवार':'family','दोस्त':'dost','रात':'raat','बारिश':'baarish',
  // Gujarati
  'ગુજરાતી':'gujarati','હિન્દી':'hindi','હિંદી':'hindi','તમિલ':'tamil','તેલુગુ':'telugu',
  'કોમેડી':'comedy','થ્રિલર':'thriller','એક્શન':'action','ડ્રામા':'drama','રોમાન્સ':'romance',
  'હોરર':'horror','રહસ્ય':'mystery','ફિલ્મ':'film','મૂવી':'movie','સીરિઝ':'series',
  'નાટક':'natak','જૂની':'old','નવી':'new','સરસ':'badhiya','બેસ્ટ':'best','ટોપ':'top',
  'એકલો':'akela','કુટુંબ':'family','મિત્રો':'dost','રાત':'raat','વરસાદ':'baarish',
  // Tamil
  'தமிழ்':'tamil','ஹிந்தி':'hindi','தெலுங்கு':'telugu','மலையாளம்':'malayalam',
  'நகைச்சுவை':'comedy','திரில்லர்':'thriller','அதிரடி':'action','காதல்':'romantic',
  'பயங்கரம்':'horror','படம்':'film','தொடர்':'series','பழைய':'old','புதிய':'new',
  // Telugu
  'తెలుగు':'telugu','తమిళం':'tamil','హిందీ':'hindi','కామెడీ':'comedy','థ్రిల్లర్':'thriller',
  'యాక్షన్':'action','ప్రేమ':'romantic','భయానక':'horror','సినిమా':'film','సిరీస్':'series',
  'పాత':'old','కొత్త':'new',
  // Bengali
  'বাংলা':'bengali','হিন্দি':'hindi','তামিল':'tamil','কমেডি':'comedy','থ্রিলার':'thriller',
  'অ্যাকশন':'action','রোমান্স':'romance','ভৌতিক':'horror','সিনেমা':'film','সিরিজ':'series',
  'পুরনো':'old','নতুন':'new',
  // Kannada
  'ಕನ್ನಡ':'kannada','ಹಿಂದಿ':'hindi','ಕಾಮಿಡಿ':'comedy','ಥ್ರಿಲ್ಲರ್':'thriller',
  'ಚಿತ್ರ':'film','ಸರಣಿ':'series','ಹಳೆಯ':'old','ಹೊಸ':'new',
  // Malayalam
  'മലയാളം':'malayalam','ഹിന്ദി':'hindi','കോമഡി':'comedy','ത്രില്ലർ':'thriller',
  'സിനിമ':'film','പഴയ':'old','പുതിയ':'new',
  // Punjabi (Gurmukhi)
  'ਪੰਜਾਬੀ':'punjabi','ਹਿੰਦੀ':'hindi','ਕਾਮੇਡੀ':'comedy','ਫਿਲਮ':'film','ਪੁਰਾਣੀ':'old','ਨਵੀਂ':'new',
  // Odia
  'ଓଡ଼ିଆ':'odia','ହିନ୍ଦୀ':'hindi','ଫିଲ୍ମ':'film','ପୁରୁଣା':'old','ନୂଆ':'new'
};

/* character-level fallback: enough to make a name searchable, not a real transliteration scheme */
const SCRIPT_MAP = {
  // Devanagari
  'अ':'a','आ':'aa','इ':'i','ई':'ee','उ':'u','ऊ':'oo','ए':'e','ऐ':'ai','ओ':'o','औ':'au',
  'क':'k','ख':'kh','ग':'g','घ':'gh','च':'ch','छ':'chh','ज':'j','झ':'jh','ट':'t','ठ':'th',
  'ड':'d','ढ':'dh','त':'t','थ':'th','द':'d','ध':'dh','न':'n','प':'p','फ':'ph','ब':'b',
  'भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h',
  'ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','े':'e','ै':'ai','ो':'o','ौ':'au','ं':'n','ँ':'n','ः':'h','्':''
};

const REGIONAL_RE = /[\u0900-\u097F\u0A80-\u0AFF\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0980-\u09FF\u0A00-\u0A7F\u0B00-\u0B7F\u0D00-\u0D7F]/;

function hasRegionalScript(s){ return REGIONAL_RE.test(String(s || '')); }

function deRegional(text){
  let s = String(text || '');
  if(!hasRegionalScript(s)) return s;

  // 1. whole words that the map knows — precise
  const parts = s.split(/(\s+)/);
  const mapped = parts.map(function(w){
    const clean = w.replace(/[।,.?!]/g, '');
    if(SCRIPT_WORDS[clean]) return SCRIPT_WORDS[clean];
    return w;
  }).join('');
  if(!hasRegionalScript(mapped)) return mapped;

  // 2. character fallback for whatever is left
  let out = '';
  for(const ch of mapped){
    if(SCRIPT_MAP[ch] !== undefined){ out += SCRIPT_MAP[ch]; continue; }
    if(REGIONAL_RE.test(ch)){ out += ' '; continue; }   // unknown glyph: a separator, not a letter
    out += ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/* ---- titles from the workbooks ----
   Two spreadsheets held titles the catalogue never had: a backup of 2,405 with genres already written in,
   and a small old-and-classic sheet with mood tags. They are merged the same way as everything else, and
   an existing title is skipped rather than duplicated.
   This is also the shape a Google Sheet pipeline would produce — the sheet is the authoring surface, the
   JSON is what the site reads, and a workflow is the bridge. */
const XL_BASE = 'https://filmiset-reg.pages.dev/';
let XL_LOADED = false;

async function loadXlsx(){
  if(XL_LOADED) return 0;
  XL_LOADED = true;
  try{
    let r = null;
    try{ r = await fetch('data/data_xlsx.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(XL_BASE + 'data_xlsx.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok) return 0;
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    const items = (d && d.items) || {};
    const have = new Set(DATA.map(function(x){ return ixNorm(x.t) + '|' + (x.y || ''); }));
    let added = 0;
    for(const k in items){
      const it = items[k];
      if(!it || !it.t) continue;
      const key = ixNorm(it.t) + '|' + (it.y || '');
      if(have.has(key)) continue;
      have.add(key);
      const row = {
        t: it.t, y: it.y || 0, date: it.date || '',
        cat: (it.cat || '').toLowerCase().replace(/\s+/g, '-') || 'hindi',
        type: it.type || 'Movie',
        g: it.g || [], m: it.m || [], a: [], o: it.o || [],
        lang: it.lang || '', src: 'xlsx', id: 'xl:' + k,
        irt: '', ivot: '0', ov: ''
      };
      DATA.push(typeof sanitizeRow === 'function' ? sanitizeRow(row) : row);
      added++;
    }
    if(added){ try{ mergeDuplicates && mergeDuplicates(); }catch(e){}; try{ render(); }catch(e){} }
    return added;
  }catch(e){ return 0; }
}

/* ================= saying why, without a model =================
   A rating is a number; "kyunki" is a reason. A model writes the second well, but a model needs a key and
   a quota, and the answer only needs what is already in the row: how good it is, how many people agree,
   what it is, when it was made, and whether the person has liked this kind of thing before.
   So this builds the sentence locally. It will never be as fluent as a model, and it does not try to be —
   it is specific, it is honest about what it is based on, and it costs nothing and answers instantly. */
