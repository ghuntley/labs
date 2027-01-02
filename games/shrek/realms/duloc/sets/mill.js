import { PI, at, at3, dress, fence, footpath, glade, lane, mark, set, worn } from '../../swamp/kit/build.js';
import gen from '../gen/mill.js';

// The windmill on the hill above DuLoc. The mill stands west of a campfire; DuLoc lies far to the north.
const L = { mill: [-10, -4], fire: [2, 2], flowers: [[14, 14], [18, 8], [16, 20], [21, 15], [12, 20]], road: [[4, 60], [8, 40], [14, 24], [24, 6], [30, -14], [34, -40]], wood: [[-4, 14], [12, -8], [-14, 10], [8, 16]], rats: [[16, -4], [-2, -14], [20, 2], [-18, 4]] };
const terrain = { size: [400, 400], surface: 'grass', hills: { amp: 3, scale: 45, seed: 17 },
  shapes: [{ hill: [0, 0, 80, 14] }, { flat: [2, 4, 22, 12], edge: 20 }, { path: L.road, width: 4, edge: 4, surface: 'dirt' }],
  fn: (x, z, h) => h - Math.max(0, -z - 50) * 0.25 };
const nature = { biome: 'meadow', theme: 'meadow', center: [4, 6], clear: 24, trees: 1.2, backdrop: { kind: 'hills', open: PI - 0.14 },
  clearings: [glade(2, 4, 14, 0.4), glade(16, 14, 8), glade(14, -6, 12), { area: [-10, -200, 60, -20], mow: 0 }, lane(L.road, 10)],
  avoid: [[-10, -4, 6], [2, 1, 4]],
  paint: [worn(2, 2, 3.5), footpath([[-4, -1.5], [0, 1], [8, 2], [14, 24]], 1.5)],
  plants: [{ kind: 'birch', ring: [0, 10, 26, 50], count: 16, where: (x, z) => z > -10 }, { kind: 'sunflowers', disc: [24, 16, 5], density: 0.5, yaw: -1.2, soil: false }],
  items: dress([['sacks', -7, 2.5, 0.6], ['millstone', -12, 2.5, 0], ['wheel', -5.5, -9, 1.2], ['firewood', -1.5, 4.5, 0.8], ['bedroll', 6.5, 5.5, 1.2]]) };
const Y = 12;
export default set('duloc-mill', {
  light: 'golden', amb: 'meadow', bounds: [-60, -20, -60, 70, 60, 70], terrain, nature, gen, layout: L,
  colliders: fence(6, 8, 40, 28),
  marks: {
    start: at(6, 30, 0, -10), view: at(6, -12, 20, -200), camp: at(2, 6, 2, 2), fire: at3(2, Y, 2),
    seatA: at3(0.9, Y, -0.8, 0.35), seatB: at3(3.0, Y, -0.85, -0.35), seatBy: at(2, 4.5, 2, 0), donkeySpot: at(5.5, 1, 2, 2), nap: at(6, 5, 2, 2),
    door: at(-4.2, -1.6, -10, -4), doorOut: mark(-4.4, -1.7, 1.18), listen: at(-4.6, -0.6, -6, -1.2), wall: at(-3.5, -6, 5, -6),
    flowers: at(15, 13, 18, 14), arrive: at(26, -4, 5, 0), meet: at(8, -2, 20, -4), groom: at(10.5, -2.4, 5, -2), away: at(4, 40, 4, 80),
    secret1: [-20, -12], secret2: [30, 20],
    ...Object.fromEntries(L.wood.map((p, i) => ['wood' + i, p])), ...Object.fromEntries(L.rats.map((p, i) => ['rat' + i, p])), ...Object.fromEntries(L.flowers.map((p, i) => ['flower' + i, p])),
  },
  props: { sails: { ...gen.props.sails, scale: 0.8 } },
  env: { wind: [0.7, 0.3], sun: { elevation: 14, azimuth: 160 } },
  look: { glb: ['assets/duloc/mill.glb'] },
  variants: {
    sunset: { light: 'sunset', amb: 'campfire', env: { sun: { elevation: 7, azimuth: 110 }, wind: [0.5, 0.2] } },
    night: { light: 'moonlit', amb: 'campfire', env: { sun: { elevation: 35, azimuth: 60, intensity: 1.1 }, ambient: 1.0 }, emitters: [{ fx: 'fireflies', pos: [5, 14, 5], size: [30, 3, 30] }] },
    dawn: { light: 'sunrise', amb: 'meadow', env: { sun: { elevation: 16, azimuth: 120 }, fog: { density: 0.0015, sun: 0.5 }, mist: false, vol: 0.4, sat: 1.15, contrast: 1.1, bloom: 0.9 } },
  },
});
