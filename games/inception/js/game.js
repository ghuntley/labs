// One player's session: drives the local hero against a World (local) or a
// Mirror of the hub's world, and turns the results into presentation events.
import { T, F, FOES } from './tuning.js';
import { Hero, noInput } from './hero.js';
import { World, PH, touches, segNear, nearestUse, callKind } from './sim.js';
import { buildLevels, instance, roomAt } from './levels.js';
import { Solids } from './physics.js';

export class Game {
  constructor(o = {}) {
    this.o = o;
    this.contract = o.contract || 0;
    this.opts = { god: false, hpMul: 1, dmgMul: 1, ...(o.opts || {}) };
    this.world = new World({ contract: this.contract, seed: o.seed || 1, quick: !!o.quick });
    this.W = this.world;
    this.local = this.world.join(1, o.role || 0, null, o.totem || 0);
    this.me = this.local;
    this.hero = new Hero(this.me.role, { totem: o.totem || 0, hpMul: this.opts.hpMul });
    this.hero.god = this.opts.god; this.hero.dmgMul = this.opts.dmgMul;
    this.me.maxHp = this.hero.maxHp; this.me.hp = this.hero.hp;
    const L = buildLevels(this.contract)[3];
    this.limbo = { L, S: new Solids(instance(L)), idx: 3 };
    this.events = []; this.bolts = []; this.lines = []; this.zones = [];
    this.time = 0; this.acc = 0; this.seen = this.world.evN; this.stop = 0; this.slow = 0;
    this.inLimbo = false; this.limboT = 0; this.near = null; this.ended = false;
    this.stats = { kills: 0, perfects: 0, falls: 0, hurt: 0, calls: 0, kicks: 0 };
    this.actN = 0; this.act = 0; this.cause = '';
    this.sync(true);
  }
  get shared() { return this.W !== this.world; }
  get lvl() { return this.inLimbo ? 3 : this.me.lvl; }
  get view() { return this.inLimbo ? this.limbo : this.W.levels[this.me.lvl]; }
  get score() { return this.W.scoreOf(this.me); }
  ev(type, o = {}) { this.events.push({ type, ...o }); }

  send(c) { if (this.shared) this.W.cmd(this.me, c); else this.world.cmd(this.me, c); }

  sync(snap) {
    const m = this.me, h = this.hero;
    if (snap || m.warp !== this.warp) {
      this.warp = m.warp;
      if (this.inLimbo && !m.alive) return;
      if (this.inLimbo) { this.inLimbo = false; }
      h.b.g = m.g; h.b.x = m.x; h.b.y = m.y; h.b.vx = h.b.vy = 0; h.b.ground = false;
      h.st = 'move'; h.stT = 0; h.clearInput(); h.channel = -1; h.guise = 0;
      h.safe = { x: h.fx, y: h.fy, g: m.g };
      h.unstick(this.W.levels[m.lvl].S);
      this.bolts = []; this.lines = []; this.zones = [];
      this.ev('warp', { l: m.lvl });
    }
  }

  // ------------------------------------------------------------ shared/local switching
  useMirror(mirror, slot, founder = false) {
    const h = this.hero, keep = founder && !this.inLimbo && h.st !== 'dead' && mirror.crew[slot].lvl === this.me.lvl && mirror.crew[slot].role === h.role && h.b.g === 0 && mirror.contract === this.contract;
    this.W = mirror; this.me = mirror.crew[slot]; this.seen = mirror.evN; this.contract = mirror.contract;
    this.adoptRole(this.me.role);
    this.ended = false; this.kickTried = 0;
    if (keep) {
      // the founder carries on from where they stood
      this.warp = this.me.warp; h.channel = -1; h.guise = 0;
      this.me.x = h.x; this.me.y = h.y; this.bolts = []; this.lines = []; this.zones = [];
      return;
    }
    this.inLimbo = false; this.hero.reset(); this.hero.hp = this.hero.maxHp; this.hero.inv = 1.5;
    this.sync(true);
  }
  adoptRole(role) {
    if (role === this.hero.role) return;
    this.hero = new Hero(role, { totem: this.o.totem || 0, hpMul: this.opts.hpMul });
    this.hero.god = this.opts.god; this.hero.dmgMul = this.opts.dmgMul;
  }
  // Carry the shared heist on alone after the link drops or the crew leaves.
  useLocal() {
    if (!this.shared) return;
    const M = this.W, prev = this.me, h = this.hero;
    const W = World.fromLedger(M, prev);
    this.world = W; this.W = W; this.me = W.crew[prev.slot]; this.seen = W.evN;
    this.bolts = []; this.lines = []; this.zones = []; h.channel = -1;
    if (W.phase >= PH.WON) { this.warp = this.me.warp; return; }
    if (this.inLimbo) { this.me.alive = false; this.me.limbo = true; this.me.fellX = this.fellX ?? prev.x; this.warp = this.me.warp; return; }
    if (W.phase === PH.KICK) { this.sync(true); return; }
    this.warp = this.me.warp;
    Object.assign(this.me, { x: h.x, y: h.y, g: h.b.g, maxHp: h.maxHp, hp: h.hp });
  }

