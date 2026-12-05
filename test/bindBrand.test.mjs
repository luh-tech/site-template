// 0.26.0: on "/", the hero is the brand's tagline and oneLiner; an authored subheading is dropped, never stacked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBrandDefaults } from '../src/content/bindBrand.ts';

const brand = { identity: { name: 'Acme', tagline: 'The tagline.', oneLiner: 'The one line.' } };
const page = (route) => ({
  pageId: 'home',
  route,
  seo: { title: 'x', description: 'y' },
  sections: [{ sectionId: 'hero', sectionKind: 'hero', heading: 'Authored heading', subheading: 'Authored subheading', blocks: [{ blockType: 'lede', text: 'Authored lede' }] }],
});

test('on "/" the hero is the tagline and oneLiner, with no authored subheading', () => {
  const warn = console.warn;
  const warned = [];
  console.warn = (m) => warned.push(m);
  try {
    const hero = applyBrandDefaults(page('/'), brand).sections[0];
    assert.equal(hero.heading, 'The tagline.');
    assert.equal('subheading' in hero, false);
    assert.deepEqual(hero.blocks, [{ blockType: 'lede', text: 'The one line.' }]);
    assert.ok(warned.some((m) => m.includes('subheading')), 'the dropped subheading is named in a build warning');
  } finally {
    console.warn = warn;
  }
});

test('an interior page keeps its own heading and subheading', () => {
  const hero = applyBrandDefaults(page('/about'), brand).sections[0];
  assert.equal(hero.heading, 'Authored heading');
  assert.equal(hero.subheading, 'Authored subheading');
});
