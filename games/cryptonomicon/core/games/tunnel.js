// Goto's tunnelling: a cross-section through the mountain.
import { Mission, pct } from '../mission.js';

export const CELL = { AIR: 0, SOFT: 1, ROCK: 2, HARD: 3, WATER: 4, DUG: 5, LAKE: 6, VAULT: 7, GOAL: 8, FLOOD: 9, PLAN: 10, SECRET: 11, GOLD: 12, DAM: 13 };
const COST = { 1: 1, 2: 2, 3: 4 };

const LEVELS = {
  survey: { title: 'Surveying Bundok', help: 'Probe the rock to learn what lies inside, then site the vault in solid rock, clear of water and faults.', mode: 'survey' },
  incline: { title: 'The inclined shaft', help: 'Dig from the lake bed down to the vault. Soft ground is cheap and hard rock is dear. Stay out of water pockets.', mode: 'dig' },
  dam: { title: 'Raising Lake Yamamoto', help: 'Drop boulders into the gorge to build a dam. Keep the wall even so the rising water cannot spill through a gap. Tap a column to drop a boulder.', mode: 'dam' },
  traps: { title: 'Decoys and water traps', help: 'Dig decoy drifts off the main tunnel and stop one cell short of each water pocket, so intruders break into a flood.', mode: 'traps' },
  secret: { title: 'Off the plans', help: 'Dig the secret escape route and its air pockets without touching the official workings.', mode: 'secret' },
  chambers: { title: 'Hidden air chambers', help: 'Hollow out air chambers above the escape route before the order comes.', mode: 'secret', chambers: true },
  escape: { title: 'The flooded diagonal', help: 'Swim up the flooded shaft. Rest in the air pockets to refill your lungs before the next stretch.', mode: 'escape' },
  melt: { title: 'Three bores', help: 'Drill three bores from the rigs into Golgotha, then open the outflow so the molten gold runs down to the river.', mode: 'melt' },
};

