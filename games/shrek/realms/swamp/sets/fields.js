import { set, at, mark, along, grove, patch, corridor, sprinkle, sow, inst, near, PI, NORTH, SOUTH } from '../kit/build.js';
import gen from '../gen/fields.js';

// Farmland on the road to the keep: sunflowers, an onion patch, corn stooks, then a ridge and standing stones.
const trail = [[0, 90], [4, 70], [-2, 50], [-6, 30], [0, 10], [6, -10], [4, -30], [-4, -50], [-6, -70], [0, -90], [2, -108]];
const hgt = i => (i < 6 ? 0 : (i - 5) * 2.2);
const L = { trail: trail.map(([x, z], i) => [x, hgt(i), z]), onions: [-6, 30], stones: [2, 11, -112], tree: [-14, -84] };
const terrain = {
  size: [260, 340], center: [0, -10], surface: 'grass', hills: { amp: 3, scale: 50, seed: 5 }, rim: { height: 20, width: 50 },
  shapes: [{ hill: [0, -115, 70, 12] }, { path: L.trail, width: 5, edge: 14, surface: 'dirt' }, { flatBox: [0, 60, 60, 70, 0], edge: 10 }, { flatBox: [2, -10, 50, 50, 0], edge: 10 },
    { path: L.trail.slice(0, 7), width: 4, edge: 3, surface: 'dirt' }, patch(0, 62, 26, 'dirt', { long: 0.1 }), patch(0, -10, 22, 'dirt', { long: 0.2 }), { flat: [2, -112, 9, 11], edge: 10 }],
};
const off = (x, z, w = 3.2) => near(x, z, trail) > w;
const sun = sprinkle(3, 800, [-20, 40, 20, 90], (x, z) => off(x, z) && Math.hypot(x + 6, z - 30) > 9);
const stooks = []; for (let i = -5; i <= 5; i++) for (let j = 0; j < 9; j++) { const x = i * 4.5 + (j % 2) * 2, z = 12 - j * 5; if (off(x, z, 4) && Math.abs(x) < 20) stooks.push([x, z]); }
const P = 'assets/swamp/props.glb';
export default set('swamp-fields', {
  light: 'meadow_day', amb: 'meadow', bounds: [-80, -10, -160, 80, 80, 130], terrain, gen, layout: L,
  nature: { theme: 'meadow', biome: 'meadow', density: 1, avoid: [[0, 62, 30], [0, -10, 26], [2, -112, 10]], plants: [
    grove('oak', 60, [-120, -170, 120, 150], { avoid: [[0, 60, 40], [0, -10, 36], [2, -112, 30], { path: trail, w: 12 }], gap: 10, scale: [1.3, 2] }),
    grove('flowers', 120, [-30, -120, 30, -40], { avoid: [{ path: trail, w: 3 }] }),
    grove('corn', 80, [-60, -40, -28, 20]), grove('wheat', 80, [28, -40, 60, 20]),
    { kind: 'grass', area: [-40, -140, 40, 100], density: 0.8 },
  ] },
  colliders: corridor([[0, 100], ...trail, [2, -124]], 16),
  marks: { start: at(0, 90, 4, 70), ...along('t', trail), onions: at(-6, 30, -10, 28), camp: at(2, -108, 2, -112), lieA: [0, 11, -110.5, 2.6], lieB: [4.2, 11, -110.5, -2.6], fire: [2, 11, -113, 0], secret1: [14, 60], secret2: [-16, -14] },
  emitters: [{ fx: 'butterflies', pos: [0, 2, 60], size: [20, 3, 30] }, { fx: 'pollen', pos: [0, 3, 40], size: [30, 5, 40] }],
  env: { wind: [0.8, 0.3], sun: { elevation: 50, azimuth: 40 } },
  look: { glb: ['assets/swamp/fields.glb'], inst: [inst(P, 'sw_tallflower', sow(sun, 1, [0.85, 1.2], 0.5), { thin: true }), inst(P, 'sw_stook', sow(stooks, 2, [1, 1.3]), { thin: true })] },
  variants: {
    sunset: { light: 'sunset', amb: 'meadow', env: { sun: { elevation: 6, azimuth: 200 }, wind: [0.6, 0.2] }, emitters: [] },
    night: { light: 'moonlit', amb: 'campfire', env: { sun: { elevation: 30, azimuth: 190 }, sky: { moonSize: 3 } }, emitters: [{ fx: 'fireflies', pos: [2, 13, -110], size: [20, 3, 20] }] },
    dawn: { light: 'sunrise', amb: 'meadow', env: { sun: { elevation: 10, azimuth: 150 } } },
  },
});
