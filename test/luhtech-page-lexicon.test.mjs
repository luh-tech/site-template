import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findViolations, buildProhibitedTerms, collectTextFields } from '../bin/luhtech-page-lexicon.mjs';

test('findViolations: whole-word, case-insensitive, multi-word phrase', () => {
  assert.deepEqual(findViolations('This forks Ectropy internally', ['forks Ectropy']), ['forks Ectropy']);
  assert.deepEqual(findViolations('FORKS ECTROPY', ['forks ectropy']), ['forks ectropy']);
  assert.deepEqual(findViolations('a forklift', ['fork']), []); // whole-word: "fork" must not match inside "forklift"
});

test('findViolations: strips markdown before matching', () => {
  assert.deepEqual(findViolations('a [DAO](https://example.com) reference', ['DAO']), ['DAO']);
  assert.deepEqual(findViolations('**DAO** in bold', ['DAO']), ['DAO']);
});

test('buildProhibitedTerms: drops the current brand\'s own name even when it comes from luhtechBrand\'s list', () => {
  // Regression test: LuhTech-Business's own prohibited list legitimately
  // names every OTHER venture as a sibling -- including, from its own
  // perspective, the venture whose page is being checked right now. Found
  // live during C1 smoke-testing: checking Replique's page against
  // Replique's own brand (correctly excludes "Replique") merged with
  // LuhTech-Business's brand (which legitimately includes "Replique" as
  // one of its 9 siblings) produced a false-positive violation on
  // Replique's own name before this fix.
  const repliqueBrand = {
    brandId: 'replique',
    identity: { name: 'Replique' },
    voice: { lexicon: { prohibited: ['DAO', 'LuhTech', 'Ectropy'] } }, // correctly excludes itself
  };
  const luhtechBrand = {
    brandId: 'luhtech-business',
    identity: { name: 'LuhTech' },
    voice: { lexicon: { prohibited: ['DAO', 'Ectropy', 'Replique', 'Qullqa'] } }, // includes Replique (sibling from LuhTech's view)
  };
  const terms = buildProhibitedTerms(repliqueBrand, luhtechBrand);
  assert.ok(!terms.has('Replique'), '"Replique" must be dropped -- it is the current brand\'s own name');
  assert.ok(![...terms].some((t) => t.toLowerCase() === 'replique'));
  assert.ok(terms.has('DAO'));
  assert.ok(terms.has('Ectropy'));
  assert.ok(terms.has('Qullqa'));
});

test('collectTextFields: excludes crossLinks relationshipLine (the schema-legal sibling-mention carve-out)', () => {
  const page = {
    seo: { title: 'T', description: 'D' },
    sections: [
      {
        sectionId: 'open',
        sectionKind: 'open',
        blocks: [{ blockType: 'paragraph', text: 'body text' }],
        crossLinks: [{ brandRef: 'ohjaus', relationshipLine: 'Ohjaus supplies sensing.', href: 'https://ohjaus.ai' }],
      },
    ],
  };
  const fields = collectTextFields(page);
  const paths = fields.map((f) => f.path);
  assert.ok(!paths.some((p) => p.includes('crossLinks')), 'crossLinks fields must never be collected for lexicon checking');
});

test('buildProhibitedTerms: brand-identity v1.4.0+ surface-scoped items -- page-scoped kept, deck-only dropped', () => {
  const brand = { brandId: 'qullqa', voice: { lexicon: { prohibited: [] } } };
  const luhtech = {
    voice: {
      lexicon: {
        prohibited: [
          'fork',
          { term: 'Ectropy', surfaces: ['page'] },
          { term: 'pilot', surfaces: ['page', 'article', 'social'] },
          { term: 'deck-only term', surfaces: ['deck'] },
        ],
      },
    },
  };
  const terms = buildProhibitedTerms(brand, luhtech);
  assert.deepEqual([...terms].sort(), ['Ectropy', 'fork', 'pilot']);
});

// d-2026-12-07-sr-page-lexicon-tool-parity: the tool reads the Vale gate's page fields, one list.
import { PAGE_FIELDS } from '../bin/luhtech-page-lexicon.mjs';

function pageWithEveryField() {
  // One string per PAGE_FIELDS entry, its value naming its own path, so a field read or missed is visible.
  const page = {};
  for (const [, path] of PAGE_FIELDS) {
    let node = page;
    const steps = path.split('.');
    steps.forEach((step, i) => {
      const many = step.endsWith('[]');
      const key = many ? step.slice(0, -2) : step;
      const last = i === steps.length - 1;
      if (many) {
        node[key] = node[key] ?? [{}];
        node = node[key][0];
      } else if (last) {
        node[key] = `v:${path}`;
      } else {
        node[key] = node[key] ?? {};
        node = node[key];
      }
    });
  }
  return page;
}

test('collectTextFields reads every Vale page field once, and only those', () => {
  const texts = collectTextFields(pageWithEveryField()).map((f) => f.text).sort();
  assert.deepEqual(texts, PAGE_FIELDS.map(([, p]) => `v:${p}`).sort());
  assert.equal(PAGE_FIELDS.length, 31); // tools/lexicon_vale.py: 17 page scopes + 14 diagram and figure fields
});

test('an items-only list block is read, not thrown on, and a term in a list item is caught', () => {
  const page = { sections: [{ sectionId: 's', blocks: [{ blockType: 'list', items: [{ text: 'A HaaS offer', label: 'L', eyebrow: 'E' }] }] }] };
  const fields = collectTextFields(page);
  assert.deepEqual(fields.map((f) => f.path), ['sections[0].blocks[0].items[0].text', 'sections[0].blocks[0].items[0].label', 'sections[0].blocks[0].items[0].eyebrow']);
  const hits = fields.flatMap((f) => findViolations(f.text, new Set(['HaaS'])));
  assert.deepEqual(hits, ['HaaS']);
});
