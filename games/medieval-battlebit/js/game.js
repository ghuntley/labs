// One play session: owns the battle (local or mirrored), the player and the event stream.
import { T } from '../core/tuning.js';
import { Sim, OP, AT, DEAD, ALIVE, DOWN } from '../core/sim.js';
import { SCORE_KEYS, WEAPONS } from '../core/data.js';
import { rng } from '../core/util.js';
import { Player, blankInput } from './player.js';

export const IDLE = blankInput();

export class Game {
  constructor({ seed = (Math.random() * 2 ** 31) | 0, cls = 0, side = 0, diff = 1, tickets = T.tickets, teamSize = T.teamSize, auto = true, spectate = false, limitS } = {}) {
    this.opts = { seed, side, diff, tickets, teamSize, limitS };
    this.rand = rng(seed ^ 0x5bd1);
    this.sim = new Sim({ seed, tickets, teamSize, diff, limitS });
    this.world = this.sim; this.acc = 0; this.time = 0;
    this.events = []; this.out = [];
    this.p = new Player(this); this.p.wantCls = cls; this.p.cls = cls;
    this.total = { score: 0, k: 0, d: 0, a: 0, rev: 0, caps: 0, best: 0, heads: 0, wrecks: 0, time: 0 };
    this.bank = { ...this.total }; // carried over from an earlier world this session
    this.autoDeploy = auto; this.deployAt = AT.auto; this.ended = false; this.result = null; this.wantDeploy = auto;
    this.me = null; this.lastHurt = null; this.streakT = -9; this.multi = 0;
    if (!spectate) { this.me = this.sim.addHuman(1, 'You', side ? 3 : 2); this.musterNear(); }
  }
  // Open the battle in the front rank beside your squad.
  musterNear() {
    if (!this.wantDeploy) return;
    this.sim.spawn(this.me, this.p.wantCls, AT.auto);
    this.wantDeploy = false; this.p.sync();
  }
  get live() { return !!this.world.mirror; }
  get squad() { return this.me ? this.world.squads[this.me.squad] : null; }

  local(type, o) { o.type = type; o.local = true; this.out.push(o); }

