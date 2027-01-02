// Shared helpers for the lesser games.
//
// Every game module exports a definition:
//   { id, name, origin, blurb, rules[], view: 'hex'|'grid'|'web'|'table', seats,
//     create(o) -> s, legal(s) -> [action], act(s, a), ai(s) -> action, result(s) -> { win, scores, text },
//     status(s) -> string, board?(s) -> { cells, pieces, marks }, table?(s) -> {...} }
// An action is { from?, to?, btn?, label?, ... }. `from`/`to` are cell indices; `btn` names a button.
import { rnd } from '../azad.js';
export { rnd };
export const ri = (s, n) => Math.floor(rnd(s) * n);
export const pick = (s, a) => a[ri(s, a.length)];
export function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const same = (a, b) => a && b && a.from === b.from && a.to === b.to && a.btn === b.btn;
export function base(o, seats = 2) {
  const s = { rng: (o.seed ?? 1) >>> 0, turn: 0, over: false, win: -1, skill: o.skill ?? 0.6, n: o.seats || seats, ev: [], ply: 0, v: o.variant || '' };
  rnd(s); return s;
}
/** Choose the best scored action, with mistakes scaled by skill. */
export function best(s, acts, score, noise = 1) {
  let b = acts[0], bv = -Infinity; const k = (1 - s.skill) * noise;
  for (const a of acts) { const v = score(a) + (rnd(s) - 0.5) * 2 * k + rnd(s) * 0.01; if (v > bv) { bv = v; b = a; } }
  return b;
}
export function end(s, scores, text) {
  s.over = true; s.scores = scores; s.text = text || '';
  let w = 0; scores.forEach((v, i) => { if (v > scores[w]) w = i; });
  s.win = scores.filter(v => v === scores[w]).length > 1 ? -1 : w;
  s.ev.push({ e: 'over' });
}
export const result = s => ({ win: s.win, scores: s.scores || [], text: s.text || '' });
export const key = a => `${a.from ?? ''}>${a.to ?? ''}:${a.btn ?? ''}`;
