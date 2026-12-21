/* FilmiSet — 30-rails.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
function updateFilterCount(){
  const n = activeFilters().length;
  const c = document.getElementById('filterCount'); if(c) c.textContent = n ? n : '';
  const fb = document.getElementById('filtersBtn'); if(fb) fb.classList.toggle('on', n>0);
}
/* "Load more" */
document.addEventListener('click',e=>{
  if(e.target.closest('#moreBtn')){ shownLimit += PAGE; render(); }
});

/* ---- one-tap filter suggestions ----
   Each chip sets a whole filter combination, so a viewer does not have to hunt through the rail. */
const REGIONAL_CATS = ['regional','marathi','bengali','tamil','telugu','malayalam','kannada','punjabi',
                       'gujarati-movie','gujarati-natak','odia','assamese','bhojpuri'];
const QUICK = [
  {id:'month',   label:'\u{1F195} New this month', apply:s=>{ s.rel='month'; s.sort='new'; }},
  {id:'top',     label:'\u{1F525} Most popular',   apply:s=>{ s.rel='all'; s.sort='pop'; }},
  {id:'acclaim', label:'\u{1F3C6} 8+ rated',       apply:s=>{ s.minRating=8; s.rel='all'; }},
  {id:'hindi',   label:'\u{1F3AC} Hindi films',    apply:s=>{ s.cat=new Set(['hindi']); s.type=new Set(['Movie']); s.rel='all'; }},
  /* Gujarati, split by time — the same three questions anyone asks about a regional film: what came
     out this week, what is coming, and what exists already. A single "Gujarati" chip answered only
     the third, and left the first two buried behind the recency pills. */
  {id:'tip',     label:'\u{1F9E0} Naam yaad nahi aa raha', apply:s=>{ /* opens a dialog, not a filter */ }},
  {id:'import',  label:'\u{1F4E5} Import watch history', apply:s=>{ /* opens a dialog, not a filter */ }},
  {id:'mix',     label:'\u{1F3B2} Do cheezein milao',    apply:s=>{ /* opens a dialog, not a filter */ }},
  {id:'export',  label:'\u2B07\uFE0F Apni ratings export', apply:s=>{ /* downloads a file */ }},
  {id:'sharewl', label:'\u{1F517} Watchlist share karo',  apply:s=>{ /* opens a dialog */ }},
  {id:'lock',    label:'\u{1F512} Family lock (18+)',     apply:s=>{ /* opens a dialog */ }},
  {id:'offline', label:'\u{1F4E5} Offline ke liye save',   apply:s=>{ /* downloads files */ }},
  {id:'notify',  label:'\u{1F514} Release notifications',  apply:s=>{ /* asks permission */ }},
  {id:'learned', label:'\u{1F4E4} Seekha hua share karo',   apply:s=>{ /* downloads a file */ }},
  {id:'blend',   label:'\u{1F91D} Dost se blend karo',      apply:s=>{ /* opens a dialog */ }},
  {id:'guj_now', label:'\u{1F3AC} Gujarati \u2014 this week',  apply:s=>{ s.cat=new Set(['gujarati-movie','gujarati-natak']); s.rel='thisweek'; s.sort='new'; }},
  {id:'guj_up',  label:'\u{1F3AC} Gujarati \u2014 upcoming',   apply:s=>{ s.cat=new Set(['gujarati-movie','gujarati-natak']); s.rel='upcoming'; s.sort='new'; }},
  {id:'guj_all', label:'\u{1F3AC} Gujarati \u2014 all films',  apply:s=>{ s.cat=new Set(['gujarati-movie','gujarati-natak']); s.rel='all'; s.sort='new'; }},
  {id:'series',  label:'\u{1F4FA} Web series',     apply:s=>{ s.type=new Set(['Series']); s.rel='all'; }},
  {id:'short',   label:'\u{1F39E}\uFE0F Short films',    apply:s=>{ s.type=new Set(['Short']); s.rel='all'; }},
  {id:'regional',label:'\u{1F30F} Regional',       apply:s=>{ s.cat=new Set(REGIONAL_CATS); s.rel='all'; }},
  {id:'anime',   label:'\u{1F338} Anime',          apply:s=>{ s.cat=new Set(['anime']); s.rel='all'; }},
  {id:'natak',   label:'\u{1F3AD} Natak',          apply:s=>{ s.type=new Set(['Natak']); s.rel='all'; }},
  {id:'docs',    label:'\u{1F4DA} Documentaries',  apply:s=>{ s.cat=new Set(['documentary']); s.rel='all'; }},
  {id:'quick',   label:'\u23F1\uFE0F Under 2 hours',  apply:s=>{ s.rt='u120'; s.rel='all'; }},
  {id:'family',  label:'\u{1F46A} Family night',   apply:s=>{ s.company='family'; s.rel='all'; }},
];
function closeRailIfMobile(){
  try{ if(window.matchMedia('(max-width:980px)').matches && typeof closeFilters==='function') closeFilters(); }catch(e){}
}
(function buildQuickPicks(){
  const row=document.getElementById('quickPicks'); if(!row) return;
  QUICK.forEach(q=>{
    const b=document.createElement('button');
    b.className='qp'; b.dataset.qp=q.id; b.textContent=q.label; b.type='button';
    row.appendChild(b);
  });
  row.addEventListener('click',e=>{
    const b=e.target.closest('.qp'); if(!b) return;
    const spec=QUICK.find(q=>q.id===b.dataset.qp); if(!spec) return;
    /* the finder is a dialog, not a filter — it has nothing to apply to the grid */
    if(spec.id === 'tip'){ closeRailIfMobile(); openFinder(); return; }
    if(spec.id === 'import'){ closeRailIfMobile(); openImport(); return; }
    if(spec.id === 'mix'){ closeRailIfMobile(); openMixer(); return; }
    if(spec.id === 'export'){ closeRailIfMobile(); exportRatings(); return; }
    if(spec.id === 'sharewl'){ closeRailIfMobile(); shareWatchlist(); return; }
    if(spec.id === 'lock'){ closeRailIfMobile(); openLock(); return; }
    if(spec.id === 'offline'){ closeRailIfMobile(); saveOffline(); return; }
    if(spec.id === 'notify'){ closeRailIfMobile(); toggleNotify(); return; }
    if(spec.id === 'learned'){ closeRailIfMobile(); exportLearned(); return; }
    if(spec.id === 'blend'){ closeRailIfMobile(); shareBlend(); return; }
    clearAllFilters();
    spec.apply(state);
    if(typeof setPillRow==='function'){
      setPillRow('relRow','rel',state.rel); setPillRow('sortRow','sort',state.sort);
      setPillRow('rtRow','rt',state.rt); setPillRow('compRow','comp',state.company);
      setPillRow('catRow','cat','all'); setPillRow('typeRow','type','all');
    }
    document.querySelectorAll('#quickPicks .qp').forEach(p=>p.classList.remove('on'));
    b.classList.add('on');
    render(); closeRailIfMobile();
  });
})();




