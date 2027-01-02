// Work done against the clock: timing a fall, tapping out a signal, hauling a line.
// The timing itself is judged on the player's own device and reported as a grade.
//
//   rounds: [{ n, pat: 'ssl', kind: 'tap'|'hold'|'stop'|'rhythm', say, cue, pre, by, speed, zone }]
//   alt: 1   the two seats take alternate beats
import { ev, cue, good, bad, win, note, isInt } from './util.js';

export const OP = { HIT: 1 };
const rounds = d => d.rounds || [d];
export const round = (s, d) => rounds(d)[s.r];
const len = r => (r.pat ? r.pat.length : r.n || 3);
export function init(s, d) { s.r = 0; s.b = 0; s.perfect = 0; s.total = rounds(d).reduce((a, r) => a + len(r), 0); cue(s, round(s, d).pre); note(s, round(s, d).say); }
export function turn(s, d) {
  if (s.over) return [];
  const r = round(s, d);
  if (!(s.duo || s.split)) return [s.lead];
  if (r.by !== undefined) return [r.by];
  return [d.alt || s.duo ? (s.hits + (d.alt ? 0 : s.r)) % 2 ? 1 - s.lead : s.lead : s.lead];
}
/** What the next beat should be: 0 short, 1 long. */
export const expect = (s, d) => { const r = round(s, d); return r.pat ? (r.pat[s.b] === 'l' ? 1 : 0) : -1; };

export function act(s, d, role, [op, a, b]) {
  if (op !== OP.HIT || !turn(s, d).includes(role) || !isInt(a, 0, 2) || !isInt(b, 0, 1)) return false;
  const r = round(s, d), want = expect(s, d);
  if (a === 0 || (want >= 0 && b !== want)) {
    bad(s, { text: want >= 0 && a ? (want ? 'That one should be long.' : 'That one should be short.') : r.no || d.no || 'Missed the moment. Again.' });
    if (r.pat && d.strict) s.b = 0;
    return true;
  }
  s.b++; if (a === 2) s.perfect++;
  good(s, { pts: a === 2 ? 100 : 60, grade: a, i: s.b - 1, long: b, role });
  if (s.b >= len(r)) {
    cue(s, r.cue); note(s, r.done); ev(s, 'round', { r: s.r });
    if (s.r + 1 >= rounds(d).length) { win(s); return true; }
    s.r++; s.b = 0; cue(s, round(s, d).pre); note(s, round(s, d).say);
  }
  return true;
}
export function ai(s, d, role) { return turn(s, d).includes(role) ? [OP.HIT, 2, Math.max(0, expect(s, d))] : null; }
export const progress = (s, d) => [s.over === 1 ? s.total : rounds(d).slice(0, s.r).reduce((a, r) => a + len(r), 0) + s.b, s.total];
