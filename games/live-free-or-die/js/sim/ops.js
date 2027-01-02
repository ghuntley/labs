// Operations on a road map. Units travel between nodes while watchers sweep the ground.
//   run:     get every unit to the exit unseen (or ahead of the bombardment)
//   gather:  collect from sources and deliver to depots
//   raid:    slip into guarded sites, do the work, slip out
//   relief:  send teams to wherever need is growing fastest
import { Mission, meter, clock, num } from './base.js';
import { T } from '../tuning.js';
import { clamp } from '../util.js';

const PLACES = ['Birch Hollow', 'Cedar Swamp', 'Moose Brook', 'Granite Ledge', 'Old Mill', 'Fox Ridge', 'Hemlock Notch', 'Stone Wall', 'Beaver Pond', 'Lost Cabin', 'Pine Clearing', 'Red Barn', 'Cold Spring', 'Deer Run', 'Maple Bench', 'Quarry Road', 'Owl Hill', 'Logging Camp', 'Frozen Falls', 'Church Corner', 'Tamarack Bog', 'High Pasture', 'Split Rock', 'North Woods'];

export class Ops extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.mode = def.mode; this.nodes = []; this.stats = {};
    if (def.nodes) def.nodes.forEach(([name, x, z, kind, v], i) => this.nodes.push({ i, name, x, z, kind: kind || 'way', v: v || 0, links: [] }));
    else this.generate(def.cols || 6, def.rows || 4);
    if (def.links) for (const [a, b] of def.links) this.link(a, b); else if (def.nodes) this.autoLink(def.reach || 400);
    this.units = []; this.eyes = []; this.strikes = []; this.done = 0; this.lost = 0; this.alarm = 0; this.strikeT = 3;
    this.setup();
    this.sel = 0; this.abil = { ...(def.abil || {}) };
  }
  link(a, b, main = false) { const A = this.nodes[a], B = this.nodes[b]; if (a === b || A.links.some(l => l.i === b)) return; const d = Math.hypot(A.x - B.x, A.z - B.z); A.links.push({ i: b, d, main }); B.links.push({ i: a, d, main }); }
  autoLink(reach) {
    for (const a of this.nodes) { const near = this.nodes.filter(b => b !== a).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z)); near.forEach((b, k) => { if (k < 2 || Math.hypot(b.x - a.x, b.z - a.z) < reach) this.link(a.i, b.i); }); }
  }
  generate(C, R) {
    const names = [...(this.def.names || [])];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const i = this.nodes.length;
      this.nodes.push({ i, c, r, name: names.shift() || PLACES[(i * 7 + this.id.length) % PLACES.length], x: (c - (C - 1) / 2) * (900 / (C - 1)) + this.r.range(-40, 40), z: (r - (R - 1) / 2) * (520 / (R - 1)) + this.r.range(-35, 35), kind: 'way', v: 0, links: [] });
    }
    const mainRow = Math.floor(R / 2);
    for (const n of this.nodes) {
      if (n.c < C - 1) this.link(n.i, n.i + 1, n.r === mainRow);
      if (n.r < R - 1 && (this.r() < 0.75 || n.c === 0 || n.c === C - 1)) this.link(n.i, n.i + C);
      if (n.c < C - 1 && n.r < R - 1 && this.r() < 0.2) this.link(n.i, n.i + C + 1);
    }
    this.C = C; this.R = R;
  }
  at(c, r) { return this.nodes[r * this.C + c]; }
  unit(n, extra = {}) { const u = { i: this.units.length, at: n.i, x: n.x, z: n.z, path: [], to: null, seen: 0, load: 0, work: 0, hide: false, out: false, ...extra }; this.units.push(u); return u; }
  setup() {
    const d = this.def, N = this.nodes;
    if (this.mode === 'run') {
      const starts = [this.at(0, 0), this.at(0, this.R - 1), this.at(0, 1)];
      for (let i = 0; i < (d.units || 1); i++) { starts[i].kind = 'start'; this.unit(starts[i]); }
      const chain = d.chain || 1; this.exits = [];
      for (let k = 0; k < chain; k++) { const c = Math.round((k + 1) / chain * (this.C - 1)), n = this.at(c, k === chain - 1 ? this.r.int(0, this.R - 1) : (k % 2 ? 0 : this.R - 1)); n.kind = k === 0 ? 'exit' : 'later'; this.exits.push(n); }
      this.goalN = this.units.length * chain; this.leg = 0;
    } else if (this.mode === 'gather' || this.mode === 'raid') {
      if (!d.nodes) {
        const home = this.at(Math.floor(this.C / 2) - (this.mode === 'raid' ? 2 : 0), this.mode === 'raid' ? this.R - 1 : Math.floor(this.R / 2)); home.kind = 'depot'; if (d.home) home.name = d.home;
        const pool = N.filter(n => n !== home).sort(() => this.r() - 0.5);
        for (const n of pool.slice(0, d.sites || 6)) { n.kind = 'site'; n.v = d.stock || 2; }
      }
      const homes = N.filter(n => n.kind === 'depot');
      for (let i = 0; i < (d.units || 2); i++) this.unit(homes[i % homes.length]);
      this.goalN = d.need || N.reduce((s, n) => s + (n.kind === 'site' ? n.v : 0), 0);
    } else if (this.mode === 'relief') {
      const homes = N.filter(n => n.kind === 'depot');
      for (let i = 0; i < (d.units || 3); i++) this.unit(homes[i % homes.length]);
      for (const n of N) if (n.kind === 'site') { n.max = n.v; n.saved = 0; n.grow = this.r.range(0.7, 1.3); n.sev = this.r.range(0.1, 0.4); }
      this.goalN = d.need; this.toll = 0;
    }
    for (let i = 0; i < (d.eyes || 0); i++) {
      const pool = N.filter(n => n.kind === 'way' || (this.mode === 'raid' && n.kind === 'site'));
      const n = pool[Math.floor((i + 0.5) / d.eyes * pool.length)];
      this.eyes.push({ i, at: n.i, x: n.x, z: n.z, to: null, r: d.eyeR || 85, wait: this.r.range(0, 2), sp: (d.eyeSp || 45) });
    }
    this.stats[d.statName || 'Delivered'] = 0;
  }
  // Shortest path, optionally avoiding watched ground.
  route(a, b, careful = false) {
    const D = new Map([[a, 0]]), P = new Map(), open = new Set([a]);
    while (open.size) {
      let u = -1, best = Infinity; for (const k of open) if (D.get(k) < best) { best = D.get(k); u = k; }
      open.delete(u); if (u === b) break;
      for (const l of this.nodes[u].links) {
        let c = l.d * (l.main ? 0.7 : 1);
        if (careful) { const n = this.nodes[l.i]; c += this.danger(n.x, n.z) * 900 + (l.main && this.eyes.length ? 150 : 0); }
        if (best + c < (D.get(l.i) ?? Infinity)) { D.set(l.i, best + c); P.set(l.i, u); open.add(l.i); }
      }
    }
    if (!D.has(b)) return null; const path = []; for (let k = b; k !== a; k = P.get(k)) path.unshift(k); return path;
  }
  danger(x, z) { let v = 0; for (const e of this.eyes) v = Math.max(v, clamp(1.6 - Math.hypot(e.x - x, e.z - z) / e.r, 0, 1)); for (const s of this.strikes) v = Math.max(v, clamp(1.5 - Math.hypot(s.x - x, s.z - z) / s.r, 0, 1)); return v; }
  get u() { return this.units[this.sel]; }
  send(u, i, careful) {
    const from = u.to ?? u.at, path = this.route(from, i, careful); if (!path) return false;
    if (u.to !== null && i === u.at) { [u.at, u.to] = [u.to, u.at]; u.path = []; }
    else u.path = path;
    u.hide = false; u.work = 0; u.dest = i; return true;
  }
  select(id) {
    if (typeof id === 'string' && id[0] === 'u') { this.sel = +id.slice(1); this.sfx('click'); return; }
    const n = this.nodes[id]; if (!n) return false;
    let u = this.u; if (!u || u.out) { u = this.units.find(q => !q.out); if (!u) return false; this.sel = u.i; }
    const here = this.units.find(q => !q.out && q.at === id && q.to === null);
    if (here && here !== u && (u.at === id || n.kind === 'depot' && !u.load)) { this.sel = here.i; this.sfx('click'); return; }
    this.send(u, id); this.sfx('order'); this.emit('order', { i: id });
    if (this.def.rotate) { const nx = this.units.find(q => !q.out && q !== u && q.to === null && !q.path.length && !q.work); if (nx) this.sel = nx.i; }
  }
  command(id, arg) {
    const u = this.u;
    if (id === 'unit') { this.sel = arg; this.sfx('click'); return; }
    if (id === 'hide') { if (!u || u.out) return false; u.hide = !u.hide; this.sfx('move'); return; }
    if (id === 'go') return this.select(arg);
    if (id === 'decoy') {
      if (!this.abil.decoy) return this.deny('No diversions left.'); this.abil.decoy--;
      const far = [...this.nodes].sort((a, b) => Math.hypot(b.x - u.x, b.z - u.z) - Math.hypot(a.x - u.x, a.z - u.z))[this.r.int(0, 3)];
      for (const e of this.eyes) { e.lure = this.route(e.to ?? e.at, far.i) || []; e.wait = 0; }
      this.say(this.def.decoyText || 'Diversion! The watchers turn away.', 'good'); this.sfx('ping'); this.emit('decoy', { i: far.i }); return;
    }
    if (id === 'rush') { if (!this.abil.rush) return this.deny('No spare crews.'); this.abil.rush--; this.rushT = 10; this.sfx('boost'); this.say('Every crew moves faster for ten seconds.', 'good'); return; }
    if (id === 'air') {
      if (!this.abil.air) return this.deny('No air drops left.');
      const n = this.nodes.filter(n => n.kind === 'site' && n.v > 0).sort((a, b) => b.sev - a.sev)[0]; if (!n) return false;
      this.abil.air--; this.treat(n, n.max * 0.5); n.sev *= 0.4; this.emit('drop', { i: n.i }); this.sfx('drop'); this.say(`Tug drop over ${n.name}.`, 'good'); return;
    }
    return false;
  }
  treat(n, amt) { amt = Math.min(n.v, amt); n.v -= amt; n.saved += amt; this.done += amt; }
  score1(k = 1) { this.done += k; this.good(40); this.sfx('chime', 0.8, this.done); }

  arrive(u) {
    const n = this.nodes[u.at];
    if (this.mode === 'run' && n.kind === 'exit') {
      this.score1(); this.emit('arrive', { i: n.i });
      if (this.leg < this.exits.length - 1) { n.kind = 'way'; this.leg++; this.exits[this.leg].kind = 'exit'; this.say(this.def.legText || 'Reached shelter. Move on to the next.', 'good'); }
      else { u.out = true; const nx = this.units.find(q => !q.out); if (nx) { this.sel = nx.i; this.say('One through. Bring in the rest.', 'good'); } }
      return;
    }
    if (u.path.length) return;
    if (this.mode === 'gather' || this.mode === 'raid') {
      if (n.kind === 'site' && n.v > 0 && u.load < (this.def.cap || 1)) u.work = 0.001;
      else if (n.kind === 'depot' && u.load) { this.score1(u.load); u.load = 0; this.emit('arrive', { i: n.i }); if (this.r() < 0.3) this.bark(this.def.bark || 'ops.good'); }
    }
    if (this.mode === 'relief' && n.kind === 'site' && n.v > 0) u.work = 0.001;
  }
  tick(dt) {
    const d = this.def; this.rushT = Math.max(0, (this.rushT || 0) - dt);
    const sp = (d.speed || T.opsSpeed) * (this.rushT > 0 ? 1.6 : 1) * (this.aidT > 0 ? 1.3 : 1);
    // watchers
    for (const e of this.eyes) {
      if (e.wait > 0) { e.wait -= dt; continue; }
      if (e.to === null) {
        if (e.lure?.length) e.to = e.lure.shift();
        else { const L = this.nodes[e.at].links.filter(l => this.nodes[l.i].kind !== 'depot' && this.nodes[l.i].kind !== 'start'); const opts = L.length ? L : this.nodes[e.at].links; const main = opts.filter(l => l.main); e.to = (main.length && this.r() < 0.5 ? this.r.pick(main) : this.r.pick(opts.filter(l => l.i !== e.prev).length ? opts.filter(l => l.i !== e.prev) : opts)).i; }
      }
      if (this.walk(e, e.sp * (e.lure?.length ? 1.8 : 1) * dt)) { e.prev = e.at; e.at = e.to; e.to = null; if (!e.lure?.length) e.wait = this.r.range(0.5, 2); }
    }
    // strikes
    if (d.strikes) {
      this.strikeT -= dt;
      if (this.strikeT <= 0) {
        this.strikeT = d.strikes * this.timeK * this.r.range(0.7, 1.3);
        const u = this.r.pick(this.units.filter(q => !q.out)); const aim = u && this.r() < 0.5 ? this.nodes[u.path[0] ?? u.to ?? u.at] : this.r.pick(this.nodes);
        if (aim.kind !== 'exit') { this.strikes.push({ x: aim.x, z: aim.z, r: 95, t: T.opsStrikeWarnS * Math.sqrt(this.assist) }); this.sfx('warn'); }
      }
      for (const s of this.strikes) {
        s.t -= dt; if (s.t > 0) continue;
        this.emit('strike', { x: s.x, z: s.z }); this.sfx('boom');
        for (const u of this.units) if (!u.out && Math.hypot(u.x - s.x, u.z - s.z) < s.r) { u.seen += 0.3 * this.hurt; this.say('Caught near an impact!', 'bad'); this.emit('hurt', { n: 20 }); }
      }
      this.strikes = this.strikes.filter(s => s.t > 0);
    }
    for (const u of this.units) {
      if (u.out) continue;
      if (!u.hide) {
        if (u.to === null && u.path.length) u.to = u.path.shift();
        if (u.to !== null) { const l = this.nodes[u.at].links.find(l => l.i === u.to); u.main = !!l?.main; if (this.walk(u, sp * (u.main ? 1.4 : 1) * dt)) { u.at = u.to; u.to = null; this.arrive(u); } }
      }
      // exposure
      let ex = 0; for (const e of this.eyes) { const dd = Math.hypot(e.x - u.x, e.z - u.z); if (dd < e.r) ex = Math.max(ex, 1 - dd / e.r * 0.6); }
      if (ex > 0 && !u.hide) { if (u.seen < 0.05) { this.sfx('warn', 0.6); if (this.r() < 0.4) this.bark('ops.seen'); } u.seen += ex * T.opsSeenPerS * (u.main ? 1.5 : 1) * this.hurt * dt; }
      else u.seen = Math.max(0, u.seen - T.opsCalmPerS * (u.hide ? 2 : d.strikes ? 0.08 : 1) * dt);
      u.exposed = ex > 0 && !u.hide;
      if (u.seen >= 1) {
        if (this.units.length === 1 || d.strict) { this.bark('ops.caught'); return this.lose(d.fail || 'You were spotted. Wait in cover until the watchers pass.'); }
        this.lost++; u.seen = 0; u.load = 0; u.path = []; u.to = null; u.work = 0; const h = this.nodes.find(n => n.kind === 'depot') || this.nodes.find(n => n.kind === 'start'); u.at = h.i; u.x = h.x; u.z = h.z;
        this.say('A crew was spotted and scattered home.', 'bad'); this.sfx('bad'); this.bark('ops.caught');
        if (this.lost >= (d.lives || 3)) return this.lose(d.fail || 'Too many crews were caught.');
      }
      // work
      if (u.work > 0 && !u.hide) {
        const n = this.nodes[u.at];
        if (this.mode === 'relief') { this.treat(n, (d.rate || 6) * this.boost * dt); n.sev = Math.max(0, n.sev - 0.08 * dt); u.work += dt; if (n.v <= 0.01) { n.v = 0; u.work = 0; this.good(50); this.sfx('chime'); this.say(`${n.name} is covered.`, 'good'); this.emit('arrive', { i: n.i }); } continue; }
        u.work += dt * this.boost / (d.workS || T.opsWorkS);
        if (u.work >= 1) {
          u.work = 0; if (n.v > 0) { n.v--; this.emit('work', { i: n.i }); this.sfx('pickup');
            if (this.mode === 'raid') this.score1(); else { u.load++; if (u.load < (d.cap || 1) && n.v > 0) u.work = 0.001; else if (d.auto !== false) { const h = this.nearest(u.at, 'depot'); if (h) this.send(u, h.i); } } }
        }
      }
    }
    if (this.mode === 'relief') for (const n of this.nodes) if (n.kind === 'site' && n.v > 0) { n.sev = Math.min(1, n.sev + T.opsReliefGrowPerS * n.grow * Math.sqrt(this.hurt) * dt); if (n.sev > 0.6) this.toll += n.v * T.opsReliefLossPerS * dt; }
    if (this.mode === 'relief' && this.toll > (d.toll || 60)) return this.lose('The outbreak outran the relief effort. Go where it is worst.');
    this.stats[d.statName || 'Delivered'] = Math.floor(this.done);
    this.setProgress(Math.min(0.999, this.done / this.goalN));
    if (this.done >= this.goalN - 1e-6) {
      const q = this.mode === 'relief' ? 1.1 - this.toll / (d.toll || 60) : 1.05 - this.lost * 0.25 - Math.max(...this.units.map(u => u.seen)) * 0.4 - (this.limit ? (1 - this.left / this.limit) * 0.3 : 0);
      if (this.lost) this.stats['Crews caught'] = this.lost;
      this.win(q);
    }
  }
  nearest(i, kind, f = () => true) { const a = this.nodes[i]; return this.nodes.filter(n => n.kind === kind && f(n)).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z))[0]; }
  walk(o, step) { const n = this.nodes[o.to], dx = n.x - o.x, dz = n.z - o.z, d = Math.hypot(dx, dz); if (d <= step) { o.x = n.x; o.z = n.z; return true; } o.x += dx / d * step; o.z += dz / d * step; o.hd = Math.atan2(-dx, -dz); return false; }
  onAid() { for (const u of this.units) u.seen = Math.max(0, u.seen - 0.4); }

  hud() {
    const d = this.def, u = this.u, A = [], un = d.unit || 'Crew';
    const m = [meter(d.statName || 'Delivered', this.done / this.goalN, `${num(Math.floor(this.done))}/${num(this.goalN)}`, 'gold')];
    if (this.eyes.length || d.strikes) m.push(meter(d.strikes ? 'Exposure' : 'Suspicion', u.seen, u.hide ? 'Hidden' : u.exposed ? 'Being watched!' : null, u.seen > 0.5 || u.exposed ? 'bad' : 'cool'));
    if (this.mode === 'relief') m.push(meter('Losses', this.toll / (d.toll || 60), null, 'bad'));
    if (this.eyes.length) A.push({ id: 'hide', label: u.hide ? 'Move on' : 'Take cover', sub: u.hide ? 'Resume the route' : 'Watchers pass you by', on: u.hide, tone: u.exposed ? 'main' : '' });
    if (d.abil?.decoy) A.push({ id: 'decoy', label: d.decoy || 'Diversion', sub: `${this.abil.decoy} left`, off: !this.abil.decoy });
    if (d.abil?.rush) A.push({ id: 'rush', label: d.rush || 'Hurry', sub: `${this.abil.rush} left`, off: !this.abil.rush });
    if (d.abil?.air) A.push({ id: 'air', label: 'Tug drop', sub: `${this.abil.air} left · worst-hit region`, off: !this.abil.air });
    // direct orders for the likeliest destinations
    let opts = [];
    if (this.mode === 'run') opts = this.nodes.filter(n => n.kind === 'exit');
    else if (this.mode === 'relief') opts = this.nodes.filter(n => n.kind === 'site' && n.v > 0).sort((a, b) => b.sev - a.sev).slice(0, 3);
    else opts = u.load >= (d.cap || 1) ? [this.nearest(u.at, 'depot')] : this.nodes.filter(n => n.kind === 'site' && n.v > 0).sort((a, b) => Math.hypot(a.x - u.x, a.z - u.z) - Math.hypot(b.x - u.x, b.z - u.z)).slice(0, 3);
    for (const n of opts) if (n) A.push({ id: 'go', arg: n.i, label: `→ ${n.name}`, sub: this.mode === 'relief' ? `${Math.round(n.sev * 100)}% severe` : n.kind === 'site' && this.mode === 'gather' ? `${n.v} left` : '', group: 'go' });
    const st = []; if (this.limit) st.push(['Time', clock(this.left)]); if (this.units.length > 1 && this.eyes.length) st.push(['Losses', `${this.lost}/${d.lives || 3}`]);
    const state = u.out ? 'Arrived' : u.hide ? 'In cover' : u.work > 0 ? (d.workText || 'Working') : u.to !== null ? `Heading for ${this.nodes[u.dest ?? u.to].name}` : 'Awaiting orders';
    return { goal: d.goal, meters: m, stats: st, actions: A, info: { title: `${un}${this.units.length > 1 ? ' ' + (u.i + 1) : ''}: ${state}`, text: d.tip || 'Select any point on the map to send them there.' },
      tabs: this.units.length > 1 ? this.units.map(q => ({ id: 'u' + q.i, label: `${un} ${q.i + 1}`, sub: q.out ? '✓' : q.work > 0 ? 'Busy' : q.to !== null ? 'Moving' : q.load ? 'Loaded' : 'Idle', on: q.i === this.sel, off: q.out })) : null };
  }
  marks() {
    const out = [];
    for (const n of this.nodes) {
      const k = n.kind; let icon = 'dot', tone = 'dim', bar;
      if (k === 'exit') { icon = 'flag'; tone = 'gold'; } else if (k === 'later') { icon = 'flag'; } else if (k === 'depot') { icon = 'home'; tone = 'cool'; }
      else if (k === 'site') { if (n.v > 0) { icon = this.def.icon || 'crate'; tone = this.mode === 'relief' ? (n.sev > 0.6 ? 'bad' : 'gold') : 'gold'; if (this.mode === 'relief') bar = n.sev; } else { icon = 'check'; tone = 'good'; } }
      out.push({ id: n.i, x: n.x, y: 0, z: n.z, r: 20, icon, tone, bar, small: icon === 'dot' });
    }
    for (const u of this.units) if (!u.out) out.push({ id: 'u' + u.i, x: u.x, y: 18, z: u.z, r: 16, icon: u.hide ? 'hide' : u.load ? 'crate' : 'unit', tone: u.exposed ? 'bad' : 'cool', on: u.i === this.sel, bar: u.work > 0 && this.mode !== 'relief' ? u.work : u.seen > 0.05 ? u.seen : undefined, nopick: u.i === this.sel || (u.to === null && this.nodes[u.at].kind !== 'depot') });
    return out;
  }
  pose() { return { x: this.u.x, y: 0, z: this.u.z, yaw: this.u.hd || 0 }; }
  think(dt) {
    if (!this.ready(dt, 0.3)) return;
    const claimed = new Set(this.units.filter(u => !u.out).map(u => u.dest));
    for (const u of this.units) {
      if (u.out) continue;
      const ahead = u.to !== null ? this.nodes[u.to] : null;
      const threat = this.eyes.some(e => Math.hypot(e.x - u.x, e.z - u.z) < e.r * 1.25);
      if (this.eyes.length) { u.hide = threat && !(u.seen < 0.3 && u.work > 0.5); if (u.hide) continue; }
      if (this.strikes.length && !ahead) { const g = this.nodes.find(n => n.kind === 'exit'); if (g && this.danger(u.x, u.z) > 0) { const alt = this.nodes[u.at].links.map(l => this.nodes[l.i]).find(n => this.danger(n.x, n.z) === 0); if (alt) { this.send(u, alt.i); continue; } } }
      if (this.strikes.length && ahead && this.danger(ahead.x, ahead.z) > 0.3) { const g = this.nodes.find(n => n.kind === 'exit'); const alt = this.nodes[u.at].links.map(l => this.nodes[l.i]).find(n => this.danger(n.x, n.z) < 0.2); if (alt) { this.send(u, u.at); u.path = [alt.i, ...(this.route(alt.i, g.i, true) || [])]; } continue; }
      if (u.to !== null || u.path.length || u.work > 0) continue;
      let g;
      if (this.mode === 'run') g = this.nodes.find(n => n.kind === 'exit');
      else if (this.mode === 'relief') g = this.nodes.filter(n => n.kind === 'site' && n.v > 0 && !claimed.has(n.i)).sort((a, b) => b.sev - a.sev)[0] || this.nodes.find(n => n.kind === 'site' && n.v > 0);
      else if (u.load) g = this.nearest(u.at, 'depot');
      else g = this.nearest(u.at, 'site', n => n.v > 0 && !claimed.has(n.i)) || this.nearest(u.at, 'site', n => n.v > 0);
      if (!g) continue;
      if (g.i === u.at) { this.arrive(u); continue; }
      claimed.add(g.i); this.send(u, g.i, true);
    }
    if (this.abil.air && this.t > 15) this.act('air');
    if (this.abil.rush && !this.rushT && this.t > 5) this.act('rush');
  }
}
