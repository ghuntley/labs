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
import { dressSets } from './sets/dressing.js';

// set id -> [view module, ...models]
const VIEWS = { "lafayette": [ "lafayette", "lafayette", "lafayette_wings" ], "awk-street": [ "street", "street", "street_heart", "vehicles" ], "awk-roofs": [ "roofs", "roofs" ], "awk-booth": [ "booth", "booth", "vehicles" ], "awk-apartment": [ "apartment", "apartment" ], "awk-club": [ "club", "club" ], "awk-office": [ "office", "office" ], "awk-interrogation": [ "interrogation", "interrogation" ], "awk-bridge": [ "bridge", "bridge", "interrogation" ], "awk-code": [ "code" ] };
for (const d of [lafayette, code, street, roofs, booth, apartment, club, office, interrogation, bridge]) {
  const v = VIEWS[d.id]; if (!v) continue;
  d.assets = v.slice(1).map(n => `assets/awakening/${n}.glb`); d.view = () => import(`./view/${v[0]}.js`);
}
dressSets([lafayette, code, street, roofs, booth, apartment, club, office, interrogation, bridge]);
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
export const models = { awk303: () => import('./view/hotel303.js').then(m => m.dress) };
