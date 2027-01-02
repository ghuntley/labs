import { NORTH, PI, SOUTH, at, dress, fence, footpath, glade, lane, local, mark, pillar, random, screen, set, trailway, worn } from '../kit/build.js';
import gen from '../gen/home.js';

// Shrek's swamp. The stump house stands north of a grassy yard crossed by worn paths; its door faces south (+Z).
const L = {
  house: [0, -15], outhouse: [-17, 0, 1.35], shower: [-15, 15, 1.0], basin: [-11.5, 18.5], mirror: [-12.6, 20.2, 2.4],
  pond: [25, 6, 12], easel: [11.5, 19, 2.6], chair: [-5.2, -5.6, 0.35],
  wall: [[-12, 8.5], [-5, 7.6], [3, 8.2], [12, 10.5]], land: [3, 24], arch: [0, -1], carriage: [-8, 14, 0.9], band: [10, 2, -1.4],
  path: [[3, 80], [-5, 60], [4, 44], [0, 30], [0, 14], [0, -6]],
  fires: [[-8, 5], [8, 4], [-4, 19], [7, 17]],
  tents: [[-12.5, 9, 1.5], [12, -5, -1.0], [-9, 25, 2.4], [13, 22, -2.2], [-11, -6, 1.0], [2, 28, 3.0], [15, 12, -1.6]],
  slide: [[-28, 3.6, -12.5], [-19, -0.2, -8]],
};
const [px, pz, pr] = L.pond;

const terrain = {
  size: [240, 240], surface: 'grass', hills: { amp: 1.8, scale: 30, seed: 11 }, rim: { height: 18, width: 50 },
  shapes: [
    { hill: [-2, 46, 18, 4] }, { hill: [-38, -22, 22, 6] }, { hill: [-29, -13, 13, 4.2] }, { hill: [34, -30, 24, 7] },
    { flat: [0, 6, 20, 0], edge: 14 }, { flat: [0, -15, 12, 0], edge: 8 }, { flat: [-16, 8, 8, 0], edge: 8 }, { flat: [2, 22, 10, 0], edge: 8 },
    ...trailway(L.path, 3.4, 2.5, 2.4),
    { hill: [px, pz, pr + 5, -2.4] }, { hill: [px + 10, pz + 13, 11, -2.2] }, { hill: [px + 7, pz - 15, 10, -2] },
    { hill: [-34, 30, 12, -2.2] },
  ],
  surfaceAt: (x, z) => (Math.hypot(x - px, z - pz) < pr + 3 ? 'mud' : null),
};

// The shower's slatted screen and frame block the camera.
const [sx, sz, syaw] = L.shower, inShower = (x, z) => local(sx, sz, syaw, x, z);
const screens = [2.2, 2.8, 3.4, 4.0].map(a => { const [x, z] = inShower(Math.sin(a) * 1.9, Math.cos(a) * 1.9); return screen(x, 0, z, 1.4, 2.3, 0.4, syaw + a); });
{ const [x, z] = inShower(-1.3, -0.6); screens.push(pillar(x, 0, z, 0.6, 4)); }
const cam3 = ([x, z], y) => [x, y, z];

