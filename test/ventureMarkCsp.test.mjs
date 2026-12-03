import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { staticMarkPath, staticMarkShipped } from '../src/lib/ventureMarkCsp.ts';

const component = readFileSync(new URL('../src/components/VentureMark.astro', import.meta.url), 'utf8');

test('the static mark is rendered only when the site ships the file', () => {
  const root = mkdtempSync(join(tmpdir(), 'venture-mark-'));
  assert.equal(staticMarkShipped('hilja', root), false);
  mkdirSync(join(root, 'public', 'brand'), { recursive: true });
  writeFileSync(join(root, 'public', 'brand', 'hilja-mark.svg'), '<svg/>');
  assert.equal(staticMarkShipped('hilja', root), true);
  assert.equal(staticMarkShipped('raizal', root), false);
  assert.equal(staticMarkPath('hilja'), '/brand/hilja-mark.svg');
});

test('VentureMark carries no inline event handler and decides the static fallback at build', () => {
  const template = component.slice(component.lastIndexOf('---') + 3);
  assert.doesNotMatch(template, /\son[a-z]+\s*=/i, 'no on* attribute in the rendered markup');
  assert.match(component, /staticMarkShipped\(brandRef\)/);
  assert.match(template, /staticShipped \?/);
});

// 0.23.3: the animated marks' style hashes, registered by SiteLayout only behind its opt-in.
import { createHash } from 'node:crypto';
import { ventureMarkStyleHashes } from '../src/lib/ventureMarkCsp.ts';
import { VENTURE_MARKS } from '../src/lib/venture-marks.generated.ts';

const layout = readFileSync(new URL('../src/layouts/SiteLayout.astro', import.meta.url), 'utf8');

test('the style hashes are those of every <style> body the generated marks inline', () => {
  const expected = new Set();
  for (const { markup } of Object.values(VENTURE_MARKS)) {
    for (const m of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
      expected.add('sha256-' + createHash('sha256').update(m[1], 'utf8').digest('base64'));
    }
  }
  assert.ok(expected.size > 0, 'the generated marks carry at least one <style>');
  assert.deepEqual(new Set(ventureMarkStyleHashes()), expected);
  assert.deepEqual(ventureMarkStyleHashes({ a: { viewBox: '0 0 1 1', markup: '<style>x{}</style><style>x{}</style>' } }),
    ['sha256-' + createHash('sha256').update('x{}', 'utf8').digest('base64')], 'one hash per distinct body');
  assert.deepEqual(ventureMarkStyleHashes({}), []);
});

test('SiteLayout reads Astro.csp only behind cspMarkHashes, off by default', () => {
  const front = layout.slice(0, layout.indexOf('---', 3));
  assert.match(front, /cspMarkHashes\?: boolean/);
  assert.match(front, /cspMarkHashes = false/);
  const uses = [...front.matchAll(/Astro\.csp/g)];
  assert.equal(uses.length, 1, 'exactly one read of Astro.csp');
  const guard = front.indexOf('if (cspMarkHashes) {');
  assert.ok(guard >= 0 && guard < uses[0].index, 'the read sits inside the opt-in');
  assert.match(front, /csp\.insertStyleHash\(hash\)/);
  assert.match(front, /ventureMarkStyleHashes\(\)/);
});
