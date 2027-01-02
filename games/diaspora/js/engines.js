// The kinds of play inside the story. Pure simulation, driven at a fixed step.
import { T, FEEL } from './tuning.js';
import { clamp, damp, rng, hashStr, smooth, noise, lerp } from './util.js';
import * as Net from './net.js';

class Engine {
  constructor(g, def) {
    this.g = g; this.def = def; this.cfg = def.cfg; this.kind = def.engine; this.id = def.id;
    this.r = rng(hashStr(def.id) + g.fails * 31);
    this.D = g.diff;
    this.ease = FEEL.adaptive ? Math.min(0.45, g.fails * 0.15) : 0;
    this.lenient = this.D.window * (1 + this.ease);
    this.drain = this.D.drain * (1 - this.ease);
    this.pace = this.D.pace * (1 - this.ease * 0.5);
    this.t = 0; this.progress = 0; this.over = null; this.misses = 0; this.streak = 0; this.idle = 0;
  }
  get boost() { return this.g.courage > 0 ? 1 + T.courageBoost : 1; }
  get maxScore() { return T.maxScore; }
  emit(type, o) { this.g.emit(type, o); }
  win() { if (this.over) return; this.over = 'won'; this.progress = 1; }
  lose(why) { if (this.over || this.g.god) return; this.over = 'lost'; this.why = why; }
  good(n, why, perfect) { this.streak++; this.g.add(n, why); if (perfect) this.g.stats.perfect++; }
  bad() { this.streak = 0; this.misses++; }
  aid() {}
  // Words for the corner of the screen.
  count() { return `${Math.round(this.progress * 100)}%`; }
  warn() { return ''; }
  gauge() { return null; }
  // Labels for the three verbs: act, shift, rush.
  verbs() { return ['', '', '']; }
}

// ------------------------------------------------------------------ flight
// The centre line of a course, d metres along. Flight runs toward -z.
export function course(name, d) {
  const ease = smooth(d / 150);
  switch (name) {
    case 'straight': return { x: 0, y: 0, z: -d };
    case 'low': return { x: Math.sin(d * 0.004) * 30 * ease, y: 20 + Math.sin(d * 0.007) * 2, z: -d };
    case 'wave': return { x: Math.sin(d * 0.006) * 24 * ease, y: 30 + Math.sin(d * 0.011) * 8 * ease, z: -d };
    case 'tunnel': return { x: Math.sin(d * 0.008) * 26 * ease, y: -d * 0.12 + Math.sin(d * 0.012) * 8 * ease, z: -d };
    case 'coaster': return { x: Math.sin(d * 0.007) * 45 * ease, y: (Math.sin(d * 0.013) * 22 + Math.sin(d * 0.005) * 20) * ease, z: -d };
    case 'climb': return { x: Math.sin(d * 0.004) * 20 * ease, y: d * 0.25, z: -d };
    case 'fall': return { x: Math.sin(d * 0.005) * 20 * ease, y: -d * 0.6, z: -d };
    case 'helix': return { x: Math.cos(d * 0.012) * 40 * ease, y: Math.sin(d * 0.012) * 40 * ease, z: -d };
    default: return { x: Math.sin(d * 0.004) * 30 * ease, y: Math.sin(d * 0.006 + 1) * 12 * ease, z: -d };
  }
}
export const COURSE_LEN = 2600;

