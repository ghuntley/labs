// Deterministic factory simulation. Runs in the browser and on the realtime hub.
import { rules as T } from './tuning.js';
import { ITEMS, I, RECIPES, MACHINES, MI, UPGRADES, PHASES, ORE_PHASE, SPLITTER_PHASE, SIZE, phaseDef, site, recipesOf } from './data.js';

export const DX = [1, 0, -1, 0];
export const DZ = [0, 1, 0, -1];
export const N = SIZE * SIZE;
export const inside = (x, z) => x >= 0 && z >= 0 && x < SIZE && z < SIZE;
export const cellOf = (x, z) => z * SIZE + x;
export const cx = (c) => c % SIZE;
export const cz = (c) => (c / SIZE) | 0;
export const step = (c, d) => {
  const x = cx(c) + DX[d], z = cz(c) + DZ[d];
  return inside(x, z) ? cellOf(x, z) : -1;
};
export const opposite = (d) => (d + 2) & 3;

// Tile kinds.
export const BELT = 1, BRIDGE = 2, SPLIT = 3;
// Machine status.
export const ST = { idle: 0, work: 1, starved: 2, blocked: 3, nopower: 4, norecipe: 5 };

const AUTO = recipesOf('smelter').concat(recipesOf('refinery')).filter((r) => RECIPES[r].inp.length === 1);
export const needsRecipe = (type) => {
  const m = MACHINES[type];
  return !m.auto && recipesOf(m.id).length > 0;
};
export const validRecipe = (type, r) => {
  const m = MACHINES[type];
  if (r === -1) return !needsRecipe(type);
  const rec = RECIPES[r];
  if (!rec || rec.machine !== m.id) return false;
  return !(m.auto && rec.inp.length === 1);
};
export const isSink = (type) => MACHINES[type].id === 'depot';
export const hasOutput = (type) => !['generator', 'solar', 'depot'].includes(MACHINES[type].id);
export const hasInput = (type) => !['drill', 'solar'].includes(MACHINES[type].id);

// The single output cell in front of a 2x2 machine (returned as a list).
export function port(x, z, rot) {
  return [[x + 2, z + 1], [x, z + 2], [x - 1, z], [x + 1, z - 1]][rot];
}
export function frontCells(x, z, rot) {
  const [fx, fz] = port(x, z, rot);
  return [inside(fx, fz) ? cellOf(fx, fz) : -1];
}
// Every cell around a 2x2 footprint with the direction pointing inward.
export function ringCells(x, z) {
  const out = [];
  for (let i = 0; i < 2; i++) {
    const c = [[x + 2, z + i, 2], [x + i, z + 2, 3], [x - 1, z + i, 0], [x + i, z - 1, 1]];
    for (const [a, b, d] of c) if (inside(a, b)) out.push([cellOf(a, b), d]);
  }
  return out;
}

const slot = (tick) => (((Math.floor(tick / 10) % 60) + 60) % 60);
const lane = (dir) => ({ dir, items: [], next: null, moved: 0, moving: 0, flow: -1 });

export class Sim {
  constructor(seed = 0, opts = {}) {
    this.seed = seed;
    this.site = site(seed);
    this.tick = 0;
    this.terrain = new Uint8Array(N); // 1 hub, 2 rock, 3+ node index+3
    const { hub, nodes, rocks } = this.site;
    for (let z = hub.z; z < hub.z + hub.h; z++) for (let x = hub.x; x < hub.x + hub.w; x++) this.terrain[cellOf(x, z)] = 1;
    for (const r of rocks) for (let z = r.z; z < r.z + r.h; z++) for (let x = r.x; x < r.x + r.w; x++) this.terrain[cellOf(x, z)] = 2;
    nodes.forEach((n, i) => {
      for (let k = 0; k < 4; k++) this.terrain[cellOf(n.x + (k & 1), n.z + (k >> 1))] = 3 + i;
    });
    this.tiles = new Array(N).fill(null);
    this.occ = new Array(N).fill(null);
    this.machines = [];
    this.tileCount = 0;
    this.stock = ITEMS.map((it) => T.startStock[it.id] || 0);
    this.made = ITEMS.map(() => 0);
    this.phase = 0;
    this.goal = phaseDef(0).goal.map(() => 0);
    this.upgrades = 0;
    this.ready = false; // project complete, awaiting launch
    this.launchAt = -1; // tick the launch began
    this.launches = 0;
    this.firstLaunch = 0; // seconds of play at first launch
    this.boostUntil = 0;
    this.boostReady = 0;
    this.supply = T.hubPowerKw;
    this.demand = 0;
    this.power = 100;
    this.rev = 0;
    this.dirty = true;
    this.order = [];
    this.events = [];
    this.record = !!opts.record;
    this.puppet = !!opts.puppet; // co-op mirror: the hub decides progress
    this.rate = new Array(60).fill(0); // deliveries per second, ring buffer
    this.delivered = 0;
  }

  emit(e) { if (this.record && this.events.length < 400) this.events.push(e); }

