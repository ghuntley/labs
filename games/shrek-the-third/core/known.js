// The shared vocabulary plus whatever owners added in their extra.js files.
import * as V from './vocab.js';
import { EXTRA as gfx } from '../gfx/extra.js';
import { EXTRA as fx } from '../fx/extra.js';
import { EXTRA as world } from '../world/extra.js';
import { EXTRA as audio } from '../audio/extra.js';
import { EXTRA as play } from '../play/extra.js';
import * as beasts from '../beasts/meta.js';
import * as people from '../people/meta.js';

const all = [gfx, fx, world, audio, play, beasts.EXTRA || {}, people.EXTRA || {}];
export const KNOWN = {};
for (const k of ['LOOKS', 'MATERIALS', 'FX', 'EMITTERS', 'PROPS', 'HELD', 'THEMES', 'MUSIC', 'AMBIENCE', 'SFX', 'KITS', 'FOES', 'GAMES', 'BODY_FX', 'FACES', 'SURFACES']) KNOWN[k] = new Set([...V[k], ...all.flatMap(e => e[k] || [])]);
KNOWN.KITS.add('fight');
for (const e of all) {
  for (const [id, d] of Object.entries(e.CAST || {})) V.CAST[id] ||= d;
  for (const [id, l] of Object.entries(e.COSTUMES || {})) if (V.CAST[id]) for (const c of l) if (!V.CAST[id][3].includes(c)) V.CAST[id][3].push(c);
}
// Warns about ids nobody provides. Used by tests and tools.
export function checkIds(g) {
  const own = new Set(g.chapter?.custom || []), need = (k, id) => { if (id && !KNOWN[k].has(id) && !own.has(id)) g.warn(`unknown ${k} id ${id}`); };
  const wrap = (o, m, f) => { const orig = o[m].bind(o); o[m] = (...a) => { f(...a); return orig(...a); }; };
  wrap(g, 'fx', n => need('FX', n)); wrap(g, 'emit', n => need('EMITTERS', n)); wrap(g, 'sfx', n => need('SFX', n));
  wrap(g, 'music', n => need('MUSIC', n)); wrap(g, 'ambience', n => need('AMBIENCE', n)); wrap(g, 'look', n => typeof n === 'string' && need('LOOKS', n));
  wrap(g, 'game', n => need('GAMES', n)); wrap(g, 'kit', n => need('KITS', n)); wrap(g, 'possess', (a, o) => need('KITS', o?.kit));
  wrap(g, 'brawl', s => { need('KITS', s.kit); for (const f of [...(s.foes || []), ...(s.waves || []).flatMap(w => w.foes || [])]) need('FOES', f.type); });
  wrap(g, 'spawn', (id, c, at, o) => { const p = o || (at && !Array.isArray(at) ? at : {}); if (typeof p.held === 'string') need('HELD', p.held); else for (const h of Object.values(p.held || {})) need('HELD', h); need('FACES', p.face); });
  return g;
}
