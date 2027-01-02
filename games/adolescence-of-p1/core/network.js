// The continental map: grow a network city by city without drawing too much attention.
import { T } from './tuning.js';
import { Challenge, IDLE, toward } from './challenge.js';
import { CITIES, LINKS } from './net.js';

const EXTRA = { Waterloo: [-80.5, 43.5], Buffalo: [-78.9, 42.9], 'White Plains': [-73.8, 41.0], Alexandria: [-77.1, 38.8], 'Pi Delta': [-78.6, 39.3], Waterton: [-88.7, 43.2], 'Point Loma': [-117.2, 32.7], Philadelphia: [-75.2, 40.0], Omaha: [-96.0, 41.3], Memphis: [-90.0, 35.1], Charlotte: [-80.8, 35.2], Baltimore: [-76.6, 39.3], Albany: [-73.8, 42.7], Winnipeg: [-97.1, 49.9], Portland: [-122.7, 45.5], 'New Orleans': [-90.1, 30.0], Indianapolis: [-86.2, 39.8], Columbus: [-83.0, 40.0] };
const GEO = { ...Object.fromEntries(CITIES.map(([n, a, b]) => [n, [a, b]])), ...EXTRA };
export const proj = (lon, lat) => ({ x: (lon + 96) * 0.78, y: lat - 38 });

// goal: number held. say: other words for the same moves. targets: must be held. order: targets in sequence. dark: a blackout sweeps in from the west.
export const NET_LEVELS = {
  banks: { local: true, start: 'Union Bank', goal: 7, heat: 0.6, purge: 0 },
  spread: { start: 'Chicago', goal: 12, targets: ['San Diego'], heat: 1, purge: 1.3 },
  candy: { start: 'New York', goal: 12, heat: 1.1, purge: 1.1, box: [-100, -68] },
  trail: { start: 'Waterloo', order: ['Toronto', 'Buffalo', 'Chicago', 'Los Angeles'], heat: 0.7, purge: 0, pace: 0.7 },
  traps: { start: 'Waterton', targets: ['Washington', 'Omaha', 'Dallas', 'New York', 'Denver'], heat: 1.1, purge: 1 },
  seed: { start: 'Pi Delta', targets: ['Boston', 'Atlanta', 'Chicago', 'Houston', 'Seattle', 'Los Angeles'], heat: 1, purge: 0.9 },
  centers: { start: 'Washington', targets: ['Toronto', 'Atlanta', 'Chicago', 'Dallas', 'Ogden', 'San Francisco'], heat: 0.8, purge: 1.1,
    say: { heat: 'Exposure', lost: 'Too many inquiries at once. P-1 would have noticed.', purge: 'Leak reported', defend: 'Leak plugged', gone: 'Center dropped' } },
  blackout: { start: 'Seattle', targets: ['Pi Delta'], heat: 0.3, purge: 0, dark: 0.6, pace: 0.8 },
};

