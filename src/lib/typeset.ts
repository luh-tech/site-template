/**
 * 0.26.0 (L4 2026-12-05 05:47: "Real dash yes"): public text shows a real em dash where a record writes "--".
 * Applied once, where a page, site or brand record is loaded, to every string a reader sees; identifiers, links,
 * paths, patterns and code-like values are left as written. The post-build check refuses any "--" that still
 * reaches rendered text, a title or a meta description.
 */
const KEEP_KEYS = new Set([
  'href', 'url', 'src', 'uri', '$id', '$schema', 'id', 'slug', 'route', 'path', 'pattern', 'assetId', 'figureRef',
  'brandRef', 'pageId', 'sectionId', 'diagramId', 'blockId', 'figureId', 'icon', 'sha256', 'contentSha',
]);

export function dash(s: string): string {
  if (/^[a-z]+:\/\//i.test(s) || s.startsWith('/') || s.startsWith('--')) return s;
  // "a -- b" becomes "a — b"; "a--b" becomes "a—b". A run of three or more hyphens is left alone.
  return s.replace(/(?<=\S) -- (?=\S)/g, ' — ').replace(/(?<=[\p{L}\p{N}])--(?=[\p{L}\p{N}])/gu, '—');
}

export function typesetRecord<T>(value: T, key = ''): T {
  // 0.26.1: a value with no whitespace is an id, ref, slug or token and is kept; a field named for a ref can still
  // hold reader text (provenance.sourceRef is a citation), so the field name alone no longer keeps a sentence.
  if (typeof value === 'string') return (KEEP_KEYS.has(key) || !/\s/.test(value) ? value : dash(value)) as T;
  if (Array.isArray(value)) return value.map((v) => typesetRecord(v, key)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = typesetRecord(v, k);
    return out as T;
  }
  return value;
}
