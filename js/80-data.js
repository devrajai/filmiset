/* FilmiSet — 80-data.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
function paintVoiceSwitch(){
  const el = document.getElementById('voiceSwitch');
  if(!el) return;
  const v = pariVoice();
  el.innerHTML = '<button class="vsw' + (v === 'neutral' ? ' on' : '') + '" data-voice="neutral">🎬 Neutral</button>'
    + '<button class="vsw' + (v === 'chatty' ? ' on' : '') + '" data-voice="chatty">💛 Chatty</button>';
  el.querySelectorAll('[data-voice]').forEach(function(b){
    b.onclick = function(){ setPariVoice(b.getAttribute('data-voice')); };
  });
}

/* ================= a greeting that knows what time it is =================
   "Hi" at nine in the morning and "hi" at one in the morning are not the same message, and answering
   both the same way is what makes a chat feel like a form. India runs on one clock, so the greeting is
   computed in IST rather than trusting the device's timezone — a phone set to another zone should still
   be greeted by Indian time, because that is where the person is.
   The greeting also carries a suggestion, because at midnight a three-hour film is not a kindness. */
function istParts(){
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const ist = new Date(utc + 5.5 * 3600000);
  return { h: ist.getHours(), m: ist.getMinutes(), d: ist.getDay() };
}

function greetingFor(parts){
  const h = parts.h;
  if(h >= 5 && h < 12){
    return { hi: 'Suprabhat', en: 'Good morning', emoji: '🌅',
             mood: ['Calm', 'Feel-Good'], minutes: 0,
             tip: 'Subah ke liye halki shuruaat — chai ke saath kuch achha.' };
  }
  if(h >= 12 && h < 16){
    return { hi: 'Namaskar', en: 'Good afternoon', emoji: '☀️',
             mood: ['Comedy', 'Feel-Good'], minutes: 0,
             tip: 'Dopahar mein hasi achhi lagti hai.' };
  }
  if(h >= 16 && h < 20){
    return { hi: 'Shubh sandhya', en: 'Good evening', emoji: '🌇',
             mood: ['Thrilling', 'Comedy'], minutes: 0,
             tip: 'Shaam ho gayi — kuch dilchasp dekhein?' };
  }
  return { hi: 'Shubh ratri', en: 'Good night', emoji: '🌙',
           mood: ['Calm', 'Thrilling'], minutes: 120,
           tip: 'Raat hai — do ghante se chhoti cheez le lijiye.' };
}

const GREET_RE = /^(hi+|hey+|hello+|hii+|namaste|namaskar|namaskaar|kem\s*cho|kem\s*chho|vanakkam|nomoshkar|sat\s*sri\s*akal|hola|yo|sup|good\s*(morning|afternoon|evening|night)|gm|gn)\b[\s!.,]*$/i;

function q0(s){ return hasRegionalScript(String(s||'')) ? deRegional(String(s||'')) : String(s||''); }

function isGreeting(text){
  const t = String(text || '').trim();
  if(!t || t.length > 30) return false;
  return GREET_RE.test(t);
}


/* ================= the talking screen =================
   A chat window, not a search box. People ask in their own words and their own script, and the answer
   is a short sentence plus the films that answer it. There is no model here — the answers come from the
   lexicon, the parser and the catalogue — so it never invents a title or a fact, and when it does not
   understand it says so instead of guessing. The conversation is kept so "aur dikhao" and "iski cast"
   have something to refer to. */
let LEXICON = null;
let CHAT_LOG = [];
let CHAT_LAST = null;      // { title, list } — what the last answer was about

async function loadLexicon(){
  if(LEXICON) return LEXICON;
  try{
    const r = await fetch('data/lexicon.json');
    if(r.ok) LEXICON = await r.json();
  }catch(e){}
  LEXICON = LEXICON || {};
  return LEXICON;
}

/* the lexicon is checked before the built-in parser, because these are the words people actually use */
function lexMatch(text){
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  const hits = { moods: [], genres: [], langs: [], types: [], eras: [], quality: [], ott: [] };
  if(!LEXICON) return hits;
  const scan = function(group, key){
    const table = LEXICON[group] || {};
    for(const phrase in table){
      const re = new RegExp('(^|[^a-z])' + phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)');
      if(re.test(t)) hits[key].push(table[phrase]);
    }
  };
  scan('moods', 'moods');
  scan('genres', 'genres');
  scan('languages', 'langs');
  scan('types', 'types');
  scan('eras', 'eras');
  scan('quality', 'quality');
  scan('ott', 'ott');
  return hits;
}

/* Defense-in-depth HTML sanitizer for chat messages: allows only a small fixed set of safe
   formatting tags and escapes everything else so external KB/sheet strings can never inject script. */
function safeChatHtml(html){
  const s = String(html == null ? '' : html);
  if(!s) return '';
  const allow = /^(?:<\/?(?:b|i|p|br|div|span|a|button)>|<br\s*\/?>|<div\s+class="(?:cfilms|crisis|ct|cg|cnote|cbox|cbtns)">|<span\s+(?:style="opacity:\.7"|class="(?:csrc|cwrong|cpair)")>|<a\s+href="tel:[0-9+\-]+">|<button\s+class="cpill"\s+data-evo="[a-z0-9 ]+">)$/i;
  return s.split(/(<[^>]*>)/g).map(function(part, idx){
    if(idx % 2 === 1){
      if(allow.test(part)) return part;
      return esc(part);
    }
    return part.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }).join('');
}

/* Optional free-tier LLM enhancer (/api/pari). Only called on Vercel/localhost so static GitHub/CF
   Pages mirrors never incur a 404 or error. Fails silently to null if keys are absent or offline. */
function pariApiUrl(){
  if(window._PARI_API_URL) return String(window._PARI_API_URL);
  const h = (typeof location !== 'undefined' && location.hostname) || '';
  if(h === 'filmiset.vercel.app' || h === 'localhost' || h === '127.0.0.1') return '/api/pari';
  return '';
}

async function fetchPariReason(d, message){
  const url = pariApiUrl();
  if(!url || !d || typeof fetch !== 'function') return null;
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const t = ctrl ? setTimeout(function(){ try{ ctrl.abort(); }catch(e){} }, 4000) : null;
  try{
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: String(message || ('Why watch ' + (d.t || '') + (d.y ? ' (' + d.y + ')' : '') + '?')).slice(0, 240),
        title: {
          t: d.t || '',
          y: Number(d.y) || undefined,
          r: Number(d.irt || d.rtg) || undefined,
          v: Number(d.ivot || d.vot) || undefined,
          g: gList(d).slice(0, 4),
          m: (typeof moodsOf === 'function' ? moodsOf(d) : []).slice(0, 4),
          lang: (typeof langOf === 'function' ? langOf(d) : d.lang) || undefined,
          runtime: Number(d.runtime || d.rt) || undefined
        }
      }),
      signal: ctrl ? ctrl.signal : undefined
    });
    if(!r.ok) return null;
    const j = await r.json();
    if(!j || !j.reply) return null;
    return { reply: String(j.reply).slice(0, 600), source: String(j.source || j.provider || '') };
  }catch(e){ return null; }
  finally{ if(t) clearTimeout(t); }
}

const CHAT_STORE_KEY = 'filmiset_pari_chat';
function persistChat(){
  try{
    localStorage.setItem(CHAT_STORE_KEY, JSON.stringify(CHAT_LOG.slice(-20)));
  }catch(e){}
}
function restoreChat(){
  try{
    const raw = JSON.parse(localStorage.getItem(CHAT_STORE_KEY) || '[]');
    if(!Array.isArray(raw)) return;
    CHAT_LOG = raw.filter(function(m){
      return m && (m.who === 'me' || m.who === 'pari') && typeof m.text === 'string';
    }).slice(-20).map(function(m){
      return {
        who: m.who,
        text: m.text.slice(0, 1200),
        films: Array.isArray(m.films) ? m.films.filter(function(x){ return typeof x === 'string' && x.length <= 200; }).slice(0, 6) : [],
        q: typeof m.q === 'string' ? m.q.slice(0, 200) : '',
        src: typeof m.src === 'string' ? m.src.slice(0, 60) : '',
        id: typeof m.id === 'string' ? m.id.slice(0, 40) : ('m' + Date.now())
      };
    });
  }catch(e){}
}
restoreChat();

function chatSay(who, text, films, src){
  CHAT_LOG.push({ who: who, text: text, films: films || [], q: lastTalkQuery || '',
                  src: src || '', id: 'm' + Date.now() + Math.floor(Math.random() * 1000) });
  if(CHAT_LOG.length > 24) CHAT_LOG.shift();
  persistChat();
  paintChat();
}

function chatFilmCardHtml(t){
  const d = (typeof DATA !== 'undefined' && Array.isArray(DATA) ? DATA : []).find(function(x){ return x.t === t; });
  if(!d){
    return '<button class="cpill" data-chatfilm="' + esc(t) + '">' + esc(t) + '</button>';
  }
  const poster = (typeof safeUrl === 'function' && d.poster) ? safeUrl(d.poster) : '';
  const r = Number(d.irt || d.rtg || 0);
  const meta = [];
  if(d.y) meta.push(String(d.y));
  if(r) meta.push('★ ' + r);
  const otts = (d.o || []).slice(0, 2).join(', ');
  return '<button class="ccard" data-chatfilm="' + esc(d.t) + '" type="button">'
    + (poster ? '<img class="ccard-img" src="' + esc(poster) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : '<span class="ccard-ph" aria-hidden="true">🎬</span>')
    + '<span class="ccard-info"><b>' + esc(dispTitle(d.t)) + '</b>'
    + (meta.length ? '<i>' + esc(meta.join(' · ')) + '</i>' : '')
    + (otts ? '<em>' + esc(otts) + '</em>' : '')
    + '</span></button>';
}

