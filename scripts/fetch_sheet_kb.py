#!/usr/bin/env python3
"""fetch_sheet_kb.py — the knowledge base, edited in a spreadsheet.

The sheet is shared as anyone-with-the-link viewer, so the CSV endpoint needs no key.

Pari's answers live in a Google Sheet now. A person adds a row, a workflow picks it up, and the site has
a new answer without a deploy being written by hand. That is the whole point: the file is the product,
and the sheet is how it gets written by someone who is not a programmer.

The sheet must be readable without signing in — Share, then Anyone with the link, Viewer. The gviz CSV
endpoint is used because it needs no API key and no service account, which is one fewer thing to break.

    python3 fetch_sheet_kb.py --sheet <id> --out data/pari_kb.json.gz
"""
import argparse, csv, gzip, io, json, os, re, sys, time, urllib.request

UA = "Mozilla/5.0 (compatible; FilmiSet/1.0; +https://filmiset.vercel.app)"
GV = "https://docs.google.com/spreadsheets/d/{sid}/gviz/tq?tqx=out:csv&sheet={name}"

# the columns the sheet is expected to have, lowercased
COLS = {"question": "q", "keywords": "k", "answer": "a", "category": "cat", "status": "status"}


def fetch(url, timeout=45):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception as e:
            if a == 2:
                print(f"  fetch failed: {str(e)[:90]}")
                return None
            time.sleep(3 * (a + 1))
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheet", required=True, help="spreadsheet id")
    ap.add_argument("--name", default="Knowledge", help="tab name")
    ap.add_argument("--out", default="data/pari_kb.json.gz")
    a = ap.parse_args()

    # keep what is already there, so a sheet that fails to load never shrinks the file
    existing = []
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                existing = (json.load(f) or {}).get("items") or []
        except Exception:
            existing = []
    print(f"existing: {len(existing)}")

    raw = fetch(GV.format(sid=a.sheet, name=a.name))
    if not raw:
        print("sheet unreachable — keeping what is there"); return

    rows = list(csv.reader(io.StringIO(raw)))
    if len(rows) < 2:
        print("sheet has no data rows"); return

    hdr = [c.strip().lower() for c in rows[0]]
    idx = {}
    for i, h in enumerate(hdr):
        if h in COLS:
            idx[COLS[h]] = i
    if "q" not in idx or "a" not in idx:
        print(f"sheet needs Question and Answer columns, found: {hdr}"); return
    print(f"columns: {list(idx.keys())}")

    items, seen = [], set()
    skipped = 0
    for r in rows[1:]:
        if len(r) <= max(idx["q"], idx["a"]):
            continue
        q = (r[idx["q"]] or "").strip()
        ans = (r[idx["a"]] or "").strip()
        if not q or not ans:
            continue
        # the sheet carries an example row on purpose; it is not an answer
        status = (r[idx["status"]] if "status" in idx else "").strip().lower()
        if status == "example" or q.lower().startswith("example"):
            skipped += 1
            continue
        if q.lower() in seen:
            continue
        seen.add(q.lower())
        rec = {"q": q, "a": ans}
        if "k" in idx:
            ks = [x.strip() for x in re.split(r"[,;]", r[idx["k"]] or "") if x.strip()]
            if ks:
                rec["k"] = ks
        if "cat" in idx and (r[idx["cat"]] or "").strip():
            rec["cat"] = r[idx["cat"]].strip()
        items.append(rec)

    # anything from the sheet replaces its old version; the rest is kept
    from_sheet = {i["q"].lower() for i in items}
    kept = [e for e in existing if e.get("q", "").lower() not in from_sheet]
    merged = items + kept

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "Cinema answers. The sheet is the source; this file is what the site reads.",
                   "items": merged}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"from sheet: {len(items)}  kept from before: {len(kept)}  skipped examples: {skipped}")
    print(f"total: {len(merged)}")


if __name__ == "__main__":
    main()
