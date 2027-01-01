// Client view of a hub-run colony. Same surface as Colony; own actions are
// predicted at once and queued for the hub.
import { T, clamp } from './tuning.js';
import { Colony, PHASES, HSTATE, EVENTS, OP, packOp } from './colony.js';
import { habitat, covered } from './layout.js';

export class Mirror {
  constructor(w, me) {
    this.mirror = true; this.live = true; this.me = me;
    this.gen = w.g;
    this.members = new Map();
    this.crumbs = []; this.feasts = []; this.hunters = []; this.slams = []; this.events = [];
    this.queue = []; // not yet numbered
    this.pending = []; // numbered, unacknowledged
    this.bonus = 0;
    this.stage = -1;
    this.push(w);
  }
  get g() { return this.gen * 8 + this.stage; }
  get self() { return this.members.get(this.me); }
  haulMul(f) { return Colony.prototype.haulMul.call(this, f); }

  push(w) {
    const fresh = w.st !== this.stage;
    if (fresh) {
      this.stage = w.st; this.L = habitat(w.st);
      this.queue = []; this.pending = []; this.bonus = 0;
      this.crumbs = []; this.feasts = []; this.hunters = []; this.slams = [];
      this.t = w.ct / 1000;
    }
    this.time = w.t / 1000;
    const ct = w.ct / 1000;
    if (Math.abs(ct - this.t) > 0.5) this.t = ct; else this.t += (ct - this.t) * 0.2;
    const ph = PHASES[w.ph] || 'forage';
    if (ph !== this.phase || Math.abs(w.pt / 100 - this.phaseT) > 0.5) this.phaseT = w.pt / 100;
    this.phase = ph;
    this.stock = w.k; this.goal = w.q; this.late = !!(w.fl & 1); this.success = !!(w.fl & 2);
    this.cleared = w.cl; this.total = w.tot; this.frenzy = w.fz / 10; this.heat = (w.ht / 100) * T.frenzyGoal;

    w.c.forEach((v, i) => {
      const k = (this.crumbs[i] ||= { spot: 0, wait: 0 });
      k.spot = v < 0 ? -1 - v : v; k.wait = v < 0 ? 1 : 0;
    });
    this.crumbs.length = w.c.length;
    w.f.forEach(([x, y, z, on, ...haulers], i) => {
      const f = (this.feasts[i] ||= { i });
      Object.assign(f, { x: x / 10, y: y / 10, z: z / 10, on: !!on, haulers });
    });
    this.hunters.length = w.h.length;
    w.h.forEach(([x, y, z, yaw, st, t, target, lx, lz], i) => {
      const h = (this.hunters[i] ||= { i });
      const state = HSTATE[st] || 'patrol';
      if (h.state !== state || Math.abs(h.st - t / 100) > 0.3) h.st = t / 100;
      Object.assign(h, { x: x / 10, y: y / 10, z: z / 10, yaw: yaw / 100, state, target, lx: lx / 10, lz: lz / 10 });
    });
    const old = new Map(this.slams.map(s => [s.id, s]));
    this.slams = w.s.map(([id, x, y, z, r, t, warn, a]) => {
      const s = old.get(id) || { id, x: x / 10, y: y / 10, z: z / 10, r, t: t / 1000, warn: warn / 1000, a: a / 100 };
      if (Math.abs(s.t - t / 1000) > 0.25) s.t = t / 1000;
      return s;
    });
    const ids = new Set();
    for (const [id, coat, carry, score, banked, haul, fl, rv] of w.m) {
      ids.add(id);
      let m = this.members.get(id);
      if (!m) this.members.set(id, (m = { id, bot: false, x: this.L.nest.x, y: 0, z: this.L.nest.z, yaw: 0, down: false, out: false, placed: false, strong: false, cap: T.carryCap }));
      Object.assign(m, { coat, carry, score, banked, haul, exited: !!(fl & 1), ready: !!(fl & 2), shieldT: fl & 4 ? 1 : 0, reviveT: (rv / 100) * T.reviveSec });
    }
    for (const id of [...this.members.keys()]) if (!ids.has(id)) this.members.delete(id);
    this.evSeq = w.n;
    this.events = w.v.map(([n, e, x, z, by, v]) => ({ n, type: EVENTS[e], x, z, by, v }));
    // Re-apply what the hub has not confirmed.
    for (const o of this.pending) this.predict(o.code);
    for (const code of this.queue) this.predict(code);
  }

