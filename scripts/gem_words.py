#!/usr/bin/env python3
"""gem_words.py — a word bank, so Pari AI can understand a sentence it has never seen.

The intent table matches whole phrasings. That works until someone writes something nobody thought of,
and then the word is simply unknown. A word bank fixes that at the level where language actually
composes: each word maps to a concept, and an unknown sentence is read by adding up what its words mean.

Two sources feed it. A model is asked for the film-adjacent vocabulary of each language, and the intent
table already written is split into its words so nothing is generated twice.

The point is durability: this is a file, not a model. It grows, it is committed, and it keeps working
after any free tier ends.

    python3 gem_words.py --out data/wordbank.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.error, urllib.request

API = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={key}"
MODEL = "gemini-flash-lite-latest"

LANGS = [
    ("Hindi", "Devanagari"), ("Gujarati", "Gujarati"), ("Marathi", "Devanagari"),
    ("Bengali", "Bengali"), ("Tamil", "Tamil"), ("Telugu", "Telugu"),
    ("Kannada", "Kannada"), ("Malayalam", "Malayalam"), ("Punjabi", "Gurmukhi"),
    ("Odia", "Odia"), ("Urdu", "Arabic"), ("Hinglish", "Latin"),
]

PROMPT = """List the words an Indian film viewer would use when asking what to watch, in {lang}.

Write them in {script} script. For each, give the Latin spelling and the concept it maps to.

Concepts must be chosen only from these lists:
  moods: Comedy, Thrilling, Horror, Romantic, Emotional, Feel-Good, Mind-bending, Action, Calm, Inspiring, Family
  genres: Comedy, Thriller, Horror, Romance, Drama, Action, Mystery, Sci-Fi, Animation, Documentary, Family, Crime, Fantasy
  tags: educational, biopic, selfhelp, breakup, family, true-story, sports, musical

Reply as a JSON array of objects, each with exactly:
  "w" — the word in {script}
  "r" — the same word in Latin letters
  "k" — one concept, in the exact spelling above
  "t" — "mood", "genre" or "tag"

Include 60 words: the common ones for happy, sad, scary, funny, love, family, alone, old, new, best,
boring, and the words people actually type. No duplicates. JSON array only, no commentary."""


def key():
    for n in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "GEMINI_KEY"):
        v = os.environ.get(n, "")
        if v:
            return v
    return ""


def ask(k, prompt):
    body = {"contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.8, "maxOutputTokens": 4096,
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
            print(f"    failed: {str(e)[:80]}")
            return None
    return None



# Words that carry no meaning on their own. Without this the harvest gave "kuch" the Calm mood because
# it appeared in "kuch calm chahiye", and every later sentence containing "kuch" would have inherited it.
STOPWORDS = set("""
a an the is are was were be been being do does did to of in on at for with and or but not no yes
i me my we our you your he she it they them this that these those some any all very just also too
kuch koi kuchh hai hain ho hoga hui hua tha thi the kya kaise konsi kaun sa si se ka ki ke ko me mein
ek do teen bahut thoda zyada aur ya par bhi nahi haan please pls plz chahiye chaiye milta milti
film films movie movies picture pictures show shows dekhna dekhni dekhu dekhun dekhne wala wali wale
karo karna karni batao bata do dedo dena dijiye bhai yaar bhaiya dost
sukun sukoon wali wala
""".split())

VALID = {"mood": "m", "genre": "g", "tag": "t"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/wordbank.json.gz")
    a = ap.parse_args()
    k = key()

    bank = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                bank = (json.load(f) or {}).get("words") or {}
        except Exception:
            bank = {}
    print(f"existing words: {len(bank):,}")

    # 1. harvest the intent table — no quota, and it is already written
    if os.path.exists("data/gem_intents.json.gz"):
        try:
            with gzip.open("data/gem_intents.json.gz", "rt", encoding="utf-8") as f:
                ph = (json.load(f) or {}).get("phrases") or {}
            n = 0
            for phrase, rec in ph.items():
                for w in phrase.split():
                    if len(w) < 3 or w in STOPWORDS:
                        continue
                    e = bank.setdefault(w, {})
                    for m in (rec.get("m") or []):
                        e.setdefault("m", [])
                        if m not in e["m"]:
                            e["m"].append(m)
                    for g in (rec.get("g") or []):
                        e.setdefault("g", [])
                        if g not in e["g"]:
                            e["g"].append(g)
                    n += 1
            print(f"harvested from intents: {n:,} word slots")
        except Exception as e:
            print("intent harvest skipped:", str(e)[:60])

    if not k:
        print("no key — writing what was harvested")
    else:
        done = set()
        for w, rec in bank.items():
            if rec.get("_l"):
                done.add(rec["_l"])
        for lang, script in LANGS:
            if lang in done:
                print(f"  {lang}: done")
                continue
            out = ask(k, PROMPT.replace("{lang}", lang).replace("{script}", script))
            n = 0
            if isinstance(out, list):
                for it in out:
                    if not isinstance(it, dict):
                        continue
                    w = str(it.get("w") or "").strip()
                    if w.lower() in STOPWORDS:
                        continue
                    kind = str(it.get("t") or "").strip().lower()
                    concept = str(it.get("k") or "").strip()
                    if not w or kind not in VALID or not concept:
                        continue
                    e = bank.setdefault(w, {})
                    bucket = VALID[kind]
                    e.setdefault(bucket, [])
                    if concept not in e[bucket]:
                        e[bucket].append(concept)
                    r = str(it.get("r") or "").strip().lower()
                    if r and len(r) > 2:
                        e.setdefault("r", r)
                        # the Latin spelling gets its own entry, so a Hinglish typist matches too
                        le = bank.setdefault(r, {})
                        le.setdefault(bucket, [])
                        if concept not in le[bucket]:
                            le[bucket].append(concept)
                    e["_l"] = lang
                    n += 1
            print(f"  {lang}: +{n}")
            time.sleep(60.0 / 14)

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "words": bank}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"\nwords in bank: {len(bank):,}")


if __name__ == "__main__":
    main()
