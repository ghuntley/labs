// Builds the valley's scenery from the shared map.
import { Mesh, mix, mul, hex, STRIDE } from './mesh.js';
import { getMap, terrain, ground, heightField, HS, HX0, HZ0, HW, HD, ROADS, roadDist, riverDist, FIELDS, POINTS, BASES, BRIDGES, deckAt, MAT, WATER, BX, BZ } from '../../core/map.js';
import { TEAMS } from '../../core/data.js';
import { rng, noise2, hash2, smooth, clamp } from '../../core/util.js';

export const PAL = {
  grass: ['#557f35', '#62893a', '#7a9443', '#466f31'], dry: '#9a9455', dirt: '#9a7c58', dirt2: '#80654a', sand: '#b8a67e', mud: '#6e6248',
  rock: '#8d8a84', rock2: '#a39d92', snow: '#f4f6fa',
  stone: '#b3ab9c', stone2: '#9d968a', stoneD: '#7d776e', wood: '#8a5a36', woodD: '#5c3b24', woodL: '#b07c4c',
  plaster: ['#efe2c4', '#e8d2b0', '#f1e6d2', '#dcc7a6'], thatch: '#b8924a', thatch2: '#9c763a',
  tile: ['#b5482f', '#a8452e', '#c0603a', '#8f4a3a'], slate: '#56607a',
};
export const MAT_COL = ['#8a5a36', '#e6d6b8', '#a8a092', '#c99c48', '#d8cfc0', '#d9b44a', '#b04a30', '#8d8a84', '#5a6278'];

export function groundColor(x, z, h, slope, rd0 = roadDist(x, z)) {
  const n = noise2(x / 18, z / 18, 21), n2 = noise2(x / 4, z / 4, 22), n3 = noise2(x / 1.3, z / 1.3, 23);
  let c = mix(PAL.grass[0], PAL.grass[2], n * 0.9);
  c = mix(c, PAL.grass[3], smooth(0.5, 0.8, noise2(x / 40, z / 40, 4)) * 0.7);
  c = mix(c, PAL.grass[1], smooth(0.55, 0.75, n2) * 0.5);
  // the eastern reach is warmer and drier
  c = mix(c, '#8f8a45', smooth(20, 160, x) * 0.35);
  c = mix(c, PAL.dry, smooth(7, 12, h) * 0.5);
  for (const f of FIELDS) if (x > f[0] && x < f[2] && z > f[1] && z < f[3]) {
    const row = ((x - f[0]) / 2 | 0) % 2;
    c = f[4] === 0 ? (row ? '#c9a548' : '#b8923a') : (row ? '#6e5034' : '#5f7f36');
    c = mul(c, 0.92 + n3 * 0.16);
  }
  const rd = rd0 + (n2 - 0.5) * 1.6 + (n3 - 0.5) * 0.5;
  if (rd < 3.6) {
    let d = mix(PAL.dirt, PAL.dirt2, n2 * 0.7 + n3 * 0.3);
    if (Math.abs(rd0 - 1.3) < 0.3) d = mul(d, 0.86); // wheel ruts
    c = mix(c, d, 1 - smooth(2.6, 3.6, rd));
  }
  for (let i = 0; i < 5; i++) {
    const p = POINTS[i], dx = x - p.x, dz = z - p.z;
    if (Math.abs(dx) > 32 || Math.abs(dz) > 32) continue;
    const sq = (i === 2 ? Math.max(Math.abs(dx), Math.abs(dz)) : Math.hypot(dx, dz)) + (n2 - 0.5) * 4;
    const R = YARD[i];
    if (sq < R + 2) {
      let pc;
      if (i === 1 || i === 2 || i === 3) { const row = Math.floor(z / 1.2), q = hash2(Math.floor((x + row * 0.6) / 1.2), row); pc = mix(i === 1 ? '#a39279' : '#a39b8d', i === 1 ? '#857660' : '#857e72', q); if (i !== 2 && n > 0.55) pc = mix(pc, PAL.dirt2, 0.5); }
      else pc = i === 4 ? mix('#9a9184', '#7d746b', n2 * 0.6 + n3 * 0.4) : mix(PAL.dirt, '#a88f5c', n2);
      c = mix(c, pc, 1 - smooth(R - 1.5, R + 2, sq));
    }
  }
  for (const b of BASES) { const d = Math.hypot(x - b.x, z - b.z) + (n2 - 0.5) * 6; if (d < 28) c = mix(c, mix(PAL.dirt, PAL.dirt2, n2), (1 - smooth(18, 28, d)) * 0.85); }
  if (h < 1.4) c = mix(c, mul(PAL.sand, 0.93 + n3 * 0.12), 1 - smooth(0.7, 1.2, h + (n2 - 0.5) * 0.5));
  if (h < 0.2) c = mix(mul(PAL.sand, 0.8), PAL.mud, smooth(0.2, -0.9, h));
  if (slope > 0.6 && h > 1.5) c = mix(c, PAL.rock, smooth(0.6, 1.0, slope));
  if (h > 26) c = mix(c, mix(PAL.rock, PAL.rock2, n), smooth(26, 44, h + n * 10));
  return c;
}
const YARD = [12, 17, 21, 14, 24];

// Distance to the nearest road over the heightfield area, stamped per segment.
let RDF = null; const RW = HW * HS, RH = HD * HS;
export function roadField() {
  if (RDF) return RDF;
  RDF = new Float32Array(RW * RH).fill(99);
  for (const r of ROADS) for (let k = 1; k < r.length; k++) {
    const [ax, az] = r[k - 1], [bx, bz] = r[k], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx) - 8 - HX0)), i1 = Math.min(RW - 1, Math.ceil(Math.max(ax, bx) + 8 - HX0));
    const j0 = Math.max(0, Math.floor(Math.min(az, bz) - 8 - HZ0)), j1 = Math.min(RH - 1, Math.ceil(Math.max(az, bz) + 8 - HZ0));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = HX0 + i + 0.5, z = HZ0 + j + 0.5, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (d < RDF[j * RW + i]) RDF[j * RW + i] = d;
    }
  }
  return RDF;
}
function roadAt(x, z) {
  const u = clamp(x - HX0 - 0.5, 0, RW - 1.001), v = clamp(z - HZ0 - 0.5, 0, RH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * RW + i, f = RDF;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + RW] * (1 - a) + f[k + RW + 1] * a) * b;
}

// The painted ground covers the battlefield; beyond it vertex colours take over.
export const GROUND = { x0: -200, z0: -150, w: 400, h: 300 };
export function paintGround(ppm) {
  roadField();
  const W = Math.round(GROUND.w * ppm), H = Math.round(GROUND.h * ppm), px = new Uint8Array(W * H * 4);
  const map = getMap();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = GROUND.x0 + (i + 0.5) / ppm, z = GROUND.z0 + (j + 0.5) / ppm, h = terrain(x, z);
    const slope = Math.abs(x) > 165 || Math.abs(z) > 118 ? Math.hypot(terrain(x + 1, z) - h, terrain(x, z + 1) - h) : 0;
    const c = groundColor(x, z, h, slope, roadAt(x, z)), o = (j * W + i) * 4;
    px[o] = c[0] * 255; px[o + 1] = c[1] * 255; px[o + 2] = c[2] * 255; px[o + 3] = 255;
  }
  // soft contact shade under buildings and trees
  const shade = (cx, cz, rx, rz, k) => {
    const i0 = Math.max(0, ((cx - rx * 1.6 - GROUND.x0) * ppm) | 0), i1 = Math.min(W - 1, ((cx + rx * 1.6 - GROUND.x0) * ppm) | 0);
    const j0 = Math.max(0, ((cz - rz * 1.6 - GROUND.z0) * ppm) | 0), j1 = Math.min(H - 1, ((cz + rz * 1.6 - GROUND.z0) * ppm) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = Math.max(0, Math.abs(GROUND.x0 + i / ppm - cx) - rx * 0.8), dz = Math.max(0, Math.abs(GROUND.z0 + j / ppm - cz) - rz * 0.8);
      const f = 1 - k * (1 - smooth(0, Math.min(rx, rz) * 0.6 + 0.8, Math.hypot(dx, dz))), o = (j * W + i) * 4;
      px[o] *= f; px[o + 1] *= f; px[o + 2] *= f;
    }
  };
  for (const g of map.groups) if (g.n && ['house', 'tower', 'mill', 'hall', 'tent', 'abbey'].includes(g.kind)) {
    if (g.kind === 'hall') { for (let i = g.first; i < g.first + g.n; i++) { const p = map.pieces[i]; shade(p.cx, p.cz, (p.x1 - p.x0) / 2, (p.z1 - p.z0) / 2, 0.3); } }
    else shade((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2, (g.x1 - g.x0) / 2, (g.z1 - g.z0) / 2, 0.28);
  }
  for (const t of map.trees) shade(t.x, t.z, 1.6 * t.s, 1.6 * t.s, 0.22);
  for (const r of map.rocks) shade(r.x, r.z, r.s, r.s, 0.25);
  return { W, H, px };
}

