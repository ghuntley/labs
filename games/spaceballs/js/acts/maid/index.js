// Act: maid. Pure data and simulation only.
export { sets } from './sets.js';
export const models = {
  bigswitch: { size: [16, 24, 8], st: { sw: 0, glow: 0 }, marks: {} },
  truckstop: { size: [120, 40, 80], st: {}, marks: {} },
  farewell: { size: [120, 40, 1], st: { k: 0 }, marks: {} },
};
export const plays = {};
export const chapters = {
  metamorphosis: () => import('./metamorphosis.js').then(m => m.default),
  reverse: () => import('./reverse.js').then(m => m.default),
  infiltrate: () => import('./infiltrate.js').then(m => m.default),
  duel: () => import('./duel.js').then(m => m.default),
  countdown: () => import('./countdown.js').then(m => m.default),
  special: () => import('./special.js').then(m => m.default),
  fortune: () => import('./fortune.js').then(m => m.default),
  finale: () => import('./finale.js').then(m => m.default),
};
