// Set pieces: performances, puzzles, the maze, vehicles, watching, the duel.
import { F } from './feel.js';
import { clamp, lerp, damp, wrap, yawTo, dist2, dist3, turnTo, rng } from './util.js';
import { syncThing } from './kit.js';
import { ride } from './actor.js';
import { Task, press, TASKS } from './tasks.js';
import { handle } from './tuner.js';
import './action.js';

class Fixed extends Task {
  start() { this.moves = true; this.keepPose = true; if (this.b.cam) this.g.exec({ cam: this.b.cam }); if (this.b.pose && this.me) this.me.pose = this.b.pose; }
  end() { super.end(); if (this.b.cam) this.g.cam.shot = null; if (this.b.pose && this.me && !this.b.keepPose) this.me.pose = null; this.g.choice = null; }
}

// Press in time. Never fails; accuracy earns score.
class Rhythm extends Fixed {
  start() {
    super.start(); const n = this.b.n || 10, per = this.b.period || F.beatPeriodSec, pat = this.b.pattern || [1, 1, 1.5, 0.5, 1, 2];
    let t = 1.6; this.notes = []; for (let i = 0; i < n; i++) { this.notes.push({ t, hit: 0 }); t += per * pat[i % pat.length]; }
    this.len = t + 0.5; this.hits = 0; this.streak = 0; this.fb = ''; this.fbT = 0;
  }
  tune() { return true; }
  update(dt, inp) {
    this.t += dt; this.fbT -= dt; const g = this.g, w = F.beatWindowMs / 1000 * (1 + g.ease);
    if (inp.useP || inp.tuneP || inp.jumpP) {
      const n = this.notes.find(n => !n.hit && Math.abs(n.t - this.t) < w);
      if (n) { n.hit = 1; this.hits++; this.streak++; const perfect = Math.abs(n.t - this.t) < F.beatPerfectMs / 1000; this.bonus += perfect ? 15 : 8; this.fb = perfect ? 'Perfect' : 'Good'; this.fbT = 0.6; g.emit('sfx', { id: this.b.sfx || 'uiMove', rate: 1 + Math.min(this.streak, 8) * 0.06, vol: 0.6 }); if (this.b.act && this.me) g.emit('act', { a: this.me, name: this.b.act }); if (this.b.drive) { const th = g.thing(this.b.drive); th.v = this.hits / this.notes.length; syncThing(th); } }
      else this.streak = 0;
    }
    for (const n of this.notes) if (!n.hit && this.t - n.t > w) { n.hit = -1; this.streak = 0; this.fb = 'Missed'; this.fbT = 0.5; }
    const cues = this.b.cues || []; this.ci ||= 0;
    while (this.ci < cues.length && this.t >= cues[this.ci][0] * this.len) this.play(cues[this.ci++][1], true);
    return this.t > this.len;
  }
  skip() { for (const c of this.b.cues || []) this.g.runNow(c[1]); if (this.b.drive) { const th = this.g.thing(this.b.drive); th.v = 1; syncThing(th); } }
  prompt() { return { key: 'use', text: this.b.label || 'Keep time' }; }
  meter() { return { label: this.fbT > 0 ? this.fb : this.b.unit || 'Rhythm', v: this.t / this.len, notes: this.notes.filter(n => !n.hit && n.t - this.t < 2.5).map(n => (n.t - this.t) / 2.5) }; }
  bot(inp) { if (this.notes.some(n => !n.hit && Math.abs(n.t - this.t) < 0.02)) press(inp); }
}

