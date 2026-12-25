/* FilmiSet — 10-core.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
let FILMO = null, FILMO_LOADING = false;
/* ---- actors and cast ----
   Two bucket sets on Cloudflare, keyed by the last two digits of the IMDb id, same as everything
   else here:
     act_<XX>.json.gz   {nconst: [name, birthYear, [[titleId, title, year, rating, votes], ...]]}
     cast_<XX>.json.gz  {titleId: [[nconst, name, role], ...]}
   A page fetches one of each, a few hundred KB, and both are cached after the first open. */
/* Each kind of data lives in its own Cloudflare Pages project. A Pages deployment replaces the whole
   site, so while every workflow deployed into one project, each run deleted the files the others had
   just uploaded — episodes wiped actors, the catalogue rebuild wiped the posters, and the site slowly
   emptied itself. Separate projects cannot touch each other. */
const ACT_BASE = 'https://filmiset-act.pages.dev/';
const ACT_CACHE = {}, CAST_CACHE = {};

function idBucket(id){
  const k = String(id || '').replace(/^(tt|nm)0*/, '');
  if(!/^\d+$/.test(k)) return null;
  return ('0' + (parseInt(k, 10) % 100)).slice(-2);
}
async function loadActBucket(id){
  const b = idBucket(id);
  if(!b) return null;
  if(ACT_CACHE[b]) return ACT_CACHE[b];
  try{
    const r = await fetch(ACT_BASE + 'act/act_' + b + '.json.gz');
    if(!r.ok) return null;
    ACT_CACHE[b] = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return ACT_CACHE[b];
  }catch(e){ return null; }
}
async function loadCastBucket(id){
  const b = idBucket(id);
  if(!b) return null;
  if(CAST_CACHE[b]) return CAST_CACHE[b];
  try{
    const r = await fetch(ACT_BASE + 'cast/cast_' + b + '.json.gz');
    if(!r.ok) return null;
    CAST_CACHE[b] = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return CAST_CACHE[b];
  }catch(e){ return null; }
}
/* the people in a title, as [{n, name, role}] */
async function castFor(id){
  const m = await loadCastBucket(id);
  if(!m) return null;
  const key = String(id || '').replace(/^tt0*/, '');
  const rows = m[key];
  if(!rows) return null;
  return rows.map(function(r){ return {n: r[0], name: r[1], role: r[2]}; });
}
/* one person: name, birth year, and their films */
async function actorFor(nconst){
  const m = await loadActBucket(nconst);
  if(!m) return null;
  const key = String(nconst || '').replace(/^nm0*/, '');
  const v = m[key];
  if(!v) return null;
  return {n: key, name: v[0], birth: v[1], films: v[2] || []};
}

/* ---- filmography, from the buckets instead of the old single file ---- */
function filmoFromActor(a){
  if(!a || !a.films || !a.films.length) return null;
  const films = a.films.map(function(f){
    return {t: f[1], y: f[2], r: (f[3] || 0) / 10, v: f[4] || 0, id: 'tt' + String(f[0]).padStart(7, '0')};
  });
  const years = films.map(function(f){ return f.y; }).filter(Boolean).sort(function(x, y){ return x - y; });
  const rated = films.filter(function(f){ return f.r; });
  const avg = rated.length ? (rated.reduce(function(s, f){ return s + f.r; }, 0) / rated.length) : 0;
  const genres = {};
  for(const f of films){
    const row = (DATA || []).find(function(d){ return d.id === f.id; });
    for(const g of (row && row.g) || []) genres[g] = (genres[g] || 0) + 1;
  }
  return {
    n: films.length,
    first: years[0] || '', last: years[years.length - 1] || '',
    avg: avg ? avg.toFixed(1) : '',
    range: Object.keys(genres).length,
    genres: genres, films: films
  };
}

function loadFilmography(){
  if(FILMO) return Promise.resolve(FILMO);
  return Promise.resolve({});
}

