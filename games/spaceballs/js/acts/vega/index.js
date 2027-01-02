// Act: vega. Pure data and simulation only.
export { sets } from './sets.js';
export const models = {
  bigdryer: { size: [0.6, 0.6, 1.4], st: {}, marks: {} },
  campfire: { size: [1.2, 0.5, 1.2], ground: 1, st: {}, marks: {} },
  log: { size: [2, 0.4, 0.45], ground: 1, st: {}, marks: {} },
};
export const plays = {};
export const chapters = {
  crash: () => import('./crash.js').then(m => m.default),
  cassette: () => import('./cassette.js').then(m => m.default),
  campfire: () => import('./campfire.js').then(m => m.default),
  dinks: () => import('./dinks.js').then(m => m.default),
  temple: () => import('./temple.js').then(m => m.default),
  comb: () => import('./comb.js').then(m => m.default),
  training: () => import('./training.js').then(m => m.default),
  kidnap: () => import('./kidnap.js').then(m => m.default),
};
