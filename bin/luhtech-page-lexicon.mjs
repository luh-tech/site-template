#!/usr/bin/env node
/**
 * RULE-CONTENT-PAGE-LEXICON-PROHIBITED-1: a page's text-bearing fields must
 * not contain any term from its own brand's voice.lexicon.prohibited[] or
 * from luhtech-business's (the common portfolio-wide list is already merged
 * into every venture's own list by convention, but this checks both
 * explicitly rather than assuming that merge always holds).
 *
 * Whole-word, case-insensitive match, Markdown syntax stripped from the
 * text before matching (so *emphasis* or [links](url) don't themselves
 * trip a match on their own punctuation). crossLinks[].relationshipLine is
 * exempt -- it is the one schema-legal place a sibling brand name may
 * appear (RULE-CONTENT-PAGE-LEXICON-PROHIBITED-1's own carve-out).
 *
 * Usage: luhtech-page-lexicon <path-to-page.json> <path-to-brand-identity.json> [path-to-luhtech-business-brand-identity.json]
 * Exit 0: clean. Exit 1: any prohibited term found, reported per field.
 *
 * Superseded for CI by the Vale package schema-registry generates from the
 * brand-identity instances (tools/lexicon_vale.py -- one engine that also
 * carries spellings, glosses and prohibitedPatterns, which this bin does
 * not). Kept for local use; it reads surface-scoped items (v1.4.0+).
 */
import { readFileSync } from 'node:fs';

