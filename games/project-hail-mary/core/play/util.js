// Shared plumbing for the puzzle engines.
//
// A stage is a deterministic state machine. State is plain JSON; the definition
// it was built from is looked up again by id, so a stage can be rebuilt from its
// seed and the list of actions taken.
//
// Roles: 0 is Grace (the one who sees), 1 is the partner (Rocky, who hears).
// An action is [op, a, b], three small integers.

export function rnd(s) {
  let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const ri = (s, n) => Math.floor(rnd(s) * n);
export const pick = (s, a) => a[ri(s, a.length)];
export function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const range = n => Array.from({ length: n }, (_, i) => i);
export const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

export const ev = (s, e, o = {}) => { s.ev.push({ e, ...o }); };
export const cue = (s, c) => { if (c) for (const x of [].concat(c)) ev(s, 'cue', { c: x }); };
export const note = (s, text, who) => { if (text) ev(s, 'note', { text, who }); };
export const good = (s, o = {}) => { s.hits++; s.pts += o.pts ?? 100; ev(s, 'good', o); };
export const bad = (s, o = {}) => { s.miss++; s.pts = Math.max(0, s.pts - 40); ev(s, 'bad', o); if (s.lives && s.miss >= s.lives) lose(s, o.why); };
export function win(s) { if (!s.over) { s.over = 1; ev(s, 'win'); } }
export function lose(s, why) { if (!s.over) { s.over = 2; s.why = why || ''; ev(s, 'lose', { why: s.why }); } }

/** Fire milestone cues keyed by progress: { 0: 'start', 2: 'second hit', end: 'x', bad: 'y' }. */
export function milestones(s, d, before) {
  const c = d.cues; if (!c) return;
  for (let i = before + 1; i <= s.hits; i++) cue(s, c[i]);
  if (s.over === 1) cue(s, c.end);
}