class Fly extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg, p = g.p;
    this.home = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    this.name = c.path || 'drift'; this.speed = this.cruise = c.speed || 45;
    const talk = g.cueTime(def);
    let dur = Math.max((c.gates || 10) * T.flyPerGateS, talk + 4);
    if (g.quick > 1) dur = Math.min(dur, 14);
    this.len = Math.min(COURSE_LEN, dur * this.cruise);
    if (dur * this.cruise > this.len) this.speed = this.cruise = this.len / dur;
    const n = g.quick > 1 ? 5 : clamp(Math.round(dur / T.flyPerGateS), 6, 22);
    this.d = 0; this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.kick = 0; this.got = 0; this.slice = 0; this.slices = c.slices || 1;
    this.mercy = 0; this.slow = 0; this.dash = 0; this.dashCd = 0; this.buf = 0; this.shiftCd = 0; this.boosting = false;
    this.soft = !!c.gentle || (!c.obs && !c.push);
    if (!this.soft) this.lives = this.maxLives = Math.max(3, T.flyLives + this.D.lives + g.fails);
    this.sx = T.flySpanX * (this.name === 'tunnel' ? 0.6 : 1); this.sy = T.flySpanY * (this.name === 'tunnel' ? 0.8 : this.name === 'low' ? 0.8 : 1);
    let slice = 0;
    this.gates = Array.from({ length: n }, (_, i) => {
      const f = 0.07 + 0.88 * i / Math.max(1, n - 1), a = i * 1.3 + this.r() * 0.6, k = i === 0 ? 0 : 0.4 + this.r() * 0.45;
      if (this.slices > 1 && f >= (c.from || 0) && i > 0 && (i % 3 === 1 || this.r() < 0.25)) slice = (slice + 1) % this.slices;
      return { i, d: this.len * f, ox: Math.cos(a) * this.sx * k, oy: Math.sin(a * 1.3) * this.sy * k * 0.8, r: T.gateRadiusM * (c.tight || 1), st: 0, slice: this.slices > 1 && f >= (c.from || 0) ? slice : -1 };
    });
    for (const q of this.gates) Object.assign(q, this.at(q.d, q.ox, q.oy));
    // obstacles between the gates, never squarely on the line from one to the next unless a shift clears them
    this.obs = [];
    if (c.obs) for (let i = 1; i < n; i++) {
      const A = this.gates[i - 1], B = this.gates[i];
      if (FEEL.firstGrace && i < 2) continue;
      const count = Math.round((c.dens || 0.6) * 2 * this.pace * (0.6 + this.r() * 0.8));
      if (c.obs === 'wall') {
        if (B.slice < 0 || this.r() > (c.dens || 0.7) * 1.1) continue;
        // a barrier that fills the slice the next gate is not in
        const d = lerp(A.d, B.d, 0.62);
        this.obs.push({ id: this.obs.length, kind: 'wall', d, ox: 0, oy: 0, r: 99, slice: (B.slice + 1) % this.slices, ...this.at(d, 0, 0) });
        continue;
      }
      for (let k = 0; k < count; k++) {
        const f = 0.3 + 0.4 * (count > 1 ? k / (count - 1) : 0.5), d = lerp(A.d, B.d, f), mx = lerp(A.ox, B.ox, f), my = lerp(A.oy, B.oy, f);
        if (c.obs === 'bar') {
          if (k > 0) break;
          const vert = this.r() < 0.5, side = (vert ? mx : my) > 0 ? -1 : 1, off = (vert ? 11 : 8) * side;
          const o = { id: this.obs.length, kind: 'bar', d, vert, ox: vert ? mx + off : 0, oy: vert ? 0 : my + off, r: 1.6, slice: -1 };
          // now and then a bar sits on the line, so the way round is a choice
          if (i % 3 === 0) { if (vert) o.ox = mx + side * 2; else o.oy = my + side * 1.5; }
          this.obs.push({ ...o, ...this.at(d, o.ox, o.oy) });
        } else {
          const a = this.r() * 6.283, gap = k === 0 && i % 2 ? 3 : 9 + this.r() * 10, r = 3.5 + this.r() * 2.5;
          const ox = clamp(mx + Math.cos(a) * gap * 1.3, -this.sx, this.sx), oy = clamp(my + Math.sin(a) * gap, -this.sy, this.sy);
          this.obs.push({ id: this.obs.length, kind: 'rock', d, ox, oy, r, slice: -1, ...this.at(d, ox, oy) });
        }
      }
    }
    this.pushT = T.pushEveryS; this.push = 0; this.pushDir = 1; this.pushing = 0; this.pushWarn = false;
    this.plan = g.planCues(def, this.len / this.cruise);
    this.place();
  }
  at(d, ox, oy) { const c = course(this.name, d); return { x: c.x + ox, y: c.y + oy, z: c.z }; }
  get next() { return this.gates.find(q => !q.st); }
  place() { const p = this.g.p, q = this.at(this.d, this.x, this.y); p.x = q.x; p.y = q.y; p.z = q.z; p.yaw = Math.PI; }
  drift(dt) { this.d += this.speed * dt * 0.6; this.vx = damp(this.vx, 0, 3, dt); this.vy = damp(this.vy, 0, 3, dt); this.boosting = false; this.place(); }
  end() { const p = this.g.p; Object.assign(p, this.home); }
  count() { return `${this.got} of ${this.gates.length} ${this.cfg.noun || 'rings'}` + (this.slices > 1 ? ` · slice ${this.slice ? 'B' : 'A'}` : ''); }
  warn() {
    if (this.pushWarn) return this.pushDir > 0 ? 'A push to the right is coming' : 'A push to the left is coming';
    const w = this.obs.find(o => o.kind === 'wall' && o.d > this.d && o.d - this.d < this.speed * 1.6);
    if (w && w.slice === this.slice) return 'Barrier ahead. Shift!';
    const n = this.next;
    if (n && n.slice >= 0 && n.slice !== this.slice && n.d - this.d < this.speed * 2) return 'Shift to the other slice';
    return '';
  }
  verbs() { return ['', this.slices > 1 ? 'Shift' : 'Dash', 'Rush']; }
  hurt(o) {
    if (this.mercy > 0 || this.dash > 0 && o.kind !== 'wall') return;
    this.mercy = T.mercyS; this.slow = T.flySlowS; this.bad(); o.hit = true;
    if (!this.g.god) this.lives--;
    if (FEEL.hitStop) this.g.stopT = T.hitStopMs / 1000;
    if (o.kind !== 'wall') { const dx = this.x - o.ox, dy = this.y - o.oy, l = Math.hypot(dx, dy) || 1; this.vx += dx / l * 25; this.vy += dy / l * 25; }
    this.emit('hurt', { o });
    if (this.lives <= 0) this.lose(this.cfg.hit || 'You were thrown off course');
  }
  step(dt, inp) {
    this.t += dt; this.mercy -= dt; this.slow -= dt; this.dashCd -= dt; this.shiftCd -= dt; this.buf -= dt;
    const mx = inp.mx || 0, my = inp.mz || 0;
    if (inp.altP) {
      if (this.slices > 1) { if (this.shiftCd <= 0) { this.slice = (this.slice + 1) % this.slices; this.shiftCd = T.sliceCooldownS; this.emit('shift', { slice: this.slice }); } }
      else this.buf = FEEL.buffer ? T.bufferMs / 1000 : 1e-6;
    }
    if (this.buf > 0 && this.dashCd <= 0) {
      const m = Math.hypot(mx, my); this.buf = 0; this.dashCd = T.dashCooldownS; this.dash = T.flyDashS;
      this.dx = m > 0.2 ? mx / m : 0; this.dy = m > 0.2 ? my / m : 0; if (m <= 0.2) this.kick = Math.max(this.kick, 0.6);
      this.emit('dash');
    } else if (inp.altP && this.slices === 1 && this.dashCd > T.bufferMs / 1000) this.emit('deny');
    const sp = T.flySteerMps;
    let tx = mx * sp, ty = my * sp * 0.8;
    const n = this.next;
    if (FEEL.assist && n && n.d - this.d < 80 && (inp.assist || this.g.courage > 0)) { const k = T.flyAssist * (this.g.courage > 0 ? 2 : 1); tx += (n.ox - this.x) * k; ty += (n.oy - this.y) * k; }
    if (this.dash > 0) { this.dash -= dt; this.vx = this.dx * T.flyDashMps; this.vy = this.dy * T.flyDashMps; }
    else { this.vx = damp(this.vx, tx, T.flyAccelPerS, dt); this.vy = damp(this.vy, ty, T.flyAccelPerS, dt); }
    // a sideways force, announced before it arrives
    if (this.cfg.push) {
      if (this.pushing > 0) { this.pushing -= dt; this.push = damp(this.push, this.pushDir * T.pushMps * this.cfg.push * this.pace, 4, dt); }
      else {
        this.push = damp(this.push, 0, 4, dt); this.pushT -= dt;
        if (this.pushT < T.pushWarnS && !this.pushWarn) { this.pushWarn = true; this.pushDir = this.x > 0 ? -1 : 1; this.emit('warn'); }
        if (this.pushT <= 0) { this.pushWarn = false; this.pushing = T.pushS; this.pushT = T.pushEveryS * this.r.range(0.8, 1.2); this.emit('shove', { dir: this.pushDir }); }
      }
    }
    this.x = clamp(this.x + (this.vx + this.push) * dt, -this.sx * 1.15, this.sx * 1.15); this.y = clamp(this.y + this.vy * dt, -this.sy * 1.15, this.sy * 1.15);
    this.kick = Math.max(0, this.kick - dt);
    // while someone is speaking, rushing is gentler so the words keep up
    const talking = this.g.cue || this.g.cueQ.length;
    this.boosting = !!(inp.sprint || inp.act) || this.kick > 0;
    const k = this.slow > 0 ? T.flySlowK : this.boosting ? (talking ? 1 + (T.flyBoostK - 1) * 0.4 : T.flyBoostK) : 1;
    this.speed = damp(this.speed, this.cruise * k, 3, dt);
    this.d = Math.min(this.len, this.d + this.speed * dt);
    this.place();
    for (const o of this.obs) {
      if (o.done || o.d > this.d) continue;
      o.done = true;
      if (o.slice >= 0 && o.slice !== this.slice) continue;
      const dx = Math.abs(o.ox - this.x), dy = Math.abs(o.oy - this.y), r = o.r * T.flyHitK / Math.sqrt(this.lenient);
      if (o.kind === 'wall' || (o.kind === 'bar' ? (o.vert ? dx : dy) < r + 0.6 : Math.hypot(dx, dy) < r)) { this.hurt(o); if (this.over) return; }
      else if (o.kind === 'rock' && Math.hypot(dx, dy) < o.r * 1.8) { this.g.add(T.scoreHit); this.emit('graze'); }
    }
    for (const q of this.gates) if (!q.st && q.d <= this.d) {
      const off = Math.hypot(q.ox - this.x, q.oy - this.y);
      if (off < q.r * T.gateK * Math.sqrt(this.lenient) && (q.slice < 0 || q.slice === this.slice)) {
        q.st = 1; this.got++; this.g.stats.gates++; this.kick = T.flyKickS; const perfect = off < q.r * 0.4;
        this.good(T.scoreGate + (perfect ? T.scorePerfect : 0), '', perfect);
        if (this.lives !== undefined && this.streak % T.flyHealGates === 0 && this.lives < this.maxLives) { this.lives++; this.emit('heal'); }
        this.emit('gate', { q, streak: this.streak, perfect });
      } else { q.st = -1; this.bad(); this.emit('missgate', { q, why: q.slice >= 0 && q.slice !== this.slice ? 'Wrong slice' : '' }); }
    }
    this.progress = Math.min(0.999, this.d / this.len);
    if (this.d >= this.len) this.win();
  }
  aid() { this.kick = Math.max(this.kick, 0.3); this.credit = (this.credit || 0) + 0.1; if (this.credit > 0.5 && this.lives < this.maxLives) { this.credit = 0; this.lives++; } }
  bot() {
    const n = this.next; let gx = n ? n.ox : 0, gy = n ? n.oy : 0, altP = false;
    for (const o of this.obs) {
      const ahead = o.d - this.d; if (o.done || ahead > this.speed * 1.1) continue;
      if (o.kind === 'wall') { if (o.slice === this.slice) altP = true; break; }
      if (o.kind === 'bar') {
        if (o.vert && Math.abs(gx - o.ox) < 5) gx = o.ox + (o.ox > 0 ? -7 : 7);
        if (!o.vert && Math.abs(gy - o.oy) < 5) gy = o.oy + (o.oy > 0 ? -6 : 6);
      } else {
        const dx = gx - o.ox, dy = gy - o.oy, d = Math.hypot(dx, dy), need = o.r + 3;
        if (d < need) { const s = Math.abs(o.ox) > this.sx * 0.6 ? -Math.sign(o.ox) : dx >= 0 ? 1 : -1; gx = o.ox + s * need; }
      }
      break;
    }
    if (n && n.slice >= 0 && n.slice !== this.slice && n.d - this.d < this.speed * 1.3) altP = true;
    return { mx: clamp((gx - this.x) * 0.2 - this.push / T.flySteerMps, -1, 1), mz: clamp((gy - this.y) * 0.25, -1, 1), altP };
  }
}