function paintChat(){
  const box = document.getElementById('chatLog');
  if(!box) return;
  box.innerHTML = CHAT_LOG.map(function(m, idx){
    if(m.who === 'me'){
      return '<div class="cmsg me"><b>Aap</b><span>' + esc(m.text) + '</span></div>';
    }
    const films = (m.films || []).slice(0, 6).map(chatFilmCardHtml).join('');
    const chips = (idx === CHAT_LOG.length - 1 && typeof replyChipsHtml === 'function') ? replyChipsHtml(true) : '';
    return '<div class="cmsg pari"><b>Pari</b><span>' + safeChatHtml(m.text) + '</span>'
      + (m.src ? '<span class="csrc">' + esc(m.src) + '</span>' : '')
      + '<button class="cspeak" data-speak="' + esc(m.id) + '" aria-label="Suno" title="Suno">🔊</button>'
      + (films ? '<div class="cfilms ccards">' + films + '</div>' : '')
      + (m.wrong ? '<div class="cwrong">Theek kar diya — agli baar ye nahi aayega.</div>'
                 : (films ? '<button class="cno" data-wrong="' + esc(m.id) + '">❌ Galat</button>' : ''))
      + chips
      + '</div>';
  }).join('');
  if(typeof wireReplyChips === 'function') wireReplyChips(box);
  box.scrollTop = box.scrollHeight;

  box.querySelectorAll('[data-speak]').forEach(function(b){
    b.onclick = function(){
      try{
        if(!('speechSynthesis' in window)) return;
        const m = CHAT_LOG.find(function(x){ return String(x.id) === String(b.getAttribute('data-speak')); });
        if(!m) return;
        const txt = String(m.text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
        if(!txt) return;
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(txt.slice(0, 400));
        u.lang = /[\u0900-\u097F]/.test(txt) ? 'hi-IN' : 'en-IN';
        u.rate = 1;
        speechSynthesis.speak(u);
        b.textContent = '⏹';
        u.onend = function(){ b.textContent = '🔊'; };
      }catch(e){}
    };
  });

  box.querySelectorAll('[data-wrong]').forEach(function(b){
    b.onclick = function(){
      const id = b.getAttribute('data-wrong');
      const m = CHAT_LOG.find(function(x){ return String(x.id) === String(id); });
      if(!m) return;
      m.wrong = true;
      // the titles it offered are marked as not-wanted for the phrase that produced them
      const q = m.q || lastTalkQuery;
      /* the phrase itself is recorded too. Blocking the titles only stops those from reappearing; it says
         nothing about the question that missed, and the question is what a better answer has to be
         written for. This is what the export carries to the sheet. */
      if(q){
        EVO.fails = EVO.fails || [];
        const nq = String(q).toLowerCase().trim().slice(0, 140);
        if(nq && EVO.fails.indexOf(nq) < 0){ EVO.fails.push(nq); evoSave(); }
      }
      if(q && m.films && m.films.length){
        const k = learnKey(q);
        const rec = LEARN[k] || { f: null, c: [], n: 0, no: [] };
        rec.no = rec.no || [];
        for(const t of m.films){ if(rec.no.indexOf(t) < 0) rec.no.push(t); }
        rec.no = rec.no.slice(0, 40);
        // what it said was wanted is no longer wanted
        if(rec.c) rec.c = rec.c.filter(function(t){ return rec.no.indexOf(t) < 0; });
        LEARN[k] = rec;
        learnSave();
      }
      paintChat();
      paintLearnCount();
    };
  });
  box.querySelectorAll('[data-chatfilm]').forEach(function(b){
    b.onclick = function(){
      const t = b.getAttribute('data-chatfilm');
      const d = DATA.find(function(x){ return x.t === t; });
      if(d){ closeModal(); openModal(d); }
    };
  });
}

/* ---- narrowing the last answer ----
   "usme se jo 2019 ki hai" and "jo lambi hai" are follow-ups about the list already on screen, not new
   questions. Each filters CHAT_LAST.list rather than starting again, which is what a person means when
   they say "usme se". */
function chatNarrow(text){
  const t = String(text || '').toLowerCase().trim();
  if(!CHAT_LAST || !CHAT_LAST.list || !CHAT_LAST.list.length) return false;
  if(!/usme|usmein|isme|inme|out of|among|jo\b|wali|wala/.test(t)) return false;

  const pool = CHAT_LAST.list.map(function(n){ return DATA.find(function(x){ return x.t === n; }); }).filter(Boolean);
  if(!pool.length) return false;

  let kept = pool, said = '';

  const yr = t.match(/\b(19|20)\d{2}\b/);
  if(yr){
    const y = parseInt(yr[0], 10);
    kept = pool.filter(function(d){ return Number(d.y) === y; });
    said = y + ' ki';
  }
  const dec = t.match(/\b(19|20)\d0s\b/);
  if(dec){
    const base = parseInt(dec[0], 10);
    kept = pool.filter(function(d){ const y = Number(d.y) || 0; return y >= base && y < base + 10; });
    said = dec[0] + ' ki';
  }
  if(/lambi|long|badi/.test(t)){
    kept = (kept.length ? kept : pool).filter(function(d){ return (Number(d.runtime) || 0) >= 130 || /2h\s*[1-9]/.test(lengthLabel(d) || ''); });
    said = 'lambi';
  }
  if(/chhoti|short|kam time/.test(t)){
    kept = (kept.length ? kept : pool).filter(function(d){ const r = Number(d.runtime) || 0; return r > 0 && r <= 100; });
    said = 'chhoti';
  }
  if(/nayi|new|recent|latest/.test(t)){
    kept = (kept.length ? kept : pool).filter(function(d){ return (Number(d.y) || 0) >= 2020; });
    said = 'nayi';
  }
  if(/purani|old|classic/.test(t)){
    kept = (kept.length ? kept : pool).filter(function(d){ return (Number(d.y) || 0) > 0 && Number(d.y) < 2000; });
    said = 'purani';
  }
  /* "usme se ajay devgn ki" has no "jo" to anchor on, so the name is also taken from whatever sits
     between "se" and the trailing ki/ka */
  const act = t.match(/\b(?:jo|with)\s+([a-z\s]{4,25}?)(?:\s+ki|\s+ka|\s+hai|$)/)
           || t.match(/\b(?:se|mein|me)\s+([a-z\s]{4,25}?)\s+(?:ki|ka|ke)\b/);
  if(act && act[1]){
    const who = act[1].trim().replace(/\b(jo|hai|ki|ka|ke)\b/g, '').trim();
    if(who.length < 3) return false;
    const byActor = (kept.length ? kept : pool).filter(function(d){
      return (d.cast || []).some(function(c){ return String(c).toLowerCase().indexOf(who) >= 0; });
    });
    if(byActor.length){ kept = byActor; said = who + ' ki'; }
  }

  if(!said) return false;
  if(!kept.length){
    chatSay('pari', 'Us list mein ' + esc(said) + ' kuch nahi hai. Poori list se dhoondhun?');
    return true;
  }
  CHAT_LAST = {
    title: kept[0].t,
    list: kept.map(function(d){ return d.t; }),
    querySpec: CHAT_LAST.querySpec || null,
    shown: [...new Set((CHAT_LAST.shown || []).concat(kept.map(function(d){ return d.t; })))]
  };
  chatSay('pari', voiceLine(
    'Us list mein se ' + esc(said) + ':',
    'Us list mein se ' + esc(said) + ' yeh rahi! ✨'
  ), kept.map(function(d){ return d.t; }));
  return true;
}

/* answers a follow-up about whatever the last answer was */
function chatFollowUp(text){
  const t = String(text || '').toLowerCase().trim();
  if(!CHAT_LAST) return false;

  if(/^(aur|more|zyada|doosri|next)\b/.test(t) || /aur dikhao|more dikhao/.test(t)){
    const shown = new Set((CHAT_LAST.shown || CHAT_LAST.list || []).concat([...watched]));
    let more = [];
    if(CHAT_LAST.querySpec){
      const spec = Object.assign({}, CHAT_LAST.querySpec, {
        avoid: [...shown].concat(CHAT_LAST.querySpec.avoid || [])
      });
      more = smartPick(spec, 6);
    } else {
      more = DATA.filter(function(d){
        return !shown.has(d.t) && d.t !== CHAT_LAST.title && Number(d.irt || d.rtg || 0) >= 6.5;
      }).sort(function(a, b){ return Number(b.ivot || b.vot || 0) - Number(a.ivot || a.vot || 0); })
        .slice(0, 6);
    }
    if(more.length){
      const titles = more.map(function(d){ return d.t; });
      CHAT_LAST.title = titles[0];
      CHAT_LAST.list = titles;
      CHAT_LAST.shown = [...new Set((CHAT_LAST.shown || []).concat(titles))];
      const label = (CHAT_LAST.querySpec && typeof smartWhy === 'function') ? smartWhy(CHAT_LAST.querySpec) : '';
      const line = varyAnswer(voiceLine('Ye bhi dekh sakte ho:', 'Lo aur gems le aayi! ✨ Ye bhi try karo:'));
      chatSay('pari', (label ? '<span style="opacity:.7">' + esc(label) + '</span><br>' : '') + esc(line), titles);
      return true;
    }
    chatSay('pari', voiceLine('Isi filter mein aur titles nahi mile.', 'Is combo ke saare achhe wale khatam — kuch naya try karein?'));
    return true;
  }

  if(/cast|kaun hai|kon hai|actor|star/.test(t)){
    const d = DATA.find(function(x){ return x.t === CHAT_LAST.title; });
    if(d && d.cast && d.cast.length){
      chatSay('pari', '<b>' + esc(d.t) + '</b> mein hain: ' + esc(d.cast.slice(0, 6).join(', ')));
      return true;
    }
    chatSay('pari', '<b>' + esc(CHAT_LAST.title) + '</b> ki cast abhi load nahi hui. Title khol ke dekho — wahan aati hai.');
    return true;
  }

  if(t.split(/\s+/).length <= 4 && !/\breview\b/.test(t) && /achhi|achha|good|worth|dekhun|dekhu|sahi/.test(t)){
    const d = DATA.find(function(x){ return x.t === CHAT_LAST.title; });
    if(d){
      const r = Number(d.irt || d.rtg || 0);
      const v = Number(d.ivot || d.vot || 0);
      if(!r) chatSay('pari', '<b>' + esc(d.t) + '</b> ka rating abhi nahi hai — dekh ke batao kaisi lagi.');
      else chatSay('pari', '<b>' + esc(d.t) + '</b> — ★ ' + r + ' from ' + v.toLocaleString('en-IN')
        + ' votes. ' + voiceLine(
          r >= 8 ? 'Logon ko bahut pasand aayi.' : r >= 7 ? 'Achhi hai.' : 'Mixed hai — trailer dekh lo.',
          r >= 8 ? 'Logo ka full pyaar mila hai ise, pakka dekho! 💛' : r >= 7 ? 'Kaafi solid pick hai, maza aayega!' : 'Thodi mixed hai — pehle trailer check kar lena 😉'
        ));
      return true;
    }
  }

  if(/kahan|where|ott|platform|netflix|prime|hotstar/.test(t)){
    const d = DATA.find(function(x){ return x.t === CHAT_LAST.title; });
    if(d && d.o && d.o.length){ chatSay('pari', '<b>' + esc(d.t) + '</b> yahan hai: ' + esc(d.o.join(', '))); return true; }
    if(d){ chatSay('pari', '<b>' + esc(d.t) + '</b> ka platform abhi pata nahi.'); return true; }
  }

  if(/kitni lambi|runtime|kitna time|length/.test(t)){
    const d = DATA.find(function(x){ return x.t === CHAT_LAST.title; });
    if(d){ chatSay('pari', '<b>' + esc(d.t) + '</b> — ' + esc(lengthLabel(d) || 'runtime pata nahi')); return true; }
  }

  /* Multi-turn constraint refinement: "aur chhoti", "sirf netflix pe", "hindi mein", "8+ rating", "thoda funny" */
  if(CHAT_LAST.querySpec && t.split(/\s+/).length <= 5 && typeof smartPick === 'function'){
    const spec = Object.assign({}, CHAT_LAST.querySpec, {
      moods: (CHAT_LAST.querySpec.moods || []).slice(),
      genres: (CHAT_LAST.querySpec.genres || []).slice(),
      tags: (CHAT_LAST.querySpec.tags || []).slice(),
      avoid: [...watched]
    });
    const notes = [];
    if(/ends?\s*strong/.test(t)){ notes.push('ends strong'); spec.endsStrong = true; }
    const hrCap = t.match(/under\s*(\d+)\s*h/);
    if(hrCap){ notes.push('under ' + hrCap[1] + 'h binge'); spec.maxHours = Number(hrCap[1]); }
    if(/chhoti|short|chhota|kam time|90\s*min|ek\s*ghant/.test(t)){ spec.minutes = 100; notes.push('under 100 min'); }
    if(/netflix/.test(t)){ spec.ott = 'Netflix'; notes.push('Netflix'); }
    else if(/prime|amazon/.test(t)){ spec.ott = 'Prime'; notes.push('Prime Video'); }
    else if(/hotstar|jio/.test(t)){ spec.ott = 'Hotstar'; notes.push('JioHotstar'); }
    else if(/zee5/.test(t)){ spec.ott = 'ZEE5'; notes.push('ZEE5'); }
    else if(/sonyliv/.test(t)){ spec.ott = 'SonyLIV'; notes.push('SonyLIV'); }
    else if(/youtube|free/.test(t)){ spec.ott = 'YouTube'; notes.push('YouTube'); }
    const langs = [['hindi','Hindi'],['gujarati','Gujarati'],['tamil','Tamil'],['telugu','Telugu'],['malayalam','Malayalam'],['kannada','Kannada'],['bengali','Bengali'],['marathi','Marathi'],['punjabi','Punjabi'],['english','English'],['korean','Korean'],['japanese','Japanese']];
    for(const pair of langs){ if(new RegExp('\\b' + pair[0] + '\\b').test(t)){ spec.lang = pair[1]; notes.push(pair[1]); break; } }
    if(/funny|comedy|hansi|maza/.test(t)){ if(spec.genres.indexOf('comedy') < 0) spec.genres.push('comedy'); notes.push('comedy'); }
    if(/thriller|suspense|twist/.test(t)){ if(spec.genres.indexOf('thriller') < 0) spec.genres.push('thriller'); notes.push('thriller'); }
    if(/horror|darr|daraw/.test(t)){ if(spec.genres.indexOf('horror') < 0) spec.genres.push('horror'); notes.push('horror'); }
    if(/calm|halka|light|feel.?good/.test(t)){ if(spec.moods.indexOf('Feel-Good') < 0) spec.moods.push('Feel-Good'); notes.push('light mood'); }
    const rm = t.match(/\b([6-9])(?:\.(\d))?\s*\+/);
    if(rm){ spec.minRating = Number(rm[1] + (rm[2] ? '.' + rm[2] : '')); notes.push('★ ' + spec.minRating + '+'); }
    if(notes.length){
      const refined = smartPick(spec, 6);
      if(refined.length){
        const titles = refined.map(function(d){ return d.t; });
        CHAT_LAST = { title: titles[0], list: titles, querySpec: spec, shown: titles.slice() };
        chatSay('pari', 'Update kar diya (<b>' + esc(notes.join(' · ')) + '</b>):', titles, 'Refined');
        return true;
      }
      chatSay('pari', '<b>' + esc(notes.join(' · ')) + '</b> ke saath kuch nahi mila — ek constraint hata ke try karo.');
      return true;
    }
  }
  return false;
}

/* ---- what the sentence is actually asking for ----
   "breakup ke baad kuch halka, ek ghanta hai" is three requests at once: a life situation, a mood, and
   a time budget. Each is pulled out here and handed to the recommender, which then scores the whole
   catalogue against all of them together. This is the part that makes the answers better than a filter:
   it reads the reasons, not just the words. */
function chatIntent(text){
  const t = ' ' + String(text || '').toLowerCase() + ' ';
  const out = { moods: [], genres: [], tags: [], actors: [], minutes: 0, lang: '', ott: '', type: '', era: '', minRating: 0, raw: text };

  // how much time there is
  const hr = t.match(/(\d+(?:\.\d+)?)\s*(?:ghant|hour|hr|घंट|કલાક|மணி)/);
  const mn = t.match(/(\d+)\s*(?:min|minute|मिनट|મિનિટ|நிமிட)/);
  if(hr) out.minutes = Math.round(parseFloat(hr[1]) * 60);
  else if(mn) out.minutes = parseInt(mn[1], 10);
  if(/aadha\s*ghanta|half an hour/.test(t)) out.minutes = 30;
  if(/ek\s*ghanta|one hour|1 hour/.test(t)) out.minutes = 60;

  // life situations, which are the real query
  if(/breakup|break up|brekup|heartbreak|dhoka|judaai|separat|divorce|move on|aage badh/.test(t)){
    out.tags.push('breakup'); out.moods.push('Feel-Good', 'Calm');
  }
  if(/padh|padhai|seekh|learn|study|educational|knowledge|gk|exam/.test(t)){
    out.tags.push('educational', 'biopic');
  }
  if(/motivat|self help|self-help|inspir|discipline|habit|improve/.test(t)){
    out.tags.push('selfhelp', 'biopic');
  }
  if(/sach|true story|real story|biopic|jeevani|based on life/.test(t)) out.tags.push('biopic');
  if(/bacch|kids|children|family ke saath|ghar walo|parents ke saath/.test(t)){
    out.tags.push('family'); out.genres.push('family', 'animation');
  }
  if(/akela|alone|calm|shaant|sukoon|relax|halka/.test(t)) out.moods.push('Calm', 'Feel-Good');
  if(/rona|emotional|rulana|sad|dukhi/.test(t)) out.moods.push('Emotional');
  if(/hasi|mazaa|comedy|mazedaar|hansna|laugh/.test(t)){ out.moods.push('Comedy'); out.genres.push('comedy'); }
  if(/dar|darawni|horror|bhoot|scary/.test(t)){ out.moods.push('Horror'); out.genres.push('horror'); }
  if(/thrill|suspense|romanch|twist/.test(t)){ out.moods.push('Thrilling'); out.genres.push('thriller'); }
  if(/pyaar|romantic|romance|ishq|love story/.test(t)){ out.moods.push('Romantic'); out.genres.push('romance'); }
  if(/soch|dimag|mind|twist wali|confus/.test(t)) out.moods.push('Mind-bending');
  if(/raat|night|late/.test(t)) out.moods.push('Thrilling');

  // a named actor or director, if one is in the sentence
  const names = [];
  for(const d of DATA){
    if(!d.cast) continue;
    for(const c of d.cast.slice(0, 4)){
      const n = String(c).toLowerCase();
      if(n.length > 4 && t.indexOf(' ' + n) >= 0) names.push(c);
    }
  }
  if(names.length) out.actors = [names[0]];

  // several rules can ask for the same thing — "breakup" and "halka" both want Feel-Good
  out.moods = [...new Set(out.moods)];
  out.genres = [...new Set(out.genres)];
  out.tags = [...new Set(out.tags)];
  return out;
}

/* Merge chatIntent(), readTalk(), and lexMatch() into one non-destructive query spec so Pari honors
   every constraint ("gujarati comedy", "netflix 90s thriller 8+") together without changing page filters. */
function extractTalkSpec(text, intentRec){
  const it = chatIntent(text);
  const rt = (typeof readTalk === 'function') ? readTalk(text) : { apply: {} };
  const a = (rt && rt.apply) || {};
  const lex = lexMatch(text);

  if(a.olang && !it.lang) it.lang = a.olang;
  if(!it.lang && lex.langs && lex.langs.length) it.lang = lex.langs[0];
  if(a.ott && !it.ott) it.ott = a.ott;
  if(!it.ott && lex.ott && lex.ott.length) it.ott = lex.ott[0];
  if(a.type && !it.type) it.type = a.type;
  if(!it.type && lex.types && lex.types.length) it.type = lex.types[0];
  if(a.era && !it.era) it.era = a.era;
  if(!it.era && lex.eras && lex.eras.length) it.era = lex.eras[0];
  if(a.minRating && !it.minRating) it.minRating = Number(a.minRating) || 0;
  if(!it.minutes && a.rt === 'u90') it.minutes = 90;
  if(!it.minutes && a.rt === 'u120') it.minutes = 120;
  if(a.company === 'family' || a.company === 'kids'){
    if(it.tags.indexOf('family') < 0) it.tags.push('family');
  }
  if(a.genres && a.genres.length){
    a.genres.forEach(function(g){ it.genres.push(String(g).toLowerCase()); });
  }
  if(lex.genres && lex.genres.length){
    const flat = lex.genres.flat ? lex.genres.flat() : lex.genres;
    flat.forEach(function(g){ it.genres.push(String(g).toLowerCase()); });
  }
  if(lex.moods && lex.moods.length){
    lex.moods.forEach(function(m){ it.moods.push(m); });
  }
  (lex.quality || []).forEach(function(x){
    const parts = String(x).split(':');
    if(parts[0] === 'minRating' && !it.minRating) it.minRating = Number(parts[1]) || 0;
  });
  if(intentRec){
    (intentRec.m || []).forEach(function(m){ it.moods.push(m); });
    (intentRec.g || []).forEach(function(g){ it.genres.push(String(g).toLowerCase()); });
    (intentRec.t || []).forEach(function(tg){ it.tags.push(tg); });
    if(!it.minutes && intentRec.min) it.minutes = Number(intentRec.min) || 0;
    if(!it.lang && intentRec.lang) it.lang = intentRec.lang;
    if(!it.ott && intentRec.ott) it.ott = intentRec.ott;
    if(!it.type && intentRec.type) it.type = intentRec.type;
    if(!it.era && intentRec.era) it.era = intentRec.era;
  }

  it.moods = [...new Set(it.moods)];
  it.genres = [...new Set(it.genres)];
  it.tags = [...new Set(it.tags)];
  return it;
}

function chatSmart(text, intentRec, srcLabel){
  const it = extractTalkSpec(text, intentRec);
  const has = it.moods.length || it.genres.length || it.tags.length ||
              it.actors.length || it.minutes || it.lang || it.ott ||
              it.type || it.era || it.minRating;
  if(!has) return false;

  /* anything marked wrong for this phrase is excluded before scoring, so a correction actually
     changes the next answer instead of being forgotten */
  const lk = learnKey(text);
  const rejected = (LEARN[lk] && LEARN[lk].no) || [];
  const avoid = [...watched, ...rejected];

  const baseSpec = {
    moods: it.moods, genres: it.genres, tags: it.tags, actors: it.actors,
    minutes: it.minutes, lang: it.lang, ott: it.ott, type: it.type,
    era: it.era, minRating: it.minRating, avoid: avoid
  };

  let picks = smartPick(baseSpec, 6);
  let activeSpec = baseSpec;
  let loosened = '';

  /* Keep explicit language/type locked! Loosen soft constraints in order that loses the least meaning. */
  if(!picks.length && it.minutes){
    const s2 = Object.assign({}, baseSpec, { minutes: 0 });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = 'Time ki limit hata di — '; }
  }
  if(!picks.length && it.tags.length){
    const s2 = Object.assign({}, baseSpec, { minutes: 0, tags: [] });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = 'Thoda dheela kiya — '; }
  }
  if(!picks.length && it.ott){
    const s2 = Object.assign({}, baseSpec, { minutes: 0, tags: [], ott: '' });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = esc(it.ott) + ' ke bahar se bhi dikhaya — '; }
  }
  if(!picks.length && it.moods.length && it.genres.length){
    const s2 = Object.assign({}, baseSpec, { minutes: 0, tags: [], ott: '', moods: [] });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = 'Mood ki shart hata ke dekha — '; }
  }
  if(!picks.length && it.genres.length && it.moods.length){
    const s2 = Object.assign({}, baseSpec, { minutes: 0, tags: [], ott: '', genres: [] });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = 'Genre hata ke dekha — '; }
  }
  if(!picks.length && it.era){
    const s2 = Object.assign({}, baseSpec, { minutes: 0, tags: [], ott: '', era: '' });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = 'Saal ki limit hata di — '; }
  }
  if(!picks.length && it.minRating){
    const s2 = Object.assign({}, baseSpec, { minutes: 0, tags: [], ott: '', minRating: 0 });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = 'Rating limit hata di — '; }
  }
  if(!picks.length && it.actors.length){
    const s2 = Object.assign({}, baseSpec, { minutes: 0, tags: [], actors: [] });
    picks = smartPick(s2, 6);
    if(picks.length){ activeSpec = s2; loosened = 'Us actor ki nahi mili, par — '; }
  }

  if(!picks.length){
    chatSay('pari', voiceLine(
      (it.lang ? '<b>' + esc(it.lang) + '</b> mein ' : '')
      + 'Is combo par kuch nahi mila. Ek filter hata ke poochho — '
      + 'jaise sirf <b>' + esc(it.lang || 'comedy') + '</b>, ya <b>nayi film</b>.',
      'Oops, is combo mein kuch khaas nahi mila! Thoda halka karke poochho — '
      + 'jaise sirf <b>' + esc(it.lang || 'comedy') + '</b> ya <b>nayi film</b> 😉'
    ));
    return true;
  }

  const why = smartWhy(activeSpec);
  const titles = picks.map(function(d){ return d.t; });
  CHAT_LAST = { title: titles[0], list: titles, querySpec: activeSpec, shown: titles.slice() };
  const lead = varyAnswer(voiceLine('Ye dekh sakte ho:', 'Tumhare vibe ke liye yeh best rahengi! 🎬'));
  chatSay('pari', (why ? '<span style="opacity:.7">' + esc(why) + '</span><br>' : '')
    + loosened + esc(lead), titles, srcLabel || '');
  return true;
}

