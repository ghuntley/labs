// Act registry. Stages load eagerly (pure data); chapters load on demand.
import court from './stages/court.js';
import moat from './stages/moat.js';
import isle from './stages/isle.js';
import cell from './stages/cell.js';
import bakery from './stages/bakery.js';
import tower from './stages/tower.js';
import road from './stages/road.js';
import { MODELS } from './lib/models.js';

export const stages = Object.fromEntries([court, moat, isle, cell, bakery, tower, road].map(s => [s.id, s]));
export const models = Object.fromEntries(Object.keys(MODELS).map(id => ['bal_' + id, () => import('./view/props.js').then(m => (V, p) => m.make(id, V, p))]));
export const chapters = {
  'eavesdrop': () => import('./eavesdrop.js'),
  'red-carpet': () => import('./red-carpet.js'),
  'knights': () => import('./knights.js'),
  'tea': () => import('./tea.js'),
  'jailbreak': () => import('./jailbreak.js'),
  'mongo': () => import('./mongo.js'),
  'siege': () => import('./siege.js'),
  'showdown': () => import('./showdown.js'),
  'midnight': () => import('./midnight.js'),
  'fiesta': () => import('./fiesta.js'),
};