  // ------------------------------------------------------------ queries
  nodeAt(c) { const t = this.terrain[c]; return t >= 3 ? this.site.nodes[t - 3] : null; }
  has(u) { return !!(this.upgrades & (1 << u)); }
  unlocked(type) { return this.phase >= MACHINES[type].phase; }
  recipeOpen(r) { return r === -1 || this.phase >= RECIPES[r].phase; }
  affords(cost) { return cost.every(([i, n]) => this.stock[i] >= n); }
  pay(cost, sign = 1) { for (const [i, n] of cost) this.stock[i] = Math.max(0, Math.min(T.stockCap, this.stock[i] - n * sign)); }
  get goals() { return phaseDef(this.phase).goal; }
  beltSpeed() { return this.has(0) ? T.expressUnitsPerTick : T.beltUnitsPerTick; }
  boosting() { return this.tick < this.boostUntil; }
  launching() { return this.launchAt >= 0; }

  // Returns '' when placeable, otherwise a reason.
  check(type, x, z, recipe = -1, free = false) {
    const def = MACHINES[type];
    if (!def) return 'Unknown building';
    if (!free && !this.unlocked(type)) return `${def.name} unlocks later`;
    if (!validRecipe(type, recipe)) return 'Pick a recipe';
    if (!free && !this.recipeOpen(recipe)) return 'That recipe unlocks later';
    if (!inside(x, z) || !inside(x + 1, z + 1)) return 'Outside the site';
    if (this.machines.length >= T.maxMachines) return 'Machine limit reached';
    if (def.id === 'drill') {
      const n = this.nodeAt(cellOf(x, z));
      if (!n || n.x !== x || n.z !== z) return 'Drills go on a deposit';
      if (!free && this.phase < ORE_PHASE[n.ore]) return `${ITEMS[n.ore].name} unlocks in phase ${ORE_PHASE[n.ore] + 1}`;
    }
    for (let k = 0; k < 4; k++) {
      const c = cellOf(x + (k & 1), z + (k >> 1)), t = this.terrain[c];
      if (t === 1) return 'Too close to the launch pad';
      if (t === 2) return 'Blocked by rocks';
      if (t >= 3 && def.id !== 'drill') return 'Keep deposits free for drills';
      if (this.occ[c] || this.tiles[c]) return 'Something is already here';
    }
    if (!free && !this.affords(def.cost)) return 'Not enough materials';
    return '';
  }

  // ------------------------------------------------------------ mutation
  addMachine(type, x, z, rot, recipe) {
    const m = {
      type, x, z, rot, recipe, c: cellOf(x, z), active: recipe, inv: [0, 0], out: 0, outItem: -1,
      prog: 0, busy: false, status: ST.idle, fuel: 0, burn: 0, fuelKind: I.coal, flip: 0, fed: null, made: 0, outs: [],
    };
    if (MACHINES[type].id === 'drill') m.outItem = this.nodeAt(m.c).ore;
    for (let k = 0; k < 4; k++) this.occ[cellOf(x + (k & 1), z + (k >> 1))] = m;
    let i = this.machines.length;
    while (i > 0 && this.machines[i - 1].c > m.c) i--;
    this.machines.splice(i, 0, m);
    this.touch();
    return m;
  }
  dropMachine(m) {
    for (let k = 0; k < 4; k++) this.occ[cellOf(m.x + (k & 1), m.z + (k >> 1))] = null;
    this.machines.splice(this.machines.indexOf(m), 1);
    this.touch();
  }
  // dir2: second axis of a bridge, or the open sides of a splitter (1 right, 2 left).
  setTile(c, kind, dir, dir2 = kind === SPLIT ? 3 : 0) {
    const old = this.tiles[c];
    if (!kind) {
      if (old) { this.tiles[c] = null; this.tileCount--; this.touch(); }
      return null;
    }
    if (!old) this.tileCount++;
    const t = { c, kind, dir, dir2: kind === BELT ? 0 : dir2, lanes: [lane(dir)], rr: 0 };
    if (kind === BRIDGE) t.lanes.push(lane(dir2));
    if (old) for (const l of t.lanes) {
      const prev = old.lanes.find((o) => o.dir === l.dir) || (old.kind !== BRIDGE && kind !== BRIDGE ? old.lanes[0] : null);
      if (prev) l.items = prev.items;
    }
    this.tiles[c] = t;
    this.touch();
    return t;
  }
  touch() { this.dirty = true; this.rev++; }
  resetMachine(m) {
    Object.assign(m, { active: m.recipe, inv: [0, 0], out: 0, prog: 0, busy: false, status: ST.idle, worked: undefined });
    if (MACHINES[m.type].id !== 'drill') m.outItem = -1;
  }

