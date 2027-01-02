import { NORTH, PI, SOUTH, at, clamp, dress, fbm, fence, footpath, glade, lane, local, mark, mix, pillar, random, set, solid, trailway, worn } from '../kit/build.js';
import { spline } from '../../../engine/math.js';
import gen from '../gen/home.js';
import dressing from '../gen/homedress.js';
import thicket from '../gen/thicket.js';
import campGen from '../gen/camp.js';

// Shrek's swamp. The stump house stands north of a trodden yard; its door faces south (+Z).
// Outhouse and mud shower lie west, the pond east, and a split trunk carries a mud slide down the hill behind the pond.
const WATER = -0.55;
const SLIDE = [[16, 15, -44], [27, 13.6, -40], [37, 11.8, -30], [41, 10, -16], [40, 8.2, -2], [43, 6.4, 11], [40, 4.6, 23], [32, 3, 31], [23, 1.5, 32], [16.5, 0.25, 28.5]];
export const SLIDE_PATH = Array.from({ length: 46 }, (_, i) => spline(SLIDE, i / 45).map(v => +v.toFixed(2)));

const L = {
  house: [0, -15], outhouse: [-17, 0, 1.35], shower: [-15, 15, 1.0], basin: [-11.5, 18.5], mirror: [-12.6, 20.2, 2.4],
  pond: [25, 5, 11], water: WATER, easel: [12.5, 20.5, 2.6], chair: [-4.6, -6.2, 0.45],
  wall: [[-12, 8.5], [-5, 7.6], [3, 8.2], [12, 10.5]], land: [3, 24], arch: [0, -1], carriage: [-8, 14, 0.9], band: [10, 2, -1.4],
  path: [[3, 80], [-5, 60], [4, 44], [0, 30], [0, 14], [0, -6]],
  fires: [[7.6, -3.4], [-2.6, 8.6], [9.2, 16.6], [-15.6, 25.5], [-17.5, 9.6], [-14, -9]],
  // refugee tents: [x, z, yaw, kind] 0 ridge, 1 bell, 2 lean-to. The first ten ring the muster ground.
  tents: [[-5.8, 12.6, 2.6, 0], [5.0, 12.6, -2.66, 0], [-11.0, 9.6, 2.04, 0], [10.8, 11.6, -2.05, 1], [-11.4, 2.4, 1.69, 0], [10.6, 2.4, -1.7, 0], [-10.8, -3.8, 1.41, 1], [11.8, -6.5, -1.28, 0], [-5.6, 20.5, 2.25, 1], [5.8, 21, -2.17, 0], [-11.5, 24.5, 1.94, 2], [11.8, 20.5, -1.78, 0], [13.5, -12, -1.15, 1], [-21.5, 7.5, 1.64, 0], [-20.5, 20, 1.86, 1], [-5.5, 28.5, 2.14, 1], [5.8, 29, -2.05, 2], [10.5, 32, -1.93, 0], [-22, -6, 1.3, 0], [-24, 14, 1.65, 2], [-9.5, 34, 1.97, 0], [-16, 30.5, 1.84, 0]],
  // where squatters make trouble, facing the way in, and where Shrek addresses them: [x, z, yaw]
  gags: { straw: [-6.4, -0.8, 1.84], cauldron: [5.2, 1.2, -2.14], piper: [-6.6, 5.2, 1.83], dig: [7.0, 6.8, -1.83], muster: [0, -3.8, 0] },
  carts: [[-14.5, 5.6, 0.6], [9.6, 25.8, -2.4], [-20.5, 26, 2.2]],
  slide: SLIDE_PATH, wallow: [14.5, 27.5],
  signs: [[-3.4, 27, 0.3, 0], [3.8, 31.5, -0.35, 1], [7.6, 41, -0.5, 2], [-1.6, 50, 0.2, 4], [-4.6, 22.5, 0.5, 7], [5.2, 25.5, -0.6, 3], [0.6, 37, 0.1, 6]],
};
// The night the mob comes, trees close in round the clearing in front of the house. Shrek creeps round its west side.
export const NIGHT = L.night = {
  at: [1, 2], start: [-9.5, -3], hide: [-7.4, 3.6], creep: [[-7.4, 3.6], [-6.4, 6.6], [-4.4, 8.3], [-1.8, 8.6], [0.4, 7.9], [1.1, 6.9]], flee: 1.1,
  trees: [[-3.4, 13.2, 1.15], [3.6, 12.8, 1.3], [-9.2, 11.8, 1.0], [-12.8, 6.5, 1.1], [10.4, 0.5, 1.0], [11.5, -4.5, 0.8], [-13, -8.5, 0.9]],
  far: [[-0.5, 17.5, 1.0], [-6.8, 18, 0.9], [6.8, 17.5, 0.9], [-13.5, 14.5, 1.0], [-17, 9, 0.9], [1, 22, 1.1], [-10, 21, 1], [14, 17, 0.8]],
  bushes: [[0, 14.4, 1.7], [-6.3, 13.6, 1.6], [6.6, 14, 1.4], [-11.6, 10, 1.5], [-13.5, 3.5, 1.4], [11.4, 3.4, 1.3], [9.6, -2.4, 1.2], [-14.5, -5.5, 1.3], [0.5, 16, 2], [-4.5, 16, 2], [4.8, 15.6, 1.8]],
  screens: [[[-5.3, -1.5], [-5.5, 1.5], [-5.2, 4.2], [-4.2, 6.0]]],
  reeds: [[-7.2, -5.6, 2.0], [-8.6, -5.8, 1.8], [7.0, 1.5, 1.9], [7.6, 3.6, 2.1], [6.6, -1.5, 1.7], [-6.8, 10.8, 1.8], [0.5, 11.8, 1.6], [5.8, 11.2, 1.8], [-10.4, 9, 2]],
  stakes: [[[5.8, -3.5], [6.8, -1], [7.2, 2.5]], [[-1.5, 11.2], [1.8, 11.4]]],
  log: [[-1.8, 12], [2.4, 12.1]], stumps: [[6.6, 5.4], [-4.2, 11]],
};
const [px, pz, pr] = L.pond;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Signed distance outside the pond's wandering shore.
const pondEdge = (x, z) => {
  const a = Math.atan2(z - pz, x - px), wob = 1.6 * Math.sin(a * 3 + 1) + 1.0 * Math.sin(a * 5 + 2);
  const main = Math.hypot((x - px) / 1.05, (z - pz) / 0.95) - pr - wob * sm(0.5, 2.5, Math.abs(Math.atan2(Math.sin(a - PI), Math.cos(a - PI))) + 0.6);
  const back = Math.hypot(x - (px + 6), z - (pz - 14)) - 7, side = Math.hypot(x - (px + 9), z - (pz + 9)) - 6;
  return Math.min(main, back, side);
};
const marshEdge = (x, z) => Math.min(Math.hypot((x + 36) / 1.2, z - 30) - 10, Math.hypot(x + 30, z + 22) - 9) + 2 * fbm(x / 9, z / 9, 5, 2);

