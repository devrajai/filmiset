#!/usr/bin/env python3
"""colab_backfill_gaps.py — one-time free Google Colab cell script (no API keys required).

Builds the currently empty FilmiSet enrichment files directly from your Google Drive SQLite DB:
  1. data/lang_inferred.json.gz  — infers original language from top billed actors when missing
  2. data/series_health.json.gz  — computes series binge hours, avg rating, finale vs avg verdict

Paste into a Colab cell (Runtime -> CPU is plenty, ₹0 cost):
  from google.colab import drive
  drive.mount('/content/drive')
  !python3 /content/filmiset/scripts/colab_backfill_gaps.py \
      --db "/content/drive/MyDrive/filmiset/filmiset.db" \
      --out-dir "/content/drive/MyDrive/filmiset/out"

Then upload the two generated .json.gz files into `data/` in the GitHub repo (or deploy via
your existing filmiset-lang / filmiset-health Cloudflare Pages projects).
"""
import argparse
import collections
import gzip
import json
import os
import sqlite3
import time


def table_cols(cur, name):
    try:
        return {r[1] for r in cur.execute(f"PRAGMA table_info({name})")}
    except Exception:
        return set()


def build_lang_inferred(conn, out_path):
    cur = conn.cursor()
    tcols = table_cols(cur, "titles")
    pcols = table_cols(cur, "principals")
    if not {"tconst", "lang"}.issubset(tcols) and not {"tconst", "language"}.issubset(tcols):
        print("skip lang_inferred: titles table missing lang/language column")
        return 0
    if not pcols:
        print("skip lang_inferred: principals table not found")
        return 0

    lang_col = "lang" if "lang" in tcols else "language"
    known = {}
    missing = set()
    for tc, lg in cur.execute(f"SELECT tconst, {lang_col} FROM titles"):
        if lg and str(lg).strip():
            known[tc] = str(lg).strip().lower()[:2]
        else:
            missing.add(tc)

    actor_langs = collections.defaultdict(collections.Counter)
    title_actors = collections.defaultdict(list)
    for tc, nc in cur.execute("SELECT tconst, nconst FROM principals WHERE category IN ('actor','actress','self')"):
        if tc in known:
            actor_langs[nc][known[tc]] += 1
        elif tc in missing and len(title_actors[tc]) < 6:
            title_actors[tc].append(nc)

    inferred = {}
    for tc, actors in title_actors.items():
        votes = collections.Counter()
        for nc in actors:
            c = actor_langs.get(nc)
            if not c:
                continue
            top_lang, cnt = c.most_common(1)[0]
            total = sum(c.values())
            if cnt >= 2 and cnt / total >= 0.65:
                votes[top_lang] += cnt
        if votes:
            top_lang, score = votes.most_common(1)[0]
            total = sum(votes.values())
            if score >= 3 and score / total >= 0.70:
                inferred[tc] = top_lang

    payload = {
        "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(inferred),
        "items": inferred,
    }
    with gzip.open(out_path, "wt", encoding="utf-8", compresslevel=9) as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {out_path}: {len(inferred):,} inferred languages")
    return len(inferred)


def build_series_health(conn, out_path):
    cur = conn.cursor()
    ep_cols = table_cols(cur, "episodes")
    if not ep_cols:
        print("skip series_health: episodes table not found")
        return 0

    parent_col = "parentTconst" if "parentTconst" in ep_cols else "parent_tconst"
    season_col = "seasonNumber" if "seasonNumber" in ep_cols else "season"
    ep_col = "episodeNumber" if "episodeNumber" in ep_cols else "episode"
    rt_col = "runtimeMinutes" if "runtimeMinutes" in ep_cols else ("runtime" if "runtime" in ep_cols else None)
    rat_col = "averageRating" if "averageRating" in ep_cols else ("rating" if "rating" in ep_cols else None)
    if not rat_col:
        print("skip series_health: episodes table missing rating column")
        return 0

    sel_rt = rt_col or "45"
    rows = cur.execute(
        f"SELECT {parent_col}, {season_col}, {ep_col}, {sel_rt}, {rat_col} "
        f"FROM episodes WHERE {rat_col} IS NOT NULL"
    )
    by_show = collections.defaultdict(list)
    for parent, s, e, rt, rat in rows:
        try:
            s_i = int(s or 0)
            e_i = int(e or 0)
            rt_i = int(rt or 45) if rt else 45
            r_f = float(rat)
            if s_i <= 0 or e_i <= 0 or r_f <= 0 or r_f > 10:
                continue
            by_show[str(parent)].append((s_i, e_i, rt_i, r_f))
        except Exception:
            continue

    items = {}
    for parent, eps in by_show.items():
        if len(eps) < 4:
            continue
        eps.sort()
        avg = sum(x[3] for x in eps) / len(eps)
        fin = eps[-1][3]
        diff = fin - avg
        if diff >= 0.4:
            verdict = "ends strong"
        elif diff <= -0.6:
            verdict = "ends poorly"
        else:
            verdict = "ends steady"
        by_season = collections.defaultdict(list)
        for s_i, _, _, r_f in eps:
            by_season[s_i].append(r_f)
        best_s, best_a = max(
            ((s_i, sum(rs) / len(rs)) for s_i, rs in by_season.items()),
            key=lambda p: p[1],
        )
        hours = round(sum(x[2] for x in eps) / 60.0, 1)
        key = parent.replace("tt", "").lstrip("0") or parent
        items[key] = {
            "v": verdict,
            "h": hours,
            "n": len(eps),
            "s": len(by_season),
            "avg": round(avg, 1),
            "fin": round(fin, 1),
            "bs": best_s,
            "ba": round(best_a, 1),
        }

    payload = {
        "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "ver": 2,
        "count": len(items),
        "items": items,
    }
    with gzip.open(out_path, "wt", encoding="utf-8", compresslevel=9) as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {out_path}: {len(items):,} series health records")
    return len(items)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True, help="Path to your Drive SQLite database")
    ap.add_argument("--out-dir", default="data", help="Output directory for generated .json.gz files")
    a = ap.parse_args()

    os.makedirs(a.out_dir, exist_ok=True)
    conn = sqlite3.connect(a.db)
    try:
        build_lang_inferred(conn, os.path.join(a.out_dir, "lang_inferred.json.gz"))
        build_series_health(conn, os.path.join(a.out_dir, "series_health.json.gz"))
    finally:
        conn.close()


if __name__ == "__main__":
    main()
