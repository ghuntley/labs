// Finds the visible source of each light in a set, so that only real lamps, flames and signs glow in the air.
// Lights placed merely to fill a scene have none.
import { MODELS } from '../../core/modelmeta.js';

// Where on each fixture the light comes from, as a share of its height, and how strongly it glows.
const FIXTURES = { bulb: [0.1, 1], candle: [1, 0.7], desklamp: [0.85, 0.8], domelight: [0, 0.8], floorlamp: [0.9, 1], footlight: [0.8, 0.7], lamppole: [0.95, 1], pendant: [0.1, 1],
  sconce: [0.7, 0.8], tablelamp: [0.8, 1], tubelight: [0, 0.7], lamp: [0.1, 1], streetlamp: [0.92, 1], chandelier: [0.4, 1], clanf: [0.3, 1], lantern: [0.5, 1],
  potbelly: [0, 0.6], range_stove: [0, 0.5], stove: [0.4, 0.5], feast: [1, 0.7] };
const FIRES = new Set(['potbelly', 'range_stove', 'stove', 'feast']);

/** For each light of the set: { x, y, z, k, r } of its source, or null. */
export function lampSources(set) {
  const src = [];
  for (const f of set.fx) {
    if (f.hidden || f.id) continue;
    if (f.kind === 'glow') src.push({ x: f.x, y: f.y, z: f.z, k: 1, reach: f.size >= 3 ? 12 : 1.2, r: Math.min(6, 2 + (f.size || 1)), fire: true });
    else if (f.kind === 'flames') src.push({ x: f.x, y: f.y + (f.h || 0.8) * 0.4, z: f.z, k: 0.9, reach: 1.3, r: 3, fire: true });
  }
  for (const it of set.items) {
    const F = FIXTURES[it.m]; if (!F || it.hidden || it.id) continue;
    const m = MODELS[it.m], b = m.b, s = it.s ?? 1, [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
    const p = m.k?.light || m.k?.fire || [(b[0] + b[3]) / 2, b[1] + (b[4] - b[1]) * F[0], (b[2] + b[5]) / 2];
    const c = Math.cos(it.ry), n = Math.sin(it.ry), lx = p[0] * sx, lz = p[2] * sz;
    src.push({ x: it.x + lx * c + lz * n, y: it.y + p[1] * sy, z: it.z - lx * n + lz * c, k: F[1], reach: 1.3 * Math.max(1, sy * 0.8), r: it.m === 'candle' ? 2 : 3, fire: FIRES.has(it.m) || it.m === 'candle' || it.m === 'lantern' });
  }
  for (const g of set.signs) if (g.neon) src.push({ x: g.x + Math.sin(g.ry) * 0.6, y: g.y, z: g.z + Math.cos(g.ry) * 0.6, k: 0.8, reach: Math.max(1.5, g.w * 0.6), r: 5 });
  const used = new Set();
  return set.lights.map(l => {
    if (l.win || l.id) return null;
    let best = null, bd = 1e9;
    for (const s of src) {
      if (used.has(s) || (l.flicker && !s.fire)) continue;
      const d = Math.hypot(s.x - l.x, s.y - l.y, s.z - l.z);
      if (d < s.reach && d / s.reach < bd) { bd = d / s.reach; best = s; }
    }
    if (!best) return null;
    // a lamp and the glow drawn on it are one source
    for (const s of src) if (Math.hypot(s.x - best.x, s.y - best.y, s.z - best.z) < 0.8) used.add(s);
    return { x: best.x, y: best.y, z: best.z, k: best.k, r: Math.min(best.r, l.range * 0.5) };
  });
}
