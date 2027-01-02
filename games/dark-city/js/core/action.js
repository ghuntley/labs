// Tasks with danger in them: fights, stealth, pursuit, the duel.
import { F } from './feel.js';
import { clamp, damp, wrap, yawTo, dist2, dist3, turnTo } from './util.js';
import { drive } from './actor.js';
import { syncThing } from './kit.js';
import { Task, steer, aimBot, press, list, TASKS } from './tasks.js';

const away = (a, b) => { const dx = a[0] - b[0], dz = a[2] - b[2], d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; };

// ---------------------------------------------------------------- fight
// foes: [{ id, is, at, hp, kind: 'blade'|'caster', delay }]
// traps: [{ at, label, r, cmds, kills }]  environmental kills by holding Tune
// Strike (use) shoves with force. Hold Tune to ward, or to spring a trap.
class Fight extends Task {
  start() {
    const g = this.g, b = this.b; this.dodge = true; this.st = {}; this.bolts = []; this.cool = 0; this.ward = 0; this.kills = 0;
    this.foes = b.foes.map((f, i) => {
      if (typeof f === 'string') f = { id: f };
      let a = g.actors.get(f.id);
      if (!a) a = g.spawn(f.id, [f.is || 'stranger', f.at, {}]); else if (f.at) { const m = g.where(f.at); a.place(m.p, m.yaw); g.settle(a); }
      a.show = !f.delay; a.driven = true; a.pose = null; a.route = null;
      if ((f.kind || 'blade') === 'blade' && !a.held && a.alien) a.held = 'knife';
      return { ...f, a, i, hp: f.hp || 100, max: f.hp || 100, kind: f.kind || 'blade', s: f.delay ? 'wait' : 'stalk', t: f.delay || 0, cd: F.firstGraceSec + i * 0.8, orbit: i % 2 ? 1 : -1 };
    });
    this.traps = (b.traps || []).map(t => ({ ...t, v: 0, used: false }));
    this.handles = [];
    g.intensity = 1; this.left = b.survive || 0;
    this.need = b.need || this.foes.length;
  }
  get alive() { return this.foes.filter(f => f.s !== 'dead' && f.s !== 'wait'); }
  trap() {
    let best = null, bs = 1e9;
    for (const t of this.traps) {
      if (t.used) continue;
      const p = this.g.aim(t.at), d = dist2(p, this.me.p);
      if (d > (t.range || 14)) continue;
      const ang = Math.abs(wrap(yawTo(this.me.p, p) - this.g.cam.yaw));
      const s = ang + d * 0.03;
      if ((ang < 0.7 || d < 4 || t.any) && s < bs) { bs = s; best = t; }
    }
    return best;
  }
  tune(dt, inp, down) {
    const T = this.g.tuner, g = this.g;
    this.cur = (this.cur && down && !this.cur.used) ? this.cur : this.trap();
    const t = this.cur;
    if (down && t) {
      t.v += dt / ((t.time || 1.1) * (1 - g.ease * 0.5)); T.busy = true;
      T.exert(dt, g.aim(t.at), 0.5 + t.v * 0.5, 'tuneStrain');
      if (t.v >= 1) this.spring(t);
      return true;
    }
    T.busy = false;
    for (const x of this.traps) if (!x.used) x.v = Math.max(0, x.v - dt);
    if (down && g.power >= 1 && T.will > 2 && !this.b.noWard) {
      if (!this.ward) { this.wardT = 0; g.sfx('tuneShield', this.me.p, 0.7); }
      this.ward = 1; this.wardT += dt; T.spend(F.shieldWillPerSec * dt); T.exert(dt, null, 0.6, 'tunePush');
    } else this.ward = 0;
    return true;
  }
  spring(t) {
    const g = this.g; t.used = true; this.cur = null; g.tuner.busy = false; g.stats.tuned++;
    const p = g.pos(t.hit || t.at);
    g.sfx(t.sfx || 'collapse', p); g.shake(0.5); g.hitStop(F.killStopMs);
    g.emit('fx', { name: t.fx || 'debris', pos: g.aim(t.at), scale: 1.5 }); g.emit('act', { a: this.me, name: 'tuneSlam' });
    let victims = this.alive.filter(f => (t.kills ? list(t.kills).includes(f.id) : dist2(f.a.p, p) < (t.r || 5)));
    if (!victims.length && t.sure !== false) { const n = this.alive.sort((x, y) => dist2(x.a.p, p) - dist2(y.a.p, p))[0]; if (n) victims = [n]; }
    for (const f of victims) this.damage(f, t.dmg || 999, p, true);
    this.play(t.cmds, true); this.bonus += F.scorePerfect;
  }
  damage(f, n, from, big) {
    const g = this.g; if (f.s === 'dead') return;
    f.hp -= n * (1 + g.ease * 0.5);
    const [dx, dz] = away(f.a.p, from);
    f.a.knock = [dx * F.shoveMps * (big ? 1.3 : 1), dz * F.shoveMps * (big ? 1.3 : 1)];
    g.emit('fx', { name: 'tuneHit', pos: f.a.head(), scale: 1 });
    if (f.hp <= 0) {
      if (f.spare || this.b.spare) { f.s = 'dead'; f.a.pose = 'kneel'; f.a.knock = [0, 0]; }
      else { f.s = 'dead'; f.a.pose = null; g.emit('act', { a: f.a, name: 'knockdown', hold: true, at: this.me }); f.a.down = true; f.downT = 0; }
      this.kills++; g.hitStop(F.killStopMs); g.shake(0.4); g.sfx('bodyFall', f.a.p); f.a.held = null;
      this.play(f.then, true); if (this.b.each?.[this.kills - 1]) this.play(this.b.each[this.kills - 1], true);
      if (this.kills >= this.need) g.slow = F.slowMoSec;
    } else { f.s = 'stagger'; f.t = F.foeStaggerSec; g.emit('act', { a: f.a, name: 'hitHeavy', at: this.me }); g.hitStop(); g.shake(0.2); }
  }
  strike() {
    const g = this.g, me = this.me, T = g.tuner;
    if (this.cool > 0) return;
    let best = null, bs = 1e9;
    const range = this.b.melee ? 2.4 : (this.b.range || F.shoveRangeM);
    for (const f of this.alive) {
      const d = dist2(f.a.p, me.p); if (d > range) continue;
      const ang = Math.min(Math.abs(wrap(yawTo(me.p, f.a.p) - g.cam.yaw)), Math.abs(wrap(yawTo(me.p, f.a.p) - me.yaw)));
      if (ang > F.shoveConeRad && d > 3) continue;
      if (d + ang * 3 < bs) { bs = d + ang * 3; best = f; }
    }
    const weak = T.will < F.shoveCost * 0.5;
    this.cool = F.shoveCooldownSec * (weak ? 1.6 : 1);
    if (!this.b.melee) T.spend(F.shoveCost * 0.6);
    if (best) me.yaw = yawTo(me.p, best.a.p);
    g.emit('act', { a: me, name: this.b.melee ? 'punch' : 'tuneBurst', at: best?.a });
    g.sfx(this.b.melee ? 'whoosh' : 'tunePush', me.p);
    if (!this.b.melee) { const h = me.head(); g.emit('fx', { name: 'shockwave', pos: [h[0] + Math.sin(me.yaw), h[1] - 0.3, h[2] + Math.cos(me.yaw)], dir: [Math.sin(me.yaw), 0, Math.cos(me.yaw)], scale: 0.8 }); me.tune = 1; T.strain = 1; }
    if (best) {
      if (this.b.melee) g.sfx('punch', best.a.p);
      // a blow that meets an attack lands hard; blows hammered into a bracing foe do less
      const open = best.s === 'wind' || best.s === 'cast', mul = g.o.assist || this.b.spare ? 1 : open ? F.foeCounterMul : best.brace > 0 ? F.foeBraceMul : 1;
      if (open && mul > 1) { this.bonus += 10; g.note('Caught off guard', 1); }
      best.brace = F.foeBraceSec;
      this.damage(best, (this.b.dmg || F.shoveDamage) * mul * (weak ? 0.5 : 1) * (best.armor && !this.b.melee ? best.armor : 1), me.p);
    }
  }
  hitMe(n, f) {
    const g = this.g;
    if (this.ward) {
      g.sfx('tuneShield', this.me.p); g.emit('fx', { name: 'tuneShieldHit', pos: this.me.head() });
      if (f && this.wardT * 1000 < F.parryWindowMs * (1 + g.ease) + 150) { this.damage(f, 25, this.me.p); g.tuner.will = Math.min(F.willMax, g.tuner.will + 20); this.bonus += 10; g.note('Turned aside', 1.2); }
      else g.tuner.spend(12);
      return;
    }
    g.hurt(n);
  }
  update(dt, inp) {
    const g = this.g, me = this.me; this.t += dt; this.cool -= dt;
    if (inp.useP) this.buf = F.inputBufferMs / 1000; else this.buf = (this.buf || 0) - dt;
    if (this.buf > 0 && this.cool <= 0 && !this.b.noStrike) { this.buf = 0; this.strike(); }
    let tokens = this.foes.filter(f => f.s === 'wind' || f.s === 'cast').length;
    const maxTok = this.b.tokens || F.foeTokens;
    for (const f of this.foes) {
      const a = f.a; f.t -= dt; f.cd -= dt; f.brace = (f.brace || 0) - dt;
      if (f.s === 'dead') { f.downT = (f.downT || 0) + dt; if (Math.abs(a.knock[0]) + Math.abs(a.knock[1]) > 0.1) drive(a, g.world, 0, 0, dt, { keepYaw: true }); a.speed = 0; if (f.downT > 0.9 && a.down) { a.pose = 'lie'; a.down = false; } continue; }
      if (f.s === 'wait') { if (f.t <= 0 || (!this.alive.length)) { f.s = 'stalk'; a.show = true; a.warped++; g.emit('fx', { name: 'ripple', pos: a.head() }); g.sfx('alienClick', a.p); } continue; }
      const d = dist2(a.p, me.p), sp = (f.speed || F.foeSpeedMps) * (1 - g.ease * 0.4);
      let wx = 0, wz = 0; const [ux, uz] = away(me.p, a.p);
      a.yaw = turnTo(a.yaw, yawTo(a.p, me.p), 6 * dt);
      a.tuning = 0; a.overlay = null;
      if (f.s === 'stalk') {
        const want = f.kind === 'caster' ? 8 : F.foeReachM * 0.8;
        const ready = f.cd <= 0 && tokens < maxTok;
        const hold = ready ? want : Math.max(want, 3.5);
        if (d > hold + 0.3) { wx = ux * sp; wz = uz * sp; }
        else if (d < hold - 1.5) { wx = -ux * sp * 0.6; wz = -uz * sp * 0.6; }
        else if (!ready) { wx = -uz * f.orbit * 1.1; wz = ux * f.orbit * 1.1; }
        if (ready && d < (f.kind === 'caster' ? 22 : F.foeReachM + 0.6)) {
          tokens++; f.s = f.kind === 'caster' ? 'cast' : 'wind'; f.t = f.wind = (f.kind === 'caster' ? F.foeCastWindupSec : F.foeWindupSec) * (1 + g.ease);
          g.sfx(f.kind === 'caster' ? 'tuneCharge' : 'alienClick', a.p); g.emit('warn', { a });
        }
      } else if (f.s === 'wind') {
        a.overlay = 'aim'; a.tremble = 1;
        if (f.t <= 0) {
          a.tremble = 0; g.emit('act', { a, name: 'slash', at: this.me }); g.sfx('whoosh', a.p);
          if (d < F.foeReachM + 0.7) this.hitMe(f.dmg || F.foeDamage, f);
          if (f.s === 'wind') { f.s = 'rest'; f.t = F.foeRecoverSec; f.cd = 1.5 + g.rand() * 1.5; }
        }
      } else if (f.s === 'cast') {
        a.overlay = 'tunePush'; a.tuning = 1;
        if (f.t <= 0) {
          const from = a.head(), to = me.head(); to[1] -= 0.3; const L = dist3(from, to);
          this.bolts.push({ p: from, v: from.map((c, i) => (to[i] - c) / L * F.foeBoltMps * (1 - g.ease * 0.4)), t: 3, f });
          g.sfx('tunePush', a.p); f.s = 'rest'; f.t = 1; f.cd = 2.5 + g.rand() * 2;
        }
      } else if (f.t <= 0) { f.s = 'stalk'; a.tremble = 0; if (f.cd < 0.5) f.cd = 0.6; }
      if (f.s !== 'wind') a.tremble = 0;
      for (const o of this.foes) if (o !== f && o.s !== 'dead' && o.s !== 'wait') { const e = dist2(a.p, o.a.p); if (e < 1.2 && e > 0.01) { wx += (a.p[0] - o.a.p[0]) / e * 2; wz += (a.p[2] - o.a.p[2]) / e * 2; } }
      drive(a, g.world, wx, wz, dt, { keepYaw: true });
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const o = this.bolts[i]; o.t -= dt; for (let k = 0; k < 3; k++) o.p[k] += o.v[k] * dt;
      const c = me.head(); c[1] -= 0.4;
      if (dist3(o.p, c) < (this.ward ? 1.3 : 0.6)) { this.hitMe(F.foeBoltDamage, null); this.bolts.splice(i, 1); }
      else if (o.t <= 0) this.bolts.splice(i, 1);
    }
    if (this.b.survive) { this.left -= dt; if (this.left <= 0) return true; }
    return this.kills >= this.need && (this.outT = (this.outT || 0) + dt) > 0.8;
  }
  end() { super.end(); this.g.intensity = 0.3; for (const f of this.foes || []) { f.a.driven = false; f.a.overlay = null; f.a.tuning = 0; f.a.tremble = 0; f.a.knock = [0, 0]; if (f.a.down) { f.a.pose = 'lie'; f.a.down = false; } } }
  skip() {
    const g = this.g; let n = 0; const need = this.b.need || this.b.foes.length;
    for (const t of this.b.traps || []) g.runNow(t.cmds);
    for (let f of this.b.foes) {
      if (typeof f === 'string') f = { id: f };
      const a = g.actors.get(f.id) || g.spawn(f.id, [f.is || 'stranger', f.at, {}]);
      if (f.at) { const m = g.where(f.at); a.place(m.p, m.yaw); }
      if (n++ < need && !this.b.survive) { a.pose = f.spare || this.b.spare ? 'kneel' : 'lie'; a.held = null; g.runNow(f.then); }
    }
    for (const e of this.b.each || []) g.runNow(e);
  }
  prompt() {
    if (this.cur) return { key: 'tune', hold: true, text: this.cur.label || 'Bring it down', alt: this.b.noStrike ? null : 'Strike' };
    return this.b.noStrike ? null : { key: 'use', text: this.b.melee ? 'Strike' : 'Force back', alt: this.b.noWard ? null : 'Ward' };
  }
  marks() { return [...this.alive.map(f => ({ p: [f.a.p[0], f.a.p[1] + f.a.h + 0.3, f.a.p[2]], kind: f.s === 'wind' || f.s === 'cast' ? 'warn' : 'foe', v: f.hp / f.max })), ...this.traps.filter(t => !t.used).map(t => ({ p: this.g.aim(t.at), kind: 'tune', label: t.label }))]; }
  meter() { if (this.cur?.v > 0) return { label: 'Will', v: this.cur.v }; if (this.b.survive) return { label: 'Hold out', v: 1 - this.left / this.b.survive, text: `${Math.ceil(this.left)}s` }; return { label: 'Health', v: this.g.health / F.healthMax, health: true, text: `${this.kills} / ${this.need}` }; }
  bot(inp) {
    const t = this.traps.find(x => !x.used);
    if (t && this.alive.length && (this.b.noStrike || this.t > 1)) { const p = this.g.pos(t.at); if (dist2(p, this.me.p) > (t.range || 14) * 0.8) return steer(this.g, inp, p, this.st); aimBot(this.g, inp, p); this.cur = t; inp.tune = true; return; }
    const f = this.alive.sort((a, b) => dist2(a.a.p, this.me.p) - dist2(b.a.p, this.me.p))[0]; if (!f) return;
    aimBot(this.g, inp, f.a.p);
    if (dist2(f.a.p, this.me.p) > (this.b.melee ? 2 : 6)) { inp.my = 1; inp.run = true; }
    else if (f.s === 'wind' && f.t < 0.2) inp.jumpP = true;
    else if (this.cool <= 0) press(inp);
  }
}

