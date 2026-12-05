// 0.25.0 (d-2026-12-04-lb-site-ground-and-marks OUT-3, OUT-6): the mark set is drawn from bytes that hash to
// their asset-bank records, with nothing a content-security policy must allow. No network: --bytes reads the
// fixture bytes.
//
// Fixtures, unchanged: test/fixtures/mark-set/luhtech-marks.json is schema-registry
// schemas/_instances/mark-set/luhtech-marks.json at d6abaadbcd4a3103771b2dc7b8867cf587f7e592 (19 members, all
// draft); asset-bank.marks.json and bytes/*.svg are LuhTech-Business content/assets/marks/ at
// 3d5d379a46183d5adb6ca42bc8c46074de1e862f (the 19 members' bytes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { verifyMarkSet, run, cspProblems, rootViewBox } from '../bin/luhtech-sync-mark-set.mjs';
import { loadAssetRecords, byteReader } from '../bin/lib/assetBank.mjs';
import { loadMarkSet, markFor, inlinedMarkProblems } from '../src/lib/markSet.ts';

const FIX = new URL('./fixtures/mark-set/', import.meta.url).pathname;
const RECORDS = join(FIX, 'asset-bank.marks.json');
const BYTES = join(FIX, 'bytes');
const REAL = JSON.parse(readFileSync(join(FIX, 'luhtech-marks.json'), 'utf8'));
const sha = (b) => createHash('sha256').update(b).digest('hex');
// The same set with every member approved, built in memory -- the fixture record itself stays as published.
const approved = () => ({ ...structuredClone(REAL), members: REAL.members.map((m) => ({ ...m, status: 'approved' })) });

function site(markSet = approved()) {
  const root = mkdtempSync(join(tmpdir(), 'mark-set-'));
  writeFileSync(join(root, 'marks.json'), JSON.stringify(markSet));
  cpSync(BYTES, join(root, 'bytes'), { recursive: true });
  cpSync(RECORDS, join(root, 'asset-bank.marks.json'));
  return root;
}

test('a draft member fails the sync, naming every markId; nothing is written', async () => {
  const root = site(REAL);
  await assert.rejects(run(['marks.json', 'asset-bank.marks.json', '--bytes', 'bytes'], root), (e) => {
    for (const m of REAL.members) assert.match(e.message, new RegExp(`${m.markId}: status draft`));
    return true;
  });
  assert.equal(existsSync(join(root, 'src/generated/mark-set')), false);
});

test('every approved member is verified and written unaltered, with a manifest of assetId, sha256, viewBox and line', async () => {
  const root = site();
  const { count } = await run(['marks.json', 'asset-bank.marks.json', '--bytes', 'bytes'], root);
  assert.equal(count, 19);
  const out = join(root, 'src/generated/mark-set');
  const manifest = JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
  assert.equal(manifest.markSet.id, REAL.$id);
  const records = loadAssetRecords([RECORDS]);
  for (const m of REAL.members) {
    const rec = records.get(m.assetId).record;
    const entry = manifest.marks[m.markId];
    assert.deepEqual({ assetId: entry.assetId, sha256: entry.sha256, viewBox: entry.viewBox, line: entry.line },
      { assetId: m.assetId, sha256: rec.sha256, viewBox: REAL.grammar.viewBox, line: m.line }, m.markId);
    const original = readFileSync(join(BYTES, rec.uri.split('/').pop()));
    assert.deepEqual(readFileSync(join(out, entry.file)), original, `${m.markId} bytes unaltered`);
  }
});

test('the sync refuses bytes whose sha256 differs from the asset-bank record (seeded mismatch), naming the markId', async () => {
  const root = site();
  const victim = REAL.members[2];
  const rec = loadAssetRecords([RECORDS]).get(victim.assetId).record;
  appendFileSync(join(root, 'bytes', rec.uri.split('/').pop()), ' ');
  await assert.rejects(run(['marks.json', 'asset-bank.marks.json', '--bytes', 'bytes'], root),
    new RegExp(`${victim.markId}: ${victim.assetId} bytes hash to [0-9a-f]{64}, its asset-bank record says ${rec.sha256} -- refused`));
  assert.equal(existsSync(join(root, 'src/generated/mark-set')), false, 'nothing written on a refusal');
});

test('a member with no asset-bank record, or a record of the wrong kind, fails naming the markId', async () => {
  const set = approved();
  set.members[0].assetId = 'mark-not-banked';
  const records = loadAssetRecords([RECORDS]);
  const wrong = structuredClone(records.get(set.members[1].assetId));
  wrong.record.bankType = 'diagram';
  records.set(set.members[1].assetId, wrong);
  const { problems } = await verifyMarkSet(set, records, byteReader(BYTES));
  assert.deepEqual(problems, [
    `${set.members[0].markId}: assetId mark-not-banked has no asset-bank record`,
    `${set.members[1].markId}: ${set.members[1].assetId} is diagram image/svg+xml, not icon image/svg+xml`,
  ]);
});

