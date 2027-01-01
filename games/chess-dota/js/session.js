// A match as this browser sees it, simulated here or on the hub.
import { R, DT } from '../core/rules.js';
import { Sim, K, S } from '../core/sim.js';
import { Bots, LEVELS, skill } from '../core/bots.js';
import { ladderMatch } from '../core/ladder.js';
import { HEROES, val } from '../core/data.js';
import { makeView, apply, encode, makeLog, record, encodeCmd, packPose, MAX_BATCH, POSE, OPT } from '../core/wire.js';
import { findPath, lineClear, slideMove, nearestOpen, W, H } from '../core/map.js';
import { chooseGambit } from '../core/chess.js';
import { F, damp, clamp } from './tuning.js';

export const moveOf = h => (h.st & S.promo ? 'crowned' : HEROES[h.type].move);
export function castBlock(h, i) {
  const a = HEROES[h.type].abilities[i];
  if (h.dead) return 'You have fallen';
  if (!h.ranks[i]) return `Unlocks at level ${R.ultLevel}`;
  if (h.cds[i] > 0.05) return 'Not ready';
  if (h.mana < val(a.mana, h.ranks[i])) return 'Not enough mana';
  if (h.st & S.stun) return 'Stunned';
  return '';
}
export const hostile = (v, me, o) => o && !o.dead && o.team !== me.team && !(o.st & (S.gone | S.hidden)) && !(o.k >= K.tower && o.ward);
export function* foes(v, me) {
  for (const h of v.heroes) if (hostile(v, me, h)) yield h;
  for (const c of v.creeps.values()) if (hostile(v, me, c)) yield c;
  for (const t of v.towers) if (hostile(v, me, t)) yield t;
  for (const k of v.kings) if (hostile(v, me, k)) yield k;
}
export function reachTo(me, t) { return (t.k === K.king && t.checkers.includes(me.id) ? Math.max(me.range, R.checkReach) : me.range) + t.r; }
export function gambitFor(v, me, x, z, ax, az) {
  const ts = [];
  for (const o of foes(v, me)) if (o.k < K.tower && Math.abs(o.x - x) < 7 && Math.abs(o.z - z) < 7) ts.push({ x: o.x, z: o.z, hero: o.k === K.hero });
  return chooseGambit(moveOf(me), x, z, ax, az, ts);
}

class Session {
  constructor() { this.view = makeView(); this.me = 0; this.online = false; this.speed = 1; this.fresh = false; }
  get self() { return this.view.heroes[this.me]; }
  drain() { const e = this.view.events; this.view.events = []; return e; }
  nameOf(h) { return h.slot === this.me ? 'You' : null; }
  leave() {}
}

export class LocalSession extends Session {
  constructor(o = {}) {
    super();
    this.o = o; this.me = o.me ?? 0;
    const team = this.me < R.teamSize ? 0 : 1, picks = [];
    if (o.hero >= 0 && o.hero < HEROES.length) picks[this.me] = o.hero;
    if (o.picks) o.picks.forEach((p, i) => { picks[i] = p; });
    const level = o.level ?? 1, income = [1, 1], hpBonus = [1, 1];
    let levels = [1, 1], setup = { picks };
    if (o.stage >= 0) { const m = ladderMatch(o.stage, { team, picks, opening: o.opening, slot: this.me }); setup = m.sim; levels = m.levels.map(skill); }
    else { levels[1 - team] = level; levels[team] = Math.max(1, Math.min(2, level)); income[1 - team] = LEVELS[level].income; }
    if (o.assist) { hpBonus[team] = 1.4; income[team] = 1.3; }
    this.sim = new Sim({ seed: o.seed ?? ((Math.random() * 2 ** 31) | 0), ...setup, income, hpBonus, ...o.sim });
    this.bots = new Bots(this.sim, levels);
    this.log = makeLog(); this.acc = 0;
    const h = this.hero = this.sim.heroes[this.me];
    if (!o.spectate) {
      h.bot = false; h.auto = o.auto ?? true; h.autoBuy = !!o.autoBuy;
      if (o.pilot) { h.pilot = true; this.bots.brains[this.me].shop = o.pilot !== 'fight'; this.bots.brains[this.me].level = 2; }
    }
    this.snap();
  }
  snap() { record(this.log, this.sim, 4); apply(this.view, encode(this.sim, this.log), { all: true }); this.log.list.length = 0; this.fresh = true; }
  send(c) {
    const err = this.sim.cmd(this.me, c);
    if (!err && c.t === 'ping') this.bots.ping(this.me, c.i, c.x, c.z);
    this.dirty = true;
    return err;
  }
  tick() { this.bots.update(); this.sim.step(); record(this.log, this.sim, 40); }
  skip(sec) { const n = Math.round(sec / DT); for (let i = 0; i < n && this.sim.winner < 0; i++) { this.bots.update(); this.sim.step(); this.sim.events.length = 0; } this.log.list.length = 0; this.snap(); this.view.events.length = 0; }
  // Returns true when the view changed.
  update(dt) {
    this.acc += dt * this.speed;
    let n = 0;
    while (this.acc >= DT && n < 30) { this.acc -= DT; this.tick(); n++; }
    if (n >= 30) this.acc = 0;
    if (n || this.dirty) { this.dirty = false; this.snap(); return true; }
    return false;
  }
}

