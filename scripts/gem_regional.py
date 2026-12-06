#!/usr/bin/env python3
"""gem_regional.py — fill the regional shelves a model can actually describe.

Gujarati, Bhojpuri, Marathi, Punjabi and the rest arrive from Wikidata with a title and a date and
nothing else. No genre, no cast, no synopsis — so they cannot be filtered, cannot be recommended, and
show up as a name on a card.

A model can describe these films: what kind they are, who is in them, and what happens. What it cannot
do is give a box-office figure, and asking for one produces a number that looks like data and is not.
So "verdict" here is the model's reading of how a film was received, and the site labels it as an
estimate rather than a fact. Everything else — genre, cast, synopsis — is the kind of thing it knows.

    python3 gem_regional.py --batch 2000 --out data/gem_regional.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.request

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
MODEL = "gemini-flash-lite-latest"
PER_REQUEST = 5
RPM = 14

PROMPT = """You are filling in a catalogue of Indian regional films — Gujarati, Marathi, Punjabi,
Bhojpuri, Bengali and the rest. For each film below, give what you are confident about.

Reply with a JSON array, one object per film, same order, keys:
  "i"   — the id given, unchanged
  "g"   — genres, only from: Drama, Comedy, Romance, Thriller, Action, Horror, Family, Crime, Mystery, Fantasy, Musical, Documentary, History, Sport
  "m"   — moods, only from: Comedy, Thrilling, Horror, Romantic, Emotional, Feel-Good, Mind-bending, Action, Calm, Inspiring, Family
  "c"   — up to five credited people, most prominent first, as plain names. Only names you are confident about. If unsure, give fewer.
  "d"   — the director, one name, or "" if unsure
  "s"   — one sentence about the story, at most 120 characters. If you do not know it, say what the genre implies without inventing plot.
  "h"   — the same in simple Hinglish, at most 130 characters
  "v"   — how it was received, only one of: "hit", "average", "flop", or "" if you do not know

Be conservative. An empty field is better than an invented one — this catalogue would rather show a
blank than a wrong cast list. Never invent a box-office figure.
JSON array only, no prose.

Films:
{rows}"""


def key():
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def ask(k, prompt):
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.3, "maxOutputTokens": 8192,
                                 "responseMimeType": "application/json"}}
    req = urllib.request.Request(API.format(model=MODEL, key=k),
                                 data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                d = json.loads(r.read().decode("utf-8", "ignore"))
            return json.loads(d["candidates"][0]["content"]["parts"][0]["text"])
        except urllib.error.HTTPError as e:
            if e.code in (429, 503):
                time.sleep(15 * (a + 1)); continue
            print(f"    HTTP {e.code}: {e.read().decode('utf-8','ignore')[:110]}")
            return None
        except Exception as e:
            # a truncated reply is the common failure here, and it used to be swallowed silently
            print(f"    parse failed: {str(e)[:80]}")
            return None
    return None


SOURCES = ["data/gujarati.json.gz", "data/gu_natak.json.gz"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", type=int, default=2000)
    ap.add_argument("--out", default="data/gem_regional.json.gz")
    a = ap.parse_args()
    k = key()
    if not k:
        print("no Gemini key"); sys.exit(1)

    have = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                have = (json.load(f) or {}).get("items") or {}
        except Exception:
            have = {}
    print(f"already filled: {len(have):,}")

    rows = []
    for src in SOURCES:
        if not os.path.exists(src):
            continue
        try:
            with gzip.open(src, "rt", encoding="utf-8") as f:
                items = (json.load(f) or {}).get("items") or {}
        except Exception:
            continue
        for kk, it in items.items():
            if kk in have or not it.get("t"):
                continue
            rows.append((kk, it.get("t"), it.get("y") or "", it.get("type") or "Movie"))
    print(f"this run: {min(len(rows), a.batch):,} of {len(rows):,} unfilled")

    added, reqs = 0, 0
    for i in range(0, min(len(rows), a.batch), PER_REQUEST):
        chunk = rows[i:i + PER_REQUEST]
        listing = "\n".join(f'- i={c[0]} | {c[1]} ({c[2]}) | {c[3]}' for c in chunk)
        out = ask(k, PROMPT.replace("{rows}", listing))
        reqs += 1
        if isinstance(out, list):
            ids = {c[0] for c in chunk}
            for it in out:
                if not isinstance(it, dict):
                    continue
                rid = str(it.get("i", ""))
                if rid not in ids:
                    continue
                rec = {}
                g = [x for x in (it.get("g") or []) if isinstance(x, str)][:4]
                if g:
                    rec["g"] = g
                m = [x for x in (it.get("m") or []) if isinstance(x, str)][:4]
                if m:
                    rec["m"] = m
                c = [str(x).strip() for x in (it.get("c") or []) if str(x).strip()][:5]
                if c:
                    rec["c"] = c
                d = str(it.get("d") or "").strip()
                if d:
                    rec["d"] = d[:60]
                s = str(it.get("s") or "").strip()
                if s:
                    rec["s"] = s[:150]
                h = str(it.get("h") or "").strip()
                if h:
                    rec["h"] = h[:160]
                v = str(it.get("v") or "").strip().lower()
                if v in ("hit", "average", "flop"):
                    rec["v"] = v
                if rec:
                    have[rid] = rec
                    added += 1
        if i % (PER_REQUEST * 10) == 0:
            print(f"  {i + len(chunk)}/{min(len(rows), a.batch)}  filled {added}")
        time.sleep(60.0 / RPM)

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": have}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\nrequests: {reqs}  filled: {added}  total: {len(have):,}")


if __name__ == "__main__":
    main()
