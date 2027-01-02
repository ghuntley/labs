import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, random, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/arena.js';

// The tournament arena. Clear floor of radius 18 around the origin; royal box to the north.
const r = random(3), seats = [];
for (let row = 0; row < 4; row++) for (let i = 0; i < 44; i++) {
  const a = (i / 44) * PI * 2 + row * 0.07, off = Math.abs(Math.atan2(Math.sin(a - PI), Math.cos(a - PI))), off2 = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  if (off < 0.28 || off2 < 0.16) continue;
  const d = 23.5 + row * 2.2 + r() * 0.3; seats.push([+(Math.sin(a) * d).toFixed(2), 3.2 + row * 1.3, +(Math.cos(a) * d).toFixed(2), +(a + PI).toFixed(2)]);
}
export default set('duloc-arena', {
  light: 'duloc_day', amb: 'crowd_arena', bounds: [-40, -2, -40, 40, 40, 50], floor: 0, surface: 'dirt', gen,
  colliders: fence(0, 0, 20.5, 32),
  marks: {
    start: mark(0, 16, NORTH), arena: at3(0, 0, 0, PI), center: mark(0, 0, NORTH), entry: mark(0, 18, NORTH),
    box: at3(0, 7, -22.5, 0), boxL: at3(-2.2, 7, -23, 0), boxR: at3(2.2, 7, -23, 0), below: mark(0, -12, NORTH),
    barrel: at(-13, 6, 0, 0), ring: mark(6, 4, 0), fan: at3(23.3, 3.2, 4, -1.7),
    ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['k' + i, at(Math.sin(i * 0.785 + 0.4) * 15, Math.cos(i * 0.785 + 0.4) * 15, 0, 0)])),
    ...Object.fromEntries(Array.from({ length: 6 }, (_, i) => { const a = PI + (i - 2.5) * 0.22 + (i > 2 ? 0.3 : -0.3); return ['x' + i, at3(Math.sin(a) * 21.6, 3.2, Math.cos(a) * 21.6, a + PI)]; })),
    secret: [15, 10],
  },
  props: {
    keg: { model: 'dl_keg', pos: [-15, 0, 6], yaw: 1.9, size: [3, 3.4, 3], solid: true, breakable: true, smashFx: 'ale_splash' },
    ...things('ch', [['chair', 10, -8, 0.4], ['chair', -9, -10, 1], ['chair', 12, 9, 2], ['chair', -6, 13, 0]].map(([m, x, z, y]) => [m, x, z, y, { wield: 'chair', solid: false, breakable: true }])),
    ...things('cr', [['crate', 16, -3, 0.3], ['barrel', -14, -8, 0], ['barrel', 4, 17, 0], ['crate', -17, 0, 0.5]].map(([m, x, z, y]) => [m, x, z, y, { breakable: true }])),
  },
  env: { sun: { elevation: 55, azimuth: 40 }, wind: [0.6, 0.2] },
  look: { glb: ['assets/duloc/arena.glb'], crowds: [{ id: 'crowd', kind: 'duloc', mood: 'cheer', spots: seats }], decals: [{ kind: 'footprints', pos: [3, 0.01, 3], size: 4 }, { kind: 'stain', pos: [-6, 0.01, -4], size: 3 }] },
  variants: { tourney: { props: { keg: null } } },
});
