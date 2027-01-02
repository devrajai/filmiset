#!/usr/bin/env python3
"""infer_language.py — work out a title's language from the people in it.

Half the catalogue has no language: 413,040 of 832,677. IMDb's akas file covers the other half and
nothing else does. But Indian cinema is organised by industry, and an industry is a pool of people —
an actor who has made forty Tamil films and no Hindi ones is a Tamil actor, and a film with five of
them in the cast is a Tamil film.

So this builds a language profile for each person from the titles whose language we already know, then
asks what the cast of an unknown title says about it. It only writes a language when the evidence is
clear: at least three of the top credited people must agree, they must be a clear majority of those
with any profile at all, and they must outnumber the runner-up.

    python3 infer_language.py --out data/lang_inferred.json.gz
"""
import argparse, gzip, json, os, sys, time, urllib.request
from collections import Counter, defaultdict

ACT = "https://filmiset-act.pages.dev"
EP = "https://filmiset-ep.pages.dev"
DATA = "https://filmiset-data.pages.dev"
UA = "FilmiSet/1.0 (https://filmiset.vercel.app; language inference) python-urllib"
BUCKETS = ["ab", "cd", "ef", "gh", "ij", "kl", "mn", "op", "qr", "st", "uv", "wx", "yz", "num"]


def fetch(url, timeout=90):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if a == 2:
                return None
            time.sleep(2 * (a + 1))
    return None


def gz(url):
    raw = fetch(url)
    if not raw:
        return None
    try:
        return json.loads(gzip.decompress(raw).decode("utf-8"))
    except Exception:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/lang_inferred.json.gz")
    ap.add_argument("--min-votes", type=int, default=3)
    ap.add_argument("--min-share", type=float, default=0.6)
    a = ap.parse_args()

    print("known languages…")
    lang_raw = gz(f"{EP}/lang.json.gz") or {}
    lang_src = lang_raw.get("byId") if isinstance(lang_raw, dict) and isinstance(lang_raw.get("byId"), dict) else lang_raw
    lang = {}
    if isinstance(lang_src, dict):
        for k, v in lang_src.items():
            if not v: continue
            nk = str(k).lower().removeprefix("tt").lstrip("0") or "0"
            lang[nk] = v
    print(f"  {len(lang):,} titles have a language")
    if not lang:
        print("no known languages loaded — keeping existing output")
        return

    print("catalogue…")
    all_ids = set()
    for b in BUCKETS:
        d = gz(f"{DATA}/ix_{b}.json.gz")
        if not d:
            continue
        for tid in (d.get("i") or []):
            all_ids.add(str(tid).lower().removeprefix("tt").lstrip("0") or "0")
    print(f"  {len(all_ids):,} titles")

    print("cast…")
    title_cast = {}
    person_films = defaultdict(list)
    for i in range(100):
        d = gz(f"{ACT}/cast/cast_{i:02d}.json.gz")
        if not d:
            continue
        for tid, people in d.items():
            ntid = str(tid).lower().removeprefix("tt").lstrip("0") or "0"
            ids = []
            for p in people[:8]:
                pid = p[0] if isinstance(p, list) else p
                if pid:
                    ids.append(str(pid))
                    person_films[str(pid)].append(ntid)
            if ids:
                title_cast[ntid] = ids
        if i % 25 == 0:
            print(f"  bucket {i}/100")

    print("person profiles…")
    person_lang = {}
    for pid, films in person_films.items():
        c = Counter()
        for t in films:
            l = lang.get(t)
            if l:
                c[l] += 1
        if c:
            top, n = c.most_common(1)[0]
            total = sum(c.values())
            # a clear specialism, not a guess from one film
            if n >= 3 and n / total >= 0.5:
                person_lang[pid] = top
    print(f"  {len(person_lang):,} people have a confident language")

    print("inferring…")
    out = {}
    for tid, cast in title_cast.items():
        if lang.get(tid):
            continue
        votes = Counter()
        for pid in cast:
            l = person_lang.get(pid)
            if l:
                votes[l] += 1
        if not votes:
            continue
        top, n = votes.most_common(1)[0]
        total = sum(votes.values())
        runner = votes.most_common(2)[1][1] if len(votes) > 1 else 0
        if n >= a.min_votes and n / total >= a.min_share and n > runner:
            out[tid] = {"l": top, "n": n, "of": total}

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": out}, f, ensure_ascii=False, separators=(",", ":"))

    covered = len(lang) + len(out)
    print(f"\ninferred {len(out):,} languages")
    print(f"coverage: {len(lang):,} -> {covered:,} of {len(all_ids):,} "
          f"({covered * 100 // max(1, len(all_ids))}%)")
    dist = Counter(v["l"] for v in out.values())
    for l, n in dist.most_common(12):
        print(f"  {l:6s} {n:,}")


if __name__ == "__main__":
    main()
