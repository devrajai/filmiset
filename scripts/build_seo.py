#!/usr/bin/env python3
"""build_seo.py — real HTML pages for the titles and people people actually search for.

A single-page app earns almost nothing from search: there is one URL, and a crawler that runs
JavaScript sees the same page for every query. These are static pages with their own title, their own
description, their own JSON-LD and their own canonical URL, so "Drishyam 2 cast" has somewhere to land.

Cloudflare Pages caps a deployment at 20,000 files, so the page count is a budget: 15,000 titles,
3,000 people, a shared stylesheet, a hub index and a sitemap.

    python3 build_seo.py --titles 15000 --people 3000 --out seo
"""
import argparse, gzip, html, json, os, re, sys, time, unicodedata, urllib.request
from collections import defaultdict

DATA = "https://filmiset-data.pages.dev"
ACT = "https://filmiset-act.pages.dev"
EN = "https://filmiset-en.pages.dev"
OV = "https://filmiset-ov.pages.dev"
EP_BASE = "https://filmiset-ep.pages.dev"
APP = "https://filmiset.vercel.app"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; seo build) python-urllib"
BUCKETS = ["ab", "cd", "ef", "gh", "ij", "kl", "mn", "op", "qr", "st", "uv", "wx", "yz", "num"]


def fetch(url, timeout=90):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if a == 2:
                return None
            time.sleep(2 * (a + 1))
    return None


def gz(url):
    raw = fetch(url)
    if not raw:
        return None
    try:
        return json.loads(gzip.decompress(raw).decode("utf-8"))
    except Exception:
        return None


def bucket_of(imdb):
    n = str(imdb).replace("tt", "").lstrip("0") or "0"
    return f"{int(n) % 100:02d}"


def slugify(s, maxlen=60):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return (s[:maxlen] or "title")


