// 0.25.0 (d-2026-12-04-lb-site-ground-and-marks OUT-2): every element stands on the ground; the photo heroes stay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { contrast } from '@luhtech/figures';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const layout = read('layouts/SiteLayout.astro');
const LB = JSON.parse(readFileSync(new URL('./fixtures/brand/luhtech-business.json', import.meta.url), 'utf8'));

test('the header and footer stand on the ground, divided by the rule, not the inverted ink band', () => {
  // 0.28.5: the default (column) header keeps the ground and the rule; layout="split" (lh-chat-mini's 11:50 spec item 1,
  // L4 11:49 "smooth top with no bar") sits over the hero with no background or rule, and nothing else.
  // 0.28.7: the split header carries a soft fade from the ground to clear so its links read over a bright hero photo.
  assert.match(layout, /<header class=\{split \? 'absolute inset-x-0 top-0 z-30 text-ink bg-gradient-to-b from-canvas\/90 via-canvas\/60 to-transparent pb-6' : 'bg-canvas text-ink border-b border-rule'\}/);
  assert.match(layout, /<footer class="bg-canvas text-ink border-t border-rule">/);
  assert.match(layout, /<body class="bg-canvas text-ink /);
  assert.doesNotMatch(layout, /bg-ink|text-canvas\/|border-canvas|bg-canvas\//);
});

test('the skip link and nav focus outline hold 3:1 or more on the ground (WCAG 2.2 SC 1.4.11)', () => {
  const focus = [...layout.matchAll(/outline-(accent-primary|accent-secondary)/g)].map((m) => m[1]);
  assert.ok(focus.length > 0);
  // Both accent roles are color.dark.accent for a brand with its own dark set.
  for (const bg of ['canvas', 'surface']) assert.ok(contrast(LB.color.dark.accent.hex, LB.color.dark[bg].hex) >= 3, bg);
  assert.match(layout, /focus:bg-accent-primary focus:text-canvas/);
});

test('inputs and panels that used bg-canvas take bg-surface; borders ink/15 and ink/20 take border-rule', () => {
  for (const c of ['AssetRequestForm', 'LeadCaptureForm', 'PaperLanding', 'ToolCalculator', 'Figure']) {
    const src = read(`components/${c}.astro`);
    assert.doesNotMatch(src, /\bbg-canvas\b/, c);
    assert.match(src, /\bbg-surface\b/, c);
  }
  const walk = (dir) => readdirSync(new URL(`../src/${dir}`, import.meta.url), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.astro') ? [`${dir}/${e.name}`] : []));
  for (const f of walk('components')) assert.doesNotMatch(read(f), /border-ink\/(15|20)\b/, f);
});

test('the photo hero keeps its photo; its text reads text-ink, the light role on the ground', () => {
  const hero = read('components/SplashHero.astro');
  assert.match(hero, /class="absolute inset-0 w-full h-full object-cover"/);
  assert.match(hero, /font-semibold text-ink leading/);
  assert.match(hero, /text-lg text-ink\/85/);
  assert.doesNotMatch(hero, /text-canvas\/|border-canvas/);
  // Its first CTA is canvas text on the accent: the button pair held to 4.5:1.
  assert.match(hero, /bg-accent-secondary text-canvas/);
});
