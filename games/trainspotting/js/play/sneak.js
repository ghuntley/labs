// Getting away with things: sneaking, carrying, searching, juggling demands and herding friends.
import { Play, routeTo, P, clamp, damp, dampAngle, wrap, lerp, dist2, spec, isRef, ring, halo, freeAll } from './base.js';

const LOOT = ['g_wallet', 'g_jewel', 'g_cash', 'g_stereo', 'g_loot4'];
const norm = (it, d = {}) => ({ ...d, ...spec(it) });

// Things to walk up to and use, shared by several games.
class Errand extends Play {
  items(list, n, d = {}) {
    const src = list?.length ? list : this.scatter(n);
    return src.map((raw, i) => {
      const it = norm(raw, d); it.at ??= it.who; const p = this.g.pos(it.at); it.i = i; it.p = p; it.s = this.stand(p); it.done = false; it.k = 0;
      it.r = it.r || Math.max(this.reach, dist2(p, it.s) + 0.9);
      if (it.prop) it.obj = this.prop(it.prop, it.propAt || it.at, { dy: it.dy || 0, ...(it.propOpts || {}) });
      return it;
    });
  }
  focus(list) { let best = null, bd = 1e9; for (const it of list) { if (it.done || it.off) continue; const d = dist2(this.me, it.p); if (d < it.r && d < bd) { bd = d; best = it; } } return best; }
  // Hold (or tap) to work on the item in reach. Returns the item when finished.
  work(dt, inp, list, sec, verb = 'Take', gauge = true) {
    const it = this.focus(list); this.prompt = it ? it.label || verb : '';
    if (this.cur && this.cur !== it) { this.cur.k = 0; this.cur = null; }
    if (!it) { if (inp.act && this.t > 0.5) this.g.emit('nothing'); this.buf.clear(); this.g.meter('work', null); return null; }
    if (this.pressed()) { this.cur = it; this.me.face(it.p, false); this.me.act(it.act || 'reach', Math.max(0.5, sec)); this.g.sfx(it.start || 'rattle', 0.4); }
    if (this.cur !== it) { this.g.meter('work', null); return null; }
    it.k += dt / Math.max(0.01, sec);
    if (sec > 0.3 && gauge) this.g.meter('work', it.label || verb, it.k);
    if (it.k >= 1) { this.cur = null; it.k = 0; this.g.meter('work', null); this.prompt = ''; return it; }
    return null;
  }
  seek(list) {
    const f = this.focus(list); if (f) return this.cur ? {} : { act: true };
    const it = this.nearest(list.filter(i => !i.off)); return it ? this.walk(it.s) : {};
  }
}

