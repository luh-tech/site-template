// A banked board on a site (0.25.0, d-2026-12-04-lb-site-ground-and-marks OUT-8), drawn the way the deck's
// board layout draws it, by the deck's own rule.
//
// bin/luhtech-sync-boards.mjs verifies each board's bytes against its asset-bank record and writes them with a
// manifest that carries the rule as schema-registry's channel-renders deck-react meta.boardLayout states it (the
// fit, the aspect tolerance, the legibility floor, the content budget). Nothing here restates those numbers.
//
// The legibility floor at the width a board is drawn: a board drawn at the fit width (1x) has its own stated
// minTextScale; drawn at width W its smallest type scales by W / fitWidth. So a board is legible at W when
// minTextScale * W / fitWidth >= the floor, and Board.astro draws it no narrower than that -- at its own aspect,
// scrolling sideways inside its figure where the column is narrower (as ConnectionGraph does on a phone).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const BOARDS_MANIFEST = 'src/generated/boards/manifest.json';

export interface BoardRule {
  source: string;
  fitWidth: number;
  fitHeight: number;
  aspectTolerance: number;
  minTextScaleFloor: number;
  contentBudget: number;
}

export interface BoardEntry {
  assetId: string;
  sha256: string;
  mimeType: string;
  width: number;
  height: number;
  src: string;
  rule: BoardRule;
  /** 0.28.3: a site figure, a board trimmed to its content (synced with --figure). */
  figure?: boolean;
}

export type BoardText = string | { role?: string; value: string };

const cache = new Map<string, { rule: BoardRule; boards: Record<string, BoardEntry> }>();

/** The site's synced boards, the bytes re-hashed against the manifest. */
export function loadBoards(siteRoot: string = process.cwd()): { rule: BoardRule; boards: Record<string, BoardEntry> } {
  const hit = cache.get(siteRoot);
  if (hit) return hit;
  const path = join(siteRoot, BOARDS_MANIFEST);
  if (!existsSync(path)) throw new Error(`no boards at ${path}: run luhtech-sync-boards in the site's prebuild`);
  const manifest = JSON.parse(readFileSync(path, 'utf-8'));
  const rule: BoardRule = manifest.rule;
  const boards: Record<string, BoardEntry> = {};
  for (const [assetId, b] of Object.entries<any>(manifest.boards ?? {})) {
    const got = createHash('sha256').update(readFileSync(join(siteRoot, manifest.out, b.file))).digest('hex');
    if (got !== b.sha256) throw new Error(`board ${assetId}: ${b.file} hashes to ${got}, the manifest says ${b.sha256} -- re-run luhtech-sync-boards`);
    boards[assetId] = { assetId, sha256: b.sha256, mimeType: b.mimeType, width: b.width, height: b.height, src: b.src, rule, figure: b.figure === true };
  }
  const out = { rule, boards };
  cache.set(siteRoot, out);
  return out;
}

export function boardFor(assetId: string, siteRoot?: string): BoardEntry {
  const { boards } = loadBoards(siteRoot);
  const b = boards[assetId];
  if (!b) throw new Error(`Board: ${assetId} is not among this site's synced boards (${Object.keys(boards).sort().join(', ') || 'none'})`);
  return b;
}

/** The board's smallest type, over the deck body type, when the board is drawn `drawnWidth` wide. */
export function scaleAt(rule: BoardRule, minTextScale: number, drawnWidth: number): number {
  return (minTextScale * drawnWidth) / rule.fitWidth;
}

/** The narrowest width (CSS px, whole) at which the board's smallest type still meets the floor. */
/**
 * 0.28.1 (L4 2026-12-06 06:00, "Approved template bump"): on a page a board is drawn in the site's figure
 * column, the width the figures are drawn at on the design canvas where they were approved, and scales to fit
 * it. The deck's legibility floor (minTextScale) stays the rule for decks and for banking; on a site it does not
 * set the display width. Below this width the board holds it and scrolls sideways inside its own region.
 */
export const FIGURE_COLUMN_PX = 1140;

/**
 * 0.28.3: the width a board or figure is drawn at on a page. A board fills the figure column. A site figure keeps
 * the board's scale (its pixels over the board's 2x frame width, times the column), so its type is the size the
 * framed board's was, and is capped at the column.
 */
export function drawWidth(b: Pick<BoardEntry, 'width' | 'figure' | 'rule'>): number {
  if (!b.figure) return FIGURE_COLUMN_PX;
  return Math.min(FIGURE_COLUMN_PX, Math.round((b.width * FIGURE_COLUMN_PX) / (2 * b.rule.fitWidth)));
}

export function legibleWidth(rule: BoardRule, minTextScale: number): number {
  return Math.ceil((rule.fitWidth * rule.minTextScaleFloor) / minTextScale - 1e-9);
}

/** budget(board) = floor(contentBudget / minTextScale^2), the deck's rule. */
export function wordBudget(rule: BoardRule, minTextScale: number): number {
  return Math.floor(rule.contentBudget / minTextScale ** 2);
}

export const wordCount = (text: BoardText[]): number =>
  text.reduce((n, t) => n + (typeof t === 'string' ? t : t.value).split(/\s+/).filter(Boolean).length, 0);

/** What Board.astro refuses at build: no alt, no words, a scale below the floor, words over the budget. */
export function boardAuthoringProblems(b: BoardEntry, alt: string, text: BoardText[], minTextScale: number): string[] {
  const out: string[] = [];
  if (!alt?.trim()) out.push(`${b.assetId}: no alt`);
  if (!Array.isArray(text) || text.length === 0) out.push(`${b.assetId}: no words -- the board's words are data on the page`);
  if (!(typeof minTextScale === 'number' && minTextScale > 0)) {
    out.push(`${b.assetId}: no minTextScale -- the board's smallest type over the deck body type, from its deck record`);
    return out;
  }
  if (minTextScale < b.rule.minTextScaleFloor) {
    out.push(`${b.assetId}: minTextScale ${minTextScale} is below the legibility floor ${b.rule.minTextScaleFloor} (${b.rule.source})`);
  }
  const words = Array.isArray(text) ? wordCount(text) : 0;
  const budget = wordBudget(b.rule, minTextScale);
  if (words > budget) out.push(`${b.assetId}: ${words} words, budget ${budget} at minTextScale ${minTextScale} (${b.rule.source})`);
  return out;
}

/**
 * The page check's judgement of a board as drawn (a site measures the <img> in a browser): its drawn aspect off
 * the fit's by more than the tolerance, or its smallest type below the floor at the width it is drawn.
 */
export function boardDrawnProblems(
  b: BoardEntry,
  minTextScale: number,
  drawn: { width: number; height: number },
): string[] {
  const out: string[] = [];
  const fit = b.rule.fitWidth / b.rule.fitHeight;
  const aspect = drawn.width / drawn.height;
  if (Math.abs(aspect - fit) / fit > b.rule.aspectTolerance) {
    out.push(`${b.assetId}: drawn at aspect ${aspect.toFixed(4)}, the board fit is ${fit.toFixed(4)} -- stretched or cropped`);
  }
  const s = scaleAt(b.rule, minTextScale, drawn.width);
  if (s + 1e-9 < b.rule.minTextScaleFloor) {
    out.push(`${b.assetId}: drawn ${Math.round(drawn.width)} wide its smallest type is ${s.toFixed(4)} of the body, below the floor ${b.rule.minTextScaleFloor}`);
  }
  return out;
}
