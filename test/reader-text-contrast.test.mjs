// 0.26.2: reader text never sits at half ink. On the dark ground, ink at 50% is 4.36:1 on the surface (below 4.5);
// at 60% it is 6.04:1 on the canvas and 5.62:1 on the surface.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../src/components/', import.meta.url);
const files = [...readdirSync(dir).filter((f) => f.endsWith('.astro')).map((f) => f), ...readdirSync(new URL('sections/', dir)).filter((f) => f.endsWith('.astro')).map((f) => `sections/${f}`)];

test('no component sets reader text at text-ink/50 or fainter (stroke groups in diagrams excepted)', () => {
  const bad = [];
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    for (const m of src.matchAll(/text-ink\/(\d+)/g)) {
      if (Number(m[1]) >= 60) continue;
      const line = src.slice(src.lastIndexOf('\n', m.index) + 1, src.indexOf('\n', m.index));
      if (/<g class="text-ink\/\d+">/.test(line)) continue; // edge strokes; their labels set text-ink themselves
      bad.push(`${f}: ${line.trim().slice(0, 90)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('no "--" left in template-authored reader strings', () => {
  for (const f of ['LeadCaptureForm.astro', 'diagrams/ConnectionGraph.astro']) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /Thanks -- |nodes -- /, f);
  }
});