// Someone keeping watch.
class Watch {
  constructor(G, what, i) {
    const g = G.g, o = spec(what, 'id'); this.G = G; this.o = o;
    const known = g.who(o.id || o.who);
    this.route = o.route ? (typeof o.route === 'string' ? g.path(o.route) : o.route.map(p => G.spot(p))) : null;
    const at = o.at ? G.spot(o.at) : this.route ? this.route[0] : known ? g.pos(known) : G.scatter(1, { min: 4 })[0];
    this.p = G.cast(o.id || o.who || o.model || 'guard', at, { keep: !!o.still || !!o.sleep, anim: o.anim, model: 'guard' });
    this.p.fixed = true; this.home = { ...at, ry: this.p.ry };
    if (!this.route && !o.still && !o.sleep && !o.at) this.route = [at, ...G.scatter(2, { near: at, r: g.w.indoor ? 5 : 10, min: 2.5 })];
    const room = Math.min(g.w.b[2] - g.w.b[0], g.w.b[3] - g.w.b[1]);
    this.sight = G.harder(o.sight || (g.w.indoor ? clamp(room * 0.75, 3, P.sneakSightM) : P.sneakSightOutM), 0.4); this.fov = o.fov || P.sneakFovDeg;
    this.sleep = !!o.sleep; this.i = 0; this.wait = 0.5 + i * 0.7; this.path = null; this.k = 0; this.lure = 0; this.speed = o.speed || P.sneakGuardMps;
    this.p.cone = { r: this.sleep ? (o.hear || P.sneakNoiseM) * (G.o.noise ?? 1) : this.sight, fov: this.sleep ? 360 : this.fov, k: 0 };
  }
  sees(me) {
    const b = this.p.b, d = dist2(b, me);
    if (this.sleep) return 0;
    if (d > this.sight) return 0;
    if (d > P.sneakTouchM && Math.abs(wrap(Math.atan2(me.x - b.x, me.z - b.z) - b.ry)) > this.fov * Math.PI / 360) return 0;
    if (!this.G.g.w.clear(b, me, 1.3)) return 0;
    return d < P.sneakTouchM ? 3 : 1.5 - d / this.sight;
  }
  go(to) { this.path = this.G.g.w.path(this.p.b, to); }
  update(dt, alert) {
    const b = this.p.b, w = this.G.g.w, me = this.G.me;
    this.p.cone.k = this.k;
    if (this.sleep) return;
    if (alert > 0.25 && this.sees(me)) { b.move(w, 0, 0, 2, dt); b.face(me.x, me.z, dt, 5); return; }
    if (this.lure > 0) this.lure -= dt;
    if (this.path?.length) {
      if (b.toward(w, this.path[0], this.speed * (this.lure > 0 ? 1.6 : 1), dt, { ghost: true, near: 0.2 })) this.path.shift();
      if (!this.path.length) { this.path = null; this.wait = this.lure > 0 ? this.lure : P.sneakPauseSec; this.base = b.ry; }
      return;
    }
    b.move(w, 0, 0, 2, dt, true); this.wait -= dt;
    if (this.route) { if (this.wait <= 0) { this.i = (this.i + 1) % this.route.length; this.go(this.route[this.i]); } else b.ry = dampAngle(b.ry, (this.base ?? b.ry) + Math.sin(this.wait * 2) * 0.7, 3, dt); }
    else { const sweep = this.o.sweep ?? 0.9; b.ry = dampAngle(b.ry, this.home.ry + Math.sin(this.G.t * (this.o.rate || 0.5) + this.i) * sweep, 2, dt); }
  }
}

