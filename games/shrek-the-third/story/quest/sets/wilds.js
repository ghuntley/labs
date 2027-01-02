// The wild coast and Merlin's retreat. Sea to the south (+Z), a beach, a winding trail up the hill
// and a clearing ringed by standing stones at y = 16. Used by shipwreck, merlin, fire-of-truth, pirates and body-swap.
import { Layout, route, curve, baked, scatter, clamp, lerp, smooth, fbm2, yaw, N, S, E, W, rng } from './layout.js';

export const C = [0, 16, -62];            // centre of the clearing
export const FIRE = [0, 16, -60];
export const HUT = [0, 16, -80];          // doorway, facing +Z
export const shore = x => 64 + Math.sin(x * 0.06) * 3 + (Math.abs(x) > 30 ? (Math.abs(x) - 30) * 1.6 : 0);
export const TRAIL = route(curve([[-6, 1.6, 44], [-10, 3, 32], [-4, 5, 20], [10, 7.5, 10], [14, 9.5, -4], [4, 11.5, -14], [-12, 13, -22], [-12, 14.6, -36], [-3, 15.8, -45], [0, 16, -54]], 5));

function raw(x, z) {
  const s = shore(x), inland = s - z;
  // beach and seabed
  let y = inland < 0 ? Math.max(-14, inland * 0.12) : Math.min(2.2, inland * 0.09);
  // the hill
  const up = clamp((42 - z) / 100), hill = 16 * smooth(up) + Math.max(0, -92 - z) * 0.3;
  const rough = fbm2(x * 0.025, z * 0.025, 3, 7) * 9 * smooth((44 - z) / 20);
  y += hill * 0.92 + rough;
  // headlands either side of the cove
  const side = smooth((Math.abs(x) - 28) / 22);
  y += side * (14 + fbm2(x * 0.05, z * 0.05, 2, 3) * 10) * smooth((inland + 10) / 30);
  // trail
  if (z < 50 && z > -60 && Math.abs(x) < 40) { const t = TRAIL.near(x, z); y = lerp(t.y, y, smooth((t.d - 2.5) / 12)); }
  // clearing
  const dc = Math.hypot(x - C[0], (z - C[2]) * 1.05);
  const bowl = smooth((dc - 18) / 16) * 3.5 * (z < -50 ? 1 : smooth((-40 - z) / 10));
  y = lerp(C[1] + fbm2(x * 0.1, z * 0.1, 2, 2) * 0.25 * smooth((dc - 6) / 6), lerp(C[1], y, smooth((dc - 18) / 20)) + bowl, smooth((dc - 15) / 10));
  // mound over the hut
  const dm = Math.hypot((x - HUT[0]) / 1.4, z - (HUT[2] - 7));
  y += 3.6 * smooth(1.2 - dm / 8) * smooth((HUT[2] - 1.5 - z) / 3.5);
  return y;
}
export const H = baked(raw, [-90, -130, 90, 100], 1);

const L = new Layout(H);
const M = (n, x, z, a = 0, y) => L.mark(n, x, z, a, y);
// beach
M('start', 0, 52, N); M('surf', 2, 62, N); M('beach', 0, 52, S); M('beach2', 3, 50, yaw(3, 50, 0, 52)); M('beach3', -3, 54, yaw(-3, 54, 0, 52)); M('beach4', -1.8, 55.2, yaw(-1.8, 55.2, 0, 52));
M('cove', -24, 50, E); M('coveE', 22, 48, W); M('trailhead', -6, 44, N);
[0.12, 0.3, 0.5, 0.7, 0.88].forEach((u, i) => { const p = TRAIL.at(u); M('trail' + (i + 1), p[0], p[2], p[3]); });
// clearing
const [cx, cy, cz] = C;
M('center', cx, cz + 6, N); M('gate', -2, -47, N); M('door', 0, -78.6, S); M('porch', 0, -75, N); M('porchL', -2.2, -75.5, 0.5 + N); M('porchR', 2.2, -75.2, N - 0.5);
M('fire', FIRE[0], FIRE[2]);
const around = (n, a, r) => M(n, FIRE[0] + Math.sin(a) * r, FIRE[2] + Math.cos(a) * r, a + Math.PI);
around('seat1', -1.9, 2.6); around('seat2', 1.9, 2.6); around('seat3', -2.7, 2.7); around('seat4', 2.7, 2.7); around('seat5', Math.PI, 3.0); around('seat6', 1.2, 2.8);
M('nook', 11, -66, yaw(11, -66, 0, -60)); M('nook2', 9.6, -67.6, yaw(9.6, -67.6, 0, -60));
M('west', -11, -60, E); M('east', 11, -57, W); M('nw', -8, -71, 0.7); M('ne', 8, -72, -0.7); M('sw', -9, -52, 2.3); M('se', 9, -52, -2.3);
M('meditate', -7, -66, 1.2); M('spell', 2, -64, S); M('circle', 2, -58.5, N);
M('stage', 0, -70, S);

