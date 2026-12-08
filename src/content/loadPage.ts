import { readFileSync } from 'node:fs';
import { typesetRecord } from '../lib/typeset.js';
import type { PageBlock, PageCta, PageCrossLink } from './page.generated.js';

// 0.36.0: the block, cta and crossLink shapes are generated from content/page (page.generated.ts), never restated.
export type { PageBlock, PageCta, PageCrossLink, PageListItem, PageItemSteps, PageStatusTag, PageBoardWord, PageBoardLink, PageTimelineStep, VentureRef } from './page.generated.js';

export interface PageClaim {
  claimId: string;
  kind: string;
  text: string;
  featureRef?: string;
  sourcedStatus?: string;
}

export interface PageDiagram {
  diagramId: string;
  diagramType: string;
  caption?: string;
  data: unknown;
}

export interface PageSection {
  sectionId: string;
  sectionKind: string;
  heading?: string;
  subheading?: string;
  eyebrow?: string;
  blocks?: PageBlock[];
  claims?: PageClaim[];
  ctas?: PageCta[];
  crossLinks?: PageCrossLink[];
  figures?: unknown[];
  diagrams?: PageDiagram[];
  toolRef?: string;
  [key: string]: unknown;
}

/**
 * `sections` is typed as a real array (not the bare index signature's
 * `unknown`) so a consumer's `page.sections.map(...)` typechecks without
 * a local cast -- found live migrating Ectropy/JobsiteControl/Qullqa/
 * Siltana to this package: `astro check` failed ts(18046) on every one
 * of them ("'page.sections' is of type 'unknown'"), each independently
 * patched with its own `(s: any)` workaround before this fix landed.
 * Other top-level fields stay on the index signature -- only the one
 * every consumer actually iterates gets a real type.
 */
export interface LoadedPage {
  sections: PageSection[];
  [key: string]: unknown;
}

/**
 * Reads a content/page.schema.json instance from disk. The instance is validated in the
 * site repo's CI against schema-registry (schema-registry content-validate.yml),
 * not here: this public package fetches and carries no schema.
 */
export async function loadPage(path: string): Promise<LoadedPage> {
  const raw = readFileSync(path, 'utf-8');
  const instance = JSON.parse(raw);

  return typesetRecord(instance) as LoadedPage;
}
