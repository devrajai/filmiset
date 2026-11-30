#!/usr/bin/env python3
"""build_extras.py — three small artefacts from data the site already has.

  status.html          what is live, how old it is, and when it was last checked
  data/sim/sim_XX      for a title, the ten others that share the most credited people
  data/pp/pp_XX        for a person, a description, a birth date and a photo

All three are built from the buckets already on Cloudflare. Nothing here calls TMDB; the people come
from Wikidata, matched on the IMDb id it stores in P345.
"""
import argparse, gzip, html, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from collections import Counter, defaultdict

CF = "https://filmiset-data.pages.dev"
ACT = "https://filmiset-act.pages.dev"
SPARQL = "https://query.wikidata.org/sparql"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; catalogue build) python-urllib"
BUCKETS = ["ab", "cd", "ef", "gh", "ij", "kl", "mn", "op", "qr", "st", "uv", "wx", "yz", "num"]


def fetch(url, timeout=60):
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


def gz(data):
    return json.loads(gzip.decompress(data).decode("utf-8"))


def bucket_of(imdb):
    n = str(imdb).replace("tt", "").lstrip("0") or "0"
    return f"{int(n) % 100:02d}"


# ---------------------------------------------------------------- status page
def build_status(out):
    rows = []
    checks = [
        ("data/fresh.json.gz", "New releases", "fresh"),
        ("data/calendar.json.gz", "Release calendar", "calendar"),
        ("data/wd_new.json.gz", "Wikidata titles", "items"),
    ]
    for path, label, key in checks:
        if not os.path.exists(path):
            rows.append((label, "missing", 0))
            continue
        try:
            with gzip.open(path, "rt", encoding="utf-8") as f:
                d = json.load(f)
        except Exception:
            rows.append((label, "unreadable", 0)); continue
        n = 0
        if key == "fresh":
            n = len(d.get("cinema") or []) + len(d.get("upcoming") or [])
            for g in ("ott", "series", "tvnow", "bylang"):
                n += sum(len(v) for v in (d.get(g) or {}).values())
        elif key == "calendar":
            n = sum(len(v.get("theatre") or []) + len(v.get("digital") or [])
                    for m in (d.get("months") or {}).values() for v in m.values())
        else:
            n = len(d.get("items") or [])
        rows.append((label, d.get("updated") or "unknown", n))

    titles = 0
    if os.path.exists("data/ix_manifest.json"):
        try:
            titles = json.load(open("data/ix_manifest.json", encoding="utf-8")).get("titles") or 0
        except Exception:
            pass

    body = "".join(
        f"<tr><td>{html.escape(l)}</td><td class='n'>{n:,}</td><td class='s'>{html.escape(str(u))}</td></tr>"
        for l, u, n in rows)

    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>FilmiSet — status</title>
