#!/usr/bin/env python3
"""fetch_watch_providers.py — where each curated title actually streams, in India (TMDB).

TMDB's /watch/providers endpoint does not hand out a platform's own content id, so this fills
in what it really gives us: the accurate list of Indian platforms for a title, plus the
JustWatch page. Both are free and keep working after the TMDB key is disconnected.

The lookup is parallel now: sequential calls over ~2,500 curated titles took minutes and
timed out before finishing. Results are merged into any existing data/watch_providers.json,
so a run is always resumable.

    TMDB_API_KEY=xxxx python3 scripts/fetch_watch_providers.py
"""
import argparse
import concurrent.futures as cf
import glob
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

TMDB = "https://api.themoviedb.org/3"
OUT = "data/watch_providers.json"
REGION = "IN"

# Catalogue files whose rows are all published on the site. Rejected/held staging files are
# deliberately left out.
TARGETS = [
    "curated_hindi.json", "curated_hollywood.json", "curated_series.json",
    "curated_hollywood_series.json", "curated_anime.json", "curated_netflix.json",
    "curated_netflix_series.json", "curated_netflix_hollywood.json",
    "curated_prime.json", "curated_hotstar.json", "curated_sonyliv_zee5.json",
    "curated_gujarati.json", "curated_multiott.json", "curated_canons.json",
    "curated_shortfilms.json", "curated_india1.json", "curated_india2.json",
    "curated_india_all.json", "curated_youtube_free.json", "curated_youtube_free2.json",
    "curated_indian_starter.json", "curated_situations.json",
]


