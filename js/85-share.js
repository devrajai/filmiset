/* FilmiSet — 85-share.js
   Two small things that cost nothing and get used: a share image for WhatsApp and Instagram, and tappable
   replies so a person can answer Pari without typing.

   The card is drawn on a canvas with no external image in it. A poster from TMDB would taint the canvas
   and the export would fail on most browsers — a text card always works. */

function shareCard(d){
  if(!d) return;
  const W = 1080, H = 1080;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');

  // the same pink as the site, so a shared card looks like it came from here
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#ffeef5');
  g.addColorStop(1, '#ffd9e8');
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  x.fillStyle = '#2a0c1c';
  x.font = 'bold 66px Georgia, serif';
  const title = dispTitle(d.t || '');
  // wrap the title onto at most three lines
  const words = title.split(' ');
  let line = '', y = 340;
  for(const w of words){
    const test = line ? line + ' ' + w : w;
    if(x.measureText(test).width > W - 160 && line){
      x.fillText(line, 80, y); y += 78; line = w;
      if(y > 560) break;
    } else line = test;
  }
  if(line) x.fillText(line, 80, y);

  const r = Number(d.irt || d.rtg || 0);
  x.font = 'bold 54px Georgia, serif';
  x.fillStyle = '#c2185b';
  if(r) x.fillText('★ ' + r, 80, y + 110);

  x.font = '36px Georgia, serif';
  x.fillStyle = '#6b4a5c';
  const bits = [];
  if(d.y) bits.push(String(d.y));
  if(lengthLabel(d)) bits.push(lengthLabel(d));
  const gs = gList(d).slice(0, 2).join(', ');
  if(gs) bits.push(gs);
  if(bits.length) x.fillText(bits.join('  ·  '), 80, y + 170);

  x.font = '30px Georgia, serif';
  x.fillStyle = '#a9778a';
  x.fillText('FilmiSet — kya dekhein?', 80, H - 110);
  x.fillText('filmiset.vercel.app', 80, H - 60);

  const name = (d.t || 'film').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '.png';
  c.toBlob(function(blob){
    if(!blob){ toast('Card nahi ban paya'); return; }
    const file = new File([blob], name, { type: 'image/png' });
    if(navigator.canShare && navigator.canShare({ files: [file] })){
      navigator.share({ files: [file], title: d.t, text: (d.t || '') + ' — FilmiSet' })
        .catch(function(){});
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; a.click();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    }
  }, 'image/png');
}

