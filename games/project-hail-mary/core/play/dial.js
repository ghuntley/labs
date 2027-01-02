// Balancing an instrument. Dials feed gauges; every gauge must sit in its band.
//
//   dials:  [{ name, min, max, at, role, unit, fmt }]
//   gauges: [{ name, mix: [w...], base, unit, see }]   value = base + sum(w * dial)
//   goals:  [{ want: [v | null ...], tol, say, cue, done }]   one or more in turn
//
// With `blind`, each seat sees only the gauges marked for it (`see`) and must
// tell the other which way to turn. Without it everyone sees everything.
import { ev, cue, good, bad, win, note, isInt, clamp } from './util.js';

export const OP = { TURN: 1, SET: 2, LOCK: 3, CALL: 4 };

const owner = (s, d, i) => (s.duo || s.split ? d.dials[i].role ?? 0 : s.lead);
export const dialRole = owner;
export function value(d, v, g) { const G = d.gauges[g]; let x = G.base || 0; G.mix.forEach((w, i) => { x += w * v[i]; }); return Math.round(x * 1000) / 1000; }
export const values = (s, d) => d.gauges.map((_, g) => value(d, s.v, g));
const goal = (s, d) => d.goals[s.g];
export const tol = (s, d, g) => { const t = goal(s, d).tol ?? d.tol ?? 0; return Array.isArray(t) ? t[g] : t; };
export function off(s, d, g, v = s.v) { const w = goal(s, d).want[g]; return w === null || w === undefined ? 0 : value(d, v, g) - w; }
export const inBand = (s, d, g, v) => Math.abs(off(s, d, g, v)) <= tol(s, d, g) + 1e-6;
export const solved = (s, d, v) => d.gauges.every((_, g) => inBand(s, d, g, v));
/** Can this seat read gauge g? */
export const sees = (s, d, role, g) => !d.blind || !(s.duo || s.split) || (d.gauges[g].see ?? g % 2) === role;

export function init(s, d) {
  s.v = d.dials.map(x => x.at ?? x.min ?? 0); s.g = 0; s.call = d.dials.map(() => 0); s.moves = 0;
  cue(s, d.goals[0].pre); note(s, d.goals[0].say);
}
export function turn(s, d) { return s.over ? [] : s.duo || s.split ? [0, 1] : [s.lead]; }

function settle(s, d) {
  if (!solved(s, d)) return;
  const G = goal(s, d);
  good(s, { text: G.done, g: s.g }); cue(s, G.cue);
  s.call = s.call.map(() => 0);
  if (s.g + 1 >= d.goals.length) return win(s);
  s.g++;
  while (solved(s, d) && s.g + 1 < d.goals.length && !goal(s, d).reset) s.g++;
  if (solved(s, d) && !goal(s, d).reset) return win(s);
  if (goal(s, d).reset) s.v = d.dials.map(x => x.at ?? x.min ?? 0);
  cue(s, goal(s, d).pre); note(s, goal(s, d).say);
}

export function act(s, d, role, [op, a, b]) {
  if (op === OP.LOCK) {
    if (!d.lock) return false;
    if (solved(s, d)) settle(s, d); else bad(s, { text: goal(s, d).no || d.no || 'Not balanced yet.' });
    return true;
  }
  if (!isInt(a, 0, d.dials.length - 1)) return false;
  const D = d.dials[a], lo = D.min ?? 0, hi = D.max ?? 10;
  if (op === OP.CALL) { // tell the other seat which way to go: b 0 down, 1 up, 2 hold
    if (!isInt(b, 0, 2)) return false;
    s.call[a] = [-1, 1, 2][b]; ev(s, 'sig', { role, w: [b === 0 ? 'down' : b === 1 ? 'up' : 'stop'], i: a }); return true;
  }
  if (owner(s, d, a) !== role) return false;
  let v;
  if (op === OP.TURN) { if (!isInt(b, 0, 3)) return false; v = s.v[a] + [-1, 1, -5, 5][b]; if (D.wrap) v = lo + ((((v - lo) % (hi - lo + 1)) + (hi - lo + 1)) % (hi - lo + 1)); else v = clamp(v, lo, hi); }
  else if (op === OP.SET) { if (!isInt(b, 0, hi - lo)) return false; v = lo + b; }
  else return false;
  if (v === s.v[a]) return false;
  s.v[a] = v; s.moves++; s.call[a] = 0;
  ev(s, 'turn', { i: a, v });
  if (!d.lock) settle(s, d);
  return true;
}

/** Exhaustive search for the nearest setting that solves the current goal. */
export function solve(s, d) {
  const n = d.dials.length, v = s.v.slice(); let best = null, cost = Infinity, budget = 200000;
  const rec = (i, c) => {
    if (c >= cost || budget-- < 0) return;
    if (i === n) { if (solved(s, d, v)) { cost = c; best = v.slice(); } return; }
    const D = d.dials[i], lo = D.min ?? 0, hi = D.max ?? 10, at = s.v[i];
    for (let k = 0; k <= hi - lo; k++) for (const sg of k ? [1, -1] : [1]) {
      const x = at + k * sg; if (x < lo || x > hi) continue;
      v[i] = x; rec(i + 1, c + k);
    }
    v[i] = at;
  };
  rec(0, 0);
  return best;
}

/** Playing alone, the partner turns a dial it cannot judge only when told to. */
export const obeys = (s, d, role, i) => !!d.blind && (s.human !== undefined ? role !== s.human : !!s.split && !s.duo && role !== s.lead) && d.gauges.some((G, g) => G.mix[i] && !sees(s, d, role, g));
export function ai(s, d, role) {
  if (s.over) return null;
  if (solved(s, d)) return d.lock && (role === s.lead || s.duo) ? [OP.LOCK, 0, 0] : null;
  const t = solve(s, d); if (!t) return null;
  for (let i = 0; i < t.length; i++) if (owner(s, d, i) === role && obeys(s, d, role, i)) {
    if (Math.abs(s.call[i]) === 1) { const D = d.dials[i], v = s.v[i] + s.call[i]; if (v >= (D.min ?? 0) && v <= (D.max ?? 10)) return [OP.TURN, i, s.call[i] > 0 ? 1 : 0]; }
  }
  for (let i = 0; i < t.length; i++) if (t[i] !== s.v[i] && owner(s, d, i) === role && !obeys(s, d, role, i)) {
    const k = t[i] - s.v[i];
    return [OP.TURN, i, Math.abs(k) >= 5 && !d.dials[i].wrap ? (k > 0 ? 3 : 2) : k > 0 ? 1 : 0];
  }
  // nothing of mine to move: advise the other seat about what only I can see
  if (d.blind) for (let i = 0; i < t.length; i++) if (t[i] !== s.v[i]) {
    const dir = Math.sign(t[i] - s.v[i]);
    const mine = d.gauges.some((G, g) => G.mix[i] && sees(s, d, role, g) && !sees(s, d, 1 - role, g));
    if (mine && s.call[i] !== dir) return [OP.CALL, i, dir > 0 ? 1 : 0];
  }
  return null;
}
export const progress = (s, d) => [s.over === 1 ? d.goals.length : s.g, d.goals.length];