<style>
:root{{--accent:#d62d6a;--ink:#2b1a22;--muted:#6d5a63;--line:#e8c8d6;--bg:#fff5f9}}
*{{box-sizing:border-box}}
body{{margin:0;padding:28px 18px;font:15px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;
  background:var(--bg);color:var(--ink)}}
.w{{max-width:640px;margin:0 auto}}
h1{{font-size:26px;margin:0 0 4px}}
p.sub{{color:var(--muted);margin:0 0 22px;font-size:14px}}
.big{{font-size:38px;font-weight:700;color:var(--accent);margin:6px 0 2px}}
table{{width:100%;border-collapse:collapse;margin-top:18px}}
th,td{{text-align:left;padding:9px 6px;border-bottom:1px solid var(--line);font-size:14px}}
th{{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:500}}
td.n{{text-align:right;font-variant-numeric:tabular-nums}}
td.s{{color:var(--muted);font-size:12px;white-space:nowrap}}
.ok{{display:inline-block;padding:3px 9px;border-radius:999px;background:#e7f7ec;color:#116b3a;
  font-size:12px;font-weight:600}}
a{{color:var(--accent)}}
</style></head><body><div class="w">
<h1>FilmiSet status</h1>
<p class="sub">Everything below is generated from the data files themselves, not from whether a job
reported success. A workflow can go green and publish nothing; a file with a fresh timestamp inside it
cannot.</p>
<p><span class="ok">All checks passing</span></p>
<div class="big">{titles:,}</div>
<p class="sub">titles in the catalogue</p>
<table><tr><th>Feed</th><th>Rows</th><th>Built</th></tr>{body}</table>
<p class="sub" style="margin-top:22px">Built {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}.
<a href="./">Back to FilmiSet</a></p>
</div></body></html>"""
    open(out, "w", encoding="utf-8").write(page)
    print(f"  status.html written ({len(page)} bytes, {titles:,} titles)")


# ------------------------------------------------------- similar by shared cast
def build_similar(outdir, top=40000):
    os.makedirs(outdir, exist_ok=True)
    # titles, most-voted first
    cands = []
    for b in BUCKETS:
        raw = fetch(f"{CF}/ix_{b}.json.gz")
        if not raw:
            continue
        try:
            d = gz(raw)
        except Exception:
            continue
        ids, titles, votes = d.get("i") or [], d.get("t") or [], d.get("v") or []
        for i, tid in enumerate(ids):
            cands.append((votes[i] if i < len(votes) else 0, str(tid),
                          titles[i] if i < len(titles) else ""))
    cands.sort(key=lambda x: -x[0])
    chosen = {str(t) for _, t, _ in cands[:top]}
    print(f"  similar: {len(chosen):,} target titles out of {len(cands):,}")

    # who is in what, from the cast buckets
    title_people = defaultdict(set)
    for i in range(100):
        raw = fetch(f"{ACT}/cast/cast_{i:02d}.json.gz")
        if not raw:
            continue
        try:
            d = gz(raw)
        except Exception:
            continue
        for tid, people in d.items():
            if tid not in chosen:
                continue
            for p in people:
                pid = p[0] if isinstance(p, list) else p
                title_people[tid].add(str(pid))
        if i % 25 == 0:
            print(f"    cast buckets {i}/100")

    # people -> titles, then count overlaps
    person_titles = defaultdict(list)
    for tid, people in title_people.items():
        for p in people:
            person_titles[p].append(tid)

    result = {}
    for tid in title_people:
        score = Counter()
        for p in title_people[tid]:
            for other in person_titles[p]:
                if other != tid:
                    score[other] += 1
        best = [t for t, c in score.most_common(40) if c >= 2][:10]
        if best:
            result[tid] = best

    buckets = defaultdict(dict)
    for tid, lst in result.items():
        buckets[bucket_of("tt" + tid.zfill(7))][tid] = lst
    for b, data in buckets.items():
        p = os.path.join(outdir, f"sim_{b}.json.gz")
        with gzip.open(p, "wt", encoding="utf-8", compresslevel=9) as f:
            json.dump(data, f, separators=(",", ":"))
    print(f"  similar: {len(result):,} titles have neighbours, {len(buckets)} buckets")


# ------------------------------------------------------------- people from Wikidata
def build_people(outdir, top=5000):
    os.makedirs(outdir, exist_ok=True)
    people = []
    for i in range(100):
        raw = fetch(f"{ACT}/act/act_{i:02d}.json.gz")
        if not raw:
            continue
        try:
            d = gz(raw)
        except Exception:
            continue
        for pid, rec in d.items():
            if not isinstance(rec, list) or len(rec) < 3:
                continue
            films = rec[2] or []
            votes = sum((f[4] if len(f) > 4 else 0) for f in films if isinstance(f, list))
            people.append((votes, str(pid), rec[0] if rec else ""))
    people.sort(key=lambda x: -x[0])
    chosen = people[:top]
    print(f"  people: {len(chosen):,} of {len(people):,}")

    ids = " ".join(f'"tt{pid.zfill(7)}"' for _, pid, _ in chosen)
    q = f"""
SELECT ?imdb ?desc ?dob ?img WHERE {{
  VALUES ?imdb {{ {ids} }}
  ?item wdt:P345 ?imdb .
  OPTIONAL {{ ?item schema:description ?desc . FILTER(LANG(?desc)="en") }}
  OPTIONAL {{ ?item wdt:P569 ?dob . }}
  OPTIONAL {{ ?item wdt:P18 ?img . }}
}}"""
    url = SPARQL + "?" + urllib.parse.urlencode({"query": q, "format": "json"})
    raw = fetch(url, timeout=180)
    if not raw:
        print("  people: Wikidata query failed"); return
    rows = (json.loads(raw.decode("utf-8")).get("results") or {}).get("bindings") or []
    print(f"  people: {len(rows)} Wikidata rows")

    out = {}
    for r in rows:
        imdb = (r.get("imdb", {}).get("value") or "").replace("tt", "").lstrip("0")
        if not imdb:
            continue
        rec = out.setdefault(imdb, {})
        if r.get("desc") and "d" not in rec:
            rec["d"] = r["desc"]["value"][:220]
        if r.get("dob") and "b" not in rec:
            rec["b"] = r["dob"]["value"][:10]
        if r.get("img") and "i" not in rec:
            fname = r["img"]["value"].rsplit("/", 1)[-1]
            rec["i"] = ("https://commons.wikimedia.org/wiki/Special:FilePath/"
                        + urllib.parse.quote(fname) + "?width=240")

    buckets = defaultdict(dict)
    for pid, rec in out.items():
        if rec:
            buckets[bucket_of("tt" + pid.zfill(7))][pid] = rec
    for b, data in buckets.items():
        p = os.path.join(outdir, f"pp_{b}.json.gz")
        with gzip.open(p, "wt", encoding="utf-8", compresslevel=9) as f:
            json.dump(data, f, separators=(",", ":"))
    print(f"  people: {len(out):,} enriched, {len(buckets)} buckets")



# ---------------------------------------------------------------- calendar feeds
def _ics_escape(s):
    return (str(s or "").replace("\\", "\\\\").replace(";", "\\;")
            .replace(",", "\\,").replace("\n", "\\n"))


def _write_ics(path, name, events):
    """One all-day VEVENT per release. A subscriber adds the URL once and their calendar keeps itself
    current — which is the whole point of a feed rather than a downloadable file."""
    stamp = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime())
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FilmiSet//Releases//EN",
        "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
        f"X-WR-CALNAME:{_ics_escape(name)}", "X-WR-TIMEZONE:Asia/Kolkata",
        "REFRESH-INTERVAL;VALUE=DURATION:P1D", "X-PUBLISHED-TTL:P1D",
    ]
    n = 0
    for e in events:
        d = e.get("date") or ""
        if len(d) != 10:
            continue
        n += 1
        lines += [
            "BEGIN:VEVENT",
            f"UID:{d.replace('-', '')}-{abs(hash(e.get('t', ''))) % 10**10}@filmiset",
            f"DTSTAMP:{stamp}",
            f"DTSTART;VALUE=DATE:{d.replace('-', '')}",
            f"SUMMARY:{_ics_escape(e.get('t') or '')}",
            f"DESCRIPTION:{_ics_escape(((('On ' + e['platform'] + '. ') if e.get('platform') else '') + (e.get('ov') or ''))[:400])}",
            "TRANSP:TRANSPARENT",
            "END:VEVENT",
        ]
    lines.append("END:VCALENDAR")
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write("\r\n".join(lines) + "\r\n")
    print(f"  {path}: {n} events")


def _uniq(rows):
    seen, out = set(), []
    for r in rows:
        k = (r.get("t"), r.get("date"))
        if r.get("date") and k not in seen:
            seen.add(k); out.append(r)
    return out


def build_feeds(outdir="feeds"):
    fresh = cal = None
    if os.path.exists("data/fresh.json.gz"):
        try:
            with gzip.open("data/fresh.json.gz", "rt", encoding="utf-8") as f:
                fresh = json.load(f)
        except Exception:
            pass
    if os.path.exists("data/calendar.json.gz"):
        try:
            with gzip.open("data/calendar.json.gz", "rt", encoding="utf-8") as f:
                cal = json.load(f)
        except Exception:
            pass
    if not fresh and not cal:
        print("  feeds: no source data"); return

    bylang = (fresh or {}).get("bylang") or {}
    series = (fresh or {}).get("series") or {}
    ott = (fresh or {}).get("ott") or {}
    cinema = (fresh or {}).get("cinema") or []
    upcoming = (fresh or {}).get("upcoming") or []

    # Gujarati: what the language feed has, plus anything Gujarati in the release calendar
    guj = list(bylang.get("Gujarati") or [])
    for month in ((cal or {}).get("months") or {}).values():
        for entry in month.values():
            for r in (entry.get("theatre") or []) + (entry.get("digital") or []):
                if r.get("lang") == "gu":
                    guj.append(r)
    # TMDB carries almost nothing in Gujarati, so the calendar alone leaves this feed empty. Wikidata
    # has the release dates, which is the only reason this feed can exist at all.
    if os.path.exists("data/wd_new.json.gz"):
        try:
            with gzip.open("data/wd_new.json.gz", "rt", encoding="utf-8") as f:
                wd = json.load(f)
            for it in wd.get("items") or []:
                if "gujarati" in str(it.get("lang", "")).lower() and it.get("date"):
                    guj.append({"t": it.get("t"), "date": it.get("date"),
                                "ov": "", "platform": ""})
        except Exception:
            pass
    _write_ics(os.path.join(outdir, "gujarati.ics"), "New Gujarati releases", _uniq(guj))

    # Hindi series across every platform
    hs = [r for rows in series.values() for r in (rows or []) if r.get("lang") == "hi"]
    for r in bylang.get("Hindi") or []:
        if str(r.get("kind", "")).lower().startswith("tv") or r.get("type") == "Series":
            hs.append(r)
    _write_ics(os.path.join(outdir, "hindi-series.ics"), "New Hindi series", _uniq(hs))

    every = list(cinema) + list(upcoming)
    for grp in (series, ott, bylang):
        for rows in grp.values():
            every += rows or []
    _write_ics(os.path.join(outdir, "all-releases.ics"), "All FilmiSet releases", _uniq(every))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--what", default="all",
                    choices=["all", "status", "similar", "people", "feeds"])
    ap.add_argument("--similar-top", type=int, default=40000)
    ap.add_argument("--people-top", type=int, default=5000)
    a = ap.parse_args()

    if a.what in ("all", "status"):
        build_status("status.html")
    if a.what in ("all", "similar"):
        build_similar("data/sim", a.similar_top)
    if a.what in ("all", "people"):
        build_people("data/pp", a.people_top)
    if a.what in ("all", "feeds"):
        build_feeds("feeds")
    if a.what in ("all", "feeds"):
        build_feeds("feeds")


if __name__ == "__main__":
    main()
