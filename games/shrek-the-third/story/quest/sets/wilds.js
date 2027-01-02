// The wild coast and Merlin's retreat. Sea to the south (+Z), a beach, a winding trail up the hill
// and a clearing ringed by leaning crags and autumn woods at y = 16. Used by shipwreck, merlin, fire-of-truth, pirates and body-swap.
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
  const inlandK = smooth((20 - z) / 40), side = smooth((Math.abs(x) - 28) / (22 + 30 * inlandK));
  y += side * (14 + fbm2(x * 0.05, z * 0.05, 2, 3) * 10) * (1 - 0.45 * inlandK) * smooth((inland + 10) / 30);
  // trail
  if (z < 50 && z > -60 && Math.abs(x) < 40) { const t = TRAIL.near(x, z); y = lerp(t.y, y, smooth((t.d - 2.5) / 12)); }
  // clearing
  const dc = Math.hypot(x - C[0], (z - C[2]) * 1.05);
  const bowl = smooth((dc - 18) / 16) * 3.5 * (z < -50 ? 1 : smooth((-40 - z) / 10));
  y = lerp(C[1] + fbm2(x * 0.1, z * 0.1, 2, 2) * 0.25 * smooth((dc - 6) / 6), lerp(C[1], y, smooth((dc - 18) / 20)) + bowl, smooth((dc - 15) / 10));
  // the grassy mound that swallows the hut; its face is cut back behind the doorway stones
  const ax = Math.abs(x - HUT[0]), back = HUT[2] - z;
  if (back > -3 && ax < 24) {
    const dm = Math.hypot(ax / 1.6, (back - 6) / 1.1), dome = 4.2 * smooth(1.1 - dm / 7.5);
    y = lerp(y, Math.min(y, C[1] + 0.5), smooth(1.5 - dm / 9)); // a low, broad barrow
    const face = smooth((back - 1.0 - Math.max(0, ax - 2.2) * 0.4) / (2.2 + Math.max(0, ax - 2.5) * 0.5));
    y += Math.max(dome * face, 3.2 * smooth(1.2 - Math.hypot(ax / 1.4, back - 7) / 8) * smooth((back - 1.6) / 3.5));
  }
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

// leaning crags round the clearing: [angle, r, radius, height, lean]
const CRAGS = [[-2.5, 17.6, 1.5, 5.5, 2.2], [-2.12, 19.5, 2.2, 8.5, 3.4], [-1.6, 18.6, 1.7, 6.5, -2.6], [-1.08, 18, 1.3, 4.6, 1.8], [-0.62, 18.5, 1.2, 3.8, -1.4],
  [0.62, 18.8, 1.3, 4.2, 1.6], [1.08, 18.6, 1.6, 6, -2.4], [1.5, 18.8, 2.3, 9, 3.6], [2.05, 19.6, 1.6, 6.5, -2.6], [2.48, 18, 1.4, 5, 2]];
CRAGS.forEach(([a, r, w, h, lean], i) => L.put('crag', cx + Math.sin(a) * r, cz + Math.cos(a) * r, a, { r: w * 0.8, h }, { w, h, lean, seed: i + 1 }));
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

