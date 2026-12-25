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

# What the file should eventually hold, per subject. The generator reads the gap before it writes anything,
# so a topic that is already covered stops being asked about and a thin one gets the run's attention.
# Without this the model happily writes three hundred questions about Sholay and none about Bhojpuri.
TOPICS = [
    {"name": "Hindi films/actors", "target": 400,
     "keys": ["bollywood", "hindi", "shah rukh", "salman", "aamir", "amitabh", "akshay", "ranbir",
              "alia", "deepika", "hrithik", "ajay", "kareena", "kajol", "srk"],
     "brief": "Hindi cinema: 1970s-90s cult films and character actors, then 2000s-2026 thrillers, "
              "comedy franchises, and actors like Pankaj Tripathi, Manoj Bajpayee, Tabu, Irrfan Khan"},
    {"name": "South Indian", "target": 300,
     "keys": ["tamil", "telugu", "malayalam", "kannada", "south", "rajinikanth", "kamal", "mammootty",
              "mohanlal", "prabhas", "allu arjun", "fahadh", "dulquer", "vijay", "suriya"],
     "brief": "Malayalam realism and thrillers; Tamil, Telugu and Kannada blockbusters; stars from "
              "Rajinikanth and Kamal Haasan to Fahadh Faasil, Rishab Shetty and Nani"},
    {"name": "Hollywood/world", "target": 250,
     "keys": ["hollywood", "oscar", "nolan", "spielberg", "scorsese", "tarantino", "dicaprio",
              "french", "iranian", "world cinema", "kubrick", "fincher"],
     "brief": "Classic and modern Hollywood — sci-fi, crime, Oscar winners; plus world cinema from "
              "Iran, France, Japan, Korea and Latin America"},
    {"name": "Gujarati + natak", "target": 200,
     "keys": ["gujarati", "natak", "dhollywood", "malhar", "pratik gandhi", "siddharth randeria",
              "gujjubhai", "hellaro", "vash", "chhello"],
     "brief": "Urban Gujarati cinema 2012-2026 and Gujarati natak — the plays, the actors and the "
              "theatre circuit, which almost no catalogue covers"},
    {"name": "Marathi/Bengali/Punjabi", "target": 200,
     "keys": ["marathi", "bengali", "punjabi", "bhojpuri", "kannada", "odia", "assamese", "tollygunge"],
     "brief": "Marathi, Bengali, Punjabi, Bhojpuri and Odia cinema — the films, the actors and what "
              "each industry is known for"},
    {"name": "Music/composers", "target": 150,
     "keys": ["music", "composer", "singer", "lyricist", "rahman", "ilaiyaraaja", "lata", "kishore",
              "rafi", "arijit", "song", "playback"],
     "brief": "Indian film music — composers, playback singers and lyricists, and the songs that "
              "defined an era"},
    {"name": "Anime/K-drama", "target": 150,
     "keys": ["anime", "k-drama", "kdrama", "korean", "japanese", "ghibli", "manga", "kdrama"],
     "brief": "Anime and Korean drama for an Indian audience — the entry points, the classics and the "
              "ones people actually finish"},
    {"name": "Web series", "target": 150,
     "keys": ["web series", "series", "ott", "netflix", "prime", "hotstar", "zee5", "sonyliv",
              "streaming", "season"],
     "brief": "Indian web series and the streaming platforms — what to start with, what holds up, and "
              "which platform carries what"},
    {"name": "Directors", "target": 150,
     "keys": ["director", "filmmaker", "ray", "guru dutt", "bansali", "rajkumar", "hitchcock",
              "kurosawa", "anand", "hirani"],
     "brief": "Directors — Indian and international, their signatures, their best work and how they "
              "changed the form"},
    {"name": "Awards/festivals", "target": 100,
     "keys": ["award", "oscar", "national award", "filmfare", "festival", "cannes", "palme",
              "phalke", "jury"],
     "brief": "Awards and festivals — what each one is, how it is decided, and who has won it"},
    {"name": "Mood/situation", "target": 200,
     "keys": ["akela", "calm", "feel", "mood", "family", "friends", "breakup", "bore", "rain",
              "motivat", "sad", "happy", "comfort"],
     "brief": "What to watch when — after a breakup, with family, alone at night, when bored, when "
              "you need something to lift you"},
    {"name": "History/terms", "target": 150,
     "keys": ["history", "first", "silent", "talkie", "masala", "parallel", "new wave", "studio",
              "production house", "box office"],
     "brief": "Indian cinema history and the vocabulary — the firsts, the movements, the studios, and "
              "terms like masala, parallel cinema and the 100-crore club"},
]

