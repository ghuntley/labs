// Hands-on work with concentrated sunlight. The cursor lives on a disc of radius 1.
import { Mission, meter, clock, IDLE } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp, approach, TAU, wrap } from '../util.js';

class Forge extends Mission {
  constructor(id, def, o) { super(id, def, o); this.cx = 0; this.cy = 0; this.on = false; this.strain = 0; this.mirror = 0; this.vent = 0; this.controls = { stick: true, a: def.a || 'Beam', b: def.b || null, aim: true }; }
  steer(dt, inp, lim = 1) {
    if (inp.aim) { this.cx = damp(this.cx, inp.aim.x, T.forgeAimFollowPerS, dt); this.cy = damp(this.cy, inp.aim.y, T.forgeAimFollowPerS, dt); }
    else { this.cx += inp.x * T.forgeAimPerS * dt; this.cy += inp.y * T.forgeAimPerS * dt; }
    const d = Math.hypot(this.cx, this.cy); if (d > lim) { this.cx *= lim / d; this.cy *= lim / d; }
    this.on = !!(inp.a || inp.down);
  }
  hurtBy(v, why) { this.strain = clamp(this.strain + v * (v > 0 ? this.hurt : 1), 0, 1); if (this.strain >= 1) this.lose(why); }
  onAid(k) { this.strain = Math.max(0, this.strain - 0.3 * k); }
  pose() { return { x: this.cx * 10, y: this.cy * 10, z: 0, yaw: 0 }; }
  base(extra = {}) {
    const stats = [...(extra.stats || [])]; if (this.limit) stats.push(['Time', clock(this.left)]);
    return { goal: this.def.goal, meters: [meter(this.def.bar || 'Progress', this.progress, null, 'gold'), ...(extra.meters || []), meter(this.def.strain || 'Strain', this.strain, null, this.strain > 0.6 ? 'bad' : 'cool')], stats, actions: extra.actions || [], info: extra.info };
  }
  toward(x, y, on = true, b = false) { return { ...IDLE, aim: { x, y }, a: on, b, bP: b }; }
  finish() { this.win(1.15 - this.strain - (this.slips || 0) * 0.08); }
}

