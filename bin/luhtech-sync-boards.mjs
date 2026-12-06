#!/usr/bin/env node
/**
 * Pulls the banked boards a site draws from the published asset bank into the
 * site, verified (0.25.0, d-2026-12-04-lb-site-ground-and-marks OUT-8), the
 * same shape as luhtech-sync-mark-set. Board.astro draws what this writes.
 *
 * Reads the board rule from schema-registry's channel-renders record (the
 * site's mirrored copy of schemas/content/channel-renders.json: renderId
 * deck-react, meta.boardLayout -- the fit, the aspect tolerance, the
 * legibility floor and the word budget), never restating it. For each board
 * the site names (--board <assetId>, repeatable) it reads the asset-bank
 * record, fetches the bytes from the record's own uri, refuses any whose
 * sha256 differs, reads the drawing's own size from the bytes (PNG IHDR, or
 * an SVG root's viewBox) and refuses one whose size differs from the record's
 * dimensions or whose aspect is off the board fit's by more than the
 * tolerance -- a board is never stretched or cropped to fit. It writes the
 * verified bytes unaltered to <out>/<assetId>.<ext> and a manifest carrying
 * the rule (with the record and pointer it was read from) and each board.
 *
 * Every failure names the board and is listed before the tool exits 1;
 * nothing is written then.
 *
 * Usage:
 *   luhtech-sync-boards <channel-renders.json> <asset-bank records file|dir>... --board <assetId>...
 *                       [--out public/boards] [--base /boards] [--manifest src/generated/boards/manifest.json]
 *                       [--bytes <dir>]
 */
import { mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { byteReader, loadAssetRecords, sha256, verifiedBytes } from './lib/assetBank.mjs';

export const DEFAULTS = { out: 'public/boards', base: '/boards', manifest: 'src/generated/boards/manifest.json' };
const EXT = { 'image/png': 'png', 'image/svg+xml': 'svg' };

/** deck-react's board rule, read from a channel-renders record; the fit's W x H parsed from its own words. */
export function boardRule(renders, file) {
  const list = Array.isArray(renders) ? renders : [];
  const render = list.find((r) => r?.renderId === 'deck-react');
  const rule = render?.meta?.boardLayout;
  if (!rule) throw new Error(`deck-react in ${file} states no boardLayout`);
  const m = /(\d+)\s*x\s*(\d+) at 1x/.exec(rule.fit || '');
  if (!m) throw new Error(`deck-react boardLayout.fit in ${file} names no WxH at 1x`);
  const floor = rule.legibilityFloor?.minTextScale;
  if (typeof rule.aspectTolerance !== 'number' || typeof floor !== 'number' || typeof rule.contentBudget !== 'number') {
    throw new Error(`deck-react boardLayout in ${file} lacks aspectTolerance, legibilityFloor.minTextScale or contentBudget`);
  }
  return {
    source: `${file}#deck-react/meta/boardLayout`,
    fitWidth: Number(m[1]),
    fitHeight: Number(m[2]),
    aspectTolerance: rule.aspectTolerance,
    minTextScaleFloor: floor,
    contentBudget: rule.contentBudget,
  };
}

/** The drawing's own size from its bytes: a PNG's IHDR, or an SVG root's viewBox. null when unreadable. */
export function intrinsicSize(bytes, mimeType) {
  if (mimeType === 'image/png') {
    const sig = '89504e470d0a1a0a';
    if (bytes.length < 24 || bytes.subarray(0, 8).toString('hex') !== sig || bytes.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (mimeType === 'image/svg+xml') {
    const root = /^\s*(?:<\?xml[^>]*>\s*)?<svg\b([^>]*)>/.exec(bytes.toString('utf-8'));
    const vb = root && /\sviewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(root[1]);
    return vb ? { width: Number(vb[1]), height: Number(vb[2]) } : null;
  }
  return null;
}

/**
 * Verifies every named board. Returns { boards: [...], problems: [] }. 0.28.3: an id in `figures` is a site figure
 * (a board trimmed to its content, LuhTech-Business d-2026-12-05-lb-luhtech-home-ventures-programs, lh-chat-mini
 * 2026-12-06 10:00 under L4's 08:52): its sha256 and its size against the record are checked as a board's are,
 * but not the deck board's aspect, since a trimmed figure has its own.
 */
export async function verifyBoards(ids, records, rule, read, figures = new Set()) {
  const problems = [];
  const boards = [];
  const fitAspect = rule.fitWidth / rule.fitHeight;
  for (const id of [...new Set(ids)]) {
    const entry = records.get(id);
    if (!entry) { problems.push(`${id}: no asset-bank record`); continue; }
    const rec = entry.record;
    if (rec.bankType !== 'diagram') { problems.push(`${id}: bankType ${rec.bankType}, not diagram`); continue; }
    const ext = EXT[rec.mimeType];
    if (!ext) { problems.push(`${id}: mimeType ${rec.mimeType} is not one a board is drawn from (${Object.keys(EXT).join(', ')})`); continue; }
    let bytes;
    try {
      bytes = await verifiedBytes(id, rec, read);
    } catch (err) {
      problems.push(err.message);
      continue;
    }
    const size = intrinsicSize(bytes, rec.mimeType);
    if (!size) { problems.push(`${id}: its size cannot be read from its ${rec.mimeType} bytes`); continue; }
    const d = rec.dimensions;
    if (d && (d.width !== size.width || d.height !== size.height)) {
      problems.push(`${id}: bytes are ${size.width} x ${size.height}, its record says ${d.width} x ${d.height}`);
      continue;
    }
    const figure = figures.has(id);
    const aspect = size.width / size.height;
    if (!figure && Math.abs(aspect - fitAspect) / fitAspect > rule.aspectTolerance) {
      problems.push(`${id}: aspect ${aspect.toFixed(4)} differs from the board fit's ${fitAspect.toFixed(4)} by more than ${rule.aspectTolerance} -- refused, never stretched or cropped`);
      continue;
    }
    boards.push({ assetId: id, sha256: sha256(bytes), mimeType: rec.mimeType, width: size.width, height: size.height, file: `${id}.${ext}`, bytes, figure });
  }
  return { boards, problems };
}

export function buildManifest(rule, boards, base, out) {
  return {
    generatedBy: 'luhtech-sync-boards (@luhtech/site-template) -- DO NOT HAND-EDIT',
    rule,
    /** Where the bytes are, relative to the site root: Board.astro re-hashes them there at build. */
    out,
    boards: Object.fromEntries(boards.map((b) => [b.assetId, {
      sha256: b.sha256, mimeType: b.mimeType, width: b.width, height: b.height, file: b.file, src: `${base.replace(/\/$/, '')}/${b.file}`, ...(b.figure ? { figure: true } : {}),
    }])),
  };
}

export function parseArgs(argv) {
  const args = [...argv];
  const take = (flag) => {
    const i = args.indexOf(flag);
    if (i < 0) return null;
    const v = args[i + 1];
    if (!v || v.startsWith('--')) throw new Error(`${flag} needs a value`);
    args.splice(i, 2);
    return v;
  };
  const boards = [];
  for (let b = take('--board'); b !== null; b = take('--board')) boards.push(b);
  const figures = [];
  for (let f = take('--figure'); f !== null; f = take('--figure')) figures.push(f);
  const out = take('--out') ?? DEFAULTS.out;
  const base = take('--base') ?? DEFAULTS.base;
  const manifest = take('--manifest') ?? DEFAULTS.manifest;
  const bytes = take('--bytes');
  const [renders, ...records] = args;
  return { renders, records, boards, figures, out, base, manifest, bytes };
}

export async function run(argv, cwd = process.cwd()) {
  const o = parseArgs(argv);
  if (!o.renders || o.records.length === 0 || o.boards.length + o.figures.length === 0) {
    throw new Error('Usage: luhtech-sync-boards <channel-renders.json> <asset-bank records file|dir>... --board <assetId>... --figure <assetId>... [--out <dir>] [--base <url path>] [--manifest <file>] [--bytes <dir>]');
  }
  const rule = boardRule(JSON.parse(readFileSync(resolve(cwd, o.renders), 'utf-8')), o.renders);
  const records = loadAssetRecords(o.records.map((p) => resolve(cwd, p)));
  const { boards, problems } = await verifyBoards([...o.boards, ...o.figures], records, rule, byteReader(o.bytes ? resolve(cwd, o.bytes) : null), new Set(o.figures));
  if (problems.length) throw new Error(`boards refused:\n  - ${problems.join('\n  - ')}`);
  const outDir = resolve(cwd, o.out);
  mkdirSync(outDir, { recursive: true });
  const keep = new Set(boards.map((b) => b.file));
  for (const f of readdirSync(outDir)) if (/\.(png|svg)$/.test(f) && !keep.has(f)) rmSync(join(outDir, f));
  for (const b of boards) writeFileSync(join(outDir, b.file), b.bytes);
  const manifestPath = resolve(cwd, o.manifest);
  mkdirSync(dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(buildManifest(rule, boards, o.base, o.out), null, 2) + '\n');
  return { count: boards.length, out: outDir, manifest: manifestPath };
}

// Run as a CLI (including through node_modules/.bin's symlink), not on import from tests.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).then(
    ({ count, out, manifest }) => console.log(`${count} board(s) verified against their asset-bank records, written to ${out}; manifest ${manifest}`),
    (err) => {
      console.error(`luhtech-sync-boards failed: ${err.message}`);
      process.exit(1);
    },
  );
}
