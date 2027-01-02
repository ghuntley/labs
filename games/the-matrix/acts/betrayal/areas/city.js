// Pure data for the back alley, the drive, the tenement and the streets.
import { cone, slab, all } from './util.js';

const U = 12;

/** Secondary light shafts per set, most important first. See view/shafts.js. */
export const shafts = {
  alley: [
    // Daylight slanting over the low wall, and the lamp above the service door.
    slab([-6, 13, 5], [-10.5, 0, -2.5], 5, 3, 0xfff0d8, 0.5, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([9, 13, 5], [4.5, 0, -2.5], 4, 3, 0xfff0d8, 0.4, { soft: 0.8, falloff: 0.8, far: 60 }),
    cone([-1, 3.6, -4.3], [-1, 1.1, -3.9], 1.1, 0xffd9a0, 0.5),
  ],
  tenement: [
    slab([-10.9, 1.9, 3.0], [-4, 0.1, 3.1], 0.8, 1.0, 0xf0f8f0, 0.5, { type: 'blinds', slats: 2, open: 0.9, panes: 2 }),
    cone([-0.3, U + 2.6, 28.6], [-0.3, U, 28.6], 1.5, 0xf2f0d8, 0.35),
    ...[4, 8.5, 13, 17.5, 22, 26.5].map(z => cone([0, U + 2.6, z], [0, U, z], 1.1, 0xeef2dc, 0.25, { far: 16 })),
    slab([0, 2.9, 3.4], [0, 0, 3.4], 1.4, 0.3, 0xe4f0dc, 0.3, { spread: 3, soft: 0.8 }),
    cone([-0.5, U + 2.5, 31.5], [-0.5, U, 31.5], 1.0, 0xffd9a8, 0.4),
  ],
  streets: [
    slab([23, 16, -16], [17.5, 0, -20], 5, 4, 0xfff4e0, 0.45, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([44, 16, -31], [38, 0, -35.5], 5, 4, 0xfff4e0, 0.45, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([62, 16, -48], [57, 0, -52], 5, 4, 0xfff4e0, 0.45, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([-30, 16, -18], [-35, 0, -22], 5, 4, 0xfff4e0, 0.4, { soft: 0.8, falloff: 0.8, far: 60 }),
    slab([50, 16, -60], [44, 0, -64.5], 5, 4, 0xfff4e0, 0.4, { soft: 0.8, falloff: 0.8, far: 60 }),
  ],
};

/** Adjustments to the shared automatic dressing (`env.dress`, see dress/README.md). */
export const dressing = {
  'btr-alley': {
    keepOut: [
      [8.6, -0.5, -4.3, 11.2, 2, -2.4],            // the bin Cypher drops his phone into
      all([-1.8, 1, -5.8, -0.2, 3.5, -3.8]),       // the service door
    ],
  },
  // The street moves past the car.
  'btr-drive': false,
  'btr-tenement': {
    keepOut: [
      all([-1.3, -0.5, -2, 1.3, 2.8, 1.0]),        // lift cars
      all([-1.3, 11.5, -2, 1.3, 14.8, 1.0]),
      all([-1.8, 11.5, 29.9, 0.8, 14.8, 33.2]),    // the Oracle's door and what lies behind it
    ],
  },
  'btr-streets': {
    keepOut: [
      all([0.8, -1, 0.5, 3.2, 1, 2.5]),            // the manhole
      [3.2, -1, 0.8, 4.8, 1, 2.4],                 // and the low camera in front of it
    ],
  },
};

/** Look laid over shared sets: less fill and bounce, deeper shadows, narrow exposure. */
export const mood = {
};
