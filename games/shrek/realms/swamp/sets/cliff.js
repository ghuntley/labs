import { set, at, mark, along, grove, patch, corridor, fence, ghostPath, PI, NORTH, SOUTH } from '../kit/build.js';
import gen from '../gen/cliff.js';

// A forest trail climbs north to a rocky clifftop with a cave. The land falls away to the north (-Z).
const trail = [[0, 0, 90], [-6, 1, 72], [4, 2.5, 54], [8, 4, 36], [0, 5.5, 20], [0, 6, 6]];
const L = { trail, top: [0, 6, -4], cave: [-9, 6, -2, 1.4], fire: [3, 6, -6], pool: [16, 2, 50] };
const T2 = trail.map(([x, , z]) => [x, z]);
const terrain = {
  size: [300, 300], center: [0, 0], surface: 'grass', hills: { amp: 2, scale: 30, seed: 8 },
  shapes: [{ hill: [0, 20, 90, 6] }, { path: trail, width: 5, edge: 12, surface: 'dirt' }, { flat: [0, -4, 14, 6], edge: 6 }, { flat: [20, 50, 8, 1.6], edge: 6 }, { hill: [20, 50, 9, -2.6] }, { flat: [0, -4, 14, 6], edge: 5 }],
  fn: (x, z, h) => { const e = -20 - Math.abs(x) * 0.25 + Math.sin(x * 0.1) * 2; const k = Math.min(1, Math.max(0, (e - z) / 14)); return h + (-45 - h) * k * k * (3 - 2 * k) + (z > 110 ? (z - 110) * 0.4 : 0); },
};
const edge = Array.from({ length: 13 }, (_, i) => { const a = -2.2 + i * (4.4 / 12) + PI; return [Math.sin(a) * 15, -4 + Math.cos(a) * 15]; });
export default set('swamp-cliff', {
  light: 'forest_gold', amb: 'forest_day', bounds: [-60, -50, -60, 60, 60, 120], terrain, gen, layout: L,
  water: [{ kind: 'pond', y: 0.6, disc: [20, 50, 7] }],
  nature: { theme: 'forest', biome: 'forest', density: 1, avoid: [[0, -4, 15], [20, 50, 8]], plants: [
    grove('oak', 50, [-70, 8, 70, 130], { avoid: [[0, -4, 22], [20, 50, 10], { path: T2, w: 8 }], gap: 8, scale: [1.3, 2] }),
    grove('pine', 40, [-90, 0, 90, 130], { avoid: [[0, -4, 26], [20, 50, 12], { path: T2, w: 16 }], gap: 8, scale: [1.5, 2.5] }),
    grove('fern', 150, [-30, 10, 30, 100], { avoid: [[20, 50, 8], { path: T2, w: 3.5 }] }),
    grove('pine', 80, [-140, -145, 140, -60], { scale: [2.5, 4] }),
    { kind: 'grass', area: [-30, -18, 30, 100], density: 0.7 },
  ] },
  colliders: [...corridor([[0, 100], ...T2.slice(0, 5), [0, 12]], 11).slice(0, -1), ...ghostPath(edge)],
  marks: {
    start: at(0, 90, -6, 72), ...along('t', T2), top: at(0, 4, 0, -10),
    cave: at(-5.5, -1.4, -9, -2), caveIn: [-10.5, 6, -2.2, 1.4], caveBy: at(-4, 1.5, -8, -2),
    fire: [3, 6, -6, 0], lieA: [1.2, 6, -2.6, 0.3], lieB: [4.0, 6, -2.8, -0.2], edge: at(4, -14, 4, -40), sitA: [3, 6, -13, PI], sitB: [5, 6, -13, PI],
    boulder: at(-3, -9, -5, -11), wood1: [9, -4], wood2: [8, 6], wood3: [-6, 8], secret1: [12, 40], secret2: [11, -10],
  },
  env: { wind: [0.7, 0.2], sun: { elevation: 14, azimuth: 120 } },
  look: { glb: ['assets/swamp/cliff.glb'] },
  variants: {
    night: { light: 'moonlit', amb: 'campfire', env: { sun: { elevation: 16, azimuth: 185, intensity: 1.0 }, sky: { moonSize: 4, stars: 1, clouds: 0.1 }, ambient: 1.0 }, emitters: [{ fx: 'fireflies', pos: [0, 8, -4], size: [20, 3, 20] }] },
    dawn: { light: 'sunrise', amb: 'forest_day', env: { sun: { elevation: 10, azimuth: 200 } } },
  },
});