function shape(x, z, h) {
  // the pond shelves quickly to chest depth
  if (x > 4 && x < 50 && z < 30 && z > -25) { const e = pondEdge(x, z); if (e < 5) h = mix(h, mix(-2.05, WATER, sm(-4.5, 0, e)) + Math.max(0, e) * 0.16, sm(5, 1.5, e)); }
  if (x < -14) { const e = marshEdge(x, z); if (e < 5) h = mix(h, mix(-1.5, WATER, sm(-5, 0, e)) + Math.max(0, e) * 0.2, sm(5, 1.5, e)); }
  // a bank carries the slide
  if (x > 8 && z < 42 && z > -56) {
    let best = 1e9, y = 0, u = 0;
    for (let i = 1; i < SLIDE_PATH.length; i++) {
      const a = SLIDE_PATH[i - 1], b = SLIDE_PATH[i], dx = b[0] - a[0], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t);
      if (d < best) { best = d; y = mix(a[1], b[1], t); u = (i - 1 + t) / (SLIDE_PATH.length - 1); }
    }
    // bedded into the hill at the top and the foot; carried on trestles between
    if (best < 16) {
      const carry = Math.max(sm(0.3, 0.12, u), sm(0.8, 0.95, u)), bed = y - 0.75 - (1 - carry) * 8 - Math.max(0, best - 2.5) * 0.8;
      h = Math.max(h, bed); if (best < 6) h = Math.min(h, y - 0.7 + Math.max(0, best - 3) * 0.6);
    }
  }
  // mud wallow at the foot of the slide
  const w = Math.hypot(x - L.wallow[0], z - L.wallow[1]); if (w < 5) h = mix(-0.45, h, sm(1.8, 4.5, w));
  return h;
}

