// The ground every site stands on (0.25.0, d-2026-12-04-lb-site-ground-and-marks OUT-1, OUT-2, OUT-6).
//
// Dark only: a site's colours are its brand-identity record's color.dark set, or -- for a brand that carries
// none -- the color.dark set of the ground record it names (luhtech-tokens --ground). There is no light
// rendering to fall back to: a brand with neither fails, naming its brandId.
//
// Every value carries the record it came from and its JSON pointer, so the generated CSS, the theme-color and
// the web manifest each say where their colour is read from. The contrast check (WCAG 2.2 AA, 4.5:1 for text,
// SC 1.4.3) uses @luhtech/figures' contrast() -- the same arithmetic the figure kit and schema-registry's
// tools/figure_palette.py use -- over the pairs brand-identity holds to 4.5:1: ink, muted and accent on canvas
// and on surface, and canvas text on each accent (the button).
import { contrast } from '@luhtech/figures';

/** WCAG 2.2 SC 1.4.3 (Contrast, Minimum), level AA: normal text. */
export const WCAG_AA_TEXT = 4.5;

const DARK_ROLES = ['canvas', 'surface', 'ink', 'muted', 'rule', 'accent'];

function darkSet(record, label) {
  const dark = record?.color?.dark;
  if (!dark) return null;
  for (const role of DARK_ROLES) {
    if (!dark[role]?.oklch || !dark[role]?.hex) {
      throw new Error(`${label} (${record.brandId}) color.dark.${role} has no oklch and hex value`);
    }
  }
  return dark;
}

const at = (record, file, pointer, value) => ({ oklch: value.oklch, hex: value.hex.toUpperCase(), brandId: record.brandId, file, pointer });

/**
 * The site's colour roles on the ground.
 *   brand, brandFile    -- the site's brand-identity record and the path it was read from
 *   ground, groundFile  -- optional: the record whose color.dark the site stands on when its brand has none
 * Returns { canvas, surface, ink, muted, rule, accentPrimary, accentSecondary, groundBrandId }, each value
 * { oklch, hex, brandId, file, pointer }.
 */
export function resolveGround(brand, brandFile, ground, groundFile) {
  if (!brand?.brandId) throw new Error(`${brandFile} is not a brand-identity record (no brandId)`);
  const own = darkSet(brand, brandFile);
  if (own) {
    const v = (role) => at(brand, brandFile, `#/color/dark/${role}`, own[role]);
    return {
      groundBrandId: brand.brandId,
      canvas: v('canvas'), surface: v('surface'), ink: v('ink'), muted: v('muted'), rule: v('rule'),
      accentPrimary: v('accent'), accentSecondary: v('accent'),
    };
  }
  if (!ground) {
    throw new Error(`brand ${brand.brandId} carries no color.dark and names no ground record (--ground <brand-identity file>); the light rendering is closed`);
  }
  const gd = darkSet(ground, groundFile);
  if (!gd) throw new Error(`ground record ${groundFile} (${ground.brandId}) carries no color.dark`);
  const g = (role) => at(ground, groundFile, `#/color/dark/${role}`, gd[role]);
  const canvas = g('canvas');
  const surface = g('surface');
  // L4 2026-12-04 (#618 Q2): a site keeps its own accent only where it passes contrast on the ground, and uses
  // the ground record's accent elsewhere.
  const accent = (slot) => {
    const mine = brand.color?.accent?.[slot];
    if (mine?.hex && mine?.oklch && contrast(mine.hex, canvas.hex) >= WCAG_AA_TEXT && contrast(mine.hex, surface.hex) >= WCAG_AA_TEXT
      && contrast(canvas.hex, mine.hex) >= WCAG_AA_TEXT) {
      return at(brand, brandFile, `#/color/accent/${slot}`, mine);
    }
    return g('accent');
  };
  return {
    groundBrandId: ground.brandId,
    canvas, surface, ink: g('ink'), muted: g('muted'), rule: g('rule'),
    accentPrimary: accent('primary'), accentSecondary: accent('secondary'),
  };
}

/** The text pairs held to 4.5:1, each { fg, bg, ratio } with the role names. */
export function contrastPairs(roles) {
  const pairs = [];
  for (const fg of ['ink', 'muted', 'accentPrimary', 'accentSecondary']) {
    for (const bg of ['canvas', 'surface']) pairs.push([fg, bg]);
  }
  pairs.push(['canvas', 'accentPrimary'], ['canvas', 'accentSecondary']);
  const seen = new Set();
  const out = [];
  for (const [fg, bg] of pairs) {
    // accent-primary and accent-secondary are often one value; the pair is checked once.
    const key = `${roles[fg].hex}/${roles[bg].hex}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ fg, bg, fgHex: roles[fg].hex, bgHex: roles[bg].hex, ratio: contrast(roles[fg].hex, roles[bg].hex) });
  }
  return out;
}

/** The pairs below WCAG 2.2 AA, as messages; empty when every pair passes. */
export function contrastFailures(roles) {
  return contrastPairs(roles)
    .filter((p) => p.ratio < WCAG_AA_TEXT)
    .map((p) => `${p.fg} ${p.fgHex} on ${p.bg} ${p.bgHex} is ${p.ratio.toFixed(2)}:1, below WCAG 2.2 AA ${WCAG_AA_TEXT}:1`);
}