  // ------------------------------------------------------------ frame
  update(dt, I = noInput()) {
    this.realDt = dt;
    let sdt = dt;
    if (!this.shared) {
      if (this.stop > 0) { this.stop -= dt; this.held = mergeHeld(this.held, I); return; }
      if (this.slow > 0) { this.slow -= dt; sdt = dt * T.perfectSlowScale; }
    }
    if (this.held) { I = mergeHeld(I, this.held); this.held = null; }
    this.time += sdt;
    const h = this.hero, W = this.W, m = this.me;

    if (W.phase >= PH.WON) {
      if (!this.shared) W.step(sdt);
      else W.advance(sdt);
      this.drain();
      if (!this.ended) { this.ended = true; this.ev('over', { won: W.phase === PH.WON }); }
      return;
    }

    if (this.inLimbo) this.stepLimbo(sdt, I);
    else this.stepHero(sdt, I);

    // report and advance the world
    if (!this.inLimbo) {
      const s = { warp: this.warp, x: h.x, y: h.y, g: h.b.g, face: h.face, st: h.channel >= 0 ? 'use' : h.st, act: this.act, actN: this.actN, hp: Math.ceil(h.hp), maxHp: h.maxHp };
      W.report(m, s);
    }
    if (this.shared) W.advance(sdt); else W.step(sdt);
    this.drain();
    this.sync(false);
    if (!this.inLimbo && m.ch < 0 && h.channel >= 0 && this.time - this.chT > (this.shared ? 0.6 : 0)) h.channel = -1;
  }

  env() {
    const lv = this.W.levels[this.me.lvl], l = this.me.lvl;
    const kick = this.W.phase === PH.KICK;
    const foes = (this._foes ||= []);
    foes.length = 0;
    for (const f of this.W.foes) if (f.lvl === l && f.st !== 'dead' && !(f.k === 'civ' && !f.aggro) && f.st !== 'hidden') foes.push(f);
    return this._env = Object.assign(this._env || {}, {
      S: lv.S, foes, gmul: kick && l > 0 ? T.freefallGravity : 1, autoRepeat: !!this.o.autoRepeat,
      isSafe: h => h.b.g === 0 && !roomAt(lv.L, h.x, h.y) && lv.S.blocked(h.x - 1.2, h.fy - 0.3, h.x - 1.1, h.fy - 0.05) && lv.S.blocked(h.x + 1.1, h.fy - 0.3, h.x + 1.2, h.fy - 0.05),
      canDrop: h => !lv.S.blocked(h.x - 0.3, h.fy - 0.2, h.x + 0.3, h.fy - 0.02),
    });
  }

