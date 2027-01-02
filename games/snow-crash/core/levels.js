// Walkable layouts. The simulation collides with these blocks and the view dresses them.
// Areas run from z = +L/2 (start) toward z = -L/2 (exit).
import { rng, hash } from './util.js';

// w, l: size. block: [kind, w, d, h, count]. inside: walled room.
export const AREAS = {
  burbclave: { w: 44, l: 90, blocks: [['house', 11, 9, 7, 0], ['hedge', 5, 1.2, 1.3, 10], ['shed', 3, 3, 2.6, 4], ['car', 2, 4.6, 1.5, 3]], sides: 'house' },
  ustorit: { w: 9, l: 12, inside: 3.6, blocks: [['table', 1.6, 1, 0.6, 1], ['futon', 1.4, 2, 0.25, 1], ['crate', 1, 1, 1, 2]], fixed: true },
  corridor: { w: 8, l: 60, inside: 3.4, blocks: [['crate', 1.2, 1.2, 1.2, 5], ['cart', 1, 1.6, 1.2, 3]] },
  street: { w: 50, l: 130, blocks: [['kiosk', 3, 3, 4, 8], ['pillar', 1.5, 1.5, 12, 6]], sides: 'tower' },
  blacksun: { w: 56, l: 56, inside: 14, blocks: [['rtable', 1.6, 1.6, 0.8, 26]], center: ['bar', 12, 12, 1.2] },
  lot: { w: 40, l: 64, blocks: [['car', 2, 4.6, 1.5, 10], ['dumpster', 2, 1.3, 1.4, 3], ['planter', 4, 1.5, 0.8, 4]], sides: 'shop' },
  hongkong: { w: 36, l: 44, blocks: [['car', 2, 4.6, 1.5, 4], ['planter', 3, 1.5, 0.8, 4]], sides: 'wall' },
  overpass: { w: 50, l: 90, blocks: [['pillar', 2.5, 2.5, 14, 8], ['firebarrel', 0.8, 0.8, 1, 6], ['car', 2, 4.6, 1.5, 5], ['barrier', 4, 0.6, 0.9, 5]] },
  villa: { w: 22, l: 30, inside: 4, blocks: [['sofa', 2.2, 1, 0.9, 3], ['table', 1.6, 1, 0.8, 3], ['shelf', 3, 0.6, 2.4, 4], ['wallseg', 6, 0.4, 4, 3]] },
  delta: { w: 30, l: 100, blocks: [['palm', 1, 1, 8, 10], ['hay', 2.5, 2.5, 2.5, 5], ['cart', 1.6, 2.4, 1.4, 3]] },
  zone: { w: 44, l: 70, blocks: [['barrels', 2, 2, 1, 8], ['wreck', 2, 4.4, 1.4, 5], ['rubble', 4, 3, 1.5, 6], ['container', 2.5, 6, 2.6, 4]] },
  fedoffice: { w: 30, l: 56, inside: 3.4, blocks: [['desk', 1.6, 0.8, 1.1, 40]], grid: true },
  camp: { w: 44, l: 70, blocks: [['tent', 2.6, 2.8, 1.5, 12], ['vent', 1.6, 1.6, 1.4, 6], ['bedroll', 1, 2, 0.3, 0]] },
  dome: { w: 40, l: 80, inside: 12, blocks: [['stall', 4, 3, 3, 10], ['table', 1.6, 1, 0.8, 8], ['slot', 3, 1, 2, 6]] },
  harbor: { w: 26, l: 100, blocks: [['crate', 1.4, 1.4, 1.4, 8], ['tent', 2.6, 2.8, 1.5, 6], ['car', 2, 4.6, 1.5, 4], ['barrels', 1.6, 1.6, 1, 4]], sides: 'shop' },
  pier: { w: 12, l: 90, blocks: [['crate', 1.2, 1.2, 1.2, 6], ['sandbags', 3, 0.6, 1, 3], ['barrels', 1.4, 1.4, 1, 4]] },
  raft: { w: 22, l: 100, blocks: [['shack', 4, 4, 2.8, 8], ['crate', 1.2, 1.2, 1.2, 8], ['barrels', 1.6, 1.6, 1, 6]] },
  core: { w: 30, l: 100, blocks: [['container', 2.5, 6, 2.6, 12], ['crate', 1.4, 1.4, 1.4, 6], ['winch', 2.5, 2, 1.6, 4]] },
  deck: { w: 8, l: 22, blocks: [['cabin', 3, 5, 2.4, 1], ['crate', 1, 1, 1, 2]], fixed: true },
  rifeland: { w: 50, l: 100, inside: 30, blocks: [['solid', 4, 4, 6, 14], ['solid', 2.5, 2.5, 3, 10]] },
  lax: { w: 60, l: 100, blocks: [['jetgear', 5, 14, 5, 5], ['car', 2, 4.6, 1.5, 6], ['cart', 1.6, 3, 1.6, 5]] },
};

