// The co-op map as one player sees it. It wears the same shape as a solo network so both draw alike.
import { N, CITIES, LINKS, NEAR, initial, presence, tick, reduce, blankState, held, reachable } from './net.js';
import { proj, spread, boxOf } from './network.js';
import { IDLE, toward } from './challenge.js';
import { T } from './tuning.js';
import { rng } from './util.js';

// The hub's rules run here when nobody else is on the map.
export class LocalHub {
  constructor(seed = 7, bots = 2) {
    this.w = initial(seed); this.now = 1000; this.prev = {}; this.bots = []; this.r = rng(seed);
    presence(this.w, [{ seatId: 1, online: true }, ...Array.from({ length: bots }, (_, i) => ({ seatId: 100 + i, online: true }))], this.now);
    for (let i = 0; i < bots; i++) this.bots.push({ id: 100 + i, name: ['Subroutine', 'Daemon'][i % 2], s: { ...blankState(), z: N.coopZone }, acc: 0, wait: 1 + i });
  }
  send(id, s) { const c = { ...s, p: [...s.p] }; reduce(this.w, c, this.prev[id], { seatId: id, now: this.now }); this.prev[id] = c; }
  step(dt, mine) {
    this.now += dt * 1000; this.send(1, mine); tick(this.w, this.now);
    const S = this.w.sys;
    for (const b of this.bots) {
      const s = b.s;
      if (S && S.st === 0) {
        if (s.r !== S.r) { s.r = S.r; s.n = -1; s.w = 0; }
        const ok = i => i >= 0 && (reachable(S, i) || S.purge.some(p => p[0] === i));
        if (!ok(s.n)) {
          s.n = -1; s.w = 0; b.wait -= dt;
          if (b.wait <= 0) { s.n = pickNode(S, this.r, [mine.n, ...this.bots.map(o => o.s.n)], 0.6); b.wait = 1 + this.r() * 1.5; }
        } else { b.acc += dt * T.coopBotRate; const n = Math.floor(b.acc); b.acc -= n; s.w = Math.min(100000, s.w + n); }
      }
      this.send(b.id, s);
    }
  }
}
export function pickNode(S, r, avoid = [], guard = 1) {
  const p = S.purge.map(q => q[0]).filter(i => !avoid.includes(i));
  if (p.length && r() < guard) return p[0];
  const o = S.own.map((_, i) => i).filter(i => reachable(S, i) && !avoid.includes(i));
  return o.length ? o[Math.floor(r() * o.length)] : -1;
}

