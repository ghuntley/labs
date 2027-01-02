// Ground cover, undergrowth and the wall of growth around each open-air set.
// Purely visual: nothing here adds collision, and tall growth stays off the walked ground.
import { grove } from '../nature.js';
import { budget } from './budget.js';
import { rng, hash, smooth } from '../../../core/util.js';
import { inside } from '../../../core/nav.js';
import { T } from '../../../core/tuning.js';

// distance outside the walkable rectangle
export const outside = (B, x, z) => Math.hypot(Math.max(B.x0 - x, 0, x - B.x1), Math.max(B.z0 - z, 0, z - B.z1));

// Each layer: kind, plants per 100 m2, scale range, and where it grows.
// where: 'in' walked ground, 'out' beyond it, 'all'. bare: index of the splat channel that marks trodden ground.
const L = (kind, per, s0, s1, o = {}) => ({ kind, per, s0, s1, ...o });
const TROPIC = [
  L('cover', 22, 0.8, 1.5, { patch: 0.35 }), L('litter', 3, 0.7, 1.2, { any: true }), L('weeds', 30, 0.7, 1.4), L('meadow', 20, 0.8, 1.4, { patch: 0.38 }),
  L('fern', 14, 0.6, 1.1, { where: 'in' }), L('fern', 18, 1, 2, { where: 'out' }), L('taro', 3, 0.6, 1.0, { where: 'in', patch: 0.5 }), L('taro', 10, 1, 1.9, { where: 'out' }),
  L('rattan', 6, 0.9, 1.7, { where: 'out', from: 2 }), L('bush', 5, 1, 1.8, { where: 'out', from: 4 }), L('treefern', 1.8, 0.8, 1.4, { where: 'out', from: 4, shadow: true }), L('thicket', 3, 1, 1.8, { where: 'out', from: 9 }),
];
// trees filling the gaps in the canopy beyond the walked ground: kind, count, nearest, farthest
const CANOPY = [['jungle', 50, 6, 90], ['under', 60, 3, 45], ['farjungle', 500, 60, 260]];
const MEADOW = [L('meadow', 55, 0.7, 1.3), L('flowers', 2.5, 0.8, 1.2, { patch: 0.55 }), L('tallgrass', 8, 0.7, 1.2, { where: 'out', from: 2, patch: 0.4 })];
const LAWN = [L('meadow', 70, 0.3, 0.5), L('flowers', 0.8, 0.5, 0.7, { patch: 0.6 }), L('tallgrass', 6, 0.6, 1, { where: 'out', from: 8, patch: 0.45 })];
const WOOD = [L('litter', 6, 0.8, 1.4, { any: true }), L('weeds', 18, 0.7, 1.3, { patch: 0.4 }), L('meadow', 22, 0.7, 1.2, { patch: 0.45 }), L('cover', 8, 0.8, 1.3, { patch: 0.45 }), L('fern', 8, 0.8, 1.4, { where: 'out' }), L('bush', 3, 0.8, 1.5, { where: 'out', from: 4 })];
const DRY = [L('drygrass', 36, 0.7, 1.3, { patch: 0.35 }), L('drygrass', 14, 1.2, 1.9, { where: 'out', from: 2 }), L('flowers', 1, 0.7, 1, { patch: 0.6 })];

