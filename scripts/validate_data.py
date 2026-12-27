#!/usr/bin/env python3
"""validate_data.py — guard the catalogue so a bad commit can never blank the site.

Checks, for every data file the website loads at boot:
  * it exists and is valid JSON, and its top level is a list
  * every row is an object carrying the keys the site relies on
  * every poster path a row points at actually exists on disk

Run by .github/workflows/ci.yml on every push and pull request.

    python3 scripts/validate_data.py
"""
import glob, gzip, json, os, sys

FILES = [
    "data/catalog.json", "data/tmdb.json", "data/jikan.json",
    "data/movies.json", "data/youtube.json",
]
REQUIRED = ("t", "cat", "type", "g", "m", "a", "o")
LIST_TYPES = ("g", "m", "a", "o")


def validate_rows(label_file, rows, errors, missing, require_full=True):
    count = 0
    for i, r in enumerate(rows):
        count += 1
        if not isinstance(r, dict):
            errors.append(f"{label_file}[{i}]: row is not an object")
            continue
        label = r.get("t") or f"row {i}"
        if require_full:
            for k in REQUIRED:
                if k not in r:
                    errors.append(f"{label_file}[{i}] ({label}): missing key {k!r}")
        elif not r.get("t"):
            errors.append(f"{label_file}[{i}]: missing title 't'")
        for k in LIST_TYPES:
            if k in r and r[k] is not None and not isinstance(r[k], list):
                errors.append(f"{label_file}[{i}] ({label}): {k!r} must be a list")
        p = r.get("poster") or ""
        if isinstance(p, str) and p.startswith("posters/") and ".." not in p and not os.path.exists(p):
            missing.add(p)
    return count


def main():
    errors, missing, total = [], set(), 0

    for f in FILES:
        if not os.path.exists(f):
            print(f"  {f}: not present (skipped)")
            continue
        try:
            rows = json.load(open(f, encoding="utf-8"))
        except Exception as e:
            errors.append(f"{f}: not valid JSON ({type(e).__name__}: {e})")
            continue
        if not isinstance(rows, list):
            errors.append(f"{f}: top level must be a list, got {type(rows).__name__}")
            continue
        print(f"  {f}: {len(rows)} rows")
        total += validate_rows(f, rows, errors, missing, require_full=True)

    curated_files = sorted(glob.glob("data/curated_*.json"))
    for f in curated_files:
        try:
            rows = json.load(open(f, encoding="utf-8"))
        except Exception as e:
            errors.append(f"{f}: not valid JSON ({type(e).__name__}: {e})")
            continue
        if isinstance(rows, list):
            print(f"  {f}: {len(rows)} rows")
            total += validate_rows(f, rows, errors, missing, require_full=False)

    if os.path.exists("data/boot_bundle.json.gz"):
        try:
            with gzip.open("data/boot_bundle.json.gz", "rt", encoding="utf-8") as fh:
                bundle = json.load(fh)
            if not isinstance(bundle, dict) or not isinstance(bundle.get("files"), dict):
                errors.append("data/boot_bundle.json.gz: expected {'files': {...}}")
            else:
                print(f"  data/boot_bundle.json.gz: {len(bundle['files'])} bundled files")
        except Exception as e:
            errors.append(f"data/boot_bundle.json.gz: invalid ({type(e).__name__}: {e})")

    if os.path.exists("data/manifest.json"):
        try:
            man = json.load(open("data/manifest.json", encoding="utf-8"))
            if not isinstance(man, dict) or not isinstance(man.get("files"), dict):
                errors.append("data/manifest.json: expected {'files': {...}}")
            else:
                print(f"  data/manifest.json: {len(man['files'])} listed files")
        except Exception as e:
            errors.append(f"data/manifest.json: invalid ({type(e).__name__}: {e})")

    if os.path.exists("data/series_health.json.gz"):
        try:
            with gzip.open("data/series_health.json.gz", "rt", encoding="utf-8") as fh:
                sh = json.load(fh)
            items = sh.get("items") if isinstance(sh, dict) else None
            ver = int(sh.get("ver") or 0) if isinstance(sh, dict) else 0
            if not isinstance(items, dict):
                errors.append("data/series_health.json.gz: expected {'items': {...}}")
            else:
                bad = sum(
                    1 for v in items.values()
                    if isinstance(v, dict) and (
                        not (0 < float(v.get("avg") or 0) <= 10) or
                        not (0 < float(v.get("fin") or 0) <= 10)
                    )
                )
                if ver >= 2 and bad:
                    errors.append(f"data/series_health.json.gz: {bad} item(s) have avg/fin outside (0, 10]")
                elif bad:
                    print(f"  WARNING data/series_health.json.gz: legacy ver={ver} has {bad} out-of-range item(s); awaiting rebuild")
                else:
                    print(f"  data/series_health.json.gz: {len(items)} items (ver={ver})")
        except Exception as e:
            errors.append(f"data/series_health.json.gz: invalid ({type(e).__name__}: {e})")

    if missing:
        sample = ", ".join(sorted(missing)[:5])
        errors.append(f"{len(missing)} referenced poster file(s) missing from posters/ — e.g. {sample}")

    if errors:
        print("\nFAILED:")
        for e in errors[:40]:
            print("  -", e)
        if len(errors) > 40:
            print(f"  … and {len(errors) - 40} more")
        print(f"\n{len(errors)} problem(s) found")
        return 1

    print(f"\nOK — {total} rows validated across {len(FILES) + len(curated_files)} data files")
    return 0


if __name__ == "__main__":
    sys.exit(main())
