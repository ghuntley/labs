// Act registry. sets load eagerly (pure data); chapters load on demand.
import lafayette from './sets/lafayette.js';
import code from './sets/code.js';
import street from './sets/street.js';
import roofs from './sets/roofs.js';
import booth from './sets/booth.js';
import apartment from './sets/apartment.js';
import club from './sets/club.js';
import office from './sets/office.js';
import interrogation from './sets/interrogation.js';
import bridge from './sets/bridge.js';

export const sets = Object.fromEntries([lafayette, code, street, roofs, booth, apartment, club, office, interrogation, bridge].map(s => [s.id, s]));
export const chapters = {
  'trace': () => import('./trace.js'),
  'rooftops': () => import('./rooftops.js'),
  'white-rabbit': () => import('./white-rabbit.js'),
  'metacortex': () => import('./metacortex.js'),
  'interrogation': () => import('./interrogation.js'),
  'adams-street': () => import('./adams-street.js'),
  'red-pill': () => import('./red-pill.js'),
};