  // Work out what laying a belt path would do, without changing anything.
  // path: { c: start cell, dirs: [d0..dn-1] } one direction per cell.
  planPath(c0, dirs) {
    const cells = [];
    let c = c0, added = 0;
    if (c < 0 || c >= N || !dirs.length || dirs.length > T.maxPathCells) return { error: 'Path too long', cells };
    const seen = new Set();
    for (let i = 0; i < dirs.length; i++) {
      const d = dirs[i];
      if (c < 0) return { error: 'Outside the site', cells };
      if (seen.has(c)) return { error: 'Path crosses itself', cells };
      seen.add(c);
      const t = this.terrain[c];
      if (t === 1) return { error: 'Too close to the launch pad', cells };
      if (t === 2) return { error: 'Blocked by rocks', cells };
      if (this.occ[c]) return { error: 'Blocked by a building', cells };
      const old = this.tiles[c];
      const straight = i > 0 && i < dirs.length - 1 && dirs[i - 1] === d;
      let op = { c, kind: BELT, dir: d, dir2: 0 };
      if (!old) added++;
      else if (old.kind === BELT) {
        if ((old.dir & 1) !== (d & 1) && straight && this.flowsThrough(c)) {
          op = d & 1 ? { c, kind: BRIDGE, dir: old.dir, dir2: d } : { c, kind: BRIDGE, dir: d, dir2: old.dir };
        } else if (i === dirs.length - 1 && i > 0) op = { c, kind: BELT, dir: old.dir, dir2: 0, keep: true };
      } else if (old.kind === BRIDGE) {
        const along = d & 1 ? old.dir2 : old.dir;
        if (along !== d || (i > 0 && dirs[i - 1] !== d)) return { error: 'Cross bridges in a straight line', cells };
        op = { c, kind: BRIDGE, dir: old.dir, dir2: old.dir2, keep: true };
      } else if (old.kind === SPLIT) {
        op = { c, kind: SPLIT, dir: old.dir, dir2: old.dir2, keep: true };
      }
      if (i === 0 && !old) {
        // Leading a new belt out of a splitter's side opens that side.
        const b = step(c, opposite(d)), sp = b >= 0 ? this.tiles[b] : null;
        if (sp && sp.kind === SPLIT) {
          const bit = d === ((sp.dir + 1) & 3) ? 1 : d === ((sp.dir + 3) & 3) ? 2 : 0;
          if (bit && !(sp.dir2 & bit)) cells.push({ c: b, kind: SPLIT, dir: sp.dir, dir2: sp.dir2 | bit });
        }
      }
      cells.push(op);
      c = step(c, d);
    }
    if (this.tileCount + added > T.maxBelts) return { error: 'Belt limit reached', cells };
    return { error: '', cells };
  }
  // A belt that is part of a straight run can be bridged.
  flowsThrough(c) {
    const t = this.tiles[c];
    const a = step(c, t.dir), b = step(c, opposite(t.dir));
    const feedsOn = a >= 0 && (this.tiles[a] || this.occ[a] || this.terrain[a] === 1);
    const fedBy = b >= 0 && (this.tiles[b] || this.occ[b]);
    return !!(feedsOn && fedBy);
  }

  // Single entry point for every player action. Returns '' or a reason.
  apply(op) {
    switch (op.t) {
      case 'put': {
        const r = op.r ?? -1;
        const err = this.check(op.k, op.x, op.z, r);
        if (err) return err;
        if (!(op.d >= 0 && op.d < 4)) return 'Bad rotation';
        this.pay(MACHINES[op.k].cost);
        const m = this.addMachine(op.k, op.x, op.z, op.d, r);
        if (!this.fits()) { this.dropMachine(m); this.pay(MACHINES[op.k].cost, -1); return 'Site plan is full'; }
        this.emit({ e: 'put', m });
        return '';
      }
      case 'belt': {
        const plan = this.planPath(op.c, op.dirs);
        if (plan.error) return plan.error;
        const before = plan.cells.map((p) => this.tiles[p.c]);
        for (const p of plan.cells) if (!p.keep) this.setTile(p.c, p.kind, p.dir, p.dir2);
        if (!this.fits()) {
          plan.cells.forEach((p, i) => {
            const had = !!this.tiles[p.c];
            this.tiles[p.c] = before[i];
            this.tileCount += (before[i] ? 1 : 0) - (had ? 1 : 0);
          });
          this.touch();
          return 'Site plan is full';
        }
        this.emit({ e: 'belt', cells: plan.cells.map((p) => p.c) });
        return '';
      }
      case 'split': {
        const c = op.c;
        if (this.phase < SPLITTER_PHASE) return 'Splitters unlock later';
        if (!(c >= 0 && c < N)) return 'Outside the site';
        const t = this.terrain[c];
        if (t === 1 || t === 2 || this.occ[c]) return 'Blocked';
        const old = this.tiles[c];
        if (old && old.kind === BRIDGE) return 'Cannot split a bridge';
        if (!old && this.tileCount >= T.maxBelts) return 'Belt limit reached';
        this.setTile(c, SPLIT, old && old.kind === BELT ? old.dir : op.d & 3, op.s ?? 3);
        if (!this.fits()) { this.setTile(c, 0); if (old) { this.tiles[c] = old; this.tileCount++; } return 'Site plan is full'; }
        this.emit({ e: 'belt', cells: [c] });
        return '';
      }
      case 'del': {
        let n = 0;
        for (const c of op.cells) {
          if (!(c >= 0 && c < N)) continue;
          const m = this.occ[c];
          if (m) {
            this.pay(MACHINES[m.type].cost, -1);
            this.dropMachine(m);
            this.emit({ e: 'del', m });
            n++;
          } else if (this.tiles[c]) {
            this.setTile(c, 0);
            this.emit({ e: 'unbelt', c });
            n++;
          }
        }
        return n ? '' : 'Nothing to remove';
      }
      case 'rot': {
        const m = this.occ[op.c];
        if (!m) return 'Nothing to rotate';
        m.rot = (m.rot + 1) & 3;
        this.touch();
        this.emit({ e: 'rot', m });
        return '';
      }
      case 'recipe': {
        const m = this.occ[op.c];
        if (!m || !validRecipe(m.type, op.r) || !this.recipeOpen(op.r)) return 'Recipe unavailable';
        if (m.recipe !== op.r) { m.recipe = op.r; this.resetMachine(m); this.touch(); }
        return '';
      }
      case 'clear': {
        // Empty a whole connected belt run of jammed items.
        const seen = new Set([op.c]), todo = [op.c];
        if (!this.tiles[op.c]) return 'Nothing to clear';
        while (todo.length) {
          const c = todo.pop();
          for (const l of this.tiles[c].lanes) l.items = [];
          for (let d = 0; d < 4; d++) {
            const n = step(c, d);
            if (n >= 0 && this.tiles[n] && !seen.has(n)) { seen.add(n); todo.push(n); }
          }
        }
        return '';
      }
      case 'up': {
        const u = UPGRADES[op.u];
        if (!u || this.has(op.u)) return 'Already researched';
        if (this.phase < u.phase) return 'Unlocks later';
        if (!this.affords(u.cost)) return 'Not enough materials';
        this.pay(u.cost);
        this.upgrades |= 1 << op.u;
        this.emit({ e: 'up', u: op.u });
        return '';
      }
      case 'boost': {
        if (this.tick < this.boostReady) return 'Overdrive is recharging';
        this.boostUntil = this.tick + T.overdriveTicks;
        this.boostReady = this.tick + T.overdriveCooldownTicks;
        this.emit({ e: 'boost' });
        return '';
      }
      case 'launch': {
        if (!this.ready || this.launching()) return 'The rocket is not ready';
        this.launchAt = this.tick;
        if (!this.launches) this.firstLaunch = Math.max(1, Math.floor((this.tick * T.tickMs) / 1000));
        this.launches = Math.min(9999, this.launches + 1);
        this.emit({ e: 'launch' });
        return '';
      }
      default:
        return 'Unknown action';
    }
  }
  fits() { return (this.machines.length + this.tileCount) * 5 < T.maxLayoutChars || encodeLayout(this).length <= T.maxLayoutChars - 40; }