// Spread heat evenly over a turning body and hold every sector in the band.
export class Heat extends Forge {
  constructor(id, def, o) {
    super(id, def, o);
    this.N = 12; this.M = 5; this.cells = new Float32Array(this.N * this.M).fill(def.start ?? 0.1);
    this.spin = 0; this.band = def.band || [0.55, 0.85]; this.work = 0; this.wide = !!def.wide; this.swaps = 0; this.cool = 0; this.warnT = 0; this.grow = 0;
    this.slips = 0; this.stats = { 'Mirror swaps': 0 };
    if (def.swap) this.controls.b = 'Swap mirror';
  }
  // Sector under a point on the visible disc.
  cellAt(x, y) {
    const lon = Math.asin(clamp(x / Math.max(0.2, Math.sqrt(1 - y * y)), -1, 1)) + this.spin, lat = Math.asin(clamp(y, -1, 1));
    const i = ((Math.floor(lon / TAU * this.N) % this.N) + this.N) % this.N, j = clamp(Math.floor((lat / Math.PI + 0.5) * this.M), 0, this.M - 1);
    return [i, j];
  }
  cellPos(i, j) {
    const lon = wrap((i + 0.5) / this.N * TAU - this.spin), lat = ((j + 0.5) / this.M - 0.5) * Math.PI;
    return { x: Math.sin(lon) * Math.cos(lat), y: Math.sin(lat), z: Math.cos(lon) * Math.cos(lat) };
  }
  get avg() { let s = 0; for (const c of this.cells) s += c; return s / this.cells.length; }
  // Polar caps follow their neighbours and are not counted.
  get even() { let n = 0; for (let k = this.N; k < this.cells.length - this.N; k++) if (this.cells[k] >= this.band[0]) n++; return n / (this.cells.length - 2 * this.N); }
  command(id) { if (id === 'swap') return this.swap(); return false; }
  swap() { if (!this.def.swap) return false; if (this.cool > 0) return this.deny('Mirrors still turning.'); this.mirror = 0; this.cool = 1; this.swaps++; this.count('Mirror swaps'); this.sfx('swap'); }
  tick(dt, inp) {
    this.steer(dt, inp, 0.95);
    this.spin = (this.spin + (this.def.spin ?? 0.35) * dt) % TAU;
    if (inp.bP) this.swap();
    this.cool = Math.max(0, this.cool - dt); this.warnT -= dt;
    if (this.cool > 0) this.on = false;
    const C = this.cells, N = this.N, M = this.M, [lo, hi] = this.band;
    if (this.on) {
      const rad = (this.def.spot || 0.55), pw = T.forgeHeatPerS * (this.def.power || 1) * this.boost;
      for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        const p = this.cellPos(i, j); if (p.z < -0.1) continue;
        const d = Math.hypot(p.x - this.cx, p.y - this.cy); if (d < rad) C[j * N + i] += pw * (1 - d / rad) * dt * 1.6;
      }
      if (this.def.swap) { this.mirror += dt * 0.09; if (this.mirror >= 1) { this.mirror = 0; this.cool = 3; this.slips++; this.say('Mirror burned out. Swap before it overheats.', 'bad'); this.sfx('crack'); this.hurtBy(0.2, 'Too many mirrors burned out.'); } }
    } else this.mirror = Math.max(0, this.mirror - dt * 0.05);
    // conduction and cooling
    const D = this.tmp || (this.tmp = new Float32Array(C.length)); let hot = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, a = C[j * N + (i + 1) % N], b = C[j * N + (i + N - 1) % N], c = C[Math.max(0, j - 1) * N + i], d = C[Math.min(M - 1, j + 1) * N + i];
      D[k] = Math.max(0, C[k] + ((a + b + c + d) / 4 - C[k]) * T.forgeSpreadPerS * (this.def.spread || 1) * dt - T.forgeCoolPerS * (this.def.coolK || 0.3) * dt * (0.3 + C[k]));
      if (D[k] > hi + 0.08) hot++;
    }
    C.set(D);
    if (hot) { this.hurtBy(dt * T.forgeOverheatPerS * Math.min(hot, 4), this.def.fail || 'The surface boiled off. Keep the beam moving.'); if (this.warnT <= 0) { this.warnT = 6; this.bark('forge.hot'); this.sfx('warn'); this.slips++; } }
    else this.hurtBy(-dt * 0.02);
    const e = this.even;
    if (this.def.inflate) {
      // The shell only swells while heat is even; cold patches tear.
      let mn = 1, mx = 0; for (const c of C.subarray(N, C.length - N)) { mn = Math.min(mn, c); mx = Math.max(mx, c); }
      this.gap = mx - mn;
      if (this.avg > lo) { this.work += dt * this.boost * clamp(1.3 - this.gap * 1.5, 0.15, 1); if (this.gap > 0.55) this.hurtBy(dt * 0.06, 'The wall stretched too thin and split. Keep the heat even.'); }
      this.grow = this.work / this.def.work;
    } else this.work = Math.max(this.work, Math.min(1, e / (this.def.cover || 0.85)) * this.def.work);
    if (e > 0.4 && !this.cheered) { this.cheered = true; this.bark('forge.good'); }
    this.setProgress(Math.min(0.999, this.work / this.def.work));
    if (this.work >= this.def.work) this.finish();
  }
  hud() {
    const [i, j] = this.cellAt(this.cx, this.cy), here = this.cells[j * this.N + i];
    const m = [meter('Heat under beam', here / 1.1, here > this.band[1] ? 'Too hot' : here >= this.band[0] ? 'In band' : 'Cold', here > this.band[1] ? 'bad' : here >= this.band[0] ? 'good' : 'cool', this.band[0] / 1.1)];
    m[0].band = [this.band[0] / 1.1, this.band[1] / 1.1];
    if (this.def.swap) m.push(meter('Mirror heat', this.mirror, null, this.mirror > 0.7 ? 'bad' : ''));
    return this.base({ meters: m, actions: this.def.swap ? [{ id: 'swap', label: 'Swap mirror', sub: 'Resets mirror heat', key: 'b' }] : [] });
  }
  think() {
    let best = null, bv = 9;
    for (let j = 1; j < this.M - 1; j++) for (let i = 0; i < this.N; i++) { const p = this.cellPos(i, j); if (p.z < 0.35) continue; const v = this.cells[j * this.N + i] + Math.hypot(p.x - this.cx, p.y - this.cy) * 0.08; if (v < bv) { bv = v; best = p; } }
    const swap = this.def.swap && this.mirror > 0.8;
    return this.toward(best.x, best.y, bv < (this.band[0] + this.band[1]) / 2, swap);
  }
}

