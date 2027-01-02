// sets load eagerly (pure data); chapters load on demand.
import s0 from './sets/bedroom.js';
import s1 from './sets/catacombs.js';
import s2 from './sets/courtyard.js';
import s3 from './sets/docks.js';
import s4 from './sets/hall.js';
import s5 from './sets/hut.js';
import s6 from './sets/library.js';
import s7 from './sets/memories.js';
import s8 from './sets/pond.js';
import s9 from './sets/rodeo.js';
import s10 from './sets/salon.js';
import s11 from './sets/sky.js';
import s12 from './sets/stretch.js';
import s13 from './sets/swamp.js';
import s14 from './sets/tavern.js';
import s15 from './sets/theatre.js';
import s16 from './sets/vestibule.js';
import s17 from './sets/woods.js';
import { MODEL_IDS } from './lib/model-ids.js';
import { clearStage } from './lib/dress.js';
const list = [['bedroom', s0], ['catacombs', s1], ['courtyard', s2], ['docks', s3], ['hall', s4], ['hut', s5], ['library', s6], ['memories', s7], ['pond', s8], ['rodeo', s9], ['salon', s10], ['sky', s11], ['stretch', s12], ['swamp', s13], ['tavern', s14], ['theatre', s15], ['vestibule', s16], ['woods', s17]];
export const sets = Object.fromEntries(list.map(([n, s]) => [s.id, { view: () => import(`./sets/${n}.view.js`), ...clearStage(s) }]));
// Crown props usable on any set: g.addProp(id, { model: 'c-name' }).
const load = name => async () => { const [{ modelCtx }, { makeProp }] = await Promise.all([import('./view/stage.js'), import('./view/models.js')]); return async (V, p) => { const o = makeProp(name, await modelCtx(V), p); await o.userData.ready; return o; }; };
export const models = Object.fromEntries(MODEL_IDS.map(n => ['c-' + n, load('c-' + n)]));
export const chapters = {
  'dinner-theatre': () => import('./dinner-theatre.js'),
  'royal-duties': () => import('./royal-duties.js'),
  'the-ball': () => import('./the-ball.js'),
  'frog-king': () => import('./frog-king.js'),
  'poisoned-apple': () => import('./poisoned-apple.js'),
  'farewell': () => import('./farewell.js'),
  'nightmare': () => import('./nightmare.js'),
  'baby-shower': () => import('./baby-shower.js'),
  'invasion': () => import('./invasion.js'),
  'gingy': () => import('./gingy.js'),
  'betrayal': () => import('./betrayal.js'),
  'go-go-away': () => import('./go-go-away.js'),
  'triplets': () => import('./triplets.js'),
};
