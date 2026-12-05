// 0.26.0 (L4 2026-12-05 "Real dash yes"): no "--" reaches the reader.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dash, typesetRecord } from '../src/lib/typeset.ts';
import { checkHtml } from '../bin/luhtech-seo-check.mjs';

test('a spaced or joined double hyphen becomes an em dash; links, flags and ids are left as written', () => {
  assert.equal(dash('design -- construct -- operate'), 'design — construct — operate');
  assert.equal(dash('one--two'), 'one—two');
  assert.equal(dash('https://example.org/a--b'), 'https://example.org/a--b');
  assert.equal(dash('--ground'), '--ground');
  assert.equal(dash('a --- b'), 'a --- b');
});

test('a record is typeset in every reader string, never in its ids, links or refs', () => {
  const page = { pageId: 'a--b', seo: { title: 'X -- Y', description: 'one -- two' }, sections: [{ sectionId: 's--1', heading: 'H -- I', ctas: [{ label: 'Go -- now', href: '/a--b/' }], crossLinks: [{ brandRef: 'x--y' }] }] };
  const out = typesetRecord(page);
  assert.equal(out.seo.title, 'X — Y');
  assert.equal(out.seo.description, 'one — two');
  assert.equal(out.sections[0].heading, 'H — I');
  assert.equal(out.sections[0].ctas[0].label, 'Go — now');
  assert.equal(out.sections[0].ctas[0].href, '/a--b/');
  assert.equal(out.pageId, 'a--b');
  assert.equal(out.sections[0].sectionId, 's--1');
  assert.equal(out.sections[0].crossLinks[0].brandRef, 'x--y');
  assert.ok(!JSON.stringify([out.seo, out.sections[0].heading, out.sections[0].ctas[0].label]).includes(' -- '));
});

test('the post-build check refuses "--" in reader text, the title or the meta description, and ignores code, styles and comments', () => {
  const page = (title, desc, body) => `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="https://x/"><link rel="icon" href="/i.svg"><meta property="og:image" content="https://x/o.png"><style>:root{--color-ink:#fff}</style></head><body><!-- note -->${body}<code>npm i --save</code></body></html>`;
  const msg = (h) => checkHtml(h).errors.filter((e) => e.includes('double hyphen'));
  assert.deepEqual(msg(page('A title long enough to pass', 'A description that is long enough to satisfy the seventy character minimum.', '<p>Plain — text</p>')), []);
  assert.equal(msg(page('A -- title', 'A description that is long enough to satisfy the seventy character minimum.', '<p>x</p>')).length, 1);
  assert.equal(msg(page('A title', 'One -- two, a description long enough to satisfy the seventy character minimum.', '<p>x</p>')).length, 1);
  assert.equal(msg(page('A title', 'A description that is long enough to satisfy the seventy character minimum.', '<p>one -- two</p>')).length, 1);
});

test('0.26.1: a citation in a field named for a ref is reader text; a bare id in any field is kept', () => {
  const out = typesetRecord({ figures: [{ provenance: { sourceRef: 'USPTO -- adjustable acoustic panel systems' } }], brandRef: 'urn:luhtech:x--y', label: 'a--b' });
  assert.equal(out.figures[0].provenance.sourceRef, 'USPTO — adjustable acoustic panel systems');
  assert.equal(out.brandRef, 'urn:luhtech:x--y');
  assert.equal(out.label, 'a--b', 'a single token with no space is kept as written');
});