/* ---- Free on YouTube: official channels that legally publish full films ----
   Each chip opens a YouTube search scoped to that channel, so the link always lands on real
   content. No embeds and no piracy mirrors — only official uploaders and public-domain archives. */
let FREE_YT=[];
/* These two built YouTube *searches*, not links to the film, and a search for "X full movie"
   lands on whatever YouTube thinks is closest — a remake, a compilation, a fake upload. A wrong
   film is worse than no button. Removed; only links built from a real trailer id remain. */



/* ---- popular Indian YouTube channels & series ---- */

/* ---- Best of all time: Top 5 / 10 / 25 / 100 ---- */
const TOP_PICKS = [
  {id:'t5',   label:'\u{1F3C6} Top 5',        n:5},
  {id:'t10',  label:'\u{1F947} Top 10',       n:10},
  {id:'t25',  label:'\u2B50 Top 25',          n:25},
  {id:'t100', label:'\u{1F4AF} Top 100',      n:100},
  {id:'tm',   label:'\u{1F3AC} Top 10 films', n:10, type:'Movie'},
  {id:'ts',   label:'\u{1F4FA} Top 10 series',n:10, type:'Series'},
  {id:'gems', label:'\u{1F48E} Hidden gems',  gems:true},
];
(function buildTopPicks(){
  const row=document.getElementById('topPicks'); if(!row) return;
  TOP_PICKS.forEach(t=>{
    const b=document.createElement('button');
    b.className='qp'; b.dataset.tpn=t.id; b.type='button'; b.textContent=t.label;
    row.appendChild(b);
  });
  row.addEventListener('click',e=>{
    const b=e.target.closest('.qp'); if(!b) return;
    const spec=TOP_PICKS.find(t=>t.id===b.dataset.tpn); if(!spec) return;
    clearAllFilters();
    state.rel='all'; state.sort='rating';
    if(spec.n) state.topN=spec.n;
    if(spec.type) state.type=new Set([spec.type]);
    if(spec.gems) state.gemsMode=true;
    if(typeof setPillRow==='function'){
      setPillRow('relRow','rel','all'); setPillRow('sortRow','sort','rating');
      setPillRow('catRow','cat','all'); setPillRow('typeRow','type','all');
    }
    document.querySelectorAll('#topPicks .qp').forEach(p=>p.classList.remove('on'));
    b.classList.add('on');
    render(); closeRailIfMobile();
  });
})();