test('CSP: every member inlines with no style element, no script, no style or on* attribute', async () => {
  const { marks, problems } = await verifyMarkSet(approved(), loadAssetRecords([RECORDS]), byteReader(BYTES));
  assert.deepEqual(problems, []);
  assert.equal(marks.length, REAL.members.length);
  for (const m of marks) {
    const markup = m.bytes.toString('utf8');
    assert.deepEqual(cspProblems(markup), [], m.markId);
    assert.doesNotMatch(markup, /<style|<script|\sstyle=|\son[a-z]+=/i, m.markId);
  }
});

test('a mark carrying a <style>, a style attribute or a handler is refused even when its hash matches its record', async () => {
  const root = mkdtempSync(join(tmpdir(), 'mark-unsafe-'));
  const cases = {
    styled: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>.a{}</style><path d="M0 0"/></svg>',
    attr: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path style="fill:red" d="M0 0"/></svg>',
    handler: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" onload="x()"><path d="M0 0"/></svg>',
    wide: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0"/></svg>',
  };
  const records = new Map();
  for (const [id, svg] of Object.entries(cases)) {
    writeFileSync(join(root, `${id}.svg`), svg);
    records.set(id, { record: { assetId: id, bankType: 'icon', mimeType: 'image/svg+xml', uri: `https://bank.invalid/icon/${id}.svg`, sha256: sha(svg) } });
  }
  const set = { $id: 'urn:x', grammar: { viewBox: '0 0 64 64' }, members: Object.keys(cases).map((id) => ({ markId: id, assetId: id, line: id, status: 'approved' })) };
  const { marks, problems } = await verifyMarkSet(set, records, byteReader(root));
  assert.equal(marks.length, 0);
  assert.match(problems[0], /^styled: .*a <style> element/);
  assert.match(problems[1], /^attr: .*a style attribute/);
  assert.match(problems[2], /^handler: .*an on\* event attribute/);
  assert.match(problems[3], /^wide: .*viewBox "0 0 24 24" is not the set's grammar.viewBox "0 0 64 64"/);
  assert.equal(rootViewBox('<g/>'), null);
});

test('Mark reads the synced set: an unknown markId fails the build, and tampered bytes are caught at build', async () => {
  const root = site();
  await run(['marks.json', 'asset-bank.marks.json', '--bytes', 'bytes'], root);
  const dir = join(root, 'src/generated/mark-set');
  const id = REAL.members[0].markId;
  assert.equal(markFor(id, dir).line, REAL.members[0].line);
  assert.throws(() => markFor('no-such-mark', dir), /Mark: markId no-such-mark is not in this site's mark set/);
  const root2 = site();
  await run(['marks.json', 'asset-bank.marks.json', '--bytes', 'bytes'], root2);
  const dir2 = join(root2, 'src/generated/mark-set');
  appendFileSync(join(dir2, `${id}.svg`), '<!-- -->');
  assert.throws(() => loadMarkSet(dir2), new RegExp(`mark ${id}: ${id}.svg hashes to`));
  assert.throws(() => loadMarkSet(join(root2, 'nowhere')), /run luhtech-sync-mark-set/);
});

test('a built page: every inlined mark hashes to the manifest, and an altered one is named', async () => {
  const root = site();
  await run(['marks.json', 'asset-bank.marks.json', '--bytes', 'bytes'], root);
  const set = loadMarkSet(join(root, 'src/generated/mark-set'));
  // What Mark.astro emits: its wrapper around the bytes, inlined by set:html.
  const page = Object.values(set).map((m) => `<span class="inline-block h-8 w-8" role="img" aria-label="${m.line}" data-mark="${m.markId}">${m.markup}</span>`).join('\n');
  assert.deepEqual(inlinedMarkProblems(page, set), []);
  const first = Object.values(set)[0];
  const recoloured = page.replace(first.markup, first.markup.replace('#E9EDF5', '#FFFFFF'));
  assert.deepEqual(inlinedMarkProblems(recoloured, set).map((p) => p.split(':')[0]), [first.markId]);
});

test('Mark.astro inlines the verified bytes unaltered, named by the line unless a label is given, with no style or script', () => {
  const src = readFileSync(new URL('../src/components/Mark.astro', import.meta.url), 'utf8');
  const markup = src.slice(src.indexOf('---', 3) + 3);
  assert.match(src, /const mark = markFor\(markId\);/);
  assert.match(markup, /set:html=\{mark\.markup\}/);
  assert.match(markup, /role="img"/);
  assert.match(markup, /aria-label=\{label \?\? mark\.line\}/);
  assert.doesNotMatch(markup, /\sstyle=|<style|<script|\son[a-z]+=/i);
});
