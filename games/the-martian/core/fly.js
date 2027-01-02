// Flight: ascent, docking, spacewalks and the Purnell trajectory.
import { T } from './tuning.js';
import { Sim } from './sim.js';
import { clamp, lerp, smooth } from './util.js';

// ---------------------------------------------------------------- ascent
export class Ascend extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    this.dur = T.ascendS * (this.quick ? 0.12 : beat.doomed ? 0.8 : 1);
    this.k = (beat.rough ? 1.25 : beat.heavy ? 1.15 : beat.sim ? 1.2 : 0.9) * this.D.push;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.stress = 0; this.ph = this.R() * 20; this.gustT = 4; this.gx = 0; this.gy = 0; this.alt = 0; this.staged = false; this.countdown = this.quick ? 0.2 : 3;
    this.tol = T.ascendLimit * 0.55 * this.D.band;
  }
  aid() { this.stress = Math.max(0, this.stress - 0.4); }
  step(dt, I) {
    if (this.over) { this.after = (this.after || 0) + dt; if (this.done && !this.beat.doomed) this.alt += dt * 0.02; return; }
    if (this.countdown > 0) {
      const a = Math.ceil(this.countdown); this.countdown -= dt;
      if (Math.ceil(this.countdown) !== a || !this.ticked) { this.ticked = true; this.emit('count', { n: Math.max(0, Math.ceil(this.countdown)) }); }
      if (this.countdown <= 0) this.emit('liftoff');
      return;
    }
    this.t += dt;
    const u = (this.progress = Math.min(1, this.t / this.dur));
    this.alt = this.beat.heavy ? u * 0.7 : u;
    // disturbances: strongest through max-Q
    const q = (0.35 + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.9) * this.k * T.ascendPush * smooth(0, 0.08, u);
    const t = this.t + this.ph;
    let fx = (Math.sin(t * 0.8) + Math.sin(t * 1.9 + 2) * 0.5) * q, fy = (Math.sin(t * 0.65 + 4) + Math.sin(t * 2.3) * 0.4) * q;
    this.gustT -= dt;
    if (this.gustT <= 0 && u < 0.9) {
      const a = this.R() * 6.283; this.gx = Math.cos(a); this.gy = Math.sin(a); this.gustT = 3 + this.R() * 2.5; this.gustOn = 1.6;
      this.emit('shear', { x: this.gx, y: this.gy });
    }
    if (this.gustOn > 0) { this.gustOn -= dt; if (this.gustOn < 1) { fx += this.gx * 1.3 * this.k; fy += this.gy * 1.3 * this.k; } }
    if (this.beat.doomed && u > 0.6) { const w = (u - 0.6) * 12; fx += Math.sin(t * 7) * w; fy += Math.cos(t * 5) * w; }
    if (this.beat.sim && u > 0.5 && !this.cut) { this.cut = true; this.vy -= 1.2; this.emit('anomaly'); }
    if (u > 0.55 && !this.staged) { this.staged = true; this.emit('stage'); }
    const hold = this.beat.doomed ? 0 : 0.25; // mild self-righting
    this.vx += (fx + I.mx * T.ascendCtl - this.vx * T.ascendDamp - this.x * hold) * dt * 1.5;
    this.vy += (fy + I.my * T.ascendCtl - this.vy * T.ascendDamp - this.y * hold) * dt * 1.5;
    this.x = clamp(this.x + this.vx * dt, -1.6, 1.6); this.y = clamp(this.y + this.vy * dt, -1.6, 1.6);
    const e = (this.err = Math.hypot(this.x, this.y));
    this.inBand = e < this.tol;
    if (!this.inBand) this.stress += T.ascendHurtPerS * dt * (0.6 + (e - this.tol)); else { this.stress = Math.max(0, this.stress - 0.08 * dt); this.good = (this.good || 0) + dt; }
    if (this.stress > 0.6 && !this.warned) { this.warned = true; this.emit('warn'); }
    if (this.stress < 0.4) this.warned = false;
    if (this.beat.doomed) { if (u > 0.85 || this.stress >= 1) { this.emit('breakup'); this.misses = 0; this.win(); } return; }
    if (this.stress >= 1) return this.lose(this.beat.sim ? 'Collision with terrain. The simulator resets.' : 'The vehicle tumbled off its ascent path.');
    if (u >= 1) { if (this.good < this.dur * 0.7) this.misses++; this.bonus = Math.round(25 * (this.good / this.dur)); this.win(); }
  }
}