export function buildTerrain(R, detail) {
  const f = heightField(), W = HW + 1;
  const g = paintGround([1, 1.5, 2.5, 3][detail]);
  R.setGround(g.W, g.H, g.px, [GROUND.x0, GROUND.z0, 1 / GROUND.w, 1 / GROUND.h]);
  const step = detail === 0 ? 2 : 1, CH = 32;
  const outer = new Mesh(60000); outer.jit = 0.08;
  for (let cj = 0; cj < HD; cj += CH) for (let ci = 0; ci < HW; ci += CH) {
    const m = new Mesh(CH * CH * 6 / (step * step)); m.jit = 0.05; m.seed = ci * 31 + cj + 7; m.c = [0.96, 0.96, 0.96];
    for (let j = cj; j < Math.min(HD, cj + CH); j += step) for (let i = ci; i < Math.min(HW, ci + CH); i += step) {
      const x0 = HX0 + i * HS, z0 = HZ0 + j * HS, s = HS * step;
      const inside = x0 >= GROUND.x0 && x0 + s <= GROUND.x0 + GROUND.w && z0 >= GROUND.z0 && z0 + s <= GROUND.z0 + GROUND.h;
      let st = step, tgt = m;
      if (!inside) { if ((i - ci) % 4 || (j - cj) % 4) { if (!nearInner(x0, z0)) continue; } else if (!nearInner(x0, z0)) st = 4; tgt = outer; }
      const ss = HS * st, a = f[j * W + i], b = f[j * W + i + st], c = f[(j + st) * W + i], d = f[(j + st) * W + i + st];
      if (!inside) tgt.col(groundColor(x0 + ss / 2, z0 + ss / 2, (a + d) / 2, (Math.max(a, b, c, d) - Math.min(a, b, c, d)) / ss, 99));
      if (Math.abs(a - d) < Math.abs(b - c)) { tgt.tri(x0, a, z0, x0 + ss, d, z0 + ss, x0 + ss, b, z0); tgt.tri(x0, a, z0, x0, c, z0 + ss, x0 + ss, d, z0 + ss); }
      else { tgt.tri(x0, a, z0, x0, c, z0 + ss, x0 + ss, b, z0); tgt.tri(x0 + ss, b, z0, x0, c, z0 + ss, x0 + ss, d, z0 + ss); }
    }
    // soften facets on gentle ground, keep them on steep rock
    const A = m.a;
    for (let v = 0; v < m.n; v++) {
      const o = v * STRIDE, x = A[o], z = A[o + 2];
      let nx = terrain(x - 2, z) - terrain(x + 2, z), ny = 4, nz = terrain(x, z - 2) - terrain(x, z + 2); const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const k = A[o + 1] < 3.5 && Math.abs(x) < 70 ? 1 : ny > 0.8 ? 0.75 : 0.3; A[o + 3] += (nx - A[o + 3]) * k; A[o + 4] += (ny - A[o + 4]) * k; A[o + 5] += (nz - A[o + 5]) * k;
    }
    if (m.n) R.addStatic(m.data(), { cast: false, always: true, terrain: true });
  }
  // far ranges
  const m = outer;
  const far = (x, z) => {
    const e = Math.max(Math.abs(x) - 256, Math.abs(z) - 208, 0);
    const edge = terrain(clamp(x, -255.9, 255.9), clamp(z, -207.9, 207.9));
    const r1 = 1 - Math.abs(noise2(x / 260 + 9, z / 260, 77) * 2 - 1), r2 = noise2(x / 120, z / 120, 5), r3 = noise2(x / 400, z / 400, 8);
    const peaks = (r1 * r1 * 120 + r2 * 35 + r3 * 60) * smooth(80, 480, e);
    return Math.max(edge, 10) * (1 - smooth(0, 200, e)) + 10 * smooth(0, 200, e) + Math.min(e, 300) * 0.08 + peaks + (e <= 0 ? -2 : 0);
  };
  const S = 32;
  for (let z = -848; z < 848; z += S) for (let x = -896; x < 896; x += S) {
    if (x >= -256 && x + S <= 256 && z >= -208 && z + S <= 208) continue;
    if (Math.hypot(x + 16, z + 16) > 900) continue;
    const q = (i, j) => { const inside = Math.abs(i) <= 256 && Math.abs(j) <= 208; return [i, inside ? terrain(clamp(i, -255.9, 255.9), clamp(j, -207.9, 207.9)) - 1 : far(i, j), j]; };
    const A = q(x, z), Bq = q(x + S, z), C = q(x, z + S), D = q(x + S, z + S);
    const colr = h => { const n = noise2(x / 70, z / 70, 3); return h + n * 30 > 128 ? '#e8edf5' : h + n * 30 > 62 ? mix('#6f7480', '#85807c', n) : mix('#41683a', '#557a3c', n); };
    m.col(colr((A[1] + Bq[1] + C[1]) / 3)); m.tri(...A, ...C, ...Bq);
    m.col(colr((Bq[1] + C[1] + D[1]) / 3)); m.tri(...Bq, ...C, ...D);
  }
  R.addStatic(m.data(), { cast: false, always: true });
  return g;
}
const nearInner = (x, z) => x > GROUND.x0 - 12 && x < GROUND.x0 + GROUND.w + 12 && z > GROUND.z0 - 12 && z < GROUND.z0 + GROUND.h + 12;

export function buildWater(R) {
  const m = new Mesh(20000), S = 4;
  const put = (x, z) => [x, WATER, z, Math.max(0, WATER - terrain(x, z))];
  for (let zz = HZ0; zz < HZ0 + HD * HS; zz += S) for (let x = -70; x < 70; x += S) {
    const q = [put(x, zz), put(x, zz + S), put(x + S, zz + S), put(x + S, zz)];
    if (q.every(p => p[3] <= 0)) continue;
    for (const k of [0, 1, 2, 0, 2, 3]) {
      m.grow(1); const o = m.n++ * STRIDE, p = q[k];
      m.a.fill(0, o, o + STRIDE); m.a[o] = p[0]; m.a[o + 1] = p[1]; m.a[o + 2] = p[2]; m.a[o + 4] = 1; m.a[o + 6] = p[3];
    }
  }
  R.setWater(m.data());
}