// Follow a moving seam with the beam. Drifting off breaks the cut; lingering burns through.
export class Trace extends Forge {
  constructor(id, def, o) {
    super(id, def, o);
    this.s = 0; this.off = 0; this.lock = 0; this.slips = 0; this.slag = 0; this.trail = []; this.stats = { 'Clean cut': '0%' }; this.clean = 0; this.held = 0; this.wob = 0;
    this.path = def.path || 'spiral'; this.place(); this.cx = this.tx; this.cy = this.ty;
    if (def.slag) this.controls.b = def.b || 'Clear slag';
    this.knots = (def.knots || []).map(k => ({ at: k, hp: 1 }));
  }
  at(s) {
    const u = s / this.def.work;
    switch (this.path) {
      case 'circle': { const a = s * 0.9; return [Math.cos(a) * 0.55, Math.sin(a) * 0.55]; }
      case 'ring': { const a = u * TAU * 1.0 - Math.PI / 2; return [Math.cos(a) * 0.7, Math.sin(a) * 0.7]; }
      case 'wave': return [Math.sin(s * 0.7) * 0.7, Math.sin(s * 1.13 + 1) * 0.45];
      case 'box': { const q = (u * 4) % 4, k = Math.floor(q), f = q - k, P = [[-0.6, -0.45], [0.6, -0.45], [0.6, 0.45], [-0.6, 0.45], [-0.6, -0.45]]; return [P[k][0] + (P[k + 1][0] - P[k][0]) * f, P[k][1] + (P[k + 1][1] - P[k][1]) * f]; }
      case 'line': return [-0.8 + 1.6 * u, Math.sin(u * 9) * 0.25];
      default: { const a = s * 0.8, r = 0.75 - 0.5 * u; return [Math.cos(a) * r, Math.sin(a) * r * 0.8]; }
    }
  }
  place() {
    const [x, y] = this.at(this.s), w = (this.def.wobble || 0) * (this.progress > 0.45 && this.progress < 0.75 ? 1 : 0.3);
    this.tx = x + Math.sin(this.t * 2.1) * w; this.ty = y + Math.cos(this.t * 1.7) * w;
  }
  get radius() { return T.forgeTraceRadius * (this.def.radius || 1) * Math.sqrt(this.assist); }
  command(id) { if (id === 'clear') return this.clear(); return false; }
  clear() { if (!this.def.slag) return false; if (this.slag < 0.15) return this.deny('The cut is clear.'); if (this.slag > 0.5) this.good(30); this.slag = 0; this.sfx('vent'); this.emit('clear'); this.count('Slag cleared'); }
  tick(dt, inp) {
    this.steer(dt, inp, 1.1); this.place();
    if (inp.bP) this.clear();
    const d = Math.hypot(this.cx - this.tx, this.cy - this.ty), inside = d < this.radius;
    this.lock = damp(this.lock, inside && this.on ? 1 : 0, 10, dt);
    if (this.on) {
      this.held += dt;
      if (inside) {
        this.off = 0; this.clean += dt;
        const knot = this.knots.find(k => k.hp > 0 && this.s / this.def.work >= k.at);
        const rate = dt * this.boost * (1 - this.slag * 0.7);
        if (knot) { if (!knot.told) { knot.told = true; this.say(this.def.knotText || 'Fused section. Hold the beam on it.', 'bad'); this.sfx('warn'); } knot.hp -= rate / 2.5; if (knot.hp <= 0) { this.sfx('crack'); this.good(60); this.emit('knot'); } }
        else this.s += rate;
        if (this.def.slag) { this.slag = Math.min(1, this.slag + dt * this.def.slag); if (this.slag > 0.85) this.hurtBy(dt * 0.12, 'Slag choked the cut. Clear it more often.'); }
        this.hurtBy(-dt * 0.03);
        const l = this.trail[this.trail.length - 1]; if (!l || Math.hypot(l[0] - this.tx, l[1] - this.ty) > 0.04) { this.trail.push([this.tx, this.ty]); if (this.trail.length > 160) this.trail.shift(); }
      } else {
        this.off += dt;
        if (this.off > T.forgeGraceS) { this.hurtBy(dt * T.forgeSlipPerS, this.def.fail || 'The cut wandered too far. Stay on the seam.'); if (!this.slipped) { this.slipped = true; this.slips++; this.sfx('bad'); if (this.slips % 3 === 1) this.bark('forge.break'); } }
      }
      if (inside) this.slipped = false;
    }
    this.setProgress(Math.min(0.999, this.s / this.def.work));
    if (this.s >= this.def.work) { this.stats['Clean cut'] = `${Math.round(this.clean / Math.max(1, this.held) * 100)}%`; this.win(this.clean / Math.max(1, this.held) * 1.1 - this.strain * 0.5); }
  }
  hud() {
    const m = []; if (this.def.slag) m.push(meter(this.def.slagName || 'Slag', this.slag, null, this.slag > 0.7 ? 'bad' : ''));
    return this.base({ meters: m, actions: this.def.slag ? [{ id: 'clear', label: this.controls.b, sub: 'Opens the cut again', key: 'b' }] : [] });
  }
  think() { return this.toward(this.tx, this.ty, true, this.slag > 0.6); }
}

