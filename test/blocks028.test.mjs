// 0.28.0 (LuhTech-Business d-2026-12-05-lb-site-template-0-28-blocks): status tags on list items, an icon per
// connection-graph node, and the board block, as content/page 2.12.0 states them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STATUS_LABELS, statusLabel } from '../src/lib/statusTags.ts';
import { ICONS, iconFor } from '../src/lib/icons.ts';
import { resolveBoardWords } from '../src/lib/boardWords.ts';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('the status set is content/page 2.12.0 statusTag, word for word', () => {
	assert.deepEqual(Object.keys(STATUS_LABELS), ['published', 'published-draft', 'demonstration', 'built', 'in-development', 'in-progress',
		'in-design', 'planned', 'concept', 'proposed', 'next', 'not-built', 'not-yet-in-service', 'at-proposal']);
	assert.equal(statusLabel('not-built', 'x'), 'Not built');
	assert.equal(statusLabel('published-draft', 'x'), 'Published as a draft');
});

test('a status outside the set fails the build, naming where', () => {
	assert.throws(() => statusLabel('live', 'home intent[0]'), /home intent\[0\]: status "live"/);
});

test('a node icon names the shared set; an unknown id fails the build', () => {
	assert.equal(iconFor('location-pin', 'x'), 'MapPin');
	assert.throws(() => iconFor('map-pin', 'flow node a'), /flow node a: icon "map-pin" is not in the shared line-icon set/);
});

test('Icon.astro and ConnectionGraph.astro read the one icon map', () => {
	assert.match(read('components/Icon.astro'), /from '\.\.\/lib\/icons'/);
	assert.doesNotMatch(read('components/Icon.astro'), /'voxel-grid': 'Boxes'/);
	assert.match(read('components/diagrams/ConnectionGraph.astro'), /iconFor\(/);
	assert.ok(Object.keys(ICONS).length >= 26);
});

test('board words: values pass through, a linked sibling takes its directory name', () => {
	const out = resolveBoardWords([{ role: 'label', value: 'THE VENTURES' }, { role: 'label', brandRef: 'qullqa' }], [{ brandRef: 'qullqa' }]);
	assert.deepEqual(out, [{ role: 'label', value: 'THE VENTURES' }, { role: 'label', value: 'Qullqa' }]);
});

test('a board sibling the section does not cross-link fails the build', () => {
	assert.throws(() => resolveBoardWords([{ role: 'label', brandRef: 'viiva' }], [{ brandRef: 'qullqa' }], 'portfolio board'),
		/portfolio board: names viiva but the section's crossLinks do not carry it/);
});

test('Block.astro draws list items with their tag, and a board through Board.astro', () => {
	const src = read('components/Block.astro');
	assert.match(src, /statusLabel\(/);
	assert.match(src, /block\.items/);
	assert.match(src, /<Board\b/);
	assert.match(src, /resolveBoardWords\(/);
});

test('every section passes its crossLinks to its blocks, so a board can name a linked sibling', () => {
	for (const s of ['Legal', 'Problem', 'Status', 'Hero', 'Sources', 'Audiences', 'Cta', 'Article', 'Approach', 'Open', 'Proof']) {
		const src = read(`components/sections/${s}.astro`);
		for (const m of src.matchAll(/<Block [^>]*>/g)) assert.match(m[0], /crossLinks=\{section\.crossLinks\}/, `${s}: ${m[0]}`);
	}
});

test('a board block draws its caption under the board', () => {
	const src = read('components/Block.astro');
	assert.match(src, /data-board-block[\s\S]*<Board\b[\s\S]*block\.caption && <p/);
});
