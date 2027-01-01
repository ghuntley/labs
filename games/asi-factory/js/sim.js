// The factory simulation. Fixed ticks, no DOM, no randomness.
import { R } from './tuning.js';
import { ITEMS, I, SHIPS, TECHS, T, UNIT_SEC, RECIPES, BUILDINGS, B, ORE_TECH, DOCTRINES, GALAXY, THRONE, FLEET, recipesAt } from './data.js';
import { N, CORE, GROUND, makeMap } from './map.js';
import * as G from './galaxy.js';

export const DT = 1 / R.tickHz;
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // E S W N
export const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const NI = ITEMS.length;

// Lines that only feed storage rest once the Core holds this much.
export const LIMIT = ITEMS.map(it => R.limits[it.id] ?? R.limits[it.kind]);
// Matter gates leave a little of each building material untouched.
export const GATE_KEEP = ITEMS.map((it, i) => (BUILDINGS.some(b => b.cost.some(([j]) => j === i)) ? Math.round(LIMIT[i] * R.gateKeepFrac) : 0));

const SMELT = new Map(RECIPES.map((r, i) => [r, i]).filter(([r]) => r.at === 'smelter').map(([r, i]) => [r.inp[0][0], i]));

export class Sim {
  constructor(variant = 0, opts = {}) {
    this.variant = variant;
    this.map = makeMap(variant);
    this.free = !!opts.free; // sandbox for staged scenes
    this.tick = 0;
    this.occ = new Array(N * N).fill(null);
    this.belts = new Array(N * N).fill(null);
    this.list = [];
    this.beltList = [];
    this.lanes = [];
    this.nextId = 1;
    this.stock = new Array(NI).fill(0);
    for (const [k, n] of Object.entries(R.startStock)) this.stock[I[k]] = n;
    this.made = new Array(NI).fill(0);
    this.rate = new Array(NI).fill(0); // items per minute, smoothed
    this.window = new Array(NI).fill(0);
    this.done = 0; // tech bitmask
    this.research = -1;
    this.prog = new Array(TECHS.length).fill(0); // completed units
    this.unit = 0; // progress within the current unit, in seconds of one cluster
    this.paid = false;
    this.doctrine = -1;
    this.won = 0; // tick of victory
    this.awokeAt = 0;
    this.mask = 1;
    this.garrison = GALAXY.map(s => G.side(s.guard));
    this.fleets = [];
    this.fleetId = 1;
    this.lanceAt = 0;
    this.surgeUntil = 0; this.surgeAt = 0;
    this.reprisal = null; this.reprisalAt = 0; this.reprisals = 0;
    this.suppressed = -1; this.suppressUntil = 0;
    this.acc = new Array(NI).fill(0);
    this.breedAcc = 0;
    this.buff = 0; // concord resonance, fraction
    this.boostUntil = 0;
    this.supply = R.coreKw; this.demand = 0; this.sat = 1;
    this.events = [];
    this.quiet = false;
    this.stats = { built: 0, lost: 0, captured: 0, hand: 0 };
    this.dirty = true;
    this.version = 0;
    this.handAt = 0;
    this.delivered = 0;
    this.core = this.add(B.core, CORE.x, CORE.y, 0, -1);
    this.recalc();
  }

  // ------------------------------------------------------------ queries
  get sec() { return this.tick * DT; }
  has(t) { return t < 0 || ((this.done >>> t) & 1) === 1; }
  get awake() { return this.doctrine >= 0; }
  get era() {
    if (this.won) return 4;
    if (this.awake) return 3;
    if (this.has(T.neural)) return 2;
    if (this.has(T.photonics)) return 1;
    return 0;
  }
  get techCount() { let n = 0; for (let i = 0; i < TECHS.length; i++) if (this.has(i)) n++; return n; }
  get doc() { return DOCTRINES[this.doctrine] || {}; }
  emit(type, d = {}) { if (!this.quiet) { d.type = type; this.events.push(d); if (this.events.length > 600) this.events.splice(0, 300); } }

