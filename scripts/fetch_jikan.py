#!/usr/bin/env python3
"""fetch_jikan.py — anime catalogue from Jikan (MyAnimeList), free, no API key.

Writes data/jikan.json, which the website merges with the other sources.
Jikan allows ~3 requests/second, so we sleep between calls.

    python3 scripts/fetch_jikan.py
"""
import argparse, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

API = "https://api.jikan.moe/v4"
OUT = "data/jikan.json"
UA = "FilmiSetBot/1.0 (https://github.com/devrajai/filmiset)"

MOOD_MAP = [("comedy", "Comedy"), ("drama", "Emotional"), ("action", "Action"),
            ("thriller", "Thriller"), ("mystery", "Mystery"), ("romance", "Romantic"),
            ("horror", "Horror"), ("music", "Feel-Good"), ("family", "Family"),
            ("adventure", "Action"), ("fantasy", "Action"), ("sci-fi", "Action"),
            ("sports", "Feel-Good"), ("slice of life", "Family")]


def get(path, params=None):
    url = API + path + ("?" + urllib.parse.urlencode(params) if params else "")
    for attempt in range(2):
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < 1:
                print(f"  ! HTTP {e.code} on {path} — retrying in 2s", file=sys.stderr)
                time.sleep(2.0)
                continue
            raise
        except Exception:
            if attempt < 1:
                time.sleep(2.0)
                continue
            raise


def moods(genres):
    out = []
    for g in genres:
        gl = g.lower()
        for frag, mood in MOOD_MAP:
            if frag in gl and mood not in out:
                out.append(mood)
    return out[:3]


def row(a):
    title = a.get("title_english") or a.get("title") or ""
    if not title:
        return None
    genres = [g.get("name") for g in (a.get("genres") or []) if g.get("name")][:3]
    if not genres:
        genres = [g.get("name") for g in (a.get("themes") or []) if g.get("name")][:3] or ["Animation"]
    date = ((a.get("aired") or {}).get("from") or "")[:10]
    studios = [s.get("name") for s in (a.get("studios") or []) if s.get("name")]
    syn = (a.get("synopsis") or "").replace("[Written by MAL Rewrite]", "").strip()
    poster = ((a.get("images") or {}).get("jpg") or {}).get("large_image_url") \
        or ((a.get("images") or {}).get("jpg") or {}).get("image_url") or ""
    is_movie = (a.get("type") or "") == "Movie"
    return {
        "t": title, "y": a.get("year") or (int(date[:4]) if date[:4].isdigit() else ""),
        "cat": "anime", "cats": ["anime", "animation"],
        "type": "Movie" if is_movie else "Series",
        "g": genres, "m": moods(genres) or ["Action"],
        "a": ["Hindi (dub)", "Japanese"], "o": [],
        "poster": poster, "src": "jikan",
        "status": "upcoming" if (a.get("status") or "").startswith("Not yet") else "released",
        "date": date, "pop": int(a.get("scored_by") or 0),
        "rtg": round(float(a.get("score") or 0), 1) or None,
        "vot": int(a.get("scored_by") or 0),
        "ov": syn[:420], "prod": studios[0] if studios else "", "dir": "",
        "mal": a.get("mal_id"),
    }


def collect(pages):
    rows = []
    consec_fail = 0
    sources = [
        ("/top/anime", {"filter": "bypopularity"}),
        ("/top/anime", {"filter": "byscore"}),
        ("/top/anime", {"filter": "airing"}),
        ("/top/anime", {"filter": "favorite"}),
        ("/seasons/now", {}),
        ("/seasons/upcoming", {}),
    ]
    for path, params in sources:
        for page in range(1, pages + 1):
            try:
                d = get(path, dict(params, limit=25, page=page))
                consec_fail = 0
            except Exception as e:
                consec_fail += 1
                print(f"  ! {path} {params} p{page}: {type(e).__name__}: {str(e)[:80]}", file=sys.stderr)
                if consec_fail >= 3 and not rows:
                    print("  ! Jikan unreachable/throttled — switching early to AniList fallback", file=sys.stderr)
                    return rows
                time.sleep(1.5)
                continue
            for a in d.get("data", []):
                r = row(a)
                if r:
                    rows.append(r)
            time.sleep(1.1)
    return rows