  // ------------------------------------------------------------ topology
  laneInto(c, d) {
    // The lane on cell c that accepts an item travelling in direction d.
    const t = this.tiles[c];
    if (!t) return null;
    if (t.kind === BRIDGE) {
      const l = t.lanes[d & 1];
      return l.dir === d ? l : null;
    }
    if (t.kind === SPLIT) return d === opposite(t.dir) ? null : t.lanes[0];
    return t.dir === opposite(d) ? null : t.lanes[0];
  }
  target(c, d) {
    const n = step(c, d);
    if (n < 0) return null;
    if (this.terrain[n] === 1) return { hub: true };
    const m = this.occ[n];
    if (m) return hasInput(m.type) ? { m } : null;
    const l = this.laneInto(n, d);
    return l ? { lane: l, tile: this.tiles[n] } : null;
  }
  rebuild() {
    this.dirty = false;
    const all = [];
    for (let c = 0; c < N; c++) {
      const t = this.tiles[c];
      if (!t) continue;
      t.from = -1;
      for (const l of t.lanes) { l.tile = t; l.next = null; l.fedBy = 0; l.lastBy = null; l.waitBy = null; l.waitAt = -99; all.push(l); }
    }
    for (const l of all) {
      const t = l.tile;
      if (t.kind === SPLIT) {
        t.outs = [];
        for (const k of [0, 1, 3]) {
          if ((k === 1 && !(t.dir2 & 1)) || (k === 3 && !(t.dir2 & 2))) continue;
          const d = (t.dir + k) & 3, tg = this.target(t.c, d);
          // Side exits only feed belts that lead away from the splitter.
          if (tg && k && (!tg.lane || tg.tile.kind !== BELT || tg.tile.dir !== d)) continue;
          if (tg) { tg.d = d; t.outs.push(tg); if (tg.lane) tg.lane.fedBy++; }
        }
        continue;
      }
      l.next = this.target(t.c, l.dir);
      if (l.next?.lane) {
        l.next.lane.fedBy++;
        const nt = l.next.tile;
        if (nt.kind === BELT && (nt.from < 0 || nt.dir === l.dir)) nt.from = l.dir;
      }
    }
    for (const m of this.machines) {
      m.outs = [];
      const front = hasOutput(m.type) ? frontCells(m.x, m.z, m.rot) : [];
      for (const c of front) {
        if (c < 0) continue;
        if (this.terrain[c] === 1) { m.outs.push({ hub: true }); continue; }
        const o = this.occ[c];
        if (o) { if (hasInput(o.type)) m.outs.push({ m: o }); continue; }
        const l = this.laneInto(c, m.rot);
        if (l) {
          m.outs.push({ lane: l, tile: this.tiles[c] });
          l.fedBy++;
          if (this.tiles[c].kind === BELT && this.tiles[c].from < 0) this.tiles[c].from = m.rot;
        }
      }
    }
    // Downstream-first order keeps packed belts moving together.
    const order = [], seen = new Set();
    const visit = (l) => {
      const stack = [[l, 0]];
      seen.add(l);
      while (stack.length) {
        const top = stack[stack.length - 1], cur = top[0];
        const nexts = cur.tile.kind === SPLIT ? cur.tile.outs : cur.next ? [cur.next] : [];
        if (top[1] < nexts.length) {
          const n = nexts[top[1]++].lane;
          if (n && !seen.has(n)) { seen.add(n); stack.push([n, 0]); }
        } else { order.push(cur); stack.pop(); }
      }
    };
    for (const l of all) if (!seen.has(l)) visit(l);
    this.order = order;
  }

