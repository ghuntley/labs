// Deterministic plans of every place in the game. Pure data: the simulation
// reads bounds, colliders and anchors; the renderer reads the same placements.
import { rng, hash, clamp } from './util.js';
import { ARENA, PILLARS } from './field.js';

// Footprints: number = radius, [hw, hd, ox, oz] = box.
const FOOT = {
  shelf: [1.6, 0.35], table: [1.6, 0.6], bench: [1.3, 0.22], lectern: 0.35, candelabra: 0.3, globe: 0.5, desk: [0.7, 0.4], chalkboard: [1.6, 0.3], chair: 0.3, roundtable: 1.8,
  hearth: [2, 0.7], stove: [1.3, 0.6], cot: [0.45, 1], plinth: 0.7, stele: 0.45, stand: 0.45, frame: [1.1, 0.3], starframe: [0.9, 0.3], console: [0.7, 0.35], col: 0.5, gpier: 0.9,
  capstan: 1.3, orrery: 1.2, well: 1.3, fountain: 3.1, hive: 0.45, trellis: [1.7, 0.3], wedge: [3.4, 1.6], brazier: 0.45, lamp: 0.25, telescope: 2.2, dome: 3.7, megalith: 0.9,
  pinnacle: 3.3, eye: 0.55, shack: [3.6, 2.1], blockhouse: [6, 5], casino: [8, 6], mobe: [1, 2.2], fetch: [1.2, 3], drummon: [1.4, 5.5], sledge: [2, 4.6], machine: [2.5, 1.8],
  ibeam: 0.3, pipes: [3.5, 0.4, -0.5, 0], ruin: [5.5, 4.5], tent: [1.8, 2], crates: [1.1, 0.5, 0.5, 0.1], barrel: 0.5, car: [1, 2.3], press: 0.6, pot: 0.4, firepit: 0.95, drum: 0.35,
  crate: [0.7, 0.35], bust: 0.4, rock1: 1.5, rock2: 1.6, rock3: 0.9, moonrock: 0.9, tree1: 0.45, tree2: 0.55, tree3: 0.4, tree4: 0.5, pine1: 0.5, pine2: 0.4, deadtree: 0.4, palm: 0.4,
  crop: 1.4, kiln: 1.7, scrapscope: 1, icespire: 1.6, warehouse: [5, 7], kelx: [5, 5], gcolumn: 0.7, gbroken: 0.8, capsule: 2.6, scaffold: [2.2, 0.8], monyafeek: 0.8, reactor: 1.5,
  coffin: [0.4, 1], cornerstone: 1.2, oven: 1.7, protoClock: 1.3, dish: 0.6, obelisk: 0.8, bones: [6, 1.2], lumber: [1.8, 0.6], house: [6, 3.6], tower: 3.4, lowwall: [2, 0.35],
  rampart: [4, 0.8], balustrade: [2, 0.25], portcullis: [2, 0.5], screenwall: [4, 0.4], banner: 0.15, valve: [3.3, 0.5], onion: 7.5, curtain: [3.6, 3.1],
};
const TAU = Math.PI * 2;
// Thin but tall enough to hide whoever stands behind.
const SCREEN = new Set(['shelf', 'frame', 'chalkboard', 'portcullis', 'screenwall', 'rampart', 'hearth', 'valve']);

class Plan {
  constructor(id) {
    this.id = id; this.r = rng(hash(id)); this.items = []; this.cols = []; this.lights = []; this.fx = []; this.statues = []; this.crowd = [];
    this.bounds = { r: 20 }; this.spawn = [0, 14, Math.PI]; this.ground = null; this.indoor = false; this.keep = []; this.fixed = null; this.surface = 'stone';
  }
  put(k, x, z, o = {}) {
    const it = { k, x, y: o.y || 0, z, ry: o.ry || 0, s: o.s || 1, ...o };
    this.items.push(it);
    const f = o.foot === undefined ? FOOT[k] : o.foot;
    if (f && !o.ghost && (o.y || 0) < 1.5) {
      const s = Array.isArray(it.s) ? it.s[0] : it.s;
      if (typeof f === 'number') this.cols.push({ x, z, r: f * s });
      else { const [hw, hd, ox = 0, oz = 0] = f, c = Math.cos(it.ry), sn = Math.sin(it.ry); this.cols.push({ x: x + (ox * c + oz * sn) * s, z: z + (-ox * sn + oz * c) * s, hw: hw * s, hd: hd * s, ry: it.ry, tall: SCREEN.has(k) }); }
    }
    return it;
  }
  deco(k, x, z, o = {}) { return this.put(k, x, z, { ...o, ghost: true }); }
  box(mat, x, y, z, w, h, d, o = {}) { const it = { k: '#box', mat, x, y, z, w, h, d, ry: o.ry || 0, ...o }; this.items.push(it); if (o.solid) this.cols.push({ x, z, hw: w / 2, hd: d / 2, ry: it.ry }); return it; }
  cyl(mat, x, y, z, r, h, o = {}) { const it = { k: '#cyl', mat, x, y, z, r, h, ry: 0, ...o }; this.items.push(it); if (o.solid) this.cols.push({ x, z, r }); return it; }
  light(x, y, z, color = 0xffa860, i = 1, range = 12) { this.lights.push({ x, y, z, color, i, range }); }
  fire(k, x, z, o = {}) {
    this.put(k, x, z, o); const y = { brazier: 1.15, firepit: 0.35, hearth: 0.3, candelabra: 1.85, lamp: 3.7, roundtable: 1.3 }[k] ?? 1;
    if (k === 'brazier' || k === 'firepit' || k === 'hearth') { this.fx.push({ t: 'fire', x, y, z, s: k === 'brazier' ? 0.6 : 1 }); this.light(x, y + 0.8, z, 0xff8a40, 1.6, 14); }
    else this.light(x, y + 0.2, z, o.color || 0xffb070, o.i || (k === 'lamp' ? 1.4 : 1), o.range || (k === 'lamp' ? 14 : 10));
  }
  // A run of modules from a to b; modules face local +z (to the left of travel... see face()).
  run(k, x0, z0, x1, z1, len, o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / len)), ry = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, kk = typeof k === 'function' ? k(i, n) : k; if (!kk) continue;
      const sc = L / n / len;
      this.deco(kk, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, { ry, s: [sc, o.sy || 1, 1], ...o });
    }
  }
  scatter(kinds, n, r0, r1, o = {}) {
    for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) {
      const a = this.r() * TAU, d = Math.sqrt(lerp2(r0 * r0, r1 * r1, this.r())), x = Math.cos(a) * d + (o.cx || 0), z = Math.sin(a) * d + (o.cz || 0);
      if (o.avoid && o.avoid(x, z)) continue;
      if (!o.ghost && (this.blocked(x, z, o.gap ?? 2.5) || Math.hypot(x - this.spawn[0], z - this.spawn[1]) < 5)) continue;
      const k = Array.isArray(kinds) ? this.r.pick(kinds) : kinds, s = this.r.range(o.s0 ?? 0.8, o.s1 ?? 1.25);
      (o.ghost ? this.deco : this.put).call(this, k, x, z, { ry: this.r() * TAU, s, y: o.y || 0, tint: o.tint, far: o.far, lod: o.lod }); i++;
    }
  }
  blocked(x, z, m = 0) { return this.cols.some(c => hit(c, x, z, m)); }
  inside(x, z, m = 0) { const b = this.bounds; return b.r ? Math.hypot(x, z) < b.r - m : Math.abs(x) < b.w - m && Math.abs(z) < b.d - m; }
}
const lerp2 = (a, b, t) => a + (b - a) * t;

export function hit(c, x, z, m) {
  const dx = x - c.x, dz = z - c.z;
  if (c.r !== undefined) return dx * dx + dz * dz < (c.r + m) ** 2;
  const cs = Math.cos(c.ry), sn = Math.sin(c.ry), lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
  const ex = Math.max(Math.abs(lx) - c.hw, 0), ez = Math.max(Math.abs(lz) - c.hd, 0);
  return ex * ex + ez * ez < m * m || (ex === 0 && ez === 0);
}

// Colliders the camera should stay in front of.
export const screens = L => L.cols.filter(c => (c.r ? c.r > 1.2 && c.r < 20 : c.tall || Math.min(c.hw, c.hd) > 0.9));

// Push a circle out of colliders and keep it in bounds.
export function collide(L, p, m = 0.35) {
  for (let it = 0; it < 2; it++) for (const c of L.cols) {
    const dx = p.x - c.x, dz = p.z - c.z;
    if (c.r !== undefined) {
      const d = Math.hypot(dx, dz), R = c.r + m;
      if (d < R) { const k = d > 1e-5 ? R / d : 0; if (k) { p.x = c.x + dx * k; p.z = c.z + dz * k; } else p.x += R; }
    } else {
      if (Math.abs(dx) > c.hw + c.hd + m || Math.abs(dz) > c.hw + c.hd + m) continue;
      const cs = Math.cos(c.ry), sn = Math.sin(c.ry); let lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
      const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d >= m) continue;
      if (d > 1e-5) { lx = qx + ex / d * m; lz = qz + ez / d * m; }
      else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (c.hw + m); else lz = Math.sign(lz || 1) * (c.hd + m);
      p.x = c.x + lx * cs + lz * sn; p.z = c.z - lx * sn + lz * cs;
    }
  }
  const b = L.bounds;
  if (b.r) { const d = Math.hypot(p.x, p.z), R = b.r - m; if (d > R) { p.x *= R / d; p.z *= R / d; } }
  else { p.x = clamp(p.x, -b.w + m, b.w - m); p.z = clamp(p.z, -b.d + m, b.d - m); }
  return p;
}

