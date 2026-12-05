#!/usr/bin/env node
/**
 * Pulls a site's mark set from the published asset bank into the site, verified
 * (0.25.0, d-2026-12-04-lb-site-ground-and-marks OUT-3). Mark.astro inlines
 * what this writes.
 *
 * Reads the site's mark-set record (schema-registry portfolio/mark-set, the
 * site's mirrored copy) and the members' asset-bank records (the site's
 * mirrored content/assets/.../asset-bank.*.json). For every member it fetches
 * the bytes from the asset-bank record's own uri -- the URL is read, never
 * built -- and refuses any whose sha256 differs from the record. It writes the
 * verified bytes unaltered, one <markId>.svg each, and manifest.json:
 * markId -> assetId, sha256, viewBox, line.
 *
 * The build fails, naming the markId, on:
 *   - a draft member (only status approved is drawn on a site)
 *   - a member whose assetId has no asset-bank record, or a record that is not
 *     bankType icon, mimeType image/svg+xml
 *   - bytes that cannot be read, or that do not hash to the record's sha256
 *   - bytes that are not one <svg> root in the set's grammar.viewBox
 *   - bytes carrying a <style> or <script> element, a style or on* attribute,
 *     a javascript: link or a <foreignObject> -- a mark inlines with nothing a
 *     site's content-security policy would need a new hash or unsafe-inline for
 * Every failure is listed before the tool exits 1; nothing is written then.
 *
 * Usage:
 *   luhtech-sync-mark-set <mark-set.json> <asset-bank records file|dir>... [--out <dir>] [--bytes <dir>]
 *   luhtech-sync-mark-set content/marks/luhtech-marks.json content/assets/marks/asset-bank.marks.json
 *
 * --out defaults to src/generated/mark-set (where Mark.astro reads it).
 * --bytes reads each record's bytes from <dir>/<uri basename> instead of its uri.
 */
import { mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { byteReader, loadAssetRecords, sha256, verifiedBytes } from './lib/assetBank.mjs';

export const DEFAULT_OUT = 'src/generated/mark-set';
export const MANIFEST = 'manifest.json';

/** What in a mark's bytes a hash-based content-security policy would refuse, or would need a new hash for. */
const CSP_UNSAFE = [
  [/<style\b/i, 'a <style> element'],
  [/<script\b/i, 'a <script> element'],
  [/\sstyle\s*=/i, 'a style attribute'],
  [/\son[a-z]+\s*=/i, 'an on* event attribute'],
  [/javascript:/i, 'a javascript: link'],
  [/<foreignObject\b/i, 'a <foreignObject>'],
];

/** The problems with one mark's markup, as phrases; empty when it inlines with nothing a CSP needs. */
export function cspProblems(markup) {
  return CSP_UNSAFE.filter(([re]) => re.test(markup)).map(([, what]) => what);
}

/** The root <svg>'s viewBox, or null when the bytes are not one <svg> root. */
export function rootViewBox(markup) {
  const m = /^\s*<svg\b([^>]*)>[\s\S]*<\/svg>\s*$/.exec(markup);
  if (!m) return null;
  return /\sviewBox="([^"]+)"/.exec(m[1])?.[1] ?? null;
}

/**
 * Verifies every member. Returns { marks: [{ markId, assetId, sha256, viewBox, line, bytes }], problems: [] }.
 * read(uri) -> bytes (byteReader).
 */
