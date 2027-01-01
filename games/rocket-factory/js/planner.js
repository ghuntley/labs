// A foreman that proposes the next useful build. Drives hints, the title
// backdrop and the automated playthrough in tests. Uses only legal ops.
import { rules as T } from './tuning.js';
import { ITEMS, I, RECIPES, MACHINES, MI, ORE_PHASE, recipeFor, SIZE } from './data.js';
import { cellOf, inside, cx, cz, ringCells, hasOutput, frontCells, BELT, DX, DZ } from './sim.js';
import { connect, outputOf, laneItems } from './route.js';

const dist = (a, b, c, d) => Math.abs(a - c) + Math.abs(b - d);

// Where does a machine's output end up?
export function sinks(sim, m) {
  if (sim.dirty) sim.rebuild();
  const out = { hub: false, ms: new Set(), any: m.outs.length > 0, end: -1 };
  const seen = new Set();
  const walk = (tg, depth = 0) => {
    if (!tg || depth > 400) return;
    if (tg.hub) { out.hub = true; return; }
    if (tg.m) { if (MACHINES[tg.m.type].id === 'depot') out.hub = true; else out.ms.add(tg.m); return; }
    const l = tg.lane;
    if (seen.has(l)) return;
    seen.add(l);
    let cur = l;
    for (let guard = 0; guard < 2000 && cur; guard++) {
      if (cur.tile.kind === 3) { for (const o of cur.tile.outs) walk(o, depth + 1); return; }
      const n = cur.next;
      if (!n) { out.end = cur.tile.c; return; }
      if (!n.lane) { walk(n, depth + 1); return; }
      if (seen.has(n.lane)) return;
      seen.add(n.lane);
      cur = n.lane;
    }
  };
  for (const tg of m.outs) walk(tg);
  return out;
}

export function productOf(sim, m, memo = new Map()) {
  const o = outputOf(m);
  if (o >= 0) return o;
  if (memo.has(m)) return memo.get(m);
  memo.set(m, -1);
  if (!MACHINES[m.type].auto) return -1;
  for (const s of sim.machines) {
    if (s === m || !hasOutput(s.type)) continue;
    if (sinks(sim, s).ms.has(m)) {
      const p = productOf(sim, s, memo);
      const r = RECIPES.find((r) => r.machine === MACHINES[m.type].id && r.inp.length === 1 && r.inp[0][0] === p);
      if (r) { memo.set(m, r.out); return r.out; }
    }
  }
  return -1;
}

function sources(sim, m) {
  const res = [];
  for (const s of sim.machines) if (s !== m && hasOutput(s.type) && sinks(sim, s).ms.has(m)) res.push(s);
  return res;
}

function areaFree(sim, type, x, z, r, margin) {
  if (sim.check(type, x, z, r, true)) return false;
  for (const [c] of ringCells(x, z)) {
    const o = sim.occ[c];
    if (o && hasOutput(o.type)) {
      const f = frontCells(o.x, o.z, o.rot)[0];
      if (f >= 0 && cx(f) >= x && cx(f) <= x + 1 && cz(f) >= z && cz(f) <= z + 1) return false;
    }
  }
  if (!margin) return true;
  for (let j = -margin; j < 2 + margin; j++) for (let i = -margin; i < 2 + margin; i++) {
    const a = x + i, b = z + j;
    if (!inside(a, b)) return false;
    const c = cellOf(a, b);
    if (sim.occ[c] || sim.terrain[c] === 1 || sim.terrain[c] === 2) return false;
    if (sim.terrain[c] >= 3) return false;
    if (sim.tiles[c] && (i < 0 || j < 0 || i > 1 || j > 1) && margin > 0) return false;
  }
  return true;
}