export function recipe(name, v = {}) {
  const k = v.kind;
  switch (name) {
    case 'jungle': return { layers: k === 'swamp' ? [...TROPIC, L('reeds', 30, 0.8, 1.3, { shore: true })] : k === 'camp' ? [...TROPIC, L('reeds', 20, 0.8, 1.3, { shore: true })] : TROPIC, canopy: k === 'ridge' ? CANOPY.slice(1) : CANOPY, bare: 0, thin: v.burnt ? 0.4 : 1, edge: ['camp', 'mission', 'range'].includes(k) ? -3 : -8 };
    case 'dig': return { layers: [...TROPIC.filter(l => l.kind !== 'taro' || l.where === 'out'), L('meadow', 34, 0.9, 1.5), L('weeds', 14, 0.9, 1.5), L('tallgrass', 8, 0.6, 0.9, { where: 'out', from: -6 })], canopy: [['jungle', 90, 6, 100], ['under', 80, 3, 40], ['farjungle', 600, 50, 280]], bare: 0, soft: 0.55, edge: -2, keep: [[-24, 14, 5], [24, 12, 5], [0, -6, 5], [0, 26, 7], [0, -42, 14]] };
    case 'gorge': return { layers: [L('fern', 10, 0.8, 1.6, { where: 'out' }), L('taro', 6, 1, 1.6, { where: 'out' }), L('weeds', 10, 0.7, 1.2, { where: 'out', from: -2 }), L('cover', 10, 0.8, 1.3, { where: 'out', from: -2 })], bare: -1, ok: (x, z, y) => y < 6 || y > 20 };
    case 'lake': return { layers: [...TROPIC.filter(l => l.kind !== 'litter'), L('reeds', 26, 0.8, 1.4, { shore: true, ok: (x, z) => Math.abs(x) > 5 || z < -30 }), L('meadow', 14, 0.7, 1.1)], bare: -1, need: 0, edge: -4, canopy: [['farjungle', 600, 50, 280]] };
    case 'beach': return v.cold ? { layers: [L('tallgrass', 14, 0.7, 1.2, { tint: 0xc0b080 })], bare: -1, need: 0 } : { layers: [L('meadow', 16, 0.8, 1.3), L('fern', 8, 0.9, 1.6), L('rattan', 4, 0.8, 1.4, { where: 'out', from: 2 }), L('taro', 4, 1, 1.6, { where: 'out' }), L('thicket', 1.6, 0.9, 1.5, { where: 'out', from: 10 })], bare: -1, need: 0, canopy: [['farjungle', 400, 60, 280]] };
    case 'forest': return k === 'snow' ? null : { layers: k === 'autumn' ? [...WOOD, L('litter', 10, 1, 1.6, { any: true, tint: 0xffb070 })] : WOOD, bare: k === 'autumn' ? -1 : 0, canopy: [[k === 'autumn' ? 'far' : 'farpine', 300, 60, 260]] };
    case 'baltic': return { layers: [L('meadow', 30, 0.7, 1.2), L('tallgrass', 10, 0.6, 1, { where: 'out' }), L('weeds', 5, 0.7, 1.1)], bare: -1, need: 0 };
    case 'estate': return { layers: k === 'campus' ? [...LAWN, L('litter', 3, 0.8, 1.2, { any: true, tint: 0xffb070, patch: 0.5 })] : LAWN, bare: 0 };
    case 'intramuros': case 'garden': case 'command': case 'bluff': return { layers: name === 'command' ? [...MEADOW, L('rattan', 3, 0.8, 1.3, { where: 'out', from: 3 }), L('thicket', 1.2, 0.8, 1.3, { where: 'out', from: 8 })] : name === 'garden' ? [...LAWN, L('fern', 6, 0.8, 1.3, { where: 'out' })] : MEADOW, bare: 0, ok: name === 'bluff' ? (x, z, y) => y > -2 : name === 'intramuros' ? (x, z) => z > -17 : null };
    case 'cemetery': return { layers: [L('meadow', 26, 0.35, 0.5)], bare: 0, keep: [[4, -3, 3]] };
    case 'moor': return { layers: [L('tallgrass', 14, 0.5, 0.9, { tint: 0xb0a878, patch: 0.4 }), L('meadow', 26, 0.8, 1.3, { tint: 0xa8a880 }), L('drygrass', 8, 0.7, 1.1, { patch: 0.55 })], bare: 0 };
    case 'med': return k === 'desert' ? { layers: [L('drygrass', 3, 0.6, 1.1, { patch: 0.55 })], bare: -1 } : { layers: [...DRY, L('meadow', 10, 0.7, 1.1, { tint: 0xd8c890 })], bare: -1, need: 0 };
    case 'road':
      if (k === 'airfield') return { layers: MEADOW, bare: 0, ok: x => Math.abs(x) > 16 };
      if (k === 'palouse') return { layers: [L('drygrass', 30, 1.2, 1.8), L('tallgrass', 10, 0.8, 1.2, { tint: 0xe0c080 })], bare: 0, ok: (x, z) => Math.abs(x) > 20.5 || Math.abs(z) > 15.5 };
      if (k === 'highway' || k === 'quake') return { layers: k === 'quake' ? MEADOW : DRY, bare: 0, soft: 0.5 };
      return { layers: [...MEADOW, L('fern', 6, 0.9, 1.5, { where: 'out' }), L('rattan', 4, 0.8, 1.4, { where: 'out', from: 2 }), L('taro', 4, 1, 1.6, { where: 'out' }), L('thicket', 1.5, 0.9, 1.5, { where: 'out', from: 8 })], bare: 0, canopy: [['jungle', 50, 8, 90], ['under', 50, 4, 40], ['farjungle', 500, 60, 280]], ok: x => Math.abs(x) > 5 };
    default: return null;
  }
}

// How well ground cover takes at a point, 0..1.
export function fertility(rec, splat) {
  if (rec.need !== undefined) return smooth((splat[rec.need] - 0.3) / 0.4);
  if (rec.bare < 0) return 1 - smooth((splat[1] - 0.5) / 0.4) * 0.6;
  return (1 - smooth((splat[rec.bare] - 0.4) / 0.5) * (1 - (rec.soft || 0) * 0.5)) * (1 - smooth((splat[1] - 0.5) / 0.4) * 0.5);
}