// Drives our own hero locally while the hub referees everything else.
export class Pilot {
  constructor() { this.x = 0; this.z = 0; this.face = 0; this.order = null; this.path = null; this.pi = 0; this.steer = null; this.moving = false; this.dash = null; this.repath = 0; this.epoch = -1; this.ox = 0; this.oz = 0; }
  place(x, z) { this.x = x; this.z = z; this.path = null; this.repath = 0; }
  route(x, z) { this.path = findPath(this.x, this.z, x, z); this.pi = 0; this.gx = x; this.gz = z; this.repath = 0.4; }
  walk(x, z, sp, dt) {
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz); if (d < 0.02) return true;
    const s = Math.min(d, sp * dt); slideMove(this, dx / d * s, dz / d * s); this.face = Math.atan2(dz, dx); this.moving = true;
    return d <= s + 0.02;
  }
  follow(sp, dt) {
    if (!this.path) return true;
    const x = this.path[this.pi], z = this.path[this.pi + 1], bx = this.x, bz = this.z;
    if (this.walk(x, z, sp, dt) || Math.hypot(x - this.x, z - this.z) < 0.12) { this.pi += 2; if (this.pi >= this.path.length) { this.path = null; return true; } }
    else if (bx === this.x && bz === this.z && dt > 0) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 0.3) { this.stuck = 0; this.x += (Math.floor(this.x) + 0.5 - this.x) * 0.5; this.z += (Math.floor(this.z) + 0.5 - this.z) * 0.5; this.route(this.gx, this.gz); } }
    return false;
  }
  // returns a command for the hub when the target changes
  step(v, me, dt, out) {
    this.moving = false;
    if (me.dead || me.st & (S.stun | S.gone) || me.recall > 0) return;
    const canMove = !(me.st & S.root), sp = me.speed;
    if (this.steer) { if (canMove) { slideMove(this, this.steer.x * sp * dt, this.steer.z * sp * dt); this.face = Math.atan2(this.steer.z, this.steer.x); this.moving = true; } return; }
    const o = this.order; if (!o) return;
    if (o.t === 'move') { if (!canMove) return; if (!this.path) this.route(o.x, o.z); if (this.follow(sp, dt)) this.order = null; return; }
    let t = o.id ? v.byId.get(o.id) : null;
    if (o.id && !hostile(v, me, t)) { t = null; o.id = 0; if (o.t === 'attack') { this.order = null; return; } }
    if (o.t === 'amove' && !t) {
      let bd = me.range + 3.5;
      for (const f of foes(v, me)) { if (f.k === K.neutral) continue; const d = Math.hypot(f.x - this.x, f.z - this.z) - f.r + (f.k >= K.tower ? 2 : 0); if (d < bd) { bd = d; t = f; } }
      if (t) { o.id = t.id; out({ t: 'attack', id: t.id }); }
    }
    if (t) {
      const d = Math.hypot(t.x - this.x, t.z - this.z);
      if (d <= reachTo(me, t)) { this.path = null; this.face = Math.atan2(t.z - this.z, t.x - this.x); return; }
      if (!canMove) return;
      this.repath -= dt;
      if (lineClear(this.x, this.z, t.x, t.z, 0.2)) { this.path = null; this.walk(t.x, t.z, sp, dt); }
      else { if (!this.path || (this.repath <= 0 && Math.hypot(this.gx - t.x, this.gz - t.z) > 1)) this.route(t.x, t.z); this.follow(sp, dt); }
      return;
    }
    if (o.t === 'amove' && canMove) { if (!this.path || this.gx !== o.x || this.gz !== o.z) this.route(o.x, o.z); if (this.follow(sp, dt)) this.order = null; }
  }
}

