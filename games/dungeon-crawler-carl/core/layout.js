// Level layouts: unions of walkable rectangles, named spots and a waypoint graph.
// Pure data so the simulation runs without a renderer.
import { rng, clamp } from './util.js';

const R = (x0, z0, x1, z1, tag = '') => ({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), tag });
const C = (x, z, w, d, tag) => R(x - w / 2, z - d / 2, x + w / 2, z + d / 2, tag);

export const HEIGHTS = { room: 4.2, studio: 9, hall2: 9, arena: 12, corridor: 5.5, maze: 5, entry: 7, road: 9, stairs: 16, street: 60 };

export function makeLayout(lay, set, seed = 1, steps = 3) {
  const r = rng(seed * 7919 + 13);
  const L = { lay, set, seed, rects: [], spots: {}, path: [], nodes: [], blocks: [], h: HEIGHTS[lay] || 6, yaw: 0 };
  const spot = (n, x, z, y = 0, yaw) => { L.spots[n] = { x, z, y, yaw }; };
  const room = (w, d, h) => { L.rects.push(C(0, 0, w, d, 'main')); L.w = w; L.d = d; if (h) L.h = h; };

  switch (lay) {
    case 'room': {
      const [w, d, h] = { guild: [13, 11, 4.2], fastfood: [16, 13, 4.5], reststop: [13, 11, 3.8], greenroom: [11, 9, 3.6], chicken: [15, 12, 4], kitchen: [13, 11, 4], trailer: [8, 7, 3.2] }[set] || [13, 11, 4.2];
      room(w, d, h);
      const X = w / 2, Z = d / 2;
      spot('start', 0, -Z + 2.2); spot('door', 0, -Z + 0.6); spot('exit', 0, -Z + 0.6); spot('end', 0, -Z + 0.8);
      spot('mid', 0, 0); spot('counter', 0, Z - 1.2); spot('desk', -X + 2.2, Z - 1.6); spot('shelf', X - 1.2, Z - 2.5, 1.15);
      spot('bed', X - 1.6, -Z + 2.6); spot('table', -X + 3, -0.5); spot('side', X - 2.5, 0.5); spot('play', X - 3.5, Z - 3.5);
      spot('npc1', 0.8, 1.2); spot('npc2', -1.8, 1.6); spot('npc3', 2.6, -0.6); spot('npc4', -2.4, -1.8);
      if (set === 'fastfood') { spot('play', -X + 3.6, Z - 5.2); spot('table', X - 3.2, -1.5); spot('side', -1, 2.5); spot('counter', 1.5, Z - 1.0); }
      if (set === 'kitchen') { spot('counter', 0, Z - 1.6); L.spread = [[0.2, Z - 1.5], [-X + 3, 2.6]]; }
      if (set === 'greenroom') L.spread = [[-0.6, Z - 2.6], [2.6, 1.6], [X - 1.2, 0.1]];
      if (set === 'reststop') spot('bed', X - 1.3, -Z + 2.6);
      L.path = [[0, -Z + 2], [0, 0], [0, Z - 2.5]];
      // serving counters: staff stand behind, customers in front
      if (set === 'fastfood' || set === 'chicken') { const cx = L.spots.counter.x; L.keep = [R(cx - 2.05, Z - 2.75, cx + 2.05, Z)]; L.path[2][1] = Z - 3.6; spot('counter', cx, Z - 1.45, 0.35, Math.PI); }
      if (set === 'kitchen') L.keep = [R(-2.05, Z - 1.05, 2.05, Z)];
      if (set === 'greenroom') L.keep = [R(-1.6, Z - 1.7, 1.6, Z)];
      break;
    }
    case 'studio': {
      room(20, 14, 9);
      spot('start', -1.5, 1); spot('host', 3.2, 2.6, 0, -1.9); spot('npc1', -4, 1.8, 0, 1.2); spot('npc2', -5.6, 1.2, 0, 1.3); spot('npc3', 5.5, 0.5); spot('npc4', 0, 3);
      spot('door', -8.5, -1); spot('exit', -8.5, -1); spot('end', -8.5, -1); spot('mid', 0, 0); spot('side', 1, -1.5);
      L.yaw = 1.2; L.path = [[-1.5, 1], [0, 0]];
      break;
    }
    case 'hall2': {
      const w = 22, d = 40; room(w, d);
      spot('start', 0, -d / 2 + 4); spot('door', 0, -d / 2 + 1); spot('mid', 0, 0); spot('end', 0, d / 2 - 3.5);
      spot('npc1', 2, 3); spot('npc2', -2.2, 3.6); spot('npc3', 4.2, 1); spot('npc4', -4.2, 0.5); spot('side', 6, -4);
      spot('counter', 0, d / 2 - 4); spot('table', -5, 6); spot('bed', 7, 8); spot('far', 0, 10); spot('far2', 0, 16);
      L.path = [[0, -16], [0, -6], [0, 4], [0, 14]];
      const fix = l => { L.fixed = l; L.blocks.push(...l); };
      // the row of prize cages, Mongo's last
      if (set === 'menagerie') {
        L.cages = Array.from({ length: 9 }, (_, i) => [(i - 4) * 2.2, 14 - Math.abs(i - 4) * 0.35]);
        L.spread = [1, 3, 6].map(i => L.cages[i]); L.fixtures = true; spot('npc4', ...L.cages[8], 0.12, Math.PI + 0.5); spot('start', 0, 4);
        fix(L.cages.map(([x, z]) => ({ x, z, r: 1 })));
      }
      if (set === 'shelter') { spot('bed', 4.6, 13.4); spot('side', 2.6, 15.4); } // a cot beside the club mailbox
      // dingoes wait inside the wall kennels
      if (set === 'pound') {
        const K = [[1, 5], [-1, 7], [1, 8]].map(([s, i]) => [s * (w / 2 - 1.2), -16 + i * 2.6, -s * Math.PI / 2 - s * 0.9]);
        K.forEach(([x, z, a], i) => spot('npc' + (i + 1), x, z, 0, a));
        L.spread = K.map(([x, z]) => [x - Math.sign(x) * 0.8, z]); L.fixtures = true;
        fix(Array.from({ length: 24 }, (_, i) => ({ x: (i % 2 ? 1 : -1) * (w / 2 - 1.3), z: -16 + (i >> 1) * 2.6, r: 1.3 })));
      }
      break;
    }
    case 'arena': {
      const w = 34, d = 34; room(w, d);
      spot('start', 0, -12); spot('door', 0, -15); spot('mid', 0, 0); spot('end', 0, 11);
      spot('npc1', 3, -6); spot('npc2', -3, -6); spot('npc3', 5, -8); spot('npc4', -5, -8); spot('side', 7, -2); spot('far', 0, 8); spot('far2', 0, 12);
      L.path = [[0, -12], [0, -4], [0, 4], [0, 10]];
      break;
    }
    case 'street': {
      // road between the kerbs at x = ±5.5, pavements out to the building line at ±10
      L.rects.push(R(-9, -12, 9, 90, 'main')); L.w = 18; L.d = 102; L.kerb = 5.5;
      spot('start', 6.6, -5); spot('door', 8.4, -7); spot('tree', 4.6, 3.6); L.trunk = { x: 6.6, z: 6, r: 0.45 }; L.blocks.push(L.trunk); L.perch = { x: 5.3, y: 3.2, z: 5.58 };
      spot('window', 9.3, 0.5, 3.6, -Math.PI / 2); spot('mid', 0, 14); spot('far', -2, 48); spot('end', 0, 82);
      L.spread = [[-7, 15], [6.8, 19], [4.2, 11]];
      L.path = [[6.6, -5], [0, 20], [0, 50], [0, 82]];
      break;
    }
    case 'stairs': {
      L.rects.push(R(-5, -4, 5, 44, 'main')); L.w = 10; L.d = 48;
      spot('start', 0, 0); spot('end', 0, 38); spot('mid', 0, 20); spot('door', 0, 40);
      L.slope = { z0: 2, z1: 34, drop: 14 };
      L.path = [[0, 0], [0, 20], [0, 38]];
      break;
    }
    case 'entry': {
      // main tunnel north, a dark trap alley to the left, the real guild to the right
      L.rects.push(R(-5, -6, 5, 46, 'main'), R(5, 36, 22, 42, 'trap'), R(-26, 20, -5, 27, 'side'));
      spot('start', 0, 0); spot('sign', 2, 34); spot('trap', 9, 39); spot('lurk', 17, 39); spot('side', -16, 23.5); spot('end', -23.5, 23.5); spot('door', -24.5, 23.5); spot('mid', 0, 20);
      L.path = [[0, 0], [0, 23.5], [0, 39]];
      break;
    }
    case 'road': {
      const len = 110; L.rects.push(R(-7, -10, 7, len, 'main')); L.w = 14; L.d = len;
      spot('start', 0, 0); spot('mid', 0, 14); spot('next', 0, 34); spot('far', 0, 50); spot('far2', 0, -8); spot('end', 0, 62); spot('side', 4, 8); spot('door', 0, 64);
      spot('npc1', 2.5, 12); spot('npc2', -2.5, 12); spot('npc3', 3, 18); spot('npc4', -3, 18);
      if (set === 'floor2') {
        // Meadow Lark's convoy, and the ambush that follows it
        spot('start2', 0.5, 4); spot('convoy', -3, 12); spot('haul1', -3.8, 15.5, 0, 0); spot('haul2', -2.2, 15.5, 0, 0);
        spot('npc1', 3.6, 8.5); spot('npc2', -0.6, 9.5); spot('npc3', 1.2, 11); spot('npc4', 4.5, 12);
        spot('convoy2', -2.5, 42); spot('turn', 0, 34, 0, Math.PI); spot('haul3', -3.3, 45.5, 0, 0); spot('haul4', -1.7, 45.5, 0, 0);
        spot('fallen', 2.6, 12.5); spot('lair', 0, 0); spot('lair2', 1, 5); spot('wreck', 1.5, 40);
      }
      L.path = [[0, 0], [0, 16], [0, 32], [0, 48], [0, 62]];
      break;
    }
    case 'corridor': {
      const n = Math.max(3, steps + 1), seg = 20; let x = 0, z = 0, dir = 0;
      L.path.push([0, 0]); L.rects.push(C(0, 0, 9, 9, 'room'));
      for (let i = 0; i < n; i++) {
        const turn = i === 0 ? 0 : (dir === 0 ? (r() < 0.5 ? 1 : -1) : 0); dir = turn;
        const nx = x + dir * seg, nz = z + (dir === 0 ? seg : 0);
        L.rects.push(R(Math.min(x, nx) - 3.5, Math.min(z, nz) - 3.5, Math.max(x, nx) + 3.5, Math.max(z, nz) + 3.5, 'hall'));
        L.rects.push(C(nx, nz, 11, 11, 'room')); L.path.push([nx, nz]); x = nx; z = nz;
      }
      break;
    }
    default: { // maze
      const n = Math.max(3, steps + 1), G = 22, used = new Set(['0,0']); let gx = 0, gz = 0, last = '';
      L.path.push([0, 0]); L.rects.push(C(0, 0, 13, 13, 'room'));
      const link = (ax, az, bx, bz, w = 3) => L.rects.push(R(Math.min(ax, bx) * G - w, Math.min(az, bz) * G - w, Math.max(ax, bx) * G + w, Math.max(az, bz) * G + w, 'hall'));
      for (let i = 0; i < n; i++) {
        const opts = [[0, 1], [1, 0], [-1, 0], [0, 1]].filter(([a, b]) => !used.has(`${gx + a},${gz + b}`) && Math.abs(gx + a) <= 2 && `${a},${b}` !== last || (i === 0 && b === 1));
        const [a, b] = opts.length ? r.pick(opts) : [0, 1];
        link(gx, gz, gx + a, gz + b); gx += a; gz += b; used.add(`${gx},${gz}`); last = `${a},${b}`;
        L.rects.push(C(gx * G, gz * G, 14, 14, 'room')); L.path.push([gx * G, gz * G]);
      }
      // a side branch for the hidden stash
      for (let i = 1; i < L.path.length; i++) {
        const [px, pz] = L.path[i].map(v => v / G);
        const free = [[1, 0], [-1, 0], [0, -1]].find(([a, b]) => !used.has(`${px + a},${pz + b}`));
        if (free) {
          const sx = (px + free[0] * 0.75) * G, sz = (pz + free[1] * 0.75) * G;
          L.rects.push(R(Math.min(px * G, sx) - 2.5, Math.min(pz * G, sz) - 2.5, Math.max(px * G, sx) + 2.5, Math.max(pz * G, sz) + 2.5, 'nook'));
          L.rects.push(C(sx, sz, 7, 7, 'nook')); spot('stash', sx, sz); L.branch = [[px * G, pz * G], [sx, sz]]; break;
        }
      }
    }
  }
  if (lay === 'corridor' || lay === 'maze') {
    const P = L.path, e = P[P.length - 1], m = P[Math.max(1, Math.floor(P.length / 2))];
    spot('start', 0, -1); spot('door', 0, -3); spot('end', e[0], e[1]); spot('mid', m[0], m[1]);
    spot('side', 3, 2); spot('npc1', 2, 2); spot('npc2', -2, 2); spot('npc3', 3, 0); spot('npc4', -3, 0); spot('table', -3, 3); spot('far', P[1][0], P[1][1]); spot('far2', 0, -3);
  }
  // defaults for anything a layout lacks
  const base = L.spots.mid || L.spots.start;
  for (const [n, dx, dz] of [['npc1', 2, 2], ['npc2', -2, 2], ['npc3', 3, 0], ['npc4', -3, 0], ['side', 3, -1], ['table', -3, 1], ['bed', 3, 3], ['counter', 0, 3], ['desk', -2, 3], ['shelf', 3, 3], ['play', -3, 3], ['host', 2, 3], ['far', 0, 8], ['far2', 0, -8], ['door', 0, 0], ['exit', 0, 0], ['end', 0, 6], ['mid', 0, 0], ['sign', 0, 5], ['trap', 0, 6], ['tree', 2, 4], ['window', 4, 2]])
    if (!L.spots[n]) { const p = clampIn(L, base.x + dx, base.z + dz, 1); spot(n, p.x, p.z); }

  // bounds and nav nodes
  L.x0 = Math.min(...L.rects.map(q => q.x0)); L.x1 = Math.max(...L.rects.map(q => q.x1)); L.z0 = Math.min(...L.rects.map(q => q.z0)); L.z1 = Math.max(...L.rects.map(q => q.z1));
  const pts = [...L.path, ...(L.branch || [])];
  for (const q of L.rects) pts.push([(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2]);
  for (const p of pts) if (!L.nodes.some(n => Math.hypot(n.x - p[0], n.z - p[1]) < 2)) L.nodes.push({ x: p[0], z: p[1], e: [] });
  L.nodes.forEach((a, i) => L.nodes.forEach((b, j) => { if (i < j && clear(L, a.x, a.z, b.x, b.z, 0.6)) { const d = Math.hypot(a.x - b.x, a.z - b.z); a.e.push([j, d]); b.e.push([i, d]); } }));
  return L;
}

export const groundY = (L, x, z) => L.kerb ? 0.12 * clamp((Math.abs(x) - L.kerb) * 5 + 0.5, 0, 1) : L.slope ? -L.slope.drop * clamp((z - L.slope.z0) / (L.slope.z1 - L.slope.z0), 0, 1) : 0;

export function inside(L, x, z) {
  for (const q of L.rects) if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) return true;
  return false;
}
export function walkable(L, x, z, r = 0.4) {
  if (L.rects.length === 1) { const q = L.rects[0]; return x >= q.x0 + r && x <= q.x1 - r && z >= q.z0 + r && z <= q.z1 - r; }
  return inside(L, x, z) && inside(L, x + r, z) && inside(L, x - r, z) && inside(L, x, z + r) && inside(L, x, z - r);
}
export function clear(L, ax, az, bx, bz, r = 0.3) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.8);
  for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; if (!walkable(L, ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
  return true;
}
/** Nearest walkable point. */
/** The nearest point in front of any counter. */
export function outside(L, x, z, r = 0.4) {
  for (const k of L.keep || []) if (x > k.x0 - r && x < k.x1 + r && z > k.z0 - r) return { x, z: k.z0 - r };
  return null;
}
export const behind = (L, x, z, pad = 0) => !!L.keep?.some(k => x > k.x0 - pad && x < k.x1 + pad && z > k.z0 - pad);
export function clampIn(L, x, z, r = 0.5) {
  const o = L.keep && outside(L, x, z, r); if (o) return clampIn(L, o.x, o.z - 0.01, r);
  if (walkable(L, x, z, r)) return { x, z };
  let best = null, bd = 1e9;
  for (const q of L.rects) {
    const px = clamp(x, q.x0 + Math.min(r, (q.x1 - q.x0) / 2), q.x1 - Math.min(r, (q.x1 - q.x0) / 2)), pz = clamp(z, q.z0 + Math.min(r, (q.z1 - q.z0) / 2), q.z1 - Math.min(r, (q.z1 - q.z0) / 2));
    const d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { x: px, z: pz }; }
  }
  return best;
}
/** Move a body with wall sliding. Mutates o.x, o.z. */
export function moveIn(L, o, dx, dz, r = 0.4) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.4)); dx /= n; dz /= n;
  let hit = false;
  for (let i = 0; i < n; i++) {
    if (walkable(L, o.x + dx, o.z + dz, r)) { o.x += dx; o.z += dz; continue; }
    hit = true;
    if (Math.abs(dx) > 1e-6 && walkable(L, o.x + dx, o.z, r)) o.x += dx;
    else if (Math.abs(dz) > 1e-6 && walkable(L, o.x, o.z + dz, r)) o.z += dz;
    else if (!walkable(L, o.x, o.z, r)) { const p = clampIn(L, o.x, o.z, r + 0.05); o.x = p.x; o.z = p.z; }
    else break;
  }
  for (const k of L.keep || []) {
    const l = o.x - (k.x0 - r), rt = k.x1 + r - o.x, f = o.z - (k.z0 - r);
    if (l <= 0 || rt <= 0 || f <= 0) continue;
    hit = true;
    if (f <= l && f <= rt) o.z = k.z0 - r; else if (l < rt) o.x = k.x0 - r; else o.x = k.x1 + r;
  }
  for (const b of L.blocks) {
    const ex = o.x - b.x, ez = o.z - b.z, d = Math.hypot(ex, ez), m = b.r + r;
    if (d < m && d > 1e-4) { const nx = b.x + ex / d * m, nz = b.z + ez / d * m; if (walkable(L, nx, nz, r)) { o.x = nx; o.z = nz; } }
  }
  return hit;
}
/** Next point to steer toward on the way from a to b. */
export function route(L, ax, az, bx, bz) {
  if (L.keep) { const o = outside(L, bx, bz, 0.45); if (o) return o; }
  if (L.rects.length > 1 && !walkable(L, bx, bz, 0.4)) { const q = clampIn(L, bx, bz, 0.6), w = route(L, ax, az, q.x, q.z); return w.x === q.x && w.z === q.z ? { x: bx, z: bz } : w; } // targets hung on walls
  if (L.rects.length === 1 || clear(L, ax, az, bx, bz, 0.35)) return { x: bx, z: bz };
  const N = L.nodes, dist = N.map(() => Infinity), prev = N.map(() => -1), done = N.map(() => false);
  N.forEach((n, i) => { if (clear(L, ax, az, n.x, n.z, 0.3)) dist[i] = Math.hypot(n.x - ax, n.z - az); });
  let goal = -1, gd = Infinity;
  for (;;) {
    let u = -1; for (let i = 0; i < N.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || dist[u] > gd) break;
    done[u] = true;
    const tail = dist[u] + Math.hypot(N[u].x - bx, N[u].z - bz);
    if (tail < gd && clear(L, N[u].x, N[u].z, bx, bz, 0.3)) { gd = tail; goal = u; }
    for (const [v, w] of N[u].e) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
  }
  if (goal < 0) { let b = null, bd = 1e9; for (const n of N) { const d = Math.hypot(n.x - ax, n.z - az); if (d > 1 && d < bd && clear(L, ax, az, n.x, n.z, 0.1)) { bd = d; b = n; } } return b ? { x: b.x, z: b.z } : { x: bx, z: bz }; }
  const chain = []; for (let u = goal; u >= 0; u = prev[u]) chain.unshift(u);
  let pick = N[chain[0]];
  for (let i = chain.length - 1; i > 0; i--) if (clear(L, ax, az, N[chain[i]].x, N[chain[i]].z, 0.35)) { pick = N[chain[i]]; break; }
  return { x: pick.x, z: pick.z };
}
/** The nearest wall to a point: { x, z, yaw } on its face, looking into the room. */
export function nearestWall(L, x, z, inset = 0.15, avoid = [], margin = 1.5) {
  let best = null, bd = 1e9;
  for (const q of L.rects) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const along = nx ? clamp(z, q.z0 + margin, q.z1 - margin) : clamp(x, q.x0 + margin, q.x1 - margin);
    for (const o of [0, 2, -2, 4, -4, 6, -6]) {
      const t = along + o; if (nx ? t < q.z0 + margin || t > q.z1 - margin : t < q.x0 + margin || t > q.x1 - margin) continue;
      const wx = nx ? (nx > 0 ? q.x0 : q.x1) : t, wz = nz ? (nz > 0 ? q.z0 : q.z1) : t;
      if ([-1, 0, 1].some(k => inside(L, wx - nx * 0.1 + nz * k * margin, wz - nz * 0.1 + nx * k * margin) || !inside(L, wx + nx * 0.5 + nz * k * margin, wz + nz * 0.5 + nx * k * margin))) continue;
      if (avoid.some(p => Math.hypot(p.x - wx, p.z - wz) < 3)) continue;
      const d = Math.hypot(wx - x, wz - z);
      if (d < bd) { bd = d; best = { x: wx + nx * inset, z: wz + nz * inset, yaw: Math.atan2(nx, nz) }; }
      break;
    }
  }
  return best;
}
