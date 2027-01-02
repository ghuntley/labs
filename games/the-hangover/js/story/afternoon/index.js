// Places load eagerly and hold plain data. Chapters load on demand.
export { places } from './places.js';
export const models = {};
export const chapters = {
  'jade': () => import('./jade.js'),
  'lockup': () => import('./lockup.js'),
  'trunk': () => import('./trunk.js'),
  'champ': () => import('./champ.js'),
  'tiger': () => import('./tiger.js'),
  'footage': () => import('./footage.js'),
};