// ---------------------------------------------------------------- docking
// z is range to the port; x, y lateral offsets. my closes/opens, mx and lift translate.
export class Dock extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    this.z = T.dockStartM; this.x = 5; this.y = -3.5; this.vx = 0.15; this.vy = -0.1; this.vz = 2.3;
    this.limit = T.dockLimitS * this.D.fuel; this.fuel = 1;
    this.maxClose = T.dockMaxClose * this.D.window; this.tol = T.dockTolM * 1.3 * this.D.window;
  }
  get off() { return Math.hypot(this.x, this.y); }
  aid() { this.fuel = Math.min(1, this.fuel + 0.3); }
  step(dt, I) {
    if (this.over) return;
    const k = this.quick ? 4 : 1; this.t += dt;
    // The stick commands velocities: my sets closing speed, mx and lift translate. Released axes settle.
    let wx = I.mx * 1.5, wy = (I.lift || 0) * 1.5, wz = I.my > 0 ? 1 + I.my * 2.5 * smooth(5, 30, this.z) + I.my * 0.2 : I.my < 0 ? I.my : null;
    const auto = this.o.assist || I.alt;
    if (auto) { if (!I.mx) wx = clamp(-this.x * 0.25, -1.5, 1.5); if (!I.lift) wy = clamp(-this.y * 0.25, -1.5, 1.5); }
    if (wz === null) wz = I.alt ? Math.min(2.5, 0.6 + this.z * 0.06) : this.vz;
    const a = T.dockThrust * k * dt, gain = 2.5;
    const ax = clamp((wx - this.vx) * gain, -1, 1), ay = clamp((wy - this.vy) * gain, -1, 1), az = clamp((wz - this.vz) * gain, -1, 1);
    this.thrust = [ax, ay, az];
    this.vx += ax * a; this.vy += ay * a; this.vz += az * a;
    this.fuel -= (Math.abs(ax) + Math.abs(ay) + Math.abs(az)) * dt * 0.008 / this.D.fuel / k;
    // time is compressed at range so the approach stays brisk
    const warp = lerp(1, 1.6, smooth(10, 40, this.z)) * k;
    this.x += this.vx * dt * warp; this.y += this.vy * dt * warp; this.z -= this.vz * dt * warp;
    this.progress = clamp(1 - this.z / T.dockStartM, 0, 0.99);
    if (this.z < 12 && this.vz > this.maxClose && !this.warned) { this.warned = true; this.emit('warn'); }
    if (this.z <= 0) {
      this.z = 0;
      if (this.off > this.tol) return this.lose(`The boom missed the funnel by ${this.off.toFixed(1)} m.`);
      if (this.vz > this.maxClose) return this.lose(`Contact at ${this.vz.toFixed(1)} m/s. The clamps need under ${this.maxClose.toFixed(1)} m/s.`);
      this.bonus = Math.round(25 * (1 - this.off / this.tol)); this.emit('docked'); return this.win();
    }
    if (this.fuel <= 0) { this.fuel = 0; return this.lose('The probe is out of thruster fuel.'); }
    if (this.t > this.limit || this.z > 120 || this.off > 60) return this.lose('The docking window closed.');
  }
}

