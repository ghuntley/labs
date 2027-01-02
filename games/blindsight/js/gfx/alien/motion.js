// How a scrambler moves. Pure arithmetic, so it can be checked without a renderer.
// Each joint carries two angles: bend (+ toward the front face) and sway (+ anticlockwise in the plane of the body).
import { BEAST as T } from './tuning.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

export function lungeLength() { return T.lungeWindS + T.lungeStrikeS + T.lungeHoldS + T.lungeBackS; }

// wind: 0..1 drawing back. strike: 0..1 thrown forward.
export function lungeCurve(t, out = {}) {
  const a = T.lungeWindS, b = a + T.lungeStrikeS, c = b + T.lungeHoldS, d = c + T.lungeBackS;
  if (t < 0 || t >= d) { out.wind = 0; out.strike = 0; }
  else if (t < a) { out.wind = smooth(t / a); out.strike = 0; }
  else if (t < b) { const u = (t - a) / T.lungeStrikeS; out.wind = 1 - u; out.strike = u * u; }
  else if (t < c) { out.wind = 0; out.strike = 1; }
  else { out.wind = 0; out.strike = 1 - smooth((t - c) / T.lungeBackS); }
  return out;
}

export class Motion {
  constructor(arms = 9, joints = 10, rand = Math.random, o = {}) {
    this.A = arms; this.J = joints; this.rand = rand;
    const n = arms * joints;
    this.bend = new Float32Array(n); this.sway = new Float32Array(n); this.vb = new Float32Array(n); this.vs = new Float32Array(n);
    this.tb = new Float32Array(n); this.ts = new Float32Array(n);
    this.arms = Array.from({ length: arms }, (_, i) => ({ a: Math.PI / 2 + i / arms * TAU, ph: rand() * TAU, rate: 0.7 + rand() * 0.7, rest: (rand() - 0.5) * 0.3, curl: rand(), tw: 0, twT: rand() * T.twitchEveryS * 2, twB: 0, twS: 0, hold: 0, gait: (i * 4 % arms) / arms }));
    this.t = rand() * 20; this.phase = rand() * 10; this.gait = 0; this.spin = rand() * TAU; this.ripple = rand() * 10;
    this.w = { curl: 0, dead: 0, rage: 0, crawl: 0, swim: 0, seize: 0 };
    this.lunge = -1; this.L = { wind: 0, strike: 0 }; this.stagger = 0; this.cool = 1; this.deadT = 0;
    this.dirX = 0; this.dirY = 1; this.temper = o.temper || '';
    this.push = 0; this.breath = 0; this.fresh = true;
  }
  act(clip) {
    if (clip === 'punch' || clip === 'lunge') { if (this.lunge < 0) this.lunge = 0; }
    else if (clip === 'stagger') this.stagger = 1;
    else if (clip === 'getup') { this.w.dead = Math.min(this.w.dead, 0.6); this.stagger = 0.6; }
  }
  snap() { this.fresh = true; this.lunge = -1; this.stagger = 0; }

