// The shared line-icon set (iconSetId gtm-surface-line-icons-v1): each id a page may name, and the
// @lucide/astro icon it draws. Icon.astro and ConnectionGraph.astro read this one map, so a node icon
// (content/page 2.12.0) and a section icon name the same set. GENERIC ids are safe on any venture;
// CONSTRUCTION ids are for construction-venture sites only (see Icon.astro).
export const ICONS = {
	'voxel-grid': 'Boxes',
	'location-pin': 'MapPin',
	'decision-chain': 'GitBranch',
	'cost-tag': 'Tag',
	'field-inspection': 'ClipboardCheck',
	'schema-doc': 'FileCode',
	'integration-plug': 'Plug',
	'sync-loop': 'RefreshCw',
	'hard-hat': 'HardHat',
	'building': 'Building', // 0.28.8: Building2 was renamed BuildingComplex in @lucide/astro 1.46 and is gone from its icons; Building exists in every 1.x
	'field-team': 'Construction',
	'zone-map': 'Map',
	'audit-trail': 'ClipboardList',
	'change-order': 'FilePenLine',
	'studio-compass': 'Compass',
	'portfolio-grid': 'LayoutGrid',
	'code-bracket': 'Code',
	'team-people': 'Users',
	'crane': 'Hammer',
	'handshake': 'Handshake',
	'rocket': 'Rocket',
	'data-flow': 'Network',
	'mail-envelope': 'Mail',
	'message-bubble': 'MessageCircle',
	'external-link': 'ExternalLink',
	'lock': 'Lock',
} as const;

export type IconId = keyof typeof ICONS;

/** The lucide name for an id the page names; an id outside the set fails the build, naming where. */
export function iconFor(id: string, where: string): (typeof ICONS)[IconId] {
	const name = (ICONS as Record<string, (typeof ICONS)[IconId]>)[id];
	if (!name) throw new Error(`[site-template] ${where}: icon "${id}" is not in the shared line-icon set (${Object.keys(ICONS).join(', ')})`);
	return name;
}
