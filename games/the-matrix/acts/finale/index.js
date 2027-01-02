// Act registry. sets load eagerly (pure data); chapters load on demand.
import _fin_city from './sets/fin-city.js';
import _fin_street from './sets/fin-street.js';
import _fin_subway from './sets/fin-subway.js';
import _fin_tenement from './sets/fin-tenement.js';
import _hotel from './sets/hotel.js';
import _sewer from './sets/sewer.js';
export const sets = { 'fin-city': _fin_city, 'fin-street': _fin_street, 'fin-subway': _fin_subway, 'fin-tenement': _fin_tenement, 'hotel': _hotel, 'sewer': _sewer };
// In a browser the shared view code arrives with the chapter, ahead of the first characters drawn.
const chapter = async load => { const [m] = await Promise.all([load(), typeof document !== 'undefined' ? import('./lib/stage.js').then(s => s.loadView()) : null]); return m; };
export const chapters = {
  'subway': () => chapter(() => import('./subway.js')),
  'chase': () => chapter(() => import('./chase.js')),
  'fire-escape': () => chapter(() => import('./fire-escape.js')),
  'the-one': () => chapter(() => import('./the-one.js')),
  'flight': () => chapter(() => import('./flight.js')),
};
export const models = {
  neb: () => chapter(() => import('./models.js')).then(m => m.neb),
  sentinel: () => chapter(() => import('./models.js')).then(m => m.sentinel),
};
