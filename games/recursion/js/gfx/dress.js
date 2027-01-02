// The last pass over every set: contact shadows under whatever stands on the floor, decals of
// wear and weather, small clutter, and the light each lamp throws back off the floor.
import * as THREE from './three.js';
import { SURFACES as MATS } from './seam/materials.js';
import { lamp, col } from './geo.js';
import { rng, hashStr } from '../../core/util.js';
import { blocked } from '../../core/nav.js';

const D = { box: 0, round: 1, stain: 2, oil: 3, crack: 4, crack2: 5, leak: 6, soot: 7, foot: 8, scuff: 9, manhole: 10, leaves: 11, grate: 12, moss: 13, grit: 14, vent: 15 };
const cell = i => { const x = (i % 4) / 4, y = Math.floor(i / 4) / 4; return [x + 0.002, y + 0.002, x + 0.248, y + 0.248]; };

// Typical albedo of the untinted scans, for bounced light.
const TINT = { wood: '#5a3a24', panels: '#4a3020', planks: '#6a5a48', floorw: '#8a6444', parquet: '#8a6444', oak: '#b08a60', walnut: '#5a3a28', brick: '#7a4a3a', mbrick: '#5a5040', stone: '#b0a898', rstone: '#7a746a',
  marble: '#c0bcb4', tiles: '#c8c8c8', terrazzo: '#a09a90', paving: '#8a8884', desert: '#a08060', snow: '#d8e0e8', leaves: '#7a5028', forest: '#4a3c2c', grime: '#6a6660', meadow: '#5a6a3a' };
const albedo = (key, c = [1, 1, 1]) => { const t = TINT[key] ? col(TINT[key]) : MATS[key]?.n ? [0.8, 0.8, 0.8] : [0.4, 0.4, 0.4]; return t.map((v, i) => Math.min(0.8, v * c[i])); };

const HARD = /asphalt|paving|cfloor|concrete|grime|rubble|stone|rstone/;
const SOFT = /grass|leaves|forest|meadow|desert|sand|gravel|snow|burnt|rock/;
const CLEAN = /marble|parquet|terrazzo|walnut|oak/;
// age of each place, 0 pristine to 1 derelict
const AGE = { lobby: 0.15, poe: 0.15, hotel: 0.2, suite: 0.2, home: 0.35, flat: 0.4, office: 0.45, bar: 0.55, diner: 0.45, precinct: 0.6, lab: 0.3, loft: 0.6, care: 0.25, train: 0.4, tunnel: 1, hall: 0.6, floor: 0.45, stealth: 0.6, cell: 1, station: 0.6, rig: 1, ash: 1, cafe: 0.3, car: 0.1 };

// Upward faces near the play area, bucketed so the floor under any point can be found.
function floors(g, F) {
  const C = 2, grid = new Map(), [x0, z0, x1, z1] = F;
  for (const b of g.bufs.values()) {
    if (!MATS[b.key] || b.key === 'glow' || b.key === 'glass' || b.key === 'win') continue;
    const P = b.p;
    for (let t = 0; t < b.i.length; t += 3) {
      const a = b.i[t] * 3, c = b.i[t + 1] * 3, d = b.i[t + 2] * 3;
      if (b.n[a + 1] < 0.8) continue;
      const ax = P[a], az = P[a + 2], bx = P[c], bz = P[c + 2], cx = P[d], cz = P[d + 2];
      const lx = Math.max(x0, Math.min(ax, bx, cx)), hx = Math.min(x1, Math.max(ax, bx, cx)), lz = Math.max(z0, Math.min(az, bz, cz)), hz = Math.min(z1, Math.max(az, bz, cz));
      if (lx > hx || lz > hz) continue;
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-6) continue;
      const T = { ax, az, bx, bz, cx, cz, ay: P[a + 1], by: P[c + 1], cy: P[d + 1], det, key: b.key, c: [b.c[a] / b.gain, b.c[a + 1] / b.gain, b.c[a + 2] / b.gain] };
      for (let i = Math.floor(lx / C); i <= Math.floor(hx / C); i++) for (let j = Math.floor(lz / C); j <= Math.floor(hz / C); j++) { const k = i * 8192 + j; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(T); }
    }
  }
  // highest floor at or below `top`
  return (x, z, top = 1e9) => {
    let best = null;
    for (const T of grid.get(Math.floor(x / C) * 8192 + Math.floor(z / C)) || []) {
      const u = ((T.bz - T.cz) * (x - T.cx) + (T.cx - T.bx) * (z - T.cz)) / T.det, v = ((T.cz - T.az) * (x - T.cx) + (T.ax - T.cx) * (z - T.cz)) / T.det, w = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
      const y = u * T.ay + v * T.by + w * T.cy;
      if (y <= top && (!best || y > best.y)) best = { y, key: T.key, c: T.c };
    }
    return best;
  };
}