// Spin a molten body flat. Hold to spin faster; keep spin and heat inside moving bands.
export class Spin extends Forge {
  constructor(id, def, o) {
    super(id, def, o);
    this.rate = 0.1; this.temp = 0.6; this.work = 0; this.slips = 0; this.ang = 0; this.inBand = false; this.warnT = 0;
    this.controls = { stick: 'x', a: 'Spin up', b: 'Heat', aim: false, hold2: true };
    this.stats = { 'Time in band': 0 }; this.good_ = 0;
  }
  get want() { const u = this.work / this.def.work; return 0.3 + 0.45 * u + Math.sin(this.t * 0.5) * 0.06; }
  get wantT() { const u = this.work / this.def.work; return 0.7 - 0.3 * u; }
  get tol() { return 0.11 * Math.sqrt(this.assist); }
  tick(dt, inp) {
    const up = inp.a || inp.down || inp.x > 0.3, heat = inp.b || inp.y > 0.3;
    this.up = up; this.on = heat;
    this.rate = clamp(this.rate + (up ? 0.16 : inp.x < -0.3 ? -0.25 : -0.07) * dt, 0, 1);
    this.temp = clamp(this.temp + (heat ? 0.14 : -0.06) * dt, 0, 1);
    this.ang += dt * (1 + this.rate * 9);
    const dr = this.rate - this.want, dT = this.temp - this.wantT;
    this.inBand = Math.abs(dr) < this.tol && Math.abs(dT) < this.tol * 1.3;
    this.warnT -= dt;
    if (this.inBand) { this.work += dt * this.boost; this.good_ += dt; this.hurtBy(-dt * 0.04); }
    else if (dr > this.tol * 1.4 || (dr > this.tol && dT < -this.tol)) {
      this.hurtBy(dt * 0.16, this.def.fail || 'It tore apart. Spin up gradually and keep it hot enough.');
      if (this.warnT <= 0) { this.warnT = 5; this.slips++; this.sfx('warn'); this.say(dT < -this.tol ? 'Too cold to stretch. Add heat.' : 'Spinning too fast. Ease off.', 'bad'); }
    } else if (dT > this.tol * 2) { this.hurtBy(dt * 0.08, 'It boiled away.'); if (this.warnT <= 0) { this.warnT = 6; this.bark('forge.hot'); } }
    else if (dT < -this.tol * 2 && this.warnT <= 0) { this.warnT = 8; this.bark('forge.cold'); }
    this.setProgress(Math.min(0.999, this.work / this.def.work));
    if (this.work >= this.def.work) { this.stats['Time in band'] = `${Math.round(this.good_ / this.t * 100)}%`; this.win(this.good_ / this.t * 1.3 - this.strain * 0.4); }
  }
  hud() {
    const a = meter('Spin', this.rate, Math.abs(this.rate - this.want) < this.tol ? 'Steady' : this.rate < this.want ? 'Faster' : 'Slower', Math.abs(this.rate - this.want) < this.tol ? 'good' : 'bad'); a.band = [this.want - this.tol, this.want + this.tol];
    const ok = Math.abs(this.temp - this.wantT) < this.tol * 1.3, b = meter('Heat', this.temp, ok ? 'Steady' : this.temp < this.wantT ? 'Hotter' : 'Cooler', ok ? 'good' : 'bad'); b.band = [this.wantT - this.tol * 1.3, this.wantT + this.tol * 1.3];
    return this.base({ meters: [a, b] });
  }
  think() { return { ...IDLE, a: this.rate < this.want, b: this.temp < this.wantT }; }
}