// Keep a drifting needle inside the band.
class Balance extends Fixed {
  start() { super.start(); this.x = 0; this.vx = 0; this.v = 0; this.r = rng(5); this.push = 0; this.pt = 0; }
  tune() { return true; }
  update(dt, inp) {
    const g = this.g; this.t += dt; this.pt -= dt;
    if (this.pt <= 0) { this.pt = 0.8 + this.r(); this.push = (this.r() < 0.5 ? -1 : 1) * F.balanceDrift * (0.6 + this.r() * 0.8) * (1 - g.ease * 0.6); }
    const u = inp.mx || (inp.tune ? -Math.sign(this.x) * 0.6 : 0);
    this.vx = damp(this.vx, this.push + u * F.balancePush * 0.6, 4, dt); this.x = clamp(this.x + this.vx * dt, -1, 1);
    const zone = F.balanceZone * (1 + g.ease); this.inZone = Math.abs(this.x) < zone; this.zone = zone;
    this.v = clamp(this.v + (this.inZone ? 1 : -0.4) * dt / (this.b.time || 6), 0, 1);
    if (this.me) this.me.tremble = this.inZone ? 0.2 : 1;
    if (!this.inZone) g.cam.shake = Math.max(g.cam.shake, 0.2);
    if (this.b.drive) { const th = g.thing(this.b.drive); th.v = this.v; syncThing(th); }
    const steps = this.b.steps || []; this.n ||= 0; if (this.n < steps.length && this.v > (this.n + 1) / (steps.length + 1)) this.play(steps[this.n++], true);
    return this.v >= 1;
  }
  end() { super.end(); if (this.me) this.me.tremble = 0; }
  skip() { for (const s of this.b.steps || []) this.g.runNow(s); if (this.b.drive) { const th = this.g.thing(this.b.drive); th.v = 1; syncThing(th); } }
  prompt() { return { key: 'move', text: this.b.label || 'Steer left and right to hold steady' }; }
  meter() { return { label: this.b.unit || 'Balance', v: this.v, needle: this.x, zone: this.zone }; }
  bot(inp) { inp.mx = clamp(-this.x * 4 - this.vx, -1, 1); }
}

// A run of questions with one right answer each. rounds: [{ q, opts: [text | {text, cmds}], a, ask, ok, no }]
class Solve extends Fixed {
  start() { super.start(); this.i = -1; this.miss = 0; this.next(); }
  next() {
    this.i++; const r = this.r = this.b.rounds[this.i]; if (!r) { this.fin = true; return; }
    this.wrong = new Set(); this.ask(); if (r.ask) { this.g.choice = null; this.play(r.ask); this.pending = true; }
  }
  ask() { this.shown = this.r.opts.map((o, i) => i).filter(i => !this.wrong.has(i)); this.g.choice = { q: this.r.q, opts: this.shown.map(i => this.r.opts[i].text ?? this.r.opts[i]), solve: true }; this.wait = 0; }
  update(dt, inp) {
    if (this.fin) return true;
    if (this.busy(dt)) return false;
    if (this.after) { this.after = false; this.next(); return !!this.fin; }
    if (this.pending) { this.pending = false; this.ask(); }
    this.wait += dt;
    if (inp.pick >= 0 && inp.pick < this.shown.length && this.wait > 0.2) {
      const i = this.shown[inp.pick], o = this.r.opts[i]; inp.pick = -1; this.g.choice = null;
      if (i === this.r.a) { this.g.sfx(this.b.sfx || 'found'); this.bonus += this.wrong.size ? 10 : F.scorePerfect; this.after = true; this.play([o.cmds, this.r.ok].filter(Boolean)); }
      else { this.wrong.add(i); this.miss++; this.g.sfx('tuneFail', null, 0.6); this.g.shake(0.15); this.pending = true; const c = o.cmds || this.r.no || this.b.no; if (c) this.play(c); else this.g.note(this.b.noText || 'That doesn\'t fit.', 2.5); }
    }
    return false;
  }
  skip() { for (const r of this.b.rounds) { this.g.runNow(r.ask); this.g.runNow(r.opts[r.a].cmds); this.g.runNow(r.ok); } }
  bot(inp) { if (this.sub) inp.next = true; else if (this.g.choice) inp.pick = this.shown.indexOf(this.g.botThorough && !this.miss && this.r.opts.length > 1 ? (this.r.a ? 0 : 1) : this.r.a); }
}

// Guide a rat inward through a spiral maze. Rings with one gap each; some gaps shift.
class Maze extends Fixed {
  start() {
    super.start(); const r = rng(this.b.seed || 3); this.rings = this.b.rings || 5;
    this.gaps = Array.from({ length: this.rings }, (_, i) => ({ a: r() * 6.28, w: 0.42 * (1 + this.g.ease * 0.5), spin: i % 2 ? (i % 4 === 1 ? 0.25 : -0.25) : 0 }));
    this.ring = 0; this.a = this.gaps[0].a + 2.5; this.rad = 0; this.th = this.b.th ? this.g.thing(this.b.th) : null;
  }
  tune() { return true; }
  update(dt, inp) {
    this.t += dt; for (const gp of this.gaps) gp.a += gp.spin * dt;
    const gp = this.gaps[this.ring];
    if (gp) {
      this.a += (inp.mx || 0) * 1.9 * dt;
      const open = Math.abs(wrap(this.a - gp.a)) < gp.w / 2 + 0.05; this.open = open;
      if (open && (inp.my > 0.3 || inp.useP || inp.tuneP)) { this.ring++; this.g.sfx('click'); const c = this.b.each?.[this.ring - 1]; if (c) this.play(c, true); }
    }
    this.rad = damp(this.rad, this.ring, 8, dt);
    if (this.th) { this.th.maze = this; this.th.v = this.rad / this.rings; }
    return this.ring >= this.rings && this.rad > this.rings - 0.1;
  }
  skip() { for (const c of Object.values(this.b.each || {})) this.g.runNow(c); }
  prompt() { return this.open ? { key: 'use', text: 'Slip through' } : { key: 'move', text: 'Steer around the ring to find the gap' }; }
  meter() { return { label: 'Toward the centre', v: this.ring / this.rings, maze: this }; }
  bot(inp) { const gp = this.gaps[this.ring]; if (!gp) return; const d = wrap(gp.a - this.a); inp.mx = clamp(d * 4, -1, 1); if (this.open) inp.my = 1; }
}