// sneak: { items, guards, exit, need, sec, noise, lures, take, barks }
export class Sneak extends Errand {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.list = this.items(o.items, o.items ? 0 : o.exit ? 0 : 3);
    if (!o.items) this.list.forEach((it, i) => { it.obj = this.prop(LOOT[i % LOOT.length], it.p); it.label = 'Pocket it'; });
    this.need = Math.min(o.need ?? this.list.length, this.list.length); this.got = 0;
    this.exit = o.exit ? this.spot(o.exit) : null;
    const gs = o.guards ?? [{ model: 'guard' }];
    this.guards = gs.map((s, i) => new Watch(this, s, i));
    // nobody starts in plain view
    for (const w of this.guards) if (!w.o.at && !w.o.route && !w.o.id && w.sees(me)) { w.p.b.ry += Math.PI; w.home.ry = w.p.ry; }
    this.alert = 0; this.peak = 0; this.lures = o.lures ?? 2; this.left = o.sec ? this.easier(o.sec) : 0;
    this.controls = { move: true, act: this.list.length ? o.verb || 'Take' : '', alt: this.lures && this.guards.some(w => !w.sleep) ? 'Distract' : '', run: true };
    this.help = this.guards.some(w => w.sleep) ? 'Move gently. Running makes noise.' : 'Keep out of the cones of sight. Running is loud.';
    if (g.w.indoor && Math.max(g.w.b[2] - g.w.b[0], g.w.b[3] - g.w.b[1]) < 16) this.arena(() => this.guards.map(w => w.p), { dist: 4.5, up: 2.8 }); else this.follow({ dist: g.w.indoor ? 3 : 5.5, pitch: 0.35, shoulder: 0 });
    this.show();
  }
  show() { const g = this.g; if (this.got < this.need) { this.marks(this.list.filter(i => !i.done), true, 1.1); } else if (this.exit) { g.mark([this.exit]); g.goal(this.o.exitGoal || 'Get out'); } if (this.need) g.count(this.got, this.need, this.o.unit || ''); }
  tick(dt, inp) {
    const g = this.g, me = this.me, o = this.o, loud = !!inp.run && Math.hypot(inp.mx, inp.mz) > 0.3;
    const sp = (loud ? P.sneakRunMps : P.sneakMps) * (g.w.indoor ? 1 : 1.4) * (this.cur ? 0.2 : 1);
    me.gait = loud ? 'run' : 'sneak'; me.b.move(g.w, inp.mx || 0, inp.mz || 0, sp, dt);
    let seen = 0;
    for (const w of this.guards) {
      let s = this.t < P.sneakGraceSec ? 0 : w.sees(me.b); const d = dist2(w.p, me);
      const ear = (o.noise ?? 1) * (w.o.hear || P.sneakNoiseM);
      if (me.b.speed > 0.5 && (loud ? d < ear * (w.sleep ? 1.5 : 1) : w.sleep && d < ear * 0.45)) s = Math.max(s, loud ? 0.9 : 0.35);
      if (w.sleep && this.cur && d < ear) s = Math.max(s, 0.4);
      w.k = clamp(w.k + (s ? s * dt / this.easier(P.sneakSpotSec) : -dt * P.sneakCalmPerSec), 0, 1);
      if (s && !w.huh && w.k > 0.2) { w.huh = true; g.sfx(w.sleep ? 'snore' : 'sting', 0.6); this.bark(o.barks?.huh); }
      if (w.k <= 0) w.huh = false;
      seen = Math.max(seen, w.k); w.update(dt, w.k);
      if (w.k >= 1) { w.p.face(me); if (w.sleep) w.p.pose('sitGround'); g.sfx('sting'); this.bark(o.barks?.caught); return this.fail(w.sleep ? 'You woke them' : 'You were spotted'); }
    }
    this.alert = seen; this.peak = Math.max(this.peak, seen);
    g.meter('alert', seen > 0.05 ? 'Suspicion!' : 'Suspicion', seen, { kind: seen > 0.5 ? 'bad' : 'warn' }); g.intensity = 0.3 + seen * 0.7;
    if (this.lures > 0 && this.pressed2()) {
      const w = this.guards.filter(w => !w.sleep).sort((a, b) => dist2(a.p, me) - dist2(b.p, me))[0];
      if (w) { this.lures--; const to = this.scatter(4, { near: w.p, r: 7, min: 3 }).sort((a, b) => dist2(b, me) - dist2(a, me))[0]; w.lure = P.sneakLureSec; w.go(to); w.k *= 0.5; me.act('throw', 0.5); g.sfx('clink'); this.toss(this.prop('g_can', me, { dy: 1.5 }), (to.x - me.x) * 1.2, 4, (to.z - me.z) * 1.2, { life: 4 }); if (!this.lures) this.controls.alt = ''; }
    }
    if (this.got < this.need) {
      const it = this.work(dt, inp, this.list, o.take ?? P.sneakTakeSec, o.verb || 'Take');
      if (it) {
        it.done = true; this.got++; it.obj?.remove(); if (it.tag) g.tag(it.tag, !!it.show); g.sfx(it.sfx || 'pickup'); g.burst('glint', { x: it.p.x, y: it.p.y + 1, z: it.p.z }, 8);
        this.say(it.over); this.show(); if (this.call(it.fn, it) || this.call(o.onTake, it, this.got)) return;
      }
    }
    if (this.got >= this.need && (!this.exit || dist2(me, this.exit) < (g.w.indoor ? 1.2 : 2.2))) return this.finish(clamp(1 - this.peak * 0.5, 0.4, 1), { got: this.got }, 0.3);
    if (o.sec) { this.left -= dt; g.timer(this.left); if (this.left <= 0) this.fail('Out of time'); }
  }
  auto() {
    const danger = this.guards.find(w => w.k > 0.35);
    this.waited ||= 0;
    if (danger && this.waited < 8) {
      this.waited += this.t - (this.seenT ?? this.t); this.seenT = this.t;
      if (danger.k > 0.7) this.waited = 8;
      if (this.lures > 0 && !danger.sleep && danger.lure <= 0) return { alt: true };
      if (danger.sleep) return {};
      const d = dist2(danger.p, this.me) || 1; return { mx: (this.me.x - danger.p.x) / d, mz: (this.me.z - danger.p.z) / d, y: 1 };
    }
    this.seenT = this.t;
    if (this.waited >= 8 || this.t > 60) for (const w of this.guards) w.k = Math.min(w.k, 0.5); // the autopilot must get through
    const i = this.got < this.need ? this.seek(this.list) : this.walk(this.exit, false); i.run = false; return i;
  }
}