function spots(sim, type, r, tx, tz, margin = 1, limit = 14) {
  const list = [];
  for (let z = 1; z < SIZE - 2; z++) for (let x = 1; x < SIZE - 2; x++) {
    const d = dist(x, z, tx, tz);
    if (d > 22) continue;
    list.push([d + ((x * 7 + z * 13) % 3) * 0.1, x, z]);
  }
  list.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [, x, z] of list) {
    if (areaFree(sim, type, x, z, r, margin)) {
      out.push([x, z]);
      if (out.length >= limit) break;
    }
  }
  if (!out.length && margin) return spots(sim, type, r, tx, tz, 0, limit);
  return out;
}

const ops = (op) => (op.pre ? [op.pre, { t: 'belt', c: op.c, dirs: op.dirs }] : [op]);

// Try placing a machine and wiring it, on the live sim, then roll back.
let depthA = 0, wasClean = true;
function attempt(sim, build) {
  budget--;
  depthA++;
  const undo = [];
  const stock = sim.stock.slice();
  const rec = sim.record;
  sim.record = false;
  const done = [];
  const savedTiles = new Map();
  const exec = (op) => {
    if (!op || op.error) return false;
    for (const o of ops(op)) {
      if (o.t === 'put') {
        if (sim.check(o.k, o.x, o.z, o.r ?? -1, true)) return false;
        const m = sim.addMachine(o.k, o.x, o.z, o.d, o.r ?? -1);
        undo.push(m);
      } else {
        const cells = o.t === 'belt' ? sim.planPath(o.c, o.dirs).cells.map((p) => p.c) : [o.c];
        for (const c of cells) if (!savedTiles.has(c)) savedTiles.set(c, sim.tiles[c]);
        const ph = sim.phase;
        if (o.t === 'split' && ph < 1) return false;
        if (sim.apply(o)) return false;
      }
      done.push(o);
    }
    return true;
  };
  let ok = false;
  try { ok = build(exec) && (depthA > 1 || !wasClean || clean(sim)); } finally {
    depthA--;
    for (const m of undo.reverse()) sim.dropMachine(m);
    for (const [c, t] of savedTiles) {
      const had = !!sim.tiles[c];
      sim.tiles[c] = t;
      sim.tileCount += (t ? 1 : 0) - (had ? 1 : 0);
    }
    sim.stock = stock;
    sim.record = rec;
    sim.touch();
    sim.rebuild();
  }
  return ok ? done : null;
}

const hubMid = (sim) => [sim.site.hub.x + 4, sim.site.hub.z + sim.site.hub.h + 3];
const facing = (x, z, tx, tz) => (Math.abs(tx - x) > Math.abs(tz - z) ? (tx > x ? 0 : 2) : tz > z ? 1 : 3);
const at = (sim, x, z) => ({ m: sim.occ[cellOf(x, z)], c: cellOf(x, z) });

function link(sim, src, dst, item) {
  const op = connect(sim, { m: src, c: src.c }, dst, { item, spacing: true, careful: true, mergeAfter: 26, noBranch: true });
  if (!op.error && dst.m && op.dirs.length > 16 + 1.6 * dist(src.x, src.z, dst.m.x, dst.m.z)) return { error: 'detour' };
  return op;
}
// True when no producer feeds a machine that cannot use its product.
function clean(sim) {
  const memo = new Map();
  for (const m of sim.machines) {
    if (!hasOutput(m.type)) continue;
    const p = productOf(sim, m, memo);
    if (p < 0) continue;
    for (const o of sinks(sim, m).ms) if (!sim.accepts(o, p)) return false;
  }
  return true;
}
function toHub(sim, src, item) {
  // Prefer a nearby depot if the hub is far.
  const depots = sim.machines.filter((m) => m.type === MI.depot);
  let best = link(sim, src, { hub: true }, item);
  for (const d of depots) {
    const op = link(sim, src, { m: d, c: d.c }, item);
    if (!op.error && (best.error || op.dirs.length + 4 < best.dirs.length)) best = op;
  }
  return best;
}
// Deliver to the hub, dropping a cargo depot nearby when the haul is long.
function deliver(sim, exec, src, item) {
  const op = toHub(sim, src, item);
  if ((!op.error && op.dirs.length <= 22) || !sim.unlocked(MI.depot)) return exec(op);
  for (const [x, z] of spread(spots(sim, MI.depot, -1, src.x + DX[src.rot] * 4, src.z + DZ[src.rot] * 4, 1, 60), 3)) {
    const sub = attempt(sim, (ex) => ex({ t: 'put', k: MI.depot, x, z, d: 0, r: -1 }) && ex(link(sim, src, at(sim, x, z), item)));
    if (sub) return sub.every(exec);
  }
  return exec(op);
}

