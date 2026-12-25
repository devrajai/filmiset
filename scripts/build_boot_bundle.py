#!/usr/bin/env python3
"""build_boot_bundle.py — pack BOOT_FILES into data/boot_bundle.json.gz and write data/manifest.json.

Replaces 23 individual JSON fetches on boot with a single gzipped bundle while keeping the individual
data/*.json files intact as a fallback. Also writes data/manifest.json listing every JSON / JSON.GZ
file actually present in data/ so manifestFetch() skips optional files that do not exist instead of
generating 404 requests on every page load.
"""
import gzip
import json
import os
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

BOOT_FILES = [
    "catalog.json", "curated_hindi.json", "curated_hollywood.json", "curated_series.json",
    "curated_hollywood_series.json", "curated_anime.json", "curated_netflix.json",
    "curated_netflix_series.json", "curated_netflix_hollywood.json", "curated_prime.json",
    "curated_hotstar.json", "curated_sonyliv_zee5.json", "curated_gujarati.json",
    "curated_multiott.json", "curated_canons.json", "curated_shortfilms.json",
    "curated_india1.json", "curated_india2.json", "curated_india_all.json",
    "curated_youtube_free.json", "curated_youtube_free2.json", "curated_indian_starter.json",
    "curated_situations.json",
]


def main():
    files_map = {}
    missing = []
    for name in BOOT_FILES:
        path = DATA_DIR / name
        if not path.is_file():
            missing.append(name)
            continue
        with path.open("r", encoding="utf-8") as fh:
            files_map[name] = json.load(fh)

    bundle = {
        "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(files_map),
        "files": files_map,
    }
    bundle_path = DATA_DIR / "boot_bundle.json.gz"
    raw = json.dumps(bundle, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.open(bundle_path, "wb", compresslevel=9) as gz:
        gz.write(raw)

    # Build manifest listing every real JSON / JSON.GZ file directly inside data/
    manifest_files = {}
    for entry in sorted(DATA_DIR.iterdir()):
        if not entry.is_file():
            continue
        if entry.name == "manifest.json":
            continue
        if entry.name.endswith(".json") or entry.name.endswith(".json.gz"):
            manifest_files[entry.name] = entry.stat().st_size

    manifest = {
        "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(manifest_files),
        "files": manifest_files,
    }
    manifest_path = DATA_DIR / "manifest.json"
    with manifest_path.open("w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, separators=(",", ":"))

    raw_mb = len(raw) / (1024 * 1024)
    gz_kb = bundle_path.stat().st_size / 1024
    print(f"boot_bundle.json.gz: {len(files_map)} files ({raw_mb:.2f} MB raw -> {gz_kb:.1f} KB gz)")
    if missing:
        print(f"missing optional boot files: {', '.join(missing)}")
    print(f"manifest.json: {len(manifest_files)} files indexed")


if __name__ == "__main__":
    main()