// carry: { prop, to, helper, sec, from, speed, barks }
export class Carry extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, act: 'Heave right', alt: 'Heave left', pair: true }; this.help = 'Keep the load level with the two buttons as you walk.';
    this.to = this.spot(o.to ?? this.far(15)); const R = routeTo(g, this.to); this.len = R.len;
    this.sp = o.speed || (g.w.indoor ? P.carryMps : P.carryOutMps);
    this.load = this.prop(o.prop || 'bigtv', me, { s: o.s || 1 }); me.gait = 'carry'; me.pose('carry');
    if (o.helper) { this.helper = this.cast(o.helper, g.w.free(g.near(me, 1.1))); this.helper.gait = 'carry'; this.helper.pose('carry'); }
    // alone, the load sits in the carrier's own hands
    this.inHands = !this.helper && o.h === undefined; this.lift(true);
    this.lean = 0.05; this.vel = 0; this.drops = 0; this.down = 0; this.max = (o.drops || P.carryDrops) + Math.round(this.ease * 4);
    this.left = o.sec ? this.easier(o.sec) : 0; g.mark([this.to]); this.follow({ dist: g.w.indoor ? 3 : 4.5, shoulder: 0.9, pitch: 0.3 });
    this.hold();
  }
  lift(on) { const me = this.me; if (this.inHands) { me.haul = on ? this.o.s || 1 : 0; me.hold(on ? this.load.model : null); this.load.hidden = on; } else { me.overlay = on ? 'hands' : null; if (this.helper) this.helper.overlay = on ? 'hands' : null; } }
  hold() { const b = this.me.b, f = this.helper ? 0.6 : 0.42; this.me.wobble = this.lean * 0.35; Object.assign(this.load, { x: b.x + b.fx * f, y: b.y + (this.o.h ?? 0.9), z: b.z + b.fz * f, ry: b.ry, rz: this.lean * 0.4 }); }
  tick(dt, inp) {
    const g = this.g, me = this.me, b = me.b; this.down -= dt;
    if (this.o.sec) { this.left -= dt; g.timer(this.left); if (this.left <= 0) return this.fail('Too slow'); }
    if (this.down > 0) { b.move(g.w, 0, 0, 2, dt); if (this.down <= 0) { this.lift(true); me.pose('carry'); } return; }
    const hit = b.move(g.w, inp.mx || 0, inp.mz || 0, this.sp, dt);
    const moving = clamp(b.speed / this.sp, 0, 1), push = (inp.held || inp.act ? 1 : 0) - (inp.altHeld || inp.alt ? 1 : 0);
    const drift = (Math.sin(this.t * 1.1) * 0.8 + Math.sin(this.t * 2.3 + 2) * 0.6 + this.lean * 0.8) * this.harder(P.carryWobblePerSec) * (0.35 + moving);
    this.vel += (drift * 1.6 + push * P.carryFixPerSec * 1.6 - b.turn * 0.15) * dt; if (hit && moving > 0.5) this.vel += (this.lean > 0 ? 1 : -1) * 3 * dt;
    this.vel *= Math.exp(-1.8 * dt); this.lean = clamp(this.lean + this.vel * dt, -1, 1);
    this.hold(); me.roll = -this.lean * 0.06;
    if (this.helper) { const h = this.helper.b, tx = b.x + b.fx * 1.2, tz = b.z + b.fz * 1.2; h.x = damp(h.x, tx, 8, dt); h.z = damp(h.z, tz, 8, dt); h.y = b.y; h.ry = b.ry + Math.PI; h.speed = b.speed; }
    g.show({ k: 'balance', v: this.lean, zone: P.carryZone, label: Math.abs(this.lean) > 0.6 ? 'Slipping!' : this.o.label || 'Keep it level' });
    g.count(this.max - this.drops, this.max, 'chances left');
    if (Math.abs(this.lean) >= 1) {
      this.drops++; this.lean = 0; this.vel = 0; this.down = P.carryDropSec; g.sfx(this.o.dropSfx || 'thud'); g.shake(0.4); g.burst('dust', this.load, 8, 0.8, 0); this.lift(false); me.act('pick', 1.1);
      this.load.y = b.y; this.load.rz = 0.3; this.bark(this.o.barks);
      if (this.drops >= this.max) return this.fail('You dropped it once too often');
    }
    if (dist2(me, this.to) < (this.o.r || (g.w.indoor ? 1.2 : 2.2))) { g.sfx('thud', 0.6); this.finish(1 - this.drops / this.max * 0.7, { drops: this.drops }, 0.3); }
  }
  end_() { if (this.inHands) this.me.held = this.lent.get(this.me)?.held ?? null; }
  auto() { const i = this.walk(this.to, false), e = this.lean + this.vel * 0.5; if (e > 0.15) i.altHeld = true; if (e < -0.15) i.held = true; return i; }
}

