// The baby's motion. He always sits or is held securely; every pose stays calm and gentle.
import * as THREE from '../../vendor/three.js';
import { Controls, Limb, frameRot, clamp, mix, smooth, env, wob, TAU, rnd } from './rig.js';

// Hand and foot targets are offsets in model space from the resting seated pose.
// For the right side x is mirrored, so +x is outward on both sides.
const D = {
  y: 0, lean: 0, sway: 0, twist: 0, breath: 0, np: 0, ny: 0, nr: 0,
  lx: 0, ly: 0, lz: 0, rx: 0, ry: 0, rz: 0,       // hands
  lw: 0, rw: 0, lpalm: 0, rpalm: 0, lgrip: 0.7, rgrip: 0.7,
  flx: 0, fly: 0, flz: 0, frx: 0, fry: 0, frz: 0, // feet
  dangle: 0,                                       // 0 seated with legs forward, 1 legs hanging from a carrier
  blink: 0, smile: 0.6, open: 0, frown: 0, look: 1, pupil: 0.45,
};
export const controls = new Controls(D);
const S = Math.sin, C = Math.cos;
const hands = (c, x, y, z) => { c.lx = c.rx = x; c.ly = c.ry = y; c.lz = c.rz = z; };

function life(c, t, k = 1) {
  c.breath = S(t * 2.6) * k;
  const b = Math.floor(t / 3.3), v = t - b * 3.3 - rnd(b) * 1.5;
  c.blink = Math.max(c.blink, env(v, 0.8, 0.87, 0.92, 1.05));
}
function glance(c, t, k = 1) {
  const i = Math.floor(t / 2.9), u = smooth(0, 0.6, t - i * 2.9), g = j => (rnd(j * 5.3) - 0.5) * 1.1;
  c.ny += mix(g(i - 1), g(i), u) * k; c.nr += mix(g(i + 20), g(i + 21), u) * 0.25 * k; c.np += mix(g(i + 40), g(i + 41), u) * 0.25 * k;
}
function base(c, s) {
  c.dangle = s.held ? 1 : 0;
  if (s.held) c.y = 0.02; // chin clear of the carrier's rim
  if (s.seated) { const h = s.a?.ride?.host?.model; c.lean = s.car || h === 'car_seat' ? -0.22 : -0.1; if (c.lean < -0.2) { c.flx = c.frx = -0.015; } }
}
function kick(c, t, f, a) { c.fly += Math.max(0, S(t * f)) * a; c.fry += Math.max(0, -S(t * f)) * a; c.flz += C(t * f) * a * 0.5; c.frz -= C(t * f) * a * 0.5; }

export const CLIPS = {
  idle(c, t, s) {
    base(c, s); life(c, t); glance(c, t);
    c.sway = wob(t * 0.6) * 0.04; c.ly = wob(t, 1) * 0.015; c.ry = wob(t, 2) * 0.015; c.lgrip = 0.7 + 0.25 * S(t * 1.3); c.rgrip = 0.7 + 0.25 * S(t * 1.1 + 1);
    kick(c, t, 2.2, 0.012);
    // now and then a hand drifts up toward the mouth
    const m = env(t % 11, 6, 7, 8.5, 9.5); c.rx -= 0.07 * m; c.ry += 0.1 * m * 1; c.rz -= 0.02 * m;
  },
  carried(c, t, s) {
    base(c, s); c.dangle = 1; life(c, t); glance(c, t, 1.1); c.smile = 0.65;
    // hands rest over the rim of the carrier
    hands(c, -0.05, 0.05, -0.01); c.ly += wob(t * 1.2, 3) * 0.012; c.ry += wob(t * 1.2, 4) * 0.012; c.lgrip = c.rgrip = 0.9; c.nr += 0.08;
    kick(c, t, 2.6, 0.015);
  },
  happy(c, t, s) {
    base(c, s); life(c, t);
    const w = t / 1.6 * TAU, b = Math.abs(S(w * 2));
    c.smile = 1; c.open = 0.55 + 0.35 * b; c.blink = Math.max(c.blink, 0.15);
    c.y += 0.006 * b; c.sway = S(w) * 0.06; c.nr = S(w) * 0.12; c.np = -0.08 + 0.05 * b;
    hands(c, 0.03, 0.07, -0.01); c.ly += S(w * 2) * 0.03; c.ry -= S(w * 2) * 0.03; c.lpalm = c.rpalm = 1; c.lgrip = c.rgrip = 0.15;
    kick(c, t, TAU / 0.8, 0.03);
  },
  sleep(c, t, s) {
    base(c, s); c.breath = S(t * TAU / 4) * 1.6; c.blink = 1; c.smile = 0.2; c.open = 0.12; c.look = 0;
    c.np = 0.28; c.nr = 0.22; c.ny = 0.2; c.lean -= 0.05; if (s.held) hands(c, -0.05, 0.04, -0.01); else hands(c, -0.03, -0.02, -0.01); c.lgrip = c.rgrip = 0.8;
    const f = Math.floor(t / 8); c.open += 0.15 * env(t - f * 8, 5, 5.3, 5.6, 6);
  },
  fuss(c, t, s) {
    base(c, s); life(c, t);
    const w = t / 1.4 * TAU;
    c.frown = 0.9; c.smile = 0; c.open = 0.45 + 0.25 * S(w); c.blink = Math.max(c.blink, 0.35); c.look = 0.3;
    c.twist = S(w) * 0.12; c.ny = S(w + 0.5) * 0.25; c.np = -0.1; c.sway = S(w) * 0.04;
    hands(c, -0.02, 0.06, 0); c.ly += S(w * 2) * 0.02; c.ry -= S(w * 2) * 0.02; c.lgrip = c.rgrip = 1;
    kick(c, t, TAU / 0.7, 0.025);
  },
  wave(c, t, s) {
    base(c, s); life(c, t); c.smile = 0.9; c.open = 0.3;
    const w = t / 1.2 * TAU;
    c.rx = 0.05 + S(w * 2) * 0.02; c.ry = 0.12; c.rz = -0.03; c.rpalm = 1; c.rw = S(w * 2) * 0.5; c.rgrip = 0;
    c.nr = -0.1; c.sway = 0.03; kick(c, t, 3, 0.012);
  },
  clap(c, t, s) {
    base(c, s); life(c, t); c.smile = 1; c.open = 0.4;
    const u = (t % 0.8) / 0.8, o = Math.pow(S(u * Math.PI), 0.8);
    hands(c, -0.085 + 0.05 * o, 0.05, 0.01); c.lpalm = c.rpalm = -1; c.lgrip = c.rgrip = 0.1;
    c.np = 0.05 * (1 - o); c.y += 0.004 * (1 - o);
  },
};
export const fadeSec = () => 0.35;

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const K = 1.12; // targets were authored for a slightly smaller figure
const _t = V3(), _p = V3(), _d = V3(), _n = V3(), _q = new THREE.Quaternion();

