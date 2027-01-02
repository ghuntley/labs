// Pure data for the wet wall, bathroom 608 and the basement.
import { cone, slab, all } from './util.js';

const B = 14;

/** Secondary light shafts per set, most important first. See view/shafts.js. */
export const shafts = {
  walls: [
    slab([0, 26.8, 0], [0, 6, 0], 1.0, 2.6, 0xe8ecd8, 0.35, { side: [1, 0, 0], falloff: 1.0, soft: 0.6, zone: 'shaft', far: 40 }),
    slab([4.6, B + 2.3, -3.8], [4.3, B + 0.2, 0.5], 1.5, 1.6, 0xfff4dc, 0.5, { type: 'blinds', slats: 2, open: 0.92, panes: 2, zone: 'bath' }),
    slab([0, 4.5, 0], [0.2, 0, 0.2], 1.3, 3.6, 0xb8d0c8, 0.35, { side: [1, 0, 0], soft: 0.6, zone: 'base' }),
    cone([6, 3.75, 0], [6, 0, 0], 1.8, 0xe0c8a0, 0.4, { r0: 0.22, zone: 'base' }),
    cone([-5, 3.75, 5], [-5, 0, 5], 1.8, 0xd8d0b0, 0.4, { r0: 0.22, zone: 'base' }),
    ...[20.5, 12.5].map((y, i) => slab([0.75, y, i ? 0.8 : -0.8], [-0.6, y - 0.7, i ? 0.5 : -0.5], 1.2, 1.2, 0xe8dcc0, 0.5, { type: 'holes', grid: [8, 8], fill: 0.3, zone: 'shaft', far: 8 })),
  ],
};

/** Adjustments to the shared automatic dressing (`env.dress`, see dress/README.md). */
export const dressing = {
  'btr-walls': {
    avoid: ['suitcase', 'extinguisher', 'fire_ext'],
    // Nodes that the script hides, shows or moves.
    dynamic: ['cutaway', 'section', 'breach', 'lathmid', 'fg_pipes', 'fg_wall', 'fg_back'],
    keepOut: [
      [-1.1, 4.6, -2.4, 0.7, 27.2, 2.4],           // climbers fill the shaft
      all([0.5, 13.9, -2.1, 1.1, 17.7, 2.1]),      // the plaster that breaks
      all([-7.4, -0.5, 4.6, -5.6, 1, 6.4]),        // the drain grate
    ],
  },
};

/** Look laid over shared sets: less fill and bounce, deeper shadows, narrow exposure. */
export const mood = {
};
