// Pure data for the Lafayette: stairwell, eighth floor and what act 3 adds to room 1313.
import { cone, slab, all } from './util.js';

/** Secondary light shafts per set, most important first. See view/shafts.js. */
export const shafts = {
  stairs: [
    slab([-1.8, 4.9, -7.6], [0.6, 2, -6.6], 0.9, 1.0, 0xe8e4c4, 0.6, { soft: 0.6, far: 10 }),
    slab([-0.8, 14, -1.5], [-1.2, -6, -1.0], 0.8, 0.8, 0xf4f0d0, 0.8, { side: [1, 0, 0], falloff: 1.0, soft: 0.5, far: 40 }),
    slab([0.9, 14, 1.2], [1.1, -6, 1.6], 0.7, 0.9, 0xf4f0d0, 0.7, { side: [1, 0, 0], falloff: 1.0, soft: 0.5, far: 40 }),
    // Slanting through the gaps between boarded panes onto the landings.
    slab([-0.5, 9, -1.0], [-0.6, 2, -4.6], 0.9, 0.7, 0xe8e8c8, 0.7, { type: 'blinds', slats: 4, open: 0.6, falloff: 0.8, soft: 0.5, far: 16 }),
    slab([0.5, 11, 1.0], [0.2, 4, 4.6], 0.9, 0.7, 0xe8e8c8, 0.6, { type: 'blinds', slats: 4, open: 0.6, falloff: 0.8, soft: 0.5, far: 16 }),
    slab([0.3, 14, -0.2], [0.0, -6, 0.3], 0.5, 0.6, 0xf4f0d0, 0.6, { side: [1, 0, 0], falloff: 1.0, soft: 0.5, far: 40 }),
    cone([1.5, 7.1, 7.5], [1.5, 4, 7.5], 1.3, 0xc8d8b8, 0.3),
  ],
  eighth: [
    slab([-7, 3.6, 6], [-7.2, 0, 6.4], 1.0, 0.8, 0xe8e0c0, 0.6, { type: 'blinds', slats: 5, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    slab([-7.5, 3.6, -14], [-7.2, 0, -13.2], 1.0, 0.8, 0xe8e0c0, 0.6, { type: 'blinds', slats: 5, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    slab([-4, 3.6, -4], [-4.3, 0, -3.4], 0.9, 0.7, 0xd8dcc0, 0.4, { type: 'blinds', slats: 4, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    slab([6, 3.6, 6], [5.7, 0, 6.5], 0.9, 0.7, 0xd8dcc0, 0.4, { type: 'blinds', slats: 4, open: 0.6, side: [1, 0, 0], falloff: 0.8 }),
    ...[6, -4, -14].map(z => cone([0, 3.5, z], [0, 0, z], 1.3, 0xc8ccb0, 0.3)),
    cone([-12, 3.1, -12], [-12, 0, -12], 1.5, 0xd8e0c8, 0.3),
  ],
};

/** Adjustments to the shared automatic dressing (`env.dress`, see dress/README.md). */
export const dressing = {
  'btr-stairs': {
    avoid: ['extinguisher', 'fire_ext'],
    keepOut: [
      [-2.7, 1.8, -8.4, 2.7, 5.5, -5.7],           // the cat's room is dressed by hand
      [-0.9, 1.8, -5.7, 0.9, 3.5, -4.0],           // and the view into it stays open
    ],
  },
  'btr-eighth': {
    keepOut: [
      all([-9.9, -0.5, 6.4, -8.8, 3.7, 9.6]),      // the bricked window behind the drape
      all([-14.3, -0.5, -12.8, -13.2, 1.8, -11.2]), // the way into the wall
      [-8.2, -0.5, -14.2, -6.2, 1, -12.2],         // discarded coats
    ],
  },
};

/** Look laid over shared sets: less fill and bounce, deeper shadows, narrow exposure. */
export const mood = {
  lafayette: { vol: { density: 0.005, lights: 0.4 }, fog: { density: 0.002 }, key: 0.065, ev: [-1, 2], charLimit: 1.4, practical: 0.8, fill: { key: 0.08, rim: 0.3 }, ambient: { intensity: 0.2, fill: 0.1 }, gi: 0.5, vignette: 0.5, fxShare: 0.2,
    grade: { contrast: 1.2, teal: 1, strength: 0.8, balance: [0.88, 1.05, 0.98] } },
};
