#!/usr/bin/env python3
"""backfill_local.py — deterministic, offline, zero-API-cost catalogue backfill.

Uses data already committed in data/ (imdb_indian.json, tmdb.json, catalog.json) to:
  1. Repair known TV-series rows where a spinoff/featurette synopsis & runtime overwrote the series
     (e.g. Breaking Bad <- El Camino, Sacred Games <- VICE featurette).
  2. Fill unambiguous missing release years (y) and synopses (ov) in catalog.json from tmdb.json.
  3. Fill unambiguous missing movie runtimes (rt), IMDb IDs (imdb), and ratings (irt) from
     imdb_indian.json / catalog.json (matching strictly on normalized title + year + media type).
  4. Fill unambiguous missing synopses (ov) in curated_*.json from tmdb.json.
"""
import glob
import json
import re
from collections import defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"

KNOWN_SERIES_REPAIRS = {"breaking bad", "sacred games"}


def norm_t(t):
    return re.sub(r"[^a-z0-9]+", " ", str(t or "").lower()).strip()


def norm_type(t):
    s = str(t or "").lower()
    if "series" in s or "show" in s or "tv" in s:
        return "series"
    if "short" in s:
        return "short"
    if "natak" in s:
        return "natak"
    return "movie"


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path, obj):
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main():
    cat_path = DATA / "catalog.json"
    tmdb_path = DATA / "tmdb.json"
    imdb_path = DATA / "imdb_indian.json"

    cat = load_json(cat_path)
    tmdb = load_json(tmdb_path) if tmdb_path.exists() else []
    imdb_rows = load_json(imdb_path) if imdb_path.exists() else []

    tmdb_by_t = defaultdict(list)
    tmdb_by_ty = {}
    for r in tmdb:
        if not isinstance(r, dict) or not r.get("t"):
            continue
        nt = norm_t(r["t"])
        mt = norm_type(r.get("type"))
        tmdb_by_t[(nt, mt)].append(r)
        if str(r.get("y", "")).isdigit():
            tmdb_by_ty.setdefault((nt, int(r["y"]), mt), r)

    imdb_by_ty = defaultdict(list)
    for r in imdb_rows:
        if not isinstance(r, dict) or not r.get("t") or not str(r.get("y", "")).isdigit():
            continue
        k = (norm_t(r["t"]), int(r["y"]), norm_type(r.get("type")))
        imdb_by_ty[k].append(r)

    id_by_ty = defaultdict(set)
    for r in cat + imdb_rows:
        if not isinstance(r, dict):
            continue
        iid = r.get("imdb") or r.get("id")
        if iid and r.get("t") and str(r.get("y", "")).isdigit():
            id_by_ty[(norm_t(r["t"]), int(r["y"]), norm_type(r.get("type")))].add(iid)

    stats = defaultdict(int)

    # 1 & 2. catalog.json repairs + tmdb year/ov backfill
    cat_changed = False
    for r in cat:
        if not isinstance(r, dict) or not r.get("t"):
            continue
        nt = norm_t(r["t"])
        mt = norm_type(r.get("type"))

        if nt in KNOWN_SERIES_REPAIRS and mt == "series":
            hits = [m for m in tmdb_by_t.get((nt, mt), []) if m.get("y") and m.get("ov")]
            if len({int(m["y"]) for m in hits if str(m["y"]).isdigit()}) == 1:
                tm = hits[0]
                if not r.get("y"):
                    r["y"] = int(tm["y"])
                    cat_changed = True
                if tm.get("ov") and r.get("ov") != tm["ov"]:
                    r["ov"] = tm["ov"]
                    cat_changed = True
                if r.get("rt"):
                    r.pop("rt", None)
                    cat_changed = True
                stats["series_repaired"] += 1

        if not r.get("y"):
            hits = [m for m in tmdb_by_t.get((nt, mt), []) if str(m.get("y", "")).isdigit()]
            years = {int(m["y"]) for m in hits}
            if len(years) == 1:
                r["y"] = next(iter(years))
                stats["cat_year"] += 1
                cat_changed = True
                if not r.get("ov") and hits[0].get("ov"):
                    r["ov"] = hits[0]["ov"]
                    stats["cat_ov"] += 1

        if str(r.get("y", "")).isdigit():
            k = (nt, int(r["y"]), mt)
            ihits = imdb_by_ty.get(k, [])
            if len(ihits) == 1:
                ih = ihits[0]
                if not r.get("imdb") and ih.get("id"):
                    r["imdb"] = ih["id"]
                    stats["cat_imdb"] += 1
                    cat_changed = True
                if mt == "movie" and not r.get("rt") and ih.get("rt"):
                    r["rt"] = ih["rt"]
                    stats["cat_rt"] += 1
                    cat_changed = True
                if not r.get("irt") and ih.get("irt"):
                    r["irt"] = ih["irt"]
                    stats["cat_irt"] += 1
                    cat_changed = True

    if cat_changed:
        save_json(cat_path, cat)

    # 3 & 4. curated_*.json backfill
    cur_files = [
        Path(p) for p in sorted(glob.glob(str(DATA / "curated_*.json")))
        if "rejected" not in p and "held" not in p
    ]
    for fp in cur_files:
        rows = load_json(fp)
        if not isinstance(rows, list):
            continue
        changed = False
        for r in rows:
            if not isinstance(r, dict) or not r.get("t") or not str(r.get("y", "")).isdigit():
                continue
            nt = norm_t(r["t"])
            mt = norm_type(r.get("type"))
            k = (nt, int(r["y"]), mt)

            if not r.get("imdb") and not r.get("id") and len(id_by_ty.get(k, ())) == 1:
                r["imdb"] = next(iter(id_by_ty[k]))
                stats["cur_imdb"] += 1
                changed = True

            ihits = imdb_by_ty.get(k, [])
            if len(ihits) == 1:
                ih = ihits[0]
                if mt == "movie" and not r.get("rt") and ih.get("rt"):
                    r["rt"] = ih["rt"]
                    stats["cur_rt"] += 1
                    changed = True
                if not r.get("irt") and ih.get("irt"):
                    r["irt"] = ih["irt"]
                    stats["cur_irt"] += 1
                    changed = True

            tm = tmdb_by_ty.get(k)
            if tm and not r.get("ov") and tm.get("ov"):
                r["ov"] = tm["ov"]
                stats["cur_ov"] += 1
                changed = True

        if changed:
            save_json(fp, rows)

    print("backfill_local summary:", dict(stats))


if __name__ == "__main__":
    main()
