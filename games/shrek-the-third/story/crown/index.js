// sets load eagerly (pure data); chapters load on demand.
import s0 from './sets/bedroom.js';
import s1 from './sets/docks.js';
import s2 from './sets/hall.js';
import s3 from './sets/hut.js';
import s4 from './sets/library.js';
import s5 from './sets/memories.js';
import s6 from './sets/pond.js';
import s7 from './sets/rodeo.js';
import s8 from './sets/salon.js';
import s9 from './sets/sky.js';
import s10 from './sets/stretch.js';
import s11 from './sets/swamp.js';
import s12 from './sets/tavern.js';
import s13 from './sets/theatre.js';
import s14 from './sets/woods.js';
import { MODEL_IDS } from './lib/model-ids.js';
const list = [['bedroom', s0], ['docks', s1], ['hall', s2], ['hut', s3], ['library', s4], ['memories', s5], ['pond', s6], ['rodeo', s7], ['salon', s8], ['sky', s9], ['stretch', s10], ['swamp', s11], ['tavern', s12], ['theatre', s13], ['woods', s14]];
export const sets = Object.fromEntries(list.map(([n, s]) => [s.id, { view: () => import(`./sets/${n}.view.js`), ...s }]));
// Crown props usable on any set: g.addProp(id, { model: 'c-name' }).
const load = name => async () => { const [{ modelCtx }, { MODELS }] = await Promise.all([import('./view/stage.js'), import('./view/models.js')]); return async (V, p) => { const o = MODELS[name](await modelCtx(V), p); await o.userData.ready; return o; }; };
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
