// The chicken's motion: jerky glances, the head-bobbing walk, pecks and a startled flap.
import * as THREE from '../../vendor/three.js';
import { Controls, Limb, clamp, mix, smooth, env, wob, TAU, rnd } from './rig.js';
import { PT } from './tuning.js';

const D = {
  y: 0, z: 0, x: 0, pitch: 0, yaw: 0, roll: 0,
  np: 0, ny: 0, bob: 0, hp: 0, hy: 0, hr: 0, jaw: 0,
  tail: 0, ts: 0,
  wing: 0, beat: 0,                 // wing spread and stroke angle
  lz: 0, ly: 0, lp: 0, rz: 0, ry: 0, rp: 0,
  look: 1,
};
export const controls = new Controls(D);
export const runAt = PT.chickenRunAtMps;
const S = Math.sin;

export const GAITS = { walk: { stride: 0.16, duty: 0.6 }, run: { stride: 0.22, duty: 0.4 } };
for (const g of Object.values(GAITS)) g.cycle = g.stride / g.duty;

function step(c, l, ph, duty, stride, lift) {
  ph -= Math.floor(ph);
  if (ph < duty) { const u = ph / duty; c[l + 'z'] += mix(stride / 2, -stride / 2, u); c[l + 'p'] += smooth(0.8, 1, u) * 0.4; }
  else { const u = (ph - duty) / (1 - duty), e = u * u * (3 - 2 * u); c[l + 'z'] += mix(-stride / 2, stride / 2, e); c[l + 'y'] += S(Math.PI * u) * lift; c[l + 'p'] += 0.4 * (1 - u) + S(Math.PI * u) * 0.9; }
}

// Birds snap from one look to the next.
function glance(c, t, k = 1, every = 0.9) {
  const i = Math.floor(t / every), u = smooth(0, 0.09, t - i * every);
  const g = (j, s, a) => (rnd(j * 3.7 + s) - 0.5) * 2 * a;
  c.hy += mix(g(i - 1, 1, 1.0), g(i, 1, 1.0), u) * k;
  c.hp += mix(g(i - 1, 2, 0.2), g(i, 2, 0.2), u) * k;
  c.hr += mix(g(i - 1, 3, 0.3), g(i, 3, 0.3), u) * k;
}
function life(c, t) {
  c.y += S(t * 3) * 0.002; c.tail += S(t * 1.3) * 0.04; c.ts += wob(t, 2) * 0.08;
  const f = Math.floor(t / 5), u = t - f * 5; c.jaw = Math.max(c.jaw, env(u, 1, 1.06, 1.15, 1.22) * 0.5 + env(u, 1.3, 1.35, 1.42, 1.5) * 0.4);
}