export class BabyRig {
  constructor(rig, cr) {
    this.rig = rig; this.cr = cr; const X = cr.X || {};
    this.sides = [['L', 1, 'l'], ['R', -1, 'r']].map(([sd, sg, k]) => {
      const arm = new Limb(rig, 'arm' + sd, 'fore' + sd, 'hand' + sd, V3(0, -0.3, -1));
      const leg = new Limb(rig, 'thigh' + sd, 'shin' + sd, 'foot' + sd, V3(0, 0, 1));
      const fing = rig.get('fing' + sd), hd = fing.rest.clone().normalize(), palm = V3(...(X.palm?.[sd] || [-sg, -0.5, 0]));
      palm.addScaledVector(hd, -palm.dot(hd)).normalize();
      return { sd, sg, k, arm, leg, fing, hd, palm, curl: V3().crossVectors(hd, palm).normalize() };
    });
    this.morphs = (cr.meshes || []).filter(m => m.morphTargetDictionary);
  }

  pose(c, s) {
    const R = this.rig; R.reset();
    const ly = (s.lookY || 0) * c.look * 0.7, lp = (s.lookP || 0) * c.look * 0.6;
    R.move('hips', 0, c.y, 0); R.rot('hips', c.lean * 0.6, 0, c.sway * 0.5);
    R.rot('spine', c.lean * 0.4 + 0.06, c.twist * 0.5, c.sway * 0.5); R.rot('chest', -c.breath * 0.015, c.twist * 0.5, 0);
    const np = clamp(c.np + lp - c.lean * 0.5, -0.5, 0.5), ny = clamp(c.ny + ly, -1.1, 1.1);
    R.rot('neck', np * 0.4, ny * 0.4, c.nr * 0.4); R.rot('head', np * 0.6, ny * 0.6, c.nr * 0.6);
    R.solve();
    const chest = R.get('chest'), hips = R.get('hips');
    for (const L of this.sides) {
      const { sg, k, arm, leg } = L;
      // hands rest in front of the tummy
      _t.set(sg * (0.1 + c[k + 'x']), 0.15 + c[k + 'y'], 0.115 + c[k + 'z']).multiplyScalar(K).sub(chest.at).applyQuaternion(chest.wq).add(chest.wp);
      _p.set(sg * 0.8, -0.6, -0.5).applyQuaternion(chest.wq);
      arm.solve(_t, _p);
      // orient the hand: palm down at rest, forward to wave, inward to clap
      const pm = c[k + 'palm'], fwd = clamp(pm), inw = clamp(-pm);
      _d.set(-sg * 0.5, -0.2, 1).lerp(_n.set(sg * 0.2, 1, 0.2), fwd).lerp(_n.set(-sg * 0.15, 0.6, 1), inw).normalize();
      _d.x += c[k + 'w'] * 0.6; _d.normalize();
      const nn = _p.set(-sg * 0.5, -1, 0).lerp(_n.set(0, 0, 1), fwd).lerp(_n.set(-sg, 0, 0), inw).normalize();
      _d.applyQuaternion(chest.wq); nn.applyQuaternion(chest.wq);
      R.world(arm.c, frameRot(_q, L.hd, L.palm, _d, nn));
      L.fing.q.setFromAxisAngle(L.curl, (c[k + 'grip'] - 0.4) * 1.1); R.fk(L.fing);

      // legs: splayed forward when seated, bent and hanging from the carrier's leg holes when carried
      const dg = clamp(c.dangle), f = 'f' + k;
      _t.set(sg * (mix(0.11, 0.1, dg) + c[f + 'x']), mix(0.04, -0.055, dg) + c[f + 'y'], mix(0.14, 0.09, dg) + c[f + 'z']);
      _t.y += c.y;
      _p.set(sg * mix(0.8, 0.7, dg), mix(0.7, 0.3, dg), mix(0.4, 1, dg));
      leg.solve(_t, _p);
      _q.setFromAxisAngle(_n.set(1, 0, 0), mix(-0.9, 0.15, dg)); _q.premultiply(hips.wq);
      R.world(leg.c, _q);
    }
    R.apply();
    for (const m of this.morphs) {
      const d = m.morphTargetDictionary, w = m.morphTargetInfluences;
      w[d.blink] = clamp(c.blink); w[d.smile] = clamp(c.smile); w[d.open] = clamp(c.open); w[d.frown] = clamp(c.frown);
    }
  }
}

// He never walks: being moved keeps whatever pose he has.
export const choose = (cr, a, want) => want;
