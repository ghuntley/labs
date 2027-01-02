// The saved record. Mirrors SAVE in core/rules.js.
import { SAVE, validSave } from '../core/rules.js';
export { validSave };
export const blank = () => ({ ch: 0, sc: 0, bt: 0, done: 0, best: 0, total: 0, mem: 0, shift: 0, soul: 500 });
const cap = (k, v) => Math.max(0, Math.min(SAVE[k], Math.floor(v) || 0));
export const isDone = (d, i) => !!(d.done & (1 << i));
export const countDone = d => { let n = 0; for (let i = 0; i < 30; i++) if (isDone(d, i)) n++; return n; };
export const started = d => d.ch > 0 || d.sc > 0 || d.bt > 0 || d.done > 0;
export const mark = (d, ch, sc, bt) => ({ ...d, ch: cap('ch', ch), sc: cap('sc', sc), bt: cap('bt', bt) });
export function record(d, ch, score, mem, soul, count) {
  const next = ch + 1 < count ? ch + 1 : ch;
  return { ...d, ch: next, sc: 0, bt: 0, done: (d.done | (1 << ch)) >>> 0 & SAVE.done, best: cap('best', Math.max(d.best, score)), total: cap('total', d.total + score), mem: cap('mem', d.mem + mem), soul: cap('soul', d.soul + soul) };
}
export const recordShift = (d, s) => ({ ...d, shift: cap('shift', Math.max(d.shift, s)) });