  // ------------------------------------------------------------ transfer
  wants(m, item) {
    const id = MACHINES[m.type].id;
    if (id === 'depot') return true;
    if (id === 'generator') return (item === I.coal || item === I.fuel) && m.fuel < 6 && (m.fuel === 0 || m.fuelKind === item);
    let r = m.active;
    if (r < 0) {
      if (m.recipe >= 0 || !MACHINES[m.type].auto) return false;
      r = AUTO.find((k) => RECIPES[k].machine === id && RECIPES[k].inp[0][0] === item && this.recipeOpen(k)) ?? -1;
      return r >= 0;
    }
    const rec = RECIPES[r];
    for (let k = 0; k < rec.inp.length; k++) if (rec.inp[k][0] === item) return m.inv[k] < rec.inp[k][1] * T.inputBufferCrafts;
    // An idle auto smelter may switch to a different ore.
    if (m.recipe < 0 && !m.busy && !m.inv[0] && !m.out) {
      return AUTO.some((k) => RECIPES[k].machine === id && RECIPES[k].inp[0][0] === item && this.recipeOpen(k));
    }
    return false;
  }
  accepts(m, item) {
    // Whether this machine could ever use the item (for jam detection and routing).
    const id = MACHINES[m.type].id;
    if (id === 'depot') return true;
    if (id === 'generator') return item === I.coal || item === I.fuel;
    if (m.recipe >= 0) return RECIPES[m.recipe].inp.some(([i]) => i === item);
    return !!MACHINES[m.type].auto && AUTO.some((k) => RECIPES[k].machine === id && RECIPES[k].inp[0][0] === item);
  }
  insert(m, item) {
    const id = MACHINES[m.type].id;
    m.fed = this.tick;
    if (id === 'depot') { this.deliver(item, m); return; }
    if (id === 'generator') { m.fuel++; m.fuelKind = item; return; }
    if (m.recipe < 0 && (m.active < 0 || RECIPES[m.active].inp[0][0] !== item)) {
      m.active = AUTO.find((k) => RECIPES[k].machine === id && RECIPES[k].inp[0][0] === item);
    }
    const k = RECIPES[m.active].inp.findIndex(([i]) => i === item);
    m.inv[k]++;
  }
  // Try to hand an item to a target. `over` is how far past the edge it is.
  // At a merge, whoever went last yields briefly to a feeder left waiting.
  yields(l, src) {
    return l.fedBy > 1 && l.lastBy === src && l.waitBy && l.waitBy !== src && this.tick - l.waitAt < 8;
  }
  merged(l, src, ok) {
    if (l.fedBy < 2) return ok;
    if (ok) { l.lastBy = src; if (l.waitBy === src) l.waitBy = null; }
    else if (l.lastBy !== src) { l.waitBy = src; l.waitAt = this.tick; }
    return ok;
  }
  give(tg, item, over, src = null) {
    if (!tg) return false;
    if (tg.hub) { this.deliver(item, null); return true; }
    if (tg.m) {
      if (!this.wants(tg.m, item)) return false;
      this.insert(tg.m, item);
      return true;
    }
    const items = tg.lane.items;
    const last = items[items.length - 1];
    if (tg.tile.kind === SPLIT) {
      if (items.length >= 2) return false;
      items.push({ id: item, p: 0 });
      return true;
    }
    if (this.yields(tg.lane, src)) return false;
    if (last && last.p < T.itemSpacingUnits) return this.merged(tg.lane, src, false);
    this.merged(tg.lane, src, true);
    items.push({ id: item, p: last ? Math.max(0, Math.min(over, last.p - T.itemSpacingUnits)) : Math.max(0, over) });
    return true;
  }

  deliver(item, from) {
    this.delivered++;
    this.rate[slot(this.tick)]++;
    this.made[item] = Math.min(999999, this.made[item] + 1);
    // Every delivery counts toward the project. Building materials are banked
    // too; dedicated rocket parts are installed on the spot.
    let toGoal = false;
    if (!this.ready) {
      const goals = this.goals;
      for (let g = 0; g < goals.length; g++) {
        if (goals[g][0] !== item || this.goal[g] >= goals[g][1]) continue;
        this.goal[g]++;
        toGoal = true;
        break;
      }
    }
    if ((!toGoal || ITEMS[item].build) && this.stock[item] < T.stockCap) this.stock[item]++;
    this.emit({ e: 'got', item, toGoal, from });
    if (toGoal) this.checkPhase();
  }
  checkPhase() {
    if (this.puppet) return;
    while (!this.ready && this.goals.every(([, n], g) => this.goal[g] >= n)) {
      const done = this.phase;
      if (this.phase >= PHASES.length - 1) {
        this.ready = true;
        this.emit({ e: 'phase', done, ready: true });
        return;
      }
      this.phase++;
      for (const [i, n] of phaseDef(done).grant) this.stock[i] = Math.min(T.stockCap, this.stock[i] + n);
      this.goal = this.goals.map(([i, n]) => {
        if (ITEMS[i].build) return 0;
        const k = Math.min(n, this.stock[i]);
        this.stock[i] -= k;
        return k;
      });
      this.emit({ e: 'phase', done, ready: false });
    }
  }

