// The order of things: which steps make up a beat, and what the story has granted.
import { gifts, seedRad, PERK_IDS, MAX_RANK } from './data.js';
import { layoutKind } from './layout.js';
import { rng } from './util.js';

export const ACTION = new Set(['search', 'fight', 'duel', 'sneak', 'run']);
export const TYPE_NAME = { talk: 'Audience', search: 'Investigation', probe: 'Interrogation', fight: 'Battle', duel: 'Duel', sneak: 'Infiltration', run: 'Pursuit', rite: 'Rite', deduce: 'Deduction' };

export function flatten(index) {
  const out = [];
  index.forEach((bk, b) => bk.chapters.forEach((c, i) => out.push({ ...c, idx: out.length, book: bk.id, bookTitle: bk.title, b, i, era: b === 4 ? 2 : b >= 2 ? 1 : 0 })));
  return out;
}

// Steps of one beat, in order.
export function steps(b) {
  const s = [];
  if (b.pre?.length) s.push('pre');
  if (b.choice?.early) s.push('choice');
  if (b.type !== 'talk') s.push(ACTION.has(b.type) ? 'act' : b.type);
  else if (b.clues?.length) s.push('vision');
  if (b.mid?.length) s.push('mid');
  if (b.qs?.length && b.type !== 'deduce') s.push('deduce');
  if (b.choice && !b.choice.early) s.push('choice');
  if (b.post?.length) s.push('post');
  return s;
}
export const isRide = b => ['drive', 'fly', 'dogfight'].includes(layoutKind(b));

export function context(order, idx, beat, save) {
  const c = order[idx], ids = order.map(o => o.id);
  const g = gifts(ids, idx, beat);
  return { id: c.id, beat, era: c.era, gifts: g, rad: save.rad, limp: c.id === 'h19' };
}

// Jumping ahead on a fresh chronicle: arrive with a plausible history.
export function seedHistory(save, idx, total) {
  if (save.started || idx < 3) return false;
  const f = idx / total, R = rng('seed' + idx);
  save.rad = seedRad(f);
  for (let i = 0; i < Math.min(12, Math.floor(idx / 4)); i++) { const id = R.pick(PERK_IDS); save.perks[id] = Math.min(MAX_RANK, (save.perks[id] || 0) + 1); }
  return true;
}

// Doctrines are offered after chapters that tested you in the field, at most every other chapter.
export const offersPerk = (ch, idx) => idx % 2 === 1 && ch.beats.some(b => ACTION.has(b.type));
// Gentle ramp across the omnibus.
export const scaleFor = (idx, total) => 0.85 + 0.4 * (idx / total);