// ------------------------------------------------------------------ tune
// Two dials and a hidden resonance. The nearer the dials come, the clearer the signal.
// Hold Act on the resonance to lock it in.
class Tune extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg; this.rounds = c.rounds || 3; this.axes = c.axes || 2; this.soft = !!c.gentle;
    this.rest = clamp((g.cueTime(def) - this.rounds * 5) / this.rounds, T.tuneRestS, 3);
    this.x = 0; this.y = 0; this.w = 0; this.k = -1; this.lock = 0; this.wait = 0; this.res = 0; this.seed = this.r.int(1, 999);
    this.plan = def.cues.map(q => Math.min(q.at, 0.99));
    this.next();
  }
  get radius() { return T.tuneRadius * this.lenient * (this.g.courage > 0 ? 1.3 : 1); }
  next() {
    this.k++;
    if (this.k >= this.rounds) { this.win(); return; }
    let tx, ty;
    do { tx = this.r.range(-0.75, 0.75); ty = this.r.range(-0.75, 0.75); } while (Math.hypot(tx - this.x, ty - this.y) < 0.8);
    this.tx0 = this.tx = tx; this.ty0 = this.ty = ty; this.tw = this.axes > 2 ? (this.k === 0 ? 1 - this.w : this.r.int(0, 1)) : 0;
    this.lock = 0; this.rt = 0; this.inside = false; this.clean = true; this.solved = false;
    this.emit('level', { lv: this.k });
  }
  get off() { return Math.hypot(this.tx - this.x, this.ty - this.y); }
  // How far the whole figure has come together, 0..1.
  get whole() { return clamp((Math.min(this.k, this.rounds) + (this.solved ? 1 : this.over ? 0 : this.lock * 0.6)) / this.rounds, 0, 1); }
  get reveal() { return this.rt > T.tuneRevealS / this.lenient || this.helped; }
  count() { return `${this.cfg.label || 'Lock'} ${Math.min(this.k + 1, this.rounds)} of ${this.rounds}` + (this.axes > 2 ? ` · plane ${this.w ? 'B' : 'A'}` : ''); }
  verbs() { return [this.cfg.label || 'Lock', this.axes > 2 ? 'Shift' : '', '']; }
  step(dt, inp) {
    this.t += dt;
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) this.next(); return; }
    this.rt += dt; this.idle += dt;
    const dr = (this.cfg.drift || 0) * this.pace * (this.k ? 1 : 0.5);
    if (dr) { this.tx = clamp(this.tx0 + (noise(this.t * 0.3, 1, this.seed) - 0.5) * dr * 6, -0.9, 0.9); this.ty = clamp(this.ty0 + (noise(this.t * 0.3, 7, this.seed) - 0.5) * dr * 6, -0.9, 0.9); }
    if (inp.altP) { if (this.axes > 2) { this.w = 1 - this.w; this.emit('shift', { slice: this.w }); } else this.emit('deny'); }
    if (inp.helpP) this.helped = true;
    const same = this.w === this.tw, near = same && this.off < this.radius * 2;
    const sp = T.tuneSpeedPerS * (near ? T.tuneFineK : 1);
    if (inp.px !== undefined && inp.px !== null) { // pointing straight at the dial
      const dx = inp.px - this.x, dy = inp.py - this.y, d = Math.hypot(dx, dy), s = Math.min(d, 3 * dt);
      if (d > 1e-4) { this.x += dx / d * s; this.y += dy / d * s; }
    } else { this.x += (inp.mx || 0) * sp * dt; this.y += (inp.mz || 0) * sp * dt; }
    this.x = clamp(this.x, -1, 1); this.y = clamp(this.y, -1, 1);
    const off = this.off, was = this.inside;
    this.inside = same && off < this.radius;
    if (this.inside !== was) this.emit(this.inside ? 'in' : 'out');
    this.res = damp(this.res, same ? clamp(1 - off / 1.6, 0, 1) : clamp(1 - off / 1.6, 0, 1) * 0.35, 12, dt);
    // holding, or simply resting on the resonance, locks it in
    if (this.inside) {
      if (FEEL.magnetism) { this.x = damp(this.x, this.tx, T.tuneSnapPerS, dt); this.y = damp(this.y, this.ty, T.tuneSnapPerS, dt); }
      const perfect = off < this.radius * T.tunePerfectFrac;
      this.lock += dt / T.tuneLockS * (inp.act || inp.px != null ? 1.6 : 0.8) * this.boost * (perfect ? 1.2 : 1);
      if (this.lock >= 1) {
        this.lock = 1; this.solved = true; this.inside = false; this.helped = false; this.idle = 0; this.g.stats.quiz++;
        const quick = this.rt < 6; this.good(T.scoreSolve + (quick ? T.scorePerfect : 0), quick ? 'Swift insight' : '', quick);
        this.emit('locked', { k: this.k }); this.wait = this.g.quick > 1 ? 0.2 : this.rest;
      }
    } else {
      this.lock = Math.max(0, this.lock - dt * T.tuneSlipPerS);
      if (inp.actP) this.emit('deny');
    }
    this.progress = Math.min(0.999, (this.k + (this.solved ? 1 : this.lock * 0.5)) / this.rounds);
  }
  aid(k) { if (k > 0.1) this.helped = true; else if (this.inside) this.lock = Math.min(0.99, this.lock + k * 3); }
  bot() {
    if (this.wait > 0 || this.rt < (this.g.quick > 1 ? 0.1 : 0.8)) return {};
    if (this.w !== this.tw) return { altP: true };
    return { mx: clamp((this.tx - this.x) * 6, -1, 1), mz: clamp((this.ty - this.y) * 6, -1, 1), act: this.inside };
  }
}

// ------------------------------------------------------------------ orbit
// Gravity in a plane. Distances are in units of the reference orbit; circular speed there is 1.
export const gravity = (r, power) => 1 / Math.max(r, 0.05) ** power;
export function integrate(b, power, dt, ax = 0, ay = 0) {
  const n = 4, h = dt / n;
  for (let i = 0; i < n; i++) {
    let r = Math.hypot(b.x, b.y), a = gravity(r, power);
    b.vx += (-a * b.x / r + ax) * h / 2; b.vy += (-a * b.y / r + ay) * h / 2;
    b.x += b.vx * h; b.y += b.vy * h;
    r = Math.hypot(b.x, b.y); a = gravity(r, power);
    b.vx += (-a * b.x / r + ax) * h / 2; b.vy += (-a * b.y / r + ay) * h / 2;
  }
}
export const ORBIT = { core: 0.28, edge: 2.6 };