function freeNodes(sim, ore, tx, tz) {
  return sim.site.nodes.filter((n) => n.ore === ore && !sim.occ[cellOf(n.x, n.z)] && sim.phase >= ORE_PHASE[ore])
    .sort((a, b) => dist(a.x, a.z, tx, tz) - dist(b.x, b.z, tx, tz));
}

// Build a fresh source of `item` delivering to dst (machine or hub).
let budget = 0;
function supply(sim, item, dst, depth = 0) {
  if (depth > 4 || budget <= 0) return null;
  const [hx, hz] = hubMid(sim);
  const tx = dst.m ? dst.m.x : hx, tz = dst.m ? dst.m.z : hz;
  const wire = (exec, src) => (dst.m ? exec(link(sim, src, { m: dst.m, c: dst.m.c }, item)) : deliver(sim, exec, src, item));

  // Reuse an idle producer of the same item.
  for (const s of sim.machines) {
    if (s === dst.m || !hasOutput(s.type) || productOf(sim, s) !== item) continue;
    const k = sinks(sim, s);
    if (!k.hub && ![...k.ms].some((o) => sim.accepts(o, item))) {
      const r = attempt(sim, (exec) => wire(exec, s));
      if (r) return r;
    }
  }

  if (ITEMS[item].raw) {
    for (const n of freeNodes(sim, item, tx, tz).slice(0, 3)) {
      if (budget <= 0) break;
      const pref = facing(n.x, n.z, tx, tz);
      for (const k of [0, 1, 3, 2]) {
        const d = (pref + k) & 3;
        const r = attempt(sim, (exec) => exec({ t: 'put', k: MI.drill, x: n.x, z: n.z, d, r: -1 }) && wire(exec, at(sim, n.x, n.z).m));
        if (r) return r;
      }
    }
    return tap(sim, item, dst);
  }

  const ri = recipeFor(item), rec = RECIPES[ri];
  if (sim.phase < rec.phase) return null;
  const type = MI[rec.machine];
  const r = MACHINES[type].auto && rec.inp.length === 1 ? -1 : ri;

  if (rec.inp.length === 1 && ITEMS[rec.inp[0][0]].raw) {
    // Drill plus processor, ideally back to back.
    const ore = rec.inp[0][0];
    for (const n of freeNodes(sim, ore, tx, tz).slice(0, 4)) {
      const pref = facing(n.x, n.z, tx, tz);
      for (const gap of [1, 0, 3]) for (const k of [0, 1, 3, 2]) {
        if (budget <= 0) return null;
        const d = (pref + k) & 3;
        const x = n.x + DX[d] * (2 + gap), z = n.z + DZ[d] * (2 + gap);
        if (!areaFree(sim, type, x, z, r, 0)) continue;
        if (ringCells(x, z).filter(([c]) => sim.occ[c] || sim.terrain[c] >= 3).length > 2) continue;
        const res = attempt(sim, (exec) => {
          if (!exec({ t: 'put', k: MI.drill, x: n.x, z: n.z, d, r: -1 })) return false;
          if (!exec({ t: 'put', k: type, x, z, d, r })) return false;
          const a = at(sim, n.x, n.z).m, b = at(sim, x, z).m;
          if (gap && !exec(link(sim, a, { m: b, c: b.c }, ore))) return false;
          return wire(exec, b);
        });
        if (res) return res;
      }
    }
    return tap(sim, item, dst);
  }

  // Multi-step: put the crafter between its inputs and its consumer.
  let ax = tx, az = tz, w = 2;
  for (const [inp] of rec.inp) {
    const src = anchor(sim, inp, tx, tz);
    if (src) { ax += src[0]; az += src[1]; w++; }
  }
  ax = Math.round(ax / w); az = Math.round(az / w);
  if (depth > 0 && dst.m && sim.phase >= 3) {
    const shared = tap(sim, item, dst, true);
    if (shared) return shared;
  }
  for (const [x, z] of spread(spots(sim, type, r, ax, az, 1, 200), depth ? 3 : 5)) {
    const pref = facing(x, z, tx, tz);
    for (const k of [0, 1]) {
      if (budget <= 0) return null;
      const d = (pref + k) & 3;
      const res = attempt(sim, (exec) => {
        if (!exec({ t: 'put', k: type, x, z, d, r })) return false;
        const m = at(sim, x, z).m;
        if (!wire(exec, m)) return false;
        for (const [inp] of rec.inp) {
          const sub = supply(sim, inp, { m }, depth + 1);
          if (!sub || !sub.every(exec)) return false;
        }
        return true;
      });
      if (res) return res;
    }
  }
  return tap(sim, item, dst);
}

