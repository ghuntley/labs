// Battlefields: layout, objectives and collision. Shared by browser and hub.
import { HULLS } from './hulls.js';
import { COAST } from './coast.js';

export { HULLS, COAST };

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Capital ships are placed with a yaw only. yaw 0 faces -z.
const cap = (kind, x, y, z, yaw, side, o = {}) => ({ kind, x, y, z, yaw, side, c: Math.cos(yaw), s: Math.sin(yaw), ...o });

// Phase kinds:
//  clear: destroy `n` fighters
//  defend: destroy `n` bombers before they wreck the allied cruiser
//  strike: destroy every listed subsystem group
//  hunt: destroy the ace flight
export const SECTORS = [
  {
    id: 'coast', name: 'Greywater Sound', sub: 'Break the blockade over the burning coast',
    air: true, radius: 3200, floor: 0, ceil: 1700, center: [200, 600, 700],
    spawn: [300, 700, 2300, 0.12],
    caps: [
      cap('cruiser', 1500, 480, 1300, 0.6, 0),
      cap('frigate', -300, 760, -900, 2.6, 1, { key: 'f1' }),
      cap('frigate', 900, 900, -1500, 3.4, 1, { key: 'f2' }),
    ],
    phases: [
      { kind: 'clear', n: 12, text: 'Clear the fighter screen', mix: { fighter: 5, interceptor: 1 }, cap: 6 },
      { kind: 'defend', n: 8, text: 'Stop the bombers reaching the cruiser', mix: { fighter: 3, interceptor: 1 }, cap: 4 },
      { kind: 'strike', text: 'Destroy both frigates', targets: [['f1', 'all'], ['f2', 'all']], mix: { fighter: 3, interceptor: 2 }, cap: 4 },
    ],
  },
  {
    id: 'drift', name: 'The Shattered Halo', sub: 'Ambush in the rings of a gas giant',
    air: false, radius: 3000, floor: -1400, ceil: 1400, center: [0, 0, 0],
    spawn: [0, 60, 1900, 0],
    caps: [
      cap('cruiser', -700, -150, 1700, -0.4, 0),
      cap('frigate', 500, 150, -1100, 2.8, 1, { key: 'f1' }),
      cap('frigate', -800, -100, -1500, 3.6, 1, { key: 'f2' }),
    ],
    rocks: 46,
    phases: [
      { kind: 'clear', n: 14, text: 'Break the ambush', mix: { fighter: 3, interceptor: 3 }, cap: 7 },
      { kind: 'strike', text: 'Cripple the picket frigates', targets: [['f1', 'all'], ['f2', 'all']], mix: { fighter: 2, interceptor: 2 }, cap: 4 },
      { kind: 'hunt', n: 4, text: 'Defeat the ace flight', mix: { interceptor: 3, fighter: 1 }, cap: 4 },
    ],
  },
  {
    id: 'orbit', name: 'High Orbit', sub: 'Bring down the Star Destroyer',
    air: false, radius: 3400, floor: -1500, ceil: 1500, center: [0, 0, 0],
    spawn: [500, 350, 2300, 0.2],
    caps: [
      cap('destroyer', 0, -100, -900, Math.PI + 0.35, 1, { key: 'd1' }),
      cap('cruiser', 1500, -250, 1900, 0.5, 0),
    ],
    phases: [
      { kind: 'clear', n: 14, text: 'Punch through the escort screen', mix: { fighter: 4, interceptor: 2 }, cap: 7 },
      { kind: 'strike', text: 'Destroy the shield generators', targets: [['d1', 'dome']], mix: { fighter: 3, interceptor: 2 }, cap: 5 },
      { kind: 'strike', text: 'Destroy the bridge', targets: [['d1', 'bridge']], mix: { fighter: 2, interceptor: 2 }, cap: 5, ace: 1 },
    ],
  },
];

// ---------------------------------------------------------------- transforms
export function toWorld(c, p, out = [0, 0, 0]) {
  const x = p[0], y = p[1], z = p[2];
  out[0] = c.x + x * c.c + z * c.s; out[1] = c.y + y; out[2] = c.z - x * c.s + z * c.c;
  return out;
}
export function toLocal(c, x, y, z, out = [0, 0, 0]) {
  const dx = x - c.x, dz = z - c.z;
  out[0] = dx * c.c - dz * c.s; out[1] = y - c.y; out[2] = dx * c.s + dz * c.c;
  return out;
}

// ---------------------------------------------------------------- terrain
let coastH = null;
function decode(b64) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lut = new Uint8Array(128); for (let i = 0; i < 64; i++) lut[A.charCodeAt(i)] = i;
  const n = Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  const out = new Uint8Array(n); let o = 0;
  for (let i = 0; i < b64.length; i += 4) {
    const v = (lut[b64.charCodeAt(i)] << 18) | (lut[b64.charCodeAt(i + 1)] << 12) | (lut[b64.charCodeAt(i + 2)] << 6) | lut[b64.charCodeAt(i + 3)];
    if (o < n) out[o++] = v >> 16; if (o < n) out[o++] = (v >> 8) & 255; if (o < n) out[o++] = v & 255;
  }
  return out;
}
export function groundAt(x, z) {
  if (!coastH) coastH = decode(COAST.h);
  const n = COAST.n, fx = (x / COAST.size + 0.5) * n - 0.5, fz = (z / COAST.size + 0.5) * n - 0.5;
  if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return 0;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * n + i;
  const a = coastH[k] + (coastH[k + 1] - coastH[k]) * u, b = coastH[k + n] + (coastH[k + n + 1] - coastH[k + n]) * u;
  return (a + (b - a) * v) * COAST.step;
}

