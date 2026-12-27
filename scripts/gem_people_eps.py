#!/usr/bin/env python3
"""gem_people_eps.py — one-line episode summaries and actor descriptions, written once and kept.

Two gaps the catalogue cannot fill on its own. Seven million episodes carry a rating and nothing else,
so "S2E4" tells a reader nothing. And 928,000 people carry a name and a filmography, so an actor page
opens with a list rather than a sentence about who this person is.

Both are the kind of thing a model writes well and cheaply, and both are worth writing exactly once.
Ten rows go in a request because the free tier allows fifteen a minute, and the output is stored, so the
site never asks again.

    python3 gem_people_eps.py --what episodes --batch 3000
    python3 gem_people_eps.py --what people  --batch 2000
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.request

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
MODEL = "gemini-flash-lite-latest"
PER_REQUEST = 10
RPM = 14

EP_PROMPT = """You are writing one-line episode summaries for an Indian film and TV catalogue.

For each episode below, reply with a JSON array. One object per episode, same order, keys:
  "i" — the id given, unchanged
  "s" — one sentence, at most 100 characters, saying what happens. Be concrete. No spoilers for the ending.
  "h" — the same in simple Hinglish (Roman letters), at most 110 characters.

If you do not know the episode, write a neutral line from the series name, season and episode number.
Never invent a plot detail you are not sure of — a vague line is better than a wrong one.
JSON array only, no prose.

Episodes:
{rows}"""

PEOPLE_PROMPT = """You are writing short descriptions of people in Indian cinema for a catalogue.

For each person below, reply with a JSON array. One object per person, same order, keys:
  "i" — the id given, unchanged
  "d" — one sentence, at most 130 characters, saying who this person is and what they are known for.
  "h" — the same in simple Hinglish (Roman letters), at most 140 characters.

Use only what you are confident about from the filmography given. If you do not recognise the person,
describe them from the films listed — do not invent awards or biographical facts.
JSON array only, no prose.