  // ------------------------------------------------------------ tick
  // Saves and snapshots keep only the layout. Fill the lines so a resumed
  // factory is already humming, without touching stock, goals or the clock.
  // Returns the deliveries per minute seen for each item.
  prime(n) {
    if (!this.machines.length) return;
    const keep = { record: this.record, puppet: this.puppet, stock: this.stock.slice(), goal: this.goal.slice(), made: this.made.slice(), delivered: this.delivered, boostUntil: this.boostUntil };
    const span = Math.min(n, 200);
    Object.assign(this, { record: false, puppet: true, boostUntil: -Infinity });
    this.tick -= n;
    this.rate.fill(0);
    for (let i = 0; i < n; i++) {
      if (i === n - span) this.made.fill(0);
      this.update();
      if (this.tick % 10 === 0) this.goal = keep.goal.slice();
    }
    const rates = this.made.map((v) => (v * 600) / span);
    Object.assign(this, keep);
    for (const m of this.machines) m.made = 0;
    return rates;
  }
  run(n = 1) { for (let i = 0; i < n; i++) this.update(); }
  update() {
    if (this.dirty) this.rebuild();
    this.tick++;
    if (this.tick % 10 === 0) this.rate[slot(this.tick)] = 0;

    if (this.launchAt >= 0 && !this.puppet && this.tick - this.launchAt >= T.launchTicks) this.finishLaunch();

    // Power.
    let supply = T.hubPowerKw, demand = 0;
    const gens = [];
    for (const m of this.machines) {
      const def = MACHINES[m.type];
      demand += def.kw;
      if (def.id === 'solar') supply += T.solarKw;
      else if (def.id === 'generator') {
        if (m.burn > 0 || m.fuel > 0) {
          gens.push(m);
          supply += (m.burn > 0 ? m.burnKind : m.fuelKind) === I.fuel ? T.generatorFuelKw : T.generatorKw;
        } else m.status = ST.starved;
      }
    }
    if (this.has(2)) demand = Math.round((demand * T.gridTuningPct) / 100);
    this.supply = supply;
    this.demand = demand;
    this.power = demand <= supply ? 100 : Math.floor((supply * 100) / demand);
    const base = T.hubPowerKw + this.machines.reduce((s, m) => s + (MACHINES[m.type].id === 'solar' ? T.solarKw : 0), 0);
    const genCap = supply - base;
    // Generators only burn for the load above free supply, with a small idle draw.
    const load = genCap > 0 ? Math.max(10, Math.min(100, Math.ceil(((demand - base) * 100) / genCap))) : 0;
    for (const m of gens) {
      if (m.burn <= 0) { m.fuel--; m.burn = T.generatorBurnTicks * 100; m.burnKind = m.fuelKind; }
      m.burn -= load;
      m.status = ST.work;
      m.worked = this.tick;
    }

    let speed = this.power;
    if (this.boosting()) speed = (speed * T.overdrivePct) / 100;
    speed = Math.round(speed);
    const craft = this.has(3) ? Math.round((speed * T.overclockPct) / 100) : speed;

    for (const m of this.machines) this.work(m, speed, craft);
    this.moveBelts();

    if (this.tick % T.reliefTicks === 0 && this.stock[I.plate] < T.reliefFloor && !this.plateLine()) {
      this.stock[I.plate]++;
    }
  }
  plateLine() {
    let drill = false, smelter = false;
    for (const m of this.machines) {
      if (m.type === MI.drill && m.outItem === I.iron) drill = true;
      if (m.type === MI.smelter && m.recipe < 0 && (m.active === 0 || m.active < 0)) smelter = true;
    }
    return drill && smelter;
  }
  finishLaunch() {
    this.launchAt = -1;
    this.ready = false;
    this.phase = Math.min(PHASES.length + 999, Math.max(PHASES.length, this.phase + 1));
    this.goal = this.goals.map(() => 0);
    this.emit({ e: 'landed' });
  }

  work(m, speed, craft) {
    const def = MACHINES[m.type];
    if (def.id === 'generator') return;
    if (def.id === 'solar') { m.status = ST.work; return; }
    if (def.id === 'depot') { m.status = m.fed !== null && this.tick - m.fed < 30 ? ST.work : ST.idle; return; }
    // Push finished goods out.
    if (m.out > 0 && m.outs.length) {
      for (let k = 0; k < m.outs.length && m.out > 0; k++) {
        const tg = m.outs[(m.flip + k) % m.outs.length];
        if (this.give(tg, m.outItem, 0, m)) { m.out--; m.flip = (m.flip + k + 1) % m.outs.length; break; }
      }
    }
    if (def.id === 'drill') {
      if (m.out >= 2) { m.status = ST.blocked; return; }
      const need = (this.has(1) ? T.turboDrillTicks : T.drillTicks) * 100;
      m.prog += speed;
      m.status = speed ? ST.work : ST.nopower;
      m.worked = this.tick;
      if (m.prog >= need) { m.prog -= need; m.out++; m.made++; }
      return;
    }
    if (m.active < 0) { m.status = ST.starved; return; }
    const rec = RECIPES[m.active];
    if (!m.busy) {
      if (m.out + rec.n > T.outputBuffer) { m.status = ST.blocked; return; }
      if (!rec.inp.every(([, n], k) => m.inv[k] >= n)) { m.status = ST.starved; m.prog = 0; return; }
      rec.inp.forEach(([, n], k) => { m.inv[k] -= n; });
      m.busy = true;
      m.prog = 0;
    }
    m.prog += def.id === 'smelter' && this.has(1) ? Math.round((craft * T.turboSmeltPct) / 100) : craft;
    m.status = craft ? ST.work : ST.nopower;
    m.worked = this.tick;
    if (m.prog >= rec.ticks * 100) {
      m.busy = false;
      m.prog = 0;
      m.out += rec.n;
      m.outItem = rec.out;
      m.made += rec.n;
    }
  }

