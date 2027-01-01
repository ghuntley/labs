// Compact save documents and wire encoding for player actions.
import { rules as T } from './tuning.js';
import { ITEMS, MACHINES, RECIPES, UPGRADES, SITES, PHASES, phaseDef } from './data.js';
import { Sim, N, Bits, Reader, isCode, writeRun, readRun, encodeLayout, decodeLayout, syncLayout, cx, cz, cellOf } from './sim.js';

const int = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
const exact = (o, keys) => o !== null && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const ints = (a, len, hi) => Array.isArray(a) && a.length === len && a.every((n) => int(n, 0, hi));

export const MAX_PHASE = PHASES.length + 999;
export const MAX_SECS = 9_999_999;
export const TIME_BOARD = 100_000; // board score = TIME_BOARD - seconds
const KEYS = ['site', 'phase', 'secs', 'ready', 'goal', 'stock', 'up', 'launches', 'best', 'total', 'map'];

export const EMPTY = { site: 0, phase: 0, secs: 0, ready: 0, goal: [0], stock: ITEMS.map((i) => T.startStock[i.id] || 0),
  up: 0, launches: 0, best: 0, total: 0, map: '' };

export function validSave(d) {
  if (!exact(d, KEYS) || !int(d.site, 0, SITES - 1) || !int(d.phase, 0, MAX_PHASE) || !int(d.secs, 0, MAX_SECS) ||
    !int(d.ready, 0, 1) || !int(d.up, 0, (1 << UPGRADES.length) - 1) || !int(d.launches, 0, 9999) ||
    !int(d.best, 0, MAX_SECS) || !int(d.total, 0, 999_999) || !ints(d.stock, ITEMS.length, T.stockCap)) return false;
  const goals = phaseDef(d.phase).goal;
  if (!ints(d.goal, goals.length, 100000) || d.goal.some((g, i) => g > goals[i][1])) return false;
  if (d.ready && d.phase < PHASES.length - 1) return false;
  return d.map === '' || !!decodeLayout(d.map);
}

export function toSave(sim, career = { best: 0, total: 0 }) {
  const launched = sim.launching();
  const phase = launched ? Math.min(MAX_PHASE, Math.max(PHASES.length, sim.phase + 1)) : sim.phase;
  return {
    site: sim.seed % SITES, phase, secs: Math.min(MAX_SECS, Math.floor((sim.tick * T.tickMs) / 1000)),
    ready: sim.ready && !launched ? 1 : 0,
    goal: launched ? phaseDef(phase).goal.map(() => 0) : sim.goal.slice(),
    stock: sim.stock.slice(), up: sim.upgrades, launches: sim.launches,
    best: career.best, total: career.total, map: encodeLayout(sim),
  };
}

export function fromSave(d, opts) {
  const sim = new Sim(d.site, opts);
  sim.phase = d.phase;
  sim.tick = Math.round((d.secs * 1000) / T.tickMs);
  sim.ready = !!d.ready;
  sim.goal = d.goal.slice();
  sim.stock = d.stock.slice();
  sim.upgrades = d.up;
  sim.launches = d.launches;
  if (d.map) syncLayout(sim, decodeLayout(d.map));
  sim.rebuild();
  return sim;
}
export const hasProgress = (d) => !!d && (d.secs > 0 || d.phase > 0) && d.map !== '';

// ---------------------------------------------------------------- ops on the wire
const OPS = ['put', 'belt', 'split', 'del', 'rot', 'recipe', 'clear', 'up', 'boost', 'launch'];
export const MAX_DEL = 24;

export function encodeOp(op) {
  const b = new Bits().put(OPS.indexOf(op.t), 4);
  switch (op.t) {
    case 'put': b.put(cellOf(op.x, op.z), 12).put(op.k, 4).put(op.d, 2).put((op.r ?? -1) + 1, 5); break;
    case 'belt': writeRun(b, op.c, op.dirs); break;
    case 'split': b.put(op.c, 12).put(op.d, 2).put(op.s ?? 3, 2); break;
    case 'del': b.put(op.cells.length, 5); for (const c of op.cells) b.put(c, 12); break;
    case 'rot': case 'clear': b.put(op.c, 12); break;
    case 'recipe': b.put(op.c, 12).put(op.r + 1, 5); break;
    case 'up': b.put(op.u, 3); break;
  }
  return b.done();
}
export function decodeOp(s) {
  if (!isCode(s, 64) || !s) return null;
  const r = new Reader(s), t = OPS[r.get(4)];
  if (!t) return null;
  const cell = () => { const c = r.get(12); if (c >= N) r.bad = true; return c; };
  let op = { t };
  switch (t) {
    case 'put': {
      const c = cell();
      op = { t, x: cx(c), z: cz(c), k: r.get(4), d: r.get(2), r: r.get(5) - 1 };
      if (op.k >= MACHINES.length || op.r >= RECIPES.length) return null;
      break;
    }
    case 'belt': { const run = readRun(r, T.maxPathCells); if (!run) return null; op = { t, ...run }; break; }
    case 'split': op = { t, c: cell(), d: r.get(2), s: r.get(2) }; break;
    case 'del': {
      const n = r.get(5);
      if (!n || n > MAX_DEL) return null;
      op = { t, cells: Array.from({ length: n }, cell) };
      break;
    }
    case 'rot': case 'clear': op = { t, c: cell() }; break;
    case 'recipe': op = { t, c: cell(), r: r.get(5) - 1 }; if (op.r >= RECIPES.length) return null; break;
    case 'up': op = { t, u: r.get(3) }; if (op.u >= UPGRADES.length) return null; break;
  }
  return r.bad || r.left >= 6 ? null : op;
}

// ---------------------------------------------------------------- shared snapshot
export function snapshot(sim) {
  return {
    t: sim.tick, p: sim.phase, g: sim.goal.slice(), s: sim.stock.slice(), u: sim.upgrades,
    r: sim.ready ? 1 : 0, l: sim.launchAt, n: sim.launches, f: sim.firstLaunch,
    b: [sim.boostUntil, sim.boostReady], w: [sim.supply, sim.demand],
  };
}
export function adopt(sim, w) {
  sim.phase = w.p;
  sim.goal = w.g.slice();
  sim.stock = w.s.slice();
  sim.upgrades = w.u;
  sim.ready = !!w.r;
  sim.launchAt = w.l;
  sim.launches = w.n;
  sim.firstLaunch = w.f;
  [sim.boostUntil, sim.boostReady] = w.b;
}