  // s: { pose, rage, speed (m/s at scale 1), wall (0..1 how firmly it holds a surface), dirX, dirY (travel in body plane) }
  update(dt, s) {
    const w = this.w, fresh = this.fresh, go = (k, v, r = T.poseBlendPerS) => (w[k] = fresh ? v : damp(w[k], v, r, dt));
    const dead = s.pose === 'dead', curl = s.pose === 'curl', sp = s.speed || 0;
    const mv = dead || curl ? 0 : smooth((sp - T.crawlFromMps) / (T.crawlFullMps - T.crawlFromMps));
    const wall = s.wall || 0;
    go('dead', dead ? 1 : 0, 2.5 / T.dieS * 1.6); go('curl', curl ? 1 : 0, 4);
    go('rage', dead ? 0 : clamp(s.rage || 0, 0, 1), 4); go('seize', s.pose === 'seize' ? 1 : 0, 8);
    go('crawl', Math.max(mv, s.cling ? 1 : 0) * wall, 4); go('swim', mv * (1 - wall), 4);
    this.deadT = dead ? (fresh ? 10 : this.deadT + dt) : 0;
    if (s.dirX !== undefined && (s.dirX || s.dirY)) { this.dirX = fresh ? s.dirX : damp(this.dirX, s.dirX, 6, dt); this.dirY = fresh ? s.dirY : damp(this.dirY, s.dirY, 6, dt); }

    const live = 1 - w.dead;
    const spasm = dead ? Math.max(0, 1 - this.deadT / T.dieS) : 0;
    this.t += dt;
    this.phase += dt * TAU * lerp(T.idleHz, T.rageHz, Math.max(w.rage, w.seize)) * (0.15 + 0.85 * live) * (this.temper === 'clench' ? 0.7 : 1);
    this.gait += dt * sp / T.strideM;
    this.spin += dt * T.spinRadS * (1 + w.rage * 3) * live * (1 - w.crawl) * (1 - w.curl * 0.7);
    this.ripple += dt * lerp(T.rippleHz, T.rippleRageHz, Math.max(w.rage, this.L.strike, spasm)) * live;
    this.breath = Math.sin(this.t * T.breathHz * TAU * (1 + w.rage)) * live;
    if (this.lunge >= 0) { this.lunge += dt; if (this.lunge > lungeLength()) { this.lunge = -1; this.cool = T.lungeEveryS * (0.6 + this.rand() * 0.8); } }
    else this.cool -= dt;
    const { wind, strike } = lungeCurve(this.lunge, this.L);
    this.stagger = Math.max(0, this.stagger - dt / T.staggerS);
    this.push = (strike - wind * 0.45) * T.lungeM - this.stagger * 0.25;

    this.targets(dt, wind, strike, spasm, mv);
    this.follow(dt, fresh, strike > 0 && this.lunge < T.lungeWindS + T.lungeStrikeS + T.lungeHoldS ? 2.2 : 1);
    this.fresh = false;
  }