  stepHero(dt, I) {
    const h = this.hero, W = this.W, m = this.me, lv = W.levels[m.lvl];
    const g = lv.gravAt(h.x, h.y);
    if (g !== h.b.g) { h.turnTo(lv.S, g); this.ev('turn', { g }); }
    const env = this.env();

    if (W.phase === PH.KICK) {
      // every action button is the kick now
      if ((I.useP || I.strikeP || I.jumpP || I.callP) && !m.kick) this.tryKick();
      I = { ...noInput(), x: I.x, y: I.y, dashP: I.dashP };
      // keep drifters near their mark
      const k = this.kickSpot();
      if (k && Math.abs(h.x - k.x) > 10) I.x = Math.sign(k.x - h.x);
      if (k && m.lvl > 0 && h.y > k.y + 9) I.y = -1;
      else if (k && m.lvl > 0 && h.y < k.y + 3.2 && !I.y) I.y = 0.45; // the fall lifts everyone off their feet
    }
    const chBefore = h.channel;
    h.update(dt, I, env);
    if (chBefore >= 0 && h.channel < 0) this.send({ k: 'stop' });

    for (const e of h.out.splice(0)) this.onHero(e);

    // pits
    if (h.st !== 'dead') for (const p of lv.L.pits) if (h.x > p.x0 && h.x < p.x1 && h.y < p.y) { this.rescue(); break; }
    if (h.y < lv.L.bounds.y0 - 40) this.rescue();

    // interactions
    this.near = h.st === 'dead' || W.phase !== PH.HEIST ? null : nearestUse(W, m, h.x, h.y);
    if (W.phase === PH.HEIST && h.st !== 'dead') {
      if (I.useP) {
        if (this.near && this.near.ok) {
          if (h.channel !== this.near.o.id) {
            h.channel = this.near.o.id; this.chT = this.time;
            this.send({ k: 'use', id: h.channel });
            if (this.near.o.type === 'cache') h.channel = -1;
            this.ev('use', { o: this.near.o });
          }
        } else if (this.near) this.ev('deny', { what: 'use', why: this.near.label });
        else this.ev('deny', { what: 'use' });
      }
      if (I.callP) this.tryCall(I);
    }
    this.callInfo = W.phase === PH.HEIST ? callKind(W, m.lvl, h.x, h.y) : null;

    // incoming fire
    this.stepHazards(dt, lv);

    if (h.st === 'dead' && h.stT > 1.1 && !this.fellSent) {
      this.fellSent = true; this.fellX = h.x; this.stats.falls++;
      this.send({ k: 'fell' });
      this.enterLimbo();
    }
  }
  kickSpot() {
    const L = this.W.levels[this.me.lvl].L;
    return this.me.lvl === 2 ? L.objs[L.kick] : L.anchor;
  }
  tryKick() {
    const K = this.W.kick;
    if (!K.n || this.kickTried === K.n) return;
    const off = this.W.t - K.at;
    if (off < -1.2) { this.ev('deny', { what: 'kick', why: 'Wait for the beat' }); return; }
    this.kickTried = K.n;
    this.stats.kicks++;
    this.send({ k: 'kick', off: Math.round(off * 1000) / 1000, n: K.n });
    this.ev('kickPress', { off });
  }
  tryCall(I) {
    const k = this.callInfo || callKind(this.W, this.me.lvl, this.hero.x, this.hero.y), lv = this.W.levels[this.me.lvl];
    if (!k) { this.ev('deny', { what: 'call', why: 'No one is dreaming above you' }); return; }
    const cd = k.kind === 'steady' ? lv.steadyCd : lv.callCd;
    if (cd > 0 || this.time - (this.callT ?? -9) < 0.4) { this.ev('deny', { what: 'call', why: 'The line is busy' }); return; }
    this.callT = this.time; this.stats.calls++;
    this.send({ k: 'call', g: k.kind === 'roll' ? (I.callG ?? k.g) : 0 });
  }
  rescue() {
    const h = this.hero, lv = this.W.levels[this.me.lvl];
    let s = h.safe;
    if (!s || s.g !== 0 || this.W.phase !== PH.HEIST && this.me.lvl === 2 && s.x < lv.L.arena.x0) {
      s = this.W.phase === PH.HEIST ? lv.L.start : { x: lv.L.arena.x1 - 3, y: lv.L.arena.y };
      if (this.W.phase === PH.HEIST) for (const c of lv.L.checks) if (c.x < h.x) s = c;
    }
    h.place(s.x, s.y, 0);
    h.inv = 1;
    if (!h.god && this.W.phase === PH.HEIST) { h.hp = Math.max(1, h.hp - 10); h.sinceHurt = 0; }
    this.ev('rescue');
  }
  onHero(e) {
    const h = this.hero;
    switch (e.type) {
      case 'swing': this.act = e.n; this.actN = (this.actN + 1) & 255; break;
      case 'dash': this.act = 3; this.actN = (this.actN + 1) & 255; break;
      case 'strike': {
        let any = false;
        for (const id of e.hits) {
          const f = this.W.foes.find(q => q.id === id); if (!f) continue;
          any = true;
          this.send({ k: 'hit', id, dmg: Math.round(e.dmg), push: e.push, n: e.n, sneak: e.sneak });
        }
        if (any) { e.hitAny = true; if (F.hitStop) this.stop = T.strikes[e.n].stopMs / 1000; }
        break;
      }
      case 'skill': this.act = 4; this.actN = (this.actN + 1) & 255; this.send({ k: 'skill', px: e.px, py: e.py }); break;
      case 'totem': this.act = 5; this.actN = (this.actN + 1) & 255; if (!this.inLimbo) this.send({ k: 'totem' }); break;
      case 'perfect':
        this.stats.perfects++; this.send({ k: 'perfect' });
        if (F.slowMo) this.slow = T.perfectSlowS;
        h.heal(5);
        break;
      case 'hurt': this.stats.hurt += e.dmg; if (F.hitStop) this.stop = 0.06; break;
      case 'down': this.cause = e.cause; this.fellSent = false; if (F.slowMo) this.slow = 0.6; break;
    }
    this.events.push(e);
  }

