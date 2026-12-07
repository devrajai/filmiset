#!/usr/bin/env python3
"""gem_qa_gen.py — grow the cinema knowledge base, a little every day.

The knowledge file answers questions in zero milliseconds and costs nothing to serve, but it is only as
good as what is in it. This asks a model for more answers, every day, and appends them — so the file grows
on its own without anyone writing a row by hand.

The hard part is not generating text, it is generating text that is true. A model asked for "500 cinema
facts" will invent a director, a year and an award, and a catalogue that confidently states a wrong fact
is worse than one that says nothing. So the prompt restricts it to well-documented ground, forbids
figures it is not sure of, and every answer is kept only if it is long enough to be useful and does not
repeat a question already in the file.

    python3 gem_qa_gen.py --batch 500 --out data/pari_kb_auto.json.gz
"""
import argparse, gzip, json, os, re, sys, time, urllib.error, urllib.request

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
MODEL = "gemini-flash-lite-latest"
PER_REQUEST = 12          # Q&A per request — small enough that the reply is never truncated
RPM = 14

TOPICS = [
    "Indian cinema history, studios and landmark films",
    "Indian actors and their best-known work",
    "South Indian cinema — Tamil, Telugu, Malayalam, Kannada",
    "Gujarati cinema and Gujarati natak",
    "Marathi, Bengali, Punjabi and Bhojpuri cinema",
    "Indian film music — composers, singers, lyricists",
    "Hollywood and world cinema — directors and landmark films",
    "Anime, K-drama and international series",
    "Indian web series and streaming platforms",
    "film terms, awards, festivals and how the industry works",
]

PROMPT = """You are writing entries for a film catalogue's offline answer file, for Indian users.

Topic: {topic}

Write {n} question-and-answer pairs about this topic. Reply as a JSON array, each object with:
  "q" — a question someone would actually type, in Hinglish or English, under 90 characters
  "k" — 4-6 lowercase keywords for matching, no duplicates within the entry
  "a" — the answer, 1-3 sentences, under 260 characters, in Hinglish

Rules, and they matter more than the count:
- Only write what is well documented. If you are not certain of a year, a name or an award, do not use it.
- Never invent a box-office figure, a budget, a collection or a viewership number. They are rarely public
  and a wrong figure is worse than none.
- Prefer the specific and checkable over the general: a named film, a named person, a named studio.
- Do not repeat a question you have already written in this batch.
- If you can only write 8 good ones, write 8. A short list of true answers beats a long list of guesses.

JSON array only, no prose."""


def key():
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def ask(k, prompt):
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.85, "maxOutputTokens": 4096,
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
            print(f"    parse failed: {str(e)[:80]}")
            return None
    return None


def norm(s):
    return re.sub(r"\s+", " ", str(s or "").lower().strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", type=int, default=500)
    ap.add_argument("--out", default="data/pari_kb_auto.json.gz")
    a = ap.parse_args()
    k = key()
    if not k:
        print("no Gemini key"); sys.exit(1)

    # everything already known, so a new batch never repeats it
    known = set()
    for path in ("data/pari_kb.json.gz", a.out):
        if not os.path.exists(path):
            continue
        try:
            with gzip.open(path, "rt", encoding="utf-8") as f:
                for it in (json.load(f) or {}).get("items") or []:
                    known.add(norm(it.get("q")))
        except Exception:
            pass
    print(f"already known: {len(known):,} questions")

    items = []
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                items = (json.load(f) or {}).get("items") or []
        except Exception:
            items = []

    added, reqs, topic_i, empty_streak = 0, 0, 0, 0
    while added < a.batch and reqs < 80:
        topic = TOPICS[topic_i % len(TOPICS)]
        topic_i += 1
        out = ask(k, PROMPT.replace("{topic}", topic).replace("{n}", str(PER_REQUEST)))
        reqs += 1
        n = 0
        if isinstance(out, list):
            for it in out:
                if not isinstance(it, dict):
                    continue
                q = str(it.get("q") or "").strip()
                ans = str(it.get("a") or "").strip()
                if len(q) < 8 or len(ans) < 40:
                    continue
                if norm(q) in known:
                    continue
                # a figure that looks invented is the failure mode this exists to avoid
                if re.search(r"₹\s*\d+\s*(crore|lakh)", ans, re.I) and not re.search(r"award|awarded", ans, re.I):
                    continue
                rec = {"q": q[:140], "a": ans[:300], "cat": topic.split(",")[0][:40], "auto": True}
                kw = [str(x).strip().lower() for x in (it.get("k") or []) if str(x).strip()][:6]
                if kw:
                    rec["k"] = kw
                items.append(rec)
                known.add(norm(q))
                n += 1
                added += 1
        print(f"  {topic[:44]:46s} +{n}")
        # a model that returns nothing twice is not going to start, and hammering it for eighty
        # requests wastes the daily quota on nothing
        empty_streak = empty_streak + 1 if n == 0 else 0
        if empty_streak >= 3:
            print("  three empty replies — stopping rather than burning the quota")
            break
        time.sleep(60.0 / RPM)

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "note": "Generated and filtered. Every entry passed the length and duplicate checks.",
                   "items": items}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\nrequests: {reqs}  added: {added}  total auto: {len(items):,}")

    # push the new ones to the sheet, if a webhook is configured
    hook = os.environ.get("SHEET_WEBHOOK", "").strip()
    if hook and added:
        batch = items[-added:]
        payload = {
            "token": os.environ.get("SHEET_TOKEN", ""),
            "rows": [{"q": r.get("q"), "k": ", ".join(r.get("k", [])),
                      "a": r.get("a"), "cat": r.get("cat", "Auto")} for r in batch],
        }
        req = urllib.request.Request(hook, data=json.dumps(payload).encode(),
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                print("sheet:", resp.read().decode("utf-8", "ignore")[:160])
        except Exception as e:
            print(f"sheet push failed: {str(e)[:110]}")
    elif not hook:
        print("no SHEET_WEBHOOK set — rows stay in the file only")


if __name__ == "__main__":
    main()