const terrain = {
  size: [240, 240], surface: 'grass', hills: { amp: 1.8, scale: 30, seed: 11 }, rim: { height: 18, width: 50 },
  shapes: [
    { hill: [-2, 48, 20, 5] }, { hill: [-40, -30, 24, 7] }, { hill: [26, -52, 30, 11] }, { hill: [62, -14, 24, 8] }, { hill: [58, 22, 18, 4] },
    { hill: [-30, 6, 12, 3.5] }, { hill: [-24, 40, 12, 3] }, { hill: [24, 46, 12, 3] },
    { flat: [0, 6, 17, 0], edge: 12 }, { flat: [0, -15, 14, 0], edge: 8 }, { flat: [-15, 10, 8, 0], edge: 8 }, { flat: [3, 22, 11, 0], edge: 8 },
    { hill: [-17.5, 0, 7, 0.7] }, { hill: [-9, -1, 5, 0.25] }, { hill: [9, 12, 5, 0.3] }, { hill: [-8, 12, 5, 0.3] },
    ...trailway(L.path, 3.4, 2.5, 2.6),
  ],
  fn: shape,
  surfaceAt: (x, z) => (pondEdge(x, z) < 2.5 || Math.hypot(x + 15, z - 15) < 2.5 || Math.hypot(x - 14.5, z - 27.5) < 3.5 ? 'mud' : Math.hypot(x, z + 3) < 6 ? 'dirt' : null),
};

const [sx, sz, syaw] = L.shower, inShower = (x, z) => local(sx, sz, syaw, x, z);
const [ox, oz, oyaw] = L.outhouse, inOut = (x, z) => local(ox, oz, oyaw, x, z);
const cam3 = ([x, z], y) => [x, y, z];
export const outAt = (x, y, z) => cam3(inOut(x, z), y + 0.64);
export const WATER_Y = WATER;
const [ex, ez, eyaw] = L.easel;
export const EASEL_YAW = eyaw + PI;
// In the easel's frame, whose board faces +z.
export const easelAt = (x, y, z) => cam3(local(ex, ez, EASEL_YAW, x, z), y);
const [mx, mz, myaw] = L.mirror;
export const mirrorAt = (x, y, z) => cam3(local(mx, mz, myaw, x, z), y);
export const showerAt = (x, y, z) => cam3(inShower(x, z), y);

// Great trees that close the clearing in.
const giants = solid('swamp_tree', [[-24, -22, 1.25], [19, -21, 1.3], [-9, -33, 1.4], [8, -34, 1.2], [-28, -8, 1.2], [-26, 10, 1.1], [-21, 25, 1.15], [-13, 36, 1.1], [15, 39, 1.2], [24, 40, 1], [30, -15, 1.1]], 1.1);
const [fx_, fz_] = inShower(-1.6, -0.9), screens = [pillar(fx_, 0, fz_, 0.5, 4)];