export function dress(k) {
  const g = k.g, L = k.L, out = !!k.look.out, course = k.id.startsWith('course-') || k.id.startsWith('mind-');
  const A = L.areas.reduce((m, a) => [Math.min(m[0], a[0]), Math.min(m[1], a[1]), Math.max(m[2], a[2]), Math.max(m[3], a[3])], [1e9, 1e9, -1e9, -1e9]);
  const age = k.look.age ?? AGE[k.id] ?? (out ? 0.7 : 0.4); k.look = { ...k.look, age };
  if (course || k.id === 'void' || k.id === 'sea' || k.id === 'car') return [];
  const pad = out ? 14 : 1, F = [A[0] - pad, A[1] - pad, A[2] + pad, A[3] + pad];
  const under = floors(g, F), r = rng(hashStr(k.id + k.v) + 99);
  const mid = under((A[0] + A[2]) / 2, (A[1] + A[3]) / 2, 1.5) || under(A[0] + 1, A[1] + 1, 1.5);
  if (mid && !k.look.ground) { const c = albedo(mid.key, mid.c); k.look.ground = '#' + new THREE.Color(c[0], c[1], c[2]).getHexString(); }

  // one bounce per lamp, off the floor beneath it
  const bounce = [];
  for (const l of k.lamps) {
    if (l.i < 1.5 || l.y > 12) continue;
    const f = under(l.x, l.z, l.y); if (!f || f.key === 'water' || l.y - f.y > 10) continue;
    const c = albedo(f.key, f.c), m = Math.max(...c, 0.05), h = Math.max(0.5, l.y - f.y);
    bounce.push(lamp(l.x, f.y - 0.4, l.z, l.c.map((v, i) => v * (0.4 + 0.6 * c[i] / m)), l.i * (0.12 + m * 0.5) / (1 + h * 0.15), l.r * 1.25, { f: (l.f ?? 0.35) * 0.5, box: l.box }));
  }
  if (!k.d || k.bare) return bounce;
  const dens = k.d > 1 ? 1 : 0.5;

  const put = (i, a, o = {}) => g.set('decal', o.c || '#ffffff', { r: o.r ?? 0.85, m: i < 2 ? 1 : 0, w: a });
  const flat = (i, x, y, z, w, d, ry, a, o) => { put(i, a, o); g.push(x, y + 0.006, z, ry); g.quad([-w / 2, 0, d / 2], [w, 0, 0], [0, 0, -d], { uv: cell(i) }); g.pop(); };
  const upright = (i, x, y, z, w, h, ry, a, o) => { put(i, a, o); g.panel(x + Math.sin(ry) * 0.006, y, z + Math.cos(ry) * 0.006, w, h, ry, cell(i)); };
  // a patch of floor level enough to take a decal
  const level = (x, z, s, top = 1.5) => { const f = under(x, z, top); if (!f || f.key === 'water') return null; for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const q = under(x + i * s * 0.4, z + j * s * 0.4, f.y + 0.3); if (!q || Math.abs(q.y - f.y) > 0.03) return null; } return f; };
  const inF = (x, z) => x > F[0] && x < F[2] && z > F[1] && z < F[3];

  // contact shadows
  let n = 0;
  const shade = (x, y, z, w, d, ry, h, round) => {
    if (n > 400 * dens || !inF(x, z) || w > 12 || d > 12 || Math.max(w, d) < 0.15 || h < 0.08) return;
    const f = under(x, z, y + 0.08); if (!f || f.key === 'water' || y - f.y > 0.25) return;
    const s = Math.min(0.5, 0.12 + Math.min(h, 2) * 0.18); n++;
    flat(round ? D.round : D.box, x, f.y + 0.012, z, (w + s) * (round ? 1.5 : 1.45), (d + s) * (round ? 1.5 : 1.45), ry, out && !k.night ? 0.5 : 0.6);
  };
  for (const p of g.props) shade(p.x, p.y, p.z, p.w, p.d, p.ry, p.h, p.round);
  for (const s of g.solids) if (!s.sheet) { const b = s.box; if (b.min.y < 0.5) shade((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2, b.max.x - b.min.x, b.max.z - b.min.z, 0, b.max.y - b.min.y, false); }

  const marks = Object.values(L.marks || {});
  const clear = (x, z, d = 1) => !marks.some(m => Math.hypot(m[0] - x, m[1] - z) < d) && !k.seats.some(s => Math.hypot(s.x - x, s.z - z) < 0.8);
  const taken = (x, y, z, s) => g.solids.some(o => !o.sheet && x > o.box.min.x - s && x < o.box.max.x + s && z > o.box.min.z - s && z < o.box.max.z + s && y > o.box.min.y - s && y < o.box.max.y + s) ||
    g.props.some(p => Math.hypot(p.x - x, p.z - z) < Math.max(p.w, p.d) / 2 + s && y < p.y + p.h + s) || g.hangs.some(h => Math.hypot(h[0] - x, h[1] - y, h[2] - z) < h[3] + s);

  // wear on the floor
  const area = (F[2] - F[0]) * (F[3] - F[1]), count = Math.round(Math.min(out ? 90 : 26, area * (out ? 0.05 : 0.16)) * dens * (0.4 + age));
  for (let i = 0; i < count; i++) {
    const x = r.range(F[0], F[2]), z = r.range(F[1], F[3]), s = r.range(0.7, out ? 2.6 : 1.6), f = level(x, z, s); if (!f) continue;
    const ry = r() * 6.28, K = f.key;
    if (/asphalt/.test(K)) { const q = r(); if (q < 0.08 && out) flat(D.manhole, x, f.y, z, 0.9, 0.9, ry, 1, { r: 0.5 }); else if (q < 0.5) flat(r() < 0.5 ? D.crack : D.crack2, x, f.y, z, s * 1.3, s * 1.3, ry, 0.8); else flat(D.oil, x, f.y, z, s, s, ry, 0.6, { r: 0.3 }); }
    else if (HARD.test(K)) { const q = r(); flat(q < 0.35 ? D.crack : q < 0.5 ? D.crack2 : q < 0.75 ? D.stain : q < 0.88 || !out ? D.grit : D.moss, x, f.y, z, s, s, ry, 0.35 + age * 0.5); }
    else if (/grass|leaves|forest|meadow/.test(K)) flat(k.v === 'autumn' || k.id === 'suburb' || k.id === 'park' || r() < 0.3 ? D.leaves : D.stain, x, f.y + 0.01, z, s, s, ry, 0.85);
    else if (SOFT.test(K)) flat(r() < 0.5 ? D.grit : D.stain, x, f.y + 0.01, z, s, s, ry, 0.5);
    else if (/carpet/.test(K)) flat(D.stain, x, f.y, z, s, s, ry, 0.25 * age + 0.1);
    else if (/metal|grate|rust/.test(K)) flat(r() < 0.5 ? D.oil : D.scuff, x, f.y, z, s, s, ry, 0.6, { r: 0.4 });
    else flat(r() < 0.6 ? D.scuff : D.stain, x, f.y, z, s, s, ry, (CLEAN.test(K) ? 0.15 : 0.3) + age * 0.3);
  }

  // walls of rooms
  for (const e of k.walls || []) {
    const nx = Math.sin(e.ry), nz = Math.cos(e.ry), tx = Math.cos(e.ry), tz = -Math.sin(e.ry), H = k.h || 3;
    const at = (u, o = 0) => [e.x + tx * u + nx * o, e.z + tz * u + nz * o];
    for (let u = -e.len / 2 + 1; u < e.len / 2 - 0.8; u += r.range(1.6, 3.4) / dens) {
      const [x, z] = at(u), q = r();
      if (q < 0.45 * (0.5 + age) && !taken(x, 0.4, z, 0.3)) upright(D.foot, x, 0.42, z, r.range(1.4, 2.4), 0.8, e.ry, 0.25 + age * 0.6);
      else if (q < 0.7 && age > 0.4 && !taken(x, H - 0.8, z, 0.5)) upright(age > 0.8 ? D.soot : D.leak, x, H - 0.85, z, r.range(0.8, 1.6), 1.6, e.ry, age * 0.7);
      else if (q < 0.8 && age > 0.3 && !taken(x, 1.6, z, 0.6)) upright(D.crack2, x, r.range(1.2, 2), z, 1.1, 1.1, e.ry, 0.3 + age * 0.5);
      else if (q < 0.9 && !taken(x, 0.7, z, 0.4)) upright(D.scuff, x, r.range(0.4, 1), z, 0.9, 0.6, e.ry, 0.4);
      else if (H > 2.6 && !taken(x, H - 0.45, z, 0.5)) { g.push(x, H - 0.45, z, e.ry); g.plain('#8a8c8e', 0.5, 0.5).box(-0.3, -0.16, 0, 0.3, 0.16, 0.025, 'z'); g.pop(); upright(D.vent, x + nx * 0.026, H - 0.45, z + nz * 0.026, 0.6, 0.3, e.ry, 1, { r: 0.5 }); }
    }
    // clutter gathered against the skirting, inside the margin nobody walks through
    const m = (k.pad ?? 0.3);
    if (m >= 0.2) for (let u = -e.len / 2 + 0.4; u < e.len / 2 - 0.4; u += r.range(2.5, 6) / dens / (0.5 + age)) {
      const [x, z] = at(u, 0.14); if (!clear(x, z, 1.1) || taken(x, 0.2, z, 0.25)) continue;
      clutter(g, r, x, 0, z, e.ry, k.id, age);
    }
  }
  // street fronts
  for (const f of k.fronts || []) {
    if (!inF(f.x, f.z) && Math.abs(f.z) > 70) continue;
    const nx = Math.sin(f.ry), nz = Math.cos(f.ry), tx = Math.cos(f.ry), tz = -Math.sin(f.ry);
    for (let i = 0; i < 3 * dens + 0.5; i++) {
      const u = r.range(-f.w / 2 + 1, f.w / 2 - 1), x = f.x + tx * u, z = f.z + tz * u;
      upright(r() < 0.5 ? D.leak : D.soot, x, r.range(5, Math.max(6, f.h - 2)), z, r.range(1.2, 2.5), r.range(2.5, 4), f.ry, 0.55);
      const o = r.range(0.5, 3), fl = level(x + nx * o, z + nz * o, 1); if (fl) flat(r.pick([D.grit, D.stain, D.crack, D.grit]), x + nx * o, fl.y, z + nz * o, 1.4, 1.4, r() * 6, 0.7);
    }
    const u = (r() < 0.5 ? -1 : 1) * (f.w / 2 - 0.25), x = f.x + tx * u + nx * 0.2, z = f.z + tz * u + nz * 0.2, fl = under(x, z, 1);
    if (fl && r() < 0.6 * dens + 0.2 && clear(x, z, 1.5)) clutter(g, r, x, fl.y, z, f.ry, 'street', 0.8);
    const gx = f.x + nx * 3.9, gz = f.z + nz * 3.9, gf = level(gx, gz, 0.8); if (gf && gf.key === 'asphalt' && r() < 0.4) flat(D.grate, gx, gf.y, gz, 0.9, 0.6, f.ry, 1, { r: 0.5 });
  }

  // stones, twigs and tufts scattered over open ground
  if (out && mid && SOFT.test(mid.key)) {
    const N = Math.round(160 * dens);
    for (let i = 0; i < N; i++) {
      const x = r.range(F[0], F[2]), z = r.range(F[1], F[3]), f = under(x, z, 30); if (!f || !SOFT.test(f.key) || !clear(x, z, 1.2) || blocked(L, x, z, 0.3)) continue;
      const s = r.range(0.04, 0.16) * (r() < 0.1 ? 2.2 : 1), walk = x > A[0] && x < A[2] && z > A[1] && z < A[3], S = walk ? Math.min(s, 0.12) : s;
      const c = albedo(f.key, f.c).map(v => v * r.range(0.6, 1.3));
      if (/grass|leaves|forest/.test(f.key) && r() < 0.4) { g.set('bark', '#a09080'); g.push(x, f.y + 0.02, z, r() * 6.28); g.rod([-0.3, 0, 0], [0.3, 0.01, 0.05], 0.018, 4); g.rod([0, 0, 0.02], [0.15, 0.02, 0.15], 0.01, 4); g.pop(); }
      else { g.set(/snow/.test(f.key) ? 'snow' : 'rock', /snow/.test(f.key) ? '#e0e8f0' : c, { size: 1.5 }); g.push(x, f.y - S * 0.25, z, r() * 6.28, [1.3, 0.7, 1]); g.sphere(0, 0, 0, S, 6); g.pop(); }
    }
  }
  // odds and ends on bare tabletops
  for (const t of k.tops || []) {
    if (!inF(t.x, t.z) || r() > 0.75) continue;
    const cnt = 1 + Math.floor(r() * 2.5 * dens);
    for (let i = 0; i < cnt; i++) {
      const a = r.range(-0.38, 0.38) * t.w, b = r.range(-0.3, 0.3) * t.d, x = t.x + Math.cos(t.ry) * a + Math.sin(t.ry) * b, z = t.z - Math.sin(t.ry) * a + Math.cos(t.ry) * b;
      if (g.props.some(p => Math.abs(p.y - t.y) < 0.1 && Math.hypot(p.x - x, p.z - z) < Math.max(p.w, p.d) / 2 + 0.12) || g.hangs.some(h => Math.abs(h[1] - t.y) < 0.1 && Math.hypot(h[0] - x, h[2] - z) < h[3] + 0.1) || g.solids.some(o => !o.sheet && Math.abs(o.box.min.y - t.y) < 0.05 && x > o.box.min.x - 0.1 && x < o.box.max.x + 0.1 && z > o.box.min.z - 0.1 && z < o.box.max.z + 0.1)) continue;
      tabletop(k, g, r, x, t.y, z);
    }
  }
  return bounce;
}

