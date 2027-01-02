// Act registry. Stages load eagerly (pure data); chapters load on demand.
import forest from './stages/forest.js';
import palace_hall from './stages/palace-hall.js';
export const stages = { 'forest': forest, 'palace-hall': palace_hall };
export const models = {};
export const chapters = {
  'diary': () => import('./diary.js'),
  'ambush': () => import('./ambush.js'),
  'teardrop': () => import('./teardrop.js'),
  'morning': () => import('./morning.js'),
  'factory': () => import('./factory.js'),
  'heist': () => import('./heist.js'),
  'potion': () => import('./potion.js'),
  'handsome': () => import('./handsome.js'),
  'impostor': () => import('./impostor.js'),
};