/* ---- OTT par dekho: one tap per platform ---- */
const OTT_PICKS = ['Netflix','Prime Video','JioHotstar','SonyLIV','ZEE5','Aha','Sun NXT',
                   'Hoichoi','MX Player','ShemarooMe','Apple TV+','Crunchyroll','JioCinema','YouTube'];
(function buildOttPicks(){
  const row=document.getElementById('ottPicks'); if(!row) return;
  OTT_PICKS.forEach(p=>{
    const b=document.createElement('button');
    b.className='qp'; b.dataset.ottp=p; b.type='button'; b.textContent=p;
    row.appendChild(b);
  });
  row.addEventListener('click',e=>{
    const b=e.target.closest('.qp'); if(!b) return;
    const p=b.dataset.ottp;
    clearAllFilters();
    state.ott=new Set([p]); state.rel='all';
    if(typeof setPillRow==='function'){ setPillRow('relRow','rel','all'); setPillRow('ottRow','ott','all'); }
    document.querySelectorAll('#ottPicks .qp').forEach(x=>x.classList.remove('on'));
    b.classList.add('on');
    render(); closeRailIfMobile();
  });
})();

/* ---- "You might also like" in the detail view ---- */
function recommendationsFor(cur, n){
  const cg = (cur.g||[]).map(x=>String(x).toLowerCase());
  const cy = Number(cur.y)||0;
  const scored=[];
  for(const d of DATA){
    if(d===cur || d.src==='youtube') continue;
    if(!d.t || d.t.toLowerCase()===String(cur.t||'').toLowerCase()) continue;
    const dg=(d.g||[]).map(x=>String(x).toLowerCase());
    let g=0; for(const x of dg) if(cg.indexOf(x)>=0) g++;
    if(!g && d.cat!==cur.cat) continue;
    const dy=Math.abs((Number(d.y)||0)-cy);
    const score = g*3 + (dy<=10?1:0) + Number(d.irt||d.rtg||0)*0.2 + (d.cat===cur.cat?0.5:0);
    scored.push([score,d]);
  }
  scored.sort((a,b)=>b[0]-a[0]);
  return scored.slice(0,n||4).map(x=>x[1]);
}

/* ---- keyboard shortcuts ---- */
window.addEventListener('keydown',e=>{
  const tag=(e.target.tagName||'').toLowerCase();
  const typing = tag==='input' || tag==='textarea' || tag==='select';
  if(e.key==='/' && !typing){ e.preventDefault(); const q=document.getElementById('q'); if(q){ q.focus(); q.select(); } return; }
  if(e.key==='Escape'){
    const mm=document.getElementById('modal');
    if(mm && !mm.hidden){ closeModal(); return; }
    const box=document.getElementById('sugg'); if(box) box.classList.remove('on');
    return;
  }
  if((e.key==='r'||e.key==='R') && !typing){
    const sb=document.getElementById('surpriseBtn'); if(sb) sb.click();
  }
});

