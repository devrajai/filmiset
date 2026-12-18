#!/usr/bin/env python3
"""fill_ott.py — ask TMDB where each title is actually streaming in India.

Five thousand titles in the master sheet have no OTT platform, so an Indian film carried only on ZEE5 or
aha looks unavailable. TMDB knows, through the watch-providers endpoint, keyed by its own id — which the
catalogue already stores from the earlier enrichment.

Two calls per title: /find to get the TMDB id from the IMDb id, then /movie/{id}/watch/providers for the
India region. Flatrate first (subscription), then free, then ads — a paid subscription is what "available
on Netflix" means, and the other two are worth naming separately rather than blurring together.

    python3 fill_ott.py --out data/ott_filled.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

API = "https://api.themoviedb.org/3"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app)"
REGION = "IN"

# TMDB provider ids mapped to the names the site already uses. Anything not here is taken from the API's
# own provider_name, so a new platform shows up without this table being edited.
PROVIDERS = {
    8: "Netflix", 119: "Prime Video", 122: "JioHotstar", 232: "ZEE5", 237: "SonyLIV",
    532: "aha", 1899: "JioHotstar", 220: "JioHotstar", 391: "Sun NXT", 464: "Hoichoi",
    457: "ManoramaMAX", 1855: "Lionsgate Play", 350: "Apple TV", 11: "MUBI",
    192: "YouTube", 283: "Crunchyroll", 190: "JioCinema", 458: "ETV Win",
    546: "ShemarooMe", 521: "Discovery+", 501: "Voot", 212: "MX Player",
    309: "Sun NXT", 538: "Plex", 15: "Hulu", 337: "Disney+", 1898: "JioHotstar",
}


def key():
    for n in ("TMDB_API_KEY", "TMDB_KEY", "TMDB_TOKEN"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


ERRORS = {}


def note(code):
    ERRORS[code] = ERRORS.get(code, 0) + 1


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
                time.sleep(2 * (a + 1)); continue
            note(e.code)
            return None
        except Exception:
            if a == 2:
                return None
            time.sleep(1)
    return None


def look(imdb, k):
    f = get("/find/" + imdb, {"external_source": "imdb_id"}, k)
    if not f:
        return None
    for kind in ("movie_results", "tv_results"):
        if f.get(kind):
            return (kind.split("_")[0], f[kind][0].get("id"))
    return None


def providers(tmdb_id, kind, k):
    d = get(f"/{kind}/{tmdb_id}/watch/providers", {}, k)
    if not d:
        return None
    inr = ((d.get("results") or {}).get(REGION)) or {}
    out = []
    for bucket in ("flatrate", "free", "ads"):
        for p in (inr.get(bucket) or []):
            name = PROVIDERS.get(p.get("provider_id")) or p.get("provider_name")
            if name and name not in out:
                out.append(name)
    return out or None


def search(title, year, k):
    params = {"query": title}
    if year:
        params["year"] = year
    d = get("/search/multi", params, k)
    if not d:
        return None
    for r in (d.get("results") or []):
        kind = r.get("media_type")
        if kind in ("movie", "tv"):
            # the year has to agree, or a remake gets the wrong platforms
            got = (r.get("release_date") or r.get("first_air_date") or "")[:4]
            if year and got and got != year:
                continue
            return (kind, r.get("id"))
    return None


def one(row, k):
    imdb = (row.get("imdb") or "").strip()
    hit = None
    # an empty id made the URL /find/ and got a 404; only call it when there is something to find
    if imdb.startswith("tt"):
        hit = look(imdb, k)
    if not hit:
        hit = search(row.get("title") or "", row.get("year") or "", k)
    if not hit:
        return row.get("key"), None
    return row.get("key"), providers(hit[0], hit[1], k)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/ott_filled.json.gz")
    ap.add_argument("--sheet-json", default="data/ott_sheet.json.gz")
    ap.add_argument("--catalogue", default="data/wd_cast.json.gz")
    ap.add_argument("--workers", type=int, default=12)
    a = ap.parse_args()

    k = key()
    if not k:
        print("no TMDB key"); sys.exit(1)

    # what the sheet already knows
    known = {}
    if os.path.exists(a.sheet_json):
        try:
            with gzip.open(a.sheet_json, "rt", encoding="utf-8") as f:
                known = (json.load(f) or {}).get("items") or {}
        except Exception:
            known = {}
    print(f"sheet rows: {len(known):,}")

    # titles with no platform yet, and an IMDb id to look them up by
    cat = {}
    if os.path.exists(a.catalogue):
        try:
            with gzip.open(a.catalogue, "rt", encoding="utf-8") as f:
                cat = (json.load(f) or {}).get("items") or {}
        except Exception:
            cat = {}
    print(f"catalogue ids: {len(cat):,}")

    todo = []
    for key_, rec in known.items():
        if rec.get("o"):
            continue
        title, _, year = key_.rpartition("|")
        imdb = ""
        for cand, c in cat.items():
            if c.get("y") and str(c["y"]) == year and str(c.get("t", "")).lower() == title:
                imdb = cand
                break
        todo.append({"key": key_, "imdb": imdb, "title": title, "year": year})
    print(f"to look up: {len(todo):,}")

    if not todo:
        print("nothing to do"); return

    filled, done = {}, 0
    with ThreadPoolExecutor(max_workers=a.workers) as ex:
        futs = [ex.submit(one, row, k) for row in todo]
        for fut in as_completed(futs):
            done += 1
            key_, plats = fut.result()
            if plats:
                filled[key_] = {"o": plats}
            if done % 250 == 0:
                print(f"  {done:,}/{len(todo):,}  found {len(filled):,}")

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "OTT platforms from TMDB watch providers, India region.",
                   "items": filled}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\nlooked up: {len(todo):,}  filled: {len(filled):,}")
    if ERRORS:
        print("http errors:", ERRORS)
    print(f"gz: {os.path.getsize(a.out):,} bytes")


if __name__ == "__main__":
    main()