// trees: a close ring round the clearing, then looser woods down the hill. The view from the telescope to the wreck stays open.
const sight = (x, z) => { const t = (z + 53) / 157; return t > -0.02 && t < 0.4 && Math.abs(x - (12 + 4 * t)) < 3.5 + t * 8; };
const crags = L.of('crag');
const clear = (x, z, d = 4.5) => TRAIL.near(x, z).d > d && Math.hypot(x, z + 86) > 10 && !sight(x, z) && crags.every(c => Math.hypot(c.x - x, c.z - z) > c.w + 1.5);
const look = TRAIL.at(0.36), lookout = [look[0] - Math.cos(look[3]) * 9, look[2] + Math.sin(look[3]) * 9];
const ring = scatter(64, [-34, -98, 34, -36], { seed: 21, gap: 4.6, size: [0.85, 1.3], ok: (x, z) => { const d = Math.hypot(x - cx, z - cz); return d > 18.5 && d < 34 && clear(x, z, 5.5) && !(d < 27 && Math.abs(Math.abs(Math.atan2(x - cx, z - cz)) - 0.7) < 0.28); } });
const rest = scatter(260, [-90, -130, 90, 34], { seed: 8, gap: 5.5, size: [0.8, 1.35], ok: (x, z) => Math.hypot(x - cx, z - cz) > 36 && clear(x, z, z > 12 ? 9 : 5) && Math.hypot(x - lookout[0], z - lookout[1]) > 3 && H(x, z) > 3.2 && (z < 12 || fbm2(x * 0.04, z * 0.04, 2, 11) > -0.1) });
export const TREES = [...ring, ...rest];
for (const [x, z, , s] of TREES) if (Math.abs(x) < 45 && z > -95) L.solid(x, z, { r: 0.35 * s, h: 6 }, { mat: 'wood', cam: false, y: H(x, z) - 0.5 });
export const LAYOUT = L;

// keep players in the cove and on the hillside
L.slab(-45, -10, 70, 45, 20, 72, { clip: true });

// Late afternoon: low orange sun under a violet sky.
export const SUN = { late: { el: 30, az: -38 }, morning: { el: 36, az: 42 }, beach: { el: 16, az: 128 }, night: { el: 40, az: 150 } };
const env = {
  sun: { ...SUN.late, intensity: 4, color: '#ffc89a' }, shadowRange: 30, groundY: 14, moss: 0.3, age: 0.7, cloudShadow: 0,
  sky: { zenith: '#6468b0', horizon: '#d0aca8', ground: '#4a3a40', glow: '#ff9a50', glowK: 1.0, clouds: 0.35, cloudLit: '#f0a890', cloudDark: '#7a6a98', intensity: 1.05 },
  fog: { color: '#a08898', density: 0.0018, falloff: 0.02, sun: 0.7, start: 20 },
  ambient: { intensity: 1.15, color: '#aaa8bc', ground: '#7a6850' }, rim: { intensity: 0.8, color: '#ffb070' }, fill: 0.35, bounce: 0.7, volumetrics: 0.7, rays: 0.5, wind: 0.9,
  grade: { exposure: 1.0, contrast: 1.08, saturation: 0.98, vignette: 0.32, toe: 0.1, shadows: [0.98, 0.99, 1.06], highlights: [1.02, 1.0, 0.98] },
  shotLight: { from: 'sun', fill: 0.3 },
};
export const DUSK = { sun: { el: 10, az: -70, intensity: 2.6, color: '#ff9058' }, sky: { zenith: '#3c4a8c', horizon: '#e89a78', glow: '#ff8048', glowK: 1.2, clouds: 0.4, cloudLit: '#ffa080', cloudDark: '#5c5088', stars: 0.15 },
  fog: { color: '#a88a98', density: 0.003, sun: 1 }, ambient: { intensity: 1.1, color: '#8a88c8', ground: '#6a4a40' }, grade: { exposure: 1.1, contrast: 1.06, saturation: 1.05 } };
