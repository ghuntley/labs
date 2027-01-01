// One pilot's descent down a course, plus the AI pilots who share it.
import { T } from './tuning.js';
import { clamp, damp, lerp, smooth, sub, madd, norm, cross, len, scale, mix3, DEG, angleBetween } from './geo.js';
import { offset, lineAt } from './course.js';
import { chainScore, scoreOf } from './rules.js';
import { rng } from './noise.js';

export class Run {
  constructor(course, { assist = T.assistOn } = {}) {
    this.course = course;
    this.l = course.l0;
    this.a = 0; this.b = 0; this.va = 0; this.vb = 0;
    this.pace = 0; // e-folds per second
    this.t = 0;
    this.count = T.countdownSec;
    this.phase = 'count'; // count | dive | scan | done
    this.next = 0;
    this.g = 0; this.p = 0; this.q = 0; this.ms = 0;
    this.chain = 0;
    this.results = [];
    this.assist = assist;
    this.paceScale = 1;
    this.catchUp = 0;
    this.warp = 1; // time scale, raised only by automated checks
    this.slip = 0;
    this.scan = 0; this.scanQ = 0; this.grace = 0; this.scanT = 0;
    this.events = [];
    this.camA = 0; this.camB = 0;
    this.S = course.section(this.l);
    this.pos = this.S.p;
  }
  get score() { return scoreOf(this); }
  get progress() { return clamp((this.course.l0 - this.l) / this.course.span, 0, 1); }
  get gate() { return this.course.gates[this.next] || null; }