/* ---- share just the watchlist ---- */
(function shareWatchlist(){
  const btn=document.getElementById('shareBtn'); if(!btn) return;
  btn.addEventListener('click',()=>{
    if(!watchlist || !watchlist.size) return;                 // the normal view-share handles the rest
    try{
      const ids=[...watchlist];
      const enc=btoa(unescape(encodeURIComponent(JSON.stringify(ids))));
      const url=location.origin+location.pathname+'#wl='+enc;
      navigator.clipboard.writeText(url);
      btn.textContent='Watchlist link copied';
      setTimeout(()=>{ btn.textContent='Share'; }, 1800);
    }catch(err){}
  }, true);                                                    // runs alongside the existing handler
})();
(function importSharedWatchlist(){
  try{
    const m=/[#&]wl=([^&]+)/.exec(location.hash||'');
    if(!m) return;
    const ids=JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    if(Array.isArray(ids)) ids.forEach(t=>watchlist.add(t));
  }catch(e){}
})();


/* ---- vibe picks: a genre combination, the way people actually ask for something to watch ---- */
const VIBE_PICKS = [
  {id:'mind',  label:'\u{1F9E0} Mind-Bending',      g:['Sci-Fi','Mystery','Thriller']},
  {id:'adren', label:'\u26A1 High Adrenaline',      g:['Action','Adventure','Crime']},
  {id:'comfy', label:'\u2600\uFE0F Comfort & Feel-Good', g:['Comedy','Family','Music']},
  {id:'dark',  label:'\u{1F311} Dark & Gritty',     g:['Crime','Horror','Thriller']},
  {id:'deep',  label:'\u{1F4A7} Emotional / Deep',  g:['Drama','Romance','Biography']},
];
(function buildVibePicks(){
  const row=document.getElementById('vibePicks'); if(!row) return;
  VIBE_PICKS.forEach(v=>{
    const b=document.createElement('button');
    b.className='qp'; b.dataset.vb=v.id; b.type='button'; b.textContent=v.label;
    row.appendChild(b);
  });
  row.addEventListener('click',e=>{
    const b=e.target.closest('.qp'); if(!b) return;
    const spec=VIBE_PICKS.find(v=>v.id===b.dataset.vb); if(!spec) return;
    clearAllFilters();
    state.vibe=spec.g.slice(); state.rel='all';
    if(typeof setPillRow==='function') setPillRow('relRow','rel','all');
    document.querySelectorAll('#vibePicks .qp').forEach(p=>p.classList.remove('on'));
    b.classList.add('on');
    render(); closeRailIfMobile();
  });
})();

/* ---- the six-service "where to look" row is gone ----
   It offered Netflix, Prime Video, JioHotstar, ZEE5, SonyLIV and YouTube on every title, whether
   or not the film was on any of them. Six buttons that are all guesses are worse than one that is
   right: Money Heist is on Netflix, so it should say Netflix and nothing else. The platforms we
   actually know come from ottLinks() above; when we know none, we now say nothing. */


/* ---- movie roulette: a short spin before the pick is revealed ---- */
function runMovieRoulette(){
  const srcPool=(DATA||[]).filter(d=>d.src!=='youtube' && Number(d.irt||d.rtg||0)>=7.0);
  if(!srcPool.length) return;
  // prefer a title that has a poster — landing on a blank card looks broken
  const withPoster = srcPool.filter(function(d){ return d.poster && d.status!=='upcoming'; });
  const anyGood    = srcPool.filter(function(d){ return d.status!=='upcoming'; });
  const use = withPoster.length ? withPoster : (anyGood.length ? anyGood : srcPool);
  const ov=document.createElement('div');
  ov.className='roulette';
  ov.innerHTML='<div class="rbox"><h3>\u{1F3B0} Deciding movie night\u2026</h3>'
    +'<div id="rlDisp" class="rdisp">\u2026</div></div>';
  document.body.appendChild(ov);
  let ticks=0; const max=18;
  const t=setInterval(function(){
    const p=srcPool[Math.floor(Math.random()*srcPool.length)];
    const el=document.getElementById('rlDisp');
    if(el) el.textContent=dispTitle(p.t)+' ('+(p.y||'')+')';
    if(++ticks>=max){
      clearInterval(t);
      const p=use[Math.floor(Math.random()*use.length)];   // land on something with a poster
      setTimeout(function(){ ov.remove(); openModal(p); }, 420);
    }
  }, 95);
}

/* ---- watched + a personal star rating ---- */
let RATINGS = {};
try{ RATINGS = JSON.parse(localStorage.getItem('filmiset_ratings')||'{}') || {}; }catch(e){ RATINGS={}; }
function setMyRating(title, n){
  if(!title) return;
  if(n) RATINGS[title]=n; else delete RATINGS[title];
  try{ localStorage.setItem('filmiset_ratings', JSON.stringify(RATINGS)); }catch(e){}
}
function myStats(){
  const seen=[...watched];
  const items=DATA.filter(d=>seen.indexOf(d.t)>=0);
  const n=items.length;
  const avg = n ? (items.reduce((a,d)=>a+Number(d.irt||d.rtg||0),0)/n) : 0;
  const tally={};
  items.forEach(d=>(d.g||[]).forEach(g=>{ tally[g]=(tally[g]||0)+1; }));
  const top=Object.entries(tally).sort((a,b)=>b[1]-a[1])[0]||['\u2014',0];
  return {n:n, avg:avg.toFixed(1), top:top[0], rated:Object.keys(RATINGS).length};
}

/* ---- mood suggestions: "Kya mood hai?" ---- */
const MOOD_PICKS = [
  {id:'feel',   label:'\u{1F604} Feel-good',  moods:['Feel-Good']},
  {id:'laugh',  label:'\u{1F602} Comedy',     moods:['Comedy']},
  {id:'thrill', label:'\u{1F631} Thriller',   moods:['Thriller']},
  {id:'myst',   label:'\u{1F9E0} Mystery',    moods:['Mystery']},
  {id:'love',   label:'\u{1F495} Romantic',   moods:['Romantic']},
  {id:'action', label:'\u{1F4A5} Action',     moods:['Action']},
  {id:'cry',    label:'\u{1F622} Emotional',  moods:['Emotional']},
  {id:'spook',  label:'\u{1F47B} Horror',     moods:['Horror']},
  {id:'family', label:'\u{1F46A} Family',     moods:['Family']},
  {id:'nost',   label:'\u{1F4FC} Nostalgic',  moods:['Nostalgic']},
];
(function buildMoodPicks(){
  const row=document.getElementById('moodPicks'); if(!row) return;
  MOOD_PICKS.forEach(m=>{
    const b=document.createElement('button');
    b.className='qp'; b.dataset.mp=m.id; b.type='button'; b.textContent=m.label;
    row.appendChild(b);
  });
  row.addEventListener('click',e=>{
    const b=e.target.closest('.qp'); if(!b) return;
    const spec=MOOD_PICKS.find(m=>m.id===b.dataset.mp); if(!spec) return;
    clearAllFilters();
    state.moods=new Set(spec.moods);
    state.rel='all';
    if(typeof setPillRow==='function'){ setPillRow('relRow','rel','all'); }
    document.querySelectorAll('#moodPicks .qp').forEach(p=>p.classList.remove('on'));
    b.classList.add('on');
    render(); closeRailIfMobile();
  });
})();

/* ---- trending & reels ---- */
let TRENDING=[], REELS=[];
function titleSet(list){ const s=new Set(); (list||[]).forEach(x=>{ if(x) s.add(String(x).toLowerCase()); }); return s; }
const TREND_PICKS = [
  {id:'trend', label:'\u{1F4C8} Trending now'},
  {id:'reel',  label:'\u{1F4F1} Reel favourites'},
];
(function buildTrendPicks(){
  const row=document.getElementById('trendPicks'); if(!row) return;
  TREND_PICKS.forEach(t=>{
    const b=document.createElement('button');
    b.className='qp'; b.dataset.tp=t.id; b.type='button'; b.textContent=t.label;
    row.appendChild(b);
  });
  row.addEventListener('click',e=>{
    const b=e.target.closest('.qp'); if(!b) return;
    const id=b.dataset.tp;
    let src = id==='trend' ? TRENDING : REELS;
    if(id==='trend'){
      const mine = computeTrending(120).map(x=>x.t);      // our own ranking, no TMDB needed
      if(mine.length) src = mine;
    }
    if(!src || !src.length){
      b.textContent = (id==='trend'?'\u{1F4C8} Trending (loading…)':'\u{1F4F1} Reels (loading…)');
      return;
    }
    clearAllFilters();
    state.only = titleSet(src);
    state.rel='all';
    if(typeof setPillRow==='function') setPillRow('relRow','rel','all');
    document.querySelectorAll('#trendPicks .qp').forEach(p=>p.classList.remove('on'));
    b.classList.add('on');
    render(); closeRailIfMobile();
  });
})();
function loadTrendSources(){
  fetch('data/trending.json').then(r=>r.ok?r.json():null).then(m=>{ if(m){ TRENDING = Array.isArray(m)?m:(m.titles||[]); } }).catch(()=>{});
  fetch('data/reel_favourites.json').then(r=>r.ok?r.json():null).then(m=>{ if(m){ REELS = Array.isArray(m)?m:(m.titles||[]); } }).catch(()=>{});
}
loadTrendSources();

/* ---- search suggestions ---- */
let suggActive=-1;
function suggHits(q){
  const pool=(DATA||[]).concat(liveResults||[]);
  const seen=new Set(), out=[];
  for(const d of pool){
    if(!d || !d.t || d.src==='youtube') continue;
    if(typeof fuzzyHit==='function' ? !fuzzyHit(d.t,q) : d.t.toLowerCase().indexOf(q)<0) continue;
    const k=d.t.toLowerCase();
    if(seen.has(k)) continue;
    seen.add(k); out.push(d);
    if(out.length>=40) break;
  }
  out.sort((a,b)=>{
    const ap=a.t.toLowerCase().startsWith(q)?0:1, bp=b.t.toLowerCase().startsWith(q)?0:1;
    if(ap!==bp) return ap-bp;
    return Number(b.irt||b.rtg||0)-Number(a.irt||a.rtg||0);
  });
  return out.slice(0,8);
}
function drawSugg(q){
  const box=document.getElementById('sugg'); if(!box) return;
  if(!q || q.length<2){ box.classList.remove('on'); box.innerHTML=''; suggActive=-1; return; }
  const hits=suggHits(q);
  if(!hits.length){ box.classList.remove('on'); box.innerHTML=''; return; }
  const lbl=k=>(CATS[k]&&CATS[k].label)||k||'';
  box.innerHTML='<div class="hd">Suggestions</div>'+hits.map(d=>{
    const r=d.irt||d.rtg||'';
    return '<div class="sg" data-sg="'+esc(d.t)+'">'
      + '<img class="ph" src="'+esc(d.poster||'')+'" alt="" onerror="this.style.visibility=\'hidden\'">'
      + '<div class="tx"><div class="t">'+esc(dispTitle(d.t))+'</div>'
      + '<div class="m">'+[d.y, lbl(d.cat), d.type].filter(Boolean).join(' \u00b7 ')+'</div></div>'
      + '<div class="k">'+(r?('\u2605 '+r):'')+'</div></div>';
  }).join('');
  box.classList.add('on');
  suggActive=-1;
}
function pickSugg(title){
  const box=document.getElementById('sugg');
  if(box){ box.classList.remove('on'); box.innerHTML=''; }
  const inp=document.getElementById('q');
  if(inp) inp.value=title;
  state.q=String(title).toLowerCase();
  var qc=document.getElementById('qclear'); if(qc) qc.hidden=false;
  render();
  showResults();
}
(function wireSugg(){
  const box=document.getElementById('sugg'), inp=document.getElementById('q');
  if(!box || !inp) return;
  const choose=e=>{
    const sg=e.target.closest('.sg'); if(!sg) return;
    e.preventDefault(); e.stopPropagation();
    pickSugg(sg.dataset.sg);
  };
  box.addEventListener('mousedown',choose);
  box.addEventListener('touchstart',choose,{passive:false});
  box.addEventListener('click',choose);
  // keep the dropdown open while a finger is on it
  box.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});
  inp.addEventListener('keydown',e=>{
    const items=box.querySelectorAll('.sg');
    if(!items.length || !box.classList.contains('on')) return;
    if(e.key==='ArrowDown' || e.key==='ArrowUp'){
      e.preventDefault();
      suggActive += (e.key==='ArrowDown'?1:-1);
      if(suggActive<0) suggActive=items.length-1;
      if(suggActive>=items.length) suggActive=0;
      items.forEach((n,i)=>n.classList.toggle('act', i===suggActive));
      items[suggActive].scrollIntoView({block:'nearest'});
    } else if(e.key==='Enter' && suggActive>=0){
      e.preventDefault(); pickSugg(items[suggActive].dataset.sg);
    } else if(e.key==='Escape'){
      box.classList.remove('on');
    }
  });
  inp.addEventListener('blur',()=>setTimeout(()=>box.classList.remove('on'),320));
  inp.addEventListener('focus',()=>{ if(state.q && state.q.length>=2) drawSugg(state.q); });
})();

