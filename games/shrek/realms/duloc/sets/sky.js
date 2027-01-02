import { PI, set } from '../../swamp/kit/build.js';
import gen from '../gen/sky.js';

// Open sky over rolling country for the flight to DuLoc. The route runs north.
const route = [[0, 60, 300], [30, 70, 180], [-20, 55, 60], [20, 75, -60], [0, 65, -180], [0, 50, -300]];
export default set('duloc-sky', {
  light: 'sky_flight', amb: 'sky', bounds: [-400, -50, -500, 400, 300, 500], gen, layout: { route },
  terrain: { size: [1400, 1400], cell: 10, surface: 'grass', hills: { amp: 18, scale: 160, seed: 31 }, shapes: [{ flat: [0, -520, 90, 0], edge: 60 }, { path: [[-200, 600], [-80, 200], [60, 0], [-40, -250], [0, -450]], width: 30, edge: 40, y: -30, surface: 'sand' }] },
  water: [{ kind: 'river', y: -27, area: [-700, -700, 700, 700] }],
  nature: { biome: 'meadow', center: [0, 0], clear: 0, cover: false, trees: 0.5, grass: false, clutter: false, fx: false, plants: [{ kind: 'elm', area: [-300, -400, 300, 400], count: 160, scale: [2.5, 4], clump: 0.6, clumpSize: 80 }] },
  marks: { start: [0, 60, 300, PI] },
  env: { sun: { elevation: 14, azimuth: 200 }, wind: [2, 1], fog: { density: 0.0008 } },
  look: { glb: ['assets/duloc/sky.glb'] },
});
