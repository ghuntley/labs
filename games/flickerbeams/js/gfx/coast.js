// Traces the outline of a cell mask and straightens stair-stepped diagonals and curves.
// Pure geometry, no DOM.

// inside(i, j) -> bool. canFill(i, j, oi, oj) -> may the step between land cell (i,j) and outside cell (oi,oj) be smoothed.
// Returns { loops, fills }. Each loop is a closed list of points {x, z, i, j} where (i,j) is the land cell
// behind the edge that leaves this point. Edges run so that, seen from outside, travel goes left to right.
// fills are triangles [a, k, b] (with land cell i, j) that cover each straightened step.
export function traceCoast(W, H, inside, canFill = () => true, maxRun = 7) {
  const key = (x, z) => (z + 1) * (W + 3) + x + 1;
  const out = new Map();
  const add = (x0, z0, x1, z1, i, j, oi, oj) => {
    const e = { x0, z0, x1, z1, i, j, oi, oj, used: false };
    const k = key(x0, z0), l = out.get(k);
    if (l) l.push(e); else out.set(k, [e]);
    return e;
  };
  const all = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!inside(i, j)) continue;
    if (!inside(i, j + 1)) all.push(add(i, j + 1, i + 1, j + 1, i, j, i, j + 1));
    if (!inside(i + 1, j)) all.push(add(i + 1, j + 1, i + 1, j, i, j, i + 1, j));
    if (!inside(i, j - 1)) all.push(add(i + 1, j, i, j, i, j, i, j - 1));
    if (!inside(i - 1, j)) all.push(add(i, j, i, j + 1, i, j, i - 1, j));
  }
  const loops = [], fills = [];
  for (const first of all) {
    if (first.used) continue;
    const E = [];
    let e = first;
    while (e && !e.used) {
      e.used = true; E.push(e);
      const nx = out.get(key(e.x1, e.z1)) || [];
      // at a pinch, stay on the same cell
      e = nx.find(q => !q.used && q.i === e.i && q.j === e.j) || nx.find(q => !q.used);
    }
    // collapse into straight runs
    const dir = q => [q.x1 - q.x0, q.z1 - q.z0];
    const cross = (a, b) => { const [ax, az] = dir(a), [bx, bz] = dir(b); return ax * bz - az * bx; };
    let s0 = E.findIndex((q, n) => cross(E[(n + E.length - 1) % E.length], q) !== 0);
    if (s0 < 0) s0 = 0;
    const runs = [];
    for (let n = 0; n < E.length; n++) {
      const q = E[(s0 + n) % E.length], prev = E[(s0 + n + E.length - 1) % E.length], c = cross(prev, q);
      if (n === 0 || c !== 0) runs.push({ x: q.x0, z: q.z0, convex: c < 0, len: 0, edges: [] });
      const r = runs[runs.length - 1]; r.len++; r.edges.push(q);
    }
    const N = runs.length, R = n => runs[((n % N) + N) % N];
    const cand = runs.map((r, n) => {
      if (r.convex || N < 6) return false;
      const a = R(n - 1), b = R(n + 1);
      if (!a.convex || !b.convex) return false;
      const lo = Math.min(a.len, r.len), hi = Math.max(a.len, r.len);
      if (lo > 2 || hi > maxRun) return false;
      return a.edges.every(q => canFill(q.i, q.j, q.oi, q.oj)) && r.edges.every(q => canFill(q.i, q.j, q.oi, q.oj));
    });
    const C = n => cand[((n % N) + N) % N];
    // only runs of steps count as a staircase; a lone inside corner stays square
    const drop = cand.map((c, n) => c && (C(n - 2) || C(n + 2)));
    const loop = [];
    for (let n = 0; n < N; n++) {
      const r = runs[n];
      if (drop[n]) {
        const a = R(n - 1), b = R(n + 1), q = r.edges[0];
        fills.push({ a: [a.x, a.z], k: [r.x, r.z], b: [b.x, b.z], i: q.i, j: q.j });
        continue;
      }
      if (drop[(n + 1) % N]) { loop.push({ x: r.x, z: r.z, i: r.edges[0].i, j: r.edges[0].j, slant: true }); continue; }
      // one point per cell, so the caller can split a run where its style changes
      for (const q of r.edges) loop.push({ x: q.x0, z: q.z0, i: q.i, j: q.j, oi: q.oi, oj: q.oj, slant: false });
    }
    loops.push(loop);
  }
  return { loops, fills };
}
