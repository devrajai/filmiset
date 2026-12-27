#!/usr/bin/env python3
"""fill_ott.py — ask TMDB where each title without a platform is actually streaming in India.

The master sheet has ~4,400 titles with no OTT platform. TMDB knows many of them through
/watch/providers. The old version scanned the whole 22,000-entry cast map for every row
(O(n²)) and trusted the first search hit; it filled zero titles. This one builds the
title|year → IMDb id index once, resolves by IMDb id when known, and otherwise searches
movie + TV with a normalised title and year check.

    python3 scripts/fill_ott.py --out data/ott_filled.json.gz
"""
import argparse
import concurrent.futures as cf
import gzip
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://api.themoviedb.org/3"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app)"
REGION = "IN"

# TMDB provider ids mapped to the names the site already uses. Anything not here is taken
# from the API's own provider_name, so a new platform shows up without this table changing.
PROVIDERS = {
    8: "Netflix", 9: "Prime Video", 119: "Prime Video", 122: "JioHotstar", 232: "ZEE5",
    237: "SonyLIV", 532: "aha", 1899: "JioHotstar", 220: "JioHotstar", 391: "Sun NXT",
    464: "Hoichoi", 457: "ManoramaMAX", 1855: "Lionsgate Play", 350: "Apple TV+",
    11: "MUBI", 192: "YouTube", 283: "Crunchyroll", 190: "JioCinema", 458: "ETV Win",
    546: "ShemarooMe", 521: "Discovery+", 501: "Voot", 212: "MX Player", 309: "Sun NXT",
    538: "Plex", 15: "Hulu", 337: "Disney+", 1898: "JioHotstar",
}

ERRORS = {}


def note(code):
    ERRORS[code] = ERRORS.get(code, 0) + 1


