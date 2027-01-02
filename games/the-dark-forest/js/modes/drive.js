// Journeys by road and by water.
import { Mode, yawTo } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp, dampA, approach, wrap } from '../util.js';

const CARS = { convoy: { m: 'armored', k: 1.05, escort: 3 }, car: { m: 'car', k: 1 }, jeep: { m: 'jeep', k: 0.85 }, sail: { m: 'sailboat', k: 1, sail: true } };
const STOPS = new Set(['f1', 'f3']);

export class Drive extends Mode {
  constructor(g) {
    super(g);
    const C = this.C = this.L.road, V = this.V = CARS[this.kind] || CARS.car;
    this.seq = true; this.v = 0; this.steer = 0; this.thr = 0; this.d = 0; this.roll = 0; this.wind = 0.6;
    this.max = V.sail ? T.sailMaxMs : T.driveMaxMs * V.k;
    const s = C.at(0); Object.assign(this.p, { x: s.x, y: s.y, z: s.z, yaw: C.heading(0), speed: 0 });
    g.tasks.forEach((t, i) => { const d = C.stops[i], q = C.at(d); Object.assign(t, { d, x: q.x, y: q.y + 3, z: q.z, stop: STOPS.has(t.id) }); });
    // waymarks between the stops
    this.gates = []; let prev = 0;
    for (const t of g.tasks) { const n = Math.max(1, Math.round((t.d - prev) / (V.sail ? 90 : 160))); for (let i = 1; i < n; i++) { const d = prev + (t.d - prev) * i / n, o = V.sail ? g.R.range(-15, 15) : g.R.range(-C.w * 0.5, C.w * 0.5); this.gates.push({ ...C.at(d, o), d, got: false }); } prev = t.d; }
    this.chain = 0;
    this.escort = Array.from({ length: V.escort || 0 }, (_, i) => ({ off: [28, -22, -44][i], side: i === 0 ? -2.5 : i === 1 ? 2.5 : -2, x: 0, y: 0, z: 0, yaw: 0 }));
    this.place();
  }
  get pad() { return this.V.sail ? { act: 'Trim sail', run: null, move: true, look: false } : { act: 'Go', alt: 'Brake', run: 'Boost', move: true, look: false }; }
  get hint() { return this.V.sail ? 'Steer through the marks. Hold to trim the sail for more speed.' : 'Follow the road through each mark.'; }
  save() { return { d: Math.round(this.d) }; }
  restore(s) {
    const done = this.g.tasks.filter(t => t.done).at(-1)?.d || 0, d = clamp(Number.isFinite(s.d) ? s.d : done, done, (this.g.next?.d ?? this.C.len) - (this.g.next ? 20 : 0));
    const q = this.C.at(Math.max(0, d)); Object.assign(this.p, q, { yaw: this.C.heading(d) }); this.d = Math.max(0, d);
    for (const k of this.gates) if (k.d < this.d) k.got = true;
    this.place();
  }
  place() { for (const e of this.escort) { const d = this.d + e.off; Object.assign(e, this.C.at(d, e.side), { yaw: this.C.heading(d) }); } }
  progress() { return clamp(this.d / this.C.len, 0, 1); }
  drive(dt, thr, steer, boost) {
    const p = this.p, C = this.C, sail = this.V.sail, g = this.g;
    const off = Math.abs(p.x - C.x(this.d)), rough = !sail && off > C.w + 1;
    this.rough = rough; this.thr = thr;
    let top = (boost ? (sail ? this.max * 1.35 : T.driveBoostMs * this.V.k) : this.max) * (g.boost > 0 ? 1.15 : 1) * lerpK(g.pace);
    if (rough) top *= T.driveOffroadK + 0.15;
    if (sail) { this.wind = 0.75 + 0.25 * Math.sin(g.t * 0.4); top *= this.wind; }
    const acc = sail ? T.sailAccelMs2 : T.driveAccelMs2;
    if (thr > 0) this.v = this.v < top ? approach(this.v, top * thr, acc * (boost ? 1.5 : 1) * dt * (1.2 - 0.6 * this.v / top)) : approach(this.v, top, 10 * dt);
    else if (thr < 0) this.v = approach(this.v, -8, (this.v > 0 ? T.driveBrakeMs2 : 5) * dt);
    else this.v = approach(this.v, 0, (sail ? 1 : 3) * dt);
    this.steer = damp(this.steer, steer, 7, dt);
    const grip = clamp(Math.abs(this.v) / 8, 0, 1) * (1 - 0.35 * clamp(this.v / 45, 0, 1));
    p.yaw = wrap(p.yaw - this.steer * (sail ? T.sailTurnRadS : T.driveTurnRadS) * grip * Math.sign(this.v || 1) * dt);
    p.x -= Math.sin(p.yaw) * this.v * dt; p.z -= Math.cos(p.yaw) * this.v * dt;
    // soft verges turn a wandering driver back
    p.z = clamp(p.z, -C.len - 30, 20); this.d = Math.max(0, -p.z);
    const lim = sail ? 150 : C.w + 10, cx = C.x(this.d), dx = p.x - cx;
    if (Math.abs(dx) > lim) { p.x = cx + Math.sign(dx) * lim; p.yaw = dampA(p.yaw, C.heading(this.d), 4, dt); this.v *= Math.exp(-1.5 * dt); }
    else if (!sail && Math.abs(dx) > C.w) p.yaw = dampA(p.yaw, C.heading(this.d) + Math.sign(dx) * 0.3, 1.2, dt);
    p.y = sail ? 0 : C.height(p.x, p.z);
    p.pitch = sail ? 0 : Math.atan((C.y(this.d + 3) - C.y(this.d - 3)) / 6);
    p.speed = Math.abs(this.v);
    this.roll = damp(this.roll, sail ? -0.18 * this.wind - this.steer * 0.08 : this.steer * 0.04 * grip, 4, dt);
    this.place();
  }
  idle(dt) { this.drive(dt, this.v > 0.5 ? -0.4 : 0, 0, false); if (this.v > 0) this.v = approach(this.v, 0, 14 * dt); if (this.v < 0) this.v = 0; this.prompt = ''; }
  step(dt, inp) {
    const g = this.g, t = g.next, sail = this.V.sail; if (!t) return;
    let thr = sail ? 1 : inp.alt ? -1 : inp.act ? 1 : inp.my;
    if (!sail && inp.auto && !inp.alt) thr = Math.max(thr, 0.85);
    if (!sail && inp.run && thr >= 0) thr = 1;
    this.drive(dt, thr, inp.mx, sail ? inp.act || inp.run : inp.run);
    this.boosting = sail ? inp.act : inp.run;
    for (const k of this.gates) {
      if (k.got || k.d > this.d + 4) continue;
      k.got = true;
      if (Math.abs(k.x - this.p.x) < (sail ? 22 : T.driveGateR)) { this.chain++; g.add(T.ptsGate, 'On course'); g.emit('gate', { n: this.chain, x: k.x, y: k.y, z: k.z }); g.idleT = 0; } else this.chain = 0;
    }
    t.k = clamp(1 - (t.d - this.d) / 400, 0, 0.99);
    this.prompt = '';
    if (t.stop && this.d > t.d - 60) {
      if (this.v > 6) { this.prompt = 'Brake to stop'; if (this.d > t.d - 15) this.v = approach(this.v, 0, 30 * dt); }
      else if (this.d > t.d - 60) { this.prompt = ''; g.complete(t, { perfect: this.chain >= 2 }); }
    } else if (this.d >= t.d - 5) g.complete(t, { perfect: this.chain >= 3 });
    this.meters = [{ id: 'v', label: sail ? 'Knots' : 'Speed', v: this.v / (this.max * 1.4), text: sail ? `${Math.round(this.v * 1.2)} kn` : `${Math.round(Math.abs(this.v) * 3.6)} km/h`, warn: this.rough }];
  }
  marks() {
    const t = this.g.next; if (!t) return [];
    const k = this.gates.find(q => !q.got && q.d < t.d);
    const out = [{ x: t.x, y: t.y, z: t.z, t, dist: Math.max(0, t.d - this.d), edge: !k }];
    if (k) out.push({ x: k.x, y: k.y + 2, z: k.z, c: 'cyan' });
    return out;
  }
  bot() {
    const p = this.p, t = this.g.next, ahead = this.d + 14 + this.v * 0.6, k = this.gates.find(q => !q.got);
    const o = k && k.d - this.d < 80 ? k.x - this.C.x(k.d) : 0, q = this.C.at(ahead, o);
    const e = wrap(yawTo(q.x - p.x, q.z - p.z) - p.yaw);
    const stop = t?.stop && t.d - this.d < 45;
    return { mx: clamp(-e * 3, -1, 1), my: stop ? -1 : 1, run: !stop && Math.abs(e) < 0.1, act: this.V.sail };
  }
}
const lerpK = k => 0.5 + 0.5 * k;
