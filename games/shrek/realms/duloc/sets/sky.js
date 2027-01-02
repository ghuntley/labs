import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, random, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/sky.js';

// Open sky over rolling country for the flight to DuLoc. The route runs north.
const route = [[0, 60, 300], [30, 70, 180], [-20, 55, 60], [20, 75, -60], [0, 65, -180], [0, 50, -300]];
export default set('duloc-sky', {
  light: 'sky_flight', amb: 'sky', bounds: [-400, -50, -500, 400, 300, 500], gen, layout: { route },
  terrain: { size: [1400, 1400], cell: 10, surface: 'grass', hills: { amp: 18, scale: 160, seed: 31 }, shapes: [{ flat: [0, -520, 90, 0], edge: 60 }, { path: [[-200, 600], [-80, 200], [60, 0], [-40, -250], [0, -450]], width: 30, edge: 40, y: -30, surface: 'sand' }] },
  water: [{ kind: 'river', y: -27, area: [-700, -700, 700, 700] }],
  nature: { theme: 'meadow', density: 0.3, plants: [grove('oak', 160, [-400, -400, 400, 450], { scale: [3, 5] }), grove('pine', 120, [-450, -400, 450, 450], { scale: [3, 5] })] },
  marks: { start: [0, 60, 300, PI] },
  env: { sun: { elevation: 14, azimuth: 200 }, wind: [2, 1], fog: { density: 0.0008 } },
  look: { glb: ['assets/duloc/sky.glb'] },
});
