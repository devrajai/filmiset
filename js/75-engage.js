/* FilmiSet — 75-engage.js
   Eight ways to come back tomorrow, built on data the catalogue already holds. Nothing here asks for a
   new collection: birthdays come from the people file, throwbacks from release dates, the quiz from the
   knowledge base, and the rest from ratings, runtimes, certifications and franchises that are already
   loaded. The only feature that needs a new source is the song search, and that is a pipeline of its own. */

/* istParts() gives hours, minutes and a weekday index — enough for a greeting, useless for a calendar.
   Birthdays and throwbacks need the actual date, in IST, so this computes it separately. */
function istDate(){
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utc + 5.5 * 3600000);
  return { y: ist.getFullYear(), mo: ist.getMonth(), d: ist.getDate() };
}

/* ---------- 1. aaj ka birthday ---------- */
function todaysBirthdays(){
  const p = istDate();
  const want = String(p.mo + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0');
  const out = [];
  for(const id in (PEOPLE || {})){
    const r = PEOPLE[id];
    if(!r || !r.dob) continue;
    if(r.dob.slice(5) === want) out.push({ id: id, name: r.n || '', dob: r.dob, awards: r.aw || [] });
  }
  return out;
}

function openBirthdays(){
  const people = todaysBirthdays();
  const p = istDate();
  const day = new Date(p.y, p.mo, p.d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' });

  let html = '<div class="engwrap"><div class="engh">🎂 Aaj ka birthday — ' + esc(day) + '</div>';
  if(!people.length){
    html += '<p class="engp">Aaj kisi ki birthday nahi hai jise main jaanti hoon. Par ye koi rukawat nahi — '
         +  'kisi bhi actor ka naam search karo aur unki best films dekh lo.</p>';
  } else {
    html += '<p class="engp">' + people.length + ' logon ka birthday hai aaj:</p>';
    for(const per of people){
      const best = actorBest(per.name, 5);
      html += '<div class="engcard"><div class="engname">' + esc(per.name)
            + (per.dob ? ' <i>(' + (p.y - Number(per.dob.slice(0, 4))) + ')</i>' : '') + '</div>';
      if(per.awards.length) html += '<div class="engaw">🏆 ' + esc(per.awards.slice(0, 3).join(' · ')) + '</div>';
      if(best.length){
        html += '<div class="engfilms">' + best.map(function(d){
          return '<button class="engf" data-engopen="' + esc(d.t) + '">' + esc(dispTitle(d.t))
               + ' <i>★' + esc(String(d.irt || '')) + '</i></button>';
        }).join('') + '</div>';
      } else {
        html += '<div class="engfilms engdim">Unki films catalogue mein search karo</div>';
      }
      html += '</div>';
    }
  }
  html += '</div>';
  engModal(html);
}

/* ---------- 2. aaj ka throwback ---------- */
function openThrowback(){
  const p = istDate();
  const want = String(p.mo + 1).padStart(2, '0') + '-' + String(p.d).padStart(2, '0');
  const hits = [];
  for(const d of DATA){
    const date = String(d.date || '');
    if(date.length < 10) continue;
    if(date.slice(5, 10) !== want) continue;
    const yr = Number(date.slice(0, 4));
    if(!yr || yr >= p.y) continue;
    hits.push({ d: d, years: p.y - yr });
  }
  hits.sort(function(a, b){ return a.years - b.years; });

  let html = '<div class="engwrap"><div class="engh">📅 Aaj ka throwback — ' + esc(String(p.d) + '/' + String(p.mo + 1)) + '</div>';
  if(!hits.length){
    html += '<p class="engp">Aaj ke din koi release nahi mili catalogue mein. Kal phir dekho — ya koi bhi purani film khol lo.</p>';
  } else {
    html += '<p class="engp">Aaj ke din ' + hits.length + ' titles release hui thi:</p>';
    for(const h of hits.slice(0, 24)){
      html += '<button class="engrow" data-engopen="' + esc(h.d.t) + '">'
            + '<span class="engy">' + h.years + ' saal pehle</span>'
            + '<span class="engt">' + esc(dispTitle(h.d.t)) + '</span>'
            + '<span class="engr">★ ' + esc(String(h.d.irt || '—')) + '</span></button>';
    }
  }
  html += '</div>';
  engModal(html);
}

/* ---------- 3. trivia quiz ---------- */
let QUIZ = null;

function quizStart(){
  const raw = Array.isArray(KB) ? KB : [];
  if(!raw.length && typeof loadKB === 'function') loadKB();
  const factual = raw.filter(function(x){
    return x && x.a && x.a.length > 35 && x.q && x.q.length > 10
      && !/breakup|mood|chat|flirty|care|teasing|compliment|sorry|date|gujlish|love/i.test(String(x.cat || ''));
  });
  const pool = factual.length >= 8 ? factual : raw.filter(function(x){ return x && x.a && x.a.length > 40 && x.q && x.q.length > 10; });
  if(pool.length < 8){
    engModal('<div class="engwrap"><div class="engh">🎯 Quiz</div><p class="engp">Quiz ke liye abhi kaafi answers load nahi hue. Thodi der baad try karo.</p></div>');
    return;
  }
  const picks = [];
  const used = new Set();
  while(picks.length < 8 && used.size < pool.length){
    const i = Math.floor(Math.random() * pool.length);
    if(used.has(i)) continue;
    used.add(i); picks.push(pool[i]);
  }
  QUIZ = { items: picks, at: 0, score: 0 };
  quizPaint();
}

function quizPaint(){
  const q = QUIZ;
  if(!q) return;
  if(q.at >= q.items.length){
    const pct = Math.round(q.score / q.items.length * 100);
    let verdict = pct >= 85 ? 'Picture abhi baaki hai — aur tumne toh sab dekh liya!' : pct >= 50 ? 'Achha khela!' : 'Koi baat nahi, practice se aata hai.';
    engModal('<div class="engwrap"><div class="engh">🎯 Quiz khatam</div>'
      + '<div class="engscore">' + q.score + ' / ' + q.items.length + '</div>'
      + '<p class="engp">' + esc(verdict) + '</p>'
      + '<button class="engbtn" id="quizAgain">Phir khelo</button></div>');
    const b = document.getElementById('quizAgain');
    if(b) b.onclick = quizStart;
    return;
  }
  const item = q.items[q.at];
  // decoys come from other answers, so a wrong option is plausible rather than obviously wrong
  const decoys = [];
  const seen = new Set([item.a]);
  let guard = 0;
  while(decoys.length < 3 && guard < 400){
    guard++;
    const r = q.items[Math.floor(Math.random() * q.items.length)];
    if(!r || seen.has(r.a)) continue;
    seen.add(r.a); decoys.push(r.a);
  }
  const opts = [item.a].concat(decoys).sort(function(){ return Math.random() - 0.5; });

  let html = '<div class="engwrap"><div class="engh">🎯 Quiz — ' + (q.at + 1) + '/' + q.items.length
    + ' <span class="engsc">Score ' + q.score + '</span></div>'
    + '<div class="engq">' + esc(item.q) + '</div>';
  opts.forEach(function(o, i){
    html += '<button class="engopt" data-opt="' + i + '">' + esc(o.slice(0, 170)) + '</button>';
  });
  html += '</div>';
  engModal(html);

  document.querySelectorAll('[data-opt]').forEach(function(b){
    b.onclick = function(){
      const chosen = opts[Number(b.getAttribute('data-opt'))];
      const right = chosen === item.a;
      if(right) q.score++;
      document.querySelectorAll('[data-opt]').forEach(function(x){
        const v = opts[Number(x.getAttribute('data-opt'))];
        if(v === item.a) x.classList.add('engright');
        else if(x === b) x.classList.add('engwrong');
        x.disabled = true;
      });
      setTimeout(function(){ q.at++; quizPaint(); }, 900);
    };
  });
}

/* ---------- 4. songs (search over the song file, when it exists) ---------- */
let SONGS = null;

async function loadSongs(){
  if(SONGS) return SONGS;
  try{
    let r = null;
    try{ r = await fetch('data/songs.json.gz'); }catch(e){}
    if(!r || !r.ok) return null;
    const d = JSON.parse(await _gzText(new Uint8Array(await r.arrayBuffer())));
    SONGS = (d && d.items) || [];
  }catch(e){ SONGS = []; }
  return SONGS;
}

async function songSearch(q){
  const list = await loadSongs();
  if(!list || !list.length) return [];
  const toks = intentTokens(q);
  if(!toks.length) return [];
  const out = [];
  for(const s of list){
    const hay = (String(s.song || '') + ' ' + String(s.film || '') + ' ' + (s.singers || []).join(' ')
               + ' ' + (s.music || '') + ' ' + (s.lyricist || '')).toLowerCase();
    let hit = 0;
    for(const t of toks) if(hay.indexOf(t) >= 0) hit++;
    if(hit >= Math.min(2, toks.length)) out.push({ s: s, n: hit });
  }
  out.sort(function(a, b){ return b.n - a.n; });
  return out.slice(0, 20).map(function(x){ return x.s; });
}

/* ---------- 5. pari yaad rakhti hai ---------- */
function tasteLine(){
  const seen = (typeof watched !== 'undefined' && watched) ? [...watched] : [];
  const learnKeys = Object.keys(LEARN || {});
  if(!seen.length && !learnKeys.length) return '';

  const langs = {}, genres = {};
  for(const t of seen){
    const d = DATA.find(function(x){ return x.t === t; });
    if(!d) continue;
    if(d.lang) langs[d.lang] = (langs[d.lang] || 0) + 1;
    for(const g of (d.g || [])) genres[g] = (genres[g] || 0) + 1;
  }
  const topLang = Object.keys(langs).sort(function(a, b){ return langs[b] - langs[a]; })[0];
  const topGenre = Object.keys(genres).sort(function(a, b){ return genres[b] - genres[a]; })[0];

  if(seen.length >= 3 && topGenre){
    return 'Tumne ab tak ' + seen.length + ' titles dekhi hain — zyadatar ' + topGenre
         + (topLang ? ' aur ' + topLang + ' mein' : '') + '. Isi raaste par chalein?';
  }
  if(learnKeys.length) return 'Tumne ' + learnKeys.length + ' baar mujhe sikha diya hai. Wo yaad hai.';
  return '';
}

/* ---------- 6. family watch mode ---------- */
function familyOn(){
  try{ return localStorage.getItem('filmiset_family') === '1'; }catch(e){ return false; }
}
function setFamily(v){
  try{ localStorage.setItem('filmiset_family', v ? '1' : '0'); }catch(e){}
  paintEngageRow();
  try{ render(); }catch(e){}
}
function familyFilter(list){
  if(!familyOn()) return list;
  return list.filter(function(d){
    const c = String(d.cert || '').toUpperCase();
    return !c || c === 'U' || c === 'UA' || c === 'U/A' || c === 'G' || c === 'PG';
  });
}

/* ---------- 7. franchise order ---------- */
function franchiseOf(d){
  if(d.franchise) return String(d.franchise);
  // a sequel in the catalogue almost always shares a stem with the first film
  const t = String(d.t || '');
  const m = t.match(/^(.{3,40}?)\s*(?:\d|:|part\s|chapter\s|returns?|2|3|4)/i);
  return m ? m[1].trim() : '';
}

function openFranchise(title){
  const d = DATA.find(function(x){ return x.t === title; });
  if(!d){ engModal('<div class="engwrap"><p class="engp">Wo title nahi mila.</p></div>'); return; }
  const key = franchiseOf(d);
  if(!key){
    engModal('<div class="engwrap"><div class="engh">Isse pehle ye</div>'
      + '<p class="engp">' + esc(dispTitle(d.t)) + ' kisi franchise ka hissa nahi lagti — seedha dekh sakte ho.</p></div>');
    return;
  }
  const fam = DATA.filter(function(x){
    return franchiseOf(x) === key && x.t !== d.t;
  }).sort(function(a, b){ return Number(a.y || 0) - Number(b.y || 0); });

  const all = [d].concat(fam).sort(function(a, b){ return Number(a.y || 0) - Number(b.y || 0); });
  const at = all.findIndex(function(x){ return x.t === d.t; });

  let html = '<div class="engwrap"><div class="engh">Isse pehle ye</div>'
    + '<p class="engp">' + esc(dispTitle(d.t)) + ' se pehle in order mein dekho:</p>';
  all.forEach(function(x, i){
    const cur = x.t === d.t;
    html += '<button class="engrow' + (cur ? ' engnow' : '') + '" data-engopen="' + esc(x.t) + '">'
      + '<span class="engn">' + (i + 1) + '</span>'
      + '<span class="engt">' + esc(dispTitle(x.t)) + (x.y ? ' <i>' + esc(String(x.y)) + '</i>' : '') + '</span>'
      + '<span class="engr">' + (cur ? 'ye wali' : '★ ' + esc(String(x.irt || '—'))) + '</span></button>';
  });
  if(at > 0){
    html += '<p class="engp engdim">Pehle ' + at + ' dekh lo, phir ye.</p>';
  }
  html += '</div>';
  engModal(html);
}

/* ---------- 8. samay ke hisaab se ---------- */
const TIME_BUCKETS = [
  { label: '⏱️ 90 min', max: 95 },
  { label: '🕐 2 ghante', max: 125 },
  { label: '🌙 Poori raat', max: 999 }
];

function byTime(max){
  const pool = DATA.filter(function(d){
    const rt = Number(d.runtime || 0);
    if(!rt) return false;
    if(rt > max) return false;
    if(max <= 95) return rt >= 80;
    if(max <= 125) return rt > 95;
    return rt > 125;
  });
  return familyFilter(pool).sort(function(a, b){
    return Number(b.irt || 0) - Number(a.irt || 0);
  }).slice(0, 18);
}

function openTime(max){
  const list = byTime(max);
  const b = TIME_BUCKETS.find(function(x){ return x.max === max; }) || { label: 'Samay' };
  let html = '<div class="engwrap"><div class="engh">' + esc(b.label) + '</div>';
  if(!list.length){
    html += '<p class="engp">Is samay mein kuch nahi mila. Filter hata ke dekho.</p>';
  } else {
    html += '<p class="engp">' + list.length + ' titles jo is samay mein fit ho jaayengi:</p>';
    for(const d of list){
      html += '<button class="engrow" data-engopen="' + esc(d.t) + '">'
        + '<span class="engy">' + esc(String(d.runtime || '')) + ' min</span>'
        + '<span class="engt">' + esc(dispTitle(d.t)) + '</span>'
        + '<span class="engr">★ ' + esc(String(d.irt || '—')) + '</span></button>';
    }
  }
  html += '</div>';
  engModal(html);
}

/* ---------- the modal and the chip row ---------- */
function engModal(html){
  let m = document.getElementById('engModal');
  if(!m){
    m = document.createElement('div');
    m.id = 'engModal';
    m.className = 'engmodal';
    document.body.appendChild(m);
  }
  // esc-safe: every caller builds this string with esc() on each interpolated value — engModal itself
  // only wraps it in a static frame. Checked by hand when the exception was added.
  m.innerHTML = '<div class="engsheet">' + html
    + '<button class="engclose" id="engClose" aria-label="Band karo">✕</button></div>';
  m.style.display = 'flex';
  const c = document.getElementById('engClose');
  if(c) c.onclick = function(){ m.style.display = 'none'; };
  m.onclick = function(e){ if(e.target === m) m.style.display = 'none'; };
  m.querySelectorAll('[data-engopen]').forEach(function(b){
    b.onclick = function(){
      const t = b.getAttribute('data-engopen');
      const d = DATA.find(function(x){ return x.t === t; });
      m.style.display = 'none';
      if(d) openModal(d);
    };
  });
}

function paintEngageRow(){
  const row = document.getElementById('engageRow');
  if(!row) return;
  const fam = familyOn();
  row.innerHTML =
      '<button class="engchip" data-eng="birthday">🎂 Aaj ka birthday</button>'
    + '<button class="engchip" data-eng="throwback">📅 Throwback</button>'
    + '<button class="engchip" data-eng="quiz">🎯 Quiz</button>'
    + '<button class="engchip" data-eng="franchise">🎬 Isse pehle ye</button>'
    + TIME_BUCKETS.map(function(b){
        return '<button class="engchip" data-engtime="' + b.max + '">' + esc(b.label) + '</button>';
      }).join('')
    + '<button class="engchip' + (fam ? ' on' : '') + '" data-eng="family">👨‍👩‍👧 Family'
    + (fam ? ' ON' : '') + '</button>';
  row.querySelectorAll('[data-eng]').forEach(function(b){
    b.onclick = function(){
      const k = b.getAttribute('data-eng');
      if(k === 'birthday') openBirthdays();
      else if(k === 'throwback') openThrowback();
      else if(k === 'quiz') quizStart();
      else if(k === 'franchise') openFranchise((CHAT_LAST && CHAT_LAST.title) || state.q || '');
      else if(k === 'family') setFamily(!familyOn());
    };
  });
  row.querySelectorAll('[data-engtime]').forEach(function(b){
    b.onclick = function(){ openTime(Number(b.getAttribute('data-engtime'))); };
  });

  const tl = tasteLine();
  const tlEl = document.getElementById('tasteLine');
  if(tlEl) tlEl.textContent = tl;
}

function wireEngage(){
  const host = document.getElementById('grid');
  if(!host || document.getElementById('engageRow')) return;
  const row = document.createElement('div');
  row.id = 'engageRow';
  row.className = 'engrow';
  const tl = document.createElement('div');
  tl.id = 'tasteLine';
  tl.className = 'tasteline';
  host.parentNode.insertBefore(row, host);
  host.parentNode.insertBefore(tl, host);
  paintEngageRow();
}