// Split off an existing line that carries `item` to the hub.
function spread(list, n) {
  const out = [];
  for (const p of list) {
    if (out.every((q) => dist(p[0], p[1], q[0], q[1]) >= 5)) out.push(p);
    if (out.length >= n) break;
  }
  return out;
}
function tap(sim, item, dst, spare = false) {
  if (sim.phase < 1 || !dst.m) return null;
  const cands = [], memo = new Map();
  const carried = laneItems(sim, (m) => productOf(sim, m, memo));
  for (const s of sim.machines) {
    if (!hasOutput(s.type) || productOf(sim, s, memo) !== item) continue;
    const k = sinks(sim, s);
    if (!k.hub) continue;
    if (spare && [...k.ms].some((o) => sim.accepts(o, item))) continue;
    for (const o of s.outs) {
      let l = o.lane, guard = 0;
      while (l && guard++ < 100 && l.tile.kind !== 3) {
        if (carried.get(l)?.size !== 1) break;
        if (l.tile.kind === BELT && guard > 1) cands.push(l.tile);
        l = l.next?.lane;
      }
    }
  }
  cands.sort((a, b) => dist(cx(a.c), cz(a.c), dst.m.x, dst.m.z) - dist(cx(b.c), cz(b.c), dst.m.x, dst.m.z));
  for (const t of cands.filter((_, i) => i % 3 === 0).slice(0, 5)) {
    const r = attempt(sim, (exec) => exec(connect(sim, { tile: t, c: t.c }, { m: dst.m, c: dst.m.c }, { item, careful: true })));
    if (r) return r;
  }
  return null;
}

function anchor(sim, item, tx, tz, depth = 0) {
  if (ITEMS[item].raw) {
    const n = freeNodes(sim, item, tx, tz)[0] || sim.site.nodes.find((n) => n.ore === item);
    return n && [n.x, n.z];
  }
  if (depth > 3) return null;
  const rec = RECIPES[recipeFor(item)];
  return anchor(sim, rec.inp[0][0], tx, tz, depth + 1);
}