function actorHref(name){ return '#a=' + encodeURIComponent(name); }
let _actorSeq = 0;
/* a small inline view for people who are already on the page */
function showActor(name, nconst){
  const pop=document.getElementById('actorPop');
  if(!pop) return;
  const seq = ++_actorSeq;
  pop.hidden=false; pop.dataset.who=name;
  try{ history.pushState({panel:'actor'}, '', '#a=' + encodeURIComponent(name)); }catch(e){}
  const head = pop.querySelector('.ap-name');
  head.textContent = name;
  const bodyRoot = pop.querySelector('.ap-body');
  bodyRoot.innerHTML = '<div id="apWiki"></div><div id="apBest"></div><div id="apFilmo"><p class="ap-load">Loading…</p></div>';
  (async function(){
    /* resolve nconst from PEOPLE by exact name when caller only had a display name */
    let resolvedId = nconst || '';
    if(typeof loadPeople === 'function'){
      const applyPeople = function(){
        if(seq !== _actorSeq) return;
        if(!resolvedId && PEOPLE){
          const low = String(name || '').toLowerCase().trim();
          for(const k in PEOPLE){
            if(PEOPLE[k] && String(PEOPLE[k].n || '').toLowerCase().trim() === low){ resolvedId = k; break; }
          }
        }
        const bestEl = document.getElementById('apBest');
        const wikiEl = document.getElementById('apWiki');
        if(wikiEl){
          const panel = peoplePanel(resolvedId);
          if(panel) wikiEl.innerHTML = panel;
        }
        if(bestEl){
          const bestH = actorBestHtml(name);
          if(bestH){
            bestEl.innerHTML = bestH;
            bestEl.querySelectorAll('[data-bestopen]').forEach(function(b){
              b.onclick = function(){
                const t = b.getAttribute('data-bestopen');
                const d = DATA.find(function(x){ return x.t === t; });
                if(d){ pop.hidden = true; openModal(d); }
              };
            });
          }
        }
      };
      if(!resolvedId){
        try{ await loadPeople(); }catch(e){}
        applyPeople();
      } else {
        loadPeople().then(applyPeople).catch(function(){});
      }
    }
    const who = resolvedId ? await actorFor(resolvedId) : null;
    if(seq !== _actorSeq) return;
    const filmoEl = document.getElementById('apFilmo');
    if(!filmoEl) return;
    const a = who ? filmoFromActor(who) : null;
    if(!a){
      const bestFallback = (typeof actorBestHtml === 'function') ? actorBestHtml(name) : '';
      filmoEl.innerHTML = (bestFallback && !(document.getElementById('apBest') || {}).innerHTML ? bestFallback : '')
        + '<p>Is actor ki poori IMDb filmography abhi available nahi hai.</p>'
        + '<p class="ap-note">Ye list IMDb ke public bulk files se aati hai, kisi API se nahi.</p>';
      return;
    }
    const decades={};
    a.films.forEach(f=>{ if(f.y) { const d=Math.floor(f.y/10)*10; decades[d]=(decades[d]||0)+1; } });
    const topGenres=Object.entries(a.genres||{}).slice(0,6);
    const maxD=Math.max(1,...Object.values(decades));
    if(resolvedId && typeof personFor === 'function'){
      (async function(){
        try{
          const pp = await personFor(resolvedId);
          if(!pp || seq !== _actorSeq) return;
          if(pp.i){
            const u = safeUrl(pp.i);
            if(u){
              head.insertAdjacentHTML('afterbegin', '<img src="' + esc(u) + '" alt="" '
                + 'style="width:56px;height:56px;border-radius:50%;object-fit:cover;margin-right:10px;vertical-align:middle" '
                + 'onerror="this.remove()">');
            }
          }
          const wikiEl = document.getElementById('apWiki');
          if(wikiEl){
            let extra = '';
            const gl = (typeof personLine === 'function') ? personLine(resolvedId) : null;
            if(gl && gl.h) extra += '<p class="gemwhy h" style="margin-top:0">' + esc(gl.h) + '</p>';
            if(gl && gl.d) extra += '<p class="gemwhy">' + esc(gl.d) + '</p>';
            if(pp.d) extra += '<p class="ap-note" style="margin:0 0 8px">' + esc(pp.d) + '</p>';
            if(pp.b){
              const d2 = new Date(pp.b + 'T00:00:00');
              if(!isNaN(d2)){
                const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
                const mons = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
                extra += '<p class="ap-note" style="margin:0 0 8px">Born '
                  + days[d2.getDay()] + ' ' + d2.getDate() + ' ' + mons[d2.getMonth()] + ' ' + d2.getFullYear()
                  + '</p>';
              }
            }
            if(extra) wikiEl.insertAdjacentHTML('afterbegin', extra);
          }
        }catch(e){}
      })();
    }
    filmoEl.innerHTML =
      '<div class="ap-stats">'
      + '<div><b>'+(a.n||0)+'</b><span>titles</span></div>'
      + '<div><b>'+esc(String(a.first||'—'))+'–'+esc(String(a.last||'—'))+'</b><span>years</span></div>'
      + '<div><b>'+esc(String(a.avg||'—'))+'</b><span>avg rating</span></div>'
      + '<div><b>'+(a.range||0)+'</b><span>genres (range)</span></div>'
      + '</div>'
      + '<h6 class="ap-h">Timeline</h6>'
      + Object.keys(decades).sort().map(d=>'<div class="ap-bar"><i>'+esc(d)+'s</i>'
          + '<span style="width:'+Math.round(decades[d]/maxD*100)+'%"></span><em>'+decades[d]+'</em></div>').join('')
      + '<h6 class="ap-h">Genres played</h6>'
      + '<div class="ap-chips">'+topGenres.map(([g,n])=>'<span class="pill">'+esc(g)+' <b>'+n+'</b></span>').join('')+'</div>'
      + '<h6 class="ap-h">Kinds of role</h6>'
      + '<div class="ap-chips">'+Object.entries(a.kinds||{}).map(([k,n])=>'<span class="pill">'+esc(k)+' <b>'+n+'</b></span>').join('')+'</div>'
      + (a.best?'<h6 class="ap-h">Best rated</h6><p>'+esc(a.best)+'</p>':'')
      + ((a.under&&a.under.length)?'<h6 class="ap-h">Underrated (well rated, few votes)</h6><p>'+a.under.map(esc).join(' · ')+'</p>':'')
      + '<h6 class="ap-h">All titles</h6>'
      + '<div class="ap-list">'+a.films.slice(0,60).map(f=>
          '<button class="ap-item" data-open-title="'+esc(f.t)+'">'
          + '<span class="ap-t">'+esc(f.t)+'</span>'
          + '<span class="ap-y">'+esc(String(f.y||''))+(f.r?' · ★'+esc(Number(f.r).toFixed(1)):'')+'</span></button>').join('')+'</div>'
      + '<p class="ap-note">Data: IMDb bulk files. Hit/flop figures, where shown, are estimates.</p>';
  })();
}
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-actor]');
  if(a){ e.preventDefault(); showActor(a.dataset.actor, a.dataset.nconst || ''); return; }
  const o=e.target.closest('[data-open-title]');
  if(o){ const t=o.dataset.openTitle;
    const d=(DATA||[]).find(x=>String(x.t).toLowerCase()===String(t).toLowerCase());
    if(d){ const ap=document.getElementById('actorPop'); if(ap) ap.hidden=true; openModal(d); }
    return; }
  const c=e.target.closest('#actorClose');
  if(c){ const ap=document.getElementById('actorPop'); if(ap) ap.hidden=true; return; }
});

