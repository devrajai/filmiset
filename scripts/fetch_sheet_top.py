#!/usr/bin/env python3
"""fetch_sheet_top.py — snapshot the most-voted rows from the Google Sheet shards.

The page used to ask Google Sheets directly on every load and every search. That put the
visitor's IP and search terms in front of Google, needed eight server-side SQL queries over
2.4 million rows, and made boot wait on the slowest shard. This does the same query once,
server-side, and writes a small static file the page fetches from its own CDN:

    data/sheet_top.json.gz    {"updated": "...", "rows": [{t, y, id, g, irt, ivot, ...}]}

Re-run it whenever the sheets change; the discover refresh workflow does that weekly.
No API key is needed and only the public gviz endpoint is read.

    python3 scripts/fetch_sheet_top.py --limit 200
"""
import argparse
import concurrent.futures as cf
import gzip
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHARDS_FILE = os.path.join(ROOT, "data", "sheet_shards.json")
OUT = os.path.join(ROOT, "data", "sheet_top.json.gz")
QUERY = "select A,B,C,E,G,H order by H desc limit {limit}"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; sheet snapshot)"


def fetch_shard(shard, limit, timeout=90):
    url = (
        "https://docs.google.com/spreadsheets/d/"
        + shard["sheet_id"]
        + "/gviz/tq?tqx=out:json&sheet="
        + urllib.parse.quote(shard.get("tab") or "Titles")
        + "&tq="
        + urllib.parse.quote(QUERY.format(limit=limit))
    )
    last = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read().decode("utf-8", "ignore")
            i, j = raw.find("{"), raw.rfind("}")
            if i < 0 or j < 0:
                raise ValueError("gviz returned no JSON")
            data = json.loads(raw[i : j + 1])
            rows = ((data.get("table") or {}).get("rows") or [])
            out = []
            for row in rows:
                cells = row.get("c") or []

                def v(k):
                    return cells[k].get("v") if len(cells) > k and cells[k] else None

                tconst = str(v(0) or "").strip()
                title = str(v(1) or "").strip()
                if not title:
                    continue
                genres = [g.strip() for g in str(v(3) or "").split(",") if g.strip()][:3]
                try:
                    year = int(float(v(2))) if v(2) not in (None, "") else ""
                except (TypeError, ValueError):
                    year = ""
                try:
                    votes = int(float(v(5) or 0))
                except (TypeError, ValueError):
                    votes = 0
                out.append(
                    {
                        "t": title,
                        "y": year,
                        "cat": "imdb",
                        "type": "Movie",
                        "g": genres or ["Drama"],
                        "m": [],
                        "a": ["Hindi (dub)", "English"],
                        "o": [],
                        "id": tconst or None,
                        "imdb": tconst or None,
                        "src": "imdb",
                        "status": "released",
                        "irt": v(4) if v(4) not in (None, "") else "",
                        "ivot": votes,
                    }
                )
            return shard.get("name") or shard["sheet_id"], out
        except Exception as exc:  # noqa: BLE001 - report and retry
            last = exc
            if attempt < 2:
                time.sleep(2 * (attempt + 1))
    print(f"  {shard.get('name')}: {type(last).__name__}: {str(last)[:120]}", file=sys.stderr)
    return shard.get("name") or shard["sheet_id"], []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=200)
    ap.add_argument("--out", default=OUT)
    args = ap.parse_args()

    try:
        manifest = json.load(open(SHARDS_FILE, encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        print(f"cannot read {SHARDS_FILE}: {exc}", file=sys.stderr)
        return 1
    shards = [s for s in manifest.get("shards") or [] if s.get("kind") == "imdb"]
    if not shards:
        print("no IMDb shards in sheet_shards.json", file=sys.stderr)
        return 1

    t0 = time.time()
    rows, seen = [], set()
    with cf.ThreadPoolExecutor(max_workers=min(8, len(shards))) as pool:
        for name, got in pool.map(lambda s: fetch_shard(s, args.limit), shards):
            kept = 0
            for row in got:
                key = row.get("id") or (row["t"].lower(), row.get("y"))
                if key in seen:
                    continue
                seen.add(key)
                rows.append(row)
                kept += 1
            print(f"  {name}: {len(got)} rows ({kept} new)")
    if not rows:
        print("no rows fetched; keeping the existing snapshot", file=sys.stderr)
        return 1

    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    payload = {
        "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "rows": rows,
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    tmp = args.out + ".tmp"
    with gzip.open(tmp, "wb", compresslevel=9) as fh:
        fh.write(raw)
    os.replace(tmp, args.out)
    print(
        f"wrote {args.out}: {len(rows)} rows, {os.path.getsize(args.out)/1024:.0f} KB gz "
        f"({time.time()-t0:.1f}s)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