async function chatAsk(text){
  const raw = String(text || '').trim();
  if(!raw) return false;
  if(typeof loadPariVoice === 'function') loadPariVoice();
  await loadLexicon();
  chatSay('me', raw);

  /* Safety comes FIRST — before greetings, intents, KB, or any recommendation logic. */
  const q = hasRegionalScript(raw) ? deRegional(raw) : raw;
  if(crisisIn(raw) || crisisIn(q)){ chatSay('pari', crisisCard()); return true; }

  /* A greeting is answered next, before the intent table and the knowledge base get a turn. */
  if(isGreeting(raw) || isGreeting(q0(raw))){ greetReply(); return true; }

  if(chatNarrow(q)) return true;
  if(chatFollowUp(q)) return true;

  /* Quick random pick right inside Pari chat */
  if(/^(?:surprise(?:\s+me)?|kuch\s*bhi\s*(?:batao|dikhao)?|random\s*pick)$/i.test(q.trim())){
    const pool = (typeof smartPick === 'function')
      ? smartPick({ minRating: 7.2, avoid: [...watched] }, 30)
      : (DATA || []).filter(function(d){ return Number(d.irt || d.rtg || 0) >= 7.2 && !watched.has(d.t) && !(typeof hiddenTitles !== 'undefined' && hiddenTitles.has(d.t)); }).slice(0, 30);
    const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
    if(pick){
      CHAT_LAST = { title: pick.t, list: [pick.t], querySpec: null, shown: [pick.t] };
      chatSay('pari', voiceLine('Aaj ke liye ye try karo:', 'Surprise pick ready hai! ✨ Aaj ye dekho:'), [pick.t], 'Surprise pick');
      return true;
    }
  }

  /* Side-by-side comparison of the top 2 titles from the last Pari answer */
  if(/^compare(?:\s+top\s*2|\s+them|\s+dono)?$/i.test(q.trim())){
    if(CHAT_LAST && Array.isArray(CHAT_LAST.list) && CHAT_LAST.list.length >= 2){
      const tA = CHAT_LAST.list[0], tB = CHAT_LAST.list[1];
      const dA = (DATA || []).find(function(x){ return x.t === tA; });
      const dB = (DATA || []).find(function(x){ return x.t === tB; });
      const rA = dA ? Number(dA.irt || dA.rtg || 0) : 0;
      const rB = dB ? Number(dB.irt || dB.rtg || 0) : 0;
      chatSay('pari', '<b>' + esc(tA) + '</b>' + (rA ? ' (★ ' + rA + ')' : '')
        + ' vs <b>' + esc(tB) + '</b>' + (rB ? ' (★ ' + rB + ')' : '')
        + ' — side-by-side comparison khol diya!', [tA, tB], 'Compare');
      if(typeof openCompare === 'function'){
        const _pop = document.getElementById('talkPop'); if(_pop) _pop.hidden = true;
        const _fab = document.getElementById('talkFab'); if(_fab) _fab.classList.remove('open');
        openCompare(tA, tB);
      }
      return true;
    }
    chatSay('pari', 'Pehle koi list poochho (jaise <b>"gujarati comedy"</b>), phir <b>"compare top 2"</b> dabao.');
    return true;
  }

  /* a phrase it taught itself the meaning of comes before generic matching */
  const evoRec = LEARN[learnKey(raw)] && LEARN[learnKey(raw)].evo;
  if(evoRec){
    const spec = {
      moods: evoRec.m || [], genres: evoRec.g || [], tags: evoRec.t || [],
      minutes: evoRec.min || 0, lang: evoRec.lang || '', avoid: [...watched]
    };
    let ep = smartPick(spec, 6);
    if(!ep.length) ep = smartPick({ moods: evoRec.m || [], lang: evoRec.lang || '', avoid: [...watched] }, 6);
    if(ep.length){
      const titles = ep.map(function(d){ return d.t; });
      CHAT_LAST = { title: titles[0], list: titles, querySpec: spec, shown: titles.slice() };
      chatSay('pari', 'Ye pehle seekh liya tha:', titles, 'Aapne sikhaya tha');
      return true;
    }
  }

  /* A mood question that happens to share a name with a film — "break up" and The Break-Up — asks the
     knowledge base first, keeping conversational replies ahead of title matches. */
  await loadKB();
  if(typeof matchReviewKB === 'function'){
    const rvHit = matchReviewKB(raw) || matchReviewKB(q);
    if(rvHit){
      let linked = [];
      try{
        const cleanQ = String(q || '').toLowerCase()
          .replace(/\b(movie|film|series|web series|show|review|verdict|kaisi|kaisa|hai|h|worth|watching|dekhun|dekhu|dekhni|chahiye|batao|bata|please|plz|ya|or|hit|flop|bakwas|rating|ki|ka|ke|the|a|an|is|it|good|bad)\b/g, ' ')
          .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
        if(cleanQ.length >= 3 && typeof DATA !== 'undefined' && Array.isArray(DATA)){
          const nq = typeof ixNorm === 'function' ? ixNorm(cleanQ) : cleanQ;
          const exact = DATA.find(function(x){ return (typeof ixNorm === 'function' ? ixNorm(x.t) : String(x.t || '').toLowerCase()) === nq; });
          const near = exact || DATA.find(function(x){ return (typeof ixNorm === 'function' ? ixNorm(x.t) : String(x.t || '').toLowerCase()).indexOf(nq) >= 0; });
          if(near) linked = [near.t];
        }
      }catch(e){}
      CHAT_LAST = linked.length ? { title: linked[0], list: linked, querySpec: null, shown: linked.slice() } : null;
      chatSay('pari', varyAnswer(voiceAnswer(rvHit.a)), linked, 'Review verdict');
      return true;
    }
  }
  const kbEarly = matchKB(q);
  const CHATTY_CATS = /breakup|mood|chat|flirty|care|teasing|compliment|night|sorry|date|gujlish|love/i;
  if(kbEarly && CHATTY_CATS.test(String(kbEarly.cat || ''))){
    CHAT_LAST = { title: '', list: [], querySpec: null, shown: [] };
    chatSay('pari', varyAnswer(voiceAnswer(kbEarly.a)), [], 'Cinema knowledge base');
    return true;
  }

  /* a title named directly is answered with that title */
  const direct = DATA.find(function(x){ return ixNorm(x.t) === ixNorm(q); });
  if(direct){
    const r = Number(direct.irt || direct.rtg || 0);
    CHAT_LAST = { title: direct.t, list: [direct.t], querySpec: null, shown: [direct.t] };
    chatSay('pari', '<b>' + esc(direct.t) + '</b>'
      + (direct.y ? ' (' + esc(String(direct.y)) + ')' : '')
      + (r ? ' — ★ ' + r : '')
      + (direct.o && direct.o.length ? ' · ' + esc(direct.o.join(', ')) : '')
      + voiceLine('. Khol ke poora dekho.', '. Mast pick hai — khol ke details dekh lo! 🎬'), [direct.t], 'Catalogue se');
    return true;
  }

  /* Combine intent table (honoring explicit query constraints!) + structured parser */
  await loadIntents();
  const miRaw = hasRegionalScript(raw) ? matchIntent(raw, false) : null;
  const miLat = matchIntent(q, false);
  const mi = (miRaw && (!miLat || miRaw.score >= miLat.score)) ? miRaw : miLat;
  const intentRec = (mi && mi.rec) ? mi.rec : null;

  /* Structured multi-constraint search (handles "gujarati comedy", "netflix 90s thriller 8+", etc.
     without mutating background page filters or letting a generic intent drop the language). */
  if(chatSmart(q, intentRec, intentRec ? 'Intent match' : '')) return true;

  /* Lane 2: a cinema trivia/history question from the KB */
  if(kbEarly){
    CHAT_LAST = null;
    chatSay('pari', varyAnswer(voiceAnswer(kbEarly.a)), [], 'Cinema knowledge base');
    return true;
  }

  /* word by word, before admitting defeat — this is how a sentence nobody wrote still gets understood */
  await loadWordbank();
  const wb = readWords(q);
  if(wb && (wb.m.length || wb.g.length || wb.t.length)){
    if(chatSmart(q, { m: wb.m, g: wb.g, t: wb.t }, 'Wordbank')) return true;
  }

  /* Direct title/index search fallback before asking a clarification question */
  try{
    const nq = ixNorm(q);
    if(typeof ixSearch === 'function' && nq.length >= 3){
      const rows = await ixSearch(q, 8);
      const matched = (rows || []).filter(function(r2){
        const nt = ixNorm(r2.t);
        return nt === nq || nt.indexOf(nq) >= 0;
      });
      if(matched.length){
        const have = new Set((DATA || []).map(function(d){ return ixNorm(d.t); }));
        matched.forEach(function(r2){
          const k = ixNorm(r2.t);
          if(!have.has(k)){ have.add(k); DATA.push(r2); }
        });
        const titles = matched.slice(0, 6).map(function(r2){ return r2.t; });
        CHAT_LAST = { title: titles[0], list: titles, querySpec: null, shown: titles.slice() };
        chatSay('pari', 'Catalogue mein ye mila:', titles, 'IMDb index');
        return true;
      }
    }
  }catch(e){}

  /* Nothing understood — ask one clarifying question and return false so wireTalk does not save noise */
  evoRecordMiss(raw);
  paintEvo();
  evoAsk(raw);
  return false;
}

