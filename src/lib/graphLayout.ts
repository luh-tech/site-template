// Layering for ConnectionGraph: which column each node sits in, and which
// edges close a cycle.
//
// A layered (Sugiyama-style) layout needs an acyclic graph. Real records are
// not always one: a loop such as design -> release -> construct -> operate ->
// design closes back on its start. Layering such a graph by longest-path
// relaxation pushes every node in the cycle one column further right on each
// pass, so the canvas grows with the pass count (found live: desconops.org's
// three-loops figure, 5 nodes, laid out 13000 units wide).
//
// So the cycle is broken first, the standard way: a depth-first search in node
// order marks each edge that reaches a node still on the search stack as a back
// edge. The remaining forward edges form a DAG, layered by longest path in one
// topological pass. Back edges are not lost: the component draws each one as a
// return path under the graph. Both passes are O(nodes + edges), and the result
// depends only on node and edge order, so the same record always draws the same.
// A graph with no cycle has no back edges and lays out exactly as before.

export interface LayoutEdge {
  from: string;
  to: string;
}

export interface GraphLayering {
  /** column index per node id, 0 for a node with no forward incoming edge */
  layer: Map<string, number>;
  /** the highest column index */
  maxLayer: number;
  /** indexes into the edges array of the edges that close a cycle */
  backEdges: Set<number>;
}

export function layerGraph(nodeIds: readonly string[], edges: readonly LayoutEdge[]): GraphLayering {
  const known = new Set(nodeIds);
  const out = new Map<string, number[]>(nodeIds.map((id) => [id, []]));
  edges.forEach((e, i) => {
    if (e.from !== e.to && known.has(e.from) && known.has(e.to)) out.get(e.from)!.push(i);
  });

  // Depth-first search, iterative so a long chain cannot overflow the stack.
  // Roots are taken in node order: nodes with no incoming edge first, so a
  // graph's natural start stays in column 0, then any node not yet reached.
  const hasIncoming = new Set<string>();
  for (const e of edges) if (e.from !== e.to && known.has(e.from)) hasIncoming.add(e.to);
  const roots = [...nodeIds.filter((id) => !hasIncoming.has(id)), ...nodeIds];

  const state = new Map<string, 0 | 1 | 2>(); // 0 unseen, 1 on stack, 2 done
  const backEdges = new Set<number>();
  for (const root of roots) {
    if (state.get(root)) continue;
    const stack: Array<{ id: string; next: number }> = [{ id: root, next: 0 }];
    state.set(root, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const outs = out.get(top.id)!;
      if (top.next < outs.length) {
        const ei = outs[top.next++];
        const to = edges[ei].to;
        const s = state.get(to) ?? 0;
        if (s === 1) backEdges.add(ei);
        else if (s === 0) {
          state.set(to, 1);
          stack.push({ id: to, next: 0 });
        }
      } else {
        state.set(top.id, 2);
        stack.pop();
      }
    }
  }

  // Longest-path layering over the forward edges, in topological order (Kahn).
  const indeg = new Map<string, number>(nodeIds.map((id) => [id, 0]));
  const fwd = new Map<string, string[]>(nodeIds.map((id) => [id, []]));
  out.forEach((list, from) => {
    for (const ei of list) {
      if (backEdges.has(ei)) continue;
      fwd.get(from)!.push(edges[ei].to);
      indeg.set(edges[ei].to, indeg.get(edges[ei].to)! + 1);
    }
  });
  const layer = new Map<string, number>(nodeIds.map((id) => [id, 0]));
  const queue = nodeIds.filter((id) => indeg.get(id) === 0);
  for (let qi = 0; qi < queue.length; qi++) {
    const id = queue[qi];
    for (const to of fwd.get(id)!) {
      layer.set(to, Math.max(layer.get(to)!, layer.get(id)! + 1));
      indeg.set(to, indeg.get(to)! - 1);
      if (indeg.get(to) === 0) queue.push(to);
    }
  }

  let maxLayer = 0;
  for (const l of layer.values()) if (l > maxLayer) maxLayer = l;
  return { layer, maxLayer, backEdges };
}
