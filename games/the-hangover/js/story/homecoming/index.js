// Places load eagerly and hold plain data. Chapters load on demand.
export const places = {};
export const models = {};
export const chapters = {
  'ransom': () => import('./ransom.js'),
  'blackjack': () => import('./blackjack.js'),
  'exchange': () => import('./exchange.js'),
  'found': () => import('./found.js'),
  'race-home': () => import('./race-home.js'),
  'wedding': () => import('./wedding.js'),
};
