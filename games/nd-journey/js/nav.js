// A lattice graph over the walkable part of R^n, used for guidance, rivals
// and measuring progress. Built from the same bodies the player collides with.
import { T } from './tuning.js';
import { fits, passage } from './space.js';

const G = T.cellU, S = T.stopU;
export const cellOf = v => Math.floor(v / G);
export const centre = i => (i + 0.5) * G;
export const stopOf = v => Math.round(v / S);

export class Nav {
  constructor(space, goal, { maxNodes = 60000 } = {}) {
    this.space = space;
    const n = this.n = space.n;
    this.i0 = cellOf(space.x0) - 1; this.j0 = cellOf(space.y0) - 1;
    this.w = cellOf(space.x1) - this.i0 + 2; this.h = cellOf(space.y1) - this.j0 + 2;
    this.slices = new Map();
    this.list = [];
    const pos = []; // flat node coords in lattice units
    const p = new Array(n).fill(0);
    for (const b of space.ground) {
      const lo = [], hi = [];
      for (let k = 2; k < n; k++) { lo.push(Math.ceil(b.lo[k] / S - 1e-6)); hi.push(Math.floor(b.hi[k] / S + 1e-6)); }
      const cur = lo.slice();
      if (cur.some((v, i) => v > hi[i])) continue;
      for (;;) {
        for (let k = 2; k < n; k++) p[k] = cur[k - 2] * S;
        const sl = this.sliceFor(cur, p, true);
        const i0 = Math.max(this.i0, cellOf(b.x0)), i1 = Math.min(this.i0 + this.w - 1, cellOf(b.x1 - 1e-6));
        const j0 = Math.max(this.j0, cellOf(b.y0)), j1 = Math.min(this.j0 + this.h - 1, cellOf(b.y1 - 1e-6));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const c = (j - this.j0) * this.w + (i - this.i0);
          if (sl.grid[c] !== -1) continue;
          if (fits(sl.cut, centre(i), centre(j))) {
            sl.grid[c] = pos.length / n;
            pos.push(i, j, ...cur);
            if (pos.length / n > maxNodes) throw new Error('level too large');
          } else sl.grid[c] = -2;
        }
        let d = 0;
        while (d < cur.length && cur[d] === hi[d]) { cur[d] = lo[d]; d++; }
        if (d === cur.length) break;
        cur[d]++;
      }
    }
    this.count = pos.length / n;
    this.pos = Int16Array.from(pos);
    // Edges
    const adjStart = new Int32Array(this.count + 1), adj = [];
    const q = new Array(n).fill(0), h = new Array(n - 2);
    // Which hidden axes have any extent at all.
    const live = [];
    for (let k = 2; k < n; k++) if (space.hi[k] > space.lo[k]) live.push(k);
    for (const sl of this.list) {
      for (let c = 0; c < sl.grid.length; c++) if (sl.grid[c] >= 0) (sl.nodes ??= []).push(sl.grid[c]);
      sl.nb = [];
      for (const k of live) for (const d of [-1, 1]) {
        for (let m = 2; m < n; m++) h[m - 2] = sl.h[m - 2];
        h[k - 2] += d;
        const o = this.slices.get(h.join(','));
        if (o) sl.nb.push([k, d, o]);
      }
    }
    const edges = new Array(this.count);
    for (const sl of this.list) {
      if (!sl.nodes) continue;
      for (let k = 2; k < n; k++) q[k] = sl.h[k - 2] * S;
      for (const id of sl.nodes) {
        const i = this.pos[id * n], j = this.pos[id * n + 1], c = (j - this.j0) * this.w + (i - this.i0);
        const e = edges[id] = [];
        const x = centre(i), y = centre(j);
        for (const [di, dj] of DIRS) {
          const o = sl.grid[c + dj * this.w + di];
          if (o >= 0 && fits(sl.cut, x + di * G / 2, y + dj * G / 2)) e.push(o);
        }
        for (const [k, d, o] of sl.nb) {
          const t = o.grid[c];
          if (t >= 0 && passage(space, q, k, q[k] + d * S, x, y)) e.push(t);
        }
      }
    }
    for (let i = 0; i < this.count; i++) { adjStart[i] = adj.length; for (const o of edges[i]) adj.push(o); }
    adjStart[this.count] = adj.length;
    this.adjStart = adjStart; this.adj = Int32Array.from(adj);
    this.goal = this.nearest(goal);
    this.field = this.flow([this.goal]);
  }

  sliceFor(h, p, make) {
    const key = h.join(',');
    let sl = this.slices.get(key);
    if (!sl && make) {
      sl = { key, h: h.slice(), grid: new Int32Array(this.w * this.h).fill(-1), cut: this.space.slice(p), index: this.list.length };
      this.slices.set(key, sl); this.list.push(sl);
    }
    return sl;
  }

  at(id, out = new Array(this.n)) {
    const n = this.n;
    out[0] = centre(this.pos[id * n]); out[1] = centre(this.pos[id * n + 1]);
    for (let k = 2; k < n; k++) out[k] = this.pos[id * n + k] * S;
    return out;
  }
  hiddenOf(p) { const h = []; for (let k = 2; k < this.n; k++) h.push(stopOf(p[k])); return h; }

  node(i, j, sl) {
    const a = i - this.i0, b = j - this.j0;
    if (!sl || a < 0 || b < 0 || a >= this.w || b >= this.h) return -1;
    const v = sl.grid[b * this.w + a];
    return v >= 0 ? v : -1;
  }
  // Node nearest to p within its slice.
  nearest(p, field) {
    const sl = this.slices.get(this.hiddenOf(p).join(','));
    if (!sl) return -1;
    const i = cellOf(p[0]), j = cellOf(p[1]);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= 3 && best < 0; r++) {
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const v = this.node(i + di, j + dj, sl);
        if (v < 0 || (field && field.dist[v] === Infinity)) continue;
        const d = Math.hypot(centre(i + di) - p[0], centre(j + dj) - p[1]);
        if (d < bd) { bd = d; best = v; }
      }
    }
    return best;
  }

  // Axis along which two adjacent nodes differ, and sign.
  stepAxis(a, b) {
    const n = this.n;
    for (let k = 0; k < n; k++) { const d = this.pos[b * n + k] - this.pos[a * n + k]; if (d) return [k, Math.sign(d)]; }
    return [0, 0];
  }

  // Shortest routes to any of `targets`. Shifting costs a little extra so
  // routes do not dither between slices. `blocked(k)` may forbid an axis.
  flow(targets, blocked) {
    const n = this.n, dist = new Float64Array(this.count).fill(Infinity), next = new Int32Array(this.count).fill(-1);
    // Dial's buckets on integer costs.
    const buckets = [];
    const push = (c, v) => { (buckets[c] ??= []).push(v); };
    for (const t of targets) if (t >= 0) { dist[t] = 0; push(0, t); }
    for (let c = 0; c < buckets.length; c++) {
      const bk = buckets[c];
      if (!bk) continue;
      for (let m = 0; m < bk.length; m++) {
        const v = bk[m];
        if (dist[v] < c) continue;
        for (let e = this.adjStart[v]; e < this.adjStart[v + 1]; e++) {
          const o = this.adj[e];
          let k = 0;
          while (this.pos[o * n + k] === this.pos[v * n + k]) k++;
          if (blocked && blocked(k, o, v)) continue;
          const nc = c + (k < 2 ? 2 : 3);
          if (nc < dist[o]) { dist[o] = nc; next[o] = v; push(nc, o); }
        }
      }
      buckets[c] = null;
    }
    return { dist, next };
  }

  path(from, field = this.field, max = 4000) {
    const out = [];
    if (from < 0 || field.dist[from] === Infinity) return out;
    for (let v = from; v >= 0 && out.length < max; v = field.next[v]) out.push(v);
    return out;
  }
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Splits a node path into walked legs and shifts.
export function legs(nav, path) {
  const out = [];
  let i = 0;
  while (i < path.length - 1) {
    const [k, dir] = nav.stepAxis(path[i], path[i + 1]);
    let j = i + 1;
    if (k < 2) { while (j < path.length - 1 && nav.stepAxis(path[j], path[j + 1])[0] < 2) j++; out.push({ walk: true, pts: path.slice(i, j + 1).map(v => nav.at(v)) }); }
    else {
      while (j < path.length - 1) { const [k2, d2] = nav.stepAxis(path[j], path[j + 1]); if (k2 !== k || d2 !== dir) break; j++; }
      out.push({ walk: false, axis: k, dir, count: j - i, from: nav.at(path[i]), to: nav.at(path[j]) });
    }
    i = j;
  }
  return out;
}

