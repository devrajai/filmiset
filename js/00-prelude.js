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


/* ================= actor pages =================
   Built from data/filmography.json, which comes from IMDb's own bulk files — no API, no key,
   and it keeps working after TMDB is switched off. */