// Hold a drifting mass on its mark against gusts while hauling it in.
export class Pull extends Forge {
  constructor(id, def, o) {
    super(id, def, o);
    this.px = 0.3; this.py = -0.2; this.vx = 0; this.vy = 0; this.gx = 0; this.gy = 0; this.gustT = 2; this.work = 0; this.flex = 0; this.slips = 0; this.warn = 0;
    this.controls = { stick: true, a: def.a || 'Haul', b: null, aim: false, drag: true };
    this.stats = { Gusts: 0 };
  }
  get tol() { return 0.3 * Math.sqrt(this.assist); }
  tick(dt, inp) {
    this.gustT -= dt;
    if (this.gustT < T.forgeGustWarnS && !this.next) { const a = this.r.range(0, TAU), f = (this.def.gust || 0.9) * this.r.range(0.7, 1.2); this.next = [Math.cos(a) * f, Math.sin(a) * f]; this.sfx('warn', 0.6); }
    if (this.gustT <= 0) { [this.gx, this.gy] = this.next; this.next = null; this.gustT = this.r.range(2.5, 4.5); this.count('Gusts'); this.emit('gust'); }
    this.gx = damp(this.gx, 0, 0.5, dt); this.gy = damp(this.gy, 0, 0.5, dt);
    let ix = inp.x, iy = inp.y;
    this.ix = ix; this.iy = iy;
    const haul = !!(inp.a || inp.b); this.on = haul;
    const g = 1 + (haul ? 0.3 : 0);
    this.vx += (ix * 2.2 + this.gx * g * this.hurt) * dt; this.vy += (iy * 2.2 + this.gy * g * this.hurt) * dt;
    this.vx = damp(this.vx, 0, 1.6, dt); this.vy = damp(this.vy, 0, 1.6, dt);
    this.px += this.vx * dt; this.py += this.vy * dt;
    const d = Math.hypot(this.px, this.py); if (d > 1) { this.px /= d; this.py /= d; this.vx *= -0.3; this.vy *= -0.3; }
    this.cx = this.px; this.cy = this.py;
    const ok = d < this.tol;
    if (haul) {
      this.flex = Math.min(1, this.flex + dt * (ok ? 0.07 : 0.3));
      if (ok) this.work += dt * this.boost;
      else { this.hurtBy(dt * 0.1, this.def.fail || 'It broke loose. Centre it before you haul.'); }
    } else this.flex = Math.max(0, this.flex - dt * 0.3);
    if (this.flex >= 1) { this.hurtBy(0.25, this.def.fail || 'Overloaded.'); this.flex = 0.5; this.slips++; this.sfx('crack'); this.say('Overloaded. Let go for a moment.', 'bad'); this.emit('snap'); }
    if (d > 0.8) this.hurtBy(dt * 0.08, this.def.fail || 'It drifted away.');
    this.setProgress(Math.min(0.999, this.work / this.def.work));
    if (this.work >= this.def.work) this.finish();
  }
  hud() { return this.base({ meters: [meter(this.def.flex || 'Load', this.flex, null, this.flex > 0.75 ? 'bad' : '')], info: { title: Math.hypot(this.px, this.py) < this.tol ? 'On the mark' : 'Off the mark', text: this.next ? 'Disturbance coming. Brace against the arrow.' : 'Counter the drift, then haul.' } }); }
  think() { const ok = Math.hypot(this.px, this.py) < this.tol * 0.8; if (this.flex > 0.85) this.rest = true; if (this.flex < 0.3) this.rest = false; return { ...IDLE, x: clamp(-this.px * 4 - this.vx * 1.5, -1, 1), y: clamp(-this.py * 4 - this.vy * 1.5, -1, 1), a: ok && !this.rest }; }
}

