#!/usr/bin/env python3
"""gem_intents.py — build a permanent training set for Pari AI's parser.

Pari AI understands a fixed set of keywords. Indians do not speak in keywords — they say "kuch aisa jo
dimaag hila de", "koi halki si film chahiye", "aaj kuch darawni dekhna hai". Today each of those is a
miss unless someone happened to add the exact phrase to the lexicon.

So we ask a model to write the phrasings, once, and store them. What comes back is a table: this
sentence means these filters. The site loads it and matches an incoming sentence against it, so the
parser understands thousands of ways of asking without a model at runtime — which matters because the
free tier will not last forever.

Output: data/gem_intents.json.gz  {"phrases": {"<text>": {"m": [...], "g": [...], "t": [...], "min": n}}}
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.request

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
MODEL = "gemini-flash-lite-latest"

# the intents worth covering, each with the filters it should map to
INTENTS = [
    ("mood", "Calm", ["Calm"], [], [], 0),
    ("mood", "Feel-Good", ["Feel-Good"], [], [], 0),
    ("mood", "Comedy", ["Comedy"], ["Comedy"], [], 0),
    ("mood", "Emotional", ["Emotional"], [], [], 0),
    ("mood", "Thrilling", ["Thrilling"], ["Thriller"], [], 0),
    ("mood", "Horror", ["Horror"], ["Horror"], [], 0),
    ("mood", "Romantic", ["Romantic"], ["Romance"], [], 0),
    ("mood", "Mind-bending", ["Mind-bending"], ["Sci-Fi"], [], 0),
    ("mood", "Inspiring", ["Inspiring"], [], [], 0),
    ("mood", "Action", ["Action"], ["Action"], [], 0),
    ("situation", "after a breakup", ["Feel-Good", "Calm"], [], ["breakup"], 0),
    ("situation", "when studying", [], [], ["educational"], 0),
    ("situation", "when bored", ["Comedy", "Feel-Good"], [], [], 0),
    ("situation", "with family", ["Family"], ["Family"], ["family"], 0),
    ("situation", "with friends", ["Comedy"], [], [], 0),
    ("situation", "alone at night", ["Calm", "Thrilling"], [], [], 0),
    ("situation", "a rainy day", ["Romantic", "Calm"], [], [], 0),
    ("situation", "need motivation", ["Inspiring"], [], ["selfhelp"], 0),
    ("situation", "have an hour", [], [], [], 60),
    ("situation", "have two hours", [], [], [], 120),
    ("situation", "sick at home", ["Calm", "Feel-Good"], [], [], 0),
    ("language", "Gujarati", [], [], [], 0),
    ("language", "Tamil", [], [], [], 0),
    ("language", "Bengali", [], [], [], 0),
    ("language", "Telugu", [], [], [], 0),
    ("language", "Malayalam", [], [], [], 0),
    ("language", "Punjabi", [], [], [], 0),
    ("language", "Marathi", [], [], [], 0),
    ("language", "Korean", [], [], [], 0),
    ("language", "Hindi", [], [], [], 0),
]

PROMPT = """You are writing example sentences that Indian users type into a film discovery app.

Target meaning: {label}
These filters will be applied when someone types something with this meaning: {filters}

Write 30 DIFFERENT sentences that all mean this. Rules:
- Mix languages freely: English, Hindi, Hinglish, and where natural Gujarati, Tamil, Bengali, Marathi, Punjabi.
- Mix scripts: some in Latin letters, some in Devanagari, some in the regional script.
- Vary length from two words to a full sentence.
- Use how people actually type: shortcuts, no punctuation, slang. Not formal English.
- Every sentence must clearly mean the target meaning. Do not drift into other moods.
- No duplicates, no numbering, no commentary.

Reply as a JSON array of 30 strings."""


def key():
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def ask(k, prompt):
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.9, "maxOutputTokens": 2048,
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
            print(f"    HTTP {e.code}: {e.read().decode('utf-8','ignore')[:120]}")
            return None
        except Exception as e:
            print(f"    failed: {str(e)[:80]}")
            return None
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/gem_intents.json.gz")
    ap.add_argument("--per-intent", type=int, default=30)
    a = ap.parse_args()
    k = key()
    if not k:
        print("no Gemini key"); sys.exit(1)

    have = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                have = (json.load(f) or {}).get("phrases") or {}
        except Exception:
            have = {}
    print(f"already: {len(have):,} phrases")

    done_intents = set()
    for p, rec in have.items():
        if rec.get("_i"):
            done_intents.add(rec["_i"])

    added = 0
    for i, (kind, label, moods, genres, tags, minutes) in enumerate(INTENTS):
        tag_key = f"{kind}:{label}"
        if tag_key in done_intents:
            print(f"  {tag_key}: done")
            continue
        filters = {"moods": moods, "genres": genres, "tags": tags}
        if minutes:
            filters["minutes"] = minutes
        out = ask(k, PROMPT.replace("{label}", label).replace("{filters}", json.dumps(filters)))
        n = 0
        if isinstance(out, list):
            for s in out[:a.per_intent]:
                if not isinstance(s, str):
                    continue
                s = s.strip()
                if len(s) < 3 or len(s) > 90:
                    continue
                if s.lower() in have:
                    continue
                have[s.lower()] = {"m": moods, "g": genres, "t": tags,
                                   **({"min": minutes} if minutes else {}), "_i": tag_key}
                n += 1
                added += 1
        print(f"  {tag_key}: +{n}")
        time.sleep(60.0 / 14)

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "phrases": have}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"\nadded {added:,}  total {len(have):,}")


if __name__ == "__main__":
    main()
