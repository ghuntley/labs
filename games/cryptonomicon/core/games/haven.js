// Building the data haven: cables, relays, routes, racks and reserves.
import { Mission, pct } from '../mission.js';

// ---------------------------------------------------------------- undersea cable
export const SEA = { SHALLOW: 0, MID: 1, DEEP: 2, REEF: 3, LAND: 4 };
const SEACOST = [1, 2, 3, 99, 99];
const CABLES = {
  festoon: { title: 'The festoon cable', ends: [['Subic Bay', 1, 1], ['Corregidor', 12, 7]], help: 'Lay cable from Subic Bay to Corregidor. Deep water costs more and reefs cannot be crossed.' },
  splice: { title: 'The last splice', ends: [['Corregidor', 1, 6], ['Festoon buoy', 12, 2]], help: 'Close the gap to the festoon buoy before the cable on the drum runs out.' },
  sulu: { title: 'Island hopping', ends: [['Mindanao', 12, 7], ['Palawan', 2, 2], ['Kinakuta', 2, 7], ['Panay', 10, 1]], help: 'Join every island to one network with short hops. Branch off any cable you have already laid.' },
  reroute: { title: 'Around the cut', ends: [['Tokyo', 12, 1], ['Busan', 1, 3], ['Taipei', 5, 7]], help: 'The direct cable has been cut. Reconnect the network by another way.', cut: true },
};
class Cable extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'cable'; const L = this.L = CABLES[this.arg] || CABLES.festoon; this.title = L.title; this.help = L.help;
    this.W = 14; this.H = 9;
    for (let tries = 0; ; tries++) {
      this.g = new Uint8Array(this.W * this.H); const ph = this.r() * 6;
      for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
        const v = Math.sin(x * 0.6 + ph) + Math.cos(y * 0.8 + ph * 2) + Math.hypot(x - 7, y - 4) * -0.25 + 1.2;
        this.g[y * this.W + x] = v > 1.3 ? SEA.DEEP : v > 0.2 ? SEA.MID : SEA.SHALLOW;
      }
      for (let k = 0; k < 7 - Math.min(5, tries); k++) { let x = this.r.int(2, 11), y = this.r.int(1, 7); for (let j = 0; j < 4; j++) { this.g[y * this.W + x] = SEA.REEF; x = Math.min(13, Math.max(0, x + this.r.int(-1, 1))); y = Math.min(8, Math.max(0, y + this.r.int(-1, 1))); } }
      if (L.cut) for (let y = 0; y < 5; y++) this.g[y * this.W + 7] = SEA.REEF;
      this.ends = L.ends.map(([name, x, y]) => ({ name, i: y * this.W + x }));
      for (const e of this.ends) { this.g[e.i] = SEA.SHALLOW; for (const n of this.nb(e.i)) if (this.g[n] === SEA.REEF) this.g[n] = SEA.MID; }
      this.net = new Set([this.ends[0].i]); this.laid = [];
      let cost = 0, ok = true; const sim = new Set(this.net);
      for (let k = 1; k < this.ends.length; k++) { const b = this.best(sim); if (!b) { ok = false; break; } cost += b.cost; b.path.forEach(i => sim.add(i)); }
      if (ok) { this.budget = this.total = Math.ceil(cost * (this.easy ? 1.5 : 1.25)) + 2; break; }
    }
  }
  nb(i) { const x = i % this.W, y = (i / this.W) | 0, o = []; if (x > 0) o.push(i - 1); if (x < this.W - 1) o.push(i + 1); if (y > 0) o.push(i - this.W); if (y < this.H - 1) o.push(i + this.W); return o; }
  best(net = this.net) {
    const goal = new Set(this.ends.map(e => e.i).filter(i => !net.has(i))); if (!goal.size) return { path: [], cost: 0 };
    const D = new Map(), P = new Map(), q = [...net]; q.forEach(i => D.set(i, 0)); const done = new Set();
    while (q.length) {
      q.sort((a, b) => D.get(a) - D.get(b)); const u = q.shift(); if (done.has(u)) continue; done.add(u);
      if (goal.has(u)) { const p = []; for (let k = u; !net.has(k); k = P.get(k)) p.unshift(k); return { path: p, cost: D.get(u) }; }
      for (const v of this.nb(u)) { const c = SEACOST[this.g[v]]; if (c > 9) continue; const w = D.get(u) + c; if (w < (D.get(v) ?? 1e9)) { D.set(v, w); P.set(v, u); q.push(v); } }
    }
    return null;
  }
  get joined() { return this.ends.filter(e => this.net.has(e.i)).length; }
  get progress() { return this.status === 'won' ? 1 : pct(this.joined - 1, this.ends.length - 1); }
  can(i) { return !this.net.has(i) && SEACOST[this.g[i]] < 9 && this.nb(i).some(n => this.net.has(n)); }
  ops = {
    tap(i) {
      if (this.laid.length && this.laid[this.laid.length - 1] === i && !this.ends.some(e => e.i === i)) return this.ops.undo.call(this);
      if (!this.can(i) || SEACOST[this.g[i]] > this.budget) return this.deny(), false;
      const before = this.joined; this.net.add(i); this.laid.push(i); this.budget -= SEACOST[this.g[i]]; this.idle = 0; this.emit('lay', { i });
      if (this.joined > before) this.good({ i });
      if (this.joined === this.ends.length) { this.bonus = this.budget * 10; this.win(); }
    },
    undo() { const i = this.laid.pop(); if (i === undefined) return this.deny(), false; this.net.delete(i); this.budget += SEACOST[this.g[i]]; this.emit('click'); },
    reset() { while (this.laid.length) this.ops.undo.call(this); },
  };
  solve(hint) {
    let b = this.best();
    if (b.cost > this.budget) { if (hint) this.budget = b.cost + 2; else { this.ops.reset.call(this); b = this.best(); } }
    if (hint) { this.mark = b.path.slice(0, 4); return; }
    this.ops.tap.call(this, b.path[0]);
  }
}