// ------------------------------------------------------------------ navigation grid
export function navGrid(L, cell = 0.75) {
  const b = L.bounds, W = b.r || b.w, D = b.r || b.d, nx = Math.ceil(2 * W / cell), nz = Math.ceil(2 * D / cell);
  const free = new Uint8Array(nx * nz);
  const cx = i => -W + (i + 0.5) * cell, cz = j => -D + (j + 0.5) * cell;
  const inside = (x, z) => (b.r ? Math.hypot(x, z) < b.r - 0.5 : Math.abs(x) < b.w - 0.5 && Math.abs(z) < b.d - 0.5);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = inside(cx(i), cz(j)) && !L.cols.some(c => hit(c, cx(i), cz(j), 0.45)) ? 1 : 0;
  const idx = (x, z) => clamp(Math.floor((z + D) / cell), 0, nz - 1) * nx + clamp(Math.floor((x + W) / cell), 0, nx - 1);
  const near = (x, z) => {
    const s = idx(x, z); if (free[s]) return s;
    const si = s % nx, sj = (s / nx) | 0;
    for (let r = 1; r < 12; r++) { let best = -1, bd = 1e9;
      for (let j = sj - r; j <= sj + r; j++) for (let i = si - r; i <= si + r; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= nz || !free[j * nx + i]) continue;
        const d = (cx(i) - x) ** 2 + (cz(j) - z) ** 2; if (d < bd) { bd = d; best = j * nx + i; } }
      if (best >= 0) return best; }
    return s;
  };
  // keep only what the spawn can reach
  const reach = new Uint8Array(nx * nz), q = [near(L.spawn[0], L.spawn[1])]; reach[q[0]] = 1;
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  while (q.length) { const s = q.pop(), i = s % nx, j = (s / nx) | 0;
    for (let k = 0; k < 4; k++) { const a = i + N8[k][0], c = j + N8[k][1], t = c * nx + a; if (a >= 0 && c >= 0 && a < nx && c < nz && free[t] && !reach[t]) { reach[t] = 1; q.push(t); } } }
  free.set(reach);
  const pos = s => ({ x: cx(s % nx), z: cz((s / nx) | 0) });
  const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (cell * 0.5)); for (let i = 1; i < n; i++) if (!free[idx(ax + (bx - ax) * i / n, az + (bz - az) * i / n)]) return false; return true; };
  const g = new Float32Array(nx * nz), from = new Int32Array(nx * nz), seen = new Uint32Array(nx * nz); let stamp = 0;
  function path(ax, az, bx, bz) {
    if (clear(ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const s = near(ax, az), e = near(bx, bz); stamp++;
    const ei = e % nx, ej = (e / nx) | 0, heap = [[0, s]];
    g[s] = 0; from[s] = -1; seen[s] = stamp;
    const push = (f, v) => { heap.push([f, v]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, c = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    let found = false, n = 0;
    while (heap.length && n++ < 12000) {
      const [f, u] = pop(); if (u === e) { found = true; break; }
      const i = u % nx, j = (u / nx) | 0;
      if (f - Math.hypot(i - ei, j - ej) > g[u] + 1e-3) continue;
      for (let k = 0; k < 8; k++) {
        const a = i + N8[k][0], c = j + N8[k][1]; if (a < 0 || c < 0 || a >= nx || c >= nz) continue;
        const t = c * nx + a; if (!free[t]) continue;
        if (k > 3 && (!free[j * nx + a] || !free[c * nx + i])) continue;
        const ng = g[u] + (k > 3 ? 1.414 : 1);
        if (seen[t] !== stamp || ng < g[t]) { seen[t] = stamp; g[t] = ng; from[t] = u; push(ng + Math.hypot(a - ei, c - ej), t); }
      }
    }
    if (!found) return [{ x: bx, z: bz }];
    const raw = []; for (let u = e; u !== -1; u = from[u]) raw.push(pos(u)); raw.reverse();
    const out = []; let cur = { x: ax, z: az }, i = 0;
    while (i < raw.length - 1) { let j = raw.length - 1; while (j > i + 1 && !clear(cur.x, cur.z, raw[j].x, raw[j].z)) j--; out.push(raw[j]); cur = raw[j]; i = j; }
    out.push(free[idx(bx, bz)] ? { x: bx, z: bz } : pos(e));
    return out;
  }
  return { free, nx, nz, cell, pos, idx, near, path, clear, ok: (x, z) => !!free[idx(x, z)] && inside(x, z), snap: (x, z) => (free[idx(x, z)] ? { x, z } : pos(near(x, z))) };
}

// ------------------------------------------------------------------ building blocks
function hall(P, { w, d, h = 6, floor = 'flag', wall = 'ashlar', win = true, roof = 'vault', tint, door = true, ftint }) {
  // w, d are half extents, multiples of 2
  P.indoor = true; P.bounds = { w: w - 0.2, d: d - 0.2 }; P.room = { w, d, h };
  P.box(floor, 0, -0.5, 0, w * 2 + 1, 0.5, d * 2 + 1, { tint: ftint, floor: true });
  const sy = h / 6, swap = wall === 'ashlar' ? null : { ashlar: wall };
  const side = (x0, z0, x1, z1, kind) => P.run((i, n) => kind === 'door' && door && i === (n >> 1) ? 'wall_door' : win && kind !== 'door' && i % 2 === (n % 2 ? 0 : 1) && !(n % 2 === 0 && false) ? 'wall_win' : 'wall', x0, z0, x1, z1, 4, { sy, swap, tint });
  // modules face +z; travelling +x faces +z
  side(-w, -d, w, -d, 'n'); side(w, -d, w, d, 'e'); side(w, d, -w, d, 'door'); side(-w, d, -w, -d, 'w');
  if (win) for (let x = -w + 2; x < w; x += 8) P.fx.push({ t: 'shaft', x, y: h * 0.55, z: -d, dx: 0.25, dz: 1 });
  if (roof === 'vault') {
    const nx = Math.max(1, Math.round(w / 4)), nz = Math.max(1, Math.round(d / 4)), sx = w * 2 / nx / 8, sz = d * 2 / nz / 8;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -w + (i + 0.5) * 8 * sx, z = -d + (j + 0.5) * 8 * sz;
      P.deco('vault', x, z, { y: h, s: [sx, Math.min(sx, sz), sz], tint });
      if (i) P.deco('rib', x - 4 * sx, z, { y: h, ry: Math.PI / 2, s: [sz, Math.min(sx, sz), 1] });
      if (j) P.deco('rib', x, z - 4 * sz, { y: h, s: [sx, Math.min(sx, sz), 1] });
    }
    P.ceil = h + 5 * Math.min(sx, sz);
    P.box(wall, 0, P.ceil, 0, w * 2 + 2, 0.5, d * 2 + 2, { roof: true });
    for (const [x, z, bw, bd] of [[0, -d - 0.5, w * 2 + 2, 1], [0, d + 0.5, w * 2 + 2, 1], [-w - 0.5, 0, 1, d * 2 + 2], [w + 0.5, 0, 1, d * 2 + 2]]) P.box(wall, x, h - 0.1, z, bw, P.ceil - h + 0.2, bd, { tint, swapless: 1 });
  } else if (roof === 'timber') {
    const rise = w * 0.55;
    for (let z = -d + 4; z < d; z += 4) P.deco('truss', 0, z, { y: h, s: [w / 6, rise / 3.6, 1] });
    const L = Math.hypot(w, rise), a = Math.atan2(rise, w);
    for (const s of [-1, 1]) P.box('planks', s * w / 2, h + rise / 2 + 0.2, 0, L + 0.6, 0.3, d * 2 + 1, { rz: -s * a, roof: true });
    for (const s of [-1, 1]) P.items.push({ k: '#gable', mat: wall, x: 0, y: h, z: s * (d + 0.3), w: w * 2, h: rise + 0.3, d: 0.6, ry: 0, tint });
    P.ceil = h + rise;
  } else {
    P.box(roof, 0, h, 0, w * 2 + 1, 0.4, d * 2 + 1, { roof: true, tint });
    for (let z = -d + 2; z < d; z += 3) P.box('wood', 0, h - 0.35, z, w * 2, 0.35, 0.3, { tint: 0x8a7060 });
    P.ceil = h;
  }
  for (const [x, z] of [[-w, -d], [w, -d], [-w, d], [w, d]]) P.box(wall, x, 0, z, 1.4, h, 1.4, { tint });
}

function rotunda(P, { r, n = 12, h = 14, floor = 'marble', kind = 'wall_glass', dome = true, tint, oculus = 0 }) {
  P.indoor = true; P.bounds = { r: r - 0.6 }; P.room = { r, h };
  P.cyl(floor, 0, -0.5, 0, r + 1.5, 0.5, { n: 48, floor: true });
  const seg = 2 * r * Math.tan(Math.PI / n), base = kind === 'wall_glass' ? [6, 14] : kind === 'screenwall' ? [8, 13] : [4, 6];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r;
    P.deco(typeof kind === 'function' ? kind(i) : kind, x, z, { ry: a + Math.PI, s: [seg / base[0] + 0.02, h / base[1], 1], tint });
    const b = a + Math.PI / n, rr = r / Math.cos(Math.PI / n) - 0.3;
    P.put('gpier', Math.sin(b) * rr, Math.cos(b) * rr, { s: [1.1, h / 10, 1.1], foot: 0.9 });
  }
  if (dome) { P.items.push({ k: '#dome', mat: 'plaster', x: 0, y: h, z: 0, r: r / Math.cos(Math.PI / n) + 0.5, h: r * 0.6, n, oculus, tint }); P.ceil = h + r * 0.6; }
}

function land(P, o) {
  P.ground = { a: 'grass', b: 'dirt', size: 900, hills: 30, flat: 34, ...o };
  P.surface = { grass: 'grass', forest: 'grass', sand: 'sand', dirt: 'sand', snow: 'snow' }[P.ground.a] || 'stone';
}
function edhar(P, { mx = -40, mz = -230, s = 1, y = 6 } = {}) {
  P.deco('mynster', mx, mz, { y, s, ry: 0.5, far: true });
  P.deco('crag', mx + 190, mz - 120, { y: y - 10, s: 1.3 * s, far: true, tag: 'crag' });
  P.landmark = [mx, 80 * s + y, mz];
}
const grass = (P, n = 900, r = 40, kinds = ['tuft', 'tuft', 'tuft', 'bloom']) => { P.tufts = { kinds, n, r }; };

// ------------------------------------------------------------------ places
const B = {
  library(P) {
    hall(P, { w: 10, d: 14, h: 7, floor: 'planks' }); P.surface = 'wood'; P.spawn = [0, 11.5, Math.PI];
    for (let z = -10; z <= 8; z += 4.5) for (const s of [-1, 1]) {
      P.put('shelf', s * 7.6, z, { ry: 0 }); P.deco('shelf', s * 7.6, z - 0.62, { ry: Math.PI }); P.cols.push({ x: s * 7.6, z: z - 0.62, hw: 1.6, hd: 0.35, ry: 0, tall: true });
    }
    for (const x of [-6, -2.9, 2.9, 6]) if (Math.abs(x) > 4 || true) P.put('shelf', x * 1.05, -13.5);
    for (const [x, z] of [[-2.6, -5], [2.6, 1], [-2.6, 6]]) {
      P.put('table', x, z, { ry: Math.PI / 2 });
      P.deco('book', x, z - 0.7, { y: 0.81, ry: 1.4 }); P.deco('bookstack', x + 0.1, z + 0.6, { y: 0.81, ry: 0.4 }); P.deco('candle', x - 0.2, z, { y: 0.81 });
      P.light(x, 1.6, z, 0xffa860, 0.8, 8);
    }
    P.put('orrery', 2.8, -8); P.put('globe', 3, 7); P.put('globe', -3.5, -10.5); P.put('bust', 0, -13);
    P.put('scaffold', 4.6, -11.6, { s: 0.9 });
    for (const z of [-7, 0, 7]) { P.deco('chandelier', 0, z, { y: 5.2 }); P.light(0, 5, z, 0xffb878, 1.3, 16); }
    P.deco('rug', 0, 0, { s: [0.7, 1, 3.5] });
    P.crowd = [[-4.2, -5], [4.2, 1.5], [-5, 9]];
  },
  refectory(P) {
    hall(P, { w: 8, d: 14, h: 6, floor: 'flag', roof: 'timber', wall: 'block' }); P.spawn = [0, 12, Math.PI];
    for (const z of [-5, 0.5, 6]) for (const s of [-1, 1]) {
      P.put('table', s * 4.2, z, { ry: Math.PI / 2 }); P.put('bench', s * 3.1, z, { ry: Math.PI / 2 }); P.put('bench', s * 5.3, z, { ry: Math.PI / 2 });
      for (let i = -1; i <= 1; i++) P.deco('bowl', s * 4.2 + (i % 2) * 0.25, z + i, { y: 0.81, s: 0.6 });
      P.deco('candle', s * 4.2, z + 0.5, { y: 0.81 });
    }
    P.put('stove', -4, -13.2); P.put('stove', 4, -13.2); P.light(-4, 1, -12, 0xff8030, 1.5, 10); P.light(4, 1, -12, 0xff8030, 1.5, 10);
    P.put('table', 0, -10); P.deco('cake', 0.3, -10, { y: 0.81 }); P.deco('pot', -0.9, -10, { y: 0.81, s: 0.7 });
    for (const [x, z] of [[-7.2, -12.8], [-6.3, -13.2], [7.2, -12.5], [7.3, 10], [-7.3, 11]]) P.put('barrel', x, z);
    P.put('crates', 6.5, 12.5); P.put('pot', -7.3, -10.5); P.put('bucket', 7.2, -10.8, { s: 1.4 });
    for (const z of [-6, 4]) { P.deco('chandelier', 0, z, { y: 4.6 }); P.light(0, 4.5, z, 0xffb070, 1.5, 16); }
    P.crowd = [[-2.2, 0], [2.2, -5], [2.2, 6.5]];
  },
  chalkhall(P) {
    hall(P, { w: 8, d: 10, h: 6, floor: 'planks', roof: 'timber' }); P.surface = 'wood'; P.spawn = [0, 8.5, Math.PI];
    for (const x of [-4.5, 0, 4.5]) P.put('chalkboard', x, -9.2);
    for (const z of [-3, 1, 5]) for (const s of [-1, 1]) { P.put('desk', s * 4.5, z, { ry: s * 0.3 }); P.put('bench', s * 4.5, z + 1.1, { s: 0.7, ry: s * 0.3 }); }
    P.put('lectern', 0, -6.5, { ry: Math.PI }); P.put('globe', 6.5, -6.5); P.put('shelf', -7.5, -6, { ry: Math.PI / 2 });
    for (const [x, z] of [[-7, -1], [7, -1], [-7, 7], [7, 7]]) P.fire('candelabra', x, z);
    P.deco('chandelier', 0, 0, { y: 4.8 }); P.light(0, 4.6, 0, 0xffb070, 1.6, 16);
    P.crowd = [[-2.5, -2], [2.5, 2], [-2.6, 4]];
  },
  cell(P) {
    hall(P, { w: 6, d: 8, h: 5, floor: 'flag', wall: 'block' }); P.spawn = [0, 6, Math.PI];
    P.put('cot', -5, -6.5); P.put('cot', -5, 3); P.put('desk', 4.8, -6.8); P.deco('candle', 5.2, -7, { y: 1.1 }); P.light(5, 2, -6.5, 0xffa860, 1.2, 10);
    P.put('table', 3.5, 1, { s: 0.8 }); P.deco('bookstack', 3.2, 1, { y: 0.65 }); P.deco('book', 4, 1, { y: 0.65 });
    for (let i = 0; i < 5; i++) P.deco('bookstack', -3 + i * 0.5 + (i % 2) * 0.2, -7.4, { ry: i, s: 1.3 });
    P.put('shelf', 5.5, 5, { ry: -Math.PI / 2, s: 0.8 });
    for (let i = 0; i < 4; i++) P.cyl('cloth', -2.5 + i * 0.5, 0.6, -7.6, 0.03, 8, { tint: 0xb09060, n: 5 });
    P.fire('candelabra', -5.2, -1.5); P.light(0, 4, 0, 0xffc090, 1, 14);
  },
  cellar(P) {
    hall(P, { w: 6, d: 10, h: 4, floor: 'cobble', wall: 'wall', win: false, tint: 0xb0a090 }); P.spawn = [0, 8, Math.PI];
    for (let z = -8; z <= 6; z += 2.4) { P.put('barrel', -5.3, z, { ry: z }); if (z < 2) P.put('barrel', 5.3, z + 1, { ry: z * 2 }); }
    P.put('table', 0, -3); P.deco('tablet', 0, -3, { y: 0.81, s: 1.6 }); P.light(0, 1.6, -3, 0x7090ff, 1.2, 7);
    P.deco('candle', -1.1, -3, { y: 0.81 }); P.deco('candle', 1.1, -2.8, { y: 0.81 }); P.light(0, 2.2, -2, 0xffa050, 1.3, 12);
    P.put('crates', 3.5, 7.5); P.put('crates', -2, -9.2); P.put('starframe', 2.5, -9.3); P.put('crate', 4.8, 5);
    P.fire('candelabra', -4, 5); P.fire('candelabra', 3.5, -6.5);
    P.deco('stairs', -3.5, 9.8, { ry: Math.PI, s: 0.8 });
  },
  belfry(P) {
    hall(P, { w: 8, d: 8, h: 9, floor: 'planks', wall: 'planks', win: false, roof: 'timber' }); P.surface = 'wood'; P.spawn = [0, 6.5, Math.PI];
    for (const [x, z, s] of [[-4, -4, 1.5], [4, -4, 1.2], [0, -5.5, 1.8], [-5, 3, 1], [5, 3, 1.1]]) {
      P.deco('bell', x, z, { y: 3.6, s }); P.box('wood', x, 3.6 + 1.7 * s, 0, 0.4, 0.4, 16, { tint: 0x806858 }); P.light(x, 3, z + 1.5, 0xffb070, 0.7, 8);
      P.cyl('cloth', x + 0.8 * s, 1, z, 0.025, 2.8 + 1.5 * s, { tint: 0xc0a070, n: 5 });
    }
    // the camera obscura leaf
    P.put('table', 0, 0); P.box('plain', 0, 0.81, 0, 1.6, 0.01, 1, { tint: 0xe8dcc0 });
    P.fx.push({ t: 'beam', x: -7.8, y: 6, z: -3, tx: 0, ty: 0.83, tz: 0 }); P.light(0, 1.8, 0, 0xfff0d0, 1.6, 9);
    P.put('starframe', -6.8, -1, { ry: Math.PI / 2 }); P.put('crates', 6, -7); P.put('bench', 6.8, 5.5, { ry: Math.PI / 2 }); P.put('crate', -6.5, 6.5);
    P.fire('candelabra', 6.8, -1); P.fire('candelabra', -3, -7.2);
  },
  messal(P) {
    hall(P, { w: 10, d: 10, h: 7, floor: 'planks', wall: 'ashlar', tint: 0xd8c8b0 }); P.surface = 'wood'; P.spawn = [0, 8.5, Math.PI];
    P.deco('rug', 0, -1, { s: 1.5 }); P.fire('roundtable', 0, -1, { s: 1.25, i: 1.6, range: 14 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; P.put('chair', Math.sin(a) * 2.8, -1 + Math.cos(a) * 2.8, { ry: a + Math.PI }); }
    P.fire('hearth', 0, -9.2); P.lights[P.lights.length - 1].z += 1.5;
    for (const s of [-1, 1]) {
      P.put('shelf', s * 6, -9.5); P.put('table', s * 8.6, 2, { ry: Math.PI / 2 });
      P.deco('bowl', s * 8.6, 1.2, { y: 0.81 }); P.deco('pot', s * 8.6, 2.8, { y: 0.81, s: 0.7 });
      P.fire('candelabra', s * 3.2, -8.8); P.fire('candelabra', s * 8.8, -5); P.put('frame', s * 9.3, -2.5 + 0, { ry: -s * Math.PI / 2, y: 0 });
      P.put('bust', s * 8.8, 8.5, { ry: Math.PI + s * 0.8 });
    }
    P.deco('chandelier', 0, -1, { y: 5, s: 1.3 }); P.light(0, 4.8, -1, 0xffb878, 1.6, 18);
    P.seats = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * TAU; return [Math.sin(a) * 3.6, -1 + Math.cos(a) * 3.6]; });
  },
  chancel(P) {
    rotunda(P, { r: 17, n: 8, h: 16, kind: 'screenwall', floor: 'marble', dome: false }); P.spawn = [0, 13, Math.PI]; P.ceil = 60;
    // upper drum with lancets and the open well of the chronochasm
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, r = 17.5, seg = 2 * r * Math.tan(Math.PI / 16);
      P.deco('wall_glass', Math.sin(a) * r, Math.cos(a) * r, { y: 16, ry: a + Math.PI, s: [seg / 6 + 0.03, 1.6, 1] });
      if (i % 2 === 0) P.fx.push({ t: 'shaft', x: Math.sin(a) * 16, y: 28, z: Math.cos(a) * 16, dx: -Math.sin(a), dz: -Math.cos(a), big: 1 });
    }
    P.cyl('ashlar', 0, 15.8, 0, 19.5, 0.6, { n: 32, ring: 16.5 });
    P.items.push({ k: '#dome', mat: 'ashlar', x: 0, y: 38.4, z: 0, r: 18.5, h: 14, n: 16, oculus: 5 });
    P.cyl('mosaic', 0, 0, 0, 9, 0.02, { n: 48 }); P.cyl('brass', 0, 0, 0, 9.3, 0.015, { n: 48 });
    P.put('capstan', 0, 0, { tag: 'capstan' });
    P.deco('meteorite', 0, 0, { y: 9, s: 1.3, tag: 'meteorite', dyn: true }); P.deco('chain', 0, 0, { y: 11.5, s: [1.5, 3, 1.5] });
    ['w_cube', 'w_octa', 'w_dodeca', 'w_ico'].forEach((k, i) => {
      const a = Math.PI / 8 + i * Math.PI / 2 + Math.PI / 4, x = Math.sin(a) * 14.5, z = Math.cos(a) * 14.5, y = [3, 5, 12, 22][i];
      P.deco(k, x, z, { y, s: 1.5 }); P.deco('chain', x, z, { y: y + 2.5, s: [1.2, 2, 1.2] });
      P.box('metal', x, 0, z, 0.15, 40, 0.15, { tint: 0x555555 }); P.cols.push({ x, z, r: 1.4 });
    });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; P.deco('gear', Math.sin(a) * 12, Math.cos(a) * 12, { y: 40 + (i % 2) * 5, ry: a, s: 2 + (i % 3) * 0.6, dyn: true, spin: (i % 2 ? -1 : 1) * 0.1 }); }
    P.fx.push({ t: 'beam', x: 0, y: 55, z: 0, tx: 0, ty: 0, tz: 0, r: 4 });
    P.light(0, 6, 0, 0xffe0b0, 2.2, 30);
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; P.fire('brazier', Math.sin(a) * 11, Math.cos(a) * 11); }
    P.crowd = [[-6, -6], [6, -5], [-7, 4], [7, 5], [0, -9]];
  },
  rotunda(P) {
    rotunda(P, { r: 14, n: 12, h: 11, floor: 'mosaic', oculus: 2.5 }); P.spawn = [0, 11, Math.PI];
    P.cyl('marble', 0, 0, -2, 3.2, 0.5, { n: 3, solid: true }); P.cols[P.cols.length - 1].r = 2.6;
    P.statues.push({ x: 0, y: 0.5, z: -2.6, ry: 0, pose: 'stagger', t: 0.5, body: 'elder' }, { x: -1.3, y: 0.5, z: -1.2, ry: 0.5, pose: 'kneel', t: 1, body: 'maid' }, { x: 1.3, y: 0.5, z: -1.2, ry: -0.4, pose: 'cast', t: 0.25, body: 'maid' });
    P.fx.push({ t: 'beam', x: 0, y: 19, z: 0, tx: 0, ty: 0.5, tz: -2, r: 2.2 }); P.light(0, 5, -1, 0xfff0d8, 2, 22);
    for (let i = 1; i < 12; i++) {
      const a = i / 12 * TAU, x = Math.sin(a) * 11.5, z = Math.cos(a) * 11.5;
      if (i % 3 === 0) P.put('frame', x, z, { ry: a + Math.PI, s: 1.3 });
      else if (i % 3 === 1) { P.put('plinth', x, z, { ry: a }); P.statues.push({ x, y: 1.15, z, ry: a + Math.PI, pose: ['talk', 'arms', 'idle', 'yes'][i % 4], t: 0.8, body: ['broad', 'youth', 'matron', 'elder'][(i >> 1) % 4] }); }
      else P.put('bust', x, z, { ry: a + Math.PI, s: 1.2 });
    }
    P.crowd = [[-5, 4], [5, 3], [4, -7]];
  },
  cloister(P) {
    const H = 12; P.bounds = { w: H + 3.6, d: H + 3.6 }; P.spawn = [0, 10, Math.PI]; P.surface = 'grass';
    land(P, { a: 'grass', b: 'forest', hills: 40, flat: 60 });
    // garth paths and covered walk
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), T = (x, z) => [x * c + z * s, -x * s + z * c];
      const [x0, z0] = T(-H, -H), [x1, z1] = T(H, -H);
      P.run((i, n) => 'arcade', x0, z0, x1, z1, 4);
      for (let i = 0; i <= 6; i++) { const [x, z] = T(-H + i * 4, -H); P.cols.push({ x, z, r: 0.55 }); }
      const [fx, fz] = T(0, -H - 2); P.box('flag', fx, -0.3, fz, 2 * H + 8, 0.34, 4.4, { ry: a });
      const [w0x, w0z] = T(-H - 4, -H - 4), [w1x, w1z] = T(H + 4, -H - 4);
      P.run((i, n) => (i === n >> 1 ? 'wall_door' : i % 2 ? 'wall_win' : 'wall'), w0x, w0z, w1x, w1z, 4);
      P.box('planks', fx, 5.6, fz, 2 * H + 8, 0.2, 4.6, { ry: a });
      P.box('slate', fx, 6.5, fz, 2 * H + 9, 0.25, 5.6, { ry: a, rx: -0.36 });
      if (k !== 0) for (const o of [-13, 0, 13]) { const [x, z] = T(o, -H - 9); P.deco('house', x, z, { ry: a, s: [1.05, 1.25, 1.1] }); }
      else { for (const o of [-16, 16]) { const [x, z] = T(o, -H - 9); P.deco('house', x, z, { ry: a, s: [1, 1.2, 1.1] }); } const [x, z] = T(0, -H - 4.4); P.box('ashlar', x, 0, z, 20, 6.4, 0.6); }
      const [px, pz] = T(0, -7.5); P.box('flag', px, -0.3, pz, 2.4, 0.33, 9, { ry: a });
    }
    P.put('fountain', 0, 0); P.cyl('flag', 0, -0.3, 0, 5, 0.335, { n: 32 });
    for (const [x, z] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) { P.put(x * z > 0 ? 'tree3' : 'tree1', x, z, { ry: x, s: 0.85 }); P.put('bench', x * 0.55, z * 1.25 + (z > 0 ? 0.6 : -0.6), { s: 0.8 }); }
    P.scatter(['bush2', 'bush3'], 14, 6, 11, { ghost: true, avoid: (x, z) => Math.abs(x) < 2 || Math.abs(z) < 2 });
    grass(P, 500, 16); P.tufts.avoid = 'cross';
    edhar(P, { mx: 10, mz: -210, y: 22 });
    for (const [x, z] of [[-H - 2, -H - 2], [H + 2, -H - 2], [-H - 2, H + 2], [H + 2, H + 2]]) P.fire('brazier', x, z);
    P.crowd = [[-5, 1], [5, -2], [1, -8]]; P.cam = { w: H + 3.5, d: H + 3.5 };
  },
  meadow(P) {
    P.bounds = { r: 26 }; P.spawn = [0, 20, Math.PI];
    land(P, { a: 'grass', b: 'forest', hills: 60, flat: 45, path: true });
    edhar(P, { mx: -30, mz: -190, y: 14 });
    P.run('rampart', 30, 30, 30, -40, 8); P.run('rampart', -60, 34, 30, 34, 8);
    P.deco('house', -48, -10, { ry: 1.3 }); P.deco('house', -44, 14, { ry: 1.8 }); P.deco('tower', -52, -30); P.deco('house', 10, -52, { ry: 0.2 });
    for (let i = 0; i < 5; i++) P.put('crop', -16 + (i % 3) * 3.6 + (i > 2 ? 1.8 : 0), 6 + (i > 2 ? 3.2 : 0), { ry: i });
    P.put('hive', 14, 10); P.put('hive', 15.5, 11.5); P.put('hive', 13.5, 12.5);
    P.put('well', 10, -10); P.put('tree1', -12, -12); P.put('tree2', 18, -2, { ry: 2 }); P.put('tree3', -20, -2); P.put('tree4', 4, -20);
    P.put('rock1', -6, 14, { s: 0.8 }); P.put('trellis', 16, 4, { ry: 1.4 }); P.put('trellis', 19, 6, { ry: 1.4 });
    P.scatter(['tree1', 'tree2', 'tree4', 'pine1'], 70, 36, 110, { ghost: true, s0: 1, s1: 1.8, avoid: (x, z) => z < -60 && Math.abs(x + 20) < 60 });
    P.scatter(['bush', 'bush2'], 16, 22, 32, { ghost: true });
    grass(P, 1600, 42);
    P.extra = { night: [['canopy', 0, -4, { y: 0 }], ['table', -6, -6], ['table', 6, -6], ['table', -6, 0], ['table', 6, 0], ['table', 0, -10]] };
    P.crowd = [[-4, -4], [6, 6], [-8, 0], [8, -14]];
  },
  grove(P) {
    P.bounds = { r: 24 }; P.spawn = [0, 19, Math.PI];
    land(P, { a: 'forest', b: 'dirt', hills: 50, flat: 40, path: true });
    edhar(P, { mx: 50, mz: -240, y: 10 });
    P.put('tower', -14, -14, { ry: 0.3, rz: 0.07, s: 0.9, tint: 0xc8b8a0 }); P.deco('house', -26, -22, { ry: 0.7, s: 0.8, tint: 0xb8a890 });
    P.scatter(['tree2', 'tree4', 'tree2'], 16, 7, 23, { gap: 4.5, s0: 0.9, s1: 1.3 });
    for (let i = 0; i < 4; i++) P.put('trellis', 10 + (i % 2) * 5, -12 + (i >> 1) * 4 + 20, { ry: 0.3 });
    P.put('firepit', 3, 2); P.fx.push({ t: 'fire', x: 3, y: 0.35, z: 2, s: 1.2 }); P.light(3, 1.5, 2, 0xff8030, 2.2, 18);
    P.put('lumber', 7, 5, { ry: 0.6 }); P.put('barrel', -9, -9); P.put('barrel', -8.2, -10);
    P.scatter(['tree1', 'tree2', 'tree4', 'pine1'], 90, 27, 100, { ghost: true, s0: 1.1, s1: 1.9 });
    P.scatter(['bush', 'rock3', 'bush2'], 20, 8, 30, { ghost: true });
    grass(P, 900, 36, ['tuft', 'drytuft', 'tuft']);
  },
  gate(P) {
    P.bounds = { w: 22, d: 18 }; P.spawn = [0, 14, Math.PI];
    land(P, { a: 'grass', b: 'cobble', hills: 40, flat: 60, path: true, river: -34 });
    P.deco('gate', 0, -24); P.deco('gatedoor', -3.9, -25.5, { ry: 1.45 }); P.deco('gatedoor', 3.9, -25.5, { ry: Math.PI - 1.45 });
    P.run('rampart', -80, -24, -11, -24, 8, { sy: 1.8 }); P.run('rampart', 11, -24, 80, -24, 8, { sy: 1.8 });
    P.deco('bridge', 0, -36, { ry: Math.PI / 2, y: 0.2, s: [1, 1, 1.4] });
    P.deco('tower', 18, -27, { s: 0.8 }); P.deco('waterwheel', 23, -31, { y: 1.5, s: 1.4, dyn: true, spin: 0.5 });
    P.deco('aqueduct', 38, -20, { ry: 0.2 }); P.deco('aqueduct', 61, -25, { ry: 0.2 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) { P.put('plinth', s * 6, 8 - i * 9); P.statues.push({ x: s * 6, y: 1.15, z: 8 - i * 9, ry: -s * Math.PI / 2, pose: ['idle', 'arms', 'talk'][i], t: 0.6, body: ['elder', 'matron', 'broad'][i] }); }
      P.put('banner', s * 9, -15, { tint: 0xa02020 }); P.fire('brazier', s * 4, -16);
      P.run('lowwall', s * 23, -16, s * 23, 18, 4);
    }
    P.scatter(['tree1', 'tree3'], 6, 13, 22, { avoid: (x, z) => Math.abs(x) < 12 || Math.abs(z) > 15 });
    P.scatter(['tree1', 'tree2', 'pine1'], 60, 45, 130, { ghost: true, s0: 1.2, s1: 2, avoid: (x, z) => Math.abs(z + 34) < 16 });
    edhar(P, { mx: 40, mz: 230, y: 10 });
    grass(P, 900, 40); P.tufts.avoid = 'path';
    P.crowd = [[-3, -8], [3, -4], [-10, 2], [11, 6], [2, 4]]; P.folk = 'mixed';
  },
  starhenge(P) {
    P.bounds = { r: 21 }; P.spawn = [0, 17, Math.PI]; P.high = true; P.surface = 'stone';
    land(P, { a: 'forest', b: 'grass', hills: 120, flat: 80, y: -130, size: 2400 });
    P.cyl('flag', 0, -1, 0, 24, 1, { n: 48, floor: true }); P.cyl('block', 0, -140, 0, 23, 139, { n: 24 });
    P.cyl('mosaic', 0, 0, 0, 12, 0.02, { n: 48 }); P.cyl('brass', 0, 0, 0, 12.25, 0.012, { n: 64 }); P.cyl('brass', 0, 0, 0, 18.2, 0.012, { n: 64 }); P.cyl('flag', 0, 0, 0, 18, 0.016, { n: 64 });
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; P.deco('megalith', Math.sin(a) * 22.8, Math.cos(a) * 22.8, { ry: a, s: [1.2, i % 5 === 0 ? 1.7 : 1 + (i % 3) * 0.15, 1.2] }); }
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; P.deco('balustrade', Math.sin(a) * 23.6, Math.cos(a) * 23.6, { ry: a, s: [1.04, 1, 1] }); }
    P.put('pinnacle', 0, -3, { s: 1.1 }); P.put('telescope', -11, -6, { ry: 0.5 }); P.put('dome', 12, -7, { ry: -0.6 }); P.put('dome', 13, 8, { ry: -2, s: 0.7 });
    P.put('eye', -9, 9); P.put('portcullis', -15, 3, { ry: Math.PI / 2 + 0.2 }); P.box('block', -17.5, 0, 3.5, 4, 4.6, 4.4, { ry: 0.2, solid: true });
    P.deco('crag', 260, -260, { y: -150, s: 2.2, far: true, tag: 'crag' }); P.landmark = [260, 150, -260];
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.78; P.deco('tower', Math.sin(a) * 60, Math.cos(a) * 60, { y: -130, s: [3, 4.5, 3], far: true }); }
    for (const a of [2.4, 3.9, 5.5, 0.8]) P.fire('brazier', Math.sin(a) * 19.5, Math.cos(a) * 19.5);
  },
  town(P) {
    P.bounds = { w: 22, d: 22 }; P.spawn = [0, 18, Math.PI];
    land(P, { a: 'dirt', b: 'forest', hills: 30, flat: 80 });
    P.box('asphalt', 0, -0.2, 0, 9, 0.23, 200); P.box('asphalt', 0, -0.2, -4, 200, 0.235, 8);
    for (let z = -60; z < 60; z += 6) if (Math.abs(z + 4) > 6) P.box('plain', 0, 0.03, z, 0.15, 0.01, 2.5, { tint: 0xd8c890 });
    for (const s of [-1, 1]) for (const [z, l] of [[-30, 44], [22, 44]]) P.box('concrete', s * 6, -0.2, z, 3, 0.3, l);
    P.put('shack', -14, 6, { ry: Math.PI / 2 }); P.put('shack', -14, 15, { ry: Math.PI / 2, tint: 0xc0d0e0 }); P.put('shack', -19, 10.5, { ry: Math.PI / 2, tint: 0xe0c0a0 });
    P.put('shack', 14, 14, { ry: -Math.PI / 2, tint: 0xd0e0c0 });
    P.put('casino', 16, -17, { ry: 0 }); P.deco('blockhouse', -16, -22); P.put('blockhouse', -16, -16, { s: [1, 0.7, 1] });
    P.deco('blockhouse', 34, 8, { ry: -Math.PI / 2, s: [1, 1.4, 1] }); P.deco('blockhouse', -36, -20, { s: [1, 1.8, 1] }); P.deco('casino', 36, -20, { ry: -1.57 }); P.deco('blockhouse', -34, 20, { ry: 1.57 });
    for (let i = 0; i < 8; i++) P.deco('shack', (i % 2 ? 1 : -1) * (14 + (i >> 1) * 3), 30 + (i >> 1) * 9, { ry: i % 2 ? -1.57 : 1.57 });
    for (let i = 0; i < 6; i++) P.deco('blockhouse', (i % 2 ? 1 : -1) * 16, -40 - (i >> 1) * 16, { s: [1, 0.8 + (i % 3) * 0.5, 1] });
    // the prophet with lantern and shovel
    P.cyl('concrete', 13, 0, 5, 2, 1.5, { n: 8, solid: true }); P.statues.push({ x: 13, y: 1.5, z: 5, ry: -1.57, pose: 'torch', t: 0.5, body: 'broad', scale: 4, bronze: true });
    P.put('mobe', -2.5, 8, { ry: 0.05 }); P.put('mobe', 9, -6, { ry: 1.57, tint: 0x6080c0 }); P.put('car', -9, 20, { ry: 1.2 }); P.put('drummon', 2.5, -17);
    for (const [x, z] of [[-6, 12], [6, 12], [-6, -10], [6, -10], [-6, 2], [6, 2]]) P.fire('lamp', x, z, { color: 0xffd0a0 });
    P.light(16, 5, -9, 0xff40a0, 2, 16);
    P.put('drum', 9, 18); P.put('drum', 9.7, 18.6); P.put('crates', -9, -10.5); P.deco('tyre', -10, 12, { rx: 1.57, y: 0.12 }); P.put('console', 7.5, -9.5, { ry: 0 });
    grass(P, 400, 30, ['drytuft', 'bloom']); P.tufts.avoid = 'road';
    P.scatter(['tree3', 'deadtree'], 20, 40, 90, { ghost: true, s1: 1.6 });
    edhar(P, { mx: -150, mz: 260, y: 10 }); P.folk = 'folk'; P.crowd = [[5, 8], [-5.5, -1], [8, 0]];
  },
  foundry(P) {
    const w = 14, d = 18, h = 11; P.indoor = true; P.bounds = { w: w - 0.3, d: d - 0.3 }; P.room = { w, d, h }; P.ceil = h + 3; P.spawn = [0, 15, Math.PI];
    P.box('concrete', 0, -0.5, 0, w * 2, 0.5, d * 2, { floor: true });
    for (const s of [-1, 1]) {
      P.box('brick', s * (w + 0.3), 0, 0, 0.6, h + 4, d * 2); P.box('brick', 0, 0, s * (d + 0.3), w * 2 + 1, h + 4, 0.6);
      for (let z = -15; z <= 15; z += 6) {
        P.put('ibeam', s * (w - 0.4), z, { s: [1, 1.1, 1] });
        P.items.push({ k: '#decal', name: 'window', lit: true, x: s * (w - 0.02), y: 7.5, z: z + 3, w: 3.5, h: 4, ry: -s * Math.PI / 2 });
        if (s < 0 && z < 15) P.fx.push({ t: 'shaft', x: -w, y: 8, z: z + 3, dx: 1, dz: 0.2, big: 1 });
      }
    }
    for (let z = -15; z <= 15; z += 6) { P.deco('girder', -7, z, { y: h, s: [0.88, 1, 1] }); P.deco('girder', 7, z, { y: h, s: [0.88, 1, 1] }); }
    P.box('rust', 0, h + 2, 0, w * 2, 0.3, d * 2, { roof: true, tint: 0x555555 });
    P.put('curtain', 5, -8); P.deco('machine', 5, -8); P.light(5, 3, -8, 0xff3010, 3, 16); P.light(5, 6.5, -8, 0x80a0ff, 1.5, 14);
    P.put('machine', -8, -10, { ry: 0.3 }); P.put('machine', -9, 2, { ry: Math.PI / 2 }); P.put('press', 10, 4, { ry: -1.57 }); P.put('press', 10, 7, { ry: -1.57 }); P.put('press', -4, -15);
    P.put('pipes', 0, -17.4); P.put('pipes', 13.4, 12, { ry: -Math.PI / 2 }); P.put('console', 0.5, -6, { ry: -0.5 });
    P.put('table', 4, 6); P.deco('part', 4, 6, { y: 0.81, s: 1.3 });
    for (const [x, z] of [[-12, 12], [-11.3, 12.5], [-12.2, 13.2], [12, -15], [11.2, -16]]) P.put('drum', x, z);
    P.put('crates', -6, 12); P.put('crates', 11, -1, { ry: 1.57 }); P.put('lumber', -1, -12);
    for (const [x, z] of [[-5, -4], [5, 4], [-5, 8], [6, 12], [0, -12]]) { P.cyl('glow', x, 8, z, 0.5, 0.1, { tint: 0xffe0b0, n: 12 }); P.cyl('metal', x, 8.1, z, 0.02, 4, { n: 4 }); P.light(x, 7.5, z, 0xffd8a8, 1.6, 18); }
    P.folk = 'folk';
  },
  desert(P) {
    P.bounds = { r: 26 }; P.spawn = [0, 20, Math.PI];
    land(P, { a: 'sand', b: 'dirt', hills: 25, flat: 45, ta: 0xf0c8a0, tb: 0xe0b090, mesa: true });
    P.deco('butte', -60, -230, { s: 1.3, far: true }); P.deco('butte', 260, -160, { s: 0.9, ry: 1, far: true }); P.deco('butte', -300, 60, { s: 0.8, far: true }); P.landmark = [-60, 60, -230];
    P.deco('monastery', 30, -30, { ry: -0.7, s: 1.3 });
    P.put('kiln', -12, -10); P.light(-12, 1, -8, 0xff7020, 1.5, 10); P.put('scrapscope', -4, -15, { ry: 0.4 });
    P.put('mobe', 12, 12, { ry: 0.6, tint: 0x90a080 }); P.put('fetch', 17, 4, { ry: -0.3 });
    P.fire('firepit', 4, -2); P.put('tent', 10, -12, { ry: 0.5 });
    P.cyl('flag', -14, -0.2, 4, 4, 0.26, { n: 10 });
    P.scatter(['rock1', 'rock2', 'rock3'], 12, 10, 25, { tint: 0xf0b890, gap: 4 });
    P.scatter(['deadtree'], 4, 12, 24, { gap: 4 });
    P.scatter(['cliff2'], 7, 60, 90, { ghost: true, s0: 1.2, s1: 2, tint: 0xf0b088, avoid: (x, z) => (x > 10 && z < -10) || (z < 0 && Math.abs(x) < 50) });
    P.scatter(['rock1', 'rock2'], 30, 28, 70, { ghost: true, s0: 1, s1: 3, tint: 0xf0b890 });
    grass(P, 500, 40, ['drytuft']);
  },
  wilds(P) {
    P.bounds = { r: 26 }; P.spawn = [0, 20, Math.PI];
    land(P, { a: 'forest', b: 'dirt', hills: 110, flat: 60, path: true, peaks: true });
    P.box('asphalt', 8, -0.2, 0, 6, 0.23, 120, { ry: 0.25, tint: 0x999999 });
    P.put('fetch', 9, 6, { ry: 0.25 + Math.PI }); P.put('mobe', 5.5, -10, { ry: 0.3, tint: 0x8090a0 });
    P.fire('firepit', -6, 2); P.put('tent', -12, -4, { ry: 1 }); P.put('tent', -11, 9, { ry: 2 }); P.put('lumber', -3, 6, { ry: 1 });
    P.deco('ruin', -40, -40, { ry: 0.5, s: 1.6 }); P.deco('ruin', 45, -50, { s: 2 }); P.deco('ruin', -55, 10, { ry: 2, s: 1.3 }); P.put('ruin', -14, -22, { s: 0.7, ry: 0.4 });
    const road = (x, z) => Math.abs((x - 8) * Math.cos(0.25) - z * Math.sin(0.25)) < 6;
    P.scatter(['pine1', 'pine2', 'pine1'], 16, 12, 26, { avoid: road, gap: 3.5 });
    P.scatter(['rock1', 'rock2', 'rock3'], 8, 8, 25, { avoid: road, gap: 4 });
    P.scatter(['pine1', 'pine2'], 150, 28, 120, { ghost: true, s0: 1, s1: 2, avoid: road });
    P.scatter(['cliff2'], 6, 80, 110, { ghost: true, s0: 1.5, s1: 2.5, avoid: road });
    grass(P, 900, 38, ['tuft', 'drytuft']); P.folk = 'travel';
  },
  ice(P) {
    P.bounds = { r: 26 }; P.spawn = [0, 20, Math.PI];
    land(P, { a: 'snow', b: 'snow', hills: 70, flat: 50, tb: 0xc8dcf0, peaks: true });
    P.deco('crawler', -20, -62, { ry: 1.2 }); P.landmark = [-20, 15, -62];
    for (let i = 0; i < 3; i++) P.deco('sledge', 8 + i * 13, -52 + i * 5, { ry: 1.2 + Math.PI, s: 1.5 });
    P.put('sledge', 14, -8, { ry: 0.4 }); P.put('sledge', -15, 6, { ry: -0.3 });
    P.put('tent', -8, -14, { tint: 0xe0a070, ry: 0.4 }); P.put('tent', 10, 12, { tint: 0xd89868, ry: 2.5 });
    P.fire('brazier', -4, -10); P.fire('brazier', 7, 8); P.put('crates', -12, -11); P.put('drum', 13, 8); P.put('drum', 13.6, 8.8);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + 0.3; P.deco('banner', Math.sin(a) * 28, Math.cos(a) * 28, { s: 0.6, ry: a, tint: 0xd06030 }); }
    P.scatter('icespire', 9, 12, 25, { gap: 5 });
    P.scatter('icespire', 22, 34, 110, { ghost: true, s0: 1.2, s1: 3.2 }); P.scatter('rock1', 14, 30, 80, { ghost: true, s0: 2, s1: 5, tint: 0x8899aa });
    P.extra = { dusk: [['bones', 0, -6, { ry: 0.3 }], ['lumber', 6, -1], ['lumber', -6, -2, { ry: 1 }]], ramp: true };
    P.folk = 'arctic';
  },
  harbor(P) {
    P.bounds = { w: 22, d: 14 }; P.spawn = [-16, 6, Math.PI * 0.6];
    land(P, { a: 'cobble', b: 'flag', hills: 80, flat: 60, shore: -15, size: 1200 });
    P.box('block', 0, -6, -15.5, 160, 6.02, 1.5); P.water = { y: -1.6, color: 0x1e3038 };
    for (const x of [-14, 4, 20]) { P.deco('pier_w', x, -22); P.deco('boat', x + 5, -26 - (x % 3), { ry: 0.1 * x, y: -1.6 }); }
    P.deco('boat', -30, -45, { ry: 1.2, y: -1.6, s: 1.6 }); P.deco('boat', 40, -60, { ry: -1, y: -1.6, s: 2.5 });
    for (let i = 0; i < 6; i++) P.deco(i === 2 ? 'kelx' : 'warehouse', -40 + i * 15, 23 + (i % 2) * 2, { ry: Math.PI, tint: [0xffffff, 0xc8b0a0, 0x6a5a50, 0xa0b0c0][i % 4] });
    P.deco('warehouse', -32, 0, { ry: Math.PI / 2 }); P.deco('warehouse', 32, 2, { ry: -Math.PI / 2 });
    for (const x of [-18, -6, 6, 18]) P.fire('lamp', x, -13.5);
    for (const [x, z] of [[-10, -10], [-9, -10.6], [10, 10], [11, 10.4], [0, 11]]) P.put('barrel', x, z);
    P.put('crates', -4, -11); P.put('crates', 14, -9, { ry: 0.5 }); P.put('crates', -12, 10); P.put('crate', 2, -2, { s: 1.6 }); P.put('crate', 2.3, -1, { s: 1.6, ry: 0.3 });
    P.put('drummon', 15, 4, { ry: 1.4 }); P.put('lumber', -8, 4, { ry: 0.2 });
    for (let x = -20; x <= 20; x += 5) P.cyl('metal', x, 0, -14.6, 0.2, 0.6, { n: 8, tint: 0x333333 });
    P.folk = 'folk'; P.crowd = [[-2, 6], [8, -4], [-10, -3]];
  },
  orithena(P) {
    P.bounds = { r: 25 }; P.spawn = [0, 20, Math.PI];
    land(P, { a: 'sand', b: 'dirt', hills: 0, flat: 30, ta: 0xd8c8b0, tb: 0x8a8078, crater: 34, volcano: [60, -330] });
    P.deco('decagon', 0, 0); P.deco('analemma', 0, 0, { y: 0.06, ry: 0.6 });
    for (let i = 0; i < 10; i++) {
      const a = (i + 0.5) / 10 * TAU, x = Math.sin(a) * 13, z = Math.cos(a) * 13;
      if (i === 9 || i === 0) continue;
      if (i % 3 === 1) P.put('gbroken', x, z, { ry: a }); else P.put('gcolumn', x, z, { s: i % 4 === 0 ? [1, 0.6, 1] : 1 });
      if (i === 3 || i === 5) { const b = a + TAU / 20; if (i === 5) P.deco('gcolumn', Math.sin(b) * 13, Math.cos(b) * 13); }
    }
    P.box('marble', Math.sin(5.25 / 10 * TAU) * 12.9, 7.7, Math.cos(5.25 / 10 * TAU) * 12.9, 5.6, 1, 1.4, { ry: 5.25 / 10 * TAU });
    for (let k = 0; k < 4; k++) P.cyl('ashlar', 0, -0.5, 0, 40, 2.5 + k * 2.4, { n: 48, ring: 27 + k * 2.2, tint: 0xc8b8a8 });
    P.put('scaffold', -18, -8, { ry: 1.1 }); P.put('scaffold', 17, 10, { ry: -1 }); P.put('tent', 19, -8, { ry: -1.2 }); P.put('crates', -17, 10);
    for (const a of [0.9, 2.2, 4.1, 5.4]) P.fire('brazier', Math.sin(a) * 16, Math.cos(a) * 16);
    P.scatter('palm', 26, 40, 70, { ghost: true, s0: 1, s1: 1.6, y: 9 });
    P.scatter(['rock1', 'moonrock'], 6, 18, 23, { gap: 5 });
    P.extra = { eruption: [['capsule', 0, 0]] };
    P.landmark = [60, 150, -330];
  },
  tredegarh(P) {
    P.bounds = { r: 26 }; P.spawn = [0, 20, Math.PI];
    land(P, { a: 'grass', b: 'flag', hills: 50, flat: 50, path: true, plaza: 9 });
    P.deco('precipice', 0, -330, { s: 1.2, far: true, y: -5 }); P.landmark = [0, 130, -330];
    P.deco('house', -45, -30, { ry: 0.9, s: 1.4 }); P.deco('house', 48, -25, { ry: -1, s: 1.4 }); P.deco('tower', -30, -60, { s: 1.6 }); P.deco('tower', 34, -64, { s: 1.8 }); P.deco('dome', 60, 10, { s: 2.5 });
    P.put('fountain', 0, 0, { s: 1.2 });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; P.put('banner', Math.sin(a) * 11, Math.cos(a) * 11, { ry: a, tint: [0xd04040, 0x4070d0, 0x40a060, 0xd0a030, 0x9050c0][i % 5] }); }
    for (const [x, z] of [[-15, 6], [15, 8], [-13, -12], [14, -11]]) { P.put('table', x, z, { ry: x }); P.put('bench', x, z + 1.3, { ry: x }); }
    P.put('tent', 20, -2, { ry: -1.57, tint: 0xd0d0e0 }); P.put('chalkboard', -19, -3, { ry: 1.57 });
    P.scatter(['tree2', 'tree4', 'tree1'], 80, 30, 110, { ghost: true, s0: 1.2, s1: 2, avoid: (x, z) => z < -20 && Math.abs(x) < 30 });
    P.scatter(['tree4', 'tree1'], 5, 19, 24, { gap: 5 });
    grass(P, 1200, 40); P.tufts.avoid = 'plaza';
    P.crowd = [[-6, 5], [6, 4], [-5, -6], [7, -5], [10, 12], [-10, 12]]; P.folk = 'convox';
  },
  elkhazg(P) {
    const H = 16; P.bounds = { w: H - 1.8, d: H - 1.8 }; P.spawn = [0, 11, Math.PI];
    land(P, { a: 'sand', b: 'dirt', hills: 30, flat: 70, ta: 0xd8c0a0 }); P.surface = 'stone';
    P.box('flag', 0, -0.3, 0, 2 * H + 4, 0.33, 2 * H + 4, { tint: 0xe8d0b0 });
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), T = (x, z) => [x * c + z * s, -x * s + z * c];
      P.run('iwan', ...T(-H, -H), ...T(H, -H), 8);
      const [x, z] = T(H + 2, H + 2); P.deco('tower', x, z, { s: [0.8, 1.2, 0.8], tint: 0xf0d8b0, swap: { slate: 'tiles' } });
    }
    P.deco('onion', 0, -34, { s: 1.5 }); P.deco('onion', 36, 10, { s: 1 });
    P.deco('decagon', 0, -2, { s: 0.6, y: 0.03 });
    P.box('water', 0, 0, 8.5, 8, 0.3, 2.4); P.box('marble', 0, 0, 8.5, 8.6, 0.25, 3, { solid: true });
    for (const [x, z] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) { P.put('palm', x, z, { ry: x + z, s: 0.8 }); P.cyl('ashlar', x, 0, z, 1.2, 0.5, { n: 8 }); }
    for (let i = 0; i < 3; i++) P.put('monyafeek', -11 + i * 0, -4 + i * 3.2, { s: 0.9 });
    P.put('console', 11, -3, { ry: -1.57 }); P.put('console', 11, 1, { ry: -1.57 }); P.put('crates', 10, 5);
    for (const [x, z] of [[-6, -11], [6, -11]]) P.fire('brazier', x, z);
    P.cam = { w: H - 2, d: H - 2 };
  },
  orbit(P) {
    P.bounds = { r: 22 }; P.spawn = [0, 16, Math.PI]; P.space = true; P.surface = 'none';
    for (const [x, z] of [[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]]) P.deco('trussdeck', x, z, { y: -1.2 });
    P.put('reactor', 0, 0, { y: -1.2, s: 1.3 }); P.cols.push({ x: 0, z: 0, r: 2 });
    P.deco('solar', -14, 0, { y: -3 }); P.deco('solar', 14, 0, { y: -3 }); P.deco('dish', 8, 2, { y: -1.2 }); P.deco('dish', -7, -2, { y: -1.2, ry: 2 });
    P.deco('balloon', 10, -40, { y: 22, s: 2.2 }); P.deco('mirror', -50, -30, { y: 25, rx: 0.9, ry: 0.5, s: 1.2 });
    P.cyl('metal', 0, -200, -10, 0.05, 199, { n: 4 });
    for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 8 + (i % 5) * 5; P.deco('pod', Math.cos(a) * d, Math.sin(a) * d, { y: i < 6 ? 0.2 : 4 + i, ry: a, rx: a * 0.7, dyn: true, spin: 0.2, ghost: true }); if (i < 6) P.cols.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, r: 1 }); }
    for (let i = 0; i < 10; i++) P.deco('balloon', Math.cos(i * 1.7) * (80 + i * 12), Math.sin(i * 1.7) * (80 + i * 12), { y: -20 + (i * 37) % 60, s: 0.4 + (i % 3) * 0.3 });
    P.deco('hedron', -500, -1400, { y: 350, s: 1.6, far: true, rz: 0.4 }); P.landmark = [-500, 350, -1400];
    P.folk = 'space';
  },
  hedron(P) {
    rotunda(P, { r: 16, n: 12, h: 10, kind: 'wall', floor: 'panel', dome: false }); P.items = P.items.filter(i => i.k === '#cyl'); P.cols = []; P.items[0].tint = 0x707880;
    P.spawn = [0, 12, Math.PI]; P.ceil = 16; P.surface = 'metal';
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; P.deco('bulkhead', Math.sin(a) * 16.5, Math.cos(a) * 16.5, { ry: a + Math.PI, s: [1.1, 1.3, 1] }); }
    P.cyl('metal', 0, 12, 0, 18, 0.5, { n: 32, roof: true, tint: 0x404448 }); P.cyl('glow', 0, 11.9, 0, 4, 0.1, { n: 32, tint: 0x304860 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.5; P.cyl('metal', Math.sin(a) * 10, 0, Math.cos(a) * 10, 0.7, 12, { n: 6, solid: true, tint: 0x808890 }); P.cyl('glow', Math.sin(a) * 10, 3, Math.cos(a) * 10, 0.74, 0.15, { n: 6, tint: 0x3070c0 }); }
    P.deco('valve', 0, -15.6, { s: 1.3 }); P.put('console', -12, -6, { ry: 1.1 }); P.put('console', 12, -6, { ry: -1.1 }); P.put('console', 13, 5, { ry: -1.9 });
    P.cyl('marble', 0, 0, -2, 3, 0.3, { n: 6 }); P.put('table', 0, -2, { y: 0.3, s: 0.7, foot: [1.6, 0.7] }); P.deco('bowl', 0, -2, { y: 0.87 });
    P.light(0, 8, 0, 0x90b8ff, 2.2, 26); P.light(-10, 4, 6, 0xffa060, 1.2, 14); P.light(10, 4, -8, 0x60c0ff, 1.2, 14);
    P.extra = { space: 'hull' };
    P.folk = 'space';
  },
  hull(P) {
    // exterior of the Daban Urnud: a rubble face
    P.bounds = { r: 24 }; P.spawn = [0, 18, Math.PI]; P.space = true; P.surface = 'none';
    land(P, { a: 'rubble', b: 'gravel', hills: 6, flat: 30, size: 500, y: -1.5, ta: 0x9a9a9a, sa: 0.25 });
    for (const s of [-1, 1]) { P.items.push({ k: '#cyl', mat: 'metal', x: s * 90, y: 0, z: 60, r: 4, h: 200, rx: -Math.PI / 2, ry: s * 0.52, n: 12, tint: 0x999999 }); }
    P.items.push({ k: '#ball', mat: 'brass', x: 0, y: 2, z: -95, r: 14 });
    P.deco('orbstack', 60, -160, { y: 110, s: 1.2, rz: 0.3, far: true, dyn: true, spinY: 0.05 }); P.landmark = [60, 110, -160];
    P.put('dome', -12, -12, { s: 1.2, y: -1.5 }); P.cols.push({ x: -12, z: -12, r: 4.4 });
    P.scatter('moonrock', 12, 6, 23, { y: -1.6, s0: 1.5, s1: 3, gap: 4 });
    for (const it of P.items) if (it.k === 'moonrock') P.cols.push({ x: it.x, z: it.z, r: 0.8 * it.s });
    P.scatter('moonrock', 50, 28, 90, { ghost: true, y: -2, s0: 2, s1: 6 });
    P.folk = 'space';
  },
  orb(P) {
    P.bounds = { r: 20 }; P.spawn = [0, 15, Math.PI]; P.shell = true;
    P.cyl('marble', 0, -2, 0, 21, 2, { n: 64, floor: true }); P.cyl('grass', 0, 0, 0, 15, 0.03, { n: 48 }); P.cyl('mosaic', 0, 0, 0, 6, 0.05, { n: 40 });
    P.water = { y: -0.8, color: 0x1a4a5a, size: 900 };
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; P.deco('pavilion', Math.sin(a) * 12, Math.cos(a) * 12, { ry: a, s: 0.8 }); }
    P.put('fountain', 0, 0, { s: 0.8 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; if (i % 2 === 0 && i !== 0) P.put(i === 4 ? 'tree4' : 'tree1', Math.sin(a) * 16.5, Math.cos(a) * 16.5, { ry: a }); }
    for (let i = 0; i < 4; i++) P.put('coffin', -4.5 + i * 3, -8.5 - (i % 3 ? 0.8 : 0) * 0 - 9 + 0.5, { ry: 0, ghost: false });
    for (let i = 0; i < 18; i++) { const a = i * 2.4 + 0.3, d = 40 + (i * 17) % 90; P.deco('houseboat', Math.cos(a) * d, Math.sin(a) * d, { y: -0.8, ry: a, s: 1.2 }); }
    P.deco('barge', 0, -32, { y: -0.8, ry: 1.57, s: 1.3 });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU; P.fire('lamp', Math.sin(a) * 20.3, Math.cos(a) * 20.3, { ghost: true, i: 0.6 }); }
    grass(P, 500, 14.5); P.tufts.avoid = 'orb'; P.folk = 'convox';
  },
  crater(P) {
    P.bounds = { r: 24 }; P.spawn = [0, 18, Math.PI];
    land(P, { a: 'dirt', b: 'grass', hills: 10, flat: 28, island: 30, rim: 260 });
    P.water = { y: -2.5, color: 0x3a4a40, size: 700 };
    P.put('cornerstone', 0, -3); P.cyl('rubble', 0, -0.2, -3, 4, 0.24, { n: 12 });
    P.put('protoClock', -10, -12, { ry: 0.5 }); P.put('oven', 12, -8, { ry: -0.8 }); P.light(11, 1.2, -7, 0xff8030, 1.2, 8);
    P.put('tent', -15, 2, { ry: 1.4 }); P.put('tent', 15, 6, { ry: -1.8, tint: 0xc0d0b0 }); P.put('tent', 4, -18, { tint: 0xd0b0a0 });
    for (let i = 0; i < 3; i++) P.put('trellis', -14 + i * 0.5, 10 + i * 2.6 - 1, { ry: 0.9, s: 0.8 });
    P.put('table', 9, 2, { ry: 0.4 }); P.put('table', 11, -1, { ry: 0.4 }); P.put('lumber', -5, 10); P.put('lumber', 6, 13, { ry: 1 }); P.put('scaffold', -4, -16);
    P.fire('firepit', 6, 7);
    P.deco('gantry', 20, 22, { ry: 0.7, y: -1 }); P.deco('boat', -45, 30, { y: -2.5, s: 0.5, ry: 1 });
    P.scatter(['rock3', 'rock2'], 6, 16, 23, { gap: 5 });
    grass(P, 700, 26, ['bloom', 'tuft', 'drytuft']);
    P.crowd = [[-4, 2], [4, 0], [-3, -8], [4, -8], [0, 5]]; P.folk = 'mixed';
  },
  // The live arena: the Periklyne of Ethras.
  periklyne(P) {
    P.bounds = { r: 24 }; P.spawn = [0, 18, Math.PI];
    land(P, { a: 'grass', b: 'dirt', hills: 70, flat: 60 }); P.surface = 'stone';
    P.cyl('marble', 0, -0.6, 0, 27, 0.6, { n: 64, floor: true }); P.cyl('mosaic', 0, 0, 0, 7, 0.02, { n: 48 }); P.cyl('brass', 0, 0, 0, 7.3, 0.012, { n: 64 });
    P.cyl('brass', 0, 0, 0, 16.2, 0.01, { n: 64 }); P.cyl('flag', 0, 0, 0, 16, 0.014, { n: 64, tint: 0xd0c8c0 });
    for (let i = 0; i < 24; i++) {
      const a = (i + 0.5) / 24 * TAU; P.deco('gcolumn', Math.sin(a) * 26, Math.cos(a) * 26, { s: 1.15 });
      const b = (i + 1) / 24 * TAU; P.box('marble', Math.sin(b) * 25.8, 8.85, Math.cos(b) * 25.8, 7.2, 1.1, 1.6, { ry: b });
    }
    for (let k = 0; k < 4; k++) P.cyl('ashlar', 0, -0.6, 0, 29 + k * 2.5, 1.2 + k * 1.1, { n: 48, ring: 27 + k * 2.5 - 0.5 });
    P.put('orrery', 0, 0, { s: 2.2, y: 0.6 }); P.cyl('marble', 0, 0, 0, 2.6, 0.6, { n: 24, solid: true });
    ARENA.forEach(([x, z], i) => { P.cyl(i % 2 ? 'basalt' : 'marble', x, 0, z, 1.6, 0.06, { n: 6 }); });
    PILLARS.forEach(([x, z], i) => {
      P.put('obelisk', x, z, { ry: i }); P.light(x, 5, z, x > 0 ? 0xff5040 : 0x50a0ff, 1.2, 12);
    });
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, red = Math.sin(a) > 0; P.deco('banner', Math.sin(a) * 25, Math.cos(a) * 25, { ry: a + Math.PI, s: 1.5, tint: red ? 0xc02838 : 0x2868d0 }); }
    edhar(P, { mx: -120, mz: -300, y: 0, s: 1.3 });
    P.scatter(['tree1', 'tree2', 'pine1'], 60, 45, 120, { ghost: true, s0: 1.3, s1: 2.2 });
  },
};