// Line up a cue ball so the struck body leaves along the wanted line.
export class Billiards extends Forge {
  constructor(id, def, o) {
    super(id, def, o);
    this.controls = { stick: 'x', a: 'Launch', b: null, aim: false, drag: 'x' };
    this.shots = def.shots; this.k = 0; this.aimA = 0; this.errs = []; this.phase = 'aim'; this.ft = 0; this.setup();
    this.stats = {};
  }
  setup() {
    const s = this.shots[this.k]; this.goalA = s[0]; this.from = s[1]; this.R = 0.22; this.r2 = 0.07;
    this.src = [Math.cos(this.from) * 1.1, Math.sin(this.from) * 1.1];
    this.mid = Math.atan2(-this.src[1], -this.src[0]); this.aimA = this.mid + 0.12; this.phase = 'aim'; this.ft = 0; this.ball = [...this.src]; this.obj = [0, 0];
  }
  get tol() { return T.billiardsTolRad * this.assist; }
  // Where the object goes for a given launch angle.
  solve(a) {
    const dx = Math.cos(a), dy = Math.sin(a), [sx, sy] = this.src, b = sx * dx + sy * dy, c = sx * sx + sy * sy - (this.R + this.r2) ** 2, h = b * b - c;
    if (h < 0) return null; const t = -b - Math.sqrt(h), hx = sx + dx * t, hy = sy + dy * t;
    return { hx, hy, out: Math.atan2(-hy, -hx) };
  }
  command(id, arg) { if (id === 'nudge') { if (this.phase === 'aim') { this.aimA = clamp(this.aimA + arg * 0.004, this.mid - 0.26, this.mid + 0.26); this.sfx('ratchet', 0.5); } return; } if (id === 'fire') return this.fire(); return false; }
  fire() {
    if (this.phase !== 'aim') return false;
    const s = this.solve(this.aimA); if (!s) return this.deny('That shot misses entirely.');
    this.hit = s; this.phase = 'fly'; this.ft = 0; this.sfx('launch'); this.emit('launch');
  }
  tick(dt, inp) {
    if (this.phase === 'aim') {
      this.aimA = clamp(this.aimA - inp.x * Math.abs(inp.x) * (inp.touch ? 1.5 : 1) * T.billiardsTurnRadS * dt, this.mid - 0.26, this.mid + 0.26);
      if (inp.aP) this.fire();
      return;
    }
    this.ft += dt;
    if (this.phase === 'fly') {
      const u = Math.min(1, this.ft / 1.4); this.ball = [this.src[0] + (this.hit.hx - this.src[0]) * u, this.src[1] + (this.hit.hy - this.src[1]) * u];
      if (u >= 1) { this.phase = 'roll'; this.ft = 0; this.err = Math.abs(wrap(this.hit.out - this.goalA)); this.emit('impact'); this.sfx('boom'); }
    } else {
      const u = this.ft * 0.35; this.obj = [Math.cos(this.hit.out) * u, Math.sin(this.hit.out) * u];
      if (this.ft > 2.2) {
        const tol = this.tol;
        if (this.err > tol) { this.slips = (this.slips || 0) + 1; this.hurtBy(0.4, 'Too many misses. The struck body leaves along the line through both centres.'); if (!this.over) { this.say(`Off by ${Math.round(this.err * 57.3)}°. Line it up again.`, 'bad'); this.setup(); } return; }
        this.errs.push(this.err); this.good(100); this.say(`On course. ${Math.round(100 - this.err * 100)}% of target.`, 'good'); this.sfx('chime');
        this.k++; this.setProgress(Math.min(0.999, this.k / this.shots.length));
        if (this.k >= this.shots.length) { const e = this.errs.reduce((a, b) => a + b, 0) / this.errs.length; this.stats.Accuracy = `${(100 - e * 100).toFixed(1)}%`; this.win(1.1 - e * 8 - (this.slips || 0) * 0.2); } else this.setup();
      }
    }
  }
  hud() {
    const s = this.solve(this.aimA), e = s ? Math.abs(wrap(s.out - this.goalA)) : 1;
    return this.base({ info: { title: `Shot ${Math.min(this.k + 1, this.shots.length)} of ${this.shots.length}`, text: s ? `Predicted error ${(e * 57.3).toFixed(1)}°. Must be under ${(this.tol * 57.3).toFixed(0)}°.` : 'The cue ball will miss.' },
      actions: [{ id: 'nudge', arg: 5, label: '◀◀', group: 'n' }, { id: 'nudge', arg: -5, label: '▶▶', group: 'n' }, { id: 'nudge', arg: 1, label: '◀ Fine', group: 'n' }, { id: 'nudge', arg: -1, label: 'Fine ▶', group: 'n' }, { id: 'fire', label: 'Launch', tone: 'main', off: this.phase !== 'aim', key: 'a' }] });
  }
  think(dt) {
    if (this.phase !== 'aim') return;
    if (this.sol === undefined || this.solK !== this.k) { let b = 9; for (let a = -0.26; a <= 0.26; a += 0.001) { const s = this.solve(this.mid + a); if (s) { const e = Math.abs(wrap(s.out - this.goalA)); if (e < b) { b = e; this.sol = this.mid + a; } } } this.solK = this.k; }
    const d = this.sol - this.aimA; if (Math.abs(d) < 0.003) { if (this.ready(dt, 1)) this.fire(); return; }
    return { ...IDLE, x: -Math.sign(d) * Math.sqrt(Math.min(1, Math.abs(d) * 40)) };
  }
}