export const CLIPS = {
  idle(c, t) {
    life(c, t); glance(c, t); c.ny = c.hy * 0.3; c.hy *= 0.7; c.rz = 0.02;
    // an occasional scratch with one foot
    const u = t % 7, k = env(u, 4, 4.2, 5, 5.2);
    c.lz += S(u * 14) * 0.05 * k; c.ly += Math.max(0, Math.cos(u * 14)) * 0.03 * k; c.pitch += 0.15 * k; c.np += 0.5 * k;
  },
  walk(c, t, s) {
    const { stride, duty } = GAITS.walk, w = s.ph * TAU;
    step(c, 'l', s.ph, duty, stride, 0.045); step(c, 'r', s.ph + 0.5, duty, stride, 0.045);
    // the head holds still in space, then thrusts forward, once per step
    const u = (s.ph * 2) % 1; c.bob = u < 0.7 ? mix(1, -1, u / 0.7) : mix(-1, 1, smooth(0.7, 1, u));
    c.y = -0.012 + S(w * 2) * 0.005; c.roll = S(w) * 0.07; c.yaw = S(w) * 0.06; c.pitch = 0.08; c.np = 0.15;
    c.ts = -S(w) * 0.15; c.tail = S(w * 2) * 0.06; c.look = 0.5;
  },
  run(c, t, s) {
    const { stride, duty } = GAITS.run, w = s.ph * TAU;
    step(c, 'l', s.ph, duty, stride, 0.06); step(c, 'r', s.ph + 0.5, duty, stride, 0.06);
    c.y = -0.02 + Math.abs(S(w)) * 0.015; c.pitch = 0.25; c.roll = S(w) * 0.1; c.np = 0.55; c.hp = -0.6; c.bob = S(w * 2) * 0.4;
    c.wing = 0.7; c.beat = 0.1 + S(t * 30) * 0.4; c.tail = 0.2; c.look = 0.2; c.jaw = 0.3;
  },
  peck(c, t) {
    life(c, t); c.look = 0;
    const u = (t % 1.2) / 1.2, n = Math.floor(t / 1.2);
    const hit = Math.max(env(u, 0.1, 0.18, 0.2, 0.32), env(u, 0.36, 0.44, 0.46, 0.58), rnd(n) > 0.4 ? env(u, 0.62, 0.7, 0.72, 0.86) : 0);
    c.pitch = 0.3 + 0.1 * hit; c.y = -0.025; c.np = 0.75 + 0.3 * hit; c.hp = 0.4 - 0.1 * hit;
    c.ny = (rnd(n * 1.3) - 0.5) * 0.7; c.jaw = 0.5 * hit; c.tail = 0.25 + 0.1 * hit; c.lz = 0.03; c.rz = -0.02;
  },
  flap(c, t) {
    const k = env(t, 0, 0.12, 1.05, 1.4), hop = S(Math.PI * clamp((t - 0.15) / 0.8));
    c.wing = k; c.beat = 0.25 + S(t * TAU * 6) * 0.75 * k;
    c.y = 0.16 * hop - 0.02 * env(t, 0, 0.08, 0.1, 0.18); c.pitch = -0.35 * k; c.np = -0.1 * k; c.hp = 0.3 * k;
    c.ly = c.ry = 0.15 * hop; c.lz = 0.02 * hop; c.rz = -0.03 * hop; c.lp = c.rp = 0.9 * hop;
    c.jaw = 0.8 * k; c.tail = -0.2 * k; c.roll = S(t * 9) * 0.08 * k; c.look = 0;
  },
};
export const fadeSec = (a, b) => (GAITS[a] || GAITS[b] ? 0.15 : 0.25);

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _t = V3(), _p = V3(), _q = new THREE.Quaternion(), _x = V3(1, 0, 0);

export class ChickenRig {
  constructor(rig) {
    this.rig = rig;
    this.sides = [['L', 1, 'l'], ['R', -1, 'r']].map(([sd, sg, k]) => ({ sd, sg, k, thigh: rig.get('thigh' + sd), leg: new Limb(rig, 'shin' + sd, 'shank' + sd, 'toe' + sd, V3(0, 0, -1)), wing: rig.get('wing' + sd) }));
  }
  pose(c, s) {
    const R = this.rig; R.reset();
    R.move('body', c.x, c.y, c.z); R.rot('body', c.pitch, c.yaw, c.roll);
    const ly = (s.lookY || 0) * c.look, lp = (s.lookP || 0) * c.look, b = c.bob * 0.22;
    // bobbing: the lower neck swings forward while the upper neck swings back, keeping the head level
    R.rot('neck', c.np * 0.45 + b, c.ny * 0.4 + ly * 0.2, 0);
    R.rot('neck1', c.np * 0.35 + b * 0.3, c.ny * 0.3 + ly * 0.2, 0);
    R.rot('neck2', c.np * 0.2 - b * 0.8, c.ny * 0.3 + ly * 0.2, 0);
    R.rot('head', c.hp - b * 0.5 + lp * 0.6, clamp(c.hy + ly * 0.4, -1.3, 1.3), c.hr);
    R.rot('jaw', clamp(c.jaw) * 0.4);
    R.rot('tail', c.tail, c.ts, 0);
    const w = clamp(c.wing);
    for (const L of this.sides) {
      R.rot('wing' + L.sd, 0.15 * w, L.sg * mix(1.4, 0.1, w), L.sg * mix(-1.2, c.beat, w));
      R.rot('wingtip' + L.sd, 0, L.sg * mix(1.2, 0, w), L.sg * c.beat * 0.4);
    }
    R.solve();
    for (const L of this.sides) {
      _t.copy(L.leg.c.at); _t.y += Math.max(0, c[L.k + 'y']); _t.z += c[L.k + 'z'];
      R.rot(L.thigh, -c.pitch * 0.7 - c[L.k + 'z'] * 2.5, 0, 0); R.fk(L.thigh);
      L.leg.solve(_t, _p.set(L.sg * 0.1, 0.1, -1));
      R.world(L.leg.c, _q.setFromAxisAngle(_x, c[L.k + 'p']));
    }
    R.apply();
    // folded wings are painted on the body; the feathered ones only appear when spread
    for (const L of this.sides) L.wing.o.scale.setScalar(Math.max(0.001, smooth(0, 0.5, w)));
  }
}
