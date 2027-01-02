// Inside core memory: steer a spark, gather free cells, claim blocks and slip past the supervisor.
import { T, FEEL } from './tuning.js';
import { Challenge, IDLE } from './challenge.js';
import { clamp, lerp } from './util.js';

// goal: cells to gather, nodes to claim (in order when `order`), carriers to tag, foes to burn, or an exit to reach.
export const SPARK_LEVELS = {
  siege: { w: 40, h: 26, nodes: 4, cells: 16, sweeps: 1, walls: 'rings', doomed: true, node: 'Fence probed' },
  ride: { w: 130, h: 18, cells: 40, nodes: 3, sweeps: 4, exit: true, walls: 'lanes', node: 'Memory claimed' },
  birth: { w: 40, h: 28, cells: 36, nodes: 2, watchers: 1, late: 12, grow: true, waves: 3, walls: 'none', calm: true, node: 'Room taken' },
  atlanta: { w: 180, h: 20, cells: 36, exit: true, flood: 5.6, walls: 'scatter', sweeps: 4 },
  tracers: { w: 46, h: 28, carriers: 12, watchers: 2, walls: 'none', node: 'Marker hidden' },
  rider: { w: 48, h: 28, nodes: 5, order: true, sweeps: 2, watchers: 1, walls: 'blocks', node: 'Passenger hidden' },
  library: { w: 48, h: 30, cells: 40, nodes: 4, watchers: 2, walls: 'shelves', node: 'Paper found' },
  halt: { w: 46, h: 30, nodes: 6, watchers: 3, mend: true, sweeps: 1, walls: 'scatter', node: 'Line held' },
  crysto: { w: 56, h: 34, cells: 60, nodes: 5, grow: true, waves: 3, sweeps: 1, walls: 'none', node: 'Region joined' },
  rage: { w: 46, h: 30, foes: 24, rage: true, walls: 'none', node: 'Charge lit' },
};

