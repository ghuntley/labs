// Act: city. Pure data and simulation only.
export { sets } from './sets.js';
export const models = {
  slab: { size: [1, 2.2, 1], ground: 1, st: { tilt: 0 }, marks: {} },
};
export const plays = {};
export const chapters = {
  dolls: () => import('./dolls.js').then(m => m.default),
  combination: () => import('./combination.js').then(m => m.default),
  disguise: () => import('./disguise.js').then(m => m.default),
  breakout: () => import('./breakout.js').then(m => m.default),
  rampage: () => import('./rampage.js').then(m => m.default),
};
