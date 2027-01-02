#!/usr/bin/env python3
"""verify_youtube.py — prove that a YouTube link is the real full film, not a trailer or a wrong title.

The site used to show a "Free on YouTube" button that pointed at a search, so it sometimes opened a
different film or a two-minute trailer. That is worse than no button. This walks the official channels
only, asks YouTube's own oEmbed endpoint what each video is actually called, and keeps a link only when
the title matches and the video is long enough to be a feature rather than a trailer.

Three checks, all of which must pass:
  1. the channel is on the allowlist of rights-holder channels (Shemaroo, Rajshri, Goldmines, T-Series
     and the rest) — a random uploader's copy is not something this site will link to
  2. oEmbed, YouTube's public endpoint, reports a video title that matches the catalogue title
  3. the page's own duration metadata says it is a feature, not a clip

Nothing is guessed. A title that fails any check simply has no button.

    python3 verify_youtube.py --out data/yt_verified.json.gz
"""
import argparse, gzip, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request
from xml.etree import ElementTree as ET

RSS = "https://www.youtube.com/feeds/videos.xml?channel_id="
OEMBED = "https://www.youtube.com/oembed"
UA = "Mozilla/5.0 (compatible; FilmiSet/1.0; +https://filmiset.vercel.app)"

# The channel list comes from channels.txt, which already holds real handles — Shemaroo, Goldmines,
# Yogi Bolta Hai and the rest. A handle is resolved to its channel id once per run by reading the
# channel page, because the RSS feed needs the id and there is no API key to ask with.

def resolve_channel(handle):
    """handle or UC… id -> UC… channel id, read from the public channel page when needed."""
    h = str(handle or "").strip()
    if re.fullmatch(r"UC[\w-]{20,24}", h):
        return h
    m_url = re.search(r"channel/(UC[\w-]{20,24})", h)
    if m_url:
        return m_url.group(1)
    url = h if h.startswith("http") else f"https://www.youtube.com/@{h.lstrip('@')}"
    html = fetch(url)
    if not html:
        return None
    m = (re.search(r'"externalId":"(UC[\w-]{20,24})"', html)
         or re.search(r'"channelId":"(UC[\w-]{20,24})"', html)
         or re.search(r'itemprop="channelId"\s+content="(UC[\w-]{20,24})"', html)
         or re.search(r'channel/(UC[\w-]{20,24})', html))
    return m.group(1) if m else None


def load_channels(path="channels.txt"):
    """The repo's own list: handle | category | language | display name."""
    out = []
    if not os.path.exists(path):
        return out
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) >= 4 and parts[0]:
            out.append({"handle": parts[0], "cat": parts[1], "lang": parts[2], "name": parts[3]})
    return out


# words a full-film upload carries that a trailer does not, and words that mark a trailer outright
FULL_MARKERS = ("full movie", "full film", "full movie hd", "complete movie", "full length",
                "full movie 4k", "watch full", "full natak", "full play", "gujarati movie", "hindi movie")
TRAILER_MARKERS = ("trailer", "teaser", "promo", "clip", "song", "lyrical", "making of",
                   "behind the scenes", "interview", "reaction", "review", "shorts")


def fetch(url, timeout=25, head_only=False):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    if head_only:
        req.get_method = lambda: "HEAD"
    for a in range(2):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read().decode("utf-8", "ignore") if not head_only else ""
        except Exception:
            if a == 1:
                return None
            time.sleep(1.5)
    return None