// hut
L.solid(0, HUT[2] - 2.2, { w: 5, h: 4, d: 4.2 }, { y: cy });
L.solid(-2.9, HUT[2], { r: 0.7, h: 1.2 }, { y: cy }); L.solid(2.9, HUT[2], { r: 0.7, h: 1.2 }, { y: cy });
L.solid(FIRE[0], FIRE[2], { r: 0.8, h: 0.6 }, { y: cy });

// standing stones round the clearing: [angle, r, kind, scale]
const STONES = [[-2.45, 17, 3, 1.1], [-2.0, 17.5, 0, 1], [-1.55, 18, 't', 1], [-1.05, 17.5, 1, 1.1], [-0.6, 18, 2, 1], [0.55, 18, 1, 1], [1.0, 17.5, 3, 0.9], [1.45, 18, 't', 1.1], [1.95, 17.5, 0, 1.2], [2.4, 17, 2, 1.2]];
for (const [a, r, k, s] of STONES) {
  const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, ry = a + Math.PI;
  if (k === 't') { L.put('trilithon', x, z, ry, null, { s }); for (const d of [-1, 1]) L.solid(x + Math.cos(ry) * 1.6 * s * d, z - Math.sin(ry) * 1.6 * s * d, { r: 0.7 * s, h: 3.5 }); }
  else L.put('menhir' + k, x, z, ry + a, { r: 0.85 * s, h: 3.5 }, { s });
}
// camp furniture
L.put('cauldron', -5.2, -76.5, 0, { r: 0.6, h: 1 });
L.put('gong', 6.5, -76, -0.5, { w: 2, h: 2, d: 0.6, mat: 'wood', cam: false });
L.put('cairn', -12.5, -64, 0, { r: 0.5, h: 1.5 }); L.put('cairn', 12.5, -62, 1, { r: 0.5, h: 1.5 }); L.put('cairn', -6, -48.5, 2, { r: 0.5, h: 1.5 });
L.put('scope', 12, -53, 2.4, { r: 0.4, h: 1.3 });
L.put('chimepost', -9.5, -73.5, 0.6, { r: 0.25, h: 3, cam: false });
L.put('mat', -7, -66, 1.2);
L.put('logseat', 11.6, -67.4, yaw(11, -67, 0, -60), { w: 3.4, h: 0.5, d: 0.6, mat: 'wood' });
L.put('woodpile', 4.2, -79.3, -0.3, { w: 1.8, h: 1, d: 0.8, mat: 'wood' });
L.put('garden', -11, -55, 0.8);
L.put('table', 9.5, -73.5, -0.8, { w: 1.8, h: 0.9, d: 0.9, mat: 'wood' });
M('cauldronAt', -4.4, -74.8, yaw(-4.4, -74.8, -5.2, -76.5)); M('gongAt', 5.8, -74.6, yaw(5.8, -74.6, 6.5, -76)); M('gardenAt', -9.6, -56, yaw(-9.6, -56, -11, -55)); M('tableAt', 8.4, -72.4, yaw(8.4, -72.4, 9.5, -73.5)); M('chimeAt', -8.6, -72.2, yaw(-8.6, -72.2, -9.5, -73.5)); M('scopeAt', 10.8, -54, 2.4);