// ------------------------------------------------------------------ pieces
function pieceMesh(m, p, g) {
  const { x0, y0, z0, x1, y1, z1, cx, cz } = p, w = x1 - x0, d = z1 - z0, h = y1 - y0;
  const base = p.base ?? y0, r = hash2(p.id, 7), top = y1;
  const alongX = p.ax === 0 || (p.ax === undefined && w >= d);
  const L = alongX ? w : d, T = alongX ? d : w;
  // local frame: u along the wall, v across
  const lbox = (u, y, v, lu, ly, lv) => alongX ? m.box(cx + u, y, cz + v, lu, ly, lv) : m.box(cx + v, y, cz + u, lv, ly, lu);
  const stoneC = mul(mix(PAL.stone, PAL.stone2, r), 0.94 + r * 0.1);
  m.jit = 0.06;
  switch (p.kind) {
    case 'wall': case 'chapel': {
      const vis0 = Math.max(y0, base), hh = top - vis0;
      if (p.mat === MAT.plaster) {
        m.col(mul(PAL.plaster[p.tint || 0], 0.97 + r * 0.05)); m.aabb(x0, y0, z0, x1, y1, z1, true);
        m.col(PAL.woodD);
        lbox(-L / 2 + 0.1, (vis0 + top) / 2, 0, 0.22, hh, T + 0.08); lbox(L / 2 - 0.1, (vis0 + top) / 2, 0, 0.22, hh, T + 0.08);
        lbox(0, top - 0.12, 0, L, 0.24, T + 0.08);
        if (!p.lintel) { m.col(PAL.stoneD); if (y0 < base) lbox(0, base + 0.1, 0, L + 0.02, 1.0 + 0.6, T + 0.12); else lbox(0, vis0 + 0.1, 0, L, 0.2, T + 0.1); }
      } else if (p.mat === MAT.wood) {
        m.col(mul(PAL.wood, 0.9 + r * 0.2)); m.aabb(x0, y0, z0, x1, y1, z1, true);
        m.col(PAL.woodD); lbox(-L / 2 + 0.1, (vis0 + top) / 2, 0, 0.2, hh, T + 0.08); lbox(0, top - 0.1, 0, L, 0.2, T + 0.08);
        for (let k = 1; k < 4; k++) lbox(-L / 2 + L * k / 4, (vis0 + top) / 2, 0, 0.05, hh, T + 0.03);
      } else {
        m.col(stoneC); m.aabb(x0, y0, z0, x1, y1, z1, true);
        m.col(mul(stoneC, 0.86));
        for (let k = 0; k < 3; k++) { const q = hash2(p.id, k); lbox((q - 0.5) * (L - 0.8), vis0 + 0.4 + hash2(k, p.id) * Math.max(0.1, hh - 0.8), 0, 0.7, 0.35, T + 0.06); }
        if (p.kind === 'chapel') { m.col(PAL.stoneD); lbox(-L / 2 + 0.2, (vis0 + top) / 2, 0, 0.45, hh, T + 0.5); lbox(0, top - 0.15, 0, L, 0.3, T + 0.2); }
      }
      if (p.win && !p.lintel && L > 1.8 && hh > 2.4 && r < 0.75) {
        const wy = vis0 + 1.75;
        m.col('#2e2a33'); lbox(0, wy, 0, 0.9, 1.0, T + 0.04);
        if (r < 0.3) { m.col('#ffcf7a', 0, 0.6); lbox(0, wy, 0, 0.7, 0.8, T + 0.06); }
        m.col(PAL.woodD); lbox(0, wy, 0, 0.08, 1.0, T + 0.1); lbox(0, wy, 0, 0.9, 0.08, T + 0.1); lbox(0, wy - 0.56, 0, 1.15, 0.12, T + 0.2);
        m.col(['#4f7a5a', '#7a4a3a', '#4a6a8a', '#8a6a3a'][p.tint || 0]); lbox(-0.68, wy, 0, 0.4, 1.0, T + 0.08); lbox(0.68, wy, 0, 0.4, 1.0, T + 0.08);
      }
      if (p.lancet && !p.lintel && L > 2) {
        const wy = vis0 + hh / 2;
        m.col(r < 0.5 ? '#6a8ad8' : '#d88a5a', 0, 0.5); lbox(0, wy, 0, 0.7, hh * 0.6, T + 0.05);
        m.col(PAL.stoneD); lbox(0, wy, 0, 0.1, hh * 0.6, T + 0.1);
      }
      break;
    }
    case 'roof': {
      const rc = p.mat === MAT.thatch ? PAL.thatch : p.mat === MAT.tile ? PAL.tile[p.tint || 0] : p.mat === MAT.dark ? PAL.slate : '#7a5236';
      m.push(cx, y0, cz, alongX ? 0 : Math.PI / 2);
      const hl = L / 2, hw = T / 2, gc = p.gm === MAT.plaster ? PAL.plaster[p.tint || 0] : p.gm === MAT.wood ? PAL.wood : PAL.stone;
      // gable core
      m.col(mul(gc, 0.92)); m.gable(-hl + (p.end & 1 ? 0.5 : 0), hl - (p.end & 2 ? 0.5 : 0), 0, -hw + 0.5, hw - 0.5, h - 0.25);
      const th = p.mat === MAT.thatch ? 0.4 : 0.22, rows = 3;
      for (const s of [-1, 1]) for (let k = 0; k < rows; k++) {
        const t0 = k / rows, t1 = (k + 1) / rows;
        const za = s * hw * (1 - t0), zb = s * hw * (1 - t1), ya = h * t0 - 0.15, yb = h * t1 - 0.15 + (k === rows - 1 ? 0.1 : 0);
        m.col(mul(rc, (k % 2 ? 0.9 : 1.02) * (0.95 + r * 0.1)));
        const A = [-hl, ya, za], B = [hl, ya, za], C = [hl, yb, zb], D = [-hl, yb, zb];
        const up = (q, e = th) => [q[0], q[1] + e, q[2]];
        if (s > 0) m.hexa([D, C, B, A], [up(D), up(C), up(B, th * 1.3), up(A, th * 1.3)]);
        else m.hexa([A, B, C, D], [up(A, th * 1.3), up(B, th * 1.3), up(C), up(D)]);
      }
      m.col(mul(rc, 0.75)); m.box(0, h + th * 0.6, 0, L, 0.3, 0.5);
      if (p.end && g.kind === 'house' && hash2(g.id, 3) < 0.6 && (p.end & 1)) { m.col(PAL.stoneD); m.box(-hl + 1.4, h * 0.75, hw * 0.35, 0.8, h * 0.9, 0.8); m.col('#4a4440'); m.box(-hl + 1.4, h * 1.2 + 0.1, hw * 0.35, 1, 0.2, 1); }
      m.pop();
      break;
    }
    case 'curtain': {
      m.col(stoneC); m.aabb(x0, y0, z0, x1, y1, z1, true);
      const vis0 = Math.max(y0, base), hh = top - vis0;
      m.col(mul(stoneC, 0.85));
      for (let k = 0; k < 4; k++) lbox((hash2(p.id, k) - 0.5) * (L - 1), vis0 + 0.4 + hash2(k + 9, p.id) * (hh - 0.8), 0, 0.9, 0.45, T + 0.08);
      if (p.crenel && top > base + 5) {
        m.col(mul(stoneC, 0.9)); lbox(0, top - 0.2, 0, L, 0.4, T + 0.4);
        m.col(stoneC); const n = Math.max(1, Math.round(L / 1.6));
        for (let k = 0; k < n; k++) lbox(-L / 2 + (k + 0.5) * L / n, top + 0.45, 0, L / n * 0.55, 0.9, T);
        if (r < 0.25 && !p.lintel) { m.col('#2e2a33'); lbox(0, vis0 + 1.4, 0, 0.25, 1.3, T + 0.05); }
      } else {
        if (!p.crenel || (top < base + 4 && isBroken(p))) { m.col(stoneC); lbox(-L * 0.2, top + 0.25, 0, L * 0.4, 0.5, T * 0.9); lbox(L * 0.25, top + 0.15, 0.1, L * 0.3, 0.3, T * 0.7); }
      }
      if (r > 0.7 && y0 < base) { // ivy climbing both faces
        for (const f of [-1, 1]) for (let k = 0; k < 9; k++) {
          const q = hash2(p.id, k + 20), up = k / 9, u = L * 0.1 + (q - 0.5) * L * 0.6 * (1 - up * 0.7), v = f * T / 2, s = 0.62 - up * 0.3;
          m.col(k % 3 ? '#3f6b2e' : '#55803a');
          if (alongX) m.blob(cx + u, base + 0.3 + up * 2.2, cz + v, s, s * 0.8, 0.22, 0); else m.blob(cx + v, base + 0.3 + up * 2.2, cz + u, 0.22, s * 0.8, s, 0);
        }
      }
      break;
    }
    case 'tower': {
      m.col(stoneC); m.aabb(x0, y0, z0, x1, y1, z1, true);
      m.col(mul(stoneC, 0.84));
      m.box(cx + p.sx * 0.06, y1 - 0.2, cz + p.sz * 0.06, w + 0.12, 0.4, d + 0.12);
      m.box(cx + p.sx * (w / 2 - 0.3), (y0 + y1) / 2, cz + p.sz * (d / 2 - 0.3), 0.75, h * 0.5, 0.75);
      if (p.lvl > 0) { m.col(g.kind === 'tower' && p.tint === 2 && p.top ? '#ffcf7a' : '#2b2830', 0, p.tint === 2 && p.top ? 0.5 : 0); m.box(cx + p.sx * w / 2, (y0 + y1) / 2, cz, 0.06, 1.4, 0.4); m.box(cx, (y0 + y1) / 2, cz + p.sz * d / 2, 0.4, 1.4, 0.06); }
      if (p.top) { m.col(stoneC); m.box(cx + p.sx * 0.2, y1 + 0.1, cz + p.sz * 0.2, w + 0.4, 0.5, d + 0.4); for (const [a, b] of [[1, 1], [1, -0.4], [-0.4, 1]]) m.box(cx + p.sx * a * (w / 2 - 0.2), y1 + 0.8, cz + p.sz * b * (d / 2 - 0.2), 0.9, 1, 0.9); }
      break;
    }
    case 'spire': {
      const c = p.mat === MAT.thatch ? PAL.thatch : p.mat === MAT.dark ? PAL.slate : p.tint === 0 ? '#3f5f9a' : p.tint === 1 ? '#9a3f36' : PAL.tile[0];
      m.jit = 0.12; m.col(c); m.cyl(cx, y0 + 0.3, cz, w * 0.74, w * 0.42, h * 0.35, 8, true, Math.PI / 8); m.col(mul(c, 1.1)); m.cyl(cx, y0 + 0.3 + h * 0.35, cz, w * 0.44, 0, h * 0.85, 8, false, Math.PI / 8);
      m.col('#e0b040'); m.cyl(cx, y0 + h * 1.15, cz, 0.08, 0.05, 1.6, 4); m.blob(cx, y0 + h * 1.2 + 0.3, cz, 0.25, 0.25, 0.25, 0);
      break;
    }
    case 'mill': {
      const c = p.lvl === 0 ? PAL.stone : PAL.plaster[0];
      m.jit = 0.08; m.col(c); const yb = p.lvl ? y0 : base - 0.5;
      m.cyl(cx, yb, cz, w / 2 + 0.25, w / 2 - 0.1, y1 - yb, 10, 'top');
      m.col(PAL.woodD); m.cyl(cx, y1 - 0.25, cz, w / 2 - 0.02, w / 2 - 0.02, 0.3, 10, false);
      if (p.lvl === 0) { m.box(cx + w / 2 + 0.1, base + 1.1, cz, 0.3, 2.2, 1.4); }
      else { m.col('#2e2a33'); m.box(cx, (y0 + y1) / 2, cz + w / 2 + 0.02, 0.7, 1, 0.2); m.box(cx - w / 2 - 0.02, (y0 + y1) / 2, cz, 0.2, 1, 0.7); }
      if (p.lvl === 1) { m.col(PAL.wood); m.cyl(cx, y0, cz, w / 2 + 1.3, w / 2 + 1.3, 0.25, 10); }
      break;
    }
    case 'millcap': m.jit = 0.12; m.col(PAL.thatch2); m.cyl(cx, y0, cz, w / 2 + 0.5, w / 2 - 0.6, h * 0.55, 10); m.col(PAL.thatch); m.cyl(cx, y0 + h * 0.55, cz, w / 2 - 0.6, 0, h * 0.7, 10); m.col(PAL.woodD); m.box(cx + w / 2 + 0.3, y0 + 0.6, cz, 1.6, 0.5, 0.5); break;
    case 'low': {
      if (p.mat === MAT.wood) { barricade(m, lbox, L, base, top, alongX, cx, cz); break; }
      m.col(stoneC); m.aabb(x0, y0, z0, x1, top - 0.2, z1, true);
      const n = Math.max(2, Math.round(L / 0.8));
      for (let k = 0; k < n; k++) { m.col(mul(PAL.stone, 0.85 + hash2(p.id, k) * 0.25)); lbox(-L / 2 + (k + 0.5) * L / n, top - 0.1, 0, L / n - 0.06, 0.28 + hash2(k, p.id) * 0.1, T + 0.12); }
      break;
    }
    case 'barricade': barricade(m, lbox, L, base, top, alongX, cx, cz); break;
    case 'fence': {
      m.col(PAL.woodD); lbox(-L / 2 + 0.1, base + 0.45, 0, 0.18, 1.5, 0.18); lbox(L / 2 - 0.1, base + 0.45, 0, 0.18, 1.5, 0.18);
      m.col(mul(PAL.woodL, 0.9 + r * 0.15)); lbox(0, base + 0.95, 0, L, 0.14, 0.08); lbox(0, base + 0.5, 0, L, 0.14, 0.08);
      break;
    }
    case 'palisade': {
      const n = Math.max(3, Math.round(L / 0.5));
      for (let k = 0; k < n; k++) {
        const u = -L / 2 + (k + 0.5) * L / n, x = alongX ? cx + u : cx, z = alongX ? cz : cz + u, hh = top - y0 + (hash2(p.id, k) - 0.5) * 0.5;
        m.col(mul(PAL.wood, 0.8 + hash2(k, p.id) * 0.35)); m.cyl(x, y0, z, 0.27, 0.25, hh - 0.4, 5, false); m.col(PAL.woodL); m.cyl(x, y0 + hh - 0.4, z, 0.25, 0, 0.6, 5, false);
      }
      m.col(PAL.woodD); lbox(0, base + 1.2, 0, L, 0.2, 0.62);
      break;
    }
    case 'crate': m.col(mul(PAL.woodL, 0.9 + r * 0.2)); m.aabb(x0 + 0.04, base, z0 + 0.04, x1 - 0.04, y1 - 0.04, z1 - 0.04, true); m.col(PAL.woodD);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(cx + sx * (w / 2 - 0.07), (base + y1) / 2, cz + sz * (d / 2 - 0.07), 0.14, y1 - base, 0.14);
      m.box(cx, y1 - 0.06, cz, w, 0.12, 0.16); m.box(cx, y1 - 0.06, cz, 0.16, 0.12, d); m.box(cx, (base + y1) / 2, cz, w + 0.01, 0.12, d + 0.01); break;
    case 'barrel': m.col(PAL.wood); m.cyl(cx, base, cz, 0.38, 0.46, 0.6, 8, false); m.cyl(cx, base + 0.6, cz, 0.46, 0.38, 0.6, 8, 'top'); m.col('#3a3a40'); m.cyl(cx, base + 0.25, cz, 0.44, 0.45, 0.08, 8, false); m.cyl(cx, base + 0.9, cz, 0.45, 0.44, 0.08, 8, false); break;
    case 'hay': m.jit = 0.14; m.col('#dcb650'); m.cyl(cx, base - 0.1, cz, 0.95, 0.85, 1.0, 8, false); m.col('#e6c463'); m.cyl(cx, base + 0.9, cz, 0.85, 0.2, 0.75, 8); m.col('#a8843a'); m.cyl(cx, base + 0.55, cz, 0.93, 0.92, 0.1, 8, false); break;
    case 'cart': {
      m.push(cx, base, cz, p.ax ? Math.PI / 2 : 0);
      m.col(PAL.wood); m.box(0, 0.8, 0, 2.6, 0.15, 1.5); m.col(PAL.woodL); m.box(0, 1.1, 0.72, 2.6, 0.5, 0.08); m.box(0, 1.1, -0.72, 2.6, 0.5, 0.08); m.box(-1.28, 1.1, 0, 0.08, 0.5, 1.5);
      m.col(PAL.woodD); m.beam(1.2, 0.8, 0.4, 2.4, 0.3, 0.4, 0.08); m.beam(1.2, 0.8, -0.4, 2.4, 0.3, -0.4, 0.08);
      for (const s of [-1, 1]) for (const x of [-0.8, 0.8]) { m.push(x, 0.5, s * 0.85, 0, Math.PI / 2); m.col(PAL.woodD); m.cyl(0, -0.06, 0, 0.5, 0.5, 0.12, 8); m.col(PAL.woodL); m.cyl(0, -0.08, 0, 0.15, 0.15, 0.16, 6); m.pop(); }
      m.col(r < 0.5 ? '#d8c8a0' : '#c9a040'); m.blob(-0.4, 1.15, 0.1, 0.6, 0.4, 0.5, 0); m.blob(0.5, 1.1, -0.2, 0.5, 0.35, 0.45, 0);
      m.pop(); break;
    }
    case 'stall': {
      m.push(cx, base, cz, p.ax ? Math.PI / 2 : 0);
      const c = ['#c8452f', '#3f7f6a', '#d8a030'][p.tint % 3];
      m.col(PAL.wood); m.box(0, 0.5, 0, 3.2, 1, 1.2);
      m.col(PAL.woodD); for (const sx of [-1.55, 1.55]) for (const sz of [-0.7, 0.7]) m.box(sx, 1.25, sz, 0.1, 2.5, 0.1);
      for (let k = 0; k < 6; k++) { m.col(k % 2 ? '#f0e6d0' : c); m.push(-1.5 + k * 0.6, 2.55, 0, 0, 0.25); m.box(0, 0, 0, 0.6, 0.08, 2.1); m.pop(); m.box(-1.5 + k * 0.6, 2.15, 1.02, 0.6, 0.3, 0.05); }
      for (let k = 0; k < 7; k++) { m.col(['#d8402a', '#e8a020', '#7aa83a', '#e8d8b0'][(k + p.tint) % 4]); m.blob(-1.2 + k * 0.4, 1.12, (k % 2) * 0.4 - 0.2, 0.18, 0.15, 0.18, 0); }
      m.pop(); break;
    }
    case 'well': m.col(PAL.stone); m.cyl(cx, base - 0.2, cz, 1.25, 1.2, 1.2, 10); m.col('#274a66'); m.cyl(cx, base + 0.95, cz, 0.95, 0.95, 0.07, 10);
      m.col(PAL.woodD); m.box(cx - 1.1, base + 1.8, cz, 0.18, 2, 0.18); m.box(cx + 1.1, base + 1.8, cz, 0.18, 2, 0.18); m.box(cx, base + 2.2, cz, 2.3, 0.12, 0.12);
      m.col(PAL.tile[0]); m.gable(cx - 1.5, cx + 1.5, base + 2.7, cz - 1.1, cz + 1.1, 0.9); break;
    case 'pillar': m.col(PAL.stone2); m.aabb(x0, y0, z0, x1, y1, z1, true); m.col(PAL.stoneD); m.box(cx, base + 0.4, cz, w + 0.5, 0.8, d + 0.5); m.box(cx, y1 - 0.3, cz, w + 0.4, 0.6, d + 0.4); m.col('#6b4a7a'); m.box(cx, base + 5.5, cz, w + 0.1, 4, d * 0.55); m.box(cx, base + 5.5, cz, w * 0.55, 4, d + 0.1); m.col('#d9b04a'); m.box(cx, base + 7.4, cz, w + 0.16, 0.25, d * 0.65); m.box(cx, base + 7.4, cz, w * 0.65, 0.25, d + 0.16); m.box(cx, base + 5.6, cz, w + 0.14, 0.5, 0.5); m.box(cx, base + 5.6, cz, 0.5, 0.5, d + 0.14); break;
    case 'crown': {
      m.jit = 0.08;
      for (const s of [-1, 1]) { // four great arches' lintels leave the middle open to the sky around the spire
        m.col(PAL.stone2); m.box(0, y0 + 1, s * 7, 17, 2, 3); m.box(s * 7, y0 + 1, 0, 3, 2, 11);
        m.col(PAL.stoneD); m.box(0, y1, s * 7, 17.6, 0.4, 3.4); m.box(s * 7, y1, 0, 3.4, 0.4, 17.6);
        for (let k = -8; k <= 8; k += 2) { m.col(PAL.stone); if (hash2(k, s) < 0.8) m.box(k, y1 + 0.7, s * 8.3, 1.1, 1, 0.7); if (hash2(s, k) < 0.8) m.box(s * 8.3, y1 + 0.7, k, 0.7, 1, 1.1); }
        for (const q of [-1, 1]) { m.col(PAL.stone2); m.beam(q * 6.5, y0 - 3.5, s * 7, q * 3, y0 + 0.3, s * 7, 1.2, 1.6); m.beam(s * 7, y0 - 3.5, q * 6.5, s * 7, y0 + 0.3, q * 3, 1.2, 1.6); m.beam(q * 6, y0 + 1, s * 6, q * 2, y0 + 1.5, s * 2, 1.6, 1.6); }
      }
      break;
    }
    case 'greyspire': {
      m.jit = 0.1; const G1 = '#8f96a3', G2 = '#737a88';
      m.col(G2); m.cyl(0, y0 - 2.5, 0, 1.5, 5.2, 3, 8, true, 0.39);
      m.col(G1); m.cyl(0, y0 + 0.5, 0, 4.6, 3.9, 9, 8, 'top', 0.39);
      m.col(G2); m.cyl(0, y0 + 9.5, 0, 4.0, 4.8, 1.2, 8, true, 0.39);
      m.col(G1); m.cyl(0, y0 + 10.7, 0, 3.6, 3.2, 7, 8, 'top', 0.39);
      for (let k = 0; k < 8; k++) { m.push(0, y0, 0, k * Math.PI / 4); m.col('#2c2f3a'); m.box(3.95, 5, 0, 0.3, 3.6, 0.9); m.col(k % 2 ? '#ffcf7a' : '#2c2f3a', 0, k % 2 ? 0.8 : 0); m.box(3.15, 14, 0, 0.3, 3.4, 1.0); m.col(G2); m.box(4.3, 2, 1.75, 1.0, 5, 0.8); m.pop(); }
      m.col(G2); m.cyl(0, y0 + 17.7, 0, 3.3, 4.0, 1, 8, true, 0.39);
      m.jit = 0.16; m.col('#4d5a78'); m.cyl(0, y0 + 18.7, 0, 4.2, 2.2, 5, 8, true, 0.39); m.col('#5a6888'); m.cyl(0, y0 + 23.7, 0, 2.3, 0, 13, 8, false, 0.39);
      m.col('#e8c050', 0, 0.3); m.cyl(0, y0 + 35, 0, 0.15, 0.1, 5, 4); m.blob(0, y0 + 37, 0, 0.6, 0.6, 0.6, 0);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; m.col(G1); m.cyl(Math.cos(a) * 9.6, y0, Math.sin(a) * 9.6, 1.5, 1.3, 4, 6); m.col('#4d5a78'); m.cyl(Math.cos(a) * 9.6, y0 + 4, Math.sin(a) * 9.6, 1.8, 0, 4.5, 6); }
      break;
    }
    case 'dais': m.col(PAL.stoneD); m.cyl(cx, base - 0.3, cz, 2.6, 2.4, 0.55, 8); m.col(PAL.stone); m.cyl(cx, base + 0.25, cz, 1.7, 1.6, 0.3, 8); break;
    case 'column': m.col(PAL.stone); m.cyl(cx, base, cz, 0.36, 0.32, y1 - base, 8, false); m.col(PAL.stoneD); m.box(cx, base + 0.2, cz, 0.95, 0.5, 0.95); m.box(cx, y1 - 0.2, cz, 0.95, 0.4, 0.95); break;
    case 'slab': m.col(p.mat === MAT.wood ? PAL.wood : PAL.tile[3]); m.aabb(x0, y0, z0, x1, y1 - 0.2, z1); m.col(p.mat === MAT.wood ? PAL.woodD : mul(PAL.tile[3], 0.8)); m.box(cx, y1 - 0.1, cz, w * 0.7, 0.25, d); break;
    case 'grave': m.col(stoneC); m.push(cx, base, cz, (r - 0.5) * 0.4, (r - 0.5) * 0.2); if (r < 0.5) { m.box(0, 0.6, 0, 0.2, 1.3, 0.2); m.box(0, 0.9, 0, 0.7, 0.2, 0.2); } else { m.box(0, 0.45, 0, 0.75, 1, 0.25); m.box(0, 1, 0, 0.5, 0.2, 0.25); } m.pop(); break;
    case 'post': m.col(mul(PAL.wood, 0.85 + r * 0.2)); m.aabb(x0, y0, z0, x1, y1, z1); if (w > 0.5) { m.col(PAL.woodD); const ox = Math.sign(g.x - cx); m.beam(cx, y0 + 0.4, cz, cx + ox * 4, y1 - 0.3, cz, 0.18); if (ox > 0) m.beam(cx, y0 + 0.4, cz, cx, y1 - 0.3, cz + Math.sign(g.z - cz) * 4, 0.18); } else { m.col(PAL.woodL); m.box(cx + Math.sign(g.x - cx) * 1.3, y0 + 0.9, cz, 2.6, 0.15, 0.12); } break;
    case 'chimney': m.col('#6e625a'); m.taper(cx, y0, cz, w + 0.6, d + 0.6, w * 0.6, d * 0.6, h); m.col('#4a403c'); m.box(cx, y1, cz, w * 0.75, 0.6, d * 0.75); m.col('#ff8a2a', 0, 1.5); m.box(x0 - 0.12, base + 1, cz, 0.3, 1.3, 1.4); m.col('#3a3230'); m.box(x0 - 0.6, base + 0.2, cz, 1.4, 0.6, 2.4); break;
    case 'anvil': m.col(PAL.woodD); m.cyl(cx, base, cz, 0.4, 0.35, 0.6, 7); m.col('#3c3e46'); m.box(cx, base + 0.8, cz, 1.1, 0.35, 0.45); m.box(cx, base + 0.65, cz, 0.4, 0.3, 0.35); break;
    case 'block': m.jit = 0.1; m.col(mix('#b8ad9a', '#9a9084', r)); m.push(cx, base, cz, (r - 0.5) * 0.3); m.taper(0, -0.3, 0, w, d, w * 0.94, d * 0.94, y1 - base + 0.3, 0, 0, true); m.col('#8a8076'); m.box(0, (y1 - base) * 0.5, 0, w * 1.0, 0.06, d * 0.5); m.pop(); break;
    case 'logs': for (let k = 0; k < 5; k++) { const row = k < 3 ? 0 : 1, o = row ? (k - 3.5) * 0.65 : (k - 1) * 0.65; m.push(cx + o, base + 0.33 + row * 0.58, z0, 0, Math.PI / 2); m.col(PAL.wood); m.cyl(0, 0, 0, 0.33, 0.33, d, 7, false); m.col('#d8b080'); m.cyl(0, -0.01, 0, 0.3, 0.3, d + 0.02, 7); m.pop(); } break;
    case 'tent': {
      const c = p.tint ? '#b8402f' : '#3563b0';
      m.push(cx, base, cz, p.ax ? Math.PI / 2 : 0);
      const hl = 2.5, hw = 2;
      for (let k = 0; k < 5; k++) { m.col(k % 2 ? '#efe6d2' : c); m.gable(-hl + k, -hl + k + 1, -0.2, -hw, hw, 3.1, k === 0 || k === 4); }
      m.col('#efe6d2'); m.gable(-hl + 0.02, hl - 0.02, -0.2, -hw + 0.03, hw - 0.03, 3.05);
      m.col('#3a2c24'); m.tri(hl + 0.02, 0, 0.8, hl + 0.02, 0, -0.8, hl + 0.02, 2, 0); m.tri(-hl - 0.02, 0, -0.8, -hl - 0.02, 0, 0.8, -hl - 0.02, 2, 0);
      m.col(PAL.woodD); m.box(0, 3, 0, 5.6, 0.14, 0.14); m.box(hl + 0.2, 1.6, 0, 0.14, 3.6, 0.14); m.box(-hl - 0.2, 1.6, 0, 0.14, 3.6, 0.14);
      m.pop(); break;
    }
    case 'hall': {
      const t = TEAMS[p.team];
      m.col(PAL.stone); m.aabb(x0, y0, z0, x1, y1, z1, true);
      m.col(PAL.stoneD); m.box(cx, y1, cz, w + 0.6, 0.6, d + 0.6); m.box(cx, base + 0.5, cz, w + 0.6, 1.4, d + 0.6);
      m.push(cx, y1 + 0.3, cz, Math.PI / 2); m.jit = 0.1; m.col(t.dark); m.gable(-d / 2 - 0.5, d / 2 + 0.5, 0, -w / 2 - 0.6, w / 2 + 0.6, 5); m.pop();
      const fxs = p.team ? x0 : x1, s = p.team ? -1 : 1;
      m.col(PAL.woodD); m.box(fxs + s * 0.05, base + 2.2, cz, 0.3, 4.4, 4);
      m.col('#d8b040'); m.box(fxs + s * 0.1, base + 4.6, cz, 0.4, 0.4, 4.8);
      for (const k of [-6, 6]) { m.col(t.color); m.box(fxs + s * 0.15, base + 5, cz + k, 0.15, 5, 2.2); m.col(t.trim === '#2b2b30' ? '#f0c060' : t.trim); m.box(fxs + s * 0.25, base + 5.6, cz + k, 0.1, 1, 1); }
      break;
    }
    case 'keepTower': {
      const t = TEAMS[p.team];
      m.jit = 0.08; m.col(PAL.stone); m.cyl(cx, y0, cz, 3.6, 3.2, h, 10, 'top');
      m.col(PAL.stoneD); m.cyl(cx, y1 - 1, cz, 3.3, 3.9, 1.2, 10); m.cyl(cx, base + 5, cz, 3.55, 3.5, 0.5, 10, false);
      m.jit = 0.14; m.col(t.color); m.cyl(cx, y1 + 0.2, cz, 4.3, 0, 7.5, 10);
      m.col('#e8c050'); m.cyl(cx, y1 + 7.4, cz, 0.1, 0.08, 3, 4);
      m.col('#2b2830'); for (let k = 0; k < 5; k++) { m.push(cx, base + 8 + (k % 2) * 3, cz, k * 1.256); m.box(3.3, 0, 0, 0.2, 1.6, 0.5); m.pop(); }
      break;
    }
    case 'rampart': {
      m.col(PAL.stone2); m.aabb(x0, y0, z0, x1, y1, z1, true);
      m.col(PAL.stone); for (let x = x0 + 0.8; x < x1; x += 2.4) m.box(x, y1 + 0.5, cz, 1.3, 1, d);
      m.col(PAL.stoneD); m.box(cx, y1 - 0.3, cz, w + 0.2, 0.4, d + 0.3);
      break;
    }
    default: m.col(MAT_COL[p.mat]); m.aabb(x0, y0, z0, x1, y1, z1);
  }
  m.jit = 0;
}
function isBroken(p) { return !getMap().pieces.some(q => q.g === p.g && q.below.includes(p.id)); }
function barricade(m, lbox, L, base, top, alongX, cx, cz) {
  m.col(PAL.wood); lbox(0, base + 0.55, 0, L, 0.9, 0.3);
  m.col(PAL.woodL); lbox(0, base + 1.05, 0, L, 0.22, 0.4);
  const n = Math.max(2, Math.round(L / 1));
  for (let k = 0; k < n; k++) {
    const u = -L / 2 + (k + 0.5) * L / n, s = k % 2 ? 1 : -1;
    const P = (a, y, b) => alongX ? [cx + a, y, cz + b] : [cx + b, y, cz + a];
    m.col(k % 2 ? PAL.woodD : '#9a6a40');
    m.beam(...P(u, base - 0.2, -0.7 * s), ...P(u, top + 0.35, 0.7 * s), 0.16);
  }
}

