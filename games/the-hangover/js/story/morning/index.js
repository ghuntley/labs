// Places load eagerly and hold plain data. Chapters load on demand.
export { places } from './places.js';
const M = n => () => import('./arch/models.js').then(m => m[n]);
export const models = { 'mor-door': M('door'), 'mor-liftdoors': M('liftdoors'), 'mor-item': M('item'), 'mor-box': M('box'), 'mor-crane': M('crane'), 'fri-wedge': M('wedge') };
export const chapters = {
  'wake-up': () => import('./wake-up.js'),
  'clues': () => import('./clues.js'),
  'cruiser': () => import('./cruiser.js'),
  'hospital': () => import('./hospital.js'),
  'chapel': () => import('./chapel.js'),
};
