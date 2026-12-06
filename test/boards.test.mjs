// 0.25.0 (d-2026-12-04-lb-site-ground-and-marks OUT-8): a banked board drawn the way the deck's board layout
// draws it, by the deck's rule as schema-registry states it. No network: --bytes reads bytes made here.
//
// Fixture, unchanged: test/fixtures/boards/channel-renders.json is schema-registry
// schemas/content/channel-renders.json at d6abaadbcd4a3103771b2dc7b8867cf587f7e592.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { Resvg } from '@resvg/resvg-js';
import { boardRule, intrinsicSize, run } from '../bin/luhtech-sync-boards.mjs';
import { loadBoards, boardFor, legibleWidth, scaleAt, wordBudget, boardAuthoringProblems, boardDrawnProblems } from '../src/lib/boards.ts';

const RENDERS_FILE = new URL('./fixtures/boards/channel-renders.json', import.meta.url).pathname;
const RENDERS = JSON.parse(readFileSync(RENDERS_FILE, 'utf8'));
const STATED = RENDERS.find((r) => r.renderId === 'deck-react').meta.boardLayout;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const png = (w, h) => Buffer.from(new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#0F1A2E"/></svg>`, { fitTo: { mode: 'original' } }).render().asPng());

function site(boards) {
  const root = mkdtempSync(join(tmpdir(), 'boards-'));
  mkdirSync(join(root, 'bytes'));
  const records = [];
  for (const [id, { bytes, mimeType = 'image/png', dimensions, bankType = 'diagram' }] of Object.entries(boards)) {
    const ext = mimeType === 'image/png' ? 'png' : 'svg';
    writeFileSync(join(root, 'bytes', `${id}.${ext}`), bytes);
    records.push({ assetId: id, bankType, mimeType, uri: `https://bank.invalid/diagram/x/${id}.${ext}`, sha256: sha(bytes), ...(dimensions ? { dimensions } : {}) });
  }
  writeFileSync(join(root, 'bank.json'), JSON.stringify({ records }));
  writeFileSync(join(root, 'renders.json'), readFileSync(RENDERS_FILE));
  return root;
}
const args = (...ids) => ['renders.json', 'bank.json', '--bytes', 'bytes', ...ids.flatMap((i) => ['--board', i])];

test('the rule is read from channel-renders deck-react meta.boardLayout, not restated', () => {
  const rule = boardRule(RENDERS, 'renders.json');
  assert.equal(rule.source, 'renders.json#deck-react/meta/boardLayout');
  assert.equal(rule.aspectTolerance, STATED.aspectTolerance);
  assert.equal(rule.minTextScaleFloor, STATED.legibilityFloor.minTextScale);
  assert.equal(rule.contentBudget, STATED.contentBudget);
  assert.match(STATED.fit, new RegExp(`${rule.fitWidth} x ${rule.fitHeight} at 1x`));
  assert.throws(() => boardRule([{ renderId: 'deck-react', meta: {} }], 'f'), /states no boardLayout/);
});

test('a board at its own aspect is verified, written unaltered, and its manifest carries the rule and its size', async () => {
  const rule = boardRule(RENDERS, 'r');
  const bytes = png(rule.fitWidth * 2, rule.fitHeight * 2);
  const root = site({ 'board-a': { bytes, dimensions: { width: rule.fitWidth * 2, height: rule.fitHeight * 2 } } });
  await run(args('board-a'), root);
  assert.deepEqual(readFileSync(join(root, 'public/boards/board-a.png')), bytes);
  const b = boardFor('board-a', root);
  assert.deepEqual({ w: b.width, h: b.height, src: b.src, sha: b.sha256 }, { w: rule.fitWidth * 2, h: rule.fitHeight * 2, src: '/boards/board-a.png', sha: sha(bytes) });
  assert.equal(b.rule.source, 'renders.json#deck-react/meta/boardLayout');
  assert.throws(() => boardFor('board-z', root), /board-z is not among this site's synced boards/);
});

test('bytes whose sha256 differs from the record are refused (seeded mismatch), naming the board; nothing is written', async () => {
  const root = site({ 'board-a': { bytes: png(1776, 930) } });
  appendFileSync(join(root, 'bytes/board-a.png'), Buffer.from([0]));
  await assert.rejects(run(args('board-a'), root), /board-a: board-a bytes hash to [0-9a-f]{64}, its asset-bank record says [0-9a-f]{64} -- refused/);
  assert.equal(existsSync(join(root, 'src/generated/boards/manifest.json')), false);
});

test('a board off the fit aspect, of another size than its record, or not a diagram is refused -- never stretched or cropped', async () => {
  const root = site({
    square: { bytes: png(1000, 1000) },
    liar: { bytes: png(1776, 930), dimensions: { width: 3552, height: 1860 } },
    icon: { bytes: png(1776, 930), bankType: 'icon' },
    svgok: { bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1776 930"><rect width="1" height="1"/></svg>'), mimeType: 'image/svg+xml' },
  });
  await assert.rejects(run(args('square', 'liar', 'icon', 'svgok'), root), (e) => {
    assert.match(e.message, /square: aspect 1\.0000 differs from the board fit's 1\.9097 by more than 0\.01 -- refused, never stretched or cropped/);
    assert.match(e.message, /liar: bytes are 1776 x 930, its record says 3552 x 1860/);
    assert.match(e.message, /icon: bankType icon, not diagram/);
    assert.doesNotMatch(e.message, /svgok/);
    return true;
  });
  assert.deepEqual(intrinsicSize(Buffer.from('<svg viewBox="0 0 10 5"/>'), 'image/svg+xml'), { width: 10, height: 5 });
});

test('the legibility floor at the drawn width: a board is drawn no narrower than its type allows', () => {
  const rule = boardRule(RENDERS, 'r');
  const atFloor = rule.minTextScaleFloor;
  assert.equal(legibleWidth(rule, atFloor), rule.fitWidth, 'a board at exactly the floor is drawn at the fit width');
  assert.ok(scaleAt(rule, atFloor, legibleWidth(rule, atFloor)) >= atFloor - 1e-9);
  const w = legibleWidth(rule, 0.75);
  assert.ok(w < rule.fitWidth && scaleAt(rule, 0.75, w) >= atFloor && scaleAt(rule, 0.75, w - 1) < atFloor, 'the narrowest legible width');
  const b = { assetId: 'b', rule, width: 3552, height: 1860 };
  assert.deepEqual(boardDrawnProblems(b, 0.75, { width: w, height: (w * 930) / 1776 }), []);
  const narrow = boardDrawnProblems(b, 0.75, { width: 600, height: (600 * 930) / 1776 });
  assert.match(narrow[0], /b: drawn 600 wide its smallest type is 0\.2534 of the body, below the floor 0\.5714/);
  assert.match(boardDrawnProblems(b, 0.75, { width: w, height: w })[0], /stretched or cropped/);
});

test('alt, words, minTextScale and the word budget are held at build', () => {
  const rule = boardRule(RENDERS, 'r');
  const b = { assetId: 'b', rule };
  assert.equal(wordBudget(rule, rule.minTextScaleFloor), Math.floor(rule.contentBudget / rule.minTextScaleFloor ** 2));
  assert.deepEqual(boardAuthoringProblems(b, 'A board.', ['One record.', { role: 'body', value: 'Three loops.' }], 0.75), []);
  assert.deepEqual(boardAuthoringProblems(b, ' ', [], 0.75), ['b: no alt', "b: no words -- the board's words are data on the page"]);
  assert.match(boardAuthoringProblems(b, 'a', ['x'], 0.5)[0], /minTextScale 0\.5 is below the legibility floor 0\.5714 \(r#deck-react\/meta\/boardLayout\)/);
  const budget = wordBudget(rule, 1);
  assert.match(boardAuthoringProblems(b, 'a', [Array(budget + 1).fill('w').join(' ')], 1)[0], new RegExp(`${budget + 1} words, budget ${budget}`));
  assert.match(boardAuthoringProblems(b, 'a', ['x'], undefined)[0], /no minTextScale/);
});

test('tampered board bytes after the sync are caught at build', async () => {
  const root = site({ 'board-a': { bytes: png(1776, 930) } });
  await run(args('board-a'), root);
  appendFileSync(join(root, 'public/boards/board-a.png'), Buffer.from([1]));
  assert.throws(() => loadBoards(root), /board board-a: board-a\.png hashes to/);
});

test('Board.astro draws at its own aspect in the 1140 px figure column, words as data, alt from the page, no style or script', () => {
  const src = readFileSync(new URL('../src/components/Board.astro', import.meta.url), 'utf8');
  const front = src.slice(0, src.indexOf('---', 3));
  const markup = src.slice(src.indexOf('---', 3) + 3);
  assert.match(front, /const board = boardFor\(assetId\);/);
  assert.match(front, /if \(problems\.length\) throw new Error/);
  // 0.28.1 (L4 2026-12-06 06:00): the page draws a board at the figure column, not at the deck floor's width.
  assert.match(front, /const width = drawWidth\(board\);/);
  assert.doesNotMatch(front, /legibleWidth\(/);
  const fig = markup.match(/<figure\b[^>]*>/)[0];
  assert.match(fig, /w-\[min\(1140px,calc\(100vw-2rem\)\)\]/);
  assert.match(fig, /left-1\/2 -translate-x-1\/2/);
  assert.match(front, /const height = Math\.round\(\(width \* board\.height\) \/ board\.width\);/);
  const img = markup.match(/<img\b[^>]*>/)[0];
  for (const a of [/src=\{board\.src\}/, /alt=\{alt\}/, /width=\{width\}/, /height=\{height\}/, /\bmax-w-none\b/, /\bh-auto\b/]) assert.match(img, a);
  assert.doesNotMatch(img, /object-(cover|fill)|w-full/, 'never stretched or cropped');
  const region = markup.match(/<div\b[^>]*data-board-scroll[^>]*>/)[0];
  for (const a of [/overflow-x-auto/, /role="region"/, /tabindex="0"/, /aria-label=\{alt\}/]) assert.match(region, a);
  // 0.28.5 (L4 2026-12-06 11:33): no visible disclosure; the words stay in the page, visually hidden, for screen readers.
  assert.match(markup, /<div class="sr-only">[\s\S]*\{text\.map\(/);
  assert.doesNotMatch(markup, /<details\b/);
  assert.doesNotMatch(markup, /\sstyle=|<style|<script|\son[a-z]+=/i);
});

test('0.28.1: the figure column is 1140 px, the width the figures were approved at on the design canvas', async () => {
  const { FIGURE_COLUMN_PX } = await import('../src/lib/boards.ts');
  assert.equal(FIGURE_COLUMN_PX, 1140);
});

test('0.28.3: a site figure keeps the board scale and is capped at the column; a board fills it', async () => {
  const { drawWidth } = await import('../src/lib/boards.ts');
  const rule = { fitWidth: 1776 };
  assert.equal(drawWidth({ width: 3552, figure: false, rule }), 1140);
  assert.equal(drawWidth({ width: 3552, figure: true, rule }), 1140);
  assert.equal(drawWidth({ width: 2565, figure: true, rule }), 823);
  assert.equal(drawWidth({ width: 2068, figure: true, rule }), 664);
  assert.equal(drawWidth({ width: 8000, figure: true, rule }), 1140);
});

test('0.28.3: --figure verifies sha256 and size but not the deck aspect; --board still refuses a trimmed aspect', async () => {
  const root = site({ 'strip': { bytes: png(3552, 565) } });
  await assert.rejects(run(args('strip'), root), /strip: aspect .* refused/);
  const a = args('strip'); const i = a.indexOf('--board'); a.splice(i, 2, '--figure', 'strip');
  const { count } = await run(a, root);
  assert.equal(count, 1);
  const m = JSON.parse(readFileSync(join(root, 'src/generated/boards/manifest.json'), 'utf8'));
  assert.equal(m.boards.strip.figure, true);
  assert.equal(m.boards.strip.height, 565);
});
