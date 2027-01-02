// Routes each character to the module that builds it.
import { castInfo } from '../engine/vocab.js';
import { createCast as heroes } from '../heroes/index.js';
import { createCast as beasts } from '../beasts/index.js';
import { createCast as folk } from '../folk/index.js';
import { standIn } from './standin.js';

export async function createCast(R) {
  const safe = (name, make) => Promise.resolve().then(() => make(R, cast)).catch(e => { console.error(name, e); return {}; });
  const mods = {}, cast = {
    mods,
    owner: id => mods[castInfo(id)?.by] || {},
    async preload(ids) { const by = {}; for (const id of ids) { const c = castInfo(id); if (c) (by[c.by] ||= []).push(id); } await Promise.all(Object.entries(by).map(([k, l]) => Promise.resolve(mods[k]?.preload?.(l)).catch(e => console.error(k, e)))); },
    create(id, o = {}) { try { const f = cast.owner(id).create?.(id, o); if (f) return f; } catch (e) { console.error('cast', id, e); } return standIn(id, o); },
    prop: id => mods.folk?.prop?.(id) || mods.heroes?.prop?.(id) || mods.beasts?.prop?.(id) || null,
    crowd: (n, o) => mods.folk?.crowd?.(n, o),
    ready: () => Promise.all(Object.values(mods).map(m => m.ready?.())),
    trim() { for (const m of Object.values(mods)) m.trim?.(); },
  };
  // heroes first: it may publish shared helpers on cast.shared for folk and beasts.
  mods.heroes = await safe('heroes', heroes);
  [mods.beasts, mods.folk] = await Promise.all([safe('beasts', beasts), safe('folk', folk)]);
  return cast;
}