const BOOKS = ['#6a2a24', '#2a3e5a', '#3a4a32', '#8a7040', '#4a4a50', '#b0a890'];
function books(g, r, n) { let y = 0; for (let i = 0; i < n; i++) { const h = r.range(0.025, 0.05), w = r.range(0.15, 0.22), d = r.range(0.2, 0.27); g.push(r.range(-0.015, 0.015), y, 0, r.range(-0.25, 0.25)); g.plain(r.pick(BOOKS), 0.6).box(-w / 2, 0, -d / 2, w / 2, h, d / 2, ''); g.plain('#d8d0bc', 0.9).box(-w / 2 + 0.006, 0.004, -d / 2 + 0.006, w / 2 + 0.002, h - 0.004, d / 2 - 0.006, 'x'); g.pop(); y += h; } }
function cup(g, r) { const c = r.pick(['#e8e4dc', '#3a5a7a', '#8a3a2a', '#2a2a2a']); g.plain(c, 0.25).cyl(0, 0, 0, 0.038, 0.1, 10, 0.042, false); g.plain('#1a0e08', 0.1).disc(0, 0.085, 0, 0.04, 10); g.plain(c, 0.25).tube([[0.04, 0.08, 0], [0.07, 0.07, 0], [0.07, 0.035, 0], [0.04, 0.025, 0]], 0.007, 4); }
function bottle(g, r) { const c = r.pick(['#1e3a22', '#4a2a10', '#8a9aa0']); g.plain(c, 0.12).lathe(0, 0, 0, [[0.035, 0], [0.037, 0.16], [0.014, 0.22], [0.013, 0.28], [0.001, 0.285]], 8); }
function carton(g, r, s) { g.plain(r.pick(['#9a7a54', '#8a6c48', '#a88a64']), 0.9).box(-s, 0, -s * 0.7, s, s * 1.3, s * 0.7, 'y'); g.plain('#c8b088', 0.4).box(-0.025, s * 1.3, -s * 0.7, 0.025, s * 1.3 + 0.002, s * 0.7, 'y'); }

