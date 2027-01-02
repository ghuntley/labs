// How the dog and the ferret move. A pose is a handful of channels; legs reach for their feet by IK.
import { clamp, lerp, smooth, noise, damp } from './math.js';

export const BEAST = {
  blendSec: 0.22, moveInPerSec: 10, moveMinMps: 0.08, lookPerSec: 6,
  furStiff: 90, furDamp: 9, furLag: 0.012, furMaxM: 0.012,
};

// Distances are in hip heights, angles in radians. pitch > 0 tips the nose down, yaw > 0 turns left.
const CH = ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'arch', 'bend', 'twist', 'np', 'ny', 'hp', 'hy', 'hr', 'jaw', 'ear', 'earOut', 'tp', 'ty', 'curl', 'wag', 'wagHz', 'look', 'splay'];
const LEG = ['fx', 'fy', 'fz', 'fp', 'free'];
const I = Object.fromEntries(CH.map((c, i) => [c, i]));
const NL = LEG.length, N0 = CH.length, SIZE = N0 + 4 * NL;

export class BeastPose {
  constructor() { this.a = new Float32Array(SIZE); this.clear(); }
  clear() { this.a.fill(0); this.a[I.look] = 1; this.a[I.wagHz] = 2; return this; }
  set(o) { for (const k in o) this.a[I[k]] = o[k]; return this; }
  add(k, v) { this.a[I[k]] += v; return this; }
  get(k) { return this.a[I[k]]; }
  /** i: 0 front left, 1 front right, 2 hind left, 3 hind right. x outward, y up, z ahead. free carries the foot with the body. */
  leg(i, x = 0, y = 0, z = 0, p = 0, free = 0) { const o = N0 + i * NL, a = this.a; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = p; a[o + 4] = free; return this; }
  mix(b, w) { if (w <= 0) return this; for (let i = 0; i < SIZE; i++) this.a[i] += (b.a[i] - this.a[i]) * w; return this; }
  copy(b) { this.a.set(b.a); return this; }
}
export const chan = I;
export const legAt = i => N0 + i * NL;

const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const ss = (a, b, x) => smooth((x - a) / (b - a));
const pulse = (u, a, b, c, d) => ss(a, b, u) * (1 - ss(c, d, u));
const fract = x => x - Math.floor(x);

// Per species: stride and lift in hip heights, speeds in m/s, and how the tail and back are carried.
export const KIND = {
  dog: { stride: 1.5, runStride: 2.6, lift: 0.28, runFrom: 1.6, runFull: 2.8, maxHz: 5.5, flex: 0.12, bob: 0.05, wag: 0.35, wagHz: 3.2, sit: 0.62, drop: 0.5, lie: 0.58, pant: 0.12, hop: 0.75 },
  ferret: { stride: 1.5, runStride: 3.4, lift: 0.3, runFrom: 0.7, runFull: 1.5, maxHz: 6, flex: 0.55, bob: 0.1, wag: 0.12, wagHz: 1.2, sit: 1.15, drop: 0.42, lie: 0.42, pant: 0, hop: 1.3 },
};

function alive(P, t, K, s, k = 1) {
  const br = sin(t * 3.2);
  P.add('y', br * 0.006 * k).add('arch', br * 0.01);
  P.add('ny', noise(t * 0.45, s) * 0.45 * k).add('hy', noise(t * 0.6, s + 3) * 0.3 * k).add('hp', noise(t * 0.5, s + 5) * 0.12 * k);
  P.add('hr', noise(t * 0.3, s + 8) * 0.25 * k);
  const tw = fract(t * 0.37 + s * 0.1); P.add('ear', pulse(tw, 0.5, 0.52, 0.54, 0.6) * 0.4);
  P.set({ wag: K.wag, wagHz: K.wagHz });
  if (K.pant) P.add('jaw', K.pant + sin(t * 22) * 0.05);
  return P;
}