/* ================= smart collections =================
   Two lists the data can honestly support. Anything needing critic scores or a hand tag is not
   here, because we do not have those. */
function collectionFloppedLoved(){
  return (DATA||[]).filter(d=>{
    const r=Number(d.irt||0), v=Number(d.ivot||0);
    return r>=7.5 && v>=500 && v<25000;      // loved, but not widely seen
  }).sort((a,b)=>(b.irt||0)-(a.irt||0));
}
function collectionUnderrated(){
  return (DATA||[]).filter(d=>{
    const r=Number(d.irt||0), v=Number(d.ivot||0);
    return r>=7.0 && v>=200 && v<5000;
  }).sort((a,b)=>(b.irt||0)-(a.irt||0));
}

/* ================= plan my evening =================
   The user gives a window and gets titles that actually fit, with the leftover time stated. */
function planEvening(minutes){
  const pool=(DATA||[]).filter(d=>d.rt && d.rt>=40 && d.status!=='upcoming');
  if(!pool.length) return {plan:[], left:minutes};
  const plan=[]; let left=minutes;
  const shorts=pool.filter(d=>d.rt<=45).sort((a,b)=>b.rt-a.rt);
  const longs =pool.filter(d=>d.rt>45 && d.rt<=left).sort((a,b)=>b.rt-a.rt);
  // a short first if one fits alongside a feature, else the longest feature that fits
  const bestShort = shorts.find(s=>left-s.rt>=70);
  if(bestShort){ plan.push(bestShort); left-=bestShort.rt; }
  const feat = longs.filter(d=>d.rt<=left).sort((a,b)=>b.rt-a.rt)[0];
  if(feat){ plan.push(feat); left-=feat.rt; }
  if(!plan.length){ const any=pool.filter(d=>d.rt<=minutes).sort((a,b)=>b.rt-a.rt)[0]; if(any){ plan.push(any); left-=any.rt; } }
  return {plan, left};
}
function icsFor(d){
  const dt=new Date(); dt.setDate(dt.getDate()+((5-dt.getDay()+7)%7));   // next Friday
  dt.setHours(20,0,0,0);
  const end=new Date(dt.getTime()+(Number(d.rt||120)+15)*60000);
  const f=x=>x.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FilmiSet//EN','BEGIN:VEVENT',
    'UID:'+Date.now()+'@filmiset','DTSTAMP:'+f(new Date()),'DTSTART:'+f(dt),'DTEND:'+f(end),
    'SUMMARY:'+String(d.t||'').replace(/[,;]/g,' '),
    'DESCRIPTION:FilmiSet pick'+(d.y?' ('+d.y+')':''),
    'END:VEVENT','END:VCALENDAR'].join('\r\n');
  const url=URL.createObjectURL(new Blob([body],{type:'text/calendar'}));
  const a=document.createElement('a'); a.href=url; a.download='filmiset-'+(String(d.t||'pick').toLowerCase().replace(/[^a-z0-9]+/g,'-'))+'.ics';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function topTenCard(){
  const picks=(DATA||[]).slice(0,10);
  if(!picks.length) return;
  const W=1080,H=1350, c=document.createElement('canvas'); c.width=W; c.height=H;
  const x=c.getContext('2d');
  x.fillStyle='#150a11'; x.fillRect(0,0,W,H);
  const g=x.createLinearGradient(0,0,W,H); g.addColorStop(0,'rgba(255,105,165,.35)'); g.addColorStop(1,'rgba(190,110,255,.18)');
  x.fillStyle=g; x.fillRect(0,0,W,H);
  x.fillStyle='#ffeef6'; x.font='bold 62px Georgia,serif'; x.fillText('My Top 10',60,110);
  x.fillStyle='#ff6f9c'; x.font='30px Georgia,serif'; x.fillText('FilmiSet',60,160);
  x.font='30px system-ui,sans-serif';
  picks.forEach((d,i)=>{
    const y=250+i*105;
    x.fillStyle='rgba(255,255,255,.06)'; x.fillRect(50,y-46,W-100,88);
    x.fillStyle='#ff9ec4'; x.font='bold 34px Georgia,serif'; x.fillText(String(i+1).padStart(2,'0'),72,y+8);
    x.fillStyle='#ffeef6'; x.font='32px system-ui,sans-serif';
    let t=String(d.t||''); if(t.length>34) t=t.slice(0,33)+'…';
    x.fillText(t,150,y+8);
    x.fillStyle='#d8a8c0'; x.font='22px system-ui,sans-serif';
    x.fillText([d.y,(d.irt?'★'+d.irt:'')].filter(Boolean).join(' · '),W-260,y+8);
  });
  x.fillStyle='#ac7e96'; x.font='22px system-ui,sans-serif'; x.fillText(location.host + location.pathname.replace(/\/$/,''), 60, H-50);
  c.toBlob(b=>{ const url=URL.createObjectURL(b); const a=document.createElement('a');
    a.href=url; a.download='filmiset-top10.png'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),5000); });
}
/* ---- the search hint cycles through real examples, so the bar teaches by showing ----
   One long clipped sentence told nobody anything. Four short lines, each a thing the site can
   actually answer, rotate while the box is empty. */