  unlocked(k) { const b = BUILDINGS[k]; return !!b && !b.hidden && this.has(b.tech) && (!b.awake || this.awake); }
  recipeOpen(r) { const q = RECIPES[r]; return !!q && this.has(q.tech) && (q.at !== 'yard' || this.awake); }
  oreOpen(o) { return o === I.star ? this.awake : this.has(ORE_TECH[o] ?? -1); }
  techOpen(t) {
    const q = TECHS[t];
    if (!q || this.has(t)) return false;
    if (q.tier === 4 && !this.awake) return false;
    if (q.hold && G.heldCount(this.mask) < q.hold) return false;
    return q.reqi.every(r => this.has(r));
  }
  affords(cost, n = 1) { return this.free || cost.every(([i, c]) => this.stock[i] >= c * n); }
  pay(cost) { if (!this.free) for (const [i, c] of cost) this.stock[i] -= c; }
  refund(cost) { if (!this.free) for (const [i, c] of cost) this.give(i, c); }
  give(i, n) { this.stock[i] = Math.max(0, Math.min(R.stockCap, this.stock[i] + n)); }
  at(x, y) { return inside(x, y) ? this.occ[y * N + x] : null; }
  beltAt(x, y) { return inside(x, y) ? this.belts[y * N + x] : null; }
  open(x, y) { return inside(x, y) && this.map.ground[y * N + x] === GROUND && !this.occ[y * N + x] && !this.belts[y * N + x]; }
  oreUnder(x, y, s = 2) {
    const seen = {};
    let best = -1, bn = 0;
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
      if (!inside(x + i, y + j)) continue;
      const o = this.map.ore[(y + j) * N + x + i];
      if (o >= 0) { seen[o] = (seen[o] || 0) + 1; if (seen[o] > bn) { bn = seen[o]; best = o; } }
    }
    return bn >= 2 ? best : -1;
  }
  get reserve() { return [this.stock[SHIPS[0]], this.stock[SHIPS[1]], this.stock[SHIPS[2]]]; }

  // ------------------------------------------------------------ construction
  add(k, x, y, d, r) {
    const def = BUILDINGS[k];
    const b = { id: this.nextId++, k, def, x, y, s: def.size, d, r, inv: null, out: 0, outItem: -1, t: 0, busy: false,
      work: 0, status: 'idle', powered: false, inlets: [], outlets: [], fuel: 0, rr: 0, buf: [], ore: -1, link: 0, born: this.tick, flow: 0 };
    if (k === B.miner) b.ore = this.oreUnder(x, y);
    if (def.pick || def.auto || k === B.burner) b.inv = new Array(NI).fill(0);
    for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) this.occ[(y + j) * N + x + i] = b;
    this.list.push(b);
    this.touch();
    return b;
  }
  touch() { this.dirty = true; this.version++; }

  check(k, x, y, r = -1) {
    const def = BUILDINGS[k];
    if (!def || def.hidden) return 'Cannot build that';
    if (!this.free && !this.unlocked(k)) return def.awake && !this.awake ? 'Awaken Vela first' : `Research ${TECHS[def.tech].name} first`;
    if (this.list.length > R.maxBuildings) return 'The Cradle cannot hold more buildings';
    for (let j = 0; j < def.size; j++) for (let i = 0; i < def.size; i++) {
      const cx = x + i, cy = y + j;
      if (!inside(cx, cy) || this.map.ground[cy * N + cx] === 0) return 'Nothing but void there';
      if (this.map.ground[cy * N + cx] !== GROUND) return 'Rock in the way';
      if (this.occ[cy * N + cx]) return 'Something is already built there';
      if (this.belts[cy * N + cx] && !(k === B.splitter)) return 'A belt is in the way';
    }
    if (k === B.miner) {
      const o = this.oreUnder(x, y);
      if (o < 0) return 'Extractors must sit on a deposit';
      if (!this.free && !this.oreOpen(o)) return o === I.star ? 'This star well is dormant' : `Research ${TECHS[ORE_TECH[o]].name} to mine ${ITEMS[o].name.toLowerCase()}`;
    }
    if (def.pick && r >= 0 && (RECIPES[r]?.at !== def.id || (!this.free && !this.recipeOpen(r)))) return 'Recipe not available';
    if (!this.affords(def.cost)) return 'Not enough ' + def.cost.filter(([i, c]) => this.stock[i] < c).map(([i]) => ITEMS[i].name.toLowerCase()).join(', ');
    return '';
  }

  place(k, x, y, d = -1, r = -1) {
    const why = this.check(k, x, y, r);
    if (why) return { ok: false, why };
    const def = BUILDINGS[k];
    let under = null;
    if (k === B.splitter && this.belts[y * N + x]) { under = this.belts[y * N + x]; if (d < 0) d = under.d; this.dropBelt(under); }
    if (def.pick && r < 0) r = -1;
    if (d < 0) d = this.autoFace(k, x, y, r);
    this.pay(def.cost);
    const b = this.add(k, x, y, d, r);
    this.stats.built++;
    this.emit('place', { b });
    return { ok: true, b, under: under ? under.d : -1 };
  }

  // Choose the output side a player most likely meant.
  autoFace(k, x, y, r = -1) {
    const def = BUILDINGS[k], s = def.size;
    if (!def.out) return 0;
    const outItem = k === B.miner ? this.oreUnder(x, y) : k === B.gate ? r : r >= 0 ? RECIPES[r].out : -1;
    let best = 0, bs = -1e9;
    const cx = x + s / 2, cy = y + s / 2;
    for (let d = 0; d < 4; d++) {
      let sc = 0;
      const tx = CORE.x + 3 - cx, ty = CORE.y + 3 - cy, tl = Math.hypot(tx, ty) || 1;
      sc += ((tx * DX[d] + ty * DY[d]) / tl) * 2;
      for (const [ex, ey] of edge(x, y, s, d)) {
        const belt = this.beltAt(ex, ey), o = this.at(ex, ey);
        if (belt) {
          if (belt.d === d) sc += 12;
          else if (belt.d === (d + 2) % 4) sc -= 12;
          else {
            // A belt running past: an output if nothing upstream feeds it yet or it carries our product.
            const carries = this.upstreamItems(belt);
            if (carries.size === 0 || carries.has(outItem)) sc += 6; else sc -= 8;
          }
        } else if (o) {
          if (o.def.sink || o.k === B.splitter) sc += 10;
          else if (outItem >= 0 && this.accepts(o, outItem)) sc += 10;
          else if (o.def.out && o.d === (d + 2) % 4) sc -= 10;
          else sc -= 3;
        } else if (!this.open(ex, ey)) sc -= 4;
        else if (k === B.miner && this.map.ore[ey * N + ex] >= 0) sc -= 0.5;
      }
      if (sc > bs) { bs = sc; best = d; }
    }
    return best;
  }
  // What a belt is likely carrying, looking at its items and the machines upstream.
  upstreamItems(belt) {
    const seen = new Set(), out = new Set(), q = [belt];
    seen.add(belt);
    while (q.length && seen.size < 80) {
      const b = q.pop();
      for (const l of b.lanes) for (const it of l.items) out.add(it.i);
      for (let d = 0; d < 4; d++) {
        const nx = b.x + DX[d], ny = b.y + DY[d];
        const n = this.beltAt(nx, ny);
        if (n && !seen.has(n) && n.lanes.some(l => l.d === (d + 2) % 4)) { seen.add(n); q.push(n); }
        const m = this.at(nx, ny);
        if (m && m.def.out && m.d === (d + 2) % 4) { const p = this.product(m); if (p >= 0) out.add(p); }
      }
    }
    return out;
  }
  product(b) {
    if (b.k === B.miner) return b.ore;
    if (b.k === B.gate) return b.r;
    return b.r >= 0 ? RECIPES[b.r].out : b.outItem;
  }

  remove(x, y) {
    if (!inside(x, y)) return { ok: false, why: 'Nothing there' };
    const c = y * N + x, b = this.occ[c], belt = this.belts[c];
    if (b) {
      if (b.k === B.core) return { ok: false, why: 'Vela would rather you did not' };
      this.refund(b.def.cost);
      this.empty(b);
      for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) this.occ[(b.y + j) * N + b.x + i] = null;
      this.list.splice(this.list.indexOf(b), 1);
      b.dead = true;
      this.touch();
      this.emit('remove', { b });
      return { ok: true, undo: { k: b.k, x: b.x, y: b.y, d: b.d, r: b.r } };
    }
    if (belt) {
      this.dropBelt(belt);
      this.emit('unbelt', { x, y });
      return { ok: true, undo: { belt: true, x, y, d: belt.d, d2: belt.d2 } };
    }
    return { ok: false, why: 'Nothing there' };
  }
  empty(b) {
    if (b.inv) for (let i = 0; i < NI; i++) if (b.inv[i]) { this.give(i, b.inv[i]); b.inv[i] = 0; }
    if (b.busy && b.r >= 0 && RECIPES[b.r] && b.inv) for (const [i, n] of RECIPES[b.r].inp) this.give(i, n);
    if (b.out > 0 && b.outItem >= 0) this.give(b.outItem, b.out);
    for (const i of b.buf) this.give(i, 1);
    b.buf = []; b.out = 0; b.busy = false; b.t = 0;
  }
  rotate(b, d = (b.d + 1) % 4) { b.d = d & 3; this.touch(); this.emit('rotate', { b }); }
  setRecipe(b, r) {
    if (b.k === B.gate) {
      if (r < -1 || r >= NI || (r >= 0 && ITEMS[r].kind === 'ship')) return false;
      this.empty(b); b.r = r; this.touch(); return true;
    }
    if (!b.def.pick || RECIPES[r]?.at !== b.def.id || (!this.free && !this.recipeOpen(r))) return false;
    if (b.r === r) return true;
    this.empty(b); b.r = r; this.touch();
    return true;
  }

  // ------------------------------------------------------------ belts
  putBelt(x, y, d, d2 = -1) {
    const belt = { x, y, c: y * N + x, d, d2, lanes: [], born: this.tick };
    belt.lanes.push(this.lane(belt, d));
    if (d2 >= 0) belt.lanes.push(this.lane(belt, d2));
    this.belts[belt.c] = belt;
    this.beltList.push(belt);
    this.touch();
    return belt;
  }
  lane(belt, d) { return { belt, d, items: [], next: null, sink: null, from: -1, curve: false }; }
  dropBelt(belt) {
    this.belts[belt.c] = null;
    const i = this.beltList.indexOf(belt);
    if (i >= 0) this.beltList.splice(i, 1);
    this.touch();
  }
  feeds(x, y, d) { // does something at x,y push in direction d?
    const b = this.beltAt(x, y);
    if (b) return b.lanes.some(l => l.d === d);
    const m = this.at(x, y);
    return !!m && ((m.def.out && m.d === d) || m.k === B.splitter);
  }

  // Plan a belt along `cells` ([[x,y],...], each adjacent). Returns per-cell actions or an error.
  planBelt(cells, endDir = -1) {
    const out = [];
    if (!cells.length) return { ok: false, why: 'Empty path', steps: out };
    if (cells.length > R.maxPathTiles) return { ok: false, why: 'That belt is too long', steps: out };
    let fresh = 0;
    const seen = new Set();
    for (let i = 0; i < cells.length; i++) {
      const [x, y] = cells[i];
      const din = i > 0 ? dirTo(cells[i - 1], cells[i]) : -1;
      let d = i < cells.length - 1 ? dirTo(cells[i], cells[i + 1]) : endDir >= 0 ? endDir : din >= 0 ? din : 0;
      if (d < 0 || (i > 0 && din < 0)) return { ok: false, why: 'Broken path', steps: out };
      if (!inside(x, y)) return { ok: false, why: 'Nothing but void there', steps: out };
      const c = y * N + x;
      if (seen.has(c)) return { ok: false, why: 'A belt cannot cross itself', steps: out };
      seen.add(c);
      if (this.map.ground[c] !== GROUND) return { ok: false, why: this.map.ground[c] ? 'Rock in the way' : 'Nothing but void there', steps: out };
      const o = this.occ[c];
      if (o) {
        if (o.k === B.splitter) { out.push({ x, y, d, op: 'skip' }); continue; }
        return { ok: false, why: `${o.def.name} is in the way`, steps: out };
      }
      const ex = this.belts[c];
      if (!ex) { out.push({ x, y, d, op: 'new' }); fresh++; continue; }
      const last = i === cells.length - 1, first = i === 0;
      if (ex.d2 >= 0) {
        if (ex.lanes.some(l => l.d === d) || (last && endDir < 0)) { out.push({ x, y, d, op: 'keep' }); continue; }
        return { ok: false, why: 'Belts already cross there', steps: out };
      }
      if (ex.d === d) { out.push({ x, y, d, op: 'keep' }); continue; }
      // Ending on an existing belt merges into it.
      if (last && cells.length > 1 && endDir < 0) { out.push({ x, y, d: ex.d, op: 'keep' }); continue; }
      const straight = (din === d || first) && !last;
      const perp = (ex.d + d) % 2 === 1;
      if (perp && straight && !first && this.isStraight(ex)) { out.push({ x, y, d, op: 'cross' }); continue; }
      if (perp && first && cells.length > 1) {
        // Dragging out of the side of a belt: branch with a splitter when we can.
        if (this.free || this.unlocked(B.splitter)) { out.push({ x, y, d: ex.d, op: 'split' }); continue; }
      }
      out.push({ x, y, d, op: 'turn' });
    }
    if (this.beltList.length + fresh > R.maxBelts) return { ok: false, why: 'Belt limit reached', steps: out };
    const splits = out.filter(s => s.op === 'split').length;
    if (splits && (!this.affords(BUILDINGS[B.splitter].cost, splits) || this.list.length + splits > R.maxBuildings)) {
      for (const s of out) if (s.op === 'split') { s.op = 'keep'; }
    }
    return { ok: true, why: '', steps: out };
  }
  isStraight(b) {
    // not a corner: nothing feeds it only from the side
    const back = this.feeds(b.x - DX[b.d], b.y - DY[b.d], b.d);
    if (back) return true;
    const l = (b.d + 1) % 4, r = (b.d + 3) % 4;
    const sl = this.beltAt(b.x - DX[l], b.y - DY[l]), sr = this.beltAt(b.x - DX[r], b.y - DY[r]);
    return !((sl && sl.lanes.some(q => q.d === l)) || (sr && sr.lanes.some(q => q.d === r)));
  }
  buildBelt(cells, endDir = -1) {
    const plan = this.planBelt(cells, endDir);
    if (!plan.ok) return plan;
    const undo = [];
    for (const s of plan.steps) {
      const ex = this.beltAt(s.x, s.y);
      if (s.op === 'new') { this.putBelt(s.x, s.y, s.d); undo.push({ x: s.x, y: s.y, d: -1 }); }
      else if (s.op === 'turn') { undo.push({ x: s.x, y: s.y, d: ex.d, d2: -1 }); ex.d = s.d; ex.lanes[0].d = s.d; this.touch(); }
      else if (s.op === 'cross') { undo.push({ x: s.x, y: s.y, d: ex.d, d2: -1 }); ex.d2 = s.d; ex.lanes.push(this.lane(ex, s.d)); this.touch(); }
      else if (s.op === 'split') {
        this.dropBelt(ex); this.pay(BUILDINGS[B.splitter].cost); this.add(B.splitter, s.x, s.y, s.d, -1);
        undo.push({ x: s.x, y: s.y, d: ex.d, d2: -1, split: true });
      }
    }
    if (undo.length) this.emit('belt', { steps: plan.steps });
    plan.undo = undo;
    return plan;
  }
  restoreBelt(u) {
    const m = this.at(u.x, u.y);
    if (u.split && m && m.k === B.splitter) this.remove(u.x, u.y);
    const ex = this.beltAt(u.x, u.y);
    if (ex) this.dropBelt(ex);
    if (u.d >= 0 && this.open(u.x, u.y)) this.putBelt(u.x, u.y, u.d, u.d2 ?? -1);
  }

  // ------------------------------------------------------------ topology
  get reach() { return R.baseReachTiles; }
  laneFor(belt, d) {
    if (belt.lanes.length === 1) return belt.lanes[0];
    return belt.lanes.find(l => l.d === d) || null;
  }
  rebuild() {
    this.dirty = false;
    // links between lanes
    const lanes = [];
    for (const b of this.beltList) for (const l of b.lanes) { l.next = null; l.sink = null; l.ins = 0; l.from = -1; l.curve = false; l.side = 0; lanes.push(l); }
    for (const l of lanes) {
      const nx = l.belt.x + DX[l.d], ny = l.belt.y + DY[l.d];
      const nb = this.beltAt(nx, ny);
      if (nb) {
        const t = this.laneFor(nb, l.d);
        if (t && t.d !== (l.d + 2) % 4) { l.next = t; t.ins++; }
      } else {
        const m = this.at(nx, ny);
        if (m) l.sink = m;
      }
    }
    for (const l of lanes) {
      const { x, y } = l.belt;
      let from = -1, n = 0, back = false;
      for (let k = 1; k < 4; k++) {
        const d = (l.d + k) % 4; // direction a feeder travels
        const fb = this.beltAt(x - DX[d], y - DY[d]);
        if (k === 2) continue;
        if (fb && fb.lanes.some(q => q.next === l)) { n++; from = d; }
      }
      const bb = this.beltAt(x - DX[l.d], y - DY[l.d]);
      back = !!bb && bb.lanes.some(q => q.next === l);
      if (!back) { const m = this.at(x - DX[l.d], y - DY[l.d]); if (m && ((m.def.out && m.d === l.d) || m.k === B.splitter)) back = true; }
      l.back = back;
      if (!back && n === 1 && l.belt.d2 < 0) { l.curve = true; l.from = from; }
    }
    // downstream-first order
    const order = [], mark = new Set();
    const visit = l => {
      const stack = [l];
      while (stack.length) {
        const q = stack[stack.length - 1];
        if (!mark.has(q)) { mark.add(q); if (q.next && !mark.has(q.next)) { stack.push(q.next); continue; } }
        stack.pop();
        if (!q.done_) { q.done_ = true; order.push(q); }
      }
    };
    for (const l of lanes) l.done_ = false;
    for (const l of lanes) if (!mark.has(l)) visit(l);
    this.lanes = order;

    // machine ports
    const reach = this.reach;
    for (const b of this.list) {
      b.inlets = []; b.outlets = []; b.ports = [];
      if (b.k === B.pylon || b.k === B.solar || b.k === B.fusion) continue;
      if (b.k === B.splitter) {
        for (let d = 0; d < 4; d++) {
          const nx = b.x + DX[d], ny = b.y + DY[d], nb = this.beltAt(nx, ny), m = this.at(nx, ny);
          if (nb) {
            const l = this.laneFor(nb, d);
            // straight out, or onto the head of a belt that turns away at once
            if (l && (l.d === d || (nb.d2 < 0 && l.d !== (d + 2) % 4 && !l.ins && d !== (b.d + 2) % 4))) b.outlets.push({ lane: l, d });
          }
          else if (m && m.k !== B.splitter && m.k !== B.pylon && (m.def.sink || m.inv) && !(m.def.out && m.d === (d + 2) % 4)) b.outlets.push({ m, d });
        }
        continue;
      }
      const taken = new Set();
      if (b.def.out) {
        // Output leaves only through the front face.
        for (const d of [b.d]) for (const [ex, ey] of edge(b.x, b.y, b.s, d)) {
          const nb = this.beltAt(ex, ey);
          if (nb) {
            if (nb.d2 >= 0) continue;
            const l = nb.lanes[0];
            if (l.d === (d + 2) % 4) continue;
            b.outlets.push({ lane: l, d, x: ex, y: ey }); taken.add(l);
          } else {
            const m = this.at(ex, ey);
            if (m && m !== b && (m.def.sink || m.inv || m.k === B.splitter) && !b.outlets.some(o => o.m === m)) b.outlets.push({ m, d, x: ex, y: ey });
          }
        }
      }
      if (b.inv || b.k === B.lab) {
        const rr = b.k === B.lab ? 1 : reach;
        for (let dist = 1; dist <= rr; dist++) for (let d = 0; d < 4; d++) for (const [ex, ey] of edge(b.x, b.y, b.s, d)) {
          const tx = ex + DX[d] * (dist - 1), ty = ey + DY[d] * (dist - 1);
          if (dist > 1) { const mid = this.at(ex, ey); if (mid && mid.k !== B.pylon && mid.k !== B.splitter) continue; }
          const nb = this.beltAt(tx, ty);
          if (!nb || nb.d2 >= 0) continue;
          for (const l of nb.lanes) if (!taken.has(l)) b.inlets.push({ lane: l, x: tx, y: ty, d });
        }
      }
    }
    // cluster interconnect
    const labs = this.list.filter(b => b.k === B.lab);
    for (const a of labs) {
      a.link = 0;
      for (const o of [...labs, this.core]) if (o !== a && gapBetween(a, o) <= 1) a.link++;
      a.link = Math.min(a.link, R.labLinkMax);
    }
    this.grid();
  }

  grid() {
    // Power flows from the Core through pylons and generators that are within link range.
    const nodes = this.list.filter(b => b.k === B.core || b.k === B.pylon || b.def.gen);
    for (const n of nodes) n.live = false;
    this.wires = [];
    this.core.live = true;
    const cover = n => (n.k === B.core ? R.coreCoverTiles : n.k === B.pylon ? R.pylonCoverTiles : R.genCoverTiles);
    // Prim's tree, so each node hangs off its nearest live neighbour.
    const rest = nodes.filter(n => n !== this.core), dist = (a, n) => Math.hypot(a.x + a.s / 2 - n.x - n.s / 2, a.y + a.s / 2 - n.y - n.s / 2);
    const best = rest.map(() => Infinity), from = rest.map(() => null);
    const relax = a => { const lim = R.linkTiles + (a.k === B.core ? 3 : 0); rest.forEach((n, i) => { if (n.live) return; const d = dist(a, n); if (d <= lim && d < best[i]) { best[i] = d; from[i] = a; } }); };
    relax(this.core);
    for (;;) {
      let k = -1; for (let i = 0; i < rest.length; i++) if (!rest[i].live && best[i] < Infinity && (k < 0 || best[i] < best[k])) k = i;
      if (k < 0) break;
      rest[k].live = true; this.wires.push([from[k], rest[k]]); relax(rest[k]);
    }
    this.nodes = nodes.filter(n => n.live).map(n => ({ x: n.x + n.s / 2, y: n.y + n.s / 2, r: cover(n) + (n.k === B.core ? 0 : n.s / 2 - 0.5) }));
    for (const b of this.list) b.powered = b.k === B.core || (b.def.gen || b.k === B.pylon ? b.live : this.covered(b.x, b.y, b.s));
  }
  covered(x, y, s) {
    if (this.dirty) this.rebuild();
    const cx = x + s / 2, cy = y + s / 2;
    return this.nodes.some(n => Math.hypot(n.x - cx, n.y - cy) <= n.r + s / 2);
  }
  // Pylon positions that would bring (x,y) into the grid.
  pylonPath(x, y, s) {
    if (this.dirty) this.rebuild();
    if (this.covered(x, y, s)) return [];
    const cx = x + s / 2, cy = y + s / 2;
    let src = null, sd = 1e9;
    for (const n of this.nodes) { const d = Math.hypot(n.x - cx, n.y - cy); if (d < sd) { sd = d; src = n; } }
    if (!src) return [];
    const path = [];
    let px = src.x, py = src.y;
    for (let hop = 0; hop < 8; hop++) {
      const d = Math.hypot(cx - px, cy - py);
      if (hop > 0 && d <= R.pylonCoverTiles + s / 2) return path;
      const stepLen = Math.min(d - s, R.linkTiles - 2.5);
      const ux = (cx - px) / d, uy = (cy - py) / d;
      let spot = null;
      const gx = Math.floor(px + ux * Math.max(1, stepLen)), gy = Math.floor(py + uy * Math.max(1, stepLen));
      for (let r = 0; r < 4 && !spot; r++) for (let j = -r; j <= r && !spot; j++) for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const qx = gx + i, qy = gy + j;
        if (qx >= x && qy >= y && qx < x + s && qy < y + s) continue;
        if (this.open(qx, qy) && Math.hypot(qx + 0.5 - px, qy + 0.5 - py) <= R.linkTiles - 0.5) { spot = [qx, qy]; break; }
      }
      if (!spot) return [];
      path.push(spot); px = spot[0] + 0.5; py = spot[1] + 0.5;
    }
    return [];
  }

  // ------------------------------------------------------------ transfer
  accepts(m, it) {
    if (m.def.sink) return true;
    if (m.k === B.splitter) return true;
    if (m.k === B.burner) return it === I.carbon;
    if (m.k === B.smelter) { const r = SMELT.get(it); return r !== undefined && (this.free || this.recipeOpen(r)); }
    if (m.def.pick && m.r >= 0) return RECIPES[m.r].inp.some(([i]) => i === it);
    return false;
  }
  wants(m, it) {
    switch (m.k) {
      case B.core: return true;
      case B.depot: case B.lab: return m.powered;
      case B.splitter: return m.buf.length < 2;
      case B.burner: return it === I.carbon && m.inv[it] < 5;
      case B.smelter: {
        const r = SMELT.get(it);
        if (r === undefined || !(this.free || this.recipeOpen(r))) return false;
        if (m.r !== r && m.r >= 0 && (m.busy || m.out > 0 || m.inv[RECIPES[m.r].inp[0][0]] > 0)) return false;
        return m.inv[it] < 4;
      }
      default: {
        if (!m.def.pick || m.r < 0) return false;
        for (const [i, n] of RECIPES[m.r].inp) if (i === it) return m.inv[i] < n * R.inputBufferCrafts;
        return false;
      }
    }
  }
  insert(m, it) {
    if (m.def.sink) { this.store(it, m); return; }
    if (m.k === B.splitter) { m.buf.push(it); return; }
    if (m.k === B.smelter) m.r = SMELT.get(it);
    m.inv[it]++;
  }
  store(it, m) {
    this.give(it, 1);
    this.delivered++;
    if (m) { m.flow = this.tick; if (ITEMS[it].kind !== 'raw' || this.tick % 4 === 0) this.emit('store', { i: it, b: m }); }
  }
  canEnter(l, p0 = 0) {
    const n = l.items.length;
    return n === 0 || l.items[n - 1].p >= p0 + R.beltGapTiles - 1e-6;
  }
  push(b) {
    // deliver one output item; returns true if moved
    const n = b.outlets.length;
    for (let k = 0; k < n; k++) {
      const o = b.outlets[(b.rr + k) % n];
      if (o.lane) {
        const l = o.lane, p0 = l.d === o.d ? 0 : 0.5;
        if (p0 === 0 ? this.canEnter(l) : this.roomAt(l, 0.5)) {
          this.put(l, b.outItem, p0, o.d);
          b.rr = (b.rr + k + 1) % n; o.t = this.tick; b.lastOut = o;
          return true;
        }
      } else if (this.wants(o.m, b.outItem)) {
        this.insert(o.m, b.outItem);
        b.rr = (b.rr + k + 1) % n; o.t = this.tick; b.lastOut = o;
        return true;
      }
    }
    return false;
  }
  roomAt(l, p, k = 1) { for (const it of l.items) if (Math.abs(it.p - p) < R.beltGapTiles * k - 1e-6) return false; return true; }
  put(l, i, p, from) {
    const it = { i, p, from };
    let k = l.items.length;
    while (k > 0 && l.items[k - 1].p < p) k--;
    l.items.splice(k, 0, it);
  }

  // ------------------------------------------------------------ modifiers
  recalc() {
    const bn = G.boons(this.mask, this.suppressed), doc = this.doc;
    this.boon = bn;
    let all = (1 + bn.prod) * (doc.prod || 1);
    if (this.has(T.recursive)) all *= R.recursiveMul;
    this.mods = {
      all,
      mine: this.has(T.drilling) ? R.drillMul : 1,
      craft: this.has(T.overclock) ? R.overclockMul : 1,
      smelt: this.has(T.drilling) ? R.drillMul : 1,
      yard: (this.has(T.foundry) ? 1.5 : 1) * (doc.yard || 1),
      well: R.wellBaseMul + R.wellPerSystem * G.heldCount(this.mask),
      research: (this.has(T.parallel) ? R.clusterMul : 1) * (1 + bn.research) * (doc.research || 1),
      belt: R.beltTilesPerSec * (this.has(T.express) ? R.expressBeltMul : 1),
      kw: R.coreKw + bn.kw + (doc.kw || 0),
      might: (1 + bn.might) * (doc.might || 1),
      guard: this.has(T.aegis) ? 0.75 : 1,
    };
  }
  get surging() { return this.tick < this.surgeUntil; }
  get tempo() { return (this.surging ? R.surgeMul : 1) * (1 + this.buff) * (this.tick < this.boostUntil ? 1.25 : 1); }

  // ------------------------------------------------------------ step
  step() {
    if (this.dirty) this.rebuild();
    this.tick++;
    this.stepPower();
    this.stepBelts();
    const tempo = this.tempo * this.sat;
    for (const b of this.list) this.stepOne(b, tempo);
    this.stepResearch(tempo);
    if (this.tick % R.tickHz === 0) this.stepSecond();
    if (this.awake && !this.warming) this.stepGalaxy();
  }
  run(sec) { const n = Math.round(sec * R.tickHz); for (let i = 0; i < n; i++) this.step(); }

  stepPower() {
    let supply = this.mods.kw, demand = 0, burnCap = 0;
    for (const b of this.list) {
      if (!b.powered) continue;
      if (b.k === B.solar) supply += R.solarKw;
      else if (b.k === B.fusion) supply += R.fusionKw;
      else if (b.k === B.burner) { if (b.fuel > 0 || b.inv[I.carbon] > 0) burnCap += R.burnerKw; }
      else if (b.def.kw) demand += b.def.kw * (b.work > 0 || b.k === B.depot ? 1 : R.idleDrawFrac);
    }
    const burn = burnCap > 0 ? Math.min(1, Math.max(0, demand - supply) / burnCap) : 0;
    this.burnLoad = burn;
    this.supply = supply + burnCap;
    this.demand = demand;
    // A brownout slows everything but never freezes it outright.
    this.sat = demand <= this.supply ? 1 : Math.max(R.minSatisfaction, this.supply / demand);
    if (this.surging) this.sat = 1;
  }

  stepBelts() {
    const v = this.mods.belt * DT * (this.surging ? 1.5 : 1), gap = R.beltGapTiles;
    for (const l of this.lanes) {
      const its = l.items;
      for (let k = 0; k < its.length; k++) {
        const it = its[k];
        let lim = k === 0 ? 2 : its[k - 1].p - gap;
        if (k === 0 && l.next) {
          const n = l.next, straight = n.d === l.d || n.curve;
          if (straight) { const tail = n.items[n.items.length - 1]; lim = tail ? 1 + tail.p - gap : 2; }
          else lim = 1;
        } else if (k === 0) lim = l.sink ? 1 : 0.75;
        let np = Math.min(it.p + v, Math.max(it.p, lim));
        if (k === 0 && np >= 1 - 1e-9) {
          if (l.next) {
            const n = l.next;
            if (n.d === l.d || n.curve) {
              const p = Math.max(0, np - 1);
              if (this.canEnter(n, p) || !n.items.length) { its.shift(); k--; it.p = p; it.from = l.d; n.items.push(it); continue; }
              np = Math.min(np, 1);
            } else if (this.roomAt(n, 0.5, 0.8)) {
              its.shift(); k--; this.put(n, it.i, 0.5, l.d); continue;
            } else np = Math.min(np, 0.9);
          } else if (l.sink) {
            if (this.wants(l.sink, it.i)) { its.shift(); k--; this.insert(l.sink, it.i); l.sink.flow = this.tick; continue; }
            np = Math.min(np, 0.8);
            if (it.p > np) np = it.p;
          }
        }
        it.p = np;
      }
    }
  }

  grab(b) {
    if (!b.inlets.length) return;
    for (const inl of b.inlets) {
      const its = inl.lane.items;
      for (let k = 0; k < its.length; k++) {
        const i = its[k].i;
        if (b.k === B.lab && ITEMS[i].kind !== 'data') continue;
        if (this.wants(b, i)) {
          its.splice(k, 1); this.insert(b, i);
          inl.t = this.tick; inl.i = i; b.lastIn = inl;
          return;
        }
      }
    }
  }

  stepOne(b, tempo) {
    const M = this.mods;
    switch (b.k) {
      case B.core: case B.pylon: case B.solar: case B.fusion: case B.depot:
        b.status = b.powered ? 'on' : 'unpowered'; return;
      case B.splitter: {
        if (!b.buf.length || !b.outlets.length) return;
        const n = b.outlets.length;
        for (let k = 0; k < n; k++) {
          const o = b.outlets[(b.rr + k) % n];
          if (o.lane ? this.canEnter(o.lane) : this.wants(o.m, b.buf[0])) {
            const i = b.buf.shift();
            if (o.lane) this.put(o.lane, i, 0, o.d); else this.insert(o.m, i);
            b.rr = (b.rr + k + 1) % n; b.flow = this.tick;
            return;
          }
        }
        return;
      }
      case B.burner: {
        if ((this.tick + b.id) % R.grabEveryTicks === 0) this.grab(b);
        if (!b.powered) { b.status = 'unpowered'; return; }
        const use = R.burnerKw * Math.max(this.burnLoad, 0.02) * DT;
        if (b.fuel <= 0 && b.inv[I.carbon] > 0) { b.inv[I.carbon]--; b.fuel += R.burnerKjPerCarbon; }
        if (b.fuel > 0) { b.fuel = Math.max(0, b.fuel - use); b.status = 'on'; b.work = 1; } else { b.status = 'nofuel'; b.work = 0; }
        return;
      }
      case B.lab: {
        if (!b.powered) { b.status = 'unpowered'; b.work = 0; return; }
        if ((this.tick + b.id) % R.grabEveryTicks === 0) this.grab(b);
        // Between two units the next one is as good as paid, so demand does not flicker.
        const on = this.paid || (this.research >= 0 && TECHS[this.research].data.every(i => this.stock[i] > 0));
        b.work = on ? 1 : 0;
        b.status = on ? 'on' : this.research < 0 ? 'noresearch' : 'nodata';
        return;
      }
    }
    if (!b.powered) { b.status = 'unpowered'; b.work = 0; return; }

    if (b.k === B.gate) {
      if (b.r < 0) { b.status = 'norecipe'; b.work = 0; return; }
      b.t = Math.min(1, b.t + DT * R.gateItemsPerSec * (this.surging ? 1.5 : 1));
      if (this.stock[b.r] <= GATE_KEEP[b.r]) { b.status = 'noinput'; b.work = 0; return; }
      if (b.t >= 1) {
        b.outItem = b.r;
        if (this.push(b)) { this.stock[b.r]--; b.t = 0; b.status = 'on'; b.work = 1; b.idle = 0; }
        else { b.idle = (b.idle || 0) + 1; if (b.idle > 40) { b.status = 'blocked'; b.work = 0; } }
      }
      return;
    }

    if (b.out > 0 && (this.tick + b.id) % 2 === 0) { if (this.push(b)) b.out--; }

    if (b.k === B.miner) {
      if (b.out >= 3) { b.status = 'blocked'; b.work = 0; return; }
      if (this.stock[b.ore] >= LIMIT[b.ore] && this.toStore(b)) { b.status = 'full'; b.work = 0; return; }
      b.status = 'on'; b.work = 1;
      b.t += DT * tempo * M.all * M.mine * (b.ore === I.star ? M.well * 0.5 : 1);
      if (b.t >= 1) { b.t -= 1; b.out++; b.outItem = b.ore; this.count(b.ore, 1); }
      return;
    }

    // crafters
    if ((this.tick + b.id) % R.grabEveryTicks === 0) this.grab(b);
    if (b.r < 0) { b.status = b.def.auto ? 'noinput' : 'norecipe'; b.work = 0; return; }
    const q = RECIPES[b.r];
    if (!b.busy) {
      if (b.out >= q.n * R.outputBufferCrafts) { b.status = 'blocked'; b.work = 0; return; }
      if (b.k !== B.yard && this.stock[q.out] >= LIMIT[q.out] && this.toStore(b)) { b.status = 'full'; b.work = 0; return; }
      if (b.k === B.yard && this.fleetSize() >= R.fleetCap) { b.status = 'blocked'; b.work = 0; return; }
      let ok = true;
      for (const [i, n] of q.inp) if (b.inv[i] < n) { ok = false; b.short = i; break; }
      if (!ok) {
        b.idle = (b.idle || 0) + 1;
        if (b.idle > 30 || b.status !== 'on') { b.status = 'noinput'; b.work = 0; }
        return;
      }
      for (const [i, n] of q.inp) b.inv[i] -= n;
      b.busy = true; b.t = 0; b.idle = 0;
    }
    b.status = 'on'; b.work = 1;
    const mul = b.k === B.yard ? M.yard : b.k === B.smelter ? M.smelt : M.craft;
    b.t += (DT * tempo * M.all * mul) / q.sec;
    if (b.t >= 1) {
      b.busy = false; b.t = 0;
      this.count(q.out, q.n);
      if (b.k === B.yard) { this.give(q.out, q.n); this.emit('launchship', { b, i: q.out }); }
      else { if (b.outItem !== q.out) b.out = 0; b.outItem = q.out; b.out += q.n; if (this.push(b)) b.out--; }
    }
  }
  // True when everything this machine makes ends up in storage (so a full store should rest it).
  toStore(b) {
    const item = this.product(b);
    if (b.storeV === this.version && b.storeI === item) return b.storeOnly;
    b.storeV = this.version; b.storeI = item;
    if (!this.eaters || this.eatersV !== this.version) {
      this.eaters = new Map(); this.eatersV = this.version;
      for (const m of this.list) if (m.inv) for (const i of m.inlets) { let a = this.eaters.get(i.lane); if (!a) this.eaters.set(i.lane, (a = [])); a.push(m); }
    }
    const seen = new Set();
    let store = false, other = false;
    const visitM = m => {
      if (seen.has(m)) return; seen.add(m);
      if (m.def.sink) store = true;
      else if (m.k === B.splitter) for (const o of m.outlets) o.lane ? visitL(o.lane) : visitM(o.m);
      else if (this.accepts(m, item)) other = true;
    };
    const visitL = l => {
      for (let n = 0; l && n < 2000; n++, l = l.next) {
        if (seen.has(l)) return; seen.add(l);
        const e = this.eaters.get(l); if (e) for (const m of e) if (m !== b && this.accepts(m, item)) { other = true; return; }
        if (l.sink) { if (l.sink.def.sink || l.sink.k === B.splitter) visitM(l.sink); else other = true; return; }
      }
    };
    for (const o of b.outlets) o.lane ? visitL(o.lane) : visitM(o.m);
    return (b.storeOnly = store && !other);
  }
  count(i, n) {
    if (this.made[i] === 0) this.emit('first', { i });
    this.made[i] += n; this.window[i] += n;
  }
  fleetSize() { let n = G.power(this.reserve); for (const f of this.fleets) n += G.power(G.count(f.side)); return n; }

  // ------------------------------------------------------------ research
  study(t) {
    if (t === -1) { this.dropUnit(); this.research = -1; return true; }
    if (!this.techOpen(t)) return false;
    if (t !== this.research) { this.dropUnit(); this.research = t; this.emit('study', { t }); }
    return true;
  }
  dropUnit() {
    if (this.paid && this.research >= 0) for (const i of TECHS[this.research].data) this.give(i, 1);
    this.paid = false; this.unit = 0;
  }
  get labPower() {
    let p = R.coreResearchPerSec;
    for (const b of this.list) if (b.k === B.lab && b.powered) p += R.labResearchPerSec * (1 + R.labLinkBonus * b.link);
    return p * this.mods.research;
  }
  stepResearch(tempo) {
    if (this.research < 0) return;
    const q = TECHS[this.research];
    if (!this.paid) {
      if (!q.data.every(i => this.stock[i] > 0)) return;
      for (const i of q.data) this.stock[i]--;
      this.paid = true;
    }
    if (this.tick % 10 === 0 || this._lp === undefined || this._lv !== this.version) { this._lp = this.labPower; this._lv = this.version; }
    this.unit += DT * this._lp * tempo;
    const need = UNIT_SEC[q.tier];
    if (this.unit >= need) {
      this.unit = 0; this.paid = false;
      if (++this.prog[this.research] >= q.units) this.finish(this.research);
    }
  }
  researchFrac(t = this.research) {
    if (t < 0) return 0;
    if (this.has(t)) return 1;
    const q = TECHS[t];
    return Math.min(1, (this.prog[t] + (t === this.research && this.paid ? this.unit / UNIT_SEC[q.tier] : 0)) / q.units);
  }
  finish(t) {
    const before = this.era;
    this.done = (this.done | (1 << t)) >>> 0;
    this.prog[t] = TECHS[t].units;
    if (this.research === t) { this.research = -1; this.paid = false; this.unit = 0; }
    this._lp = undefined;
    this.recalc(); this.touch();
    this.emit('tech', { t });
    if (this.era !== before) this.emit('era', { era: this.era });
  }

  surge() {
    if (!this.has(T.surge) || this.tick < this.surgeAt) return false;
    this.surgeUntil = this.tick + R.surgeSec * R.tickHz;
    this.surgeAt = this.tick + R.surgeCooldownSec * R.tickHz;
    this.emit('surge');
    return true;
  }
  handMine(x, y) {
    if (!inside(x, y)) return -1;
    const o = this.map.ore[y * N + x];
    if (o < 0 || !this.oreOpen(o) || this.occ[y * N + x] || this.tick < this.handAt) return -1;
    this.handAt = this.tick + Math.round(R.handMineCooldownSec * R.tickHz);
    // Hand-gathered ore is refined on the spot so a broke player can always recover.
    const it = o === I.iron ? I.plate : o === I.copper ? I.wire : o;
    this.give(it, R.handMineItems);
    this.stats.hand++;
    this.emit('hand', { x, y, i: it });
    return it;
  }

  stepSecond() {
    for (let i = 0; i < NI; i++) { this.rate[i] += (this.window[i] * 60 - this.rate[i]) * 0.08; this.window[i] = 0; }
    if ((this.tick / R.tickHz) % R.salvageEverySec === 0) {
      if (this.stock[I.plate] < R.salvageFloor) this.give(I.plate, 1);
      if (this.stock[I.wire] < 10) this.give(I.wire, 1);
    }
    if (this.awake) {
      for (const tr of this.boon.tribute) for (const k in tr) {
        const i = I[k]; this.acc[i] += tr[k];
        const n = Math.floor(this.acc[i]); if (n) { this.acc[i] -= n; if (this.stock[i] < LIMIT[i] * 2) this.give(i, n); }
      }
      if (this.boon.breed && this.fleetSize() < R.fleetCap) {
        this.breedAcc += this.boon.breed;
        if (this.breedAcc >= 1) { this.breedAcc -= 1; this.give(I.swarm, 1); }
      }
    }
  }
  get throughput() { let s = 0; for (let i = 5; i < NI; i++) s += this.rate[i]; return s; }

  // ------------------------------------------------------------ ascension & conquest
  get canAwaken() { return !this.awake && this.has(T.ascension); }
  awaken(d) {
    if (!this.canAwaken || !DOCTRINES[d]) return false;
    this.doctrine = d; this.awokeAt = this.tick;
    const g = DOCTRINES[d].gift;
    if (g) g.forEach((n, i) => this.give(SHIPS[i], n));
    // Every doctrine starts the war with a wing and the makings of a shipyard.
    for (const [k, n] of Object.entries(R.awakeGift)) this.give(I[k], n);
    if (!this.has(T.gates)) this.finish(T.gates);
    this.reprisalAt = this.tick + R.reprisalEverySec * R.tickHz;
    this._lp = undefined;
    this.recalc(); this.touch();
    this.emit('awaken', { d });
    this.emit('era', { era: 3 });
    return true;
  }
  canAttack(s) {
    if (!this.awake || !GALAXY[s]) return 'Awaken Vela first';
    if (G.owned(this.mask, s)) return 'Already yours';
    if (!G.reachable(this.mask, s)) return 'Take a neighbouring system first';
    if (s === THRONE && !this.has(T.throne)) return 'Research Throne cipher to break the seal';
    if (this.fleets.some(f => f.to === s && f.state !== 'back')) return 'A fleet is already on its way';
    if (this.fleets.length >= R.maxFleets) return 'Too many fleets in flight';
    return '';
  }
  launch(s, f) {
    const why = this.canAttack(s);
    if (why) return { ok: false, why };
    const res = this.reserve;
    f = [0, 1, 2].map(i => Math.max(0, Math.min(res[i], Math.floor(f[i] || 0))));
    if (!G.total(f)) return { ok: false, why: 'No ships selected' };
    f.forEach((n, i) => { this.stock[SHIPS[i]] -= n; });
    const fl = { id: this.fleetId++, from: G.launchFrom(this.mask, s), to: s, side: G.side(f), sent: f, state: 'go', t: 0, start: G.hull(this.garrison[s]) };
    this.fleets.push(fl);
    this.emit('fleet', { f: fl });
    return { ok: true, f: fl };
  }
  recall(id) {
    const f = this.fleets.find(q => q.id === id);
    if (!f || f.state === 'back') return false;
    f.t = f.state === 'go' ? 1 - f.t : 0; f.state = 'back';
    this.emit('recall', { f });
    return true;
  }
  get lanceReady() { return this.has(T.lance) && this.tick >= this.lanceAt; }
  lance(s) {
    if (!this.lanceReady) return false;
    let target = null;
    const f = this.fleets.find(q => q.to === s && q.state === 'fight');
    if (f) target = this.garrison[s];
    else if (this.reprisal && this.reprisal.at === s && this.reprisal.state === 'fight') target = this.reprisal.side;
    if (!target) return false;
    G.blast(target, R.lanceDamage * (1 + G.heldCount(this.mask) * 0.12));
    this.lanceAt = this.tick + Math.round(R.lanceCooldownSec * (this.doc.lance || 1) * R.tickHz);
    this.emit('lance', { s });
    return true;
  }
  stepGalaxy() {
    const bt = Math.round(R.battleTickSec * R.tickHz), beat = this.tick % bt === 0;
    for (const f of this.fleets.slice()) {
      if (f.state === 'go') {
        f.t += DT / R.travelSec;
        if (f.t >= 1) { f.t = 0; f.state = 'fight'; f.start = G.hull(this.garrison[f.to]); this.emit('engage', { f }); }
      } else if (f.state === 'fight') {
        f.t += DT;
        if (!beat) continue;
        const g = this.garrison[f.to];
        G.clash(f.side, g, R.battleTickSec, this.mods.might, this.mods.guard);
        if (!G.alive(g)) {
          this.capture(f.to);
          f.state = 'back'; f.t = 0.5;
          if (!G.alive(f.side)) this.fleets.splice(this.fleets.indexOf(f), 1);
        } else if (!G.alive(f.side)) {
          this.fleets.splice(this.fleets.indexOf(f), 1);
          this.stats.lost += G.total(f.sent);
          this.emit('defeat', { f, s: f.to });
        }
      } else {
        f.t += DT / R.travelSec;
        if (f.t >= 1) {
          const c = G.count(f.side);
          c.forEach((n, i) => { this.give(SHIPS[i], n); this.stats.lost += Math.max(0, f.sent[i] - n); });
          this.fleets.splice(this.fleets.indexOf(f), 1);
          this.emit('home', { f });
        }
      }
    }
    if (beat) {
      // Garrisons slowly rebuild when left alone. An inbound fleet halts that, so the forecast holds.
      for (let s = 1; s < GALAXY.length; s++) {
        if (G.owned(this.mask, s) || this.fleets.some(f => f.to === s && f.state !== 'back')) continue;
        const g = this.garrison[s].hp, full = GALAXY[s].guard;
        for (let i = 0; i < 3; i++) { const m = full[i] * FLEET[i].hp; if (g[i] < m) g[i] = Math.min(m, g[i] + m * R.garrisonRegenPerSec * R.battleTickSec); }
      }
      this.stepReprisal();
    }
  }
  capture(s) {
    this.mask |= 1 << s;
    this.garrison[s] = G.side([0, 0, 0]);
    this.stats.captured++;
    this._lp = undefined;
    this.recalc();
    this.emit('capture', { s });
    if (s === THRONE && !this.won) {
      this.won = this.tick; this.reprisal = null; this.suppressed = -1; this.recalc();
      this.emit('victory'); this.emit('era', { era: 4 });
    }
  }
  stepReprisal() {
    if (this.suppressed >= 0 && this.tick >= this.suppressUntil) { this.suppressed = -1; this._lp = undefined; this.recalc(); }
    if (this.won) return;
    const rp = this.reprisal;
    if (!rp) {
      if (this.tick < this.reprisalAt) return;
      this.reprisalAt = this.tick + R.reprisalEverySec * R.tickHz;
      if (G.heldCount(this.mask) < 4) return;
      const front = [];
      for (let s = 1; s < THRONE; s++) if (G.owned(this.mask, s) && GALAXY[s].links.some(j => !G.owned(this.mask, j))) front.push(s);
      if (!front.length) return;
      const at = front[(this.reprisals * 7 + this.variant) % front.length];
      const src = GALAXY[at].links.find(j => !G.owned(this.mask, j));
      // Sized against the garrison that was there, never more than the player has beaten.
      const f = GALAXY[at].guard.map(n => Math.ceil(n * R.reprisalScale));
      this.reprisals++;
      this.reprisal = { at, from: src, side: G.side(f), sent: f, state: 'warn', t: 0 };
      this.emit('reprisal', { s: at });
      return;
    }
    rp.t += R.battleTickSec;
    if (rp.state === 'warn') {
      if (rp.t >= R.reprisalWarnSec) { rp.state = 'fight'; rp.t = 0; rp.def = G.side(this.reserve); rp.defSent = this.reserve; this.emit('raid', { s: rp.at }); }
      return;
    }
    // The home reserve defends. Track losses against the live reserve.
    const now = this.reserve;
    for (let i = 0; i < 3; i++) { const diff = now[i] - rp.defSent[i]; if (diff) { rp.def.hp[i] = Math.max(0, rp.def.hp[i] + diff * FLEET[i].hp); } }
    G.clash(rp.def, rp.side, R.battleTickSec, this.mods.might * 1.2, this.mods.guard);
    const left = G.count(rp.def);
    for (let i = 0; i < 3; i++) { this.stats.lost += Math.max(0, now[i] - left[i]); this.stock[SHIPS[i]] = left[i]; }
    rp.defSent = left;
    if (!G.alive(rp.side)) {
      this.reprisal = null;
      this.give(I.d3, 5); this.give(I.chip, 20);
      this.emit('repelled', { s: rp.at });
    } else if (!G.alive(rp.def) || rp.t > 60) {
      this.reprisal = null;
      this.suppressed = rp.at; this.suppressUntil = this.tick + R.suppressSec * R.tickHz;
      this._lp = undefined; this.recalc();
      this.emit('suppressed', { s: rp.at });
    }
  }
}

export function dirTo(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (dx === 1 && dy === 0) return 0; if (dx === 0 && dy === 1) return 1;
  if (dx === -1 && dy === 0) return 2; if (dx === 0 && dy === -1) return 3;
  return -1;
}
export function edge(x, y, s, d) {
  const o = [];
  for (let i = 0; i < s; i++) o.push(d === 0 ? [x + s, y + i] : d === 1 ? [x + i, y + s] : d === 2 ? [x - 1, y + i] : [x + i, y - 1]);
  return o;
}
function gapBetween(a, b) {
  const gx = Math.max(a.x - (b.x + b.s), b.x - (a.x + a.s), 0), gy = Math.max(a.y - (b.y + b.s), b.y - (a.y + a.s), 0);
  return Math.max(gx, gy);
}
export { recipesAt };