// Each move fills P at time t. All of them loop.
export const MOVES = {
  idle: { dur: 4, fn(P, t, K, s, id) {
    alive(P, t, K, s);
    if (id === 'ferret') { P.add('arch', 0.35).add('y', -0.05).add('bend', noise(t * 0.7, s + 1) * 0.5).add('hp', sin(t * 17) * 0.02).add('np', -0.1); }
    else P.add('x', noise(t * 0.3, s + 2) * 0.03);
  } },

  sit: { dur: 4, fn(P, t, K, s, id) {
    if (id === 'ferret') {
      // up on the haunches, paws tucked
      P.set({ y: -K.drop, z: -0.3, pitch: -K.sit, arch: 0.35, np: 0.45, hp: 0.4, tp: 1.0, curl: 0.25 });
      alive(P, t, K, s, 0.8);
      for (const i of [0, 1]) P.leg(i, -0.05, 0.05, 0.35 + sin(t * 2 + i) * 0.03, 0.6, 1);
      for (const i of [2, 3]) P.leg(i, 0.15, 0, 0.25, 0);
      return;
    }
    P.set({ y: -K.drop, z: 0.1, pitch: -K.sit, arch: 0.1, np: 0.25, hp: 0.3, tp: -1.3, curl: -0.35, splay: 0.5 });
    alive(P, t, K, s, 0.8); P.set({ wag: 0.2 });
    for (const i of [0, 1]) P.leg(i, -0.03, 0, -0.12, 0);
    for (const i of [2, 3]) P.leg(i, 0.12, -0.12, 0.55, -0.9);
  } },

  lie: { dur: 4, fn(P, t, K, s, id) {
    const br = sin(t * 1.8);
    if (id === 'ferret') {
      P.set({ y: -K.lie + br * 0.01, bend: 0.9, ny: 0.4, np: 0.3, hp: -0.1, hy: 0.3, hr: 0.25, ty: 0.6, tp: -0.1, wag: 0.03, wagHz: 0.5, look: 0.3, splay: 0.6 });
      for (const i of [0, 1]) P.leg(i, 0.1, 0.35, 0.6, 0, 1);
      for (const i of [2, 3]) P.leg(i, 0.2, 0.3, 0.3, 0, 1);
      return;
    }
    P.set({ y: -K.lie + br * 0.008, np: 0.35, hp: -0.3, tp: -1.5, ty: 0.5, curl: -0.4, wag: 0.08, wagHz: 1.5, look: 0.7, splay: 0.7 });
    P.add('ny', noise(t * 0.3, s) * 0.3).add('hr', noise(t * 0.25, s + 4) * 0.15);
    for (const i of [0, 1]) P.leg(i, 0.02, 0, 0.55, -0.3);
    for (const i of [2, 3]) P.leg(i, 0.2, -0.14, 0.4, -1.1);
  } },

  bark: { dur: 1.2, fn(P, t, K, s, id) {
    if (id === 'ferret') {
      // a hiss and a snap
      const u = fract(t / 1.2), w = pulse(u, 0.05, 0.25, 0.3, 0.38), k = pulse(u, 0.3, 0.38, 0.5, 0.8);
      P.set({ z: -0.3 * w + 0.6 * k, y: -0.1 * w + 0.15 * k, arch: 0.6 * w - 0.1 * k, pitch: -0.15 * k, np: 0.2 * w - 0.25 * k, hp: -0.2 * w - 0.1 * k, jaw: 0.5 * w + 0.6 * k, ear: 0.8, tp: 0.5, wag: 0.4, wagHz: 6, look: 0.5 });
      P.add('hy', sin(t * 40) * 0.04 * w);
      for (const i of [0, 1]) P.leg(i, 0.05, 0.3 * k, 0.5 * k, 0.3 * k);
      return;
    }
    // three yaps and a breath
    const u = fract(t / 1.2) * 4, n = Math.floor(u), v = fract(u);
    const on = n < 3 ? 1 : 0, pre = on * pulse(v, 0, 0.15, 0.18, 0.3), k = on * pulse(v, 0.18, 0.32, 0.45, 0.85);
    P.set({ y: -0.05 * pre + 0.06 * k, z: -0.04 * pre + 0.06 * k, pitch: 0.05 * pre - 0.1 * k, np: 0.1 * pre - 0.2 * k, hp: 0.1 * pre - 0.3 * k, jaw: 0.1 + 0.55 * k, ear: -0.1 + 0.3 * k, wag: 0.5, wagHz: 5, look: 0.8 });
    for (const i of [0, 1]) P.leg(i, 0.04, 0.08 * k, 0.05, 0.2 * k);
    for (const i of [2, 3]) P.leg(i, 0.06, 0, -0.05);
  } },

  hop: { dur: 0.8, fn(P, t, K, s, id) {
    const u = fract(t / 0.8), side = Math.floor(t / 0.8) % 2 ? 1 : -1;
    const crouch = pulse(u, 0, 0.15, 0.18, 0.28) + pulse(u, 0.72, 0.8, 0.82, 1) * 0.8;
    const a = clamp((u - 0.22) / 0.55, 0, 1), air = 4 * a * (1 - a), up = pulse(u, 0.2, 0.32, 0.65, 0.78);
    if (id === 'ferret') {
      // the sideways war dance
      P.set({ y: air * K.hop - crouch * 0.2, x: side * 0.5 * sin(u * Math.PI), yaw: side * 0.5 * air, arch: 0.9 * (0.5 + air * 0.5), bend: side * 0.6 * air, roll: side * 0.25 * air, np: -0.3, hp: -0.3 * air, jaw: 0.45, tp: 0.6, wag: 0.4, wagHz: 5, look: 0.2 });
      for (let i = 0; i < 4; i++) P.leg(i, 0.25 * up, 0.1 * up, (i < 2 ? 0.3 : -0.3) * up, 0.5 * up, up);
      return;
    }
    P.set({ y: air * K.hop - crouch * 0.18, pitch: -0.35 * sin(a * Math.PI * 1.3) * up + 0.1 * crouch, yaw: side * 0.25 * air, roll: side * 0.12 * air, np: -0.15 * up, hp: -0.1, jaw: 0.35 + 0.2 * air, ear: 0.5 * up, wag: 0.6, wagHz: 6, look: 0.3 });
    for (const i of [0, 1]) P.leg(i, 0.05, 0.35 * up, 0.2 * up, 1.0 * up, up);
    for (const i of [2, 3]) P.leg(i, 0.05, 0.05 * up, -0.3 * up, 0.8 * up, up);
  } },

  sniff: { dur: 3, fn(P, t, K, s, id) {
    const sweep = sin(t * TAU / 3), q = sin(t * 38) * pulse(fract(t * 1.1), 0, 0.1, 0.6, 0.7);
    const f = id === 'ferret';
    P.set({ y: f ? -0.05 : -0.08, pitch: f ? 0.08 : 0.14, arch: f ? 0.4 : 0.05, np: (f ? 0.55 : 1.0) + q * 0.02, hp: (f ? 0.1 : 0.15) + q * 0.05, ny: sweep * 0.5, hy: sweep * 0.25, bend: sweep * 0.15, x: sweep * 0.05, wag: K.wag * 0.8, wagHz: K.wagHz, look: 0, ear: -0.1 });
    P.leg(0, 0.03, 0, 0.12).leg(1, 0.03, 0, -0.05);
  } },

  shake: { dur: 1.6, fn(P, t, K, s) {
    // a twist that runs from the nose to the tail
    const u = fract(t / 1.6), e = d => pulse(u - d, 0.05, 0.15, 0.5, 0.7), w = d => sin((t - d) * TAU * 7) * e(d * 0.6);
    const all = pulse(u, 0, 0.1, 0.6, 0.8);
    P.set({ hr: w(0) * 0.7, ny: w(0.02) * 0.3, twist: w(0.05) * 0.6, roll: w(0.09) * 0.3, x: w(0.09) * 0.05, y: -0.08 * all, np: 0.15 * all, ear: 0.3 * all, earOut: 0.6 * all, ty: w(0.14) * 0.8, jaw: 0.15 * all, wag: 0, look: 0 });
    for (let i = 0; i < 4; i++) P.leg(i, 0.1 * all, 0, 0);
  } },

  flail: { dur: 1, fn(P, t, K, s, id) {
    const a = t * 15, f = id === 'ferret';
    P.set({ y: 0.1 + sin(a * 0.5) * 0.08, pitch: -0.25 + sin(a * 0.43) * 0.2, roll: sin(a * 0.37) * 0.35, yaw: sin(a * 0.29) * 0.3, bend: sin(a * 0.6) * (f ? 1.1 : 0.5), arch: sin(a * 0.5) * (f ? 0.6 : 0.2), twist: sin(a * 0.7) * 0.4,
      np: -0.3, ny: sin(a * 0.55 + 1) * 0.6, hp: -0.2 + sin(a) * 0.15, hr: sin(a * 0.8) * 0.3, jaw: 0.45 + sin(a * 0.9) * 0.2, ear: 0.8, earOut: 0.3, tp: 0.3, wag: 0.7, wagHz: 6, look: 0, splay: 0.4 });
    for (let i = 0; i < 4; i++) { const p = a * 1.3 + i * 1.9 + (i > 1 ? 1 : 0); P.leg(i, 0.25 + 0.15 * sin(p * 0.7), 0.3 + 0.25 * cos(p), 0.5 * sin(p) + (i < 2 ? 0.25 : -0.1), 0.4 * sin(p), 1); }
  } },

  held: { dur: 4, fn(P, t, K, s, id) {
    const sw = sin(t * 2.1);
    if (id === 'ferret') {
      // gripped about the middle, both ends hanging
      P.set({ y: 0.3, arch: 0.9, pitch: -0.1, bend: noise(t * 0.8, s) * 0.5, np: -0.4, hp: -0.2, tp: -0.6, curl: -0.1 });
      alive(P, t, K, s, 1.2); P.add('hp', sin(t * 15) * 0.02);
      for (let i = 0; i < 4; i++) P.leg(i, 0.05, 0.05, 0.12 * sin(t * 2.1 + i * 1.7) + (i < 2 ? 0.2 : 0.1), 0.9, 1);
      return;
    }
    P.set({ y: -0.25, pitch: -0.3, arch: 0.1, np: 0.1, hp: 0.15, tp: -0.9, curl: -0.25 });
    alive(P, t, K, s, 0.8);
    for (const i of [0, 1]) P.leg(i, 0, 0.2, 0.3 + sw * 0.03, 0.9, 1);
    for (const i of [2, 3]) P.leg(i, 0.08, 0.15, 0.3 - sw * 0.03, 0.5, 1);
  } },
};
export const beastMove = n => (MOVES[n] ? n : 'idle');

