// Belt auto-router: A* over (cell, heading) with turn and crossing costs.
import { rules as T } from './tuning.js';
import { MACHINES, RECIPES } from './data.js';
import { BELT, BRIDGE, SPLIT, N, DX, DZ, cx, cz, cellOf, inside, step, opposite, frontCells, ringCells, hasOutput, hasInput } from './sim.js';

class Heap {
  constructor() { this.a = []; }
  push(f, v) {
    const a = this.a;
    let i = a.length;
    a.push([f, v]);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= f) break;
      a[i] = a[p]; i = p;
    }
    a[i] = [f, v];
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      let i = 0;
      for (;;) {
        let k = 2 * i + 1;
        if (k >= a.length) break;
        if (k + 1 < a.length && a[k + 1][0] < a[k][0]) k++;
        if (a[k][0] >= last[0]) break;
        a[i] = a[k]; i = k;
      }
      a[i] = last;
    }
    return top[1];
  }
  get size() { return this.a.length; }
}

export function outputOf(m) {
  if (m.outItem >= 0) return m.outItem;
  if (m.active >= 0) return RECIPES[m.active].out;
  return -1;
}

// starts: [{c, d}] where d is the heading on entering c (or -1 for any).
// goals: Map cell -> list of allowed exit headings (empty list = any).
export function search(sim, starts, goals, opts = {}) {
  if (!starts.length || !goals.size) return null;
  const gl = [...goals.keys()];
  const h = (c) => {
    let best = 1e9;
    const x = cx(c), z = cz(c);
    for (const g of gl) { const v = Math.abs(cx(g) - x) + Math.abs(cz(g) - z); if (v < best) best = v; }
    return best * 10;
  };
  const avoid = opts.avoid;
  // Extra cost for brushing past machines that would steal or for crowding.
  const sideCost = (c) => {
    let cost = 0;
    if (sim.terrain[c] >= 3) cost += 25;
    if (avoid?.has(c)) cost += 30;
    for (let d = 0; d < 4; d++) {
      const n = step(c, d);
      if (n < 0) continue;
      const m = sim.occ[n];
      if (m && m !== opts.src && m !== opts.dst) {
        cost += opts.spacing ? 4 : 1;
      } else if (sim.tiles[n] && opts.spacing) cost += 3;
    }
    return cost;
  };
  const free = (c) => c >= 0 && sim.terrain[c] !== 1 && sim.terrain[c] !== 2 && !sim.occ[c];
  // Would some other belt or machine pour into cell c?
  const startCells = new Set(starts.map((s) => s.c));
  const influx = (c) => {
    for (let d = 0; d < 4; d++) {
      const n = step(c, d);
      if (n < 0) continue;
      const back = opposite(d), t = sim.tiles[n], m = sim.occ[n];
      if (t) {
        if (t.kind === BELT ? t.dir === back : t.kind === BRIDGE ? t.lanes[back & 1].dir === back : t.dir === back) return true;
      } else if (m && hasOutput(m.type) && m.rot === back && frontCells(m.x, m.z, m.rot)[0] === c) return true;
    }
    return false;
  };
  const gScore = new Map(), came = new Map();
  const heap = new Heap();
  const startSet = new Map();
  for (const s of starts) {
    if (!free(s.c)) continue;
    const t = sim.tiles[s.c];
    if (t && !s.reuse) continue;
    startSet.set(s.c, s);
    for (let d = 0; d < 4; d++) {
      if (s.d >= 0 && d === opposite(s.d)) continue;
      if (s.only !== undefined && s.only !== d) continue;
      const key = s.c * 4 + d;
      const g = (s.cost || 0) + (s.d >= 0 && s.d !== d ? 6 : 0);
      if (g < (gScore.get(key) ?? Infinity)) { gScore.set(key, g); came.set(key, -1); heap.push(g + h(s.c), key); }
    }
  }
  let found = -1, expanded = 0;
  const closed = new Set();
  while (heap.size && expanded < 12000) {
    const key = heap.pop();
    if (closed.has(key)) continue;
    closed.add(key);
    expanded++;
    const c = key >> 2, d = key & 3, g = gScore.get(key);
    const goal = goals.get(c);
    if (goal && (!goal.length || goal.includes(d))) { found = key; break; }
    const n = step(c, d);
    if (!free(n)) continue;
    const nt = sim.tiles[n];
    const nGoal = goals.get(n);
    let extra = 10;
    let forced = false;
    if (nt) {
      if (nGoal) {
        if (nt.kind === BRIDGE) continue;
      } else if (nt.kind === BELT && (nt.dir & 1) !== (d & 1) && sim.flowsThrough(n) && !opts.noBridge) { extra = 45; forced = true; }
      else if (nt.kind === BRIDGE && (d & 1 ? nt.dir2 : nt.dir) === d) { extra = 30; forced = true; }
      else continue;
    } else {
      if (influx(n) && !startCells.has(n)) { if (opts.careful) continue; extra += 80; }
      if (!nGoal) extra += sideCost(n);
    }
    for (const turn of forced ? [0] : [0, 1, 3]) {
      const nd = (d + turn) & 3;
      if (nt && nGoal && turn) continue;
      const nk = n * 4 + nd;
      const ng = g + extra + (turn ? 8 : 0);
      if (ng < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, ng); came.set(nk, key); heap.push(ng + h(n), nk);
      }
    }
  }
  if (found < 0) return null;
  const dirs = [];
  let k = found, c = found >> 2;
  for (;;) {
    dirs.push(k & 3);
    c = k >> 2;
    const p = came.get(k);
    if (p < 0) break;
    k = p;
  }
  dirs.reverse();
  if (dirs.length > T.maxPathCells) return null;
  const plan = sim.planPath(c, dirs);
  return plan.error ? null : { t: 'belt', c, dirs };
}