const keepClear = [[0, -15, 12], [-17, 0, 3], [-15, 15, 3], [12.5, 20.5, 2.5], [-12, 19.5, 2.5], [14.5, 27.5, 4]];
const nature = {
  biome: 'swamp', center: [0, 6], clear: 12, trees: 1.1, cover: 1,
  ground: { palette: 'swamp', path: { mat: 'path', tint: [1.05, 0.98, 0.9] }, bank: 0.45 },
  grass: { height: 0.55, density: 1.2, color: '#2c3c18', tip: '#7a8a40' },
  clearings: [glade(0, -15, 17), glade(0, 4, 17, 0.2), glade(-12, -6, 8, 0), glade(12, -4, 7, 0), glade(2, 19, 12, 0.2), glade(-15, 1, 6, 0.1), glade(-13, 17, 6.5, 0.2), glade(12, 21, 5), glade(14, 27, 6), glade(4, 26, 8), glade(-13, 27, 4), glade(px, pz, 12), lane(L.path, 10), lane(SLIDE, 20, 0)],
  avoid: [{ ellipse: [0, -15.5, 11, 8], bare: true }, { ellipse: [0, 2, 8, 10] }, [-10, -11, 3.5], [-17, 0, 2.2], [-15, 15, 2.4], [12.5, 20.5, 1.8], [-4.6, -6.2, 1.6], { path: SLIDE, width: 8 }, { disc: [12.5, 5, 4] }, { path: [[12, 5], [20, 5], [17, 11]], width: 9 }, { disc: [20, 5, 6] }, { disc: [20, 5, 4.5], bare: true }, { disc: [12, 26, 5], bare: true }, { disc: [-13.5, 0.8, 3.2], bare: true }],
  paint: [
    { layer: 'path', ellipse: [0.5, -5, 7.5, 4.5], edge: 3, rough: 1 }, worn(0.5, 2, 4, { k: 0.9 }), worn(1, 12, 3.6, { k: 0.85 }), worn(-4, 8, 2.5, { k: 0.7 }), worn(6, 16, 2.5, { k: 0.7 }),
    worn(-14, 0.6, 2.4), worn(12, 21.5, 2.6, { k: 0.9 }), worn(-11, 18, 1.8, { k: 0.8 }),
    { layer: 'shore', disc: [-15, 15, 2.8], edge: 1.5 }, { layer: 'shore', disc: [14.5, 27.5, 3.6], edge: 1.5 },
    footpath([[-2, -3], [-8, -1], [-14, 0.5]], 1.8), footpath([[0, 4], [6, 5.5], [13, 5]], 1.8), footpath([[-13.5, 1.5], [-12.5, 8], [-14, 14]], 1.5), footpath([[-13, 16], [-10.5, 17.5]], 1.3),
    footpath([[1, 12], [6, 17], [11.5, 21.5]], 1.6), footpath([[12.5, 8], [12, 14], [12, 20]], 1.5), footpath([[12, 23], [14, 26]], 1.8),
  ],
  plants: [
    giants.plant,
    { kind: 'swamp_tree', points: [[-34, -30], [0, -46], [-38, 14], [24, -26], [58, 4], [-4, 70], [26, 56], [-28, 52]], scale: [1.2, 1.6] },
    { kind: 'willow', points: [[31, 15], [28, -14], [-30, 24]], scale: 1.0 },
    { kind: 'fern', ring: [0, 8, 12, 24], count: 60, clump: 0.55, scale: [0.8, 1.3], avoid: keepClear },
    { kind: 'bush', ring: [0, 8, 17, 28], count: 26, clump: 0.5, scale: [0.9, 1.5], avoid: [...keepClear, { path: L.path, width: 9 }, { path: SLIDE, width: 14 }] },
    { kind: 'mushrooms', ring: [0, 6, 10, 18], count: 16, scale: [1.2, 2] },
    { kind: 'tall_grass', ring: [1, 10, 11, 22], count: 110, clump: 0.6, variant: 0, scale: [0.9, 1.4], avoid: [{ path: L.path, width: 8 }, [-13, 1, 4.5], [12, 22, 4]] },
    { kind: 'reeds', ring: [px, pz, 8, 16], count: 70, clump: 0.5, clumpSize: 6, scale: [0.8, 1.2] },
    { kind: 'cattail', ring: [px, pz, 8, 16], count: 30, clump: 0.55, clumpSize: 6 },
    { kind: 'lilypads', disc: [px, pz, 11], count: 26, maxDepth: 3 }, { kind: 'lilypads', ring: [19.5, 5, 4.6, 7], count: 16, maxDepth: 3, anywhere: true },
    { kind: 'flowers', disc: [0, 46, 16], count: 70, clump: 0.5, variant: 1, scale: [1, 1.5] },
    { kind: 'dandelions', disc: [0, 46, 16], count: 40, clump: 0.5 },
    { kind: 'stump', points: [[-9.5, 11.5], [9, 25.5]] },
    { kind: 'boulder', points: [{ at: [7.6, 37], scale: 1.1, yaw: 1 }], variant: 0, moss: 0.5 },
  ],
  shafts: 0, tint: '#e4dcc8',
  items: dress([['stump_axe', 10.5, -6, 1], ['firewood', 11.5, -7.5, 0.4], ['pot', -7.2, -6.6, 0, 1.3], ['driftwood', 14, -1, 0.6, 1.2], ['driftwood', -9, 23, 2], ['bucket', -13.2, 17.2, 0], ['tools', -19.5, 3.5, 1], ['basket', -9.8, 20.4, 0, 1.2], ['planks', -20.5, -3.5, 0.7]]),
};

