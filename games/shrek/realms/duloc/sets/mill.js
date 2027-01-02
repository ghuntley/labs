import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/mill.js';

// The windmill on the hill above DuLoc. The mill stands west of a campfire; DuLoc lies far to the north.
const L = { mill: [-10, -4], fire: [2, 2], flowers: [[14, 14], [18, 8], [16, 20], [21, 15], [12, 20]], road: [[4, 60], [8, 40], [14, 24], [24, 6], [30, -14], [34, -40]], wood: [[-4, 14], [12, -8], [-14, 10], [8, 16]], rats: [[16, -4], [-2, -14], [20, 2], [-18, 4]] };
const terrain = { size: [400, 400], surface: 'grass', hills: { amp: 3, scale: 45, seed: 17 },
  shapes: [{ hill: [0, 0, 80, 14] }, { flat: [2, 4, 22, 12], edge: 20 }, { path: L.road, width: 4, edge: 4, surface: 'dirt' }, patch(2, 2, 4, 'dirt')],
  fn: (x, z, h) => h - Math.max(0, -z - 50) * 0.25 };
const avoid = [[-10, -4, 8], [2, 4, 16], [16, 14, 8], { path: L.road, w: 6 }];
const nature = { theme: 'windmill', biome: 'meadow', density: 1, avoid: [[-10, -4, 7], [2, 2, 6]], plants: [
  grove('birch', 26, [-50, -40, 50, 60], { avoid, gap: 6, scale: [1.1, 1.6] }), grove('oak', 40, [-120, -60, 120, 120], { avoid: [...avoid, [0, 5, 40]], gap: 10, scale: [1.3, 2] }),
  grove('flowers', 80, [-30, -20, 40, 40], { avoid: [[-10, -4, 7], [2, 2, 6]] }), { kind: 'grass', area: [-40, -30, 45, 50], density: 1 }, { kind: 'tall_grass', area: [-40, -30, 45, 50], density: 0.4 }] };
const Y = 12;
export default set('duloc-mill', {
  light: 'golden', amb: 'meadow', bounds: [-60, -20, -60, 70, 60, 70], terrain, nature, gen, layout: L,
  colliders: fence(6, 8, 40, 28),
  marks: {
    start: at(6, 30, 0, -10), view: at(6, -12, 20, -200), camp: at(2, 6, 2, 2), fire: at3(2, Y, 2),
    seatA: at3(0.6, Y, -0.6, 0.3), seatB: at3(3.2, Y, -0.7, -0.2), seatBy: at(2, 4.5, 2, 0), donkeySpot: at(5.5, 1, 2, 2), nap: at(6, 5, 2, 2),
    door: at(-4.2, -1.6, -10, -4), doorOut: mark(-4.4, -1.7, 1.18), listen: at(-4.6, -0.6, -6, -1.2), wall: at(-3.5, -6, 5, -6),
    flowers: at(15, 13, 18, 14), arrive: at(26, -4, 5, 0), meet: at(8, -2, 20, -4), groom: at(10.5, -2.4, 5, -2), away: at(4, 40, 4, 80),
    secret1: [-20, -12], secret2: [30, 20],
    ...Object.fromEntries(L.wood.map((p, i) => ['wood' + i, p])), ...Object.fromEntries(L.rats.map((p, i) => ['rat' + i, p])), ...Object.fromEntries(L.flowers.map((p, i) => ['flower' + i, p])),
  },
  env: { wind: [0.7, 0.3], sun: { elevation: 14, azimuth: 160 } },
  look: { glb: ['assets/duloc/mill.glb'] },
  variants: {
    sunset: { light: 'sunset', amb: 'campfire', env: { sun: { elevation: 7, azimuth: 110 }, wind: [0.5, 0.2] } },
    night: { light: 'moonlit', amb: 'campfire', env: { sun: { elevation: 35, azimuth: 60, intensity: 1.1 }, ambient: 1.0 }, emitters: [{ fx: 'fireflies', pos: [5, 14, 5], size: [30, 3, 30] }] },
    dawn: { light: 'sunrise', amb: 'meadow', env: { sun: { elevation: 9, azimuth: 120 } } },
  },
});
