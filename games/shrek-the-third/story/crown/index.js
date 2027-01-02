// sets load eagerly (pure data); chapters load on demand.
import s0 from './sets/rodeo.js';
import s1 from './sets/theatre.js';
import { MODEL_IDS } from './lib/model-ids.js';
export const sets = Object.fromEntries([s0, s1].map(s => [s.id, s]));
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
