// Act registry. sets load eagerly (pure data); chapters load on demand.
import office from './sets/gov-office.js';
import lobby from './sets/gov-lobby.js';
import shaft from './sets/gov-shaft.js';
import roof from './sets/gov-roof.js';
import air from './sets/gov-air.js';

export const sets = { 'gov-office': office, 'gov-lobby': lobby, 'gov-shaft': shaft, 'gov-roof': roof, 'gov-air': air };
export const chapters = {
  'plan': () => import('./plan.js'),
  'lobby': () => import('./lobby.js'),
  'bullet-time': () => import('./bullet-time.js'),
  'helicopter': () => import('./helicopter.js'),
};
export const models = {
  b212: () => import('./view/models.js').then(m => m.b212),
  'rescue-kit': () => import('./view/models.js').then(m => m.kit),
};