// Like Nav.path, but takes a shift right here whenever that is just as short,
// so the guide never sends you across an open floor for nothing.
export function route(nav, from, max = 60, field = nav.field) {
  const out = [];
  if (from < 0 || field.dist[from] === Infinity) return out;
  let v = from;
  out.push(v);
  while (out.length < max && field.next[v] >= 0) {
    let w = field.next[v];
    const n = nav.n, P = nav.pos;
    let k = 0; while (P[w * n + k] === P[v * n + k]) k++;
    if (k < 2) {
      // look ahead for the upcoming shift axis
      let ax = -1, sg = 0;
      {
        let a = v, b = w, i = 0;
        while (b >= 0 && i++ < 40) { let q = 0; while (P[b * n + q] === P[a * n + q]) q++; if (q >= 2) { ax = q; sg = Math.sign(P[b * n + q] - P[a * n + q]); break; } a = b; b = field.next[b]; }
      }
      if (ax >= 2 && k < 2) for (let e = nav.adjStart[v]; e < nav.adjStart[v + 1]; e++) {
        const o = nav.adj[e];
        if (P[o * n + ax] - P[v * n + ax] === sg && field.dist[o] === field.dist[v] - 3) { w = o; k = ax; break; }
      }
    }
    v = w; out.push(v);
  }
  return out;
}

