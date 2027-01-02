// The people roster. Each entry describes a biped for the shared builder in beasts/build.
import * as L from './cast/leads.js';
import * as R from './cast/royals.js';
import * as K from '../beasts/build/kit.js';
import { peasant, kirtle } from './cast/common.js';

export const PEOPLE = {};
const def = (id, fn, o = {}) => { PEOPLE[id] = Object.assign(fn, { q: 0.7 }, o); };

def('artie', L.artie, { q: 1.0 });
def('charming', L.charming, { q: 1.0 });
for (const id of ['merlin', 'lillian', 'snow', 'cinderella', 'beauty', 'rapunzel', 'doris', 'mabel']) def(id, R[id], { q: 0.7 });
def('townsman', c => ({ build: K.build('man'), hair: { style: 'short', col: '#5a3a20' }, dress: K.wear(k => peasant(k)) }));
def('townswoman', c => ({ fem: 1, build: K.build('woman'), hair: { style: 'mane', col: '#7a4a20', len: 1.8 }, dress: K.wear(k => kirtle(k)) }));
