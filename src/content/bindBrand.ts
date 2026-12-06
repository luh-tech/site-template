import type { LoadedPage } from './loadPage.js';
import type { LoadedBrand } from './loadBrand.js';

/**
 * GTM-L3 G1.1/G1.2: on the page whose route is "/", the hero heading and
 * lede are the brand's locked tagline/oneLiner, not whatever the page
 * instance authored -- an authored value is overridden with a build
 * warning, matching the dispatch's own "ignored" language. <head> seo on
 * "/" is likewise brand-derived (page.schema.json requires seo.title and
 * seo.description to be non-empty strings, so an authored placeholder is
 * expected there and is overridden the same way). Interior pages keep
 * their own heading and seo verbatim -- G1.2's "<page heading> --
 * <brand.name>" formula is a content-authoring convention for those page
 * instances, not a runtime override, for the same schema-required-field
 * reason the "/" override can't be a conditional "if empty" check either.
 */
/**
 * 0.27.0: options.heroLede. 'brand' (the default) is the behaviour above: on "/" the lede is brand.identity.oneLiner.
 * 'page' keeps the hero's own authored lede block on "/" -- a site opts in when its home opening is longer than the
 * roster descriptor the oneLiner is (brand-identity caps it at 150 characters). The H1 stays the tagline, the subheading
 * is still dropped and seo stays brand-derived either way. With 'page' and no authored lede the build fails: there is
 * no silent fallback to the oneLiner.
 */
export interface BrandDefaultsOptions {
  heroLede?: 'brand' | 'page';
  /**
   * 0.28.2: 'brand' (the default) is today's behaviour, seo on "/" is name -- oneLiner. 'page' keeps the home record's
   * own seo.title and seo.description (page.schema.json requires both, so they are always present). It is an opt-in
   * because every home record already carries an seo, so reading it unconditionally would change every site's title
   * on upgrade; a site moves only when it passes 'page'.
   */
  seo?: 'brand' | 'page';
  /**
   * 0.28.5: 'drop' (the default) is today's behaviour, an authored hero subheading on "/" is dropped with a warning.
   * 'page' keeps it: the H1 stays the brand tagline and the subheading is the home's own second line (L4 2026-12-06
   * 12:08, luh.tech "A venture studio for the built environment. A shared record for buildings."). With 'page' and no
   * authored subheading the build fails.
   */
  heroSubheading?: 'drop' | 'page';
  /**
   * 0.28.7: 'brand' (the default) is today's behaviour, the H1 on "/" is brand.identity.tagline. 'page' keeps the hero's
   * own authored heading as the H1 -- for a home whose reviewed headline is not the brand's tagline (ectropy.ai's locked
   * home, L4 2026-12-06 12:35; the venture homes). With 'page' and no authored heading the build fails.
   */
  heroHeading?: 'brand' | 'page';
}

