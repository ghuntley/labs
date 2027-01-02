// Pure data for the TV repair shop and what act 3 adds to the ship's deck.
import { cone } from './util.js';

/** Secondary light shafts per set, most important first. See view/shafts.js. */
export const shafts = {
  tvshop: [
    cone([0, 3.0, 4], [0, 0, 4], 1.6, 0xffd9a0, 0.4, { r0: 0.25 }),
    cone([1.95, 1.4, 2.8], [1.95, 0.9, 2.8], 0.3, 0xffc890, 0.6, { r0: 0.08 }),
  ],
};

/** Adjustments to the shared automatic dressing (`env.dress`, see dress/README.md). */
export const dressing = {
  'btr-tvshop': {
    // Shelves and the pyramid are packed with sets already.
    layers: { top: false }, avoid: ['pc_tower', 'floppies', 'mug'],
    keepOut: [[-1.9, -0.5, 3.6, 1.9, 1.5, 5.1]],   // the counter with the phone
  },
};

/** Look laid over shared sets: less fill and bounce, deeper shadows, narrow exposure. */
export const mood = {
  'neb-core': { fill: { key: 0.1, rim: 0.3, color: '#e8ecec', rimColor: '#70c8d0' }, key: 0.05, ev: [1.3, 2.7], charLimit: 1.6, practical: 0.6, ambient: { intensity: 0.18, fill: 0.12 }, gi: 0.45, vignette: 0.5, fxShare: 0.3,
    grade: { contrast: 1.22, balance: [0.96, 1.05, 1.0], skin: 0.7, warm: 0, sat: 0.9, teal: 0.9 } },
};