// ---------------------------------------------------------------- stealth
// guards: [{ id, path: [marks], at, look: [marks] }]. Reach `at`, visiting `via` in order.
class Sneak extends Task {
  start() {
    const g = this.g; g.sneaking = true; this.alert = 0; this.st = {}; this.i = 0; this.route = [...list(this.b.via), this.b.at];
    this.guards = (this.b.guards || []).map(s => { const a = g.actor(s.id); a.driven = true; a.route = null; return { ...s, a, i: 0, wait: 0, yaw0: a.yaw, t: 0 }; });
    g.intensity = 0.5; this.grace = 1;
  }
  sees(gd) {
    const a = gd.a, me = this.me, d = dist2(a.p, me.p), R = (gd.sight || this.b.sight || F.sightM) * (1 - this.g.ease * 0.5) * (this.loud ? F.loudSightMul : F.sneakSightMul);
    if (d > R || !a.show) return 0;
    if (Math.abs(wrap(yawTo(a.p, me.p) - a.yaw)) > F.sightFovDeg * Math.PI / 360 && d > 1.5) return 0;
    if (!this.g.world.clear(a.head(), me.head())) return 0;
    return 1.4 - d / R;
  }
  update(dt, inp) {
    const g = this.g; this.grace -= dt;
    if (this.busy(dt)) return false;
    this.t += dt; this.loud = inp.run && this.me.speed > 2;
    g.sneaking = !inp.run;
    let seen = 0;
    for (const gd of this.guards) {
      const a = gd.a; gd.t += dt; a.speed = 0;
      if (gd.off) continue;
      if (gd.path) {
        if (gd.wait > 0) gd.wait -= dt;
        else {
          const p = g.pos(gd.path[gd.i]), d = dist2(a.p, p), s = (gd.speed || 1.3) * dt;
          if (d <= s) { gd.i = (gd.i + 1) % gd.path.length; gd.wait = gd.pause ?? 1.5; }
          else { a.yaw = turnTo(a.yaw, yawTo(a.p, p), 4 * dt); a.p[0] += (p[0] - a.p[0]) / d * s; a.p[2] += (p[2] - a.p[2]) / d * s; a.speed = gd.speed || 1.3; const f = g.world.floor(a.p[0], a.p[2], a.p[1]); if (Math.abs(f - a.p[1]) < 1) a.p[1] = f; }
        }
      } else if (gd.sweep !== 0) a.yaw = gd.yaw0 + Math.sin(gd.t * (gd.rate || 0.5)) * (gd.sweep ?? 0.8);
      const s = this.sees(gd); gd.seeing = s > 0; seen = Math.max(seen, s);
      if (s > 0 && dist2(a.p, this.me.p) < F.caughtM && this.grace <= 0) this.alert = 1;
    }
    if (this.grace <= 0) this.alert = clamp(this.alert + (seen ? seen * F.detectPerSec * (1 - g.ease) : -F.calmPerSec) * dt, 0, 1);
    g.post.dread = this.alert * 0.7;
    if (this.alert >= 1) { g.fail(this.b.lost || 'You were seen.'); return false; }
    const p = g.pos(this.route[this.i]);
    if (this.near(p, this.b.r || 1.5) && (!this.b.use?.[this.i] || inp.useP)) {
      const e = this.b.each?.[this.i];
      this.i++;
      if (this.i >= this.route.length) { if (e) g.runSide(e); return true; }
      g.sfx('uiOk'); this.play(e, !this.b.hold);
    }
    return false;
  }
  end() { super.end(); this.g.post.dread = 0; this.g.intensity = 0.2; for (const gd of this.guards || []) { gd.a.driven = false; gd.a.speed = 0; } }
  skip() { for (const e of this.b.each || []) this.g.runNow(e); const m = this.g.where(this.b.at); this.me.place(m.p, m.yaw); }
  prompt() { const u = this.b.use?.[this.i]; return u && !this.sub && this.near(this.g.pos(this.route[this.i]), this.b.r || 1.5) ? { key: 'use', text: u } : null; }
  marks() { return this.sub ? [] : [{ p: this.g.aim(this.route[Math.min(this.i, this.route.length - 1)]), kind: 'go' }, ...this.guards.filter(x => x.a.show && !x.off).map(x => ({ p: [x.a.p[0], x.a.p[1] + x.a.h + 0.3, x.a.p[2]], kind: x.seeing ? 'warn' : 'guard' }))]; }
  meter() { return { label: this.alert > 0.05 ? 'Suspicion' : 'Unseen', v: this.alert, warn: true }; }
  bot(inp) { if (this.sub) { inp.next = true; return; } this.grace = 1; const p = this.g.pos(this.route[this.i]); if (this.b.use?.[this.i] && this.near(p, 1.2)) press(inp); else steer(this.g, inp, p, this.st, false); }
}