function tabletop(k, g, r, x, y, z) {
  g.push(x, y, z, r() * 6.28); const q = r(), work = /lab|office|precinct|floor|station/.test(k.id);
  if (q < 0.3) cup(g, r);
  else if (q < 0.55) books(g, r, r.int(1, 3));
  else if (q < 0.75) { for (let i = 0; i < 3; i++) { g.push(r.range(-0.05, 0.05), 0.003 + i * 0.002, r.range(-0.05, 0.05), r.range(-0.4, 0.4)); g.plain('#e4e0d6', 0.9).floor(-0.105, -0.14, 0.105, 0.14, 0, { seg: 9 }); g.pop(); } g.plain('#1a2a6a', 0.3).rod([-0.05, 0.014, 0], [0.08, 0.014, 0.04], 0.005, 4); }
  else if (work) { g.plain('#2a2c30', 0.5, 0.3).box(-0.1, 0, -0.07, 0.1, 0.06, 0.07, 'y'); g.glow('#40ff80', 3).box(0.05, 0.03, 0.07, 0.06, 0.04, 0.072, 'z'); }
  else if (/bar|diner/.test(k.id)) bottle(g, r);
  else { g.plain('#b0a898', 0.5).cyl(0, 0, 0, 0.05, 0.09, 10, 0.065); g.plain('#3a5a2a', 0.8).sphere(0, 0.14, 0, 0.07, 6, 1.1); }
  g.pop();
}
function clutter(g, r, x, y, z, ry, id, age) {
  g.push(x, y, z, ry + r.range(-0.3, 0.3));
  const q = r();
  if (id === 'street') { if (q < 0.4) carton(g, r, 0.2); else if (q < 0.7) { g.plain('#15161a', 0.35).sphere(0, 0.22, 0.05, 0.28, 8, 0.85); g.sphere(0.4, 0.18, 0, 0.22, 8, 0.85); } else { g.plain('#d8d4cc', 0.6).cyl(0, 0, 0, 0.035, 0.12, 8, 0.045); g.plain('#c8c4b8', 0.9).sphere(0.2, 0.04, 0.1, 0.05, 6); } }
  else if (/tunnel|cell|station|floor|stealth|loft/.test(id) || age > 0.7) {
    if (q < 0.35) { g.plain(r.pick(['#5a6068', '#7a3a2a', '#3a5a6a']), 0.5, 0.5).cyl(0, 0, 0, 0.12, 0.3, 10); g.plain('#333', 0.5, 0.6).cyl(0, 0.3, 0, 0.125, 0.015, 10); }
    else if (q < 0.7) { g.plain('#1a1a1a', 0.6); for (let i = 0; i < 3; i++) g.lathe(0, 0.02 + i * 0.03, 0.05, [[0.16, 0], [0.18, 0.015], [0.16, 0.03], [0.14, 0.015], [0.16, 0]], 10); }
    else { g.set('planks', '#a09080').box(-0.4, 0, -0.08, 0.4, 0.04, 0.08, 'y'); g.box(-0.3, 0.04, -0.06, 0.35, 0.08, 0.07, 'y'); }
  } else if (/bar|diner/.test(id)) { if (q < 0.5) { g.plain('#2a4a6a', 0.6).box(-0.2, 0, -0.12, 0.2, 0.26, 0.12, 'y'); for (let i = 0; i < 4; i++) { g.push(-0.14 + i * 0.09, 0.12, 0); bottle(g, r); g.pop(); } } else carton(g, r, 0.16); }
  else if (q < 0.35) { g.push(0, 0, 0, 1.57); books(g, r, r.int(3, 6)); g.pop(); }
  else if (q < 0.6) carton(g, r, 0.15);
  else if (q < 0.8) { g.plain(r.pick(['#3a3a3e', '#6a4a30', '#2a3444']), 0.6).box(-0.2, 0, -0.07, 0.2, 0.3, 0.07, 'y', { bevel: 0.03 }); g.plain('#1a1a1a', 0.5).tube([[-0.06, 0.3, 0], [-0.04, 0.35, 0], [0.04, 0.35, 0], [0.06, 0.3, 0]], 0.01, 4); }
  else { g.plain('#c8c4bc', 0.5).cyl(0, 0, 0, 0.1, 0.24, 10, 0.13); g.plain('#34502a', 0.8); for (let i = 0; i < 5; i++) g.sphere(r.range(-0.08, 0.08), 0.32 + r() * 0.2, r.range(-0.06, 0.06), 0.09, 6, 1.3); }
  g.pop();
}
