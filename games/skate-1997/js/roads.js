// Road graph for traffic, pursuers and GPS.
import { XROADS, ZROADS } from './city.js';

export const NODES = [], EDGES = [];
for (const q of ZROADS) for (const p of XROADS) {
  if (p.x < q.x0 || p.x > q.x1 || q.z > p.z1) continue;
  NODES.push({ i: NODES.length, x: p.x, z: q.z, edges: [], hx: p.hw, hz: q.hw, lights: p.x > -170 && p.x < 172 && q.z < 100 });
}
const nodeAt = (x, z) => NODES.find(n => n.x === x && n.z === z);
function connect(a, b, hw, name) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  for (const [s, t] of [[a, b], [b, a]]) {
    const e = { i: EDGES.length, a: s, b: t, len, hw, name, dx: (t.x - s.x) / len, dz: (t.z - s.z) / len, axis: s.z === t.z ? 'x' : 'z' };
    // keep left: left of (dx,dz) is (dz,-dx)
    e.lx = e.dz; e.lz = -e.dx;
    e.lane = 1.9;
    EDGES.push(e); s.edges.push(e);
  }
  EDGES[EDGES.length - 1].rev = EDGES[EDGES.length - 2]; EDGES[EDGES.length - 2].rev = EDGES[EDGES.length - 1];
}
for (const q of ZROADS) { const ns = NODES.filter(n => n.z === q.z).sort((a, b) => a.x - b.x); for (let i = 0; i < ns.length - 1; i++) connect(ns[i], ns[i + 1], q.hw, q.name); }
for (const p of XROADS) { const ns = NODES.filter(n => n.x === p.x).sort((a, b) => a.z - b.z); for (let i = 0; i < ns.length - 1; i++) connect(ns[i], ns[i + 1], p.hw, p.name); }
export { nodeAt };

// Signal phase: 0 green, 1 amber, 2 red.
export const CYCLE = 24;
export function signalAt(node, axis, t) {
  if (!node.lights) return 0;
  const ph = (t + node.i * 5.3) % CYCLE, half = CYCLE / 2;
  const u = axis === 'x' ? ph : (ph + half) % CYCLE;
  return u < half - 3 ? 0 : u < half - 1 ? 1 : 2;
}

export function nearestEdge(x, z) {
  let best = null, bd = 1e9, bt = 0;
  for (let i = 0; i < EDGES.length; i += 2) {
    const e = EDGES[i];
    const t = Math.max(0, Math.min(e.len, (x - e.a.x) * e.dx + (z - e.a.z) * e.dz));
    const d = Math.hypot(e.a.x + e.dx * t - x, e.a.z + e.dz * t - z);
    if (d < bd) { bd = d; best = e; bt = t; }
  }
  return { e: best, t: bt, d: bd, x: best.a.x + best.dx * bt, z: best.a.z + best.dz * bt };
}

// Shortest path along roads between two points. Returns [[x,z],...].
export function route(ax, az, bx, bz) {
  const A = nearestEdge(ax, az), B = nearestEdge(bx, bz);
  if (A.e === B.e || Math.hypot(ax - bx, az - bz) < 45) return [[ax, az], [bx, bz]];
  const dist = new Array(NODES.length).fill(Infinity), prev = new Array(NODES.length).fill(-1), done = [];
  dist[A.e.a.i] = A.t; dist[A.e.b.i] = A.e.len - A.t;
  for (;;) {
    let u = -1;
    for (let i = 0; i < NODES.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const e of NODES[u].edges) if (dist[u] + e.len < dist[e.b.i]) { dist[e.b.i] = dist[u] + e.len; prev[e.b.i] = u; }
  }
  let end = dist[B.e.a.i] + B.t <= dist[B.e.b.i] + B.e.len - B.t ? B.e.a.i : B.e.b.i;
  const mid = [];
  while (end >= 0) { mid.unshift([NODES[end].x, NODES[end].z]); end = prev[end]; }
  return [[ax, az], [A.x, A.z], ...mid, [B.x, B.z], [bx, bz]];
}
export const routeLen = r => { let l = 0; for (let i = 1; i < r.length; i++) l += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return l; };
