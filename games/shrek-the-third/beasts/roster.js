// The beasts roster: ogres, fairy-tale creatures and animals. Each entry describes a biped or builds its own model.
import * as Q from './build/beasts.js';
import * as O from './cast/ogres.js';
import * as A from './cast/animals.js';
import * as T from './cast/toys.js';

export const BEASTS = {};
const def = (id, fn, o = {}) => { BEASTS[id] = Object.assign(fn || (() => ({})), o); };
const own = (id, make, o = {}) => def(id, null, { make, ...o });

def('shrek', O.shrek, { q: 1.1 });
def('fiona', O.fiona, { q: 1.05 });
def('puss', A.puss, { q: 1.05 });
def('baby', O.baby, { q: 0.6 });
def('pig', A.pig, { q: 0.8 });
def('wolf', A.wolf, { q: 0.85 });
def('mouse', A.mouse, { q: 0.7, variants: 3 });

own('gingy', T.gingy, { q: 0.9 });
own('gingerbread', T.gingerbread, { q: 0.7, variants: c => (c === 'kid' ? 4 : 1) });
def('pinocchio', T.pinocchio, { q: 0.8 });
def('cyclops', T.cyclops, { q: 0.8 });
def('cyclopskid', T.cyclopskid, { q: 0.7 });
def('tree', T.tree, { q: 0.8, variants: c => (c === 'plain' ? 3 : 1) });

own('donkey', Q.donkey, { q: 1.1 });
own('horse', Q.horse);
own('cat', Q.cat, { q: 0.8 });
own('critter', Q.critter, { q: 0.8 });
own('dragon', Q.dragon);
own('dronkey', Q.dronkey, { q: 0.8 });
own('harold', Q.frog);
own('frog', Q.frog, { q: 0.7 });
own('bird', Q.bird, { q: 0.8 });