document.getElementById('q').addEventListener('focus',()=>{
  const mm=document.getElementById('modal'); if(mm && !mm.hidden) closeModal();
});
document.getElementById('q').addEventListener('keydown',e=>{
  if(e.key==='Enter'){ const box=document.getElementById('sugg'); if(box) box.classList.remove('on'); showResults(); }
});
document.getElementById('q').addEventListener('keydown',e=>{
  if(e.key !== 'Enter') return;
  const val = e.target.value.trim();
  if(!val || !looksLikeRequest(val)) return;
  e.preventDefault();
  e.target.value = '';
  state.q = '';
  var qc0 = document.getElementById('qclear'); if(qc0) qc0.hidden = true;
  const box = document.getElementById('sugg'); if(box) box.innerHTML = '';
  try{ render(); }catch(err){}
  try{ runTalk(val); }catch(err){}
});
/* Typing rebuilt the whole grid on every keystroke. The network lookup was already debounced, but the
   local work was not, so a fast typist paid for ten full renders to arrive at one result. The clear
   button still responds instantly; only the expensive part waits for a pause. */
let qRenderTimer = null;
document.getElementById('q').addEventListener('input',e=>{
  state.q=e.target.value.trim().toLowerCase();
  var qc=document.getElementById('qclear'); if(qc) qc.hidden = !e.target.value;
  clearTimeout(qRenderTimer);
  qRenderTimer = setTimeout(function(){
    drawSugg(state.q);
    render();
  }, 120);
  clearTimeout(liveTimer);
  liveTimer=setTimeout(()=>fetchLive(state.q), 350);   // also search the sheet shards
  // and the full catalogue: one gzipped bucket, cached after the first time. The delay is a
  // little longer than the sheet lookup so a fast typist does not pull three buckets at once.
  if(!IX_LANG) ixLoadLang();
  if(!IX_NATIVE) ixLoadNative();
  clearTimeout(window.ixTimer);
  window.ixTimer=setTimeout(async ()=>{
    const asked = state.q;
    if(asked.length < 2) return;
    const added = await ixMerge(asked);
    if(added && state.q === asked){ render(); fillPostersFromBuckets(); }
  }, 450);
});
document.getElementById('qclear').addEventListener('click',()=>{
  var q=document.getElementById('q'); q.value=''; state.q='';
  document.getElementById('qclear').hidden=true; q.focus(); render();
});

/* watchlist toggle + save buttons (delegated) */
/* the Saved shortcut is gone from the panel; the watchlist itself still works via the
   heart on each card and the Save button in the detail view */
document.addEventListener('click',e=>{
  const b=e.target.closest('.save-btn'); if(!b) return;
  const t=b.dataset.title;
  if(watchlist.has(t)) watchlist.delete(t); else watchlist.add(t);
  persistWatchlist();
  b.classList.toggle('on', watchlist.has(t));
  b.textContent = watchlist.has(t)?'♥':'♡';
  updateSavedBtn();
  if(state.savedOnly) render();
});

/* share */
document.getElementById('shareBtn').addEventListener('click',async ev=>{
  const btn=ev.currentTarget, url=location.href;
  try{
    if(navigator.share){ await navigator.share({title:'FilmiSet', text:'Kya dekhein? FilmiSet par dekho:', url}); return; }
    await navigator.clipboard.writeText(url);
    const old=btn.textContent; btn.textContent='Link copied'; setTimeout(()=>btn.textContent=old,1500);
  }catch(e){}
});

/* ---- legend ---- */
