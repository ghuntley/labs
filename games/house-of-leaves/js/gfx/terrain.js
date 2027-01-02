// Open country: blended ground, worn paths, shores and the hills beyond.
import { Mesh, WATER } from './mesh.js';
import { MATS } from './mats.js';
import { PROPS } from './props.js';
import { DIMS } from '../propdims.js';
import { rng, clamp, smooth } from '../util.js';

// base, cover, path | tint, cover amount, path strength | relief, far height, far colour
const LAND = {
  yard: { a: 'grass', b: 'leaves', p: 'dirt', tint: [0.72, 0.95, 0.95], mix: 0.12, path: 0.8, relief: 4, far: 40, farCol: [0.45, 0.6, 0.6], tufts: 0.5 },
  autumn: { a: 'leaves', b: 'grass', p: 'dirt', tint: [1, 0.95, 0.9], mix: 0.3, path: 0.85, relief: 7, far: 60, farCol: [0.8, 0.6, 0.55], tufts: 0.5 },
  woods: { a: 'leaves', b: 'grass', p: 'weeds', tint: [0.7, 0.75, 0.68], mix: 0.25, path: 0.9, ptint: [0.6, 0.55, 0.5], relief: 8, far: 60, farCol: [0.4, 0.5, 0.45], tufts: 0.6 },
  winter: { a: 'snow', b: 'snow', p: 'dirt', tint: [2.6, 2.7, 3], mix: 0, path: 0.55, relief: 9, far: 130, farCol: [1, 1.02, 1.1], peak: true, tufts: 0 },
  alaska: { a: 'dirt', b: 'grass', p: 'weeds', tint: [0.85, 0.95, 0.95], mix: 0.45, path: 0.8, ptint: [0.6, 0.6, 0.62], relief: 10, far: 150, farCol: [0.6, 0.68, 0.8], peak: true, tufts: 0.7 },
  swamp: { a: 'dirt', b: 'leaves', p: 'weeds', tint: [0.6, 0.66, 0.55], mix: 0.45, path: 0.6, ptint: [0.55, 0.55, 0.5], relief: 1.5, far: 14, farCol: [0.4, 0.45, 0.4], tufts: 0.8 },
  desert: { a: 'sand', b: 'weeds', p: 'dirt', tint: [1.5, 1.15, 0.85], mix: 0.35, path: 0, relief: 8, far: 70, farCol: [1.2, 0.8, 0.6], mesa: true, tufts: 0 },
  pines: { ptint: [0.65, 0.6, 0.55], a: 'dirt', b: 'leaves', p: 'weeds', tint: [1.1, 1, 0.9], mix: 0.4, path: 0.7, relief: 8, far: 80, farCol: [0.7, 0.6, 0.55], tufts: 0.5 },
  beach: { a: 'sand', b: 'sand', p: 'sand', tint: [1.7, 1.65, 1.6], mix: 0, path: 0, relief: 5, far: 18, farCol: [0.8, 0.8, 0.75], tufts: 0.1 },
  field: { a: 'weeds', b: 'grass', p: 'dirt', tint: [0.95, 0.95, 0.8], mix: 0.5, path: 0.8, relief: 7, far: 55, farCol: [0.6, 0.62, 0.6], tufts: 0.9 },
  park: { a: 'grass', b: 'leaves', p: 'paving', tint: [0.8, 0.95, 0.85], mix: 0.12, path: 1, wide: 1.1, relief: 4, far: 0, farCol: [0.5, 0.6, 0.55], tufts: 0.6 },
  ruins: { a: 'weeds', b: 'dirt', p: 'paving', tint: [1.05, 1, 0.9], mix: 0.45, path: 0.6, relief: 8, far: 80, farCol: [0.75, 0.72, 0.7], tufts: 0.5 },
  dream: { a: 'grass', b: 'weeds', p: 'sand', tint: [0.7, 0.75, 1.2], mix: 0.3, path: 0.5, relief: 10, far: 70, farCol: [0.6, 0.6, 1], tufts: 0.6 },
  ashland: { a: 'cinder', b: 'ashfloor', p: 'ashfloor', tint: [1.5, 1.5, 1.5], mix: 0.4, path: 0.7, relief: 8, far: 50, farCol: [0.6, 0.6, 0.6], tufts: 0 },
  road: { a: 'grass', b: 'dirt', p: 'dirt', tint: [0.8, 0.92, 0.85], mix: 0.3, path: 1, relief: 8, far: 60, farCol: [0.5, 0.6, 0.6], tufts: 0.6 },
  colonial: { a: 'grass', b: 'dirt', p: 'dirt', tint: [0.85, 0.92, 0.8], mix: 0.35, path: 1, relief: 5, far: 45, farCol: [0.5, 0.6, 0.55], tufts: 0.7 },
};

