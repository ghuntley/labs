import { set, at, mark, fence, thing, things, grove, patch, PI, NORTH, SOUTH, random } from '../kit/build.js';
import gen from '../gen/home.js';

// Shrek's swamp. The stump house stands north of a wide dirt yard; its door faces south (+Z).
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
    { path: L.path, width: 3.4, edge: 2.5, surface: 'dirt' },
    patch(0, 0, 9, 'dirt', { long: 0.4 }), patch(1, 12, 7, 'dirt', { long: 0.5 }), patch(-14, 1, 3, 'dirt'), patch(11, 19, 3.5, 'dirt'), patch(-14, 16, 3, 'mud'),
    { hill: [px, pz, pr + 5, -2.4] }, { hill: [px + 10, pz + 13, 11, -2.2] }, { hill: [px + 7, pz - 15, 10, -2] },
    { hill: [-34, 30, 12, -2.2] },
  ],
  surfaceAt: (x, z) => (Math.hypot(x - px, z - pz) < pr + 3 ? 'mud' : null),
};

const avoid = [[0, -15, 12], [0, 4, 17], [2, 20, 13], [-17, 0, 5], [-14, 17, 6], [11, 19, 5], [px, pz, 13], [px + 10, pz + 13, 9], [px + 7, pz - 15, 8], [-34, 30, 10], [-23, -10, 8]];
const clear = [...avoid, { path: L.path, w: 5 }];
const nature = {
  theme: 'swamp', biome: 'swamp', density: 1, avoid,
  plants: [
    grove('swamp_tree', 50, [-85, -85, 85, 95], { avoid: clear, gap: 7, scale: [1.2, 2] }),
    grove('oak', 34, [-95, -95, 95, 100], { avoid: [...clear, [0, 5, 34]], gap: 9, scale: [1.4, 2.2] }),
    grove('willow', 10, null, { ring: [px + 4, pz, 16, 28], avoid: clear, gap: 7, scale: [1.1, 1.5] }),
    grove('reeds', 90, null, { ring: [px, pz, 9.5, 14], avoid: [[12, 6, 3], [11, 19, 4]] }),
    grove('cattail', 50, null, { ring: [px, pz, 10, 14], avoid: [[12, 6, 3], [11, 19, 4]] }),
    grove('lilypads', 36, null, { ring: [px, pz, 1, 8] }),
    grove('reeds', 40, null, { ring: [-34, 30, 6, 10] }),
    grove('fern', 160, [-50, -45, 50, 60], { avoid: clear }),
    grove('tall_grass', 220, [-45, -40, 45, 55], { avoid: clear }),
    grove('bush', 40, [-50, -45, 50, 60], { avoid: clear }),
    grove('mushrooms', 30, [-35, -35, 35, 40], { avoid: clear }),
    { kind: 'grass', area: [-50, -50, 50, 60], density: 0.8 },
  ],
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
  colliders: [...fence(0, 12, 50, 28)],
  marks,
  emitters: [{ fx: 'pollen', pos: [0, 3, 0], size: [30, 6, 30] }, { fx: 'gnats', pos: [px - 8, 0.5, pz], size: [6, 2, 6] }],
  env: { wind: [0.6, 0.3], sun: { dir: [0.35, 0.85, 0.4] } },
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