function toast(msg){
  let t = document.getElementById('fsToast');
  if(!t){
    t = document.createElement('div');
    t.id = 'fsToast';
    t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:999;'
      + 'background:rgba(30,10,22,.92);color:#fff;padding:10px 18px;border-radius:999px;'
      + 'font-size:13px;font-family:inherit;pointer-events:none';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = '1';
  clearTimeout(t._h);
  t._h = setTimeout(function(){ t.style.opacity = '0'; }, 2200);
}

/* ---- tappable replies ----
   A person answering "kitna time hai" by tapping is faster than typing it, and the chips double as a hint
   about what Pari can do next. */
const CHAT_REPLIES = ['Kitna time hai?', 'Akele ya family ke saath?', 'Aur dikhao', 'Kuch aur'];

function contextualReplies(){
  try{
    if(typeof CHAT_LAST !== 'undefined' && CHAT_LAST && Array.isArray(CHAT_LAST.list) && CHAT_LAST.list.length){
      const items = CHAT_LAST.list.map(function(t){
        return (typeof DATA !== 'undefined' ? DATA : []).find(function(x){ return x.t === t; });
      }).filter(Boolean);
      const hasSeries = items.some(function(d){ return /series|show/i.test(String(d.type || '')); });
      if(hasSeries) return ['Ends strong only', 'Under 10h', 'Aur dikhao', 'Compare top 2'];
      if(items.length >= 2) return ['Under 2h', 'YouTube pe', 'Compare top 2', 'Aur dikhao'];
      return ['Aur dikhao', 'Iski cast', 'Kahan dekhein?', 'Surprise me'];
    }
  }catch(e){}
  return ['Surprise me', 'Gujarati comedy', 'Kitna time hai?', 'Family ke saath comedy'];
}

function replyChipsHtml(isLast){
  if(!isLast) return '';
  const list = contextualReplies();
  return '<div class="creplies">' + list.map(function(t){
    return '<button class="creply" data-reply="' + esc(t) + '">' + esc(t) + '</button>';
  }).join('') + '</div>';
}

function wireReplyChips(box){
  if(!box) return;
  box.querySelectorAll('[data-reply]').forEach(function(b){
    b.onclick = function(){
      const v = b.getAttribute('data-reply');
      const inp = document.getElementById('talkBox');
      if(inp) inp.value = v;
      if(typeof chatAsk === 'function') chatAsk(v).then(function(){ paintChat(); });
    };
  });
}

/* ---- FilmiSet Wrapped (local-only viewing recap + canvas share card) ---- */
function computeWrappedStats(){
  const seen = (typeof watched !== 'undefined' && watched.size) ? [...watched] : [];
  const byTitle = new Map();
  (typeof DATA !== 'undefined' ? DATA : []).forEach(function(d){
    if(d && d.t && !byTitle.has(d.t)) byTitle.set(d.t, d);
  });
  const genres = {}, langs = {};
  let mins = 0, movies = 0, series = 0, topRated = null, topScore = 0;
  seen.forEach(function(t){
    const d = byTitle.get(t);
    if(!d) return;
    const ty = String(d.type || '').toLowerCase();
    if(ty.indexOf('series') >= 0 || ty.indexOf('show') >= 0) series++;
    else movies++;
    const rt = Number(d.rt || d.runtime || 0);
    if(rt > 0 && rt < 600) mins += rt;
    else if(ty.indexOf('series') < 0) mins += 115;
    (typeof gList === 'function' ? gList(d) : (d.g || [])).slice(0, 2).forEach(function(g){
      genres[g] = (genres[g] || 0) + 1;
    });
    const lg = typeof langOf === 'function' ? langOf(d) : (d.lang || '');
    if(lg) langs[lg] = (langs[lg] || 0) + 1;
    const myR = (typeof RATINGS !== 'undefined' && RATINGS && Number(RATINGS[t])) || 0;
    const refR = Number(d.irt || d.rtg || 0);
    const sc = myR ? (myR * 2 + refR * 0.1) : refR;
    if(sc > topScore){ topScore = sc; topRated = { t: t, label: myR ? ('Aapki ★ ' + myR + '/5') : ('IMDb ' + refR) }; }
  });
  const topKey = function(obj){
    const ks = Object.keys(obj).sort(function(a, b){ return obj[b] - obj[a]; });
    return ks.length ? ks[0] : '';
  };
  return {
    count: seen.length,
    movies: movies,
    series: series,
    hours: Math.round(mins / 60),
    topGenre: topKey(genres),
    topLang: topKey(langs),
    topRated: topRated
  };
}

function shareWrappedCard(st){
  if(!st || !st.count){ toast('Pehle kuch titles Mark seen karo'); return; }
  const W = 1080, H = 1080;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#ffeef5');
  g.addColorStop(1, '#ffd4e6');
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  x.fillStyle = '#c2185b';
  x.font = 'bold 34px Georgia, serif';
  x.fillText('FILMISET WRAPPED  ·  ' + new Date().getFullYear(), 80, 140);

  x.fillStyle = '#2a0c1c';
  x.font = 'bold 148px Georgia, serif';
  x.fillText(String(st.count), 80, 320);
  x.font = 'bold 48px Georgia, serif';
  x.fillText(st.count === 1 ? 'title dekha' : 'titles dekhe', 80, 385);

  x.font = '38px Georgia, serif';
  x.fillStyle = '#5c2d45';
  let y = 490;
  const lines = [];
  if(st.hours > 0) lines.push('~' + st.hours + ' ghante screen time');
  if(st.topGenre) lines.push('Top genre: ' + st.topGenre);
  if(st.topLang) lines.push('Top language: ' + st.topLang);
  if(st.topRated) lines.push('Favourite: ' + st.topRated.t.slice(0, 34));
  lines.forEach(function(ln){ x.fillText(ln, 80, y); y += 64; });

  x.font = '30px Georgia, serif';
  x.fillStyle = '#a9778a';
  x.fillText('FilmiSet — kya dekhein?', 80, H - 110);
  x.fillText('filmiset.vercel.app', 80, H - 60);

  const name = 'filmiset-wrapped-' + new Date().getFullYear() + '.png';
  c.toBlob(function(blob){
    if(!blob){ toast('Card nahi ban paya'); return; }
    const file = new File([blob], name, { type: 'image/png' });
    if(navigator.canShare && navigator.canShare({ files: [file] })){
      navigator.share({ files: [file], title: 'My FilmiSet Wrapped' }).catch(function(){});
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name; a.click();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    }
  }, 'image/png');
}

function openWrapped(){
  const m = document.getElementById('modal');
  if(!m) return;
  const st = computeWrappedStats();
  if(typeof closeFilters === 'function') closeFilters();
  if(!st.count){
    m.innerHTML = '<div class="box">'
      + '<button class="modal-x" type="button" data-mclose="1" aria-label="Close">×</button>'
      + '<h3>FilmiSet Wrapped</h3>'
      + '<p class="m" style="margin-top:10px">Abhi tak koi title "Mark seen" nahi kiya hai. Kuch filmein ya series seen mark karo, phir aapka local recap yahan ban jaayega — bina kisi account ke.</p>'
      + '</div>';
    m.hidden = false; document.body.classList.add('modal-open');
    return;
  }
  const yr = new Date().getFullYear();
  m.innerHTML = '<div class="box">'
    + '<button class="modal-x" type="button" data-mclose="1" aria-label="Close">×</button>'
    + '<h3>FilmiSet Wrapped · ' + esc(String(yr)) + '</h3>'
    + '<div class="wrapgrid">'
    + '<div class="wrapstat"><b>' + esc(String(st.count)) + '</b><span>Titles watched</span></div>'
    + '<div class="wrapstat"><b>' + esc(st.hours > 0 ? ('~' + st.hours + 'h') : '—') + '</b><span>Watch time</span></div>'
    + '<div class="wrapstat"><b>' + esc(st.movies + ' / ' + st.series) + '</b><span>Films / Series</span></div>'
    + '<div class="wrapstat"><b>' + esc(st.topGenre || '—') + '</b><span>Top genre</span></div>'
    + '<div class="wrapstat"><b>' + esc(st.topLang || '—') + '</b><span>Top language</span></div>'
    + '<div class="wrapstat"><b>' + esc(st.topRated ? st.topRated.label : '—') + '</b><span>' + esc(st.topRated ? (typeof dispTitle === 'function' ? dispTitle(st.topRated.t) : st.topRated.t) : 'Top pick') + '</span></div>'
    + '</div>'
    + '<button class="hbtn vsbtn" id="shareWrapBtn" type="button">↗ Share Wrapped card</button>'
    + '</div>';
  m.hidden = false; document.body.classList.add('modal-open');
  const sb = document.getElementById('shareWrapBtn');
  if(sb) sb.onclick = function(){ shareWrappedCard(st); };
}

/* ---- Shareable watchlist link (hash-encoded, zero server) ---- */
function shareWatchlistLink(){
  const list = (typeof watchlist !== 'undefined' ? [...watchlist] : []).slice(0, 40);
  if(!list.length){ toast('Watchlist khaali hai — pehle kuch Save karo'); return; }
  try{
    const json = JSON.stringify(list);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach(function(b){ bin += String.fromCharCode(b); });
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const url = location.origin + location.pathname + '#wl=' + b64;
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(url).then(function(){
        toast('Watchlist link copy ho gaya (' + list.length + ' titles)');
      }).catch(function(){ prompt('Ye link copy karke bhejo:', url); });
    } else {
      prompt('Ye link copy karke bhejo:', url);
    }
  }catch(e){ toast('Link nahi ban paya'); }
}

