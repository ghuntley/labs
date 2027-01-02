// The people roster. Each entry describes a biped for the shared builder in beasts/build.
import * as L from './cast/leads.js';
import * as R from './cast/royals.js';
import * as V from './cast/villains.js';
import * as S from './cast/school.js';
import * as E from './cast/extras.js';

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
for (const id of ['captain', 'raul', 'fiddlesworth']) def(id, E[id], { q: 0.65 });
for (const id of ['muffinman', 'farquaad']) def(id, E[id], { q: 0.75 }); // seen up close at giant scale
def('actor', E.actor, { q: 0.6, variants: c => (c === 'stagehand' ? 2 : 1) });
def('townsman', E.townsman, { q: 0.5, variants: c => ({ common: 5, noble: 4, fan: 5, herald: 1 }[c] || 2) });
def('townswoman', E.townswoman, { q: 0.5, variants: c => ({ common: 4, noble: 4, old: 2 }[c] || 1) });
def('child', E.child, { q: 0.5, variants: 3 });
