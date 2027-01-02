// Selective breeding. Each tank holds a colony with some tolerance. Dose a tank
// a little past what its colony can bear and a few hardier survivors remain;
// dose it far past and the tank dies. Survivors can be reseeded into dead tanks.
//
//   tanks, gens, from, to, unit, lucky (index of a tank that adapts faster)
//   The breeder (lead) sets doses and runs a generation; the partner tends tanks,
//   which widens the safe margin for that generation.
import { rnd, ri, ev, cue, good, bad, win, note, isInt } from './util.js';

export const OP = { DOSE: 1, RUN: 2, SEED: 3, TEND: 4 };
export const DOSES = [0, 1, 2, 3];
const team = s => s.duo || s.split;

export function init(s, d) {
  const n = d.tanks || 5;
  s.t = Array.from({ length: n }, () => ({ tol: 0, dose: 1, live: 1, tend: 0, last: 0 }));
  s.gen = 0; s.top = 0; s.goal = d.gens || 8; s.lucky = d.lucky ?? ri(s, n);
  s.vig = s.t.map((_, i) => (i === s.lucky ? 2 : ri(s, 2)));
}
export const turn = s => (s.over ? [] : team(s) ? [s.lead, 1 - s.lead] : [s.lead]);
/** Chance in percent that a tank survives its dose. Shown to the player. */
export function odds(s, i) {
  const t = s.t[i]; if (!t.live) return 0;
  if (t.dose === 0) return 100;
  return Math.min(100, [100, 90, 60, 25][t.dose] + s.vig[i] * 10 + (t.tend ? 20 : 0));
}
export const level = (s, d, tol = s.top) => (d.from || 0) + ((d.to ?? 1) - (d.from || 0)) * Math.min(1, tol / s.goal);

export function act(s, d, role, [op, a, b]) {
  if (op === OP.RUN) {
    if (role !== s.lead) return false;
    s.gen++;
    const before = s.top;
    s.t.forEach((t, i) => {
      if (!t.live) { t.last = 0; return; }
      if (rnd(s) * 100 < odds(s, i)) { t.tol += t.dose; t.last = t.dose ? 1 : 0; }
      else { t.live = 0; t.last = -1; }
      t.tend = 0;
    });
    if (!s.t.some(t => t.live)) { // a reserve culture is always kept back
      const t = s.t[s.lucky]; Object.assign(t, { tol: Math.max(0, before - 1), live: 1, dose: 1, last: 0 });
      bad(s, { text: 'Every tank died. Restarting from the reserve culture.' });
    }
    s.top = Math.max(...s.t.filter(t => t.live).map(t => t.tol));
    ev(s, 'gen', { gen: s.gen });
    if (s.top > before) {
      const marks = d.marks || [];
      good(s, { pts: 30 * (s.top - before), text: s.t[s.lucky].live && s.t[s.lucky].tol === s.top && d.luckySay && s.gen === 2 ? d.luckySay : '' });
      marks.forEach(([f, c]) => { if (before < f * s.goal && s.top >= f * s.goal) cue(s, c); });
    } else if (s.t.some(t => t.last < 0)) note(s, 'Too strong a dose. Reseed the dead tanks from a survivor.');
    if (s.top >= s.goal) win(s);
    return true;
  }
  if (!isInt(a, 0, s.t.length - 1)) return false;
  const t = s.t[a];
  if (op === OP.TEND) {
    if (!team(s) || role === s.lead || !t.live || t.tend || s.t.filter(x => x.tend).length >= 2) return false;
    t.tend = 1; ev(s, 'tend', { i: a, role }); return true;
  }
  if (role !== s.lead) return false;
  if (op === OP.DOSE) { if (!t.live || !isInt(b, 0, 3)) return false; t.dose = b; ev(s, 'dose', { i: a }); return true; }
  if (op === OP.SEED) {
    if (t.live) return false;
    Object.assign(t, { tol: s.top, live: 1, dose: 1, last: 0, tend: 0 }); ev(s, 'seed', { i: a }); return true;
  }
  return false;
}

export function ai(s, d, role) {
  if (s.over) return null;
  if (role !== s.lead) {
    if (!team(s) || s.t.filter(x => x.tend).length >= 2) return null;
    let b = -1; s.t.forEach((t, i) => { if (t.live && !t.tend && t.dose > 1 && (b < 0 || t.tol > s.t[b].tol)) b = i; });
    return b < 0 ? null : [OP.TEND, b, 0];
  }
  const dead = s.t.findIndex(t => !t.live); if (dead >= 0) return [OP.SEED, dead, 0];
  for (let i = 0; i < s.t.length; i++) {
    const t = s.t[i], want = Math.min(3, Math.max(1, s.goal - t.tol), i === 0 ? 1 : s.vig[i] + (t.tend ? 1 : 0) >= 2 ? 3 : 2);
    if (t.dose !== want) return [OP.DOSE, i, want];
  }
  return [OP.RUN, 0, 0];
}
export const progress = s => [Math.min(s.top, s.goal), s.goal];