class Orbit extends Engine {
  constructor(g, def) {
    super(g, def);
    const c = this.cfg; this.mode = c.mode; this.power = c.power || 2; this.trail = []; this.trailT = 0;
    this.aim = 0; this.pow = 0.6; this.wait = 0; this.k = 0; this.flying = false; this.thrust = 0; this.laps = 0;
    if (this.mode === 'launch' || this.mode === 'doomed') {
      this.rounds = c.rounds || 2; this.soft = true; this.reset();
    } else {
      this.need = g.quick > 1 ? 5 : Math.max(T.orbitHoldS, g.cueTime(def) * 0.9);
      this.plan = g.planCues(def, this.need);
      this.R0 = this.mode === 'decay' ? 1.5 : 1; this.R = this.R0;
      this.b = this.circular(this.R); this.grip = 1; this.inside = true; this.outT = 0; this.tick = 0; this.shoveT = T.orbitShoveEveryS + 1; this.warning = false; this.dir = 1;
    }
  }
  circular(r, a = 0) { const v = Math.sqrt(gravity(r, this.power) * r); return { x: Math.cos(a) * r, y: Math.sin(a) * r, vx: -Math.sin(a) * v, vy: Math.cos(a) * v }; }
  get half() { return T.orbitBand * this.lenient * (this.g.courage > 0 ? 1.3 : 1) * (this.mode === 'decay' ? 0.8 + this.R * 0.3 : 1); }
  get r_() { return Math.hypot(this.b.x, this.b.y); }
  reset() {
    this.r0 = this.mode === 'launch' ? [1, 0.8, 1.2][this.k % 3] : 1;
    this.b = { x: this.r0, y: 0, vx: 0, vy: 0 }; this.flying = false; this.trail = []; this.laps = 0; this.ft = 0; this.aim = this.k ? 0.5 : -0.6; this.pow = 0.15; this.rt = 0;
    // the second launch asks for an orbit that reaches a marker
    this.mark = this.mode === 'launch' && this.k > 0 ? { x: -1.5, y: 0, r: 0.3 * this.lenient } : null; this.reached = !this.mark;
  }
  launchBody() {
    const v = Math.sqrt(gravity(this.r0, this.power) * this.r0) * (0.55 + this.pow * 0.8), a = Math.PI / 2 + this.aim * 0.9;
    return { x: this.r0, y: 0, vx: Math.cos(a) * v, vy: Math.sin(a) * v };
  }
  preview(n = 60) {
    const b = this.launchBody(), out = [];
    for (let i = 0; i < n; i++) { integrate(b, this.power, 0.05); out.push(b.x, b.y); const r = Math.hypot(b.x, b.y); if (r < ORBIT.core || r > ORBIT.edge) break; }
    return out;
  }
  count() {
    if (this.mode === 'launch') return `Orbit ${Math.min(this.k + 1, this.rounds)} of ${this.rounds}` + (this.mark && !this.reached ? ' · reach the marker' : '');
    if (this.mode === 'doomed') return `Attempt ${Math.min(this.k + 1, this.rounds)} of ${this.rounds}`;
    return `${Math.round(this.progress * 100)}% · ${this.power === 4 ? 'five dimensions' : 'three dimensions'}`;
  }
  warn() { return this.warning ? (this.dir > 0 ? 'A surge outward is coming' : 'A surge inward is coming') : this.grip !== undefined && !this.inside && this.outT > 0.3 ? (this.r_ > this.R ? 'Too far out. Thrust inward' : 'Too close. Thrust outward') : ''; }
  gauge() { return this.grip !== undefined ? ['Hold', this.grip] : null; }
  verbs() { return this.grip !== undefined ? ['', '', ''] : ['Launch', '', '']; }

  step(dt, inp) {
    this.t += dt;
    if (this.grip !== undefined) this.hold(dt, inp); else this.launch(dt, inp);
    this.trailT -= dt;
    if (this.trailT <= 0 && (this.flying || this.grip !== undefined)) { this.trailT = 0.05; this.trail.push(this.b.x, this.b.y); if (this.trail.length > 240) this.trail.splice(0, 2); }
  }
  launch(dt, inp) {
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { if (this.k >= this.rounds) this.win(); else this.reset(); } return; }
    this.rt += dt;
    if (!this.flying) {
      this.idle += dt;
      this.aim = clamp(this.aim - (inp.mx || 0) * T.orbitAimPerS * 0.6 * dt, -1, 1);
      this.pow = clamp(this.pow + (inp.mz || 0) * T.orbitPowerPerS * dt, 0, 1);
      if (inp.actP && this.rt > 0.3) { this.b = this.launchBody(); this.flying = true; this.idle = 0; this.ang = 0; this.emit('launch'); }
      return;
    }
    const b = this.b, h = dt * T.orbitTimeK * (inp.sprint || inp.act ? 1.6 : 1) * (this.g.quick > 1 ? 3 : 1), a0 = Math.atan2(b.y, b.x);
    integrate(b, this.power, h);
    // in five dimensions the slightest flaw grows without limit
    if (this.power === 4) { const r = this.r_, s = (this.k % 2 ? 1 : -1) * 0.02 * h; b.vx += b.x / r * s * 10; b.vy += b.y / r * s * 10; }
    let da = Math.atan2(b.y, b.x) - a0; da = Math.atan2(Math.sin(da), Math.cos(da)); this.laps += Math.abs(da) / (Math.PI * 2); this.ft += dt;
    if (this.mark && !this.reached && Math.hypot(b.x - this.mark.x, b.y - this.mark.y) < this.mark.r) { this.reached = true; this.emit('pick', { k: {} }); }
    const r = this.r_, fell = r < ORBIT.core, fled = r > ORBIT.edge;
    if (this.mode === 'doomed') {
      if (fell || fled || this.ft > 6) { this.k++; this.g.add(T.scoreSolve / 2); this.emit('crash', { fell, x: b.x, y: b.y, why: fell ? 'It fell into the star' : fled ? 'It flew off into the dark' : 'It cannot hold' }); this.wait = 1.1; }
      this.progress = Math.min(0.999, this.k / this.rounds); return;
    }
    if (fell || fled || (this.laps > 2.2 && !this.reached)) {
      this.bad(); this.tries = (this.tries || 0) + 1;
      this.emit('crash', { fell, x: b.x, y: b.y, why: fell ? 'It fell into the star' : fled ? 'It escaped' : 'It missed the marker' });
      if (this.tries >= T.orbitTries + 2) { this.tries = 0; this.k++; } // nobody is kept here forever
      this.wait = 1;
    } else if (this.laps >= T.orbitLaps * (this.mark ? 0.7 : 0.8) && this.reached) {
      this.k++; this.g.stats.quiz++; this.good(T.scoreSolve, 'Stable orbit', !this.tries); this.tries = 0; this.emit('locked', { k: this.k }); this.wait = 1.2;
    }
    this.progress = Math.min(0.999, (this.k + (this.wait > 0 ? 0 : Math.min(0.9, this.laps))) / this.rounds);
  }
  hold(dt, inp) {
    const b = this.b;
    if (this.mode === 'decay') this.R = lerp(this.R0, 0.55, this.progress);
    const r = this.r_, ux = b.x / r, uy = b.y / r, vr = b.vx * ux + b.vy * uy, vt = -b.vx * uy + b.vy * ux;
    // up or right thrusts outward, down or left inward
    const th = clamp((inp.mz || 0) + (inp.mx || 0), -1, 1); this.thrust = damp(this.thrust, th, 12, dt);
    const vc = Math.sqrt(gravity(r, this.power) * r);
    // Real inverse-fourth gravity runs away in moments. Here the runaway is kept but tamed,
    // so that a hand on the thrusters can hold what nature cannot.
    const runaway = this.power === 4 ? (r - this.R) * 2.2 * this.pace : -(r - this.R) * 0.8;
    const ar = runaway + th * T.orbitThrust - vr * 1.2;
    const at = (vc - vt) * 3;
    integrate(b, this.power, dt * 1.4, ux * ar - uy * at, uy * ar + ux * at);
    this.shoveT -= dt * this.pace;
    if (this.shoveT < T.orbitShoveWarnS && !this.warning) { this.warning = true; this.dir = this.mode === 'decay' ? -1 : this.r() < 0.5 ? -1 : 1; this.emit('warn'); }
    if (this.shoveT <= 0) { this.warning = false; this.shoveT = T.orbitShoveEveryS * this.r.range(0.8, 1.3); b.vx += ux * this.dir * T.orbitShove * Math.min(1.3, this.drain + 0.3); b.vy += uy * this.dir * T.orbitShove * Math.min(1.3, this.drain + 0.3); this.emit('shove', { dir: this.dir }); }
    const r2 = this.r_;
    if (r2 < 0.35 || r2 > 2.3) { const k = clamp(r2, 0.35, 2.3) / r2; b.x *= k; b.y *= k; b.vx *= 0.8; b.vy *= 0.8; }
    const off = Math.abs(r2 - this.R), was = this.inside; this.inside = off <= this.half;
    if (this.inside !== was) this.emit(this.inside ? 'in' : 'out');
    if (this.inside) {
      this.outT = 0; const perfect = off < this.half * 0.4;
      this.progress = Math.min(1, this.progress + dt / this.need * this.boost * (perfect ? 1.15 : 1));
      this.grip = Math.min(1, this.grip + dt * T.orbitFillPerS);
      this.tick += dt; if (this.tick > 1) { this.tick = 0; this.good(perfect ? T.scorePerfect : T.scoreHit, '', perfect); this.emit('steady', { perfect, streak: this.streak }); }
    } else {
      this.outT += dt;
      if (this.outT > T.orbitMercyS) {
        if (this.streak) this.bad();
        this.grip -= T.orbitDrainPerS * this.drain * dt; if (this.g.god) this.grip = Math.max(0.3, this.grip);
        if (this.grip <= 0) { this.grip = 0; this.lose(this.cfg.hit || 'The orbit was lost'); }
      }
    }
    if (this.progress >= 1) this.win();
  }
  aid(k) { if (this.grip !== undefined) this.grip = Math.min(1, this.grip + k * 2); }
  bot() {
    if (this.grip !== undefined) { const r = this.r_, vr = (this.b.vx * this.b.x + this.b.vy * this.b.y) / r; return { mz: clamp((this.R - r) * 6 - vr * 3, -1, 1) }; }
    if (this.flying || this.wait > 0) return { act: this.g.quick > 1 };
    // speed for an ellipse from r0 out to the marker, or a circle
    const want = this.mark ? Math.sqrt(2 * 1.5 / (this.r0 + 1.5)) : 1.02, pw = (want - 0.55) / 0.8;
    if (Math.abs(this.aim) > 0.03 || Math.abs(this.pow - pw) > 0.015) return { mx: clamp(this.aim * 8, -1, 1), mz: clamp((pw - this.pow) * 10, -1, 1) };
    return { actP: this.rt > 0.8 };
  }
}