  // inp: {x, y, boost, brake}; others: [{l, a, b}]. `pilot` may supply input per substep.
  update(dt, inp = {}, others = []) {
    // Fixed upper bound on the step keeps handling alike at any frame rate.
    dt *= this.warp;
    const n = Math.max(1, Math.ceil(dt / T.simStepSec - 1e-6));
    for (let i = 0; i < n; i++) this.step(dt / n, typeof inp === 'function' ? inp(this) : inp, others);
  }
  step(dt, inp, others) {
    if (this.phase === 'count') {
      const before = Math.ceil(this.count);
      this.count -= dt;
      if (Math.ceil(this.count) < before && this.count > 0) this.events.push({ type: 'count', n: Math.ceil(this.count) });
      if (this.count <= 0) { this.phase = 'dive'; this.events.push({ type: 'go' }); }
      this.steer(dt, inp, 0.5);
      this.place(dt);
      return;
    }
    if (this.phase !== 'dive') return;
    this.t += dt;
    // wake of a pilot just ahead
    let wake = 0;
    if (T.slipOn) for (const o of others) {
      const ahead = this.l - o.l;
      if (ahead > 0.01 && ahead < T.slipReachLog && Math.hypot(o.a - this.a, o.b - this.b) < T.slipWidthRatio) wake = 1;
    }
    const was = this.slip;
    this.slip += (wake - this.slip) * damp(wake ? 4 : 1.5, dt);
    if (was < 0.5 && this.slip >= 0.5) this.events.push({ type: 'slip' });
    const C = this.course;
    let target = C.pace * this.paceScale * lerp(1, T.catchUpRatio, this.catchUp) * (inp.boost ? T.diveBoostRatio : inp.brake ? T.diveBrakeRatio : 1) * lerp(1, T.slipRatio, this.slip);
    target *= lerp(0.35, 1, smooth(C.l1, C.l1 + 0.3, this.l)); // ease out at the bottom
    this.pace += (target - this.pace) * damp(1 / T.diveRampSec, dt);
    this.steer(dt, inp, 1);
    const l0 = this.l, a0 = this.pa ?? this.a, b0 = this.pb ?? this.b;
    this.l = Math.max(C.l1, this.l - this.pace * dt);
    while (this.next < C.gates.length && this.l <= C.gates[this.next].l) {
      const G = C.gates[this.next];
      const k = l0 > this.l ? clamp((l0 - G.l) / (l0 - this.l), 0, 1) : 1;
      this.pass(G, lerp(a0, this.a, k), lerp(b0, this.b, k));
      this.next++;
    }
    this.place(dt);
    if (this.l <= C.l1 + 1e-6) { this.phase = 'scan'; this.events.push({ type: 'arrive' }); }
  }
  steer(dt, inp, gain) {
    let x = inp.x || 0, y = inp.y || 0;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    const sp = T.steerPerSec * gain;
    const f = (v, t) => v + (t - v) * damp(1 / (Math.abs(t) > Math.abs(v) ? T.steerStartSec : T.steerStopSec), dt);
    this.va = f(this.va, x * sp); this.vb = f(this.vb, y * sp);
    this.a += this.va * dt; this.b += this.vb * dt;
    const G = this.gate;
    if (this.assist && G && this.phase === 'dive') {
      const rr = G.rad / G.S.s, da = G.a - this.a, db = G.b - this.b, d = Math.hypot(da, db);
      const near = 1 - smooth(0.1, 0.6, this.l - G.l);
      const opposing = (x * da + y * db) < -0.2 * d;
      if (!opposing && d < rr * T.assistConeRatio) {
        const k = damp(T.assistPullPerSec * near, dt);
        this.a += da * k; this.b += db * k;
      }
    }
    // soft walls
    const lim = T.steerLimitRatio, e = Math.hypot(this.a, this.b / 0.75);
    if (e > lim) { const k = lim / e; this.a *= k; this.b *= k; }
    const floor = -Math.max(0.1, this.course.upR(this.l) * 0.5);
    if (this.b < floor) { this.b = floor; if (this.vb < 0) this.vb = 0; }
  }
  place(dt) {
    this.pa = this.a; this.pb = this.b;
    this.S = this.course.section(this.l);
    this.pos = offset(this.S, this.a, this.b);
    const k = damp(5, dt);
    this.camA += (this.a - this.camA) * k; this.camB += (this.b - this.camB) * k;
  }
  pass(G, a, b) {
    const d = (Math.hypot(a - G.a, b - G.b) * G.S.s) / G.rad;
    const hit = d <= T.gateGraceRatio, perfect = d <= T.gatePerfectRatio;
    const before = this.score;
    if (hit) { this.g |= 1 << G.i; if (perfect) this.p |= 1 << G.i; this.chain++; } else this.chain = 0;
    const res = { type: hit ? 'gate' : 'miss', i: G.i, perfect, chain: this.chain, pts: this.score - before, d };
    this.results.push(res); this.events.push(res);
  }
  // Chase camera behind and a little above the craft.
  camera() {
    const C = this.course, fo = T.chaseFollowRatio;
    const S = this.S, A = C.section(this.l - 0.4);
    // steady the frame against wiggles in the path
    const t = norm(mix3(S.t, norm(sub(A.p, S.p)), 0.6));
    const r = norm(cross(t, S.up)), u = cross(r, t);
    const anchor = offset(S, this.camA * fo, this.camB * fo);
    const back = T.chaseDistRatio * S.s;
    const pos = madd(madd(anchor, t, -back), u, back * T.chaseRiseRatio);
    // look above the line of flight so the craft rides low and the horizon stays in view
    const lift = T.chaseLiftRatio;
    const fwd = norm(madd(t, u, lift));
    const right = norm(cross(fwd, u));
    return { pos, fwd, right, up: cross(right, fwd) };
  }
  // Framing phase. cam: {pos, fwd}. Returns framing quality 0..1 now.
  updateScan(dt, cam, target) {
    if (this.phase !== 'scan') return 0;
    this.t += dt; this.scanT += dt;
    const q = framing(cam, target, this.course.site.range);
    this.framing = q;
    if (q > 0) this.grace = T.scanGraceMs / 1000; else this.grace -= dt;
    if (q > 0) { const inc = Math.min(dt / T.scanSec, 1 - this.scan); this.scan += inc; this.scanQ += inc * q; }
    else if (this.grace <= 0) { const dec = Math.min(this.scan, (dt * T.scanDecayPerSec) / T.scanSec); this.scanQ *= this.scan > 0 ? (this.scan - dec) / this.scan : 0; this.scan -= dec; }
    if (this.scan >= 1 - 1e-9) this.finish(Math.max(1, Math.round(clamp(this.scanQ, 0, 1) * 100)));
    return q;
  }
  finish(q) {
    if (this.phase === 'done') return;
    this.phase = 'done'; this.q = q; this.ms = Math.min(600000, Math.round(this.t * 1000));
    this.events.push({ type: 'captured', q, score: this.score, best: chainScore(this.g).best });
  }
}