// Drive a car or row a boat through checkpoints. Stops along the way can hold
// the vehicle for an obstacle that must be tuned aside.
class Travel extends Task {
  start() {
    const g = this.g, b = this.b; this.moves = true; this.th = g.thing(b.th); this.v = 0; this.i = 0;
    this.pts = (typeof b.path === 'string' ? g.kit.paths[b.path] : b.path.map(r => g.pos(r)));
    this.boat = b.kind === 'boat'; this.max = b.max || (this.boat ? F.boatMps : F.carMaxMps); this.stops = b.stops || {};
    this.y = this.th.pos[1]; this.steerV = 0; this.cleared = new Set();
    if (this.th.body) this.th.body.on = false;
    g.emit('loop', { id: this.boat ? 'water' : 'engine', on: true });
  }
  get stop() { const s = this.stops[this.i]; return s && !this.cleared.has(this.i) ? s : null; }
  tune(dt, inp, down) {
    const s = this.block; if (!s) return false;
    const T = this.g.tuner, at = this.g.aim(s.at);
    if (down) { this.c = (this.c || 0) + dt / ((s.time || 2.2) * (1 - this.g.ease * 0.5)); T.exert(dt, at, 0.5 + this.c * 0.5, 'tuneUp'); if (this.me) this.me.overlay = 'tuneUp'; this.g.cam.shake = Math.max(this.g.cam.shake, 0.15); }
    this.applyStop(s, clamp(this.c || 0, 0, 1));
    if (this.c >= 1) { this.cleared.add(this.i); this.block = null; this.c = 0; this.g.stats.tuned++; this.g.sfx('tuneRelease', at); this.g.emit('fx', { name: 'pulse', pos: at, scale: 3 }); this.g.shake(0.3); this.play(s.then, true); }
    return true;
  }
  applyStop(s, v) {
    if (s.drive) { const t = this.g.thing(s.drive); t.v = v; syncThing(t); }
    if (s.city) for (const [id, to] of Object.entries(s.city)) { const B = this.g.city.get(id); for (const k in to) B[k] = lerp(B.home[k], to[k], v); }
  }
  update(dt, inp) {
    const g = this.g, th = this.th, b = this.b; this.t += dt;
    const tgt = this.pts[this.i], d = dist2(th.pos, tgt), R = b.r || (this.boat ? 4 : 9);
    if (this.busy(dt)) { this.v = 0; return false; }
    if (this.stop && d < R * 1.6) { if (!this.block) { this.block = this.stop; this.c = 0; this.play(this.block.begin, true); } }
    let gas = inp.my, st = inp.mx;
    const want = wrap(yawTo(th.pos, tgt) - th.yaw);
    if (this.block) { gas = 0; this.v = damp(this.v, 0, 4, dt); }
    else if (b.auto && Math.abs(gas) < 0.1) gas = b.auto;
    let max = this.max * (b.cap && g.over.length + (g.line ? 1 : 0) > 0 ? b.cap : 1);
    if (b.paced && (g.over.length || g.line)) {
      // stretch the leg so it lasts about as long as what is being said
      let left = d; for (let i = this.i + 1; i < this.pts.length; i++) left += dist2(this.pts[i - 1], this.pts[i]);
      const secs = (g.line ? Math.max(0, g.line.dur - g.line.t) : 0) + g.over.reduce((n, l) => n + (g.o.voice?.dur(l) || 0.9 + l.text.length / F.readCharsPerSec) + F.lineGapSec, 0);
      max = clamp(Math.max(0, left - R) / Math.max(secs, 0.5), this.max * 0.12, this.max);
    }
    if (this.boat) {
      this.v = damp(this.v, gas > 0 ? max * gas : gas * max * 0.3, 1.2, dt);
      if (inp.useP) { this.v = Math.min(max * 1.3, this.v + 1.2); g.sfx('splash', th.pos, 0.4); }
      th.yaw -= st * F.boatTurnRadPerSec * dt; if (Math.abs(st) < 0.1 && this.v > 0.3) th.yaw = turnTo(th.yaw, th.yaw + want, 0.35 * dt);
      this.row = (this.row || 0) + this.v * dt; if (this.row > 3) { this.row = 0; g.sfx('splash', th.pos, 0.3); }
    } else {
      if (gas > 0.05) this.v += F.carAccel * gas * dt; else if (gas < -0.05) this.v -= F.carBrake * -gas * dt; else this.v = damp(this.v, 0, 0.6, dt);
      this.v = clamp(this.v, -5, Math.max(max, this.v - 6 * dt));
      this.steerV = damp(this.steerV, st, 8, dt);
      const grip = clamp(Math.abs(this.v) / 5, 0, 1) * Math.sign(this.v || 1);
      th.yaw -= this.steerV * F.carSteerRadPerSec * grip * dt * (1 - 0.4 * clamp(this.v / 25, 0, 1));
      if (Math.abs(st) < 0.2 && this.v > 1) th.yaw += clamp(want, -1, 1) * F.carAssist * dt;
    }
    const p = [th.pos[0] + Math.sin(th.yaw) * this.v * dt, th.pos[1] + 0.5, th.pos[2] + Math.cos(th.yaw) * this.v * dt];
    if (g.world.collide(p, this.boat ? 1.1 : F.carRadiusM + 0.3, 1.2, 0.6) && !this.boat && Math.abs(this.v) > 6) { g.sfx('thud', p); g.shake(0.3); this.v *= 0.6; }
    th.pos[0] = p[0]; th.pos[2] = p[2]; th.speed = this.v;
    if (th.body) { th.body.x = p[0]; th.body.z = p[2]; }
    if (this.me?.ride) ride(this.me, th);
    if (!this.block && d < R) {
      const e = b.each?.[this.i]; if (e && !this.waiting) this.play(e, true);
      if (b.paced && this.i === this.pts.length - 1 && (g.over.length || g.line)) { this.v *= 0.9; this.waiting = true; return false; }
      if (++this.i >= this.pts.length) { th.speed = 0; return true; }
    }
    return false;
  }
  end() { super.end(); if (this.th) { this.th.speed = 0; syncThing(this.th); } this.g.emit('loop', { id: this.boat ? 'water' : 'engine', on: false }); }
  skip() {
    const g = this.g, b = this.b, th = g.thing(b.th), pts = typeof b.path === 'string' ? g.kit.paths[b.path] : b.path.map(r => g.pos(r));
    for (const s of Object.values(b.stops || {})) { g.runNow(s.begin); this.applyStop(s, 1); g.runNow(s.then); }
    for (const e of Object.values(b.each || {})) g.runNow(e);
    const e = pts[pts.length - 1], p = pts[pts.length - 2] || th.pos; th.yaw = yawTo(p, e); th.pos[0] = e[0]; th.pos[2] = e[2]; syncThing(th);
  }
  prompt() { return this.block ? { key: 'tune', hold: true, text: this.block.label || 'Clear the way' } : this.t < 5 ? { key: 'move', text: this.boat ? 'Row with forward, steer left and right' : 'Drive' } : null; }
  marks() { return this.block ? [{ p: this.g.aim(this.block.at), kind: 'tune' }] : this.pts[this.i] ? [{ p: [this.pts[this.i][0], this.pts[this.i][1] + 2, this.pts[this.i][2]], kind: 'go' }] : []; }
  meter() { return this.block ? { label: 'Will', v: this.c || 0 } : { label: this.boat ? 'Across the water' : 'Route', v: this.i / this.pts.length, text: this.boat ? '' : `${Math.round(Math.abs(this.v) * 2.237)} mph` }; }
  bot(inp) { if (this.block) { inp.tune = true; return; } const d = wrap(yawTo(this.th.pos, this.pts[this.i]) - this.th.yaw); inp.mx = clamp(-d * 3, -1, 1); inp.my = Math.abs(d) > 0.6 && this.v > 7 ? -0.5 : 1; }
}

