// Places load eagerly and hold plain data. Chapters load on demand.
export const places = {};
export const models = {};
export const chapters = {
  'wake-up': () => import('./wake-up.js'),
  'clues': () => import('./clues.js'),
  'cruiser': () => import('./cruiser.js'),
  'hospital': () => import('./hospital.js'),
  'chapel': () => import('./chapel.js'),
};
