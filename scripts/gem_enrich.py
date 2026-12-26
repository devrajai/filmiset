#!/usr/bin/env python3
"""gem_enrich.py — ask Gemini what a film is actually for.

The recommender derives moods from genres and synopsis words, which is honest but mechanical. A model
can say something the rules cannot: that a film is the one to put on when you have had a bad week, or
that it starts slow and is worth staying for. That is what makes a suggestion feel like advice.

Ten titles go in one request, because the free tier allows fifteen requests a minute and one title per
request would waste it. The reply must be JSON, and anything that does not parse is dropped rather than
guessed at — a wrong blurb on a card is worse than no blurb.

    python3 gem_enrich.py --batch 200 --out data/gem_tags.json.gz
"""
import argparse, gzip, json, os, re, sys, time, urllib.error, urllib.request

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
MODEL = "gemini-flash-lite-latest"
PER_REQUEST = 10          # titles per request
RPM = 14                  # the free tier allows fifteen a minute; stay under it

PROMPT = """You are helping an Indian film catalogue describe its titles honestly.

For each film below, reply with a JSON array. One object per film, in the same order, with exactly these keys:
  "i"  — the id given below, unchanged
  "m"  — moods, chosen only from: Comedy, Thrilling, Horror, Romantic, Emotional, Feel-Good, Mind-bending, Action, Calm, Inspiring, Family
  "s"  — the situation it suits best, one short phrase: late night, family, alone, with friends, after a breakup, study break, rainy day, weekend
  "w"  — one sentence, at most 90 characters, saying why someone should watch it. Be specific to this film. Do not use marketing language like "gripping" or "must-watch".
  "h"  — the same idea in simple Hinglish (Roman letters, how people actually speak), at most 110 characters. Not a translation of the English — say it the way a friend would.
  "c"  — content tags, chosen only from: educational, biopic, selfhelp, breakup, family, 18plus, true-story, sports, musical, political, crime-true, spiritual
  "a"  — who it is for, at most 40 characters: "kids", "teens", "adults", "family", "couples", "solo viewing"
  "x"  — one short caution at most 60 characters, only if the film has strong violence, sexual content or disturbing themes; otherwise empty string. Do not moralise, just state it.

If you do not know a film, still give your best reading from its genre and year, and keep it short.
Reply with the JSON array only. No prose, no code fences.

Films:
{films}"""