// An unseen witness. The player drifts between vantage points and attends to
// what is happening; each point plays its part of the scene.
// points: [{ at, label, cmds, cam }]
class Watch extends Task {
  start() { this.free = false; this.keep = true; this.pts = this.b.points.map((p, i) => ({ ...p, i, done: false })); this.sel = 0; this.cd = 0; this.frame(); if (this.b.intro) this.play(this.b.intro); }
  get open() { const o = this.pts.filter(p => !p.done); return this.b.any ? o : o.slice(0, 1); }
  frame() { const p = this.open[this.sel % Math.max(1, this.open.length)]; this.cur = p; if (p) this.g.exec({ cam: p.cam || { on: p.at, kind: 'watch' }, blend: 1.2 }); }
  update(dt, inp) {
    this.cd -= dt;
    if (inp.skip && this.sub) this.g.skipTalk = true;
    if (this.busy(dt)) return false;
    this.g.skipTalk = false;
    if (!this.open.length) return true;
    if (!this.cur || this.cur.done) { this.sel = 0; this.frame(); this.idle = 0; }
    this.idle = (this.idle || 0) + dt;
    const n = this.open.length;
    if (n > 1 && this.cd <= 0 && (Math.abs(inp.mx) > 0.5 || inp.pick >= 0)) { this.sel = inp.pick >= 0 ? inp.pick % n : (this.sel + (inp.mx > 0 ? 1 : n - 1)) % n; this.cd = 0.35; this.frame(); this.g.sfx('uiMove'); }
    if ((inp.useP || inp.tuneP || inp.next) && this.idle > 0.3 || (this.b.auto && this.idle > this.b.auto)) {
      inp.next = false; this.cur.done = true; this.g.sfx('uiOk', null, 0.5);
      if (this.cur.cam) this.g.exec({ cam: this.cur.cam, blend: 1 });
      this.play(this.cur.cmds); this.idle = 0;
    }
    return false;
  }
  end() { super.end(); if (!this.b.keepCam) this.g.cam.shot = null; this.g.cam.talk = null; }
  skip() { for (const p of this.b.points) this.g.runNow(p.cmds); }
  prompt() { return this.sub || !this.cur ? null : { key: 'use', text: this.cur.label || 'Watch', alt: this.open.length > 1 ? 'Look elsewhere' : null }; }
  marks() { return this.sub ? [] : this.open.map(p => ({ p: this.g.aim(p.at), kind: p === this.cur ? 'find' : 'opt', label: p.label })); }
  meter() { return this.pts.length > 1 ? { label: 'Witnessed', v: this.pts.filter(p => p.done).length / this.pts.length, text: `${this.pts.filter(p => p.done).length} / ${this.pts.length}` } : null; }
  bot(inp) { if (this.sub) { inp.next = true; if (this.g.botSkip) inp.skip = true; } else press(inp); }
}