export function stripMarkdown(text) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [label](url) -> label
    .replace(/[*_`]+/g, ''); // bold/italic/code markers
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findViolations(text, terms) {
  const stripped = stripMarkdown(text);
  const hits = [];
  for (const term of terms) {
    // Whole-word: term may itself contain spaces (multi-word phrases like
    // "forks Ectropy"), so \b only anchors the first/last word, not each
    // internal boundary -- correct for phrase matching.
    const re = new RegExp(`\\b${escapeRegExp(term)}\\b`, 'i');
    if (re.test(stripped)) hits.push(term);
  }
  return hits;
}

// The page fields the Vale gate reads (schema-registry tools/lexicon_vale.py, PAGE scopes and
// PAGE_DIAGRAM_FIGURE_FIELDS), one list: d-2026-12-07-sr-page-lexicon-tool-parity. Each entry is
// [scope, path], a path being dot steps where '[]' walks every item of an array; an absent field is
// skipped, never read. test/luhtech-page-lexicon.test.mjs holds this list to a page carrying every field.
export const PAGE_FIELDS = [
  ['seo', 'seo.title'], ['seo', 'seo.description'],
  ['eyebrow', 'sections[].eyebrow'], ['heading', 'sections[].heading'], ['heading', 'sections[].subheading'],
  ['block', 'sections[].blocks[].text'], ['block', 'sections[].blocks[].label'],
  ['block', 'sections[].blocks[].items[].text'], ['block', 'sections[].blocks[].items[].label'],
  ['board', 'sections[].blocks[].words[].value'],
  ['block', 'sections[].blocks[].items[].eyebrow'], ['board', 'sections[].blocks[].links[].label'],
  ['block', 'sections[].blocks[].steps[].title'], ['block', 'sections[].blocks[].steps[].line'],
  ['block', 'sections[].blocks[].caption'],
  ['cta', 'sections[].ctas[].label'], ['claim', 'sections[].claims[].text'],
  ['diagram', 'sections[].diagrams[].caption'],
  ['diagram', 'sections[].diagrams[].data.nodes[].label'], ['diagram', 'sections[].diagrams[].data.nodes[].sub'],
  ['diagram', 'sections[].diagrams[].data.edges[].label'], ['diagram', 'sections[].diagrams[].data.annotations[].label'],
  ['diagram', 'sections[].diagrams[].data.milestones[].label'], ['diagram', 'sections[].diagrams[].data.milestones[].note'],
  ['diagram', 'sections[].diagrams[].data.rays[].label'], ['diagram', 'sections[].diagrams[].data.rings[].label'],
  ['diagram', 'sections[].diagrams[].data.xLabel'], ['diagram', 'sections[].diagrams[].data.yLabel'],
  ['diagram', 'sections[].diagrams[].source.label'], ['diagram', 'sections[].diagrams[].stamp.scenario'],
  ['figure', 'sections[].figures[].label'],
];

function walk(node, steps, path, out) {
  if (node === undefined || node === null) return;
  if (steps.length === 0) {
    if (typeof node === 'string') out.push({ path, text: node });
    return;
  }
  const [step, ...rest] = steps;
  const many = step.endsWith('[]');
  const key = many ? step.slice(0, -2) : step;
  const next = node[key];
  if (many) {
    if (Array.isArray(next)) next.forEach((item, i) => walk(item, rest, `${path}${path ? '.' : ''}${key}[${i}]`, out));
  } else {
    walk(next, rest, `${path}${path ? '.' : ''}${key}`, out);
  }
}

export function collectTextFields(page) {
  const fields = [];
  for (const [, path] of PAGE_FIELDS) walk(page, path.split('.'), '', fields);
  // crossLinks[].relationshipLine is deliberately NOT read -- exempt per
  // RULE-CONTENT-PAGE-LEXICON-PROHIBITED-1's own carve-out, as in the Vale gate.
  return fields;
}

/**
 * Merges a brand's own prohibited list with luhtech-business's, then drops
 * the current brand's own name/id from the result -- LuhTech-Business's
 * list legitimately names every OTHER venture as a sibling, including,
 * from its perspective, this page's own venture. A page obviously mentions
 * its own name constantly (seo.title alone guarantees it); that must never
 * be a violation regardless of which source list it came from.
 */
/**
 * brand-identity v1.4.0+: a prohibited[] item is a bare string (every
 * surface) or {term, surfaces[]} (only the listed surfaces). This bin checks
 * pages, so it keeps bare strings and items whose surfaces include "page".
 */
export function pageTerms(prohibited) {
  return (prohibited ?? [])
    .filter((item) => typeof item === 'string' || (item?.term && (item.surfaces ?? []).includes('page')))
    .map((item) => (typeof item === 'string' ? item : item.term));
}

export function buildProhibitedTerms(brand, luhtechBrand) {
  const terms = new Set([
    ...pageTerms(brand.voice?.lexicon?.prohibited),
    ...pageTerms(luhtechBrand?.voice?.lexicon?.prohibited),
  ]);
  const ownNames = [brand.brandId, brand.identity?.name].filter(Boolean);
  for (const own of ownNames) {
    for (const t of [...terms]) {
      if (t.toLowerCase() === own.toLowerCase()) terms.delete(t);
    }
  }
  return terms;
}

function main() {
  const [, , pagePath, brandPath, luhtechBrandPath] = process.argv;
  if (!pagePath || !brandPath) {
    console.error('Usage: luhtech-page-lexicon <path-to-page.json> <path-to-brand-identity.json> [path-to-luhtech-business-brand-identity.json]');
    process.exit(1);
  }

  const page = JSON.parse(readFileSync(pagePath, 'utf-8'));
  const brand = JSON.parse(readFileSync(brandPath, 'utf-8'));
  const luhtechBrand = luhtechBrandPath ? JSON.parse(readFileSync(luhtechBrandPath, 'utf-8')) : null;

  const terms = buildProhibitedTerms(brand, luhtechBrand);

  if (terms.size === 0) {
    console.log('luhtech-page-lexicon: no prohibited terms found on the brand instance(s) -- nothing to check (voice not yet authored?).');
    return;
  }

  const fields = collectTextFields(page);
  let violationCount = 0;

  for (const field of fields) {
    const hits = findViolations(field.text, terms);
    if (hits.length > 0) {
      violationCount += hits.length;
      console.error(`[VIOLATION] ${field.path}: contains prohibited term(s) [${hits.join(', ')}] -- "${field.text}"`);
    }
  }

  console.log(`\nluhtech-page-lexicon: ${fields.length} field(s) checked against ${terms.size} prohibited term(s), ${violationCount} violation(s).`);
  if (violationCount > 0) process.exit(1);
}

// Only run as a CLI when invoked directly (not when imported for tests).
if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
