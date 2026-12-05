// 0.26.0: the template never renders an empty shell where content was authored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../src/components/${p}`, import.meta.url), 'utf8');

test('an inline diagram type the template cannot draw fails the build, naming the diagram', () => {
  const src = read('Diagram.astro');
  for (const t of ['ring-comparison', 'vector-sum', 'data-line-chart', 'connection-graph']) assert.ok(src.includes(`'${t}'`), t);
  assert.match(src, /throw new Error\(\s*`\[site-template\] diagram \$\{diagram\.diagramId\}/);
});

test('a sources section renders its authored blocks, and an empty figures list draws no list', () => {
  const src = read('sections/Sources.astro');
  assert.match(src, /section\.blocks\?\.map\(\(b: any\) => <Block /);
  assert.match(src, /section\.figures\?\.length > 0 && <ol/);
});

test('a stat value wraps inside its card instead of being clipped', () => {
  assert.match(read('Figure.astro'), /\[overflow-wrap:anywhere\]/);
});