function runTalk(txt){
  const box=document.getElementById('talkRead');
  if(!txt || !txt.trim()){ if(box) box.innerHTML=''; return; }
  /* a phrase it has seen before is replayed rather than re-parsed, and the titles the person opened
     for it are lifted to the front. This is the whole of the "learning": no model, just memory. */
  const learnedKey = learnKey(txt);
  const learned = LEARN[learnedKey];
  if(learned && learned.f){
    lastTalkQuery = txt;
    clearAllFilters();
    if(learnApply(learned.f)){
      if(learned.c && learned.c.length){
        state._boost = new Set(learned.c);
      }
      try{ render(); }catch(e){}
      if(box) box.innerHTML = '<p class="tphint">Ye phrase pehle seekh liya — '
        + learnCount() + ' phrases yaad hain.</p>';
      try{ syncUrl(); }catch(e){}
      try{ closeFilters && closeFilters(); }catch(e){}
      return;
    }
  }
  lastTalkQuery = txt;

  if(crisisIn(txt)){                       // safety first: no films at all, only the helpline
    clearAllFilters();
    if(box) box.innerHTML=crisisCard();
    const g=document.getElementById('sitGuard'); if(g) g.innerHTML=crisisCard();
    const gr=document.getElementById('grid'); if(gr) gr.innerHTML='';
    /* the count element was removed; the heading carries the count when it matters */
    const rt=document.getElementById('resTitle'); if(rt) rt.textContent='';
    window._crisis=true;
    return;
  }
  window._crisis=false;
  const r=readTalk(txt);
  const a=r.apply;
  clearAllFilters();
  // situation
  if(r.situation && SITUATIONS[r.situation]){
    state.situation=SITUATIONS[r.situation].titles.map(t=>String(t).toLowerCase());
    state.situationKey=r.situation;
  }
  // everything else, one line each — this is the whole point of the box
  if(a.genres && a.genres.length) state.genres=new Set(a.genres);
  if(a.olang)  state.olang=new Set([a.olang]);
  if(a.ott)    state.ott=new Set([a.ott]);
  if(a.type)   state.type=new Set([a.type]);
  if(a.company) state.company=a.company;
  if(a.rt)     state.rt=a.rt;
  if(a.cert)   state.cert=new Set([a.cert]);
  if(a.free)   state.freeOnly=true;
  if(a.subs)   state.subsOnly=true;
  if(a.dub)    state.dub=true;
  if(a.vibe)   state.vibe=a.vibe;
  if(a.era)    state.era=a.era;
  if(a.hitflop) state.hitflop=a.hitflop;
  if(a.minRating) state.minRating=a.minRating;
  if(a.topN)   state.topN=a.topN;
  if(a.sort)   state.sort=a.sort;
  if(a.rel)    state.rel=a.rel; else state.rel='all';
  /* If nothing matched — no genre, no language, no platform, no era — the person probably typed a
     title. Search the catalogue for it and show those rows, rather than leaving the grid empty. */
  const matchedAny = (a.genres && a.genres.length) || a.olang || a.ott || a.type || a.company ||
                     a.rt || a.cert || a.free || a.subs || a.dub || a.vibe || a.era ||
                     a.minRating || a.topN || r.situation;
  if(!matchedAny){
    (async function(){
      try{
        const rows = await ixSearch(txt, 60);
        if(rows && rows.length){
          const have = new Set((DATA||[]).map(function(d){ return ixNorm(d.t); }));
          let added = 0;
          for(const r2 of rows){ const k = ixNorm(r2.t); if(!have.has(k)){ have.add(k); DATA.push(r2); added++; } }
          if(added){
            state.q = ixNorm(txt);
            const qEl = document.getElementById('q'); if(qEl) qEl.value = txt;
            render();
            if(box) box.innerHTML = '<div class="said">Maine <b>' + esc(txt) + '</b> ko catalogue mein dhoondha \u2014 '
              + added + ' title' + (added === 1 ? '' : 's') + ' mile.</div>';
            return;
          }
        }
      }catch(e){}
      if(box) box.innerHTML = '<div class="said">Samajh nahi aaya. Koi genre, bhaasha, platform ya saal likho \u2014 '
        + 'jaise <b>\"hindi comedy 2020 ke baad\"</b> ya <b>\"netflix thriller\"</b>.</div>';
    })();
  }

  // the rail should show what the box just did
  try{
    setPillRow('relRow','rel',state.rel); setPillRow('sortRow','sort',state.sort);
    setPillRow('rtRow','rt',state.rt); setPillRow('compRow','comp',state.company);
    setPillRow('eraRow','era',state.era); setPillRow('hfRow','hf',state.hitflop||'all'); setPillRow('catRow','cat','all');
    setPillRow('typeRow','type','all'); setPillRow('ottRow','ott','all');
  }catch(e){}
  // and say so in words
  const said=[];
  if(r.situation) said.push('situation <b>'+esc(r.situation)+'</b>');
  if(a.genres && a.genres.length) said.push('genre <b>'+a.genres.map(esc).join(' + ')+'</b>');
  if(a.olang) said.push('language <b>'+esc(a.olang)+'</b>');
  if(a.ott) said.push('on <b>'+esc(a.ott)+'</b>');
  if(a.type) said.push('<b>'+esc(a.type)+'</b> only');
  if(a.company) said.push('watching <b>'+esc({solo:'alone',family:'with family',date:'with your partner',friends:'with friends'}[a.company]||a.company)+'</b>');
  if(a.rt) said.push(a.rt==='u120'?'<b>under 2 hours</b>':'<b>over 2 hours</b>');
  if(a.cert) said.push('rated <b>'+esc(a.cert)+'</b>');
  if(a.free) said.push('<b>free to watch</b>');
  if(a.subs) said.push('<b>on subscription</b>');
  if(a.dub) said.push('<b>Hindi dub</b>');
  if(a.era) said.push(a.era==='classic'?'<b>pre-2000</b>':(a.era==='modern'?'<b>2000s onwards</b>':'<b>'+esc(a.era)+'</b>'));
  if(a.hitflop) said.push(a.hitflop==='hit'?'<b>hits only</b>':'<b>flops only</b>');
  if(a.minRating) said.push('<b>★'+a.minRating+'+</b>');
  if(a.topN) said.push('<b>top '+a.topN+'</b>');
  if(a.sort==='pop') said.push('most popular');
  if(a.rel==='upcoming') said.push('<b>upcoming</b>');
  if(r.notes.length) said.push(r.notes.map(esc).join(' + '));
  // close the panel: leaving it open hid the very results the user just asked for
  const _pop=document.getElementById('talkPop'); if(_pop) _pop.hidden=true;
  const _fab=document.getElementById('talkFab'); if(_fab) _fab.classList.remove('open');
  showResults();
  if(box){
    box.innerHTML = said.length
      ? ('Samajh gaya — '+said.join(' · ')+'.<br><span style="color:var(--faint);font-size:11.5px">Filters khud lag gaye hain, upar dekh lo. Kuch badalna ho to "Clear all".</span>')
      : 'Samajh nahi aaya. Try: <b>"top 5"</b>, <b>"gujarati comedy"</b>, <b>"netflix thriller"</b>, <b>"akela hoon kuch calm"</b>, ya <b>"8+ rating wali hindi film"</b>.';
  }
  render();
}