// ---------------------------------------------------------------- line-of-sight relay
class Relay extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'relay'; this.title = 'Lines of sight';
    this.help = 'Raise masts on the hills so each one can see the next, from Corregidor to Manila. A link reaches only so far.';
    this.n = 12; this.range = 4; this.mast = 1.2;
    for (;;) {
      this.h = Array.from({ length: this.n }, (_, i) => (i === 0 ? 3 : i === this.n - 1 ? 2.5 : +(this.r() * 5).toFixed(1)));
      const sol = this.plan(); if (sol && sol.length >= 3 && sol.length <= 4) { this.sol = sol; break; }
    }
    this.max = this.sol.length + (this.easy ? 2 : 1); this.on = new Set();
  }
  sees(a, b) {
    if (a > b) [a, b] = [b, a]; if (b - a > this.range) return false;
    const ya = this.h[a] + this.mast, yb = this.h[b] + this.mast;
    for (let i = a + 1; i < b; i++) if (this.h[i] > ya + (yb - ya) * (i - a) / (b - a)) return false;
    return true;
  }
  plan() {
    const P = new Map([[0, -1]]), q = [0];
    while (q.length) { const u = q.shift(); if (u === this.n - 1) { const p = []; for (let k = P.get(u); k > 0; k = P.get(k)) p.unshift(k); return p; } for (let v = u + 1; v < this.n; v++) if (!P.has(v) && this.sees(u, v)) { P.set(v, u); q.push(v); } }
    return null;
  }
  get chain() { const c = [0]; for (const i of [...this.on].sort((a, b) => a - b).concat(this.n - 1)) { if (this.sees(c[c.length - 1], i)) c.push(i); else if (i !== this.n - 1) break; } return c; }
  get progress() { const c = this.chain; return pct(c[c.length - 1], this.n - 1); }
  ops = {
    toggle(i) {
      if (i <= 0 || i >= this.n - 1) return this.deny(), false;
      if (this.on.has(i)) this.on.delete(i); else if (this.on.size >= this.max) return this.deny(), false; else this.on.add(i);
      this.emit('click'); this.idle = 0;
      if (this.progress === 1) { this.bonus = (this.max - this.on.size) * 80; this.good(); this.win(); }
    },
  };
  solve(hint) {
    for (const i of [...this.on]) if (!this.sol.includes(i)) this.on.delete(i);
    const i = this.sol.find(i => !this.on.has(i)); if (i !== undefined) this.ops.toggle.call(this, i);
  }
}