// ------------------------------------------------------------------ bridge
// A web of minds. Each understands only its neighbours. Carry a message across,
// touching every marked mind on the way, within a limited number of hops.
export function makeWeb(r, cols, rows, o = {}) {
  const nodes = [];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    if ((i === 0 || i === cols - 1) && j !== (rows >> 1)) continue;
    nodes.push({ i: nodes.length, c: i, row: j, x: i / (cols - 1) * 2 - 1 + (i && i < cols - 1 ? r.range(-0.08, 0.08) : 0), y: (j / (rows - 1) * 2 - 1) * 0.8 + r.range(-0.1, 0.1), e: [], w: o.shift && i > 0 && i < cols - 1 ? (i + j) % 2 : -1 });
  }
  const link = (a, b) => { if (a !== b && !a.e.includes(b.i)) { a.e.push(b.i); b.e.push(a.i); } };
  const col = c => nodes.filter(n => n.c === c);
  // a guaranteed spine, then extra links
  let cur = nodes[0]; const spine = [cur];
  for (let c = 1; c < cols; c++) {
    const opts = col(c).slice().sort((a, b) => Math.abs(a.row - cur.row) - Math.abs(b.row - cur.row));
    const nx = opts[Math.min(opts.length - 1, r.int(0, 1))];
    if (Math.abs(nx.row - cur.row) > 1 && cur.c > 0) { const mid = col(cur.c).find(n => n.row === cur.row + Math.sign(nx.row - cur.row)); if (mid) { link(cur, mid); spine.push(mid); cur = mid; } }
    link(cur, nx); spine.push(nx); cur = nx;
  }
  for (const a of nodes) for (const b of nodes) {
    if (b.i <= a.i) continue;
    const dc = b.c - a.c, dr = Math.abs(a.row - b.row);
    if ((dc === 1 && (dr === 0 || (dr === 1 && r() < 0.45) || a.c === 0 || b.c === cols - 1)) || (dc === 0 && dr === 1 && r() < 0.6)) link(a, b);
  }
  // nobody is left out
  for (const a of nodes) if (!a.e.length) { const b = nodes.filter(n => n !== a && n.e.length).sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))[0]; link(a, b); }
  const mid = spine.slice(1, -1), marks = [];
  const want = Math.min(o.marks || 1, mid.length);
  for (let k = 0; k < want; k++) marks.push(mid[Math.floor((k + 0.5) / want * mid.length)].i);
  return { nodes, start: 0, goal: nodes.length - 1, marks: [...new Set(marks)] };
}
export function hops(W, a, b) {
  const prev = new Map([[a, -1]]), q = [a];
  for (let i = 0; i < q.length; i++) { const n = q[i]; if (n === b) break; for (const m of W.nodes[n].e) if (!prev.has(m)) { prev.set(m, n); q.push(m); } }
  if (!prev.has(b)) return null;
  const out = []; for (let n = b; n !== a; n = prev.get(n)) out.unshift(n); return out;
}
export function route(W, from, left) {
  // the shortest way through what remains, in the best order
  let best = null;
  const go = (at, rest, acc) => {
    if (best && acc.length >= best.length) return;
    if (!rest.length) { const p = hops(W, at, W.goal); if (p && (!best || acc.length + p.length < best.length)) best = [...acc, ...p]; return; }
    for (const m of rest) { const p = hops(W, at, m); if (p) go(m, rest.filter(x => x !== m), [...acc, ...p]); }
  };
  go(from, left, []); return best || [];
}

