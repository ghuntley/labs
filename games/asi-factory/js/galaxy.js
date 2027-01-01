// Fleet combat. Pure and deterministic so the odds shown before launch are the odds you get.
import { FLEET, GALAXY, KINDS, THRONE } from './data.js';
import { R } from './tuning.js';

export const power = f => f[0] * FLEET[0].value + f[1] * FLEET[1].value + f[2] * FLEET[2].value;
export const total = f => f[0] + f[1] + f[2];
export const mult = (a, b) => (FLEET[a].beats === b ? R.counterMul : FLEET[b].beats === a ? R.weakMul : 1);

// A side in battle keeps fractional hull per class.
export const side = f => ({ hp: f.map((n, i) => n * FLEET[i].hp) });
export const count = s => s.hp.map((h, i) => (h <= 1e-6 ? 0 : Math.ceil(h / FLEET[i].hp - 1e-6)));
export const hull = s => s.hp[0] + s.hp[1] + s.hp[2];
export const alive = s => hull(s) > 1e-6;

function volley(from, to, dt, might) {
  const dmg = [0, 0, 0];
  const h = hull(to);
  if (h <= 0) return dmg;
  for (let a = 0; a < 3; a++) {
    if (from.hp[a] <= 1e-6) continue;
    const n = from.hp[a] / FLEET[a].hp;
    // Each class focuses the prey it counters, otherwise spreads by hull.
    const prey = FLEET[a].beats;
    let w0 = to.hp[0] / h, w1 = to.hp[1] / h, w2 = to.hp[2] / h;
    const w = [w0, w1, w2];
    if (to.hp[prey] > 1e-6) { for (let b = 0; b < 3; b++) w[b] *= 0.4; w[prey] += 0.6; }
    for (let b = 0; b < 3; b++) if (w[b] > 0) dmg[b] += n * FLEET[a].dps * dt * might * w[b] * mult(a, b);
  }
  return dmg;
}
export function hurt(s, dmg) {
  // Overkill spills onto whatever is left.
  let spill = 0;
  for (let i = 0; i < 3; i++) { s.hp[i] -= dmg[i]; if (s.hp[i] < 0) { spill -= s.hp[i]; s.hp[i] = 0; } }
  for (let i = 0; i < 3 && spill > 0; i++) { const t = Math.min(spill, s.hp[i]); s.hp[i] -= t; spill -= t; }
  for (let i = 0; i < 3; i++) if (s.hp[i] < 1e-6) s.hp[i] = 0;
}
export function blast(s, amount) {
  const h = hull(s);
  if (h > 0) hurt(s, s.hp.map(v => (v / h) * amount));
}
export function clash(att, def, dt, might = 1, guard = 1) {
  const a = volley(att, def, dt, might), d = volley(def, att, dt, guard);
  hurt(def, a); hurt(att, d);
}

export function forecast(fleet, garrison, might = 1, guard = 1) {
  const A = side(fleet), D = Array.isArray(garrison) ? side(garrison) : { hp: garrison.hp.slice() };
  const start = hull(A);
  if (!start) return { win: false, left: [0, 0, 0], kept: 0, sec: 0, odds: 'none' };
  let t = 0;
  // Battles are fought with the same step the live galaxy uses.
  while (alive(A) && alive(D) && t < 240) { clash(A, D, R.battleTickSec, might, guard); t += R.battleTickSec; }
  const win = !alive(D), kept = hull(A) / start; // a mutual wipe still takes the system, as in Sim.stepGalaxy
  const odds = !win ? 'grim' : kept > 0.7 ? 'decisive' : kept > 0.4 ? 'likely' : 'risky';
  return { win, left: count(A), kept, sec: t, odds };
}

// Smallest detachment (in coarse steps) expected to win while keeping half its hull.
export function recommend(reserve, garrison, might = 1, guard = 1) {
  if (!total(reserve)) return [0, 0, 0];
  const g = Array.isArray(garrison) ? garrison : count(garrison);
  const full = forecast(reserve, garrison, might, guard);
  if (!full.win) return reserve.slice();
  // Prefer counters: order classes by how well they match the garrison.
  const gp = g.map((n, i) => n * FLEET[i].value), gs = gp[0] + gp[1] + gp[2] || 1;
  const fit = [0, 1, 2].map(a => [0, 1, 2].reduce((s, b) => s + (gp[b] / gs) * mult(a, b), 0));
  const order = [0, 1, 2].filter(i => reserve[i] > 0).sort((a, b) => fit[b] - fit[a] || a - b);
  const cap = power(reserve);
  for (let k = 1; k <= 20; k++) {
    for (const mix of [true, false]) {
      let budget = (cap * k) / 20;
      const f = [0, 0, 0];
      if (mix) for (let i = 0; i < 3; i++) f[i] = Math.min(reserve[i], Math.ceil((reserve[i] * k) / 20));
      else for (const i of order) { f[i] = Math.min(reserve[i], Math.ceil(budget / FLEET[i].value)); budget -= f[i] * FLEET[i].value; if (budget <= 0) break; }
      const r = forecast(f, garrison, might, guard);
      if (r.win && r.kept >= 0.6) return f;
    }
  }
  return reserve.slice();
}

export const owned = (mask, i) => (mask >> i) & 1;
export const heldCount = mask => { let n = 0; for (let i = 1; i < GALAXY.length; i++) n += owned(mask, i); return n; };
export const reachable = (mask, i) => !owned(mask, i) && GALAXY[i].links.some(j => owned(mask, j));
export const launchFrom = (mask, i) => GALAXY[i].links.find(j => owned(mask, j)) ?? 0;

export function boons(mask, suppressed = -1) {
  const b = { prod: 0, kw: 0, research: 0, might: 0, breed: 0, tribute: [] };
  for (let i = 1; i < GALAXY.length; i++) {
    if (!owned(mask, i) || i === suppressed) continue;
    const k = KINDS[GALAXY[i].kind];
    b.prod += k.prod || 0; b.kw += k.kw || 0; b.research += k.research || 0; b.might += k.might || 0;
    if (k.breed) b.breed += 1 / k.breed;
    if (k.tribute) b.tribute.push(k.tribute);
  }
  return b;
}
export { THRONE };
