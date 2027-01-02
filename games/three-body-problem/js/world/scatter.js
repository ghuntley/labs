// Loose stones, sticks, leaves and marks of wear scattered over outdoor sets. Purely visual.
import { floorMark, wallMark } from '../gfx/marks.js';
import { rockGeo, tuft } from '../gfx/nature.js';
import { clamp, smooth } from '../util.js';
import { growNow, CELL } from '../gfx/exteriors_flora.js';
import { fbm } from '../gfx/exteriors_land.js';

export // ---------------------------------------------------------------- outdoors
function dressOutside(S, R, sp, age, ITEMS, SCORCHED) {
  const k = S.k, Z = S.L.zones; if (!Z.length || S.L.scale > 1 || S.L.boat || S.mood === 'void' || S.mood === 'ideatic' || S.dressing?.[0] === 'none') return;
  const boxes = k.boxes.concat(k.slabs.filter(b => !b.slab));
  const slabs = k.slabs.filter(b => b.slab === 1).sort((a, b) => b.y - a.y);
  const under = (x, z) => {
    for (const b of boxes) if (x > b.lo[0] && x < b.hi[0] && z > b.lo[2] && z < b.hi[2] && b.hi[1] > S.L.ground(x, z) - 0.5 && b.lo[1] < S.L.ground(x, z) + 2) return null;
    for (const s of slabs) if (x > s.lo[0] && x < s.hi[0] && z > s.lo[2] && z < s.hi[2] && Math.abs(s.y - S.L.ground(x, z)) < 0.5 && s.mat !== 'matte') return { y: s.y, mat: s.mat, flat: true };
    const l = k.landAt(x, z); return isFinite(l) && Math.abs(l - S.L.ground(x, z)) < 0.3 ? { y: l, mat: k.lands[0].mat, flat: Math.abs(k.landAt(x + 1, z) - l) < 0.02 && Math.abs(k.landAt(x, z + 1) - l) < 0.02 } : null;
  };
  const ribbons = []; for (const b of k.b.values()) if (b.g && ['path', 'asphalt', 'gravel', 'dirt'].includes(b.mat) && k.lands.length) ribbons.push(b);
  const G = S.land;
  const onPath = (x, z) => (G?.sample && G.sample(x, z, 1) > 0.3) || ribbons.some(b => { for (let i = 0; i < b.p.length; i += 3) if (Math.abs(b.p[i] - x) < 3 && Math.abs(b.p[i + 2] - z) < 3) return true; return false; });
  const ruin = SCORCHED.includes(S.mood) || !!S.barren, wet = S.water ? (S.water.y || 0) + 0.3 : -1e9;
  let area = 0; for (const q of Z) area += (q.x1 - q.x0) * (q.z1 - q.z0);
  const n = Math.round(clamp(area / 12, 10, 160) * S.dens * (G && !G.shared ? 0.5 : 1));
  const pickZone = () => { let a = R() * area; for (const q of Z) { a -= (q.x1 - q.x0) * (q.z1 - q.z0); if (a <= 0) return q; } return Z[0]; };
  for (let i = 0; i < n; i++) {
    const q = pickZone(), x = R.range(q.x0 - 6, q.x1 + 6), z = R.range(q.z0 - 6, q.z1 + 6), u = under(x, z);
    if (!u || u.y < wet) continue;
    const hard = ['asphalt', 'hangar', 'concrete', 'floor', 'paving'].includes(u.mat), free = sp.clear(x, z, 0.5) && sp.free([x - 0.4, u.y + 0.03, z - 0.4], [x + 0.4, u.y + 1, z + 0.4]);
    const roll = R(), s = R.range(1.5, 4);
    if (hard) {
      if (roll < 0.6) floorMark(k, R.pick(ruin ? ['crack2', 'soot', 'chips', 'crack', 'crack', 'dirt'] : ['crack', 'crack2', 'oil', 'tyre', 'dirt', 'chips']), x, u.y + 0.004, z, s, s, R() * 6.28, 0.55);
      else if (roll < 0.63 && !S.L.track) floorMark(k, 'drain', x, u.y + 0.006, z, 0.8);
      else if (roll > 0.8 && free && (ruin || !S.L.zoneAt(x, z))) ITEMS.debris(k, R, x, u.y, z);
    } else if (u.mat === 'gravel') { if (roll < 0.3) floorMark(k, 'dirt', x, u.y, z, s, s, R() * 6, 0.6); }
    else if (u.mat === 'sand') { if (free && roll < 0.4) for (let j = 0; j < 4; j++) { const px = x + R.range(-0.6, 0.6), pz = z + R.range(-0.6, 0.6), c = R.range(0.02, 0.06); k.geo('matte', R.pick([0xcfc4b0, 0x9a9080, 0xb0a090]), rockGeo(0, 1), px, k.landAt(px, pz) + c * 0.2, pz, { s: c, ry: R() * 6 }); } else if (free && roll < 0.46) k.rod('bark', 0xb0a898, [x, u.y + 0.04, z], [x + 0.9, k.landAt(x + 0.9, z + 0.4) + 0.04, z + 0.4], 0.04, 6); }
    else if (['grass', 'drygrass', 'dirt', 'forest', 'needles'].includes(u.mat)) {
      if (onPath(x, z)) continue;
      if (u.flat && roll < 0.3) floorMark(k, ruin ? R.pick(['soot', 'dirt', 'chips']) : R.pick(['leaves', 'dirt', 'leaves']), x, u.y + 0.01, z, s * 0.7, s * 0.7, R() * 6.28, 0.6);
      else if (free && roll < 0.6) for (let j = 0, m = R.int(2, 6); j < m; j++) { const px = x + R.range(-0.7, 0.7), pz = z + R.range(-0.7, 0.7), c = R.range(0.04, 0.16), g = k.landAt(px, pz); if (isFinite(g)) k.geo('matte', R.pick([0x6e6a64, 0x5c5852, 0x7a746a]), rockGeo(0, 1), px, g + c * 0.15, pz, { s: c, ry: R() * 6 }); }
      else if (free && roll < 0.75) { const a = R() * 6.28, L = R.range(0.6, 1.6), ex = x + Math.cos(a) * L, ez = z + Math.sin(a) * L, g = k.landAt(ex, ez); if (isFinite(g)) { k.rod('bark', 0x8a7a6a, [x, u.y + 0.03, z], [ex, g + 0.05, ez], R.range(0.02, 0.05), 5); k.rod('bark', 0x8a7a6a, [(x + ex) / 2, u.y + 0.04, (z + ez) / 2], [(x + ex) / 2 + Math.cos(a + 0.7) * 0.5, u.y + 0.08, (z + ez) / 2 + Math.sin(a + 0.7) * 0.5], 0.015, 4); } }
      else if (free && u.mat === 'grass' && !ruin) tuft(k, R, x, z, R.range(0.4, 0.7), u.y);
    }
  }
  // grass gathers around the walkable ground of any natural hillside
  if (G?.shared && !ruin && !S.noGrass && G.core && Math.max(G.core[2] - G.core[0], G.core[3] - G.core[1]) < 400) {
    const lush = ['grass', 'forest'].includes(G.o.like), [x0, z0, x1, z1] = G.core;
    const blocked = boxes.filter(b => b.hi[0] - b.lo[0] < 200 && b.hi[2] - b.lo[2] < 200).concat(slabs.filter(b => b.hi[0] - b.lo[0] < 300));
    const open = (x, z) => { for (const b of blocked) if (x > b.lo[0] - 0.3 && x < b.hi[0] + 0.3 && z > b.lo[2] - 0.3 && z < b.hi[2] + 0.3) return false; return true; };
    const at = (x, z) => {
      const w = G.sample(x, z, 1); if (w > 0.4) return 0;
      const y = G.h(x, z); if (y < wet || Math.abs(G.h(x + 1, z) - y) + Math.abs(G.h(x, z + 1) - y) > 0.8) return 0;
      const p = lush ? 0.4 + 0.6 * smooth(0.35, 0.6, fbm(x * 0.1, z * 0.1, 3)) : G.sample(x, z, 2) * 0.9 + 0.06;
      return p > 0.05 && open(x, z) ? p : 0;
    };
    const cnt = Math.min(24000, (x1 - x0) * (z1 - z0) * 5);
    growNow(S, { box: G.core, n: cnt, h: [0.2, 0.5], wide: 1.3, at, ground: G.h, c0: [0.95, 1, 0.85], c1: [1.3, 1.15, 0.8], cell: lush ? CELL.grass : CELL.dry });
  }
  // streaks and moss on the walls of buildings nearby
  let left = Math.round(50 * S.dens);
  for (const b of k.boxes) {
    if (left <= 0) break;
    if (b.h[1] < 1.2 || b.ax[1][1] < 0.99 || !['concrete', 'precast', 'brick', 'plaster', 'corrugated', 'block', 'siding'].includes(b.mat) || !S.L.zoneAt(b.c[0], b.c[2], 25 + Math.max(b.h[0], b.h[2]))) continue;
    for (const [ax, sg] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
      const o = 2 - ax, half = b.h[o]; if (half < 1.5) continue;
      const nx = b.ax[ax][0] * sg, nz = b.ax[ax][2] * sg, a = Math.atan2(nx, nz);
      for (let i = 0; i < Math.min(3, half / 2); i++) {
        const t = R.range(-half + 1.2, half - 1.2), s = R.range(1.5, 3), x = b.c[0] + nx * b.h[ax] + b.ax[o][0] * t, z = b.c[2] + nz * b.h[ax] + b.ax[o][2] * t;
        const g = Math.max(b.lo[1], S.L.ground(x, z)), top = b.hi[1];
        if (R() < 0.6) wallMark(k, b.mat === 'corrugated' ? 'rustleak' : 'leak', x, top - s * 0.75 - 0.1, z, s, s * 1.5, a, age);
        else if (!ruin && b.mat !== 'corrugated') wallMark(k, R() < 0.5 ? 'moss' : 'crack', x, g + 0.7, z, s, 1.6, a, 0.8);
        else wallMark(k, 'soot', x, g + R.range(1.5, Math.max(1.6, top - g - 1.5)), z, s, s, a, 0.8);
        left--;
      }
    }
  }
}