export function hubGoals(sim) {
  const { x, z, w, h } = sim.site.hub, goals = new Map();
  const add = (a, b, d) => {
    if (!inside(a, b)) return;
    const c = cellOf(a, b);
    if (sim.tiles[c] || sim.occ[c] || sim.terrain[c] === 2) return;
    goals.set(c, [d]);
  };
  for (let i = 0; i < w; i++) { add(x + i, z + h, 3); add(x + i, z - 1, 1); }
  for (let i = 0; i < h; i++) { add(x - 1, z + i, 0); add(x + w, z + i, 2); }
  return goals;
}
export function inputGoals(sim, m) {
  const goals = new Map();
  const front = hasOutput(m.type) ? frontCells(m.x, m.z, m.rot) : [];
  for (const [c, d] of ringCells(m.x, m.z)) {
    if (front.includes(c) || sim.tiles[c] || sim.occ[c] || sim.terrain[c] === 1 || sim.terrain[c] === 2) continue;
    goals.set(c, [d]);
  }
  return goals;
}
export function outputStarts(sim, m) {
  if (!hasOutput(m.type)) return [];
  return frontCells(m.x, m.z, m.rot).filter((c) => c >= 0 && !sim.tiles[c] && !sim.occ[c] && sim.terrain[c] !== 1 && sim.terrain[c] !== 2)
    .map((c) => ({ c, d: m.rot }));
}

// What lives under a cell, as a routing endpoint.
export function endpoint(sim, c) {
  if (c < 0 || c >= N) return null;
  if (sim.terrain[c] === 1) return { hub: true, c };
  if (sim.occ[c]) return { m: sim.occ[c], c };
  if (sim.tiles[c]) return { tile: sim.tiles[c], c };
  return { c };
}

function isDeadEnd(sim, t) {
  if (t.kind !== BELT) return false;
  return !sim.target(t.c, t.dir);
}

