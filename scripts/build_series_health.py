#!/usr/bin/env python3
"""build_series_health.py — will the ending disappoint, and how long is the binge.

Two questions stop people starting a series: "is the ending bad" and "how many hours is this". Both are
answerable from what is already stored — every episode carries a rating and a runtime — and neither is
something a catalogue normally tells you.

The finale score is the last episode's rating measured against the series' own average. A show that ends
on its best episode is a different proposition from one that ends two points down, and the gap says that
better than the average alone. A short series is judged on its last three episodes rather than its last
one, because a single episode is noisy.

    python3 build_series_health.py --out data/series_health.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.request

EP = "https://filmiset-ep.pages.dev"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; catalogue build) python-urllib"


def fetch(url, timeout=90):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(5):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:
            # the episode host has failed to resolve intermittently; five tries with a widening wait
            # rides out a blip that three quick retries walked straight into
            if a == 4:
                print(f"    gave up: {str(e)[:80]}")
                return None
            time.sleep(5 * (a + 1))
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/series_health.json.gz")
    ap.add_argument("--min-episodes", type=int, default=4)
    a = ap.parse_args()

    out = {}
    got = 0
    for i in range(100):
        b = f"{i:02d}"
        raw = fetch(f"{EP}/ep/ep_{b}.json.gz")
        if not raw:
            continue
        try:
            d = json.loads(gzip.decompress(raw).decode("utf-8"))
        except Exception:
            continue
        got += 1

        for sid, eps in d.items():
            if not eps or len(eps) < a.min_episodes:
                continue
            # build_episodes.py writes [season, episode, title, year, runtime_min, rating_x10, votes]
            rated = [e for e in eps if len(e) > 5 and e[5] and 0 < (e[5] / 10.0) <= 10.0]
            if len(rated) < a.min_episodes:
                continue
            ratings = [e[5] / 10.0 for e in rated]
            avg = sum(ratings) / len(ratings)
            last = ratings[-3:] if len(ratings) >= 8 else ratings[-1:]
            final = sum(last) / len(last)

            # runtime is e[4] in minutes when present; a missing/absurd runtime falls back to 42 min
            mins = sum((e[4] if len(e) > 4 and e[4] and 0 < e[4] < 600 else 42) for e in eps)

            seasons = sorted({e[0] for e in eps if e[0]})
            # the season whose average rating is highest — where the show is at its best
            by_season = {}
            for e in rated:
                if e[0]:
                    by_season.setdefault(e[0], []).append(e[5] / 10.0)
            best_season, best_avg = None, 0.0
            for s, rs in by_season.items():
                m = sum(rs) / len(rs)
                if m > best_avg:
                    best_season, best_avg = s, m

            gap = final - avg
            if gap >= 0.4: verdict = "ends strong"
            elif gap >= -0.2: verdict = "ends steady"
            elif gap >= -0.8: verdict = "ends weak"
            else: verdict = "ends badly"

            out[str(sid)] = {
                "n": len(eps),
                "s": len(seasons),
                "avg": round(avg, 1),
                "fin": round(final, 1),
                "gap": round(gap, 1),
                "v": verdict,
                "h": round(mins / 60.0, 1),
                "bs": best_season,
                "ba": round(best_avg, 1),
            }
        if i % 20 == 0:
            print(f"  bucket {i}/100  series so far: {len(out):,}")

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "ver": 2,
                   "items": out}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\nbuckets read: {got}/100  series: {len(out):,}")
    dist = {}
    for v in out.values():
        dist[v["v"]] = dist.get(v["v"], 0) + 1
    for k, n in sorted(dist.items(), key=lambda x: -x[1]):
        print(f"  {k:14s} {n:,}")


if __name__ == "__main__":
    main()