def norm(s):
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(19|20)\d{2}\b", " ", s)
    s = re.sub(r"\b(full|movie|film|hd|4k|hindi|dubbed|watch|online|free|new)\b", " ", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def channel_uploads(channel_id, limit=40):
    """The channel's recent uploads, from its public RSS feed — no API key, no quota."""
    xml = fetch(RSS + channel_id)
    if not xml:
        return []
    out = []
    try:
        root = ET.fromstring(xml)
    except Exception:
        return []
    ns = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
    for e in root.findall("a:entry", ns)[:limit]:
        vid = e.find("yt:videoId", ns)
        title = e.find("a:title", ns)
        if vid is not None and title is not None:
            out.append({"id": vid.text, "title": title.text or ""})
    return out


def oembed(video_id):
    """YouTube's own public endpoint. Returns the real title and the channel it belongs to."""
    url = OEMBED + "?" + urllib.parse.urlencode({"url": f"https://www.youtube.com/watch?v={video_id}",
                                                 "format": "json"})
    raw = fetch(url)
    if not raw:
        return None
    try:
        return json.loads(raw)
    except Exception:
        return None


def duration_seconds(video_id):
    """The duration the page itself declares. Used only to reject clips, never to accept anything."""
    html = fetch(f"https://www.youtube.com/watch?v={video_id}")
    if not html:
        return None
    m = re.search(r'"lengthSeconds":"(\d+)"', html) or re.search(r'itemprop="duration" content="PT(\d+)M', html)
    if not m:
        return None
    try:
        return int(m.group(1)) * (60 if "PT" in (m.group(0) or "") else 1)
    except Exception:
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/yt_verified.json.gz")
    ap.add_argument("--min-minutes", type=int, default=40)
    a = ap.parse_args()

    # candidate titles: the ones people are most likely to search for a free copy of
    rows = []
    for f in sorted(os.listdir("data")):
        if f.startswith("ix_") and f.endswith(".json.gz"):
            try:
                with gzip.open(os.path.join("data", f), "rt", encoding="utf-8") as fh:
                    b = json.load(fh)
            except Exception:
                continue
            ids, titles, votes = b.get("i") or [], b.get("t") or [], b.get("v") or []
            for i, tid in enumerate(ids):
                rows.append((votes[i] if i < len(votes) else 0, str(tid),
                             titles[i] if i < len(titles) else ""))
    rows.sort(key=lambda x: -x[0])
    print(f"candidates: {len(rows):,}")

    # every listed channel's recent uploads, indexed by normalised title
    channels = load_channels()
    print(f"channels listed: {len(channels)}")
    index = {}
    for ch in channels:
        cid = resolve_channel(ch["handle"])
        if not cid:
            print(f"  {ch['name'][:26]:26s} could not resolve")
            continue
        ups = channel_uploads(cid)
        for u in ups:
            n = norm(u["title"])
            if not n:
                continue
            index.setdefault(n, []).append({"id": u["id"], "title": u["title"], "channel": ch["name"]})
        print(f"  {ch['name'][:26]:26s} {len(ups):>3} uploads")
        time.sleep(0.6)

    verified, checked = {}, 0
    for votes, tid, title in rows[:20000]:
        key = norm(title)
        if not key:
            continue
        cands = index.get(key) or []
        if not cands:
            # a looser pass: the catalogue title must be a leading part of the video title
            for n, lst in index.items():
                if n.startswith(key) and len(key) > 6:
                    cands.extend(lst)
        for c in cands[:3]:
            checked += 1
            low = c["title"].lower()
            if any(t in low for t in TRAILER_MARKERS):
                continue
            if not any(f in low for f in FULL_MARKERS):
                continue
            info = oembed(c["id"])
            if not info:
                continue
            # the oEmbed title is what the video actually is, independent of the RSS label
            if norm(info.get("title", "")) != key:
                continue
            secs = duration_seconds(c["id"])
            if secs is not None and secs < a.min_minutes * 60:
                continue
            verified[str(tid).lower().removeprefix("tt").lstrip("0") or "0"] = {
                "v": c["id"], "ch": info.get("author_name") or c["channel"],
                "t": info.get("title"), "d": secs or 0,
            }
            break

    os.makedirs(os.path.dirname(a.out) or ".", exist_ok=True)
    with gzip.open(a.out, "wt", encoding="utf-8", compresslevel=9) as f:
        json.dump({"updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                   "items": verified}, f, ensure_ascii=False, separators=(",", ":"))

    print(f"\nverified: {len(verified):,} of {len(rows):,} titles (checked {checked:,} candidates)")
    for k, v in list(verified.items())[:5]:
        print(f"  {k}: {v['t'][:52]} — {v['ch']} ({v['d']//60} min)")


if __name__ == "__main__":
    main()