// Route a belt between two endpoints. Returns an op or {error}.
export function connect(sim, a, b, opts = {}) {
  if (!a || !b) return { error: 'Pick a start and an end' };
  if (a.hub) return { error: 'Belts carry goods into the hub. Start from a machine.' };
  if (a.m && a.m === b.m) return { error: 'Drag to another building' };
  let starts = [], item = -1;
  if (a.m) {
    if (!hasOutput(a.m.type)) return { error: `${MACHINES[a.m.type].name} has no output` };
    item = opts.item ?? outputOf(a.m);
    starts = outputStarts(sim, a.m);
    if (!starts.length) {
      // Continue a dangling belt, or branch off the running one.
      const c = frontCells(a.m.x, a.m.z, a.m.rot)[0];
      if (c >= 0 && sim.laneInto(c, a.m.rot)) {
        const end = traceEnd(sim, c);
        if (end >= 0 && isDeadEnd(sim, sim.tiles[end])) starts.push({ c: end, d: sim.tiles[end].dir, reuse: true });
        else if (sim.phase >= 1 && !opts.noBranch) {
          const goals = goalsFor(sim, b);
          if (goals.error) return goals;
          if (b.m && item >= 0 && !sim.accepts(b.m, item) && !opts.force) return { error: `${MACHINES[b.m.type].name} can't use that`, wrong: item };
          if (sim.dirty) sim.rebuild();
          const gc = b.c ?? [...goals.keys()][0] ?? c, gx = cx(gc), gz = cz(gc);
          const along = [];
          let cur = c, d = a.m.rot;
          for (let i = 0; i < 80 && cur >= 0 && sim.tiles[cur]; i++) {
            const t = sim.tiles[cur];
            if (t.kind === SPLIT) break;
            if (t.kind === BELT) {
              d = t.dir;
              if (i > 0 && t.lanes[0].fedBy > 1) break; // mixed beyond here
              along.push(t);
            }
            cur = step(cur, d);
          }
          along.sort((p, q) => Math.abs(cx(p.c) - gx) + Math.abs(cz(p.c) - gz) - Math.abs(cx(q.c) - gx) - Math.abs(cz(q.c) - gz));
          for (const t of along.filter((_, i) => i % 2 === 0).slice(0, 4)) {
            const r = branch(sim, { tile: t, c: t.c }, b, { ...opts, item });
            if (!r.error) return r;
          }
          return { error: 'No room to branch off that output' };
        }
      }
    }
    if (!starts.length) return { error: 'Output is blocked. Rotate the machine or clear its front.' };
  } else if (a.tile) {
    if (a.tile.kind === SPLIT) {
      for (const k of [0, 1, 3]) {
        const d = (a.tile.dir + k) & 3, n = step(a.c, d);
        if (n >= 0) starts.push({ c: n, d, only: k ? d : undefined });
      }
    } else if (a.tile.kind === BELT) {
      item = a.tile.lanes[0].flow;
      if (isDeadEnd(sim, a.tile)) starts = [{ c: a.c, d: -1, reuse: true }];
      else {
        // Branch off a running belt through a new splitter.
        return branch(sim, a, b, opts);
      }
    } else return { error: 'Start from a straight belt' };
  } else {
    if (sim.terrain[a.c] === 2) return { error: 'Blocked by rocks' };
    starts = [{ c: a.c, d: -1 }];
  }
  const goals = goalsFor(sim, b);
  if (goals.error) return goals;
  if (b.m && item >= 0 && !sim.accepts(b.m, item)) {
    if (!opts.force) return { error: `${MACHINES[b.m.type].name} can't use that`, wrong: item };
  }
  let op = search(sim, starts, goals, { ...opts, src: a.m, dst: b.m });
  if (b.hub && (!op || op.dirs.length > (opts.mergeAfter ?? 30))) {
    // Long haul: join a belt that already runs to the hub.
    const merged = new Map();
    for (const t of hubBound(sim)) if (t.lanes[0].fedBy < 2) merged.set(t.c, [0, 1, 2, 3].filter((d) => d !== opposite(t.dir)));
    if (merged.size) {
      const alt = search(sim, starts, merged, { ...opts, src: a.m });
      if (alt && alt.dirs.length > 1 && (!op || alt.dirs.length + 6 < op.dirs.length)) op = alt;
    }
  }
  if (op) return op;
  return { error: 'No clear route for a belt' };
}

function goalsFor(sim, b) {
  if (b.hub) return hubGoals(sim);
  if (b.m) {
    if (!hasInput(b.m.type)) return { error: `${MACHINES[b.m.type].name} takes no input` };
    const g = inputGoals(sim, b.m);
    return g.size ? g : { error: 'No free side on that building' };
  }
  if (b.tile) {
    if (b.tile.kind === BRIDGE) return { error: 'Cannot join a bridge' };
    return new Map([[b.c, [0, 1, 2, 3].filter((d) => d !== opposite(b.tile.dir))]]);
  }
  if (sim.terrain[b.c] === 2) return { error: 'Blocked by rocks' };
  return new Map([[b.c, []]]);
}