export function applyBrandDefaults(page: LoadedPage, brand: LoadedBrand, options: BrandDefaultsOptions = {}): LoadedPage {
  const heroLede = options.heroLede ?? 'brand';
  const seoFrom = options.seo ?? 'brand';
  const heroSubheading = options.heroSubheading ?? 'drop';
  const heroHeading = options.heroHeading ?? 'brand';
  if (heroHeading !== 'brand' && heroHeading !== 'page') {
    throw new Error(`[site-template] applyBrandDefaults: options.heroHeading must be 'brand' or 'page', not ${JSON.stringify(heroHeading)}`);
  }
  if (heroSubheading !== 'drop' && heroSubheading !== 'page') {
    throw new Error(`[site-template] applyBrandDefaults: options.heroSubheading must be 'drop' or 'page', not ${JSON.stringify(heroSubheading)}`);
  }
  if (seoFrom !== 'brand' && seoFrom !== 'page') {
    throw new Error(`[site-template] applyBrandDefaults: options.seo must be 'brand' or 'page', not ${JSON.stringify(seoFrom)}`);
  }
  if (heroLede !== 'brand' && heroLede !== 'page') {
    throw new Error(`[site-template] applyBrandDefaults: options.heroLede must be 'brand' or 'page', not ${JSON.stringify(heroLede)}`);
  }
  const route = page.route as string;
  const pageLabel = (page.pageId ?? page.$id ?? '(page)') as string;
  const sections = ((page.sections as any[]) ?? []).map((s) => ({ ...s }));
  const bound: LoadedPage = { ...page, sections };

  if (route !== '/') return bound;

  const heroIdx = sections.findIndex((s) => s.sectionKind === 'hero');
  if (heroIdx !== -1) {
    const hero = { ...sections[heroIdx] };
    if (heroHeading === 'page') {
      if (!String(hero.heading ?? '').trim()) {
        throw new Error(`[site-template] ${pageLabel}: heroHeading 'page' on route "/" needs an authored heading in sections[hero]; there is none.`);
      }
    } else {
      if (hero.heading && hero.heading !== brand.identity.tagline) {
        console.warn(
          `[site-template] ${pageLabel}: sections[hero].heading ("${hero.heading}") ignored on route "/" -- using brand.identity.tagline instead.`
        );
      }
      hero.heading = brand.identity.tagline;
    }
    // 0.26.0: an authored subheading was written for the authored heading the tagline replaces, so beside the
    // tagline and the oneLiner it restated or contradicted them (two stacked intro lines on every venture site).
    // On "/" the hero is the brand's two lines; an authored subheading is dropped with the same build warning.
    if (heroSubheading === 'page') {
      if (!String(hero.subheading ?? '').trim()) {
        throw new Error(
          `[site-template] ${pageLabel}: heroSubheading 'page' on route "/" needs an authored subheading in sections[hero]; there is none.`
        );
      }
    } else if (hero.subheading) {
      console.warn(
        `[site-template] ${pageLabel}: sections[hero].subheading ("${hero.subheading}") ignored on route "/" -- the hero is brand.identity.tagline and oneLiner.`
      );
      delete hero.subheading;
    }

    const blocks = [...(hero.blocks ?? [])];
    const ledeIdx = blocks.findIndex((b: any) => b.blockType === 'lede');
    if (heroLede === 'page') {
      if (ledeIdx === -1 || !String(blocks[ledeIdx].text ?? '').trim()) {
        throw new Error(
          `[site-template] ${pageLabel}: heroLede 'page' on route "/" needs an authored lede block in sections[hero]; there is none, and the oneLiner is not used in its place.`
        );
      }
    } else {
      const ledeBlock = { blockType: 'lede', text: brand.identity.oneLiner };
      if (ledeIdx !== -1) blocks[ledeIdx] = ledeBlock;
      else blocks.unshift(ledeBlock);
    }
    hero.blocks = blocks;

    sections[heroIdx] = hero;
  }

  const seo = { ...(bound.seo as { title?: string; description?: string }) };
  if (seoFrom === 'page') {
    if (!seo.title || !seo.description) {
      throw new Error(`[site-template] ${pageLabel}: seo 'page' on route "/" needs seo.title and seo.description in the page record.`);
    }
    bound.seo = seo;
    return bound;
  }
  const computedTitle = `${brand.identity.name} — ${brand.identity.oneLiner}`;
  if (seo.title && seo.title !== computedTitle) {
    console.warn(
      `[site-template] ${pageLabel}: seo.title ("${seo.title}") overridden on route "/" -- using brand-derived default.`
    );
  }
  seo.title = computedTitle;
  if (seo.description && seo.description !== brand.identity.oneLiner) {
    console.warn(
      `[site-template] ${pageLabel}: seo.description ("${seo.description}") overridden on route "/" -- using brand.identity.oneLiner.`
    );
  }
  seo.description = brand.identity.oneLiner;
  bound.seo = seo;

  return bound;
}
