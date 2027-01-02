#!/usr/bin/env python3
"""fetch_songs.py — Hindi film songs, keyed for search.

Indian cinema is as much its music as its films, and the catalogue has nothing: ask for "wo gaana jisme
Kishore da gaate hain" and there is no data to answer with. Wikidata holds songs with their film, singers,
composer and lyricist, joined by the same identifiers the rest of the catalogue uses.

Paged by year rather than offset, for the same reason the cast fetch is: a deep offset makes Wikidata time
out.

    python3 fetch_songs.py --out data/songs.json.gz
"""
import argparse, gzip, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

SPARQL = "https://query.wikidata.org/sparql"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app) python-urllib"

# a song is a song; the film it belongs to is optional because compilations and singles exist
QUERY = """
SELECT ?songLabel ?filmLabel ?year ?singerLabel ?composerLabel ?lyricistLabel WHERE {
  ?song wdt:P31 wd:Q7366 ; wdt:P361 ?film .
  { ?film wdt:P495 wd:Q668 }                                   # an Indian film
  UNION
  { ?film wdt:P364 ?lang . VALUES ?lang { wd:Q1568 wd:Q5137 wd:Q36236 wd:Q36252 wd:Q36254 wd:Q36273 wd:Q36279 } }
  OPTIONAL { ?film wdt:P577 ?pub . BIND(YEAR(?pub) AS ?year) }
  FILTER(BOUND(?year) && ?year >= %d && ?year <= %d)
  OPTIONAL { ?song wdt:P175 ?singer . ?singer rdfs:label ?singerLabel . FILTER(LANG(?singerLabel)="en") }
  OPTIONAL { ?song wdt:P86 ?composer . ?composer rdfs:label ?composerLabel . FILTER(LANG(?composerLabel)="en") }
  OPTIONAL { ?song wdt:P676 ?lyricist . ?lyricist rdfs:label ?lyricistLabel . FILTER(LANG(?lyricistLabel)="en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,hi". }
}
LIMIT 6000
"""


def run(q, timeout=180):
    url = SPARQL + "?" + urllib.parse.urlencode({"query": q, "format": "json"})
    req = urllib.request.Request(url, headers={"User-Agent": UA,
                                               "Accept": "application/sparql-results+json"})
    for a in range(5):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "ignore"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(20 * (a + 1)); continue
            print(f"    HTTP {e.code}"); return None
        except Exception as e:
            print(f"    failed: {str(e)[:80]}")
            if a == 4: return None
            time.sleep(10)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/songs.json.gz")
    ap.add_argument("--from-year", type=int, default=1950)
    ap.add_argument("--to-year", type=int, default=2026)
    ap.add_argument("--span", type=int, default=1)
    a = ap.parse_args()

    items = []
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                items = (json.load(f) or {}).get("items") or []
        except Exception:
            items = []
    # a previous run may have written a dict rather than a list; either way this needs a list
    if isinstance(items, dict):
        items = list(items.values())
    orig_count = len(items)
    by_key = {str(x.get("song", "")).lower().strip(): x for x in items if isinstance(x, dict) and x.get("song")}
    print(f"existing: {len(items):,}")

    year = a.from_year
    while year <= a.to_year:
        hi = min(year + a.span - 1, a.to_year)
        print(f"  {year}-{hi}")
        d = run(QUERY % (year, hi))
        if d:
            rows = (d.get("results") or {}).get("bindings") or []
            for b in rows:
                song = (b.get("songLabel", {}).get("value") or "").strip()
                if not song or re.fullmatch(r"Q\d+", song):
                    continue
                k = song.lower()
                rec = by_key.get(k)
                if not rec:
                    rec = {"song": song}
                    items.append(rec)
                    by_key[k] = rec
                film = (b.get("filmLabel", {}).get("value") or "").strip()
                if film and not rec.get("film") and not re.fullmatch(r"Q\d+", film):
                    rec["film"] = film
                try:
                    yv = int(b.get("year", {}).get("value") or 0)
                    if yv and not rec.get("year"): rec["year"] = yv
                except Exception:
                    pass
                for field, key in (("singerLabel", "singers"), ("composerLabel", "music"),
                                   ("lyricistLabel", "lyricist")):
                    v = (b.get(field, {}).get("value") or "").strip()
                    if not v or re.fullmatch(r"Q\d+", v): continue
                    if key in ("singers",):
                        arr = rec.get(key) or []
                        if v not in arr and len(arr) < 4: arr.append(v); rec[key] = arr
                    elif not rec.get(key):
                        rec[key] = v
            print(f"    {len(rows)} rows, {len(items):,} songs")
        year = hi + 1
        time.sleep(4)

    # a song with no film is not searchable in any useful way
    items = [x for x in items if x.get("film")]
    if orig_count > 0 and len(items) < orig_count:
        print(f"keeping existing {orig_count} songs (fetched only {len(items)})")
        return
    items.sort(key=lambda x: (x.get("song") or "").lower())

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "Film songs from Wikidata: film, year, singers, composer, lyricist.",
                   "items": items}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\ntotal songs: {len(items):,}")
    print(f"with film:   {sum(1 for x in items if x.get('film')):,}")
    print(f"with singer: {sum(1 for x in items if x.get('singers')):,}")
    print(f"gz: {os.path.getsize(a.out):,} bytes")


if __name__ == "__main__":
    main()
