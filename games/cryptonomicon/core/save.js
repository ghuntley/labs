// Reading and updating the checkpoint.
import { blankSave, validSave, SAVE, R } from './net.js';
export { blankSave, validSave };

export const hasNote = (d, i) => !!((parseInt(d.notes[i >> 2] || '0', 16) >> (i & 3)) & 1);
export function addNote(d, i) {
  if (hasNote(d, i)) return d; const k = i >> 2, s = d.notes.padEnd(k + 1, '0');
  return { ...d, notes: s.slice(0, k) + (parseInt(s[k], 16) | (1 << (i & 3))).toString(16) + s.slice(k + 1) };
}
export const noteCount = d => { let n = 0; for (const c of d.notes) for (let v = parseInt(c, 16); v; v >>= 1) n += v & 1; return n; };
export const grade = (d, ch) => +d.done[ch] || 0; // 0 unplayed, 1..4 = cleared with 0..3 stars
export const cleared = d => [...d.done].filter(c => c !== '0').length;
export const at = (d, ch, st) => ({ ...d, ch, st: Math.max(0, Math.min(R.steps - 1, st)) });
export const runStars = r => (r.stars.length ? Math.round(r.stars.reduce((a, b) => a + b, 0) / r.stars.length) : 3);
export function finish(d, ch, stars, score, next) {
  const g = Math.max(grade(d, ch), 1 + Math.max(0, Math.min(3, stars)));
  return { ...d, done: d.done.slice(0, ch) + g + d.done.slice(ch + 1), score: Math.min(SAVE.maxScore, d.score + Math.max(0, Math.round(score))), ch: next, st: 0 };
}
export const dug = (d, score, won) => ({ ...d, dig: Math.max(d.dig, Math.min(9_999_999, Math.round(score))), digs: Math.min(1e7, d.digs + (won ? 1 : 0)) });
export const describe = d => `${cleared(d)}/${SAVE.chapters} chapters · ${noteCount(d)} notes · ${d.score.toLocaleString('en-US')} pts` + (d.dig ? ` · best dig ${d.dig.toLocaleString('en-US')}` : '');

// Bookmarks keep the place and the running tally inside every unfinished chapter on this device.
const num = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0);
export function readMarks(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of Object.keys(raw)) {
    const b = raw[k], ch = +k;
    if (!Number.isInteger(ch) || ch < 0 || ch >= SAVE.chapters || !b || typeof b !== 'object') continue;
    const st = num(b.st, R.steps - 1); if (!st) continue;
    out[ch] = { st, score: num(b.score, 1e6), stars: Array.isArray(b.stars) ? b.stars.slice(0, R.steps).map(s => num(s, 3)) : [], notes: num(b.notes, 999), quiz: num(b.quiz, 99) };
  }
  return out;
}
export function mark(marks, ch, st, run) {
  const out = { ...marks };
  if (st > 0) out[ch] = { st, score: Math.round(run.score), stars: run.stars.slice(), notes: run.notes || 0, quiz: run.quiz || 0 }; else delete out[ch];
  return out;
}
// The tally to resume a chapter with: only when resuming exactly where it was left.
export function resumeRun(marks, ch, st) {
  const b = marks[ch];
  return b && b.st === st ? { score: b.score, stars: b.stars.slice(), notes: b.notes, quiz: b.quiz, from: st } : { score: 0, stars: [], notes: 0, quiz: 0, from: st };
}