class Bridge extends Engine {
  constructor(g, def) { super(g, def); this.rounds = this.cfg.rounds || 3; this.k = -1; this.soft = true; this.plan = def.cues.map(c => Math.min(c.at, 0.99)); this.w = 0; this.next(); }
  next() {
    this.k++;
    if (this.k >= this.rounds) { this.win(); return; }
    const easy = this.D.pace < 1 ? 1 : 0;
    this.W = makeWeb(this.r, 5 + this.k - easy, 3 + (this.k > 1 ? 1 : 0), { marks: 1 + this.k, shift: this.cfg.shift });
    this.par = route(this.W, 0, this.W.marks).length;
    this.restart(); this.emit('level', { lv: this.k });
  }
  restart() { this.at = 0; this.path = [0]; this.left = this.W.marks.slice(); this.budget = this.par + Math.round(T.bridgeSlack * this.lenient); this.used = 0; this.hop = 0; this.from = 0; this.wait = 0; this.solved = false; this.fade = 1; this.hint = -1; this.cur = -1; this.rep = 0; }
  can(i) { const n = this.W.nodes[i]; return !!n && this.W.nodes[this.at].e.includes(i) && (n.w < 0 || n.w === this.w); }
  count() { return `${this.cfg.noun || 'Link'} ${Math.min(this.k + 1, this.rounds)} of ${this.rounds} · ${Math.max(0, this.budget - this.used)} hops left` + (this.cfg.shift ? ` · side ${this.w ? 'B' : 'A'}` : ''); }
  warn() { return this.cfg.fade && this.fade < 0.35 && !this.solved ? 'The thought is fading' : ''; }
  gauge() { return this.cfg.fade ? ['Thought', this.fade] : null; }
  verbs() { return ['Hop', this.cfg.shift ? 'Shift' : 'Undo', '']; }
  go(i) {
    if (this.solved || this.wait > 0) return;
    if (!this.can(i)) { const n = this.W.nodes[i]; this.emit(n && this.W.nodes[this.at].e.includes(i) ? 'miss' : 'deny', { why: 'That mind lies on the other side. Shift' }); return; }
    if (i === this.W.goal && this.left.length) { this.emit('miss', { why: 'Visit every marked mind first' }); return; }
    this.from = this.at; this.at = i; this.path.push(i); this.used++; this.hop = 1; this.idle = 0; this.hint = -1;
    const m = this.left.indexOf(i);
    if (m >= 0) { this.left.splice(m, 1); this.fade = Math.min(1, this.fade + 0.4); const w = this.cfg.words; this.emit('pick', { k: { word: w ? w[Math.min(w.length - 2, this.k + this.W.marks.length - this.left.length - 1) % 3] : '' }, streak: this.W.marks.length - this.left.length, node: i }); }
    else this.emit('hop', { node: i });
    this.fade = Math.min(1, this.fade + 0.08);
    if (i === this.W.goal) {
      this.solved = true; this.wait = this.g.quick > 1 ? 0.2 : T.bridgeDoneS; this.g.stats.quiz++;
      this.good(T.scoreSolve, this.used <= this.par ? 'Shortest path' : '', this.used <= this.par); this.emit('locked', { k: this.k });
    } else if (this.used >= this.budget) this.fail('The message ran out of steps');
  }
  fail(why) { this.bad(); this.emit('miss', { why }); this.wait = 0.9; this.again = true; }
  undo() {
    if (this.solved || this.wait > 0 || this.path.length < 2) { this.emit('deny'); return; }
    this.from = this.path.pop(); this.at = this.path[this.path.length - 1]; this.used--; this.hop = 1;
    this.left = this.W.marks.filter(m => !this.path.includes(m)); this.emit('hop', { node: this.at });
  }
  help() { const p = route(this.W, this.at, this.left); if (p.length) { this.hint = p[0]; if (this.used + p.length > this.budget) this.budget = this.used + p.length; } }
  step(dt, inp) {
    this.t += dt; this.hop = Math.max(0, this.hop - dt / T.bridgeHopS);
    this.progress = Math.min(0.999, (this.k + (this.solved ? 1 : (this.W.marks.length - this.left.length) / (this.W.marks.length + 1))) / this.rounds);
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { if (this.again) { this.again = false; this.restart(); } else this.next(); } return; }
    this.idle += dt;
    if (this.cfg.fade) { this.fade -= dt / (T.bridgeFadeS * this.lenient) * this.drain * (this.g.courage > 0 ? 0.5 : 1); if (this.fade <= 0) { this.fade = 0; this.fail('The thought faded'); return; } }
    const here = this.W.nodes[this.at];
    // pointing picks the neighbour that way; pressing Act hops to it
    const mx = inp.mx || 0, my = inp.mz || 0, m = Math.hypot(mx, my);
    if (m > 0.4) {
      let best = -1, bs = 0.5;
      for (const i of here.e) { const n = this.W.nodes[i], dx = n.x - here.x, dy = n.y - here.y, s = (dx * mx + dy * my) / (Math.hypot(dx, dy) * m); if (s > bs) { bs = s; best = i; } }
      if (best >= 0 && best !== this.cur) { this.cur = best; this.emit('cursor'); }
    }
    if (!here.e.includes(this.cur)) this.cur = here.e.find(i => i !== this.from && this.W.nodes[i].c >= here.c) ?? here.e[0];
    if (inp.tile !== undefined && inp.tile >= 0) { this.go(inp.tile); return; }
    if (inp.actP) this.go(this.cur);
    if (inp.altP) { if (this.cfg.shift) { this.w = 1 - this.w; this.emit('shift', { slice: this.w }); } else this.undo(); }
    if (inp.undoP) this.undo();
    if (inp.helpP || (this.idle > T.hintAfterS * 0.6 && this.hint < 0)) { this.idle = 0; this.help(); }
  }
  aid(k) { this.fade = Math.min(1, this.fade + k); if (k > 0.1) this.help(); }
  bot() {
    this.bt = (this.bt || 0) + 1 / 60;
    if (this.wait > 0 || this.bt < (this.g.quick > 1 ? 0.1 : 0.5)) return {};
    this.bt = 0; const p = route(this.W, this.at, this.left); if (!p.length) return {};
    if (this.used + p.length > this.budget) this.budget = this.used + p.length;
    return this.can(p[0]) ? { tile: p[0] } : { altP: true };
  }
}

// ------------------------------------------------------------------ tiles
// Wang tiles: each edge carries a colour, and neighbours must agree. Edges: north, east, south, west.
export const fits = (t, need) => need.every((c, i) => c < 0 || t[i] === c);
class Tiles extends Engine {
  constructor(g, def) { super(g, def); this.rounds = this.cfg.rounds || 3; this.k = -1; this.soft = true; this.plan = def.cues.map(c => Math.min(c.at, 0.99)); this.next(); }
  next() {
    this.k++;
    if (this.k >= this.rounds) { this.win(); return; }
    const n = this.n = 4 + Math.min(1, this.k), C = this.colors = 3 + (this.k > 0 ? 1 : 0), r = this.r;
    // a solved carpet, then holes punched in it
    const H = Array.from({ length: n * (n + 1) }, () => r.int(0, C - 1)), V = Array.from({ length: n * (n + 1) }, () => r.int(0, C - 1));
    this.cells = Array.from({ length: n * n }, (_, i) => { const x = i % n, y = (i / n) | 0; return { x, y, t: [H[y * n + x], V[y * (n + 1) + x + 1], H[(y + 1) * n + x], V[y * (n + 1) + x]], on: true }; });
    const holes = 3 + this.k + 1; let placed = 0;
    for (let tries = 0; placed < holes && tries < 200; tries++) {
      const c = this.cells[r.int(0, n * n - 1)];
      if (!c.on || this.nb(c).some(o => o && !o.on)) continue;
      c.on = false; placed++;
    }
    this.total = this.holes = placed; this.wait = 0; this.solved = false; this.cool = 0; this.choose(); this.emit('level', { lv: this.k });
  }
  nb(c) { const n = this.n, at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? null : this.cells[y * n + x]); return [at(c.x, c.y - 1), at(c.x + 1, c.y), at(c.x, c.y + 1), at(c.x - 1, c.y)]; }
  need(c) { return this.nb(c).map((o, i) => (o && o.on ? o.t[(i + 2) % 4] : -1)); }
  choose() {
    const i = this.cells.findIndex(c => !c.on); this.cur = i; if (i < 0) return;
    const c = this.cells[i], need = this.need(c), r = this.r, opts = [c.t.slice()];
    const fixed = need.map((v, k) => (v >= 0 ? k : -1)).filter(k => k >= 0);
    while (opts.length < 3) {
      const t = c.t.slice(), k = r.pick(fixed); t[k] = (t[k] + r.int(1, this.colors - 1)) % this.colors;
      if (this.k > 0 && r() < 0.5) { const k2 = r.pick(fixed); t[k2] = (t[k2] + 1) % this.colors; }
      if (!opts.some(o => o.join() === t.join())) opts.push(t);
    }
    for (let k = opts.length - 1; k > 0; k--) { const j = r.int(0, k); [opts[k], opts[j]] = [opts[j], opts[k]]; }
    this.opts = opts; this.needs = need; this.out = new Set(); this.sel = 0; this.round = (this.round || 0) + 1;
  }
  count() { return `Carpet ${Math.min(this.k + 1, this.rounds)} of ${this.rounds} · ${this.total - this.holes}/${this.total} tiles`; }
  verbs() { return ['Place', '', '']; }
  put(i) {
    if (this.solved || this.cool > 0 || !this.opts[i] || this.out.has(i)) return;
    this.idle = 0;
    if (!fits(this.opts[i], this.needs)) { this.out.add(i); this.bad(); this.cool = T.tileWrongS; this.emit('wrong', { i }); return; }
    const c = this.cells[this.cur]; c.on = true; c.t = this.opts[i]; c.fresh = this.t; this.holes--;
    this.good(T.scorePick, '', !this.out.size); this.emit('right', { i, cell: this.cur, streak: this.streak });
    if (!this.holes) { this.solved = true; this.wait = this.g.quick > 1 ? 0.2 : T.tileDoneS; this.g.stats.quiz++; this.good(T.scoreSolve, 'The carpet grows'); this.emit('locked', { k: this.k }); }
    else this.choose();
  }
  step(dt, inp) {
    this.t += dt; this.cool -= dt;
    this.progress = Math.min(0.999, (this.k + (this.total - this.holes) / this.total) / this.rounds);
    if (this.solved) { this.wait -= dt; if (this.wait <= 0) this.next(); return; }
    this.idle += dt;
    const d = Math.abs(inp.mx || 0) > 0.5 ? Math.sign(inp.mx) : Math.abs(inp.mz || 0) > 0.5 ? -Math.sign(inp.mz) : 0;
    if (d && !this.held) { this.sel = (this.sel + d + 3) % 3; this.emit('cursor'); }
    this.held = !!d;
    if (inp.pick !== undefined && inp.pick >= 0) this.put(inp.pick);
    else if (inp.actP) this.put(this.sel);
    if (inp.helpP || this.idle > T.hintAfterS) this.help();
  }
  help() { this.idle = 0; this.sel = this.opts.findIndex(o => fits(o, this.needs)); this.hinted = this.round; this.emit('cursor'); }
  aid(k) { if (k > 0.1) this.help(); }
  bot() { this.bt = (this.bt || 0) + 1 / 60; if (this.solved || this.bt < (this.g.quick > 1 ? 0.15 : 0.9)) return {}; this.bt = 0; return { pick: this.opts.findIndex(o => fits(o, this.needs)) }; }
}

