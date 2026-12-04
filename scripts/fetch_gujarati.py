#!/usr/bin/env python3
"""fetch_gujarati.py — Gujarati titles, from the one source that actually has them.

TMDB carries almost nothing in Gujarati: the language never appeared in a fresh build of eleven others,
so "New Gujarati" was empty while the films were plainly releasing. Wikidata has them, keyed by country
of origin plus a Gujarati original-language statement, so that is the source used here.

The query is paged and gentle — Wikidata rate-limits hard during an outage, and a job that hammers it
gets nothing at all.

    python3 fetch_gujarati.py --out data/gujarati.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.parse, urllib.request

SPARQL = "https://query.wikidata.org/sparql"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; catalogue build) python-urllib"

QUERY = """
SELECT ?film ?filmLabel ?date ?imdb ?directorLabel WHERE {
  ?film wdt:P31/wdt:P279* wd:Q11424 .
  ?film wdt:P495 wd:Q668 .
  ?film wdt:P364 ?lang .
  ?lang rdfs:label "Gujarati"@en .
  OPTIONAL { ?film wdt:P577 ?date }
  OPTIONAL { ?film wdt:P345 ?imdb }
  OPTIONAL { ?film wdt:P57 ?director }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,gu,hi". }
}
ORDER BY DESC(?date)
LIMIT {limit} OFFSET {offset}
"""


def run(query, timeout=120):
    url = SPARQL + "?" + urllib.parse.urlencode({"query": query, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/sparql-results+json"})
    for a in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "ignore"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 504):
                wait = 30 * (a + 1)
                print(f"    HTTP {e.code}, waiting {wait}s")
                time.sleep(wait)
                continue
            print(f"    HTTP {e.code}")
            return None
        except Exception as e:
            print(f"    failed: {str(e)[:90]}")
            if a == 3:
                return None
            time.sleep(10)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/gujarati.json.gz")
    ap.add_argument("--limit", type=int, default=300)
    a = ap.parse_args()

    # keep what we already had, so a failed run never shrinks the file
    have = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                have = (json.load(f) or {}).get("items") or {}
        except Exception:
            have = {}
    print(f"existing: {len(have):,}")

    seen, added, offset = set(), 0, 0
    while offset < 3000:
        d = run(QUERY.replace("{limit}", str(a.limit)).replace("{offset}", str(offset)))
        if not d:
            break
        rows = (d.get("results") or {}).get("bindings") or []
        if not rows:
            break
        for b in rows:
            title = (b.get("filmLabel", {}).get("value") or "").strip()
            if not title or title.startswith("Q"):
                continue
            qid = (b.get("film", {}).get("value") or "").rsplit("/", 1)[-1]
            if qid in seen:
                continue
            seen.add(qid)
            date = (b.get("date", {}).get("value") or "")[:10]
            imdb = (b.get("imdb", {}).get("value") or "").strip()
            director = (b.get("directorLabel", {}).get("value") or "").strip()
            key = imdb or qid
            rec = {"t": title, "y": int(date[:4]) if date[:4].isdigit() else 0,
                   "date": date, "lang": "Gujarati", "src": "wikidata-gu"}
            if imdb:
                rec["id"] = imdb
            if director and not director.startswith("Q"):
                rec["dir"] = director
            if key not in have:
                added += 1
            have[key] = rec
        print(f"  offset {offset}: {len(rows)} rows, {len(seen)} unique so far")
        if len(rows) < a.limit:
            break
        offset += a.limit
        time.sleep(8)          # Wikidata is strict; do not hammer it

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": have}, f, ensure_ascii=False, separators=(",", ":"))

    dated = sum(1 for v in have.values() if v.get("date"))
    print(f"\ntotal: {len(have):,}  added this run: {added:,}  with a date: {dated:,}")
    recent = sorted([v for v in have.values() if v.get("date")], key=lambda x: x["date"], reverse=True)[:8]
    for r in recent:
        print(f"  {r['date']}  {r['t'][:50]}")


if __name__ == "__main__":
    main()