function build(L) {
  let names, pos, links;
  if (L.local) {
    names = ['Union Bank', 'LaSalle Trust', 'Loop Savings', 'Mercantile', 'Lakeshore', 'Prairie Mutual', 'Stockyards', 'Clearing House'];
    pos = [[0, 0], [-7, 3], [6, 4], [-5, -5], [8, -3], [0, 7], [-12, -1], [13, 2]].map(([x, y]) => ({ x, y }));
    links = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [2, 5], [1, 6], [3, 6], [2, 7], [4, 7], [3, 4]];
    return { names, pos, links };
  }
  names = CITIES.map(c => c[0]); links = LINKS.map(l => [...l]);
  const add = (n, ...to) => { if (names.includes(n)) return; const i = names.push(n) - 1; for (const t of to) links.push([i, names.indexOf(t)]); };
  add('Waterloo', 'Toronto', 'Detroit'); add('Buffalo', 'Toronto', 'Cleveland', 'New York'); add('Waterton', 'Chicago', 'Minneapolis'); add('Omaha', 'Kansas City', 'Denver', 'Minneapolis'); add('Pi Delta', 'Washington', 'Pittsburgh');
  if (L.box) {
    add('Philadelphia', 'New York', 'Washington', 'Pittsburgh'); add('Charlotte', 'Washington', 'Atlanta'); add('Memphis', 'Nashville', 'St. Louis', 'Dallas'); add('Columbus', 'Cleveland', 'Pittsburgh', 'Detroit'); add('Indianapolis', 'Chicago', 'Columbus', 'St. Louis'); add('Albany', 'New York', 'Boston', 'Buffalo'); add('New Orleans', 'Houston', 'Atlanta', 'Memphis');
    const keep = names.map((n, i) => i).filter(i => GEO[names[i]][0] > L.box[0] && GEO[names[i]][0] < L.box[1]);
    links = links.filter(([a, b]) => keep.includes(a) && keep.includes(b)).map(([a, b]) => [keep.indexOf(a), keep.indexOf(b)]); names = keep.map(i => names[i]);
  }
  return { names, pos: spread(names.map(n => proj(...GEO[n])), 2.6), links };
}
// Ease crowded cities apart.
export function spread(pos, min) {
  for (let it = 0; it < 30; it++) for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
    const a = pos[i], b = pos[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
    if (d < min) { const k = (min - d) / d / 2; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
  }
  return pos;
}
export const boxOf = pos => { const xs = pos.map(p => p.x), ys = pos.map(p => p.y); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };

export class Network extends Challenge {
  constructor(level, o = {}) {
    super('net', level, o);
    const L = this.L = NET_LEVELS[level], { names, pos, links } = build(L);
    this.nodes = names.map((name, i) => ({ i, name, ...pos[i], own: false, k: 0, from: -1, purge: 0, near: [], target: false }));
    this.links = links; for (const [a, b] of links) { this.nodes[a].near.push(b); this.nodes[b].near.push(a); }
    const id = n => names.indexOf(n);
    this.home = id(L.start); this.nodes[this.home].own = true; this.nodes[this.home].k = 1;
    this.order = (L.order || []).map(id); this.step_ = 0;
    for (const t of L.targets || []) this.nodes[id(t)].target = true;
    if (this.order.length) this.nodes[this.order[0]].target = true;
    this.goalN = L.goal || 0; this.heat = 0; this.work = -1; this.queue = []; this.cur = this.home; this.purgeT = T.netPurgeEverySec * (L.purge || 1) + 4; this.lost = 0;
    this.box = boxOf(pos);
    this.dark = L.dark ? this.box[0] - 6 : null;
    this.cur = this.options()[0]?.i ?? this.home;
  }
  get held() { return this.nodes.filter(n => n.own).length; }
  can(n) { return n && !n.own && !n.dead && n.near.some(j => this.nodes[j].own); }
  options() { return this.nodes.filter(n => this.can(n) || n.purge > 0); }
  get progress() {
    if (this.order.length) return this.step_ / this.order.length;
    if (this.goalN) return Math.min(1, (this.held - 1) / (this.goalN - 1));
    const T_ = this.L.targets.length; return this.nodes.filter(n => n.target && n.own).length / T_;
  }
  choose(i) {
    const n = this.nodes[i]; if (!n) return;
    this.cur = i;
    if (n.purge > 0) { n.purge = 0; n.guard = 0; this.add(100); this.emit('defend', { i }); return; }
    if (!this.can(n)) { if (!n.own) this.emit('refuse', { i }); return; }
    if (this.work === i) return;
    if (this.work < 0) this.begin(i);
    else if (!this.queue.includes(i)) { if (this.queue.length >= 3) this.queue.shift(); this.queue.push(i); this.emit('queue', { i }); }
  }
  begin(i) { const n = this.nodes[i]; this.work = i; n.from = n.near.find(j => this.nodes[j].own); this.emit('reach', { i, from: n.from }); }
  tick(dt, inp) {
    const L = this.L;
    if (inp.pick >= 0) this.choose(inp.pick);
    if (inp.nav) { const c = toward(this.options().filter(n => n.i !== this.cur), this.nodes[this.cur], inp.nav[0], inp.nav[1]); if (c) { this.cur = c.i; this.emit('nav'); } }
    if (inp.aP) this.choose(this.cur);
    this.heat = Math.max(0, this.heat - T.netCool * dt);
    if (this.work < 0) while (this.queue.length) { const i = this.queue.shift(); if (this.can(this.nodes[i])) { this.begin(i); break; } }
    if (this.work >= 0) {
      const n = this.nodes[this.work];
      if (!this.can(n)) this.work = -1;
      else {
        if (!this.nodes[n.from].own) n.from = n.near.find(j => this.nodes[j].own);
        n.k += dt / T.netClaimSec * Math.min(1.5, this.easy) * (L.pace || 1);
        if (n.k >= 1) {
          n.k = 1; n.own = true; this.work = -1; this.heat += T.netHeat * L.heat * this.hard * (n.target ? 0.5 : 1);
          this.add(n.target ? 300 : 100); this.emit('take', { i: n.i, target: n.target, name: n.name });
          if (this.order.length) this.advance();
          if (this.cur === n.i) { const nx = this.options().sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0]; if (nx) this.cur = nx.i; }
        }
      }
    }
    if (this.heat >= 100) return this.lose(L.say?.lost || 'Too much attention. The operators traced you.');
    if (L.purge) {
      this.purgeT -= dt * this.hard;
      if (this.purgeT <= 0) {
        this.purgeT = T.netPurgeEverySec * L.purge * (this.heat > 60 ? 0.7 : 1);
        const open = this.nodes.filter(n => n.own && n.i !== this.home && !n.purge);
        if (open.length > 1) { const n = this.r.pick(open); n.purge = T.netPurgeWarnSec * Math.min(1.5, this.easy); n.purgeMax = n.purge; this.emit('purge', { i: n.i }); }
      }
      for (const n of this.nodes) if (n.purge > 0) { n.purge -= dt; if (n.purge <= 0) { n.purge = 0; n.own = false; n.k = 0; this.lost++; this.emit('lost', { i: n.i }); } }
    }
    if (this.dark !== null) {
      this.dark += dt * L.dark * Math.min(1, this.hard) * (this.t < 3 ? 0.2 : 1);
      for (const n of this.nodes) if (!n.dead && n.x < this.dark) { n.dead = true; if (n.own) this.emit('lost', { i: n.i }); n.own = false; n.k = 0; }
      if (!this.held) return this.lose('The switching centers went dark before you got home.');
    }
    if (this.progress >= 1 && this.nodes.every(n => !n.target || n.own)) { this.add(Math.max(0, Math.round(800 - this.t * 8 - this.heat * 3))); this.win(); }
  }
  advance() {
    while (this.step_ < this.order.length && this.nodes[this.order[this.step_]].own) {
      this.nodes[this.order[this.step_]].target = false; this.nodes[this.order[this.step_]].found = true; this.step_++;
      if (this.step_ < this.order.length) this.nodes[this.order[this.step_]].target = true;
    }
  }
  // Hops from every node to the nearest open target.
  dist() {
    const d = this.nodes.map(() => 99), q = [];
    for (const n of this.nodes) if (n.target && !n.own) { d[n.i] = 0; q.push(n.i); }
    for (let k = 0; k < q.length; k++) for (const j of this.nodes[q[k]].near) if (d[j] === 99 && !this.nodes[j].dead) { d[j] = d[q[k]] + 1; q.push(j); }
    return d;
  }
  bot() {
    if (this.t < (this.botT || 0)) return IDLE; this.botT = this.t + 0.5;
    const p = this.nodes.find(n => n.purge > 0 && n.purge < n.purgeMax - 1); if (p) return { ...IDLE, pick: p.i };
    if (this.work >= 0 || this.heat > 75) return IDLE;
    const d = this.dist(), o = this.options().filter(n => this.can(n)).sort((a, b) => d[a.i] - d[b.i] || a.i - b.i);
    return o.length ? { ...IDLE, pick: o[0].i } : IDLE;
  }
  hud() {
    const L = this.L, bars = [{ label: L.say?.heat || 'Suspicion', v: this.heat, max: 100, kind: 'heat' }];
    let count;
    if (this.order.length) count = this.step_ < this.order.length ? `Next: ${this.nodes[this.order[this.step_]].name} (${this.step_}/${this.order.length})` : 'Found him';
    else { const left = this.nodes.filter(n => n.target && !n.own); count = [this.goalN ? `${this.held}/${this.goalN} held` : `${L.targets.length - left.length}/${L.targets.length} reached`, left.length ? `Reach ${left.length > 2 ? left[0].name + ' +' + (left.length - 1) : left.map(n => n.name).join(', ')}` : ''].filter(Boolean).join(' · '); }
    return { bars, count };
  }
}
