// How the lobby comes apart. Pure data and placement, shared by the fight and the view.
import { rng } from '../../core/util.js';
import { LOBBY as L } from './layout.js';

// Cells of the `ruin` decal atlas.
export const SCAR = { spall: [0, 1, 2], sweep: 3, cluster: 4, gouge: 5, heap: 6, field: 7, scatter: 8, bank: 9, brass: 10, dust: 11, run: 12, crack: 13, soot: 14, burn: 15 };

// Damage stage shown for a prop state.
export const stageOf = v => (v > 0.62 ? 2 : v > 0.2 ? 1 : 0);

// The carved pillars take their worst damage on the corner between local +Z and +X. Turn that corner
// toward the middle of the hall, alternately south and north.
export function facing(x, i) {
  const north = i % 3 === 2;
  if (x < 0) return north ? Math.PI / 2 : 0;
  return north ? Math.PI : -Math.PI / 2;
}
// World direction of that corner.
export const worn = yaw => { const c = Math.cos(yaw), s = Math.sin(yaw); return [(c + s) * Math.SQRT1_2, (c - s) * Math.SQRT1_2]; };

// Marks on one pillar or panel, in the order they appear: [{cell, p, n, size, rot, aspect}].
export function scars(id, kind, pos, yaw, count = 16) {
  let seed = 7; for (const ch of id) seed = seed * 31 + ch.charCodeAt(0);
  const r = rng(seed), out = [], h = L.pillarS / 2;
  const [wx, wz] = worn(yaw || 0);
  for (let i = 0; i < count; i++) {
    const k = r(), cell = k < 0.5 ? SCAR.spall[i % 3] : k < 0.68 ? SCAR.sweep : k < 0.84 ? SCAR.cluster : k < 0.93 ? SCAR.crack : SCAR.run;
    const size = cell === SCAR.cluster || cell === SCAR.sweep ? r.range(0.45, 0.7) : cell === SCAR.crack ? r.range(0.5, 0.8) : cell === SCAR.run ? 0.4 : r.range(0.16, 0.34);
    const y = cell === SCAR.run ? r.range(0.7, 1.3) : r.range(0.6, 2.9), rot = cell === SCAR.run ? 0 : r.range(-1.2, 1.2), aspect = cell === SCAR.run ? 2.2 : 1;
    if (kind === 'pillar') {
      const f = r() < 0.7 ? (r() < 0.5 ? 0 : 1) : (r() < 0.5 ? 2 : 3);
      const nx = f % 2 ? 0 : Math.sign(wx) * (f < 2 ? 1 : -1), nz = f % 2 ? Math.sign(wz) * (f < 2 ? 1 : -1) : 0;
      const lim = Math.max(0.05, h - size * 0.4), u = r.range(-lim, lim);
      out.push({ cell, p: [pos[0] + nx * h + (nz ? u : 0), y, pos[2] + nz * h + (nx ? u : 0)], n: [nx, 0, nz], size, rot, aspect, front: f < 2 });
    } else {
      const nx = -Math.sign(pos[0]);
      out.push({ cell, p: [pos[0] + nx * 0.02, pos[1] + 0.3 + (y - 0.6) * 0.75, pos[2] + r.range(-1.2, 1.2)], n: [nx, 0, 0], size, rot, aspect, front: true });
    }
  }
  return out;
}

// Marks on the walls and the upper shafts that build up with the general wreck level.
export function wallScars(count = 90) {
  const r = rng(404), out = [];
  for (let i = 0; i < count; i++) {
    const s = r() < 0.5 ? -1 : 1, z = r.range(L.z0 + 0.5, L.gate - 1.5);
    if (L.sideDoors.some(d => Math.abs(z - d) < 1.4) || [-21, -10, 2].some(d => Math.abs(z - d) < 1.8)) continue;
    const cell = [0, 1, 2, 3, 4, 4, 5, 13][i % 8];
    out.push({ key: (8 - z) / 34 * 0.7 + r() * 0.3, cell, p: [s * L.x, r.range(0.6, 3.2), z], n: [-s, 0, 0], size: cell > 2 ? r.range(0.6, 1.1) : r.range(0.25, 0.45), rot: cell === 5 ? 0 : r.range(-1, 1) });
  }
  for (let i = 0; i < 16; i++) {
    const s = i % 2 ? 1 : -1;
    out.push({ key: 0.6 + r() * 0.4, cell: [0, 2, 3, 4][i % 4], p: [s * r.range(3.1, 5.5), r.range(0.8, 3), L.z0], n: [0, 0, 1], size: r.range(0.3, 0.8), rot: r() });
  }
  return out.sort((a, b) => a.key - b.key);
}

