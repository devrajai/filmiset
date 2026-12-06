#!/usr/bin/env python3
"""fetch_learned.py — the phrases visitors taught Pari, shared back to everyone.

Everything Pari picks up stays on the device, so the same gap gets closed again by every person who hits
it. The fix is a round trip: the site exports what it learned as a CSV, a person pastes it into the
Learned tab of the knowledge sheet, and this turns that tab into a file every visitor loads.

Nothing is automatic from the browser — the export is a deliberate act, and it carries only the phrases
the person taught. Their watchlist, ratings and history never leave the device.
"""
import argparse, csv, gzip, io, json, os, re, time, urllib.request

UA = "Mozilla/5.0 (compatible; FilmiSet/1.0; +https://filmiset.vercel.app)"
GV = "https://docs.google.com/spreadsheets/d/{sid}/gviz/tq?tqx=out:csv&sheet={name}"


def fetch(url, timeout=45):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception:
            if a == 2:
                return None
            time.sleep(3 * (a + 1))
    return None


def split(s):
    return [x.strip() for x in re.split(r"[|,;]", s or "") if x.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheet", required=True)
    ap.add_argument("--name", default="Learned")
    ap.add_argument("--out", default="data/pari_learned.json.gz")
    ap.add_argument("--min-seen", type=int, default=1)
    a = ap.parse_args()

    raw = fetch(GV.format(sid=a.sheet, name=a.name))
    if not raw:
        print("learned tab unreachable — keeping what is there"); return

    rows = list(csv.reader(io.StringIO(raw)))
    if len(rows) < 2:
        print("no rows yet"); return

    hdr = [c.strip().lower() for c in rows[0]]
    idx = {h: i for i, h in enumerate(hdr)}
    if "phrase" not in idx:
        print(f"needs a Phrase column, found: {hdr}"); return

    items = {}
    for r in rows[1:]:
        if len(r) <= idx["phrase"]:
            continue
        phrase = (r[idx["phrase"]] or "").strip().lower()
        if not phrase:
            continue
        try:
            seen = int((r[idx.get("times seen", -1)] if "times seen" in idx and len(r) > idx["times seen"] else 1) or 1)
        except Exception:
            seen = 1
        if seen < a.min_seen:
            continue
        rec = {}
        if "moods" in idx and len(r) > idx["moods"]:
            m = split(r[idx["moods"]])
            if m: rec["m"] = m
        if "genres" in idx and len(r) > idx["genres"]:
            g = split(r[idx["genres"]])
            if g: rec["g"] = g
        if "tags" in idx and len(r) > idx["tags"]:
            t = split(r[idx["tags"]])
            if t: rec["t"] = t
        if "minutes" in idx and len(r) > idx["minutes"]:
            try:
                v = int(float(r[idx["minutes"]]))
                if v: rec["min"] = v
            except Exception:
                pass
        if "language" in idx and len(r) > idx["language"]:
            lang = (r[idx["language"]] or "").strip()
            if lang: rec["lang"] = lang
        if rec:
            items[phrase] = rec

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "Phrases visitors taught Pari and chose to share.",
                   "items": items}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"phrases: {len(items)}")
    for k in list(items)[:5]:
        print(f"  {k[:44]:46s} {json.dumps(items[k], ensure_ascii=False)[:60]}")


if __name__ == "__main__":
    main()
