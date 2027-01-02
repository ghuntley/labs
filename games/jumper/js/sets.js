// Every place in the story.
import { Level } from './level.js';
import { SETS } from './sets/kit.js';
import './sets/homes.js';
import './sets/city.js';
import './sets/wild.js';
import './sets/travel.js';

export const SET_IDS = Object.keys(SETS);
export const hasSet = id => id in SETS;
export const setName = id => SETS[id]?.o.name || id;
const cache = new Map();
// Levels are shared; anything a scene changes on one is undone by reset().
export function level(id) {
  if (!cache.has(id)) { const s = SETS[id]; if (!s) throw new Error(`No such place: ${id}`); const L = new Level(id, s.o); s.build(L); cache.set(id, L.finish()); }
  return cache.get(id);
}
