// 0.25.0 (d-2026-12-04-lb-site-ground-and-marks OUT-1, OUT-6): luhtech-tokens writes the dark set into the same
// @theme block, dark only, each value traceable to its record; the text pairs are held to WCAG 2.2 AA.
//
// Fixtures: test/fixtures/brand/*.json are schema-registry schemas/_instances/brand-identity/<brand>.json at
// d6abaadbcd4a3103771b2dc7b8867cf587f7e592, unchanged -- luhtech-business carries color.dark, ectropy and
// desconops do not there, so they exercise --ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contrast } from '@luhtech/figures';
import { generateCss, parseArgs } from '../bin/luhtech-tokens.mjs';
import { resolveGround, contrastPairs, contrastFailures, WCAG_AA_TEXT } from '../bin/lib/ground.mjs';

const fixture = (b) => new URL(`./fixtures/brand/${b}.json`, import.meta.url);
const read = (b) => JSON.parse(readFileSync(fixture(b), 'utf8'));
const LB = read('luhtech-business');
const ECTROPY = read('ectropy');
const DESCONOPS = read('desconops');

const theme = (css) => Object.fromEntries([...css.matchAll(/^\s+(--color-[a-z-]+): ([^;]+); \/\* (#[0-9A-F]{6}) ([^ ]+) \*\//gm)]
  .map((m) => [m[1], { oklch: m[2], hex: m[3], source: m[4] }]));

test('the dark set fills the same @theme block under the role names the components use, plus surface, muted and rule', () => {
  const css = generateCss(LB, 'content/brand/luhtech-business.json');
  assert.equal((css.match(/@theme \{/g) || []).length, 1, 'one @theme block');
  const t = theme(css);
  const d = LB.color.dark;
  assert.deepEqual(Object.keys(t), ['--color-ink', '--color-canvas', '--color-accent-primary', '--color-accent-secondary', '--color-surface', '--color-muted', '--color-rule']);
  assert.equal(t['--color-canvas'].oklch, d.canvas.oklch);
  assert.equal(t['--color-canvas'].hex, '#0F1A2E');
  assert.equal(t['--color-ink'].oklch, d.ink.oklch);
  assert.equal(t['--color-accent-primary'].oklch, d.accent.oklch);
  assert.equal(t['--color-accent-secondary'].oklch, d.accent.oklch);
  assert.equal(t['--color-surface'].oklch, d.surface.oklch);
  assert.equal(t['--color-muted'].oklch, d.muted.oklch);
  assert.equal(t['--color-rule'].oklch, d.rule.oklch);
  assert.doesNotMatch(css, new RegExp(LB.color.foundation.canvas.oklch.replace(/[()%.]/g, '\\$&')), 'no foundation canvas');
});

test('each value names its record and JSON pointer, and the pointer resolves to that value', () => {
  const css = generateCss(LB, 'content/brand/luhtech-business.json');
  for (const [name, v] of Object.entries(theme(css))) {
    const [file, pointer] = v.source.split('#');
    assert.equal(file, 'content/brand/luhtech-business.json', name);
    const node = pointer.split('/').slice(1).reduce((o, k) => o[k], LB);
    assert.equal(node.oklch, v.oklch, name);
    assert.equal(node.hex.toUpperCase(), v.hex, name);
  }
  assert.match(css, /Ground: content\/brand\/luhtech-business\.json#\/color\/dark \(luhtech-business\)/);
});

test('dark only: color-scheme dark on :root, no prefers-color-scheme branch, no light variant', () => {
  const css = generateCss(LB, 'b.json');
  assert.match(css, /:root \{\n  color-scheme: dark;\n\}/);
  assert.doesNotMatch(css, /prefers-color-scheme|\.light|\.dark\b|color-scheme: light/);
});

test('a brand with no color.dark and no ground record fails with its brandId; the light rendering is not a fallback', () => {
  assert.throws(() => generateCss(ECTROPY, 'content/brand/ectropy.json'), /brand ectropy carries no color\.dark and names no ground record/);
  assert.throws(() => generateCss(ECTROPY, 'e.json', DESCONOPS, 'd.json'), /ground record d\.json \(desconops\) carries no color\.dark/);
});

test('--ground: a brand with no color.dark stands on the named record, which the file states', () => {
  const css = generateCss(ECTROPY, 'content/brand/ectropy.json', LB, 'content/brand/luhtech-business.json');
  const t = theme(css);
  for (const role of ['ink', 'canvas', 'surface', 'muted', 'rule']) {
    assert.equal(t[`--color-${role}`].source, `content/brand/luhtech-business.json#/color/dark/${role}`, role);
  }
  assert.match(css, /Ground: content\/brand\/luhtech-business\.json#\/color\/dark \(luhtech-business\); ectropy carries no color\.dark/);
  assert.match(css, /Source brand: ectropy/);
  assert.deepEqual(parseArgs(['a.json', 'out.css', '--ground', 'g.json']), { instance: 'a.json', output: 'out.css', ground: 'g.json' });
  assert.deepEqual(parseArgs(['--ground', 'g.json', 'a.json', 'out.css']), { instance: 'a.json', output: 'out.css', ground: 'g.json' });
  assert.throws(() => parseArgs(['a.json', 'out.css', '--ground']), /--ground needs/);
});

test('on the ground a site keeps its own accent only where it passes 4.5:1, else the ground record accent (L4, #618 Q2)', () => {
  const ground = LB.color.dark;
  const e = resolveGround(ECTROPY, 'ectropy.json', LB, 'lb.json');
  // Ectropy primary #1E3A8A fails on the ground; amber #F59E0B passes.
  assert.ok(contrast(ECTROPY.color.accent.primary.hex, ground.canvas.hex) < WCAG_AA_TEXT);
  assert.equal(e.accentPrimary.hex, ground.accent.hex.toUpperCase());
  assert.equal(e.accentPrimary.pointer, '#/color/dark/accent');
  assert.equal(e.accentSecondary.hex, ECTROPY.color.accent.secondary.hex.toUpperCase());
  assert.equal(e.accentSecondary.file, 'ectropy.json');
  const d = resolveGround(DESCONOPS, 'desconops.json', LB, 'lb.json');
  assert.equal(d.accentSecondary.hex, '#E0912F', 'DesConOps orange passes');
  for (const r of [e, d]) {
    for (const slot of ['accentPrimary', 'accentSecondary']) {
      assert.ok(contrast(r[slot].hex, ground.canvas.hex) >= WCAG_AA_TEXT);
      assert.ok(contrast(r[slot].hex, ground.surface.hex) >= WCAG_AA_TEXT);
    }
  }
});

test('contrast (OUT-6): ink, muted and accent on canvas and surface, and canvas on the accent, at WCAG 2.2 AA from the record', () => {
  const roles = resolveGround(LB, 'lb.json');
  const got = Object.fromEntries(contrastPairs(roles).map((p) => [`${p.fg}/${p.bg}`, Number(p.ratio.toFixed(2))]));
  // The ratios read at authoring (#618 OUT-6), recomputed from the record by @luhtech/figures contrast().
  assert.deepEqual(got, {
    'ink/canvas': 14.82, 'ink/surface': 13.07,
    'muted/canvas': 8.71, 'muted/surface': 7.68,
    'accentPrimary/canvas': 7.52, 'accentPrimary/surface': 6.63,
    'canvas/accentPrimary': 7.52,
  });
  assert.deepEqual(contrastFailures(roles), []);
  for (const b of [ECTROPY, DESCONOPS]) assert.deepEqual(contrastFailures(resolveGround(b, 'b.json', LB, 'lb.json')), [], b.brandId);
});

test('a ground whose pair fails 4.5:1 fails the generator, naming the pair', () => {
  const bad = structuredClone(LB);
  bad.color.dark.muted = { oklch: 'oklch(40% 0.02 262)', hex: '#4A5262' };
  assert.throws(() => generateCss(bad, 'bad.json'), /muted #4A5262 on canvas #0F1A2E is \d\.\d\d:1, below WCAG 2\.2 AA 4\.5:1/);
});

test('the CLI writes the file, takes --ground, and exits non-zero naming the brand without one', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tokens-'));
  const bin = new URL('../bin/luhtech-tokens.mjs', import.meta.url).pathname;
  const out = join(dir, 'tokens.generated.css');
  execFileSync(process.execPath, [bin, fixture('ectropy').pathname, out, '--ground', fixture('luhtech-business').pathname]);
  assert.match(readFileSync(out, 'utf8'), /--color-canvas: oklch\(22% 0\.043 262\);/);
  assert.throws(
    () => execFileSync(process.execPath, [bin, fixture('ectropy').pathname, out], { stdio: 'pipe' }),
    (e) => e.status === 1 && /brand ectropy carries no color\.dark/.test(String(e.stderr)),
  );
});