export function framing(cam, target, range) {
  const v = sub(target, cam.pos), d = len(v);
  if (d > range * T.scanRangeRatio * 1.6 || d < 1) return 0;
  const ang = angleBetween(cam.fwd, scale(v, 1 / d)) / DEG;
  if (ang > T.scanConeDeg) return 0;
  const centre = 1 - smooth(T.scanConeDeg * 0.25, T.scanConeDeg, ang) * 0.6;
  const far = 1 - smooth(range * T.scanRangeRatio, range * T.scanRangeRatio * 1.6, d) * 0.5;
  return centre * far;
}

// Input that follows the suggested line.
export function autopilot(run, boost = false) {
  const [a, b] = lineAt(run.course, run.l - 0.06);
  return { x: clamp((a - run.a) * 25, -1, 1), y: clamp((b - run.b) * 25, -1, 1), boost };
}

// ---- AI surveyors --------------------------------------------------------
export const BOT_NAMES = ['Kestrel', 'Albatross', 'Swift', 'Petrel', 'Tern', 'Merlin', 'Osprey', 'Heron'];
export class Bot {
  constructor(course, i, seed, delay = 0) {
    const r = rng(seed + i * 7919);
    this.name = BOT_NAMES[(seed + i) % BOT_NAMES.length];
    this.i = i; this.seat = -(i + 1);
    this.skill = lerp(0.55, 0.95, r());
    this.speed = lerp(0.93, 1.12, r());
    this.delay = delay;
    this.run = new Run(course, { assist: false });
    this.err = course.gates.map((G) => { const m = (r() < this.skill ? r() * 0.8 : 1.5 + r()) * (G.rad / G.S.s), an = r() * 6.283; return [Math.cos(an) * m, Math.sin(an) * m]; });
    this.q = Math.round(lerp(55, 98, r()));
    this.ph = (i / 3) * 6.283 + 0.6 + r();
    this.run.l = course.l0 - 0.07 - i * 0.06; // staggered ahead, in view
    this.run.a = Math.cos(this.ph) * 0.13; this.run.b = Math.sin(this.ph) * 0.07; this.run.place(0);
  }
  update(dt, lead) {
    const total = dt * this.run.warp, n = Math.max(1, Math.ceil(total / (T.simStepSec * 2) - 1e-6));
    for (let i = 0; i < n; i++) this.step(total / n, lead);
  }
  step(dt, lead) {
    const run = this.run;
    if (this.delay > 0) { this.delay -= dt; return; }
    if (run.phase === 'scan') { run.t += dt; run.scanT += dt; if (run.scanT > T.scanSec + 1.5) run.finish(this.q); return; }
    if (run.phase === 'done') return;
    const [la, lb] = lineAt(run.course, run.l - 0.08);
    const G = run.gate, e = G ? this.err[G.i] : [0, 0];
    const w = G ? 1 - smooth(0, 0.4, run.l - G.l) : 0;
    const lane = (1 - w) * 0.12 + 0.015;
    const ta = la + e[0] * w + Math.cos(this.ph + run.t * 0.3) * lane, tb = lb + e[1] * w + Math.sin(this.ph + run.t * 0.3) * lane * 0.6;
    // gentle rubber band toward the player
    let sp = this.speed;
    if (lead !== undefined && run.progress < 0.85) sp *= 1 + clamp((run.l - lead) * 0.12, -0.07, 0.07);
    run.paceScale = sp;
    const k = 4 / T.steerPerSec;
    run.step(dt, { x: clamp((ta - run.a) * k, -1, 1), y: clamp((tb - run.b) * k, -1, 1) }, []);
    run.events.length = 0;
  }
}
