// Act registry. Stages load eagerly (pure data); chapters load on demand.
import forest from './stages/forest.js';
import palace_hall from './stages/palace-hall.js';
import garden from './stages/garden.js';
import works from './stages/works.js';
import reception from './stages/reception.js';
import factory from './stages/factory.js';
import study from './stages/study.js';
import vault from './stages/vault.js';
import farm from './stages/farm.js';
import barn from './stages/barn.js';
import chamber from './stages/chamber.js';
import { MODEL_IDS } from './lib/models.js';

export const stages = Object.fromEntries([forest, palace_hall, garden, works, reception, factory, study, vault, farm, barn, chamber].map(s => [s.id, s]));
export const models = Object.fromEntries(MODEL_IDS.map(id => ['pot_' + id, () => import('./view/props.js').then(m => (V, p) => m.make(id, V, p))]));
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