function noise2(seed) {
  const R = rng(seed), P = new Float32Array(4096); for (let i = 0; i < 4096; i++) P[i] = R();
  const n = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const g = (p, q) => P[((p & 63) << 6) | (q & 63)]; const t = g(i, j) + (g(i + 1, j) - g(i, j)) * a, w = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * a; return t + (w - t) * b; };
  n.fbm = (x, z, o = 4) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < o; k++) { s += n(x, z) * a; t += a; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; a *= 0.5; } return s / t; };
  return n;
}
function segD(px, pz, a, b) { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t); }

// Sample positions: dense across [lo, hi], stretching outward to `ext`.
function axis(lo, hi, step, ext, grow = 1.22) {
  const mid = [], n = Math.ceil((hi - lo) / step); for (let i = 0; i <= n; i++) mid.push(lo + (hi - lo) * i / n);
  const L = [], R = []; let s = step, d = 0;
  while (d < ext) { s *= grow; d += s; L.unshift(lo - d); R.push(hi + d); }
  return [...L, ...mid, ...R];
}

export const hasLand = name => !!LAND[name];

// Returns { meshes, height(x,z) }.
export function buildLand(L, biome, q, env) {
  const D = LAND[biome], N = noise2(L.w * 131 + L.h * 7 + biome.length), R = rng(L.w + L.h * 31);
  const street = L.street, H = L.house;
  // the flat, walkable heart
  const box = street ? [street.cx - street.half - 18, -400, street.cx + street.half + 18, L.h + 400] : H ? [2, 2, L.w - 2, L.h + 10] : [4, 4, L.w - 4, L.h - 4];
  const flats = [];
  for (const p of L.props) if (p.placed && !p.far && !p.aloft) { const d = DIMS[p.name], r = Math.max(d[3] - d[0], d[5] - d[2]) * p.s / 2; if (r > 1.5) flats.push({ x: p.x, z: p.z, r: Math.min(r, 45) }); }
  const out = (x, z) => { let d = Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - z, 0, z - box[3])); if (H) d = Math.min(d, Math.max(0, Math.abs(z - (H.z1 + 23.5)) - 10)); for (const f of flats) d = Math.min(d, Math.max(0, Math.hypot(x - f.x, z - f.z) - f.r - 1)); return d; };
  const W = L.waterX;
  const shore = z => { if (!W) return 1e9; const o = Math.max(0, -z, z - L.h); return W + 1.2 + (N(z * 0.08, 3.3) - 0.5) * 1.6 + (N(z * 0.012, 9.1) - 0.35) * Math.min(o, 120) * 0.9; };
  const height = (x, z) => {
    const d = out(x, z); let h = 0;
    if (d > 0) {
      const n = N.fbm(x * 0.018, z * 0.018), rise = smooth(d / 60);
      h = rise * D.relief * (0.25 + n * 1.5) + smooth(d / 8) * 0.6 * N(x * 0.15, z * 0.15);
      if (D.far) {
        const f = smooth((d - 70) / 220);
        if (f > 0) {
          let m = N.fbm(x * 0.006 + 40, z * 0.006, 5);
          if (D.peak) { m = 1 - Math.abs(N.fbm(x * 0.007, z * 0.007, 5) * 2 - 1); m = m * m * 1.5; }
          else if (D.mesa) m = smooth((m - 0.48) * 8) * 0.8 + m * 0.2;
          else m = m * m * 2.2;
          h += f * D.far * m;
        }
      }
    }
    if (W) { const s = x - shore(z); if (s > 0) { h = -Math.min(4, s * 0.22); if (D.peak) h += smooth((s - 220) / 200) * D.far * 1.6 * N.fbm(x * 0.008, z * 0.008); } else if (s > -20) h *= smooth(-s / 20); }
    return h;
  };
  const trail = (x, z) => { let d = 1e9; if (L.trail) for (const [a, b] of L.trail) { const v = segD(x, z, a, b); if (v < d) d = v; } return d; };
  const pathW = (x, z) => {
    if (street) { let d = Math.abs(x - street.cx) - street.half + 1; for (const c of street.cross) if ((x - street.cx) * c.s > 0 && Math.abs(x - street.cx) < street.half + 17) d = Math.min(d, Math.abs(z - c.z) - 4); return 1 - smooth((d + 0.5) / 2.5); }
    if (H) { let w = 0; for (const p of L.patches) if (p.soft) { const d = Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1)); w = Math.max(w, 1 - smooth(d / 1.2)); }
      // beds along the walls
      const e = Math.hypot(Math.max(H.x0 - x, 0, x - H.x1), Math.max(H.z0 - z, 0, z - H.z1)); return Math.max(w, (1 - smooth((e - 0.8) / 1.6)) * 0.85); }
    if (!D.path || !L.trail) return 0;
    const wob = (N(x * 0.12, z * 0.12) - 0.5) * 1.4, d = trail(x + wob, z + wob * 0.5), w = (D.wide || 0.9) * (0.8 + N(x * 0.3, z * 0.3) * 0.4);
    return (1 - smooth((d - w * 0.6) / (w * 0.9))) * D.path;
  };

  // shade under trees
  const G = 2, gx0 = -60, gz0 = -60, gw = Math.ceil((L.w + 120) / G), gh = Math.ceil((L.h + 120) / G), shade = new Float32Array(gw * gh);
  for (const p of L.props) {
    const d = DIMS[p.name]; if (!d || p.cover || p.backdrop) continue;
    const r = Math.max(d[3] - d[0], d[5] - d[2]) * p.s * 0.5; if (r < 0.8 || d[4] * p.s < 1) continue;
    const k = /tree|pine|palm|jacaranda/.test(p.name) ? 0.35 : 0.3;
    for (let j = Math.max(0, Math.floor((p.z - r - gz0) / G)); j <= Math.min(gh - 1, (p.z + r - gz0) / G); j++) for (let i = Math.max(0, Math.floor((p.x - r - gx0) / G)); i <= Math.min(gw - 1, (p.x + r - gx0) / G); i++) {
      const t = Math.hypot(gx0 + i * G - p.x, gz0 + j * G - p.z) / r; if (t < 1) shade[j * gw + i] = Math.min(0.5, shade[j * gw + i] + k * (1 - t * t));
    }
  }
  const shadeAt = (x, z) => { const i = Math.round((x - gx0) / G), j = Math.round((z - gz0) / G); return i < 0 || j < 0 || i >= gw || j >= gh ? 0 : shade[j * gw + i]; };

  const step = q.lite ? 2 : 1.25, ext = 520;
  const xs = axis(street ? street.cx - 30 : -2, street ? street.cx + 30 : (W ? W + 14 : L.w + 2), step, ext), zs = axis(-2, L.h + 2, step, ext);
  const nx = xs.length, nz = zs.length, hs = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) hs[j * nx + i] = height(xs[i], zs[j]);
  const m = new Mesh(nx * nz);
  m.ground(D.a, D.b);
  const set = (r, g, b) => { const e = v => Math.min(255, Math.sqrt(Math.max(0, v) / 2) * 255); m.cr = e(r); m.cg = e(g); m.cb = e(b); };
  // vertex colour tops out at 2, so brighter ground carries a whole-number lift beside the path layer
  const lift = Math.ceil(Math.max(...D.tint) / 1.3), T = D.tint.map(v => v / lift), pid = MATS[D.p].id + 64 * (lift - 1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], h = hs[j * nx + i], i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz - 1, j + 1);
    const dx = (hs[j * nx + i1] - hs[j * nx + i0]) / (xs[i1] - xs[i0]), dz = (hs[j1 * nx + i] - hs[j0 * nx + i]) / (zs[j1] - zs[j0]), l = Math.hypot(dx, 1, dz);
    const d = out(x, z), v = N.fbm(x * 0.05, z * 0.05, 3), v2 = N(x * 0.21 + 5, z * 0.21);
    let r = T[0] * (0.85 + 0.3 * v2), g = T[1] * (0.88 + 0.24 * v), b = T[2] * (0.85 + 0.3 * (1 - v2));
    const slope = Math.hypot(dx, dz), f = smooth((d - 30) / 160);
    if (f > 0) { const k = 0.8 + 0.4 * v; r += (D.farCol[0] * T[0] * k * 1.3 - r) * f; g += (D.farCol[1] * T[1] * k * 1.3 - g) * f; b += (D.farCol[2] * T[2] * k * 1.3 - b) * f; }
    let mix = D.mix ? clamp((v - 0.5) * 3.2 + D.mix, 0, 1) : 0;
    let pw = d < 6 ? pathW(x, z) : 0;
    if (D.ptint && pw > 0) { r *= 1 + (D.ptint[0] - 1) * pw; g *= 1 + (D.ptint[1] - 1) * pw; b *= 1 + (D.ptint[2] - 1) * pw; }
    if (D.peak && biome !== 'winter') { const sn = smooth((h - 60) / 40); r += sn * 1.2; g += sn * 1.2; b += sn * 1.3; }
    if (W) { const s = x - shore(z), wet = smooth((s + 5) / 5); r *= 1 - wet * 0.45; g *= 1 - wet * 0.45; b *= 1 - wet * 0.4; if (biome !== 'beach') { mix *= 1 - wet; } }
    m.emis = clamp(mix + (D.mix ? slope * 0.5 : 0), 0, 1) * 255;
    m.ao = 1 - shadeAt(x, z) * 0.8;
    set(r, g, b);
    m.v(x, h - 0.01, z, -dx / l, 1 / l, -dz / l, pw, pid);
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (H && xs[i] > H.x0 + 0.5 && xs[i + 1] < H.x1 - 0.5 && zs[j] > H.z0 + 0.5 && zs[j + 1] < H.z1 - 0.5) continue;
    const a = j * nx + i; m.quadI(a, a + nx, a + nx + 1, a + 1);
  }
  const meshes = [{ m, o: { noShadow: true } }];

  if (W) {
    const w = new Mesh(4096), y = -0.45;
    w.set(WATER, biome === 'swamp' ? '#1c2418' : biome === 'beach' ? '#1d4a52' : '#16303a');
    const cols = [-3, 0, 1, 2, 3.5, 5, 8, 12, 20, 35, 60, 100, 160, 260, 400, 700];
    const rows = axis(-10, L.h + 10, 3, 600, 1.3);
    w.grid(cols.length - 1, rows.length - 1, (i, j) => { const z = rows[j], s = shore(z) + 2, x = s + cols[i]; return [x, y, z, 0, 1, 0, clamp(1 - cols[i] / (biome === 'beach' ? 6 : 2.5), 0, 1), 0]; });
    meshes.push({ m: w, o: { noShadow: true } });
  }

  // grass and weeds crowding the ground near the way
  const tufts = new Map();
  if (D.tufts && PROPS.grass) {
    const kinds = { yard: ['grass', 'grass', 'grass', 'grass'], autumn: ['drygrass', 'drygrass', 'weed'], woods: ['grass', 'drygrass', 'grass'], alaska: ['grass', 'drygrass'], swamp: ['reeds', 'grass', 'drygrass'], beach: ['drygrass'], field: ['drygrass', 'grass', 'drygrass', 'grass', 'drygrass', 'flowers'], park: ['grass'], ruins: ['drygrass', 'drygrass', 'weed'], dream: ['grass', 'flowers'], pines: ['drygrass'], road: ['grass', 'drygrass'], colonial: ['grass', 'drygrass'] }[biome] || ['grass'];
    const area = street ? [street.cx - 28, 0, street.cx + 28, L.h] : [0, 0, W || L.w, L.h];
    const lawn = H ? 0.35 : 1, count = Math.floor((area[2] - area[0]) * (area[3] - area[1]) * 0.9 * D.tufts * q.clutter * lawn);
    for (let i = 0; i < count; i++) {
      const x = R.range(area[0], area[2]), z = R.range(area[1], area[3]);
      const clump = N.fbm(x * 0.09 + 20, z * 0.09, 2); if (R() > (clump - 0.32) * 3) continue;
      if (L.trail) { const t = trail(x, z); if (t < 1.6 || (t > 22 && R() < 0.7)) continue; }
      if (pathW(x, z) > 0.15 || (W && x > shore(z) - 4)) continue;
      if (H && ((x > H.x0 - 1 && x < H.x1 + 1 && z > H.z0 - 1 && z < H.z1 + 3.5) || L.patches.some(p => x > p.x0 - 0.5 && x < p.x1 + 0.5 && z > p.z0 - 0.5 && z < p.z1 + 0.5))) continue;
      if (!street && L.at(x, z) >= 0 && !L.free(x, z)) continue;
      if (L.keep.some(k => Math.hypot(k.x - x, k.z - z) < 1.5)) continue;
      const key = Math.floor(x / 24) + ',' + Math.floor(z / 24); let t = tufts.get(key); if (!t) tufts.set(key, t = new Mesh(1024));
      const kind = kinds[Math.floor(clamp((N(x * 0.2, z * 0.2 + 30) - 0.2) * 1.6, 0, 0.999) * kinds.length + (R() < 0.2 ? 1 : 0)) % kinds.length];
      if (H && out(x, z) <= 0 && Math.hypot(x - (H.x0 + H.x1) / 2, z - (H.z0 + H.z1) / 2) < 30) continue;
      t.at(x, height(x, z) - 0.03, z, R() * 6.28, (kind === 'reeds' ? 0.5 : 0.4) + R() * 0.45 + (clump - 0.5) * 0.8); t.add(PROPS[kind]); t.pop();
    }
    for (const t of tufts.values()) meshes.push({ m: t, o: { noShadow: true, far: q.lite ? 30 : 55 } });
  }
  return { meshes, height, shore, far: D.far };
}
