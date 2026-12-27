#!/usr/bin/env python3
"""fetch_posters_wiki.py — a second source for posters, from Wikipedia.

TMDB was the only source and it ran out: of the last 60,000 titles without a poster it found 15. Those
titles exist, they just are not in TMDB's film table. Wikipedia has a page for most of them and most film
pages carry a poster as their lead image, which the pageimages API hands back as a thumbnail URL.

Free, no key, and batched — the API takes up to 50 titles in one call, so 60,000 titles is about 1,200
requests rather than 60,000.

    python3 fetch_posters_wiki.py --catalogue data --out data/posters --limit 20000

Writes the same bucket format as fetch_posters.py and merges with whatever is already there:
    data/posters/p_<XX>.json.gz    {titleId: "https://upload.wikimedia.org/..."}
"""
import argparse, glob, gzip, json, os, re, sys, time, urllib.parse, urllib.request

API = "https://en.wikipedia.org/w/api.php"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; poster fetch) python-urllib"


def norm(t):
    t = str(t or "").lower().replace("&", "and")
    t = re.sub(r"\(.*?\)", " ", t)
    t = re.sub(r"[^a-z0-9]+", " ", t)
    t = re.sub(r"\b(the|a|an|film|movie)\b", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def bucket(key):
    return ("%02d" % (int(key) % 100)) if str(key).isdigit() else "xx"


def catalogue(data_dir):
    out = []
    for p in glob.glob(os.path.join(data_dir, "ix_*.json.gz")):
        try:
            with gzip.open(p, "rt", encoding="utf-8") as f:
                d = json.load(f)
        except Exception:
            continue
        n = len(d.get("t", []))
        for i in range(n):
            out.append((str(d["i"][i]), d["t"][i], d["y"][i], d["v"][i]))
    return out


def api(titles):
    """One batched query. Returns {normalised title: (page title, thumb url)}."""
    q = urllib.parse.urlencode({
        "action": "query", "format": "json", "formatversion": "2",
        "prop": "pageimages", "pithumbsize": "300",
        "titles": "|".join(titles), "redirects": "1", "piprop": "thumbnail",
    })
    req = urllib.request.Request(API + "?" + q, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=25) as r:
                d = json.loads(r.read().decode("utf-8"))
            break
        except Exception:
            if attempt == 2:
                return {}
            time.sleep(1.5 * (attempt + 1))
    out = {}
    for pg in (d.get("query", {}) or {}).get("pages", []) or []:
        th = (pg.get("thumbnail") or {}).get("source")
        if th:
            out[norm(pg.get("title", ""))] = (pg.get("title", ""), th)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalogue", default="data")
    ap.add_argument("--out", default="data/posters")
    ap.add_argument("--limit", type=int, default=20000)
    a = ap.parse_args()

    os.makedirs(a.out, exist_ok=True)
    t0 = time.time()

    cat = catalogue(a.catalogue)
    if not cat:
        print("no catalogue ids"); sys.exit(1)
    print(f"  {len(cat):,} titles")

    have = set()
    for p in glob.glob(os.path.join(a.out, "p_*.json.gz")):
        try:
            with gzip.open(p, "rt", encoding="utf-8") as f:
                have.update(json.load(f).keys())
        except Exception:
            pass
    print(f"  {len(have):,} already have one, skipping those")

    cat.sort(key=lambda r: -(r[3] or 0))
    todo = [r for r in cat if r[0] not in have][:a.limit]
    print(f"  asking Wikipedia about {len(todo):,} titles")

    got = {}
    done = 0
    BATCH = 20
    for i in range(0, len(todo), BATCH):
        chunk = todo[i:i + BATCH]
        # the plain title first; Wikipedia's search handles "X (2022 film)" better than we can guess
        res = api([r[1] for r in chunk if r[1]])
        for tid, title, year, votes in chunk:
            hit = res.get(norm(title))
            if not hit:
                continue
            pg, url = hit
            # the page must actually be about this title, not a near-namesake
            if norm(pg) != norm(title):
                continue
            got[tid] = url
        done += len(chunk)
        if done % 2000 == 0:
            print(f"    {done:,}/{len(todo):,}  found {len(got):,}  {time.time()-t0:.0f}s")

    print(f"  found {len(got):,} of {len(todo):,} ({len(got)/max(1,len(todo))*100:.0f}%)")

    by_bucket = {}
    for p in glob.glob(os.path.join(a.out, "p_*.json.gz")):
        try:
            with gzip.open(p, "rt", encoding="utf-8") as f:
                by_bucket[os.path.basename(p)[2:4]] = json.load(f)
        except Exception:
            pass
    for tid, url in got.items():
        by_bucket.setdefault(bucket(tid), {})[tid] = url

    total = 0
    for b, obj in sorted(by_bucket.items()):
        p = os.path.join(a.out, f"p_{b}.json.gz")
        with gzip.open(p, "wt", encoding="utf-8", compresslevel=9) as f:
            json.dump(obj, f, separators=(",", ":"))
        total += os.path.getsize(p)

    man = {"titles": sum(len(v) for v in by_bucket.values()), "files": len(by_bucket),
           "bytes": total, "generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    json.dump(man, open(os.path.join(a.out, "_manifest.json"), "w"), separators=(",", ":"))
    print(f"\nwrote {len(by_bucket)} buckets, {total/1024**2:.1f} MB, {man['titles']:,} posters")
    print(f"took {time.time()-t0:.0f}s")


if __name__ == "__main__":
    main()
