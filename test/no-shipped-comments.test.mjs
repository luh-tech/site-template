// The template ships no internal notes to the page (site review 2026-12-04: every venture site carried
// "...on Ectropy's own pre-migration login.astro nav." in its HTML). Astro emits an HTML comment in markup
// into every built page; a {/* */} comment is never emitted. So no .astro file's markup holds an HTML comment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

function astroFiles(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? astroFiles(p) : p.endsWith(".astro") ? [p] : [];
  });
}

test("no .astro markup carries an HTML comment, so no internal note reaches a page", () => {
  const offenders = [];
  for (const f of astroFiles(path.resolve("src"))) {
    const s = readFileSync(f, "utf8");
    const body = s.startsWith("---") ? s.split("---").slice(2).join("---") : s;
    if (/<!--[\s\S]*?-->/.test(body)) offenders.push(path.relative(process.cwd(), f));
  }
  assert.deepEqual(offenders, []);
});
