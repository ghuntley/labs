// The Echoes investigation as one player sees it. The rules live in net.js.
import { T } from './tuning.js';
import { N, initial, presence, tick, reduce, blankState, known, compared } from './net.js';
import { layout } from './layouts.js';
import { moveBody, findPath } from './nav.js';
import { approach, dampAngle, dist2 } from './util.js';

export const ROOMS = [
  { set: 'poe', look: 'night', name: 'The Poe Building', start: [0, 3.5], sites: [[-3.1, -0.5], [2.2, 1.6], [4.7, -2.5], [-4.6, 2.4], [0.5, -5.2], [-4.8, -4.8], [4.8, 3.6], [0, 8]] },
  { set: 'home', look: 'maine', name: 'The house in Maine', start: [0, 0.5], sites: [[3.6, -3.2], [-1.5, 2.6], [0.2, -3.8], [4.6, 3.4], [-3.5, -3.2], [-4.3, 2.3], [-4.8, -1.2], [1.4, 1.2]] },
  { set: 'loft', look: 'night', name: 'The Red Hook loft', start: [2, 3.5], sites: [[-5.7, 2], [1.5, 1.2], [5.8, 1], [5.8, -3], [-2.7, 3.1], [-1, -4.3], [-5.5, -3.5], [-1.2, -1.4]] },
  { set: 'suite', look: 'montauk', name: 'The glass house', start: [1, 3], sites: [[0, 0.3], [-4.8, 0], [-4.8, 3], [2.5, -3.8], [4.8, 0.5], [4.8, -2.8], [-2.5, -3.8], [4, 3.6]] },
];
export const NAMES = ['Mara Quill', 'Theo Brandt', 'Ines Okafor', 'Cal Mercer', 'June Halloway', 'Dev Raman', 'Lena Voss', 'Owen Pike', 'Ruth Calder', 'Samir Haddad', 'Nora Finch', 'Ellis Ward'];
export const TRAITS = [
  { name: 'Trade', v: ['Architect', 'Surgeon', 'Banker'], ev: ['a set of blueprints', 'a hospital pager', 'a trading ledger'] },
  { name: 'Hometown', v: ['Vermont', 'Chicago', 'Lisbon'], ev: ['a tin of Vermont maple syrup', 'a Cubs ticket stub', 'a postcard from Lisbon'] },
  { name: 'Went back to', v: ['1994', '2003', '2011'], ev: ['a newspaper from 1994', 'a calendar open at 2003', 'a boarding pass dated 2011'] },
];
export const SITES = [
  ['Desk drawer', ['a fountain pen', 'loose change', 'reading glasses', 'a brass key', 'old receipts', 'a deck of cards']],
  ['Bookshelf', ['sea novels', 'cookbooks', 'poetry', 'travel guides', 'law digests', 'field guides']],
  ['Photograph', ['a sailboat', 'a snowy cabin', 'a wedding', 'a golden retriever', 'a city bridge', 'an orchard']],
  ['Coat pocket', ['wool gloves', 'a train ticket', 'a lighter', 'cough drops', 'a hotel key card', 'a folded map']],
  ['Notepad', ['a grocery list', 'a phone number', 'a sketch of a tree', 'a chess move', 'a dentist reminder', 'a half-finished poem']],
  ['Side table', ['cold coffee', 'a chess clock', 'white tulips', 'a vinyl record', 'a bowl of lemons', 'a candle']],
  ['Windowsill', ['a cactus', 'sea glass', 'binoculars', 'a snow globe', 'a radio', 'a potted fern']],
  ['Briefcase', ['an umbrella', 'running shoes', 'a camera', 'sheet music', 'a thermos', 'a silk scarf']],
];
export const SIDE = ['Live timeline', 'Gray timeline'];
export function describe(K, i, side) { const e = K.ev[i]; return e[2] >= 0 && side === 1 ? TRAITS[e[2]].ev[K.sus[K.who][e[2]]] : SITES[i][1][e[side]]; }

// Runs the shared rules locally when there is no hub.
export class LocalHub {
  constructor(seed, now) { this.w = initial(seed); this.seat = 1; this.prev = null; presence(this.w, [{ seatId: 1, online: true }], now); }
  send(s, now) { reduce(this.w, s, this.prev, { seatId: this.seat, now }); this.prev = { ...s }; tick(this.w, now); return this.w; }
}

