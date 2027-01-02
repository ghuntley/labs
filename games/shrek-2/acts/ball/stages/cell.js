// Inside the prison tower. A round shaft of radius 6, 14 m tall, with a barred grate overhead.
// The prisoners hang in chains before the flat north wall (z=-5). A deep arched window opens south
// onto the distant palace; its sill is at y=1.
import { B, inv, ring, N, S, E, W } from './geo.js';

export const CELL = { r: 6, h: 14, grate: 1.6, sill: 1, hang: 2.2 };

export default {
  id: 'bal-cell', lighting: 'dungeon', ambience: 'dungeon', floor: 0, surface: 'stone', bounds: [-8, -2, -8, 8, 20, 9],
  solids: [
    ...ring(0, 0, CELL.r, CELL.h, 28, { gaps: [[0, 0.3], [Math.PI, 0.75]] }),
    B(-6, 0, -6.5, 6, CELL.h, -4.6, { tag: 'back' }),
    // window bay
    B(-2.2, 0, 5.6, 2.2, CELL.sill, 7.4, { tag: 'sill' }), B(-2.2, 4.2, 5.6, 2.2, CELL.h, 7.4, { tag: 'wall' }),
    B(-3, 0, 5.4, -2, CELL.h, 7.4, { tag: 'wall' }), B(2, 0, 5.4, 3, CELL.h, 7.4, { tag: 'wall' }),
    inv(-2.2, 0, 7.4, 2.2, 5, 7.8),
    // ceiling around the grate
    B(-7, CELL.h, -7, 7, CELL.h + 0.5, -CELL.grate, { tag: 'ceiling' }), B(-7, CELL.h, CELL.grate, 7, CELL.h + 0.5, 7, { tag: 'ceiling' }),
    B(-7, CELL.h, -2, -CELL.grate, CELL.h + 0.5, 2, { tag: 'ceiling' }), B(CELL.grate, CELL.h, -2, 7, CELL.h + 0.5, 2, { tag: 'ceiling' }),
    // roof around the hatch, where the rescuers stand
    ...ring(0, 0, 5, 3, 12, { y: CELL.h + 0.5, extra: { hidden: true } }),
  ],
  marks: {
    start: [0, 0, 0, N], center: [0, 0, 0.5, N],
    hang_c: [0, CELL.hang, -4.1, S], hang_w: [-2.6, CELL.hang + 0.2, -3.9, S], hang_e: [2.2, CELL.hang + 1.1, -4.2, S],
    floor_c: [0, 0, -2.8, S], floor_w: [-2.6, 0, -2.4, 0.5], floor_e: [2.2, 0, -2.8, -0.5],
    window: [0, 0, 4.6, S], sill: [0.6, CELL.sill, 6.3, N], lock: [3.6, 3.4, -4.5, S],
    roof: [0, CELL.h + 0.5, 2.6, N], roof_w: [-2.6, CELL.h + 0.5, 0.5, E], roof_e: [2.6, CELL.h + 0.5, 0.5, W], roof_n: [0, CELL.h + 0.5, -2.6, S],
    scrawl: [-5.2, 0, 1.5, W],
  },
  props: {
    grate: { kind: 'grate', pos: [0, CELL.h, 0], size: [3.4, 0.2, 3.4], surface: 'metal' },
    chains: { kind: 'chains', pos: [0, 0, -4.2], size: [6, 6, 0.5], state: 0 },
    lockbox: { kind: 'lockbox', pos: [3.6, 3.2, -4.5], size: [0.6, 0.7, 0.3], state: 0 },
  },
  emitters: [{ fx: 'drip', pos: [-3, 10, 2], size: 3 }, { fx: 'dust_motes', pos: [0, 5, 0], size: [8, 8, 8] }, { fx: 'god_rays', pos: [0, 12, 0], size: 3 }],
  env: { interior: true, reverb: 'dungeon' },
  view: () => import('../view/cell.js'),
};