// search: { spots: [{ at, label, has, over, text, fn }], need, sec, watcher }
export class Search extends Errand {
  start() {
    const g = this.g, o = this.o; this.mine();
    this.controls = { move: true, act: o.verb || 'Search', run: true }; this.help = 'Search every likely spot.';
    this.list = this.items(o.spots, 6);
    if (!this.list.some(i => i.has)) { const n = o.need || 1; const order = this.list.slice().sort(() => this.rand() - 0.5); order.slice(0, n).forEach(i => { i.has = true; }); this.luck = !o.spots?.some(s => s.has !== undefined); }
    this.need = Math.min(o.need || this.list.filter(i => i.has).length, this.list.filter(i => i.has).length); this.got = 0; this.tried = 0;
    this.sec = this.easier(o.sec || Math.max(P.searchLimitSec * 0.5, this.list.length * 9)); this.left = this.sec;
    if (o.watcher) { this.watcher = this.cast(o.watcher, null, { keep: true }); }
    this.marks(this.list, true, 1.1); g.count(0, this.need, o.unit || 'found'); this.follow({});
  }
  tick(dt, inp) {
    const g = this.g; this.left -= dt; g.timer(this.left);
    g.steer(this.cur ? {} : inp, dt, { run: true });
    if (this.watcher) { this.watcher.look(this.me); g.meter('w', this.o.meter || 'Patience', this.left / this.sec, { kind: this.left < 10 ? 'bad' : 'warn' }); }
    const it = this.work(dt, inp, this.list, this.o.time ?? P.searchSec, this.o.verb || 'Search');
    if (it) {
      it.done = true; this.tried++;
      // with unmarked spots, never let it be found first or drag on to the very end
      if (this.luck && this.list.length > 3) { const want = this.tried >= Math.min(this.list.length, 2 + this.got + Math.floor(this.list.length / 3)); if (want !== !!it.has && this.list.length - this.tried >= this.need - this.got) { const other = this.list.find(q => !q.done && !!q.has === want); if (other) { other.has = it.has; it.has = want; } } }
      this.marks(this.list.filter(i => !i.done), true, 1.1);
      if (it.has) { this.got++; g.sfx(it.sfx || 'perfect'); g.burst('glint', { x: it.p.x, y: it.p.y + 1, z: it.p.z }, 14); g.toast(it.text || this.o.found || 'Found it', 'good'); g.count(this.got, this.need, this.o.unit || 'found'); if (it.found) this.prop(it.found, it.p, { dy: it.dy || 0.8 }); }
      else { g.sfx(it.sfx || 'deny', 0.7); g.burst('paper', { x: it.p.x, y: it.p.y + 0.8, z: it.p.z }, 6); if (it.text || !it.over) g.toast(it.text || this.one(['Nothing', 'Not here', 'Junk', 'Nope'])); }
      if (it.over) this.say(it.over); else if (!it.has) this.bark(this.o.barks);
      if (this.got >= this.need) { this.call(it.fn, it); return this.finish(clamp(0.4 + this.left / this.sec, 0.4, 1), { tried: this.tried }, 0.8); }
      this.call(it.fn, it);
    }
    if (this.left <= 0) this.fail('You ran out of time');
  }
  auto() { return this.seek(this.list); }
}