const FIXED = {
  ustorit: [['table', -1.5, -1, 1.8, 1.1, 0.6], ['futon', 3.2, -3.5, 1.5, 2.1, 0.25], ['crate', -3.6, -4.8, 1, 1, 1], ['amp', 3.6, 1.5, 0.8, 0.5, 1.1]],
  deck: [['cabin', 0, -1, 3.2, 6, 2.6], ['crate', -2.8, 6, 1, 1, 1], ['crate', 2.8, -7, 1, 1, 1]],
};

export function layout(set, seed = hash(set)) {
  const A = AREAS[set] || AREAS.lot, R = rng(seed), hw = A.w / 2, hl = A.l / 2;
  const blocks = [];
  const add = (kind, x, z, w, d, h) => blocks.push({ kind, x, z, w, d, h, r: R() });
  // a winding clear path guarantees every goal is reachable
  const amp = A.fixed ? 0 : Math.min(hw * 0.5, 10), ph = R() * 6, pathX = z => (A.fixed ? (set === 'deck' ? 2.6 : 0.8) : Math.sin(z * 0.07 + ph) * amp * Math.min(1, (hl - Math.abs(z)) / 12));
  if (A.fixed) for (const b of FIXED[set]) add(...b);
  else {
    if (A.center) add(A.center[0], 0, 0, A.center[1], A.center[2], A.center[3]);
    const clear = (x, z, w, d, m = 2.2) => {
      if (Math.abs(x) + w / 2 > hw - 1.5 || Math.abs(z) + d / 2 > hl - 6) return false;
      if (!A.center && Math.abs(x - pathX(z)) < w / 2 + 2.2) return false;
      return !blocks.some(b => Math.abs(b.x - x) < (b.w + w) / 2 + m && Math.abs(b.z - z) < (b.d + d) / 2 + m);
    };
    for (const [kind, w, d, h, n] of A.blocks) {
      if (A.grid) { for (let z = -hl + 10; z < hl - 10; z += 4.5) for (let x = -hw + 3; x < hw - 2; x += 2.4) if (Math.abs(((x + hw) % 9.6) - 4.8) > 1.3 && clear(x, z, w, d, 0.5)) add(kind, x, z, w, d, h); continue; }
      for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
        const rot = R() < 0.3 && kind !== 'jetgear', bw = rot ? d : w, bd = rot ? w : d;
        const x = R.range(-hw, hw), z = R.range(-hl, hl);
        if (clear(x, z, bw, bd, kind === 'rtable' ? 3 : 2.4)) { add(kind, x, z, bw, bd, h); i++; }
      }
    }
  }
  const L = { set, A, w: A.w, l: A.l, hw, hl, blocks, pathX, start: { x: pathX(hl - 3), z: hl - 3 }, exit: { x: pathX(-hl + 3), z: -hl + 3 } };
  if (set === 'ustorit') { L.start = { x: 0.5, z: 4.5 }; L.exit = { x: -1.5, z: 0.6 }; }
  if (set === 'deck') { L.start = { x: 0, z: 9 }; L.exit = { x: 0, z: -9 }; }
  // free spots spread through the area
  L.spot = (f, side, R2 = R) => {
    for (let i = 0; i < 60; i++) {
      const z = clampZ(hl - 6 - f * (A.l - 12) + R2.range(-4, 4), hl), spread = A.fixed ? hw : Math.min(hw - 2, 14);
      const x = Math.max(-hw + 1.2, Math.min(hw - 1.2, (A.center || A.fixed ? 0 : pathX(z)) + side * spread * R2.range(0.3, 1)));
      if (free(L, x, z, 1.1)) return { x, z };
    }
    return { x: pathX(hl - f * A.l), z: clampZ(hl - f * A.l, hl) };
  };
  return L;
}
const clampZ = (z, hl) => Math.max(-hl + 2, Math.min(hl - 2, z));
export const free = (L, x, z, r) => Math.abs(x) < L.hw - r && Math.abs(z) < L.hl - r && !L.blocks.some(b => b.h > 0.4 && Math.abs(b.x - x) < b.w / 2 + r && Math.abs(b.z - z) < b.d / 2 + r);

