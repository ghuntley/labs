// The set pieces. Each engine is pure simulation: update(dt, input) and a bot() that can play it.
// input: { x, y (right, forward in -1..1), act (pressed), hold, pick (answer index or -1), wx, wz (world move) }
import { T, FEEL } from './tuning.js';
import { clamp, sat, damp, approach, rng, hashStr, wrap, dampAngle, lerp } from './util.js';
import { layout, mark } from './layouts.js';
import { moveBody, clearLine, findPath, inside } from './nav.js';

class Engine {
  constructor(st, o = {}) {
    this.st = st; this.cfg = st.cfg || {}; this.kind = st.engine; this.t = 0; this.score = 0; this.misses = 0; this.done = false;
    this.ev = []; this.r = rng(hashStr(st.id) + (o.seed || 0)); this.assist = o.assist ? 1 : 0; this.cueI = 0;
    this.cues = [...(st.cues || [])].sort((a, b) => a.at - b.at);
  }
  emit(type, d = {}) { this.ev.push({ type, ...d }); }
  add(n) { this.score = Math.max(0, this.score + n); }
  get progress() { return 0; }
  tickCues() { while (this.cueI < this.cues.length && this.progress >= this.cues[this.cueI].at) this.emit('cue', { line: this.cues[this.cueI++] }); }
  finish() {
    if (this.done) return; this.done = true;
    while (this.cueI < this.cues.length) this.emit('cue', { line: this.cues[this.cueI++] });
    if (!this.misses) this.add(T.ptsClean);
    this.emit('done');
  }
  step(dt, inp) { if (this.done) return; this.t += dt; this.update(dt, inp); this.tickCues(); }
}

const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ------------------------------------------------------------------ deduce and sort
class Ask extends Engine {
  constructor(st, o) { super(st, o); this.i = -1; this.next(); }
  get progress() { return this.st.asks.length ? this.i / this.st.asks.length : 1; }
  next() {
    this.i++; if (this.i >= this.st.asks.length) { this.finish(); return; }
    const q = this.q = this.st.asks[this.i];
    const labels = this.kind === 'sort' ? [this.cfg.a, this.cfg.b] : shuffle([...q.a], this.r);
    this.opts = labels.map(label => ({ label, right: label === q.a[0], out: false }));
    this.lock = T.choiceGuardSec; this.wait = 0; this.qt = 0; this.wrong = 0; this.solved = false;
    this.limit = this.kind === 'sort' ? (this.cfg.fast ? T.sortFastSec : T.sortSec) * (this.assist ? 1.6 : 1) : 0;
    this.emit('ask', { line: q });
  }
  get hint() { return FEEL.hints && (this.wrong >= T.hintAfter || this.qt > T.nudgeSec * 0.6 || (this.assist && this.qt > 4)); }
  get left() { return this.limit ? sat(1 - this.qt / this.limit) : 1; }
  update(dt, inp) {
    if (this.solved) { this.wait -= dt; if (this.wait <= 0) this.next(); return; }
    this.lock -= dt;
    // the clock starts once the line has been heard
    if (!inp.speaking || this.qt > 0) this.qt += dt;
    if (this.limit && this.qt >= this.limit) { this.misses++; this.solved = true; this.wait = T.rightPauseSec * 1.6; this.emit('late', { i: this.opts.findIndex(o => o.right) }); return; }
    const i = inp.pick ?? -1, o = this.opts[i];
    if (!o || o.out || this.lock > 0) return;
    if (o.right) {
      this.solved = true; this.wait = T.rightPauseSec;
      const pts = Math.max(T.ptsWrong, T.ptsRight - this.wrong * T.ptsWrong) + (!this.wrong && this.qt < T.quickSec ? T.ptsQuick : 0);
      this.add(pts); this.emit('right', { i, pts });
    } else {
      this.wrong++; this.misses++; this.lock = T.wrongLockSec; this.emit('wrong', { i });
      if (this.kind === 'sort') { this.solved = true; this.wait = T.rightPauseSec * 1.6; this.add(0); }
      else o.out = true;
    }
  }
  bot() { return { pick: this.t > 0 && this.qt > 0.8 ? this.opts.findIndex(o => o.right) : -1 }; }
}