// ------------------------------------------------------------------ the Long Pursuit
// The same rules run on the hub and here. Alone, or while the network is away, a local
// copy of those rules keeps the expedition going with two companions flown by the game.
export class LocalRun {
  constructor(seed = 7) {
    this.w = Net.initial(seed); this.now = 1000; this.seat = 1; this.prev = {};
    this.seats = [{ seatId: 1, online: true }, { seatId: 2, online: true }, { seatId: 3, online: true }];
    Net.presence(this.w, this.seats, this.now);
    for (const s of this.seats) this.send(s.seatId, {});
  }
  send(seat, o) {
    const p = this.prev[seat] || null, s = { s: Net.N.run, x: 0, y: 0, z: 0, r: 0, a: 3, g: 0, d: 0, c: 0, k: 0, l: 0, m: 0, o: 0, ...(p || {}), ...o };
    Net.reduce(this.w, s, p, { seatId: seat, now: this.now }); this.prev[seat] = s;
  }
  step(dt) { this.now += dt * 1000; Net.tick(this.w, this.now); }
}

class Pursuit extends Engine {
  constructor(g, def) {
    super(g, def);
    this.soft = true; this.local = new LocalRun(g.seed || 7); this.remote = null;
    this.x = 0; this.z = 20; this.vx = 0; this.vz = 0; this.slice = 0; this.energy = 1; this.stun = 0; this.mercy = 0; this.dash = 0; this.dashCd = 0; this.buf = 0;
    this.claim = 0; this.reached = 0; this.lv = 0; this.ph = -1; this.marks = []; this.haz = []; this.mine = 0; this.taken = new Set(); this.ended = false; this.barkN = {};
    this.bots = [{ id: 2, name: 'Paolo', x: -6, y: 0, z: 22, color: 0x80a0ff, wait: 2 }, { id: 3, name: 'Elena', x: 6, y: 0, z: 22, color: 0x60e0d0, wait: 4 }];
    this.place(); this.sync();
  }
  get maxScore() { return Net.N.maxRun; }
  get world() { return this.live ? this.remote.world : this.local.w; }
  // Alone on the hub the companions fly along; company on the expedition moves it to the hub.
  get live() { return !!this.joined && !!this.remote?.world?.run; }
  crewUp() {
    const w = this.remote?.world;
    if (!w?.run) { this.joined = false; return; }
    const n = w.seats.filter(s => s.on && s.run).length;
    if (n > 1) this.joined = true; else if (this.joined && this.ended && w.run.lv === 1 && 'L' + w.run.id !== this.key) this.joined = false;
  }
  // Begin the next expedition at once where that is in our hands.
  again() { if (!this.live && this.R.ph === Net.PH.end) { this.R.end = this.local.now; this.local.step(0); this.mine = 0; } }
  get R() { return this.world.run; }
  get seat() { return this.live ? this.remote.seat : 1; }
  get now() { return this.live ? this.remote.now() : this.local.now; }
  get left() { return Math.max(0, (this.R.end - this.now) / 1000); }
  get crew() { return this.live ? [] : this.bots; }
  bark(k) { const l = this.def.barks?.[k]; if (!l?.length) return; const i = this.barkN[k] = ((this.barkN[k] ?? Math.floor(this.r() * l.length)) + 1) % l.length; this.g.cueQ = [l[i]]; if (this.g.cue && this.g.cue.t > 1) this.g.cue = null; }
  place() { const p = this.g.p; p.x = this.x; p.y = 0; p.z = this.z; p.speed = Math.hypot(this.vx, this.vz); if (p.speed > 1) p.yaw = Math.atan2(this.vx, this.vz); }
  count() {
    const R = this.R, head = `Universe ${R.lv} of ${Net.N.levels}`;
    if (R.ph === Net.PH.gather) return `${head} · ${R.got}/${R.need} waymarks · ${Math.ceil(this.left)} s · slice ${this.slice ? 'B' : 'A'}`;
    if (R.ph === Net.PH.gate) return `${head} · ${R.by.includes(this.seat) || this.reached === R.id ? 'waiting for the others' : 'fly through the gate'} · ${Math.ceil(this.left)} s`;
    return `${head} · ${R.held} held`;
  }
  warn() { const R = this.R; return R.ph === Net.PH.gather && this.left < 12 ? 'The doorway is closing!' : ''; }
  gauge() { return ['Momentum', this.energy]; }
  verbs() { return ['Dash', 'Shift', 'Rush']; }
  sync() {
    const R = this.R, key = (this.live ? 'L' : 'S') + R.id;
    if (key !== this.key) {
      const first = !this.key; this.key = key; this.ph = -1; this.taken.clear(); this.claim = 0; this.reached = 0; this.ended = false;
      const r = rng(R.seed + 1); this.gate = Net.gateOf(R.seed);
      this.haz = Array.from({ length: 2 + R.lv }, (_, i) => { const a = r() * 6.283, d = r.range(15, 50); return { id: i, x: Math.cos(a) * d, z: Math.sin(a) * d, a: r() * 6.283, slice: i % 3 === 2 ? -1 : i % 2, t: r() * 9 }; });
      this.x = 0; this.z = 0; this.vx = this.vz = 0; this.slice = 0; this.energy = 1;
      this.bots.forEach((b, i) => { b.x = i ? 6 : -6; b.z = 4; b.wait = 3 + i * 2; b.goal = 0; });
      this.place(); this.emit('universe', { lv: R.lv, seed: R.seed });
      if (R.ph === Net.PH.gather) this.bark(first || R.lv === 1 ? 'start' : 'next');
      this.slipped = false; if (R.lv === 1) this.mine = 0;
    }
    if (R.ph !== this.ph) {
      const was = this.ph; this.ph = R.ph;
      if (R.ph === Net.PH.gate) { this.bark('held'); this.emit('held'); }
      else if (R.ph === Net.PH.rest && !R.ok && was === Net.PH.gather) { this.bark('lost'); this.emit('slipped'); }
      else if (R.ph === Net.PH.end && !this.ended) {
        this.ended = true; const me = this.world.seats.find(s => s.id === this.seat);
        this.emit('runEnd', { score: me?.score || 0, held: R.held, live: this.live });
      }
    }
    this.marks = R.marks.filter(m => !this.taken.has(m[0])).map(m => { const o = this.marks.find(q => q.id === m[0]); return o || { id: m[0], x: m[1], z: m[2], slice: m[3], t: 0 }; });
    const me = this.world.seats.find(s => s.id === this.seat);
    if (me && me.score !== this.g.score) this.g.score = me.score;
    this.progress = clamp((R.lv - 1 + (R.ph === Net.PH.gather ? R.got / R.need * 0.8 : 1)) / Net.N.levels, 0, 1);
  }
  send(o) { if (this.live) this.remote.send({ l: this.R.id, ...o }); else this.local.send(1, { l: this.R.id, ...o }); }
  step(dt, inp) {
    this.t += dt; this.stun -= dt; this.mercy -= dt; this.dashCd -= dt; this.buf -= dt;
    this.crewUp();
    if (!this.live) this.local.step(dt * (this.g.quick > 1 ? 3 : 1));
    if (this.live && this.taken.size && (this.claimT -= dt) <= 0) this.taken.clear(); // a claim the hub never heard comes back
    this.sync();
    const R = this.R;
    if (R.ph === Net.PH.gather && !this.slipped && (this.left < 25 || R.got >= 2)) { this.slipped = true; this.bark('slip'); this.emit('warn'); }
    const [mx, mz] = this.g.dirOf(inp), m = Math.hypot(mx, mz);
    if (inp.altP) { this.slice = 1 - this.slice; this.emit('shift', { slice: this.slice }); }
    if (inp.actP) this.buf = FEEL.buffer ? T.bufferMs / 1000 : 1e-6;
    if (this.buf > 0 && this.dashCd <= 0) { this.buf = 0; this.dash = T.dashS * 1.4; this.dashCd = T.dashCooldownS; this.dx = m > 0.1 ? mx / m : Math.sin(this.g.p.yaw); this.dz = m > 0.1 ? mz / m : Math.cos(this.g.p.yaw); this.emit('dash'); }
    this.boosting = !!inp.sprint && this.energy > 0.02 && m > 0.1;
    this.energy = clamp(this.energy + (this.boosting ? -T.runEnergyPerS : T.runEnergyFillPerS) * dt, 0, 1);
    const sp = T.runMps2 * (this.boosting ? T.runRushK : 1) * (this.stun > 0 ? 0.35 : 1) * this.boost;
    if (this.dash > 0) { this.dash -= dt; this.vx = this.dx * T.runMps2 * 3; this.vz = this.dz * T.runMps2 * 3; }
    else { this.vx = damp(this.vx, mx * sp, T.runAccelPerS, dt); this.vz = damp(this.vz, mz * sp, T.runAccelPerS, dt); }
    this.x += this.vx * dt; this.z += this.vz * dt;
    const d0 = Math.hypot(this.x, this.z); if (d0 > Net.N.arena + 6) { this.x *= (Net.N.arena + 6) / d0; this.z *= (Net.N.arena + 6) / d0; }
    this.place();
    for (const k of this.marks) {
      k.t += dt; if (k.slice !== this.slice) continue;
      const d = Math.hypot(k.x - this.x, k.z - this.z);
      if (FEEL.magnetism && d < T.runMagnetM && d > 0.01) { const s = Math.min(d, 22 * dt); k.x += (this.x - k.x) / d * s; k.z += (this.z - k.z) / d * s; }
      if (d < T.runPickM) { this.taken.add(k.id); this.claimT = 1.5; this.claim = k.id; this.send({ m: k.id }); this.energy = Math.min(1, this.energy + 0.35); this.streak++; this.mine++; this.emit('pick', { k, streak: this.streak }); }
    }
    this.marks = this.marks.filter(k => !this.taken.has(k.id));
    if (R.ph === Net.PH.gather || R.ph === Net.PH.gate) for (const h of this.haz) {
      h.t += dt; h.a += Math.sin(h.t * 0.5 + h.id) * 0.7 * dt;
      const v = T.runHazardMps * (0.8 + R.lv * 0.08) * this.pace; h.x += Math.sin(h.a) * v * dt; h.z += Math.cos(h.a) * v * dt;
      if (Math.hypot(h.x, h.z) > Net.N.arena) h.a = Math.atan2(-h.x, -h.z);
      if ((h.slice < 0 || h.slice === this.slice) && this.mercy <= 0 && this.dash <= 0 && Math.hypot(h.x - this.x, h.z - this.z) < T.runHazardM * T.hurtK) {
        this.stun = T.runStunS; this.mercy = T.mercyS * 1.5; this.bad(); this.energy *= 0.6;
        const d = Math.hypot(this.x - h.x, this.z - h.z) || 1; this.vx = (this.x - h.x) / d * 20; this.vz = (this.z - h.z) / d * 20;
        if (FEEL.hitStop) this.g.stopT = T.hitStopMs / 1000;
        this.emit('hurt', { o: h });
      }
    }
    if (R.ph === Net.PH.gate && this.reached !== R.id && Math.hypot(this.gate.x - this.x, this.gate.z - this.z) < T.runGateM) { this.reached = R.id; this.send({ o: R.id }); this.emit('through'); }
    if (!this.live) this.fly(dt, R);
  }
  // Companions gather at an unhurried pace, so that the player still carries the expedition.
  fly(dt, R) {
    for (const b of this.bots) {
      let tx = this.x + (b.id === 2 ? -8 : 8), tz = this.z + 6, v = T.runBotMps;
      b.wait -= dt;
      if (R.ph === Net.PH.gather && b.wait <= 0) {
        let k = this.marks.find(q => q.id === b.goal);
        if (!k) { k = this.marks.filter(q => !this.bots.some(o => o !== b && o.goal === q.id)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0]; b.goal = k?.id; }
        if (k) { tx = k.x; tz = k.z; if (Math.hypot(tx - b.x, tz - b.z) < 2.5) { this.local.send(b.id, { l: R.id, m: k.id }); b.wait = 5 + this.r() * 4; this.emit('ally', { k }); } }
      } else if (R.ph === Net.PH.gate) { tx = this.gate.x; tz = this.gate.z; v = 16; if (Math.hypot(tx - b.x, tz - b.z) < T.runGateM) this.local.send(b.id, { l: R.id, o: R.id }); }
      else v *= 0.5;
      const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz);
      if (d > 0.5) { const s = Math.min(d, v * dt); b.x += dx / d * s; b.z += dz / d * s; }
    }
    this.giftT = (this.giftT ?? 30) - dt;
    if (this.giftT <= 0 && this.energy < 0.4) { this.giftT = 40; this.aid(0.25); this.bark('gift'); this.emit('courage', { k: 1 }); }
  }
  gifted() { this.bark('gift'); }
  aid(k) { this.energy = Math.min(1, this.energy + k * 3); }
  get target() {
    const R = this.R;
    if (R.ph === Net.PH.gate) return this.reached === R.id ? null : { ...this.gate, slice: -1 };
    let b = null, bd = 1e9;
    for (const k of this.marks) { const d = Math.hypot(k.x - this.x, k.z - this.z) + (k.slice === this.slice ? 0 : 8); if (d < bd) { bd = d; b = k; } }
    return b;
  }
  bot() {
    const k = this.target; if (!k) return {};
    let x = k.x - this.x, z = k.z - this.z; const d = Math.hypot(x, z) || 1; x /= d; z /= d;
    for (const h of this.haz) { if (h.slice >= 0 && h.slice !== this.slice) continue; const dx = this.x - h.x, dz = this.z - h.z, e = Math.hypot(dx, dz); if (e < 9) { x += dx / e * (9 - e) * 0.3; z += dz / e * (9 - e) * 0.3; } }
    const m = Math.hypot(x, z) || 1;
    return { mx: -x / m, mz: z / m, yaw: 0, altP: k.slice >= 0 && k.slice !== this.slice && d < 20, sprint: d > 25 && this.energy > 0.3 };
  }
}

export const ENGINES = { fly: Fly, tune: Tune, orbit: Orbit, bridge: Bridge, tiles: Tiles, pursuit: Pursuit };
export const makeEngine = (g, def) => new ENGINES[def.engine](g, def);