  stepHazards(dt, lv) {
    const h = this.hero;
    for (const p of this.bolts) {
      const s = p.v * dt;
      p.life -= dt;
      const wall = lv.S.ray(p.x, p.y, p.dx, p.dy, s);
      const seg = Math.min(s, wall);
      if (!p.spent && h.st !== 'dead' && segNear(p, seg, h.x, h.y, T.hurtHalfWM + 0.1)) {
        p.spent = true;
        if (h.hurt(p.dmg, p.x - p.dx * 3, p.y - p.dy * 3, p.cause)) { p.life = 0; continue; }
      }
      if (wall < s) { p.life = 0; this.ev('spark', { x: p.x + p.dx * wall, y: p.y + p.dy * wall }); }
      p.x += p.dx * s; p.y += p.dy * s;
    }
    if (this.bolts.length) this.bolts = this.bolts.filter(p => p.life > 0);
    for (const a of this.lines) {
      a.t += dt;
      const reach = Math.min(1, a.t / a.dur), x1 = a.x + (a.x1 - a.x) * reach;
      if (!a.done && touches({ ...a, x1 }, h.x, h.y)) { a.done = true; h.hurt(a.dmg, a.x, a.y, a.cause); }
    }
    if (this.lines.length) this.lines = this.lines.filter(a => a.t < a.dur);
    for (const z of this.zones) z.t += dt;
    if (this.zones.length) this.zones = this.zones.filter(z => z.t < z.wait + 0.1);
    for (const e of h.out.splice(0)) this.onHero(e);
  }

  drain() {
    const W = this.W, h = this.hero, me = this.me;
    for (const e of W.events) {
      if (e.n <= this.seen) continue;
      this.seen = e.n;
      const here = !this.inLimbo && e.l === me.lvl;
      switch (e.type) {
        case 'atk':
          if (!here || h.st === 'dead') break;
          if (e.kind === 'line') this.lines.push({ ...e, t: 0 });
          else if (touches(e, h.x, h.y)) h.hurt(e.dmg, e.x, e.y, e.cause);
          break;
        case 'bolt': if (here) this.bolts.push({ ...e }); break;
        case 'zone': if (here) this.zones.push({ ...e, t: 0 }); break;
        case 'steady': if (here && h.st !== 'dead') h.heal(e.heal); break;
        case 'kill':
          if (e.s === me.slot) { this.stats.kills++; if (F.hitStop && here) this.stop = Math.max(this.stop, (FOES[e.k].boss ? 250 : T.killStopMs) / 1000); }
          if (FOES[e.k].boss && here && F.slowMo) this.slow = 0.9;
          break;
        case 'group': if (here) h.unstick(W.levels[me.lvl].S); break;
        case 'done': if (e.s === me.slot) h.channel = -1; break;
        case 'back': if (e.s === me.slot) { this.inLimbo = false; h.reset(); h.hp = h.maxHp; h.inv = 2; this.warp = -1; } break;
        case 'kick': this.kickTried = 0; break;
      }
      this.events.push({ ...e, w: true, here, mine: e.s === me.slot });
    }
    for (const e of h.out.splice(0)) this.onHero(e);
  }

  // ------------------------------------------------------------ limbo
  enterLimbo() {
    const h = this.hero;
    this.inLimbo = true; this.limboT = 0; this.leaving = false;
    h.reset(); h.hp = h.maxHp; h.face = 1;
    h.place(this.limbo.L.start.x, this.limbo.L.start.y);
    this.bolts = []; this.lines = []; this.zones = []; this.near = null; this.callInfo = null;
    this.ev('limbo', { cause: this.cause });
  }
  stepLimbo(dt, I) {
    const h = this.hero, L = this.limbo.L;
    this.limboT += dt;
    h.update(dt, { ...I, skillP: false, useP: false, callP: false }, { S: this.limbo.S, foes: [], gmul: 1 });
    for (const e of h.out.splice(0)) { if (e.type === 'totem') this.ev('limboTotem'); this.events.push(e); }
    if (h.y < -6 && !this.leaving) {
      if (h.x > L.edge - 1) { this.leaving = true; this.leaveT = this.limboT; this.send({ k: 'back' }); this.ev('limboLeap'); }
      else { h.place(L.start.x + 14, 0); this.ev('rescue'); }
    }
    if (this.leaving && this.limboT - this.leaveT > 3) { this.leaveT = this.limboT; this.send({ k: 'back' }); }
    // nobody stays lost forever
    if (!this.leaving && this.limboT > 30) { this.leaving = true; this.leaveT = this.limboT; this.send({ k: 'back' }); }
  }
}

function mergeHeld(a, b) {
  if (!a) return { ...b };
  const o = { ...a };
  for (const k in b) if (k.endsWith('P') && b[k]) o[k] = true;
  return o;
}
export { PH };
