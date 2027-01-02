// Places load eagerly and hold plain data. Chapters load on demand.
import { directed } from './lens.js';
export { places } from './places.js';
export const models = {
  'aft-door': () => import('./view/things.js').then(m => m.makeDoor),
  'aft-item': () => import('./view/things.js').then(m => m.makeItem),
  'aft-life': () => import('./view/life.js').then(m => m.life),
  'aft-prop': () => import('./view/things.js').then(m => m.makeProp),
};
const load = {
  'jade': () => import('./jade.js'),
  'lockup': () => import('./lockup.js'),
  'trunk': () => import('./trunk.js'),
  'champ': () => import('./champ.js'),
  'tiger': () => import('./tiger.js'),
  'footage': () => import('./footage.js'),
};
export const chapters = Object.fromEntries(Object.entries(load).map(([id, l]) => [id, directed(l)]));