export function sow(S) {
  const rec = S.land && !S.swim && recipe(S.name, S.v); if (!rec) return;
  const B = S.bounds, Q = budget(), r = rng(hash(`cover${S.seed}${S.name}`)), n = S.n;
  const reach = Q.coverM * 0.6, x0 = B.x0 - reach, x1 = B.x1 + reach, z0 = B.z0 - reach, z1 = B.z1 + reach, area = (x1 - x0) * (z1 - z0);
  const splat = S.land.splat || (() => [0, 0]), waters = S.waters || [];
  const cols = S.cols.filter(c => c.x > x0 - 20 && c.x < x1 + 20 && c.z > z0 - 20 && c.z < z1 + 20);
  const floors = S.b.boxes.filter(s => Math.abs(s.ax[1][1]) > 0.99 && s.hi[1] > -0.5 && s.lo[1] < 1.5 && s.half[0] * s.half[2] > 0.3);
  const items = S.b.items.filter(i => i.size[1] * i.s > 0.2);
  const blocked = (x, z, pad) => cols.some(c => inside(c, x, z, c.tree ? -c.r * 0.3 : pad)) || floors.some(s => x > s.lo[0] - pad && x < s.hi[0] + pad && z > s.lo[2] - pad && z < s.hi[2] + pad)
    || items.some(i => Math.hypot(i.x - x, i.z - z) < Math.max(i.size[0], i.size[2]) * i.s * 0.5 + pad);
  const depth = (x, z, y) => { let d = -99; for (const w of waters) if (Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2) d = Math.max(d, w.y - y); return d; };
  const edge = rec.edge || 0, dens = Q.cover * T.coverK * (rec.thin || 1) * (S.arena ? 0.6 : 1);
  // signed distance to the edge of the walked ground
  const sd = (x, z) => { const o = outside(B, x, z); return o > 0 ? o : -Math.min(x - B.x0, B.x1 - x, z - B.z0, B.z1 - z); };
  const cap = Math.min(1, 9000 / area);
  for (const l of rec.layers) {
    const out = [], want = Math.round(l.per * area / 100 * dens * cap * (l.where === 'out' ? 1.6 : 1));
    for (let i = 0; i < want; i++) {
      const x = r.range(x0, x1), z = r.range(z0, z1), q = r(), s = r.range(l.s0, l.s1), ry = r() * 6.283;
      const d = sd(x, z) - (S.arena ? 0 : edge);
      if (l.where === 'out' && d < (l.from || 0)) continue;
      if (l.where === 'in' && d >= 0) continue;
      if (d > 12 && q < (d - 12) / 30) continue;
      const y = S.height(x, z), w = depth(x, z, y);
      if (l.shore ? w < -0.5 || w > 0.35 : w > -0.05) continue;
      if ((rec.ok && !rec.ok(x, z, y)) || (l.ok && !l.ok(x, z, y))) continue;
      if (rec.keep?.some(([a, b, c]) => Math.hypot(x - a, z - b) < c)) continue;
      const nz = n.fbm(x * 0.09 + l.per, z * 0.09, 2);
      let f = l.any || l.shore ? 1 : fertility(rec, splat(x, z, y));
      if (l.patch) f *= smooth((nz - l.patch + 0.12) / 0.24);
      if (q > f) continue;
      if (Math.abs(S.height(x + 0.8, z) - y) > 0.6 || Math.abs(S.height(x, z + 0.8) - y) > 0.6) continue;
      const tall = l.where === 'out';
      if (blocked(x, z, tall ? 0.8 : 0.1)) continue;
      if (tall && Math.hypot(x - S.spawn.x, z - S.spawn.z) < 7) continue;
      const k = (0.8 + 0.4 * n(x * 0.05 + 7, z * 0.05)) * (l.any ? 1 : 0.75 + 0.25 * f);
      out.push({ x, z, y: y - 0.03, s: s * (l.any || l.shore ? 1 : 0.6 + 0.4 * f), ry, c: [k, k, k] });
    }
    if (out.length) S.add(grove(l.kind, out, { shadow: !!l.shadow, tint: l.tint, variants: 2 }));
  }
  for (const [kind, count, d0, d1] of rec.canopy || []) {
    const out = [], far = kind.startsWith('far'), want = Math.round(count * Math.max(0.4, Q.cover) * (rec.thin || 1)), cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2, R0 = Math.min(B.x1 - B.x0, B.z1 - B.z0) / 2;
    for (let i = 0; i < want * 3 && out.length < want; i++) {
      const a = r() * 6.283, d = R0 + d0 + (d1 - d0) * r() ** 1.3, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, o = outside(B, x, z);
      if (o < d0) continue;
      const y = S.height(x, z);
      if (depth(x, z, y) > -0.3 || (rec.ok && !rec.ok(x, z, y)) || rec.keep?.some(([p, q, c]) => Math.hypot(x - p, z - q) < c + 6)) continue;
      if (fertility(rec, splat(x, z, y)) < 0.5 && !(rec.soft)) continue;
      if (!far && (blocked(x, z, 1.5) || cols.some(c => c.tree && Math.hypot(c.x - x, c.z - z) < 3))) continue;
      out.push({ x, z, y: y - (far ? 1 : 0.2), s: far ? r.range(1.3, 2.6) : r.range(0.85, 1.35), ry: r() * 6.283 });
    }
    if (out.length) S.add(grove(kind, out, { shadow: !far && Q.tier > 1, variants: 3 }));
  }
}

