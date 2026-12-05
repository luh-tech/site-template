# @luhtech/site-template

One Astro component library renders every LuhTech venture marketing site from
its own `content/page.schema.json` + `content/site.schema.json` instances.
Copy is a derived surface -- the instances are the authored source, this
package is the renderer. Since 0.18.0 the package fetches and carries no
schema: each site repo validates its instances in its own CI against
schema-registry (the reusable `content-validate.yml` workflow), so an invalid
instance fails that site's CI instead of shipping.

Current release: **0.23.1** on npmjs.com. Every release is a
`site-template-v*` tag, published by `.github/workflows/publish.yml`; CI
(`.github/workflows/ci.yml`) runs `npm install` + `npm test` on every PR and
push to `main`.

```
npm install @luhtech/site-template
```

Published to npmjs.com (public, Apache-2.0) via trusted publishing (GitHub
OIDC) -- no `NPM_TOKEN`, no read token, nothing for a consumer to configure
at build time. Superseded the 0.2.0 GitHub Packages artifact under
`@luh-tech/site-template`, which required a `LUHTECH_PKG_READ` token at
every consumer's install step and broke Cloudflare Workers Build for any
site with no way to supply one (GTM-L3 G1.4-R, 2026-09-08).

## The contract

- **`loadSite(path)`** / **`loadPage(path)`** (`@luhtech/site-template/content`)
  read a JSON content instance. They do not validate: since 0.18.0 each site
  repo validates its content in CI against schema-registry with the reusable
  `content-validate.yml` workflow, so this public package fetches and carries
  no schema. `loadTool`, `loadBrand` and `luhtech-tokens` work the same way.
- **`<SiteLayout site={site} page={page}>`** (`@luhtech/site-template/layouts/SiteLayout.astro`)
  renders nav from `site.nav`, footer from `site.footer.legalLine` +
  `parentHref`, and `<head>` from `page.seo` (title, description, og:\*,
  twitter:\*). `og:image`'s "must not be a staging host" rule is enforced by
  the schema itself, not this layout. Stamps `<html class="no-js">` and
  removes it via an inline script before paint (fixed 0.3.0) --
  `[data-reveal]` sections rely on a `.no-js [data-reveal]{opacity:1}`
  fallback rule in each consumer's own `global.css` in case the deferred
  reveal script fails to load; that rule had nothing to key off before this.
- **`<Section section={s} />`** (`@luhtech/site-template/components/Section.astro`)
  dispatches on `sectionKind` to one component per kind: `Hero`, `Problem`,
  `Approach`, `Proof`, `Audiences`, `Open`, `Status`, `Sources`, `Cta`,
  `Legal` (all under `components/sections/`). `blocks[]` render by
  `blockType` via the shared `Block` component; `figures[]` render with
  `provenance.sourceRef` (in `Sources`); `crossLinks[]` render as name +
  relationshipLine + href -- the one schema-legal way a page names a
  sibling brand -- **for every `sectionKind`, generically**, not just
  `open` (fixed 0.3.0: `about.json`/`insights.json`'s `crossLinks` entries
  on `hero`/`proof` sections were silently invisible before this).