function powerPlan(sim) {
  const [hx, hz] = hubMid(sim);
  // One coal drill feeds several generators.
  for (const s of sim.machines) {
    if (s.type !== MI.drill || s.outItem !== I.coal) continue;
    const users = [...sinks(sim, s).ms].filter((o) => sim.accepts(o, I.coal));
    if (users.length >= 3 || users.some((o) => o.type !== MI.generator)) continue;
    for (const [x, z] of spread(spots(sim, MI.generator, -1, s.x, s.z, 0, 60), 4)) {
      const res = attempt(sim, (exec) => {
        if (!exec({ t: 'put', k: MI.generator, x, z, d: 0, r: -1 })) return false;
        const e = at(sim, x, z);
        if (sinks(sim, s).ms.has(e.m)) return true;
        return exec(connect(sim, { m: s, c: s.c }, e, { item: I.coal, careful: true }));
      });
      if (res) return res;
    }
  }
  for (const n of freeNodes(sim, I.coal, hx, hz).slice(0, 4)) {
    const pref = facing(n.x, n.z, hx, hz);
    for (const k of [2, 1, 3, 0]) {
      const d = (pref + k) & 3;
      for (const gap of [2, 1, 0]) {
        const x = n.x + DX[d] * (2 + gap), z = n.z + DZ[d] * (2 + gap);
        if (!areaFree(sim, MI.generator, x, z, -1, 0)) continue;
        const res = attempt(sim, (exec) => exec({ t: 'put', k: MI.drill, x: n.x, z: n.z, d, r: -1 }) &&
          exec({ t: 'put', k: MI.generator, x, z, d: 0, r: -1 }) &&
          (!gap || exec(link(sim, at(sim, n.x, n.z).m, at(sim, x, z), I.coal))));
        if (res) return res;
      }
    }
  }
  if (sim.unlocked(MI.solar)) {
    const s = spots(sim, MI.solar, -1, hx, hz + 14, 0, 1)[0];
    if (s) return [{ t: 'put', k: MI.solar, x: s[0], z: s[1], d: 0, r: -1 }];
  }
  return null;
}

export function planCost(plan) {
  const cost = new Map();
  for (const o of plan) if (o.t === 'put') for (const [i, n] of MACHINES[o.k].cost) cost.set(i, (cost.get(i) || 0) + n);
  return [...cost];
}

// Repair producers that are disconnected or missing an input.
function repair(sim) {
  for (const m of sim.machines) {
    const id = MACHINES[m.type].id;
    if (id === 'generator') {
      if (!sources(sim, m).some((s) => sim.accepts(m, productOf(sim, s)))) {
        const r = supply(sim, I.coal, { m });
        if (r) return { plan: r, why: 'feed', item: I.coal, m };
      }
      continue;
    }
    if (!hasOutput(m.type)) continue;
    const item = productOf(sim, m);
    if (m.recipe >= 0) {
      const have = new Set(sources(sim, m).map((s) => productOf(sim, s)));
      for (const [inp] of RECIPES[m.recipe].inp) if (!have.has(inp)) {
        const r = supply(sim, inp, { m });
        if (r) return { plan: r, why: 'feed', item: inp, m };
      }
    }
    if (item < 0) continue;
    const k = sinks(sim, m);
    const used = k.hub || [...k.ms].some((o) => sim.accepts(o, item));
    if (used) continue;
    if (ITEMS[item].raw) {
      const ri = RECIPES.findIndex((r) => r.inp.length === 1 && r.inp[0][0] === item && MACHINES[MI[r.machine]].auto);
      if (item === I.coal && sim.unlocked(MI.generator)) {
        for (const [x, z] of spots(sim, MI.generator, -1, m.x, m.z, 0, 12).filter((_, i) => i % 3 === 0)) {
          const r = attempt(sim, (exec) => exec({ t: 'put', k: MI.generator, x, z, d: 0, r: -1 }) && exec(link(sim, m, at(sim, x, z), item)));
          if (r) return { plan: r, why: 'use', item, m };
        }
      } else if (ri >= 0) {
        const type = MI[RECIPES[ri].machine];
        for (const [x, z] of spots(sim, type, -1, m.x + DX[m.rot] * 3, m.z + DZ[m.rot] * 3, 0, 16).filter((_, i) => i % 3 === 0)) {
          const [hx, hz] = hubMid(sim);
          const r = attempt(sim, (exec) => exec({ t: 'put', k: type, x, z, d: facing(x, z, hx, hz), r: -1 }) &&
            (sinks(sim, m).ms.has(at(sim, x, z).m) || exec(link(sim, m, at(sim, x, z), item))) && deliver(sim, exec, at(sim, x, z).m, RECIPES[ri].out));
          if (r) return { plan: r, why: 'use', item, m };
        }
      }
      continue;
    }
    const r = attempt(sim, (exec) => deliver(sim, exec, m, item));
    if (r) return { plan: r, why: 'deliver', item, m };
  }
  return null;
}

