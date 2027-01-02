// Act registry. sets load eagerly (pure data); chapters load on demand.
import _fin_city from './sets/fin-city.js';
import _fin_street from './sets/fin-street.js';
import _fin_subway from './sets/fin-subway.js';
import _fin_tenement from './sets/fin-tenement.js';
import _hotel from './sets/hotel.js';
import _sewer from './sets/sewer.js';
export const sets = { 'fin-city': _fin_city, 'fin-street': _fin_street, 'fin-subway': _fin_subway, 'fin-tenement': _fin_tenement, 'hotel': _hotel, 'sewer': _sewer };
export const chapters = {
  'subway': () => import('./subway.js'),
  'chase': () => import('./chase.js'),
  'fire-escape': () => import('./fire-escape.js'),
  'the-one': () => import('./the-one.js'),
  'flight': () => import('./flight.js'),
};
export const models = {
  neb: () => import('./models.js').then(m => m.neb),
  sentinel: () => import('./models.js').then(m => m.sentinel),
};
