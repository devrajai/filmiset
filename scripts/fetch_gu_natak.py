#!/usr/bin/env python3
"""fetch_gu_natak.py — Gujarati natak and web series, which no film database carries.

Wikidata returned 191 Gujarati films and not one play. TMDB carries almost nothing in the language at
all. But the plays and the web series are published openly on YouTube by the rights holders, and a
channel's RSS feed is free, public and needs no API key — so that is where these come from.

A play is a full-length recording, not a clip, so the title is cleaned of the markers uploaders add
("Full Natak", "HD", the year in brackets) and the duration is kept where the feed gives it.

    python3 fetch_gu_natak.py --out data/gu_natak.json.gz
"""
import argparse, gzip, json, os, re, sys, time, unicodedata, urllib.error, urllib.request
from xml.etree import ElementTree as ET

UA = "Mozilla/5.0 (compatible; FilmiSet/1.0; +https://filmiset.vercel.app)"
RSS = "https://www.youtube.com/feeds/videos.xml?channel_id="
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}

# Channels that publish Gujarati plays and web series. Read from channels.txt where the category says so,
# and these are added because the file had the category listed but no channel under it.
DEFAULT = [
    ("ShemarooGujaratiNatak", "gujarati-natak", "Shemaroo Gujarati Natak"),
    ("shemaroogujarati", "gujarati-natak", "Shemaroo Gujarati"),
    ("ColorsGujarati", "gujarati-series", "Colors Gujarati"),
    ("Zee5Gujarati", "gujarati-series", "ZEE5 Gujarati"),
]

# uploaders decorate titles; these are not part of the name
STRIP = re.compile(
    r"\b(full\s*natak|full\s*play|full\s*episode|full\s*movie|new\s*natak|"
    r"gujarati\s*natak|gujarati\s*play|gujarati\s*web\s*series|web\s*series|"
    r"superhit|comedy\s*natak|hd|4k|official|latest)\b", re.I)
YEAR = re.compile(r"[\(\[]?(19|20)\d{2}[\)\]]?")


def fetch(url, timeout=40):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for a in range(3):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "ignore")
        except Exception:
            if a == 2:
                return None
            time.sleep(3 * (a + 1))
    return None


def resolve(handle):
    html = fetch(f"https://www.youtube.com/@{handle.lstrip('@')}")
    if not html:
        return None
    m = re.search(r'"channelId":"(UC[\w-]{20,24})"', html) or re.search(r"channel/(UC[\w-]{20,24})", html)
    return m.group(1) if m else None


def clean(title):
    t = unicodedata.normalize("NFKC", title or "")
    t = re.sub(r"\s*[|•]\s*.*$", "", t)              # everything after a separator is channel branding
    t = STRIP.sub(" ", t)
    t = YEAR.sub(" ", t)
    # only now is the language tag trailing: before the words above were removed it was followed by
    # "Comedy Natak HD", so anchoring to the end never matched
    t = re.sub(r"\s*[-–—]\s*(gujarati|gujrati|gu)\s*$", "", t, flags=re.I)
    t = re.sub(r"\s+(gujarati|gujrati)\s*$", "", t, flags=re.I)
    t = re.sub(r"\s+", " ", t).strip(" -–—:|")
    return t[:90]


def kind_of(title, channel_cat):
    """The title decides first. A channel that publishes plays also publishes its web series, so trusting
    the channel alone labelled Vitthal Teedi and Cutting as plays."""
    low = (title or "").lower()
    if any(k in low for k in ("web series", "webseries", "series", "season", "episode", "ep ")):
        return "Series"
    if "natak" in low or "play" in low or "natak" in channel_cat:
        return "Natak"
    return "Natak" if channel_cat == "gujarati-natak" else "Series"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/gu_natak.json.gz")
    a = ap.parse_args()

    have = {}
    if os.path.exists(a.out):
        try:
            with gzip.open(a.out, "rt", encoding="utf-8") as f:
                have = (json.load(f) or {}).get("items") or {}
        except Exception:
            have = {}
    print(f"existing: {len(have):,}")

    channels = list(DEFAULT)
    if os.path.exists("channels.txt"):
        for line in open("channels.txt", encoding="utf-8"):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            p = [x.strip() for x in line.split("|")]
            if len(p) >= 4 and p[1] in ("gujarati-natak", "gujarati-series"):
                if not any(c[0].lower() == p[0].lower() for c in channels):
                    channels.append((p[0], p[1], p[3]))

    added = 0
    for handle, cat, name in channels:
        cid = resolve(handle)
        if not cid:
            print(f"  @{handle}: could not resolve")
            continue
        xml = fetch(RSS + cid)
        if not xml:
            print(f"  @{handle}: no feed")
            continue
        try:
            root = ET.fromstring(xml)
        except Exception:
            print(f"  @{handle}: unreadable feed")
            continue
        n = 0
        for e in root.findall("a:entry", NS):
            vid = e.find("yt:videoId", NS)
            title = e.find("a:title", NS)
            pub = e.find("a:published", NS)
            if vid is None or title is None:
                continue
            t = clean(title.text or "")
            if len(t) < 4:
                continue
            key = "yt:" + vid.text
            if key in have:
                continue
            have[key] = {
                "t": t,
                "y": int((pub.text or "")[:4]) if pub is not None and (pub.text or "")[:4].isdigit() else 0,
                "date": (pub.text or "")[:10] if pub is not None else "",
                "type": kind_of(title.text, cat),
                "lang": "Gujarati", "cat": "gujarati-natak",
                "src": "youtube", "id": vid.text,
                "tr": vid.text, "channel": name,
            }
            n += 1
            added += 1
        print(f"  @{handle}: +{n}")
        time.sleep(2)

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": have}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\ntotal: {len(have):,}  added: {added:,}")
    for v in list(have.values())[:6]:
        print(f"  [{v['type']:6s}] {v['t'][:56]}")


if __name__ == "__main__":
    main()