  moveBelts() {
    const v = this.beltSpeed(), gap = T.itemSpacingUnits;
    for (const l of this.order) {
      const items = l.items, t = l.tile;
      if (!items.length) continue;
      if (t.kind === SPLIT) {
        const n = t.outs.length;
        for (let k = 0; k < n; k++) {
          const idx = (t.rr + k) % n;
          if (this.give(t.outs[idx], items[0].id, 0, l)) {
            items.shift();
            t.rr = (idx + 1) % n;
            l.moved = this.tick;
            break;
          }
        }
        continue;
      }
      let limit = Infinity;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        let np = Math.min(it.p + v, limit);
        if (i === 0 && np >= 1000) {
          const tg = l.next;
          let ok = false;
          if (tg) {
            if (tg.lane && tg.tile.kind !== SPLIT) {
              const q = tg.lane.items, last = q[q.length - 1];
              const room = this.yields(tg.lane, l) ? 999 : last ? 1000 + last.p - gap : Infinity;
              if (room >= 1000) {
                np = Math.min(np, room);
                q.push({ id: it.id, p: np - 1000 });
                ok = this.merged(tg.lane, l, true);
              } else { this.merged(tg.lane, l, false); np = Math.max(it.p, Math.min(np, room)); }
            } else ok = this.give(tg, it.id, np - 1000, l);
          }
          if (ok) {
            items.shift();
            i--;
            l.moved = this.tick;
            l.flow = it.id;
            limit = np - gap;
            continue;
          }
          if (np > 1000) np = 1000;
        }
        if (np > it.p) { it.p = np; l.moving = this.tick; }
        limit = it.p - gap;
      }
    }
  }

  // Status for display: short gaps between deliveries still read as working.
  shown(m, grace = 50) { return m.status === ST.starved && m.worked !== undefined && this.tick - m.worked < grace && this.tick >= m.worked - 20 ? ST.work : m.status; }
  // The wrong item stuck at one of this machine's inputs, or -1.
  jamAt(m) {
    for (const [c, d] of ringCells(m.x, m.z)) {
      const t = this.tiles[c];
      if (!t) continue;
      for (const l of t.lanes) if (l.dir === d && l.next?.m === m && l.items.length && !this.accepts(m, l.items[0].id)) return l.items[0].id;
    }
    return -1;
  }
  // Items delivered per minute over the last ~30 s.
  perMinute() {
    const span = Math.min(30, Math.floor(this.tick / 10));
    if (span <= 0) return 0;
    let n = 0;
    for (let k = 1; k <= span; k++) n += this.rate[slot(this.tick - k * 10)];
    return Math.round((n * 60) / span);
  }
  itemCount() {
    let n = 0;
    for (const l of this.order) n += l.items.length;
    return n;
  }
}

// ---------------------------------------------------------------- layout codec
// Bit-packed, base64url. Machines as cell deltas; belts as traced runs.
const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < 64; i++) LOOKUP[ALPHA.charCodeAt(i)] = i;

export class Bits {
  constructor() { this.out = ''; this.acc = 0; this.n = 0; }
  put(v, bits) {
    this.acc = (this.acc << bits) | (v & ((1 << bits) - 1));
    this.n += bits;
    while (this.n >= 6) { this.n -= 6; this.out += ALPHA[(this.acc >> this.n) & 63]; }
    this.acc &= (1 << this.n) - 1;
    return this;
  }
  done() { return this.n ? this.out + ALPHA[(this.acc << (6 - this.n)) & 63] : this.out; }
}
export class Reader {
  constructor(s) { this.s = s; this.i = 0; this.acc = 0; this.n = 0; this.bad = false; }
  get(bits) {
    while (this.n < bits) {
      const ch = this.i < this.s.length ? this.s.charCodeAt(this.i++) : 0;
      const v = ch < 128 ? LOOKUP[ch] : -1;
      if (v < 0) { this.bad = true; return 0; }
      this.acc = ((this.acc << 6) | v) & 0xffffff;
      this.n += 6;
    }
    this.n -= bits;
    return (this.acc >> this.n) & ((1 << bits) - 1);
  }
  get left() { return (this.s.length - this.i) * 6 + this.n; }
}
export const isCode = (s, max) => typeof s === 'string' && s.length <= max && /^[A-Za-z0-9_-]*$/.test(s);