const nature = {
  biome: 'swamp', center: [0, 6], clear: 10, trees: 0.7, cover: 0.7,
  clearings: [glade(0, -15, 13), glade(0, 5, 14), glade(2, 20, 12), glade(-16, 1, 6), glade(-13, 17, 7), glade(11, 19, 5), glade(-23, -10, 8), glade(4, 25, 8), glade(-13, 27, 4), lane(L.path, 9)],
  avoid: [[0, -15, 9], [0, 6, 9], [1, 18, 6], [-17, 0, 2.5], [-15, 15, 2.6], [11.5, 19, 1.8], [-5.2, -5.6, 1.6]],
  paint: [
    worn(0, -5, 4.5), worn(0.5, 3, 3, { k: 0.8 }), worn(1.5, 13, 3.2, { k: 0.7 }), worn(-14.5, 0.5, 2.2), worn(11, 19.5, 2, { k: 0.8 }),
    { layer: 'shore', disc: [-15, 15, 2.6], edge: 1.5 },
    footpath([[0, -3], [-7, -1], [-14, 0.5]]), footpath([[0, 5], [6, 6.5], [12, 6]]), footpath([[-14, 1], [-13, 8], [-14.5, 14]]), footpath([[-13, 16], [-10.5, 17.5]], 1.2),
    footpath([[1, 12], [6, 17], [10.5, 20]], 1.3), footpath([[-2, -3], [-9, -5], [-16, -6.5]], 1.3),
  ],
  plants: [
    { kind: 'swamp_tree', points: [[-24, -24], [20, -26], [-30, 4], [30, 26]], scale: [1.2, 1.5] },
    { kind: 'willow', points: [[36, -6], [22, 24]], scale: 1.2 },
    { kind: 'fern', ring: [0, 8, 13, 22], count: 30, clump: 0.6, scale: [0.6, 0.9], avoid: [[0, -15, 10]] },
    { kind: 'mushrooms', ring: [0, 6, 6, 16], count: 14 },
    { kind: 'tall_grass', ring: [1, 10, 7, 16], count: 60, clump: 0.65, variant: 0 },
    { kind: 'stump', points: [[-8.5, 12], [8, 24]] },
  ],
  items: dress([['stump_axe', 9.5, -6.5, 1], ['firewood', 10.5, -8, 0.4], ['pot', -8.6, -6.4, 0, 1.3], ['pot', -6.6, -8.4, 1, 1.1], ['driftwood', 13.5, 1.5, 0.6, 1.2], ['driftwood', -10, 22, 2], ['bucket', -12.6, 19.6, 0], ['sacks', 6.5, -7.2, 0.5], ['tools', -19, 3, 1], ['basket', -9.8, 19.8, 0, 1.2], ['planks', -20, -3, 0.7]]),
};

const marks = {
  start: at(0, 6, 0, -8), yard: at(0, 2, 0, -8), door: mark(0, -6.4, SOUTH), doorIn: mark(0, -7.2, NORTH), step: at(2.4, -4.6, 0, -6.6),
  window: at(4.8, -5.6, 4.4, -9),
  outhouse: at(-14.3, 0.6, -17, 0), outFront: mark(-14.4, 0.6, 1.35), outSide: at(-12.6, 3.2, -15.5, 0.3), outIn: mark(-16.9, 0, 1.35),
  shower: mark(-15, 15, 1.0), showerLever: at(-13.2, 16.4, -15, 15), basin: at(-10.6, 17.4, -11.5, 18.5), mirror: at(-11.6, 19.2, -12.6, 20.2),
  shore: at(12.2, 6, px, pz), pond: [px - 6, -1.35, pz, -1.9], pondEdge: at(12.5, 11, px, pz),
  easel: at(10.6, 20.6, 11.5, 19),
  gate: at(0, 30, 0, 0), rise: at(3, 44, 0, 0), far: at(-4, 58, 0, 0),
  mob: at(2, 14, 0, -8), mobSneak: at(2.4, 17.4, 2, 14), hide: at(-13, 27, 2, 14), creep1: at(-9, 23, 2, 14), creep2: at(-3, 22, 2, 14),
  wallW: at(-6, 5.6, -6, 9), wallE: at(5, 10.8, 5, 8), tugA: at(-1.5, 6.3, -1.5, 10), tugB: at(-1.5, 9.8, -1.5, 6),
  land: at(4, 25, -6, 6), landBy: at(-4, 12, 4, 25),
  altar: mark(0, 0.5, SOUTH), altarL: mark(-1.0, 0.8, 1.2), altarR: mark(1.0, 0.8, -1.2), dance: mark(0, 12, SOUTH), stage: at(8.5, 2.5, 0, 10),
  carriage: at(-5.6, 15.6, -8, 14), toss: mark(-4, 13, 0.9),
  slide: at(-16.5, -6.5, -27, -12), slideTop: [-27, 3.4, -12, 1.1], slideEnd: at(-16, -6.2, 0, 0),
  secret1: [-4, -28], secret2: [22, -14], secret3: [-25, 12],
  ...Object.fromEntries(L.fires.map(([x, z], i) => ['fire' + i, at(x * 0.72, z + (z > 10 ? -2.4 : 2.4), x, z)])),
};