  targets(dt, wind, strike, spasm, mv) {
    const { A, J, w, tb, ts } = this, ph = this.phase, t = this.t;
    const amp = lerp(T.idleBendRad, T.rageBendRad, w.rage), samp = lerp(T.idleSwayRad, T.rageSwayRad, w.rage);
    const dl = Math.hypot(this.dirX, this.dirY) || 1, dx = this.dirX / dl, dy = this.dirY / dl;
    const clench = this.temper === 'clench' ? 1 : 0, stretch = this.temper === 'stretch' ? 1 : 0;
    for (let i = 0; i < A; i++) {
      const a = this.arms[i];
      // sudden unrelated twitches
      a.twT -= dt * (1 + w.rage * 2);
      if (a.twT <= 0) { a.twT = T.twitchEveryS * (0.4 + this.rand() * 1.6) * (clench ? 1.5 : 1); a.hold = T.twitchHoldS * (0.5 + this.rand()); a.twB = (this.rand() - 0.4) * T.twitchRad * 2; a.twS = (this.rand() - 0.5) * T.twitchRad * 1.5; }
      a.hold -= dt; a.tw = damp(a.tw, a.hold > 0 ? 1 : 0, a.hold > 0 ? 18 : 3, dt);
      const ca = Math.cos(a.a), sa = Math.sin(a.a);
      // gait: reach along the travel, plant, pull back
      const g = (this.gait + a.gait) % 1, stance = g < 0.6, u = stance ? g / 0.6 : (g - 0.6) / 0.4;
      const reach = (stance ? 1 - 2 * u : -1 + 2 * smooth(u)) * mv, lift = stance ? 0 : Math.sin(u * Math.PI) * mv;
      const along = ca * dx + sa * dy, across = -sa * dx + ca * dy;   // across > 0: travel lies anticlockwise of the arm
      for (let k = 0; k < J; k++) {
        const f = k / (J - 1), q = i * J + k, root = k === 0 ? 1 : 0;
        const p = ph * a.rate - k * 0.55 + a.ph;
        const w1 = Math.sin(p), w2 = Math.sin(p * 0.63 + a.ph * 2.1 + k * 0.15), w3 = Math.sin(p * 1.9 - k * 0.3);
        // idle: an open, uneven basket
        let b = (root ? 0.28 : 0.02) + a.rest * (root ? 1 : 0.3) + w1 * amp * (0.5 + f) + (k > 5 ? 0.06 : 0);
        let s = w2 * samp * (0.4 + f) + a.rest * 0.25 + w3 * 0.03 * w.rage;
        if (k >= 1 && k <= 4) { b += a.twB * a.tw * 0.6; s += a.twS * a.tw * 0.6; }
        if (clench) { b += root ? 0.25 : 0.1 + (k > 4 ? 0.18 : 0); s *= 0.6; }
        if (stretch) { b = b * 0.45 - (root ? 0.1 : 0.02); s *= 1.3; }
        // swimming: arms swept back and sculling
        if (w.swim > 0.001) {
          const sb = root ? -0.75 : -0.06 + Math.sin(ph * 1.6 - k * 0.7 + a.ph) * 0.16;
          b = lerp(b, sb, w.swim); s = lerp(s, w2 * 0.12, w.swim);
        }
        // crawling: arched over the wall, tips planted
        if (w.crawl > 0.001) {
          let cb = k === 0 ? 0.55 + lift * T.crawlLiftRad : k < 3 ? -0.12 : k < 7 ? -0.2 + lift * 0.05 : 0.12;
          cb += w1 * 0.03 - along * reach * (root ? 0.25 : 0.03);
          const cs = (k < 5 ? across * reach * T.crawlReachRad * 0.55 : -across * reach * 0.06) + w2 * 0.05 + (k > 6 ? 0.1 * Math.sin(a.ph) : 0);
          b = lerp(b, cb, w.crawl); s = lerp(s, cs, w.crawl);
        }
        // lunge: flare back, then snap shut around the target
        if (wind > 0) { b = lerp(b, root ? -0.55 : -0.08 + (k > 6 ? 0.3 : 0), wind); s = lerp(s, 0, wind * 0.8); }
        if (strike > 0) { b = lerp(b, root ? 1.05 : k < 6 ? 0.06 : 0.28, strike); s = lerp(s, w3 * 0.04, strike); }
        if (this.stagger > 0) { b += this.stagger * (root ? -0.6 : 0.12 * Math.sin(t * 30 + i)); s += this.stagger * 0.15 * Math.sin(t * 23 + i * 2 + k); }
        if (w.seize > 0.001) { b += w.seize * 0.18 * Math.sin(t * 27 + i * 3 + k); s += w.seize * 0.12 * Math.sin(t * 21 + i); }
        // curled into a knot
        if (w.curl > 0.001) {
          const cb = (root ? 0.85 : 0.36 + 0.08 * a.curl) + w1 * 0.025 + (k > 6 ? a.twB * a.tw * 0.4 : 0);
          b = lerp(b, cb, w.curl); s = lerp(s, 0.07 * (i % 2 ? 1 : -1) + w2 * 0.02, w.curl);
        }
        // dead: a last spasm, then a slack, uneven crook
        if (w.dead > 0.001 || spasm > 0) {
          const db = (root ? 0.25 + a.curl * 0.5 : 0.1 + a.curl * 0.22 * f + (k > 5 ? 0.15 : 0)) + spasm * 0.35 * Math.sin(t * 34 + i * 5 + k * 0.8);
          const ds = (a.rest * 0.5 + Math.sin(i * 3.1 + k * 0.5) * 0.08) + spasm * 0.2 * Math.sin(t * 29 + i);
          const kk = Math.max(w.dead, spasm);
          b = lerp(b, db, kk); s = lerp(s, ds, kk);
        }
        tb[q] = b; ts[q] = s;
      }
    }
  }

  follow(dt, fresh, boost) {
    const { A, J, bend, sway, vb, vs, tb, ts } = this;
    if (fresh) { bend.set(tb); sway.set(ts); vb.fill(0); vs.fill(0); return; }
    if (dt <= 0) return;
    const n = Math.ceil(dt / T.maxStepS), h = Math.min(dt, 0.25) / n;
    for (let k = 0; k < J; k++) {
      const om = TAU * lerp(T.rootHz, T.tipHz, k / (J - 1)) * boost, K = om * om, C = 2 * T.damping * om;
      for (let i = 0; i < A; i++) {
        const q = i * J + k;
        for (let m = 0; m < n; m++) {
          // semi-implicit, stable for these stiffnesses
          vb[q] = (vb[q] + K * (tb[q] - bend[q]) * h) / (1 + C * h + K * h * h); bend[q] += vb[q] * h;
          vs[q] = (vs[q] + K * (ts[q] - sway[q]) * h) / (1 + C * h + K * h * h); sway[q] += vs[q] * h;
        }
      }
    }
  }
}