export class Coop {
  constructor(state = blankState()) {
    this.kind = 'net'; this.level = 'coop'; this.L = {}; this.coop = true;
    const pos = spread(CITIES.map(c => proj(c[1], c[2])), 2.6);
    this.nodes = CITIES.map((c, i) => ({ i, name: c[0], ...pos[i], own: i === 0, k: 0, from: -1, purge: 0, purgeMax: N.warnMs / 1000, near: NEAR[i], target: false }));
    this.links = LINKS; this.box = boxOf(pos); this.dark = null; this.home = 0; this.queue = []; this.events = []; this.t = 0; this.state = 'play'; this.r = rng(5);
    this.cur = 1; this.rebind(state);
  }
  rebind(state) { Object.assign(state, { z: N.coopZone, r: 0, n: -1, w: 0 }); this.st = state; this.S = null; this.round = 0; this.work = -1; this.queue = []; this.score = 0; this.heat = 0; this.acc = 0; this.phase = -1; this.left = 0; }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  get held() { return this.S ? held(this.S) : 1; }
  get progress() { return this.S ? this.held / this.S.goal : 0; }
  can(n) { return !!n && !!this.S && this.S.st === 0 && reachable(this.S, n.i); }
  options() { return this.nodes.filter(n => this.can(n) || n.purge > 0); }
  usable(i) { const n = this.nodes[i]; return !!n && (this.can(n) || n.purge > 0); }
  sync(w, me, now) {
    const S = w?.sys; if (!S) return;
    const seat = w.seats.find(s => s.id === me); if (seat) this.score = seat.score;
    const fresh = S.r !== this.round;
    if (fresh) { this.round = S.r; this.st.r = S.r; this.st.n = -1; this.st.w = 0; this.work = -1; this.queue = []; this.phase = 0; this.emit('round', { depth: S.depth }); }
    this.S = S; this.heat = S.heat; this.left = Math.max(0, (S.end - now) / 1000); this.locked = now < S.lock;
    for (const n of this.nodes) {
      const own = !!S.own[n.i], p = S.purge.find(q => q[0] === n.i);
      if (!fresh) {
        if (own && !n.own) this.emit('take', { i: n.i, name: n.name, target: n.i === this.work });
        if (!own && n.own) this.emit('lost', { i: n.i });
        if (p && !n.purge) this.emit('purge', { i: n.i });
        if (!p && n.purge && own && S.st === 0) this.emit('defend', { i: n.i });
      }
      n.own = own; n.purge = p ? Math.max(0.01, (p[1] - now) / 1000) : 0; n.guard = p ? 1 - p[2] / N.purgeNeed : 0;
      n.k = own ? 1 : S.work[n.i] / S.need;
      if (n.from < 0 || !S.own[n.from]) n.from = n.near.find(j => S.own[j]) ?? -1;
    }
    if (S.st !== this.phase) { this.phase = S.st; if (S.st) this.emit(S.st === 1 ? 'won' : 'lostRound', { score: this.score }); }
    if (this.work >= 0 && !this.usable(this.work)) this.begin(-1);
    if (fresh || !this.usable(this.cur)) { const o = this.options(); if (o.length) this.cur = o[0].i; }
  }
  begin(i) { this.work = i; this.st.n = i; this.st.w = 0; this.acc = 0; if (i >= 0) { this.nodes[i].from = this.nodes[i].near.find(j => this.nodes[j].own) ?? -1; this.emit('reach', { i, from: this.nodes[i].from }); } }
  choose(i) {
    const n = this.nodes[i]; if (!n || !this.S || this.S.st) return;
    this.cur = i;
    if (!this.usable(i)) { if (!n.own) this.emit('refuse', { i }); return; }
    if (i === this.work) return;
    if (this.work < 0 || n.purge > 0) { if (this.work >= 0) this.queue.unshift(this.work); this.queue = this.queue.filter(q => q !== i); this.begin(i); }
    else if (!this.queue.includes(i)) { if (this.queue.length >= 3) this.queue.shift(); this.queue.push(i); this.emit('queue', { i }); }
  }
  step(dt, inp = IDLE) {
    this.t += dt; if (!this.S) return;
    if (inp.pick >= 0) this.choose(inp.pick);
    if (inp.nav) { const c = toward(this.options().filter(n => n.i !== this.cur), this.nodes[this.cur], inp.nav[0], inp.nav[1]); if (c) { this.cur = c.i; this.emit('nav'); } }
    if (inp.aP) this.choose(this.cur);
    if (this.work < 0) while (this.queue.length) { const i = this.queue.shift(); if (this.usable(i)) { this.begin(i); break; } }
    if (this.work >= 0) { this.acc += dt * T.coopRate; const n = Math.floor(this.acc); this.acc -= n; this.st.w = Math.min(100000, this.st.w + n); }
  }
  bot() {
    if (!this.S || this.t < (this.botT || 0)) return IDLE; this.botT = this.t + 0.5;
    const p = this.S.purge[0]; if (p && this.work !== p[0]) return { ...IDLE, pick: p[0] };
    return this.work < 0 ? { ...IDLE, pick: pickNode(this.S, this.r) } : IDLE;
  }
  hud() {
    if (!this.S) return { bars: [], count: 'Connecting' };
    const s = Math.ceil(this.left), clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    return { bars: [{ label: 'Suspicion', v: this.heat, max: 100, kind: 'heat' }], count: this.S.st ? `Next round in ${s}` : `${this.held}/${this.S.goal} held · ${clock}${this.locked ? ' · traced, wait' : ''}` };
  }
}