const r = random(4);
const night = { light: 'swamp_night', amb: 'swamp_night', emitters: [{ fx: 'fireflies', pos: [0, 1.5, 5], size: [40, 3, 40] }, { fx: 'fireflies', pos: [px, 0.5, pz], size: [20, 2, 20] }, { fx: 'mist', pos: [px, -0.5, pz], size: [30, 2, 30] }] };

export default set('swamp-home', {
  light: 'swamp_day', amb: 'swamp_day', bounds: [-70, -10, -60, 70, 60, 80], terrain, nature, gen, layout: L,
  water: [{ kind: 'swamp', y: -0.75, area: [px - 18, pz - 27, px + 24, pz + 27] }, { kind: 'swamp', y: -0.75, disc: [-34, 30, 11] }],
  colliders: [...fence(0, 12, 50, 28), ...screens],
  marks,
  shots: {
    shower: { from: cam3(inShower(1.6, 4.6), 2.3), at: cam3([sx, sz], 2.1), fov: 46 },
    basin: { from: [-12.9, 2.1, 16.6], at: [-10.8, 1.75, 17.7], fov: 40 },
  },
  emitters: [],
  env: { wind: [0.6, 0.3], sun: { dir: [0.35, 0.85, 0.4] }, vol: 0.3, fog: { density: 0.005 }, mist: false },
  look: {
    glb: ['assets/swamp/home.glb'],
    shafts: [{ from: [8, 30, -2], to: [0, 0, -8], r: 5, intensity: 0.6, only: ['base', 'empty', 'party', 'wall'] }, { from: [-8, 26, 22], to: [-15, 0, 15], r: 2.5, intensity: 0.5, only: ['base'] }],
    decals: [{ kind: 'mud_splat', pos: [-14, 16], size: 3 }, { kind: 'footprints', pos: [1, 10], size: 2 }, { kind: 'puddle', pos: [-6, 10], size: 2.5 }, { kind: 'mud_splat', pos: [5, 4], size: 2 }],
  },
  variants: {
    night,
    wall: {},
    empty: { light: 'overcast', amb: 'swamp_day', emitters: [{ fx: 'falling_leaves', pos: [0, 6, 5], size: [30, 4, 30] }] },
    camp: { ...night, amb: 'crowd_small',
      look: { crowds: [{ id: 'camp', kind: 'fairytale', mood: 'idle', spots: Array.from({ length: 44 }, (_, i) => { const a = -1.5 + (i / 44) * 3 + r() * 0.1, d = 13 + r() * 9, x = Math.sin(a) * d, z = -2 + Math.cos(a) * d; return [x, 0, z, Math.atan2(-x, -6 - z)]; }) }] } },
    party: { light: 'golden', amb: 'party', env: { sun: { elevation: 22, azimuth: 40 } }, emitters: [{ fx: 'falling_petals', pos: [0, 6, 8], size: [24, 4, 24] }, { fx: 'motes_gold', pos: [0, 3, 8], size: [24, 5, 24] }],
      look: { crowds: [{ id: 'guests', kind: 'party', mood: 'dance', spots: Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * PI * 2, d = 11 + r() * 3, x = Math.sin(a) * d, z = 12 + Math.cos(a) * d * 0.8; return [x, 0, z, Math.atan2(-x, 12 - z)]; }).filter(([x, , z]) => z > 3 && Math.hypot(x + 8, z - 14) > 4 && Math.hypot(x - 10, z - 2) > 4) }] } },
  },
});