// The duel with Mr. Book. He hurls masses torn from the world and sends out
// rings of force. Strike to throw debris back; hold Tune to seize what he
// throws and return it, or to ward. Works on foot and in flight.
class Duel extends Task {
  start() {
    const g = this.g, b = this.b; this.foe = g.actor(b.foe || 'book'); this.hp = this.max = b.hp || 300; this.rocks = []; this.rings = [];
    this.cd = 2; this.cool = 0; this.phase = 0; this.dodge = !this.me.fly; this.home = this.foe.p.slice(); this.st = {}; this.n = 0; this.ward = 0; this.guard = 0; this.guardT = 0; this.open = 0;
    this.foe.driven = true; this.foe.pose = this.foe.fly ? 'floatTune' : 'command'; g.intensity = 1; this.handles = [];
    this.spots = (b.spots || []).map(s => g.pos(s)); this.goalP = this.home.slice();
  }
  center(a) { const h = a.head(); h[1] -= 0.4; return h; }
  tune(dt, inp, down) {
    const g = this.g, T = g.tuner, c = this.center(this.me);
    const inc = this.rocks.filter(r => r.foe && !r.held).sort((a, b) => dist3(a.p, c) - dist3(b.p, c))[0];
    if (this.grab) {
      const r = this.grab; r.hold += dt; T.exert(dt, r.p, 1, 'tuneUp');
      const f = [Math.sin(g.cam.yaw), 0, Math.cos(g.cam.yaw)], want = [c[0] + f[0] * 3 - f[2] * 1.5, c[1] + 1.2, c[2] + f[2] * 3 + f[0] * 1.5];
      for (let i = 0; i < 3; i++) r.p[i] = damp(r.p[i], want[i], 8, dt);
      if (!down || r.hold > 1.2) { r.held = false; r.foe = false; r.dmg = F.returnDamage; r.t = 4; this.launch(r, this.center(this.foe), 40); this.grab = null; g.sfx('tunePush', r.p); g.emit('act', { a: this.me, name: 'tuneThrow' }); this.bonus += 20; }
      return true;
    }
    if (down && inc && dist3(inc.p, c) < (this.me.fly ? 22 : 12) && T.will > 10) { this.grab = inc; inc.held = true; inc.hold = 0; T.spend(F.seizeCost); g.sfx('tuneLift', inc.p); return true; }
    const wave = this.rings.some(w => !w.done);
    if (down && this.guard > 0 && !wave) { // bear down on his guard
      this.ward = 0; this.guard -= dt * (1 + g.ease) * (1 + T.extra * 0.5) / F.duelBreakSec;
      const fc = this.center(this.foe); T.exert(dt, fc, 1, 'tuneStrain'); if (T.beam) { T.beam.kind = 'clash'; T.beam.clash = 0.5 + 0.4 * (1 - this.guard); }
      g.cam.shake = Math.max(g.cam.shake, 0.15);
      if (this.guard <= 0) this.shatter();
      return true;
    }
    if (down && T.will > 2) { if (!this.ward) g.sfx('tuneShield', c, 0.6); this.ward = 1; T.spend(F.shieldWillPerSec * dt); T.exert(dt, null, 0.7, 'tunePush'); } else this.ward = 0;
    return true;
  }
  launch(r, to, sp) { const L = dist3(r.p, to) || 1; r.v = r.p.map((c, i) => (to[i] - c) / L * sp); r.sp = sp; }
  throwRock(i, n) {
    const g = this.g, f = this.center(this.foe), a = (i / n) * 6.28 + this.t, R = this.me.fly ? 6 : 2.5;
    const r = { p: [f[0] + Math.cos(a) * R, f[1] + 1 + Math.sin(a * 2), f[2] + Math.sin(a) * R], v: [0, 0, 0], foe: true, wait: F.duelWindupSec + i * 0.35, t: 6, size: this.me.fly ? 1.6 : 0.6, dmg: F.duelRockDamage, id: ++this.n };
    this.rocks.push(r);
  }
  // Between bouts he walls himself in. His own missiles break the wall; so does steady pressure.
  raise() {
    const g = this.g; if (g.o.assist || this.b.guard === false) return;
    this.guard = 1; this.guardT = F.duelGuardSec; this.cd = Math.min(this.cd, 0.8); this.k = 0;
    g.sfx('tuneShield', this.foe.p); g.emit('fx', { name: 'ripple', pos: this.center(this.foe), scale: this.me.fly ? 5 : 2 });
    g.note(this.taught ? 'He guards himself again.' : 'He guards himself. Return his missiles or hold Tune.', 3); this.taught = true;
  }
  shatter() {
    const g = this.g, fc = this.center(this.foe); this.guard = 0; this.open = F.duelOpenSec; this.cd = Math.max(this.cd, F.duelOpenSec); this.bonus += F.scorePerfect;
    g.sfx('clash', fc); g.sfx('glassBreak', fc, 0.7); g.shake(0.5); g.hitStop(F.killStopMs); g.emit('fx', { name: 'shockwave', pos: fc, scale: this.me.fly ? 6 : 2.5 }); g.emit('act', { a: this.foe, name: 'hitHeavy' }); g.note('His guard is broken', 1.5);
  }
  hurtFoe(n, back) {
    const g = this.g;
    if (this.guard > 0) {
      if (back) this.shatter();
      else { this.guard -= 0.08; g.sfx('tuneShield', this.foe.p, 0.5); g.emit('fx', { name: 'tuneShieldHit', pos: this.center(this.foe), scale: this.me.fly ? 3 : 1 }); n *= F.duelGuardMul; this.hp = Math.max(1, this.hp - n); if (this.guard <= 0) this.shatter(); return; }
    } else if (this.open > 0) n *= F.duelOpenMul;
    this.hp -= n * (1 + g.ease * 0.5); g.hitStop(); g.shake(0.3); g.sfx('crash', this.foe.p, 0.8);
    g.emit('fx', { name: 'tuneHit', pos: this.center(this.foe), scale: this.me.fly ? 4 : 1.5 }); g.emit('act', { a: this.foe, name: 'hit' });
    const steps = this.b.steps || []; while (this.phase < steps.length && this.hp / this.max < 1 - (this.phase + 1) / (steps.length + 1)) { this.play(steps[this.phase++], true); if (this.spots.length) this.goalP = this.spots[this.phase % this.spots.length]; if (this.hp > 0) this.raise(); }
  }
  update(dt, inp) {
    const g = this.g, me = this.me, foe = this.foe, fly = me.fly; this.t += dt; this.cd -= dt; this.cool -= dt; this.open -= dt;
    if (this.guard > 0 && (this.guardT -= dt) <= 0) this.guard = 0;
    // the opponent circles
    const orb = fly ? 10 : 2.5;
    const tp = [this.goalP[0] + Math.cos(this.t * 0.4) * orb, this.goalP[1] + (fly ? Math.sin(this.t * 0.7) * 4 : 0), this.goalP[2] + Math.sin(this.t * 0.4) * orb];
    for (let i = 0; i < 3; i++) foe.p[i] = damp(foe.p[i], tp[i], 1.2, dt);
    foe.yaw = turnTo(foe.yaw, yawTo(foe.p, me.p), 5 * dt); foe.tuning = 0.6 + 0.4 * Math.sin(this.t * 3);
    const c = this.center(me), fc = this.center(foe);
    if (fly) { // keep the duel framed
      if (Math.abs(inp.lx) < 1e-4) g.cam.yaw = turnTo(g.cam.yaw, yawTo(me.p, foe.p), 1.5 * dt);
      const d = dist3(me.p, foe.p); if (d > 70) for (let i = 0; i < 3; i++) me.p[i] += (foe.p[i] - me.p[i]) / d * (d - 70);
      g.cam.pitch = damp(g.cam.pitch, clamp(0.15 - Math.atan2(foe.p[1] - me.p[1], dist2(me.p, foe.p)) * 0.7, -0.4, 0.7), 2, dt);
    }
    if (inp.useP && this.cool <= 0) {
      this.cool = F.hurlCooldownSec; const weak = g.tuner.will < F.hurlCost + 1; g.tuner.spend(F.hurlCost);
      if (!fly) me.yaw = yawTo(me.p, foe.p);
      const r = { p: [c[0] + g.rand.range(-1.5, 1.5), c[1] - 1, c[2] + g.rand.range(-1.5, 1.5)], foe: false, t: 4, size: fly ? 0.9 : 0.35, dmg: weak ? F.hurlDamage * 0.43 : F.hurlDamage, id: ++this.n };
      this.launch(r, fc, F.hurlMps * (fly ? F.duelFlyMul : 1)); this.rocks.push(r);
      g.sfx('whoosh', c); g.emit('act', { a: me, name: 'tuneThrow' }); g.tuner.strain = 1;
    }
    if (this.cd <= 0 && this.hp > 0) {
      const heat = 1 - this.hp / this.max; this.cd = (F.duelGapSec - heat * 1.3) * (1 + g.ease);
      this.k = (this.k || 0) + 1;
      if (this.k % 3 === 0) { this.rings.push({ p: fc.slice(), r: 0, t: 0, warn: 1.0 }); g.sfx('tuneCharge', fc); g.note('A wave of force is gathering. Ward or move.', 2); }
      else { const n = 1 + Math.min(3, Math.floor(heat * 3) + (this.b.hard ? 1 : 0)); for (let i = 0; i < n; i++) this.throwRock(i, n); g.sfx('brickHit', fc); g.emit('act', { a: foe, name: 'tuneLift' }); }
    }
    for (let i = this.rocks.length - 1; i >= 0; i--) {
      const r = this.rocks[i]; if (r.held) continue;
      if (r.wait > 0) { r.wait -= dt; r.p[1] += dt * 0.8; if (r.wait <= 0) { this.launch(r, c, F.duelRockMps * (fly ? F.duelFlyMul : 1) * (1 - g.ease * 0.4)); g.sfx('whoosh', r.p); } continue; }
      r.t -= dt;
      if (!r.foe) this.launch(r, fc, r.sp);
      for (let k = 0; k < 3; k++) r.p[k] += r.v[k] * dt;
      const tgt = r.foe ? c : fc, hitR = (r.foe ? (this.ward ? 1.8 : 0.8) : F.hurlRadiusM) + r.size * 0.6;
      if (dist3(r.p, tgt) < hitR) {
        if (r.foe) { if (this.ward) { g.tuner.spend(10); g.sfx('tuneShield', c); g.emit('fx', { name: 'tuneShieldHit', pos: r.p }); } else g.hurt(r.dmg); }
        else this.hurtFoe(r.dmg, r.dmg === F.returnDamage);
        g.emit('debris', { pos: r.p.slice(), kind: 'stone', count: 8, size: r.size * 0.4 }); this.rocks.splice(i, 1);
      } else if (r.t <= 0) this.rocks.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const w = this.rings[i];
      if (w.warn > 0) { w.warn -= dt; w.p = fc.slice(); if (w.warn <= 0) { g.sfx('clash', fc); g.emit('fx', { name: 'shockwave', pos: fc, scale: fly ? 8 : 3 }); } continue; }
      const r0 = w.r; w.r += (fly ? 30 : 13) * dt; const d = fly ? dist3(w.p, c) : dist2(w.p, c);
      if (!w.done && r0 < d && w.r >= d) { w.done = true; if (this.ward) { g.tuner.spend(15); g.sfx('tuneShield', c); } else if (fly ? me.speed < 9 : me.dodge <= 0) g.hurt(F.duelWaveDamage); }
      if (w.r > (fly ? 90 : 30)) this.rings.splice(i, 1);
    }
    if (this.hp <= 0) { g.slow = F.slowMoSec; g.shake(0.7); return true; }
    return false;
  }
  end() { super.end(); if (this.foe) { this.foe.driven = false; this.foe.tuning = 0; } }
  skip() { for (const s of this.b.steps || []) this.g.runNow(s); }
  prompt() { const c = this.center(this.me); const inc = this.rocks.some(r => r.foe && dist3(r.p, c) < (this.me.fly ? 22 : 12)); if (this.guard > 0 && !inc && !this.grab && !this.rings.some(w => !w.done)) return { key: 'tune', hold: true, text: 'Break his guard', alt: 'Hurl' };
    return { key: 'use', text: 'Hurl debris', alt: this.grab ? 'Release to return it' : inc ? 'Seize' : 'Ward' }; }
  marks() { return [{ p: [this.foe.p[0], this.foe.p[1] + 2.4, this.foe.p[2]], kind: 'foe', v: this.hp / this.max }]; }
  meter() { return this.guard > 0 ? { label: 'Mr. Book\'s guard', v: this.guard, warn: true, health2: this.g.health / F.healthMax } : { label: this.open > 0 ? 'Mr. Book reels' : 'Mr. Book', v: Math.max(0, this.hp / this.max), warn: true, health2: this.g.health / F.healthMax }; }
  bot(inp) {
    this.g.health = Math.max(this.g.health, 50); this.g.tuner.will = Math.max(this.g.tuner.will, 40);
    if (!this.me.fly) inp.lx = -clamp(wrap(yawTo(this.me.p, this.foe.p) - this.g.cam.yaw), -0.3, 0.3);
    if (this.g.o.deft) { // for show: ward what comes
      const c = this.center(this.me);
      if (this.grab || this.rocks.some(r => r.foe && !(r.wait > 0) && dist3(r.p, c) < (this.me.fly ? 20 : 10)) || this.rings.some(w => w.warn <= 0.2)) { inp.tune = true; return; }
    }
    if (this.guard > 0 && !this.g.o.deft && !this.rocks.some(r => r.foe && dist3(r.p, this.center(this.me)) < (this.me.fly ? 22 : 12))) { inp.tune = true; return; }
    if (this.g.o.deft && this.guard > 0 && this.guardT < F.duelGuardSec - 5) { inp.tune = true; return; }
    if (this.cool <= 0) press(inp);
  }
}