// Footfall offsets through the cycle: a trot, and a bound or gallop.
const TROT = [0, 0.5, 0.5, 0], GALLOP = [0.5, 0.62, 0, 0.1], BOUND = [0.5, 0.56, 0, 0.05];

/** Fills P with a gait. run 0..1, reach: ground covered per cycle in hip heights. */
export function gait(P, ph, run, reach, K, id) {
  const duty = lerp(0.6, id === 'ferret' ? 0.35 : 0.4, run), G = id === 'ferret' ? BOUND : GALLOP;
  const sweep = Math.min(reach * duty, lerp(0.9, 1.5, run));
  for (let i = 0; i < 4; i++) {
    const u = fract(ph + lerp(TROT[i], G[i], run));
    let z, y = 0, p = 0;
    if (u < duty) { const v = u / duty; z = lerp(0.5, -0.5, v) * sweep; p = ss(0.7, 1, v) * 0.4; }
    else { const v = (u - duty) / (1 - duty); z = lerp(-0.5, 0.5, smooth(v)) * sweep; y = sin(v * Math.PI) * K.lift * (1 + run * 0.6); p = sin(Math.min(1, v * 1.3) * Math.PI) * (i < 2 ? 1.1 : 0.7); }
    P.leg(i, 0, y, z, p);
  }
  const c = ph * TAU, flex = sin(c + 0.6);
  P.set({
    y: -0.06 - run * 0.04 + lerp(Math.abs(cos(c)) * K.bob, (0.5 + 0.5 * sin(c - 1.2)) * K.bob * 3, run),
    roll: sin(c) * 0.04 * (1 - run), bend: sin(c) * (id === 'ferret' ? 0.25 : 0.08) * (1 - run),
    pitch: run * sin(c + 2.2) * (0.06 + K.flex * 0.12) + 0.02,
    arch: (id === 'ferret' ? 0.3 : 0) + flex * K.flex * (0.25 + run * 0.75),
    np: (id === 'ferret' ? 0 : 0.12 + run * 0.15) - flex * K.flex * (0.25 + run * 0.75) * 0.8, hp: -0.08 - run * 0.1 + cos(c * 2) * 0.03,
    ear: run * 0.5, jaw: K.pant * (1 + run), wag: K.wag * (1 - run * 0.6), wagHz: K.wagHz, tp: id === 'ferret' ? 0.25 * run - flex * 0.2 * run : -0.3 * run, curl: -0.15 * run * (id === 'dog' ? 1 : 0), look: 0.4,
  });
  return P;
}

