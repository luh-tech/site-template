import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('0.28.5: SiteLayout layout="split" widens main to 1200 px and is off by default', () => {
  const layout = read('layouts/SiteLayout.astro');
  assert.match(layout, /layout\?: 'column' \| 'split';/);
  assert.match(layout, /layout = 'column'/);
  assert.match(layout, /split \? 'flex-1 max-w-\[1200px\] mx-auto w-full px-6 sm:px-8 pb-16' : 'flex-1 max-w-4xl mx-auto w-full px-6 py-16'/);
});

test('0.28.5: Section draws the split kinds through SplitSection only when asked; hero, cta, legal, article and sources keep their own', () => {
  const section = read('components/Section.astro');
  assert.match(section, /const SPLIT_KINDS = new Set\(\['problem', 'approach', 'proof', 'audiences', 'open', 'status'\]\);/);
  assert.match(section, /const split = layout === 'split' && SPLIT_KINDS\.has\(section\.sectionKind\);/);
  assert.match(section, /\{split \? \(\s*<SplitSection section=\{section\} icons=\{icons\} numbered=\{numbered\} \/>/);
});

test('0.28.5: SplitSection keeps block order, puts the heading left and figures full width', () => {
  const split = read('components/sections/SplitSection.astro');
  assert.match(split, /const FIGURE_KINDS = new Set\(\['board', 'diagram', 'image', 'timeline'\]\);/);
  assert.match(split, /lg:flex-\[0_1_340px\]/);
  assert.match(split, /listStyle="rows"/);
  assert.doesNotMatch(split, /\sstyle=|<style|<script/i);
});

test('0.28.5: a tagged list in rows style is a numbered, ruled ordered list; the default stays a stack', () => {
  const block = read('components/Block.astro');
  assert.match(block, /listStyle = 'stack'/);
  assert.match(block, /<ol class="border-t border-rule" data-tagged-list data-list-style="rows">/);
  assert.match(block, /String\(i \+ 1\)\.padStart\(2, '0'\)/);
  assert.match(block, /border-b border-rule/);
});

test('0.28.6: in a split audiences section, a list draws as numbered rows, not inside a card; definitions stay cards', () => {
  const split = read('components/sections/SplitSection.astro');
  assert.match(split, /audiences && run\.blocks\.some\(\(b: any\) => b\.blockType !== 'list'\)/);
  assert.match(split, /b\.blockType === 'list' \? \(\s*<div class="sm:col-span-2"><Block block=\{b\} crossLinks=\{section\.crossLinks\} listStyle="rows" numbered=\{numbered\} \/><\/div>/);
});

test('0.28.8: a split section heading carries no accent bar; SectionHeading keeps it by default', () => {
  const split = read('components/sections/SplitSection.astro');
  assert.match(split, /rule=\{false\}/);
  const heading = read('components/SectionHeading.astro');
  assert.match(heading, /rule = true,/);
  assert.match(heading, /\) : rule \? \(/);
});

test('0.28.8: every icon in the shared set names a lucide icon the installed @lucide/astro exports (building -> Building)', async () => {
  const src = read('lib/icons.ts');
  assert.match(src, /'building': 'Building',/);
  const index = readFileSync(new URL('../node_modules/@lucide/astro/src/icons/index.ts', import.meta.url), 'utf8');
  for (const [, name] of src.matchAll(/'[a-z0-9-]+': '([A-Za-z0-9]+)'/g)) {
    assert.match(index, new RegExp(`default as ${name} \\}`), `lucide exports ${name}`);
  }
});

test('0.29.0 (content/page 2.13.0): a row draws its eyebrow, its icon in a plain box and its title as a link', () => {
  const block = read('components/Block.astro');
  assert.match(block, /it\.eyebrow && <p class="font-mono text-xs uppercase tracking-wide text-accent-primary mb-1">\{it\.eyebrow\}<\/p>/);
  assert.match(block, /data-row-icon=\{it\.icon\}/);
  assert.match(block, /<Icon name=\{it\.icon\}/);
  assert.match(block, /rowTitle\(it\) && rowHref\(it\) && \(/);
});

test('0.29.0: board link areas are real anchors in an SVG overlay, named by their label, with no style attribute', () => {
  const board = read('components/Board.astro');
  assert.match(board, /viewBox="0 0 1 1" preserveAspectRatio="none"/);
  assert.match(board, /<a href=\{l\.href\} aria-label=\{linkName\(l\)\}/);
  assert.match(board, /<rect x=\{l\.x\} y=\{l\.y\} width=\{l\.w\} height=\{l\.h\}/);
  assert.match(board, /group-focus-visible:stroke-accent-primary/);
  const markup = board.split('---').slice(2).join('---');
  assert.doesNotMatch(markup, /\sstyle=/);
});

test('0.30.0 (content/page 2.15.0): a row with brandRef draws its venture mark in place of an icon, and steps draw the mini strip', () => {
  const block = read('components/Block.astro');
  assert.match(block, /data-row-mark=\{it\.brandRef\}/);
  assert.match(block, /<VentureMark brandRef=\{it\.brandRef\}/);
  assert.match(block, /it\.icon && !it\.brandRef && \(/);
  assert.match(block, /it\.steps && <StepStrip steps=\{it\.steps\}/);
  assert.match(block, /it\.label \?\? \(it\.brandRef \? \(\(VENTURE_DIRECTORY as Record<string, \{ name\?: string \}>\)\[it\.brandRef\]\?\.name/);
  const strip = read('components/StepStrip.astro');
  assert.match(strip, /RELEASE_STEPS = new Set\(\[5, 10\]\)/);
  assert.match(strip, /length: 12/);
  assert.match(strip, /'Beside the line'/);
  assert.match(strip, /'All twelve steps'/);
  assert.match(strip, /`Steps \$\{pad\(from\)\}–\$\{pad\(to\)\}`/);
  assert.doesNotMatch(strip.split('---').slice(2).join('---'), /\sstyle=/);
});

test('0.30.0: a crossLink already drawn as a board link or a linked row gets no venture card', () => {
  const section = read('components/Section.astro');
  assert.match(section, /\(b\.links \?\? \[\]\)\.map\(\(l: any\) => l\.brandRef\)/);
  assert.match(section, /\(it\.href \|\| it\.brandRef\)\)\.map\(\(it: any\) => it\.brandRef\)/);
  assert.match(section, /cardCrossLinks\.map\(\(cl: any\) => <VentureCard crossLink=\{cl\} \/>\)/);
});

test('0.30.0: a split section with no eyebrow or heading opens on its first run, with no empty heading row or rule', () => {
  const split = read('components/sections/SplitSection.astro');
  assert.match(split, /const headless = !section\.eyebrow && !section\.heading;/);
  assert.match(split, /if \(!headless && \(!runs\.length \|\| runs\[0\]\.kind !== 'text'\)\)/);
  assert.match(split, /headless \? 'pb-14 lg:pb-20' : 'py-14 lg:py-20 border-t border-rule'/);
});

test('0.30.0: a board link with brandRef is named by the venture name from its brand record, then its label', () => {
  const board = read('components/Board.astro');
  assert.match(board, /\(VENTURE_DIRECTORY as Record<string, \{ name\?: string \}>\)\[l\.brandRef\]\?\.name/);
  assert.match(board, /return name \? `\$\{name\}, \$\{l\.label\}` : l\.label;/);
});

test('0.31.0 (content/page 2.16.0): a timeline block draws its steps as one figure, the last in the accent, with no inline style', () => {
  const block = read('components/Block.astro');
  assert.match(block, /block\.blockType === 'timeline' && block\.steps && <Timeline steps=\{block\.steps\} caption=\{block\.caption\}/);
  const tl = read('components/Timeline.astro');
  assert.match(tl, /data-timeline-step=\{i \+ 1\}/);
  assert.match(tl, /i === last \? 'border-accent-primary ring-2 ring-accent-primary\/40' : 'border-rule'/);
  assert.match(tl, /s\.icon \? <Icon name=\{s\.icon\}/);
  assert.doesNotMatch(tl.split('---').slice(2).join('---'), /\sstyle=/);
  const split = read('components/sections/SplitSection.astro');
  assert.match(split, /new Set\(\['board', 'diagram', 'image', 'timeline'\]\)/);
});

test('0.32.0 (content/page 2.17.0): a bio draws its photo when it carries one, the initials otherwise, stacked at phone width', () => {
  const block = read('components/Block.astro');
  assert.match(block, /block\.src \? \(\s*<img\s+src=\{block\.src\}\s+alt=\{block\.alt\}/);
  assert.match(block, /data-bio-photo/);
  assert.match(block, /class="flex flex-col items-start gap-3 mb-3 sm:flex-row sm:items-center" data-bio/);
  assert.match(block, /\.slice\(0, 2\)\.toUpperCase\(\)/);
});

test('0.32.1: a linked bio draws its external-link arrow beside the name, not below the card', () => {
  const block = read('components/Block.astro');
  assert.match(block, /\{block\.name\}\s*\{isExternalLink && \(\s*<Icon name="external-link"[^>]*data-bio-link/);
  assert.match(block, /\{isExternalLink && block\.blockType !== 'bio' && \(/);
});

test('0.33.0 (content/page 2.18.0): a step strip lights exactly the listed steps, labelled by runs', () => {
  const s = read('components/StepStrip.astro');
  assert.match(s, /\{ lit: number\[\] \}/);
  assert.match(s, /const lit = \(n: number\) => \(litList \? litList\.includes\(n\) : n >= from && n <= to\);/);
  assert.match(s, /data-step-lit=\{lit\(n\) \? 'true' : 'false'\}/);
  assert.match(s, /\$\{litList\.length === 1 \? 'Step' : 'Steps'\} \$\{runs\(litList\)\}/);
});

test('0.34.0: numbered={false} drops the row numbers; the default keeps them', () => {
  const block = read('components/Block.astro');
  assert.match(block, /listStyle = 'stack', numbered = true \} = Astro\.props;/);
  assert.match(block, /\{numbered && <span class="w-7 shrink-0[^"]*" aria-hidden="true">\{String\(i \+ 1\)\.padStart\(2, '0'\)\}<\/span>\}/);
  const split = read('components/sections/SplitSection.astro');
  assert.match(split, /numbered = true \} = Astro\.props;/);
  assert.equal((split.match(/listStyle="rows" numbered=\{numbered\}/g) ?? []).length, 2);
  const section = read('components/Section.astro');
  assert.match(section, /<SplitSection section=\{section\} icons=\{icons\} numbered=\{numbered\} \/>/);
});

test('0.35.0: a brandRef row links to its venture from the section crossLink; a row href still wins', () => {
  const block = read('components/Block.astro');
  // 0.36.0: the crossLinks type is the schema's own (generated PageCrossLink, href required).
  assert.match(block, /crossLinks\?: PageCrossLink\[\];/);
  assert.match(block, /const rowHref = \(it: \{ href\?: string; brandRef\?: string \}\): string \| undefined =>\n\tit\.href \?\? \(it\.brandRef \? crossLinks\.find\(\(c\) => c\.brandRef === it\.brandRef\)\?\.href : undefined\);/);
  assert.match(block, /\{rowTitle\(it\) && rowHref\(it\) && \(/);
  assert.match(block, /<a href=\{rowHref\(it\)\}/);
  assert.match(block, /\{rowTitle\(it\) && !rowHref\(it\) && <p/);
  assert.doesNotMatch(block, /it\.href &&/);
});