// ---------------------------------------------------------------- chase: flee pursuers along a route
class Chase extends Task {
  start() {
    const g = this.g; this.run = true; this.st = {}; this.i = 0; this.route = [...list(this.b.via), this.b.at];
    this.trail = [this.me.p.slice()];
    this.pack = list(this.b.by).map((id, i) => { const a = g.actor(id); a.driven = true; a.show = true; a.pose = null; a.route = null; return { a, i: 0, lag: i * 0.6, joined: false }; });
    g.intensity = 1; this.grace = 1.5;
  }
  update(dt) {
    const g = this.g, me = this.me; this.t += dt; this.grace -= dt;
    if (dist3(this.trail[this.trail.length - 1], me.p) > 0.8) this.trail.push(me.p.slice());
    let closest = 1e9;
    for (const c of this.pack) {
      if (this.t < c.lag) continue;
      const d = dist2(c.a.p, me.p); closest = Math.min(closest, d);
      let sp = (this.b.speed || F.chaseMps) * (1 - g.ease * 0.4);
      if (d > 14) sp *= 1 + F.chaseRubber * 4; else if (d < 5) sp *= 1 - F.chaseRubber * 2;
      const tgt = d < 6 || c.i >= this.trail.length ? me.p : this.trail[c.i];
      const e = dist2(c.a.p, tgt), s = sp * dt;
      if (e <= s) { c.a.p[0] = tgt[0]; c.a.p[2] = tgt[2]; if (c.i < this.trail.length) c.i++; }
      else { c.a.p[0] += (tgt[0] - c.a.p[0]) / e * s; c.a.p[2] += (tgt[2] - c.a.p[2]) / e * s; c.a.yaw = turnTo(c.a.yaw, yawTo(c.a.p, tgt), 8 * dt); }
      c.a.p[1] = damp(c.a.p[1], tgt[1], 10, dt); c.a.speed = sp; c.a.walkGait = c.a.alien ? 'glide' : 'run';
      if (this.grace <= 0 && d < F.chaseCatchM && Math.abs(c.a.p[1] - me.p[1]) < 1.5) { g.fail(this.b.lost || 'They caught you.'); return false; }
    }
    this.closest = closest;
    if (this.b.shots && (this.shotT = (this.shotT ?? 1.5) - dt) <= 0) { this.shotT = 1.6 + g.rand() * 1.5; const c = this.pack[0]; g.sfx('gunshot', c.a.p); g.emit('fx', { name: 'muzzle', pos: c.a.head() }); g.emit('fx', { name: 'sparks', pos: [me.p[0] + g.rand.range(-1, 1), me.p[1] + 1.8, me.p[2] + g.rand.range(-1, 1)] }); g.shake(0.15); }
    if (this.near(g.pos(this.route[this.i]), this.b.r || 2.2)) {
      const e = this.b.each?.[this.i]; if (e) this.play(e, true);
      if (++this.i >= this.route.length) return true;
    }
    return false;
  }
  end() { super.end(); this.g.intensity = 0.4; for (const c of this.pack || []) { c.a.driven = false; c.a.speed = 0; } }
  skip() { for (const e of this.b.each || []) this.g.runNow(e); const m = this.g.where(this.b.at); this.me.place(m.p, m.yaw); }
  marks() { return [{ p: this.g.aim(this.route[Math.min(this.i, this.route.length - 1)]), kind: 'go' }]; }
  meter() { return { label: 'Pursuit', v: clamp(1 - (this.closest ?? 20) / 20, 0, 1), warn: true }; }
  bot(inp) { this.grace = 1; steer(this.g, inp, this.g.pos(this.route[this.i]), this.st); }
}