// Structures are bucketed into spatial chunks; each piece remembers its vertex range.
export class Structures {
  constructor(R) {
    this.R = R; const map = getMap(); this.map = map;
    this.where = new Array(map.pieces.length); this.chunks = []; this.dead = new Uint8Array(map.pieces.length);
    const buckets = new Map();
    for (const g of map.groups) {
      if (!g.n) continue;
      const key = g.kind === 'scatter' || g.n < 12 ? `${Math.floor(g.x / 48)},${Math.floor(g.z / 48)}` : 'g' + g.id;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(g);
    }
    for (const gs of buckets.values()) {
      const m = new Mesh(4096), ch = { m: null, orig: null, live: null };
      for (const g of gs) for (let i = g.first; i < g.first + g.n; i++) {
        const a = m.n; m.seed = i * 7 + 1; pieceMesh(m, map.pieces[i], g); this.where[i] = { ch, a, n: m.n - a };
      }
      ch.orig = m.data(); ch.live = ch.orig.slice();
      ch.m = R.addStatic(ch.live, { dynamic: true });
      this.chunks.push(ch);
    }
  }
  set(i, dead) {
    if (this.dead[i] === (dead ? 1 : 0)) return;
    this.dead[i] = dead ? 1 : 0;
    const { ch, a, n } = this.where[i];
    if (dead) ch.live.fill(0, a * STRIDE, (a + n) * STRIDE); else ch.live.set(ch.orig.subarray(a * STRIDE, (a + n) * STRIDE), a * STRIDE);
    this.R.update(ch.m, ch.live, a, n);
  }
  // Draw loose pieces [{ id, m, cx, cy, cz }] with their own geometry, moved by matrix m about their centre.
  drawLoose(list) {
    let n = 0; for (const f of list) n += this.where[f.id].n;
    if (!n) { if (this.R.loose) this.R.setLoose(this.buf, 0); return; }
    if (!this.buf || this.buf.length < n * STRIDE) this.buf = new Float32Array(Math.max(n, 20000) * STRIDE);
    const o = this.buf; let k = 0;
    for (const f of list) {
      const { ch, a, n: c } = this.where[f.id], s = ch.orig, m = f.m;
      for (let i = a * STRIDE, e = (a + c) * STRIDE; i < e; i += STRIDE, k += STRIDE) {
        const x = s[i] - f.cx, y = s[i + 1] - f.cy, z = s[i + 2] - f.cz, u = s[i + 3], v = s[i + 4], w = s[i + 5];
        o[k] = m[0] * x + m[1] * y + m[2] * z + m[3]; o[k + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; o[k + 2] = m[8] * x + m[9] * y + m[10] * z + m[11];
        o[k + 3] = m[0] * u + m[1] * v + m[2] * w; o[k + 4] = m[4] * u + m[5] * v + m[6] * w; o[k + 5] = m[8] * u + m[9] * v + m[10] * w;
        o[k + 6] = s[i + 6]; o[k + 7] = s[i + 7]; o[k + 8] = s[i + 8]; o[k + 9] = 0; o[k + 10] = s[i + 10];
      }
    }
    this.R.setLoose(o, n);
  }
  sync(dead) { for (let i = 0; i < dead.length; i++) if (dead[i] !== this.dead[i]) this.set(i, dead[i]); }
}

// ------------------------------------------------------------------ nature & fixtures
export function tree(m, type, s, v, detail = 2) {
  m.jit = 0.16;
  if (type === 1) { // pine
    m.col('#6a4630'); m.cyl(0, -0.5, 0, 0.4 * s, 0.25 * s, 3 * s, 5, false);
    const c = mix('#2c5a40', '#3d6a45', v);
    for (let k = 0; k < 3; k++) { m.col(mul(c, 0.85 + k * 0.14), 0.05 + k * 0.06); m.cyl(0, (1.8 + k * 2.1) * s, 0, (2.7 - k * 0.7) * s, 0, (3.6 - k * 0.4) * s, 7, true, k); }
  } else {
    m.col('#6e4a30'); m.cyl(0, -0.5, 0, 0.45 * s, 0.28 * s, 3.6 * s, 5, false);
    if (detail > 0) m.beam(0, 2.2 * s, 0, 1.2 * s, 3.6 * s, 0.4 * s, 0.25 * s);
    const c = type === 2 ? mix('#d8862e', '#c9a23a', v) : mix('#4f8f35', '#7aa83a', v);
    const dt = detail > 1 ? 1 : 0;
    m.col(c, 0.12); m.blob(0, 4.8 * s, 0, 2.7 * s, 2.3 * s, 2.7 * s, dt, 0.3);
    if (detail > 0) { m.col(mul(c, 1.12), 0.16); m.blob(1.3 * s, 5.6 * s, 0.6 * s, 1.8 * s, 1.6 * s, 1.8 * s, dt, 0.3); m.col(mul(c, 0.88), 0.1); m.blob(-1.4 * s, 4.3 * s, -0.5 * s, 1.8 * s, 1.5 * s, 1.8 * s, 0, 0.3); }
  }
  m.jit = 0;
}

export function buildScenery(R, detail) {
  const map = getMap(), rnd = rng(99);
  const cells = new Map();
  const at = (x, z) => { const k = `${Math.floor(x / 64)},${Math.floor(z / 64)}`; if (!cells.has(k)) { const m = new Mesh(4096); m.seed = cells.size * 13 + 5; cells.set(k, m); } return cells.get(k); };
  for (const t of map.trees) { const m = at(t.x, t.z); m.push(t.x, t.y, t.z, t.r); tree(m, t.type, t.s, t.v, detail); m.pop(); }
  for (const r of map.rocks) { const m = at(r.x, r.z); m.jit = 0.18; m.push(r.x, r.y, r.z, r.r); m.col(mix(PAL.rock, PAL.rock2, rnd())); m.blob(0, r.s * 0.25, 0, r.s, r.s * 0.75, r.s * 0.9, detail > 1 ? 1 : 0, 0.35); m.col('#6d8a48'); if (rnd() < 0.5) m.blob(r.s * 0.2, r.s * 0.72, 0, r.s * 0.55, r.s * 0.25, r.s * 0.5, 0, 0.3); m.pop(); m.jit = 0; }
  // bridges
  for (const b of BRIDGES) {
    const m = at(b.x, b.z), n = 10; m.jit = 0.08;
    for (let i = 0; i < n; i++) {
      const xa = b.x - b.len + 2 * b.len * i / n, xb = b.x - b.len + 2 * b.len * (i + 1) / n, ya = deckAt(b, xa), yb = deckAt(b, xb), th = b.wood ? 0.35 : 1.1;
      const za = b.z - b.w, zb = b.z + b.w;
      m.col(b.wood ? (i % 2 ? PAL.wood : PAL.woodL) : (i % 2 ? '#a89f90' : '#9c9384'));
      m.hexa([[xa, ya - th, za], [xb, yb - th, za], [xb, yb - th, zb], [xa, ya - th, zb]], [[xa, ya, za], [xb, yb, za], [xb, yb, zb], [xa, ya, zb]]);
      for (const z of [za, zb]) {
        if (b.wood) { m.col(PAL.woodD); m.beam(xa, ya + 1, z, xb, yb + 1, z, 0.14); m.box(xa, ya + 0.5, z, 0.2, 1.1, 0.2); if (i % 3 === 1) m.box(xa, ya - 2.5, z, 0.4, 5, 0.4); }
        else { m.col(PAL.stone); const zi = z === za ? z + 0.5 : z - 0.5, A = Math.min(z, zi), B = Math.max(z, zi); m.hexa([[xa, ya, A], [xb, yb, A], [xb, yb, B], [xa, ya, B]], [[xa, ya + 0.8, A], [xb, yb + 0.8, A], [xb, yb + 0.8, B], [xa, ya + 0.8, B]], true); }
      }
      if (!b.wood && (i === 3 || i === 7)) { m.col(PAL.stoneD); m.taper(xa, -2, b.z, 2.6, b.w * 2 + 1.5, 1.8, b.w * 2, ya + 1.2); }
    }
    if (!b.wood) for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = b.x + sx * (b.len - 1.5), y = deckAt(b, x); m.col(PAL.stoneD); m.box(x, y + 0.6, b.z + sz * (b.w + 0.2), 1.2, 3.4, 1.2); m.col('#ffcf7a', 0, 1.2); m.box(x, y + 2.6, b.z + sz * (b.w + 0.2), 0.5, 0.6, 0.5); }
    m.jit = 0;
  }
  // banner poles
  for (const p of POINTS) {
    const m = at(p.x, p.z), y = ground(p.x, p.z);
    m.col(PAL.stoneD); m.cyl(p.x, y - 0.5, p.z, 1.0, 0.8, 1.3, 8);
    const H = p.id === 'C' ? 9.4 : 11; // the keep's pole stops beneath the spire
    m.col('#4a3424'); m.cyl(p.x, y, p.z, 0.16, 0.11, H, 6);
    m.col('#e8c050'); m.blob(p.x, y + H + 0.1, p.z, 0.3, 0.3, 0.3, 0);
  }
  // camps
  for (const pr of map.props) { const m = at(pr.x, pr.z), y = ground(pr.x, pr.z); m.col(PAL.stoneD); for (let k = 0; k < 8; k++) m.blob(pr.x + Math.cos(k * 0.785) * 1, y + 0.1, pr.z + Math.sin(k * 0.785), 0.3, 0.25, 0.3, 0); m.col(PAL.woodD); m.beam(pr.x - 0.6, y, pr.z, pr.x + 0.3, y + 0.6, pr.z + 0.2, 0.2); m.beam(pr.x + 0.5, y, pr.z - 0.4, pr.x - 0.2, y + 0.6, pr.z + 0.2, 0.2); }
  BASES.forEach((b, t) => {
    const s = t ? -1 : 1, m = at(b.x, b.z), T = TEAMS[t];
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) { // standards lining the way out
      const x = b.x + s * (8 + i * 9), z = k * (24 - i * 2), y = ground(x, z);
      m.col('#4a3424'); m.cyl(x, y - 0.5, z, 0.12, 0.1, 7.5, 5); m.box(x, y + 6.6, z, 0.1, 0.1, 1.8);
      m.col(T.color, 0.05); m.box(x, y + 5.2, z, 0.06, 2.8, 1.5); m.col(t ? '#f0c060' : T.trim, 0.05); m.box(x, y + 5.4, z, 0.1, 0.7, 0.7);
    }
  });
  for (const m of cells.values()) R.addStatic(m.data(), { sway: 1, two: false });

  // distant forest on the valley walls
  const far = new Mesh(30000); far.jit = 0.15;
  const nFar = [150, 350, 600, 800][detail];
  for (let i = 0; i < nFar; i++) {
    const x = rnd.range(-250, 250), z = rnd.range(-204, 204);
    if (Math.abs(x) < BX + 6 && Math.abs(z) < BZ + 6) continue;
    if (riverDist(x, z) < 14) continue;
    const y = terrain(x, z); if (y > 45) continue;
    const s = rnd.range(1.2, 2.2);
    far.col(mix('#2f5f40', '#4a7a3c', rnd())); far.cyl(x, y - 1, z, 2.6 * s, 0, 9 * s, 5, false, i);
  }
  R.addStatic(far.data(), { cast: false, always: true });

  // ground cover: grass tufts, flowers, wheat, reeds. Separate chunks with short draw distance.
  if (detail > 0) {
    const cov = new Map();
    const cv = (x, z) => { const k = `${Math.floor(x / 32)},${Math.floor(z / 32)}`; if (!cov.has(k)) cov.set(k, new Mesh(2048)); return cov.get(k); };
    const blocked = (x, z) => map.groups.some(g => g.n && g.kind !== 'scatter' && x > g.x0 - 0.5 && x < g.x1 + 0.5 && z > g.z0 - 0.5 && z < g.z1 + 0.5);
    const tuft = (m, x, y, z, h, c, n = 3) => { m.col(c, 0.12); for (let k = 0; k < n; k++) { const a = k * 2.1 + x, ca = Math.cos(a) * 0.12, sa = Math.sin(a) * 0.12; m.tri(x - ca, y - 0.05, z - sa, x + ca, y - 0.05, z + sa, x + sa * 2.2, y + h * (0.75 + 0.15 * k), z - ca * 2.2); } };
    const N = [0, 2500, 6000, 10000][detail];
    for (let i = 0; i < N; i++) {
      const x = rnd.range(-BX, BX), z = rnd.range(-BZ, BZ), y = terrain(x, z);
      if (roadDist(x, z) < 3.5 || POINTS.some((p, k) => Math.hypot(p.x - x, p.z - z) < (k === 2 ? 24 : 15)) || BASES.some(b => Math.hypot(b.x - x, b.z - z) < 22)) continue;
      if (FIELDS.some(f => x > f[0] && x < f[2] && z > f[1] && z < f[3])) continue;
      const m = cv(x, z);
      if (y < 0.5) { if (y > -0.5 && rnd() < 0.8) { tuft(m, x, y, z, 1.5, '#6f8a3a', 4); m.col('#6a4a2a', 0.1); m.box(x, y + 1.4, z, 0.08, 0.3, 0.08); } continue; }
      if (blocked(x, z)) continue;
      const q = rnd();
      if (q < 0.06) { m.jit = 0.2; m.col(mix('#3d6a30', '#557f36', rnd()), 0.04); m.blob(x, y + 0.25, z, 0.8, 0.6, 0.8, detail > 1 ? 1 : 0, 0.3); m.blob(x + 0.6, y + 0.15, z + 0.3, 0.5, 0.4, 0.5, 0, 0.3); m.jit = 0; }
      else if (q < 0.2) { const fc = ['#f4f0e0', '#f2c83a', '#d8504a', '#a88ae0'][(noise2(x / 30, z / 30, 8) * 4) | 0];
        for (let k = 0; k < 3; k++) { const fx_ = x + k * 0.22 - 0.22, fz_ = z + (k % 2) * 0.25, fy = y + 0.32 + (k % 2) * 0.1; m.col('#4f8a36', 0.12); m.tri(fx_ - 0.05, y - 0.05, fz_, fx_ + 0.05, y - 0.05, fz_, fx_, fy, fz_); m.tri(fx_, y - 0.05, fz_ - 0.05, fx_, y - 0.05, fz_ + 0.05, fx_, fy, fz_); m.col(fc, 0.12); m.box(fx_, fy, fz_, 0.11, 0.07, 0.11); } }
      else if (q < 0.23) { m.col(PAL.rock); m.blob(x, y, z, 0.35, 0.25, 0.3, 0, 0.3); }
      else tuft(m, x, y, z, 0.55, mix('#4f8a36', '#8ab04a', rnd()));
    }
    const wstep = [9, 2.2, 1.5, 1.1][detail];
    for (const f of FIELDS) for (let x = f[0] + 0.5; x < f[2]; x += wstep) for (let z = f[1] + 0.5; z < f[3]; z += wstep) {
      const px = x + rnd() * 0.6, pz = z + rnd() * 0.6, y = terrain(px, pz), m = cv(px, pz);
      if (f[4] === 0) { tuft(m, px, y, pz, 1.0, '#d6ae48', 3); m.col('#ecc860', 0.12); m.tri(px - 0.15, y + 0.8, pz, px + 0.15, y + 0.8, pz, px, y + 1.25, pz); m.tri(px, y + 0.8, pz - 0.15, px, y + 0.8, pz + 0.15, px, y + 1.25, pz); }
      else if (((x - f[0]) / 2 | 0) % 2 === 0) { m.col('#5f9a3a', 0.03); m.blob(px, y + 0.2, pz, 0.35, 0.3, 0.35, 0); }
    }
    for (const m of cov.values()) {
      // light tufts as if facing up
      for (let i = 0; i < m.n; i++) { const o = i * STRIDE; if (m.a[o + 9] >= 0.1) { m.a[o + 3] = 0; m.a[o + 4] = 1; m.a[o + 5] = 0; } }
      R.addStatic(m.data(), { cast: false, sway: 0.8, two: true, far: [0, 50, 80, 110][detail] });
    }
  }
}

export function cloudMesh(seed) {
  const m = new Mesh(600), r = rng(seed); m.jit = 0.05;
  const n = 6 + r.int(4);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5, s = r.range(12, 20) * (1.15 - Math.abs(u) * 1.3), a = m.n;
    m.col('#ffffff', 0, 0.42); m.blob(u * 80 + r.range(-5, 5), s * 0.25, r.range(-10, 10), s * 1.35, s * 0.85, s, 1, 0.2);
    for (let v = a; v < m.n; v++) { const o = v * STRIDE; if (m.a[o + 1] < 0) { m.a[o + 1] *= 0.15; } const k = 0.72 + 0.28 * clamp(m.a[o + 1] / 18, 0, 1); m.a[o + 6] *= k; m.a[o + 7] *= k; m.a[o + 8] *= Math.min(1, k * 1.08); }
  }
  return m.data();
}
