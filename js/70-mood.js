/* FilmiSet — 70-mood.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
let PARI_VOICE = null, _pvP = null;
async function loadPariVoice(){
  if(PARI_VOICE) return PARI_VOICE;
  if(_pvP) return _pvP;
  _pvP = (async function(){
    try{
      const r = await fetch('data/pari_voice.json.gz');
      if(!r.ok) return null;
      PARI_VOICE = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    }catch(e){ PARI_VOICE = null; }
    return PARI_VOICE;
  })();
  return _pvP;
}
function voiceWord(r){
  if(!PARI_VOICE) return '';
  const pool = r >= 7.5 ? (PARI_VOICE.praise || []) : (PARI_VOICE.criticism || []);
  if(!pool.length) return '';
  return pool[Math.floor(Math.random() * pool.length)];
}

function whySentence(d){
  if(!d) return '';
  const r = Number(d.irt || d.rtg || 0);
  const v = Number(d.ivot || d.vot || 0);
  const g = gList(d).slice(0, 2).join(' aur ');
  const m = moodsOf(d).slice(0, 2);
  const y = Number(d.y) || 0;
  const parts = [];

  // how good, said in a way that carries the caveat with it
  if(r >= 8.5 && v >= 5000) parts.push('★ ' + r + ' — ' + v.toLocaleString('en-IN') + ' logon ne rating di hai, matlab logon ko sach mein pasand aayi');
  else if(r >= 8 && v >= 1000) parts.push('★ ' + r + ' — bahut achhi rated hai');
  else if(r >= 7) parts.push('★ ' + r + ' — theek-thaak se achhi');
  else if(r > 0) parts.push('★ ' + r + ' — average, par apni jagah hai');

  // the verdict word, if the bank has loaded
  const vw = voiceWord(r);
  if(vw) parts.push(vw);

  // what it is
  if(g) parts.push(g + ' hai');
  /* "Comedy hai, Comedy mood mein baithti hai" says the same thing twice — drop a mood that is
     already in the genre list */
  const fresh = m.filter(function(x){ return gList(d).map(function(y){ return String(y).toLowerCase(); }).indexOf(String(x).toLowerCase()) < 0; });
  if(fresh.length) parts.push(fresh.join(' + ') + ' mood mein baithti hai');

  // when, and why that matters
  const now = new Date().getFullYear();
  if(y && y >= now - 1) parts.push('bilkul nayi hai');
  else if(y && y < 1980) parts.push('purani hai, par aaj bhi dekhi jaati hai');

  // what the person has shown they like
  try{
    const taste = tasteProfile();
    const shared = gList(d).filter(function(x){ return (taste.genres[x] || 0) > 0; });
    if(shared.length) parts.push('aur aapne pehle ' + shared[0] + ' wali filmein dekhi hain');
    const castHit = (d.cast || []).filter(function(a){ return (taste.actors[a] || 0) > 0; });
    if(castHit.length) parts.push(castHit[0] + ' bhi isme hain, jo aapne pehle dekhe');
  }catch(e){}

  // time fit, when the question carried one
  const mins = Number(d.runtime) || 0;
  if(mins && mins <= 100) parts.push('aur chhoti hai — ' + mins + ' minute');

  if(!parts.length) return '';
  // three clauses is a sentence; six is a list
  return parts.slice(0, 3).join(', ') + '.';
}

/* the explanation used when there is no model available — and the one shown while a model is asked */
function whyCard(d){
  const s = whySentence(d);
  if(!s) return '';
  return '<p class="nlgwhy">' + esc(s) + '</p>';
}

/* ---- will the ending disappoint, and how long is the binge ----
   Two things a catalogue never tells you and everyone wants to know. Both come from the episode ratings
   already stored: the last episode measured against the show's own average, and the total runtime.
   The verdict is shown as words, not a score, because "ends badly" is the thing the person is actually
   asking — and a show that ends two points down deserves saying so plainly. */
const SH_BASE = 'https://filmiset-health.pages.dev/';
let SH = null, SH_VER = 0, SH_LOADING = false;

