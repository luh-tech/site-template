// content/page 2.12.0 board block: its words as Board.astro takes them. A sibling drawn on the board is a
// word carrying brandRef and no value; its name comes from the venture directory, and only when the
// section's crossLinks carry that brand -- the one place a sibling may be named (content_validate's
// CROSSLINKS check refuses the same thing before the build).
import type { BoardText } from './boards.ts';
import { VENTURE_DIRECTORY } from './venture-directory.generated.ts';

export type BoardWord = { role?: string; value?: string; brandRef?: string };

export function resolveBoardWords(words: BoardWord[], crossLinks: { brandRef: string }[] = [], where = 'board'): BoardText[] {
	const linked = new Set(crossLinks.map((c) => c.brandRef));
	return (words ?? []).map((w) => {
		if (!w.brandRef) return { role: w.role, value: w.value ?? '' };
		if (!linked.has(w.brandRef)) throw new Error(`[site-template] ${where}: names ${w.brandRef} but the section's crossLinks do not carry it`);
		const name = VENTURE_DIRECTORY[w.brandRef]?.name;
		if (!name) throw new Error(`[site-template] ${where}: ${w.brandRef} has no name in the venture directory`);
		return { role: w.role, value: name };
	});
}