def key():
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def ask(k, films):
    body = {
        "contents": [{"parts": [{"text": PROMPT.replace("{films}", films)}]}],
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 2048,
                             "responseMimeType": "application/json"},
    }
    req = urllib.request.Request(API.format(model=MODEL, key=k),
                                 data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                d = json.loads(r.read().decode("utf-8", "ignore"))
            txt = d["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(txt)
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "ignore")[:160]
            if e.code in (429, 503):
                time.sleep(8 * (attempt + 1))
                continue
            print(f"    HTTP {e.code}: {msg}")
            return None
        except Exception as e:
            print(f"    failed: {str(e)[:90]}")
            return None
    return None


def save_tags(out_path, have):
    os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
    tmp = out_path + ".tmp"
    with gzip.open(tmp, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": have}, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, out_path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", type=int, default=1500, help="titles this run")
    ap.add_argument("--max-minutes", type=float, default=35.0, help="stop cleanly before CI timeout")
    ap.add_argument("--checkpoint-every", type=int, default=100, help="write partial progress every N added rows")
    ap.add_argument("--refill-moods", action="store_true", help="also re-enrich existing rows missing valid mood arrays")
    ap.add_argument("--out", default="data/gem_tags.json.gz")
    a = ap.parse_args()

    k = key()
    if not k:
        print("no Gemini key"); sys.exit(1)

    # what we already have, so a rerun does not redo work
    have = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                have = (json.load(f) or {}).get("items") or {}
        except Exception:
            have = {}
    print(f"already enriched: {len(have):,}")

    # candidates: most-voted first; optionally refill entries missing valid mood arrays (m)
    fresh_rows, refill_rows = [], []
    for f in sorted(os.listdir("data")):
        if f.startswith("ix_") and f.endswith(".json.gz"):
            try:
                with gzip.open(os.path.join("data", f), "rt", encoding="utf-8") as fh:
                    b = json.load(fh)
            except Exception:
                continue
            ids, titles, years, votes = (b.get("i") or [], b.get("t") or [],
                                         b.get("y") or [], b.get("v") or [])
            genres = b.get("g") or []
            for i, tid in enumerate(ids):
                key_id = str(int(str(tid).lstrip("0") or "0"))
                cur = have.get(key_id)
                entry = (votes[i] if i < len(votes) else 0, key_id,
                         titles[i] if i < len(titles) else "",
                         years[i] if i < len(years) else "",
                         (genres[i] if i < len(genres) else "") or "")
                if cur is None:
                    fresh_rows.append(entry)
                elif a.refill_moods and not (isinstance(cur, dict) and isinstance(cur.get("m"), list) and cur.get("m")):
                    refill_rows.append(entry)
    fresh_rows.sort(key=lambda x: -x[0])
    refill_rows.sort(key=lambda x: -x[0])
    # Prioritize popular rows missing moods first when --refill-moods is enabled, then unenriched rows
    rows = (refill_rows + fresh_rows) if a.refill_moods else fresh_rows
    todo = rows[:a.batch]
    print(f"candidates: refill_moods={len(refill_rows):,}  fresh={len(fresh_rows):,}  this run={len(todo):,}")

    if not todo:
        print("nothing new to enrich — exiting cleanly")
        return

    VALID_MOODS = {
        "Comedy", "Thrilling", "Horror", "Romantic", "Emotional",
        "Feel-Good", "Mind-bending", "Action", "Calm", "Inspiring", "Family",
    }
    VALID_TAGS = {
        "educational", "biopic", "selfhelp", "breakup", "family", "18plus",
        "true-story", "sports", "musical", "political", "crime-true", "spiritual",
    }

    def norm_list(raw, allowed):
        if isinstance(raw, str):
            vals = [x.strip() for x in re.split(r"[,|/]", raw)]
        elif isinstance(raw, list):
            vals = [str(x).strip() for x in raw if isinstance(x, str)]
        else:
            return []
        by_low = {v.lower(): v for v in allowed}
        out = []
        for v in vals:
            canon = by_low.get(v.lower())
            if canon and canon not in out:
                out.append(canon)
        return out[:4]

    t0 = time.monotonic()
    deadline = t0 + max(1.0, a.max_minutes) * 60.0
    added, requests, fail_streak, last_ckpt = 0, 0, 0, 0

    for start in range(0, len(todo), PER_REQUEST):
        if time.monotonic() >= deadline:
            print(f"  reached {a.max_minutes:.0f}m time budget — saving progress and exiting cleanly")
            break
        chunk = todo[start:start + PER_REQUEST]
        films = "\n".join(f'- i={c[1]} | {c[2]} ({c[3]}) | {c[4]}' for c in chunk)
        out = ask(k, films)
        requests += 1
        chunk_added = 0
        if out and isinstance(out, list):
            allowed_ids = {c[1] for c in chunk}
            for item in out:
                if not isinstance(item, dict):
                    continue
                i = str(item.get("i", "")).strip()
                if not i or i not in allowed_ids:
                    continue
                rec = dict(have.get(i)) if isinstance(have.get(i), dict) else {}
                m = norm_list(item.get("m"), VALID_MOODS)
                if m:
                    rec["m"] = m
                s = str(item.get("s") or "").strip()[:40]
                if s:
                    rec["s"] = s
                w = str(item.get("w") or "").strip()
                if w:
                    rec["w"] = w[:110]
                hh = str(item.get("h") or "").strip()
                if hh:
                    rec["h"] = hh[:130]
                c = norm_list(item.get("c"), VALID_TAGS)
                if c:
                    rec["c"] = c
                aa = str(item.get("a") or "").strip()
                if aa:
                    rec["a"] = aa[:40]
                xx = str(item.get("x") or "").strip()
                if xx:
                    rec["x"] = xx[:70]
                if rec:
                    have[i] = rec
                    added += 1
                    chunk_added += 1
        if chunk_added == 0:
            fail_streak += 1
            if fail_streak >= 8:
                print("  8 consecutive empty/failed requests — stopping cleanly to preserve progress")
                break
        else:
            fail_streak = 0

        if start % (PER_REQUEST * 10) == 0:
            elapsed = (time.monotonic() - t0) / 60.0
            print(f"  {start + len(chunk)}/{len(todo)}  added {added}  elapsed {elapsed:.1f}m")
        if a.checkpoint_every > 0 and added - last_ckpt >= a.checkpoint_every:
            save_tags(a.out, have)
            last_ckpt = added
            print(f"  checkpoint saved ({added} added, total {len(have):,})")
        time.sleep(60.0 / RPM)

    if added == 0:
        print(f"\nrequests: {requests}  added: 0 — leaving {a.out} untouched")
        return

    save_tags(a.out, have)
    print(f"\nrequests: {requests}  added: {added}  total: {len(have):,}")


if __name__ == "__main__":
    main()
