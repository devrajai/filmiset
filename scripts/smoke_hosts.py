#!/usr/bin/env python3
"""smoke_hosts.py — fail the build when a host the page depends on has gone away.

Three P0 faults in this repository were the same fault: a URL the page fetches that no longer answers.
filmiset-ep.pages.dev stopped resolving and took native-script search and language labels with it, for
every visitor, for weeks. filmiset.pages.dev served index.html for its own scripts. A single test that
asks each host for one file would have caught all of it the day it broke.

This asks. It is deliberately shallow — one small request per host, a short timeout, no retries. A host
that cannot answer one request in ten seconds is a host the page will also wait on.

    python3 smoke_hosts.py            # exit 1 if anything is down
    python3 smoke_hosts.py --json     # machine-readable
"""
import argparse, json, socket, sys, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

# every host the scripts under js/ fetch from. Kept as a literal list so a rename in the code shows up here
# as a failure rather than silently dropping out of the check.
HOSTS = [
    "filmiset-act", "filmiset-cal", "filmiset-cast", "filmiset-data", "filmiset-en", "filmiset-ep",
    "filmiset-gem", "filmiset-gp", "filmiset-gu", "filmiset-gu2", "filmiset-health", "filmiset-intent",
    "filmiset-lang", "filmiset-ott", "filmiset-ottfill", "filmiset-ov", "filmiset-people",
    "filmiset-poster", "filmiset-pp", "filmiset-reg", "filmiset-sim", "filmiset-word", "filmiset-yt",
]

# one small file each host is known to serve. A 200 on the root proves nothing — the SPA fallback on a
# Pages project answers 200 with index.html for any path, which is exactly how the broken mirror hid.
PROBE = {
    "filmiset-cal": "calendar.json.gz",
    "filmiset-cast": "wd_cast.json.gz",
    "filmiset-data": "ix_manifest.json",
    "filmiset-ep": "lang.json.gz",
    "filmiset-gem": "gem_tags.json.gz",
    "filmiset-gp": "gem_eps.json.gz",
    "filmiset-gu": "gujarati.json.gz",
    "filmiset-gu2": "gu_natak.json.gz",
    "filmiset-health": "series_health.json.gz",
    "filmiset-intent": "gem_intents.json.gz",
    "filmiset-lang": "lang_inferred.json.gz",
    "filmiset-ott": "ott_sheet.json.gz",
    "filmiset-ottfill": "ott_filled.json.gz",
    "filmiset-ov": "_manifest.json",
    "filmiset-people": "people.json.gz",
    "filmiset-reg": "gem_regional.json.gz",
    "filmiset-word": "wordbank.json.gz",
    "filmiset-yt": "yt_verified.json.gz",
}

UA = "FilmiSet smoke test"


def check(host):
    """A data-only Pages project has no index.html, so its root answers 404 — that is normal and means
    the host is alive. What matters is whether the host resolves and answers at all, and whether the one
    file it is known to serve is really there."""
    name = host
    try:
        socket.getaddrinfo(f"{name}.pages.dev", 443)
    except Exception as e:
        return {"host": name, "state": "NXDOMAIN", "detail": str(e)[:80]}

    probe = PROBE.get(host, "")
    url = f"https://{name}.pages.dev/{probe}"

    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=15) as r:
            if probe and probe.endswith((".json", ".gz")):
                body = r.read(200)
                # the Pages fallback answers 200 with index.html for a path that does not exist, which is
                # how the broken mirror stayed hidden. A JSON file that comes back as HTML is missing.
                if b"<html" in body.lower():
                    return {"host": name, "state": "MISSING", "detail": "answered HTML for " + probe}
            return {"host": name, "state": "ok", "detail": "served " + (probe or "/")}
    except urllib.error.HTTPError as e:
        if not probe:
            # no index.html at the root is expected for a bucket; 404 here means the host answered
            return {"host": name, "state": "ok", "detail": "answers (no root file, as expected)"}
        if e.code == 404:
            return {"host": name, "state": "MISSING", "detail": probe + " is 404"}
        return {"host": name, "state": "HTTP " + str(e.code), "detail": url}
    except Exception as e:
        return {"host": name, "state": "DOWN", "detail": str(e)[:80]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()

    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(check, HOSTS))

    bad = [r for r in results if r["state"] != "ok"]
    if a.json:
        print(json.dumps({"ok": not bad, "results": results}, indent=1))
    else:
        for r in results:
            mark = "ok  " if r["state"] == "ok" else "FAIL"
            print(f"  {mark} {r['host']:22s} {r['state']:10s} {r['detail']}")
        print(f"\n{len(results) - len(bad)} of {len(results)} hosts answered")
        if bad:
            print("\nthe page fetches from these and they did not answer:")
            for r in bad:
                print(f"  {r['host']}.pages.dev — {r['state']}")

    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