export class NetSession extends Session {
  constructor(link, seat, pick, opt) {
    super();
    this.online = true; this.link = link; this.seat = seat; this.pick = pick; this.opt = opt; this.me = -1;
    this.n = 0; this.queue = []; this.pilot = new Pilot(); this.sendT = 0; this.connected = true; this.names = new Map(); this.sinceSnap = 0; this.changed = false; this.over = null;
  }
  nameOf(h) { return h.slot === this.me ? 'You' : h.seat ? this.names.get(h.seat) || 'Guest' : null; }
  receive(m) {
    const v = this.view, prevMe = this.me;
    const before = v.serial;
    apply(v, m);
    this.next = m.nx || 0;
    const me = v.heroes.findIndex(h => h.seat === this.seat && !h.bot);
    if (before !== v.serial) { this.queue = []; this.changed = true; }
    if (me !== prevMe) { for (const h of v.heroes) h.local = false; this.changed = true; }
    this.me = me; this.fresh = true; this.sinceSnap = 0;
    if (me < 0) return;
    const h = v.heroes[me], P = this.pilot;
    this.n = Math.max(this.n, h.ack);
    this.queue = this.queue.filter(q => q.n > h.ack);
    const server = h.dead || h.pilot || h.dash || h.st & S.gone;
    if (before !== v.serial || me !== prevMe || P.epoch === -1) { P.place(h.x, h.z); P.face = h.face; P.order = P.steer = P.dash = null; P.epoch = h.epoch; P.ox = P.oz = 0; }
    if (P.dash && P.dash.predicted) {
      // keep our predicted dash until the hub has answered it
      if (h.ack >= P.dash.n && !h.dash && (P.dash.t >= P.dash.dur * 0.8 || Math.hypot(h.x - P.dash.tx, h.z - P.dash.tz) > 0.3)) {
        this.adopt(h, Math.hypot(h.x - P.x, h.z - P.z) > F.snapDist);
        if (h.target && !P.steer && !h.dead) P.order = { t: 'attack', id: h.target };
      }
    } else if (h.epoch !== P.epoch) {
      this.adopt(h, Math.hypot(h.x - P.x, h.z - P.z) > F.snapDist || h.dead);
      if (h.target && !server && !P.steer && (!P.order || P.order.t !== 'move')) P.order = { t: 'attack', id: h.target };
    }
    if (h.dead) { P.order = null; P.dash = null; }
    if (server && !(P.dash && P.dash.predicted)) { P.place(h.x, h.z); P.epoch = h.epoch; }
    // swallow the echo of a dash we already showed
    if (this.echo) v.events = v.events.filter(e => { if (e[0] === 'gambit' && e[1] === h.id && this.echo > 0) { this.echo--; return false; } return true; });
  }
  adopt(h, snap) {
    const P = this.pilot, ox = P.x + P.ox - h.x, oz = P.z + P.oz - h.z;
    P.place(h.x, h.z); P.epoch = h.epoch; P.dash = null;
    if (snap) P.ox = P.oz = 0; else { P.ox = ox; P.oz = oz; }
  }
  push(c) {
    const e = encodeCmd(c); if (!e) return 0;
    if (this.queue.length > 24) return 0;
    this.queue.push({ n: ++this.n, e }); this.urgent = true; return this.n;
  }
  send(c) {
    const h = this.self, P = this.pilot, v = this.view;
    if (!h) return 'Joining…';
    if (v.winner >= 0) return 'The match is over';
    if (!this.connected) return 'Reconnecting…';
    const wake = () => { if (h.pilot || h.recall > 0 || P.order?.id) this.push({ t: 'stop' }); };
    switch (c.t) {
      case 'move': {
        if (h.dead) return 'You have fallen';
        wake(); const p = nearestOpen(clamp(c.x, 0, W), clamp(c.z, 0, H));
        P.steer = null; P.order = { t: c.a ? 'amove' : 'move', x: p.x, z: p.z, id: 0 }; P.route(p.x, p.z); return '';
      }
      case 'attack': {
        if (h.dead) return 'You have fallen';
        const t = v.byId.get(c.id); if (!t || t.dead) return 'No target';
        if (t.k >= K.tower && t.ward) return t.k === K.king ? 'The King is warded. Topple an inner tower first' : 'Topple the outer tower first';
        P.steer = null; P.order = { t: 'attack', id: t.id }; P.path = null; this.push(c); return '';
      }
      case 'steer': {
        const l = Math.hypot(c.x, c.z);
        if (l < 0.05) { P.steer = null; return ''; }
        if (!P.steer) wake();
        P.steer = { x: c.x / Math.max(1, l), z: c.z / Math.max(1, l) }; P.order = null; P.path = null; return '';
      }
      case 'stop': P.order = P.path = P.steer = null; this.push(c); return '';
      case 'gambit': {
        if (h.dead) return 'You have fallen';
        if (P.dash || h.dash) return 'Busy';
        if (h.charges < 1) return 'Gambit recharging';
        if (h.st & S.root) return 'Pinned';
        if (h.st & S.stun) return 'Stunned';
        const mv = gambitFor(v, h, P.x, P.z, c.x, c.z);
        if (!mv) return 'No legal move that way';
        const n = this.push({ t: 'leap', i: mv.i, j: mv.j }); if (!n) return 'Busy';
        const tx = mv.i + 0.5, tz = mv.j + 0.5, d = Math.hypot(tx - P.x, tz - P.z);
        P.dash = { sx: P.x, sz: P.z, tx, tz, t: 0, dur: mv.leap ? R.leapSec + d * 0.03 : Math.max(0.12, d / (R.slideSpeed * (moveOf(h) === 'rook' ? 0.9 : 1))), leap: !!mv.leap, predicted: true, n };
        P.face = Math.atan2(tz - P.z, tx - P.x); if (P.order && P.order.t !== 'attack') P.order = null; P.path = null;
        h.charges--; this.echo = (this.echo || 0) + 1; this.echoT = 1.5;
        v.events.push(['gambit', h.id, P.x, P.z, tx, tz, mv.leap ? 1 : 0]); this.fresh = true;
        return '';
      }
      case 'cast': { const why = castBlock(h, c.i); if (why && !(why === 'Not ready' && h.cds[c.i] < 0.3)) return why; this.push(c); return ''; }
      case 'recall': if (h.recallCd > 0) return 'Recall is recharging'; P.order = P.path = P.steer = null; this.push(c); return '';
      case 'auto': this.opt = c.i ? this.opt & ~OPT.manual : this.opt | OPT.manual; break;
      case 'autobuy': this.opt = c.i ? this.opt | OPT.autobuy : this.opt & ~OPT.autobuy; break;
    }
    this.push(c); return '';
  }
  update(dt) {
    const v = this.view, h = this.self, P = this.pilot;
    this.sinceSnap += dt;
    if (this.echo && (this.echoT -= dt) <= 0) this.echo = 0;
    if (h) {
      for (let i = 0; i < 4; i++) if (h.cds[i] > 0) h.cds[i] = Math.max(0, h.cds[i] - dt);
      if (P.dash) {
        const D = P.dash; D.t += dt; const k = Math.min(1, D.t / D.dur);
        P.x = D.sx + (D.tx - D.sx) * k; P.z = D.sz + (D.tz - D.sz) * k; P.moving = false;
        if (D.t > D.dur + 1.2) this.adopt(h, false);
      } else if (!(h.dash || h.pilot || h.dead)) {
        if (v.winner < 0) P.step(v, h, dt, c => this.push(c));
        // drift correction if the hub disagrees for long
        const err = Math.hypot(h.x - P.x, h.z - P.z);
        if (!P.moving && err > 1.2 && h.epoch === P.epoch) { this.drift = (this.drift || 0) + dt; if (this.drift > 1) { this.drift = 0; this.adopt(h, err > F.snapDist); } } else this.drift = 0;
      }
      const k = damp(F.correctK, dt); P.ox -= P.ox * k; P.oz -= P.oz * k;
      const own = !(h.dead || h.pilot || h.st & S.gone) && (!h.dash || P.dash);
      h.local = !!own; h.lx = P.x + P.ox; h.lz = P.z + P.oz; h.lmoving = P.moving; h.ldash = P.dash && P.dash.t < P.dash.dur ? P.dash : null;
      h.lface = P.moving || P.dash || !h.target ? P.face : h.face;
      if (!P.moving && !P.dash && h.target) P.face = h.face;
    }
    this.sendT -= dt * 1000;
    if (this.sendT <= 0 || (this.urgent && this.sendT < F.sendMs - 30)) { this.sendT = F.sendMs; this.flush(); }
    const f = this.fresh; this.fresh = false;
    if (f && v.tick === this.shown) v.gap = 0;
    if (f) this.shown = v.tick;
    return f;
  }
  flush(force) {
    const h = this.self, P = this.pilot;
    const batch = [];
    let size = 90;
    for (const q of this.queue) { const l = JSON.stringify(q.e).length + 1; if (batch.length >= MAX_BATCH || size + l > 250) break; batch.push(q); size += l; }
    const n = batch.length ? batch[batch.length - 1].n : this.n - this.queue.length;
    const idle = !P.order || P.order.t === 'hold';
    const x = P.dash ? P.dash.sx : P.x, z = P.dash ? P.dash.sz : P.z;
    const pkt = { r: this.view.serial < 0 ? 0 : this.view.serial, h: this.pick, o: this.opt, n: Math.max(0, n), p: packPose(x, z, P.face, Math.max(0, P.epoch), (P.moving ? POSE.moving : 0) | (idle && !P.steer ? POSE.idle : 0)), c: batch.map(q => q.e) };
    const key = JSON.stringify(pkt);
    this.beat = (this.beat || 0) + 1;
    if (!force && key === this.lastKey && !(this.link.heartbeat && this.beat % 2 === 0) && this.beat % 10) return;
    if (this.link.send(pkt)) { this.lastKey = key; this.urgent = false; }
  }
  leave() { this.link.leave(); }
}
