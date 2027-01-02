// sets load eagerly (pure data); chapters load on demand.
import rodeo from './sets/rodeo.js';
export const sets = { rodeo };
export const models = {};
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