// ---------------------------------------------------------------- routing
const ROUTES = {
  route: { title: 'Routing around the flood', help: 'Pick a path hop by hop from sender to client. Flooded nodes drop traffic, and the delay must stay under the limit.', a: 'Hong Kong', b: 'Cebu', bad: 'Flooded', names: ['Taipei', 'Manila', 'Subic', 'Iloilo', 'Davao', 'Seoul', 'Guam', 'Singapore'] },
  choke: { title: 'Avoiding choke points', help: 'Carry traffic between continents without passing a watched choke point, and keep the delay under the limit.', a: 'Zurich', b: 'Tokyo', bad: 'Watched', names: ['London', 'Kinakuta', 'Cairo', 'Mumbai', 'Perth', 'Frankfurt', 'Dubai', 'Guam'] },
  tombstone: { title: 'The way to Tombstone', help: 'Reach Tombstone from Kinakuta. Avoid monitored exchanges and stay under the delay limit.', a: 'Kinakuta', b: 'Tombstone', bad: 'Monitored', names: ['Osaka', 'Seattle', 'Honolulu', 'Sydney', 'Fremont', 'Taipei', 'Denver', 'Auckland'] },
  chain: { title: 'Anonymizing chain', help: 'Pass through at least four relays so no single hop knows both ends. Avoid logged nodes and stay under the delay limit.', a: 'Car roof', b: 'Tombstone', bad: 'Logged', min: 4, names: ['Relay 7', 'Relay 12', 'Relay 3', 'Relay 21', 'Relay 9', 'Relay 30', 'Relay 5', 'Relay 16'] },
};
class Route extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'route'; const L = this.L = ROUTES[this.arg] || ROUTES.route; this.title = L.title; this.help = L.help;
    this.rounds = this.easy ? 1 : 2; this.round = 0; this.deal();
  }
  deal() {
    const r = this.r, L = this.L, names = r.shuffle([...L.names]);
    for (;;) {
      const N = this.nodes = [{ name: L.a, x: 0.07, y: 0.5 }];
      const cols = [[0.28, 3], [0.5, 3], [0.72, 2]]; let k = 0;
      cols.forEach(([x, n], c) => { for (let i = 0; i < n; i++) N.push({ name: names[k++], x: x + r.range(-0.03, 0.03), y: (i + 0.5) / n * 0.8 + 0.1 + r.range(-0.04, 0.04), c: c + 1 }); });
      N.push({ name: L.b, x: 0.93, y: 0.5, c: 4 }); N[0].c = 0;
      this.edges = [];
      for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
        const dc = N[j].c - N[i].c;
        if ((dc === 1 && (r() < 0.75 || N[i].c === 0 || N[j].c === 4)) || (dc === 0 && Math.abs(N[i].y - N[j].y) < 0.45 && r() < 0.7)) this.edges.push({ a: i, b: j, w: r.int(1, 9) * 10 });
      }
      const mids = r.shuffle([1, 2, 3, 4, 5, 6, 7, 8]); mids.slice(0, 2).forEach(i => N[i].bad = true);
      const all = this.paths(); if (all.length < 4) continue;
      all.sort((a, b) => a.w - b.w);
      this.sol = all[0]; this.limit = all[Math.min(all.length - 1, this.easy ? 3 : 1)].w;
      if (this.limit < all[all.length - 1].w) break;
    }
    this.path = [0];
  }
  edge(a, b) { return this.edges.find(e => (e.a === a && e.b === b) || (e.a === b && e.b === a)); }
  paths() {
    const out = [], end = this.nodes.length - 1, min = this.L.min || 0;
    const go = (p, w) => { const u = p[p.length - 1]; if (u === end) { if (p.length - 2 >= min) out.push({ p: [...p], w }); return; } if (p.length > 7) return; for (const e of this.edges) { const v = e.a === u ? e.b : e.b === u ? e.a : -1; if (v < 0 || p.includes(v) || this.nodes[v].bad) continue; p.push(v); go(p, w + e.w); p.pop(); } };
    go([0], 0); return out;
  }
  get delay() { let w = 0; for (let i = 1; i < this.path.length; i++) w += this.edge(this.path[i - 1], this.path[i]).w; return w; }
  get progress() { return pct(this.round, this.rounds); }
  ops = {
    tap(i) {
      const at = this.path.indexOf(i);
      if (at >= 0) { this.path.length = at + 1; this.emit('click'); return; }
      const u = this.path[this.path.length - 1]; if (!this.edge(u, i)) return this.deny(), false;
      if (this.nodes[i].bad) { this.bad({ i }); this.msg = `${this.nodes[i].name} is ${this.L.bad.toLowerCase()}.`; return; }
      this.path.push(i); this.msg = ''; this.emit('lay'); this.idle = 0;
      if (i === this.nodes.length - 1) {
        if (this.delay > this.limit) { this.msg = `Too slow: ${this.delay} ms.`; this.bad(); this.path.pop(); }
        else if (this.path.length - 2 < (this.L.min || 0)) { this.msg = 'Too few relays to stay anonymous.'; this.bad(); this.path.pop(); }
        else { this.good(); this.bonus += Math.round((this.limit - this.delay) / 2); this.next(); }
      }
    },
    reset() { this.path = [0]; this.msg = ''; },
  };
  next() { if (++this.round >= this.rounds) this.win(); else this.deal(); }
  solve(hint) {
    let k = 0; while (k < this.path.length && this.path[k] === this.sol.p[k]) k++;
    this.path = this.sol.p.slice(0, k); const n = this.sol.p[k];
    if (n === this.nodes.length - 1 && hint) { this.mark = n; return; }
    this.ops.tap.call(this, n);
  }
}