export async function verifyMarkSet(markSet, records, read) {
  const problems = [];
  const marks = [];
  const viewBox = markSet?.grammar?.viewBox;
  if (!Array.isArray(markSet?.members) || !viewBox) {
    return { marks, problems: ['the mark-set record has no members or no grammar.viewBox'] };
  }
  const seen = new Set();
  for (const m of markSet.members) {
    const who = m.markId;
    if (seen.has(who)) { problems.push(`${who}: listed twice`); continue; }
    seen.add(who);
    if (m.status !== 'approved') { problems.push(`${who}: status ${m.status} -- only an approved member is drawn on a site`); continue; }
    const entry = records.get(m.assetId);
    if (!entry) { problems.push(`${who}: assetId ${m.assetId} has no asset-bank record`); continue; }
    const rec = entry.record;
    if (rec.bankType !== 'icon' || rec.mimeType !== 'image/svg+xml') {
      problems.push(`${who}: ${m.assetId} is ${rec.bankType} ${rec.mimeType}, not icon image/svg+xml`);
      continue;
    }
    let bytes;
    try {
      bytes = await verifiedBytes(who, rec, read);
    } catch (err) {
      problems.push(err.message);
      continue;
    }
    const markup = bytes.toString('utf-8');
    const vb = rootViewBox(markup);
    if (vb === null) { problems.push(`${who}: ${m.assetId} bytes are not one <svg> root with a viewBox`); continue; }
    if (vb !== viewBox) { problems.push(`${who}: ${m.assetId} viewBox "${vb}" is not the set's grammar.viewBox "${viewBox}"`); continue; }
    const unsafe = cspProblems(markup);
    if (unsafe.length) { problems.push(`${who}: ${m.assetId} carries ${unsafe.join(', ')} -- refused, a mark inlines with no style and no script`); continue; }
    marks.push({ markId: who, assetId: m.assetId, sha256: sha256(bytes), viewBox: vb, line: m.line, bytes });
  }
  return { marks, problems };
}

/** The manifest Mark.astro reads: the set it came from, and markId -> assetId, sha256, viewBox, line, file. */
export function buildManifest(markSet, markSetFile, marks) {
  return {
    generatedBy: 'luhtech-sync-mark-set (@luhtech/site-template) -- DO NOT HAND-EDIT',
    markSet: { id: markSet.$id, version: markSet.version, brandId: markSet.brandId, file: markSetFile },
    marks: Object.fromEntries(marks.map((k) => [k.markId, {
      assetId: k.assetId, sha256: k.sha256, viewBox: k.viewBox, line: k.line, file: `${k.markId}.svg`,
    }])),
  };
}

/** Writes the verified bytes and the manifest into outDir, removing any .svg a previous run left there. */
export function writeMarkSet(outDir, manifest, marks) {
  mkdirSync(outDir, { recursive: true });
  const keep = new Set(marks.map((k) => `${k.markId}.svg`));
  for (const f of readdirSync(outDir)) if (f.endsWith('.svg') && !keep.has(f)) rmSync(join(outDir, f));
  for (const k of marks) writeFileSync(join(outDir, `${k.markId}.svg`), k.bytes);
  writeFileSync(join(outDir, MANIFEST), JSON.stringify(manifest, null, 2) + '\n');
}

export function parseArgs(argv) {
  const args = [...argv];
  const take = (flag) => {
    const i = args.indexOf(flag);
    if (i < 0) return null;
    const v = args[i + 1];
    if (!v || v.startsWith('--')) throw new Error(`${flag} needs a directory`);
    args.splice(i, 2);
    return v;
  };
  const out = take('--out') ?? DEFAULT_OUT;
  const bytes = take('--bytes');
  const [markSet, ...records] = args;
  return { markSet, records, out, bytes };
}

export async function run(argv, cwd = process.cwd()) {
  const opts = parseArgs(argv);
  if (!opts.markSet || opts.records.length === 0) {
    throw new Error('Usage: luhtech-sync-mark-set <mark-set.json> <asset-bank records file|dir>... [--out <dir>] [--bytes <dir>]');
  }
  const markSet = JSON.parse(readFileSync(resolve(cwd, opts.markSet), 'utf-8'));
  const records = loadAssetRecords(opts.records.map((p) => resolve(cwd, p)));
  const read = byteReader(opts.bytes ? resolve(cwd, opts.bytes) : null);
  const { marks, problems } = await verifyMarkSet(markSet, records, read);
  if (problems.length) {
    throw new Error(`mark set ${markSet.$id} refused:\n  - ${problems.join('\n  - ')}`);
  }
  writeMarkSet(resolve(cwd, opts.out), buildManifest(markSet, opts.markSet, marks), marks);
  return { count: marks.length, out: resolve(cwd, opts.out) };
}

// Run as a CLI (including through node_modules/.bin's symlink), not on import from tests.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).then(
    ({ count, out }) => console.log(`${count} mark(s) verified against their asset-bank records, written to ${out}`),
    (err) => {
      console.error(`luhtech-sync-mark-set failed: ${err.message}`);
      process.exit(1);
    },
  );
}