def key():
    for n in ("TMDB_API_KEY", "TMDB_KEY", "TMDB_TOKEN"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def get(path, params, k, timeout=30):
    params = dict(params)
    params["api_key"] = k
    url = API + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8", "ignore"))
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(2 * (a + 1))
                continue
            note(e.code)
            return None
        except Exception:
            if a == 2:
                return None
            time.sleep(1)
    return None


def norm(t):
    t = str(t or "").lower().replace("&", "and")
    t = re.sub(r"[^a-z0-9]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def norm_key(t):
    """The sheet key format: both sides stripped of articles, title|year."""
    t = norm(t)
    t = re.sub(r"\b(the|a|an)\b", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def look(imdb, k):
    if not imdb:
        return None
    f = get("/find/" + imdb, {"external_source": "imdb_id"}, k)
    if not f:
        return None
    for kind in ("movie_results", "tv_results"):
        if f.get(kind):
            return (kind.split("_")[0], f[kind][0].get("id"))
    return None


def search(title, year, k):
    """Find the TMDB record whose normalised title matches and whose year is within one."""
    want = norm(title)
    yn = int(year) if str(year).isdigit() else 0
    for kind in ("movie", "tv"):
        params = {"query": title, "include_adult": "false"}
        if yn:
            params["year" if kind == "movie" else "first_air_date_year"] = yn
        d = get(f"/search/{kind}", params, k)
        hits = (d or {}).get("results") or []
        if not hits and yn:
            hits = (get(f"/search/{kind}", {"query": title, "include_adult": "false"}, k) or {}).get("results") or []
        for r in hits[:8]:
            names = [norm(r.get("title")), norm(r.get("name")),
                     norm(r.get("original_title")), norm(r.get("original_name"))]
            if want not in names:
                continue
            ry = (r.get("release_date") or r.get("first_air_date") or "")[:4]
            if yn and ry.isdigit() and abs(int(ry) - yn) > 1:
                continue
            return (kind, r.get("id"))
    return None


def providers(tmdb_id, kind, k):
    d = get(f"/{kind}/{tmdb_id}/watch/providers", {}, k)
    if not d:
        return None
    inr = ((d.get("results") or {}).get(REGION)) or {}
    out = []
    for bucket in ("flatrate", "free", "ads"):
        for p in inr.get(bucket) or []:
            name = PROVIDERS.get(p.get("provider_id")) or p.get("provider_name")
            if name and name not in out:
                out.append(name)
    return out or None


def one(row, k):
    imdb = row.get("imdb") or ""
    hit = look(imdb, k) if imdb.startswith("tt") else None
    if not hit:
        hit = search(row.get("title") or "", row.get("year") or "", k)
    if not hit:
        return row.get("key"), None
    return row.get("key"), providers(hit[1], hit[0], k)  # hit is (kind, tmdb_id)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/ott_filled.json.gz")
    ap.add_argument("--sheet-json", default="data/ott_sheet.json.gz")
    ap.add_argument("--catalogue", default="data/wd_cast.json.gz")
    ap.add_argument("--workers", type=int, default=12)
    a = ap.parse_args()

    k = key()
    if not k:
        print("no TMDB key — skipping OTT fill (site keeps working).")
        return 0

    known = {}
    if os.path.exists(a.sheet_json):
        try:
            with gzip.open(a.sheet_json, "rt", encoding="utf-8") as f:
                known = (json.load(f) or {}).get("items") or {}
        except Exception:
            known = {}
    print(f"sheet rows: {len(known):,}")

    # IMDb id by normalised title|year, built once. The old nested scan over all 22,000 cast
    # entries per row was both quadratic and keyed on the wrong shape, so it matched nothing.
    cat = {}
    if os.path.exists(a.catalogue):
        try:
            with gzip.open(a.catalogue, "rt", encoding="utf-8") as f:
                cat = (json.load(f) or {}).get("items") or {}
        except Exception:
            cat = {}
    by_key = {}
    for imdb_id, c in cat.items():
        if not isinstance(c, dict) or not c.get("t"):
            continue
        t = norm_key(c["t"])
        y = str(c.get("y") or "")
        if t and y:
            by_key.setdefault(f"{t}|{y}", imdb_id)
    print(f"catalogue ids: {len(cat):,}, title|year index: {len(by_key):,}")

    todo = []
    for sheet_key, rec in known.items():
        if not isinstance(rec, dict) or rec.get("o"):
            continue
        title, _, year = sheet_key.rpartition("|")
        imdb = by_key.get(f"{norm_key(title)}|{year}") or ""
        todo.append({"key": sheet_key, "imdb": imdb, "title": title, "year": year})
    print(f"to look up: {len(todo):,} (with IMDb id: {sum(1 for r in todo if r['imdb']):,})")

    if not todo:
        print("nothing to do")
        return 0

    previous = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                previous = (json.load(f) or {}).get("items") or {}
        except Exception:
            previous = {}
    if previous:
        print(f"keeping {len(previous):,} previously filled titles")

    filled, done = {}, 0
    t0 = time.time()
    with cf.ThreadPoolExecutor(max_workers=max(1, a.workers)) as ex:
        futs = [ex.submit(one, row, k) for row in todo]
        for fut in cf.as_completed(futs):
            done += 1
            try:
                key_, plats = fut.result()
            except Exception:
                continue
            if plats:
                filled[key_] = {"o": plats}
            if done % 250 == 0:
                print(f"  {done:,}/{len(todo):,}  found {len(filled):,}  {time.time()-t0:.0f}s", flush=True)

    merged = dict(previous)
    merged.update(filled)
    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    tmp = a.out + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({
            "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "note": "OTT platforms from TMDB watch providers, India region.",
            "items": merged,
        }, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    os.replace(tmp, a.out)

    print(f"\nlooked up: {len(todo):,}  filled this run: {len(filled):,}  total filled: {len(merged):,}")
    if ERRORS:
        print("http errors:", ERRORS)
    print(f"gz: {os.path.getsize(a.out):,} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