// juggle: { demands: [{ at, label, every, sfx, over, prop, who, anim }], sec, strikes, need }
export class Juggle extends Errand {
  start() {
    const g = this.g, o = this.o; this.mine();
    this.controls = { move: true, act: o.verb || 'Deal with it', run: true }; this.help = 'Get to each demand before patience runs out.';
    const defs = [{ label: 'Answer the phone', sfx: 'ring', prop: 'g_phone' }, { label: 'Sign the forms', sfx: 'paper', prop: 'g_papers' }, { label: 'Fetch the keys', sfx: 'keys', prop: 'g_wallet' }];
    this.list = this.items(o.demands || this.scatter(3, { r: 4, gap: 2.5, min: 2 }).map((at, i) => ({ at, ...defs[i] })), 3);
    for (const d of this.list) { d.off = true; d.wait = 0; d.every = d.every || P.juggleEverySec; if (d.who) d.person = this.cast(d.who, null, { keep: true }); }
    this.sec = o.sec || P.juggleSec; this.left = this.sec; this.strikes = 0; this.max = (o.strikes || P.juggleStrikes) + Math.round(this.ease * 4); this.served = 0; this.nextT = 0.5; this.heat = 0;
    this.arena(() => this.list.map(d => d.p), { dist: 5, up: 2.6 });
  }
  ringUp(d) { d.off = false; d.wait = 1; d.nag = 0; this.g.sfx(d.sfx || 'ring'); if (d.person) { d.person.act('wave', 1); d.person.face(this.me); } if (d.call) this.bark(d.call); else this.bark(this.o.barks); }
  tick(dt, inp) {
    const g = this.g, o = this.o; this.left -= dt; this.nextT -= dt; const u = 1 - this.left / this.sec;
    g.steer(this.cur ? {} : inp, dt, { run: true });
    const open = this.list.filter(d => !d.off);
    // the pace follows the player: quicker while they keep up, slacker when it gets away from them
    if (!open.length && this.served) this.nextT = Math.min(this.nextT, P.juggleIdleSec);
    if (this.nextT <= 0 && (this.left > 3 || o.need)) {
      const free = this.list.filter(d => d.off); if (free.length && open.length < 1 + Math.ceil(u * 2.5) + Math.round(this.heat)) this.ringUp(this.one(free));
      const avg = this.list.reduce((s, d) => s + d.every, 0) / this.list.length; this.nextT = this.easier(avg * lerp(0.75, 0.45, u) * lerp(1, P.juggleHeatGap, this.heat));
    }
    for (const d of open) {
      if (d.person) { d.p = g.pos(d.person); d.s = d.p; }
      d.wait -= dt / (this.easier(d.patience || o.patience || P.jugglePatienceSec) * lerp(1, P.juggleHeatPatience, this.heat)); d.nag -= dt;
      if (d.obj) d.obj.rz = Math.sin(this.t * 40) * 0.08;
      if (d.nag <= -2.5) { d.nag = 0; g.sfx(d.sfx || 'ring', 0.5); }
      g.meter('d' + d.i, d.label || 'Wanted', d.wait, { kind: d.wait < 0.35 ? 'bad' : 'warn' });
      if (d.wait <= 0) { this.close(d); this.strikes++; this.heat = Math.max(0, this.heat - P.juggleHeatDown); g.sfx('bad'); g.shake(0.3); g.toast(`Missed: ${d.label || 'a demand'}`, 'bad'); this.bark(o.missBarks); if (this.strikes >= this.max) return this.fail('It all got on top of you'); }
    }
    const it = this.work(dt, inp, this.list, o.serve ?? P.juggleServeSec, 'Deal with it', false);
    if (it) { this.close(it); this.served++; if (it.wait > 0.5) this.heat = Math.min(1 - this.ease, this.heat + P.juggleHeatUp); g.sfx(it.okSfx || 'good', 0.8, 1 + Math.min(this.served, 10) * 0.04); if (it.over) this.bark(it.over); this.call(it.fn, it); this.call(o.onServe, it, this.served); }
    this.marks(this.list.filter(d => !d.off), true, 1.6);
    g.timer(this.left); g.count(this.max - this.strikes, this.max, 'chances left'); g.intensity = 0.4 + u * 0.6;
    if (o.need ? this.served >= o.need : this.left <= 0) this.finish(clamp(1 - this.strikes / this.max * 0.7, 0.3, 1), { served: this.served }, 0.4);
    else if (o.need && this.left <= 0) this.fail('Not enough done');
  }
  // Each open demand gets a ring where to stand and a dial overhead that drains with its patience.
  draw(kit) {
    const { THREE } = kit, geo = new THREE.RingGeometry(0.17, 0.24, 32), back = new THREE.CircleGeometry(0.25, 24);
    const L = this.list.map(d => {
      const r = ring(kit, 0.55, [2, 1, 0.3], 0.07, 0.8), glow = halo(kit, [1, 0.6, 0.2], 1.1);
      const dial = kit.add(new THREE.Group()), bg = new THREE.Mesh(back, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }));
      const arc = new THREE.Mesh(geo.clone(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), arc.material); bg.renderOrder = 20; arc.renderOrder = dot.renderOrder = 21; arc.rotation.z = Math.PI / 2;
      dial.add(bg, arc, dot); return { d, r, glow, dial, arc };
    });
    return { update: () => { for (const { d, r, glow, dial, arc } of L) {
      const on = !d.off && this.outro < 0; r.visible = glow.visible = dial.visible = on; if (!on) continue;
      const k = clamp(d.wait, 0, 1), pulse = 1 + Math.sin(this.t * (k < 0.35 ? 14 : 7)) * 0.1, y = d.p.y + (d.h ?? 1.6);
      r.position.set(d.s.x, d.s.y + 0.04, d.s.z); r.scale.setScalar(pulse); glow.position.set(d.p.x, y, d.p.z); dial.position.set(d.p.x, y, d.p.z); dial.quaternion.copy(kit.camera.quaternion);
      dial.scale.setScalar(clamp(kit.camera.position.distanceTo(dial.position) / 5, 0.7, 1.8) * pulse);
      arc.geometry.setDrawRange(0, Math.ceil(k * 32) * 6); arc.material.color.setRGB(2, 0.3 + k * 1.1, 0.2); r.material.color.copy(arc.material.color); glow.material.uniforms.uC.value.setRGB(1, 0.15 + k * 0.55, 0.1);
    } }, dispose: () => { geo.dispose(); freeAll(kit); } };
  }
  close(d) { d.off = true; this.g.meter('d' + d.i, null); if (d.obj) d.obj.rz = 0; }
  auto() { const open = this.list.filter(d => !d.off).sort((a, b) => a.wait - b.wait + (dist2(a.p, this.me) - dist2(b.p, this.me)) * 0.05); return open.length ? this.seek([this.cur || open[0]]) : {}; }
}

