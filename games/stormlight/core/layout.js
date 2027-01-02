// Deterministic walkable layouts. The simulation collides with these and the renderer dresses them.
import { rng, clamp } from './util.js';

// shape: hx, hz half extents; round = elliptical. solid: [model, radius, count]. edge: decoration ring.
export const ENVS = {
  plains: { name: 'The Shattered Plains', hx: 30, hz: 30, round: true, out: true, solid: [['boulder', 1.6, 4], ['boulder2', 2, 2], ['chrysalis', 2.4, 1]], scatter: ['rockbud', 'rocks', 'grass', 'rock'] },
  chasm: { name: 'The Chasms', hx: 9, hz: 42, out: true, corridor: true, solid: [['boulder', 1.4, 4], ['rocks', 0.8, 3]], scatter: ['frillbloom', 'shalebark', 'bones', 'rocks', 'rockbud'] },
  warcamp: { name: 'Warcamp', hx: 30, hz: 30, round: true, out: true, solid: [['tent', 2.4, 4], ['crates', 1.3, 3], ['lumber', 2.2, 2], ['cart', 1.8, 1], ['cauldron', 0.8, 1], ['pavilion', 3.3, 1]], scatter: ['barrel', 'crate', 'banner', 'weapon', 'bedroll', 'fire'] },
  battlefield: { name: 'Battlefield', hx: 32, hz: 32, round: true, out: true, solid: [['boulder', 1.6, 3], ['ruinwall', 3, 2], ['ruin', 1, 3]], scatter: ['banner', 'weapon', 'rocks', 'body', 'fire', 'bones'] },
  village: { name: 'Village', hx: 26, hz: 26, round: true, out: true, solid: [['house', 4, 3], ['well', 1.4, 1], ['cart', 1.8, 1], ['tree', 0.8, 3]], scatter: ['rockbud', 'fence', 'barrel', 'crates', 'grass'] },
  wilds: { name: 'The Wilds', hx: 32, hz: 32, round: true, out: true, solid: [['boulder', 1.6, 4], ['tree', 0.8, 5], ['tree2', 0.7, 4], ['boulder2', 2, 2]], scatter: ['rockbud', 'grass', 'shalebark', 'rocks', 'frillbloom'] },
  city: { name: 'City', hx: 22, hz: 30, out: true, solid: [['statue', 1, 2], ['well', 1.4, 1], ['planter', 0.8, 4], ['stall', 1.6, 2]], scatter: ['lamp', 'banner', 'barrel', 'planter'] },
  market: { name: 'Market', hx: 24, hz: 26, out: true, solid: [['stall', 1.7, 7], ['cart', 1.8, 1], ['crates', 1.3, 2], ['statue', 1, 1]], scatter: ['barrels', 'lamp', 'banner', 'food', 'crate'] },
  shore: { name: 'Shore', hx: 30, hz: 24, round: true, out: true, solid: [['boulder2', 2, 3], ['tree', 0.8, 4], ['skiff', 1.4, 1]], scatter: ['rocks', 'frillbloom', 'grass', 'shalebark'] },
  ship: { name: 'At Sea', hx: 6.5, hz: 20, out: true, corridor: true, solid: [['mast', 0.6, 2], ['crates', 1.2, 1], ['barrels', 1, 1]], scatter: ['barrel', 'crate'] },
  sky: { name: 'Open Sky', hx: 60, hz: 60, round: true, out: true, sky: true, solid: [], scatter: [] },
  shadesmar: { name: 'Shadesmar', hx: 28, hz: 30, round: true, out: true, solid: [['glasstree', 0.6, 7], ['obelisk', 1.1, 3], ['crystals', 0.9, 4]], scatter: ['crystals', 'rocks'] },
  vision: { name: 'Vision', hx: 26, hz: 26, round: true, out: true, solid: [['ruin', 1, 6], ['obelisk', 1.1, 2]], scatter: ['rocks', 'statue'] },
  palace: { name: 'Palace', hx: 14, hz: 22, solid: [['pillar', 0.9, 8], ['statue', 1, 2], ['brazier', 0.6, 2]], scatter: ['banner', 'planter'], rows: true },
  library: { name: 'Library', hx: 13, hz: 17, solid: [['shelf', 1.3, 8], ['desk', 1.1, 3], ['table', 1, 1]], scatter: ['book', 'lamp', 'scroll'], rows: true },
  chamber: { name: 'Chambers', hx: 8, hz: 9.5, solid: [['table', 1.1, 1], ['bed', 1.3, 1], ['desk', 1.1, 1], ['shelf', 1.3, 1], ['hearth', 1.6, 1]], scatter: ['chair', 'furniture', 'lamp'], walls: true },
  tavern: { name: 'Tavern', hx: 12, hz: 14, solid: [['bar', 2.2, 1], ['table', 1.1, 5], ['hearth', 1.6, 1], ['barrels', 1.1, 1]], scatter: ['bench', 'barrel', 'instrument'], walls: true },
  prison: { name: 'Prison', hx: 8, hz: 18, corridor: true, solid: [['cage', 0.9, 2], ['pillar', 0.9, 4], ['crates', 1.2, 1]], scatter: ['cot', 'barrel', 'bones'], rows: true },
  tower: { name: 'Urithiru', hx: 16, hz: 28, solid: [['column', 1.3, 8], ['planter', 0.8, 2], ['brazier', 0.6, 2]], scatter: ['bench', 'crates', 'statue'], rows: true },
  depths: { name: 'The Depths', hx: 22, hz: 24, round: true, solid: [['stalagmite', 1.2, 7], ['crystals', 0.9, 4], ['boulder', 1.6, 2]], scatter: ['crystals', 'rocks', 'bones'] },
};
export const ENV_IDS = Object.keys(ENVS);

