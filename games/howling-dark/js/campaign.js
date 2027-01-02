// The order of chapters and the saved record of a life.
import { STORY } from './story.js';

export const CHAPTERS = STORY;
CHAPTERS.forEach((c, i) => { c.i = i; });
export const ACTS = [
  { title: 'The Red Company', sub: 'Rustam and the road to treason', from: 0, to: 17 },
  { title: 'The Veil', sub: 'March Station and the Enigma of Hours', from: 17, to: 27 },
  { title: 'Vorgossos', sub: 'In the house of the Undying', from: 27, to: 43 },
  { title: 'The Long Cold', sub: 'Captivity and betrayal', from: 43, to: 53 },
  { title: 'The Demiurge', sub: 'Parley with the Prince of Hell', from: 53, to: 66 },
  { title: 'Halfmortal', sub: 'War, death and return', from: 66, to: 80 },
];
export const actOf = i => ACTS.findIndex(a => i >= a.from && i < a.to);
export const VIRTUES = ['mercy', 'guile', 'valor'];
export const VIRTUE_INFO = {
  mercy: { name: 'Mercy', icon: '✚', text: 'More health' },
  guile: { name: 'Guile', icon: '◈', text: 'Wider parry and focus timing' },
  valor: { name: 'Valor', icon: '⚔', text: 'Heavier blows' },
};
export const VERB_NAMES = { talk: 'Converse', here: 'Witness', go: 'Travel', follow: 'Accompany', search: 'Investigate', ask: 'Question', deduce: 'Deduce', debate: 'Persuade', quiz: 'Recall', fight: 'Battle', duel: 'Duel', boss: 'Battle', doom: 'Duel',
  sneak: 'Infiltrate', escape: 'Escape', survive: 'Hold the line', defend: 'Protect', focus: 'Focus', struggle: 'Break free', steady: 'Hold steady', puzzle: 'Solve', chase: 'Pursue', collect: 'Gather' };

// Mirrors the auto/1 slot in services/realtime/howling-dark.mjs.
export const LIMITS = { at: 127, step: 63, best: 20_000, total: 10_000_000, lore: 1_000_000, mercy: 9999, guile: 9999, valor: 9999, tal: 32767, art: 2, pit: 20_000, on: 1 };
const int = (v, max, min = 0) => Number.isSafeInteger(v) && v >= min && v <= max;
export const blank = () => ({ at: 0, step: 0, best: 0, total: 0, lore: 0, mercy: 0, guile: 0, valor: 0, tal: 0, art: 2, pit: 0, on: 0, done: [0, 0, 0], mark: [] });
const MARK = 20, MAX_OPS = 40;
export const validSave = d => !!d && typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === 14 &&
  Object.entries(LIMITS).every(([k, max]) => Object.hasOwn(d, k) && int(d[k], max)) &&
  Array.isArray(d.done) && d.done.length === 3 && d.done.every(v => int(v, 2 ** 30 - 1)) &&
  Array.isArray(d.mark) && (d.mark.length === 0 || (d.mark.length >= MARK && d.mark.length <= MARK + MAX_OPS)) && d.mark.every(v => int(v, 2 ** 30 - 1, -100000));

// A bookmark inside a step, packed as whole numbers (positions in decimetres).
const ci = (v, a, b) => Math.min(b, Math.max(a, Math.floor(v) || 0));
const dm = v => ci(Math.round(v * 10), -100000, 100000);
export function packMark(m) {
  if (!m) return [];
  return [ci(m.score, 0, 20000), ...m.stats.map(v => ci(v, 0, 9999)), ci(m.found, 0, 2 ** 30 - 1), ...m.from.map(dm), ci(m.visits, 0, 99), ci(m.n, 0, 999),
    ...m.at.map(dm), ...(m.met ? m.goal.map(dm) : [-100000, -100000]), ...m.ops.slice(0, MAX_OPS).map(o => ci(o, 0, 65535))];
}
export function unpackMark(a, si) {
  if (!a || a.length < MARK) return null;
  const v = (i, n = 3) => a.slice(i, i + n).map(x => x / 10);
  return { si, score: a[0], stats: a.slice(1, 9), found: a[9], from: v(10), visits: a[13], n: a[14], at: v(15), goal: v(18, 2), met: a[18] !== -100000, ops: a.slice(MARK) };
}

export const isDone = (d, i) => !!(d.done[Math.floor(i / 30)] & (1 << (i % 30)));
export const countDone = d => CHAPTERS.reduce((n, c) => n + (isDone(d, c.i) ? 1 : 0), 0);
export const actDone = (d, a) => { let n = 0; for (let i = a.from; i < a.to; i++) if (isDone(d, i)) n++; return n; };
export const resumeAt = d => Math.min(d.at, CHAPTERS.length - 1);
export const resumeStep = d => Math.min(d.step, CHAPTERS[resumeAt(d)].steps.length - 1);
export const resumeMark = d => (d.step === resumeStep(d) ? unpackMark(d.mark, d.step) : null);
export const started = d => !!d.on || countDone(d) > 0 || d.at > 0 || d.step > 0;
const cap = (k, v) => Math.min(LIMITS[k], Math.max(0, Math.floor(v)));
const carry = (d, st = {}) => ({ lore: cap('lore', d.lore + (st.lore || 0)), ...Object.fromEntries(VIRTUES.map(v => [v, cap(v, d[v] + (st[v] || 0))])) });

// Midway through a chapter. `st` is what was earned before this step began.
export const checkpoint = (d, i, step, st, mark) => ({ ...d, at: i, step: cap('step', step), on: 1, ...carry(d, st), mark: packMark(mark) });
export function record(d, i, score, st = {}) {
  const done = d.done.slice(); done[Math.floor(i / 30)] |= 1 << (i % 30);
  return { ...d, at: Math.min(i + 1, CHAPTERS.length - 1), step: 0, on: 1, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), ...carry(d, st), done, mark: [] };
}
export const leading = d => { const v = VIRTUES.reduce((a, b) => (d[b] > d[a] ? b : a)); return d[v] ? v : null; };
export const describe = d => `${countDone(d)}/${CHAPTERS.length} chapters · ${CHAPTERS[resumeAt(d)].title}`;

// Renown for a player who jumps ahead: enough to meet that chapter on even terms.
export const renownFor = (d, i = 0) => (i > 0 && !isDone(d, i - 1) ? Math.max(d.total, Math.round(i * 1100)) : d.total);