// ------------------------------------------------------------------ memory mapping
class MapGame extends Engine {
  constructor(st, o) {
    super(st, o);
    this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.stun = 0; this.got = 0; this.R = T.mapRadius; this.sparks = []; this.lit = 0; this.wake = 0; this.linger = 0; this.told = -1;
    // Fragments wake one by one in the order the memory is told, each across the field from the last.
    const bits = st.bits, turn = this.r() < 0.5 ? 1 : -1; let ang = this.r() * 6.283, seq = 0;
    this.bits = bits.map((b, i) => {
      if (!b.fake) ang += turn * this.r.range(1.9, 2.6);
      const a = b.fake ? this.r() * 6.283 : ang, d = this.R * (b.fake ? 0.45 : this.r.range(0.72, 0.92));
      return { ...b, i, seq: b.fake ? -1 : seq++, a, d, hx: Math.cos(a) * d, hz: Math.sin(a) * d, x: Math.cos(a) * d, z: Math.sin(a) * d, ph: this.r() * 6, taken: false, need: b.fake ? 0 : T.mapSparks };
    });
    // each fragment opens once the sparks leading to it are gathered
    let from = [0, 0];
    for (const b of this.bits) if (!b.fake) {
      const f = from, bend = (this.r() < 0.5 ? -1 : 1) * this.r.range(6, 10), dx = b.hx - f[0], dz = b.hz - f[1], l = Math.hypot(dx, dz) || 1;
      for (let k = 0; k < T.mapSparks; k++) {
        const u = (k + 1) / (T.mapSparks + 1), w = Math.sin(u * Math.PI * (l > 16 ? 2 : 1)) * bend; let x = f[0] + dx * u - dz / l * w, z = f[1] + dz * u + dx / l * w; const m = Math.hypot(x, z);
        if (m > this.R) { x *= this.R / m; z *= this.R / m; }
        this.sparks.push({ b, x, z, taken: false });
      }
      from = [b.hx, b.hz];
    }
    this.total = bits.filter(b => !b.fake).length; this.chain = [[0, 0]]; this.pen = 0;
    this.goal = this.cfg.goal || 120;
  }
  get progress() { const all = this.total + this.sparks.length; return all ? (this.got + this.lit) / all : 1; }
  get count() { return this.done ? this.goal : Math.round(Math.max(this.progress ? Math.min(T.mapFloor, this.goal * this.progress * 2) : 0, this.goal * this.progress - this.pen)); }
  live(b) { return !b.taken && (b.fake || b.seq === this.wake); }
  update(dt, inp) {
    this.stun -= dt;
    // the next fragment waits a moment while the last one is still being told
    if (this.wake < this.got) { this.linger += dt; if (!inp.speaking || this.linger > T.mapLingerSec) { this.wake = this.got; this.linger = 0; } }
    if (this.told < this.wake && this.wake < this.total) { this.told = this.wake; const b = this.bits.find(q => q.seq === this.wake); if (b.line) this.emit('cue', { line: b.line }); }
    const k = this.stun > 0 ? 0.3 : 1, sp = T.mapSpeed * k;
    this.vx = damp(this.vx, (inp.x || 0) * sp, T.mapAccel, dt); this.vz = damp(this.vz, -(inp.y || 0) * sp, T.mapAccel, dt);
    this.x += this.vx * dt; this.z += this.vz * dt;
    const d = Math.hypot(this.x, this.z); if (d > this.R + 2) { this.x *= (this.R + 2) / d; this.z *= (this.R + 2) / d; }
    const drift = T.mapDrift * (this.cfg.hard ? 2.2 : 1.4), reach = T.mapPick * (this.assist ? 1.4 : 1);
    for (const s of this.sparks) {
      if (s.taken || !this.live(s.b)) continue;
      const sd = Math.hypot(s.x - this.x, s.z - this.z);
      if (FEEL.magnet && sd < T.mapMagnet) { s.x += (this.x - s.x) * dt * 5; s.z += (this.z - s.z) * dt * 5; }
      if (sd < reach) { s.taken = true; s.b.need--; this.lit++; this.add(T.ptsPick); this.emit('spark', { s, n: this.lit }); }
    }
    for (const b of this.bits) {
      if (b.taken) continue;
      if (b.fake) { // intrusions circle slowly through the field
        const a = b.a + this.t * (this.cfg.hard ? 0.16 : 0.1) * (b.i % 2 ? 1 : -1) * (this.assist ? 0.6 : 1), r = b.d + Math.sin(this.t * 0.6 + b.ph) * 2;
        b.x = Math.cos(a) * r; b.z = Math.sin(a) * r;
        // never parked on top of a spark the player needs
        let px = 0, pz = 0;
        for (const s of this.sparks) if (!s.taken && this.live(s.b)) { const ox = b.x - s.x, oz = b.z - s.z, d = Math.hypot(ox, oz) || 1; if (d < 3) { px += ox / d * (3 - d); pz += oz / d * (3 - d); } }
        b.ox = damp(b.ox || 0, px, 3, dt); b.oz = damp(b.oz || 0, pz, 3, dt); b.x += b.ox; b.z += b.oz;
      } else { b.x = b.hx + Math.sin(this.t * 0.5 + b.ph) * drift; b.z = b.hz + Math.cos(this.t * 0.4 + b.ph * 2) * drift; }
      if (!this.live(b) || b.need > 0) continue;
      const bd = Math.hypot(b.x - this.x, b.z - this.z);
      if (!b.fake && FEEL.magnet && bd < T.mapMagnet) { b.hx += (this.x - b.x) * dt * 2; b.hz += (this.z - b.z) * dt * 2; }
      if (bd > (b.fake ? T.mapPick * 0.65 : reach) || (b.fake && this.t < 2)) continue;
      b.taken = true;
      if (b.fake) { this.misses++; this.pen += T.mapPenalty; this.stun = T.mapStunSec; this.emit('fake', { b }); }
      else { this.got++; this.chain.push([b.x, b.z]); this.add(T.ptsBit); this.emit('bit', { b, n: this.got }); }
    }
    if (this.got >= this.total) this.finish();
  }
  bot() {
    let best = null, bd = 1e9;
    const cand = [...this.sparks.filter(s => !s.taken && this.live(s.b)), ...this.bits.filter(b => !b.fake && this.live(b) && !b.need)];
    for (const b of cand) { const d = Math.hypot(b.x - this.x, b.z - this.z); if (d < bd) { bd = d; best = b; } }
    if (!best) return {};
    let dx = (best.x - this.x) / (bd || 1), dz = (best.z - this.z) / (bd || 1);
    for (const b of this.bits) if (b.fake && !b.taken) {
      const ox = this.x - b.x, oz = this.z - b.z, d = Math.hypot(ox, oz) || 1;
      if (d < 3.5) { dx += ox / d - oz / d; dz += oz / d + ox / d; }
    }
    const l = Math.hypot(dx, dz) || 1; return { x: dx / l, y: -dz / l };
  }
}

