// A venture mark under a hash-based content-security policy (0.23.2).
//
// VentureMark.astro falls back to the static /brand/{id}-mark.svg for a venture with no
// animated mark. Before 0.23.2 it hid a missing file with an inline onerror handler, which a
// hash policy refuses and which cost a 404 request on every view. staticMarkShipped decides at
// build, from the site's own public/ (as SiteLayout already checks its icon files), whether the
// file exists, so the page carries no handler and never requests a file that is not there.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** The static mark's public path for a venture. */
export function staticMarkPath(brandRef: string): string {
	return `/brand/${brandRef}-mark.svg`;
}

/** Whether the site ships the static mark, read from its public/ directory at build. */
export function staticMarkShipped(brandRef: string, siteRoot: string = process.cwd()): boolean {
	return existsSync(join(siteRoot, 'public', 'brand', `${brandRef}-mark.svg`));
}