// Bring mirror segments into phase, then put the combined beam on targets.
export class Align extends Forge {
  constructor(id, def, o) {
    super(id, def, o);
    this.segs = Array.from({ length: def.segs || 6 }, (_, i) => ({ i, ph: this.r(), sp: this.r.range(0.5, 0.9) * (0.8 + i * 0.08), done: false, q: 0 }));
    this.k = 0; this.charge = 0; this.targets = []; this.kills = 0; this.cool = 0; this.slips = 0; this.stats = { 'Perfect locks': 0 };
    this.controls = { stick: false, a: 'Lock', b: null, aim: false };
  }
  get seg() { return this.segs[this.k]; }
  get firing() { return this.k >= this.segs.length; }
  err(s = this.seg) { return Math.abs(((s.ph + 0.5) % 1) - 0.5); }
  command(id) { if (id === 'lock') return this.lockSeg(); return false; }
  lockSeg() {
    const s = this.seg; if (!s) return false; const e = this.err(s), tol = 0.12 * this.assist;
    if (e > tol) { this.slips++; this.sfx('bad'); this.hurtBy(0.15, 'The array never came into phase.'); this.emit('miss'); return; }
    s.done = true; s.q = 1 - e / tol; if (e < 0.045) { this.count('Perfect locks'); this.good(60); }
    this.sfx('lock', 1, this.k); this.emit('lock', { i: this.k }); this.k++;
    this.setProgress(this.k / this.segs.length * 0.4);
    if (this.firing) { this.charge = 1; this.controls = { stick: true, a: 'Fire', b: null, aim: true }; this.emit('controls'); this.say('Array in phase. Put the beam on each target.', 'good'); this.spawn(); }
  }
  spawn() { const n = Math.min(3, this.def.targets - this.kills); this.targets = Array.from({ length: this.kills < 2 ? 1 : n }, () => ({ x: this.r.range(-0.7, 0.7), y: this.r.range(-0.6, 0.6), vx: this.r.range(-0.15, 0.15) * (this.kills > 1 ? 1.5 : 0.5), vy: this.r.range(-0.1, 0.1), hp: 1 })); }
  tick(dt, inp) {
    if (!this.firing) { for (const s of this.segs) if (!s.done) s.ph = (s.ph + s.sp * dt / Math.sqrt(this.assist)) % 1; if (inp.aP || inp.press) this.lockSeg(); return; }
    this.steer(dt, inp, 1.1);
    this.charge = clamp(this.charge + (this.on ? -0.35 : 0.3) * dt, 0, 1); if (this.charge <= 0) this.dry = true; if (this.charge > 0.3) this.dry = false;
    if (this.dry) this.on = false;
    for (const t of this.targets) {
      t.x += t.vx * dt; t.y += t.vy * dt; if (Math.abs(t.x) > 0.8) t.vx *= -1; if (Math.abs(t.y) > 0.7) t.vy *= -1;
      if (this.on && Math.hypot(t.x - this.cx, t.y - this.cy) < 0.16 * Math.sqrt(this.assist)) { t.hp -= dt * 1.6 * this.boost; if (t.hp <= 0) { this.kills++; this.emit('vapor', { x: t.x, y: t.y }); this.sfx('boom'); this.good(50); this.count('Targets vaporized'); } }
    }
    this.targets = this.targets.filter(t => t.hp > 0);
    this.setProgress(Math.min(0.999, 0.4 + 0.6 * this.kills / this.def.targets));
    if (this.kills >= this.def.targets) return this.finish();
    if (!this.targets.length) this.spawn();
  }
  hud() {
    if (!this.firing) return this.base({ info: { title: `Segment ${this.k + 1} of ${this.segs.length}`, text: 'Lock each segment as its light crosses the mark.' }, actions: [{ id: 'lock', label: 'Lock segment', tone: 'main', key: 'a' }] });
    return this.base({ meters: [meter('Charge', this.charge, this.dry ? 'Recharging' : null, this.dry ? 'bad' : 'cool')] });
  }
  think() {
    if (!this.firing) return { ...IDLE, aP: this.err() < 0.03 && this.t > 1 };
    const t = this.targets[0]; return t ? this.toward(t.x, t.y, !this.dry) : IDLE;
  }
}