People:
{rows}"""


def key():
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def ask(k, prompt):
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.5, "maxOutputTokens": 2048,
                                 "responseMimeType": "application/json"}}
    req = urllib.request.Request(API.format(model=MODEL, key=k),
                                 data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    for a in range(2):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.loads(r.read().decode("utf-8", "ignore"))
            cands = d.get("candidates") or []
            parts = ((cands[0].get("content") or {}).get("parts") or []) if cands else []
            if not parts or not parts[0].get("text"):
                print("    empty model reply", flush=True)
                return None
            return json.loads(parts[0]["text"])
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "ignore")[:110]
            if e.code in (429, 503):
                if a == 0:
                    time.sleep(8)
                    continue
                print(f"    HTTP {e.code}: {msg} — stopping this run", flush=True)
                return None
            print(f"    HTTP {e.code}: {msg}", flush=True)
            return None
        except Exception as e:
            print(f"    failed: {str(e)[:90]}", flush=True)
            return None
    return None


def load_gz(path):
    if not os.path.exists(path):
        return {}
    try:
        with gzip.open(path, "rt", encoding="utf-8") as f:
            return (json.load(f) or {}).get("items") or {}
    except Exception:
        return {}


def save_gz(path, items):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with gzip.open(path, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": items}, f, ensure_ascii=False, separators=(",", ":"))


def episodes(k, batch, out, max_seconds=4800):
    have = load_gz(out)
    print(f"already: {len(have):,} episodes")
    rows = []
    for f in sorted(os.listdir("data/ep")) if os.path.isdir("data/ep") else []:
        if not f.endswith(".json.gz"):
            continue
        try:
            with gzip.open(os.path.join("data/ep", f), "rt", encoding="utf-8") as fh:
                b = json.load(fh)
        except Exception:
            continue
        for sid, eps in b.items():
            for e in eps:
                eid = f"{sid}-{e[0]}-{e[1]}"
                if eid in have:
                    continue
                rows.append((eid, sid, e[0], e[1], e[2] if len(e) > 2 else "", e[4] if len(e) > 4 else 0))
                if len(rows) >= batch:
                    break
            if len(rows) >= batch:
                break
        if len(rows) >= batch:
            break
    print(f"this run: {len(rows):,}", flush=True)
    if not rows:
        save_gz(out, have)
        return

    added = 0
    fails = 0
    deadline = time.time() + max_seconds
    try:
        for i in range(0, len(rows), PER_REQUEST):
            if time.time() > deadline:
                print("  time limit reached — saving progress", flush=True)
                break
            chunk = rows[i:i + PER_REQUEST]
            listing = "\n".join(f'- i={c[0]} | series={c[1]} S{c[2]}E{c[3]} | {c[4]}' for c in chunk)
            out_j = ask(k, EP_PROMPT.replace("{rows}", listing))
            if isinstance(out_j, list):
                fails = 0
                ids = {c[0] for c in chunk}
                for it in out_j:
                    if not isinstance(it, dict):
                        continue
                    eid = str(it.get("i", ""))
                    if eid not in ids:
                        continue
                    rec = {}
                    s = str(it.get("s") or "").strip()
                    if s:
                        rec["s"] = s[:130]
                    h = str(it.get("h") or "").strip()
                    if h:
                        rec["h"] = h[:140]
                    if rec:
                        have[eid] = rec
                        added += 1
            else:
                fails += 1
                if fails >= 3:
                    print("  3 failed requests in a row — stopping and saving progress", flush=True)
                    break
            if i % (PER_REQUEST * 20) == 0:
                print(f"  {i + len(chunk)}/{len(rows)}  added {added}", flush=True)
            if added and (i // PER_REQUEST) % 5 == 4:
                save_gz(out, have)
            time.sleep(60.0 / RPM)
    finally:
        save_gz(out, have)
    print(f"added {added:,}  total {len(have):,}", flush=True)


def people(k, batch, out, max_seconds=4800):
    have = load_gz(out)
    print(f"already: {len(have):,} people")
    rows = []
    for f in sorted(os.listdir("data/act")) if os.path.isdir("data/act") else []:
        if not f.endswith(".json.gz"):
            continue
        try:
            with gzip.open(os.path.join("data/act", f), "rt", encoding="utf-8") as fh:
                b = json.load(fh)
        except Exception:
            continue
        for pid, rec in b.items():
            if pid in have or not isinstance(rec, list) or len(rec) < 3:
                continue
            films = [f2[1] for f2 in (rec[2] or []) if isinstance(f2, list) and len(f2) > 1][:6]
            if not films:
                continue
            rows.append((pid, rec[0], rec[1] if len(rec) > 1 else "", films))
    rows.sort(key=lambda x: -len(x[3]))
    rows = rows[:batch]
    print(f"this run: {len(rows):,}", flush=True)
    if not rows:
        save_gz(out, have)
        return

    added = 0
    fails = 0
    deadline = time.time() + max_seconds
    try:
        for i in range(0, len(rows), PER_REQUEST):
            if time.time() > deadline:
                print("  time limit reached — saving progress", flush=True)
                break
            chunk = rows[i:i + PER_REQUEST]
            listing = "\n".join(f'- i={c[0]} | {c[1]} (b.{c[2]}) | known for: {", ".join(c[3])}' for c in chunk)
            out_j = ask(k, PEOPLE_PROMPT.replace("{rows}", listing))
            if isinstance(out_j, list):
                fails = 0
                ids = {c[0] for c in chunk}
                for it in out_j:
                    if not isinstance(it, dict):
                        continue
                    pid = str(it.get("i", ""))
                    if pid not in ids:
                        continue
                    rec = {}
                    d = str(it.get("d") or "").strip()
                    if d:
                        rec["d"] = d[:160]
                    h = str(it.get("h") or "").strip()
                    if h:
                        rec["h"] = h[:170]
                    if rec:
                        have[pid] = rec
                        added += 1
            else:
                fails += 1
                if fails >= 3:
                    print("  3 failed requests in a row — stopping and saving progress", flush=True)
                    break
            if i % (PER_REQUEST * 20) == 0:
                print(f"  {i + len(chunk)}/{len(rows)}  added {added}", flush=True)
            if added and (i // PER_REQUEST) % 5 == 4:
                save_gz(out, have)
            time.sleep(60.0 / RPM)
    finally:
        save_gz(out, have)
    print(f"added {added:,}  total {len(have):,}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--what", default="episodes", choices=["episodes", "people"])
    ap.add_argument("--batch", type=int, default=3000)
    ap.add_argument("--out", default="")
    ap.add_argument("--max-seconds", type=int, default=4800)
    a = ap.parse_args()
    k = key()
    if not k:
        print("no Gemini key"); sys.exit(1)
    if a.what == "episodes":
        episodes(k, a.batch, a.out or "data/gem_eps.json.gz", a.max_seconds)
    else:
        people(k, a.batch, a.out or "data/gem_people.json.gz", a.max_seconds)


if __name__ == "__main__":
    main()
