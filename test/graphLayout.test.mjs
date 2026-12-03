import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layerGraph } from '../src/lib/graphLayout.ts';

// The layering ConnectionGraph used before 0.23.1: longest-path relaxation with
// a bounded pass count. Kept here only as the reference an acyclic graph must
// still match.
function relaxationLayers(ids, edges) {
  const cross = edges.filter((e) => e.from !== e.to);
  const layer = new Map(ids.map((id) => [id, 0]));
  for (let pass = 0; pass < ids.length + 1; pass++) {
    let changed = false;
    for (const e of cross) {
      const want = (layer.get(e.from) ?? 0) + 1;
      if (want > (layer.get(e.to) ?? 0)) { layer.set(e.to, want); changed = true; }
    }
    if (!changed) break;
  }
  return layer;
}

// Deterministic generator (mulberry32), so a failing case can be replayed.
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const THREE_LOOPS = {
  ids: ['design', 'release-1', 'construct', 'release-2', 'operate'],
  edges: [
    { from: 'design', to: 'release-1' },
    { from: 'release-1', to: 'construct' },
    { from: 'construct', to: 'release-2' },
    { from: 'release-2', to: 'operate' },
    { from: 'operate', to: 'design', label: 'operating data that should feed the next design' },
  ],
};

test('a cycle is broken at the edge that closes it: three loops lay out in five columns, operate -> design returns', () => {
  const { layer, maxLayer, backEdges } = layerGraph(THREE_LOOPS.ids, THREE_LOOPS.edges);
  assert.deepEqual(THREE_LOOPS.ids.map((id) => layer.get(id)), [0, 1, 2, 3, 4]);
  assert.equal(maxLayer, 4);
  assert.deepEqual([...backEdges], [4]);
});

test('an acyclic graph has no return edge and lays out exactly as the relaxation layering did (300 seeded random DAGs)', () => {
  const rand = rng(20261202);
  for (let g = 0; g < 300; g++) {
    const n = 2 + Math.floor(rand() * 40);
    const ids = Array.from({ length: n }, (_, i) => `n${i}`);
    // edges only from a lower to a higher index in a shuffled order: acyclic by construction
    const order = [...ids].sort(() => rand() - 0.5);
    const edges = [];
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (rand() < 0.12) edges.push({ from: order[i], to: order[j] });
    if (rand() < 0.3) edges.push({ from: ids[0], to: ids[0] }); // a self-loop is not a cycle to break
    const got = layerGraph(ids, edges);
    assert.equal(got.backEdges.size, 0, `graph ${g}`);
    assert.deepEqual(got.layer, relaxationLayers(ids, edges), `graph ${g}`);
  }
});

test('a self-loop is neither layered nor a return edge', () => {
  const { layer, backEdges } = layerGraph(['a', 'b'], [{ from: 'a', to: 'a' }, { from: 'a', to: 'b' }]);
  assert.deepEqual([layer.get('a'), layer.get('b')], [0, 1]);
  assert.equal(backEdges.size, 0);
});

test('every cycle in a graph is broken, each at one edge, and the forward edges always point right', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const edges = [
    { from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' },
    { from: 'c', to: 'd' }, { from: 'd', to: 'e' }, { from: 'e', to: 'c' },
  ];
  const { layer, backEdges } = layerGraph(ids, edges);
  assert.deepEqual([...backEdges].sort(), [2, 5]);
  edges.forEach((e, i) => { if (!backEdges.has(i)) assert.ok(layer.get(e.to) > layer.get(e.from), `${e.from}->${e.to}`); });
});

test('a graph with no node lacking an incoming edge still lays out, starting from its first node', () => {
  const { layer, backEdges } = layerGraph(['x', 'y', 'z'], [{ from: 'x', to: 'y' }, { from: 'y', to: 'z' }, { from: 'z', to: 'x' }]);
  assert.deepEqual(['x', 'y', 'z'].map((id) => layer.get(id)), [0, 1, 2]);
  assert.deepEqual([...backEdges], [2]);
});

test('the same record always draws the same', () => {
  const a = layerGraph(THREE_LOOPS.ids, THREE_LOOPS.edges);
  const b = layerGraph(THREE_LOOPS.ids, THREE_LOOPS.edges);
  assert.deepEqual([...a.layer], [...b.layer]);
  assert.deepEqual([...a.backEdges], [...b.backEdges]);
});

test('an edge naming a node the graph does not have is ignored, not layered', () => {
  const { layer, backEdges } = layerGraph(['a', 'b'], [{ from: 'a', to: 'b' }, { from: 'b', to: 'ghost' }, { from: 'ghost', to: 'a' }]);
  assert.deepEqual([layer.get('a'), layer.get('b')], [0, 1]);
  assert.equal(layer.has('ghost'), false);
  assert.equal(backEdges.size, 0);
});

test('scale: a 20000-node cycle and a 5000-node, 50000-edge random graph each lay out in linear time', () => {
  const n = 20000;
  const ids = Array.from({ length: n }, (_, i) => `c${i}`);
  const edges = ids.map((id, i) => ({ from: id, to: ids[(i + 1) % n] }));
  let t = performance.now();
  const ring = layerGraph(ids, edges);
  assert.equal(ring.maxLayer, n - 1);
  assert.deepEqual([...ring.backEdges], [n - 1]);
  assert.ok(performance.now() - t < 1000, 'ring took too long');

  const rand = rng(7);
  const m = 5000;
  const rids = Array.from({ length: m }, (_, i) => `r${i}`);
  const redges = Array.from({ length: 50000 }, () => ({ from: rids[Math.floor(rand() * m)], to: rids[Math.floor(rand() * m)] }));
  t = performance.now();
  const g = layerGraph(rids, redges);
  assert.ok(performance.now() - t < 1000, 'random graph took too long');
  redges.forEach((e, i) => { if (e.from !== e.to && !g.backEdges.has(i)) assert.ok(g.layer.get(e.to) > g.layer.get(e.from)); });
});
