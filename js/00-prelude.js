/* FilmiSet — 00-prelude.js
   Part of what was one 8,070-line inline script in index.html. Loaded as a classic script so
   the globals stay shared across files; the order of the <script> tags in index.html is the
   order these must load in. Do not reorder them. */
/* the header only picks up a background once you scroll, so it never sits as a slab on the hero */
(function topbarScroll(){
  const tb=document.getElementById('topbar'); if(!tb) return;
  const on=()=>{ if(window.pageYOffset>12) tb.classList.add('scrolled'); else tb.classList.remove('scrolled'); };
  window.addEventListener('scroll', on, {passive:true}); on();
})();


/* Escape for HTML text and attribute contexts. The ampersand goes first, or the entities this
   produces would themselves be escaped. Loaded in 00-prelude so every subsequent module has it. */
function esc(s){
  return String(s==null?'':s)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}
/* URLs are a different context: escaping is not enough, a javascript: or data: scheme still
   executes. Only http(s) and safe site-relative paths are allowed through. */
function safeUrl(u){
  const s = String(u==null?'':u).trim();
  if(!s || /[\u0000-\u001F\u007F"'<>]/.test(s)) return '';
  if(/^data:image\/(png|jpe?g|webp|gif|avif);/i.test(s)) return s;
  if(/^posters\//i.test(s)){
    if(s.includes('..') || s.includes('\\')) return '';
    return s;
  }
  if(/^\/(?!\/)/.test(s)){
    if(s.includes('..') || s.includes('\\')) return '';
    return s;
  }
  if(/^https?:\/\//i.test(s)) return s;
  return '';
}

/* ---- ask the manifest first (loaded in 00-prelude so 20-state / 30-rails skip missing optional 404s) ---- */
let DATA_MANIFEST = null;
const _manifestReady = (function(){
  try{
    if(typeof fetch !== 'function') return Promise.resolve(null);
    return fetch('data/manifest.json').then(r => r.ok ? r.json() : null)
      .then(m => { DATA_MANIFEST = (m && m.files) ? m.files : null; return DATA_MANIFEST; })
      .catch(() => { DATA_MANIFEST = null; return null; });
  }catch(e){ return Promise.resolve(null); }
})();
(function manifestFetch(){
  if(typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  const orig = window.fetch.bind(window);
  window.fetch = function(input, init){
    const url = String(input && input.url ? input.url : input);
    if(/^https?:\/\//i.test(url)){
      try{
        if(new URL(url).origin !== location.origin) return orig(input, init);
      }catch(e){ return orig(input, init); }
    }
    const m = url.match(/(?:^|\/)data\/([A-Za-z0-9_\-\.]+\.json(?:\.gz)?)(?:[?#]|$)/);
    if(!m || m[1] === 'manifest.json') return orig(input, init);
    return _manifestReady.then(function(files){
      if(files && !(m[1] in files)){
        return {
          ok: false,
          status: 404,
          json: function(){ return Promise.resolve(null); },
          text: function(){ return Promise.resolve(''); },
          arrayBuffer: function(){ return Promise.resolve(new ArrayBuffer(0)); }
        };
      }
      return orig(input, init);
    });
  };
})();

/* ================= actor pages =================
   Built from data/filmography.json, which comes from IMDb's own bulk files — no API, no key,
   and it keeps working after TMDB is switched off. */
