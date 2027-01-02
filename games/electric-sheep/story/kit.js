// Shorthand for writing chapters and cases.
import { ANIMALS } from '../core/rpg.js';

// q(id, cat, label, text, answer, extra)
export const q = (id, cat, label, text, answer, x = {}) => ({ id, cat, label, text, answer, ...x });

// Livestock the player owns, arranged on the roof pasture.
export function pasture(g, { skip = [], sheep = true } = {}) {
  const spots = ['pet1', 'pet2', 'pet3'];
  const out = {};
  const owned = g.pets.filter(a => a.model && !skip.includes(a.id));
  if (sheep && !owned.some(a => a.id === 'sheep')) out.sheep = 'sheep@sheep';
  let i = 0;
  for (const a of owned.sort((x, y) => y.price - x.price)) {
    const at = a.id === 'sheep' ? 'sheep' : a.id === 'goat' ? 'goat' : spots[i++];
    if (at) out[a.id === 'sheep' ? 'sheep' : 'my_' + a.id] = a.price < 1000 ? { id: a.model, at, scale: 1.4 } : `${a.model}@${at}`;
  }
  return out;
}
export const animalName = id => ANIMALS.find(a => a.id === id)?.name;

// A hotspot that files an archive entry.
export const lore = (g, at, t, id, text, x = {}) => ({ at, t, ...x, run: async () => { for (const l of [].concat(text)) await (l[0] === '~' ? g.think(l.slice(1).trim()) : g.narrate(l)); if (id) g.learn(id); await x.then?.(); } });

// A hotspot that yields a clue for this chapter's interview.
export const clue = (g, at, t, id, text, x = {}) => lore(g, at, t, x.codex, text, { ...x, then: async () => { g.note(id); await g.fx('toast', '<b>Clue:</b> ' + t); await x.then?.(); } });

// Mercer speaks through the robed figure.
export const mercer = (g, text, o = {}) => g.say('mercer', text, undefined, { shot: { on: 'mercer', kind: 'close', size: 1.3, up: 0.25, ay: 0.25 }, ...o });
