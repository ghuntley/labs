// Places load eagerly and hold plain data. Chapters load on demand.
export { places } from './places.js';
export const models = {};
export const chapters = {
  'cold-open': () => import('./cold-open.js'),
  'fitting': () => import('./fitting.js'),
  'pickup': () => import('./pickup.js'),
  'road-trip': () => import('./road-trip.js'),
  'check-in': () => import('./check-in.js'),
  'rooftop': () => import('./rooftop.js'),
};
