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

// 0.27.0: options.heroLede 'page' keeps the authored lede on "/"; the default is unchanged.
test("heroLede 'page' keeps the authored lede on \"/\"; the H1, subheading and seo stay brand-derived", () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const bound = applyBrandDefaults(page('/'), brand, { heroLede: 'page' });
    const hero = bound.sections[0];
    assert.equal(hero.heading, 'The tagline.');
    assert.equal('subheading' in hero, false);
    assert.deepEqual(hero.blocks, [{ blockType: 'lede', text: 'Authored lede' }]);
    assert.equal(bound.seo.description, 'The one line.');
    assert.equal(bound.seo.title, 'Acme — The one line.');
  } finally { console.warn = warn; }
});

test("the default (and heroLede 'brand') still sets the lede to the oneLiner", () => {
  const warn = console.warn; console.warn = () => {};
  try {
    for (const opts of [undefined, { heroLede: 'brand' }]) {
      const hero = applyBrandDefaults(page('/'), brand, opts).sections[0];
      assert.deepEqual(hero.blocks, [{ blockType: 'lede', text: 'The one line.' }]);
    }
  } finally { console.warn = warn; }
});

test("heroLede 'page' with no authored lede fails the build, with no fallback to the oneLiner", () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const p = page('/'); p.sections[0].blocks = [];
    assert.throws(() => applyBrandDefaults(p, brand, { heroLede: 'page' }), /heroLede 'page'/);
    assert.throws(() => applyBrandDefaults(page('/'), brand, { heroLede: 'banner' }), /must be 'brand' or 'page'/);
  } finally { console.warn = warn; }
});

test("heroLede 'page' changes nothing on an interior page", () => {
  const hero = applyBrandDefaults(page('/about'), brand, { heroLede: 'page' }).sections[0];
  assert.equal(hero.heading, 'Authored heading');
  assert.deepEqual(hero.blocks, [{ blockType: 'lede', text: 'Authored lede' }]);
});

// 0.28.2: options.seo 'page' keeps the home record's own title and description on "/"; the default is unchanged.
test("seo 'page' keeps the home record's seo on \"/\"; the default stays brand-derived", () => {
  const withSeo = { ...page('/'), seo: { title: 'Ectropy · One record, tied to its place in the building', description: 'The lede.' } };
  const own = applyBrandDefaults(withSeo, brand, { seo: 'page' });
  assert.equal(own.seo.title, 'Ectropy · One record, tied to its place in the building');
  assert.equal(own.seo.description, 'The lede.');
  for (const opts of [undefined, { seo: 'brand' }]) {
    const b = applyBrandDefaults(withSeo, brand, opts);
    assert.equal(b.seo.title, `${brand.identity.name} — ${brand.identity.oneLiner}`);
    assert.equal(b.seo.description, brand.identity.oneLiner);
  }
});

test("seo 'page' with no title fails the build, and an unknown value is refused", () => {
  assert.throws(() => applyBrandDefaults({ ...page('/'), seo: { description: 'd' } }, brand, { seo: 'page' }), /seo 'page' on route "\/" needs seo\.title/);
  assert.throws(() => applyBrandDefaults(page('/'), brand, { seo: 'own' }), /options\.seo must be 'brand' or 'page'/);
});

// 0.28.5: options.heroSubheading 'page' keeps the authored subheading on "/" beside the tagline H1; the default drops it.
test("heroSubheading 'page' keeps the authored subheading on \"/\"; the H1 stays the tagline", () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const hero = applyBrandDefaults(page('/'), brand, { heroLede: 'page', heroSubheading: 'page' }).sections[0];
    assert.equal(hero.heading, 'The tagline.');
    assert.equal(hero.subheading, 'Authored subheading');
    const dropped = applyBrandDefaults(page('/'), brand, { heroSubheading: 'drop' }).sections[0];
    assert.equal('subheading' in dropped, false);
  } finally { console.warn = warn; }
});

test("heroSubheading 'page' with no authored subheading fails the build; an unknown value is refused", () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const p = page('/'); delete p.sections[0].subheading;
    assert.throws(() => applyBrandDefaults(p, brand, { heroSubheading: 'page' }), /heroSubheading 'page'/);
    assert.throws(() => applyBrandDefaults(page('/'), brand, { heroSubheading: 'keep' }), /must be 'drop' or 'page'/);
  } finally { console.warn = warn; }
});

// 0.28.7: options.heroHeading 'page' keeps the home's own H1 on "/"; the default stays the tagline.
test("heroHeading 'page' keeps the authored heading on \"/\"; the default is the tagline", () => {
  const warn = console.warn; console.warn = () => {};
  try {
    assert.equal(applyBrandDefaults(page('/'), brand, { heroHeading: 'page' }).sections[0].heading, 'Authored heading');
    assert.equal(applyBrandDefaults(page('/'), brand, { heroHeading: 'brand' }).sections[0].heading, 'The tagline.');
    assert.equal(applyBrandDefaults(page('/'), brand).sections[0].heading, 'The tagline.');
  } finally { console.warn = warn; }
});

test("heroHeading 'page' with no authored heading fails the build; an unknown value is refused", () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const p = page('/'); delete p.sections[0].heading;
    assert.throws(() => applyBrandDefaults(p, brand, { heroHeading: 'page' }), /heroHeading 'page'/);
    assert.throws(() => applyBrandDefaults(page('/'), brand, { heroHeading: 'keep' }), /must be 'brand' or 'page'/);
  } finally { console.warn = warn; }
});
