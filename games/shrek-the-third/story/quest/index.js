// sets load eagerly (pure data); chapters load on demand.
import ship from './sets/ship.js';
export const sets = { ship };
export const models = {};
export const chapters = {
  'worcestershire': () => import('./worcestershire.js'),
  'pep-rally': () => import('./pep-rally.js'),
  'shipwreck': () => import('./shipwreck.js'),
  'merlin': () => import('./merlin.js'),
  'fire-of-truth': () => import('./fire-of-truth.js'),
  'pirates': () => import('./pirates.js'),
  'body-swap': () => import('./body-swap.js'),
  'dressing-room': () => import('./dressing-room.js'),
  'jailbreak': () => import('./jailbreak.js'),
  'rescue': () => import('./rescue.js'),
  'showtime': () => import('./showtime.js'),
  'happily': () => import('./happily.js'),
};
