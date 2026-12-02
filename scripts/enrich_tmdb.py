#!/usr/bin/env python3
"""enrich_tmdb.py — posters, synopses and trailers by exact IMDb id.

The old poster job matched on title and year, which is why coverage stalled around 75,000 of 832,000:
a fuzzy match is only as good as the title string, and for Indian regional titles the string is often
different in TMDB than in IMDb. TMDB has a better door — /find/{imdb_id} — which maps an IMDb id to a
TMDB record exactly, with no guessing.

Each title costs two calls: /find to get the TMDB id, then the detail call for poster, overview and
videos. The detail call is where the trailer key comes from, so this fills three gaps at once.

A cursor lives in the repository so the backfill resumes where it stopped. One run handles a fixed
number of titles, most-voted first, which is the order that matters: nobody notices a missing poster
for a 1962 film with four votes.

    python3 enrich_tmdb.py --batch 4000 --out-dir data/en
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.parse, urllib.request

API = "https://api.themoviedb.org/3"
IMG = "https://image.tmdb.org/t/p/w300"
CURSOR = "data/enrich_cursor.json"


def get(path, key, **params):
    q = urllib.parse.urlencode(dict(params, api_key=key))
    for attempt in range(3):
        try:
            with urllib.request.urlopen(f"{API}{path}?{q}", timeout=20) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None                      # TMDB does not have it; not an error
            if e.code == 429:
                time.sleep(2 + attempt * 2)
                continue
            return None
        except Exception:
            if attempt == 2:
                return None
            time.sleep(0.6 * (attempt + 1))
    return None


def bucket_of(imdb_id):
    """Same two-digit bucketing the site uses, so a lookup is one small file."""
    n = str(imdb_id).replace("tt", "").lstrip("0") or "0"
    return f"{int(n) % 100:02d}"


def load_bucket(d, bid):
    p = os.path.join(d, f"en_{bid}.json.gz")
    if os.path.exists(p):
        try:
            with gzip.open(p, "rt", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


def save_bucket(d, bid, data):
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, f"en_{bid}.json.gz")
    with gzip.open(p, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", type=int, default=40000)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--out-dir", default="data/en")
    ap.add_argument("--titles", default="data/ix_manifest.json")
    a = ap.parse_args()

    key = os.environ.get("TMDB_API_KEY", "").strip()
    if not key:
        print("TMDB_API_KEY is not set"); sys.exit(1)

    # the candidate list comes from the search buckets, already sorted by votes
    cands = []
    for f in sorted(os.listdir("data")):
        if not (f.startswith("ix_") and f.endswith(".json.gz")):
            continue
        try:
            with gzip.open(os.path.join("data", f), "rt", encoding="utf-8") as fh:
                b = json.load(fh)
        except Exception:
            continue
        ids, titles, years = b.get("i") or [], b.get("t") or [], b.get("y") or []
        votes = b.get("v") or []
        for i, tid in enumerate(ids):
            cands.append((votes[i] if i < len(votes) else 0,
                          str(tid), titles[i] if i < len(titles) else "",
                          years[i] if i < len(years) else 0))

    cands.sort(key=lambda x: -x[0])
    print(f"catalogue rows: {len(cands):,}")

    # skip what is already enriched
    done = set()
    d = a.out_dir
    if os.path.isdir(d):
        for f in os.listdir(d):
            if f.startswith("en_") and f.endswith(".json.gz"):
                try:
                    with gzip.open(os.path.join(d, f), "rt", encoding="utf-8") as fh:
                        done.update(json.load(fh).keys())
                except Exception:
                    pass
    print(f"already enriched: {len(done):,}")

    start = 0
    if os.path.exists(CURSOR):
        try:
            start = int(json.load(open(CURSOR)).get("offset") or 0)
        except Exception:
            start = 0

    todo = [(v, t, ti, y) for v, t, ti, y in cands if t not in done]
    todo = todo[start:start + a.batch]
    print(f"this run: {len(todo):,} titles (cursor {start:,})")
    if not todo:
        print("nothing left to do"); return

    # One title at a time took four thousand a run, which is two hundred days for the catalogue.
    # Almost all of that time is waiting on a socket, so the work parallelises almost perfectly: eight
    # threads turn four thousand into a hundred thousand a day, and the whole backfill into about a
    # week. The API is the only shared resource, so the pool is deliberately modest.
    import concurrent.futures as cf

    def one(item):
        votes, tid, title, year = item
        imdb = "tt" + str(tid).zfill(7)
        f = get(f"/find/{imdb}", key, external_source="imdb_id")
        if not f:
            return None
        rec = None
        for kind in ("movie_results", "tv_results"):
            if f.get(kind):
                rec = (kind.split("_")[0], f[kind][0])
                break
        if not rec:
            return None
        kind, r = rec
        det = get(f"/{kind}/{r['id']}", key, append_to_response="videos")
        if not det:
            return None
        vids = ((det.get("videos") or {}).get("results") or [])
        trailer = ""
        for want in ("Trailer", "Teaser", "Clip"):
            for v in vids:
                if v.get("site") == "YouTube" and v.get("type") == want and v.get("key"):
                    trailer = v["key"]; break
            if trailer:
                break
        if not trailer:
            for v in vids:
                if v.get("site") == "YouTube" and v.get("key"):
                    trailer = v["key"]; break
        entry = {}
        if det.get("poster_path"):
            entry["p"] = IMG + det["poster_path"]
        ov = (det.get("overview") or "").strip()
        if ov:
            entry["o"] = ov
        if trailer:
            entry["t"] = trailer
        if det.get("runtime"):
            entry["rt"] = det["runtime"]
        if not entry:
            return None
        return (imdb, str(int(str(tid).lstrip("0") or "0")), entry)

    buckets, found, done_n = {}, 0, 0
    with cf.ThreadPoolExecutor(max_workers=a.workers) as pool:
        for res in pool.map(one, todo):
            done_n += 1
            if res:
                imdb, key_id, entry = res
                bid = bucket_of(imdb)
                if bid not in buckets:
                    buckets[bid] = load_bucket(d, bid)
                buckets[bid][key_id] = entry
                found += 1
            if done_n % 1000 == 0:
                print(f"  {done_n}/{len(todo)}  enriched {found}")

    for bid, data in buckets.items():
        save_bucket(d, bid, data)

    json.dump({"offset": start + len(todo), "total": len(cands)},
              open(CURSOR, "w"), indent=1)

    print(f"\nenriched {found} of {len(todo)}  ({found*100//max(1,len(todo))}%)")
    print(f"buckets written: {len(buckets)}")
    print(f"cursor -> {start + len(todo):,} of {len(cands):,}")


if __name__ == "__main__":
    main()
