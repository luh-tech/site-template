// The site's mark set at build (0.25.0, d-2026-12-04-lb-site-ground-and-marks OUT-3).
//
// bin/luhtech-sync-mark-set.mjs writes the verified bytes of each approved member and a manifest into the site
// (src/generated/mark-set by default). Mark.astro reads them here: the bytes are hashed again against the
// manifest, so what is inlined is what the asset-bank record names, and an unknown markId fails the build.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const MARK_SET_DIR = 'src/generated/mark-set';

export interface MarkEntry {
  markId: string;
  assetId: string;
  sha256: string;
  viewBox: string;
  /** The member's sheet line: what the mark stands for, in plain words. */
  line: string;
  /** The verified bytes, unaltered. */
  markup: string;
}

const cache = new Map<string, Record<string, MarkEntry>>();

/** Every mark in the site's synced set, keyed by markId; the bytes re-hashed against the manifest. */
export function loadMarkSet(dir: string = join(process.cwd(), MARK_SET_DIR)): Record<string, MarkEntry> {
  const hit = cache.get(dir);
  if (hit) return hit;
  const manifestPath = join(dir, 'manifest.json');
  if (!existsSync(manifestPath)) {
    throw new Error(`no mark set at ${dir}: run luhtech-sync-mark-set in the site's prebuild`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
  const out: Record<string, MarkEntry> = {};
  for (const [markId, m] of Object.entries<any>(manifest.marks ?? {})) {
    const bytes = readFileSync(join(dir, m.file));
    const got = createHash('sha256').update(bytes).digest('hex');
    if (got !== m.sha256) {
      throw new Error(`mark ${markId}: ${m.file} hashes to ${got}, the manifest says ${m.sha256} -- re-run luhtech-sync-mark-set`);
    }
    out[markId] = { markId, assetId: m.assetId, sha256: m.sha256, viewBox: m.viewBox, line: m.line, markup: bytes.toString('utf-8') };
  }
  cache.set(dir, out);
  return out;
}

/** One mark by markId; an unknown markId is an authoring error and fails the build. */
export function markFor(markId: string, dir?: string): MarkEntry {
  const set = loadMarkSet(dir);
  const mark = set[markId];
  if (!mark) {
    throw new Error(`Mark: markId ${markId} is not in this site's mark set (${Object.keys(set).sort().join(', ') || 'empty'})`);
  }
  return mark;
}

/**
 * OUT-6's proof on a built page: every mark Mark.astro inlined (the markup inside a [data-mark] wrapper) hashes
 * to its manifest entry. Returns the problems, one per mark; an empty list when every inlined mark is the
 * asset-bank record's bytes.
 */
export function inlinedMarkProblems(html: string, set: Record<string, MarkEntry>): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<span\b[^>]*\sdata-mark="([^"]+)"[^>]*>([\s\S]*?)<\/span>/g)) {
    const [, markId, inner] = m;
    const entry = set[markId];
    if (!entry) { out.push(`${markId}: inlined but not in the mark set`); continue; }
    const got = createHash('sha256').update(inner, 'utf8').digest('hex');
    if (got !== entry.sha256) out.push(`${markId}: inlined markup hashes to ${got}, its asset-bank record says ${entry.sha256}`);
  }
  return out;
}