/* the button and the panel sit at the end of <body>, after this script has already run, so the
   wiring has to wait for the DOM instead of looking for them now */
function wireFab(){
  const fab=document.getElementById('talkFab'), pop=document.getElementById('talkPop'),
        close=document.getElementById('talkClose');
  if(!fab || !pop) return;
  const open=()=>{ pop.hidden=false; fab.classList.add('open'); if(typeof pushPanel==='function') pushPanel('talk'); const b=document.getElementById('talkBox'); if(b){ try{ b.focus({preventScroll:true}); }catch(e){ b.focus(); } } };
  const shut=()=>{ pop.hidden=true; fab.classList.remove('open'); };
  /* one button opens it and closes it. The Back and × controls were removed because the button that
     brought the panel up is the obvious way to put it down, and Escape still works. */
  fab.addEventListener('click',()=>pop.hidden?open():shut());
  if(close) close.addEventListener('click',shut);
  /* Escape closes it on a keyboard, but on a phone the panel is full-screen and sits above the FAB that
     opened it, so there was no way out at all. The title bar is the way out: tapping "Pari AI" puts the
     panel down. No × — that was removed on request — and no new control to learn. */
  const head = pop.querySelector('.tphead');
  if(head){
    head.style.cursor = 'pointer';
    head.title = 'Band karne ke liye dabao';
    head.addEventListener('click', function(e){
      if(e.target.closest('button, a, input')) return;   // leave any real control alone
      shut();
    });
  }
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && !pop.hidden) shut(); });
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', wireFab);
else wireFab();
function paintLearnCount(){
  const el = document.getElementById('learnCount');
  if(!el) return;
  const n = learnCount();
  const evo = (typeof EVO !== 'undefined' && EVO && typeof EVO.gain === 'number') ? EVO.gain : 0;
  /* one short line, because three lines of statistics above a chat window is a form, not a conversation */
  /* the counter sat above the chat window and read as a form. Kept in the element, hidden. */
  el.hidden = true;
  el.title = n + ' phrases yaad hain, ' + evo + ' khud seekhe';
  if(!el.onclick){
    el.onclick = function(){
      const box = document.getElementById('evoStats');
      if(!box) return;
      box.hidden = !box.hidden;
      if(!box.hidden){
        const detail = (typeof evoSummary === 'function') ? evoSummary() : '';
        box.innerHTML = '<b>' + Number(n) + '</b> phrases yaad hain · <b>' + Number(evo) + '</b> jawab tumne sikhaye.'
          + (detail ? '<br>' + esc(detail) : '')
          + '<br>Jo tum ❌ Galat kehte ho, wo agle jawab mein hata deti hoon.';
      }
    };
  }
}
function chatWelcome(){
  let hint = '';
  let pick = [];
  try{
    const topRated = (typeof RATINGS !== 'undefined' && RATINGS)
      ? Object.keys(RATINGS).filter(function(k){ return Number(RATINGS[k]) >= 4; }).sort(function(a, b){ return Number(RATINGS[b]) - Number(RATINGS[a]); })[0]
      : '';
    if(topRated){
      hint = '<br>Aapko <b>' + esc(topRated) + '</b> pasand aayi thi — us jaisi kuch aur dikhaoon?';
    } else if(typeof watchlist !== 'undefined' && watchlist.size){
      const saved = [...watchlist][watchlist.size - 1];
      hint = '<br>Watchlist mein <b>' + esc(saved) + '</b> saved hai — aaj dekhein?';
      if(typeof DATA !== 'undefined' && DATA.some(function(d){ return d.t === saved; })) pick = [saved];
    }
  }catch(e){}
  chatSay('pari', voiceLine(
    'Namaste. Kya dekhna hai? Apni bhasha mein poochho.' + hint,
    'Hey! 💛 Batao aaj kya mood hai?' + hint
  ), pick);
}
function clearChat(){
  CHAT_LOG = [];
  CHAT_LAST = null;
  lastTalkQuery = '';
  if(typeof TURN_MEMORY !== 'undefined' && Array.isArray(TURN_MEMORY)) TURN_MEMORY.length = 0;
  try{ localStorage.removeItem(CHAT_STORE_KEY); }catch(e){}
  const r = document.getElementById('talkRead'); if(r) r.innerHTML = '';
  const b = document.getElementById('talkBox'); if(b) b.value = '';
  const e = document.getElementById('evoStats'); if(e) e.hidden = true;
  chatWelcome();
}
function wireTalk(){
  const b=document.getElementById('talkBox'), go=document.getElementById('talkGo'),
        mic=document.getElementById('talkMic'), eg=document.getElementById('talkEgs'),
        clr=document.getElementById('talkClear');
  if(!b && !go){ return; }   // panel not in the DOM yet — wireTalk will be called again on ready
  paintLearnCount();
  paintEvo();
  paintVoiceSwitch();
  if(clr) clr.addEventListener('click', clearChat);
  if(!CHAT_LOG.length) chatWelcome();
  else {
    paintChat();
    window.addEventListener('load', function(){ if(CHAT_LOG.length) paintChat(); }, { once: true });
  }
  if(go) go.addEventListener('click',()=>{
    const v=b?b.value:''; if(b) b.value='';
    chatAsk(v).then(function(ok){ if(ok) learnRemember(v); paintLearnCount(); });
  });
  if(b) b.addEventListener('keydown',e=>{
    if(e.key!=='Enter') return;
    const v=b.value; if(!v.trim()) return;
    b.value='';
    chatAsk(v).then(function(ok){ if(ok) learnRemember(v); paintLearnCount(); });
  });
  /* the ten example chips filled five rows on a phone and pushed the input box up the screen. The box
     already understands any phrasing, and the placeholder says what it can take. */
  if(eg) eg.remove();
  if(mic){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){ mic.style.display='none'; }
    else{
      /* The microphone only ever listened in Hindi. Most of the country does not speak it, and the
         recogniser has to be told the language before it starts — it cannot work it out. Nine is what
         the browser actually supports; anything else falls back to English. */
      const VOICES = [
        ['hi-IN','हिंदी'], ['gu-IN','ગુજરાતી'], ['ta-IN','தமிழ்'], ['te-IN','తెలుగు'],
        ['bn-IN','বাংলা'], ['mr-IN','मराठी'], ['kn-IN','ಕನ್ನಡ'], ['ml-IN','മലയാളം'],
        ['pa-IN','ਪੰਜਾਬੀ'], ['en-IN','English']
      ];
      let vlang = 'hi-IN';
      try{ vlang = localStorage.getItem('filmiset_voice') || 'hi-IN'; }catch(e){}
      if(!VOICES.some(function(v){ return v[0] === vlang; })) vlang = 'hi-IN';

      // a long press on the microphone cycles the language, so no extra control is needed
      let pressTimer = null;
      const cycle = function(){
        const i = VOICES.findIndex(function(v){ return v[0] === vlang; });
        const next = VOICES[(i + 1) % VOICES.length];
        vlang = next[0];
        try{ localStorage.setItem('filmiset_voice', vlang); }catch(e){}
        mic.textContent = next[1].slice(0, 2);
        setTimeout(function(){ mic.textContent = '🎤'; }, 900);
      };
      mic.addEventListener('pointerdown', function(){ pressTimer = setTimeout(cycle, 600); });
      mic.addEventListener('pointerup', function(){ clearTimeout(pressTimer); });
      mic.addEventListener('pointerleave', function(){ clearTimeout(pressTimer); });

      mic.addEventListener('click', ()=>{
        const r=new SR(); r.lang=vlang; r.interimResults=false;
        r.onresult=e=>{
          const txt=e.results[0][0].transcript;
          if(b) b.value=txt;
          chatAsk(txt).then(function(ok){ if(ok) learnRemember(txt); paintLearnCount(); });
        };
        r.onerror=()=>{ mic.textContent='🎤'; };
        mic.textContent='…'; r.start();
      });
      mic.title = 'Bolo — dabaye rakho bhasha badalne ke liye';
    }
  }
}
/* the panel lives after this script, so wait for the DOM before wiring it */
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', wireTalk);
else wireTalk();