export function encodeLayout(sim) {
  const b = new Bits();
  b.put(sim.machines.length, 8);
  let prev = 0;
  for (const m of sim.machines) {
    const delta = m.c - prev;
    prev = m.c;
    if (delta < 64) b.put(0, 1).put(delta, 6); else b.put(1, 1).put(delta, 12);
    b.put(m.type, 4).put(m.rot, 2).put(m.recipe + 1, 5);
  }
  // Specials, then plain belts as runs.
  const specials = [], belts = new Set();
  for (let c = 0; c < N; c++) {
    const t = sim.tiles[c];
    if (!t) continue;
    if (t.kind === BELT) belts.add(c); else specials.push(t);
  }
  b.put(specials.length, 10);
  for (const t of specials) {
    b.put(t.c, 12).put(t.kind === BRIDGE ? 1 : 0, 1).put(t.dir, 2);
    if (t.kind === BRIDGE) b.put(t.dir2 >> 1, 1); else b.put(t.dir2, 2);
  }
  const fed = new Set();
  for (const c of belts) { const n = step(c, sim.tiles[c].dir); if (belts.has(n)) fed.add(n); }
  const runs = [];
  const trace = (c) => {
    const dirs = [];
    const start = c;
    while (belts.has(c) && dirs.length < 255) {
      belts.delete(c);
      const d = sim.tiles[c].dir;
      dirs.push(d);
      c = step(c, d);
    }
    runs.push([start, dirs]);
  };
  for (const c of [...belts]) if (!fed.has(c) && belts.has(c)) trace(c);
  for (const c of [...belts]) if (belts.has(c)) trace(c);
  b.put(runs.length, 10);
  for (const [start, dirs] of runs) writeRun(b, start, dirs);
  return b.done();
}
// 0 = straight, 10 = turn right, 11 = turn left.
export function writeRun(b, start, dirs) {
  b.put(start, 12).put(dirs.length, 8).put(dirs[0], 2);
  for (let i = 1; i < dirs.length; i++) {
    const turn = (dirs[i] - dirs[i - 1]) & 3;
    if (turn === 0) b.put(0, 1); else b.put(turn === 1 ? 2 : 3, 2);
  }
}
export function readRun(r, max = 255) {
  const start = r.get(12), len = r.get(8);
  if (!len || len > max || start >= N) { r.bad = true; return null; }
  const dirs = [r.get(2)];
  for (let i = 1; i < len; i++) {
    let d = dirs[i - 1];
    if (r.get(1)) d = (d + (r.get(1) ? 3 : 1)) & 3;
    dirs.push(d);
    if (r.bad) return null;
  }
  return r.bad ? null : { c: start, dirs };
}

export function decodeLayout(s) {
  if (!isCode(s, T.maxLayoutChars)) return null;
  const r = new Reader(s);
  const machines = [], tiles = [];
  const nm = r.get(8);
  if (nm > T.maxMachines) return null;
  let c = 0;
  for (let i = 0; i < nm; i++) {
    c += r.get(1) ? r.get(12) : r.get(6);
    const type = r.get(4), rot = r.get(2), recipe = r.get(5) - 1;
    if (r.bad || c >= N || !MACHINES[type] || !validRecipe(type, recipe)) return null;
    machines.push({ type, x: cx(c), z: cz(c), rot, recipe });
  }
  const ns = r.get(10);
  if (ns > T.maxBelts) return null;
  for (let i = 0; i < ns; i++) {
    const cell = r.get(12), bridge = r.get(1), dir = r.get(2);
    const dir2 = bridge ? 1 + 2 * r.get(1) : r.get(2);
    if (r.bad || cell >= N || (bridge && dir & 1)) return null;
    tiles.push({ c: cell, kind: bridge ? BRIDGE : SPLIT, dir, dir2 });
  }
  const nr = r.get(10);
  for (let i = 0; i < nr; i++) {
    const run = readRun(r);
    if (!run || tiles.length + run.dirs.length > T.maxBelts) return null;
    let cell = run.c;
    for (const d of run.dirs) {
      if (cell < 0) return null;
      tiles.push({ c: cell, kind: BELT, dir: d, dir2: 0 });
      cell = step(cell, d);
    }
  }
  if (r.bad || r.left >= 6) return null;
  return { machines, tiles };
}

// Make the sim's layout equal `layout`, keeping contents of unchanged parts.
export function syncLayout(sim, layout) {
  const want = new Map(layout.machines.map((m) => [cellOf(m.x, m.z), m]));
  for (const m of [...sim.machines]) {
    const w = want.get(m.c);
    if (!w || w.type !== m.type) sim.dropMachine(m);
  }
  const wt = new Map(layout.tiles.map((t) => [t.c, t]));
  for (let c = 0; c < N; c++) if (sim.tiles[c] && !wt.has(c)) sim.setTile(c, 0);
  let ok = true;
  for (const [c, w] of want) {
    const m = sim.occ[c];
    if (m && m.c === c) {
      if (m.rot !== w.rot) { m.rot = w.rot; sim.touch(); }
      if (m.recipe !== w.recipe) { m.recipe = w.recipe; sim.resetMachine(m); sim.touch(); }
    } else if (sim.check(w.type, w.x, w.z, w.recipe, true)) ok = false;
    else sim.addMachine(w.type, w.x, w.z, w.rot, w.recipe);
  }
  for (const t of layout.tiles) {
    const ter = sim.terrain[t.c];
    if (ter === 1 || ter === 2 || sim.occ[t.c]) { ok = false; continue; }
    const o = sim.tiles[t.c];
    if (!o || o.kind !== t.kind || o.dir !== t.dir || o.dir2 !== t.dir2) sim.setTile(t.c, t.kind, t.dir, t.dir2);
  }
  return ok;
}
