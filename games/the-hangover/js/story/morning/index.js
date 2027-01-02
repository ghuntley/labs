// Places load eagerly and hold plain data. Chapters load on demand.
import { directed } from './cover.js';
import { cams } from './cams.js';
import { cuts } from './cuts.js';
export { places } from './places.js';
const M = n => () => import('./arch/models.js').then(m => m[n]);
export const models = { 'mor-door': M('door'), 'mor-liftdoors': M('liftdoors'), 'mor-item': M('item'), 'mor-box': M('box'), 'mor-crane': M('crane'), 'fri-wedge': M('wedge') };
const load = {
  'wake-up': () => import('./wake-up.js'),
  'clues': () => import('./clues.js'),
  'cruiser': () => import('./cruiser.js'),
  'hospital': () => import('./hospital.js'),
  'chapel': () => import('./chapel.js'),
};
export const chapters = Object.fromEntries(Object.entries(load).map(([id, l]) => [id, directed(l, cams, cuts)]));
