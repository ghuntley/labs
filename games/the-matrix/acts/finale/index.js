// Act registry. sets load eagerly (pure data); chapters load on demand.
import _hotel from './sets/hotel.js';
import _sewer from './sets/sewer.js';
export const sets = { 'hotel': _hotel, 'sewer': _sewer };
export const chapters = {
  'subway': () => import('./subway.js'),
  'chase': () => import('./chase.js'),
  'fire-escape': () => import('./fire-escape.js'),
  'the-one': () => import('./the-one.js'),
  'flight': () => import('./flight.js'),
};