// What gathers on the floor as the fight goes on. Chips bank up along both rows of pillars and thin
// toward the middle; brass collects where people stood and fired.
// -> [{key, kind: 'decal' | 'drift' | 'brass' | 'chip', x, z, ...}] sorted by key.
export function floorField(share = 1) {
  const r = rng(77), out = [], key = z => Math.min(1, Math.max(0.02, (8 - z) / 34 * 0.65 + r() * 0.35));
  const g = () => (r() + r() + r() - 1.5) / 1.5;
  const lane = () => { const s = r() < 0.5 ? -1 : 1; return s * Math.min(8, Math.max(0.3, L.pillarX - 0.5 + g() * 2.4)); };
  for (let i = 0; i < 130 * Math.max(0.5, share); i++) {
    const z = r.range(L.z0 + 1, 8), x = lane(), near = 1 - Math.min(1, Math.abs(Math.abs(x) - L.pillarX) / 3);
    const cell = near > 0.5 ? (r() < 0.5 ? SCAR.field : SCAR.heap) : near > 0.2 ? (r() < 0.5 ? SCAR.field : SCAR.scatter) : r() < 0.6 ? SCAR.scatter : r() < 0.6 ? SCAR.dust : SCAR.brass;
    out.push({ key: key(z), kind: 'decal', cell, x, z, size: r.range(1.3, 2.2), rot: r() * 6.28 });
  }
  for (let i = 0; i < 30 * share; i++) {
    const z = r.range(L.z0 + 1, 7), x = lane();
    if (Math.abs(Math.abs(x) - L.pillarX) < 0.9 && L.pillarZ.some(p => Math.abs(p - z) < 0.9)) continue;
    out.push({ key: key(z), kind: 'drift', v: i % 3, x, z, rot: r() * 6.28 });
  }
  for (let c = 0; c < 26; c++) {
    const cz = r.range(L.z0 + 1, 7), cx = r() < 0.7 ? (r() < 0.5 ? -1 : 1) * r.range(1.5, 3.4) : r.range(-7, 7), k = key(cz);
    out.push({ key: k, kind: 'decal', cell: SCAR.brass, x: cx, z: cz, size: r.range(1.2, 1.8), rot: r() * 6.28 });
    for (let i = 0; i < 22 * share; i++) out.push({ key: Math.min(1, k + r() * 0.1), kind: 'brass', x: cx + g() * 1.3, z: cz + g() * 1.3, s: r() });
  }
  for (let i = 0; i < 500 * share; i++) { const z = r.range(L.z0 + 0.5, 8); out.push({ key: key(z), kind: 'chip', x: r() < 0.75 ? lane() : r.range(-8, 8), z, s: r() }); }
  // The stretch the last walk crosses, thick with brass.
  for (let i = 0; i < 6; i++) out.push({ key: 0.9, kind: 'decal', cell: i % 2 ? SCAR.brass : SCAR.scatter, x: -2.4 + r.range(-0.6, 0.6), z: -15 - i * 1.3, size: 1.8, rot: r() * 6.28 });
  for (let i = 0; i < 160 * share; i++) out.push({ key: 0.95, kind: 'brass', x: r.range(-3.4, -1.2), z: r.range(-22, -14.5), s: r() });
  for (let i = 0; i < 12; i++) { const z = r.range(L.bank.z0 + 3, L.z0); out.push({ key: 0.8 + r() * 0.2, kind: 'decal', cell: i % 3 ? SCAR.scatter : SCAR.brass, x: r.range(-1.6, 1.6), z, size: 1.6, rot: r() * 6.28 }); }
  return out.sort((a, b) => a.key - b.key);
}

// The carpet of chips around the foot of one pillar at a given stage.
export function footField(pos, yaw, stage) {
  const [wx, wz] = worn(yaw), out = [];
  out.push({ cell: stage > 1 ? SCAR.heap : SCAR.field, x: pos[0] + wx * 0.9, z: pos[2] + wz * 0.9, size: stage > 1 ? 3.2 : 2.2, rot: yaw + 0.4 });
  if (stage > 1) {
    out.push({ cell: SCAR.field, x: pos[0] + wx * 1.1, z: pos[2] - wz * 0.7, size: 2.6, rot: yaw + 2 });
    out.push({ cell: SCAR.field, x: pos[0] - wx * 0.8, z: pos[2] + wz * 1.0, size: 2.6, rot: yaw + 4 });
    out.push({ cell: SCAR.scatter, x: pos[0] + wx * 2.2, z: pos[2] + wz * 1.6, size: 2.6, rot: yaw + 1 });
  }
  return out;
}