function checkSharedWatchlist(){
  try{
    const h = String(location.hash || '');
    const m = h.match(/^#wl=([A-Za-z0-9\-_]+)$/);
    if(!m) return;
    let b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    while(b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const arr = JSON.parse(new TextDecoder().decode(bytes));
    if(!Array.isArray(arr)) return;
    const clean = arr.filter(function(x){ return typeof x === 'string' && x.trim() && x.length <= 150; }).slice(0, 50);
    if(!clean.length) return;
    const mod = document.getElementById('modal');
    if(!mod) return;
    mod.innerHTML = '<div class="box">'
      + '<button class="modal-x" type="button" data-mclose="1" aria-label="Close">×</button>'
      + '<h3>Shared watchlist (' + esc(String(clean.length)) + ')</h3>'
      + '<p class="m" style="margin:6px 0 10px">Kisi ne apni FilmiSet list share ki hai:</p>'
      + '<div class="fuzzrow" style="justify-content:flex-start">'
      + clean.map(function(t){ return '<span class="pill">' + esc(t) + '</span>'; }).join('')
      + '</div>'
      + '<button class="hbtn vsbtn" id="impSharedWl" type="button" style="margin-top:12px">♥ Apni watchlist mein add karo</button>'
      + '</div>';
    mod.hidden = false; document.body.classList.add('modal-open');
    const ib = document.getElementById('impSharedWl');
    if(ib) ib.onclick = function(){
      if(typeof watchlist !== 'undefined'){
        clean.forEach(function(t){ watchlist.add(t); });
        try{ persistWatchlist(); }catch(e){}
        try{ updateSavedBtn(); }catch(e){}
      }
      if(typeof history !== 'undefined' && history.replaceState){
        history.replaceState(null, '', location.pathname + location.search);
      }
      if(typeof closeModal === 'function') closeModal();
      toast(clean.length + ' titles watchlist mein add ho gaye');
      if(typeof render === 'function') render();
    };
  }catch(e){}
}
if(typeof window !== 'undefined') window.addEventListener('hashchange', checkSharedWatchlist);
