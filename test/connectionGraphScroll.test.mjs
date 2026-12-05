// 0.23.3: a connection graph wider than its column scrolls sideways inside its figure at its drawn size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/components/diagrams/ConnectionGraph.astro', import.meta.url), 'utf8');
const markup = src.slice(src.indexOf('---', 3) + 3);

test('the graph sits in a keyboard-focusable region that scrolls horizontally', () => {
  const open = markup.match(/<div\b[^>]*data-graph-scroll[^>]*>/);
  assert.ok(open, 'a scroll region wraps the graph');
  assert.match(open[0], /class="[^"]*\boverflow-x-auto\b/);
  assert.match(open[0], /role="region"/);
  assert.match(open[0], /aria-label="[^"]+"/);
  assert.match(open[0], /tabindex="0"/);
  assert.ok(markup.indexOf(open[0]) < markup.indexOf('<svg'), 'the region opens before the svg');
  assert.match(markup.trimEnd(), /<\/svg>\s*<\/div>$/, 'and closes after it');
});

test('0.26.2: the svg holds its natural width at every width and fills a wider column; viewBox unchanged', () => {
  // Changed by ruling, not loosened: L4 2026-12-05 06:36 "readable diagrams"; the 0.23.2 desktop fit shrank a wide
  // graph's 11px labels to about 6.7px. The graph now scrolls on desktop too when wider than its column.
  const svg = markup.match(/<svg\b[\s\S]*?>/)[0];
  assert.match(svg, /viewBox=\{`0 0 \$\{width\} \$\{height\}`\}/);
  assert.match(svg, /\bwidth=\{width\}/);
  assert.match(svg, /\bheight=\{height\}/);
  const cls = src.match(/class: className = '([^']+)'/)[1].split(/\s+/);
  for (const c of ['h-auto', 'w-auto', 'min-w-full', 'max-w-none']) assert.ok(cls.includes(c), c);
  assert.ok(!cls.includes('w-full'), 'no fit-to-column scaling at any width');
  assert.match(markup, /width > COLUMN_PX && <p class="text-xs/, 'a graph wider than its column says it scrolls at every width');
});

test('no style attribute anywhere in the markup (a hash policy refuses it)', () => {
  assert.doesNotMatch(markup, /\sstyle=/);
});