const SEARCH_HINTS = [
  'Search a film… try "3 Idiots"',
  'Try "top 5 hindi"',
  'Try "gujarati comedy"',
  'Try "netflix thriller"',
  'Try "akela hoon kuch calm"',
  'Try "8+ rating wali film"',
];
(function rotateHints(){
  const q=document.getElementById('q'); if(!q) return;
  let i=0;
  const tick=()=>{
    if(document.activeElement===q || q.value){ setTimeout(tick,2600); return; }
    q.setAttribute('placeholder', SEARCH_HINTS[i % SEARCH_HINTS.length]);
    i++;
    setTimeout(tick, 2600);
  };
  setTimeout(tick, 1200);
})();

/* ---- a small cache so a repeat visit does not re-download the little files ----
   Only files under ~400 KB are kept: localStorage is about 5 MB in total, and the poster map
   alone would blow through it. The version comes from the page itself, so a new build always
   re-fetches. */
/* read from the page instead of typed here. The comment above this line already claimed it came from the
   page; it was hardcoded, and a stale version means a new build keeps serving the old cached copy. */
const CACHE_VER = (document.querySelector('meta[name="build"]')?.content || '2026-12-21').slice(0, 40);   /* bump this when the data shape changes */
function cachedJson(url){
  const small = /mood_tags|situations|reel_favourites|poster_index|watch_order|yt_channels|free_youtube/.test(url);
  if(!small) return null;
  try{
    const raw = localStorage.getItem('fs:'+CACHE_VER+':'+url);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return null;
}
function rememberJson(url, data){
  const small = /mood_tags|situations|reel_favourites|poster_index|watch_order|yt_channels|free_youtube/.test(url);
  if(!small) return;
  try{ localStorage.setItem('fs:'+CACHE_VER+':'+url, JSON.stringify(data)); }catch(e){}
  try{  // and clear out older versions so the quota does not creep up
    for(let i=localStorage.length-1;i>=0;i--){
      const k=localStorage.key(i);
      if(k && k.indexOf('fs:')===0 && k.indexOf('fs:'+CACHE_VER+':')!==0) localStorage.removeItem(k);
    }
  }catch(e){}
}



const CATS = {
  'gujarati-movie':  {label:'Gujarati Movies',        color:'#e8a33d'},
  'gujarati-natak':  {label:'Gujarati Natak',          color:'#d97706'},
  'marathi':         {label:'Marathi',                 color:'#f59e0b'},
  'bengali':         {label:'Bengali',                 color:'#0ea5e9'},
  'tamil':           {label:'Tamil',                   color:'#dc2626'},
  'telugu':          {label:'Telugu',                  color:'#b91c1c'},
  'malayalam':       {label:'Malayalam',               color:'#059669'},
  'kannada':         {label:'Kannada',                 color:'#ca8a04'},
  'punjabi':         {label:'Punjabi',                 color:'#db2777'},
  'odia':            {label:'Odia',                    color:'#ea580c'},
  'assamese':        {label:'Assamese',                color:'#0d9488'},
  'bhojpuri':        {label:'Bhojpuri',                color:'#a16207'},
  'regional':        {label:'Regional Cinema',         color:'#16a34a'},
  'hindi':           {label:'Bollywood',               color:'#c2410c'},
  'south-dubbed':    {label:'South · Hindi Dubbed',    color:'#65a30d'},
  'english-dubbed':  {label:'Hollywood',               color:'#0891b2'},
  'korean-dubbed':   {label:'Korean · Hindi Dubbed',   color:'#be123c'},
  'world-dubbed':    {label:'World · Hindi Dubbed',    color:'#7c3aed'},
  'documentary':     {label:'Documentaries',           color:'#0f766e'},
  'short':           {label:'Short Films',             color:'#9333ea'},
  'youtube-free':    {label:'Free on YouTube',         color:'#dc2626'},
  'anime':           {label:'Anime',                   color:'#a21caf'},
  'animation':       {label:'Animation',               color:'#1d4ed8'},
  'imdb':            {label:'IMDb catalogue',          color:'#64748b'},
};

const MOODS = ['Feel-Good','Comedy','Romantic','Thriller','Mystery','Action','Emotional','Horror','Nostalgic','Family'];

/* ---- tolerant search ----
   "breking bad" must still find "Breaking Bad": every word of the query has to match, but a
   word may be one letter off (two for long words) or be a prefix of a title word. */
function editLE(a, b, cap){
  const la = a.length, lb = b.length;
  if(Math.abs(la - lb) > cap) return false;
  let prev = Array.from({length: lb + 1}, (_, j) => j);
  for(let i = 1; i <= la; i++){
    const cur = [i];
    let best = i;
    for(let j = 1; j <= lb; j++){
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if(cur[j] < best) best = cur[j];
    }
    if(best > cap) return false;
    prev = cur;
  }
  return prev[lb] <= cap;
}
function fuzzyHit(title, q){
  const qs = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1);
  if(!qs.length) return true;
  const tw = String(title || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return qs.every(qw => {
    const cap = qw.length >= 7 ? 2 : 1;
    return tw.some(w => w.startsWith(qw) || editLE(w, qw, cap));
  });
}
/* the closest catalogue title to what was typed, for a "did you mean" hint */
function closestTitle(q){
  const qs = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if(!qs.length) return '';
  let best = '', bestScore = 99;
  for(const d of DATA){
    const tw = String(d.t || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    if(!tw.length) continue;
    let score = 0;
    for(const qw of qs){
      let m = 99;
      for(const w of tw){ if(w.startsWith(qw)){ m = 0; break; } m = Math.min(m, Math.abs(w.length - qw.length) + (editLE(w, qw, 2) ? 1 : 9)); }
      score += m;
    }
    if(score < bestScore){ bestScore = score; best = d.t; }
  }
  return bestScore <= 2 ? best : '';
}

/* Wikidata stores genres as long sentence-case labels — "Thriller television series",
   "Lgbt-related television series". Shorten them for display, and drop repeats that only
   differed by the suffix. Filtering still uses the raw genre strings. */
const GENRE_FIX = {'lgbt':'LGBT','lgbtq':'LGBTQ','sci fi':'Sci-Fi','film noir':'Film Noir','black and white':'B&W'};
function gLabel(g){
  let s = String(g == null ? '' : g).trim();
  if(!s) return '';
  s = s.replace(/\s*[-\u2013]?\s*(television series|tv series|web series|series|film|movie|picture)\s*$/i, '');
  s = s.replace(/[-\u2013]\s*related\s*$/i, '').trim();
  if(!s) return String(g).trim();
  const k = s.toLowerCase();
  if(GENRE_FIX[k]) return GENRE_FIX[k];
  return s.charAt(0).toUpperCase() + s.slice(1);
}
/* Wikidata sometimes stores a title entirely in CAPS ("JUJUTSU KAISEN"). Title-case it for
   display, but never touch real acronyms — only words of 5+ letters are changed, so RRR, KGF,
   OMG, DC, URI all stay as they are. The stored title is untouched, so search still works. */
const TITLE_ACRONYMS = new Set(['RRR','KGF','OMG','DC','MCU','DCEU','URI','ABCD','BTS','SOTY','TV','VFX','AI','RDX','PS','OK','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','USA','UK','FBI','CIA','NASA','IT','K','RK','SK','AR']);
const TITLE_SMALL = new Set(['OF','IN','ON','TO','A','AN','THE','AND','OR','FOR','IS','AT','BY','MY','WE','NO','UP','AS','FROM','WITH']);
function dispTitle(t){
  const s = String(t == null ? '' : t);
  if(/[a-z]/.test(s) || !/[A-Z]{5,}/.test(s)) return s;   // mixed case, or no long caps run
  // a colon or dash starts a new part, so its first word is capitalised again
  return s.split(/([:\u2013\u2014-])/).map(seg => {
    if(/^[:\u2013\u2014-]$/.test(seg)) return seg;
    let first = true;
    return seg.replace(/[A-Za-z][A-Za-z']*/g, w => {
      const u = w.toUpperCase(), wasFirst = first;
      first = false;
      if(TITLE_ACRONYMS.has(u)) return u;
      if(!wasFirst && TITLE_SMALL.has(u)) return u.toLowerCase();
      return u.charAt(0) + u.slice(1).toLowerCase();
    });
  }).join('');
}
function gList(d){
  const seen = new Set(), out = [];
  (d.g || []).forEach(x => {
    const l = gLabel(x), k = l.toLowerCase();
    if(l && !seen.has(k)){ seen.add(k); out.push(l); }
  });
  return out.slice(0, 3);
}

/* Moods are DERIVED from the genres every row already has, so the mood filter works for all
   2.4M IMDb rows too — not only the handful of curated titles that carry an explicit list.
   No external service, no key, instant. */
function moodOf(d){
  const out = new Set(d.m || []);
  const g = (d.g || []).map(x => String(x).toLowerCase());
  const has = k => g.some(x => x.includes(k));
  if(has('comedy')){ out.add('Comedy'); out.add('Feel-Good'); }
  if(has('romance') || has('romantic')) out.add('Romantic');
  if(has('thriller') || has('crime')) out.add('Thriller');
  if(has('mystery')){ out.add('Mystery'); out.add('Thriller'); }
  if(has('action') || has('adventure') || has('sci-fi') || has('fantasy') || has('science fiction')
     || has('superhero') || has('speculative') || has('thriller')) out.add('Action');
  if(has('horror')) out.add('Horror');
  if(has('family') || has('animation')) out.add('Family');
  if(has('drama') || has('war') || has('biography')) out.add('Emotional');
  if(has('history') || has('documentary') || has('western')) out.add('Nostalgic');
  if(has('music') || has('musical') || has('sport')) out.add('Feel-Good');
  return [...out];
}