const marks = {
  start: at(0, 6, 0, -8), yard: at(0, 2, 0, -8), door: mark(0, -6.4, SOUTH), doorIn: mark(0, -8.2, NORTH), step: at(2.4, -4.6, 0, -6.6),
  window: at(5.6, -6.2, 4.6, -10.2),
  outhouse: at(-14.3, 0.6, -17, 0), outFront: mark(-14.4, 0.6, 1.35), outSide: at(-12.6, 3.2, -15.5, 0.3), outIn: mark(-16.9, 0, 1.35),
  shower: mark(-15, 15, 1.0), showerLever: at(-13.2, 16.4, -15, 15), basin: at(-10.6, 17.4, -11.5, 18.5), mirror: at(-11.6, 19.2, -12.6, 20.2),
  shore: at(11.6, 5, px, pz), pond: [19, -1.95, 5, -1.9], pondEdge: at(13, 10, px, pz),
  easel: at(11.6, 22.1, 12.5, 20.5),
  gate: at(0, 30, 0, 0), rise: at(3, 44, 0, 0), far: at(-4, 58, 0, 0),
  mob: at(2, 14, 0, -8), mobSneak: at(2.4, 17.4, 2, 14), hide: at(-13, 27, 2, 14), creep1: at(-9, 23, 2, 14), creep2: at(-3, 22, 2, 14),
  wallW: at(-6, 5.6, -6, 9), wallE: at(5, 10.8, 5, 8), tugA: at(-1.5, 6.3, -1.5, 10), tugB: at(-1.5, 9.8, -1.5, 6),
  land: at(4, 25, -6, 6), landBy: at(-4, 12, 4, 25),
  altar: mark(0, 0.5, SOUTH), altarL: mark(-1.0, 0.8, 1.2), altarR: mark(1.0, 0.8, -1.2), dance: mark(0, 12, SOUTH), stage: at(8.5, 2.5, 0, 10),
  carriage: at(-5.6, 15.6, -8, 14), toss: mark(-4, 13, 0.9),
  slide: at(13.5, -4.5, 16, -8), slideTop: [...SLIDE_PATH[0], 1.9], slideEnd: at(12.2, 25.6, 8, 22),
  secret1: [-4, -28], secret2: [17, -12], secret3: [-23, 15],
  ...Object.fromEntries(L.fires.map(([x, z], i) => ['fire' + i, at(x * 0.72, z + (z > 10 ? -2.4 : 2.4), x, z)])),
};

export const CAMP = L.gags;
const r = random(4);
// Refugees packed round the muster ground and between the tents.
const [mx_, mz_] = L.gags.muster;
const ROOM = { straw: 1.9, cauldron: 1.7, piper: 1.7, dig: 2.1 };
const blocked = (x, z, pad = 0) => L.tents.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 2.6 + pad) || L.fires.some(([fx, fz], i) => Math.hypot(x - fx, z - fz) < (i < 4 ? 2.6 : 1.5) + pad)
  || L.carts.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2 + pad) || Object.entries(ROOM).some(([k, R]) => { const [gx, gz, gy] = L.gags[k], [ax, az] = local(gx, gz, gy, 0, 1.4); return Math.hypot(x - gx, z - gz) < R + pad || Math.hypot(x - ax, z - az) < 1.1 + pad; })
  || pondEdge(x, z) < 1.5 || Math.hypot(x + 17, z) < 3.5 || Math.hypot(x + 15, z - 15) < 3.5 || Math.hypot(x + 12, z - 19.5) < 3 || Math.hypot(x + 5, z + 5.5) < 3 || Math.hypot(x, z + 15) < 12.5;