// ------------------------------------------------------------------ runs
// speed m/s, half width of the lane, steer m/s, body half width, obstacle spacing in seconds
export const MODES = {
  car: { v: 30, w: 5.2, steer: 10, body: 0.9, gap: 1.25, obs: 1.0, len: 2.2 },
  foot: { v: 8.5, w: 3, steer: 6.5, body: 0.3, gap: 1.5, obs: 0.6, len: 0.5 },
  heli: { v: 26, w: 14, steer: 18, body: 1.5, gap: 1.3, obs: 4, len: 4 },
  kayak: { v: 8, w: 6, steer: 6, body: 0.4, gap: 1.7, obs: 1.1, len: 1.2 },
  line: { v: 40, w: 8, steer: 14, body: 0.6, gap: 0.9, obs: 0, len: 1 },
};
class Run extends Engine {
  constructor(st, o) {
    super(st, o);
    const M = this.M = MODES[this.cfg.mode] || MODES.foot;
    this.len = this.cfg.len || 600; this.s = 0; this.x = 0; this.vx = 0; this.v = M.v * 0.5; this.hit = 0; this.mercy = 0; this.boost = 0; this.cool = 0; this.picks = 0; this.combo = 0;
    this.bend = [this.r.range(0, 6), this.r.range(0, 6)]; this.amp = { city: 0, tunnel: 0, suburb: 4, park: 10, sea: 20, line: 30 }[this.cfg.course] ?? (this.cfg.mode === 'car' ? 22 : 8);
    this.items = []; let lane = 0, s = M.v * 2.5;
    while (s < this.len - M.v * 1.5) {
      const gap = M.gap * M.v * this.r.range(0.85, 1.25) * (this.assist ? 1.4 : 1);
      lane = clamp(lane + this.r.range(-0.9, 0.9) * M.w, -M.w * 0.8, M.w * 0.8);
      if (M.obs) {
        const clear = M.body * 2 + M.obs + M.w * 0.25, n = this.cfg.mode === 'car' && this.r() < 0.45 ? 2 : 1;
        for (let k = 0, tries = 0; k < n && tries < 12; tries++) {
          const x = this.r.range(-M.w, M.w);
          if (Math.abs(x - lane) < clear || this.items.some(i => i.k === 'o' && i.s === s && Math.abs(i.x - x) < M.obs * 2.4)) continue;
          this.items.push({ k: 'o', s, x, v: this.r.int(0, 99) }); k++;
        }
      }
      const cnt = M.obs ? 2 : 1;
      for (let k = 0; k < cnt; k++) this.items.push({ k: 'p', s: s + (k - (cnt - 1) / 2) * M.v * 0.18, x: lane, v: this.r.int(0, 99) });
      s += gap;
    }
    this.items.sort((a, b) => a.s - b.s); this.total = this.items.filter(i => i.k === 'p').length; this.idx = 0;
  }
  get progress() { return sat(this.s / this.len); }
  // lateral offset of the road's centre line
  cx(s) { return this.amp * (Math.sin(s / (this.M.v * 4) + this.bend[0]) * 0.7 + Math.sin(s / (this.M.v * 1.7) + this.bend[1]) * 0.3) * sat(s / (this.M.v * 3)); }
  update(dt, inp) {
    const M = this.M;
    this.hit -= dt; this.mercy -= dt; this.boost -= dt; this.cool -= dt;
    if (inp.act && this.cool <= 0) { this.boost = T.boostSec; this.cool = T.boostCoolSec + T.boostSec; this.emit('boost'); }
    const target = M.v * (this.hit > 0 ? T.hitSlow : this.boost > 0 ? T.boostMul : 1) * (this.assist ? 0.85 : 1);
    this.v = damp(this.v, target, this.hit > 0 ? 8 : 1.8, dt);
    this.vx = damp(this.vx, (inp.x || 0) * M.steer, T.runSteer, dt);
    this.x = clamp(this.x + this.vx * dt, -M.w, M.w);
    const s0 = this.s; this.s = Math.min(this.len, this.s + this.v * dt);
    while (this.idx < this.items.length && this.items[this.idx].s < s0 - M.len - 1) this.idx++;
    for (let i = this.idx; i < this.items.length && this.items[i].s < this.s + M.len + 1; i++) {
      const it = this.items[i]; if (it.hit) continue;
      const dx = Math.abs(it.x - this.x), reach = M.obs + M.body;
      if (it.k === 'p') {
        if (it.s <= this.s + M.body + 0.5 && it.s >= s0 - 1 && dx < M.body + (M.obs ? 1.1 : 2.2) * (this.assist ? 1.5 : 1)) { it.hit = true; this.picks++; this.combo++; this.add(T.ptsPick); this.cool -= 0.15; this.emit('pick', { it, n: this.combo }); }
        else if (it.s < s0 - 1) { it.hit = 2; this.combo = 0; }
      } else if (it.s - M.len <= this.s && it.s + M.len >= s0) {
        if (dx < reach * T.hitShrink) {
          it.hit = true;
          if (this.mercy > 0 && FEEL.mercy) continue;
          this.hit = T.hitSec; this.mercy = T.mercySec; this.boost = 0; this.misses++; this.combo = 0; this.add(-T.ptsHit); this.emit('hit', { it });
        } else if (!it.near && dx < reach + T.nearM * (M.v / 15) && it.s < this.s) { it.near = true; this.add(T.ptsNear); this.emit('near', { it }); }
      }
    }
    if (this.s >= this.len) { this.add(200); this.finish(); }
  }
  bot() {
    const M = this.M, look = M.v * 1.6; let best = this.x, bs = -1e9;
    const ahead = this.items.filter(i => !i.hit && i.s > this.s - M.len && i.s < this.s + look);
    for (let k = -10; k <= 10; k++) {
      const x = k / 10 * M.w; let sc = -Math.abs(x - this.x) * 0.3;
      for (const i of ahead) {
        const d = Math.abs(i.x - x), w = 1.5 - (i.s - this.s) / look;
        if (i.k === 'o') { if (d < M.obs + M.body + 0.5) sc -= 100 * w; }
        else if (d < 1) sc += 3 * w;
      }
      if (sc > bs) { bs = sc; best = x; }
    }
    return { x: clamp((best - this.x) * 1.5 / Math.max(1, M.steer / 6), -1, 1), act: this.cool <= 0 && this.s > 20 };
  }
}

