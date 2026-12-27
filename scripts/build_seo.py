#!/usr/bin/env python3
"""build_seo.py — real HTML pages for the titles and people people actually search for.

A single-page app earns almost nothing from search: there is one URL, and a crawler that runs
JavaScript sees the same page for every query. These are static pages with their own title, their own
description, their own JSON-LD and their own canonical URL, so "Drishyam 2 cast" has somewhere to land.

Cloudflare Pages caps a deployment at 20,000 files, so the page count is a budget: at most 12,000
titles, 2,000 people and enough episode-list pages to stay under 19,000 files in total.

This used to take over two hours and time out: every cast bucket re-built a 15,000-element set for
every key in the bucket (billions of comparisons), and every bucket was fetched one at a time. Now
buckets are fetched in parallel, the chosen-id set is built once, and people are kept with a small
heap instead of loading all 928,000 filmographies into memory.

    python3 build_seo.py --titles 12000 --people 2000 --out seo
"""
import argparse
import concurrent.futures as cf
import gzip
import heapq
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
from collections import defaultdict

DATA = "https://filmiset-data.pages.dev"
ACT = "https://filmiset-act.pages.dev"
EN = "https://filmiset-en.pages.dev"
OV = "https://filmiset-ov.pages.dev"
EP_BASE = "https://filmiset-ep.pages.dev"
APP = "https://filmiset.vercel.app"
BASE = "https://filmiset-seo.pages.dev"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; seo build) python-urllib"
BUCKETS = ["ab", "cd", "ef", "gh", "ij", "kl", "mn", "op", "qr", "st", "uv", "wx", "yz", "num"]
MAX_FILES = 19000