/* ---- sensitive topic guard ----
   Some of these lists are about breakups, grief and mental health. A film can be a comfort,
   but a film is not care. Where the subject is that close to the bone we show a short, plain
   note and the national helplines, and we say clearly that this site is not therapy. */
const SENSITIVE_SITUATIONS = ['Breakup / move on','Healing','Life lessons','Sex education','Mind hit'];
const SENSITIVE_MOODS = ['Sad','Heartbroken'];
const HELPLINES = [
  ['Tele-MANAS (Govt. of India, free, 24x7)','14416'],
  ['KIRAN mental health helpline (free)','1800-599-0019'],
];
function isSensitive(d){
  if(state.situationKey && SENSITIVE_SITUATIONS.indexOf(state.situationKey)>=0) return true;
  const m=(d && d.m) || [];
  return m.some(x=>SENSITIVE_MOODS.indexOf(x)>=0);
}
function guardHtml(d){
  if(!isSensitive(d)) return '';
  return '<div class="guard">'
    + '<div class="gt">A gentle note</div>'
    + '<p>This one sits close to real feelings. Watch it if it helps, skip it if it does not \u2014 '
    + 'both are fine. If you are going through a hard time, talking to someone helps more than a film can. '
    + 'This site is not therapy and cannot help in an emergency.</p>'
    + '<p class="gl">' + HELPLINES.map(function(x){
        return '<b>'+esc(x[0])+'</b> \u2014 <a href="tel:'+x[1].replace(/[^0-9+]/g,'')+'">'+esc(x[1])+'</a>';
      }).join('<br>') + '</p>'
    + '<p class="gl">In an emergency, call <b>112</b>.</p>'
    + '</div>';
}


/* ---- private diary ----
   Nothing leaves the device. After a title is marked seen we ask one question, and over time the
   answers say something about the viewer that no platform bothers to learn. */
function diaryLoad(){ try{ return JSON.parse(localStorage.getItem('filmiset_diary')||'{}')||{}; }catch(e){ return {}; } }
function diarySave(o){ try{ localStorage.setItem('filmiset_diary', JSON.stringify(o)); }catch(e){} }
function diaryNote(title, feel){
  if(!title) return;
  const d=diaryLoad();
  d[title]={feel:feel, at:new Date().toISOString().slice(0,10)};
  diarySave(d); renderDiary();
}
function renderDiary(){
  const host=document.getElementById('diaryBox'); if(!host) return;
  const d=diaryLoad(); const keys=Object.keys(d);
  if(!keys.length){ host.innerHTML=''; return; }
  const tally={};
  keys.forEach(k=>{ const f=d[k].feel; if(f) tally[f]=(tally[f]||0)+1; });
  const top=Object.entries(tally).sort((a,b)=>b[1]-a[1])[0];
  const feelLabel={lighter:'halka',moved:'bhaavuk',thinking:'sochne wala',waste:'time waste'};
  host.innerHTML='<div class="about" style="margin-top:0;border:0;padding-top:0">'
    + '<h5>Aapki diary (sirf aapke phone par)</h5>'
    + '<p>'+keys.length+' titles. '
    + (top? 'Sabse zyada aapne <b>'+(feelLabel[top[0]]||esc(top[0]))+'</b> feel kiya ('+top[1]+' baar).' : '')
    + ' Kuch bhi kahin nahi bhejа jaata.</p>'
    + '<p style="font-size:12px">'+keys.slice(-8).map(k=>esc(k)+' — '+esc(feelLabel[d[k].feel]||d[k].feel||'')).join('<br>')+'</p></div>';
}



/* DATA_MANIFEST, _manifestReady, and manifestFetch() live in js/00-prelude.js so earlier modules skip 404s. */

/* ---- posters, applied after the map arrives ----
   The rows were built before the poster map finished downloading, so every row was left with an
   empty poster and re-rendering could not help — the field was already blank. This walks the
   catalogue once when the map lands and fills in what it can. */
/* ---- fill in posters without rebuilding the grid ----
   The map arrives long after the cards do, and the old code answered that by calling render() —
   a full rebuild of every card, which is what made the page freeze for seconds after it had
   already looked ready. This inserts only the missing <img> into each card's poster div. */
function patchPosters(){
  /* it used to bail out when IMDB_POSTERS was missing, which meant the poster buckets — the 74,000
     fetched from TMDB — could set d.poster and still never reach the card */
  if(!DATA || !DATA.length) return 0;
  const byTitle = new Map();
  for(const d of (DATA || [])) byTitle.set(String(d.t).toLowerCase(), d);
  let added = 0;
  document.querySelectorAll('#grid .card').forEach(function(card){
    if(card.querySelector('.poster-img')) return;
    const title = card.getAttribute('data-title');
    if(!title) return;
    const row = byTitle.get(String(title).toLowerCase());
    if(!row || !row.poster) return;
    if(typeof safeUrl !== 'function') return;
    const src = safeUrl(row.poster);
    if(!src) return;
    const holder = card.querySelector('.poster');
    if(!holder) return;
    const img = document.createElement('img');
    img.className = 'poster-img';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.src = safeUrl(row.poster);
    img.onerror = function(){ this.remove(); };
    holder.insertBefore(img, holder.firstChild);
    added++;
  });
  return added;
}

function applyPosters(){
  if(!IMDB_POSTERS || !DATA || !DATA.length) return 0;
  let filled = 0;
  for(const d of DATA){
    if(d.poster) continue;
    const id = d.id || d.tconst;
    if(id && IMDB_POSTERS[id]){ d.poster = IMDB_POSTERS[id]; filled++; continue; }
    // last resort: a poster downloaded into the repo, matched on a slug of the title
    const slug = String(d.t||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
    /* no local fallback any more — see the note above */
  }
  return filled;
}
/* the locally downloaded posters/ folder is no longer shipped: it was 5,000 images,
   far too big for the repository, and the host would 404 every one of them. */
let LOCAL_POSTERS = {};
/* ---- smart collections, wired to the quick picks ---- */
function applyCollection(kind){
  const list = kind==='floved' ? collectionFloppedLoved() : collectionUnderrated();
  if(!list.length){ state.only=null; render(); return; }
  state.only = new Set(list.map(d=>String(d.t).toLowerCase()));   // the filter expects a Set
  state.trendOnly = kind==='floved' ? 'Flopped, then loved' : 'Underrated gems';
  state.rel='all'; state.sort='rating';
  render();
  showResults();
}
/* ---- planning tools, wired to buttons in the rail ---- */
function openPlanner(){
  const pop=document.getElementById('actorPop');
  if(!pop) return;
  pop.hidden=false;
  pop.querySelector('.ap-name').textContent='Plan my evening';
  pop.querySelector('.ap-body').innerHTML =
    '<p>Kitna time hai? Hum usi mein fit hone wale picks nikaal denge.</p>'
    + '<div class="ap-chips" style="margin:10px 0">'
    + [90,120,180,240,300].map(m=>'<button class="pill" data-plan="'+m+'">'+(m<120?m+' min':(m/60)+' hrs')+'</button>').join('')
    + '</div><div id="planOut"></div>'
    + '<h6 class="ap-h">More</h6>'
    + '<div class="ap-chips"><button class="pill" data-maketop10="1">\u2b07 My Top 10 card</button></div>';
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-plan-open]')){ openPlanner(); return; }
  const c=e.target.closest('[data-coll]');
  if(c){ applyCollection(c.dataset.coll); return; }
  const p=e.target.closest('[data-plan]');
  if(p){
    const mins=parseInt(p.dataset.plan,10);
    const r=planEvening(mins);
    const out=document.getElementById('planOut');
    if(!out) return;
    out.innerHTML = r.plan.length
      ? '<h6 class="ap-h">Aapka plan ('+mins+' min)</h6>'
        + r.plan.map((d,i)=>'<div class="ap-item" style="cursor:default"><span>'
            + (i+1)+'. '+esc(d.t)+'</span><span class="ap-y">'+d.rt+' min</span></div>').join('')
        + '<p class="ap-note">'+(r.left>0? r.left+' min bacha — break ke liye kaafi hai.' : 'Poora time bhar gaya.')+'</p>'
      : '<p class="ap-note">Itne time mein kuch nahi mila. Thoda badha kar dekhiye.</p>';
    return;
  }
  const t10=e.target.closest('[data-maketop10]');
  if(t10){ topTenCard(); return; }
  const ic=e.target.closest('[data-ics]');
  if(ic){ const d=(DATA||[]).find(x=>String(x.t).toLowerCase()===String(ic.dataset.ics).toLowerCase()); if(d) icsFor(d); return; }
});

