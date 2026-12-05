import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFigures, configureFigures, figureFor } from "../src/content/figures.ts";

const rec = (id) => ({ figureId: `urn:luhtech:luhtech:figure:${id}`, title: id });

test("figure records load by figureId; a missing dir is no figures", () => {
  const dir = mkdtempSync(join(tmpdir(), "figs-"));
  writeFileSync(join(dir, "a.json"), JSON.stringify(rec("a")));
  writeFileSync(join(dir, "b.json"), JSON.stringify(rec("b")));
  assert.deepEqual(Object.keys(loadFigures(dir)), ["urn:luhtech:luhtech:figure:a", "urn:luhtech:luhtech:figure:b"]);
  assert.deepEqual(loadFigures(join(dir, "none")), {});
  writeFileSync(join(dir, "c.json"), JSON.stringify(rec("a")));
  assert.throws(() => loadFigures(dir), /appears twice/);
});

test("a figureRef resolves through the site's registry, and a dangling one fails the build", () => {
  assert.throws(() => figureFor("urn:luhtech:luhtech:figure:a"), /not called configureFigures/);
  configureFigures({ records: { "urn:luhtech:luhtech:figure:a": rec("a") }, theme: { brandId: "x", mode: "dark" } });
  assert.equal(figureFor("urn:luhtech:luhtech:figure:a").record.title, "a");
  assert.throws(() => figureFor("urn:luhtech:luhtech:figure:zzz"), /not among this site's figure records/);
});

// 0.25.0: the sites are dark only, so a figure is drawn in the theme built with mode 'dark'.
import { buildTheme } from "@luhtech/figures";
import { readFileSync } from "node:fs";

test("configureFigures refuses a theme not built in dark mode, and a dark theme's surface is the brand's chart dark surface", () => {
  const brand = JSON.parse(readFileSync(new URL("./fixtures/brand/luhtech-business.json", import.meta.url), "utf8"));
  assert.throws(() => configureFigures({ records: {}, theme: buildTheme(brand) }), /mode "light".*'dark'/);
  assert.throws(() => configureFigures({ records: {}, theme: { brandId: "x" } }), /mode undefined/);
  const dark = buildTheme(brand, undefined, undefined, "dark");
  assert.equal(dark.surface.toUpperCase(), brand.color.chart.surfaces.dark.surface.hex);
  configureFigures({ records: {}, theme: dark });
});