export function lines(sim) {
  const count = new Map(), memo = new Map();
  for (const m of sim.machines) {
    if (!hasOutput(m.type)) continue;
    const p = productOf(sim, m, memo);
    if (p >= 0 && sinks(sim, m).hub) count.set(p, (count.get(p) || 0) + 1);
  }
  return count;
}

// Next project for the foreman: { plan, why, item } or null.
export function suggest(sim, { expand = true, maxLines = 2, want = -1 } = {}) {
  if (sim.dirty) sim.rebuild();
  budget = 400;
  wasClean = clean(sim);
  const fix = repair(sim);
  // The player asked about one goal in particular.
  if (want >= 0 && !ITEMS[want].raw && !(fix && productOf(sim, fix.m) === want)) {
    budget = 600;
    const had = lines(sim).get(want);
    const p = supply(sim, want, { hub: true });
    if (p) return { plan: p, why: had ? 'expand' : 'make', item: want };
  }
  if (fix) return fix;
  let cap = T.hubPowerKw, demand = 0;
  for (const m of sim.machines) {
    demand += MACHINES[m.type].kw;
    if (m.type === MI.generator) cap += T.generatorKw; else if (m.type === MI.solar) cap += T.solarKw;
  }
  if (sim.has(2)) demand *= T.gridTuningPct / 100;
  if (sim.unlocked(MI.generator) && demand + 100 > cap) {
    const p = powerPlan(sim);
    if (p) return { plan: p, why: 'power', item: I.coal };
  }
  const have = lines(sim);
  const wanted = sim.ready ? [] : sim.goals.filter(([, n], g) => sim.goal[g] < n).map(([i]) => i);
  for (const item of wanted) {
    if (!have.get(item)) {
      budget = 500;
      const p = supply(sim, item, { hub: true });
      if (p) return { plan: p, why: 'make', item };
    }
  }
  // Keep construction materials flowing.
  for (const item of [I.plate, I.gear, I.circuit, I.steel]) {
    if (sim.phase >= RECIPES[recipeFor(item)].phase && !have.get(item) && sim.phase > 0) {
      budget = 300;
      const p = supply(sim, item, { hub: true });
      if (p) return { plan: p, why: 'make', item };
    }
  }
  if (expand) {
    for (const item of wanted) {
      if ((have.get(item) || 0) < maxLines) {
        budget = 250;
        const p = supply(sim, item, { hub: true });
        if (p) return { plan: p, why: 'expand', item };
      }
    }
  }
  return null;
}

// Instantly raise a working factory up to `phase` (title backdrop, demos, capture).
export function prefab(sim, phase, { lines: maxLines = 1, limit = 60 } = {}) {
  const rec = sim.record;
  sim.record = false;
  const grow = (n) => {
    for (let i = 0; i < n; i++) {
      sim.stock.fill(500);
      const s = suggest(sim, { maxLines });
      if (!s) break;
      for (const o of s.plan) sim.apply(o);
      sim.puppet = true; sim.run(5); sim.puppet = false;
    }
  };
  for (let p = 0; p <= Math.min(phase, 4); p++) {
    grow(limit);
    sim.stock.fill(0);
    if (p < phase) { sim.goal = sim.goals.map(([, n]) => n); sim.checkPhase(); }
  }
  sim.stock.fill(0);
  sim.ready = false;
  sim.goal = sim.goals.map(() => 0);
  sim.puppet = true; sim.run(400); sim.puppet = false;
  sim.goal = sim.goals.map(([, n]) => Math.floor(n * 0.4));
  sim.stock.fill(0);
  for (const [i, n] of [[I.plate, 240], [I.gear, 80], [I.circuit, 60], [I.steel, 80]]) sim.stock[i] = n;
  sim.record = rec;
  sim.events.length = 0;
  return sim;
}