def tmdb(path, key, params=None):
    q = dict(params or {})
    q["api_key"] = key
    url = f"{TMDB}{path}?{urllib.parse.urlencode(q)}"
    req = urllib.request.Request(
        url, headers={"Accept": "application/json", "User-Agent": "FilmiSet/1.0"}
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def norm(t):
    t = str(t or "").lower().replace("&", "and")
    t = re.sub(r"\b(the|a|an)\b", " ", re.sub(r"[^a-z0-9]+", " ", t))
    return re.sub(r"\s+", " ", t).strip()


# known TMDB provider ids (India) -> the name the site uses
PROVIDER_BY_ID = {
    8: "Netflix", 9: "Prime Video", 119: "Prime Video", 122: "JioHotstar", 2336: "JioHotstar",
    220: "JioCinema", 237: "SonyLIV", 232: "ZEE5", 474: "ShemarooMe", 515: "MX Player",
    532: "Aha", 2528: "Sun NXT", 315: "Hoichoi", 350: "Apple TV+", 283: "Crunchyroll",
    2: "Apple TV", 3: "Google Play Movies", 192: "YouTube", 68: "Microsoft Store",
    464: "Hoichoi", 391: "Sun NXT", 1899: "JioHotstar", 1898: "JioHotstar",
}


def provider_name(p):
    pid = p.get("provider_id")
    if pid in PROVIDER_BY_ID:
        return PROVIDER_BY_ID[pid]
    name = p.get("provider_name") or ""
    return {
        "Amazon Prime Video": "Prime Video",
        "Disney+ Hotstar": "JioHotstar",
        "JioHotstar": "JioHotstar",
        "Hotstar": "JioHotstar",
        "Apple TV Plus": "Apple TV+",
        "Apple TV+": "Apple TV+",
    }.get(name, name)


def _year_of(obj):
    raw = obj.get("release_date") or obj.get("first_air_date") or ""
    return raw[:4] if len(raw) >= 4 and raw[:4].isdigit() else ""


def _hit_title(obj):
    return obj.get("title") or obj.get("name") or ""


def lookup(title, year, is_series, key):
    """Find the right TMDB record and return its Indian watch providers.

    The old version trusted the first search result, which is how a remake or a similarly
    named film ends up showing another film's platforms. Match the normalised title and
    allow the release year to be one off (festival vs theatrical dates differ)."""
    want = norm(title)
    try:
        year_n = int(year) if str(year).isdigit() else 0
    except Exception:
        year_n = 0

    kinds = ["tv", "movie"] if is_series else ["movie", "tv"]
    best = None
    for kind in kinds:
        params = {"query": title, "include_adult": "false"}
        if year_n:
            params["first_air_date_year" if kind == "tv" else "year"] = year_n
        try:
            d = tmdb(f"/search/{kind}", key, params)
        except Exception:
            d = {}
        hits = d.get("results") or []
        if not hits and year_n:
            # TMDB's year filter is strict; try once more without it
            try:
                hits = (tmdb(f"/search/{kind}", key, {"query": title, "include_adult": "false"})
                        .get("results") or [])
            except Exception:
                hits = []
        for h in hits[:8]:
            names = [norm(h.get("title")), norm(h.get("name")),
                     norm(h.get("original_title")), norm(h.get("original_name"))]
            if want not in names:
                continue
            hy = _year_of(h)
            if year_n and hy and abs(int(hy) - year_n) > 1:
                continue
            best = (kind, h.get("id"))
            break
        if best:
            break
    if not best or not best[1]:
        return None
    kind, tid = best
    try:
        wp = tmdb(f"/{kind}/{tid}/watch/providers", key)
    except Exception:
        return None
    block = (wp.get("results") or {}).get(REGION) or {}
    plats, seen = [], set()
    # Subscription / free / ad-supported first; rent & buy only after those, because a
    # title you can only rent is a different answer from one included in a subscription.
    for bucket in ("flatrate", "free", "ads", "rent", "buy"):
        for p in block.get(bucket) or []:
            name = provider_name(p)
            if name and name not in seen:
                seen.add(name)
                plats.append(name)
    return {"p": plats, "jw": block.get("link") or "", "tmdb": tid}


def _verify_key(key):
    """Prove the key works before doing thousands of lookups, so a rejected key is not
    mistaken for 'TMDB has no data for this title'."""
    try:
        req = urllib.request.Request(
            f"{TMDB}/configuration?api_key={key}",
            headers={"Accept": "application/json", "User-Agent": "FilmiSet/1.0"},
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            json.loads(r.read().decode("utf-8"))
        print("TMDB key verified \u2713")
        return True
    except Exception as e:
        print(f"::error::TMDB_API_KEY is present but the call failed: {type(e).__name__} {str(e)[:120]}")
        return False


def save(out, path):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    os.replace(tmp, path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=OUT)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--limit", type=int, default=0, help="stop after N lookups (0 = all)")
    ap.add_argument("--refresh", action="store_true", help="re-check titles already in the file")
    args = ap.parse_args()

    key = (os.environ.get("TMDB_API_KEY") or os.environ.get("TMDBKEY") or "").strip()
    if not key:
        print("TMDB_API_KEY not set — skipping watch providers (site keeps working).")
        return 0
    if not _verify_key(key):
        return 1

    out = {}
    if os.path.exists(args.out):
        try:
            out = json.load(open(args.out, encoding="utf-8"))
        except Exception:
            out = {}

    # de-duplicate by normalised title; a series and a film with the same name share the key
    # the page looks up by, so the first row wins
    seen, todo = set(), []
    for f in TARGETS:
        p = os.path.join("data", f)
        if not os.path.exists(p):
            continue
        try:
            rows = json.load(open(p, encoding="utf-8"))
        except Exception:
            continue
        for r in rows:
            if not isinstance(r, dict) or not r.get("t"):
                continue
            k = norm(r["t"])
            if not k or k in seen:
                continue
            seen.add(k)
            if k in out and not args.refresh:
                continue
            todo.append((k, r["t"], r.get("y"), str(r.get("type") or "").lower().startswith("ser")))
    if args.limit:
        todo = todo[: args.limit]
    print(f"titles to check: {len(todo):,} (already known: {len(out):,})")
    if not todo:
        return 0

    t0 = time.time()
    done = filled = 0
    with cf.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = {
            pool.submit(lookup, title, year, is_series, key): k
            for k, title, year, is_series in todo
        }
        for fut in cf.as_completed(futs):
            k = futs[fut]
            try:
                res = fut.result()
            except Exception:
                res = None
            out[k] = res or {"p": [], "jw": ""}
            if res and res.get("p"):
                filled += 1
            done += 1
            if done % 200 == 0:
                save(out, args.out)
                print(f"  {done:,}/{len(todo):,} looked up, {filled:,} with platforms, {time.time()-t0:.0f}s")

    save(out, args.out)
    withp = sum(1 for v in out.values() if isinstance(v, dict) and v.get("p"))
    print(f"wrote {args.out}: {len(out):,} titles, {withp:,} with at least one Indian platform")
    return 0


if __name__ == "__main__":
    sys.exit(main())