export class Tunnel extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'tunnel'; this.view = 'tunnel';
    const L = this.L = LEVELS[this.arg] || LEVELS.incline; this.mode = L.mode; this.title = L.title; this.help = L.help;
    this.W = 16; this.H = 11; this.g = new Uint8Array(this.W * this.H); this.seen = new Uint8Array(this.W * this.H).fill(1);
    this.build();
  }
  at(x, y) { return x < 0 || y < 0 || x >= this.W || y >= this.H ? -1 : this.g[y * this.W + x]; }
  set(x, y, v) { if (x >= 0 && y >= 0 && x < this.W && y < this.H) this.g[y * this.W + x] = v; }
  nb(i) { const x = i % this.W, y = (i / this.W) | 0; return [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => this.at(x + a, y + b) >= 0).map(([a, b]) => (y + b) * this.W + x + a); }
  I(x, y) { return y * this.W + x; }
  open(i) { const v = this.g[i]; return v === CELL.DUG || v === CELL.VAULT || v === CELL.SECRET || v === CELL.GOLD || v === CELL.GOAL && this.reached?.has(i); }

  terrain(top) {
    const r = this.r;
    for (let x = 0; x < this.W; x++) for (let y = 0; y < this.H; y++) {
      const t = top(x); this.set(x, y, y < t ? CELL.AIR : y < t + 2 ? CELL.SOFT : r() < 0.18 + (y - t) * 0.02 ? CELL.HARD : CELL.ROCK);
    }
  }
  blob(cx, cy, n, v, ok = c => COST[c]) {
    const q = [this.I(cx, cy)]; let k = 0;
    while (q.length && k < n) { const i = q.splice(this.r.int(0, q.length - 1), 1)[0]; if (!ok(this.g[i])) continue; this.g[i] = v; k++; q.push(...this.nb(i)); }
  }
  // cheapest path through diggable cells
  route(from, to, pass = c => !!COST[c]) {
    const N = this.g.length, D = new Array(N).fill(1e9), P = new Array(N).fill(-1), done = new Uint8Array(N);
    for (const f of from) D[f] = 0;
    for (;;) {
      let u = -1; for (let i = 0; i < N; i++) if (!done[i] && D[i] < 1e9 && (u < 0 || D[i] < D[u])) u = i;
      if (u < 0) return null; if (to(u)) { const p = []; let c = 0; for (let k = u; P[k] >= 0; k = P[k]) { p.unshift(k); } c = D[u]; return { path: p, cost: c }; }
      done[u] = 1;
      for (const v of this.nb(u)) { const c = this.g[v]; if (!pass(c, v) && !to(v)) continue; const w = D[u] + (COST[c] || 0); if (w < D[v]) { D[v] = w; P[v] = u; } }
    }
  }
  sources() { const s = []; this.g.forEach((c, i) => { if (this.open(i)) s.push(i); }); return s; }

  build() {
    const r = this.r, m = this.mode; this.reached = new Set(); this.goals = [];
    const hill = x => Math.round(5 - 4 * Math.sin(clamp01((x - 1) / 15) * Math.PI * 0.9));
    if (m === 'dig') {
      for (;;) {
        this.terrain(x => (x < 4 ? 6 : hill(x)));
        for (let x = 0; x < 4; x++) for (let y = 3; y < 6; y++) this.set(x, y, CELL.LAKE);
        for (let x = 11; x < 14; x++) for (let y = 8; y < 10; y++) this.set(x, y, CELL.VAULT);
        for (let k = 0; k < 3; k++) this.blob(r.int(5, 10), r.int(5, 9), r.int(2, 4), CELL.WATER);
        this.set(3, 6, CELL.DUG);
        const best = this.route([this.I(3, 6)], i => this.g[i] === CELL.VAULT);
        if (best) { this.budget = Math.ceil(best.cost * (this.easy ? 1.6 : 1.3)) + 2; break; }
      }
      this.spent = 0; this.total = this.budget;
    } else if (m === 'survey') {
      this.terrain(hill); this.seen.fill(0);
      this.g.forEach((c, i) => { if (c === CELL.AIR) this.seen[i] = 1; else this.g[i] = r() < 0.3 ? CELL.SOFT : CELL.ROCK; });
      // three candidate sites, one sound
      const sites = [[4, 7], [8, 6], [12, 7]].map(([x, y]) => [x + r.int(-1, 0), y + r.int(0, 1)]);
      this.good1 = r.int(0, 2);
      sites.forEach(([x, y], k) => {
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) this.set(x + a, y + b, CELL.ROCK);
        if (k !== this.good1) { const [a, b] = r.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); this.set(x + a, y + b, (k + this.good1) % 2 ? CELL.WATER : CELL.HARD); }
      });
      this.sites = sites.map(([x, y]) => this.I(x, y)); this.probes = this.easy ? 8 : 6; this.tool = 'probe';
    } else if (m === 'dam') {
      this.g.fill(CELL.AIR);
      for (let x = 0; x < this.W; x++) for (let y = 0; y < this.H; y++) { const t = x < 5 ? 3 + x : x > 10 ? 3 + (15 - x) : 9; if (y >= t) this.set(x, y, CELL.ROCK); }
      this.cols = [5, 6, 7, 8, 9, 10]; this.hgt = this.cols.map(() => 0); this.need = 4; this.water = 0; this.stones = this.easy ? 34 : 28; this.rate = this.easy ? 0.07 : 0.1;
    } else if (m === 'traps' || m === 'secret') {
      this.terrain(x => Math.round(1 + Math.abs(x - 8) * 0.15));
      for (let i = 0; i < this.g.length; i++) if (this.g[i] === CELL.HARD && r() < 0.6) this.g[i] = CELL.ROCK;
      if (m === 'traps') {
        for (let x = 0; x < 12; x++) this.set(x, 6, CELL.DUG);
        for (let x = 12; x < 15; x++) for (let y = 5; y < 8; y++) this.set(x, y, CELL.VAULT);
        const spots = [[r.int(3, 5), 3], [r.int(5, 7), 9], [r.int(9, 10), r.pick([3, 9])]];
        for (const [x, y] of spots) { this.set(x, y, CELL.WATER); this.set(x + 1, y, CELL.WATER); const g = this.I(x, y < 6 ? y + 1 : y - 1); this.g[g] = CELL.GOAL; this.goals.push(g); }
      } else {
        for (let x = 0; x < 11; x++) this.set(x, 4, CELL.PLAN);
        for (let y = 4; y < 7; y++) this.set(10, y, CELL.PLAN);
        for (let x = 11; x < 14; x++) for (let y = 8; y < 10; y++) this.set(x, y, CELL.VAULT);
        const spots = this.L.chambers ? [[8, 7], [5, 7], [2, 7]] : [[7, 8], [4, 6], [1, 8]];
        for (const [x, y] of spots) { const g = this.I(x + (this.L.chambers ? 0 : r.int(0, 1)), y); this.g[g] = CELL.GOAL; this.goals.push(g); }
        if (!this.L.chambers) this.blob(r.int(5, 8), 10, 2, CELL.WATER, c => c === CELL.ROCK || c === CELL.HARD);
      }
      let cost = 0; const src = this.sources();
      for (const g of this.goals) { const b = this.route(src, i => i === g); cost += b.cost; src.push(...b.path); }
      this.budget = this.total = Math.ceil(cost * (this.easy ? 1.7 : 1.35)) + 3; this.spent = 0;
    } else if (m === 'melt') {
      for (;;) {
        this.terrain(x => (x > 12 ? 8 : Math.round(1 + x * 0.25)));
        for (let x = 13; x < 16; x++) this.set(x, 8, CELL.LAKE);
        for (let x = 5; x < 9; x++) for (let y = 6; y < 8; y++) this.set(x, y, CELL.VAULT);
        this.blob(r.int(2, 4), r.int(4, 6), 3, CELL.WATER); this.blob(r.int(9, 11), r.int(4, 5), 3, CELL.WATER);
        this.rigs = [2, 6, 10].map(x => { let y = 0; while (this.at(x, y) === CELL.AIR) y++; this.set(x, y, CELL.DUG); return this.I(x, y); });
        this.out = this.I(12, 8); this.g[this.out] = CELL.GOAL; this.goals = [this.out];
        const rs = [...this.rigs, this.out].map(s => this.route([s], i => this.g[i] === CELL.VAULT));
        if (rs.every(Boolean)) { this.budget = this.total = Math.ceil(rs.reduce((s, b) => s + b.cost, 0) * (this.easy ? 1.5 : 1.25)) + 2; break; }
      }
      this.spent = 0; this.stage = 0;
    } else if (m === 'escape') {
      this.g.fill(CELL.ROCK);
      // a staircase of flooded shaft from bottom right to the lake at top left
      let x = 14, y = 9; this.path = [this.I(x, y)];
      while (x > 1 || y > 1) { if (y > 1 && (x <= 1 || (this.path.length % 5 === 0) || r() < 0.3)) y--; else x--; this.path.push(this.I(x, y)); }
      for (const i of this.path) this.g[i] = CELL.FLOOD;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) this.set(a, b, CELL.LAKE);
      this.g[this.path[this.path.length - 1]] = CELL.LAKE;
      this.pockets = new Map();
      const gap = this.easy ? 6 : 7;
      for (let k = gap; k < this.path.length - 3; k++) {
        const i = this.path[k], up = i - this.W, c = this.g[up] === CELL.ROCK ? up : this.nb(i).find(n => this.g[n] === CELL.ROCK);
        if (c !== undefined) { this.g[c] = CELL.GOAL; this.pockets.set(c, k); k += gap - 1; }
      }
      this.k = 0; this.pos = this.path[0]; this.air = 1; this.drain = this.easy ? 0.06 : 0.08; this.perStep = this.easy ? 0.06 : 0.08; this.rest = false;
    }
  }

  get progress() {
    if (this.status === 'won') return 1;
    switch (this.mode) {
      case 'survey': return pct(this.sites.filter(s => this.seen[s]).length, 4);
      case 'dam': return pct(this.hgt.reduce((s, h) => s + Math.min(h, this.need), 0), this.need * this.cols.length);
      case 'escape': return pct(this.k, this.path.length - 1);
      case 'dig': { const b = this.route(this.sources().filter(i => this.g[i] === CELL.DUG), i => this.g[i] === CELL.VAULT); this.d0 ||= b?.cost || 1; return b ? pct(this.d0 - b.cost, this.d0) : 0; }
      case 'melt': return pct(this.linked().length + (this.stage ? 1 : 0), 4);
      default: return pct(this.reached.size, this.goals.length);
    }
  }
  // which rigs connect to the vault through dug cells
  comp(s) { const seen = new Set([s]), q = [s]; while (q.length) for (const n of this.nb(q.pop())) if (!seen.has(n) && (this.g[n] === CELL.DUG)) { seen.add(n); q.push(n); } return seen; }
  touches(set, v) { for (const i of set) if (this.nb(i).some(n => this.g[n] === v)) return true; return false; }
  linked() { return this.rigs.filter(s => this.touches(this.comp(s), CELL.VAULT)); }
  canDig(i) {
    const c = this.g[i]; if (!(COST[c] || c === CELL.WATER || (c === CELL.GOAL && !this.reached.has(i)))) return false;
    if (this.mode === 'melt') return this.nb(i).some(n => this.g[n] === CELL.DUG || (this.stage && this.g[n] === CELL.VAULT));
    if (this.mode === 'dig') return this.nb(i).some(n => this.g[n] === CELL.DUG);
    return this.nb(i).some(n => this.open(n));
  }
  cost(i) { return COST[this.g[i]] || 1; }

  ops = {
    tap(i) {
      if (i < 0 || i >= this.g.length) return false;
      const x = i % this.W;
      switch (this.mode) {
        case 'survey': return this.tool === 'probe' ? this.probe(i) : this.site(i);
        case 'dam': return this.drop(this.cols.indexOf(x));
        case 'escape': return this.swim(i);
      }
      if (!this.canDig(i)) return this.deny(), false;
      const c = this.g[i];
      if (c === CELL.WATER) { this.g[i] = CELL.FLOOD; this.budget -= 5; this.spent += 5; this.emit('flood', { i }); this.bad(); }
      else {
        const k = this.cost(i); if (k > this.budget) { this.deny(); this.checkStuck(); return false; }
        this.budget -= k; this.spent += k;
        if (c === CELL.GOAL) { this.reached.add(i); this.good({ i }); } else { this.g[i] = this.mode === 'secret' ? CELL.SECRET : CELL.DUG; this.emit('dig', { i, hard: c === CELL.HARD }); this.idle = 0; }
      }
      this.after();
    },
    tool(t) { this.tool = t; this.emit('click'); },
    drop(k) { return this.drop(k); },
    swim(dir) { return this.swimDir(dir); },
  };

  after() {
    const m = this.mode;
    if (m === 'dig' && this.touches(new Set(this.sources().filter(i => this.g[i] === CELL.DUG)), CELL.VAULT)) return this.finish();
    if ((m === 'traps' || m === 'secret') && this.reached.size === this.goals.length) return this.finish();
    if (m === 'melt') {
      if (!this.stage && this.linked().length === 3) { this.stage = 1; this.good(); this.emit('stage'); this.help = 'The bores are in. Now dig the outflow from the vault down to the river.'; }
      if (this.stage && this.reached.has(this.out)) { this.g.forEach((c, i) => { if (c === CELL.DUG || c === CELL.VAULT || c === CELL.GOAL) this.g[i] = CELL.GOLD; }); return this.finish(); }
    }
    this.checkStuck();
  }
  finish() { this.bonus = Math.max(0, this.budget) * 10; this.good(); this.win(); }
  nextRoute() {
    const m = this.mode;
    if (m === 'dig') return this.route(this.sources().filter(i => this.g[i] === CELL.DUG), i => this.g[i] === CELL.VAULT);
    if (m === 'melt') {
      if (this.stage) return this.route(this.sources(), i => i === this.out);
      const left = this.rigs.filter(s => !this.linked().includes(s));
      return this.route([...this.comp(left[0])], i => this.g[i] === CELL.VAULT, c => !!COST[c] || c === CELL.DUG);
    }
    let best = null; for (const g of this.goals) if (!this.reached.has(g)) { const b = this.route(this.sources(), i => i === g, (c, i) => !!COST[c]); if (b && (!best || b.cost < best.cost)) best = b; }
    return best;
  }
  checkStuck() { const b = this.nextRoute(); if (!b || b.cost + (this.g[b.path[b.path.length - 1]] === CELL.GOAL ? 1 : 0) > this.budget) this.lose('The crew has run out of time and timber before breaking through.'); }

  probe(i) {
    if (this.g[i] === CELL.AIR || this.probes <= 0) return this.deny(), false;
    this.probes--; const x = i % this.W, y = (i / this.W) | 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (this.at(x + a, y + b) >= 0) this.seen[this.I(x + a, y + b)] = 1;
    this.emit('ping', { i }); this.idle = 0; if (!this.probes) this.tool = 'site';
  }
  site(i) {
    const k = this.sites.indexOf(i); if (k < 0) return this.deny(), false;
    if (k === this.good1) { this.seen.fill(1); this.g[i] = CELL.VAULT; this.bonus = this.probes * 30; this.good({ i }); this.win(); }
    else { this.seen.fill(1); this.bad({ i }); this.lose(this.nb(i).some(n => this.g[n] === CELL.WATER) ? 'Groundwater floods that site.' : 'A fault runs through that site.'); }
  }

  drop(k) {
    if (k < 0 || k >= this.cols.length || this.stones <= 0 || this.hgt[k] >= this.need + 1) return this.deny(), false;
    // a column may stand at most two above its neighbours
    const lo = Math.min(this.hgt[k - 1] ?? 9, this.hgt[k + 1] ?? 9);
    if (this.hgt[k] - lo >= 2) { this.stones--; this.bad(); this.emit('slip', { k }); }
    else { this.stones--; this.set(this.cols[k], 8 - this.hgt[k], CELL.DAM); this.hgt[k]++; this.emit('dig', { i: this.I(this.cols[k], 9 - this.hgt[k]) }); this.idle = 0; }
    if (this.hgt.every(h => h >= this.need)) { this.water = this.need; this.bonus = this.stones * 20; this.good(); return this.win(); }
    const short = this.hgt.reduce((s, h) => s + Math.max(0, this.need - h), 0);
    if (short > this.stones) this.lose('There are no boulders left to close the dam.');
  }

  swim(i) {
    if (this.pockets.has(i) && this.pockets.get(i) === this.k) { this.pos = i; this.rest = true; this.emit('click'); return; }
    if (this.rest && i === this.path[this.k]) { this.pos = i; this.rest = false; this.emit('click'); return; }
    if (i === this.path[this.k + 1]) return this.forward();
    this.deny(); return false;
  }
  swimDir(dir) {
    if (dir === 'rest') { for (const [c, k] of this.pockets) if (k === this.k) return this.swim(this.rest ? this.path[k] : c); this.deny(); return false; }
    return this.forward();
  }
  forward() {
    this.rest = false; this.k++; this.pos = this.path[this.k]; this.air -= this.perStep; this.emit('swim', { i: this.pos }); this.idle = 0;
    if (this.k === this.path.length - 1) { this.bonus = Math.round(Math.max(0, this.air) * 200); this.good(); this.win(); }
    else if (this.air <= 0) { this.air = 0; this.lose('Your breath gave out in the flooded shaft.'); }
  }
  tick(dt) {
    if (this.mode === 'dam') {
      this.water += dt * this.rate * (this.t > 4 ? 1 : 0);
      const low = Math.min(...this.hgt);
      if (this.water > low + 1.2) { this.water = low; const k = this.hgt.indexOf(Math.max(...this.hgt)); if (this.hgt[k] > 0) { this.hgt[k]--; this.set(this.cols[k], 8 - this.hgt[k], CELL.AIR); } this.emit('flood'); this.bad(); this.checkDam(); }
    }
    if (this.mode === 'escape') {
      const before = Math.ceil(this.air * 20);
      this.air = this.rest ? Math.min(1, this.air + dt * 0.6) : this.air - dt * this.drain * 0.25;
      if (Math.ceil(this.air * 20) !== before) this.touch();
      if (this.air <= 0) { this.air = 0; this.lose('Your breath gave out in the flooded shaft.'); }
    }
  }
  checkDam() { if (this.hgt.reduce((s, h) => s + Math.max(0, this.need - h), 0) > this.stones) this.lose('The river washed the dam away.'); }

  solve(hint) {
    switch (this.mode) {
      case 'survey': { const s = this.sites[this.good1]; if (hint) { if (!this.seen[s] && this.probes) this.probe(s); this.mark = s; this.tool = 'site'; } else { const u = this.sites.find(q => !this.seen[q]); if (u !== undefined && this.probes) this.probe(u); else this.site(s); } return; }
      case 'dam': { const lo = Math.min(...this.hgt); this.drop(this.hgt.indexOf(lo)); return; }
      case 'escape': {
        const p = [...this.pockets].find(([, k]) => k === this.k);
        if (hint) { this.air = 1; return; }
        if (p && this.air < 0.95 && !this.rested?.has(p[0])) { if (!this.rest) return this.swim(p[0]); return; }
        if (p) (this.rested ||= new Set()).add(p[0]);
        return this.forward();
      }
    }
    if (hint) { this.budget += 4; const b = this.nextRoute(); this.mark = b?.path[0]; return; }
    const b = this.nextRoute(); if (b) this.ops.tap.call(this, b.path[0]);
  }
}
const clamp01 = v => Math.max(0, Math.min(1, v));
