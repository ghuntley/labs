// Act registry. sets load eagerly (pure data); chapters load on demand.
import _construct from './sets/construct.js';
import _dojo from './sets/dojo.js';
import _nebCore from './sets/neb-core.js';
import _nebQuarters from './sets/neb-quarters.js';
import _nebCockpit from './sets/neb-cockpit.js';
import { own } from './sets/own.js';
export const sets = { ...Object.fromEntries(own.map(s => [s.id, s])), 'construct': _construct, 'dojo': _dojo, 'neb-core': _nebCore, 'neb-quarters': _nebQuarters, 'neb-cockpit': _nebCockpit };
export const chapters = {
  'pod': () => import('./pod.js'),
  'neb': () => import('./neb.js'),
  'construct': () => import('./construct.js'),
  'dojo': () => import('./dojo.js'),
  'jump': () => import('./jump.js'),
  'red-dress': () => import('./red-dress.js'),
  'sentinel': () => import('./sentinel.js'),
  'cypher': () => import('./cypher.js'),
};
const model = n => () => import('./models.js').then(m => m[n]);
export const models = { tr_stool: model('stool'), tr_tray: model('tray'), tr_neb: model('neb'), tr_pad: model('pad'), tr_sentinel: model('sentinel') };