  predict(code) {
    const m = this.self; if (!m) return 0;
    const type = code % 8, arg = Math.floor(code / 8);
    switch (type) {
      case OP.take: {
        const k = this.crumbs[arg]; if (!k || k.wait > 0 || m.carry >= m.cap) return 0;
        const v = Math.min(this.L.spots[k.spot].v, m.cap - m.carry);
        k.wait = 1; m.carry += v; m.score += T.ptsCrumb * v; return v;
      }
      case OP.bank: { const v = m.carry; m.carry = 0; m.banked += v; if (this.phase === 'forage') this.stock += v; m.score += v * T.ptsBank * (this.frenzy > 0 ? 2 : 1); return v; }
      case OP.grab: { const f = this.feasts[arg]; if (!f || !f.on || m.haul >= 0 || this.phase !== 'forage' || f.haulers.length >= 4) return 0; f.haulers = [...f.haulers, m.id]; m.haul = arg; return 1; }
      case OP.drop: { const f = this.feasts[m.haul]; if (f) f.haulers = f.haulers.filter(h => h !== m.id); const had = m.haul >= 0; m.haul = -1; return had ? 1 : 0; }
      case OP.exit: { if (m.exited || this.phase !== 'migrate') return 0; m.exited = true; m.score += T.ptsExit; return 1; }
      case OP.ready: m.ready = true; return 1;
      case OP.award: m.score += arg * 10; return 1;
      default: return 1;
    }
  }
  act(type, arg = 0) {
    if (this.queue.length > 40) return 0;
    const code = packOp(type, arg), v = this.predict(code);
    if (v) this.queue.push(code);
    return v;
  }

  pose(id, x, y, z, yaw, f = {}) {
    const m = this.members.get(id); if (!m) return;
    Object.assign(m, { x, y, z, yaw, placed: true, down: !!f.down, out: !!f.out, strong: !!f.strong, royal: !!f.royal, cap: f.strong ? T.carryCap + 8 : T.carryCap });
    m.hidden = covered(this.L, x, y, z);
    if ((m.down || m.out) && m.haul >= 0) this.predict(packOp(OP.drop));
  }
  take(id, slot) { return this.phase === 'molt' || this.phase === 'won' ? 0 : this.act(OP.take, slot); }
  bank() { return this.act(OP.bank); }
  grab(id, i) { return !!this.act(OP.grab, i); }
  drop() { this.act(OP.drop); }
  hiss(id, strong) { this.act(OP.hiss, strong ? 1 : 0); }
  leaveBy() { return !!this.act(OP.exit); }
  ready() { this.act(OP.ready); }
  award(id, pts) { this.bonus = Math.min(2550, this.bonus + pts); }

  // Number queued ops and return the window to send.
  drain(n) {
    if (this.bonus >= 10) { const u = Math.min(255, Math.floor(this.bonus / 10)); this.bonus -= u * 10; this.act(OP.award, u); }
    const room = T.maxOpsPerPacket - this.pending.length;
    for (let i = 0; i < room && this.queue.length; i++) this.pending.push({ n: ++n, code: this.queue.shift() });
    return { n, o: this.pending.map(o => o.code) };
  }
  ack(n) { this.pending = this.pending.filter(o => o.n > n); }

  step(dt) {
    this.t += dt; this.phaseT += dt; this.time += dt;
    if (this.frenzy > 0) this.frenzy = Math.max(0, this.frenzy - dt);
    for (const s of this.slams) s.t += dt;
    for (const h of this.hunters) {
      h.st += dt;
      // Carry a lunge forward between snapshots so dodging stays fair.
      if (h.state === 'lunge') {
        const left = Math.max(dt, T.hunterLungeSec - h.st + dt), k = clamp(dt / left, 0, 1);
        h.x += (h.lx - h.x) * k; h.z += (h.lz - h.z) * k;
      }
    }
  }
}