export class Case {
  constructor(o = {}) {
    this.state = { ...blankState(), z: N.caseZone }; this.ev = []; this.p = { x: 0, z: 0, yaw: Math.PI, speed: 0, who: 'barry', look: 'barry', pose: '' };
    this.side = 0; this.cross = 0; this.round = 0; this.K = null; this.auto = !!o.auto; this.partner = null; this.solo = true; this.t = 0; this.menu = false;
  }
  emit(type, d = {}) { this.ev.push({ type, ...d }); }
  drain() { const e = this.ev; this.ev = []; return e; }
  get echo() { return this.side === 1; }
  seen(i, side) { return !!(((this.K?.seen || 0) | this.state.o) & (1 << (i * 2 + side))); }

  sync(w, seat, now, src = 'local') {
    this.now = now; const K = w.kase; if (!K) return;
    const me = w.seats.find(s => s.id === seat); if (!me) return;
    this.me = me; this.team = w.seats.filter(s => s.on && s.inv).length; this.solo = this.team < 2;
    this.K = K;
    if (K.r !== this.round || src !== this.src) { this.src = src; this.start(K, me); }
    else {
      for (let i = 0; i < N.sites; i++) {
        for (const sd of [0, 1]) { const b = 1 << (i * 2 + sd); if (K.seen & b && !(this.shown & b)) { this.shown |= b; this.emit('found', { i, side: sd, mine: false }); } }
        if (compared(K, i) && !(this.cmp & (1 << i))) { this.cmp |= 1 << i; this.emit('compared', { i, diff: K.ev[i][2] }); if (this.known.every(v => v >= 0)) this.emit('ready'); }
      }
      if (K.out !== this.out) { this.out = K.out; this.state.a = 0; this.emit('wrong'); }
      if (K.st !== this.st) { this.st = K.st; this.menu = false; this.emit('over', { won: K.st === 1, score: me.score }); }
    }
  }
  start(K, me) {
    this.round = K.r; this.room = ROOMS[K.room]; this.L = layout(this.room.set);
    this.sites = this.room.sites.map(([x, z], i) => ({ i, x, z, label: SITES[i][0] }));
    Object.assign(this.state, { r: K.r, o: 0, a: 0, f: me.side }); this.side = me.side;
    Object.assign(this.p, { x: this.room.start[0], z: this.room.start[1], yaw: Math.PI, speed: 0 });
    this.shown = this.cmp = 0; for (let i = 0; i < N.sites; i++) if (compared(K, i)) this.cmp |= 1 << i;
    this.shown = K.seen; this.out = K.out; this.st = K.st; this.cross = 0; this.route = null; this.menu = false; this.warned = false; this.camYaw = Math.PI;
    this.partner = { id: 'gwen', who: 'gwen', look: 'gwen', x: this.p.x + 0.8, z: this.p.z, yaw: Math.PI, speed: 0, pose: '', wait: 3, side: 1 - this.side, path: null };
    this.emit('start', { K });
  }
  get known() { return this.K ? known(this.K) : [-1, -1, -1]; }
  get left() { return this.K ? Math.max(0, (this.K.end - this.now) / 1000) : 0; }
  get active() { return !!this.K && this.K.st === 0; }
  targets() { return this.active ? this.sites.filter(s => !this.seen(s.i, this.side)) : []; }
  focus() { let b = null, bd = T.reachM; for (const s of this.targets()) { const d = dist2(s, this.p); if (d < bd) { bd = d; b = s; } } return b; }
  look(i, side, mine) {
    const b = 1 << (i * 2 + side); if (this.seen(i, side)) return;
    this.state.o |= b; this.shown |= b; this.emit('found', { i, side, mine });
  }
  accuse(k) { if (!this.active || this.K.out & (1 << k) || this.state.a) return; this.state.a = k + 1; this.menu = false; this.emit('accuse', { k }); }
  walkTo(s) { if (s && this.active) this.route = { s, path: findPath(this.L, this.p.x, this.p.z, s.x, s.z), t: 0 }; }
  switchSide() { if (this.cross > 0 || !this.active) { this.emit('deny'); return; } this.side = 1 - this.side; this.state.f = this.side; this.cross = N.crossMs / 1000; this.route = null; this.emit('echo', { on: this.echo }); }