// Push a circle out of the blocks. Returns true on contact.
export function collide(L, o, r) {
  let hit = false;
  for (const b of L.blocks) {
    if (b.h <= 0.4) continue;
    const dx = o.x - b.x, dz = o.z - b.z, ex = b.w / 2 + r, ez = b.d / 2 + r;
    if (Math.abs(dx) >= ex || Math.abs(dz) >= ez) continue;
    const cx = Math.max(-b.w / 2, Math.min(b.w / 2, dx)), cz = Math.max(-b.d / 2, Math.min(b.d / 2, dz));
    const ox = dx - cx, oz = dz - cz, d = Math.hypot(ox, oz);
    if (d >= r) continue;
    hit = true;
    if (d > 1e-5) { o.x = b.x + cx + ox / d * r; o.z = b.z + cz + oz / d * r; }
    else if (ex - Math.abs(dx) < ez - Math.abs(dz)) o.x = b.x + Math.sign(dx || 1) * ex; else o.z = b.z + Math.sign(dz || 1) * ez;
  }
  const mx = L.hw - r, mz = L.hl - r;
  if (Math.abs(o.x) > mx) { o.x = Math.sign(o.x) * mx; hit = true; }
  if (Math.abs(o.z) > mz) { o.z = Math.sign(o.z) * mz; hit = true; }
  return hit;
}

// Is the segment between two points blocked by something tall?
export function blocked(L, ax, az, bx, bz, minH = 1.4) {
  const dx = bx - ax, dz = bz - az;
  for (const b of L.blocks) {
    if (b.h < minH) continue;
    let t0 = 0, t1 = 1;
    for (const [o, d, c, h] of [[ax, dx, b.x, b.w / 2], [az, dz, b.z, b.d / 2]]) {
      if (Math.abs(d) < 1e-9) { if (Math.abs(o - c) > h) { t0 = 2; break; } continue; }
      let a = (c - h - o) / d, e = (c + h - o) / d; if (a > e) [a, e] = [e, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, e); if (t0 > t1) break;
    }
    if (t0 <= t1) return true;
  }
  return false;
}

// Grid path around blocks, as a short list of waypoints.
export function findPath(L, ax, az, bx, bz) {
  const c = L.w < 15 ? 0.5 : 1, W = Math.ceil(L.w / c), H = Math.ceil(L.l / c);
  if (!L.nav) {
    L.nav = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) L.nav[j * W + i] = free(L, -L.hw + (i + 0.5) * c, -L.hl + (j + 0.5) * c, 0.55) ? 0 : 1;
  }
  const cell = (x, z) => {
    let i = Math.max(0, Math.min(W - 1, Math.floor((x + L.hw) / c))), j = Math.max(0, Math.min(H - 1, Math.floor((z + L.hl) / c)));
    if (!L.nav[j * W + i]) return j * W + i;
    for (let r = 1; r < 8; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u < W && v < H && !L.nav[v * W + u]) return v * W + u; }
    return j * W + i;
  };
  const s = cell(ax, az), g = cell(bx, bz), prev = new Int32Array(W * H).fill(-1), q = [s]; prev[s] = s;
  for (let h = 0; h < q.length && prev[g] < 0; h++) {
    const k = q[h], i = k % W, j = (k / W) | 0;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const u = i + a, v = j + b, n = v * W + u;
      if (u < 0 || v < 0 || u >= W || v >= H || prev[n] >= 0 || L.nav[n] || (a && b && (L.nav[j * W + u] || L.nav[v * W + i]))) continue;
      prev[n] = k; q.push(n);
    }
  }
  if (prev[g] < 0) return [{ x: bx, z: bz }];
  const cells = []; for (let k = g; k !== s; k = prev[k]) cells.push(k); cells.reverse();
  const P = k => ({ x: -L.hw + (k % W + 0.5) * c, z: -L.hl + (((k / W) | 0) + 0.5) * c });
  const out = []; let from = { x: ax, z: az };
  for (let i = 0; i < cells.length; i++) {
    let j = Math.min(cells.length - 1, i + 14);
    while (j > i && !lineClear(L, from, P(cells[j]))) j--;
    from = P(cells[j]); out.push(from); i = j;
  }
  out.push({ x: bx, z: bz });
  return out;
}
export function lineClear(L, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
  for (let i = 1; i <= n; i++) if (!free(L, a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, 0.42)) return false;
  return true;
}
// Heading toward a target, following a cached path when the way is blocked.
export function navDir(L, o, tx, tz, dt) {
  o.navT = (o.navT || 0) - dt;
  if (o.navT <= 0 || !o.nav || Math.hypot(o.navGoal.x - tx, o.navGoal.z - tz) > 3) {
    o.navT = 0.6; o.navGoal = { x: tx, z: tz };
    o.nav = lineClear(L, o, o.navGoal) ? [o.navGoal] : findPath(L, o.x, o.z, tx, tz);
  }
  while (o.nav.length > 1 && Math.hypot(o.nav[0].x - o.x, o.nav[0].z - o.z) < 0.7) o.nav.shift();
  const w = o.nav.length > 1 ? o.nav[0] : { x: tx, z: tz }, dx = w.x - o.x, dz = w.z - o.z, d = Math.hypot(dx, dz) || 1;
  return [dx / d, dz / d];
}