export default {
  id: 'q-wilds', look: 'golden', ambience: 'forest', terrain: H, water: 0, bounds: [-42, -10, -92, 42, 80, 72],
  floorMat: (x, z) => (z > 42 ? 'sand' : Math.hypot(x - cx, z - cz) < 11 || TRAIL.near(x, z).d < 2 ? 'dirt' : 'grass'),
  colliders: L.cols, marks: L.marks,
  props: { hutdoor: { pos: [-0.7, cy, HUT[2]], size: [1.4, 2.2, 0.1] } },
  assets: ['assets/quest/ship.glb', 'assets/quest/hero/dolmen.glb', 'assets/quest/hero/camp.glb', 'assets/quest/hero/nature.glb', 'assets/quest/hero/leaves.webp'], env,
  emitters: [{ fx: 'falling_leaves', pos: [0, 24, -62], size: [36, 4, 36], color: '#a06a40', rate: 0.5 }],
  shots: [[8, 3.5, 44, 6, 2, 80], [-6, 18.5, -48, 0, 18.5, -76], [3, 17.6, -70, 0, 17.4, -80], [-12, 19, -72, 6, 17, -56], [-4, 5, 40, -8, 6, 20], [16, 14, 6, 0, 13, -16]],
  view: () => import('./wilds.view.js'),
  variants: {
    beach: { look: 'sea-dusk', ambience: 'beach', emitters: [], env: {
      sun: { ...SUN.beach, intensity: 4, color: '#ffb060' }, groundY: 0, shadowRange: 26,
      sky: { zenith: '#6a78c0', horizon: '#d8b8c0', ground: '#3a3a50', glow: '#ffa868', glowK: 0.8, clouds: 0.25, cloudLit: '#f8c0a8', cloudDark: '#8a88b0', intensity: 1.05 },
      fog: { color: '#b0a4bc', density: 0.0012, falloff: 0.03, sun: 0.5 }, ambient: { intensity: 1.05, color: '#a8a8c8', ground: '#8a6440' }, fill: 0.4, volumetrics: 0.5, rays: 0.4, wind: 1.2,
      grade: { exposure: 0.95, contrast: 1.1, saturation: 1.12, vignette: 0.32, toe: 0.05, shadows: [1.0, 0.99, 1.04], highlights: [1.1, 1.0, 0.9] } } },
    night: { look: 'campfire', ambience: 'campfire', emitters: [], env: {
      sun: { ...SUN.night, intensity: 0.5, color: '#8090c0', disc: 0 }, groundY: 16, shadowRange: 22,
      sky: { zenith: '#0a0e1c', horizon: '#1c2234', ground: '#0c0c10', glowK: 0.1, clouds: 0.3, cloudLit: '#3a4058', cloudDark: '#10141e', stars: 0.6, moon: 0, intensity: 1.0 },
      fog: { color: '#14161e', density: 0.012, falloff: 0.06, height: 14, sun: 0, max: 0.8 },
      ambient: { intensity: 0.85, color: '#5e6888', ground: '#3e3028' }, rim: { intensity: 0.5, color: '#ff9a50' }, fill: 0.3, bounce: 0.6, volumetrics: 0.4, rays: 0, wind: 0.5, lamps: 1.0, lampGlow: 0.6,
      grade: { exposure: 1.1, bloom: 0.08, contrast: 1.08, saturation: 0.9, vignette: 0.42, toe: 0.2, shadows: [0.97, 1.0, 1.06], highlights: [1.04, 1.0, 0.95] },
      autoExposure: { up: 0.6 },
      shotLight: { preset: 'fire', from: 'fire', color: '#ffa868', fill: 0.18, ev: -0.3 } } },
    morning: { look: 'morning', ambience: 'forest', env: {
      sun: { ...SUN.morning, intensity: 3.8, color: '#ffd8b0', disc: 0 }, groundY: 16,
      sky: { zenith: '#6a6a80', horizon: '#b0a0a0', ground: '#4a4038', glow: '#ffc890', glowK: 0.6, clouds: 0.8, cloudLit: '#c8b0a8', cloudDark: '#6a6474', intensity: 0.95, probe: 'overcast' },
      fog: { color: '#9a8880', density: 0.0025, falloff: 0.03, height: 14, sun: 0.6, start: 25, max: 0.6 },
      ambient: { intensity: 1.0, color: '#aaaab0', ground: '#76644c' }, rim: { intensity: 0.7, color: '#ffc890' }, fill: 0.35, bounce: 0.8, volumetrics: 0.6, rays: 0.3,
      grade: { exposure: 0.95, contrast: 1.12, saturation: 0.96, vignette: 0.34, shadows: [0.99, 1.0, 1.02], highlights: [1.02, 1.0, 0.97] } } },
  },
};
