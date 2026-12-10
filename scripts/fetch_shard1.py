#!/usr/bin/env python3
"""fetch_shard1.py — the OTT platforms for titles the catalogue already has.

Six platforms in the catalogue return nothing: ZEE5, SonyLIV, aha, Sun NXT, Hoichoi, ManoramaMAX. The
reason is that the source that fills "available on" knows the big global services and little else, so an
Indian film carried only on ZEE5 looks unavailable.

The master catalogue sheet carries an OTT Platforms column filled in by hand, which is exactly the gap.
This pulls it and writes a small file keyed by normalised title and year, so the site can merge it into
rows that already exist rather than adding duplicates.

    python3 fetch_shard1.py --out data/ott_sheet.json.gz
"""
import argparse, csv, gzip, io, json, os, re, sys, time, urllib.request

SHEET = "1xMUhlRF2iKVUPXBk2KnCcmI3uUBcPj4pEWEurdNkWj0"
TAB = "All Titles"
GV = "https://docs.google.com/spreadsheets/d/{sid}/gviz/tq?tqx=out:csv&sheet={tab}"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app) python-urllib"

# the names the site uses, so a sheet value maps onto a platform the UI already knows
CANON = {
    "netflix": "Netflix", "prime video": "Prime Video", "amazon prime": "Prime Video",
    "prime": "Prime Video", "jiohotstar": "JioHotstar", "hotstar": "JioHotstar",
    "disney+ hotstar": "JioHotstar", "zee5": "ZEE5", "sonyliv": "SonyLIV",
    "aha": "aha", "sun nxt": "Sun NXT", "hoichoi": "Hoichoi",
    "manoramamax": "ManoramaMAX", "lionsgate play": "Lionsgate Play",
    "apple tv": "Apple TV", "mubi": "MUBI", "youtube": "YouTube",
    "jiocinema": "JioCinema", "etv win": "ETV Win", "shemaroome": "ShemarooMe",
    "shemaroo": "ShemarooMe", "discovery+": "Discovery+", "voot": "Voot",
    "mx player": "MX Player", "chaupal": "Chaupal", "stage": "Stage",
    "apple tv+": "Apple TV", "crunchyroll": "Crunchyroll",
    # "theatrical" is a release channel, not a platform, so it is deliberately left unmapped
}


def norm(s):
    s = str(s or "").lower().replace("&", "and")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    s = re.sub(r"\b(the|a|an)\b", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def fetch(url, timeout=90):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception as e:
            if a == 2:
                print(f"  fetch failed: {str(e)[:100]}")
                return None
            time.sleep(4 * (a + 1))
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/ott_sheet.json.gz")
    a = ap.parse_args()

    raw = fetch(GV.format(sid=SHEET, tab=TAB.replace(" ", "%20")))
    if not raw:
        print("sheet unreachable"); sys.exit(1)

    rows = list(csv.reader(io.StringIO(raw)))
    if len(rows) < 2:
        print("no rows"); sys.exit(1)

    hdr = [c.strip().lower() for c in rows[0]]
    idx = {h: i for i, h in enumerate(hdr)}
    need = ["title", "year"]
    for n in need:
        if n not in idx:
            print(f"missing column: {n} — found {hdr}"); sys.exit(1)

    out = {}
    withott = 0
    unknown = {}

    for r in rows[1:]:
        if len(r) <= idx["title"]:
            continue
        title = (r[idx["title"]] or "").strip()
        if not title:
            continue
        try:
            year = int((r[idx["year"]] or "0").strip()[:4])
        except Exception:
            year = 0

        rec = {}
        if "ott platforms" in idx and len(r) > idx["ott platforms"]:
            plats = []
            for p in re.split(r"[,/|]", r[idx["ott platforms"]] or ""):
                p = p.strip()
                if not p:
                    continue
                key = p.lower()
                mapped = CANON.get(key)
                if mapped:
                    if mapped not in plats:
                        plats.append(mapped)
                else:
                    unknown[key] = unknown.get(key, 0) + 1
            if plats:
                rec["o"] = plats
                withott += 1

        if "moods" in idx and len(r) > idx["moods"]:
            m = [x.strip() for x in re.split(r"[,/|]", r[idx["moods"]] or "") if x.strip()]
            if m:
                rec["m"] = m[:4]
        if "genres" in idx and len(r) > idx["genres"]:
            g = [x.strip() for x in re.split(r"[,/|]", r[idx["genres"]] or "") if x.strip()]
            if g:
                rec["g"] = g[:4]
        if "runtime" in idx and len(r) > idx["runtime"]:
            try:
                v = int(float(r[idx["runtime"]]))
                if v:
                    rec["rt"] = v
            except Exception:
                pass
        if "age cert" in idx and len(r) > idx["age cert"]:
            c = (r[idx["age cert"]] or "").strip()
            if c:
                rec["c"] = c

        if rec:
            out[f"{norm(title)}|{year}"] = rec

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "OTT platforms, moods and runtimes from the master catalogue sheet. Keyed by normalised title and year.",
                   "items": out}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"rows read: {len(rows)-1:,}")
    print(f"titles with data: {len(out):,}")
    print(f"with OTT platforms: {withott:,}")
    print(f"gz: {os.path.getsize(a.out):,} bytes")
    if unknown:
        print("unmapped platform names:")
        for k, n in sorted(unknown.items(), key=lambda x: -x[1])[:10]:
            print(f"  {k[:34]:36s} {n}")


if __name__ == "__main__":
    main()
