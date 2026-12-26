#!/usr/bin/env node
// build_boot_bundle.mjs — dependency-free Node builder for Vercel (and local use).
// Packs BOOT_FILES into data/boot_bundle.json.gz and writes data/manifest.json matching
// scripts/build_boot_bundle.py so Vercel always serves fresh bundles on every push/deploy.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'data');

const BOOT_FILES = [
  'catalog.json', 'curated_hindi.json', 'curated_hollywood.json', 'curated_series.json',
  'curated_hollywood_series.json', 'curated_anime.json', 'curated_netflix.json',
  'curated_netflix_series.json', 'curated_netflix_hollywood.json', 'curated_prime.json',
  'curated_hotstar.json', 'curated_sonyliv_zee5.json', 'curated_gujarati.json',
  'curated_multiott.json', 'curated_canons.json', 'curated_shortfilms.json',
  'curated_india1.json', 'curated_india2.json', 'curated_india_all.json',
  'curated_youtube_free.json', 'curated_youtube_free2.json', 'curated_indian_starter.json',
  'curated_situations.json',
];

const filesMap = {};
const missing = [];
for (const name of BOOT_FILES) {
  const full = path.join(DATA_DIR, name);
  if (!fs.existsSync(full)) {
    missing.push(name);
    continue;
  }
  filesMap[name] = JSON.parse(fs.readFileSync(full, 'utf8'));
}

const bundle = {
  updated: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  count: Object.keys(filesMap).length,
  files: filesMap,
};
const raw = Buffer.from(JSON.stringify(bundle), 'utf8');
const gz = zlib.gzipSync(raw, { level: 9 });
fs.writeFileSync(path.join(DATA_DIR, 'boot_bundle.json.gz'), gz);

const manifestFiles = {};
for (const entry of fs.readdirSync(DATA_DIR).sort()) {
  if (entry === 'manifest.json') continue;
  if (!entry.endsWith('.json') && !entry.endsWith('.json.gz')) continue;
  const full = path.join(DATA_DIR, entry);
  const st = fs.statSync(full);
  if (st.isFile()) manifestFiles[entry] = st.size;
}
const manifest = {
  updated: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  count: Object.keys(manifestFiles).length,
  files: manifestFiles,
};
fs.writeFileSync(path.join(DATA_DIR, 'manifest.json'), JSON.stringify(manifest), 'utf8');

const rawMb = (raw.length / (1024 * 1024)).toFixed(2);
const gzKb = (gz.length / 1024).toFixed(1);
console.log(`boot_bundle.json.gz: ${bundle.count} files (${rawMb} MB raw -> ${gzKb} KB gz)`);
if (missing.length) console.log(`missing optional boot files: ${missing.join(', ')}`);
console.log(`manifest.json: ${manifest.count} files indexed`);