// ---------------------------------------------------------------- follow someone, perhaps unseen
class Follow extends Task {
  start() {
    const g = this.g; this.a = g.actor(this.b.who); this.st = {}; this.i = 0; this.alert = 0; this.far = 0;
    this.pts = typeof this.b.path === 'string' ? g.kit.paths[this.b.path] : this.b.path.map(r => g.pos(r));
    this.a.pose = null; this.a.show = true; this.leg();
  }
  leg() { if (this.i < this.pts.length) this.g.moveTo(this.a, this.pts[this.i], { gait: this.b.gait || this.a.gait || 'walk', speed: this.b.speed, direct: this.b.direct }); }
  update(dt) {
    const g = this.g, a = this.a, d = dist2(a.p, this.me.p); this.t += dt;
    const tail = this.b.tail, far = this.b.far || (tail ? F.followFarM : 9);
    if (a.route) { a.route.base ||= a.route.speed; a.route.speed = !tail && d > far ? 0.0001 : a.route.base; }
    else if (this.i < this.pts.length) {
      const e = this.b.each?.[this.i]; if (e) this.play(e, true);
      this.i++;
      if (this.b.glance?.includes(this.i - 1)) { this.glance = 2.2; a.faceTo = a.yaw + Math.PI; g.note('Keep out of sight', 2); }
      else this.leg();
    }
    if (this.glance > 0) { this.glance -= dt; if (this.glance <= 0) this.leg(); }
    if (tail) {
      const close = d < (this.b.near || F.followNearM) || (this.glance > 0 && this.glance < 1.6 && d < 14 && g.world.clear(a.head(), this.me.head()));
      this.alert = clamp(this.alert + (close ? 0.7 * (1 - g.ease) : -0.4) * dt, 0, 1);
      if (this.alert >= 1) { g.fail(this.b.lost || 'You were noticed.'); return false; }
      this.far = d > far * (1 + g.ease) ? this.far + dt : 0;
      if (this.far > F.followLoseSec) { g.fail('You lost sight of them.'); return false; }
    }
    return this.i >= this.pts.length && d < (this.b.r || (tail ? far : 5));
  }
  skip() { const pts = typeof this.b.path === 'string' ? this.g.kit.paths[this.b.path] : this.b.path.map(r => this.g.pos(r)); const a = this.g.actor(this.b.who), e = pts[pts.length - 1], p = pts[pts.length - 2] || a.p; const y = yawTo(p, e); a.place(e, y); a.show = true; for (const c of this.b.each || []) this.g.runNow(c); const back = this.b.tail ? 6 : 1.8; this.me.place([e[0] - Math.sin(y) * back, e[1], e[2] - Math.cos(y) * back], y); this.g.world.collide(this.me.p); }
  marks() { return [{ p: [this.a.p[0], this.a.p[1] + this.a.h + 0.3, this.a.p[2]], kind: 'go' }]; }
  meter() { return this.b.tail ? (this.far > 0 ? { label: 'Losing them', v: this.far / F.followLoseSec, warn: true } : { label: 'Keep your distance', v: this.alert, warn: true }) : null; }
  bot(inp) { this.alert = 0; this.far = 0; const d = dist2(this.a.p, this.me.p); if (d > (this.b.tail && this.i < this.pts.length ? 7 : 2.5)) steer(this.g, inp, this.a.p, this.st, d > 6); }
}