// ---------------------------------------------------------------- rack layout
export const PARTS = {
  rack: { name: 'Server rack', cost: 2, icon: '▤' }, power: { name: 'Power feed', cost: 3, icon: 'ϟ' }, cool: { name: 'Cooling', cost: 2, icon: '❄' },
  wall: { name: 'Firewall', cost: 2, icon: '⛨' }, vault: { name: 'Vault', cost: 3, icon: '▣' },
};
const BUILDS = {
  crypt1: { title: 'Fitting out the Crypt', parts: ['rack', 'power', 'cool'], need: 5, unit: 'rack' },
  defend: { title: 'Hardening the Crypt', parts: ['rack', 'power', 'cool', 'wall'], need: 5, unit: 'rack' },
  bank: { title: 'The banking floor', parts: ['vault', 'power', 'cool', 'wall'], need: 5, unit: 'vault' },
};
class Build extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'build'; const L = this.L = BUILDS[this.arg] || BUILDS.crypt1; this.title = L.title;
    this.unit = L.unit; const guard = L.parts.includes('wall');
    this.help = `Get ${L.need} ${L.unit}s running. Each needs power within two cells and cooling in a neighbouring cell${guard ? ', and a firewall within three' : ''}.`;
    this.W = 7; this.H = 5; this.rock = new Set(); this.cells = new Map(); this.tool = L.unit;
    // a reference layout proves the budget is enough
    const flip = this.r() < 0.5, X = x => (flip ? 6 - x : x), at = (x, y) => y * 7 + X(x);
    this.sol = [['power', at(2, 2)], ['cool', at(2, 1)], ['cool', at(2, 3)], [L.unit, at(1, 1)], [L.unit, at(3, 1)], [L.unit, at(1, 3)], [L.unit, at(3, 3)], [L.unit, at(2, 0)]];
    if (guard) this.sol.push(['wall', at(1, 2)], ['wall', at(3, 2)]);
    for (const [x, y] of [[5, 1], [6, 3], [5, 4], [0, 4]]) this.rock.add(at(x, y));
    this.budget = this.total = this.sol.reduce((s, [p]) => s + PARTS[p].cost, 0) + (this.easy ? 8 : 4);
  }
  dist(a, b) { return Math.abs(a % 7 - b % 7) + Math.abs(((a / 7) | 0) - ((b / 7) | 0)); }
  near(i, p, d) { for (const [j, q] of this.cells) if (q === p && this.dist(i, j) <= d) return true; return false; }
  lacks(i) { const m = []; if (!this.near(i, 'power', 2)) m.push('power'); if (!this.near(i, 'cool', 1)) m.push('cooling'); if (this.L.parts.includes('wall') && !this.near(i, 'wall', 3)) m.push('firewall'); return m; }
  get live() { let n = 0; for (const [i, p] of this.cells) if (p === this.unit && !this.lacks(i).length) n++; return n; }
  get progress() { return pct(this.live, this.L.need); }
  ops = {
    tool(t) { this.tool = t; this.emit('click'); },
    tap(i) {
      if (this.rock.has(i) || i < 0 || i >= 35) return this.deny(), false;
      const had = this.cells.get(i), before = this.live;
      if (had) { this.cells.delete(i); this.budget += PARTS[had].cost; this.emit('click'); return; }
      const c = PARTS[this.tool].cost; if (c > this.budget) return this.deny(), false;
      this.cells.set(i, this.tool); this.budget -= c; this.idle = 0; this.emit('lay', { i });
      if (this.live > before) this.good({ i });
      if (this.live >= this.L.need) { this.bonus = this.budget * 20; this.win(); }
    },
  };
  solve(hint) {
    const ref = new Map(this.sol.map(([p, i]) => [i, p]));
    for (const [i, p] of [...this.cells]) if (ref.get(i) !== p) this.ops.tap.call(this, i);
    const n = this.sol.find(([, i]) => !this.cells.has(i)); if (!n) return;
    const keep = this.tool; this.tool = n[0]; this.ops.tap.call(this, n[1]); if (hint) this.tool = keep;
  }
}

