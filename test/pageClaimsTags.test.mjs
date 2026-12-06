// 0.28.0: luhtech-page-claims holds a list item's built-asserting status tag to the claim ceiling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BIN = new URL('../bin/luhtech-page-claims.mjs', import.meta.url).pathname;
const STUB = new URL('./fixtures/fetch-stub.mjs', import.meta.url).href;
const FILES = {
  'Ectropy-Business/.roadmap/features/box-architecture/FEATURE.json': { status: 'IN_DEVELOPMENT' },
  'Qullqa/.roadmap/roadmap.json': { features: [{ id: 'lot-check', status: 'planned' }] },
};

function run(items) {
  const dir = mkdtempSync(join(tmpdir(), 'claims-'));
  const page = join(dir, 'p.json');
  writeFileSync(page, JSON.stringify({ sections: [{ sectionId: 's', blocks: [{ blockType: 'list', items }] }] }));
  return spawnSync(process.execPath, ['--import', STUB, BIN, page], { env: { ...process.env, STUB_FILES: JSON.stringify(FILES) }, encoding: 'utf8' });
}

test('a demonstration tag on an in-development Ectropy feature sits at its ceiling', () => {
  const r = run([{ text: 'The record.', tag: { status: 'demonstration', featureRef: 'urn:luhtech:ectropy:feature:box-architecture' } }]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /tag "demonstration" \(partial\) <= real "partial"/);
});

test('a built tag above its feature\'s real status fails', () => {
  const r = run([{ text: 'The lot check.', tag: { status: 'built', featureRef: 'urn:luhtech:qullqa:feature:lot-check' } }]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /tag "built" claims operational but real feature status is "planned"/);
});

test('a built-status tag whose feature does not resolve fails', () => {
  const r = run([{ text: 'x', tag: { status: 'in-progress', featureRef: 'urn:luhtech:qullqa:feature:nope' } }]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no feature "nope"/);
});

test('a status that asserts nothing built is not resolved', () => {
  const r = run([{ text: 'Direction.', tag: { status: 'not-built' } }, { text: 'Untagged.' }]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /0 built-status tag\(s\)/);
});