- **`<SplashHero {...} />`** (`@luhtech/site-template/components/SplashHero.astro`)
  -- a trigger-flow hero: full-bleed photo, a one-time splash intro on load
  (optional since 0.20.0: `intro: 'wordmark'` is the default, `intro: 'none'`
  renders the hero with no splash -- Ectropy-Business's `apps/marketing-site` home page uses `'none'`)
  (wireframe wordmark -> white-fill wave -> fly-out into the real nav logo's
  on-screen position, measured at play time), then never repeats for that
  session (`sessionStorage`, keyed by your own `sessionKey` so two on one
  origin don't collide). Lifted out of Ectropy's own hand-built splash
  (2026-09-03) into a real, parameterized component: photo, wordmark SVG
  markup + viewBox, heading/lede/eyebrow/ctas, an optional drifting
  background data-text layer, and the nav-logo fly-out target selector are
  all props -- the motion mechanics (timing, reduced-motion handling,
  fly-out math) are fixed and proven live. `heading`/`lede` are meant to
  carry the same `brand.identity.tagline`/`oneLiner` values
  `applyBrandDefaults()` binds onto a standard `Hero` section on `/` -- this
  is a presentation alternative to `Hero`, not a different binding rule; a
  consumer still calls `applyBrandDefaults()` and reads the result. Use it
  in place of `<Section>` for the `hero`-kind section only, rendering the
  rest of `page.sections` (filtered to exclude that one) through `<Section>`
  as usual. See `~/dev/luhtech/Ectropy-Business/apps/marketing-site/src/pages/index.astro`
  for the reference consumer.
- **`loadBrand(path)`** (`@luhtech/site-template/content`) reads a
  `content/brand/<venture>.json` (`portfolio/brand-identity.schema.json`)
  instance. Like `loadPage`/`loadSite`, it does not validate (0.18.0); the
  site's CI does.
- **`applyBrandDefaults(page, brand)`** (`@luhtech/site-template/content`) --
  GTM-L3 G1.1/G1.2: on the page whose `route` is `/`, returns a copy of
  `page` with `sections[hero].heading` replaced by `brand.identity.tagline`,
  the hero's `lede` block replaced by `brand.identity.oneLiner`, and
  `seo.title`/`seo.description` replaced by the brand-derived pair
  (`"<brand.name> -- <identity.oneLiner>"` / `identity.oneLiner`). Any
  authored value it overrides logs a build warning naming the field.
  Interior pages (`route !== '/'`) pass through unchanged -- they keep their
  own heading and `seo`; the `"<page heading> -- <brand.name>"` title
  pattern for interior pages is a content-authoring convention for the page
  instance itself, not a runtime override (`seo.title`/`seo.description`
  are schema-required non-empty strings, so there is no "empty" state for
  either route kind to default from).
- `SiteLayout` also appends `{ label: "LuhTech Holdings", href:
  "https://luh.tech" }` as the last nav item on every site whose
  `ventureRef !== "luhtech-business"`, unless the site's own `nav[]` already
  has an entry pointing at that href.
- **`<LeadCaptureForm leadCapture={site.leadCapture} />`** -- the real
  contact-form pattern (originally Replique's own form/script) parameterised
  off `site.leadCapture`: `destination` is a schema const shared by every
  site, `source`/`ventureField`/`honeypotField`/`minSubmitMs` vary per site.
- **`luhtech-tokens <brand.json> <output.css>`** (bin) generates
  `tokens.generated.css` from a `content/brand/<brand>.json` instance
  (display Sora / body Inter / mono JetBrains Mono) -- run this in your
  `predev`/`prebuild` script, the same place every venture repo already
  calls its own `generate-tokens.mjs`.
- **`luhtech-page-lexicon <page.json> <brand.json> [luhtech-business-brand.json]`**
  (bin) -- RULE-CONTENT-PAGE-LEXICON-PROHIBITED-1: fails if any text-bearing
  field contains a term from the brand's (or LuhTech-Business's)
  `voice.lexicon.prohibited[]`. `crossLinks[].relationshipLine` is exempt.
- **`luhtech-page-claims <page.json>`** (bin) -- RULE-CONTENT-PAGE-CLAIM-CEILING-1:
  fails if any `kind=built` claim's `sourcedStatus` exceeds the real feature's
  status on the ladder `concept < planned < partial < operational`.
  Resolves `featureRef` against `.roadmap/roadmap.json`'s `features[]` (via
  the GitHub contents API at each venture's own `main`), except venture
  `ectropy`, which has no `features[]` array and resolves instead against
  `.roadmap/features/<id>/FEATURE.json` in `Ectropy-Business` -- the same
  file `eb-agent` reads under the hood, since this bin runs in plain CI with
  no MCP access. `kind=method` claims describe design intent regardless of
  status and are reported, never failed.

## Article sections, table of contents, linkable blocks

Added in 0.4.0 (d-2026-09-08-sr-article-venture-site-bridge), the schema-first
foundation for bridging business-tools' real article pipeline into a
venture's own marketing site instead of only dash.luh.tech's bare preview:

- `sectionKind: "article"` (`sections/Article.astro`) renders a long-form
  article body -- a real, distinct kind from `proof`/`approach`/etc., since
  none of the existing ten fit an article's own reading experience.
- `block.blockType` gained `stat` (a styled illustrative/rhetorical
  callout -- never a citable fact; a real sourced number is always a
  section-level `figures[]` entry) and `close` (a marked concluding
  paragraph, styled with a top rule).
- `block.href` (optional, same shape as `cta.href`) makes any individual
  block a real link -- an `audiences` card pointing at a market-specific
  page, or a `list`/`definition` entry pointing at an article's own page.
  `Block.astro` wraps whatever the blockType already renders in an outer
  `<a>`, so link behavior is uniform across every blockType.
- `TableOfContents.astro` (new, generic component): derives a real jump-list
  from `page.sections[].heading`, linking each entry to that section's own
  `id={section.sectionId}` (every `sections/*.astro` component already
  stamps this). Renders nothing for a page with 0-1 headinged sections --
  a one-entry TOC is noise, not navigation. Does not attempt to derive
  sub-headings from inside a single article section's `blocks[]` -- the
  article chunk vocabulary (lede/section/pullquote/stat/close) has no
  heading-level chunk, so there is nothing real to link to below
  section-level today.

## Sticky side-nav and back-navigation (0.5.0)

Real long-form/multi-section pages (Platform, Open, About-style pages -- not
splash/hero landing pages, which have nothing worth jumping to) get the same
sticky-TOC-plus-scrollspy treatment the rest of the industry has converged on
(Docusaurus, Mintlify, Nextra, VitePress, Astro Starlight all ship a variant
of this exact pattern; Stripe's own docs use the sibling breadcrumb
convention for the same reason -- orient the reader inside a long page):

- `TableOfContents.astro` gained real scrollspy: an `IntersectionObserver`
  (the same convention `SiteLayout`'s own `[data-reveal]` reveal-on-scroll
  script already uses, not a second one) tracks which linked section is
  current and stamps `aria-current` on its link. The active link gets a
  persistent left accent-bar + ink color + medium weight -- not just a hover
  state. A consumer wires it exactly as before (`<TableOfContents
  sections={page.sections} />` inside a `sticky` aside); the scrollspy is
  automatic, and degrades to a plain static jump-list if JS never runs.
- `BackLink.astro` (new): the canonical "back to X" pattern -- a real
  chevron icon (inline SVG, not the `&larr;` glyph) with a hover
  micro-interaction, replacing the bare `<a>&larr; X</a>` markup that had
  been hand-duplicated per consumer. `<BackLink href="/insights/"
  label="Insights" />`.
- Consumer guidance: only wrap a page's sections in the two-column
  `grid-cols-[1fr_200px]` + sticky-aside layout when it actually has more
  than one headinged section (`page.sections.filter(s => s.heading).length
  > 1` -- the same condition `TableOfContents` itself gates on). Reserving
  an empty 200px rail next to a single-section page is dead space, not
  navigation.

## Icon set: generic vs. construction-specific (0.5.1)

`Icon.astro`'s shared ~24-icon set mixes true portfolio-generic icons with
Ectropy-specific ones (found live building LuhTech-Business's own visual
system out to the same standard). The file now documents the split
explicitly in its own header comment -- a consumer wiring `Section`'s
`icons` prop on a non-construction venture site should only reach for the
GENERIC subset (location-pin, decision-chain, cost-tag, schema-doc,
integration-plug, sync-loop, audit-trail, studio-compass, portfolio-grid,
code-bracket, team-people, handshake, rocket, data-flow, mail-envelope,
message-bubble, external-link, lock); the remainder (voxel-grid,
field-inspection, hard-hat, building, field-team, zone-map, change-order,
crane) reads as borrowed Ectropy content anywhere else. No icons were
added, removed, or renamed -- documentation only.

## Real diagrams, and a real interactive tool (0.6.0)

`content/page.schema.json` v1.2.0 (d-2026-09-09-sr-page-diagrams-and-tool-schema)
added an optional `diagrams[]` array to `section` -- a real, discriminated-union
payload distinct from `figures[]` (one cited stat with provenance, not a
rendered visual). Three new, generic, real components render it:

- `RingComparison.astro` -- build-time-computed, area-proportional
  (`r = k*sqrt(value)`, never linear -- linear radii visually exaggerate
  ratios) concentric revenue/cost rings. `{rings: {label,revenue,cost}[]}`.
- `VectorSum.astro` -- **client-side** computed (unlike the other two):
  real trig (`vx += cos(θ)·magnitude`) draws each input ray and the real
  computed resultant. `{rays: {label,values:number[]}[]}`.
- `DataLineChart.astro` -- build-time-generated polyline from a real
  `{x,y}[]` dataset, reusable for any dataset-backed chart.

`Diagram.astro` dispatches a `section.diagrams[]` entry to the right one by
`diagramType`, mirroring `Block.astro`'s dispatch-by-type convention.
`sections/Article.astro` renders `diagrams[]` after the body's `blocks[]`,
not interleaved -- the article chunk vocabulary (lede/section/pullquote/
stat/close) has no per-block diagram-anchor mechanism yet, an honest v1
limitation, not a hidden one.

**The interactive tool.** `content/tool.schema.json` (new, v1.1.0) is the
real contract `article.schema.json`'s `relatedToolRef` has pointed at since
v4.2.0: typed `inputs[]`/`outputFields[]`, a `computationRef` naming the
real client-side implementation, and (v1.1.0) an optional `presentation`
object -- `heroOutputId`, `chart{xLabel,yLabel}`, `methodNotes[]`,
`sources[]`, `disclosure` -- so a tool renders a hero KPI, a live chart
drawn from the computation's own returned points, a collapsible method/math
disclosure, and a cited sources footer, not just a flat output grid. Added
after reviewing a set of reference example tools (clickable-diagram +
inspector, KPI grid, chart, method notes, sources) that the flatter v1.0.0
design undershot; the bespoke clickable-diagram/inspector/scenario-ledger
layer those examples also use is deliberately out of scope -- genuinely
bespoke per-tool illustration work, not schema-parametrizable regardless.

`loadTool()` (new, `@luhtech/site-template/content`) reads a
`content/tool.schema.json` instance from disk, same convention as
`loadPage`/`loadSite` (it validated with ajv until 0.18.0; the site's CI
validates it now). `ToolCalculator.astro` renders it: real
inputs, a live-computed result gated behind a contact-capture form, and
(when the instance's `presentation` block is present) the hero KPI/chart/
method-notes/sources described above. `<Section>`/`<Article>` gained
optional `tool`/`toolSubmitEndpoint`/`route`/`ventureRef` passthrough props
(same shape as `site`'s own passthrough) so a page with a `section.toolRef`
can load the resolved tool once at the page level and thread it down.

`src/lib/capacity-model.ts` is a faithful, function-for-function TypeScript
port of a real internal capacity-design/queueing/stochastic-optimization
model (`optimalPlan()`'s own newsvendor-flavoured search over nameplate
capacity, evaluated under a 25-node stratified-quantile demand distribution)
-- ported this way specifically because an earlier draft tool computed
`capacity = plannedDemand*(1+reserveRatio)` with `reserveRatio` as a raw
user input, which contradicted the real model (the reserve ratio is an
*output* of the optimization, never something a user sets directly).
`test/capacity-model.test.mjs` checks the port against the Python source's
own printed reference output at several points, not assumed-correct.
`npm test` runs Node's native TypeScript type-stripping (`--experimental-
strip-types`) to import `.ts` test subjects directly -- no build step, no
`ts-node`.

## RingComparison: a loss reads at a glance (0.6.1)

Found in real local review (LuhTech-Business's "The Shape of a Strategy",
the real three-company example where C's cost genuinely exceeds its
revenue): the component computed correct, area-proportional radii from
day one, but with no dollar labels and no color distinction, a real loss
case was easy to miss at a glance -- exactly the finding the source essay
exists to make legible. `RingComparison.astro` now renders each ring's
real revenue/cost values as text, and a ring where `cost > revenue`
switches to a red dashed stroke with an explicit "at a loss" label --
computed from the same real props, not a second data path to keep in
sync.

## data-reveal: on-screen content never waits on a scroll (0.6.2)

Real user report: a page's `/insights/` index looked genuinely blank on
first load at common laptop viewport heights. Root cause: `[data-reveal]`
sections default to `opacity:0` and only reveal once
`SiteLayout.astro`'s `IntersectionObserver` fires -- but that callback is
async (next frame, not synchronous with paint), and any section whose top
sits close to the fold could read as "just never revealed" rather than
"will reveal in a moment." `fullPage` Playwright screenshots (used during
this session's own local review) scroll through the whole page and
mask this exact failure mode -- a real gap in that verification, not
just the bug itself.

The reveal script now checks each `[data-reveal]` element's real bounding
rect at setup time: anything already on screen (or within 10% of the
viewport height below it) reveals immediately, synchronously, no observer
round-trip. Only genuinely below-the-fold sections keep the scroll-
triggered fade-in. Same visual result for content that was always meant
to animate in on scroll; content already visible at load is now
guaranteed visible at load.

## One real icon family, and diagrams that sit where they're authored (0.7.0)

Two real, related gaps found in live local review, fixed together
(d-2026-09-09-sr-inline-diagram-image-blocks): a section's `diagrams[]`
always rendered as one group after every body block, never next to the
paragraph each one actually illustrates; and `Icon.astro` was 26
hand-drawn inline SVGs, forked verbatim into LuhTech-Business as its own
duplicate copy, with only 2 of 11 `sectionKind` components wiring icon
support in at all.

**`content/page.schema.json` v1.3.0** (additive) gives `block` two new
`blockType` values: `diagram` (required `diagramId`, resolved against
this same section's own `diagrams[]` -- the block is a position, `diagrams[]`
stays the data) and `image` (required `src`+`alt`, optional `caption` --
the first real mechanism for a photo to appear inline in an article body
at all). Existing instances validate unchanged; `PAGE_PIN` bumped to
`1.3.0` (the pin itself was removed in 0.18.0, when validation moved to
each site's CI).

**`Block.astro`** renders both: `diagram` dispatches to `Diagram.astro`
after resolving `diagramId` against a new `diagrams` prop -- a dangling
id throws at build time rather than silently rendering nothing, the same
"raised loudly, never silently dropped" discipline business-tools' own
chunk parser already applies to a stray `::figure`. `image` renders a
real `<figure>`/`<img>`/`<figcaption>`. `sections/Article.astro` no
longer renders `diagrams[]` as one trailing block after the prose --
every block (including `diagram`) renders in a single ordered pass, and
any diagram genuinely *not* referenced by a block still renders in a
fallback strip at the end, so authored data is never silently dropped.
The `href`-wrap mechanism `Block.astro` already had gets real link
styling: hover underline-offset, and an `https://` href (always a link
leaving this venture's own site, per the schema's own href pattern)
opens in a new tab with a small external-link marker.

**`Icon.astro`** is now a thin wrapper over `@lucide/astro` (new
dependency, ~1,800 real maintained icons, ISC, official Astro package)
instead of a hand-rolled `Record<string,string>` of raw SVG path data.
All 26 existing keys map to their real, confirmed Lucide equivalents
(verified against the installed package's own icon files, not guessed);
`crane` has no literal match in Lucide's catalog, so `hammer` is used as
a disclosed, closest-real substitute. The public `name: string` prop
contract is unchanged -- an unknown name still renders nothing rather
than failing the build. `sections/Proof.astro` (the one `sectionKind`
that visibly wanted a heading icon and had none wired) now reads
`icons.section[section.sectionId]`, same convention `Open.astro` already
used.

A `tsconfig.json` was added (this repo had none) extending
`astro/tsconfigs/base` -- required so TypeScript can resolve
`@lucide/astro`'s extensionless, `.ts`-native exports via `moduleResolution:
"Bundler"`; incidentally also cleared 24 pre-existing implicit-`any`
diagnostics across `ToolCalculator.astro` and the diagram components that
the repo's prior no-tsconfig default resolution wasn't catching.

## Marks, the venture directory, forms, papers and figures (0.8.0 - 0.20.1)

What landed between 0.7.0 and 0.15.0, and after it, that the sections above
and below do not cover (versions from this repo's commit history):

- **Venture marks.** `VentureMark.astro` renders a venture's mark on a sibling
  site, preferring its animated mark from the generated
  `src/lib/venture-marks.generated.ts` and falling back to the static one.
  Each animated mark is self-contained (its own scoped `<style>` and prefixed
  keyframes) so several can sit on one page (0.8.0, 0.9.0; Ectropy's mark is
  its brand pack's reverse reveal at small format since 0.20.0/0.20.1).
- **Venture cards.** `VentureCard.astro` renders a `crossLinks[]` entry as a
  card: mark, the venture's display name and one-liner from the generated
  `src/lib/venture-directory.generated.ts`, and the authored
  `relationshipLine` (0.10.0; the holding company shows its name, not its id,
  since 0.18.1).
- **Sync bins (local, not CI).** `luhtech-sync-marks`,
  `luhtech-sync-animated-marks` and `luhtech-sync-venture-directory` read the
  venture repos as sibling checkouts on disk (`~/dev/luhtech/<Repo>`, listed in
  `bin/lib/ventures.mjs`) and regenerate the files above. They cannot run in
  CI; run them by hand when a venture's mark or brand record changes.
  `bin/lib/ventures.mjs` lists ten entries: Ectropy, Qullqa, Siltana,
  JobsiteControl, Viiva, Ohjaus, Raizal, Replique, Hilja and LuhTech.
- **Shared layout pieces.** `FullBleedHeroImage.astro` (0.10.2, promoted from
  LuhTech-Business), `SectionHeading.astro` (shared heading standard), a `bio` block
  type (0.11.0), a nav that collapses behind a menu button below `md` (0.13.0),
  and `LoginCard.astro` plus a sign-in nav button (0.14.0).
- **Gated asset request.** `AssetRequestForm.astro` renders a `cta` section
  that carries `assetRequest`: name, work email, company, role and an unticked
  opt-in, posted to `site.leadCapture.assetRequestEndpoint`. The page only
  shows a confirmation; the capture service emails the link
  (d-2026-10-01-st-asset-request-form).
- **Paper landing.** `PaperLanding.astro` (`@luhtech/site-template/lib/paperLanding`
  for its helpers) is a paper's one page: its open summary and figures, then
  Download, Feedback and Share, read from the whitepaper record (0.17.0,
  d-2026-10-02-st-paper-landing-three-actions).
- **Figure records.** A `diagrams[]` entry that names a `figureRef` is drawn by
  `@luhtech/figures` (published from `luh-tech/site-visuals`) in the site's
  brand theme; an entry with `diagramType` + `data` still draws inline (0.19.0).
  `ConnectionGraph.astro` renders the `connection-graph` diagram type.

## Browser icons, canonical URLs and search metadata (0.15.0)

`SiteLayout` now emits, beyond `page.seo`'s title/description/ogImage:

- `<link rel="canonical">` and `og:url`, from the site's `astro.config`
  `site` plus the page path (nothing is emitted if `site` is unset);
- `og:locale` (`en_US`), and -- when the page passes `brand={brand}` --
  `og:site_name` (`brand.identity.name`) and `theme-color`
  (`brand.color.foundation.ink.hex`, the header colour);
- icon and manifest links for whichever of `favicon.svg`,
  `icon-192.png`, `apple-touch-icon.png` and `site.webmanifest` exist in
  the site's `public/`. A file that is not there gets no link, so nothing
  dangles before a site has generated its icons.

`brand` is optional, so existing pages keep building unchanged; pass it
wherever the page already calls `loadBrand()`:

```astro
<SiteLayout site={site} page={page} brand={brand}>
```

Two bins go with it:

- **`luhtech-sync-icons <brand.json> [--public <dir>] [--check]`** renders
  `public/favicon.svg` to `apple-touch-icon.png` (180px, on the brand
  canvas colour), `icon-192.png`, `icon-512.png` and `favicon.ico`
  (16/32/48px -- never linked, but browsers and crawlers request it on
  their own; 0.15.1), and writes `site.webmanifest` from the brand's name
  and colours. Commit the output;
  `--check` exits 1 if any of it is missing or stale.
- **`luhtech-seo-check [dist]`** checks every built page after
  `astro build`. Errors (exit 1): no title, description, canonical, icon
  link, `og:image` or `<html lang>`. Warnings: title over 60 characters,
  description outside 70-160, anything but one `<h1>` -- those are content
  edits, reported rather than blocking.
- **`luhtech-device-smoke [dist] [--site content/sites/<venture>.json]`**
  (0.21.0, content/site 1.5.0 `devices`) loads every built page at each
  device the site supports -- phone 390x844, tablet 820x1180 and 1180x820,
  desktop 1440x900; all three when the record has no `devices` -- and exits
  1 on a missing or zoom-locking viewport, a page wider than the screen, no
  visible header link or menu button, or, for `devices.installable`, a
  missing manifest link, apple-touch-icon or `apple-mobile-web-app-capable`.
  Needs Playwright, an optional peer: `npm i -D playwright && npx playwright
  install chromium`. `SiteLayout` emits the web-app meta for an installable
  site.

## The sites stand on the brand's ground, and draw the mark set and boards (0.25.0)

d-2026-12-04-lb-site-ground-and-marks (LuhTech-Business). Dark only: there
is no light variant, no `prefers-color-scheme` branch and no toggle.

- **The ground.** `luhtech-tokens` writes the brand's `color.dark` set into
  the same `@theme` block under the same role names -- `--color-canvas` is
  `color.dark.canvas`, `--color-ink` `color.dark.ink`, both accents
  `color.dark.accent` -- plus `--color-surface`, `--color-muted` and
  `--color-rule`, and sets `color-scheme: dark` on `:root`. Each value names
  its record and JSON pointer. A brand with no `color.dark` names the record
  it stands on: `luhtech-tokens <brand.json> <out.css> --ground <brand.json>`;
  it keeps its own accent only where that passes 4.5:1 on the ground, else
  the ground's accent. With neither, the generator fails naming the brandId.
  The text pairs (ink, muted and accent on canvas and surface; canvas on each
  accent) are held to WCAG 2.2 AA 4.5:1 with `@luhtech/figures` `contrast()`,
  so every site's prebuild checks them.
- **Every element on the ground.** `SiteLayout`'s header and footer are
  `bg-canvas text-ink`, divided by `border-rule`; inputs and panels take
  `bg-surface`, their borders `border-rule`; the photo heroes stay, their
  text `text-ink`. `theme-color` and `luhtech-sync-icons`' manifest and
  apple-touch background read the ground (`SiteLayout` and
  `luhtech-sync-icons` take the same `ground` / `--ground` record).
  `configureFigures` refuses a figure theme not built with
  `buildTheme(brand, families, cells, 'dark')`.
- **`luhtech-sync-mark-set <mark-set.json> <asset-bank records>... [--out] [--bytes]`**
  fetches each member's bytes from its asset-bank record's own uri, refuses
  any whose sha256 differs, and writes the bytes unaltered and a manifest
  into `src/generated/mark-set`. A draft member, a missing record, a
  mismatch, a wrong viewBox, or a mark carrying a `<style>`, `<script>`, a
  style or `on*` attribute fails the build naming the markId.
  **`<Mark markId="..." class? label? />`** inlines it (re-hashed at build;
  an unknown markId fails the build) with `role="img"` and the member's line
  as its name. `inlinedMarkProblems(html, loadMarkSet())`
  (`@luhtech/site-template/lib/markSet`) hashes a built page's inlined marks
  against the manifest.
- **`luhtech-sync-boards <channel-renders.json> <asset-bank records>... --board <assetId>...`**
  reads the board rule from schema-registry channel-renders deck-react
  `meta.boardLayout`, verifies each board's sha256, size and aspect, and
  writes it to `public/boards` with a manifest. **`<Board assetId alt text
  minTextScale />`** draws it at its own aspect, no narrower than the width
  at which its smallest type meets the legibility floor (scrolling sideways
  inside its figure where the column is narrower), with its words as data
  in a `<details>`. `boardDrawnProblems` (`@luhtech/site-template/lib/boards`)
  judges a board as a page check measures it.

## A content-security policy arrives as a response header (0.24.0)

Astro renders a hash-based policy as a `<meta>` element at the end of `<head>`, so anything earlier in `<head>` is not covered by it. That includes SiteLayout's no-js script, the fonts stylesheet and a page's head slot. A header comes before the document, so it covers all of it.

`@luhtech/site-template/integrations/nginx-csp-headers` is a static adapter that declares Astro's `staticHeaders` feature. With it, Astro hands each page's policy to the adapter and leaves out the meta. At build the integration writes one nginx `map` from each page's request path to its policy: `/`, `/x`, `/x/` and `/x/index.html`, matching what `try_files` serves. The site's nginx sends that value as one header.

```js
// astro.config.mjs
import nginxCspHeaders from '@luhtech/site-template/integrations/nginx-csp-headers';
export default defineConfig({
  integrations: [nginxCspHeaders({ headerOnly: ["frame-ancestors 'none'"] })],
  security: { csp: { /* directives and hashes as before */ } },
});
```

```nginx
# nginx.conf (server-level include of conf.d is http context)
include /etc/nginx/csp-map.conf;   # copied from nginx/csp-map.conf at image build
server {
    location / { add_header Content-Security-Policy $luhtech_csp always; ... }
}
```

- `outFile` sets where the map is written, relative to the project root. The default, `nginx/csp-map.conf`, sits outside `dist/` so it is never served.
- `variable` names the nginx variable. The default is `luhtech_csp`.
- `headerOnly` lists directives only a header can carry, such as `frame-ancestors`. They are appended to every page's policy, and they are also the value on every other response.
- The policy text is Astro's own; nothing edits or loosens it.
- The build fails when:
  - `security.csp` is off;
  - output is not static, or `build.format` is not `directory`;
  - any page has no policy;
  - a value carries a `$` or a line break.
- The map is sorted, so identical input gives a byte-identical file.
- Serving costs one hash lookup per response.
- The integration sets the site's adapter, so it cannot be combined with another adapter.

## A content-security policy covers the animated marks, by opt-in (0.23.3)

An animated venture mark inlines its own `<style>`, which Astro does not hash, and `VentureMark`
renders too late to register a hash itself: the policy meta is written before the body renders. A site
whose `astro.config` enables `security.csp` passes `cspMarkHashes` to `SiteLayout`:

```astro
<SiteLayout site={site} page={page} brand={brand} cspMarkHashes>
```

The layout then registers the SHA-256 hash of every `<style>` body in the generated marks
(`ventureMarkStyleHashes()` in `src/lib/ventureMarkCsp.ts`, computed from the same markup the component
inlines, never hand-typed) before the meta renders. The setting is off by default: a site without a
policy never reads the page's CSP context, so its build logs no `[csp] context.csp was used` warning.
Setting it without `security.csp` fails the build. A site that computed these hashes in its own
`astro.config` can drop that code once it opts in.

## On a phone, a wide connection graph scrolls sideways at its drawn size (0.23.3)

Below the `md` breakpoint (768px) a connection graph holds at least its natural width (the `width` and
`height` of its viewBox) and fills a wider column, so its node text stays at drawn size; when it is wider
than the column it scrolls sideways inside a keyboard-focusable region (`role="region"`, labelled,
`tabindex="0"`) in its figure, and the page itself never scrolls sideways. From `md` up it scales to its
column as before. The viewBox and the layout are unchanged, and the markup carries no `style` attribute,
which a hash policy refuses.

## A venture mark's fallback carries no inline handler (0.23.2)

`VentureMark.astro` falls back to the static `/brand/{brandRef}-mark.svg` for a
venture with no animated mark. Through 0.23.1 it hid a missing file with
`<img onerror="this.style.display='none'">`: an inline event handler, which a
hash-based content-security policy refuses, and a 404 request on every view of
a site that does not ship the file. From 0.23.2 the component decides at build,
from the site's own `public/brand/` (`src/lib/ventureMarkCsp.ts`
`staticMarkShipped`, the same check SiteLayout makes for its icon files), and
renders nothing when the file is absent. Nothing changes for a site that ships
its static marks. `test/ventureMarkCsp.test.mjs` proves the present and absent
cases and that the component emits no `on*` attribute.

An animated mark's own `<style>` is still inlined with `set:html`, which Astro
does not hash; a site with a hash policy lists those hashes itself (desconops.org
computes them in `astro.config.mjs` from this package's generated marks). Moving
that into the template is held for a ruling: see desconops-org
`d-2026-12-02-do-site-template-csp-marks`.

## A connection graph with a cycle lays out at its true width (0.23.1)

`ConnectionGraph` layered by longest-path relaxation, which on a cycle
(design -> ... -> operate -> design) pushed the cycle's nodes one column
right on every pass: desconops.org's five-node three-loops figure came out
13000 units wide. `layerGraph` (`src/lib/graphLayout.ts`) now breaks each
cycle first -- a depth-first search in node order marks the edge that closes
it -- and layers the rest in one topological pass; both are linear in nodes
plus edges and give the same layout for the same record. A cycle-closing
edge draws as a dashed return path under the graph, its label beneath. An
acyclic graph lays out exactly as before (`test/graphLayout.test.mjs` checks
300 random ones against the old layering).

## A figure renders its label (0.23.0)

content/page 2.9.0 and whitepaper 1.4.0 give a figure a `label` (what the
value is) and a `measure` (the value as money, a quantity, a fraction or a
date, by reference to the open standard's units definitions), and deprecate
`unit`, which carried both. `Figure` and the `sources` section render
`label`, and fall back to `unit` for a record not yet moved;
`paperSections` carries `label` and `measure` onto the proof section.
`figureLabel` (`@luhtech/site-template/lib/figureLabel`) is the one rule.

## An animated mark replays when clicked (0.22.0)

Every animated mark ran once on load and then sat on its last frame;
clicking it did nothing. `SiteLayout` now installs one replay for every
element on the page carrying `data-mark-replay="<group>"`:

- **Inline markup** (an `<svg>`, or a wrapper around one, animated with
  CSS) restarts its animations in place. `VentureMark` sets
  `data-mark-replay="venture"` on an animated mark.
- **An `<img>` of an animated SVG** gets a fresh `data:` URL of the
  animated file, so the browser draws it from frame 0. Point
  `data-mark-replay-src` at the animated file when the `<img>` shows a
  static one at rest (Ectropy's lockup, which its reveal ends on). `data:`
  rather than `blob:`, because a CSP like ectropy.ai's allows `data:`
  images and not `blob:`.

A click on a mark whose link opens this same page replays it and does not
reload, so the nav logo (linked to `/`) replays on the landing page. From
any other page it is an ordinary link home. A link to another origin, or
one opened in a new tab, is left alone. Under
`prefers-reduced-motion: reduce` nothing replays.

A site opts its nav logo in on the element it passes to the `logo` slot:

```astro
<Fragment slot="logo">
  <img src="/brand/x-lockup.svg" data-mark-replay="nav" data-mark-replay-src="/brand/x-mark-animated.svg" alt="X" />
</Fragment>
```

## Migrating a venture site

A migration is: author `content/site.<venture>.json` + `content/pages/*.json`
(the content, not new copy -- lift the current live text verbatim into
sections), add one template dependency (`@luhtech/site-template`), and
replace the site's inline `index.astro` with a call into `SiteLayout` +
`Section`:

```astro
---
import { loadSite, loadPage, loadBrand, applyBrandDefaults } from '@luhtech/site-template/content';
import SiteLayout from '@luhtech/site-template/layouts/SiteLayout.astro';
import Section from '@luhtech/site-template/components/Section.astro';

const site = await loadSite('content/sites/<venture>.json');
const brand = await loadBrand('content/brand/<venture>.json');
const page = applyBrandDefaults(await loadPage('content/pages/home.json'), brand);
---
<SiteLayout site={site} page={page}>
  {page.sections.map((s) => <Section section={s} site={site} />)}
</SiteLayout>
```

Every route calls `loadPage` + `applyBrandDefaults` this way, not just `/` --
the function is a no-op on interior routes and keeps the call site uniform.

`site` is passed through to every `<Section>` call but only actually used by
the `cta` sectionKind, which embeds the real `LeadCaptureForm` directly
(matching the schema's own description of `cta`: "lead-capture"). Don't also
render a standalone `<LeadCaptureForm>` when the page has a `cta` section --
the two would duplicate the heading and produce a dead-end button ahead of
the real form (found live during Replique's migration, GTM-L2 C3). A page
with no `cta` section can still render `<LeadCaptureForm leadCapture=
{site.leadCapture} />` directly wherever it needs one.

Run `luhtech-tokens content/brand/<brand>.json src/styles/tokens.generated.css`
in `predev`/`prebuild` as before. Run both check bins in CI against every
`content/pages/*.json` the repo carries.

## Peer dependencies

`astro ^7.2`, `tailwindcss ^4`, and `playwright >=1.40` as an optional peer
(only `luhtech-device-smoke` needs it).

Dependencies: `@lucide/astro` (icons), `@resvg/resvg-js` (`luhtech-sync-icons`)
and `@luhtech/figures` (figure records).

Deliverable records for this package's changes (`d-<date>-st-<slug>`) live in
`luh-tech/Ectropy-Business` `.dlp/deliverables/`; this repo carries no `.roadmap/`
or `.dlp/`.
