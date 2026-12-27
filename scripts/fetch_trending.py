#!/usr/bin/env python3
"""fetch_trending.py — what is trending right now (TMDB), for the "Trending now" chip.

    TMDB_API_KEY=xxx python3 scripts/fetch_trending.py

Writes data/trending.json as a plain list of titles, so the site never calls TMDB itself.
A missing key is skipped cleanly; a key that is present but rejected fails loudly, because
the old order checked the key before checking whether it existed and turned "not configured"
into a red workflow every day.
"""
import argparse
import json
import os
import sys
import time
import urllib.parse
import urllib.request

TMDB = "https://api.themoviedb.org/3"
OUT = "data/trending.json"
UA = "FilmiSet/1.0"


def get(path, key, params=None):
    q = dict(params or {})
    q["api_key"] = key
    req = urllib.request.Request(
        f"{TMDB}{path}?{urllib.parse.urlencode(q)}",
        headers={"Accept": "application/json", "User-Agent": UA},
    )
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def _verify_key(key):
    """Prove the key works before doing the lookups."""
    try:
        req = urllib.request.Request(
            f"{TMDB}/configuration?api_key={key}",
            headers={"Accept": "application/json", "User-Agent": UA},
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            json.loads(r.read().decode("utf-8"))
        print("TMDB key verified \u2713")
        return True
    except Exception as e:
        print(f"::error::TMDB_API_KEY is present but the call failed: {type(e).__name__} {str(e)[:120]}")
        return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--region", default="IN")
    ap.add_argument("--out", default=OUT)
    args = ap.parse_args()
    key = (os.environ.get("TMDB_API_KEY") or os.environ.get("TMDBKEY") or "").strip()
    if not key:
        print("TMDB_API_KEY not set — skipping trending (site keeps working).")
        return 0
    if not _verify_key(key):
        return 1

    titles, seen = [], set()
    for window in ("day", "week"):
        for i in (1, 2):  # two pages each
            try:
                d = get(f"/trending/all/{window}", key, {"page": i})
            except Exception as e:  # noqa: BLE001
                print(f"  {window} p{i}: {type(e).__name__}")
                continue
            for it in d.get("results") or []:
                t = it.get("title") or it.get("name") or ""
                if t and t.lower() not in seen:
                    seen.add(t.lower())
                    titles.append(t)
            time.sleep(0.2)
    if not titles:
        print("no trending titles returned; keeping the existing file", file=sys.stderr)
        return 1
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    tmp = args.out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(titles, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, args.out)
    print(f"wrote {args.out}: {len(titles)} trending titles")
    return 0


if __name__ == "__main__":
    sys.exit(main())
