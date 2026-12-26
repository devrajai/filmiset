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

function replyChipsHtml(isLast){
  if(!isLast) return '';
  return '<div class="creplies">' + CHAT_REPLIES.map(function(t){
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