const refugees = [];
const settle = (x, z, yaw, mood, gap = 0.8) => { if (refugees.some(q => Math.hypot(q[0] - x, q[2] - z) < gap)) return false; refugees.push([+x.toFixed(2), 0, +z.toFixed(2), +yaw.toFixed(2), ...(mood ? [mood] : [])]); return true; };
// the throng before the door, thickest at the front
for (let i = 0; i < 9000 && refugees.length < 120; i++) {
  const a = (r() - 0.5) * 2.4, d = 4.8 + Math.pow(r(), 1.6) * 9.5, x = mx_ + Math.sin(a) * d * 1.1, z = mz_ + Math.cos(a) * d;
  if (blocked(x, z)) continue;
  settle(x, z, Math.atan2(mx_ - x, mz_ - z) + (r() - 0.5) * 0.6, r() < 0.1 ? 'laugh' : undefined, 0.7 + (d - 4.8) * 0.03);
}
refugees.sort((p, q) => Math.hypot(p[0] - mx_, p[2] - mz_) - Math.hypot(q[0] - mx_, q[2] - mz_));
const front = refugees.slice(0, 24), behind = refugees.slice(24);
// seated round the fires
const far = [];
for (const [fx, fz] of L.fires.slice(0, 4)) { const a = Math.atan2(-fx, 6 - fz) + PI; for (const da of [-0.9, 0.9]) for (const o of [-0.45, 0.45]) { const b = a + da, x = fx + Math.sin(b) * 2.1 + Math.cos(b) * o, z = fz + Math.cos(b) * 2.1 - Math.sin(b) * o; if (settle(x, z, Math.atan2(fx - x, fz - z), o > 0 ? 'sit_laugh' : 'sit', 0.5)) far.push(refugees[refugees.length - 1]); } }
// knots of people along the lane and further out
for (let i = 0; i < 4000 && refugees.length < 200; i++) {
  const a = (r() - 0.5) * 3.6, d = 11 + r() * 17, x = Math.sin(a) * d * 0.8, z = 3 + Math.cos(a) * d;
  if (blocked(x, z, 0.5) || (Math.abs(x) < 1.6 && z > 8)) continue;
  const n = 2 + Math.floor(r() * 3), mood = r() < 0.25 ? 'dance' : r() < 0.4 ? 'laugh' : undefined;
  for (let k = 0; k < n; k++) { const b = k / n * 6.28 + r(); if (settle(x + Math.sin(b) * 0.75, z + Math.cos(b) * 0.75, b + PI, mood, 0.75)) far.push(refugees[refugees.length - 1]); }
}
const walks = [[[-1, 11], [0.6, 18], [0, 30]], [[1.2, 26], [-0.5, 16], [0.8, 10]], [[-13, 7.6], [-8.6, 8.2], [-7.5, 9]], [[8, 14.5], [1.5, 17], [-2, 17.5]]];
// Trodden bare where the camp stands.
const campGround = { ellipse: [0, 6, 13, 13] }, campLane = { path: [[0, 10], [0, 30]], width: 14 };
const campNature = { ...nature, fx: false, ground: { ...nature.ground, wet: 0.25 },
  clearings: [...nature.clearings, glade(0, 8, 16, 0), glade(-14, 16, 10, 0.1), lane([[0, 10], [0, 32]], 16, 0)],
  avoid: [...nature.avoid, { ...campGround, bare: true }, { ...campLane, bare: true }, ...L.tents.map(([x, z]) => ({ disc: [x, z, 3], bare: true }))],
  plants: nature.plants.filter(p => p.kind !== 'stump').map(p => (p.points || p.kind === 'reeds' || p.kind === 'cattail' || p.kind === 'lilypads' ? p : { ...p, avoid: [...(p.avoid || []), campGround, campLane, ...L.tents.map(([x, z]) => [x, z, 3.5])] })),
  paint: [...nature.paint, { layer: 'path', ellipse: [0, 5, 12, 11], edge: 3, rough: 1, k: 1 }, { layer: 'path', disc: [CAMP.cauldron[0], CAMP.cauldron[1], 3.5], edge: 2, rough: 1, k: 1 }, { layer: 'path', ellipse: [0, 18, 9, 9], edge: 3, rough: 1, k: 0.9 }, { mat: 'mud', ellipse: [1, 6, 5, 4], edge: 3, rough: 1, k: 0.35 }],
  items: [...nature.items.filter(i => !['stump_axe', 'firewood', 'basket', 'driftwood'].includes(i.id)), ...dress([['straw_pile', -8.6, 1.6, 0.4], ['sacks', 7.6, 14.0, 1], ['firewood', 9.6, -1.0, 1.2], ['rope_coil', 2.4, 14.5, 0], ['barrels', -8.6, 19.5, 0.5], ['crates', 3.4, 24.8, 2], ['basket', -2.6, 15.2, 0], ['cookpot', -9.4, 17.4, 1], ['veg_crate', -8.4, 15.6, 0.3], ['dishes', 7.4, 15.6, 0]])] };
const night = { light: 'swamp_night', amb: 'swamp_night', emitters: [{ fx: 'fireflies', pos: [0, 1.5, 5], size: [40, 3, 40] }, { fx: 'fireflies', pos: [px, 0.5, pz], size: [20, 2, 20] }, { fx: 'mist', pos: [px, -0.3, pz], size: [30, 2, 30] }] };

