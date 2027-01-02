// The districts of the journey, in the order they are first visited.
import { Builder } from './build.js';
import manor from './manor.js';
import estates from './estates.js';
import services from './services.js';
import highway from './highway.js';
import farm from './farm.js';
import crossing from './crossing.js';
import library from './library.js';
import wastes from './wastes.js';
import kingdom from './kingdom.js';
import city from './city.js';

export const WORLDS = { manor, estates, services, highway, farm, crossing, library, wastes, kingdom, city };
export const WORLD_IDS = Object.keys(WORLDS);
const cache = new Map();
export function buildWorld(id, o = {}) {
  const def = WORLDS[id]; if (!def) throw new Error('no district ' + id);
  if (!o.geo && cache.has(id)) return cache.get(id);
  const W = new Builder(id, { seed: WORLD_IDS.indexOf(id) * 101 + 7, ...o, geo: !!o.geo });
  W.name = def.name; W.look = def.look; W.music = def.music; W.amb = def.amb; W.env = def.env;
  def.build(W); W.finish();
  if (!o.geo) cache.set(id, W);
  return W;
}