// ---------------------------------------------------------------- EVA
// Free flight in a plane-ish volume: x right, y up, z forward toward the target.
export class Eva extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    this.crawl = !!beat.crawl;
    this.p = { x: 0, y: 0, z: 0 }; this.v = { x: 0, y: 0, z: 0 };
    if (this.crawl) {
      this.limit = T.crawlLimitS * this.D.fuel;
      this.holds = []; const n = T.crawlPoints;
      for (let i = 1; i <= n; i++) this.holds.push({ x: Math.sin(i * 1.7) * 2.2, y: 0, z: i * 3.2 });
      this.i = 0; this.goal = this.holds[0];
    } else {
      this.limit = T.evaLimitS * this.D.fuel; this.fuel = 1;
      this.goal = { x: 14, y: 8, z: T.evaStartM }; this.gv = { x: 0.5, y: 0.2, z: 0.9 };
      this.v.z = 2.5; this.tether = 214;
    }
    this.d0 = this.dist;
  }
  get dist() { return Math.hypot(this.goal.x - this.p.x, this.goal.y - this.p.y, this.goal.z - this.p.z); }
  get rel() { const g = this.gv || { x: 0, y: 0, z: 0 }; return Math.hypot(this.v.x - g.x, this.v.y - g.y, this.v.z - g.z); }
  get line() { return Math.hypot(this.p.x, this.p.y, this.p.z); }
  get canGrab() { return this.dist < T.evaGrabM * this.D.window && this.rel < T.evaGrabMps * this.D.window; }
  get prompt() { return !this.crawl && !this.over && this.canGrab ? 'Grab' : ''; }
  aid() { if (!this.crawl) this.fuel = Math.min(1, this.fuel + 0.3); this.limit += 10; }
  step(dt, I) {
    if (this.over) return;
    this.t += dt;
    const k = this.quick ? 3 : 1, p = this.p, v = this.v;
    if (this.t > this.limit) return this.lose(this.crawl ? 'You were still on the hull when the countdown ended.' : 'The intercept window closed.');
    if (this.crawl) {
      // hand over hand: steer toward each hold
      const sp = 1.9 * k, g = this.goal;
      const tx = I.mx * sp, ty = (I.lift || 0) * sp, tz = I.my * sp;
      const f = 1 - Math.exp(-8 * dt);
      v.x += (tx - v.x) * f; v.y += (ty - v.y) * f; v.z += (tz - v.z) * f;
      if (I.my > 0.1) v.y += (g.y - p.y) * 1.5 * dt; // the hull guides height
      p.x = clamp(p.x + v.x * dt, -4, 4); p.y += v.y * dt; p.z = Math.max(-1, p.z + v.z * dt);
      if (Math.hypot(g.x - p.x, g.z - p.z) < 1.3) {
        this.i++; this.emit('hold', { n: this.i, of: this.holds.length });
        this.progress = this.i / this.holds.length;
        if (this.i >= this.holds.length) return this.win();
        this.goal = this.holds[this.i];
      }
      return;
    }
    const g = this.goal, gv = this.gv;
    g.x += gv.x * dt; g.y += gv.y * dt; g.z += gv.z * dt;
    let ax = I.mx, ay = I.lift || 0, az = I.my;
    if (I.alt || (this.o.assist && !ax && !ay && !az)) {
      // match velocity and drift in gently
      const d = this.dist || 1, want = Math.min(5, 0.8 + d * 0.25);
      const c = (q) => clamp((gv[q] + ((g[q] - p[q]) / d) * want - v[q]) * 1.5, -1, 1);
      ax = c('x'); ay = c('y'); az = c('z');
    }
    else {
      // manual flight: the stick commands a velocity relative to the target; releasing it coasts to a match
      const top = clamp(3 + this.dist * 0.2, 3, 10), cmd = (q, u) => clamp((gv[q] + u * top - v[q]) * (u ? 1.2 : 0.35), -1, 1);
      ax = cmd('x', ax); ay = cmd('y', ay); az = cmd('z', az);
    }
    const m = Math.hypot(ax, ay, az);
    if (m > 1) { ax /= m; ay /= m; az /= m; }
    if (this.fuel <= 0) ax = ay = az = 0;
    this.thrust = [ax, ay, az];
    const a = T.evaThrust * k * dt;
    v.x += ax * a; v.y += ay * a; v.z += az * a;
    this.fuel = Math.max(0, this.fuel - (Math.min(1, m) * dt) / (T.evaFuelS * this.D.fuel));
    p.x += v.x * dt * k; p.y += v.y * dt * k; p.z += v.z * dt * k;
    if (this.fuel < 0.25 && !this.warned) { this.warned = true; this.emit('warn'); }
    const d = this.dist;
    this.progress = clamp(1 - d / this.d0, 0, 0.99);
    if (I.actP) {
      if (this.canGrab) { this.bonus = Math.round(this.fuel * 25); this.emit('grab'); return this.win(); }
      if (d < T.evaGrabM * 2) this.miss(this.rel >= T.evaGrabMps * this.D.window ? 'Too fast to hold on. Match speed first.' : 'Out of reach. Get closer.');
      else this.emit('refuse');
    }
    if (d < 1.5 && this.rel >= T.evaGrabMps * this.D.window) { // bounce off
      v.x = gv.x - (v.x - gv.x) * 0.4; v.y = gv.y - (v.y - gv.y) * 0.4; v.z = gv.z - (v.z - gv.z) * 0.4;
      p.z -= 1; this.emit('bump', { v: 5 }); this.miss('You bounced off the hull. Come in slower.');
    }
    if (this.line > this.tether) return this.lose('You reached the end of the tether.');
    if (this.fuel <= 0 && d > 25 && !this.closing()) return this.lose('The thruster pack is empty and you are drifting away.');
  }
  closing() { const g = this.goal, p = this.p; return (g.x - p.x) * (this.v.x - this.gv.x) + (g.y - p.y) * (this.v.y - this.gv.y) + (g.z - p.z) * (this.v.z - this.gv.z) > 0; }
}