def fetch(url, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if a == 2:
                return None
            time.sleep(1.5 * (a + 1))
    return None


def gz(url, timeout=60):
    raw = fetch(url, timeout=timeout)
    if not raw:
        return None
    try:
        return json.loads(gzip.decompress(raw).decode("utf-8"))
    except Exception:
        return None


def gz_many(urls, workers=12):
    """Fetch and parse many gzipped JSON files concurrently. Missing files become None."""
    urls = list(urls)
    out = {}
    if not urls:
        return out
    with cf.ThreadPoolExecutor(max_workers=min(workers, len(urls))) as pool:
        futs = {pool.submit(gz, u): u for u in urls}
        for fut in cf.as_completed(futs):
            try:
                out[futs[fut]] = fut.result()
            except Exception:
                out[futs[fut]] = None
    return out


def bucket_of(imdb):
    n = str(imdb).replace("tt", "").lstrip("0") or "0"
    return f"{int(n) % 100:02d}"


def slugify(s, maxlen=60):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return (s[:maxlen] or "title")


def esc(s):
    return html.escape(str(s if s is not None else ""), quote=True)


STYLE = """
*{box-sizing:border-box}
body{margin:0;background:#fff5f9;color:#2b1a22;
  font:16px/1.6 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
a{color:#c2215c;text-decoration:none}a:hover{text-decoration:underline}
.w{max-width:760px;margin:0 auto;padding:20px 18px 60px}
header{display:flex;align-items:center;gap:10px;padding:14px 0 18px;border-bottom:1px solid #f0d6e2}
.logo{width:30px;height:30px;border-radius:9px;background:#d62d6a;color:#fff;display:grid;
  place-items:center;font-weight:700;font-size:16px}
.brand{font-weight:700;font-size:18px;color:#2b1a22}
h1{font-size:27px;line-height:1.2;margin:18px 0 4px}
.meta{color:#6d5a63;font-size:14px;margin:0 0 14px}
.poster{width:100%;max-width:230px;border-radius:12px;display:block;margin:0 0 16px}
h2{font-size:16px;margin:24px 0 8px;color:#d62d6a;letter-spacing:.02em}
p{font-size:15px;color:#3b2a33}
ul.cast{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:7px}
ul.cast li{background:#fff;border:1px solid #f0d6e2;border-radius:999px;padding:5px 12px;font-size:13px}
.cta{display:inline-block;margin:18px 0;padding:11px 18px;border-radius:11px;
  background:#d62d6a;color:#fff;font-weight:600;font-size:14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin-top:14px}
.grid a{display:block;background:#fff;border:1px solid #f0d6e2;border-radius:11px;padding:11px}
.grid b{display:block;font-size:13.5px;line-height:1.3;color:#2b1a22}
.grid i{font-style:normal;font-size:11.5px;color:#6d5a63}
ul.eps{list-style:none;padding:0;columns:2;column-gap:22px}
ul.eps li{font-size:13.5px;padding:3px 0;break-inside:avoid}
ul.eps i{font-style:normal;color:#c2215c;margin-left:6px;font-size:12px}
footer{margin-top:40px;padding-top:16px;border-top:1px solid #f0d6e2;font-size:12.5px;color:#6d5a63}
"""


def page(title, desc, canonical, body, ld=None):
    ld_block = ""
    if ld:
        ld_block = ('<script type="application/ld+json">'
                    + json.dumps(ld, ensure_ascii=False, separators=(",", ":"))
                    + "</script>")
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc[:300])}">
<link rel="canonical" href="{esc(canonical)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc[:200])}">
<meta property="og:type" content="website">
<link rel="stylesheet" href="/style.css">
{ld_block}
</head><body><div class="w">
<header><span class="logo">F</span><a class="brand" href="/">FilmiSet</a></header>
{body}
<footer>FilmiSet — a free, non-commercial catalogue of films and series for India.
Title and rating data compiled from IMDb datasets; posters and synopses from TMDB.
<a href="{APP}/">Open the catalogue</a>.</footer>
</div></body></html>"""


def _ep_field(ep, idx, default=None):
    return ep[idx] if isinstance(ep, (list, tuple)) and len(ep) > idx else default


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--titles", type=int, default=12000)
    ap.add_argument("--people", type=int, default=2000)
    ap.add_argument("--series", type=int, default=2500)
    ap.add_argument("--out", default="seo")
    ap.add_argument("--base", default=BASE)
    a = ap.parse_args()
    t0 = time.time()
    base = a.base.rstrip("/")
    out = a.out
    for d in ("t", "p", "s"):
        os.makedirs(os.path.join(out, d), exist_ok=True)

    # ---- catalogue rows, most-voted first
    print("  fetching catalogue buckets...", flush=True)
    cat_files = gz_many([f"{DATA}/ix_{b}.json.gz" for b in BUCKETS], workers=14)
    rows = []
    for b in BUCKETS:
        d = cat_files.get(f"{DATA}/ix_{b}.json.gz")
        if not d:
            print(f"  missing ix_{b}")
            continue
        ids, titles, years, ratings, votes = (d.get("i") or [], d.get("t") or [],
                                              d.get("y") or [], d.get("r") or [], d.get("v") or [])
        for i, tid in enumerate(ids):
            rows.append({
                "id": str(tid),
                "t": titles[i] if i < len(titles) else "",
                "y": years[i] if i < len(years) else 0,
                "r": (ratings[i] / 10) if i < len(ratings) and ratings[i] else 0,
                "v": votes[i] if i < len(votes) and votes[i] else 0,
            })
    # one row per id: a title can appear in more than one bucket if the packer ever double-wrote it,
    # and a duplicate would produce two pages with the same canonical URL, which is worse than none
    seen_ids, uniq = set(), []
    for r in sorted(rows, key=lambda x: -x["v"]):
        if r["id"] in seen_ids:
            continue
        seen_ids.add(r["id"])
        uniq.append(r)
    rows = uniq
    chosen = rows[:max(0, a.titles)]
    print(f"  titles: {len(chosen):,} of {len(rows):,} ({time.time()-t0:.0f}s)", flush=True)

    # ---- enrichment and overviews, one parallel fetch per bucket that we need
    need = sorted({bucket_of("tt" + r["id"].zfill(7)) for r in chosen})
    urls = [f"{EN}/en_{b}.json.gz" for b in need] + [f"{OV}/o_{b}.json.gz" for b in need]
    blob = gz_many(urls, workers=12)
    en, ov = {}, {}
    for b in need:
        d = blob.get(f"{EN}/en_{b}.json.gz")
        if d:
            en.update(d)
        d = blob.get(f"{OV}/o_{b}.json.gz")
        if d:
            ov.update(d)
    print(f"  enrichment: {len(en):,} records, overviews: {len(ov):,} ({time.time()-t0:.0f}s)", flush=True)

    # ---- cast, by title (fetch all cast buckets in parallel; one set membership test per key)
    chosen_ids = {r["id"] for r in chosen}
    cast_files = gz_many([f"{ACT}/cast/cast_{i:02d}.json.gz" for i in range(100)], workers=16)
    cast = {}
    for i in range(100):
        d = cast_files.get(f"{ACT}/cast/cast_{i:02d}.json.gz")
        if not d:
            continue
        for tid, people in d.items():
            if tid in chosen_ids:
                names, seen_people = [], set()
                for p in people:
                    name = p[1] if isinstance(p, list) and len(p) > 1 else str(p)
                    if name and name not in seen_people:
                        seen_people.add(name)
                        names.append(name)
                    if len(names) >= 12:
                        break
                cast[tid] = names
    cast_files.clear()
    print(f"  cast: {len(cast):,} titles ({time.time()-t0:.0f}s)", flush=True)

    urls = []
    today = time.strftime("%Y-%m-%d")
    for n, r in enumerate(chosen, 1):
        k = str(r["id"]).lstrip("0") or "0"
        enr = en.get(k) or {}
        if not isinstance(enr, dict):
            enr = {}
        poster = enr.get("p") or ""
        syn = enr.get("o") or ov.get(k) or ""
        slug = f"{slugify(r['t'])}-{r['id']}"
        # Cloudflare Pages serves clean URLs and redirects .html to them, so canonicals and the
        # sitemap use the clean form while the file on disk keeps its .html name.
        path = f"/t/{slug}"
        canonical = base + path

        title_txt = f"{r['t']} ({r['y']})" if r["y"] else r["t"]
        votes_txt = f"{r['v']:,}"
        desc = syn[:200] if syn else (
            f"{r['t']}" + (f" ({r['y']})" if r["y"] else "")
            + (f" — rated {r['r']:.1f} by {votes_txt} people." if r["r"] else ".")
            + " Where to watch, cast and details on FilmiSet.")

        people = cast.get(r["id"], [])
        meta_bits = []
        if r["r"]:
            meta_bits.append(esc("★ %.1f" % r["r"]))
        if r["v"]:
            meta_bits.append(esc(" · %s votes" % votes_txt))
        if r["y"]:
            meta_bits.append(" · " + esc(str(r["y"])))
        q_title = urllib.parse.quote(str(r["t"]))
        body = (f'<h1>{esc(title_txt)}</h1>\n'
                f'<p class="meta">{"".join(meta_bits)}</p>\n'
                + ((f'<img class="poster" src="{esc(poster)}" alt="{esc(r["t"])} poster" loading="lazy">') if poster else '')
                + (f'<h2>About</h2><p>{esc(syn)}</p>' if syn else '')
                + (('<h2>Cast</h2><ul class="cast">' + ''.join(f'<li>{esc(p)}</li>' for p in people) + '</ul>') if people else '')
                + f'\n<a class="cta" href="{APP}/?q={q_title}">Open on FilmiSet →</a>\n'
                + '<p class="meta">Where to watch, episodes and recommendations are in the app.</p>')

        ld = {
            "@context": "https://schema.org",
            "@type": "Movie",
            "name": r["t"],
            "url": canonical,
        }
        if r["y"]:
            ld["datePublished"] = str(r["y"])
        if poster:
            ld["image"] = poster
        if syn:
            ld["description"] = str(syn)[:400]
        if r["r"]:
            ld["aggregateRating"] = {"@type": "AggregateRating", "ratingValue": round(r["r"], 1),
                                     "ratingCount": max(1, r["v"]), "bestRating": 10, "worstRating": 1}
        if people:
            ld["actor"] = [{"@type": "Person", "name": p} for p in people[:8]]

        with open(os.path.join(out, "t", f"{slug}.html"), "w", encoding="utf-8") as f:
            f.write(page(title_txt + " — cast, rating and where to watch | FilmiSet", desc, canonical, body, ld))
        urls.append((canonical, today))
        if n % 2000 == 0:
            print(f"    {n:,} title pages ({time.time()-t0:.0f}s)", flush=True)

    # ---- people: keep only the top N with a small heap while scanning, then write them
    people_limit = max(0, a.people)
    heap = []  # (votes, pid, name, born, film_count, top_films)
    if people_limit:
        print("  fetching actor buckets...", flush=True)
        act_files = gz_many([f"{ACT}/act/act_{i:02d}.json.gz" for i in range(100)], workers=16)
        for i in range(100):
            d = act_files.get(f"{ACT}/act/act_{i:02d}.json.gz")
            if not d:
                continue
            for pid, rec in d.items():
                if not isinstance(rec, list) or len(rec) < 3:
                    continue
                films = [f for f in (rec[2] or []) if isinstance(f, list)]
                if not films:
                    continue
                votes = sum((f[4] if len(f) > 4 and isinstance(f[4], (int, float)) else 0) for f in films)
                if len(heap) >= people_limit and votes <= heap[0][0]:
                    continue
                top = sorted(films, key=lambda f: -(f[4] if len(f) > 4 and isinstance(f[4], (int, float)) else 0))[:24]
                entry = (votes, str(pid), rec[0] if rec else "", rec[1] if len(rec) > 1 else 0,
                         len(films), top)
                if len(heap) < people_limit:
                    heapq.heappush(heap, entry)
                else:
                    heapq.heapreplace(heap, entry)
        act_files.clear()
    people_rows = sorted(heap, key=lambda x: (-x[0], x[1]))
    print(f"  people: {len(people_rows):,} kept ({time.time()-t0:.0f}s)", flush=True)

    for n, (votes, pid, name, born, film_count, top) in enumerate(people_rows, 1):
        slug = f"{slugify(name)}-{pid}"
        path = f"/p/{slug}"
        canonical = base + path
        body = (f'<h1>{esc(name)}</h1>\n'
                f'<p class="meta">{(("Born " + esc(str(born)) + " · ") if born else "")}'
                f'{film_count:,} titles on FilmiSet</p>\n'
                f'<h2>Best known for</h2>\n<div class="grid">'
                + ''.join(
                    f'<a href="{APP}/?q={urllib.parse.quote(str(f[1]))}"><b>{esc(f[1])}</b>'
                    f'<i>{esc(str(f[2]) if len(f) > 2 else "")}</i></a>'
                    for f in top)
                + f'</div>\n<a class="cta" href="{APP}/?q={urllib.parse.quote(name)}">See every film on FilmiSet →</a>')

        ld = {"@context": "https://schema.org", "@type": "Person", "name": name, "url": canonical}
        if born:
            ld["birthDate"] = str(born)
        with open(os.path.join(out, "p", f"{slug}.html"), "w", encoding="utf-8") as f:
            f.write(page(f"{name} — films, ratings and years | FilmiSet",
                         f"Every film and series {name} is credited on, with ratings and years, from FilmiSet.",
                         canonical, body, ld))
        urls.append((canonical, today))
        if n % 1000 == 0:
            print(f"    {n:,} people pages ({time.time()-t0:.0f}s)", flush=True)

    # ---- series episode lists, within the remaining file budget.
    # "Panchayat episode list" and "Breaking Bad season 3 episodes" are searches a title page cannot
    # answer. One page per series, listing every season with its episodes and ratings, covers the whole
    # long tail at a cost of one file per show rather than one per episode.
    fixed_files = 5  # index, sitemap, style.css, robots.txt, spare
    budget = max(0, MAX_FILES - len(urls) - fixed_files)
    series_candidates = chosen[:min(max(0, a.series), budget)]
    ep_done = 0
    if series_candidates:
        print(f"  fetching episode buckets for {len(series_candidates):,} series candidates...", flush=True)
        # Keep only the compressed buckets in memory (about 100 MB in total, not the several GB the
        # parsed JSON would take), then decode one bucket at a time and retain only the candidates'
        # episodes. This preserves the most-voted ordering without holding every episode at once.
        ep_buckets = sorted({bucket_of("tt" + str(r["id"]).zfill(7)) for r in series_candidates})
        by_bucket = defaultdict(list)
        for r in series_candidates:
            by_bucket[bucket_of("tt" + str(r["id"]).zfill(7))].append(r)
        ep_urls = {f"{EP_BASE}/ep/ep_{b}.json.gz": b for b in ep_buckets}
        raw_eps = {}
        with cf.ThreadPoolExecutor(max_workers=min(12, max(1, len(ep_urls)))) as pool:
            futs = {pool.submit(fetch, u, 90): b for u, b in ep_urls.items()}
            for fut in cf.as_completed(futs):
                try:
                    raw_eps[futs[fut]] = fut.result()
                except Exception:
                    raw_eps[futs[fut]] = None
        ep_by_id = {}
        for b in ep_buckets:
            raw = raw_eps.pop(b, None)
            if not raw:
                continue
            try:
                d = json.loads(gzip.decompress(raw).decode("utf-8"))
            except Exception:
                continue
            for r in by_bucket[b]:
                rid = str(r["id"]).lstrip("0") or "0"
                eps = d.get(rid) if isinstance(d, dict) else None
                if eps:
                    ep_by_id[str(r["id"])] = eps
            del d
        print(f"  episode data for {len(ep_by_id):,} series ({time.time()-t0:.0f}s)", flush=True)
        for r in series_candidates:
            if len(urls) + fixed_files >= MAX_FILES:
                break
            eps = ep_by_id.pop(str(r["id"]), None)
            if not eps:
                continue
            by_season = defaultdict(list)
            for ep in eps:
                try:
                    season = int(_ep_field(ep, 0, 1) or 1)
                except (TypeError, ValueError):
                    season = 1
                by_season[season].append(ep)
            seasons = sorted(by_season)
            if not seasons:
                continue

            slug = f"{slugify(r['t'])}-{r['id']}"
            path = f"/s/{slug}"
            canonical = base + path

            total = len(eps)
            best = max(eps, key=lambda x: (_ep_field(x, 4, 0) or 0))
            blocks = []
            for s in seasons:
                def ep_order(x):
                    try:
                        return int(_ep_field(x, 1, 0) or 0)
                    except (TypeError, ValueError):
                        return 0
                rowsel = sorted(by_season[s], key=ep_order)
                items = ""
                for ep in rowsel:
                    rating = _ep_field(ep, 4, 0) or 0
                    ep_title = _ep_field(ep, 2, "")
                    items += (f'<li><b>E{esc(_ep_field(ep, 1, ""))}</b>'
                              + ((" · " + esc(ep_title)) if ep_title else "")
                              + (f'<i>★ {(rating/10):.1f}</i>' if rating else "")
                              + '</li>')
                blocks.append(f'<h2>Season {s}</h2><ul class="eps">{items}</ul>')

            best_rating = _ep_field(best, 4, 0) or 0
            best_html = ''
            if best_rating:
                best_html = (f'<h2>Best rated</h2><p>Season {esc(_ep_field(best, 0, ""))} episode '
                             f'{esc(_ep_field(best, 1, ""))}')
                if _ep_field(best, 2, ""):
                    best_html += ' — ' + esc(_ep_field(best, 2, ""))
                best_html += ', ★ ' + ('%.1f' % (best_rating / 10)) + '</p>'
            s_word = 's' if len(seasons) != 1 else ''
            q_title = urllib.parse.quote(str(r["t"]))
            body = (f'<h1>{esc(r["t"])} — episodes</h1>\n'
                    f'<p class="meta">{esc(str(r["y"])) if r["y"] else ""} · {total} episodes across '
                    f'{len(seasons)} season{s_word}</p>\n'
                    + best_html
                    + ''.join(blocks)
                    + f'\n<a class="cta" href="{APP}/?q={q_title}">Open on FilmiSet →</a>')

            ld = {"@context": "https://schema.org", "@type": "TVSeries", "name": r["t"],
                  "url": canonical, "numberOfEpisodes": total, "numberOfSeasons": len(seasons)}
            if r["y"]:
                ld["datePublished"] = str(r["y"])

            with open(os.path.join(out, "s", f"{slug}.html"), "w", encoding="utf-8") as f:
                f.write(page(f"{r['t']} episode list — all seasons and ratings | FilmiSet",
                             f"Every episode of {r['t']}: {total} episodes across {len(seasons)} seasons, with ratings.",
                             canonical, body, ld))
            urls.append((canonical, today))
            ep_done += 1
            if ep_done % 500 == 0:
                print(f"    {ep_done:,} series pages ({time.time()-t0:.0f}s)", flush=True)
    print(f"  series: {ep_done:,} episode-list pages ({time.time()-t0:.0f}s)")

    # ---- hub + sitemap + stylesheet + robots
    with open(os.path.join(out, "style.css"), "w", encoding="utf-8") as f:
        f.write(STYLE)
    with open(os.path.join(out, "robots.txt"), "w", encoding="utf-8") as f:
        f.write(f"User-agent: *\nAllow: /\nSitemap: {base}/sitemap.xml\n")

    hub = "".join(f'<a href="/t/{slugify(r["t"])}-{r["id"]}"><b>{esc(r["t"])}</b>'
                  f'<i>{esc(str(r["y"]) if r["y"] else "")}</i></a>' for r in chosen[:120])
    with open(os.path.join(out, "index.html"), "w", encoding="utf-8") as f:
        f.write(page("FilmiSet — films and series, with ratings and where to watch",
                     "A free catalogue of Indian and world cinema: ratings, cast and where to watch.",
                     base + "/",
                     f'<h1>FilmiSet</h1><p class="meta">{len(chosen):,} titles · {len(people_rows):,} people</p>'
                     f'<p><a class="cta" href="{APP}/">Open the full catalogue →</a></p>'
                     f'<h2>Popular</h2><div class="grid">{hub}</div>'))

    with open(os.path.join(out, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        f.write(f"<url><loc>{esc(base)}/</loc><lastmod>{today}</lastmod></url>\n")
        for u, d in urls:
            f.write(f"<url><loc>{esc(u)}</loc><lastmod>{d}</lastmod></url>\n")
        f.write("</urlset>\n")

    print(f"  files: {len(urls)+4:,} (cap {MAX_FILES:,})")
    print(f"\n  wrote {len(urls):,} pages + index + sitemap + style.css + robots.txt into {out}/ ({time.time()-t0:.0f}s)")


if __name__ == "__main__":
    main()