def e(s):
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
<title>{e(title)}</title>
<meta name="description" content="{e(desc[:300])}">
<link rel="canonical" href="{e(canonical)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc[:200])}">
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--titles", type=int, default=12000)
    ap.add_argument("--people", type=int, default=2000)
    ap.add_argument("--series", type=int, default=5000)
    ap.add_argument("--out", default="seo")
    a = ap.parse_args()

    out = a.out
    for d in ("t", "p", "s"):
        os.makedirs(os.path.join(out, d), exist_ok=True)

    # ---- catalogue rows, most-voted first
    rows = []
    for b in BUCKETS:
        d = gz(f"{DATA}/ix_{b}.json.gz")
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
                "v": votes[i] if i < len(votes) else 0,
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
    chosen = rows[:a.titles]
    print(f"  titles: {len(chosen):,} of {len(rows):,}")

    # ---- enrichment and overviews, one fetch per bucket that we need
    need = {bucket_of("tt" + r["id"].zfill(7)) for r in chosen}
    en, ov = {}, {}
    for b in sorted(need):
        d = gz(f"{EN}/en_{b}.json.gz")
        if d:
            en.update(d)
        d = gz(f"{OV}/o_{b}.json.gz")
        if d:
            ov.update(d)
    print(f"  enrichment: {len(en):,} records, overviews: {len(ov):,}")

    # ---- cast, by title
    cast = defaultdict(list)
    # the set of ids was rebuilt inside the loop, once per row of every bucket — a few hundred thousand
    # times over. That is what made this job run past two hours and get cancelled.
    cast_ids = {r["id"] for r in chosen[:20000]}
    for i in range(100):
        d = gz(f"{ACT}/cast/cast_{i:02d}.json.gz")
        if not d:
            continue
        for tid, people in d.items():
            if tid in cast_ids:
                cast[tid] = [p[1] if isinstance(p, list) and len(p) > 1 else str(p) for p in people][:12]
    print(f"  cast: {len(cast):,} titles")

    urls = []
    for n, r in enumerate(chosen, 1):
        k = str(r["id"]).lstrip("0") or "0"
        enr = en.get(k, {})
        poster = enr.get("p") or ""
        syn = enr.get("o") or ov.get(k) or ""
        slug = f"{slugify(r['t'])}-{r['id']}"
        path = f"/t/{slug}.html"
        canonical = "https://filmiset-seo.pages.dev" + path

        title_txt = f"{r['t']} ({r['y']})" if r["y"] else r["t"]
        desc = syn[:200] if syn else (
            f"{r['t']}" + (f" ({r['y']})" if r["y"] else "")
            + (f" — rated {r['r']:.1f} by {r['v']:,} people." if r["r"] else ".")
            + " Where to watch, cast and details on FilmiSet.")

        people = cast.get(r["id"], [])
        body = f"""<h1>{e(title_txt)}</h1>
<p class="meta">{e(('★ %.1f' % r['r']) if r['r'] else '')}{e((' · %s votes' % f"{r['v']:,}") if r['v'] else '')}{(' · ' + e(str(r['y']))) if r['y'] else ''}</p>
{('<img class="poster" src="' + e(poster) + '" alt="' + e(r['t']) + ' poster" loading="lazy">') if poster else ''}
{('<h2>About</h2><p>' + e(syn) + '</p>') if syn else ''}
{('<h2>Cast</h2><ul class="cast">' + ''.join('<li>' + e(p) + '</li>' for p in people) + '</ul>') if people else ''}
<a class="cta" href="{APP}/?q={urllib.parse.quote(r['t'])}">Open on FilmiSet →</a>
<p class="meta">Where to watch, episodes and recommendations are in the app.</p>"""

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
            ld["description"] = syn[:400]
        if r["r"]:
            ld["aggregateRating"] = {"@type": "AggregateRating", "ratingValue": round(r["r"], 1),
                                     "ratingCount": max(1, r["v"]), "bestRating": 10, "worstRating": 1}
        if people:
            ld["actor"] = [{"@type": "Person", "name": p} for p in people[:8]]

        with open(os.path.join(out, "t", f"{slug}.html"), "w", encoding="utf-8") as f:
            f.write(page(title_txt + " — cast, rating and where to watch | FilmiSet", desc, canonical, body, ld))
        urls.append((canonical, time.strftime("%Y-%m-%d")))
        if n % 2000 == 0:
            print(f"    {n:,} pages")

    # ---- people
    people_rows = []
    for i in range(100):
        d = gz(f"{ACT}/act/act_{i:02d}.json.gz")
        if not d:
            continue
        for pid, rec in d.items():
            if not isinstance(rec, list) or len(rec) < 3:
                continue
            films = [f for f in (rec[2] or []) if isinstance(f, list)]
            people_rows.append((sum((f[4] if len(f) > 4 else 0) for f in films), str(pid),
                                rec[0] if rec else "", rec[1] if len(rec) > 1 else 0, films))
    people_rows.sort(key=lambda x: -x[0])
    print(f"  people: {len(people_rows):,}")

    for n, (votes, pid, name, born, films) in enumerate(people_rows[:a.people], 1):
        slug = f"{slugify(name)}-{pid}"
        path = f"/p/{slug}.html"
        canonical = "https://filmiset-seo.pages.dev" + path
        top = sorted(films, key=lambda f: -(f[4] if len(f) > 4 else 0))[:24]
        body = f"""<h1>{e(name)}</h1>
<p class="meta">{('Born ' + str(born) + ' · ') if born else ''}{len(films):,} titles on FilmiSet</p>
<h2>Best known for</h2>
<div class="grid">""" + "".join(
            f'<a href="{APP}/?q={urllib.parse.quote(f[1])}"><b>{e(f[1])}</b><i>{e(str(f[2]) if len(f) > 2 else "")}</i></a>'
            for f in top) + """</div>
<a class="cta" href=\"""" + f"{APP}/?q={urllib.parse.quote(name)}\">See every film on FilmiSet →</a>"

        ld = {"@context": "https://schema.org", "@type": "Person", "name": name, "url": canonical}
        if born:
            ld["birthDate"] = str(born)
        with open(os.path.join(out, "p", f"{slug}.html"), "w", encoding="utf-8") as f:
            f.write(page(f"{name} — films, ratings and years | FilmiSet",
                         f"Every film and series {name} is credited on, with ratings and years, from FilmiSet.",
                         canonical, body, ld))
        urls.append((canonical, time.strftime("%Y-%m-%d")))
        if n % 1000 == 0:
            print(f"    {n:,} people")


    # ---- series episode lists ----
    # "Panchayat episode list" and "Breaking Bad season 3 episodes" are searches a title page cannot
    # answer. One page per series, listing every season with its episodes and ratings, covers the whole
    # long tail at a cost of one file per show rather than one per episode.
    series_rows = [r for r in chosen if str(r.get("type", "")).lower().startswith("ser")]
    if not series_rows:
        # the catalogue rows carry no type, so pick the most-voted titles that have episodes at all
        series_rows = chosen[:max(0, a.series)]

    ep_done = 0
    for r in series_rows[:a.series]:
        b = bucket_of("tt" + str(r["id"]).zfill(7))
        d = gz(f"{EP_BASE}/ep/ep_{b}.json.gz")
        if not d:
            continue
        eps = d.get(str(r["id"]).lstrip("0") or "0")
        if not eps:
            continue
        by_season = {}
        for ep in eps:
            by_season.setdefault(int(ep[0] or 1), []).append(ep)
        seasons = sorted(by_season)
        if not seasons:
            continue

        slug = f"{slugify(r['t'])}-{r['id']}"
        path = f"/s/{slug}.html"
        canonical = "https://filmiset-seo.pages.dev" + path

        total = len(eps)
        best = max(eps, key=lambda e: (e[4] or 0))
        blocks = []
        for s in seasons:
            rowsel = sorted(by_season[s], key=lambda e: (e[1] or 0))
            items = "".join(
                f'<li><b>E{ep[1]}</b> {e((" · " + str(ep[2])) if len(ep) > 2 and ep[2] else "")}'
                + (f'<i>★ {(ep[4]/10):.1f}</i>' if len(ep) > 4 and ep[4] else '')
                + "</li>" for ep in rowsel)
            blocks.append(f'<h2>Season {s}</h2><ul class="eps">{items}</ul>')

        body = f"""<h1>{e(r['t'])} — episodes</h1>
<p class="meta">{e(str(r['y'])) if r['y'] else ''} · {total} episodes across {len(seasons)} season{'s' if len(seasons) != 1 else ''}</p>
{('<h2>Best rated</h2><p>Season ' + str(best[0]) + ' episode ' + str(best[1]) + ((' — ' + e(str(best[2]))) if len(best) > 2 and best[2] else '') + ', ★ ' + ('%.1f' % (best[4] / 10)) + '</p>') if best and len(best) > 4 and best[4] else ''}
{''.join(blocks)}
<a class="cta" href="{APP}/?q={urllib.parse.quote(r['t'])}">Open on FilmiSet →</a>"""

        ld = {"@context": "https://schema.org", "@type": "TVSeries", "name": r["t"],
              "url": canonical, "numberOfEpisodes": total, "numberOfSeasons": len(seasons)}
        if r["y"]:
            ld["datePublished"] = str(r["y"])

        with open(os.path.join(out, "s", f"{slug}.html"), "w", encoding="utf-8") as f:
            f.write(page(f"{r['t']} episode list — all seasons and ratings | FilmiSet",
                         f"Every episode of {r['t']}: {total} episodes across {len(seasons)} seasons, with ratings.",
                         canonical, body, ld))
        urls.append((canonical, time.strftime("%Y-%m-%d")))
        ep_done += 1
        if ep_done % 500 == 0:
            print(f"    {ep_done:,} series")
    print(f"  series: {ep_done:,} episode-list pages")

    # ---- hub + sitemap + stylesheet
    with open(os.path.join(out, "style.css"), "w", encoding="utf-8") as f:
        f.write(STYLE)

    hub = "".join(f'<a href="/t/{slugify(r["t"])}-{r["id"]}.html"><b>{e(r["t"])}</b>'
                  f'<i>{e(str(r["y"]) if r["y"] else "")}</i></a>' for r in chosen[:120])
    with open(os.path.join(out, "index.html"), "w", encoding="utf-8") as f:
        f.write(page("FilmiSet — films and series, with ratings and where to watch",
                     "A free catalogue of Indian and world cinema: ratings, cast and where to watch.",
                     "https://filmiset-seo.pages.dev/",
                     f'<h1>FilmiSet</h1><p class="meta">{len(chosen):,} titles · {a.people:,} people</p>'
                     f'<p><a class="cta" href="{APP}/">Open the full catalogue →</a></p>'
                     f'<h2>Popular</h2><div class="grid">{hub}</div>'))

    with open(os.path.join(out, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n'
                '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u, d in urls:
            f.write(f"<url><loc>{e(u)}</loc><lastmod>{d}</lastmod></url>\n")
        f.write("</urlset>\n")

    print(f"  files: {len(urls)+4:,} (cap 20,000)")
    print(f"\n  wrote {len(urls):,} pages + index + sitemap + style.css into {out}/")


if __name__ == "__main__":
    import urllib.parse
    main()