def collect_anilist(pages=4):
    """Free, no-key fallback via AniList GraphQL if Jikan throttles GitHub Actions runners."""
    query = """
    query ($page: Int, $sort: [MediaSort]) {
      Page(page: $page, perPage: 50) {
        media(type: ANIME, sort: $sort, isAdult: false) {
          id idMal format status seasonYear averageScore popularity description(asHtml: false)
          title { english romaji }
          genres
          studios(isMain: true) { nodes { name } }
          coverImage { large medium }
          startDate { year month day }
        }
      }
    }
    """
    rows = []
    for sort in ("POPULARITY_DESC", "SCORE_DESC", "TRENDING_DESC"):
        for page in range(1, min(pages, 3) + 1):
            body = json.dumps({"query": query, "variables": {"page": page, "sort": [sort]}}).encode("utf-8")
            req = urllib.request.Request(
                "https://graphql.anilist.co",
                data=body,
                headers={"Content-Type": "application/json", "Accept": "application/json", "User-Agent": UA},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    data = json.loads(r.read().decode("utf-8"))
            except Exception as e:
                print(f"  ! anilist {sort} p{page}: {type(e).__name__}: {str(e)[:80]}", file=sys.stderr)
                time.sleep(1.5)
                continue
            for m in ((data.get("data") or {}).get("Page") or {}).get("media") or []:
                ti = m.get("title") or {}
                title = (ti.get("english") or ti.get("romaji") or "").strip()
                if not title:
                    continue
                sd = m.get("startDate") or {}
                yr = m.get("seasonYear") or sd.get("year") or ""
                date = f"{sd['year']:04d}-{sd.get('month') or 1:02d}-{sd.get('day') or 1:02d}" if sd.get("year") else ""
                genres = (m.get("genres") or ["Animation"])[:3]
                syn = re.sub(r"<[^>]+>", " ", m.get("description") or "")
                syn = re.sub(r"\s+", " ", syn).strip()[:420]
                studios = [n.get("name") for n in ((m.get("studios") or {}).get("nodes") or []) if n.get("name")]
                ci = m.get("coverImage") or {}
                score = round(float(m.get("averageScore") or 0) / 10.0, 1) or None
                rows.append({
                    "t": title, "y": yr, "cat": "anime", "cats": ["anime", "animation"],
                    "type": "Movie" if m.get("format") == "MOVIE" else "Series",
                    "g": genres, "m": moods(genres) or ["Action"],
                    "a": ["Hindi (dub)", "Japanese"], "o": [],
                    "poster": ci.get("large") or ci.get("medium") or "",
                    "src": "anilist",
                    "status": "upcoming" if m.get("status") == "NOT_YET_RELEASED" else "released",
                    "date": date, "pop": int(m.get("popularity") or 0),
                    "rtg": score, "vot": int(m.get("popularity") or 0),
                    "ov": syn, "prod": studios[0] if studios else "", "dir": "",
                    "mal": m.get("idMal"),
                })
            time.sleep(0.8)
    return rows


def dedupe(rows):
    seen, out = set(), []
    for r in rows:
        k = r["t"].lower()
        if k in seen:
            continue
        seen.add(k)
        out.append(r)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", type=int, default=4)
    ap.add_argument("--out", default=OUT)
    args = ap.parse_args()

    try:
        rows = dedupe(collect(args.pages))
    except Exception as e:
        print(f"Jikan unavailable ({type(e).__name__}: {e})", file=sys.stderr)
        rows = []
    if len(rows) < 10:
        print("Jikan returned too few rows — trying AniList GraphQL fallback...", file=sys.stderr)
        rows = dedupe(rows + collect_anilist(args.pages))
    print(f"collected {len(rows)} anime rows")
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(rows, fh, ensure_ascii=False, indent=1)
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
