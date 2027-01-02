// Movement, driving and the rules of each kind of challenge. No rendering here.
import { T } from './tuning.js';
import { clamp, damp, wrap, dampAngle, dist2, mulberry } from './world.js';

export function shapeStick(x, y) {
  const m = Math.hypot(x, y); if (m < T.stickDeadZone) return [0, 0];
  const k = Math.min(1, (m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve;
  return [x / m * k, y / m * k];
}

// One queued press that survives a short lockout.
export class Buffer {
  constructor(ms = T.inputBufferMs) { this.ms = ms; this.at = -1e9; }
  press(now) { this.at = now; }
  take(now) { if (now - this.at <= this.ms) { this.at = -1e9; return true; } return false; }
  clear() { this.at = -1e9; }
}

export class Body {
  constructor(p) { this.x = p.x; this.y = p.y || 0; this.z = p.z; this.ry = p.ry || 0; this.vx = 0; this.vz = 0; this.speed = 0; this.turn = 0; }
  place(p) { this.x = p.x; this.y = p.y || 0; this.z = p.z; this.ry = p.ry || 0; this.vx = this.vz = this.speed = 0; }
  // mx, mz: desired direction in world space, length 0..1
  move(w, mx, mz, max, dt, ghost = false) {
    const m = Math.min(1, Math.hypot(mx, mz)), l = Math.hypot(mx, mz) || 1;
    const tx = mx / l * m * max, tz = mz / l * m * max;
    const reversing = tx * this.vx + tz * this.vz < 0;
    const rate = max / (m > 0.01 ? T.accelSec : T.decelSec) * (reversing ? T.turnAccelMul : 1);
    const dx = tx - this.vx, dz = tz - this.vz, d = Math.hypot(dx, dz), k = Math.min(1, rate * dt / (d || 1));
    this.vx += dx * k; this.vz += dz * k;
    const ox = this.x, oz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    if (!ghost) {
      w.collide(this);
      if (!w.wading && w.depth(this.x, this.z) > 0.9 && w.depth(this.x, this.z) > w.depth(ox, oz)) { this.x = ox; this.z = oz; this.vx = this.vz = 0; }
    }
    this.speed = dt > 0 ? Math.hypot(this.x - ox, this.z - oz) / dt : 0;
    let turn = 0;
    if (m > 0.05) { const a = wrap(Math.atan2(mx, mz) - this.ry), s = clamp(a, -T.turnRateRadPerSec * dt, T.turnRateRadPerSec * dt); this.ry = wrap(this.ry + s); turn = s / dt; }
    this.turn = damp(this.turn, turn, 10, dt);
    const g = w.height(this.x, this.z, this.y);
    this.y = Math.abs(g - this.y) > 1.5 ? g : damp(this.y, g, T.groundSnapPerSec, dt);
  }
  face(x, z, dt, k = 8) { if (Math.hypot(x - this.x, z - this.z) > 0.05) this.ry = dampAngle(this.ry, Math.atan2(x - this.x, z - this.z), k, dt); }
}

// Walks a body along a list of points.
export class Walker {
  constructor(body, pts, speed = 1.5, ghost = true) { this.b = body; this.pts = pts.slice(); this.speed = speed; this.ghost = ghost; this.done = !pts.length; this.stuck = 0; }
  update(w, dt) {
    if (this.done) return true;
    const p = this.pts[0], d = dist2(this.b, p), last = this.pts.length === 1;
    if (d < (last ? 0.12 : 0.5)) { this.pts.shift(); if (!this.pts.length) { this.done = true; this.b.vx = this.b.vz = this.b.speed = 0; } return this.done; }
    const sp = last ? Math.min(this.speed, d * 3 + 0.3) : this.speed;
    this.b.move(w, (p.x - this.b.x) / d, (p.z - this.b.z) / d, sp, dt, this.ghost);
    if (this.b.speed < 0.1) { this.stuck += dt; if (this.stuck > 1) this.ghost = true; }
    return false;
  }
}

export class Car {
  constructor(p, max = T.carMaxMps) { Object.assign(this, { x: p.x, y: p.y || 0, z: p.z, ry: p.ry || 0, v: 0, steer: 0, max, health: 100, off: false, hit: 0 }); }
  update(w, throttle, steer, dt, onRoad = true) {
    this.steer = damp(this.steer, steer, 8, dt);
    const max = this.max * (onRoad ? 1 : T.carOffroadMul);
    if (throttle > 0) this.v += (this.v < 0 ? T.carBrakeMps2 : T.carAccelMps2 * (1 - Math.max(0, this.v) / (this.max * 1.15))) * throttle * dt;
    else if (throttle < 0) this.v += (this.v > 0 ? T.carBrakeMps2 : T.carAccelMps2 * 0.6) * throttle * dt;
    else this.v -= this.v * T.carDragPerSec * dt + Math.sign(this.v) * Math.min(Math.abs(this.v), 0.8 * dt);
    if (this.v > max) this.v = damp(this.v, max, 2, dt);
    this.v = Math.max(this.v, -T.carReverseMps);
    const sp = Math.abs(this.v), k = clamp(sp / 4, 0, 1) * (1 - (1 - T.carSteerAtSpeed) * clamp(sp / this.max, 0, 1));
    this.ry = wrap(this.ry - this.steer * T.carSteerRadPerSec * k * Math.sign(this.v) * dt);
    this.x += Math.sin(this.ry) * this.v * dt; this.z += Math.cos(this.ry) * this.v * dt;
    this.hit = 0;
    if (w.collide(this, T.carRadiusM)) { this.hit = sp; this.v *= -0.25; }
    this.y = damp(this.y, w.height(this.x, this.z, this.y), 12, dt);
    this.off = !onRoad;
  }
}

export class Route {
  constructor(pts) { this.p = pts.map(([x, z]) => ({ x, z })); this.s = [0]; for (let i = 1; i < this.p.length; i++) this.s.push(this.s[i - 1] + dist2(this.p[i - 1], this.p[i])); this.len = this.s[this.s.length - 1]; }
  at(d) {
    d = clamp(d, 0, this.len); let i = 1; while (i < this.s.length - 1 && this.s[i] < d) i++;
    const a = this.p[i - 1], b = this.p[i], t = (d - this.s[i - 1]) / ((this.s[i] - this.s[i - 1]) || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, ry: Math.atan2(b.x - a.x, b.z - a.z), i };
  }
  project(q, hint = null) {
    let best = { d: 1e9, s: 0 }; const i0 = hint === null ? 1 : Math.max(1, hint - 6), i1 = hint === null ? this.p.length : Math.min(this.p.length, hint + 10);
    for (let i = i0; i < i1; i++) {
      const a = this.p[i - 1], b = this.p[i], ex = b.x - a.x, ez = b.z - a.z, L = ex * ex + ez * ez || 1, t = clamp(((q.x - a.x) * ex + (q.z - a.z) * ez) / L, 0, 1);
      const d = Math.hypot(q.x - a.x - ex * t, q.z - a.z - ez * t); if (d < best.d) best = { d, s: this.s[i - 1] + (this.s[i] - this.s[i - 1]) * t, i };
    }
    return best;
  }
}

// ---------------------------------------------------------------- challenges
// Each takes (dt, input) and sets .state to 'play' | 'win' | 'lose'. input: {press, held, x, y}.
class Challenge {
  constructor(o = {}) { this.o = o; this.state = 'play'; this.t = 0; this.ease = 1 + (o.ease || 0); this.events = []; this.score = 0; this.rand = mulberry(o.seed || 7); }
  ev(e, d) { this.events.push({ e, d }); }
  win() { if (this.state === 'play') { this.state = 'win'; this.ev('win'); } }
  lose(why) { if (this.state === 'play') { this.state = 'lose'; this.why = why; this.ev('lose', why); } }
}

// Press as the marker crosses the zone.
export class Timing extends Challenge {
  constructor(o) { super(o); this.need = o.n || 5; this.hits = 0; this.misses = 0; this.maxMiss = Math.round((o.misses || 4) * this.ease); this.period = (o.period || T.beatPeriodMs) / 1000 * this.ease; this.zone = 0.7; this.pos = 0; this.dir = 1; this.cool = 0; }
  get half() { return T.beatWindowMs / 1000 * this.ease / this.period / 2; }
  update(dt, inp) {
    if (this.state !== 'play') return; this.t += dt; this.cool -= dt;
    this.pos += this.dir * dt / this.period; if (this.pos > 1) { this.pos = 2 - this.pos; this.dir = -1; } if (this.pos < 0) { this.pos = -this.pos; this.dir = 1; }
    if (inp.press && this.cool <= 0) {
      this.cool = 0.15; const err = Math.abs(this.pos - this.zone);
      if (err <= this.half) { const perfect = err <= T.beatPerfectMs / 1000 * this.ease / this.period; this.hits++; this.score += perfect ? T.scorePerfect : 20; this.ev(perfect ? 'perfect' : 'hit', this.hits); this.zone = 0.2 + this.rand() * 0.6; if (Math.abs(this.zone - this.pos) < 0.25) this.zone = this.pos > 0.5 ? 0.25 : 0.75; this.period *= 0.95; if (this.hits >= this.need) this.win(); }
      else { this.misses++; this.ev('miss', this.misses); if (this.misses >= this.maxMiss) this.lose(this.o.why || 'You lost the rhythm.'); }
    }
  }
  auto() { return { press: Math.abs(this.pos - this.zone) < this.half * 0.5 && this.cool <= 0 }; }
}

// Hold to fill, release inside the band.
export class Hold extends Challenge {
  constructor(o) { super(o); this.need = o.n || 3; this.hits = 0; this.v = 0; this.lo = 0.62 - 0.1 * (this.ease - 1); this.hi = 0.88; this.fill = (o.sec || T.holdTargetSec); this.misses = 0; this.lock = false; }
  update(dt, inp) {
    if (this.state !== 'play') return; this.t += dt;
    if (this.lock) { if (!inp.held) this.lock = false; this.v = Math.max(0, this.v - dt * 3); return; }
    if (inp.held) { this.v += dt / this.fill * 0.75; if (this.v >= 1) { this.misses++; this.ev('miss'); this.lock = true; } }
    else if (this.v > 0) {
      if (this.v >= this.lo && this.v <= this.hi) { this.hits++; this.score += Math.abs(this.v - (this.lo + this.hi) / 2) < 0.05 ? T.scorePerfect : 20; this.ev('hit', this.hits); this.v = 0; if (this.hits >= this.need) this.win(); }
      else if (this.v > this.hi) { this.misses++; this.ev('miss'); this.v = 0; }
      else this.v = Math.max(0, this.v - dt * 1.5);
    }
  }
  auto() { return { held: !this.lock && this.v < (this.lo + this.hi) / 2 }; }
}

// Repeated effort against decay.
export class Effort extends Challenge {
  constructor(o) { super(o); this.v = 0; this.gain = (o.gain || T.mashPerPress) * this.ease; this.decay = (o.decay ?? T.mashDecayPerSec) / this.ease; this.at = 0; }
  update(dt, inp) {
    if (this.state !== 'play') return; this.t += dt;
    this.v = Math.max(0, this.v - this.decay * dt);
    if (inp.press) { this.v += this.gain; this.ev('push', this.v); }
    else if (inp.held && inp.assist) this.v += this.gain * 5 * dt;
    if (this.v >= 1) { this.v = 1; this.score += 100; this.win(); }
  }
  auto(dt) { this.at -= dt; if (this.at <= 0) { this.at = 0.14; return { press: true }; } return {}; }
}

// Keep a drifting needle inside the band for long enough.
export class Balance extends Challenge {
  constructor(o) { super(o); this.v = 0; this.vel = 0; this.prog = 0; this.need = o.sec || 8; this.zone = T.balanceZone * this.ease; this.out = 0; this.ph = this.rand() * 10; this.drift = (o.drift || 1) * T.balanceDriftPerSec / this.ease; }
  update(dt, inp) {
    if (this.state !== 'play') return; this.t += dt;
    const n = Math.sin(this.t * 0.9 + this.ph) + 0.6 * Math.sin(this.t * 2.3 + this.ph * 2) + 0.35;
    this.vel = damp(this.vel, n * this.drift * 0.7 + (inp.x || 0) * T.balancePushPerSec * 0.6, 4, dt);
    this.v = clamp(this.v + this.vel * dt, -1, 1);
    if (Math.abs(this.v) < this.zone) { this.prog += dt / this.need; this.out = Math.max(0, this.out - dt); }
    else { this.out += dt; if (this.out > 4 * this.ease) this.lose(this.o.why || 'You lost your footing.'); }
    if (this.prog >= 1) { this.prog = 1; this.score += 100; this.win(); }
  }
  auto() { return { x: clamp(-this.v * 5 - this.vel, -1, 1) }; }
}

// A conversation under pressure. options: [text, quality 0..2, reply]
export class Debate extends Challenge {
  constructor(o) { super(o); this.rounds = o.rounds; this.i = 0; this.composure = T.composure; this.limit = (o.limit || 0) * this.ease; this.left = this.limit; this.phase = 'ask'; this.good = 0; }
  get round() { return this.rounds[this.i]; }
  update(dt) { if (this.state !== 'play' || this.phase !== 'ask' || !this.limit) return; this.left -= dt; if (this.left <= 0) { const worst = this.round.o.reduce((b, o, i, a) => o[1] < a[b][1] ? i : b, 0); this.choose(worst, true); } }
  choose(i, timeout = false) {
    if (this.state !== 'play' || this.phase !== 'ask') return null;
    const o = this.round.o[i]; if (!o) return null; const q = o[1];
    let dmg = [T.debateBad, T.debateMid, T.debateGood][q] / this.ease;
    if (this.composure < 20) dmg *= T.debateLastSliverMul;
    this.composure = Math.max(0, Math.round(this.composure - dmg)); if (q === 2) { this.good++; this.score += T.scorePerfect; } else if (q === 1) this.score += 20;
    this.last = { o, q, timeout, i }; this.phase = 'reply'; this.ev('answer', q);
    return this.last;
  }
  next() {
    if (this.phase !== 'reply') return;
    if (this.composure <= 0) return this.lose(this.o.why || 'You lost your composure.');
    this.i++; this.left = this.limit; this.phase = 'ask'; if (this.i >= this.rounds.length) this.win();
  }
  best() { return this.round.o.reduce((b, o, i, a) => o[1] > a[b][1] ? i : b, 0); }
}

// Guards on patrol who notice the player.
export class Stealth extends Challenge {
  constructor(o) {
    super(o);
    this.guards = o.guards.map((g, i) => ({ ...g, x: g.path[0][0], z: g.path[0][1], ry: 0, i: 1 % g.path.length, wait: 0, alert: 0, mode: 'patrol', id: i, speed: 0, look: 0 }));
    for (const g of this.guards) { const p = g.path[g.i]; g.ry = Math.atan2(p[0] - g.x, p[1] - g.z); }
    this.alert = 0; this.cool = 0; this.lure = null; this.grace = T.firstMissGraceSec;
  }
  sees(w, g, p, sneak) {
    const d = dist2(g, p), range = (g.sight || T.guardSightM) * (sneak ? T.sneakSightMul : 1) / this.ease;
    if (d > range) return 0;
    const a = Math.abs(wrap(Math.atan2(p.x - g.x, p.z - g.z) - g.ry));
    const heard = !sneak && d < T.guardHearM;
    if (a > T.guardFovDeg * Math.PI / 360 && !heard) return 0;
    if (!w.clear(g, p, 1.2)) return 0;
    return 1.4 - d / range;
  }
  distract(x, z) {
    if (this.cool > 0) { this.ev('deny'); return false; }
    this.cool = T.distractCooldownSec; this.lure = { x, z, t: T.distractSec }; this.ev('lure');
    for (const g of this.guards) if (dist2(g, this.lure) < 22) { g.mode = 'lure'; g.t = T.distractSec; }
    return true;
  }
  update(dt, w, p, sneak, hidden = false) {
    if (this.state !== 'play') return; this.t += dt; this.cool -= dt; this.grace -= dt;
    let top = 0;
    for (const g of this.guards) {
      const s = hidden ? 0 : this.sees(w, g, p, sneak);
      if (s > 0 && this.grace <= 0) { if (g.alert === 0) this.ev('notice', g.id); g.alert = Math.min(1.2, g.alert + s * T.detectPerSec * dt / this.ease); } else g.alert = Math.max(0, g.alert - T.calmPerSec * dt);
      if (g.alert >= 1 && g.mode !== 'chase') { g.mode = 'chase'; g.t = T.guardAlertSec; this.ev('spotted', g.id); }
      let tx, tz, sp = g.speedMax || T.guardSpeedMps; g.speed = 0;
      if (g.mode === 'chase') {
        g.t -= dt; g.ry = dampAngle(g.ry, Math.atan2(p.x - g.x, p.z - g.z), 10, dt);
        if (g.t <= 0) { tx = p.x; tz = p.z; sp = T.guardChaseMps / this.ease; }
        if (dist2(g, p) < T.caughtM) this.lose(this.o.why || 'You were caught.');
        if (g.alert <= 0.3) { g.mode = 'patrol'; this.ev('lost', g.id); }
      } else if (g.mode === 'lure') { g.t -= dt; if (dist2(g, this.lure) > 1.5) { tx = this.lure.x; tz = this.lure.z; sp *= 1.5; } if (g.t <= 0) g.mode = 'patrol'; }
      else if (g.alert > 0.25) g.ry = dampAngle(g.ry, Math.atan2(p.x - g.x, p.z - g.z), 4, dt);
      else if (g.wait > 0) { g.wait -= dt; g.ry += Math.sin(this.t * 1.5) * 0.6 * dt; }
      else { [tx, tz] = g.path[g.i]; if (Math.hypot(tx - g.x, tz - g.z) < 0.4) { g.i = (g.i + 1) % g.path.length; g.wait = g.pause ?? 1.2; tx = undefined; } }
      if (tx !== undefined) {
        const d = Math.hypot(tx - g.x, tz - g.z) || 1; g.ry = dampAngle(g.ry, Math.atan2(tx - g.x, tz - g.z), 6, dt);
        const st = Math.min(d, sp * dt); g.x += (tx - g.x) / d * st; g.z += (tz - g.z) / d * st; g.speed = sp;
        if (g.mode !== 'patrol') w.collide(g);
      }
      top = Math.max(top, g.alert);
    }
    this.alert = Math.min(1, top);
  }
}

// Stay near someone without crowding them.
export class Follow extends Challenge {
  constructor(o) { super(o); this.route = new Route(o.path); this.s = 0; this.speed = o.speed || 1.5; this.lost = 0; this.spot = 0; this.min = o.min ?? T.followMinM; this.max = (o.max || T.followMaxM) * this.ease; this.pos = this.route.at(0); this.moving = true; this.pause = 0; }
  update(dt, p) {
    if (this.state !== 'play') return; this.t += dt;
    const d = dist2(p, this.pos); this.d = d;
    // an escort waits for the player; a quarry does not
    this.moving = !(this.o.escort && d > 7) && this.t > 0.5;
    if (this.moving) { this.s += this.speed * dt; this.pos = this.route.at(this.s); }
    if (!this.o.escort) {
      if (d > this.max) { this.lost += dt; if (this.lost > T.followLoseSec) this.lose(this.o.why || 'You lost sight of them.'); } else this.lost = Math.max(0, this.lost - dt);
      if (d < this.min && this.t > 3) { this.spot += dt * T.followSpotPerSec / this.ease; if (this.spot >= 1) this.lose(this.o.why2 || 'You came too close and were noticed.'); } else this.spot = Math.max(0, this.spot - dt * 0.5);
    }
    if (this.s >= this.route.len) { this.score += 100; this.win(); }
  }
}

// Push through surf, bracing against each wave.
export class Surf extends Challenge {
  constructor(o) { super(o); this.next = 2.5; this.wave = 0; this.warn = false; this.stamina = 1; this.braced = false; this.n = 0; }
  update(dt, inp, moving) {
    if (this.state !== 'play') return 0; this.t += dt;
    this.braced = !!inp.held && this.stamina > 0.02;
    this.stamina = clamp(this.stamina + (this.braced ? -T.staminaDrainPerSec * 1.6 : T.staminaRegenPerSec * (moving ? 0.6 : 1)) * dt, 0, 1);
    this.next -= dt;
    if (!this.warn && this.next <= T.waveWarnSec * this.ease) { this.warn = true; this.ev('warn'); }
    if (this.next <= 0) { this.wave = T.wavePushSec; this.next = T.waveEverySec * (0.8 + this.rand() * 0.4); this.warn = false; this.n++; this.ev(this.braced ? 'braced' : 'struck'); if (this.braced) this.score += 20; this.hitK = this.braced ? T.braceMul : 1; }
    if (this.wave > 0) { this.wave -= dt; return T.wavePushMps * this.hitK / this.ease * Math.sin(Math.PI * clamp(this.wave / T.wavePushSec, 0, 1)); }
    return 0;
  }
}

// Get under cover before each sweep.
export class Hide extends Challenge {
  constructor(o) { super(o); this.phase = 'calm'; this.left = o.first || 6; this.exposed = 0; this.count = 0; this.every = o.every || 9; }
  update(dt, covered) {
    if (this.state !== 'play') return; this.t += dt; this.left -= dt; this.covered = covered;
    if (this.left <= 0) {
      if (this.phase === 'calm') { this.phase = 'warn'; this.left = (this.o.warn || T.sweepWarnSec) * this.ease; this.ev('warn'); }
      else if (this.phase === 'warn') { this.phase = 'sweep'; this.left = T.sweepSec; this.ev('sweep'); }
      else { this.phase = 'calm'; this.left = this.every * (0.8 + this.rand() * 0.4); this.count++; this.ev('clear'); }
    }
    if (this.phase === 'sweep' && !covered) { this.exposed += dt / this.ease; if (this.exposed > 1.2) this.lose(this.o.why || 'You were seen.'); }
    else this.exposed = Math.max(0, this.exposed - dt * 0.5);
  }
}

// Steady aim and fire.
export class Aim extends Challenge {
  constructor(o) { super(o); this.targets = o.targets.map(t => ({ ...t, hit: false })); this.yaw = 0; this.pitch = 0; this.breath = 1; this.cool = 0; this.shots = 0; this.ammo = o.ammo ? Math.round(o.ammo * this.ease) : Infinity; this.limit = (o.limit || 0) * this.ease; this.sy = 0; this.sp = 0; }
  update(dt, inp) {
    if (this.state !== 'play') return; this.t += dt; this.cool -= dt;
    this.yaw = clamp(this.yaw - (inp.x || 0) * 0.9 * dt - (inp.dx || 0), -1.2, 1.2); this.pitch = clamp(this.pitch + (inp.y || 0) * 0.7 * dt - (inp.dy || 0), -0.6, 0.6);
    const steady = inp.steady && this.breath > 0.05; this.breath = clamp(this.breath + (steady ? -1 / T.aimSteadySec : 0.4) * dt, 0, 1);
    const sw = T.aimSwayRad * (this.o.sway ?? 1) * (steady ? T.aimSteadyMul : 1) / this.ease;
    this.sy = (Math.sin(this.t * 1.3) + 0.5 * Math.sin(this.t * 2.9)) * sw; this.sp = (Math.sin(this.t * 1.7 + 1) + 0.5 * Math.sin(this.t * 3.3)) * sw;
    this.kick = damp(this.kick || 0, 0, 10, dt);
    if (this.limit && this.t > this.limit) return this.lose(this.o.why || 'Too slow.');
    if (inp.press && this.cool <= 0 && this.t > (this.o.delay || 0)) {
      this.cool = T.fireCooldownMs / 1000; this.shots++; this.ammo--; this.kick = T.recoilRad;
      let best = null, be = 1e9;
      for (const t of this.targets) { if (t.hit) continue; const e = Math.hypot(t.yaw - (this.yaw + this.sy), t.pitch - (this.pitch + this.sp)); const tol = (Math.atan((t.r || T.aimTargetRadiusM) / t.d) * this.ease + T.aimAssistRad * 0.5) * (inp.thumb ? T.aimThumbMul : 1); if (e < tol && e < be) { be = e / tol; best = t; } }
      if (best) { best.hit = true; this.score += be < 0.4 ? T.scorePerfect : 25; this.ev('hit', best); } else this.ev('miss');
      if (this.targets.every(t => t.hit)) this.win(); else if (this.ammo <= 0) this.lose(this.o.why || 'Out of shots.');
    }
  }
  auto() { const t = this.targets.find(t => !t.hit); if (!t) return {}; const ex = t.yaw - this.yaw - this.sy, ep = t.pitch - this.pitch - this.sp; return { x: clamp(-ex * 6, -1, 1), y: clamp(ep * 6, -1, 1), press: Math.hypot(ex, ep) < 0.012 && this.cool <= 0 }; }
}

export class Drive extends Challenge {
  constructor(o, w) {
    super(o); this.route = new Route(o.path); this.from = (o.from || 0) * this.route.len; this.to = (o.to ?? 1) * this.route.len;
    const p = this.route.at(this.from); this.car = new Car({ ...p, y: w.height(p.x, p.z) }, o.max || T.carMaxMps); this.s = this.from; this.hint = p.i;
    this.hazards = []; const n = o.hazards ?? 10;
    for (let i = 0; i < n; i++) { const s = this.from + 80 + (this.to - this.from - 140) * (i + this.rand() * 0.6) / n, q = this.route.at(s), off = (this.rand() - 0.5) * 4; this.hazards.push({ x: q.x + Math.cos(q.ry) * off, z: q.z - Math.sin(q.ry) * off, s, off, kind: o.kind || 'pothole', r: 1.0 }); }
    this.limit = (o.limit || 0) * this.ease; this.lines = (o.lines || []).slice(); this.fuel = o.fuel ? 1 : null;
  }
  get prog() { return clamp((this.s - this.from) / (this.to - this.from), 0, 1); }
  update(dt, w, inp) {
    if (this.state !== 'play') return; this.t += dt; const c = this.car;
    const pr = this.route.project(c, this.hint); this.hint = pr.i; this.s = Math.max(this.s, pr.s);
    let steer = inp.x || 0;
    if (Math.abs(steer) < 0.1 && c.v > 3 && pr.d < 6) { const q = this.route.at(pr.s + 14); steer = clamp(-wrap(Math.atan2(q.x - c.x, q.z - c.z) - c.ry) * 2, -1, 1) * T.carAssistPerSec; }
    c.update(w, inp.y || 0, steer, dt, pr.d < 4.5);
    if (pr.d > 25) { const q = this.route.at(pr.s); Object.assign(c, { x: q.x, z: q.z, ry: q.ry, v: 0, y: w.height(q.x, q.z) }); this.ev('reset'); }
    for (const h of this.hazards) if (!h.hit && dist2(h, c) < h.r + 0.6) { h.hit = true; c.v *= T.potholeSlowMul; c.health -= T.potholeDamage / this.ease; this.ev('bump', h); if (c.health <= 0) this.lose(this.o.why || 'The car is wrecked.'); }
    if (this.fuel !== null) { this.fuel = Math.max(0, this.fuel - Math.abs(c.v) * dt / ((this.to - this.from) * 1.35 * this.ease)); if (this.fuel <= 0) this.lose('The tank ran dry.'); }
    if (this.limit && this.t > this.limit) this.lose(this.o.why || 'You ran out of time.');
    if (pr.s >= this.to - T.checkpointM) { this.score += Math.round(c.health) + 50; this.win(); }
  }
  auto() { const c = this.car, q = this.route.at(this.s + 8 + c.v * 0.6); const h = this.hazards.find(h => !h.hit && h.s > this.s && h.s < this.s + 30); if (h) { const o = h.off > 0 ? -2 : 2, p = this.route.at(h.s); q.x = p.x + Math.cos(p.ry) * o; q.z = p.z - Math.sin(p.ry) * o; } const a = wrap(Math.atan2(q.x - c.x, q.z - c.z) - c.ry); return { x: clamp(-a * 3, -1, 1), y: c.v > 16 && Math.abs(a) > 0.3 ? -0.3 : 1 }; }
}

export const easeFor = fails => Math.min(T.assistMax, fails * T.assistEasePerFail);