// ---------------------------------------------------------------- a contest of wills
class Clash extends Task {
  start() { this.moves = true; this.v = this.b.from ?? 0.4; this.foe = this.b.foe ? this.g.actor(this.b.foe) : null; this.n = 0; this.next = 2; this.gather = 0; this.surge = 0; this.gap = 0; this.kick = 0; if (this.b.cam) this.g.exec({ cam: this.b.cam }); this.g.intensity = 1; this.g.sfx('clash'); if (this.me && !this.b.keepPose) this.me.pose = this.me.fly ? 'floatTune' : 'tuneStrain'; if (this.foe) { this.foe.pose = this.foe.fly ? 'floatTune' : 'tunePush'; this.foe.tuning = 1; } }
  tune(dt, inp, down) {
    const g = this.g, T = g.tuner, k = (1 + g.ease) * (1 + T.extra * 0.5);
    const to = this.foe ? this.foe.head() : g.aim(this.b.at), from = this.me.head();
    const mid = () => from.map((c, i) => c + (to[i] - c) * (0.15 + this.v * 0.7));
    // Now and then the other will gathers and surges. Answer the surge to turn it.
    if (!g.o.assist) {
      if (this.surge > 0) { this.surge -= dt; if (this.surge <= 0) { this.next = F.clashSurgeGapSec; g.shake(0.3); } }
      else if (this.gather > 0) { this.gather -= dt; if (this.gather <= 0) { this.surge = F.clashSurgeSec * (1 + g.ease); g.sfx('clash', to, 0.7); g.shake(0.4); g.emit('fx', { name: 'arc', pos: to, to: mid(), scale: this.me.fly ? 3 : 1 }); } }
      else if ((this.next -= dt) <= 0) { this.gather = F.clashGatherSec; g.sfx('tuneCharge', to, 0.8); if (this.foe) this.foe.tremble = 1; }
      if (this.foe) this.foe.tremble = this.gather > 0 || this.surge > 0 ? 1 : 0;
    }
    const wave = 0.75 + 0.5 * Math.max(0, Math.sin(this.t * 1.7));
    const push = (0.11 + ((this.b.push || 0.11) - 0.11) * 0.5) * wave * (1 - g.ease * 0.5) * (this.surge > 0 ? F.clashSurgeMul : 1);
    const gain = down ? F.clashPushPerSec * 0.62 * k : 0;
    this.gap -= dt; this.kick = damp(this.kick, 0, 6, dt);
    if (inp.useP || inp.tuneP) {
      if (this.surge > 0 || this.gather > 0 && this.gather < 0.15) {
        this.surge = this.gather = 0; this.next = F.clashSurgeGapSec; this.v += F.clashCounter * k; this.kick = 1; this.bonus += F.scorePerfect / 2;
        g.sfx('tunePush'); g.sfx('impact', null, 0.6); g.hitStop(); g.shake(0.45); g.emit('fx', { name: 'shockwave', pos: mid(), scale: this.me.fly ? 4 : 1.5 }); g.note('Turned against them', 1.2);
      } else if (this.gap <= 0) { this.gap = F.clashPressGapSec; this.v += F.clashPerPress * k; this.kick = Math.max(this.kick, 0.3); }
    }
    const net = gain - push * (this.t < 1 ? 0.3 : 1);
    this.v = clamp(this.v + net * (net > 0 ? F.clashPace : 1) * dt, 0, 1);
    T.busy = true; T.exert(dt, to, 1, 'tuneStrain'); if (this.me.pose) this.me.overlay = null;
    T.beam = { from, to, power: 1, kind: 'clash', clash: clamp(0.15 + this.v * 0.7 + this.kick * 0.08 - (this.surge > 0 ? 0.08 : 0), 0.05, 0.95) };
    return true;
  }
  update(dt) {
    const g = this.g; this.t += dt; g.cam.shake = Math.max(g.cam.shake, this.surge > 0 ? 0.4 : 0.25);
    if (this.b.drive) { const t = g.thing(this.b.drive); t.v = this.v; syncThing(t); }
    this.b.each?.(g, this.v, dt);
    const steps = this.b.steps || []; if (this.n < steps.length && this.v > 0.4 + 0.6 * (this.n + 1) / (steps.length + 1)) this.play(steps[this.n++], true);
    if (this.v <= 0) { if (this.b.soft) { this.v = 0.3; g.hurt(20, true); } else g.fail(this.b.lost || 'Their will broke yours.'); return false; }
    if (this.v >= 1) { g.sfx('clash'); g.shake(0.8); g.hitStop(F.killStopMs); g.emit('fx', { name: 'shockwave', pos: this.foe ? this.foe.head() : g.aim(this.b.at), scale: 3 }); g.emit('flash', { k: 0.5 }); g.stats.tuned++; return true; }
    return false;
  }
  end() { super.end(); if (this.me && !this.b.keepPose) this.me.pose = this.me.fly ? 'float' : null; if (this.foe) { this.foe.tuning = 0; this.foe.tremble = 0; this.foe.pose = this.foe.fly ? 'float' : null; } if (this.b.cam) this.g.cam.shot = null; }
  skip() { if (this.b.drive) { const t = this.g.thing(this.b.drive); t.v = 1; syncThing(t); } for (const s of this.b.steps || []) this.g.runNow(s); }
  get heaving() { return this.surge > 0; }
  prompt() { return this.surge > 0 ? { key: 'tune', hold: true, text: 'Hold fast', alt: 'Counter now!' } : { key: 'tune', hold: true, text: this.b.label || 'Overpower', alt: this.gather > 0 ? 'Get ready' : 'Push harder' }; }
  meter() { return { label: this.surge > 0 ? 'Counter!' : this.gather > 0 ? 'Their will gathers' : this.b.unit || 'Clash of wills', v: this.v, clash: true, warn: this.surge > 0 || this.gather > 0 }; }
  bot(inp) { inp.tune = true; if (this.surge > 0 ? this.surge < F.clashSurgeSec * 0.7 : this.gather <= 0 && (this.k = (this.k || 0) + 1) % 16 === 0) inp.useP = true; }
}

Object.assign(TASKS, { fight: Fight, sneak: Sneak, chase: Chase, follow: Follow, clash: Clash });
export { Fight };