// ------------------------------------------------------------------ holding
class Hold extends Engine {
  constructor(st, o) {
    super(st, o); this.mode = this.cfg.mode || 'steady'; this.time = this.cfg.time || 6;
    // leave room for the lines spoken along the way
    if (this.mode === 'steady') this.time = clamp(this.cues.reduce((s, l) => s + l.t.length / 14, 0) * 0.75, this.time, this.time * T.holdStretch);
    this.f = 0; this.y = 0.3; this.vy = 0; this.zone = 0.5; this.inside = false; this.ph = this.r() * 6; this.beat = 0; this.idle = 0; this.slips = 0; }
  get progress() { return sat(this.f); }
  get width() { return T.holdZone * (this.assist ? 1.4 : 1) + (FEEL.ease ? Math.min(0.15, this.t * T.holdWiden * 0.5) : 0); }
  // 0..1 through the current beat; the sweet spot is at 0.5
  get phase() { return (this.t / T.beatSec) % 1; }
  get window() { return T.beatWindow * (this.assist ? 1.4 : 1) + (FEEL.ease ? Math.min(0.1, this.misses * 0.02) : 0); }
  update(dt, inp) {
    if (this.mode === 'steady') {
      const sp = this.cfg.alarm ? 1.3 : 1;
      this.zone = 0.5 + Math.sin(this.t * 0.7 * sp + this.ph) * 0.2 + Math.sin(this.t * 1.9 * sp) * 0.06;
      this.vy += (inp.hold ? T.holdPush : -T.holdFall) * dt; this.vy *= Math.exp(-T.holdDrag * dt);
      this.y += this.vy * dt; if (this.y < 0 || this.y > 1) { this.y = clamp(this.y, 0, 1); this.vy = 0; }
      const was = this.inside; this.inside = Math.abs(this.y - this.zone) < this.width;
      if (was && !this.inside && this.f > 0.1) { this.slips++; if (this.slips % 3 === 0) this.misses++; this.emit('slip'); }
      this.f = clamp(this.f + (this.inside ? dt / this.time : -dt / this.time * T.holdDrain * (this.f > 0.5 && FEEL.ease ? 0.3 : 1)), 0, 1);
    } else if (this.mode === 'force') {
      if (inp.act) {
        const b = Math.floor(this.t / T.beatSec);
        if (Math.abs(this.phase - 0.5) < this.window && b !== this.lastB) { this.lastB = b; this.f += 1 / Math.max(3, Math.round(this.time)); this.emit('beat'); }
        else if (b !== this.lastB) { this.misses++; this.f = Math.max(0, this.f - 0.05); this.emit('slip'); }
      }
    } else { // embody: keep pressing
      if (inp.act) { this.f += Math.min(4, inp.taps || 1) * T.tapGain * (6 / this.time) * (this.assist ? 1.6 : 1); this.emit('beat'); this.idle = 0; }
      this.idle += dt; if (inp.hold && this.idle > 0.4) this.f += dt / this.time * 0.6; // holding works too, more slowly
      else if (this.idle > 0.6) this.f = Math.max(0, this.f - T.tapDecay * dt);
    }
    if (this.f >= 0.999) { this.f = 1; this.add(250); this.finish(); }
  }
  bot() {
    if (this.mode === 'steady') return { hold: this.y + this.vy * 0.35 < this.zone };
    if (this.mode === 'force') return { act: Math.abs(this.phase - 0.5) < 0.03 };
    return { act: Math.floor(this.t * 6) !== Math.floor((this.t - T.stepSec) * 6) };
  }
}