  useMirror(m) {
    this.carry();
    // back in the same seat of the same round: the hub still holds what we banked on the way out
    if (this.left && this.left.key === m.key && this.left.round === m.round) for (const k in this.left.v) this.bank[k] = Math.max(0, this.bank[k] - this.left.v[k]);
    this.left = null;
    this.world = m; this.me = m.me; this.ended = false; this.result = null;
    this.p.projs.length = 0; this.p.st = DEAD; this.p.veh = -1; this.p.src = null;
    this.wantDeploy = true; this.deployWait = 0;
    this.local('worldswap', { live: true });
  }
  // Fall back to a local copy of the live battle.
  useLocal() {
    if (!this.world.mirror) return;
    const m = this.world, old = this.me, p = this.p;
    this.carry();
    this.left = old ? { key: m.key, round: m.round, v: Object.fromEntries(['score', 'k', 'd', 'a', 'rev', 'caps'].map(k => [k, old[k] || 0])) } : null;
    const sim = this.sim = new Sim({ ...this.opts, seed: this.opts.seed + 1, tickets: m.startTickets || this.opts.tickets });
    sim.adopt(m);
    const alive = old && old.st === ALIVE && p.st === ALIVE;
    this.world = sim; this.me = sim.addHuman(1, 'You', (old?.team ?? 0) + 2);
    sim.events.length = 0;
    if (alive) {
      const veh = p.veh; sim.spawn(this.me, p.cls, AT.base);
      Object.assign(this.me, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, hp: Math.max(1, old.hp), throws: p.throws, bandages: p.bandages, shieldT: 1 });
      if (veh >= 0 && sim.vehs[veh].alive) { sim.enterVehicle(this.me, sim.vehs[veh]); }
      p.adoptKeep = true; p.sync();
      if (veh >= 0 && this.me.veh < 0) { p.veh = -1; }
    } else { p.st = DEAD; p.veh = -1; p.src = null; this.wantDeploy = this.autoDeploy || this.wantDeploy; }
    sim.events.length = 0;
    this.ended = false; this.result = null;
    this.local('worldswap', { live: false });
  }
  carry() {
    if (!this.me) return;
    for (const k of ['score', 'k', 'd', 'a', 'rev', 'caps']) this.bank[k] += this.me[k] || 0;
    this.bank.best = Math.max(this.bank.best, this.me.best || 0);
  }
  totals() {
    const t = { ...this.total }, me = this.me;
    for (const k of ['score', 'k', 'd', 'a', 'rev', 'caps']) t[k] = this.bank[k] + (me ? me[k] || 0 : 0);
    t.best = Math.max(this.bank.best, me?.best || 0, this.total.best);
    t.score = Math.min(T.maxScore, t.score);
    return t;
  }

  deploy(cls = this.p.wantCls, at = this.deployAt) {
    this.p.wantCls = cls; this.deployAt = at; this.wantDeploy = true; this.deployWait = 0;
  }

  update(dt, inp = IDLE) {
    this.time += dt;
    const w = this.world;
    if (w.mirror) { w.advance(dt); this.me = w.me; }
    else {
      this.acc += dt; const h = 1 / T.simHz; let n = 0;
      while (this.acc >= h - 1e-9 && n < 8) {
        for (const s of w.men) { s.px = s.x; s.py = s.y; s.pz = s.z; s.pyaw = s.yaw; s.plife = s.life; }
        for (const v of w.vehs) { v.px = v.x; v.py = v.y; v.pz = v.z; v.pyaw = v.yaw; }
        w.step(h); this.acc -= h; n++;
      }
      if (n >= 8) this.acc = 0;
      w.alpha = this.acc / h;
    }
    if (this.me) {
      this.total.time += dt;
      if (this.me.st === DEAD && this.wantDeploy && !w.over && this.me.respawnT <= 0) {
        this.deployWait = (this.deployWait || 0) - dt;
        if (this.deployWait <= 0) { w.cmd(this.me, OP.SPAWN, this.p.wantCls, this.deployAt); this.deployWait = 1.5; if (!w.mirror) this.wantDeploy = false; }
      }
      if (this.me.st !== DEAD && w.mirror) this.wantDeploy = false;
      this.p.look(inp.lookX || 0, inp.lookY || 0);
      this.p.update(dt, inp);
    }
    this.drain();
  }
  drain() {
    const w = this.world, me = this.me;
    if (w.events.length) {
      const evs = w.events; w.events = [];
      for (const e of evs) { if (me) this.track(e); this.out.push(e); }
    }
  }
  track(e) {
    const me = this.me, p = this.p, w = this.world;
    switch (e.type) {
      case 'hurt':
        if (e.s === me.i) {
          this.lastHurt = e; const W = WEAPONS[e.w], by = w.men[e.by];
          if (by && W.knock && p.veh < 0) { const dx = p.x - by.x, dz = p.z - by.z, d = Math.hypot(dx, dz) || 1, k = Math.min(W.knock, 12) * 0.5; p.kx += dx / d * k; p.kz += dz / d * k; }
        }
        break;
      case 'kill':
        if (e.by === me.i && e.s !== me.i) {
          this.multi = this.time - this.streakT < 5 ? this.multi + 1 : 1; this.streakT = this.time; e.multi = this.multi;
          if (e.f & 1) this.total.heads++;
          if (p.C.gadget === 'charge') { p.gadCd = 0; const a = p.ammo[1]; a.mag = Math.min(WEAPONS[p.C.w[1]].mag, a.mag + 1); }
          this.total.best = Math.max(this.total.best, this.multi);
        }
        if (e.s === me.i) { this.death = { by: e.by, w: e.w, t: this.time }; this.wantDeploy = false; }
        break;
      case 'dead': if (e.s === me.i && this.autoRespawn) this.wantDeploy = true; break;
      case 'supplied':
        if (e.s === me.i) {
          let got = false; const C = p.C;
          C.w.forEach((wi, i) => { const W = WEAPONS[wi], a = p.ammo[i]; if (!W.mag) return; if (!W.reloadS) { if (a.mag < W.mag) { a.mag = W.mag; got = true; } } else if (a.res < W.reserve) { a.res = Math.min(W.reserve, a.res + Math.ceil(W.reserve / 2)); got = true; } });
          if (p.throws < C.throws) { p.throws++; got = true; } if (p.bandages < T.bandages) { p.bandages++; got = true; }
          e.got = got;
        }
        break;
      case 'score': e.k = SCORE_KEYS[e.key]; if (e.s === me.i && (e.k === 'wreck')) this.total.wrecks++; break;
      case 'end':
        if (!this.ended) { this.ended = true; this.result = { winner: e.w, won: e.w === me.team, draw: e.w < 0, ...this.totals(), tickets: w.tickets.map(Math.ceil), t: w.t }; }
        break;
      case 'round':
        this.left = null;
        this.bank = { score: 0, k: 0, d: 0, a: 0, rev: 0, caps: 0, best: 0 }; Object.assign(this.total, { heads: 0, wrecks: 0, best: 0, time: 0 });
        this.ended = false; this.result = null; this.wantDeploy = this.autoDeploy; p.projs.length = 0; p.st = DEAD; p.veh = -1; p.src = null;
        break;
    }
  }
  take() { const o = this.out; this.out = []; return o; }
}
export { DEAD, ALIVE, DOWN };