export class Spark extends Challenge {
  constructor(level, o = {}) {
    super('core', level, o);
    const L = this.L = SPARK_LEVELS[level], r = this.r, hw = L.w / 2, hh = L.h / 2;
    this.hw = hw; this.hh = hh;
    const long = L.w > 50;
    this.p = { x: long ? -hw + 3 : 0, z: long ? 0 : hh - 3, vx: 0, vz: 0, fx: long ? 1 : 0, fz: long ? 0 : -1 };
    this.hp = this.maxHp = T.sparkHp + (o.assist ? 3 : 0); this.mercy = 0; this.burst = 0; this.cool = 0; this.buf = 0; this.safe = 0; this.streak = 0; this.streakT = 0; this.hits = 0;
    this.walls = this.makeWalls(L.walls);
    this.nodes = []; this.cells = []; this.carriers = []; this.foes = []; this.sweeps = []; this.watchers = []; this.trail = [];
    const n = L.nodes || 0;
    for (let i = 0; i < n; i++) {
      let x, z;
      if (L.walls === 'rings') { const a = Math.PI * (0.1 + 0.8 * i / Math.max(1, n - 1)); x = Math.cos(a) * 15; z = 5 - Math.sin(a) * 11; }
      else if (long) { x = lerp(-hw + 16, hw - 14, n > 1 ? i / (n - 1) : 0.5); z = (i % 2 ? 1 : -1) * hh * 0.45; }
      else { const a = i / n * Math.PI * 2 + 0.6 + (L.order ? 0 : r() * 0.4); x = Math.cos(a) * hw * 0.68; z = Math.sin(a) * hh * 0.62; }
      [x, z] = this.open(x, z, 2.2);
      this.nodes.push({ i, x, z, k: 0, done: false });
    }
    this.need = L.cells || 0; this.got = 0;
    const total = Math.ceil(this.need * 1.25), groups = Math.ceil(total / 4), waves = L.waves || 1;
    for (let i = 0; i < total; i++) {
      let x, z; const g = Math.floor(i / 4);
      if (long) { x = lerp(-hw + 8, hw - 8, i / total); z = Math.sin(i * 0.4) * hh * 0.65; }
      else { const a = g * 2.4 + 0.5, d = 0.3 + ((g * 0.37) % 0.6), dir = g * 1.3; x = Math.cos(a) * hw * d + Math.cos(dir) * (i % 4 - 1.5) * 1.6; z = Math.sin(a) * hh * d + Math.sin(dir) * (i % 4 - 1.5) * 1.6; }
      [x, z] = this.open(x, z, 0.8); const wave = Math.floor(g / groups * waves);
      this.cells.push({ x, z, on: wave === 0, wave, gold: i % 17 === 9 });
    }
    this.wave = 0; this.waves = waves;
    for (let i = 0; i < (L.carriers || 0); i++) this.carriers.push({ i, x: r.range(-hw, hw), z: lerp(-hh + 3, hh - 3, (i * 0.618) % 1), v: r.range(4, 7) * (i % 2 ? 1 : -1), done: false, wait: i < 3 ? 0 : 1 });
    this.exit = L.exit ? { x: hw - 2.5, z: 0 } : null;
    this.flood = L.flood ? -hw - 8 : null;
    for (let i = 0; i < (L.sweeps || 0); i++) this.sweeps.push({ axis: long ? 'z' : i % 2 ? 'z' : 'x', at: long ? lerp(-hw + 12, hw - 10, (i + 0.5) / L.sweeps) : 0, pos: 0, ph: i * 2.1, sp: 0.55 * this.hard, gap: r.range(-0.4, 0.4), long });
    for (let i = 0; i < (L.watchers || 0); i++) { const [x, z] = this.open(lerp(-hw * 0.6, hw * 0.6, (i + 0.5) / L.watchers), -hh * 0.5 + (i % 2) * 4, 1); this.watchers.push({ x, z, hx: x, hz: z, st: 'roam', t: 0, a: r() * 6, dx: 0, dz: 0, asleep: !!L.late }); }
    this.foeLeft = L.foes || 0; this.burned = 0; this.spawnT = 0.5;
    this.claimed = 0; this.tagged = 0;
    this.place(0);
  }
  makeWalls(kind) {
    const { hw, hh, r } = this, W = [], box = (x, z, w, h) => W.push([x - w / 2, z - h / 2, x + w / 2, z + h / 2]);
    if (kind === 'rings') { box(0, -hh + 1.5, 16, 3); box(-11, 4, 5, 1); box(11, 4, 5, 1); box(0, 2, 6, 1); }
    if (kind === 'lanes') for (let x = -hw + 12, i = 0; x < hw - 10; x += 11, i++) box(x, i % 2 ? -hh + 4 : hh - 4, 1.2, 8);
    if (kind === 'scatter') for (let i = 0; i < (hw * hh) / 40; i++) { const x = r.range(-hw + 8, hw - 6), z = r.range(-hh + 2, hh - 2); if (Math.hypot(x, z - (hh - 3)) < 6 || Math.abs(z) < 1.5 && hw > 30) continue; box(x, z, r.range(1.5, 3.5), r.range(1.5, 3)); }
    if (kind === 'blocks') for (const [x, z] of [[-9, -4], [9, -4], [-9, 5], [9, 5], [0, 0]]) box(x, z, 3.5, 2.5);
    if (kind === 'shelves') for (const x of [-12, 0, 12]) for (const z of [-6, 5]) box(x, z, 6, 1);
    return W;
  }
  solid(x, z, m = 0) { if (Math.abs(x) > this.hw - m || Math.abs(z) > this.hh - m) return true; for (const w of this.walls) if (x > w[0] - m && x < w[2] + m && z > w[1] - m && z < w[3] + m) return true; return false; }
  open(x, z, m) {
    x = clamp(x, -this.hw + m, this.hw - m); z = clamp(z, -this.hh + m, this.hh - m);
    if (!this.solid(x, z, m)) return [x, z];
    for (let d = 0.5; d < 14; d += 0.5) for (let a = 0; a < 6.28; a += 0.5) { const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (!this.solid(X, Z, m)) return [X, Z]; }
    return [x, z];
  }
  get total() { const L = this.L; return (L.nodes || 0) + (L.carriers || 0) + (L.foes || 0); }
  get done() { return this.claimed + this.tagged + this.burned; }
  get ready() { return this.got >= this.need && this.done >= this.total; }
  get progress() { const a = this.need ? Math.min(1, this.got / this.need) : 1, b = this.total ? this.done / this.total : 1; return this.need && this.total ? (a + b) / 2 : this.need ? a : b; }
  active(n) { return !n.done && (!this.L.order || n.i === this.claimed) && (!this.L.waves || this.got >= this.need * (n.i + 1) / (this.nodes.length + 1)); }

