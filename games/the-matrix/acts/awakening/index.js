// Act registry. sets load eagerly (pure data); chapters load on demand.
import _lafayette from './sets/lafayette.js';
export const sets = { 'lafayette': _lafayette };
export const chapters = {
  'trace': () => import('./trace.js'),
  'rooftops': () => import('./rooftops.js'),
  'white-rabbit': () => import('./white-rabbit.js'),
  'metacortex': () => import('./metacortex.js'),
  'interrogation': () => import('./interrogation.js'),
  'adams-street': () => import('./adams-street.js'),
  'red-pill': () => import('./red-pill.js'),
};