# A single film or actor should not own the file. Three answers about Sholay is plenty; the fourth is
# the generator repeating itself in a way the duplicate check cannot see, because the questions differ.
ENTITY_CAP = 3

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

    # both files together, because the gap is measured against everything the site can answer
    all_items = []
    for path in ("data/pari_kb.json.gz", a.out):
        if not os.path.exists(path):
            continue
        try:
            with gzip.open(path, "rt", encoding="utf-8") as f:
                all_items.extend((json.load(f) or {}).get("items") or [])
        except Exception:
            pass

    items = []
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                items = (json.load(f) or {}).get("items") or []
        except Exception:
            items = []

    # ---- where the file is thin, per subject ----
    def classify(item):
        hay = (str(item.get("q", "")) + " " + str(item.get("cat", "")) + " "
               + " ".join(item.get("k", []) or []) + " " + str(item.get("a", ""))[:120]).lower()
        for t in TOPICS:
            for k in t["keys"]:
                if k in hay:
                    return t["name"]
        return None

    counts = {t["name"]: 0 for t in TOPICS}
    for it in all_items:
        c = classify(it)
        if c:
            counts[c] += 1

    gaps = sorted(
        [{"t": t, "have": counts[t["name"]], "need": max(0, t["target"] - counts[t["name"]])} for t in TOPICS],
        key=lambda x: -x["need"]
    )

    print("\ntopic gaps:")
    for g in gaps:
        if g["need"] > 0:
            print(f"  {g['t']['name'][:28]:30s} {g['have']:4d}/{g['t']['target']:<4d}  need {g['need']:4d}")
        else:
            print(f"  {g['t']['name'][:28]:30s} {g['have']:4d}/{g['t']['target']:<4d}  full")

    # a name that already owns three answers does not get a fourth
    def entities(text):
        return {m.group(0).lower() for m in re.finditer(r"\b[A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]{2,})?\b", str(text or ""))}
    ent_count = {}
    for it in all_items:
        for e in entities(it.get("q")):
            ent_count[e] = ent_count.get(e, 0) + 1

    added, reqs, empty_streak = 0, 0, 0
    pool = [g for g in gaps if g["need"] > 0]
    if not pool:
        print("\nevery topic is at target — nothing to generate")
        return

    while added < a.batch and reqs < 80:
        if not pool:
            print("\nall gaps closed for this run")
            break
        g = pool[0]
        topic = g["t"]
        reqs += 1
        out = ask(k, PROMPT.replace("{topic}", topic["brief"]).replace("{n}", str(PER_REQUEST)))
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
                # a film or actor that already has three answers does not get a fourth
                ents = entities(q)
                if any(ent_count.get(e, 0) >= ENTITY_CAP for e in ents):
                    continue
                # a figure that looks invented is the failure mode this exists to avoid
                if re.search(r"₹\s*\d+\s*(crore|lakh)", ans, re.I) and not re.search(r"award|awarded", ans, re.I):
                    continue
                rec = {"q": q[:140], "a": ans[:300], "auto": True}
                kw = [str(x).strip().lower() for x in (it.get("k") or []) if str(x).strip()][:6]
                if kw:
                    rec["k"] = kw
                # filed by what it is about, not by what was asked for
                rec["cat"] = classify(rec) or topic["name"]
                items.append(rec)
                all_items.append(rec)
                known.add(norm(q))
                for e in ents:
                    ent_count[e] = ent_count.get(e, 0) + 1
                n += 1
                added += 1
                g["need"] -= 1
        print(f"  {topic['name'][:30]:32s} +{n}  (need {max(0, g['need'])})")

        empty_streak = empty_streak + 1 if n == 0 else 0
        if empty_streak >= 3:
            print("  three empty replies — stopping rather than burning the quota")
            break
        # the fullest gap first, so a run spends its quota where the file is thinnest
        pool = sorted([p for p in pool if p["need"] > 0], key=lambda x: -x["need"])
        time.sleep(60.0 / RPM)

    if added == 0 and os.path.exists(a.out):
        print(f"\nrequests: {reqs}  added: 0  total auto: {len(items):,} (file unchanged)")
        return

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
