/* FilmiSet — 50-meta.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
const SIM_BASE = 'https://filmiset-sim.pages.dev/';
const PP_BASE  = 'https://filmiset-pp.pages.dev/';
const SIM_CACHE = {}, PP_CACHE = {};

async function simFor(id){
  const b = (typeof idBucket === 'function') ? idBucket(id) : null;
  if(!b) return null;
  if(!SIM_CACHE[b]){
    try{
      const r = await fetch(SIM_BASE + 'sim_' + b + '.json.gz');
      SIM_CACHE[b] = r.ok ? JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer()))) : {};
    }catch(e){ SIM_CACHE[b] = {}; }
  }
  return (SIM_CACHE[b] || {})[String(id).replace(/^tt0*/, '')] || null;
}

async function personFor(id){
  const b = (typeof idBucket === 'function') ? idBucket(id) : null;
  if(!b) return null;
  if(!PP_CACHE[b]){
    try{
      const r = await fetch(PP_BASE + 'pp_' + b + '.json.gz');
      PP_CACHE[b] = r.ok ? JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer()))) : {};
    }catch(e){ PP_CACHE[b] = {}; }
  }
  return (PP_CACHE[b] || {})[String(id).replace(/^tt0*/, '')] || null;
}

/* the shared-cast list, rendered under the detail view */
async function simHtml(d){
  if(!d || !d.id) return '';
  const list = await simFor(d.id);
  if(!list || !list.length) return '';
  const rows = list.map(function(tid){
    const hit = DATA.find(function(x){ return String(x.id || '').replace(/^tt0*/, '') === String(tid); });
    if(!hit) return '';
    return '<button class="cal-row" data-sim="' + esc(hit.t) + '">'
      + (hit.poster ? '<img src="' + esc(safeUrl(hit.poster)) + '" alt="" loading="lazy" onerror="this.remove()">' : '<span class="cal-no"></span>')
      + '<span class="cal-t"><b>' + esc(dispTitle(hit.t)) + '</b><i>'
      + esc(String(hit.y || '')) + (Number(hit.irt || hit.rtg) ? ' · ★ ' + esc(hit.irt || hit.rtg) : '')
      + '</i></span></button>';
  }).join('');
  if(!rows) return '';
  return '<div class="simbox"><h6>Same people</h6>' + rows + '</div>';
}

/* ---- import a watch history ----
   Netflix, Letterboxd and IMDb all let you export a CSV of what you have watched or rated. Parsing it
   in the browser means the file never leaves the phone, which matters: a viewing history says a great
   deal about a person. The titles are matched against what the site already holds, marked as seen, and
   from then on the "hide watched" toggle and the ranking both know about them. */