// ------------------------------------------------------------------ stealth
class Sneak extends Engine {
  constructor(st, o) {
    super(st, o);
    this.L = layout(this.cfg.route === 'rig' ? 'stealth' : 'floor');
    const [x, z, yaw] = mark(this.L, 'start'), g = mark(this.L, 'goal');
    this.p = { x, z, yaw, speed: 0 }; this.goal = { x: g[0], z: g[1] }; this.d0 = Math.hypot(g[0] - x, g[1] - z);
    this.ghosts = []; this.fails = 0; this.best = 0; this.reset();
    this.path = findPath(this.L, x, z, g[0], g[1]);
  }
  reset() {
    const [x, z, yaw] = mark(this.L, 'start'); Object.assign(this.p, { x, z, yaw, speed: 0 });
    this.alert = 0; this.caught = 0; this.clock = this.cfg.limit || 0; this.waited = 0; this.wp = 0;
    const n = Math.max(1, (this.cfg.guards || 2) - Math.floor(this.fails / 3));
    this.guards = this.L.routes.slice(0, n).map((r, i) => ({ id: 'g' + i, look: 'sec', r, k: 1, x: lerp(r[0][0], r[1][0], 0.3 + i * 0.15), z: lerp(r[0][1], r[1][1], 0.3 + i * 0.15), yaw: Math.atan2(r[1][0] - r[0][0], r[1][1] - r[0][1]), speed: 0, pause: 0, sees: false, watch: true }));
  }
  get ease() { return Math.min(T.easeMax, (FEEL.ease ? this.fails * T.easePerFail : 0) + this.assist * 0.3); }
  get sight() { return T.sightM * (1 - this.ease); }
  get progress() { return this.best; }
  sees(g, x, z, pad = 0) {
    const dx = x - g.x, dz = z - g.z, d = Math.hypot(dx, dz);
    if (d > this.sight + pad) return false;
    if (d > 1.2 + pad && Math.abs(wrap(Math.atan2(dx, dz) - g.yaw)) > (T.sightDeg / 2 + pad * 8) / 57.3) return false;
    return clearLine(this.L, g.x, g.z, x, z, 0.05);
  }
  update(dt, inp) {
    const p = this.p;
    if (this.caught > 0) { this.caught -= dt; if (this.caught <= 0) { this.reset(); this.emit('rewind'); } return; }
    const mx = inp.wx || 0, mz = inp.wz || 0, m = Math.min(1, Math.hypot(mx, mz));
    p.speed = approach(p.speed, m * T.sneakMps, dt * T.sneakMps / (m ? T.accelSec : T.stopSec));
    if (m > 0.05) p.yaw = dampAngle(p.yaw, Math.atan2(mx, mz), T.turnRate, dt);
    if (p.speed > 0) moveBody(this.L, p, Math.sin(p.yaw) * p.speed * dt, Math.cos(p.yaw) * p.speed * dt, T.bodyM);
    let seen = false;
    for (const g of this.guards) {
      const was = g.sees; g.sees = this.sees(g, p.x, p.z);
      if (g.sees) { seen = true; g.speed = 0; g.yaw = dampAngle(g.yaw, Math.atan2(p.x - g.x, p.z - g.z), 5, dt); if (!was) this.emit('noticed'); continue; }
      if (g.pause > 0) { g.pause -= dt; g.speed = 0; continue; }
      const [tx, tz] = g.r[g.k], dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz);
      if (d < 0.2) { g.k = 1 - g.k; g.pause = T.guardPauseSec; continue; }
      g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 4, dt); g.speed = T.guardMps;
      g.x += dx / d * Math.min(d, g.speed * dt); g.z += dz / d * Math.min(d, g.speed * dt);
    }
    this.alert = clamp(this.alert + (seen ? dt / (T.noticeSec * (1 + this.ease * 2)) : -dt / T.forgetSec), 0, 1);
    const d = Math.hypot(this.goal.x - p.x, this.goal.z - p.z);
    this.best = Math.max(this.best, sat(1 - d / this.d0) * 0.99);
    if (this.cfg.limit) this.clock -= dt / (1 + this.ease);
    if (d < 2) { this.best = 1; this.add(Math.max(100, 400 - this.fails * 60)); this.finish(); return; }
    if (this.alert >= 1 || (this.cfg.limit && this.clock <= 0)) {
      this.fails++; this.misses++; this.caught = T.rewindSec; p.speed = 0;
      this.ghosts.push({ id: 'ghost' + this.fails, x: p.x, z: p.z, yaw: p.yaw }); if (this.ghosts.length > 4) this.ghosts.shift();
      this.emit('caught', { late: this.alert < 1 });
    }
  }
  bot() {
    const p = this.p; if (this.caught > 0) return {};
    let w = this.path[this.wp]; while (w && Math.hypot(w[0] - p.x, w[1] - p.z) < 0.4 && this.wp < this.path.length - 1) w = this.path[++this.wp];
    const dx = w[0] - p.x, dz = w[1] - p.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    const danger = k => this.guards.some(g => this.sees(g, p.x + ux * k, p.z + uz * k, 1.2));
    if (this.guards.some(g => g.sees)) return this.waited > 12 || this.alert < 0.3 ? { wx: ux, wz: uz } : { wx: -ux, wz: -uz };
    if ((danger(1.5) || danger(3) || danger(4.5)) && this.waited < 12) { this.waited += T.stepSec; return danger(0) ? { wx: -ux, wz: -uz } : {}; }
    return { wx: ux, wz: uz };
  }
}

export const ENGINES = { deduce: Ask, sort: Ask, map: MapGame, run: Run, hold: Hold, sneak: Sneak };
export const makeEngine = (st, o) => new ENGINES[st.engine](st, o);
