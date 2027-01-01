// One match in play: turns intent into orders and events into feedback.
import { F, clamp, damp, Buffer } from './tuning.js';
import { HEROES, ITEMS, ITEM, UNITS, BOT_NAMES, TEAMS, PINGS } from '../core/data.js';
import { W, H, LANE_NAMES, blockedCell } from '../core/map.js';
import { K, S, INC_KINDS } from '../core/sim.js';
import { drainOf } from '../core/wire.js';
import { LADDER } from '../core/ladder.js';
import { R } from '../core/rules.js';
import { gambitMoves, courtControl } from '../core/chess.js';
import { castBlock, foes, hostile, gambitFor, moveOf } from './session.js';
import { D, HERO_COL } from './scene.js';

const EXTRA = ['regalia', 'colossus', 'vorpal', 'orrery', 'aegisplate', 'hourglass'];
export const secs = n => `${n < 0 ? '−' : '+'}${+Math.abs(n).toFixed(1)}s`;
const MULTI = ['', '', 'Double Capture', 'Triple Capture', 'Ultra Capture', 'Rampage!'];

export class Game {
  constructor(app, session, meta = {}) {
    this.app = app; this.s = session; this.v = session.view; this.sc = app.scene; this.meta = meta;
    this.me = session.me; this.team = this.v.heroes[this.me].team;
    this.aim = null; // { i, x, z } while aiming an ability (i = 4 for gambit)
    this.cursor = null; this.buffer = new Buffer(); this.clock = 0;
    this.over = false; this.endT = 0; this.heat = 0; this.streak = 0; this.streakT = -9;
    this.free = null; this.owned = new Set(); this.stats = { moves: 0, casts: 0, gambits: 0, buys: 0, attacks: 0 };
    this.idleT = 0; this.lastRefuse = 0; this.steer = null; this.deathBy = ''; this.alertT = {}; this.serial = this.v.serial;
    this.resetClock();
    this.sc.reset(this.v, this.me);
    this.sc.fogOn = !!app.prefs.fog && !meta.noFog;
    this.sc.onSound = (n, x, z, v, o) => this.hear(n, x, z, v, o);
    const portrait = innerHeight > innerWidth;
    this.sc.cam.tdist = this.sc.cam.dist = portrait ? F.camPortraitDist : F.camDist;
    this.center(true);
  }
  get self() { return this.v.heroes[this.me]; }
  get rival() { return LADDER[this.v.stage] || null; }
  resetClock() { this.shownClock = [...this.v.clock]; this.joinedAt = this.v.t; this.tickAt = -1; this.warned = false; this.incStreak = 0; this.incT = -9; this.gained = 0; }
  // Smoothly running clocks between snapshots.
  runClock(dt) {
    const v = this.v, k = this.s.online ? 1 : this.s.speed;
    for (let i = 0; i < 2; i++) {
      const want = v.clock[i], rate = drainOf(v, i) * k;
      let c = this.shownClock[i] - dt * rate;
      if (v.winner >= 0 || Math.abs(want - c) > 30) c = want;
      else if (want - c > 0.6) c += (want - c) * damp(F.clockRollK, dt);
      else if (Math.abs(want - c) > 0.25 || !rate) c += (want - c) * damp(8, dt);
      this.shownClock[i] = Math.max(0, c);
    }
    if (this.over || !v.ticking) return;
    const mine = v.clock[this.team], hud = this.app.hud;
    if (mine <= F.clockWarnSec && !this.warned && v.troubleSec > F.clockWarnSec) { this.warned = true; this.sfx('lowtime', { vip: true }); this.buzz([60, 50, 60]); hud.banner(`${F.clockWarnSec} seconds`, 'Win now or earn time back', 'check', 1.8); hud.caption(`${F.clockWarnSec} seconds left on your clock`); }
    else if (mine > F.clockWarnSec + 8) this.warned = false;
    const sec = Math.ceil(mine);
    if (sec !== this.tickAt) {
      if (F.on.clockTicks && sec <= F.clockTickSec && sec > 0 && this.tickAt > sec) { this.sfx('tock', { vip: true, step: sec + (sec <= 5 ? 10 : 0) }); hud.pulse(0); if (sec <= 5) this.buzz(25); }
      this.tickAt = sec;
    }
  }
  get def() { return HEROES[this.self.type]; }
  get pos() { const h = this.self; return h.local ? { x: h.lx, z: h.lz } : { x: h.x, z: h.z }; }
  name(h) { return this.s.nameOf(h) || BOT_NAMES[h.name % BOT_NAMES.length]; }
  label(id) { const o = this.v.byId.get(id); if (!o) return 'the board'; return o.k === K.hero ? `${this.name(o)}` : o.k === K.king ? `The ${TEAMS[o.team].short} King` : o.k === K.tower ? `${TEAMS[o.team].short} Tower` : UNITS[o.type].name; }