// beach boulders
const r = rng(5);
for (let i = 0; i < 26; i++) {
  const x = r.range(-30, 30), z = shore(x) + r.range(-3, 5), s = r.range(0.7, 2.2);
  if (Math.abs(x - 2) < 7) continue;
  L.put('boulder', x, z, r() * 6, { r: s * 0.9, h: s }, { s });
}
for (const [x, z, s] of [[-27, 44, 3.5], [-29, 52, 4], [27, 42, 3.5], [29, 51, 4.5], [-18, 41, 2], [14, 40, 2.4], [6, 39, 1.6]]) L.put('boulder', x, z, x, { r: s, h: s * 1.2 }, { s });
L.put('driftlog', 10, 47, 0.5, { w: 3.5, h: 0.5, d: 0.6, mat: 'wood' }); L.put('driftlog', -15, 52, -0.9, { w: 3.5, h: 0.5, d: 0.6, mat: 'wood' });

// trees
const clear = (x, z) => Math.hypot(x - cx, z - cz) > 20 && TRAIL.near(x, z).d > 4.5 && Math.hypot(x, z + 86) > 9;
export const TREES = scatter(170, [-80, -120, 80, 38], { seed: 8, gap: 5.5, size: [0.8, 1.35], ok: (x, z) => clear(x, z) && H(x, z) > 2.5 && fbm2(x * 0.04, z * 0.04, 2, 11) > -0.25 });
for (const [x, z, , s] of TREES) if (Math.abs(x) < 45 && z > -95) L.solid(x, z, { r: 0.35 * s, h: 6 }, { mat: 'wood', cam: false, y: H(x, z) - 0.5 });
export const LAYOUT = L;

// keep players in the cove and on the hillside
L.slab(-45, -10, 70, 45, 20, 72, { clip: true });

const env = { sun: { el: 28, az: -35 }, shadowRange: 26, fog: { density: 0.0028, falloff: 0.02 }, moss: 0.35, age: 0.7 };
export default {
  id: 'q-wilds', look: 'golden', ambience: 'forest', terrain: H, water: 0, bounds: [-42, -10, -92, 42, 80, 72],
  floorMat: (x, z) => (z > 42 ? 'sand' : Math.hypot(x - cx, z - cz) < 11 || TRAIL.near(x, z).d < 2 ? 'dirt' : 'grass'),
  colliders: L.cols, marks: L.marks,
  props: { hutdoor: { kind: 'door', pos: [-0.7, cy, HUT[2]], size: [1.4, 2.2, 0.1] } },
  assets: ['assets/quest/wilds.glb', 'assets/quest/ship.glb'], env,
  emitters: [{ fx: 'falling_leaves', pos: [0, 24, -62], size: [36, 4, 36], color: '#d0601e' }],
  shots: [[8, 3.5, 44, 6, 2, 80], [-8, 20, -42, 0, 17.5, -76], [3, 17.6, -70, 0, 17.4, -80], [-14, 22, -74, 6, 16, -54], [-4, 5, 40, -8, 6, 20], [16, 14, 6, 0, 13, -16]],
  view: () => import('./wilds.view.js'),
  variants: {
    beach: { look: 'sea-dusk', ambience: 'beach', env: { sun: { el: 12, az: -50 }, fog: { density: 0.0016 } } },
    night: { look: 'campfire', ambience: 'campfire', env: { sun: { el: 35, az: 150 }, fog: { density: 0.012, height: 14 }, groundY: 16 }, emitters: [{ fx: 'fireflies', pos: [0, 18, -62], size: [34, 3, 34] }] },
    morning: { look: 'morning', ambience: 'forest', env: { sun: { el: 24, az: 60 }, fog: { density: 0.0018, height: 12 }, volumetrics: 0.5, groundY: 16 } },
  },
};