async function loadSeriesHealth(){
  if(SH) return SH;
  if(SH_LOADING) return null;
  SH_LOADING = true;
  try{
    let r = null;
    try{ r = await fetch('data/series_health.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(SH_BASE + 'series_health.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok){ SH = {}; return SH; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    SH_VER = Number(d && d.ver) || 0;
    SH = (d && d.items) || {};
  }catch(e){ SH = {}; }
  finally{ SH_LOADING = false; }
  return SH;
}

function healthFor(d){
  if(!SH || SH_VER < 2 || !d) return null;
  const rawId = d.id || d.imdb || '';
  if(!rawId) return null;
  const norm = String(rawId).replace(/^tt0*/, '');
  const x = SH[norm] || SH[String(rawId)] || null;
  if(!x || !(Number(x.avg) > 0 && Number(x.avg) <= 10) || !(Number(x.fin) > 0 && Number(x.fin) <= 10)) return null;
  return x;
}

function healthBadgeHtml(d){
  if(!d || (d.type !== 'Series' && String(d.type || '').toLowerCase().indexOf('series') < 0)) return '';
  const x = healthFor(d);
  if(!x || !x.v) return '';
  const cls = x.v === 'ends strong' ? 'good' : (x.v === 'ends steady' ? 'ok' : 'bad');
  const icon = x.v === 'ends strong' ? '📈' : (x.v === 'ends steady' ? '➡️' : '📉');
  const tip = x.h + 'h · ' + x.n + ' eps · finale ★ ' + x.fin + ' vs avg ★ ' + x.avg;
  return '<span class="shbadge ' + cls + '" title="' + esc(tip) + '">' + icon + ' ' + esc(x.v) + '</span>';
}

function healthHtml(d){
  const x = healthFor(d);
  if(!x) return '';
  const cls = x.v === 'ends strong' ? 'good' : (x.v === 'ends steady' ? 'ok' : 'bad');
  const icon = x.v === 'ends strong' ? '📈' : (x.v === 'ends steady' ? '➡️' : '📉');
  return '<div class="shbox">'
    + '<span class="shv ' + cls + '">' + icon + ' ' + esc(x.v) + '</span>'
    + '<span class="shmeta">' + Number(x.h) + ' ghante · ' + Number(x.n) + ' episodes · '
    + Number(x.s) + ' season' + (Number(x.s) === 1 ? '' : 's') + '</span>'
    + '<span class="shmeta">Average ★ ' + esc(x.avg) + ' · finale ★ ' + esc(x.fin)
    + ' · best season ' + esc(x.bs) + ' (★ ' + esc(x.ba) + ')</span>'
    + '</div>';
}

/* ---- a person's details, when Wikidata has them ----
   An actor page opened with a name and a filmography. Birth date, place, spouse, awards and education are
   what people tap a name to find, and most of that is in Wikidata against the same nm id the filmography
   uses.
   Not everything exists — height is rare, education rarer, and "people also ask" is Google's own search
   data. This renders only the fields that came back, so the panel is never a row of empty labels. */
const PEOPLE_BASE = 'https://filmiset-people.pages.dev/';
let PEOPLE = null, PP_LOADING = false;

async function loadPeople(){
  if(PEOPLE) return PEOPLE;
  if(PP_LOADING) return null;
  PP_LOADING = true;
  try{
    let r = null;
    try{ r = await fetch('data/people.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(PEOPLE_BASE + 'people.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok){ PEOPLE = {}; return PEOPLE; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    PEOPLE = (d && d.items) || {};
  }catch(e){ PEOPLE = {}; }
  finally{ PP_LOADING = false; }
  return PEOPLE;
}

function ageFrom(dob, dod){
  if(!dob) return '';
  const b = new Date(dob + 'T00:00:00');
  if(isNaN(b)) return '';
  const end = dod ? new Date(dod + 'T00:00:00') : new Date();
  let y = end.getFullYear() - b.getFullYear();
  const m = end.getMonth() - b.getMonth();
  if(m < 0 || (m === 0 && end.getDate() < b.getDate())) y--;
  return y > 0 ? String(y) : '';
}

function fmtDate(dob){
  if(!dob) return '';
  const d = new Date(dob + 'T00:00:00');
  if(isNaN(d)) return dob;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
}

function peoplePanel(nconst){
  if(!PEOPLE) return '';
  const key = String(nconst || '').startsWith('nm') ? String(nconst) : ('nm' + String(nconst || '').replace(/^0+/, ''));
  const p = PEOPLE[key] || PEOPLE[String(nconst || '')];
  if(!p) return '';

  const rows = [];
  if(p.dob){
    const age = ageFrom(p.dob, p.dod);
    rows.push(['Born', fmtDate(p.dob) + (p.dod ? ' — died ' + fmtDate(p.dod) : (age ? ' (' + age + ' years)' : ''))]);
  }
  if(p.pob) rows.push(['Born in', p.pob]);
  if(p.sp && p.sp.length) rows.push(['Spouse', p.sp.join(', ')]);
  if(p.ch && p.ch.length) rows.push(['Children', p.ch.join(', ')]);
  if(p.ed && p.ed.length) rows.push(['Education', p.ed.join(', ')]);
  if(p.aw && p.aw.length) rows.push(['Awards', p.aw.join(', ')]);
  if(!rows.length) return '';

  return '<div class="ppbox">'
    + rows.map(function(r){
        return '<div class="pprow"><span class="ppk">' + esc(r[0]) + '</span>'
          + '<span class="ppv">' + esc(r[1]) + '</span></div>';
      }).join('')
    + '</div>';
}

/* ---- OTT platforms from the master sheet ----
   The catalogue's own platform field knows the global services and little else, so an Indian film carried
   only on ZEE5 or aha looks unavailable. The master sheet has that column filled in by hand, keyed by
   title and year. This merges it in — but only where the row has no platforms of its own, because a
   platform already recorded came from a source that checked that film specifically. */
const OTT_BASE = 'https://filmiset-ott.pages.dev/';
let OTT_SHEET = null, OTT_LOADING = false;

async function loadOttFilled(){
  try{
    let r = null;
    try{ r = await fetch('data/ott_filled.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch('https://filmiset-ottfill.pages.dev/ott_filled.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok) return 0;
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    const items = (d && d.items) || {};
    /* the sheet is loaded first and this fills what it left blank, so TMDB is the second source rather
       than the authority — a platform the sheet records was checked by a person */
    for(const k in items){
      if(!OTT_SHEET) OTT_SHEET = {};
      const cur = OTT_SHEET[k] || {};
      if(!cur.o || !cur.o.length) OTT_SHEET[k] = Object.assign({}, cur, { o: items[k].o || [] });
    }
    return Object.keys(items).length;
  }catch(e){ return 0; }
}

async function loadOttSheet(){
  if(OTT_SHEET) return OTT_SHEET;
  if(OTT_LOADING) return null;
  OTT_LOADING = true;
  try{
    let r = null;
    try{ r = await fetch('data/ott_sheet.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(OTT_BASE + 'ott_sheet.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok){ OTT_SHEET = {}; return OTT_SHEET; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    OTT_SHEET = (d && d.items) || {};
  }catch(e){ OTT_SHEET = {}; }
  finally{ OTT_LOADING = false; }
  return OTT_SHEET;
}

function applyOttSheet(){
  if(!OTT_SHEET) return 0;
  let n = 0;
  for(const d of DATA){
    if(!d.t) continue;
    const key = ixNorm(d.t) + '|' + (d.y || 0);
    const r = OTT_SHEET[key];
    if(!r) continue;
    let touched = false;
    if(r.o && r.o.length && (!d.o || !d.o.length)){ d.o = r.o; touched = true; }
    if(r.m && r.m.length && (!d.m || !d.m.length)){ d.m = r.m; touched = true; }
    if(r.g && r.g.length && (!d.g || !d.g.length)){ d.g = r.g; touched = true; }
    if(r.rt && !d.runtime){ d.runtime = r.rt; touched = true; }
    if(r.c && !d.cert){ d.cert = r.c; touched = true; }
    if(touched) n++;
  }
  return n;
}

/* ---- cast from Wikidata ----
   Most rows carry a title, a year and a rating and nothing else, so "same people" has nothing to work
   with and an actor page is thin. Wikidata has the cast for a large share of Indian films, keyed by the
   IMDb id it stores in P345, and this applies it — but only where the row has no cast of its own, because
   a cast already in the catalogue came from a source that knows this film specifically. */
const WD_BASE = 'https://filmiset-cast.pages.dev/';
let WD_CAST = null, WD_LOADING = false;

async function loadWdCast(){
  if(WD_CAST) return WD_CAST;
  if(WD_LOADING) return null;
  WD_LOADING = true;
  try{
    let r = null;
    try{ r = await fetch('data/wd_cast.json.gz'); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(WD_BASE + 'wd_cast.json.gz'); }catch(e){ r = null; } }
    if(!r || !r.ok){ WD_CAST = {}; return WD_CAST; }
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    WD_CAST = (d && d.items) || {};
  }catch(e){ WD_CAST = {}; }
  finally{ WD_LOADING = false; }
  return WD_CAST;
}

function applyWdCast(){
  if(!WD_CAST) return 0;
  let n = 0;
  for(const d of DATA){
    if(!d.id) continue;
    const id = String(d.id);
    if(!id.startsWith('tt')) continue;
    const r = WD_CAST[id];
    if(!r) continue;
    let touched = false;
    if(r.c && r.c.length && (!d.cast || !d.cast.length)){ d.cast = r.c; touched = true; }
    if(r.d && r.d.length && !d.dir){ d.dir = r.d[0]; touched = true; }
    if(r.a && r.a.length && !d.awards){ d.awards = r.a; touched = true; }
    if(r.l && !d.lang){ d.lang = r.l; touched = true; }
    if(touched) n++;
  }
  return n;
}

/* ================= two lists, compared =================
   "Tumhari aur meri list milao" is the question two friends actually ask, and it needs no account: one
   list travels in the link, the other is already on the device, and the comparison happens here.
   The match is not a count of shared titles alone — two lists of ten with three in common is a different
   relationship from two lists of ten with three in common that also agree on genre. So the score weighs
   shared titles heavily and genre overlap lightly, and says which is which rather than presenting one
   number as if it meant everything. */
function blendDecode(code){
  try{
    const raw = atob(decodeURIComponent(code));
    return raw.split('\n').map(function(s){ return s.trim(); }).filter(Boolean);
  }catch(e){ return []; }
}

function blendLink(){
  const list = [...watchlist];
  if(!list.length) return '';
  const code = btoa(unescape(encodeURIComponent(list.join('\n'))));
  const base = location.origin + location.pathname;
  return base + '#blend=' + encodeURIComponent(code);
}

function openBlend(code){
  const theirs = blendDecode(code);
  const mine = [...watchlist];
  const m = document.getElementById('modal');

  if(!mine.length){
    m.innerHTML = '<div class="box"><h3>Blend</h3>'
      + '<p class="m">Dost ne apni list bheji hai — par aapki list khaali hai. '
      + 'Pehle kuch titles save karo (♡), phir ye link dobara kholo.</p>'
      + '<p class="ap-note">Unki list mein ' + Number(theirs.length) + ' titles hain.</p></div>';
    m.hidden = false; document.body.classList.add('modal-open');
    return;
  }

  const mineSet = new Set(mine.map(function(t){ return ixNorm(t); }));
  const theirSet = new Set(theirs.map(function(t){ return ixNorm(t); }));

  const common = [];
  for(const t of theirs){
    if(mineSet.has(ixNorm(t))) common.push(t);
  }
  const onlyMine = mine.filter(function(t){ return !theirSet.has(ixNorm(t)); });
  const onlyTheirs = theirs.filter(function(t){ return !mineSet.has(ixNorm(t)); });

  // genre agreement, as a second and lighter signal than the shared titles
  const genresOf = function(list){
    const c = {};
    for(const t of list){
      const d = DATA.find(function(x){ return ixNorm(x.t) === ixNorm(t); });
      if(!d) continue;
      for(const g of gList(d)){ const k = String(g).toLowerCase(); c[k] = (c[k] || 0) + 1; }
    }
    return c;
  };
  const gA = genresOf(mine), gB = genresOf(theirs);
  const sharedGenres = Object.keys(gA).filter(function(k){ return gB[k]; });

  const total = new Set([...mine.map(ixNorm), ...theirs.map(ixNorm)]).size || 1;
  const titleScore = common.length / total;
  const genreScore = sharedGenres.length / Math.max(1, Math.min(Object.keys(gA).length, Object.keys(gB).length));
  const pct = Math.round((titleScore * 0.7 + genreScore * 0.3) * 100);

  const listHtml = function(arr, empty){
    if(!arr.length) return '<p class="ap-note">' + esc(empty) + '</p>';
    return '<div class="fuzzrow" style="justify-content:flex-start">'
      + arr.slice(0, 12).map(function(t){
          return '<button class="fuzzpill" data-blendopen="' + esc(t) + '">' + esc(t) + '</button>';
        }).join('') + '</div>';
  };

  m.innerHTML = '<div class="box"><h3>Blend — ' + Number(pct) + '% match</h3>'
    + '<p class="m">Aapki list ' + Number(mine.length) + ' · unki ' + Number(theirs.length)
    + ' · ' + Number(common.length) + ' common</p>'
    + '<div style="height:8px;border-radius:4px;background:var(--line);overflow:hidden;margin:10px 0 16px">'
    + '<div style="height:100%;width:' + Number(pct) + '%;background:var(--accent)"></div></div>'
    + '<h6 style="margin:12px 0 4px">Dono ko pasand</h6>' + listHtml(common, 'Koi overlap nahi — dono ki taste bilkul alag hai.')
    + '<h6 style="margin:14px 0 4px">Sirf aapki</h6>' + listHtml(onlyMine, 'Kuch nahi.')
    + '<h6 style="margin:14px 0 4px">Sirf unki</h6>' + listHtml(onlyTheirs, 'Kuch nahi.')
    + (sharedGenres.length ? '<p class="ap-note">Dono ko ' + esc(sharedGenres.slice(0, 4).join(', ')) + ' pasand hai.</p>' : '')
    + '<button class="hbtn" id="blendAdd" style="width:100%;justify-content:center;margin-top:14px">'
    + 'Unki list apni watchlist mein add karo</button>'
    + '</div>';
  m.hidden = false; document.body.classList.add('modal-open');

  m.querySelectorAll('[data-blendopen]').forEach(function(b){
    b.onclick = function(){
      const t = b.getAttribute('data-blendopen');
      const d = DATA.find(function(x){ return x.t === t; });
      if(d){ closeModal(); openModal(d); }
    };
  });
  const add = document.getElementById('blendAdd');
  if(add) add.onclick = function(){
    let n = 0;
    for(const t of onlyTheirs){ if(!watchlist.has(t)){ watchlist.add(t); n++; } }
    try{ persistWatchlist(); }catch(e){}
    closeModal(); try{ render(); }catch(e){}
    setTimeout(function(){ alert(Number(n) + ' titles aapki watchlist mein add ho gaye.'); }, 200);
  };
}

/* a blend link arriving in the hash opens itself */
function readBlendFromUrl(){
  try{
    const m = location.hash.match(/blend=([^&]+)/);
    if(!m) return false;
    openBlend(decodeURIComponent(m[1]));
    return true;
  }catch(e){ return false; }
}

function shareBlend(){
  const url = blendLink();
  const m = document.getElementById('modal');
  if(!url){
    m.innerHTML = '<div class="box"><h3>Watchlist khaali hai</h3>'
      + '<p class="m">Pehle kuch titles save karo (♡), phir blend link banega.</p></div>';
    m.hidden = false; document.body.classList.add('modal-open');
    return;
  }
  m.innerHTML = '<div class="box"><h3>Blend link</h3>'
    + '<p class="m">Ye link dost ko bhejo. Jab wo kholenge, dono ki list compare ho jaayegi — '
    + 'kitna match hai, kya common hai, kya sirf unke paas hai.</p>'
    + '<input class="finderin" id="blendUrl" readonly value="' + esc(url) + '" style="margin:10px 0">'
    + '<button class="hbtn" id="blendCopy" style="width:100%;justify-content:center">📋 Copy link</button>'
    + '<p class="ap-note">Aapki list link mein hi hai — kahin save nahi hoti.</p></div>';
  m.hidden = false; document.body.classList.add('modal-open');
  const btn = document.getElementById('blendCopy');
  if(btn) btn.onclick = function(){
    const inp = document.getElementById('blendUrl'); inp.select();
    if(navigator.clipboard) navigator.clipboard.writeText(url).catch(function(){});
    btn.textContent = '✓ Copied';
  };
}

/* ================= sharing what it learned =================
   Everything Pari picks up stays on the device, so the same gap is closed again by every person who hits
   it. That is wasteful in a way that is easy to fix: the learned phrases can be exported as a CSV, pasted
   into a tab of the knowledge sheet, and then every visitor gets them. Nothing is sent anywhere
   automatically — the person chooses to share, and sees exactly what would be shared before they do. */
function exportLearned(){
  const rows = [['Phrase', 'Moods', 'Genres', 'Tags', 'Minutes', 'Language', 'Times seen']];
  /* phrases that got a wrong answer are exported as their own block at the top, because those are the
     ones worth writing a real answer for */
  const fails = (EVO && EVO.fails) || [];
  let n = 0;

  for(const k in LEARN){
    const rec = LEARN[k] || {};
    const evo = rec.evo || null;
    if(!evo) continue;                       // only what was actually taught, not every click
    rows.push([
      k,
      (evo.m || []).join('|'),
      (evo.g || []).join('|'),
      (evo.t || []).join('|'),
      evo.min || '',
      evo.lang || '',
      rec.n || 1
    ]);
    n++;
  }

  if(!n && !fails.length){
    alert('Abhi tak kuch seekha nahi. Jab Pari sawaal poochhe aur aap jawab do, tab yahan aayega.');
    return;
  }

  const safeCsv = function(c){
    let s = String(c == null ? '' : c);
    if(/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  let csv = rows.map(function(r){
    return r.map(safeCsv).join(',');
  }).join('\n');

  if(fails.length){
    csv += '\n\n# Phrases that got a wrong answer — these need a real answer in the Knowledge tab\n';
    csv += fails.map(safeCsv).join('\n');
  }

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'pari-learned.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);

  const m = document.getElementById('modal');
  m.innerHTML = '<div class="box"><h3>' + Number(n) + ' phrases export ho gaye</h3>'
    + '<p class="m">File: <b>pari-learned.csv</b></p>'
    + '<p class="m">Isse sheet ke <b>Learned</b> tab mein paste karo — phir ye phrases '
    + 'sabke liye kaam karenge, sirf aapke phone par nahi.</p>'
    + '<p class="ap-note">Sirf wo phrases jaate hain jinhe aapne khud sikhaaya. '
    + 'Aapki watchlist, ratings ya history kabhi nahi.</p></div>';
  m.hidden = false; document.body.classList.add('modal-open');
}

/* what the shared file taught, applied on load so every visitor benefits */
async function loadLearned(){
  try{
    let r = null;
    try{ r = await fetch('data/pari_learned.json.gz'); }catch(e){}
    if(!r || !r.ok) return 0;
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    const items = (d && d.items) || {};
    let n = 0;
    for(const k in items){
      const it = items[k];
      if(!it) continue;
      const key = learnKey(k);
      if(LEARN[key] && LEARN[key].evo) continue;     // the device's own learning wins
      LEARN[key] = Object.assign(LEARN[key] || { f: null, c: [], n: 0 },
        { evo: { m: it.m || [], g: it.g || [], t: it.t || [], min: it.min || 0, lang: it.lang || '' } });
      n++;
    }
    if(n) learnSave();
    return n;
  }catch(e){ return 0; }
}

/* ================= offline =================
   The site already caches what it has fetched, but a person has no way to ask for that on purpose — so
   "will this work on the train" is a guess. This makes it a decision: fetch the files that matter, put
   them in the cache the service worker already reads, and say how much space that took.
   Only the small files are kept. The catalogue buckets run to megabytes each and caching all of them
   would fill a phone for a benefit nobody asked for. */
const OFFLINE_FILES = [
  'index.html', 'manifest.webmanifest',
  'js/00-prelude.js', 'js/10-core.js', 'js/20-state.js', 'js/30-rails.js',
  'js/40-filters.js', 'js/50-meta.js', 'js/60-social.js', 'js/70-mood.js',
  'js/75-engage.js', 'js/80-data.js', 'js/90-pari.js', 'js/95-render.js',
  'data/boot_bundle.json.gz', 'data/lexicon.json', 'data/pari_kb.json.gz', 'data/pari_kb_auto.json.gz',
  'data/pari_reviews_kb.json.gz', 'data/gem_intents.json.gz', 'data/wordbank.json.gz',
  'data/gujarati.json.gz', 'data/gu_natak.json.gz',
  'data/fresh.json.gz', 'data/calendar.json.gz'
];

async function offlineStats(){
  try{
    if(!navigator.storage || !navigator.storage.estimate) return null;
    const e = await navigator.storage.estimate();
    return { used: e.usage || 0, quota: e.quota || 0 };
  }catch(e){ return null; }
}

function fmtBytes(n){
  if(!n) return '0 KB';
  if(n < 1048576) return Math.round(n / 1024) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}

const OFFLINE_CACHE = 'filmiset-offline-pack';
let OFFLINE_SIZE = 0;

async function offlineHas(){
  try{ return await caches.has(OFFLINE_CACHE); }catch(e){ return false; }
}

async function removeOffline(){
  try{
    await caches.delete(OFFLINE_CACHE);
    OFFLINE_SIZE = 0;
    const m = document.getElementById('modal');
    m.innerHTML = '<div class="box"><h3>Offline data hata diya</h3>'
      + '<p class="m">Ab site dobara internet se chalegi. Koi aur cheez nahi hui — '
      + 'watchlist aur ratings waise hi hain.</p></div>';
    m.hidden = false; document.body.classList.add('modal-open');
  }catch(e){}
}

async function saveOffline(){
  const m = document.getElementById('modal');
  /* if the pack is already there, the only useful action is to remove it */
  if(await offlineHas()){
    m.innerHTML = '<div class="box"><h3>Offline data</h3>'
      + '<p class="m">Site already offline ke liye saved hai'
      + (OFFLINE_SIZE ? ' — about ' + fmtBytes(OFFLINE_SIZE) : '') + '.</p>'
      + '<button class="hbtn" id="offDel" style="width:100%;justify-content:center">'
      + '🗑️ Offline data hatao</button></div>';
    m.hidden = false; document.body.classList.add('modal-open');
    const del = document.getElementById('offDel');
    if(del) del.onclick = removeOffline;
    return;
  }
  m.innerHTML = '<div class="box"><h3>Offline ke liye save</h3>'
    + '<p class="m" id="offMsg">Files laa raha hoon…</p>'
    + '<div id="offBar" style="height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:12px 0">'
    + '<div id="offFill" style="height:100%;width:0;background:var(--accent);transition:width .3s"></div></div>'
    + '</div>';
  m.hidden = false; document.body.classList.add('modal-open');

  let ok = 0, bytes = 0;
  for(let i = 0; i < OFFLINE_FILES.length; i++){
    const f = OFFLINE_FILES[i];
    try{
      const r = await fetch(f, { cache: 'reload' });
      if(r.ok){
        const blob = await r.clone().blob();
        bytes += blob.size;
        ok++;
        try{
          const c = await caches.open(OFFLINE_CACHE);
          await c.put(f, r.clone());
        }catch(e){}
      }
    }catch(e){}
    const fill = document.getElementById('offFill');
    if(fill) fill.style.width = Math.round((i + 1) / OFFLINE_FILES.length * 100) + '%';
  }

  OFFLINE_SIZE = bytes;
  const st = await offlineStats();
  const msg = document.getElementById('offMsg');
  if(msg){
    msg.innerHTML = '<b>' + Number(ok) + ' files saved</b> — about ' + fmtBytes(bytes) + '.<br>'
      + 'Ab site bina internet ke khulegi, jo pehle se cached hai wo dikhega.'
      + '<br><button class="hbtn" id="offDel2" style="width:100%;justify-content:center;margin-top:10px">'
      + '🗑️ Offline data hatao</button>'
      + (st ? '<br><span class="ap-note">Device par total: ' + fmtBytes(st.used)
          + ' / ' + fmtBytes(st.quota) + '</span>' : '');
    const d2 = document.getElementById('offDel2');
    if(d2) d2.onclick = removeOffline;
  }
}

/* ================= notifications =================
   There is no server, so nothing can be pushed. What is honest here is a check when the site opens: if a
   title on the watchlist has a release date today or a season that started since the last visit, say so
   once. The permission is asked for only when the person turns it on, never on load. */
async function notifyCheck(){
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  let lastSeen = 0;
  try{ lastSeen = Number(localStorage.getItem('filmiset_last_seen') || 0); }catch(e){}
  const now = Date.now();

  const news = [];
  for(const t of watchlist){
    const d = DATA.find(function(x){ return x.t === t; });
    if(!d || !d.date) continue;
    const when = new Date(d.date + 'T00:00:00').getTime();
    if(when > lastSeen && when <= now + 86400000) news.push(d);
  }
  if(news.length){
    try{
      new Notification('FilmiSet', {
        body: news.length === 1
          ? news[0].t + ' — aaj release'
          : news.length + ' watchlist titles release ho rahi hain',
        icon: './icon-192.png', tag: 'filmiset-release'
      });
    }catch(e){}
  }
  try{ localStorage.setItem('filmiset_last_seen', String(now)); }catch(e){}
}

async function toggleNotify(){
  if(!('Notification' in window)){
    alert('Is browser mein notifications support nahi hai.');
    return;
  }
  if(Notification.permission === 'granted'){
    alert('Notifications pehle se on hain.');
    return;
  }
  if(Notification.permission === 'denied'){
    alert('Browser settings mein notifications block hain — wahan se allow karo.');
    return;
  }
  const p = await Notification.requestPermission();
  if(p === 'granted'){
    alert('Notifications on. Watchlist titles ki release aane par site kholne par bataayenge.');
    try{ localStorage.setItem('filmiset_last_seen', String(Date.now())); }catch(e){}
  }
}

/* ================= Lane 2: cinema questions =================
   "Who was the Tragedy King?" is not a search for a film, and no amount of mood matching will answer it.
   These are answered from a small file the site carries — seventeen pairs covering Indian cinema history,
   the actors, the studios, the composers — so the answer is instant, offline, and costs nothing.
   A keyword score picks the best match and refuses below a floor, because a confident wrong answer about
   film history is worse than saying it does not know. */
const KB_BASE = 'https://filmiset-reg.pages.dev/';
let KB = null, KB_LOADING = false;

async function loadKBFile(name){
  try{
    let r = null;
    try{ r = await fetch('data/' + name); }catch(e){}
    if(!r || !r.ok){ try{ r = await fetch(KB_BASE + name); }catch(e){ r = null; } }
    if(!r || !r.ok) return [];
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return (d && d.items) || [];
  }catch(e){ return []; }
}

const KB_REQUEST = /chahiye|chaiye|dikhao|dikha|suggest|recommend|dekhna|dekhu|dekhein|kya dekhu|batao koi|koi film|koi movie|list/i;

/* The knowledge file is eleven thousand answers now, and with that many, a shared word like "movies" or
   "hindi" matches hundreds of rows. Scoring by hit count therefore returned confident nonsense: "feel
   good hindi movies" landed on a question about the censor board.
   The fix is to weight a keyword by how rare it is in the file. "Nolan" appears in two entries and is
   worth a lot; "movies" appears in hundreds and is worth almost nothing. That is computed once, on load,
   and costs a few milliseconds. */
let KB_IDF = null;


/* An inverted index, built once. With twenty-one thousand answers, walking every entry for every word
   is wasted work — only entries that share a keyword with the query can possibly match, and the index
   says which those are. */
let KB_INDEX = null;
let KB_KW_SET = null;

function buildIndex(){
  if(KB_INDEX || !KB || !KB.length) return;
  const df = {};
  const inv = {};
  const kwSet = new Set();
  /* The keywords alone are too sparse to match a sentence against — two or three words per entry. The
     question text is the better signal: "Best movies and series of Irrfan Khan" contains the words a
     person will actually type, and it is written in the same language they write in. Both are indexed,
     with keywords weighted as the stronger evidence. */
  for(let i = 0; i < KB.length; i++){
    const item = KB[i];
    const seen = new Set();
    for(const k of (item.k || [])){
      const key = String(k).toLowerCase().trim();
      if(!key || seen.has(key)) continue;
      seen.add(key);
      kwSet.add(key);
      df[key] = (df[key] || 0) + 1;
      (inv[key] || (inv[key] = [])).push(i);
      if(key.indexOf(' ') > 0){
        for(const part of key.split(/\s+/)){
          if(part.length >= 2 && !seen.has(part)){
            seen.add(part);
            (inv[part] || (inv[part] = [])).push(i);
          }
        }
      }
    }
    for(const w of intentTokens(item.q || '')){
      if(w.length < 3 || seen.has(w)) continue;
      seen.add(w);
      df[w] = (df[w] || 0) + 1;
      (inv[w] || (inv[w] = [])).push(i);
    }
  }
  /* The rarity of a word is a property of the whole file, not of how much of it has downloaded. Using
     the loaded count made the first answers fail: with only the 49 KB instant shard in memory, every
     word looked common and nothing cleared the threshold. The manifest's total is used instead. */
  const n = Math.max(KB.length, (SHARD_STATE && SHARD_STATE.rows) || 0);
  KB_IDF = {};
  for(const k in df) KB_IDF[k] = Math.log(1 + n / df[k]);
  KB_INDEX = inv;
  KB_KW_SET = kwSet;
}

/* Words that appear in hundreds of keyword lists and mean nothing on their own. They stay matchable — a
   query of only "movies" should still find something — but never count as the evidence that decides. */
const KB_GENERIC = new Set(['film','films','movie','movies','best','top','watch','watching','series',
  'show','shows','hindi','list','good','great','suggestion','suggestions','recommend','recommended',
  'kaunsi','kaun','kya','hai','hain','ki','ka','ke','mein','for','the','and','or','of','to','in','a','an']);

/* ---- when the words are misspelled ----
   People type on phones. "brackup", "drishym", "irfan", "gujrati", "komedy". Exact-token matching misses
   all of them, and worse, it sometimes lands on the wrong name: "irfan khan" scored against "Aamir Khan"
   because both tokens exist and the rarity weighting had nothing to separate them.
   Character trigrams fix this. Two spellings of the same word share most of their three-letter chunks even
   when no token matches, and a wrong name shares far fewer.
   This runs only as a fallback, after the exact matcher has either missed or returned something weak —
   a second opinion, not a replacement. */
/* words that appear in hundreds of questions and anchor nothing. "hello there" matched a film question
   because some answer happens to contain "there". */
const TRI_STOP = /^(the|and|for|with|from|movie|movies|film|films|best|top|watch|hello|hi|hey|there|here|what|when|which|where|who|why|how|please|thanks|thank|kya|hai|hain|kaun|kaunsi|kaunsa|batao|bata|karo|kar|mujhe|mera|meri|koi|kuch|acha|achhi|good|nice|want|need|give|suggest|tell|show|me|my)$/;

function trigrams(s){
  const t = ' ' + String(s || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097F ]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const out = new Set();
  for(let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3));
  return out;
}

/* built once per KB change, keyed by entry index — building it per query would be quadratic */
let TRI_INDEX = null;

function buildTriIndex(){
  if(TRI_INDEX && TRI_INDEX.n === KB.length) return;
  const idx = [];
  for(let i = 0; i < KB.length; i++){
    const it = KB[i];
    const hay = String(it.q || '') + ' ' + (it.k || []).join(' ');
    idx.push(trigrams(hay));
  }
  TRI_INDEX = { n: KB.length, idx: idx };
}

function triMatch(text){
  if(!KB || !KB.length) return null;
  buildTriIndex();
  const tq = trigrams(text);
  if(tq.size < 4) return null;              // too short to compare meaningfully

  let best = null, bestScore = 0, second = 0;
  for(let i = 0; i < TRI_INDEX.idx.length; i++){
    const hay = TRI_INDEX.idx[i];
    let hit = 0;
    tq.forEach(function(g){ if(hay.has(g)) hit++; });
    const s = hit / tq.size;
    if(s > bestScore){ second = bestScore; bestScore = s; best = KB[i]; }
    else if(s > second) second = s;
  }

  /* a clear winner is required. Two entries scoring almost the same means the query is ambiguous, and a
     coin toss between two films is exactly the kind of confident wrong answer worth refusing. */
  if(bestScore < 0.40) return null;

  /* Trigrams alone will happily match "hello there" to something, because "the" and "ere" appear in
     hundreds of questions. At least one real word from the query has to appear in the entry, or the
     similarity is coincidence rather than meaning. */
  const words = String(text).toLowerCase().split(/\s+/).filter(function(w){ return w.length >= 4 && !TRI_STOP.test(w); });
  /* a query made only of filler — "hello there", "kya hai" — carries no subject to match, and trigrams will
     find something anyway because filler appears everywhere. Nothing to anchor means nothing to answer. */
  if(!words.length) return null;
  if(words.length){
    let anchored = false;
    const near = [best];
    for(const cand of near){
      const hay = (String(cand.q || '') + ' ' + (cand.k || []).join(' ')).toLowerCase();
      if(words.some(function(w){ return hay.indexOf(w) >= 0 || hay.indexOf(w.slice(0, 4)) >= 0; })){ anchored = true; break; }
    }
    if(!anchored) return null;
  }
  /* Two entries scoring almost the same used to mean "refuse". But "drishym" scores high against both
     "Movies like Drishyam" and "Drishyam 2 review" — refusing there is pedantry, not caution. On a near
     tie the shorter entry wins, because a specific question is a better answer than a long one. */
  if(bestScore - second < 0.02){
    const near = [];
    for(let i = 0; i < TRI_INDEX.idx.length; i++){
      const hay = TRI_INDEX.idx[i];
      let hit = 0;
      tq.forEach(function(g){ if(hay.has(g)) hit++; });
      if(hit / tq.size >= bestScore - 0.02) near.push(KB[i]);
    }
    near.sort(function(a, b){ return String(a.q).length - String(b.q).length; });
    return near[0] || best;
  }
  return best;
}

/* ---- remembering what was just said ----
   "breakup ho gaya" then "gym" should not be a fresh question about gym. Six turns is enough to carry a
   mood without pretending to remember a conversation from yesterday. */
const TURN_MEMORY = [];

function rememberTurn(q, hit){
  if(!q) return;
  TURN_MEMORY.push({ q: String(q).slice(0, 120), cat: (hit && hit.cat) || '', at: Date.now() });
  while(TURN_MEMORY.length > 6) TURN_MEMORY.shift();
}

function recentTopic(){
  const now = Date.now();
  for(let i = TURN_MEMORY.length - 1; i >= 0; i--){
    const t = TURN_MEMORY[i];
    if(now - t.at > 20 * 60 * 1000) continue;    // twenty minutes, then it is a new conversation
    if(t.cat) return t.cat;
  }
  return '';
}

/* a one- or two-word follow-up with no category of its own borrows the previous topic */
function contextualise(text){
  const toks = intentTokens(text);
  if(!toks.length || toks.length > 2) return text;
  const topic = recentTopic();
  if(!topic) return text;
  const catWords = intentTokens(topic);
  const already = catWords.some(function(w){ return toks.indexOf(w) >= 0; });
  if(already) return text;
  return text + ' ' + catWords.slice(0, 2).join(' ');
}

function matchKB(text){
  if(!KB || !KB.length) return null;
  buildIndex();

  const typed = String(text || '');

  /* Three passes, in this order, and the order is the whole design.
     First the words as typed, matched exactly. Then the same words compared by character trigrams, for the
     misspellings a phone keyboard produces. Only if both fail does the previous topic get a say — and only
     for a one- or two-word query that looks like a follow-up.
     Context was the first version's mistake: appending the last topic to every short query turned "drishym"
     into "drishym breakup mood" and answered a question nobody asked. */
  const direct = exactMatch(typed);
  if(direct) return finish(typed, direct);

  const tri = triMatch(typed);
  if(tri) return finish(typed, tri);

  return null;
}

function finish(typed, hit){
  rememberTurn(typed, hit);
  return hit;
}

/* the exact pass, indexed via KB_INDEX so queries stay fast across 40k+ rows */
function exactMatch(text){
  const toks = intentTokens(text);
  if(!toks.length) return null;

  const set = new Set(toks);
  const joined = toks.join(' ');
  const candidates = new Set();

  let totalWeight = 0;
  for(const t of toks){
    const hitKw = KB_KW_SET && KB_KW_SET.has(t);
    totalWeight += hitKw ? (KB_IDF[t] || 1) : 1;
    const posting = KB_INDEX && KB_INDEX[t];
    if(posting){
      for(let j = 0; j < posting.length; j++) candidates.add(posting[j]);
    }
  }
  if(totalWeight <= 0 || !candidates.size) return null;

  let best = null, bestCover = 0;

  candidates.forEach(function(idx){
    const item = KB[idx];
    if(!item) return;
    const keys = (item.k || []).map(function(x){ return String(x).toLowerCase(); });
    let covered = 0, rarest = 0;

    for(const k of keys){
      const isMulti = k.indexOf(' ') >= 0;
      const hit = isMulti ? joined.indexOf(k) >= 0 : set.has(k);
      if(!hit) continue;
      const weight = KB_IDF[k] || 1;
      covered += weight;
      if(weight > rarest && !KB_GENERIC.has(k) && !isMulti) rarest = weight;
      else if(weight > rarest && isMulti && !k.split(/\s+/).every(function(x){ return KB_GENERIC.has(x); })) rarest = weight;
    }

    if(rarest < 2.8) return;
    const cover = Math.min(1, covered / Math.max(1, totalWeight));
    if(cover > bestCover){ bestCover = cover; best = item; }
  });

  return (best && bestCover >= 0.38) ? best : null;
}

/* ================= growing on its own =================
   Everything Pari understands comes from three files that a workflow grows weekly. What was missing is
   the link between a person failing to be understood and those files getting better: a phrase that found
   nothing was simply forgotten, so the same gap was hit again by the same person and by everyone else.

   Now a miss is recorded, and the next time that phrase is typed it is answered from what was learned
   when the question was asked. Nothing leaves the device — the record is local — but the loop is real:
   ask, fail, clarify once, and it works from then on. The panel shows the count so the growth is
   visible rather than claimed. */
const EVO_KEY = 'filmiset_pari_evo';
let EVO = { miss: {}, gain: 0, asked: 0 };
try{ EVO = Object.assign(EVO, JSON.parse(localStorage.getItem(EVO_KEY) || '{}')); }catch(e){}

function evoSave(){ try{ localStorage.setItem(EVO_KEY, JSON.stringify(EVO)); }catch(e){} }

function evoRecordMiss(text){
  const k = learnKey(text);
  if(!k) return;
  EVO.miss[k] = (EVO.miss[k] || 0) + 1;
  EVO.asked = (EVO.asked || 0) + 1;
  evoSave();
}

/* the questions it can ask itself to close a gap — one at a time, never a form */
const EVO_QUESTIONS = [
  { q: 'Kis tarah ki cheez chahiye — hasi, dar, pyaar, ya kuch sochne wala?',
    map: { hasi: {m:['Comedy']}, dar: {m:['Horror','Thrilling']},
           pyaar: {m:['Romantic']}, soch: {m:['Mind-bending']} } },
  { q: 'Kitna time hai — ek ghanta, ya poora evening?',
    map: { 'ek ghanta': {min:60}, 'poora': {min:0} } },
  { q: 'Kaunsi bhasha mein — Hindi, Gujarati, Tamil, ya koi bhi?',
    map: { hindi: {lang:'Hindi'}, gujarati: {lang:'Gujarati'},
           tamil: {lang:'Tamil'}, koi: {} } }
];

/* ask one question, learn the answer, answer the original phrase */
function evoAsk(original){
  const step = Number(EVO.step || 0) % EVO_QUESTIONS.length;
  const pick = EVO_QUESTIONS[step];
  EVO.step = (step + 1) % EVO_QUESTIONS.length;
  evoSave();

  chatSay('pari', voiceLine(
    'Samajh nahi aaya — ek cheez batao:<br><b>' + esc(pick.q) + '</b>',
    'Arre thoda confuse ho gayi! Ek chhoti si cheez bata do:<br><b>' + esc(pick.q) + '</b>'
  )
    + '<div class="cfilms">'
    + Object.keys(pick.map).map(function(k){
        return '<button class="cpill" data-evo="' + esc(k) + '">' + esc(k) + '</button>';
      }).join('')
    + '<button class="cpill" data-evo="skip">chhodo</button></div>');

  setTimeout(function(){
    const box = document.getElementById('chatLog');
    if(!box) return;
    box.querySelectorAll('[data-evo]').forEach(function(b){
      b.onclick = function(){
        const ans = b.getAttribute('data-evo');
        if(ans === 'skip'){
          chatSay('pari', voiceLine('Theek hai. Kabhi bhi poochho.', 'Koi baat nahi, jab mann kare poochh lena! 😊'));
          return;
        }
        const rec = pick.map[ans] || {};
        const k = learnKey(original);
        const learned = { m: rec.m || [], g: [], t: [], min: rec.min || 0, lang: rec.lang || '' };
        LEARN[k] = Object.assign(LEARN[k] || { f: null, c: [], n: 0 }, { evo: learned });
        learnSave();
        EVO.gain = (EVO.gain || 0) + 1;
        evoSave();

        // answer the original phrase with what was just learned
        const spec = { moods: learned.m, minutes: learned.min, lang: learned.lang || '', avoid: [...watched] };
        let picks = smartPick(spec, 6);
        if(!picks.length) picks = smartPick({ moods: learned.m, lang: learned.lang || '', avoid: [...watched] }, 6);

        chatSay('pari', voiceLine('Ab samajh gaya. Ye dekh sakte ho:', 'Ab pakad liya! 😄 Ye lo tumhare liye:'),
          picks.map(function(d){ return d.t; }));
        if(picks.length) CHAT_LAST = { title: picks[0].t, list: picks.map(function(d){ return d.t; }), querySpec: spec, shown: picks.map(function(d){ return d.t; }) };
        paintEvo();
        if(typeof paintLearnCount === 'function') paintLearnCount();
      };
    });
  }, 60);
}

/* what it has picked up, shown so the growth is not just a claim */
function evoSummary(){
  const missed = Object.keys(EVO.miss || {}).length;
  const learned = Object.keys(LEARN || {}).length;
  const gained = EVO.gain || 0;
  if(!missed && !gained && !learned) return '';
  const bits = [];
  if(learned) bits.push(learned + ' phrases yaad hain');
  if(gained) bits.push(gained + ' jawab tumne sikhaye');
  if(missed) bits.push(missed + ' sawaal abhi bhi miss ho rahe hain');
  return bits.join(' · ');
}

/* the old paintEvo wrote into the header, which is now one compact line. It hands the sentence over
   instead, and the header shows it when tapped. */
function paintEvo(){
  const box = document.getElementById('evoStats');
  if(!box || box.hidden) return;
  const s = evoSummary();
  box.textContent = s;
}

/* ================= sharded knowledge =================
   One file of forty-one thousand answers is 1.4 MB gzipped, and until all of it arrives the chat can
   answer nothing. Split, the first answer needs 49 KB: the short chat and mood triggers are their own
   shard and load immediately, and the five catalogue shards arrive in the background while the person is
   already talking.
   The index is rebuilt as each shard lands, so an answer that could not be found a second ago can be found
   now. The single-file path is kept as a fallback for an older deployment. */
const SHARD_BASE = 'data/pari-kb';
let SHARD_STATE = { manifest: null, loaded: [], total: 0, rows: 0, done: false };

async function fetchShard(name){
  try{
    const r = await fetch(SHARD_BASE + '/' + name, { cache: 'force-cache' });
    if(!r.ok) return null;
    return JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
  }catch(e){ return null; }
}

function addToKB(rows){
  if(!rows || !rows.length) return 0;
  const seen = new Set(KB.map(function(x){ return String(x.q || '').toLowerCase().trim(); }));
  let n = 0;
  for(const r of rows){
    const q = String(r.q || '').trim();
    if(!q) continue;
    const k = q.toLowerCase();
    if(seen.has(k)) continue;
    seen.add(k);
    KB.push({ q: q, a: String(r.a || ''), k: (r.kw || r.k || []).map(function(x){ return String(x).toLowerCase(); }),
              cat: r.cat || '' });
    n++;
  }
  if(n){ KB_INDEX = null; KB_IDF = null; TRI_INDEX = null; }   // the index is stale now
  return n;
}

let REVIEWS_KB = [];
function matchReviewKB(text){
  if(!REVIEWS_KB.length) return null;
  const raw = String(text || '').toLowerCase();
  if(!/\b(review|kaisi|kaisa|verdict|worth|dekhun|dekhu|dekhni|bakwas|hit ya flop|rating)\b/.test(raw)) return null;
  const q = raw.replace(/\b(movie|film|series|web series|show|review|verdict|kaisi|kaisa|hai|h|worth|watching|dekhun|dekhu|dekhni|chahiye|batao|bata|please|plz|ya|or|hit|flop|bakwas|rating|ki|ka|ke|the|a|an|is|it|good|bad)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if(q.length < 3) return null;
  let best = null, bestScore = 0;
  for(const r of REVIEWS_KB){
    const rq = String(r.q || '').toLowerCase();
    const kws = (r.kw || r.k || []).map(x => String(x).toLowerCase());
    if(rq.indexOf(q) >= 0){
      const sc = q.length / Math.max(1, rq.length) + 1;
      if(sc > bestScore){ bestScore = sc; best = r; }
      continue;
    }
    const toks = q.split(' ').filter(w => w.length >= 3);
    if(!toks.length) continue;
    let hit = 0;
    for(const w of toks){
      if(rq.indexOf(w) >= 0 || kws.some(k => k === w || k.indexOf(w) >= 0)) hit++;
    }
    const sc = hit / toks.length;
    if(sc >= 0.75 && sc > bestScore){ bestScore = sc; best = r; }
  }
  return best ? { q: best.q || '', a: String(best.a || ''), cat: best.cat || 'review' } : null;
}

async function loadKB(){
  if(KB && KB.length) return KB;
  if(KB_LOADING){
    /* a load is already running — the boot timer starts one. Returning null here handed the caller an
       empty KB, so a chatty question asked in the first second got film picks instead of its answer. */
    for(let i = 0; i < 80 && KB_LOADING; i++) await new Promise(function(r){ setTimeout(r, 100); });
    return (KB && KB.length) ? KB : null;
  }
  KB_LOADING = true;
  KB = [];
  loadPariVoice();

  try{
    /* manifest.json is plain JSON, not gzipped — the shard fetcher would try to gunzip it and fail */
    let manifest = null;
    try{
      const r = await fetch(SHARD_BASE + '/manifest.json', { cache: 'no-cache' });
      if(r.ok) manifest = await r.json();
    }catch(e){}

    if(manifest && manifest.shards && manifest.shards.length){
      SHARD_STATE.manifest = manifest;
      SHARD_STATE.total = manifest.shards.length;
      SHARD_STATE.rows = manifest.totalRows || 0;

      // the instant shard first — this is what makes the chat usable immediately
      const first = manifest.shards.filter(function(s){ return s.loadMode === 'instant'; })[0] || manifest.shards[0];
      const rows = await fetchShard(first.file);
      if(rows){ addToKB(rows); SHARD_STATE.loaded.push(first.file); }

      /* film verdicts read out of Hindi review transcripts — lives directly in data/, not data/pari-kb/. */
      try{
        const rvResp = await fetch('data/pari_reviews_kb.json.gz', { cache: 'force-cache' });
        if(rvResp && rvResp.ok){
          const rv = JSON.parse(await _gzText(new Uint8Array(await rvResp.arrayBuffer())));
          const rvList = Array.isArray(rv) ? rv : ((rv && rv.items) || []);
          if(rvList.length){ REVIEWS_KB = rvList; addToKB(rvList); }
        }
      }catch(e){}

      // the rest in the background, one at a time, only when the browser is idle
      const rest = manifest.shards.filter(function(s){ return s !== first; });
      /* a plain timeout, not requestIdleCallback: idle callbacks can be starved indefinitely on a busy
         page, and the whole point is that these arrive without holding anything up */
      const wait = function(ms){ return new Promise(function(res){ setTimeout(res, ms); }); };

      (async function(){
        for(const s of rest){
          await wait(400);
          const more = await fetchShard(s.file);
          if(more){ addToKB(more); SHARD_STATE.loaded.push(s.file); }
        }
        SHARD_STATE.done = true;
      })();

      KB_LOADING = false;
      return KB;
    }
  }catch(e){}

  // fallback: the single file, for an older deployment
  try{
    const [hand, auto, rv] = await Promise.all([loadKBFile('pari_kb.json.gz'), loadKBFile('pari_kb_auto.json.gz'), loadKBFile('pari_reviews_kb.json.gz')]);
    if(rv && rv.length) REVIEWS_KB = rv;
    addToKB(hand); addToKB(auto); addToKB(rv);
  }catch(e){}
  KB_LOADING = false;
  return KB;
}

/* ---- an actor's best five ----
   The catalogue knows who is in what and what each film is rated. Put together, that answers the question
   people actually have when they open an actor: of everything this person has done, what should I watch
   first. Sorted by rating with a vote floor, because one enthusiastic vote is not a recommendation. */
function actorBest(name, limit){
  const want = String(name || '').toLowerCase().trim();
  if(!want || !DATA.length) return [];
  const out = [];
  for(const d of DATA){
    const cast = d.cast || d.a || [];
    if(!cast.length) continue;
    let hit = false;
    for(const c of cast){
      const s = String(c).toLowerCase();
      if(s === want || s.indexOf(want) >= 0){ hit = true; break; }
    }
    if(!hit) continue;
    const r = Number(d.irt || d.rtg || 0);
    const v = Number(d.ivot || d.vot || 0);
    if(r < 6.5 || v < 50) continue;          // a film nobody rated is not a best film
    out.push(d);
  }
  /* strictly by rating, votes only breaking a tie — a list headed 8.4, 8.1, 8.2 looks broken even when
     the ordering has a reason */
  out.sort(function(a, b){
    const ra = Number(a.irt || 0), rb = Number(b.irt || 0);
    if(rb !== ra) return rb - ra;
    return Number(b.ivot || 0) - Number(a.ivot || 0);
  });
  // one entry per title, in case the same film appears twice
  const seen = new Set(), final = [];
  for(const d of out){
    const k = ixNorm(d.t) + '|' + (d.y || '');
    if(seen.has(k)) continue;
    seen.add(k); final.push(d);
    if(final.length >= (limit || 5)) break;
  }
  return final;
}

function actorBestHtml(name){
  const best = actorBest(name, 5);
  if(!best.length) return '';
  return '<div class="bestbox"><div class="besth">Unki 5 sabse achhi films</div>'
    + best.map(function(d, i){
        return '<button class="bestrow" data-bestopen="' + esc(d.t) + '">'
          + '<span class="bestn">' + (i + 1) + '</span>'
          + '<span class="bestt">' + esc(dispTitle(d.t)) + (d.y ? ' <i>' + esc(String(d.y)) + '</i>' : '') + '</span>'
          + '<span class="bestr">★ ' + esc(String(d.irt || '—')) + '</span>'
          + '</button>';
      }).join('')
    + '</div>';
}

/* ---- the same answer, without the opening line ----
   The master pack rewrote every answer in Pari's voice, so most now open with a chatty line before the
   content: "Us title se dil nahi bhara na? Same feel wale gems ready hain! ✨ If you enjoyed 3 Idiots...".
   A Neutral switch that only changed the greeting while every answer stayed chatty would be a switch that
   does nothing.
   So the opener is stripped when the voice is neutral. The rule is deliberately narrow: only a leading
   sentence that ends in ! or ? AND carries an emoji is removed. A first sentence without an emoji is
   content, and cutting it would lose information. */
const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
const EMOJI_LEAD_RE = /^(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]|[!?.:·—\-\s])+/u;
const CHATTY_COLON_RE = /(?:layi hoon|deti hoon|yeh lo|yeh dekho|suno:|lineup ready|cheat-sheet|papa-mummy|vibe set|safe & superhit|banger choice)/i;

function neutralise(text){
  const s = String(text || '');
  if(!s) return s;
  // strip leading conversational openers ending in !, ?, or : (with emoji or clear Hinglish intro cues)
  const bang = s.match(/^([^.!?\n]{1,130}?[!?])\s*/);
  const colon = s.match(/^([^\n:]{1,150}:)\s*/);
  const m = (bang && (!colon || bang[0].length <= colon[0].length)) ? bang : (colon || bang);
  if(!m) return s;
  const first = m[1];
  const isColon = first.endsWith(':');
  const opening = s.slice(0, 160);
  if(!EMOJI_RE.test(opening) && !(isColon && CHATTY_COLON_RE.test(first))) return s;
  if(first.length > (isColon ? 150 : 130)) return s;
  const rest = s.slice(m[0].length).replace(EMOJI_LEAD_RE, '').trim();
  if(rest.length < 40) return s;           // do not strip an answer down to nothing
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/* ---- the same answer, said differently ----
   Asked the same thing twice, Pari answered with the same sentence twice. A few openers, chosen so they
   are not already the first word, break that without inventing anything new. */
const VARY_OPENERS = ['Dekho, ', 'Suno, ', 'Ek baat batao — ', 'Seedhi baat hai, ', 'Sach kahun to, '];
let LAST_ANSWER = '';

function varyAnswer(text){
  const t = String(text || '');
  if(!t) return t;
  if(t !== LAST_ANSWER){ LAST_ANSWER = t; return t; }
  const pick = VARY_OPENERS[Math.floor(Math.random() * VARY_OPENERS.length)];
  LAST_ANSWER = pick + t;
  return pick + t.charAt(0).toLowerCase() + t.slice(1);
}

function voiceAnswer(text){
  return pariVoice() === 'chatty' ? String(text || '') : neutralise(text);
}

function voiceLine(neutralText, chattyText){
  return pariVoice() === 'chatty' ? chattyText : neutralText;
}

/* ================= two voices, one switch =================
   The file now carries answers in a warm, teasing voice alongside the neutral ones, and the two do not
   agree about how Pari should sound. Rather than pick for everyone, the person picks: a switch in the
   panel, remembered on the device, and the greeting follows it.
   Neutral is the default because this is a film catalogue and most people came for a film. */
function pariVoice(){
  try{ return localStorage.getItem('filmiset_voice_style') || 'neutral'; }catch(e){ return 'neutral'; }
}
function setPariVoice(v){
  const next = v === 'chatty' ? 'chatty' : 'neutral';
  const prev = pariVoice();
  try{ localStorage.setItem('filmiset_voice_style', next); }catch(e){}
  paintVoiceSwitch();
  /* the switch used to drop a message into the chat log every time it was tapped, so the window opened
     with two bubbles and no answer in either. The switch itself shows which mode is on. */
  if(next !== prev && typeof toast === 'function'){
    toast(next === 'chatty' ? 'Chatty mode on' : 'Neutral mode on');
  }
}

/* the same four windows, said two ways */
function greetReply(){
  const p = istParts();
  const g = greetingFor(p);
  const hh = p.h % 12 === 0 ? 12 : p.h % 12;
  const clock = hh + ':' + String(p.m).padStart(2, '0') + (p.h < 12 ? ' AM' : ' PM');
  const chatty = pariVoice() === 'chatty';


  let out;
  if(chatty){
    const lines = {
      morning: 'Subah ho gayi aur tum ab tak aaye nahi the! ☀️ Chai pakdo, main movies laati hoon — bolo kya mood hai?',
      afternoon: 'Arre wah, dopahar mein yaad aayi meri! 😄 Batao — hasi chahiye ya kuch dimaag hilane wala?',
      evening: 'Shaam ho gayi aur main kabse wait kar rahi thi! 🌇 Aaj ka plan kya hai — chill ya thriller?',
      night: 'Itni raat ko jaag rahe ho? 🌙 Koi na, main bhi jaag rahi hoon. Bolo — halki cheez ya kuch darawni?'
    };
    const key = p.h >= 5 && p.h < 12 ? 'morning' : p.h < 16 ? 'afternoon' : p.h < 20 ? 'evening' : 'night';
    out = lines[key];
  } else {
    out = g.emoji + ' <b>' + g.hi + '</b> — ' + g.en + ', ' + clock + ' IST.<br>' + esc(g.tip);
  }

  /* no films under a greeting. "hi" got three unasked titles — a Turkish film, a Turkish series and an
     Australian one — which read as a broken answer rather than a hello. */
  chatSay('pari', out, [], 'Greeting');
  return true;
}

