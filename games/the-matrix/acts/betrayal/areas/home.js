// Pure data for the Oracle's apartment.
import { cone, slab, all } from './util.js';

/** Secondary light shafts per set, most important first. See view/shafts.js. */
export const shafts = {
  oracle: [
    // Shaded lamps in the waiting room, the ceiling light in the hall and daylight spilling into it.
    cone([3.6, 1.25, 2.6], [3.6, 0, 2.6], 0.8, 0xffd8a8, 0.9, { r0: 0.22, far: 9 }),
    slab([-2.8, 1.2, -2.9], [-3.8, 0.2, -5.3], 1.1, 1.8, 0xf4ecdc, 0.8, { soft: 0.7, aniso: 0.2, far: 9 }),
    cone([-5, 2.7, -4.4], [-5, 0, -4.4], 1.2, 0xf4e8d4, 0.7, { far: 9 }),
  ],
};

/** Adjustments to the shared automatic dressing (`env.dress`, see dress/README.md). */
export const dressing = {
  'btr-oracle': {
    // Tables and counters are already laid, and a second vase would confuse the one that breaks.
    density: 0.5, layers: { top: false }, avoid: ['umbrella_stand', 'vase', 'laundry_basket', 'picture', 'frame', 'radiator'],
    keepOut: [
      [-4.1, -0.5, 0.9, -1.6, 2.5, 3.1],           // the spoon boy's corner
      [1.0, -0.5, 0.6, 2.8, 2, 2.2],               // the floating blocks
      [1.0, -0.5, -7.8, 3.6, 2, -4.8],             // the Oracle's chair, the vase stand and Neo's mark
      all([2.1, 2.1, -5.0, 3.5, 2.7, -4.6]),       // the sign over the door
      all([-1.6, 1.2, -3.1, 1.6, 2.3, -2.7]),      // the relief and its sconces
    ],
  },
};

/** Look laid over shared sets: less fill and bounce, deeper shadows, narrow exposure. */
export const mood = {
};