// Free play inside a scripted space until a condition holds.
class Custom extends Task {
  start() { this.s = {}; this.st = {}; if (this.b.stay) { this.moves = true; this.keepPose = true; } if (this.b.cam) this.g.exec({ cam: this.b.cam }); if (this.b.tune) this.tune = (dt, inp, down) => this.b.tune(this.g, this.s, dt, inp, down, this); if (this.b.handles) this.handles = this.b.handles.map(h => handle(this.g, h)); this.b.start?.(this.g, this.s, this); }
  update(dt, inp) { if (this.busy(dt)) return false; this.t += dt; return !!this.b.update(this.g, this.s, dt, inp, this); }
  skip() { this.b.skip?.(this.g); }
  end() { super.end(); if (this.b.cam) this.g.cam.shot = null; if (this.s) this.b.end?.(this.g, this.s); }
  marks() { return this.b.marks?.(this.g, this.s) || []; }
  prompt() { return this.b.prompt?.(this.g, this.s) || null; }
  meter() { return this.b.meter?.(this.g, this.s) || null; }
  bot(inp) { this.b.bot?.(this.g, this.s, inp, this); }
}

Object.assign(TASKS, { rhythm: Rhythm, balance: Balance, solve: Solve, maze: Maze, travel: Travel, watch: Watch, duel: Duel, custom: Custom });
export { TASKS };