// trail: { group, to, sec, via, barks, lazy }
export class Trail extends Play {
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, act: o.verb || 'C\'mon!', run: true }; this.help = 'Lead the way. Go back and shout at anyone who gives up.';
    this.legs = [...(o.via || []), o.to ?? this.far(30)].map(p => this.spot(p)); this.leg = 0;
    const ids = o.group || ['spud', 'sickboy', 'begbie'];
    this.pack = ids.map((id, i) => { const p = this.cast(id, g.who(id) ? null : g.w.free(g.near(me, -2 - i, (i - 1) * 1.2, 0))); p.gait = o.gait || 'walkSlow'; return { p, i, stop: this.r(0.5, 1.3) * P.trailStopSec * (o.lazy ? 1 / o.lazy : 1), sat: false, path: null, re: 0, keen: 0 }; });
    let len = 0, a = me; for (const l of this.legs) { len += dist2(a, l); a = l; } this.len = len;
    this.sec = this.easier(o.sec || Math.ceil(len / P.trailFollowMps * P.trailSlack + 25)); this.left = this.sec; this.calls = 0;
    g.mark([this.legs[0]]); this.follow({ dist: 7.5, pitch: 0.32, shoulder: 0 });
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, o = this.o; this.left -= dt; g.timer(this.left);
    me.b.move(g.w, inp.mx || 0, inp.mz || 0, inp.run ? P.trailMps * 1.5 : P.trailMps, dt);
    const call = this.pressed();
    if (call) { me.act('wave', 0.7); g.sfx('whistle', 0.5); this.calls++; }
    const sat = [];
    for (const f of this.pack) {
      const b = f.p.b, d = dist2(b, me);
      if (call && d < this.easier(P.trailCallM)) { if (f.sat) { f.sat = false; f.p.pose('idle'); f.stop = this.r(0.8, 1.5) * P.trailStopSec; g.sfx('good', 0.6); this.bark(o.replies?.[f.p.id] || o.barks); } f.keen = 4; }
      f.keen -= dt;
      if (!f.sat) {
        f.stop -= dt * (d > 4 ? 1 : 0.4);
        if (f.stop <= 0 && this.pack.filter(q => q.sat).length < 2) { f.sat = true; b.stop(); f.p.pose(this.one(o.sulks || ['sitGround', 'arms', 'sad', 'crouch'])); g.sfx('groan', 0.4); this.bark(isRef(o.moans) ? o.moans : o.moans?.[f.p.id]); }
      }
      if (f.sat) { sat.push(f); continue; }
      const gap = 2 + f.i * 0.9;
      if (d > gap) {
        f.re -= dt; if (f.re <= 0 || !f.path) { f.re = 0.8; f.path = g.w.path(b, me.b); }
        while (f.path.length > 1 && dist2(b, f.path[0]) < 0.5) f.path.shift();
        const sp = (o.speed || P.trailFollowMps) * (f.keen > 0 ? 1.5 : 1) * (d > P.trailLeashM ? 1.3 : 1);
        f.p.gait = f.keen > 0 ? 'walkFast' : o.gait || 'walk';
        if (f.path[0]) b.toward(g.w, f.path[0], sp, dt, { ghost: true });
      } else { b.move(g.w, 0, 0, 2, dt, true); b.face(me.x, me.z, dt, 3); }
    }
    this.prompt = sat.some(f => dist2(f.p, me) < P.trailCallM) ? o.verb || 'Get them moving' : '';
    const to = this.legs[this.leg], here = this.pack.filter(f => !f.sat && dist2(f.p, to) < 9).length;
    g.mark([...sat.map(f => ({ p: f.p.b, small: true, h: 2.2 })), { p: to }]);
    g.count(here, this.pack.length, 'with you');
    if (dist2(me, to) < 4) {
      if (here === this.pack.length) { if (++this.leg >= this.legs.length) return this.finish(clamp(0.4 + this.left / this.sec, 0.4, 1), {}, 0.4); g.sfx('good'); this.call(o.onLeg, this.leg); }
      else if (!this.told) { this.told = true; g.toast('Wait for the others'); }
    } else this.told = false;
    if (this.left <= 0) this.fail('The day got away from you');
  }
  auto() {
    const sat = this.pack.filter(f => f.sat).sort((a, b) => dist2(a.p, this.me) - dist2(b.p, this.me))[0];
    if (sat) return dist2(sat.p, this.me) < P.trailCallM * 0.8 ? { act: true } : this.walk(sat.p.b);
    const to = this.legs[this.leg]; if (dist2(this.me, to) < 2) return {};
    const far = Math.max(...this.pack.map(f => dist2(f.p, this.me)));
    if (far > 10) return {};
    return { ...this.walk(to, false), act: far < 7 && this.pack.some(f => f.keen <= 0) && Math.floor(this.t) % 5 === 0 };
  }
}