// ---------------------------------------------------------------- gold-backed currency
class Ledger extends Mission {
  constructor(d, o) {
    super(d, o); this.ui = 'ledger'; const res = this.arg === 'reserve';
    this.title = res ? 'A currency backed by Golgotha' : 'From bullion to cash';
    this.help = 'Each week, choose how much new currency to issue. Issue enough to meet demand, but keep every unit backed by gold in the vault.';
    this.weeks = this.easy ? 4 : 6; this.week = 0; this.gold = res ? 100 : 40; this.issued = res ? 60 : 20; this.trust = 70; this.served = 0; this.log = []; this.deal();
  }
  deal() {
    const r = this.r; this.inflow = r.int(1, 4) * 10; this.demand = r.int(1, 5) * 10;
    this.event = r.pick(['Depositors arrive from Jakarta.', 'A quiet week in the markets.', 'Nervous money leaves the region.', 'Auditors inspect the vault.', 'Traders queue for Crypt cash.']);
    this.gold += this.inflow;
  }
  get backing() { return this.issued ? this.gold / this.issued : 2; }
  get progress() { return pct(this.week, this.weeks); }
  get choices() { return [0, 10, 20, 30, 40, 50]; }
  ops = {
    issue(n) {
      if (!this.choices.includes(n)) return false;
      this.issued += n; const fill = Math.min(1, n / this.demand); this.served += Math.min(n, this.demand);
      let dt = Math.round((fill - 0.5) * 20); if (n > this.demand) dt -= (n - this.demand) / 2;
      if (this.backing < 1) dt -= Math.round((1 - this.backing) * 150) + 10; else if (this.backing >= 1.1) dt += 4;
      this.trust = Math.max(0, Math.min(100, this.trust + dt)); this.log.push({ n, dt }); this.idle = 0;
      if (dt >= 0) this.good(); else this.bad();
      if (this.trust <= 20) return this.lose('Depositors lost faith and made a run on the Crypt.');
      if (++this.week >= this.weeks) { this.bonus = this.trust * 3; return this.win(); }
      this.deal();
    },
  };
  solve() { const room = Math.floor((this.gold - this.issued) / 10) * 10; this.ops.issue.call(this, Math.max(0, Math.min(this.demand, room))); }
}

export const HAVEN = { cable: Cable, link: Relay, route: Route, build: (d, o) => new (d.arg === 'cash' || d.arg === 'reserve' ? Ledger : Build)(d, o) };
