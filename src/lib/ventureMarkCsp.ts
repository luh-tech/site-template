// A venture mark under a hash-based content-security policy (0.23.2).
//
// VentureMark.astro falls back to the static /brand/{id}-mark.svg for a venture with no
// animated mark. Before 0.23.2 it hid a missing file with an inline onerror handler, which a
// hash policy refuses and which cost a 404 request on every view. staticMarkShipped decides at
// build, from the site's own public/ (as SiteLayout already checks its icon files), whether the
// file exists, so the page carries no handler and never requests a file that is not there.
//
// 0.23.3: an animated mark inlines its own <style>, which Astro does not hash. A site whose page carries
// a hash policy opts in with SiteLayout's cspMarkHashes, and the layout registers ventureMarkStyleHashes()
// -- computed from the same generated markup VentureMark inlines, never hand-typed -- before the policy
// meta renders. A site without a policy never opts in, so the layout never reads Astro.csp and the build
// logs no '[csp] context.csp was used ... but CSP was not configured' warning.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { VENTURE_MARKS, type VentureMarkEntry } from './venture-marks.generated.ts';

/** The static mark's public path for a venture. */
export function staticMarkPath(brandRef: string): string {
	return `/brand/${brandRef}-mark.svg`;
}

/** Whether the site ships the static mark, read from its public/ directory at build. */
export function staticMarkShipped(brandRef: string, siteRoot: string = process.cwd()): boolean {
	return existsSync(join(siteRoot, 'public', 'brand', `${brandRef}-mark.svg`));
}

/** The CSP source of every <style> body in the animated marks: 'sha256-<base64>' per distinct body. */
export function ventureMarkStyleHashes(marks: Record<string, VentureMarkEntry> = VENTURE_MARKS): string[] {
	const hashes = new Set<string>();
	for (const { markup } of Object.values(marks)) {
		for (const style of markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
			hashes.add(`sha256-${createHash('sha256').update(style[1], 'utf8').digest('base64')}`);
		}
	}
	return [...hashes];
}