// Split firewood on the beat.
export class Chop extends Forge {
  constructor(id, def, o) {
    super(id, def, o);
    this.controls = { stick: false, a: 'Chop', b: null, aim: false };
    this.n = 0; this.ph = 0; this.combo = 0; this.perfect = 0; this.cool = 0; this.swing = 0; this.slips = 0; this.period = 1.5; this.buf = 0;
    this.stats = { 'Clean splits': 0, 'Best streak': 0 };
  }
  // Seconds from the sweet spot; the marker sweeps back and forth.
  get pos() { return 0.5 - 0.5 * Math.cos(this.ph * Math.PI); }
  get err() { const f = this.ph % 1; return Math.abs(f - 0.5) * this.period / 2; }
  command(id) { if (id === 'chop') return this.chop(); return false; }
  chop() {
    if (this.cool > 0) { if (this.cool < T.inputBufferS) this.buf = 1; return; }
    const e = this.err, w = T.chopWindowS * this.assist; this.cool = T.chopCooldownS; this.swing = 1;
    if (e <= w) {
      const p = e <= T.chopPerfectS * this.assist; this.n += 1; this.combo++; if (p) { this.perfect++; this.count('Clean splits'); }
      this.stats['Best streak'] = Math.max(this.stats['Best streak'], this.combo);
      this.sfx('chop', 1, this.combo); this.emit('chop', { perfect: p }); this.good(p ? 40 : 15);
      this.period = Math.max(1.0, 1.5 - this.n * 0.03);
    } else { this.combo = 0; this.slips++; this.sfx('thud'); this.emit('chop', { miss: true }); this.hurtBy(0.12, 'Your arms gave out. Swing as the marker crosses the notch.'); }
    this.setProgress(Math.min(0.999, this.n / this.def.n));
    if (this.n >= this.def.n) this.win(0.4 + this.perfect / this.def.n - this.slips * 0.08);
  }
  tick(dt, inp) {
    this.ph += dt * 2 / this.period; this.cool -= dt; this.swing = approach(this.swing, 0, dt * 4);
    if (inp.aP || inp.press || (this.buf && this.cool <= 0)) { this.buf = 0; this.chop(); }
  }
  hud() { return this.base({ stats: [['Splits', `${this.n}/${this.def.n}`], ['Streak', this.combo]], actions: [{ id: 'chop', label: 'Chop', tone: 'main', key: 'a' }] }); }
  think() { return { ...IDLE, aP: this.err < 0.03 && this.cool <= 0 && this.t > 0.8 }; }
}