  hear(n, x, z, v = 1) {
    const c = this.sc.cam, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), range = F.hearRange * (c.free ? 1.8 : 1);
    if (d > range) return;
    const k = 1 - (d / range) ** 2, side = Math.cos(c.yaw) * dx - Math.sin(c.yaw) * dz;
    this.app.audio.play(n, { v: v * k, pan: clamp(side / 12, -0.8, 0.8) });
  }
  sfx(n, o) { this.app.audio.play(n, o); }
  buzz(ms) { if (F.on.haptics && this.app.prefs.haptics && this.app.touch) try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }

  // ------------------------------------------------------------ orders
  refuse(msg, slot) {
    if (!msg) return false;
    if (this.clock - this.lastRefuse > 0.25) { this.lastRefuse = this.clock; this.sfx('refuse'); this.app.hud.toast(msg); }
    if (slot !== undefined) this.app.hud.nudge(slot);
    return false;
  }
  order(c, slot) {
    if (this.over) return false;
    this.idleT = 0;
    const err = this.s.send(c);
    if (err) return this.refuse(err, slot);
    return true;
  }
  moveTo(x, z, attack = false, quiet = false) {
    if (this.self.dead) return this.lookAt(x, z);
    if (!this.order({ t: 'move', x, z, a: attack })) return;
    this.stats.moves++; this.steer = null; this.target = 0;
    if (!quiet) { this.marker(x, z, attack ? this.sc.pc.foe : this.sc.pc.self); this.sfx('move'); }
  }
  attack(o) {
    if (!this.order({ t: 'attack', id: o.id })) return;
    this.stats.attacks++; this.steer = null; this.target = o.id;
    this.marker(o.x, o.z, this.sc.pc.foe); this.sfx('order');
  }
  marker(x, z, c) { this.sc.fx.ring(x, z, 0.9, 0.15, c, F.markerSec * 0.8, { w: 0.1 }); this.sc.fx.ring(x, z, 0.5, 0.1, c, F.markerSec, { delay: 0.08, w: 0.08 }); }
  // Primary click on the world.
  command(sx, sy, { attack = false, touch = false } = {}) {
    const g = this.sc.toGround(sx, sy);
    if (this.self.dead) { this.lookAt(g.x, g.z); return; }
    const o = this.pick(sx, sy, touch ? F.touchPickPadPx : F.pickPadPx);
    if (o) { this.attack(o); return; }
    this.moveTo(g.x, g.z, attack);
  }
  pick(sx, sy, pad, filter) {
    let best = null, bs = 1e9; const p = {}, q = {};
    for (const e of this.sc.ents.values()) {
      const o = e.o;
      if (o.dead || o.team === this.team || !e.seen || o.st & (S.gone | S.hidden)) continue;
      if (filter && !filter(o)) continue;
      this.sc.toScreen(e.x, e.y || 0, e.z, p); this.sc.toScreen(e.x, e.top || 1.5, e.z, q);
      if (!p.vis) continue;
      const hgt = Math.max(10, p.y - q.y), half = Math.max(12, hgt * (o.k >= K.tower ? 0.3 : 0.38));
      const cx = (p.x + q.x) / 2, dx = Math.max(0, Math.abs(sx - cx) - half), dy = sy < q.y ? q.y - sy : sy > p.y ? sy - p.y : 0, d = Math.hypot(dx, dy);
      if (d > pad) continue;
      const s = d + Math.hypot(sx - cx, sy - (p.y + q.y) / 2) * 0.3 + (o.k === K.hero ? -25 : o.k >= K.tower ? 15 : 0) + (o.ward ? 40 : 0);
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }
  setSteer(x, z) {
    const on = Math.hypot(x, z) > 0.05;
    if (!on) { if (this.steer) { this.steer = null; this.s.send({ t: 'steer', x: 0, z: 0 }); } return; }
    if (this.self.dead || this.over) { if (this.self.dead) this.pan(x * 0.3, z * 0.3); return; }
    if (!this.steer || Math.abs(this.steer.x - x) + Math.abs(this.steer.z - z) > 0.04 || this.clock - this.steerT > 0.5) {
      this.steer = { x, z }; this.steerT = this.clock; this.target = 0; this.idleT = 0;
      if (!this.wasSteer) this.stats.moves++;
      this.s.send({ t: 'steer', x, z });
    }
    this.wasSteer = true;
  }
  endSteer() { this.wasSteer = false; this.setSteer(0, 0); }

  nearestFoe(range, { heroes = true, x, z, structs = true, neutrals = true } = {}) {
    const me = this.self, p = this.pos; x ??= p.x; z ??= p.z;
    let best = null, bs = 1e9;
    for (const o of foes(this.v, me)) {
      if ((!structs && o.k >= K.tower) || (!neutrals && o.k === K.neutral)) continue;
      const e = this.sc.ents.get(o.id); if (e && !e.seen) continue;
      const d = Math.hypot(o.x - x, o.z - z) - o.r; if (d > range) continue;
      let s = d + (o.k === K.hero ? (heroes ? -4 - (1 - o.hp / o.max) * 2 : 2) : o.k >= K.tower ? 3 : o.k === K.neutral ? 1.5 : 0);
      if (o.k === K.creep && o.hp <= me.atk * 1.1) s -= 2.5;
      if (s < bs) { bs = s; best = o; }
    }
    return best;
  }
  attackNearest(prefer = 'hero') {
    const me = this.self; if (me.dead) return;
    const cur = this.v.byId.get(this.target);
    if (cur && hostile(this.v, me, cur) && Math.hypot(cur.x - this.pos.x, cur.z - this.pos.z) < me.range + 3 && (prefer !== 'hero' || cur.k === K.hero)) { if (this.steer) { this.steer = null; this.order({ t: 'attack', id: cur.id }); } return; }
    let o = null;
    if (prefer === 'creep') { let bs = 1e9; for (const f of foes(this.v, me)) { if (f.k === K.hero) continue; const d = Math.hypot(f.x - this.pos.x, f.z - this.pos.z); if (d > me.range + 4) continue; const s = f.hp / f.max * 3 + d * 0.3 + (f.k >= K.tower ? 2 : 0); if (s < bs) { bs = s; o = f; } } }
    o ||= this.nearestFoe(me.range + 4.5);
    if (!o) { this.refuse('No foe in reach'); return; }
    this.attack(o);
  }
  stop() { this.aim = null; this.target = 0; this.steer = null; this.buffer.clear(); if (!this.self.dead) this.order({ t: 'stop' }); }

  // ------------------------------------------------------------ abilities
  ability(i) { return i === 4 ? { id: 'gambit', name: this.def.gambit.name, aim: 'gambit', range: 5 } : this.def.abilities[i]; }
  blocked(i) {
    const h = this.self;
    if (i < 4) return castBlock(h, i);
    if (h.dead) return 'You have fallen';
    if (h.charges < 1) return 'Gambit recharging';
    if (h.st & S.root) return 'Pinned';
    if (h.st & S.stun) return 'Stunned';
    return '';
  }
  // Choose a sensible target when none is given.
  autoAim(i) {
    const h = this.self, p = this.pos, a = this.ability(i), e = this.sc.ents.get(h.id);
    const face = this.steer ? Math.atan2(this.steer.z, this.steer.x) : e ? e.face : h.face;
    const ahead = (d = 4) => ({ x: p.x + Math.cos(face) * d, z: p.z + Math.sin(face) * d });
    const assist = F.on.aimAssist && this.app.prefs.assistAim;
    if (i === 4) {
      if (this.steer || !assist) {
        // a foe inside the steering cone is fair game
        if (assist) { let best = null, bs = 1e9; for (const o of foes(this.v, h)) { if (o.k !== K.hero) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d > 5.5 || d < 1) continue; let da = Math.abs(Math.atan2(o.z - p.z, o.x - p.x) - face) % (Math.PI * 2); if (da > Math.PI) da = Math.PI * 2 - da; if (da < F.assistConeDeg * Math.PI / 360 && d < bs) { bs = d; best = o; } } if (best) return { x: best.x, z: best.z }; }
        return ahead(5);
      }
      const t = (this.def.melee && this.nearestFoe(5.5, { structs: false, neutrals: false }));
      return t && Math.hypot(t.x - p.x, t.z - p.z) > 1.5 ? { x: t.x, z: t.z } : ahead(4.5);
    }
    if (a.id === 'castle') {
      let best = null; for (const o of this.v.heroes) if (o !== h && o.team === h.team && !o.dead && Math.hypot(o.x - p.x, o.z - p.z) < a.range && (!best || o.hp / o.max < best.hp / best.max)) best = o;
      return best && best.hp < best.max * 0.8 ? { x: best.x, z: best.z } : { x: p.x, z: p.z };
    }
    if (a.aim === 'self') return { x: p.x, z: p.z };
    const lock = this.v.byId.get(this.target || h.target);
    let t = lock && hostile(this.v, h, lock) && lock.k < K.tower && Math.hypot(lock.x - p.x, lock.z - p.z) < a.range + 1.5 ? lock : null;
    const near = this.nearestFoe(a.range + (a.radius || 0) * 0.5 + 0.5, { structs: false });
    if (!t || (near && near.k === K.hero && t.k !== K.hero)) t = near || t;
    if (!t) return ahead(Math.min(a.range, 4));
    let x = t.x, z = t.z;
    if (assist && t.st & S.moving) { const lead = (a.delay || 0.25) * 2.2; x += Math.cos(t.face) * lead; z += Math.sin(t.face) * lead; }
    return { x, z };
  }
  use(i, at) {
    if (this.over) return false;
    const why = this.blocked(i), h = this.self;
    if (why) {
      // An early press is held briefly instead of being dropped.
      if (F.on.buffer && ((why === 'Not ready' && h.cds[i] * 1000 <= F.bufferMs) || (why === 'Gambit recharging' && h.charge > 0.94))) { this.buffer.push({ i, at }, this.clock * 1000); return false; }
      if (why === 'Stunned') this.buffer.push({ i, at }, this.clock * 1000);
      return this.refuse(why, i);
    }
    const a = this.ability(i), p = at || this.autoAim(i);
    this.aim = null;
    if (i === 4) {
      const r = this.s.send({ t: 'gambit', x: p.x, z: p.z });
      if (r === 'Busy') { this.buffer.push({ i, at }, this.clock * 1000); return false; }
      if (r) return this.refuse(r, i);
      this.stats.gambits++; this.idleT = 0; this.buzz(15);
      if (this.steer) this.steerT = -1;
      return true;
    }
    // Pre-check refusals the hub would otherwise swallow.
    if (this.s.online) {
      const me = this.pos, any = (x, z, r) => { for (const o of foes(this.v, h)) if (o.k < K.tower && Math.hypot(o.x - x, o.z - z) <= r + o.r) return true; return false; };
      if (a.id === 'fork' && !any(me.x, me.z, a.radius)) return this.refuse('No foes in reach', i);
      if (a.id === 'nightrider') { let dx = p.x - me.x, dz = p.z - me.z; const d = Math.hypot(dx, dz); if (d > a.range) { dx *= a.range / d; dz *= a.range / d; } if (!any(me.x + dx, me.z + dz, a.radius + 1)) return this.refuse('No foes there', i); }
    }
    if (!this.order({ t: 'cast', i, x: p.x, z: p.z }, i)) return false;
    this.stats.casts++; this.app.hud.fired(i); this.buzz(i === 3 ? 40 : 12);
    const e = this.sc.ents.get(h.id); if (e && this.s.online) { e.cast = 1; if (a.aim !== 'self') this.sc.fx.ring(e.x, e.z, 0.2, 1, HERO_COL[h.type], 0.2); }
    return true;
  }
  actives() { return this.self.items.map((it, s) => ({ it, s })).filter(o => ITEMS[o.it].active); }
  useItem(slot) { const it = ITEMS[this.self.items[slot]]; if (!it) return; if (!it.active) { this.app.hud.toast(`${it.name}: ${it.text}`); return; } this.order({ t: 'use', i: slot }); }
  useActive(n) { const a = this.actives()[n]; if (a) this.useItem(a.s); else this.refuse('No usable item'); }
  recommend() {
    const h = this.self; for (const i of h.items) this.owned.add(i);
    for (const id of [...this.def.items, ...EXTRA]) { const it = ITEM[id]; if (!this.owned.has(it.i)) return it.i; }
    return -1;
  }
  buy(i) {
    const h = this.self, it = ITEMS[i]; if (!it) return false;
    if (h.gold < it.cost) return this.refuse(`Need ${it.cost - h.gold} more gold`);
    if (!it.consumable && h.items.includes(i)) return this.refuse('Already owned');
    if (h.items.length >= R.maxItems) {
      // make room by selling the cheapest lesser item
      let s = -1; h.items.forEach((k, n) => { if (ITEMS[k].cost < it.cost && (s < 0 || ITEMS[k].cost < ITEMS[h.items[s]].cost)) s = n; });
      if (s < 0 || it.consumable) return this.refuse('Inventory full. Sell something first');
      this.app.hud.toast(`Sold ${ITEMS[h.items[s]].name} to make room`);
      this.s.send({ t: 'sell', i: s });
    }
    if (!this.order({ t: 'buy', i })) return false;
    this.owned.add(i); this.stats.buys++; return true;
  }
  quickBuy() { const i = this.recommend(); if (i < 0) return this.refuse('Your build is complete'); return this.buy(i); }
  recall() { if (this.order({ t: 'recall' }, 5)) { this.steer = null; this.target = 0; } }
  ping(kind, x, z) { if (this.order({ t: 'ping', i: kind, x, z })) this.stats.pings = (this.stats.pings || 0) + 1; }

  // ------------------------------------------------------------ camera
  center(snap) { this.free = null; const p = this.pos; if (snap) { this.sc.cam.x = p.x; this.sc.cam.z = p.z; } }
  lookAt(x, z) { this.free = { x: clamp(x, 0, W), z: clamp(z, 0, H) }; }
  pan(dx, dz) { const c = this.free || (this.free = { x: this.sc.cam.x, z: this.sc.cam.z }); c.x = clamp(c.x + dx, 0, W); c.z = clamp(c.z + dz, 0, H); }
  zoom(k) { this.sc.cam.tdist = clamp(this.sc.cam.tdist * k, F.camMinDist, F.camMaxDist); }

  // ------------------------------------------------------------ frame
  update(dt) {
    this.clock += dt;
    let sdt = dt;
    if (this.over) {
      this.endT += dt;
      if (F.on.slowmo && this.endT < F.slowmoSec && !this.meta.quick) sdt = dt * (F.slowmoScale + (1 - F.slowmoScale) * (this.endT / F.slowmoSec) ** 2);
    }
    if (this.s.update(dt)) {
      if (this.s.online && (this.s.changed || this.s.me !== this.me)) {
        this.s.changed = false;
        if (this.s.me >= 0) { this.rebind(); }
      }
      this.sc.sync(this.v);
      for (const e of this.s.drain()) { this.sc.event(e); this.onEvent(e); }
    }
    const h = this.self;
    if (this.v.winner >= 0 && !this.over) this.finish();
    this.runClock(dt);
    // buffered press
    const now = this.clock * 1000, b = this.buffer.peek(now);
    if (b && !this.blocked(b.i) && !(h.dash || h.ldash)) { this.buffer.clear(); this.use(b.i, b.at); }
    if (h.dead) { this.buffer.clear(); this.aim = null; this.steer = null; }
    if (this.target && !hostile(this.v, h, this.v.byId.get(this.target))) this.target = 0;
    this.idleT += dt;
    this.heat = Math.max(0, this.heat - dt * 0.08);

    // camera
    const C = this.sc.cam, e = this.sc.ents.get(h.id);
    if (!C.free && e) {
      let tx, tz;
      if (this.over && this.endAt) { tx = this.endAt.x; tz = this.endAt.z; C.tdist = 17; }
      else if (this.free) { tx = this.free.x; tz = this.free.z; }
      else if (h.dead) { const f = this.follow && this.sc.ents.get(this.follow); tx = f && !f.dead ? f.x : C.x; tz = f && !f.dead ? f.z : C.z; }
      else {
        let lx = 0, lz = 0;
        if (F.on.lookahead) { const k = e.mv; lx = Math.cos(e.face) * F.camLookahead * k; lz = Math.sin(e.face) * F.camLookahead * k; }
        // keep the hero a little above the HUD
        const [ux, uz] = this.sc.dirToWorld(0, 1), tall = innerHeight > innerWidth, bias = tall ? 1.2 : this.app.touch ? 0.6 : 1.3;
        C.lx += (lx - C.lx) * damp(F.camLookaheadK, dt); C.lz += (lz - C.lz) * damp(F.camLookaheadK, dt);
        tx = e.x + C.lx + ux * bias; const edge = 5; tz = clamp(e.z + C.lz + uz * bias, edge, H - edge);
      }
      const k = damp(this.over ? 2.5 : F.camFollowK, dt);
      if (Math.hypot(tx - C.x, tz - C.z) > 25 && !this.free) { C.x = tx; C.z = tz; } else { C.x += (tx - C.x) * k; C.z += (tz - C.z) * k; }
    }
    this.sc.ui.target = this.target || (h.target && !h.dead ? h.target : 0);
    this.drawIntent();
    if (this.over && !this.shown && this.endT > (this.meta.quick ? 0.6 : F.endDelaySec)) { this.shown = true; this.app.finish(this); }
    return sdt;
  }
  rebind() {
    const fresh = this.v.serial !== this.serial;
    this.serial = this.v.serial; this.me = this.s.me; this.team = this.self.team;
    this.resetClock(); this.endAt = null;
    this.over = false; this.shown = false; this.endT = 0; this.owned.clear(); this.aim = null; this.target = 0; this.steer = null; this.free = null;
    this.sc.reset(this.v, this.me); this.sc.cam.tdist = innerHeight > innerWidth ? F.camPortraitDist : F.camDist;
    this.center(true);
    this.app.rebound?.(this, fresh);
  }

  drawIntent() {
    const h = this.self, fx = this.sc.fx;
    if (h.dead || this.over || this.meta.clean) return;
    const e = this.sc.ents.get(h.id); if (!e) return;
    const p = this.pos, col = HERO_COL[h.type], y = 0.1;
    // legal gambit squares
    const aimingG = this.aim && this.aim.i === 4;
    if ((aimingG || (this.app.prefs.tiles && F.on.threatTiles)) && h.charges > 0 && !h.dash && !h.ldash) {
      const key = `${Math.floor(p.x)},${Math.floor(p.z)},${moveOf(h)}`;
      if (key !== this.mvKey) { this.mvKey = key; this.moves = gambitMoves(moveOf(h), Math.floor(p.x), Math.floor(p.z)); }
      for (const m of this.moves) {
        if (aimingG) fx.dec.add(D.tile, m.i + 0.5, y, m.j + 0.5, 0.46, 0.46, 0, col, 0.55, 0.35, 1.4);
        else fx.dec.add(D.disc, m.i + 0.5, y, m.j + 0.5, 0.16, 0.16, 0, col, 0.55, 0, 1.6);
        if (!aimingG) fx.dark.add(D.disc, m.i + 0.5, y - 0.01, m.j + 0.5, 0.2, 0.2, 0, [0, 0, 0], 0.25);
      }
    }
    // where to stand to give check
    const king = this.v.kings[1 - this.team];
    if (king.exposed && !king.dead && Math.hypot(king.x - p.x, king.z - p.z) < 11 && !king.checkers.includes(h.id)) {
      const key = `${king.ci},${king.cj},${moveOf(h)},${Math.floor(p.x / 2)},${Math.floor(p.z / 2)}`;
      if (key !== this.ckKey || !this.ckSpots) {
        this.ckKey = key; this.ckSpots = [];
        for (let j = king.cj - 4; j <= king.cj + 4; j++) for (let i = king.ci - 4; i <= king.ci + 4; i++) {
          if ((i === king.ci && j === king.cj) || blockedCell(i, j)) continue;
          if (Math.hypot(i - king.ci, j - king.cj) > Math.max(h.range, R.checkReach) + king.r) continue;
          if (courtControl(moveOf(h), i, j, h.team).some(([a, b]) => a === king.ci && b === king.cj)) this.ckSpots.push([i, j, Math.hypot(i + 0.5 - p.x, j + 0.5 - p.z)]);
        }
        this.ckSpots.sort((a, b) => a[2] - b[2]); this.ckSpots.length = Math.min(this.ckSpots.length, 5);
      }
      const pulse = 0.6 + Math.sin(this.clock * 5) * 0.3;
      for (const [i, j] of this.ckSpots) { fx.dec.add(D.tile, i + 0.5, y + 0.02, j + 0.5, 0.46, 0.46, 0, [1, 0.8, 0.3], pulse, 0.5, 2); fx.dec.add(D.target, i + 0.5, y + 0.03, j + 0.5, 0.4, 0.4, 0, [1, 0.85, 0.4], pulse, 0, 2); }
    } else this.ckSpots = null;

    if (!this.aim) return;
    const { i, x, z } = this.aim, a = this.ability(i);
    let dx = x - e.x, dz = z - e.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const ang = Math.atan2(dz, dx);
    const c = [0.75, 0.9, 1];
    if (i === 4) {
      const m = gambitFor(this.v, h, p.x, p.z, x, z);
      if (m) {
        const tx = m.i + 0.5, tz = m.j + 0.5, cc = m.cap ? this.sc.pc.foe : [0.6, 1, 0.7];
        fx.dec.add(D.tile, tx, y + 0.02, tz, 0.5, 0.5, 0, cc, 1, 1, 2.2);
        const l = Math.hypot(tx - e.x, tz - e.z); fx.dec.add(D.arrow, (tx + e.x) / 2, y + 0.02, (tz + e.z) / 2, l / 2, 0.3, Math.atan2(tz - e.z, tx - e.x), cc, 0.9, 0, 2);
        if (m.cap) fx.dec.add(D.target, tx, y + 0.03, tz, 1.2, 1.2, 0, cc, 1, 0, 2);
      }
      return;
    }
    if (a.range) fx.dec.add(D.ring, e.x, y, e.z, a.range, a.range, 0, c, 0.5, 0.012, 1.5);
    if (a.aim === 'dir') fx.dec.add(D.teleStrip, e.x + dx * a.range / 2, y, e.z + dz * a.range / 2, a.range / 2, a.width, ang, c, 0.9, 1, 1.6);
    else if (a.aim === 'point') {
      const r = Math.min(d, a.range), tx = e.x + dx * r, tz = e.z + dz * r;
      if (a.id === 'greekgift') for (const [u, w] of [[1, 1], [1, -1]]) fx.dec.add(D.teleStrip, tx, y, tz, a.radius, a.width, Math.atan2(w, u), c, 0.9, -1, 1.6);
      else fx.dec.add(D.tele, tx, y, tz, a.radius, a.radius, 0, c, 0.9, 1, 1.6);
    }
  }

  // ------------------------------------------------------------ feedback
  once(key, sec) { if (this.clock - (this.alertT[key] ?? -99) < sec) return false; this.alertT[key] = this.clock; return true; }
  onEvent([type, a, b, c, d, e5, f6]) {
    const hud = this.app.hud, v = this.v, me = this.self, H_ = id => { const o = v.byId.get(id); return o && o.k === K.hero ? o : null; };
    switch (type) {
      case 'hit': { const t = v.byId.get(a), s = v.byId.get(c); if (t === me) { this.heat = Math.min(1, this.heat + 0.05); if (s && s.k === K.hero) this.heat = Math.min(1, this.heat + 0.1); if (b > me.max * 0.06) { hud.hurt(); this.buzz(20); } if (s && s.k === K.tower && this.once('towerfire', 8)) hud.caption('Enemy tower is firing at you'); } else if (s === me && t && t.k === K.hero) this.heat = Math.min(1, this.heat + 0.12); break; }
      case 'gold': if (a === this.me) { this.streak = this.clock - this.streakT < F.streakResetSec && F.on.streakPitch ? this.streak + 1 : 0; this.streakT = this.clock; this.sfx('coin', { step: this.streak, v: 0.8 }); } break;
      case 'buy': if (a === this.me) { this.sfx('buy'); hud.toast(`Bought ${ITEMS[b].name}`, 'good'); } break;
      case 'level': if (a === me.id) { this.sfx('level', { vip: true }); this.buzz([20, 40, 20]); if (b === R.ultLevel) hud.banner('Ultimate unlocked', this.def.abilities[3].name, 'gold'); } break;
      case 'kill': {
        const k = H_(a), t = H_(b); if (!t) break;
        hud.feed(k, t, this.label(a));
        this.heat = Math.min(1, this.heat + 0.3);
        const kn = k ? this.name(k) : this.label(a), tn = this.name(t);
        if (t === me) {
          this.deathBy = k ? `${kn} (${HEROES[k.type].name})` : kn; this.follow = k ? k.id : 0; this.sfx('slain', { vip: true }); this.buzz(200);
          hud.banner('You have fallen', `Taken by ${this.deathBy}${v.sudden ? '' : '. Their clock stops, yours races'}`, 'bad');
        } else if (k === me) {
          this.sfx(c >= 2 ? 'multi' : 'slay', { vip: true, step: c }); this.buzz([30, 30, 60]);
          hud.banner(d ? 'First Blood' : c >= 2 ? MULTI[Math.min(5, c)] : e5 >= 5 ? 'Unstoppable!' : e5 >= 3 ? 'On a streak!' : 'Piece taken!', `You captured ${tn}`, 'good');
        } else {
          if (d) { this.sfx('firstblood', { vip: true }); hud.banner('First Blood', `${kn} captured ${tn}`, t.team === this.team ? 'bad' : 'good'); }
          else if (c >= 2) { this.sfx('multi', { v: 0.6, step: c }); hud.banner(MULTI[Math.min(5, c)], kn, t.team === this.team ? 'bad' : 'good'); }
          else this.sfx('kill', { v: 0.35 });
        }
        hud.caption(`${kn} captured ${tn}`);
        break;
      }
      case 'tower': {
        const mineT = b === this.team; this.sfx('towerfall', { vip: true, v: 0.8 });
        hud.banner(mineT ? 'Tower lost' : 'Tower destroyed', `${mineT ? 'Your' : 'Enemy'} ${d ? 'inner' : 'outer'} tower on the ${LANE_NAMES[c]} lane has fallen`, mineT ? 'bad' : 'good');
        hud.caption(`${mineT ? 'Allied' : 'Enemy'} tower destroyed`); break;
      }
      case 'exposed': if (v.trouble && this.clock - (this.alertT.trouble ?? -99) < 1) break; this.sfx(a === this.team ? 'warn' : 'exposed', { vip: true }); hud.banner(a === this.team ? 'Your King is exposed!' : 'The enemy King is exposed!', a === this.team ? 'Defend the royal court' : 'Storm the court and deliver checkmate', a === this.team ? 'bad' : 'gold', 3.4); break;
      case 'check': {
        if (!this.once('check' + a, 6)) break;
        this.sfx(a === this.team ? 'warn' : 'check', { vip: true }); this.buzz([40, 40, 40]);
        hud.banner('Check!', a === this.team ? v.sudden ? 'Your King is under attack. Break their lines!' : 'Your clock is racing. Break their lines!' : `${this.label(b)} ${b === me.id ? 'have' : 'has'} the King in check${v.sudden ? '' : '. Their clock races'}`, 'check', 1.8); break;
      }
      case 'net': if (this.once('net' + a, 8)) { hud.banner(a === this.team ? 'King trapped!' : 'No escape!', a === this.team ? 'Drive the attackers off now' : 'Hold the mating net', 'check', 1.8); this.sfx('warn'); } break;
      case 'trouble': this.alertT.trouble = this.clock; this.sfx('lowtime', { vip: true }); this.sfx('horn', { vip: true, v: 0.7 }); hud.banner('Time trouble', `${a === this.team ? 'Your clock is running out' : 'Their clock is running out'}. Both Kings are exposed!`, 'check', 3); hud.caption('Time trouble. Both Kings are exposed'); break;
      case 'sudden': this.sfx('warn', { vip: true }); hud.banner('Sudden death', 'No more increment. The clocks only run down', 'check', 2.5); hud.caption('Sudden death. No more increment'); break;
      case 'inc': {
        const kind = INC_KINDS[f6], mineT = a === this.team, own = c === this.me;
        if (own) this.gained += b;
        hud.clockPop(mineT ? 0 : 1, b, kind, own ? { x: d, z: e5 } : null);
        if (!mineT) { if (kind === 'kill' || kind === 'tower' || kind === 'boss') this.sfx('clockfoe', { v: 0.6 }); break; }
        if (b < 0) { this.sfx('clockfoe'); break; }
        if (own) { this.incStreak = this.clock - this.incT < 8 && F.on.streakPitch ? this.incStreak + 1 : 0; this.incT = this.clock; this.sfx('clockhit', { step: this.incStreak, v: 0.9 }); this.buzz(18); }
        else if (b >= v.inc * 3 || kind === 'kill') this.sfx('clockhit', { v: 0.45 });
        if (own || kind === 'tower' || kind === 'boss') this.sc.text(d - 0.6, 2.3, e5, secs(b), '#7ff0ff', b > v.inc ? 1.5 : 1.2, 'time');
        break;
      }
      case 'bossup': hud.toast('The Automaton has awoken in the queenside river. Its core is worth time'); hud.caption('The Automaton awakens'); break;
      case 'boss': this.sfx(a === this.team ? 'promote' : 'warn', { vip: true }); hud.banner('Automaton dismantled', a === this.team ? `+20% damage for your court. ${this.label(b)} ${b === me.id ? 'hold' : 'holds'} the Immortal Aegis` : 'The enemy seizes its power', a === this.team ? 'gold' : 'bad', 3.2); break;
      case 'runes': if (this.once('runes', 100)) hud.caption('A rune surfaces in the kingside pool'); break;
      case 'wave': if (a === 1) hud.caption('The pawns march out'); break;
      case 'respawn': if (a === me.id) { this.center(true); this.follow = 0; hud.toast('Back on the board', 'good'); } break;
      case 'arrive': if (a === me.id) this.center(true); break;
      case 'ping': { const h = v.heroes[a]; if (h && h.team === this.team) { this.sfx('ping'); hud.ping(h, b, c, d); if (h !== me) hud.toast(`${this.name(h)}: ${PINGS[b]}`); else hud.toast(`${PINGS[b]} — allies are responding`, 'good'); } break; }
      case 'joined': if (a !== this.me) hud.toast(`${this.name(v.heroes[a])} joined ${v.heroes[a].team === this.team ? 'your court' : 'the enemy'}`); break;
      case 'left': hud.toast('A player left. A bot takes their seat'); break;
      case 'cast': if ((b & 3) === 3) { const h = H_(a); if (h && h !== me && Math.hypot(h.x - me.x, h.z - me.z) < 12) { this.heat = 1; if (h.team !== this.team) hud.caption(`Enemy ${HEROES[h.type].name}: ${HEROES[h.type].abilities[3].name}!`); } } break;
    }
  }
  finish() {
    this.over = true; this.won = this.v.winner === this.team; this.endT = 0; this.aim = null; this.steer = null; this.buffer.clear();
    const k = this.v.kings[1 - this.v.winner];
    this.endAt = { x: k.x, z: k.z };
    if (this.v.reason === 'time') this.sfx('flag', { vip: true });
    this.sfx(this.won ? 'victory' : 'defeat', { vip: true }); this.buzz(this.won ? [60, 60, 60, 60, 200] : 300);
    this.app.hud.finale(this.won, this.v.reason);
  }
}