  update(dt, inp) {
    this.t += dt; if (!this.K) return; this.now += dt * 1000;
    const p = this.p; this.cross = Math.max(0, this.cross - dt);
    if (!this.active) { p.speed = 0; return; }
    if (!this.warned && this.left < 30) { this.warned = true; this.emit('warn'); }
    if (this.auto) inp = this.bot();
    if (inp.echo) this.switchSide();
    if (inp.pick >= 0) this.accuse(inp.pick);
    let mx = inp.wx || 0, mz = inp.wz || 0;
    if (Math.hypot(mx, mz) > 0.1) this.route = null;
    else if (this.route) {
      const R = this.route; let w = R.path[0]; R.t += dt;
      while (R.path.length > 1 && Math.hypot(w[0] - p.x, w[1] - p.z) < 0.35) { R.path.shift(); w = R.path[0]; }
      const dx = w[0] - p.x, dz = w[1] - p.z, d = Math.hypot(dx, dz) || 1;
      if (dist2(R.s, p) < 1.2 || R.t > 20) { this.look(R.s.i, this.side, true); this.route = null; } else { mx = dx / d; mz = dz / d; }
    }
    const m = Math.min(1, Math.hypot(mx, mz)), top = inp.run ? T.runMps : T.walkMps * 1.2;
    p.speed = approach(p.speed, m * top, dt * top / (m > 0.05 ? T.accelSec : T.stopSec));
    if (m > 0.05) { p.dir = Math.atan2(mx, mz); p.yaw = dampAngle(p.yaw, p.dir, T.turnRate, dt); }
    if (p.speed > 0.01) moveBody(this.L, p, Math.sin(p.dir ?? 0) * p.speed * dt, Math.cos(p.dir ?? 0) * p.speed * dt, T.bodyM);
    if (inp.act) { const f = this.focus(); if (f) this.look(f.i, this.side, true); }
    if (this.solo) this.help(dt);
    this.state.p = [p.x * 100, p.z * 100, p.yaw * 100];
  }
  // Gwen works the other timeline when nobody else is on the case.
  help(dt) {
    const g = this.partner; g.side = 1 - this.side;
    if (g.goal && this.seen(g.goal.i, g.side)) { g.goal = null; g.path = null; }
    if (!g.goal) {
      g.speed = 0; g.wait -= dt; if (g.wait > 0) return;
      const c = this.sites.filter(s => !this.seen(s.i, g.side)).sort((a, b) => (this.seen(b.i, this.side) - this.seen(a.i, this.side)) * 6 + dist2(a, g) - dist2(b, g));
      if (!c.length) return; g.goal = c[0]; g.path = findPath(this.L, g.x, g.z, g.goal.x, g.goal.z);
    }
    const w = g.path[0], dx = w[0] - g.x, dz = w[1] - g.z, d = Math.hypot(dx, dz);
    if (dist2(g, g.goal) < 1 || (d < 0.2 && g.path.length === 1)) { g.speed = 0; g.dwell = (g.dwell || 0) + dt; if (g.dwell > 2.5) { g.dwell = 0; this.look(g.goal.i, g.side, false); g.goal = null; g.wait = 3; } return; }
    if (d < 0.2) { g.path.shift(); return; }
    g.speed = 2.2; const s = Math.min(d, g.speed * dt); g.x += dx / d * s; g.z += dz / d * s; g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 8, dt);
  }
  bot() {
    const k = this.known;
    if (k.every(v => v >= 0)) { this.think = (this.think || 0) + T.stepSec; if (this.think > 1.5) { this.think = 0; return { pick: this.K.sus.findIndex(s => s.every((v, i) => v === k[i])) }; } return {}; }
    if (this.route) return {};
    const t = this.targets().sort((a, b) => dist2(a, this.p) - dist2(b, this.p))[0];
    if (t) this.walkTo(t); else if (this.cross <= 0) return { echo: true };
    return {};
  }
}
