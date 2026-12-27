#!/usr/bin/env python3
"""enrich_tmdb.py — posters, synopses, trailers and runtimes by exact IMDb id (TMDB).

The old workflow advanced a cursor to the end of the catalogue while publishing only the
buckets produced by the last run, so each deployment replaced the previous one and the
host ended up with eight tiny buckets. This version:

  * keeps every bucket already present in --out-dir (the workflow downloads the live host
    before running, so a new batch adds to what exists instead of replacing it);
  * picks the most-voted titles that are not enriched yet, up to --batch, with no cursor
    slicing bug — progress is simply "what is in the buckets";
  * saves buckets as it goes, so an interrupted run does not lose everything;
  * resolves titles by exact IMDb id (/find/{imdb_id}), falling back to nothing: a wrong
    poster or trailer is worse than a missing one.

    python3 scripts/enrich_tmdb.py --batch 15000 --workers 12 --out-dir data/en
"""
import argparse
import concurrent.futures as cf
import gzip
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://api.themoviedb.org/3"
IMG = "https://image.tmdb.org/t/p/w300"
CURSOR = "data/enrich_cursor.json"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app)"


def get(path, key, **params):
    q = urllib.parse.urlencode(dict(params, api_key=key))
    for attempt in range(3):
        try:
            req = urllib.request.Request(
                f"{API}{path}?{q}", headers={"Accept": "application/json", "User-Agent": UA}
            )
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None  # TMDB does not have it; not an error
            if e.code == 429:
                time.sleep(2 + attempt * 2)
                continue
            if e.code in (401, 403):
                raise RuntimeError(f"TMDB rejected the API key (HTTP {e.code})")
            time.sleep(0.6 * (attempt + 1))
        except RuntimeError:
            raise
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
    tmp = p + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, p)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", type=int, default=15000)
    ap.add_argument("--workers", type=int, default=12)
    ap.add_argument("--out-dir", default="data/en")
    ap.add_argument("--titles", default="data/ix_manifest.json")  # kept for backwards compatibility
    a = ap.parse_args()

    key = (os.environ.get("TMDB_API_KEY") or "").strip()
    if not key:
        print("TMDB_API_KEY is not set — skipping enrichment (site keeps working).")
        return 0
    try:
        cfg = get("/configuration", key)
    except Exception as exc:  # noqa: BLE001
        print(f"::error::TMDB_API_KEY did not work: {exc}")
        return 1
    if not cfg:
        print("::error::TMDB /configuration returned nothing — check TMDB_API_KEY")
        return 1
    print("TMDB key verified \u2713")

    # The candidate list comes from the search buckets, already carrying vote counts.
    cands = []
    for f in sorted(os.listdir("data")):
        if not (f.startswith("ix_") and f.endswith(".json.gz")):
            continue
        try:
            with gzip.open(os.path.join("data", f), "rt", encoding="utf-8") as fh:
                b = json.load(fh)
        except Exception:
            continue
        ids = b.get("i") or []
        titles = b.get("t") or []
        years = b.get("y") or []
        votes = b.get("v") or []
        for i, tid in enumerate(ids):
            cands.append((
                votes[i] if i < len(votes) else 0,
                str(tid),
                titles[i] if i < len(titles) else "",
                years[i] if i < len(years) else 0,
            ))
    cands.sort(key=lambda x: -x[0])
    print(f"catalogue rows: {len(cands):,}")
    if not cands:
        print("no ix_*.json.gz files in data/ — download the search buckets first")
        return 1

    # Everything already present in the output directory counts as done. The workflow copies
    # the live buckets here before this script runs.
    d = a.out_dir
    buckets = {}
    done = set()
    if os.path.isdir(d):
        for f in os.listdir(d):
            if f.startswith("en_") and f.endswith(".json.gz"):
                bid = f[3:5]
                obj = load_bucket(d, bid)
                if obj:
                    buckets[bid] = obj
                    done.update(obj.keys())
    print(f"already enriched: {len(done):,} across {len(buckets)} buckets")

    todo = [(v, t, ti, y) for v, t, ti, y in cands if t not in done][: a.batch]
    print(f"this run: {len(todo):,} titles (most-voted first)")
    if not todo:
        print("nothing left to do")
        _write_cursor(len(cands), len(cands), 0, 0)
        return 0

    def one(item):
        """Return (key_id, entry_or_empty_dict, record_it).

        A title TMDB has never heard of is stored as {}, so the next run moves on to the next
        most-voted title instead of retrying the same misses forever. A genuine exception leaves
        record_it False so the title is retried later.
        """
        _votes, tid, _title, _year = item
        key_id = str(int(str(tid).lstrip("0") or "0"))
        imdb = "tt" + str(tid).zfill(7)
        try:
            f = get(f"/find/{imdb}", key, external_source="imdb_id")
            if not f:
                return key_id, {}, True
            rec = None
            for kind in ("movie_results", "tv_results"):
                if f.get(kind):
                    rec = (kind.split("_")[0], f[kind][0])
                    break
            if not rec:
                return key_id, {}, True
            kind, r = rec
            det = get(f"/{kind}/{r['id']}", key, append_to_response="videos")
            if not det:
                return key_id, {}, True
            vids = ((det.get("videos") or {}).get("results") or [])
            trailer = ""
            for want in ("Trailer", "Teaser", "Clip"):
                for v in vids:
                    if v.get("site") == "YouTube" and v.get("type") == want and v.get("key"):
                        trailer = v["key"]
                        break
                if trailer:
                    break
            if not trailer:
                for v in vids:
                    if v.get("site") == "YouTube" and v.get("key"):
                        trailer = v["key"]
                        break
            entry = {}
            if det.get("poster_path"):
                entry["p"] = IMG + det["poster_path"]
            ov = (det.get("overview") or "").strip()
            if ov:
                entry["o"] = ov
            if trailer:
                entry["t"] = trailer
            rt = det.get("runtime")
            if not rt:
                ert = det.get("episode_run_time") or []
                rt = ert[0] if ert else None
            if rt:
                entry["rt"] = rt
            return key_id, entry, True
        except Exception:
            return key_id, None, False

    found = done_n = 0
    touched = set()
    t0 = time.time()
    try:
        with cf.ThreadPoolExecutor(max_workers=max(1, a.workers)) as pool:
            for key_id, entry, record in pool.map(one, todo):
                done_n += 1
                if record:
                    bid = bucket_of("tt" + str(key_id).zfill(7))
                    buckets.setdefault(bid, load_bucket(d, bid))[key_id] = entry or {}
                    touched.add(bid)
                    if entry:
                        found += 1
                if done_n % 500 == 0:
                    print(f"  {done_n:,}/{len(todo):,}  enriched {found:,}  {time.time()-t0:.0f}s", flush=True)
                if done_n % 2000 == 0:
                    for bid in list(touched):
                        save_bucket(d, bid, buckets[bid])
                    touched.clear()
                    _write_cursor(min(len(cands), len(done) + done_n), len(cands), done_n, found)
    finally:
        # whatever happened, keep what was found and record honest progress
        for bid, data in buckets.items():
            save_bucket(d, bid, data)
        _write_cursor(min(len(cands), len(done) + done_n), len(cands), done_n, found)

    print(f"\nenriched {found} of {len(todo)}  ({found*100//max(1,len(todo))}%)")
    print(f"buckets on disk: {len(buckets)}")
    print(f"attempted: {done_n:,}  progress: {len(done)+done_n:,} of {len(cands):,} titles")
    return 0


def _write_cursor(offset, total, batch_done, found):
    try:
        with open(CURSOR, "w", encoding="utf-8") as fh:
            json.dump(
                {
                    "offset": offset,
                    "total": total,
                    "last_batch": batch_done,
                    "last_batch_enriched": found,
                    "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                },
                fh,
                indent=1,
            )
    except Exception:
        pass


if __name__ == "__main__":
    sys.exit(main())
