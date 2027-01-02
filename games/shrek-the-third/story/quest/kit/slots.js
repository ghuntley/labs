// The shared batched material holds a limited number of textures (32 on medium). When a set asks for
// more, its plainest and least used surfaces borrow a close neighbour or an untextured finish and keep
// their own colour. Pure logic.
import { MATS } from './mats.js';

// Untextured finishes of the shared kit cost no slot.
export const FLAT = new Set(['matte', 'satin', 'gloss', 'chrome', 'glow', 'flesh', 'gem', 'rubber', 'gilt']);
// Left free for held items and props that arrive later.
const RESERVE = 5;

// Smooth finishes with next to no texture.
const SMOOTH = { emissive: 'glow', mirror: 'chrome', glass: 'gloss', water: 'gloss', ceramic: 'gloss', wax: 'flesh', icing: 'flesh', parchment: 'satin' };
// Close neighbours, least noticeable first.
const NEAR = [
  ['copper', ['brass', 'gold']], ['brass', ['gold']], ['canvas', ['linen', 'sail']], ['sail', ['canvas', 'linen']], ['stucco', ['plaster']],
  ['wood_light', ['wood_fine', 'timber']], ['wood_fine', ['wood_light', 'timber']], ['leather', ['wood_fine', 'wood_light']],
  ['mud', ['dirt', 'forest_floor']], ['ash', ['dirt', 'forest_floor']], ['sand_wet', ['sand']], ['meadow', ['grass']], ['moss', ['grass', 'leaves']],
  ['castle_stone_mossy', ['castle_stone']], ['plaster_cracked', ['plaster', 'stucco']], ['deck', ['planks', 'planks_worn']], ['planks_worn', ['planks', 'deck']],
  ['terracotta', ['plaster', 'stucco']], ['shingles', ['roof_slate', 'roof_tile']], ['wood_carved', ['wood_panel', 'wood_fine']], ['wood_panel', ['wood_carved', 'planks']],
  ['stone_rough', ['castle_stone', 'rock']], ['rock', ['stone_rough', 'cliff']], ['flagstone', ['cobble']], ['velvet', ['linen', 'canvas']], ['linen', ['canvas', 'velvet']],
  ['wood_painted', ['plaster']], ['parquet', ['planks']], ['brocade', ['velvet']], ['wicker', ['hay']], ['planks', ['planks_worn', 'deck']],
];
const LATER = { marble: 'gloss', snow: 'satin', sand: 'matte', gingerbread: 'flesh', steel: 'chrome' };
const LAST = { stone: 'matte', wood: 'matte', ground: 'matte', paint: 'matte', foliage: 'matte', cloth: 'satin', soft: 'satin', polish: 'gloss', glass: 'gloss', metal: 'chrome' };
const last = id => LAST[MATS[id]?.kind] || 'matte';

export const room = slots => (slots ? Math.max(8, slots - RESERVE) : Infinity);

// area: Map(id -> square metres), shared: ids other geometry in the set already uses.
// Returns Map(id -> stand-in).
export function plan(area, slots, shared = new Set()) {
  const fold = new Map(), live = new Set([...shared, ...area.keys()].filter(id => !FLAT.has(id))), max = room(slots);
  const over = () => live.size > max, free = id => live.has(id) && !shared.has(id);
  const move = (id, to) => { live.delete(id); fold.set(id, to); for (const [k, v] of fold) if (v === id) fold.set(k, to); };
  const bySize = ids => ids.filter(free).sort((a, b) => area.get(a) - area.get(b));
  for (const id of bySize(Object.keys(SMOOTH))) if (over()) move(id, SMOOTH[id]);
  for (const limit of [40, 400, Infinity]) {
    for (const [id, to] of NEAR) {
      if (!over()) return fold;
      if (!free(id) || area.get(id) > limit) continue;
      const pick = to.find(t => live.has(t) && (shared.has(t) || area.get(t) >= area.get(id)));
      if (pick) move(id, pick);
    }
    for (const id of bySize(Object.keys(LATER))) if (over() && area.get(id) <= limit) move(id, LATER[id]);
  }
  for (const id of bySize([...live])) if (over()) move(id, last(id));
  return fold;
}

// Stand-in for a surface first seen after the set was planned.
export function spare(id, live) {
  return SMOOTH[id] || NEAR.find(s => s[0] === id)?.[1].find(t => live.has(t)) || LATER[id] || last(id);
}
