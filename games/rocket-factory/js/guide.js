// Tutorial steps and small pure helpers for the interface.
import { ITEMS, I, RECIPES, MACHINES, MI, recipeFor, recipesOf } from './data.js';
import { hasOutput, encodeLayout, decodeLayout, syncLayout } from './sim.js';
import { sinks, productOf } from './planner.js';
import { rules as T } from './tuning.js';

// Opening lesson, derived entirely from the factory state so it can never desync.
export function lesson(sim) {
  if (sim.phase > 0 || sim.ready) return null;
  if (sim.dirty) sim.rebuild();
  const drills = sim.machines.filter((m) => m.type === MI.drill && m.outItem === I.iron);
  const smelters = sim.machines.filter((m) => m.type === MI.smelter);
  if (sim.goal[0] > 0 || sim.made[I.plate] > 0) {
    if (drills.some((d) => [...sinks(sim, d).ms].some((s) => sinks(sim, s).hub))) return { id: 'wait', n: 5 };
  }
  if (!drills.length) return { id: 'drill', n: 1, tool: 'drill' };
  if (!smelters.length) return { id: 'smelter', n: 2, tool: 'smelter', from: drills[0] };
  const fed = smelters.find((s) => drills.some((d) => sinks(sim, d).ms.has(s)));
  if (!fed) return { id: 'link1', n: 3, tool: 'belt', from: drills[0], to: smelters[0] };
  const any = smelters.find((s) => sinks(sim, s).hub && drills.some((d) => sinks(sim, d).ms.has(s)));
  if (!any) return { id: 'link2', n: 4, tool: 'belt', from: fed, to: 'hub' };
  return { id: 'wait', n: 5, lines: drills.length };
}

export function upstream(item, out = new Set()) {
  if (out.has(item)) return out;
  out.add(item);
  const r = recipeFor(item);
  if (r >= 0) for (const [i] of RECIPES[r].inp) upstream(i, out);
  return out;
}

// Recipe choices offered for a machine right now (-1 = automatic).
export function choices(sim, type) {
  const def = MACHINES[type];
  const open = recipesOf(def.id).filter((r) => sim.recipeOpen(r));
  if (!open.length) return [];
  if (def.auto) return [-1, ...open.filter((r) => RECIPES[r].inp.length > 1)];
  return open;
}
export function bestRecipe(sim, type) {
  const opts = choices(sim, type);
  if (!opts.length || opts[0] === -1) return -1;
  const count = (r) => sim.machines.filter((m) => m.recipe === r).length;
  const direct = sim.goals.filter(([, n], g) => sim.goal[g] < n).map(([i]) => i);
  const wanted = new Set();
  for (const i of direct) upstream(i, wanted);
  const score = (r) => (direct.includes(RECIPES[r].out) ? 0 : wanted.has(RECIPES[r].out) ? 10 : 20) + count(r) * 12 + (sim.phase > 1 ? -r : r) * 0.01;
  return [...opts].sort((a, b) => score(a) - score(b))[0];
}

// Nominal output per minute of one machine.
export function ratePerMin(sim, m) {
  const tps = (1000 / T.tickMs) * 60;
  if (m.type === MI.drill) return tps / (sim.has(1) ? T.turboDrillTicks : T.drillTicks);
  const r = m.active >= 0 ? m.active : m.recipe;
  return r >= 0 ? recipeRate(r) * craftMult(sim, r) : 0;
}
export const craftMult = (sim, r) => (sim.has(3) ? T.overclockPct / 100 : 1) * (sim.has(1) && RECIPES[r].machine === 'smelter' ? T.turboSmeltPct / 100 : 1);
export function recipeRate(r) { return ((60000 / T.tickMs) / RECIPES[r].ticks) * RECIPES[r].n; }

export function production(sim) {
  const rows = new Map(), memo = new Map();
  const row = (i) => rows.get(i) || rows.set(i, { item: i, make: 0, use: 0, n: 0 }).get(i);
  for (const m of sim.machines) {
    if (m.type === MI.generator) { row(m.fuelKind).use += 60000 / T.tickMs / T.generatorBurnTicks; continue; }
    if (!hasOutput(m.type)) continue;
    const p = productOf(sim, m, memo);
    if (p < 0) continue;
    const r = m.type === MI.drill ? null : RECIPES[recipeFor(p)];
    const out = r ? recipeRate(recipeFor(p)) * craftMult(sim, recipeFor(p)) : ratePerMin(sim, m);
    const o = row(p); o.make += out; o.n++;
    if (r) for (const [i, n] of r.inp) row(i).use += (out / r.n) * n;
  }
  return [...rows.values()].sort((a, b) => a.item - b.item);
}

// Undo for solo play: remember the layout and what the action cost.
export class History {
  constructor(limit = 40) { this.stack = []; this.limit = limit; }
  record(sim, fn) {
    const before = encodeLayout(sim), stock = sim.stock.slice();
    const err = fn();
    if (err) return err;
    const after = encodeLayout(sim);
    if (after !== before) {
      this.stack.push({ before, delta: sim.stock.map((s, i) => s - stock[i]) });
      if (this.stack.length > this.limit) this.stack.shift();
    }
    return '';
  }
  undo(sim) {
    const h = this.stack[this.stack.length - 1];
    if (!h) return 'Nothing to undo';
    if (h.delta.some((d, i) => sim.stock[i] - d < 0)) return 'Not enough materials to undo that';
    this.stack.pop();
    h.delta.forEach((d, i) => { sim.stock[i] = Math.min(T.stockCap, sim.stock[i] - d); });
    syncLayout(sim, decodeLayout(h.before));
    sim.rebuild();
    return '';
  }
  clear() { this.stack = []; }
}

// Eased counter for HUD numbers. The real value is never delayed.
export class Counter {
  constructor(v = 0) { this.v = v; this.target = v; }
  step(target, dt, sec) {
    this.target = target;
    if (sec <= 0 || Math.abs(target - this.v) < 0.5) this.v = target;
    else this.v += (target - this.v) * (1 - Math.exp((-dt * 5) / sec));
    return Math.round(this.v);
  }
}

// Rising pitch ladder for rapid repeated actions.
export class Streak {
  constructor(resetSec, max) { this.reset = resetSec; this.max = max; this.n = -1; this.at = -1e9; }
  hit(now) { this.n = now - this.at > this.reset ? 0 : Math.min(this.max, this.n + 1); this.at = now; return this.n; }
}

export function fmtTime(s) {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`;
}
export const costText = (cost) => cost.map(([i, n]) => `${n} ${ITEMS[i].name}`).join(', ');
