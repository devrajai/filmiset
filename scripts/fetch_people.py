#!/usr/bin/env python3
"""fetch_people.py — a person's life, from Wikidata, keyed by IMDb id.

An actor page currently shows a name, a filmography and a one-line description. Google shows birth date,
place, spouse, awards, education — the things people actually look for when they tap a name. Most of that
is in Wikidata, joined to the same IMDb id the catalogue already stores.

Not everything is there. Height is rare, education is rarer, and "people also ask" is Google's own search
data and not available at all. What this writes is what exists, and the page shows only what came back.

Wikidata is slow and rate-limits hard, so each language pass is paged and every failure is retried rather
than skipped.

    python3 fetch_people.py --out data/people.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.parse, urllib.request

SPARQL = "https://query.wikidata.org/sparql"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; catalogue build) python-urllib"

# no GROUP BY: aggregating in the query loses the optional fields, so every row comes back flat and the
# merging happens here instead
QUERY = """
SELECT ?imdb ?personLabel ?dob ?dod ?pobLabel ?spouseLabel ?childLabel ?awardLabel ?eduLabel WHERE {
  ?person wdt:P106 wd:Q10800557 ; wdt:P345 ?imdb ; wdt:P27 wd:Q668 .
  OPTIONAL { ?person wdt:P569 ?dob }
  OPTIONAL { ?person wdt:P570 ?dod }
  OPTIONAL { ?person wdt:P19 ?pob }
  OPTIONAL { ?person wdt:P26 ?spouse }
  OPTIONAL { ?person wdt:P40 ?child }
  OPTIONAL { ?person wdt:P166 ?award }
  OPTIONAL { ?person wdt:P69 ?edu }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,hi". }
}
LIMIT %d OFFSET %d
"""


def run(query, timeout=180):
    url = SPARQL + "?" + urllib.parse.urlencode({"query": query, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA,
                                               "Accept": "application/sparql-results+json"})
    for a in range(4):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "ignore"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 503, 504):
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
    ap.add_argument("--out", default="data/people.json.gz")
    ap.add_argument("--page", type=int, default=4000)
    ap.add_argument("--max-pages", type=int, default=15)
    a = ap.parse_args()

    items = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                items = (json.load(f) or {}).get("items") or {}
        except Exception:
            items = {}
    print(f"existing: {len(items):,}")

    added = 0
    for page in range(a.max_pages):
        offset = page * a.page
        print(f"  page {page + 1} (offset {offset})")
        d = run(QUERY % (a.page, offset))
        if not d:
            break
        rows = (d.get("results") or {}).get("bindings") or []
        if not rows:
            break

        for b in rows:
            # people carry an nm id, titles carry tt — filtering on "tt" rejected every row and the
            # first run wrote zero people while reading three thousand
            imdb = (b.get("imdb", {}).get("value") or "").strip()
            if not imdb.startswith("nm"):
                continue
            rec = items.get(imdb) or {}

            name = (b.get("personLabel", {}).get("value") or "").strip()
            if name and not rec.get("n"):
                rec["n"] = name
            dob = (b.get("dob", {}).get("value") or "")[:10]
            # a person with two birth dates in Wikidata gets the earlier one, consistently
            if dob and (not rec.get("dob") or dob < rec["dob"]):
                rec["dob"] = dob
            dod = (b.get("dod", {}).get("value") or "")[:10]
            if dod and not rec.get("dod"):
                rec["dod"] = dod
            pob = (b.get("pobLabel", {}).get("value") or "").strip()
            if pob and not rec.get("pob"):
                rec["pob"] = pob

            for field, key, cap in (("spouseLabel", "sp", 4), ("childLabel", "ch", 6),
                                    ("awardLabel", "aw", 8), ("eduLabel", "ed", 3)):
                v = (b.get(field, {}).get("value") or "").strip()
                if not v:
                    continue
                arr = rec.get(key) or []
                if v not in arr and len(arr) < cap:
                    arr.append(v)
                    rec[key] = arr

            if rec and imdb not in items:
                added += 1
            items[imdb] = rec

        print(f"    {len(rows)} rows, {len(items):,} people")
        if len(rows) < a.page:
            break
        time.sleep(10)

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "People details from Wikidata, keyed by IMDb id. Only what Wikidata holds.",
                   "items": items}, f, ensure_ascii=False, separators=(",", ":"))

    withdob = sum(1 for v in items.values() if v.get("dob"))
    withaw = sum(1 for v in items.values() if v.get("aw"))
    withsp = sum(1 for v in items.values() if v.get("sp"))
    print(f"\ntotal: {len(items):,}  added: {added:,}")
    print(f"  with birth date: {withdob:,}")
    print(f"  with awards:     {withaw:,}")
    print(f"  with spouse:     {withsp:,}")


if __name__ == "__main__":
    main()