function branch(sim, a, b, opts) {
  if (sim.phase < 1) return { error: 'That belt is already connected. Drag from its end.' };
  const goals = goalsFor(sim, b);
  if (goals.error) return goals;
  const carried = opts.item ?? a.tile.lanes[0].flow;
  if (b.m && carried >= 0 && !sim.accepts(b.m, carried) && !opts.force) return { error: `${MACHINES[b.m.type].name} can't use that`, wrong: carried };
  const starts = [];
  for (const k of [1, 3]) {
    const d = (a.tile.dir + k) & 3, n = step(a.c, d);
    if (n >= 0) starts.push({ c: n, d, only: d });
  }
  const op = search(sim, starts, goals, { dst: b.m, ...opts });
  if (!op) return { error: 'No clear route for a branch' };
  return { ...op, pre: { t: 'split', c: a.c, d: a.tile.dir, s: op.dirs[0] === ((a.tile.dir + 1) & 3) ? 1 : 2 } };
}

export function traceEnd(sim, c) {
  const seen = new Set();
  let d = sim.tiles[c]?.dir;
  while (c >= 0 && sim.tiles[c] && !seen.has(c)) {
    seen.add(c);
    const t = sim.tiles[c];
    if (t.kind === SPLIT) return -1;
    d = t.kind === BRIDGE ? t.lanes[d & 1].dir : t.dir;
    const n = step(c, d);
    if (n < 0 || !sim.tiles[n]) return c;
    c = n;
  }
  return -1;
}

// Choose a sensible facing for a new machine.
export function autoFacing(sim, type, x, z, fallback = 0) {
  if (!hasOutput(type)) return fallback;
  const hub = sim.site.hub;
  const hx = hub.x + hub.w / 2 - (x + 1), hz = hub.z + hub.h / 2 - (z + 1);
  let best = fallback, score = -1e9;
  for (let d = 0; d < 4; d++) {
    let s = (DX[d] * hx + DZ[d] * hz) * 0.5 + (d === fallback ? 0.5 : 0);
    let open = 0;
    for (const c of frontCells(x, z, d)) {
      if (c < 0 || sim.terrain[c] === 2) continue;
      if (sim.terrain[c] === 1) { s += MACHINES[type].id === 'drill' ? -20 : 40; open++; continue; }
      const o = sim.occ[c];
      if (o) { if (hasInput(o.type)) { s += 30; open++; } continue; }
      if (sim.tiles[c]) { if (sim.laneInto(c, d)) { s += 25; open++; } continue; }
      open++;
      const c2 = step(c, d);
      if (c2 >= 0 && !sim.occ[c2] && sim.terrain[c2] !== 2) s += 4;
      if (sim.terrain[c] >= 3) s -= 6;
    }
    if (!open) s -= 1000;
    if (s > score) { score = s; best = d; }
  }
  return best;
}

// Belt cells whose every path ends in the hub or a depot.
export function hubBound(sim) {
  if (sim.dirty) sim.rebuild();
  const memo = new Map();
  const test = (l) => {
    if (memo.has(l)) return memo.get(l);
    memo.set(l, false);
    let ok;
    const one = (tg) => !!tg && (tg.hub || (tg.m ? MACHINES[tg.m.type].id === 'depot' : test(tg.lane)));
    if (l.tile.kind === SPLIT) ok = l.tile.outs.length > 0 && l.tile.outs.every(one);
    else ok = one(l.next);
    memo.set(l, ok);
    return ok;
  };
  // order is downstream first, so this stays shallow.
  for (const l of sim.order) test(l);
  const out = [];
  for (const l of sim.order) if (l.tile.kind === BELT && memo.get(l)) out.push(l.tile);
  return out;
}

// Items known to travel through each lane, from producer topology.
export function laneItems(sim, productOf) {
  if (sim.dirty) sim.rebuild();
  const map = new Map();
  for (const m of sim.machines) {
    if (!m.outs.length) continue;
    const item = productOf(m);
    if (item < 0) continue;
    const todo = m.outs.map((o) => o.lane).filter(Boolean);
    while (todo.length) {
      const l = todo.pop();
      let set = map.get(l);
      if (!set) map.set(l, (set = new Set()));
      if (set.has(item)) continue;
      set.add(item);
      if (l.tile.kind === SPLIT) { for (const o of l.tile.outs) if (o.lane) todo.push(o.lane); }
      else if (l.next?.lane) todo.push(l.next.lane);
    }
  }
  return map;
}