  place() {
    for (const s of this.sweeps) {
      const u = Math.sin(this.t * s.sp + s.ph);
      if (s.long) { s.x = s.at; s.z = u * (this.hh - 3); s.len = 5; s.axis = 'x'; }
      else if (s.axis === 'x') { s.x = u * (this.hw - 2); s.z = 0; s.len = this.hh * 2; }
      else { s.z = u * (this.hh - 2); s.x = 0; s.len = this.hw * 2; }
      s.gapAt = s.gap * (s.axis === 'x' ? this.hh : this.hw) + Math.sin(this.t * 0.3 + s.ph) * 3;
      s.live = this.t > T.sweepWarnSec && (this.moved || this.t > 12);
    }
  }
  inSweep(s, x, z, m = 0.4) {
    if (!s.live) return false;
    const across = s.axis === 'x' ? x - s.x : z - s.z, along = s.axis === 'x' ? z - s.z : x - s.x;
    if (Math.abs(across) > m + 0.25 || Math.abs(along) > s.len / 2) return false;
    return s.long || Math.abs(along - s.gapAt) > 2.6;
  }
  hurt(why, fromX, fromZ) {
    if (this.mercy > 0 || this.safe > 0 || this.L.rage) return;
    this.hits++;
    if (FEEL.lastSliver && this.hp === 2 && !this.sliver && !this.L.calm) { this.sliver = true; }
    else this.hp -= 1;
    if (this.L.calm) this.hp = Math.max(1, this.hp);
    this.mercy = FEEL.mercy ? T.mercySec * Math.min(1.5, this.easy) : 0.3; this.streak = 0; this.freeze(T.hitStopMs);
    const dx = this.p.x - fromX, dz = this.p.z - fromZ, d = Math.hypot(dx, dz) || 1; this.p.vx = dx / d * 14; this.p.vz = dz / d * 14;
    this.emit('hurt', { x: this.p.x, z: this.p.z, why });
    if (this.hp <= 0) { if (this.L.doomed) { this.caught = true; this.win(); } else this.lose(why); }
  }
  tick(dt, inp) {
    const p = this.p, L = this.L;
    this.mercy -= dt; this.cool -= dt; this.safe -= dt; this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    let mx = inp.mx || 0, mz = -(inp.my || 0); const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    if (ml > 0.1) { this.moved = true; const l = Math.hypot(mx, mz); p.fx = mx / l; p.fz = mz / l; }
    // burst, with a short buffer
    if (inp.bP || (inp.aP && !this.near())) this.buf = FEEL.buffer ? T.bufferMs / 1000 : 0.001;
    else this.buf -= dt;
    if (this.buf > 0 && this.cool <= 0) {
      this.buf = 0; this.burst = T.burstSec; this.cool = L.rage ? 0.3 : T.burstCoolSec; this.safe = T.burstSafeSec; this.bx = p.fx; this.bz = p.fz;
      this.emit('burst', { x: p.x, z: p.z, dx: this.bx, dz: this.bz });
    }
    const top = T.sparkMps * (L.rage ? 1.25 : 1);
    if (this.burst > 0) { this.burst -= dt; p.vx = this.bx * top * T.burstMul; p.vz = this.bz * top * T.burstMul; }
    else {
      const tx = mx * top, tz = mz * top, turning = tx * p.vx + tz * p.vz < 0;
      const rate = top / (ml > 0.1 ? T.sparkAccelSec : T.sparkStopSec) * (turning ? T.turnBoost : 1) * dt;
      const dx = tx - p.vx, dz = tz - p.vz, d = Math.hypot(dx, dz);
      if (d <= rate) { p.vx = tx; p.vz = tz; } else { p.vx += dx / d * rate; p.vz += dz / d * rate; }
    }
    this.move(p, p.vx * dt, p.vz * dt, 0.5);

    // cells
    for (const c of this.cells) {
      if (!c.on) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d < T.pickM) { c.on = false; this.got++; this.streak++; this.streakT = T.streakSec; this.add((c.gold ? 100 : 20) + Math.min(this.streak, 10) * 2); this.emit('cell', { x: c.x, z: c.z, n: this.streak, gold: c.gold }); if (this.got === this.need) this.emit('ready'); }
      else if (FEEL.magnet && d < T.magnetM) { const k = Math.min(1, dt * 9); c.x += dx * k; c.z += dz * k; }
    }
    if (this.wave < this.waves - 1 && this.cells.filter(c => c.on).length < 4) { this.wave++; for (const c of this.cells) if (c.wave === this.wave) c.on = true; this.emit('wave'); }
    // nodes fill while you stay inside; holding the key fills them faster
    for (const n of this.nodes) {
      if (!this.active(n)) continue;
      const inside = Math.hypot(p.x - n.x, p.z - n.z) < T.claimM;
      if (inside) {
        if (n.k === 0) this.emit('claimStart', { x: n.x, z: n.z });
        n.k += dt / T.claimSec * (inp.a ? 1.6 : 1) * Math.min(1.5, this.easy);
        if (n.k >= 1) { n.k = 1; n.done = true; this.claimed++; this.add(250); if (L.mend && this.claimed % 2 === 0) this.hp = Math.min(this.maxHp, this.hp + 1); this.freeze(T.hitStopMs); this.emit('claim', { x: n.x, z: n.z, n: this.claimed, label: L.node }); }
      } else if (n.k > 0) n.k = Math.max(0, n.k - dt * T.claimDecay);
    }
    let live = this.carriers.filter(c => !c.done && !c.wait).length;
    for (const c of this.carriers) {
      if (c.wait) { if (live < 3) { c.wait = 0; live++; c.x = c.v > 0 ? -this.hw : this.hw; } else continue; }
      c.x += c.v * dt * (c.done ? 1.5 : 1); if (c.x > this.hw) c.x = -this.hw; if (c.x < -this.hw) c.x = this.hw;
      if (!c.done && Math.hypot(p.x - c.x, p.z - c.z) < 1.9) { c.done = true; this.tagged++; this.add(200); this.freeze(50); this.emit('claim', { x: c.x, z: c.z, n: this.tagged, label: L.node }); }
    }
    // hazards
    this.place();
    for (const s of this.sweeps) if (this.inSweep(s, p.x, p.z, T.sparkHurtM)) this.hurt('Caught by a supervisor sweep', s.axis === 'x' ? s.x : p.x, s.axis === 'x' ? p.z : s.z);
    let chasing = this.watchers.filter(w => w.st === 'wind' || w.st === 'lunge').length;
    for (const w of this.watchers) {
      if (w.asleep) { if (this.got >= L.late) { w.asleep = false; this.emit('wake', { x: w.x, z: w.z }); } else continue; }
      const dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz) || 1; w.t += dt;
      if (w.st === 'roam') {
        w.a += dt * 0.7; const tx = w.hx + Math.cos(w.a) * 5, tz = w.hz + Math.sin(w.a * 1.3) * 3;
        this.move(w, clamp(tx - w.x, -1, 1) * T.watchPatrolMps * dt, clamp(tz - w.z, -1, 1) * T.watchPatrolMps * dt, 0.7);
        if (d < T.watchSeeM * Math.min(1, this.hard + 0.1) && this.t > 2) { w.st = 'chase'; w.t = 0; this.emit('alert', { x: w.x, z: w.z }); }
      } else if (w.st === 'chase') {
        const v = T.watchChaseMps * this.hard; this.move(w, dx / d * v * dt, dz / d * v * dt, 0.7);
        if (d < 4.5 && (!FEEL.tokens || chasing < 2)) { w.st = 'wind'; w.t = 0; chasing++; this.emit('wind', { x: w.x, z: w.z }); }
        else if (d > T.watchSeeM * 1.7 || w.t > 6) { w.st = 'rest'; w.t = -1.5; }
      } else if (w.st === 'wind') {
        if (w.t < T.watchWindSec * 0.7) { w.dx = dx / d; w.dz = dz / d; }
        if (w.t >= T.watchWindSec * Math.min(1.4, this.easy)) { w.st = 'lunge'; w.t = 0; }
      } else if (w.st === 'lunge') {
        this.move(w, w.dx * T.watchLungeMps * dt, w.dz * T.watchLungeMps * dt, 0.7);
        if (w.t >= T.watchLungeSec) { w.st = 'rest'; w.t = 0; }
      } else if (w.t > 1.1) { w.st = 'roam'; w.t = 0; w.hx = clamp(w.x, -this.hw + 6, this.hw - 6); w.hz = clamp(w.z, -this.hh + 4, this.hh - 4); }
      if (d < 0.8 + T.sparkHurtM) this.hurt('Caught by a watcher', w.x, w.z);
    }
    if (this.flood !== null) {
      this.flood += dt * L.flood * Math.min(1.1, this.hard) * (this.t < 2 ? 0.3 : 1);
      if (p.x - this.flood > 22) this.flood = p.x - 22;
      for (const c of this.cells) if (c.on && c.x < this.flood) { c.on = false; c.lost = true; this.need = Math.min(this.need, this.got + this.cells.filter(q => q.on).length); }
      if (p.x < this.flood + 0.5) { this.hurt('Swallowed by the blackout', p.x - 1, p.z); p.x = this.flood + 3; [p.x, p.z] = this.open(p.x, p.z, 0.6); }
    }
    if (L.rage) this.rage(dt);
    if (this.state !== 'play') return;
    if (this.ready) {
      if (this.exit) { if (Math.hypot(p.x - this.exit.x, p.z - this.exit.z) < 2.6) this.finish(); }
      else this.finish();
    }
  }
  finish() { this.add(this.hp * 100 + Math.max(0, Math.round(800 - this.t * 8))); this.win(); }
  near() { return this.nodes.some(n => this.active(n) && Math.hypot(this.p.x - n.x, this.p.z - n.z) < T.claimM); }
  rage(dt) {
    const p = this.p; this.spawnT -= dt;
    if (this.foeLeft > 0 && this.spawnT <= 0 && this.foes.length < 6) {
      this.foeLeft--; this.spawnT = 0.8; const a = this.r() * 6.28;
      this.foes.push({ x: clamp(p.x + Math.cos(a) * 14, -this.hw + 1, this.hw - 1), z: clamp(p.z + Math.sin(a) * 10, -this.hh + 1, this.hh - 1), t: 0 });
    }
    for (const f of this.foes) {
      f.t += dt; const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 1;
      if (f.t > 0.6) { const v = d < 7 ? -2.2 : 1.5; f.x = clamp(f.x + (dx / d * v - dz / d * 2) * dt, -this.hw + 1, this.hw - 1); f.z = clamp(f.z + (dz / d * v + dx / d * 2) * dt, -this.hh + 1, this.hh - 1); }
      if (f.t > 0.4 && d < (this.burst > 0 ? 2.8 : 1.6)) { f.dead = true; this.burned++; this.add(150); this.freeze(60); this.emit('burn', { x: f.x, z: f.z }); }
    }
    this.foes = this.foes.filter(f => !f.dead);
  }
  move(o, dx, dz, m) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.4)); dx /= n; dz /= n;
    for (let i = 0; i < n; i++) {
      if (!this.solid(o.x + dx, o.z, m)) o.x += dx; else if (o === this.p) o.vx *= 0.5;
      if (!this.solid(o.x, o.z + dz, m)) o.z += dz; else if (o === this.p) o.vz *= 0.5;
    }
  }
  // Where to go next.
  goal() {
    const p = this.p, d = o => Math.hypot(o.x - p.x, o.z - p.z); let best = null, bd = 1e9;
    const consider = (o, bias = 0) => { const k = d(o) + bias; if (k < bd) { bd = k; best = o; } };
    if (this.got < this.need) for (const c of this.cells) if (c.on) consider(c, this.flood !== null ? (c.x - p.x) * 0.8 : 0);
    for (const n of this.nodes) if (this.active(n)) consider(n, -3);
    for (const c of this.carriers) if (!c.done && !c.wait) consider(c);
    for (const f of this.foes) consider(f);
    if (!best && this.exit) best = this.exit;
    return best;
  }
  bot() {
    const p = this.p, g = this.goal(); if (!g) return IDLE;
    let gx = g.x + (g.v || 0) * 0.3, gz = g.z;
    const inp = { ...IDLE };
    if (g.k !== undefined && Math.hypot(gx - p.x, gz - p.z) < 1.2) { inp.a = true; }
    else {
      if (this.walls.length) [gx, gz] = this.route(gx, gz);
      // steer around walls by sampling headings
      const want = Math.atan2(gz - p.z, gx - p.x); let best = want, bs = -1e9;
      for (let i = -6; i <= 6; i++) {
        const a = want + i * 0.3, cx = Math.cos(a), cz = Math.sin(a); let s = Math.cos(i * 0.3) * 2;
        for (let k = 1; k <= 4; k++) { const x = p.x + cx * k, z = p.z + cz * k; if (this.solid(x, z, 0.55)) { s -= 6 / k; break; } for (const w of this.sweeps) if (this.inSweep(w, x, z, 1)) s -= 1.5; }
        for (const w of this.watchers) if (!w.asleep && Math.hypot(p.x + cx * 3 - w.x, p.z + cz * 3 - w.z) < 3) s -= 1.5;
        if (this.lastA !== undefined) s += Math.cos(a - this.lastA) * 0.4;
        if (this.flood !== null && p.x + cx * 3 < this.flood + 2) s -= 3;
        if (s > bs) { bs = s; best = a; }
      }
      this.lastA = best; inp.mx = Math.cos(best); inp.my = -Math.sin(best);
      if (this.watchers.some(w => w.st === 'lunge' && Math.hypot(w.x - p.x, w.z - p.z) < 5) || (this.L.rage && Math.hypot(gx - p.x, gz - p.z) < 6)) inp.bP = true;
      if (this.sweeps.some(w => this.inSweep(w, p.x + inp.mx * 1.5, p.z - inp.my * 1.5, 0.8))) inp.bP = true;
    }
    return inp;
  }
  // Next waypoint around walls, from a coarse grid.
  route(gx, gz) {
    const p = this.p, W = Math.ceil(this.hw * 2) + 1, H = Math.ceil(this.hh * 2) + 1;
    const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5); for (let i = 1; i <= n; i++) if (this.solid(lerp(ax, bx, i / n), lerp(az, bz, i / n), 0.6)) return false; return true; };
    if (clear(p.x, p.z, gx, gz)) return [gx, gz];
    if (!this.grid) { this.grid = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) this.grid[j * W + i] = this.solid(i - this.hw, j - this.hh, 0.75) ? 0 : 1; }
    const cell = (x, z) => { const i0 = Math.round(x + this.hw), j0 = Math.round(z + this.hh); for (let r = 0; r < 5; r++) for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) if (i >= 0 && j >= 0 && i < W && j < H && this.grid[j * W + i]) return j * W + i; return -1; };
    const t = cell(gx, gz), s = cell(p.x, p.z); if (t < 0 || s < 0) return [gx, gz];
    if (this.flowT !== t) {
      this.flowT = t; const f = this.flow = new Int16Array(W * H).fill(-1), q = [t]; f[t] = 0;
      for (let k = 0; k < q.length; k++) { const u = q[k], i = u % W; for (const v of [i > 0 ? u - 1 : -1, i < W - 1 ? u + 1 : -1, u - W, u + W]) if (v >= 0 && v < f.length && this.grid[v] && f[v] < 0) { f[v] = f[u] + 1; q.push(v); } }
    }
    const f = this.flow; if (f[s] < 0) return [gx, gz];
    let u = s, best = [u % W - this.hw, ((u / W) | 0) - this.hh];
    for (let k = 0; k < 8 && f[u] > 0; k++) {
      u = [u - 1, u + 1, u - W, u + W].find(v => f[v] === f[u] - 1);
      const x = u % W - this.hw, z = ((u / W) | 0) - this.hh; if (k > 0 && !clear(p.x, p.z, x, z)) break; best = [x, z];
    }
    return best;
  }
  hud() {
    const L = this.L, bars = L.rage ? [] : [{ label: 'Integrity', v: this.hp, max: this.maxHp, kind: 'hp' }];
    const parts = [];
    if (this.need) parts.push(`${Math.min(this.got, this.need)}/${this.need} cells`);
    if (this.total) parts.push(`${this.done}/${this.total} ${L.carriers ? 'marked' : L.rage ? 'lit' : 'claimed'}`);
    return { bars, count: this.ready && this.exit ? 'Reach the exit' : parts.join(' · ') };
  }
}