/* ---- trending, without asking TMDB ----
   TMDB's trending endpoint is convenient but it is their opinion and it is not licensed for
   commercial use. This is ours, and it is explainable: how good, how many people cared, and
   how recently. Rating is weighted by a log of the vote count so a 9.0 from 40 people cannot
   beat an 8.4 from 400,000, and recent releases get a lift that fades over about three years. */
function trendScore(d, nowYear){
  const r = Number(d.irt||d.rtg||0);
  const v = Number(d.ivot||d.vot||0);
  const y = Number(d.y||0);
  if(!r || !v) return 0;
  const quality = r * Math.log10(v + 10);          // 8.4 with 400k votes beats 9.0 with 40
  const age = Math.max(0, (nowYear||CUR_YEAR) - y);
  const freshness = age <= 1 ? 1.35 : age <= 3 ? 1.15 : age <= 8 ? 1.0 : 0.85;
  return quality * freshness;
}
function computeTrending(limit){
  const nowY = CUR_YEAR;
  return (DATA||[])
    .filter(d => d.src!=='youtube' && d.status!=='upcoming' && Number(d.y||0) <= nowY)
    .map(d => [trendScore(d, nowY), d])
    .filter(x => x[0] > 0)
    .sort((a,b) => b[0]-a[0])
    .slice(0, limit||60)
    .map(x => x[1]);
}
/* ---- questions to talk about after the film ----
   Almost no catalogue does this. Three prompts, written per situation, so a film turns into a
   conversation instead of a scroll. Kept short on purpose. */
const TALK_ABOUT = {
  'Breakup / move on': ['Kya uska/uski decision sahi tha? Aap kya karte?','Aapne khud kabhi aisa feel kiya? Kya madad ki?','Film ke baad kya aap thoda halka feel hue?'],
  'Healing': ['Kaunsa scene aapko sabse zyada chhua?','Aap apne liye kya karte ho jab mann udaas ho?','Is film ne aapko kya sikhaya?'],
  'Self growth': ['Kya aapne kabhi apna sapna chhoda? Kyun?','Ek cheez jo kal se badalna chahenge?','Usne kya kiya jo aap nahi kar paate?'],
  'Couple life': ['Aap in dono mein se kaun ho?','Kya aapke rishte mein bhi aisa hua?','Kya ye film rishte ke baare mein sach bolti hai?'],
  'Friendship': ['Aapke group mein kaun in jaisa hai?','Aapne kitne dost khoye, kitne bache?','Sach ke liye dost ko kitna daant sakte ho?'],
  'Student life': ['Kya aapko bhi aisa pressure tha?','Marks vs seekhna — aap kya chunenge?','Kis teacher ne aapko sabse zyada sikhaya?'],
  'Job life': ['Aap apne kaam se khush ho?','Kya aapne kabhi asaan raasta chuna?','Boss ya kaam — kya badalna chahenge?'],
  'Lawyer life': ['Kanoon sahi tha ya insaaf?','Aap kis side par khade hote?','Kya ek case poora sach dikhata hai?'],
  'Family': ['Aapke ghar mein bhi aisa hota hai?','Kis character se aap sabse zyada mile?','Family ke saath ye dekhne layak tha?'],
  'Horror': ['Aap kis scene par chillaye?','Kya aap raat mein akele dekh paate?','Sach mein aisa hota hai kya?'],
  'Thriller': ['Aapne kab samjha ki asli sach kya hai?','Kya ending sahi thi?','Aap kya karte uski jagah?'],
  'Hindi TV classics': ['Ye show aapne pehli baar kab dekha?','Kaunsa character aapke ghar jaisa hai?','Kaunsa episode sabse funny tha?'],
};
function talkAboutHtml(d){
  const key = state.situationKey && TALK_ABOUT[state.situationKey] ? state.situationKey
            : (d && d.cat==='hindi' && d.type==='Series' ? 'Hindi TV classics' : null);
  const qs = (key && TALK_ABOUT[key]) ? TALK_ABOUT[key].slice(0,3)
           : ['Is film ka sabse yaadgaar scene kaunsa tha?','Kis character se aap sabse zyada mile?','Aap kya karte uski jagah?'];
  return '<div class="vakeel" style="margin-top:10px"><div class="vkrow"><b>Baad mein</b><span>'
    + qs.map(q=>'• '+esc(q)).join('<br>') + '</span></div></div>';
}
/* one line to watch FOR, before you press play */
function noticeHtml(d){
  const g=(d.g||[]).map(x=>String(x).toLowerCase());
  let line='';
  if(g.some(x=>x.includes('drama'))) line='Dekhiye ki wo bade faisle kaise lete hain — chhoti reactions par dhyan dijiye.';
  else if(g.some(x=>x.includes('thriller')||x.includes('crime'))) line='Har scene mein ek chhota detail chhoot jaata hai — usse pakadne ki koshish kijiye.';
  else if(g.some(x=>x.includes('comedy'))) line='Dialogue par dhyan dijiye — punchline se pehle ka silence bhi kaam karta hai.';
  else if(g.some(x=>x.includes('romance'))) line='Dono kaise sunte hain ek doosre ko — wahi asli kahani hai.';
  else line='Kaunsi cheez badalti hai shuru se aakhir tak — usi par dhyan dijiye.';
  return '<div class="talkread" style="margin-top:8px"><b>Dekhne se pehle:</b> '+esc(line)+'</div>';
}
/* ---- Vakeel mode: argue the pick instead of just showing it ----
   Case (why it fits), Evidence (what backs it up), Objection (who should skip it), Verdict. */
function vakeel(d){
  const out={case:'', evidence:[], objection:[], verdict:'Maybe'};
  // Case — the lesson if we have one, otherwise the reason it fits
  let lesson=null;
  const sitKey=(state.situationKey||'');
  if(SITUATIONS[sitKey] && SITUATIONS[sitKey].lessons) lesson=SITUATIONS[sitKey].lessons[d.t];
  if(!lesson){
    for(const k in SITUATIONS){
      const L=SITUATIONS[k].lessons||{};
      if(L[d.t]){ lesson=L[d.t]; break; }
    }
  }
  out.case = lesson ? lesson : ('Fits '+(sitKey?('"'+sitKey+'"'):'this mood')+' through '+(gList(d).slice(0,2).join(' + ')||'its tone')+'.');
  // Evidence
  const r=Number(d.irt||d.rtg||0), v=Number(d.ivot||d.vot||0);
  if(r) out.evidence.push('Rated '+r+'/10'+(v?(' by '+v.toLocaleString('en-IN')+' people'):''));
  if(d.y) out.evidence.push(String(d.y));
  if(lengthLabel(d)) out.evidence.push(lengthLabel(d));
  if(d.cert) out.evidence.push('Rated '+d.cert);
  if((d.o||[]).length) out.evidence.push('On '+d.o.slice(0,2).join(', '));
  // Objection
  const up=(d.status==='upcoming'||Number(d.y||0)>CUR_YEAR);
  if(up) out.objection.push('Not out yet');
  if(String(d.cert||'').toUpperCase().replace(/\s/g,'')==='A') out.objection.push('A-rated — not a family watch');
  const rt=Number(d.rt||0);
  if(rt>150) out.objection.push('Long watch ('+rt+' min)');
  // Verdict
  if(up) out.verdict='Skip for now';
  else if(r>=7.5 && !out.objection.length) out.verdict='Watch';
  else if(r>=7.5) out.verdict='Watch';
  else if(r>=6.5) out.verdict='Maybe';
  else if(r) out.verdict='Maybe';
  return out;
}
function vakeelHtml(d){
  const v=vakeel(d);
  const colour = v.verdict==='Watch' ? '#2f7d4f' : (v.verdict==='Maybe' ? '#b07a1e' : '#a33');
  return '<div class="vakeel">'
    + '<div class="vkrow"><b>Case</b><span>'+esc(v.case)+'</span></div>'
    + (v.evidence.length? '<div class="vkrow"><b>Evidence</b><span>'+esc(v.evidence.join(' \u00b7 '))+'</span></div>' : '')
    + (v.objection.length? '<div class="vkrow"><b>Objection</b><span>'+esc(v.objection.join(' \u00b7 '))+'</span></div>' : '')
    + '<div class="vkrow"><b>Verdict</b><span class="vkverdict" style="background:'+colour+'">'+esc(v.verdict)+'</span></div>'
    + '</div>';
}

/* The filter rows are ~20 groups of buttons. Building them before the first paint made the page
   feel slow to open, so they are queued for the first idle moment instead. */
function afterPaint(fn){
  if('requestIdleCallback' in window) requestIdleCallback(fn, {timeout: 900});
  else setTimeout(fn, 60);
}
/* ---- the four filters that matter most: Genre, Original language, Age rating, Availability ---- */
const GENRES = ['Comedy','Thriller','Horror','Romance','Crime','Drama','Sci-Fi','Biopic','Sports',
                'Mythology','Action','Mystery','Documentary','Animation','Musical','Family'];
const LANGS_SHOWN = ['Hindi','Gujarati','Tamil','Telugu','Malayalam','Kannada','Bengali','Marathi',
                     'Punjabi','English','Korean','Japanese','Odia','Assamese','Bhojpuri'];
