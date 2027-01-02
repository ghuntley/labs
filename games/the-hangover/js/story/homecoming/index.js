// Places load eagerly and hold plain data. Chapters load on demand.
import { directed } from '../afternoon/lens.js';
export { places } from './places.js';
export const models = {};
const load = {
  'ransom': () => import('./ransom.js'),
  'blackjack': () => import('./blackjack.js'),
  'exchange': () => import('./exchange.js'),
  'found': () => import('./found.js'),
  'race-home': () => import('./race-home.js'),
  'wedding': () => import('./wedding.js'),
};
export const chapters = Object.fromEntries(Object.entries(load).map(([id, l]) => [id, directed(l)]));