// Everything reachable on foot from node `from` without leaving its slice.
export function region(nav, from) {
  const seen = new Set([from]), st = [from], n = nav.n, P = nav.pos;
  while (st.length) {
    const v = st.pop();
    for (let e = nav.adjStart[v]; e < nav.adjStart[v + 1]; e++) {
      const o = nav.adj[e];
      if (!seen.has(o) && (P[o * n] !== P[v * n] || P[o * n + 1] !== P[v * n + 1])) { seen.add(o); st.push(o); }
    }
  }
  return seen;
}
export function across(nav, v, k, dir) {
  const n = nav.n;
  for (let e = nav.adjStart[v]; e < nav.adjStart[v + 1]; e++) { const o = nav.adj[e]; if (nav.pos[o * n + k] - nav.pos[v * n + k] === dir) return o; }
  return -1;
}

// What one focused axis offers from here: for each direction, the chain of
// slices that can be reached by shifting along k alone (walking allowed).
export function outlook(nav, from, k, depth = 3) {
  const here = region(nav, from), out = { here, k, sides: { 1: [], [-1]: [] }, exits: [] };
  for (const dir of [1, -1]) {
    let cur = here; const exits = [];
    for (let d = 1; d <= depth; d++) {
      const next = new Set(); let count = 0;
      for (const v of cur) {
        const o = across(nav, v, k, dir); if (o < 0) continue;
        count++; if (d === 1) exits.push(v);
        if (!next.has(o)) for (const w of region(nav, o)) next.add(w);
      }
      if (!count) break;
      out.sides[dir].push(next); cur = next;
    }
    if (exits.length) out.exits.push({ dir, nodes: exits });
  }
  return out;
}
// Hidden axes offering any exit from this region.
export function openAxes(nav, here) {
  const n = nav.n, P = nav.pos, res = new Map();
  for (const v of here) for (let e = nav.adjStart[v]; e < nav.adjStart[v + 1]; e++) {
    const o = nav.adj[e];
    if (P[o * n] !== P[v * n] || P[o * n + 1] !== P[v * n + 1]) continue;
    const [k, dir] = nav.stepAxis(v, o), key = k * 2 + (dir > 0 ? 1 : 0);
    let r = res.get(key); if (!r) res.set(key, r = { axis: k, dir, nodes: [] });
    r.nodes.push(v);
  }
  return [...res.values()];
}

// Nodes within `budget` cost of `from` (a short local search).
export function within(nav, from, budget) {
  const dist = new Map([[from, 0]]), via = new Map();
  const n = nav.n, P = nav.pos;
  const order = [[from]];
  for (let c = 0; c <= budget; c++) for (const v of order[c] ?? []) {
    if (dist.get(v) < c) continue;
    for (let e = nav.adjStart[v]; e < nav.adjStart[v + 1]; e++) {
      const o = nav.adj[e]; let k = 0; while (P[o * n + k] === P[v * n + k]) k++;
      const nc = c + (k < 2 ? 2 : 3);
      if (nc <= budget && nc < (dist.get(o) ?? Infinity)) { dist.set(o, nc); via.set(o, via.get(v) ?? (k >= 2 ? [k, Math.sign(P[o * n + k] - P[v * n + k]), v] : undefined)); (order[nc] ??= []).push(o); }
    }
  }
  return { dist, via };
}