/** Blends moves and gait for one animal. */
export class BeastAnim {
  constructor(id, hip, seed = 1) {
    this.id = id; this.K = KIND[id] || KIND.dog; this.hip = hip; this.seed = seed;
    this.out = new BeastPose(); this.from = new BeastPose(); this.tmp = new BeastPose(); this.base = new BeastPose();
    this.t = 0; this.time = seed * 3.1; this.phase = 0; this.moveW = 0; this.fade = 1; this.fadeDur = 0; this.wagPh = 0; this.started = false;
    this.play('idle', 0);
  }
  play(name, fade = BEAST.blendSec, restart = false) {
    const n = beastMove(name);
    if (this.cur && this.cur.name === n && !restart) return;
    const m = MOVES[n];
    if (this.started && fade > 0) { this.from.copy(this.base); this.fade = 0; this.fadeDur = fade; } else this.fade = 1;
    this.cur = { name: n, mv: m, loop: true, dur: m.dur };
    this.t = n === 'idle' || n === 'sit' || n === 'lie' || n === 'held' ? this.time : 0;
  }
  update(dt, speed = 0, rate = 1, run = null) {
    const K = this.K, B = this.base;
    this.t += dt * rate; this.time += dt;
    B.clear(); this.cur.mv.fn(B, this.t, K, this.seed, this.id);
    if (this.fade < 1) { this.fade = Math.min(1, this.fade + dt / this.fadeDur); this.tmp.copy(this.from).mix(B, smooth(this.fade)); B.copy(this.tmp); }
    const moving = speed > BEAST.moveMinMps;
    this.moveW = this.started ? damp(this.moveW, moving ? 1 : 0, BEAST.moveInPerSec, dt) : moving ? 1 : 0;
    if (moving) this.sp = speed;
    const sp = this.sp || 0;
    this.out.copy(B);
    if (this.moveW > 0.005) {
      const r = run ?? ss(K.runFrom, K.runFull, sp);
      let reach = lerp(K.stride, K.runStride, r);
      const hz = Math.min(K.maxHz, sp / (reach * this.hip));
      reach = Math.max(reach, sp / Math.max(hz, 0.1) / this.hip);
      this.phase = fract(this.phase + dt * Math.max(hz, 1.2));
      this.out.mix(gait(this.tmp.clear(), this.phase, r, reach, K, this.id), this.moveW);
    }
    this.wagPh = (this.wagPh + dt * this.out.get('wagHz') * TAU) % (TAU * 64);
    this.started = true;
    return this.out;
  }
}
