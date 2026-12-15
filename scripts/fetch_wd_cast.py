#!/usr/bin/env python3
"""fetch_wd_cast.py — cast, director and awards for Indian films, from Wikidata.

The catalogue has a title, a year and a rating for most of 832,000 rows, and almost nothing else. Cast is
the gap that matters most: without it "same people" cannot work, the actor pages are thin, and a regional
film is a name on a card.

Wikidata has the cast for a large share of Indian films, keyed by the IMDb id it stores in P345. One
query per language, paged, and the result is a file the site reads. No API key, no quota, no cost.

Wikidata rate-limits hard during an outage — one request a minute, sometimes — so this waits and retries
rather than hammering. A run that gets throttled keeps what it already had.

    python3 fetch_wd_cast.py --out data/wd_cast.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.parse, urllib.request

SPARQL = "https://query.wikidata.org/sparql"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; catalogue build) python-urllib"

# the languages this catalogue actually carries
LANGS = {
    "Q5137": "Gujarati", "Q1568": "Hindi", "Q5885": "Tamil",
    "Q8097": "Telugu", "Q36236": "Malayalam", "Q1571": "Marathi",
    "Q33673": "Kannada", "Q9610": "Bengali", "Q1096128": "Punjabi",
}

QUERY = """
SELECT ?imdb ?filmLabel ?langLabel ?year ?dirLabel ?castLabel ?awardLabel WHERE {
  ?film wdt:P31 wd:Q11424; wdt:P345 ?imdb; wdt:P577 ?pubDate.
  BIND(YEAR(?pubDate) AS ?year)
  FILTER(?year = %d)
  ?film wdt:P364 ?lang.
  VALUES ?lang { %s }
  OPTIONAL { ?film wdt:P57 ?dir. ?dir rdfs:label ?dirLabel. FILTER(LANG(?dirLabel)="en") }
  OPTIONAL { ?film wdt:P161 ?cast. ?cast rdfs:label ?castLabel. FILTER(LANG(?castLabel)="en") }
  OPTIONAL { ?film wdt:P166 ?award. ?award rdfs:label ?awardLabel. FILTER(LANG(?awardLabel)="en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,hi". }
}
LIMIT 6000
"""


def run(query, timeout=150):
    url = SPARQL + "?" + urllib.parse.urlencode({"query": query, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA,
                                               "Accept": "application/sparql-results+json"})
    for a in range(5):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "ignore"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504):
                wait = 30 * (a + 1)
                print(f"    HTTP {e.code} — waiting {wait}s")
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
    ap.add_argument("--out", default="data/wd_cast.json.gz")
    ap.add_argument("--from-year", type=int, default=1950)
    ap.add_argument("--to-year", type=int, default=2026)
    a = ap.parse_args()

    items = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                items = (json.load(f) or {}).get("items") or {}
        except Exception:
            items = {}
    print(f"existing: {len(items):,}")

    values = " ".join(f"wd:{q}" for q in LANGS)
    added = 0

    # Year buckets, not OFFSET. A deep OFFSET makes this query time out or come back empty, which is

    # why the file was 84 bytes for a week while the job reported success.

    values = " ".join(f"wd:{q}" for q in LANGS)

    years = list(range(a.to_year, a.from_year - 1, -1))

    for idx, year in enumerate(years):

        print(f"  {year} ({idx + 1}/{len(years)})")

        d = run(QUERY % (year, values))

        if not d:

            continue

        rows = (d.get("results") or {}).get("bindings") or []

        if not rows:

            continue

        for b in rows:

            imdb = (b.get("imdb", {}).get("value") or "").strip()

            if not imdb.startswith("tt"):

                continue

            rec = items.get(imdb) or {}

            if not rec.get("t"):

                nm = (b.get("filmLabel", {}).get("value") or "").strip()

                if nm: rec["t"] = nm

            if not rec.get("l"):

                lg = (b.get("langLabel", {}).get("value") or "").strip()

                if lg: rec["l"] = lg

            if not rec.get("y"):

                try:

                    yv = int(b.get("year", {}).get("value") or 0)

                    if yv: rec["y"] = yv

                except Exception:

                    pass

            for field, key, cap in (("castLabel", "c", 10), ("dirLabel", "d", 2), ("awardLabel", "a", 4)):

                v = (b.get(field, {}).get("value") or "").strip()

                if not v: continue

                arr = rec.get(key) or []

                if v not in arr and len(arr) < cap:

                    arr.append(v); rec[key] = arr

            if rec and imdb not in items:

                added += 1

            items[imdb] = rec

        print(f"    {len(rows)} rows, {len(items):,} titles")

        time.sleep(6)


    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": items}, f, ensure_ascii=False, separators=(",", ":"))

    withcast = sum(1 for v in items.values() if v.get("c"))
    withaward = sum(1 for v in items.values() if v.get("a"))
    print(f"\ntotal: {len(items):,}  added: {added:,}  with cast: {withcast:,}  with awards: {withaward:,}")


if __name__ == "__main__":
    main()