export function inside(L, x, z, pad = 0) {
  const hx = L.hx - pad, hz = L.hz - pad;
  return L.round ? (x * x) / (hx * hx) + (z * z) / (hz * hz) <= 1 : Math.abs(x) <= hx && Math.abs(z) <= hz;
}
export function confine(L, p, pad = 0.4) {
  const hx = L.hx - pad, hz = L.hz - pad;
  if (L.round) { const d = Math.hypot(p.x / hx, p.z / hz); if (d > 1) { p.x /= d; p.z /= d; } }
  else { p.x = clamp(p.x, -hx, hx); p.z = clamp(p.z, -hz, hz); }
  for (const o of L.solids) {
    const dx = p.x - o.x, dz = p.z - o.z, r = o.r + pad, d2 = dx * dx + dz * dz;
    if (d2 < r * r) { const d = Math.sqrt(d2) || 0.01; p.x = o.x + (dx / d) * r; p.z = o.z + (dz / d) * r; }
  }
  return p;
}
export const free = (L, x, z, pad = 1) => inside(L, x, z, pad) && !L.solids.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + pad) ** 2);

export function makeLayout(env, seed = 1) {
  const E = ENVS[env] || ENVS.plains, R = rng(`${env}:${seed}`);
  const L = { env, seed, hx: E.hx, hz: E.hz, round: !!E.round, def: E, solids: [], decor: [], start: { x: 0, z: E.hz * 0.62 } };
  const clearMid = Math.min(E.hx, E.hz) * 0.38;
  for (const [model, r, n] of E.solid) {
    for (let i = 0; i < n; i++) {
      let x, z, ok = false;
      for (let tries = 0; tries < 30 && !ok; tries++) {
        if (model === 'mast') { x = 0; z = i ? -8 : 7; L.start.z = 14; }
        else if (E.rows && (model === 'pillar' || model === 'column' || model === 'shelf')) { const k = Math.floor(i / 2), rows = Math.ceil(n / 2); x = (i % 2 ? 1 : -1) * E.hx * 0.68; z = (k / Math.max(rows - 1, 1) - 0.5) * E.hz * 1.4; }
        else if (E.walls || (E.rows && tries < 10)) { const s = R.int(0, 2); const m = E.walls ? Math.max(0.2, r - 0.5) : r + 0.6; if (s === 0) { x = R.range(-E.hx + m, E.hx - m); z = -E.hz + m; } else { x = (s === 1 ? -1 : 1) * (E.hx - m); z = R.range(-E.hz + m, E.hz - m); } }
        else { x = R.range(-E.hx, E.hx) * 0.9; z = R.range(-E.hz, E.hz) * 0.9; if (Math.hypot(x, z) < clearMid + r) continue; if (E.corridor && Math.abs(x) < 3 + r) continue; }
        ok = inside(L, x, z, E.walls ? 0 : r * 0.6) && Math.hypot(x - L.start.x, z - L.start.z) > r + 4 && !L.solids.some(o => Math.hypot(o.x - x, o.z - z) < o.r + r + 2.5);
        if (model === 'mast' || (E.rows && ['pillar', 'column', 'shelf'].includes(model))) { ok = true; }
      }
      if (!ok) continue;
      const face = E.out ? R.range(0, 6.28) : E.walls && z < -E.hz + r ? 0 : Math.abs(x) > E.hx * 0.5 ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z < 0 ? 0 : Math.PI;
      L.solids.push({ model, x, z, r, ry: face });
    }
  }
  const nd = E.scatter.length ? (E.out ? 46 : 10) : 0;
  for (let i = 0; i < nd; i++) {
    const model = R.pick(E.scatter); let x, z;
    if (E.out) { const a = R.range(0, 6.283), d = Math.sqrt(R()) * 1.05; x = E.round ? Math.cos(a) * E.hx * d : R.range(-E.hx, E.hx); z = E.round ? Math.sin(a) * E.hz * d : R.range(-E.hz, E.hz); }
    else { const s = R.int(0, 3); x = s < 2 ? (s ? 1 : -1) * (E.hx - 0.8) : R.range(-E.hx, E.hx) * 0.9; z = s < 2 ? R.range(-E.hz, E.hz) * 0.9 : (s === 2 ? -1 : 1) * (E.hz - 0.8); }
    if (!free(L, x, z, 0.3) && inside(L, x, z)) continue;
    L.decor.push({ model, x, z, ry: R.range(0, 6.28), s: R.range(0.7, 1.3) });
  }
  return L;
}

/** A free point roughly `d` metres from `from`, preferring onward travel. */
export function spot(L, R, from, d, spread = 0.5) {
  let best = null, bs = -1e9; const maxD = Math.min(d, Math.max(L.hx, L.hz) * 1.3);
  for (let i = 0; i < 40; i++) {
    const x = R.range(-L.hx, L.hx) * 0.85, z = R.range(-L.hz, L.hz) * 0.85;
    if (!free(L, x, z, 1.5)) continue;
    const s = -Math.abs(Math.hypot(x - from.x, z - from.z) - maxD) + R() * spread * 4;
    if (s > bs) { bs = s; best = { x, z }; }
  }
  return best || confine(L, { x: from.x * 0.5, z: from.z * 0.5 }, 1.5);
}
export function around(L, R, c, rmin, rmax) {
  for (let i = 0; i < 20; i++) { const a = R.range(0, 6.283), d = R.range(rmin, rmax), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (free(L, x, z, 0.8)) return { x, z }; }
  return confine(L, { x: c.x + R.range(-rmin, rmin), z: c.z + R.range(-rmin, rmin) }, 0.8);
}