function parseCsvLine(line){
  const out = []; let cur = '', q = false;
  for(let i = 0; i < line.length; i++){
    const c = line[i];
    if(q){
      if(c === '"'){
        if(line[i+1] === '"'){ cur += '"'; i++; } else q = false;
      } else cur += c;
    } else if(c === '"') q = true;
    else if(c === ','){ out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

function parseHistory(text){
  const lines = text.split(/\r?\n/).filter(function(l){ return l.trim(); });
  if(!lines.length) return [];
  const head = parseCsvLine(lines[0]).map(function(s){ return s.trim().toLowerCase().replace(/^"|"$/g, ''); });

  let tIdx = -1, yIdx = -1;
  const find = function(names){ for(const n of names){ const i = head.indexOf(n); if(i >= 0) return i; } return -1; };

  if(head.indexOf('const') >= 0){                       // IMDb ratings export
    tIdx = find(['title']); yIdx = find(['year']);
  } else if(head.indexOf('letterboxd uri') >= 0 || head.indexOf('name') >= 0){   // Letterboxd
    tIdx = find(['name']); yIdx = find(['year']);
  } else if(head.indexOf('title') >= 0){                // Netflix viewing activity
    tIdx = find(['title']);
  }
  if(tIdx < 0) tIdx = 0;

  const rows = [];
  for(let i = 1; i < lines.length; i++){
    const c = parseCsvLine(lines[i]);
    const t = (c[tIdx] || '').trim();
    if(!t) continue;
    const y = yIdx >= 0 ? parseInt(c[yIdx], 10) : 0;
    rows.push({ t: t, y: (y && y > 1800) ? y : 0 });
  }
  return rows;
}

function openImport(){
  const m = document.getElementById('modal');
  m.innerHTML = '<div class="box">'
    + '<h3>Import your watch history</h3>'
    + '<p class="m">Netflix, Letterboxd ya IMDb se CSV export karke yahan daalo. '
    + 'File aapke phone se bahar nahi jaati — sab kuch browser mein hota hai.</p>'
    + '<div class="ap-chips" style="flex-direction:column;align-items:stretch;gap:9px;margin:12px 0">'
    +   '<input type="file" id="csvFile" accept=".csv,text/csv" class="finderin" style="padding:9px">'
    +   '<button class="hbtn" id="csvGo" style="justify-content:center">Import karo</button>'
    + '</div>'
    + '<div id="csvOut"></div>'
    + '<p class="ap-note" style="margin-top:10px">Netflix: Account → Viewing activity → Download all. '
    + 'Letterboxd: Settings → Import &amp; Export → Export. IMDb: Your ratings → Export.</p>'
    + '</div>';
  m.hidden = false; document.body.classList.add('modal-open');
  document.getElementById('csvGo').onclick = function(){
    const f = document.getElementById('csvFile').files[0];
    const out = document.getElementById('csvOut');
    if(!f){ out.innerHTML = '<p class="m">Pehle file chuno.</p>'; return; }
    const rd = new FileReader();
    rd.onload = function(){
      const rows = parseHistory(String(rd.result || ''));
      if(!rows.length){ out.innerHTML = '<p class="m">Koi title nahi mila — format check kijiye.</p>'; return; }

      const byTitle = new Map();
      for(const d of DATA) byTitle.set(ixNorm(d.t), d);
      let matched = 0, added = 0;
      const missing = [];
      for(const r of rows){
        const d = byTitle.get(ixNorm(r.t));
        if(d){
          matched++;
          if(!watched.has(d.t)){ watched.add(d.t); added++; }
        } else missing.push(r.t);
      }
      try{ persistWatched(); }catch(e){}
      try{ if(typeof render === 'function') render(); }catch(e){}

      out.innerHTML = '<p class="m"><b>' + rows.length + '</b> rows padhe · <b>' + matched
        + '</b> catalogue mein mile · <b>' + added + '</b> naye "seen" mark hue.</p>'
        + (missing.length ? '<p class="ap-note">' + missing.length + ' titles catalogue mein nahi mile — '
           + 'wo IMDb/TMDB par abhi nahi hain. Examples: '
           + esc(missing.slice(0, 6).join(', ')) + '</p>' : '');
    };
    rd.readAsText(f);
  };
}

/* ---- subscribe to the calendar feeds ---- */
function feedsHtml(){
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  const one = function(file, label){
    const url = base + 'feeds/' + file;
    return '<button class="pill" data-feed="' + esc(url) + '">📅 ' + esc(label) + '</button>';
  };
  return '<div class="simbox"><h6>Subscribe to releases</h6>'
    + '<div class="ap-chips">'
    + one('gujarati.ics', 'Gujarati releases')
    + one('hindi-series.ics', 'Hindi series')
    + one('all-releases.ics', 'Everything')
    + '</div>'
    + '<p class="ap-note">Ek baar add karo — calendar khud update hota rahega.</p></div>';
}

/* ---- mix two things ----
   "Dead-End Job is Squid Game mixed with Stranger Things" is how people actually describe something
   new, and no filter can express it. Two titles go in; the catalogue is ranked by how much of each one
   a candidate carries. A genre shared with both is worth far more than two genres shared with one,
   because that is what "a mix of the two" means — the overlap, not the sum. */
function mixGenres(d){ return (d.g || []).map(function(x){ return String(x).toLowerCase(); }); }
function mixMoods(d){ return (d.m || []).map(function(x){ return String(x).toLowerCase(); }); }

function openMixer(preA, preB){
  const m = document.getElementById('modal');
  m.innerHTML = '<div class="box">'
    + '<h3>Do cheezein milao</h3>'
    + '<p class="m">Jaise <b>Squid Game × Stranger Things</b> — aur dekho kya nikalta hai.</p>'
    + '<div class="ap-chips" style="flex-direction:column;align-items:stretch;gap:9px;margin:12px 0">'
    +   '<input id="mixA" class="finderin" placeholder="Pehli cheez — jaise Squid Game" autocomplete="off" value="' + esc(preA || '') + '">'
    +   '<input id="mixB" class="finderin" placeholder="Doosri cheez — jaise Stranger Things" autocomplete="off" value="' + esc(preB || '') + '">'
    +   '<button class="hbtn" id="mixGo" style="justify-content:center">Mila do</button>'
    + '</div>'
    + '<div id="mixOut"></div>'
    + '</div>';
  m.hidden = false; document.body.classList.add('modal-open');
  document.getElementById('mixGo').onclick = runMix;
  ['mixA','mixB'].forEach(function(id){
    const el = document.getElementById(id);
    if(el) el.addEventListener('keydown', function(e){ if(e.key === 'Enter') runMix(); });
  });
  if(preA && preB) runMix();
}

async function resolveTitle(q){
  if(!q) return null;
  const n = ixNorm(q);
  let d = DATA.find(function(x){ return ixNorm(x.t) === n; });
  if(d) return d;
  try{
    const rows = await ixSearch(q, 5);
    if(rows && rows.length){
      const best = rows[0];
      d = DATA.find(function(x){ return String(x.id).replace(/^tt0*/, '') === String(best.id).replace(/^tt0*/, ''); });
      if(d) return d;
      return { t: best.t, y: best.y, g: best.g || [], m: [], id: best.id, irt: best.r, ov: '' };
    }
  }catch(e){}
  return null;
}

async function runMix(){
  const qa = (document.getElementById('mixA').value || '').trim();
  const qb = (document.getElementById('mixB').value || '').trim();
  const out = document.getElementById('mixOut');
  if(!qa || !qb){ out.innerHTML = '<p class="m">Dono likho.</p>'; return; }
  out.innerHTML = '<p class="m">Dhundh raha hoon…</p>';

  const A = await resolveTitle(qa), B = await resolveTitle(qb);
  if(!A || !B){ out.innerHTML = '<p class="m">Ek naam samajh nahi aaya — spelling check kijiye.</p>'; return; }

  const aG = mixGenres(A), bG = mixGenres(B);
  const aM = mixMoods(A), bM = mixMoods(B);
  const aY = Number(A.y) || 0, bY = Number(B.y) || 0;

  const scored = [];
  for(const d of DATA){
    if(d === A || d === B) continue;
    if(ixNorm(d.t) === ixNorm(A.t) || ixNorm(d.t) === ixNorm(B.t)) continue;
    const g = mixGenres(d);
    if(!g.length) continue;
    const sharedA = g.filter(function(x){ return aG.indexOf(x) >= 0; });
    const sharedB = g.filter(function(x){ return bG.indexOf(x) >= 0; });
    if(!sharedA.length && !sharedB.length) continue;

    /* the overlap is the point: a title carrying a genre from each side is the blend */
    const both = Math.min(sharedA.length, sharedB.length);
    const m = mixMoods(d);
    const moodBoth = Math.min(
      m.filter(function(x){ return aM.indexOf(x) >= 0; }).length,
      m.filter(function(x){ return bM.indexOf(x) >= 0; }).length);

    let score = both * 10 + (sharedA.length + sharedB.length) * 2 + moodBoth * 5;
    if(!both) score -= 8;                       // one-sided matches are weak
    const y = Number(d.y) || 0;
    if(aY && bY && y){
      const mid = (aY + bY) / 2;
      score += Math.max(0, 4 - Math.abs(y - mid) / 8);
    }
    score += Math.min(3, Math.log10(1 + Number(d.ivot || d.vot || 0)) / 2);
    scored.push({ d: d, score: score, sharedA: sharedA, sharedB: sharedB });
  }

  scored.sort(function(x, y){ return y.score - x.score; });
  const top = scored.slice(0, 12);

  if(!top.length){
    out.innerHTML = '<p class="m">In dono ka koi mix nahi mila — doosri jodi try kijiye.</p>'; return;
  }

  const chip = function(list){
    return list.slice(0, 2).map(function(x){ return '<em>' + esc(x) + '</em>'; }).join(' + ');
  };

  out.innerHTML = '<p class="m"><b>' + esc(A.t) + '</b> × <b>' + esc(B.t) + '</b> — ye milta hai:</p>'
    + top.map(function(x){
        return '<button class="cal-row mixrow" data-mix="' + esc(x.d.t) + '">'
          + (x.d.poster ? '<img src="' + esc(safeUrl(x.d.poster)) + '" alt="" loading="lazy" onerror="this.remove()">' : '<span class="cal-no"></span>')
          + '<span class="cal-t"><b>' + esc(dispTitle(x.d.t)) + '</b>'
          + '<i>' + esc(String(x.d.y || ''))
          + (Number(x.d.irt || x.d.rtg) ? ' · ★ ' + esc(x.d.irt || x.d.rtg) : '') + '</i>'
          + '<i class="mixwhy">' + chip(x.sharedA) + ' se ' + chip(x.sharedB) + '</i>'
          + '</span></button>';
      }).join('');

  out.querySelectorAll('[data-mix]').forEach(function(b){
    b.onclick = function(){
      const t = b.getAttribute('data-mix');
      const d = DATA.find(function(x){ return x.t === t; });
      if(d){ closeModal(); openModal(d); }
    };
  });
}

/* ---- take your ratings with you ----
   Ratings live in this browser and nowhere else, which is the right default for something people do
   privately. That also means they are one cleared cache away from gone, so they can be exported as a
   CSV in the same shape IMDb and Letterboxd use — which also makes them importable back into this site.
   Exporting is the only way the data ever leaves, and the user chooses it. */
function csvCell(s){
  let v = String(s == null ? '' : s);
  if(/^[=+\-@\t\r]/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}
function exportRatings(){
  const titles = Object.keys(RATINGS || {});
  if(!titles.length){ alert('Abhi koi rating nahi di.'); return; }
  const rows = ['Title,Your Rating,Stars,Year,Seen'];
  for(const t of titles){
    const d = DATA.find(function(x){ return x.t === t; }) || {};
    rows.push([csvCell(t), RATINGS[t], csvCell('★'.repeat(RATINGS[t])), csvCell(d.y || ''), csvCell(watched.has(t) ? 'yes' : 'no')].join(','));
  }
  const blob = new Blob([rows.join('\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'filmiset-ratings.csv';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
}

/* ---- share a watchlist with a link ----
   No accounts, so a shared list has to be a URL. The titles go in the query string, which keeps the
   whole thing stateless: nothing is stored anywhere and the link works for anyone, forever. Length is
   the only limit — about forty titles fit comfortably in a URL — so the link carries the first forty
   and says so. */
function watchlistLink(){
  const list = [...watchlist].slice(0, 40);
  if(!list.length) return '';
  const base = location.origin + location.pathname;
  return base + '?wl=' + list.map(encodeURIComponent).join('|');
}

function readWatchlistFromUrl(){
  try{
    const p = new URLSearchParams(location.search);
    const wl = p.get('wl');
    if(!wl) return false;
    const names = wl.split('|').map(decodeURIComponent).filter(Boolean);
    if(!names.length) return false;
    let added = 0;
    for(const t of names){
      if(!watchlist.has(t)){ watchlist.add(t); added++; }
    }
    try{ persistWatchlist(); }catch(e){}
    return added || names.length;
  }catch(e){ return false; }
}

function shareWatchlist(){
  const url = watchlistLink();
  const m = document.getElementById('modal');
  if(!url){
    m.innerHTML = '<div class="box"><h3>Watchlist khaali hai</h3>'
      + '<p class="m">Pehle kuch titles save karo (♡), phir link banega.</p></div>';
    m.hidden = false; document.body.classList.add('modal-open');
    return;
  }
  const n = watchlist.size;
  m.innerHTML = '<div class="box">'
    + '<h3>Watchlist share karo</h3>'
    + '<p class="m">' + n + ' title' + (n === 1 ? '' : 's') + ' — koi account nahi chahiye, '
    + 'link kholne par list seedha aa jaayegi.</p>'
    + '<input class="finderin" id="wlUrl" readonly value="' + esc(url) + '" style="margin:10px 0">'
    + '<button class="hbtn" id="wlCopy" style="width:100%;justify-content:center">📋 Copy link</button>'
    + (n > 40 ? '<p class="ap-note">Pehle 40 titles link mein hain — URL ki limit hai.</p>' : '')
    + '</div>';
  m.hidden = false; document.body.classList.add('modal-open');
  const btn = document.getElementById('wlCopy');
  if(btn) btn.onclick = function(){
    const inp = document.getElementById('wlUrl');
    inp.select();
    if(navigator.clipboard) navigator.clipboard.writeText(url).catch(function(){});
    btn.textContent = '✓ Copied';
  };
}

/* ---- release calendar ----
   Built weekly by fetch-calendar: four months ahead, seven countries, split into cinema and
   streaming, with the platform named for India's digital entries. TMDB carries a release date per
   country with a type — 2 and 3 theatrical, 4 digital — so a title sits in a month because TMDB says
   it releases that month in that country, not because it was popular that week. */
const CAL_BASE = 'https://filmiset-cal.pages.dev/';
let CAL = null, CAL_LOADING = false, CAL_MONTH = null, CAL_COUNTRY = 'IN';

async function loadCalendar(){
  if(CAL) return CAL;
  if(CAL_LOADING) return null;
  CAL_LOADING = true;
  try{
    let r = await fetch(CAL_BASE + 'calendar.json.gz');
    if(!r.ok) r = await fetch('data/calendar.json.gz');
    if(!r.ok) return null;
    CAL = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    return CAL;
  }catch(e){ return null; }
  finally{ CAL_LOADING = false; }
}

function calRow(s){
  const plat = (s.platform ? ' · ' + esc(s.platform) : '') + (s.approx ? ' · worldwide' : '');
  const d = s.date ? s.date.slice(8,10) + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][parseInt(s.date.slice(5,7),10)-1] : '';
  return '<button class="cal-row" data-cal="' + esc(s.t) + '">'
    + '<span class="cal-d">' + d + '</span>'
    + (s.poster ? '<img src="' + esc(safeUrl(s.poster)) + '" alt="" loading="lazy" onerror="this.remove()">' : '<span class="cal-no"></span>')
    + '<span class="cal-t"><b>' + esc(dispTitle(s.t)) + '</b>'
      + '<i>' + esc(String(s.y || '')) + plat + '</i></span>'
    + '</button>';
}

async function openCalendar(){
  const m = document.getElementById('modal');
  m.innerHTML = '<div class="box"><p class="m">Loading the calendar…</p></div>';
  m.hidden = false; document.body.classList.add('modal-open');
  const data = await loadCalendar();
  if(!data){ m.innerHTML = '<div class="box"><p>Calendar abhi load nahi hua. Thodi der baad try kijiye.</p></div>'; return; }

  const months = Object.keys(data.months).sort();
  if(!CAL_MONTH || months.indexOf(CAL_MONTH) < 0) CAL_MONTH = months[0];
  const countries = data.countries || {IN:'India'};

  const tabs = months.map(function(k){
    const [y, mo] = k.split('-');
    const label = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][parseInt(mo,10)-1] + ' ' + y;
    return '<button class="pill' + (k === CAL_MONTH ? ' on' : '') + '" data-calm="' + esc(k) + '">' + esc(label) + '</button>';
  }).join('');

  const csel = '<select id="calCountry" class="cal-sel">'
    + Object.keys(countries).map(function(c){
        return '<option value="' + esc(c) + '"' + (c === CAL_COUNTRY ? ' selected' : '') + '>' + esc(countries[c]) + '</option>';
      }).join('')
    + '</select>';

  const month = data.months[CAL_MONTH] || {};
  const entry = month[CAL_COUNTRY] || {theatre:[], digital:[]};
  const th = entry.theatre || [], dg = entry.digital || [];

  m.innerHTML = '<div class="box cal-box">'
    + '<h3>Release calendar</h3>'
    + '<div class="cal-tabs">' + tabs + '</div>'
    + '<div class="cal-filter">' + csel + '<span class="m">' + (th.length + dg.length) + ' releases</span></div>'
    + (th.length ? '<h6 class="cal-h">🎬 In cinemas</h6>' + th.map(calRow).join('') : '')
    + (dg.length ? '<h6 class="cal-h">📺 On streaming</h6>' + dg.map(calRow).join('') : '')
    + (!th.length && !dg.length ? '<p class="m">Is mahine ke liye koi release nahi mila.</p>' : '')
    + feedsHtml()
    + '</div>';

  m.querySelectorAll('[data-calm]').forEach(function(b){
    b.onclick = function(){ CAL_MONTH = b.dataset.calm; openCalendar(); };
  });
  const sel = document.getElementById('calCountry');
  if(sel) sel.onchange = function(){ CAL_COUNTRY = sel.value; openCalendar(); };
  m.querySelectorAll('[data-cal]').forEach(function(b){
    b.onclick = function(){
      const t = b.dataset.cal;
      const all = (th.concat(dg)).find(function(x){ return x.t === t; });
      if(all){ closeModal(); openModal({ t: all.t, y: all.y, date: all.date, poster: all.poster,
        rtg: all.r, vot: all.v, ov: all.ov, lang: all.lang, o: all.platform ? [all.platform] : [],
        type: 'Movie', src: 'tmdb', id: all.tmdb ? ('tmdb' + all.tmdb) : undefined }); }
    };
  });
}

document.addEventListener('click', function(e){
  if(e.target.closest && e.target.closest('#calBtn')){ e.preventDefault(); openCalendar(); }
});

let _modalSeq = 0;

function reportIssueUrl(d){
  const title = 'Data issue: ' + (d.t || 'Untitled') + (d.y ? ' (' + d.y + ')' : '');
  const body = 'Title: ' + (d.t || '') + (d.y ? ' (' + d.y + ')' : '')
    + (d.id ? '\nID: ' + d.id : '')
    + '\n\nWhat is wrong or missing?\n';
  return 'https://github.com/devrajai/filmiset/issues/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
}

function openModal(d, fromPop){
  const seq = ++_modalSeq;
  if(typeof recordRecent === 'function' && d && d.t) recordRecent(d.t);
  const up=d.status==='upcoming' || Number(d.y||0) > CUR_YEAR;   // nothing to watch yet
  const avail=(d.o&&d.o.length)? 'Available on '+ottLinks(d.o, d.t, d) : '';
  const m=document.getElementById('modal');
  const safePoster = safeUrl(d.poster);
  const trId = typeof d.tr === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(d.tr) ? d.tr : '';
  const isHid = typeof hiddenTitles !== 'undefined' && hiddenTitles.has(d.t);
  m.innerHTML='<div class="box">'
    + '<button class="modal-x" type="button" data-mclose="1" aria-label="Close">×</button>'
    + '<button class="modal-share" type="button" data-share="'+esc(d.t)+'" title="Share card">↗ Share</button>'
    /* one tap opens a GitHub issue with the title already filled in — free, and the person who noticed
       the wrong year is the one who knows which title it is */
    + '<a class="modal-report" target="_blank" rel="noopener" title="Report wrong info" href="'
      + esc('https://github.com/devrajai/filmiset/issues/new?title=' + encodeURIComponent('Galat info: ' + d.t)
        + '&body=' + encodeURIComponent('Title: ' + d.t + '\nYear: ' + (d.y || '?') + '\nKya galat hai:\n\n(please say what is wrong — year, platform, cast, rating)')
        + '&labels=data-fix')
      + '">⚠ Galat info</a>'
    + (safePoster? '<img src="'+esc(safePoster)+'" alt="'+esc(dispTitle(d.t))+' poster" onerror="this.remove()">':'')
    + '<h3>'+esc(dispTitle(d.t))+'</h3>'
    + '<div class="m">'+esc((d.date?fmtDate(d.date):String(d.y||'')))+(lengthLabel(d)?' · '+esc(lengthLabel(d)):'')+(d.irt?' · IMDb '+esc(d.irt)+' ('+esc(d.ivot)+' votes)':(d.rtg?' · '+(d.src==='tmdb'?'TMDB':'\u2605')+' '+esc(d.rtg)+' ('+esc(d.vot)+' votes)':''))+(d.cert?' · '+esc(d.cert):'')+(up?' · Upcoming':'')+'</div>'
    + '<div class="m" style="margin-top:6px">'+[esc(gList(d).join(', ')),esc((d.a||[]).join(', ')),avail].filter(Boolean).join('  ·  ')+'</div>'
    + guardHtml(d)
    + '<div class="ap-chips" style="margin:10px 0">'
        + '<button class="pill" data-ics="'+esc(d.t)+'">📅 Add to calendar</button>'
        + '<button class="pill" data-caption="'+esc(d.t)+'">📋 Copy caption</button>'
        + '<button class="pill" data-compare="'+esc(d.t)+'">⚖️ Compare</button>'
        + '<button class="pill" data-hide="'+esc(d.t)+'">'+(isHid?'👁 Unhide':'🚫 Hide')+'</button>'
        + '<a class="pill" style="text-decoration:none" target="_blank" rel="noopener" href="'+esc(safeUrl(reportIssueUrl(d)))+'">🚩 Report wrong info</a>'
      + '</div>'
    + (typeof WL_TAGS !== 'undefined' && typeof getWlTag === 'function'
        ? '<div class="ap-chips wltags" style="margin:0 0 8px"><span class="wltaglbl">Shelf:</span>'
          + WL_TAGS.map(function(tg){
              const on = getWlTag(d.t) === tg;
              return '<button class="pill'+(on?' on':'')+'" type="button" data-wltag="'+esc(tg)+'" data-wltitle="'+esc(d.t)+'">'+esc(tg)+'</button>';
            }).join('')
          + '</div>'
        : '')
    + (d.awards && d.awards.length
        ? '<div class="awline">🏆 ' + esc(d.awards.slice(0, 4).join(' · ')) + '</div>'
        : '')
    + '<div id="shBox"></div>'
    + '<div id="gemWhy"></div>'
    + '<div id="ytBox"></div>'
    + '<div id="simBox"></div>'
    + '<div id="epBox"></div>'
    + ((d.cast&&d.cast.length)? '<div class="castrow"><h6>Cast</h6>'
        + d.cast.slice(0,8).map(c=>'<button class="ap-item" data-actor="'+esc(c)+'">'+esc(c)+'</button>').join('')
        + '</div>' : '')
    + noticeHtml(d)
    + vakeelHtml(d)
    + (function(){
        const ab = aboutFor(d);
        if(!ab.text) return '';
        return '<div class="about" data-about="'+esc(String(d.id||''))+'"><h6>About</h6>'
          + '<p>'+esc(ab.text)+'</p>'
          + (ab.kind === 'composed' ? '<i class="about-src">Composed from the catalogue record</i>' : '')
          + '</div>';
      })()
    + ((d.dir||d.prod||(d.cast&&d.cast.length)) ? '<div class="m" style="margin-top:8px">'
        + [d.dir?'Director: '+esc(d.dir):'', d.prod?'Studio: '+esc(d.prod):'',
           (d.cast&&d.cast.length)?'Cast: '+esc(d.cast.join(', ')):''].filter(Boolean).join('  ·  ') + '</div>' : '')
    + (function(){ const rs=recommendationsFor(d,4); return rs.length ? '<div class="m" style="margin-top:10px">You might also like</div><div class="recs">'+rs.map(function(r){ const rp = safeUrl(r.poster); return '<button class="rec" data-rec="'+esc(r.t)+'">'+(rp?'<img src="'+esc(rp)+'" alt="" onerror="this.remove()">':'')+'<span>'+esc(dispTitle(r.t))+'</span><i>'+esc(String(r.y||''))+'</i></button>'; }).join('')+'</div>' : ''; })()
    + '<div class="row">'
      + (trId? '<a class="hbtn" style="text-decoration:none" target="_blank" rel="noopener" data-trplay="'+esc(trId)+'" data-trtitle="'+esc(dispTitle(d.t))+'" href="https://www.youtube.com/watch?v='+esc(trId)+'">\u25b6 Watch trailer</a>' : '')
      + '<div class="rate"><span>My rating</span>'
      + [1,2,3,4,5].map(function(n){ return '<button class="st'+(RATINGS[d.t]>=n?' on':'')+'" data-rate="'+n+'" data-rt="'+esc(d.t)+'">★</button>'; }).join('')
      + '</div>'
      + '<button class="hbtn" data-msave="'+esc(d.t)+'">'+(watchlist.has(d.t)?'\u2665 Saved':'\u2661 Save')+'</button>'
      + '<button class="hbtn" data-mseen="'+esc(d.t)+'">'+(watched.has(d.t)?'\u2713 Seen':'Mark seen')+'</button>'
    + '</div>'
    + '<div class="feels"><span>Dekhne ke baad kaisa laga?</span>'
    + [['lighter','halka'],['moved','bhaavuk'],['thinking','sochne wala'],['waste','time waste']]
        .map(x=>'<button class="hbtn" data-feel="'+esc(d.t)+'" data-how="'+x[0]+'">'+x[1]+'</button>').join('')
    + '</div>'
    + talkAboutHtml(d)
    + '</div>';
  /* a back button where the thumb already is, not only at the bottom of the button row */
  let back = document.getElementById('modalBack');
  if(!back){
    back = document.createElement('button');
    back.id = 'modalBack';
    back.className = 'modal-back';
    back.type = 'button';
    back.innerHTML = '\u2190 Back';
    back.onclick = function(){ closeModal(); };
    document.body.appendChild(back);
  }
  back.hidden = false;
  document.body.classList.add('modal-open');
  m.hidden=false;
  /* Trailer, runtime, synopsis and poster from the per-title enrichment bucket. It used to be
     filled only for the first 180 boot cards; now opening any title asks for its bucket once. */
  (async function(){
    if(!d.id || typeof enrichOne !== 'function') return;
    const changed = await enrichOne(d);
    if(changed && seq === _modalSeq && !m.hidden) openModal(d, fromPop);
  })();
  /* Guard every async slot with seq so closing or switching titles never leaks stale data. */
  (async function(){
    const sb = document.getElementById('shBox');
    if(!sb || (!d.id && !d.imdb)) return;
    await loadSeriesHealth();
    if(seq !== _modalSeq) return;
    sb.innerHTML = healthHtml(d);
  })();
  (async function(){
    const gw = document.getElementById('gemWhy');
    if(!gw) return;
    const hasId = !!(d.id || d.imdb);
    if(hasId) await loadGem();
    if(seq !== _modalSeq) return;
    const g = hasId ? gemFor(d) : null;
    if(!g || !g.w){
      gw.innerHTML = whyCard(d);
      if(typeof fetchPariReason === 'function' && d.t){
        fetchPariReason(d).then(function(res){
          const text = typeof res === 'string' ? res : (res && res.reply ? String(res.reply) : '');
          if(seq !== _modalSeq || !text) return;
          gw.innerHTML = '<p class="gemwhy">' + esc(text) + '</p>';
        });
      }
      return;
    }
    const meta = [];
    if(g.s) meta.push('Best for: ' + g.s);
    if(g.a) meta.push('Audience: ' + g.a);
    if(Array.isArray(g.c) && g.c.some(x => typeof x === 'string' && x.length > 2)) meta.push(g.c.join(', '));
    gw.innerHTML = '<p class="gemwhy">' + esc(g.w) + '</p>'
      + (g.h ? '<p class="gemwhy h">' + esc(g.h) + '</p>' : '')
      + (meta.length ? '<p class="ap-note">' + esc(meta.join(' · ')) + '</p>' : '')
      + (g.x ? '<p class="ap-note" style="color:var(--accent)">⚠ ' + esc(g.x) + '</p>' : '');
  })();
  (async function(){
    const yb = document.getElementById('ytBox');
    if(!yb || !d.id) return;
    await loadYt();
    if(seq !== _modalSeq) return;
    const v = ytFor(d);
    const vid = v && typeof v.v === 'string' && /^[A-Za-z0-9_-]{6,20}$/.test(v.v) ? v.v : '';
    if(!vid) return;
    yb.innerHTML = '<a class="watch yt" style="display:block;margin:10px 0" target="_blank" '
      + 'rel="noopener" href="https://www.youtube.com/watch?v=' + esc(vid) + '">'
      + '▶ Full movie on YouTube'
      + (v.ch ? ' · ' + esc(v.ch) : '')
      + (v.d ? ' · ' + Math.round(v.d / 60) + ' min' : '') + '</a>'
      + '<p class="ap-note">Verified: channel, title and length checked. Not a trailer.</p>';
  })();
  (async function(){
    const sb = document.getElementById('simBox');
    if(sb){
      const h2 = await simHtml(d);
      if(seq !== _modalSeq) return;
      if(h2) sb.innerHTML = h2;
      sb.querySelectorAll('[data-sim]').forEach(function(b){
        b.onclick = function(){
          const t = b.getAttribute('data-sim');
          const x = DATA.find(function(y){ return y.t === t; });
          if(x){ closeModal(); openModal(x); }
        };
      });
    }
  })();
  (async function(){
    const box = document.getElementById('epBox');
    if(!box) return;
    box.innerHTML = '<p class="m" style="margin:8px 0">Loading episodes…</p>';
    const eps = await epResolve(d);
    if(seq !== _modalSeq) return;
    box.innerHTML = (eps && eps.length)
      ? (heatHtml(eps) + epHtml(eps))     // the grid first: it answers "is this worth starting"
      : '';
  })();
  /* the written overview, if TMDB has one for this title. Rendered after the modal so nothing waits
     on the fetch; if the bucket is missing or the film is not in it, the composed paragraph stays. */
  (async function(){
    const el = m.querySelector('.about[data-about]');
    if(!el || !d.id) return;
    const ov = await overviewFor(d.id);
    if(seq !== _modalSeq || !ov) return;
    const p = el.querySelector('p'), src = el.querySelector('.about-src');
    if(p) p.textContent = ov;
    if(src) src.remove();
  })();
  setOg(d);
  if(!fromPop) pushTitle(d);
}
function closeModal(fromPop){
  _modalSeq++;
  document.body.classList.remove('modal-open');
  const _b = document.getElementById('modalBack'); if(_b) _b.hidden = true;
  document.getElementById('modal').hidden=true;
  setOg(null);
  document.title = 'FilmiSet — Movies, Web Series & Natak by Mood (Hindi, Gujarati, South)';
  if(!fromPop) pushTitle(null);
}
/* browser Back / Forward follows the ?t= parameter */
window.addEventListener('popstate',ev=>{
  const st=ev.state||{};
  // a panel was open -> close it and stay on the page
  const ap=document.getElementById('actorPop');
  if(ap && !ap.hidden){ ap.hidden=true; return; }
  const tp=document.getElementById('talkPop');
  if(tp && !tp.hidden){ tp.hidden=true; const f=document.getElementById('talkFab'); if(f) f.classList.remove('open'); return; }
  const rail=document.getElementById('rail');
  if(rail && rail.classList.contains('open') && window.matchMedia('(max-width:980px)').matches){
    if(typeof closeFilters==='function') closeFilters(); return;
  }
  if(st.modal && st.t){ const d=findBySlug(st.t); if(d){ openModal(d, true); return; } }
  // fall back to the old ?t= style for links that were shared before this change
  let s=null; try{ s=new URL(location.href).searchParams.get('t'); }catch(e){}
  if(s){ const d=findBySlug(s); if(d){ openModal(d, true); return; } }
  closeModal(true);
});
function closeTrailer(){
  const tm = document.getElementById('trailerModal');
  if(!tm) return;
  tm.hidden = true;
  tm.innerHTML = '';
}
function openTrailer(trId, title){
  if(typeof trId !== 'string' || !/^[A-Za-z0-9_-]{6,20}$/.test(trId)) return;
  let tm = document.getElementById('trailerModal');
  if(!tm){
    tm = document.createElement('div');
    tm.id = 'trailerModal';
    tm.className = 'trmodal';
    tm.setAttribute('role', 'dialog');
    tm.setAttribute('aria-modal', 'true');
    tm.setAttribute('aria-label', 'Trailer player');
    tm.addEventListener('click', function(ev){
      if(ev.target === tm || ev.target.closest('[data-trclose]')) closeTrailer();
    });
    document.addEventListener('keydown', function(ev){
      if(ev.key === 'Escape' && !tm.hidden) closeTrailer();
    });
    document.body.appendChild(tm);
  }
  tm.innerHTML = '<div class="trbox">'
    + '<div class="trhead"><span>' + esc(title || 'Trailer') + '</span>'
    + '<div class="tracts">'
    + '<a class="pill" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=' + esc(trId) + '">YouTube \u2197</a>'
    + '<button class="trclose" type="button" data-trclose="1" aria-label="Close trailer">\u00d7</button>'
    + '</div></div>'
    + '<div class="trframe">'
    + '<iframe src="https://www.youtube-nocookie.com/embed/' + esc(trId) + '?autoplay=1&rel=0" '
    + 'title="' + esc(title || 'Trailer') + '" '
    + 'allow="autoplay; encrypted-media; picture-in-picture; fullscreen" '
    + 'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>'
    + '</div></div>';
  tm.hidden = false;
}
document.addEventListener('click', function(e){
  const tp = e.target.closest && e.target.closest('[data-trplay]');
  if(!tp) return;
  if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const id = tp.getAttribute('data-trplay') || '';
  if(!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return;
  e.preventDefault();
  openTrailer(id, tp.getAttribute('data-trtitle') || 'Trailer');
});
const _modalEl = document.getElementById('modal');
if(_modalEl) _modalEl.addEventListener('click',e=>{
  const m=_modalEl;
  if(e.target===m){ closeModal(); return; }
  const sv=e.target.closest('[data-msave]');
  if(sv){ const t=sv.dataset.msave; if(watchlist.has(t))watchlist.delete(t); else watchlist.add(t); persistWatchlist(); sv.textContent=watchlist.has(t)?'\u2665 Saved':'\u2661 Save'; updateSavedBtn(); return; }
  const sn=e.target.closest('[data-mseen]');
  if(sn){ const t=sn.dataset.mseen; if(watched.has(t))watched.delete(t); else watched.add(t); persistWatched(); sn.textContent=watched.has(t)?'\u2713 Seen':'Mark seen'; return; }
  const rt=e.target.closest('[data-rate]');
  if(rt){ setMyRating(rt.dataset.rt, Number(rt.dataset.rate)); const box=rt.parentElement;
          const v=Number(rt.dataset.rate); [].slice.call(box.querySelectorAll('.st')).forEach(function(s,i){ s.classList.toggle('on', i<v); }); return; }
  const rc=e.target.closest('[data-rec]');
  if(rc){ const t=rc.dataset.rec; const hit=DATA.find(x=>x.t===t); if(hit) openModal(hit, true); return; }
  if(e.target.closest('[data-mhome]')){
    closeModal();
    try{ const bar=document.querySelector('.resultbar'); if(bar){ const top=bar.getBoundingClientRect().top+window.pageYOffset-84; if(top>0) window.scrollTo({top:top,behavior:'smooth'}); } }catch(err){}
    return;
  }
  if(e.target.closest('[data-mclose]')) closeModal();
  if(e.target.closest('[data-share]')){
    const t = e.target.closest('[data-share]').getAttribute('data-share');
    const d = DATA.find(function(x){ return x.t === t; });
    if(d && typeof shareCard === 'function') shareCard(d);
  }
});
document.getElementById('surpriseBtn').addEventListener('click',()=>{
  // prefer the latest Hindi / Hindi-dubbed titles, fall back to anything recent
  const hindi = d => (d.a||[]).some(x=>/hindi/i.test(x));
  const base = DATA.filter(d=>d.src!=='youtube' && !(state.hideWatched && watched.has(d.t)) && (typeof contentTags !== 'function' || contentTags(d).indexOf('18+') < 0 || adultAllowed()));
  let pool = base.filter(d=>hindi(d) && Number(d.y||0)>=2000 && d.status!=='upcoming');
  if(pool.length < 25) pool = base;
  pool = pool.slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))).slice(0,500);
  if(pool.length) runMovieRoulette(pool);
});
/* ---- Aaj ka vibe : one popular pick that changes every day ---- */
function renderVibe(){
  const pool=DATA.filter(d=>d.poster && (d.pop||0)>0).sort((a,b)=>(b.pop||0)-(a.pop||0)).slice(0,500);
  if(!pool.length) return;
  const d=pool[Math.floor(Date.now()/86400000) % pool.length];
  const el=document.getElementById('vibe');
  if(!el) return;
  const vp = safeUrl(d.poster);
  const vibeMeta = [(d.date?fmtDate(d.date):String(d.y||'')),gList(d).join(', '),(d.rtg?'\u2605 '+d.rtg:'')].filter(Boolean).join(' · ');
  el.hidden=false;
  el.innerHTML=(vp?'<img src="'+esc(vp)+'" alt="'+esc(dispTitle(d.t))+' poster" loading="lazy" onerror="this.remove()">':'')
    + '<div class="vt"><span>Aaj ka vibe</span><b>'+esc(dispTitle(d.t))+'</b>'
    + '<p>'+esc(vibeMeta)+'</p></div>'
    + '<button class="hbtn" data-vibe="'+esc(d.t)+'">Details</button>';
  const vb=el.querySelector('[data-vibe]'); if(vb) vb.onclick=()=>openModal(d);
}
/* card actions: mark seen + more like this */
document.addEventListener('click',e=>{
  const s=e.target.closest('[data-seen]');
  if(s){ const t=s.dataset.seen; if(watched.has(t))watched.delete(t); else watched.add(t); persistWatched();
    s.classList.toggle('on', watched.has(t)); s.textContent=watched.has(t)?'\u2713 Seen':'Mark seen';
    if(state.hideWatched) render(); return; }
  const hd=e.target.closest('[data-hide]');
  if(hd && typeof hiddenTitles !== 'undefined'){
    const t=hd.getAttribute('data-hide');
    if(hiddenTitles.has(t)){
      hiddenTitles.delete(t);
      hd.textContent='\uD83D\uDEAB Hide';
    } else {
      hiddenTitles.add(t);
      hd.textContent='\uD83D\uDC41 Unhide';
      if(typeof closeModal === 'function') closeModal();
    }
    if(typeof persistHidden === 'function') persistHidden();
    if(typeof updateHiddenBtn === 'function') updateHiddenBtn();
    render();
    return;
  }
  const wt=e.target.closest('[data-wltag]');
  if(wt && typeof setWlTag === 'function'){
    const tg=wt.getAttribute('data-wltag'), tt=wt.getAttribute('data-wltitle');
    setWlTag(tt, tg);
    if(typeof getWlTag === 'function' && getWlTag(tt) && typeof watchlist !== 'undefined' && !watchlist.has(tt)){
      watchlist.add(tt);
      try{ persistWatchlist(); }catch(err){}
      try{ updateSavedBtn(); }catch(err){}
      const ms = document.querySelector('#modal [data-msave]');
      if(ms) ms.textContent = '\u2665 Saved';
    }
    const row = wt.parentElement;
    if(row && typeof getWlTag === 'function'){
      row.querySelectorAll('[data-wltag]').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-wltag') === getWlTag(tt)); });
    }
    if(state.wlTag) render();
    return;
  }
  const mo=e.target.closest('[data-more]');
  if(mo){ const d=DATA.find(x=>x.t===mo.dataset.more);
    if(d && d.g && d.g.length){ state.gq=d.g[0]; render(); window.scrollTo({top:0,behavior:'smooth'}); }
    return; }
  // clicking anywhere on a card (poster, title, summary) opens the detail window
  const card=e.target.closest('.card[data-title]');
  if(card && !e.target.closest('button,a')){
    const d=DATA.find(x=>x.t===card.dataset.title);
    if(d){ try{ learnClick(d.t); }catch(err){} openModal(d); }
    return;
  }
});
function deriveOcc(d){
  return OCCASIONS.filter(o=>d.m.some(m=>o.moods.includes(m)) || d.g.some(g=>o.genres.includes(g))).map(o=>o.label);
}
function syncUrl(){
  const p=new URLSearchParams();
  if(state.cat.size) p.set('cat',[...state.cat].join(','));
  if(state.type.size) p.set('type',[...state.type].join(','));
  if(state.era!=='all') p.set('era',state.era);
  if(state.hitflop && state.hitflop!=='all') p.set('hf',state.hitflop);
  if(state.fresh && state.fresh!=='all') p.set('fresh',state.fresh);
  if(state.olang && state.olang.size) p.set('lang',[...state.olang].join(','));
  if(state.genres && state.genres.size) p.set('g',[...state.genres].join(','));
  if(state.minRating) p.set('min',String(state.minRating));
  if(state.cert && state.cert.size) p.set('cert',[...state.cert].join(','));
  if(state.freeOnly) p.set('free','1');
  if(state.occasion!=='all') p.set('occ',state.occasion);
  if(state.rel!=='month') p.set('rel',state.rel);
  if(state.dub) p.set('dub','1');
  if(state.src!=='all') p.set('src',state.src);
  if(state.ott.size) p.set('ott',[...state.ott].join(','));
  if(state.coll!=='all') p.set('coll',state.coll);
  if(state.fr!=='all') p.set('fr',state.fr);
  if(state.sort!=='new') p.set('sort',state.sort);
  if(state.rt!=='all') p.set('rt',state.rt);
  if(state.company!=='all') p.set('comp',state.company);
  if(state.gems) p.set('gems','1');
  if(state.safe) p.set('safe','1');
  if(!state.hideWatched) p.set('hidew','0');
  if(state.q) p.set('q',state.q);
  if(state.moods.size) p.set('moods',[...state.moods].join('|'));
  if(state.savedOnly) p.set('saved','1');
  const qs=p.toString();
  history.replaceState(null,'',(qs?('?'+qs):location.pathname)+(location.hash||''));
}
function updateSavedBtn(){
  const c = document.getElementById('savedCount'); if(c) c.textContent = watchlist.size;
  const b = document.getElementById('savedBtn');  if(b) b.classList.toggle('on', state.savedOnly);
}
function activeFilters(){
  const a=[];
  if(state.q) a.push('search "'+state.q+'"');
  if(state.cat.size) a.push([...state.cat].map(c=>CATS[c]?CATS[c].label:c).join(', '));
  if(state.type.size) a.push([...state.type].join(', '));
  if(state.genres && state.genres.size) a.push([...state.genres].join(', '));
  if(state.olang && state.olang.size) a.push([...state.olang].join(', '));
  if(state.cert && state.cert.size) a.push('Rated '+[...state.cert].join(', '));
  if(state.minRating) a.push('★'+state.minRating+'+');
  if(state.freeOnly) a.push('Free');
  if(state.subsOnly) a.push('Subscription');
  if(state.hitflop && state.hitflop!=='all') a.push(state.hitflop);
  if(state.fresh && state.fresh!=='all') a.push('New: '+state.fresh);
  if(state.situationKey) a.push(state.situationKey);
  if(state.vibe && state.vibe.length) a.push('Vibe: '+state.vibe.join('+'));
  if(state.era!=='all') a.push(state.era==='classic' ? 'Pre-2000' : (state.era==='modern' ? '2000+' : state.era));
  if(state.occasion!=='all'){ const oc=OCCASIONS.find(o=>o.k===state.occasion); if(oc) a.push(oc.label); }
  if(state.rel!=='all' && state.rel!=='month') a.push(REL_LABEL[state.rel]||state.rel);
  if(state.dub) a.push('Hindi Dubbed');
  if(state.src!=='all') a.push({youtube:'YouTube',catalogue:'Catalogue',wikidata:'Wikidata',tmdb:'TMDB',jikan:'MyAnimeList'}[state.src]||state.src);
  if(state.ott.size) a.push([...state.ott].join(', '));
  if(state.coll!=='all'){ const co=COLLECTIONS.find(c=>c.k===state.coll); if(co) a.push(co.label); }
  if(state.fr!=='all') a.push(state.fr);
  if(state.gq) a.push('genre: '+state.gq);
  if(state.rt!=='all') a.push({u90:'under 1½ hr',u120:'under 2 hrs',p120:'2 hrs +'}[state.rt]||state.rt);
  if(state.gems || state.gemsMode) a.push('Hidden gems');
  if(state.safe) a.push('Family-safe');
  if(state.company!=='all') a.push('with '+state.company);
  if(state.moods.size) a.push([...state.moods].join(', '));
  if(state.savedOnly) a.push('Saved only');
  return a;
}
function setPillRow(id, attr, val){
  const r=document.getElementById(id); if(!r) return;
  r.querySelectorAll('.pill').forEach(p=>p.classList.toggle('on', p.dataset[attr]===val));
}
/* multi-select rows: a pill is on when its value is in the set ("all" when the set is empty) */
function syncRow(id, attr, set){
  const r=document.getElementById(id); if(!r) return;
  r.querySelectorAll('.pill').forEach(p=>{
    const v=p.dataset[attr];
    p.classList.toggle('on', v==='all' ? set.size===0 : set.has(v));
  });
}
function clearAllFilters(){
  state.hitflop='all'; state.fresh='all';
  state.cat.clear(); state.moods.clear(); state.type.clear(); state.era='all';
  state.occasion='all'; state.rel='thisweek'; state.dub=false; state.src='all'; state.ott.clear();
  state.coll='all'; state.fr='all'; state.sort='new'; state.rt='all'; state.gems=false; state.safe=false;
  state.company='all'; state.gq=''; state.savedOnly=false; state.q='';
  state.trendOnly=null; state.only=null; state.gemsMode=false; state.topN=0; state.minRating=0;
  state.vibe=null; state.genres=new Set(); state.olang=new Set(); state.cert=new Set();
  state.freeOnly=false; state.subsOnly=false; state.situation=null; state.situationKey=null;
  state.endsStrong=false; state.noBadEnds=false; state.wlTag='';
  const q=document.getElementById('q'); if(q) q.value='';
  const qc=document.getElementById('qclear'); if(qc) qc.hidden=true;
  setPillRow('catRow','cat','all'); setPillRow('typeRow','type','all');
  setPillRow('eraRow','era','all'); setPillRow('occRow','occ','all');
  setPillRow('relRow','rel','thisweek'); setPillRow('audRow','aud','all'); setPillRow('srcRow','src','all');
  setPillRow('ottRow','ott','all'); setPillRow('collRow','coll','all');
  setPillRow('frRow','fr','all'); setPillRow('sortRow','sort','new');
  setPillRow('compRow','comp','all'); setPillRow('rtRow','rt','all');
  setPillRow('hfRow','hf','all'); setPillRow('freshRow','fresh','all');
  document.querySelectorAll('#qualRow .pill,#moodRow .pill,#genreRow .pill,#olangRow .pill,#certRow .pill,#libRow [data-wlshelf]').forEach(p=>p.classList.remove('on'));
  document.querySelectorAll('#genreRow [data-k="all"],#olangRow [data-k="all"],#certRow [data-k="all"],#freeRow [data-free="0"]').forEach(p=>p.classList.add('on'));
  ['#quickPicks','#moodPicks','#trendPicks','#topPicks','#ottPicks','#vibePicks','#sitPicks'].forEach(function(sel){
    document.querySelectorAll(sel+' .qp').forEach(function(p){ p.classList.remove('on'); });
  });
  render();
}




/* ---- Life situation: people rarely ask for a genre, they ask for what they are going through ---- */
let SITUATIONS={};
function buildSitPicks(){
  const row=document.getElementById('sitPicks'); if(!row) return;
  const keys=Object.keys(SITUATIONS);
  if(!keys.length) return;
  row.innerHTML = keys.map(function(k){
    return '<button class="qp" data-sit="'+esc(k)+'" type="button">'+esc(k)+'</button>';
  }).join('');
  row.addEventListener('click',function(e){
    const b=e.target.closest('.qp'); if(!b) return;
    const k=b.dataset.sit;
    const spec=SITUATIONS[k]||{};
    const set=(spec.titles||[]).map(function(t){ return String(t).toLowerCase(); });
    if(state.situation && state.situation.length===set.length && state.situation.every(function(x){ return set.indexOf(x)>=0; })){
      state.situation=null; state.situationKey=null; b.classList.remove('on');
    } else {
      state.situation=set; state.situationKey=k;
      row.querySelectorAll('.qp').forEach(function(p){ p.classList.remove('on'); });
      b.classList.add('on');
    }
    if(state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
    render(); closeRailIfMobile();
  });
}