// ---------------------------------------------------------------- Purnell maneuver
// A toy heliocentric model in AU and years. The player picks thrust and the flyby angle.
const GM = 4 * Math.PI * Math.PI, WM = (2 * Math.PI) / 1.881;
export const ORBIT = { marsR: 1.524, marsA: 0, earthA: -0.35, deadline: 549, startSol: 0 };
export const SOLUTION = { thrust: 0.6, swing: 0.5 };
function outbound(thrust, swing, each) {
  const tEarth = 0.62 - thrust * 0.22, eA = ORBIT.earthA + 2 * Math.PI * tEarth;
  let x = Math.cos(eA), y = Math.sin(eA);
  const vE = Math.sqrt(GM), boost = 0.35 + thrust * 0.75, ang = eA + Math.PI / 2 - swing; // swing > 0 bends outward
  let vx = -Math.sin(eA) * vE + Math.cos(ang) * boost, vy = Math.cos(eA) * vE + Math.sin(ang) * boost;
  const dt = 0.004, push = 0.5 + thrust * 0.9; let t = tEarth;
  for (let i = 0; i < 450; i++) {
    const r = Math.hypot(x, y), acc = -GM / (r * r * r), sp = Math.hypot(vx, vy);
    vx += (acc * x + (push * vx) / sp) * dt; vy += (acc * y + (push * vy) / sp) * dt;
    x += vx * dt; y += vy * dt; t += dt;
    if (each(x, y, t, i) === false) break;
  }
  return { tEarth, eA };
}
// Phase Mars so the reference setting meets it on Sol 549.
outbound(SOLUTION.thrust, SOLUTION.swing, (x, y, t) => {
  if (Math.hypot(x, y) < ORBIT.marsR) return;
  ORBIT.marsA = Math.atan2(y, x) - WM * t; ORBIT.startSol = ORBIT.deadline - t * 355; return false;
});
export const marsAt = (t) => { const a = ORBIT.marsA + WM * t; return [Math.cos(a) * ORBIT.marsR, Math.sin(a) * ORBIT.marsR]; };
export const earthAt = (t) => { const a = ORBIT.earthA + 2 * Math.PI * t; return [Math.cos(a), Math.sin(a)]; };
export function trajectory(thrust, swing) {
  const out = []; let best = { d: 9, t: 0, n: 0 };
  const { tEarth, eA } = outbound(thrust, swing, (x, y, t, i) => {
    if (i % 4 === 0) out.push([x, y, t]);
    const [mx, my] = marsAt(t), d = Math.hypot(x - mx, y - my);
    if (d < best.d) best = { d, t, n: out.length };
    else if (d > best.d + 0.25 && best.d < 1) return false;
  });
  const pts = [], r0 = 1.35, a0 = ORBIT.earthA - 1.6;
  for (let i = 0; i <= 40; i++) { const u = i / 40, e = u * u * (3 - 2 * u), r = lerp(r0, 1, e), a = lerp(a0, eA, u); pts.push([Math.cos(a) * r, Math.sin(a) * r, u * tEarth]); }
  return { pts: pts.concat(out.slice(0, best.n + 4)), miss: best.d, t: best.t, tEarth, sol: Math.round(ORBIT.startSol + best.t * 355) };
}

export class Orbit extends Sim {
  constructor(beat, o = {}) {
    super(beat, o);
    this.sol = SOLUTION; this.thrust = 0.15; this.swing = -0.3; this.tries = 0; this.flying = 0;
    this.tol = 0.06 * this.D.window; this.update();
  }
  update() { this.tr = trajectory(this.thrust, this.swing); this.ok = this.tr.miss < this.tol && this.tr.sol <= 584; }
  act(cmd, v) {
    if (this.over || this.flying) return;
    if (cmd === 'thrust') { this.thrust = clamp(v, 0, 1); this.update(); }
    if (cmd === 'swing') { this.swing = clamp(v, -0.6, 1.2); this.update(); }
    if (cmd === 'hint') { this.thrust = this.sol.thrust; this.swing = this.sol.swing; this.misses++; this.update(); }
    if (cmd === 'go') {
      this.tries++;
      if (this.ok) { this.flying = 0.001; this.emit('launch'); }
      else this.miss(this.tr.miss >= this.tol ? `Misses Mars by ${Math.round(this.tr.miss * 150)} million km.` : `Arrives on Sol ${this.tr.sol}, after the food runs out.`);
    }
  }
  step(dt) {
    if (this.over) return;
    this.t += dt;
    if (this.flying) { this.flying += dt / (this.quick ? 0.3 : 4); this.progress = Math.min(1, this.flying); if (this.flying >= 1) this.win(); }
  }
}