export default set('swamp-home', {
  light: 'swamp_day', amb: 'swamp_day', bounds: [-70, -10, -60, 70, 60, 80], terrain, nature, gen: [{ ...gen, fx: gen.fx.map(f => (f.fx === 'chimney' ? { ...f, scale: 0.6, rate: 0.6, color: '#8a8680' } : f)) }, dressing, thicket, campGen], layout: L,
  water: [{ kind: 'swamp', y: WATER, area: [px - 18, pz - 26, px + 22, pz + 20], shallow: '#56683a', deep: '#1a3028', clarity: 0.55, scum: 0.45, reflect: 0.6 }, { kind: 'swamp', y: WATER, disc: [-36, 30, 15] }, { kind: 'swamp', y: WATER, disc: [-30, -22, 12] }, { kind: 'mud', y: -0.12, disc: [14.5, 27.5, 3.4] }],
  colliders: [...fence(0, 12, 50, 28), ...screens, ...giants.colliders, { cyl: [7.6, -2, 37, 1.4, 10], surface: 'stone' }],
  marks,
  shots: {
    shower: { from: cam3(inShower(1.8, 4.8), 2.2), at: cam3([sx, sz], 2.0), fov: 46 },
    basin: { from: [-12.9, 2.1, 16.6], at: [-10.8, 1.75, 17.7], fov: 40 },
  },
  emitters: [],
  // Daylight falls through gaps in a closed canopy onto the house and the places Shrek uses.
  ownEnv: true,
  env: { wind: [0.6, 0.3], sun: { elevation: 66, azimuth: 22, intensity: 6.2, color: '#ffe4b4' }, canopy: { shade: 0.9, open: 0.1, size: 14 }, dapple: 0.15,
    ambient: { sky: '#84908a', ground: '#403a2a', intensity: 0.6 }, exposure: 0.95, key: 0.075, ev: [-0.6, 0.45], sat: 0.92, contrast: 1.26, vignette: 0.45, grade: { gain: [0.98, 1, 1.07] },
    fog: { color: '#2a3028', density: 0.005, sun: 0.4 }, sky: { zenith: '#3c4438', horizon: '#70705c', glow: '#c8b890', clouds: 0 }, vol: 0.3, shafts: 0.8 },
  look: {
    glb: ['assets/swamp/home.glb', 'assets/swamp/homedress.glb', { path: 'assets/swamp/canopy.glb', not: ['wall', 'party'] }, { path: 'assets/swamp/thicket.glb', only: ['night'] }],
    pools: [[1, -13, 13, 0.5], [-7, -10, 9, 0.4], [-15.5, 0.5, 12, 0.3], [-16, 15, 12, 0.25], [-11.5, 19.5, 9], [19.5, 5, 6, 0.3], [12.5, 22, 10, 0.25], [1, 10, 8, 0.4], [14.5, 27, 9], [2, 34, 9, 0.4], [2, 48, 11, 0.35], [-3, 60, 11],
      ...[7, 14, 21, 28, 35, 41].map(i => ({ at: SLIDE_PATH[i], r: 8, glow: i % 14 === 7 ? 0.4 : 0 }))],
    decals: [{ kind: 'mud_splat', pos: [-13.6, 16.2], size: 3 }, { kind: 'ogre_prints', pos: [1, 8], size: 2.4 }, { kind: 'puddle', pos: [-5, 9], size: 2.5 }, { kind: 'mud_splat', pos: [5, 3], size: 2 }, { kind: 'puddle', pos: [4, 18], size: 2 }, { kind: 'ogre_prints', pos: [-8, -1], size: 2.2, rot: 1.3 }],
  },
  variants: {
    // Deep blue dark, so that torches carry the scene.
    night: { ...night, nature: { ...nature, fx: false, ground: { ...nature.ground, wet: 0.45 }, paint: [...nature.paint, { mat: 'forest_floor', ring: [1, 5, 6.5, 16], edge: 3, k: 0.8, rough: 1 }] }, emitters: [{ fx: 'fireflies', pos: [px, 0.5, pz], size: [20, 2, 20], rate: 0.5 }, { fx: 'mist', pos: [px, -0.3, pz], size: [30, 2, 30] }],
      env: {sun: {elevation: 55, azimuth: 150, intensity: 1.0, color: '#8098c8'}, ambient: {sky: '#3a4a66', ground: '#14161a', intensity: 0.35}, exposure: 1.2, key: 0.03, ev: [-0.4, 0.3], contrast: 1.25, sat: 1.0, vignette: 0.5, canopy: {shade: 0.6, open: 0.25, size: 14}, dapple: 0.1, fog: {color: '#060a10', density: 0.01}, mist: {color: '#0a1018', density: 0.008, height: 1.2}, sky: {zenith: '#03060c', horizon: '#101a28', glow: '#30486a', clouds: 0.2}, vol: 0.15, shafts: 0.3, grade: {gain: [1, 1, 1], lift: [0, 0, 0]}, rig: false, charLight: 1.0, fill: 0.15, rim: {color: '#7a98d0', intensity: 0.4}, bloom: 1.0, halo: 0.3},
      look: { shotLight: {level: 3.2, color: '#ffc860', rimColor: '#7898d8', rim: 0.9, flicker: 0.4, play: 0.6, reach: 8, dist: 1.2, shadow: true, moods: {moon: {level: 2.6, color: '#a0b8e0', rimColor: '#b0c8f0', rim: 1.2, flicker: 0, reach: 0.1}}} } },
    wall: {},
    empty: { light: 'overcast', amb: 'swamp_day', emitters: [{ fx: 'falling_leaves', pos: [0, 6, 5], size: [30, 4, 30] }], look: { glb: ['assets/swamp/camp.glb'] } },
    // Firelight and lamplit tents in the dark.
    camp: { light: 'swamp_party', amb: 'crowd_small',
      env: {sun: {elevation: 50, azimuth: 150, intensity: 1.0, color: '#8098c8'}, ambient: {sky: '#4a5670', ground: '#2a2018', intensity: 0.45}, hdriMix: 0.2, exposure: 1.1, key: 0.03, ev: [-0.5, 0.2], contrast: 1.2, sat: 0.86, vignette: 0.45, fog: {color: '#0c0c10', density: 0.008}, mist: {color: '#16140f', density: 0.006, height: 1.5}, sky: {zenith: '#04060c', horizon: '#141420', glow: '#403020'}, vol: 0.15, shafts: 0.2, grade: {gain: [0.96, 1, 1.0], lift: [0, 0, 0]}, rig: false, charLight: 0.85, fill: 0.2, rim: {color: '#ffc890', intensity: 0.3}, bloom: 1.0, halo: 0.35, lamps: {intensity: 0.85, reach: 0.9, sat: 0.7}},
      nature: campNature,
      emitters: [{ fx: 'embers', pos: [0, 3, 8], size: [24, 5, 24], rate: 0.6 }],
      look: { glb: ['assets/swamp/camp.glb'], lightBudget: 4,
        crowds: [{ id: 'camp', kind: 'fairytale', mood: 'idle', spots: front, o: { seed: 5 }, live: { part: 0.9, sight: 0.75 } },
          { id: 'campBack', kind: 'fairytale', mood: 'idle', spots: behind, keep: 0.7, o: { seed: 8 }, lite: { lod: 1, shadows: false }, live: { part: 0.9, sight: 0.75 } },
          { id: 'campFar', kind: 'fairytale', mood: 'idle', spots: far, keep: 0.6, o: { seed: 3 }, lite: { lod: 1, shadows: false }, live: { part: 0.9, sight: 0.75, walks } }],
        shotLight: {level: 2.3, color: '#ffd09a', rimColor: '#ffc890', rim: 1.0, flicker: 0.35, play: 0.6, reach: 14, dist: 1.2, shadow: true},
        lights: [{ id: 'muster', pos: [2.6, 2.8, -1.2], color: '#ffb468', intensity: 22, range: 14, flicker: 0.6, halo: 0, priority: 3 }, { id: 'porch', pos: [-2.2, 2.6, -4.4], color: '#ffae60', intensity: 14, range: 12, flicker: 0.6, halo: 0, priority: 3 },
          { id: 'throng', pos: [1.2, 3.0, 4.5], color: '#ffae60', intensity: 18, range: 13, flicker: 0.5, halo: 0, priority: 2 }, { pos: [-4.4, 2.6, 1.6], color: '#ffae60', intensity: 14, range: 10, flicker: 0.5, halo: 0, priority: 2 }, { pos: [4.6, 2.6, 6.0], color: '#ffae60', intensity: 12, range: 10, flicker: 0.5, halo: 0 }, { pos: [0.5, 3.2, 19], color: '#ffae60', intensity: 16, range: 13, flicker: 0.5, halo: 0 }],
        decals: [{ kind: 'footprints', pos: [-2, 3], size: 3 }, { kind: 'straw', pos: CAMP.straw.slice(0, 2), size: 4.5 }, { kind: 'footprints', pos: [1, 9], size: 3, rot: 1 }, { kind: 'straw', pos: [7, 4], size: 3 }, { kind: 'straw', pos: [-7, 9], size: 3 }, { kind: 'scorch', pos: CAMP.cauldron.slice(0, 2), size: 3 }, { kind: 'mud_splat', pos: CAMP.dig.slice(0, 2), size: 4 }, { kind: 'footprints', pos: [0, -1], size: 3.5, rot: 2 }] } },
    party: { light: 'golden', amb: 'party', env: { sun: { elevation: 22, azimuth: 40 } }, emitters: [{ fx: 'falling_petals', pos: [0, 6, 8], size: [24, 4, 24] }, { fx: 'motes_gold', pos: [0, 3, 8], size: [24, 5, 24] }],
      look: { crowds: [{ id: 'guests', kind: 'party', mood: 'dance', spots: Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * PI * 2, d = 11 + r() * 3, x = Math.sin(a) * d, z = 12 + Math.cos(a) * d * 0.8; return [x, 0, z, Math.atan2(-x, 12 - z)]; }).filter(([x, , z]) => z > 3 && Math.hypot(x + 8, z - 14) > 4 && Math.hypot(x - 10, z - 2) > 4) }] } },
  },
});
