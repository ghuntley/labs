// Places load eagerly and hold plain data. Chapters load on demand.
export { places } from './places.js';
export const models = {
  'aft-door': () => import('./view/things.js').then(m => m.makeDoor),
  'aft-item': () => import('./view/things.js').then(m => m.makeItem),
  'aft-prop': () => import('./view/things.js').then(m => m.makeProp),
};
export const chapters = {
  'jade': () => import('./jade.js'),
  'lockup': () => import('./lockup.js'),
  'trunk': () => import('./trunk.js'),
  'champ': () => import('./champ.js'),
  'tiger': () => import('./tiger.js'),
  'footage': () => import('./footage.js'),
};
