// Places load eagerly and hold plain data. Chapters load on demand.
import { directed } from '../morning/cover.js';
import { cams } from './cams.js';
import { cuts } from './cuts.js';
export { places } from './places.js';
export const models = {};
const load = {
  'cold-open': () => import('./cold-open.js'),
  'fitting': () => import('./fitting.js'),
  'pickup': () => import('./pickup.js'),
  'road-trip': () => import('./road-trip.js'),
  'check-in': () => import('./check-in.js'),
  'rooftop': () => import('./rooftop.js'),
};
export const chapters = Object.fromEntries(Object.entries(load).map(([id, l]) => [id, directed(l, cams, cuts)]));
