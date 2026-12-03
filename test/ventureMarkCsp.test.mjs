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