const CERTS = ['U','U/A','A'];
function langOf(d){
  /* The catalogue rows carry a real language code from lang.json.gz — 413,040 of them — and the
     filter was ignoring it entirely, looking only at the curated category. So choosing "Hindi" showed
     the 350 curated Hindi titles and none of the thousands of IMDb rows that are also Hindi. The code
     wins; the category is the fallback for rows that predate it. */
  if(d && d.lang && typeof langLabel === 'function'){
    const label = langLabel(d.lang);
    if(label) return label;
  }
  if(d && d.lang && d.lang.length === 2){
    const two = {hi:'Hindi',en:'English',ta:'Tamil',te:'Telugu',ml:'Malayalam',kn:'Kannada',
      bn:'Bengali',gu:'Gujarati',mr:'Marathi',pa:'Punjabi',or:'Odia',as:'Assamese',ur:'Urdu',
      ne:'Nepali',si:'Sinhala',ko:'Korean',ja:'Japanese',zh:'Chinese',fr:'French',es:'Spanish',
      de:'German',it:'Italian',pt:'Portuguese',ru:'Russian',ar:'Arabic',fa:'Persian',tr:'Turkish',
      th:'Thai',id:'Indonesian',ms:'Malay',vi:'Vietnamese',he:'Hebrew',pl:'Polish',nl:'Dutch'};
    if(two[d.lang]) return two[d.lang];
  }
  /* nothing in the row itself — try the language inferred from its cast */
  const inf = (typeof inferredLangFor === 'function') ? inferredLangFor(d) : '';
  if(inf){
    const two = {hi:'Hindi',ta:'Tamil',te:'Telugu',ml:'Malayalam',kn:'Kannada',bn:'Bengali',
      mr:'Marathi',pa:'Punjabi',gu:'Gujarati',or:'Odia',as:'Assamese',ur:'Urdu',en:'English'};
    if(two[inf]) return two[inf];
  }
  const c=String(d.cat||'');
  const m={'hindi':'Hindi','gujarati-movie':'Gujarati','gujarati-natak':'Gujarati','tamil':'Tamil',
    'telugu':'Telugu','malayalam':'Malayalam','kannada':'Kannada','bengali':'Bengali','marathi':'Marathi',
    'punjabi':'Punjabi','odia':'Odia','assamese':'Assamese','bhojpuri':'Bhojpuri','konkani':'Konkani',
    'sindhi':'Sindhi','urdu':'Urdu','maithili':'Maithili','manipuri':'Manipuri','kashmiri':'Kashmiri',
    'nepali':'Nepali','rajasthani':'Rajasthani','haryanvi':'Haryanvi','chhattisgarhi':'Chhattisgarhi',
    'tulu':'Tulu','bodo':'Bodo','garhwali':'Garhwali','dogri':'Dogri','khasi':'Khasi',
    'hollywood':'English','korean':'Korean','korean-dubbed':'Korean','anime':'Japanese',
    'south-dubbed':'Telugu','english-dubbed':'English','world-dubbed':'English','animation':'English',
    'documentary':'English','regional':'Regional'};
  if(m[c]) return m[c];
  const a=(d.a||[]).map(x=>String(x));
  for(const k of ['Hindi','Gujarati','Tamil','Telugu','Malayalam','Kannada','Bengali','Marathi','Punjabi'])
    if(a.some(x=>x.indexOf(k)>=0)) return k;
  return 'Other';
}
function buildSimpleRow(id, values, key, isSet){
  const row=document.getElementById(id); if(!row) return;
  const b0=document.createElement('button');
  b0.className='pill on'; b0.dataset.k='all'; b0.textContent='All'; row.appendChild(b0);
  values.forEach(v=>{
    const b=document.createElement('button');
    b.className='pill'; b.dataset.k=v; b.textContent=v; row.appendChild(b);
  });
  row.addEventListener('click',e=>{
    const b=e.target.closest('.pill'); if(!b) return;
    const k=b.dataset.k;
    if(k==='all'){ state[key].clear(); }
    else if(state[key].has(k)) state[key].delete(k);
    else state[key].add(k);
    row.querySelectorAll('.pill').forEach(p=>p.classList.remove('on'));
    if(!state[key].size) row.querySelector('[data-k="all"]').classList.add('on');
    else row.querySelectorAll('.pill').forEach(p=>{ if(state[key].has(p.dataset.k)) p.classList.add('on'); });
    if(state[key].size && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
    debouncedRender();
  });
}
buildSimpleRow('genreRow', GENRES, 'genres', true);
/* the language row needs the code map, so load it when the panel first opens */
(function(){
  const row = document.getElementById('olangRow');
  if(row) row.addEventListener('click', function(){ if(!IX_LANG && typeof ixLoadLang === 'function') ixLoadLang(); }, {once:true});
})();
buildSimpleRow('olangRow', LANGS_SHOWN, 'olang', true);
buildSimpleRow('certRow', CERTS, 'cert', true);
/* the A chip is the one that needs a question asked before it does anything */
(function gateCertA(){
  const row = document.getElementById('certRow');
  if(!row) return;
  row.addEventListener('click', function(e){
    const b = e.target.closest('[data-cert]');
    if(!b || b.getAttribute('data-cert') !== 'A') return;
    if(AGE_OK) return;
    e.preventDefault(); e.stopPropagation();
    ageGate().then(function(ok){
      if(ok){ state.cert.add('A'); try{ render(); }catch(err){} }
      else { state.cert.delete('A'); try{ render(); }catch(err){} }
    });
  }, true);
})();
(function buildFreeRow(){
  const row=document.getElementById('freeRow'); if(!row) return;
  row.innerHTML='<button class="pill on" data-free="0">Any</button>'
    + '<button class="pill" data-free="1">\u25B6 Free to watch</button>'
    + '<button class="pill" data-free="2">Subscription</button>';
  row.addEventListener('click',e=>{
    const b=e.target.closest('.pill'); if(!b) return;
    const v=b.dataset.free;
    state.freeOnly = (v==='1'); state.subsOnly = (v==='2');
    row.querySelectorAll('.pill').forEach(p=>p.classList.remove('on')); b.classList.add('on');
    if(v!=='0' && state.rel==='month'){ state.rel='all'; setPillRow('relRow','rel','all'); }
    render();
  });
})();

/* ---- mood tags from the hand-written mood lists ----
   Applied after the catalogue is loaded, not when this file runs, or it would tag an empty list. */
let MOOD_TAGS={};
function applyMoodTags(){
  if(!DATA || !DATA.length) return;
  DATA.forEach(d=>{
    const extra=MOOD_TAGS[String(d.t||'').toLowerCase()];
    if(!extra || !extra.length) return;
    if(!Array.isArray(d.m)) d.m=[];
    extra.forEach(x=>{ if(d.m.indexOf(x)<0) d.m.push(x); });
  });
}
const _mCache=cachedJson('data/mood_tags.json');
(_mCache?Promise.resolve(_mCache):fetch('data/mood_tags.json').then(r=>r.ok?r.json():null).then(m=>{ if(m) rememberJson('data/mood_tags.json',m); return m; })).then(m=>{
  if(!m) return;
  const low={}; Object.keys(m).forEach(k=>{ low[String(k).toLowerCase()]=m[k]; });
  MOOD_TAGS=low; applyMoodTags(); render();
}).catch(()=>{});

/* ---- what is actually switched on, as removable chips ----
   With this many filter groups it is easy to forget what you turned on, so every active filter
   gets a chip you can drop individually, plus one Clear all. */
function renderActiveChips(){
  const box=document.getElementById('activeChips'); if(!box) return;
  const L=k=>(CATS[k]&&CATS[k].label)||k;
  const c=[];
  if(state.q) c.push(['Search: '+state.q, ()=>{ state.q=''; const q=document.getElementById('q'); if(q) q.value=''; const qc=document.getElementById('qclear'); if(qc) qc.hidden=true; }]);
  [...state.cat].forEach(x=>c.push([L(x), ()=>state.cat.delete(x)]));
  [...state.type].forEach(x=>c.push([x, ()=>state.type.delete(x)]));
  [...state.moods].forEach(x=>c.push(['Mood: '+x, ()=>state.moods.delete(x)]));
  [...state.ott].forEach(x=>c.push([x, ()=>state.ott.delete(x)]));
  if(state.vibe) c.push(['Vibe: '+state.vibe.join(' + '), ()=>state.vibe=null]);
  [...state.genres].forEach(x=>c.push(['Genre: '+x, ()=>state.genres.delete(x)]));
  [...state.olang].forEach(x=>c.push([x, ()=>state.olang.delete(x)]));
  [...state.cert].forEach(x=>c.push(['Rated '+x, ()=>state.cert.delete(x)]));
  if(state.freeOnly) c.push(['Free to watch', ()=>state.freeOnly=false]);
  if(state.situationKey) c.push(['Life: '+state.situationKey, ()=>{ state.situation=null; state.situationKey=null; }]);
  if(state.subsOnly) c.push(['Subscription', ()=>state.subsOnly=false]);
  if(state.rel!=='all' && state.rel!=='month') c.push([REL_LABEL[state.rel]||state.rel, ()=>state.rel='month']);
  if(state.era!=='all') c.push([state.era==='classic'?'Pre-2000':(state.era==='modern'?'2000+':state.era), ()=>state.era='all']);
  if(state.hitflop && state.hitflop!=='all') c.push([state.hitflop==='hit'?'Hits':(state.hitflop==='flop'?'Flops':'In between'), ()=>state.hitflop='all']);
  if(state.rt!=='all') c.push([{u90:'Under 1½ hr',u120:'Under 2 hrs',p120:'2 hrs +'}[state.rt]||state.rt, ()=>state.rt='all']);
  if(state.company!=='all') c.push([{solo:'Solo',family:'Family',date:'Date night',friends:'Friends',kids:'With kids'}[state.company]||state.company, ()=>state.company='all']);
  if(state.minRating) c.push(['★ '+state.minRating+'+', ()=>state.minRating=0]);
  if(state.topN) c.push(['Top '+state.topN, ()=>state.topN=0]);
  if(state.gemsMode) c.push(['Hidden gems', ()=>state.gemsMode=false]);
  if(state.only) c.push([state.trendOnly||'Picked list', ()=>state.only=null]);
  if(state.savedOnly) c.push(['Watchlist only', ()=>state.savedOnly=false]);
  if(state.dub) c.push(['Hindi dub', ()=>state.dub=false]);
  if(!c.length){ box.innerHTML=''; return; }
  box.innerHTML = c.map((x,i)=>'<span class="achip"><b>'+esc(x[0])+'</b><button data-undo="'+i+'" aria-label="Remove">\u00d7</button></span>').join('')
    + '<span class="achip clear" data-clearall="1">Clear all</span>';
  box._undos = c.map(x=>x[1]);
}
document.addEventListener('click',e=>{
  const box=document.getElementById('activeChips'); if(!box) return;
  const u=e.target.closest('[data-undo]');
  if(u){ const f=(box._undos||[])[Number(u.dataset.undo)]; if(f){ f(); afterChipChange(); } return; }
  if(e.target.closest('[data-clearall]')){ clearAllFilters(); afterChipChange(); }
});
function debouncedRender(){ clearTimeout(window._dbr); window._dbr=setTimeout(render,140); }
/* Typing a search used to leave the page wherever it was — often down in the About section,
   with the results far above and nothing visibly happening. Bring them into view. */
function showResults(){
  try{
    const bar=document.querySelector('.resultbar');
    if(bar){
      const top=bar.getBoundingClientRect().top + window.pageYOffset - 84;   // clear the sticky topbar
      if(top > 0) window.scrollTo({top:top, behavior:'smooth'});
    }
  }catch(e){}
}
function afterChipChange(){
  if(typeof setPillRow==='function'){
    setPillRow('relRow','rel',state.rel); setPillRow('sortRow','sort',state.sort);
    setPillRow('rtRow','rt',state.rt); setPillRow('compRow','comp',state.company);
    setPillRow('catRow','cat','all'); setPillRow('typeRow','type','all');
    setPillRow('eraRow','era','all'); setPillRow('ottRow','ott','all');
  }
  document.querySelectorAll('#qualRow .pill,#moodRow .pill').forEach(p=>p.classList.remove('on'));
  render();
}

/* ---- render ---- */
const grid=document.getElementById('grid');
const resCount=document.getElementById('resCount');
const resTitle=document.getElementById('resTitle');


/* ---- search across all 832,677 titles ----
   The site carries about twenty thousand curated rows, which is what the rails and the engine use.
   Behind them sits the whole catalogue: fourteen gzipped buckets, split by the first letter of the
   normalised title, each between 200 KB and 2.1 MB. A search fetches exactly one of them, so
   typing "golden" costs one file and nothing after that — the bucket is cached.

   The normalisation has to match the packer's exactly, including the article strip. The first
   build of these buckets filed "The Golden Spoon" under "st" because of its "The", and a search
   for "golden spoon" would have missed it entirely. */
