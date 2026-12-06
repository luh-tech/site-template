// content/page 2.12.0 definitions.statusTag: the one closed set of statuses a list item may show, and the
// words each is shown as. The words live here, never on the page, so one word means one state on every site.
export const STATUS_LABELS = {
	published: 'Published',
	'published-draft': 'Published as a draft',
	demonstration: 'Demonstration',
	built: 'Built',
	'in-development': 'In development',
	'in-progress': 'In progress',
	'in-design': 'In design',
	planned: 'Planned',
	concept: 'Concept',
	proposed: 'Proposed',
	next: 'Next',
	'not-built': 'Not built',
	'not-yet-in-service': 'Not yet in service',
	'at-proposal': 'At proposal',
} as const;

export type StatusId = keyof typeof STATUS_LABELS;

/** The words for a status; a status outside the set fails the build, naming where. */
export function statusLabel(status: string, where: string): string {
	const label = (STATUS_LABELS as Record<string, string>)[status];
	if (!label) throw new Error(`[site-template] ${where}: status "${status}" is not in content/page's statusTag set`);
	return label;
}