// ---------------------------------------------------------------- asteroids
const rockCache = {};
export function rocksOf(si) {
  if (rockCache[si]) return rockCache[si];
  const S = SECTORS[si], list = [];
  if (S.rocks) {
    const r = rng(4242 + si);
    let guard = 0;
    while (list.length < S.rocks && guard++ < 2000) {
      const a = r() * 6.283, d = 300 + Math.sqrt(r()) * 2900;
      const big = list.length < 8;
      const rad = big ? 160 + r() * 160 : 25 + r() ** 2 * 110;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, y = (r() - 0.5) * 900 - x * 0.12;
      if (S.caps.some(c => Math.hypot(c.x - x, c.y - y, c.z - z) < HULLS[c.kind].r + rad + 250)) continue;
      if (Math.hypot(S.spawn[0] - x, S.spawn[2] - z) < rad + 500) continue;
      if (Math.abs(x) < rad + 150 && z > 600) continue; // keep the approach clear
      if (list.some(o => Math.hypot(o.x - x, o.y - y, o.z - z) < o.r + rad + 120)) continue;
      list.push({ x, y, z, r: rad, v: Math.floor(r() * 4), seed: r() * 100 });
    }
  }
  return (rockCache[si] = list);
}

// ---------------------------------------------------------------- collision
const L = [0, 0, 0];
// Signed clearance above/below a hull at a point; returns null when outside.
// Otherwise fills out with the push direction (world) and depth.
export function hullHit(c, x, y, z, pad, out) {
  const H = HULLS[c.kind];
  const dx = x - c.x, dy = y - c.y, dz = z - c.z, R = H.r + pad;
  if (dx * dx + dy * dy + dz * dz > R * R) return false;
  toLocal(c, x, y, z, L);
  const g = H.col, i = Math.floor((L[0] - g.x0) / g.c), j = Math.floor((L[2] - g.z0) / g.c);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return false;
  const k = j * g.nx + i, t = g.t[k], b = g.b[k];
  if (t === 0 && b === 0) return false;
  if (L[1] > t + pad || L[1] < b - pad) return false;
  if (out) {
    const up = t + pad - L[1], dn = L[1] - (b - pad);
    out.nx = 0; out.nz = 0;
    if (up < dn) { out.ny = 1; out.depth = up; } else { out.ny = -1; out.depth = dn; }
    out.cap = c;
  }
  return true;
}

// Height of the hull top in local space, or null.
export function hullSpan(c, x, z, out) {
  const g = HULLS[c.kind].col; toLocal(c, x, 0, z, L);
  const i = Math.floor((L[0] - g.x0) / g.c), j = Math.floor((L[2] - g.z0) / g.c);
  if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return false;
  const k = j * g.nx + i;
  if (g.t[k] === 0 && g.b[k] === 0) return false;
  out.t = g.t[k] + c.y; out.b = g.b[k] + c.y; return true;
}

// `dead` is a bitmask of destroyed capital ships.
export function collide(si, dead, x, y, z, pad, out) {
  const S = SECTORS[si];
  if (S.air) {
    const g = groundAt(x, z);
    if (y < g + pad) { if (out) { out.nx = 0; out.ny = 1; out.nz = 0; out.depth = g + pad - y; out.cap = null; out.water = g < 4; } return true; }
  }
  if (out) out.water = false;
  for (let i = 0; i < S.caps.length; i++) if (!(dead & (1 << i)) && hullHit(S.caps[i], x, y, z, pad, out)) return true;
  const rocks = rocksOf(si);
  for (let i = 0; i < rocks.length; i++) {
    const o = rocks[i], dx = x - o.x, dy = y - o.y, dz = z - o.z, R = o.r * 0.85 + pad, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < R * R) {
      if (out) { const d = Math.sqrt(d2) || 1; out.nx = dx / d; out.ny = dy / d; out.nz = dz / d; out.depth = R - d; out.cap = null; }
      return true;
    }
  }
  return false;
}

// Subsystems of a sector in a stable order.
const subCache = {};
export function subsOf(si) {
  if (subCache[si]) return subCache[si];
  const S = SECTORS[si], list = [];
  S.caps.forEach((c, ci) => {
    if (c.side !== 1) return;
    let turrets = 0;
    for (const h of HULLS[c.kind].hp) {
      // keep the destroyer's battery to a readable handful
      let extra = false;
      if (h.k === 'turret') {
        const k = turrets++;
        if (c.kind === 'destroyer') { if (k >= 12 || (k >> 1) % 2 !== k % 2) continue; }
        else { if (k === 4) continue; extra = k === 1 || k === 2; }
      }
      const off = h.k === 'turret' ? h.r * 0.5 : 0;
      const p = toWorld(c, [h.p[0] + h.n[0] * off, h.p[1] + h.n[1] * off, h.p[2] + h.n[2] * off]);
      let phase = -1;
      if (!extra) S.phases.forEach((ph, i) => { if (ph.targets?.some(([k, g]) => k === c.key && (g === 'all' || g === h.k))) phase = i; });
      list.push({ i: list.length, cap: ci, kind: h.k, x: p[0], y: p[1], z: p[2], r: h.r, n: h.n, lp: h.p, phase, heavy: c.kind === 'destroyer' });
    }
  });
  return (subCache[si] = list);
}
