// The people roster. Each entry describes a biped for the shared builder in beasts/build.
import * as L from './cast/leads.js';
import * as R from './cast/royals.js';
import * as V from './cast/villains.js';
import * as S from './cast/school.js';
import * as K from '../beasts/build/kit.js';
import { peasant, kirtle } from './cast/common.js';

export const PEOPLE = {};
const def = (id, fn, o = {}) => { PEOPLE[id] = Object.assign(fn, { q: 0.7 }, o); };

def('artie', L.artie, { q: 1.0 });
def('charming', L.charming, { q: 1.0 });
for (const id of ['merlin', 'lillian', 'snow', 'cinderella', 'beauty', 'rapunzel', 'doris', 'mabel']) def(id, R[id], { q: 0.7 });
def('hook', V.hook, { q: 0.7 });
for (const id of ['evilqueen', 'rumple', 'stromboli', 'horseman', 'redhood']) def(id, V[id], { q: 0.65 });
def('witch', V.witch, { q: 0.6, variants: c => (c === 'hag' ? 3 : 1) });
def('pirate', V.pirate, { q: 0.55, variants: c => (c === 'deckhand' ? 3 : 2) });
def('knight', V.knight, { q: 0.55, variants: 2 });
def('dwarf', V.dwarf, { q: 0.6, variants: c => (c === 'evil' ? 3 : 1) });
for (const id of ['lancelot', 'bohort', 'gwen', 'tiffany', 'gary', 'xavier', 'principal', 'monitor']) def(id, S[id], { q: 0.6 });
def('student', S.student, { q: 0.5, variants: c => ({ boy: 4, girl: 4, jock: 3, cheer: 3, band: 2 }[c] || 1) });
def('townsman', c => ({ build: K.build('man'), hair: { style: 'short', col: '#5a3a20' }, dress: K.wear(k => peasant(k)) }));
def('townswoman', c => ({ fem: 1, build: K.build('woman'), hair: { style: 'mane', col: '#7a4a20', len: 1.8 }, dress: K.wear(k => kirtle(k)) }));
