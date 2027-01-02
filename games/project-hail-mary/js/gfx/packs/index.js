import * as cast from './cast.js';
import * as ship from './ship.js';
import * as play from './play.js';
import * as creature from './creature.js';
import * as earth from './earth.js';
import * as space from './space.js';
import { loadModels } from '../models.js';

const AREAS = [cast, ship, play, creature, earth, space];
export async function loadPacks(q) {
  await loadModels('ships', 'gear', 'props');
  await Promise.all([loadModels(...AREAS.flatMap(a => a.PACKS)), ...AREAS.map(a => a.load(q))]);
}