export const ENVS = Object.keys(B);

const cache = new Map();
export function layout(env, mood = 'day') {
  let id = env; if (env === 'hedron' && mood === 'space') id = 'hull';
  const variant = (id === 'meadow' && mood === 'night') || (id === 'ice' && mood === 'dusk') || (id === 'orithena' && mood === 'eruption') ? mood : '';
  const key = id + ':' + variant;
  if (cache.has(key)) return cache.get(key);
  const P = new Plan(id); (B[id] || B.meadow)(P);
  if (variant) {
    const ex = P.extra[variant];
    for (const [k, x, z, o] of ex) {
      // clear whatever stood here
      P.items = P.items.filter(i => i.ghost || i.k[0] === '#' || Math.hypot(i.x - x, i.z - z) > (k === 'canopy' ? 13 : k === 'bones' ? 8 : 3) || ex.some(e => e[0] === i.k));
    }
    P.cols = []; const old = P.items; P.items = [];
    for (const i of old) i.k[0] === '#' ? (P.items.push(i), i.solid && P.cols.push(i.k === '#cyl' ? { x: i.x, z: i.z, r: i.r } : { x: i.x, z: i.z, hw: i.w / 2, hd: i.d / 2, ry: i.ry })) : P.put(i.k, i.x, i.z, i);
    for (const [k, x, z, o] of ex) {
      if (k === 'canopy') { P.deco(k, x, z, { ...o, tint: 0x6a5030 }); P.light(x, 6, z, 0xffc070, 3, 30); for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.cols.push({ x: x + sx * 11.9, z: z + sz * 8.5, r: 0.3 }); }
      else { P.put(k, x, z, o); if (k === 'table') { P.deco('candle', x, z, { y: 0.81 }); P.deco('bowl', x + 0.8, z, { y: 0.81, s: 0.7 }); P.put('bench', x, z + 1); } }
    }
    if (P.extra.ramp) P.deco('ramp', 0, -34, { s: 1.5 });
  }
  delete P.extra; delete P.r;
  const L = Object.assign({}, P); L.key = key;
  L.nav = navGrid(L);
  const s = L.nav.snap(L.spawn[0], L.spawn[1]); L.spawn = [s.x, s.z, L.spawn[2]];
  L.spots = spots(L);
  cache.set(key, L); return L;
}

// Well spread, reachable standing points.
function spots(L) {
  const r = rng(hash(L.key) + 7), cand = [];
  const b = L.bounds, W = b.r || b.w, D = b.r || b.d;
  for (let i = 0; i < 1500 && cand.length < 400; i++) {
    const x = r.range(-W, W), z = r.range(-D, D);
    if (!L.nav.ok(x, z) || L.cols.some(c => hit(c, x, z, 1.1))) continue;
    if (b.r ? Math.hypot(x, z) > b.r - 1.5 : Math.abs(x) > b.w - 1.2 || Math.abs(z) > b.d - 1.2) continue;
    cand.push({ x, z });
  }
  const out = [], dmin = cand.map(c => Math.hypot(c.x - L.spawn[0], c.z - L.spawn[1]) * 1.3);
  while (out.length < 28 && cand.length) {
    let bi = 0; for (let i = 1; i < cand.length; i++) if (dmin[i] > dmin[bi]) bi = i;
    const p = cand[bi]; out.push(p);
    cand.forEach((c, i) => { dmin[i] = Math.min(dmin[i], Math.hypot(c.x - p.x, c.z - p.z)); });
  }
  return out;
}
