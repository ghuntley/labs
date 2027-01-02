// The tiger's motion. Clips write a handful of controls; the solver turns them into a skeleton pose
// with planted feet, a bending spine and a trailing tail.
import * as THREE from '../../vendor/three.js';
import { Controls, Limb, clamp, mix, smooth, env, wob, keys, TAU, rnd } from './rig.js';
import { PT } from './tuning.js';

const LEGS = ['fl', 'fr', 'hl', 'hr'];
const D = {
  x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0,      // hips offset and rotation
  arch: 0, bend: 0, twist: 0, breath: 0,            // spine
  np: 0.12, ny: 0, hp: -0.05, hy: 0, hr: 0,         // neck and head
  jaw: 0, snarl: 0, ears: 0, earL: 0, earR: 0, lids: 0.1, pupil: 0.4, tongue: 0,
  tl: 0.25, tc: 0.3, ts: 0, tsw: 0.15, tcurl: 0,    // tail lift, curl, side, sway, wrap
  look: 1, gait: 0,
};
for (const l of LEGS) Object.assign(D, { [l + 'x']: 0, [l + 'y']: 0, [l + 'z']: 0, [l + 'p']: 0, [l + 'a']: 0, [l + 'o']: 0, [l + 'w']: 0 });
// per leg: x y z offset of the paw, p paw pitch, a extra angle of the lower segment, o splay of the elbow/knee, w 1 = paw rides with the body
export const controls = new Controls(D);

const S = Math.sin, C = Math.cos;
const both = (c, k, f, v) => { c[k + 'l' + f] = v; c[k + 'r' + f] = v; };

// ------------------------------------------------------------------ poses
const STAND = { y: -0.02, np: 0.22, hp: -0.12, flz: 0.04, frz: -0.05, hlz: -0.03, hrz: 0.05 };
const SIT = { y: -0.5, z: 0.12, pitch: -0.72, arch: 0.28, np: 0.35, hp: 0.12, flz: -0.12, frz: -0.1, flx: -0.02, frx: 0.02, hlz: 0.62, hrz: 0.6, hlx: 0.07, hrx: -0.07, hla: 1.25, hra: 1.25, hlo: 0.5, hro: 0.5, tl: -0.2, tc: 0.1, tcurl: 1.6, tsw: 0.1 };
const LIE = { y: -0.5, z: 0.05, pitch: -0.06, arch: 0.05, roll: 0.12, np: -0.12, hp: 0.12, flz: 0.36, frz: 0.32, flx: -0.03, frx: 0.03, fla: 1.35, fra: 1.35, hlz: 0.42, hrz: 0.36, hlx: 0.16, hrx: -0.12, hla: 1.3, hra: 1.3, hlo: 0.8, hro: 0.7, tl: -0.5, tc: 0, tcurl: 1.8, tsw: 0.12 };
const SLEEP = { y: -0.55, x: -0.22, z: 0, pitch: 0, roll: 1.4, arch: 0.3, bend: 0.05, np: 0.2, ny: -0.12, hp: 0.1, hy: -0.1, hr: 0.1, lids: 1, ears: 0.3, jaw: 0.04, look: 0,
  flw: 1, frw: 1, hlw: 1, hrw: 1, flx: -0.08, fly: 0.14, flz: 0.2, fla: 0.3, flp: 0.5, frx: 0.06, fry: 0.1, frz: 0.3, fra: 0.2, frp: 0.4, hlx: -0.08, hly: 0.12, hlz: 0.2, hla: 0.3, hlp: 0.6, hrx: 0.06, hry: 0.08, hrz: 0.12, hra: 0.3, hrp: 0.6, tl: 0.9, tc: 0.3, ts: -0.4, tsw: 0 };
const CROUCH = { y: -0.2, z: -0.04, pitch: 0.06, arch: 0.12, np: 0.3, hp: -0.42, ears: 0.6, lids: 0, pupil: 0.8, flz: 0.12, frz: -0.08, flx: 0.03, frx: -0.03, hlz: 0.1, hrz: 0.02, hla: 0.3, hra: 0.3, tl: 0.75, tc: -0.1, tsw: 0.3 };
// folded up on the back seat of a car. Local -X points toward the windscreen.
const CAR = { y: -0.54, x: 0.05, z: 0.0, pitch: -0.08, yaw: 0.3, arch: 0.3, bend: -0.9, np: 0.05, ny: -0.7, hp: 0.1, hy: -0.4, flz: 0.0, frz: -0.05, flx: -0.2, frx: -0.22, fla: 1.3, fra: 1.3, hlz: 0.55, hrz: 0.5, hlx: 0.1, hrx: -0.05, hla: 1.3, hra: 1.3, hlo: 0.1, hro: 0.6, tl: -0.3, tc: 0, tcurl: -2.8, tsw: 0.05 };
const CARUP = { ...CAR, y: -0.44, z: -0.3, pitch: -0.62, arch: 0.35, bend: -0.8, np: 0.2, ny: -0.8, hp: -0.05, hy: -0.5, flz: -0.3, frz: -0.35, fly: 0.3, fry: 0.3, fla: 1.2, fra: 1.2, hlz: 0.25, hrz: 0.2 };
// sitting up lengthwise between the seats
const CARFWD = { ...SIT, y: -0.5, z: -0.15, pitch: -0.72, arch: 0.4, np: 0.4, hp: -0.1, flz: -0.25, frz: -0.25, fla: 0.4, fra: 0.4, hlz: 0.35, hrz: 0.35 };

function life(c, t, k = 1) {
  c.breath = S(t * 1.9) * k;
  c.y += S(t * 1.9) * 0.004 * k;
  // ear flicks and blinks
  const f = Math.floor(t / 3.1), u = t - f * 3.1, fl = env(u, 0.5, 0.58, 0.62, 0.8) * (rnd(f) > 0.4 ? 1 : 0);
  if (rnd(f + 9) > 0.5) c.earL += fl; else c.earR += fl;
  const b = Math.floor(t / 4.3), v = t - b * 4.3 - rnd(b) * 2;
  c.lids = Math.max(c.lids, env(v, 1, 1.08, 1.12, 1.28));
}
function glance(c, t, k = 1) {
  const i = Math.floor(t / 3.7), u = smooth(0, 0.7, t - i * 3.7);
  const g = j => (rnd(j * 3.1) - 0.5) * 1.3 * (rnd(j + 4) > 0.3 ? 1 : 0.2), h = j => (rnd(j * 7.7) - 0.5) * 0.25;
  const y = mix(g(i - 1), g(i), u) * k;
  c.ny += y * 0.5; c.hy += y * 0.5; c.hp += mix(h(i - 1), h(i), u) * k;
}

// One gait cycle. ph 0..1; duty = share of the cycle on the ground.
function step(c, l, ph, duty, stride, lift, o = {}) {
  ph -= Math.floor(ph);
  let z, y = 0, p = 0, a = 0;
  if (ph < duty) { const u = ph / duty; z = mix(stride / 2, -stride / 2, u); a = mix(0.2, -0.3, u) * (o.push ?? 1); p = smooth(0.75, 1, u) * 0.5; }
  else {
    const u = (ph - duty) / (1 - duty), e = u * u * (3 - 2 * u);
    z = mix(-stride / 2, stride / 2, e); y = S(Math.PI * Math.min(1, u * 1.1)) ** 1.2 * lift;
    p = 0.5 + S(Math.PI * u) * 0.7 - u * 0.5; a = mix(-0.3, 0.2, e) * (o.push ?? 1) - S(Math.PI * u) * (o.fold ?? 0.9);
  }
  c[l + 'z'] += z; c[l + 'y'] += Math.max(0, y); c[l + 'p'] += p; c[l + 'a'] += a;
}

export const GAITS = {
  walk: { stride: 0.62, duty: 0.64 },
  stalk: { stride: 0.42, duty: 0.72 },
  run: { stride: 0.95, duty: 0.36 },
};
for (const g of Object.values(GAITS)) g.cycle = g.stride / g.duty;

// ------------------------------------------------------------------ clips: (c, t, s) where s = { ph, speed, base, car }
export const CLIPS = {
  idle(c, t, s) {
    if (s.car) { c.set(s.across ? CARUP : CARFWD); life(c, t); glance(c, t, 0.4); return; }
    c.set(STAND); life(c, t); glance(c, t);
    c.x += S(t * 0.5) * 0.012; c.roll += S(t * 0.5) * 0.015;
    c.jaw = 0.04 + Math.max(0, S(t * 1.9)) * 0.03;
  },
  walk(c, t, s) {
    const { stride, duty } = GAITS.walk, ph = s.ph, w = ph * TAU;
    c.set({ y: -0.05, np: 0.3, hp: -0.2, tl: 0.45, tc: 0.35, tsw: 0.2 });
    step(c, 'hl', ph, duty, stride, 0.09, { fold: 0.4 }); step(c, 'fl', ph + 0.75, duty, stride, 0.11);
    step(c, 'hr', ph + 0.5, duty, stride, 0.09, { fold: 0.4 }); step(c, 'fr', ph + 0.25, duty, stride, 0.11);
    c.y += S(w * 2) * 0.012; c.roll = S(w) * 0.04; c.twist = -S(w) * 0.1; c.bend = S(w) * 0.08; c.x = S(w) * 0.015;
    c.pitch = S(w * 2 + 1) * 0.012; c.np += S(w * 2 + 2) * 0.03; c.ny = -S(w) * 0.06;
    c.ts = S(w) * 0.25; c.gait = 1;
  },
  stalk(c, t, s) {
    const { stride, duty } = GAITS.stalk, ph = s.ph, w = ph * TAU, k = s.moving;
    c.set(CROUCH); life(c, t, 0.6);
    if (k > 0.01) {
      for (const l of LEGS) c[l + 'z'] *= 1 - k;
      const st = stride * k;
      step(c, 'hl', ph, duty, st, 0.06 * k, { fold: 0.3 }); step(c, 'fl', ph + 0.75, duty, st, 0.07 * k, { fold: 0.7 });
      step(c, 'hr', ph + 0.5, duty, st, 0.06 * k, { fold: 0.3 }); step(c, 'fr', ph + 0.25, duty, st, 0.07 * k, { fold: 0.7 });
      c.roll = S(w) * 0.05 * k; c.twist = -S(w) * 0.14 * k; c.bend = S(w) * 0.1 * k; c.gait = k;
    } else {
      // coiled: weight shifts, haunches wiggle, lips curl
      c.x = S(t * 9) * 0.008 * env(t % 3, 0.5, 1, 2, 2.5); c.roll = S(t * 9) * 0.02; c.snarl = 0.5; c.jaw = 0.1; c.ears = 1; c.tsw = 0.5;
    }
  },
  run(c, t, s) {
    const { stride, duty } = GAITS.run, ph = s.ph, w = ph * TAU;
    c.set({ y: -0.1, np: 0.3, hp: -0.25, tl: 1.1, tc: 0.1, tsw: 0.1, ears: 0.6, jaw: 0.25, lids: 0, look: 0.4, flx: -0.03, frx: 0.03 });
    step(c, 'hl', ph, duty, stride, 0.2, { fold: 0.5, push: 1.5 }); step(c, 'hr', ph + 0.9, duty, stride, 0.2, { fold: 0.5, push: 1.5 });
    step(c, 'fl', ph + 0.5, duty, stride, 0.24, { fold: 1.2, push: 1.5 }); step(c, 'fr', ph + 0.4, duty, stride, 0.24, { fold: 1.2, push: 1.5 });
    c.flz += 0.08; c.frz += 0.08; c.hlz += 0.1; c.hrz += 0.1;
    c.arch = S(w + 0.6) * 0.32; c.pitch = S(w + 2.2) * 0.1; c.y += S(w * 2 + 0.5) * 0.03 + S(w) * 0.03;
    c.np -= c.pitch * 0.8 + c.arch * 0.5; c.tl += S(w + 1) * 0.25; c.gait = 1;
  },
  sit(c, t, s) { c.set(s.car ? (s.across ? CARUP : CARFWD) : SIT); life(c, t); glance(c, t, 0.8); },
  lie(c, t, s) { c.set(s.car ? (s.across ? CAR : CARFWD) : LIE); life(c, t); glance(c, t, s.car ? 0.3 : 0.7); c.lids = Math.max(c.lids, 0.2); },
  sleep(c, t, s) {
    if (s.car) c.set({ ...CAR, np: 0.3, hp: 0.15, hr: -0.3, lids: 1, ears: 0.3, look: 0, tsw: 0, jaw: 0.05 });
    else c.set(SLEEP);
    c.breath = S(t * 1.3) * 2.2; c.jaw += Math.max(0, S(t * 1.3)) * 0.05;
    const f = Math.floor(t / 5), u = t - f * 5; c.earL = env(u, 2, 2.1, 2.15, 2.4) * 0.8;
    c.flp += env(u, 3.5, 3.6, 3.7, 3.9) * 0.25 * (rnd(f) > 0.5 ? 1 : 0);
  },
  wake(c, t, s) {
    CLIPS.sleep(c, t, s);
    const mid = s.car ? CAR : LIE, end = s.car ? (s.across ? CARUP : CARFWD) : { ...Object.fromEntries(Object.keys(D).map(k => [k, D[k]])), ...STAND };
    const full = p => ({ ...Object.fromEntries(Object.keys(D).map(k => [k, D[k]])), ...p });
    c.lids = mix(1, 0.5, smooth(0.1, 0.5, t));
    c.toward(full(mid), smooth(0.3, 1.3, t));
    // a long yawn on the way up
    const y = env(t, 1.0, 1.5, 2.0, 2.4);
    c.toward(full(end), smooth(1.9, 2.9, t));
    c.jaw = mix(c.jaw, 1, y); c.hp -= 0.35 * y; c.lids = mix(c.lids, 0.9, y); c.tongue = y; c.ears = mix(c.ears, 0.8, y);
    c.hr += S(t * 22) * 0.25 * env(t, 2.5, 2.6, 2.8, 3.0);
  },
  roar(c, t, s) {
    CLIPS[s.base](c, s.bt, s);
    const pre = env(t, 0, 0.12, 0.14, 0.3), k = env(t, 0.08, 0.3, 1.5, 2.1), sh = S(t * 38) * 0.012 * k;
    const low = s.base === 'lie' || s.base === 'sit' || s.car;
    c.z -= 0.06 * pre - 0.08 * k * (low ? 0.3 : 1); c.y -= (low ? 0 : 0.07) * k;
    const keep = s.car && s.across ? 1 : 1 - k;
    c.np += (s.car ? 0.05 : 0.18) * k - 0.1 * pre; c.hp -= 0.32 * k; c.ny *= keep; c.hy = c.hy * keep + sh * 2; c.hr += sh;
    c.jaw = mix(c.jaw, 1 + sh * 3, k); c.snarl = Math.max(k, pre); c.ears = Math.max(c.ears, k); c.lids = mix(c.lids, 0.35, k); c.tongue = 0.5 * k; c.pupil = mix(c.pupil, 0.9, k);
    c.arch += 0.08 * k; c.tsw += 0.5 * k; c.breath = 2 * k;
    if (!low) { c.flx += 0.04 * k; c.frx -= 0.04 * k; c.flz += 0.1 * k; }
  },
  swipe(c, t, s) {
    CLIPS[s.base](c, s.bt, s);
    const wind = env(t, 0, 0.22, 0.26, 0.38), hit = env(t, 0.24, 0.38, 0.5, 0.95), up = env(t, 0.02, 0.2, 0.55, 0.95);
    c.pitch -= 0.22 * up; c.z += 0.18 * hit - 0.06 * wind; c.y += 0.06 * up; c.bend += 0.25 * wind - 0.3 * hit; c.twist += -0.2 * wind + 0.25 * hit;
    // right forepaw (-X) sweeps across to the left
    c.frw = up; c.fry = mix(c.fry, 0.55, up) - 0.25 * hit; c.frz = mix(c.frz, 0.25, wind) + 0.45 * hit; c.frx = -0.25 * wind + 0.4 * hit;
    c.frp = -0.6 * up; c.fra = 1.0 * up; c.fro = 0.6 * up;
    c.jaw = Math.max(c.jaw, 0.8 * up); c.snarl = up; c.ears = Math.max(c.ears, up); c.hp -= 0.1 * up; c.np -= 0.1 * up; c.tsw += 0.6 * up;
  },
  pounce(c, t, s) {
    c.set(CROUCH);
    const load = env(t, 0, 0.35, 0.4, 0.5), air = env(t, 0.42, 0.6, 0.85, 1.0), land = env(t, 0.9, 1.0, 1.1, 1.6);
    const arc = clamp((t - 0.45) / 0.55);
    c.y -= 0.08 * load; c.z -= 0.12 * load; c.x = S(t * 30) * 0.01 * load;
    c.y += S(arc * Math.PI) * 0.55 + 0.1 * air; c.z += 0.5 * S(arc * Math.PI) * 0.8 + 0.15 * land;
    c.pitch = keys([[0.3, 0.06], [0.55, -0.4], [0.8, 0], [1.0, 0.25], [1.5, 0.06]], t);
    c.arch = keys([[0.3, 0.25], [0.6, -0.2], [1.0, 0.15], [1.5, 0.12]], t);
    for (const l of LEGS) c[l + 'w'] = air;
    both(c, 'f', 'z', mix(0.1, 0.5, air)); both(c, 'f', 'y', 0.35 * air); both(c, 'f', 'p', -0.5 * air); both(c, 'f', 'a', 0.9 * air);
    c.flx += 0.08 * air; c.frx -= 0.08 * air;
    both(c, 'h', 'z', mix(0.05, -0.4, air)); both(c, 'h', 'y', 0.2 * air); both(c, 'h', 'p', 0.8 * air);
    c.jaw = 0.9 * Math.max(air, land * 0.8); c.snarl = Math.max(air, land, load * 0.5); c.ears = 1; c.tl = 0.75 + 0.5 * air; c.np -= 0.2 * air; c.hp += 0.3 * air;
  },
  eat(c, t, s) {
    c.set(s.car ? CAR : { ...LIE, np: 0.75, hp: 0.25, flx: 0.02, frx: -0.02, look: 0.2 });
    if (s.car) { c.np = 0.7; c.look = 0.2; }
    life(c, t);
    const u = (t % 1.6) / 1.6, bite = env(u, 0.05, 0.2, 0.3, 0.4), tug = env(u, 0.35, 0.5, 0.6, 0.8), chew = Math.max(0, S(t * 11)) * env(u, 0.7, 0.75, 0.95, 1);
    c.jaw = 0.6 * bite + 0.12 * tug + 0.3 * chew; c.snarl = 0.5 * bite + 0.4 * tug;
    c.np += 0.12 * bite - 0.25 * tug; c.hr = 0.45 * (bite + tug) * (Math.floor(t / 1.6) % 2 ? 1 : -1) + S(t * 25) * 0.05 * tug; c.hy = 0.15 * tug;
    c.z -= 0.03 * tug; c.lids = Math.max(c.lids, 0.3 * tug);
  },
  groom(c, t, s) {
    c.set(s.car ? CAR : LIE); life(c, t); c.look = 0;
    const lick = S(t * 7), wipe = env(t % 6, 3.6, 4.0, 5.0, 5.5);
    c.fly = 0.2 + 0.1 * wipe; c.flz = 0.5 - 0.04 * wipe; c.flx = -0.1; c.flp = -0.5; c.fla = 1.9; c.flo = 0.1;
    c.np = 0.3 - 0.1 * wipe; c.ny = 0.12; c.hp = 0.4 + lick * 0.08 - 0.15 * wipe; c.hy = 0.15; c.hr = -0.25 - 0.25 * wipe + S(t * 6) * 0.12 * wipe;
    c.jaw = 0.18 + 0.1 * lick; c.tongue = Math.max(0, lick) * (1 - wipe); c.lids = 0.6 + 0.4 * wipe;
  },
};

// Which resting pose an action plays over.
export const OVER = { roar: 1, swipe: 1 };
export const BASES = { idle: 1, sit: 1, lie: 1, stalk: 1, walk: 0, run: 0 };

// Where the tiger really sits inside a car, whatever offset it was mounted at.
// Returns a placement in car space: [x, y, z, turn, scale].
export function inCar(ride, seats) {
  const [r, , f] = ride.off, across = Math.abs(Math.sin(ride.turn || 0)) > 0.7;
  const rear = seats[seats.length - 1] || [0, 0.45, -1];
  if (across) { const sg = Math.sin(ride.turn) > 0 ? 1 : -1; return { across, x: 0, y: rear[1] + 0.04, z: rear[2] + 0.08, turn: sg * Math.PI / 2, mirror: sg < 0, scale: PT.tigerCarScale }; }
  return { across, x: -r * 0.5, y: rear[1] - 0.05, z: clamp(f, rear[2] + 0.1, rear[2] + 0.3), turn: 0, mirror: false, scale: PT.tigerCarScale };
}

// ------------------------------------------------------------------ solver
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _t = V3(), _w = V3(), _p = V3(), _d = V3(), _o = V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const X = V3(1, 0, 0), Y = V3(0, 1, 0);

export class TigerRig {
  constructor(rig) {
    this.rig = rig; this.legs = [];
    for (const [l, sd, sg] of [['fl', 'L', 1], ['fr', 'R', -1], ['hl', 'L', 1], ['hr', 'R', -1]]) {
      const front = l[0] === 'f';
      const [a, b, c, d] = front ? ['arm', 'fore', 'wrist', 'fpaw'] : ['thigh', 'shin', 'hock', 'hpaw'];
      const limb = new Limb(rig, a + sd, b + sd, c + sd, V3(0, 0, front ? -1 : 1));
      const paw = rig.get(d + sd), seg = paw.rest.clone();
      this.legs.push({ l, sd, sg, front, limb, paw, seg, len: seg.length(), host: rig.get(front ? 'chest2' : 'hips'), scap: front ? rig.get('scap' + sd) : null });
    }
    this.tail = []; for (let i = 0; rig.get('tail' + i); i++) this.tail.push(rig.get('tail' + i));
    // rest direction of each tail link
    this.tailDir = this.tail.map((b, i) => (i + 1 < this.tail.length ? this.tail[i + 1].rest.clone() : b.rest.clone()).normalize());
    this.tailLen = this.tail.map((b, i) => (this.tail[i + 1] || b).rest.length());
    this.lag = this.tail.map(() => V3()); this.fresh = true;
  }

  pose(c, s, dt) {
    const R = this.rig; R.reset();
    R.move('hips', c.x, c.y, c.z); R.rot('hips', c.pitch, c.yaw, c.roll);
    const br = c.breath * 0.006;
    for (const n of ['spine', 'chest', 'chest2']) R.rot(n, c.arch / 3 - br, c.bend / 3, c.twist / 3);
    const ly = (s.lookY || 0) * c.look, lp = (s.lookP || 0) * c.look;
    R.rot('neck', c.np * 0.5 + lp * 0.25 + br, c.ny * 0.5 + ly * 0.3, 0); R.rot('neck2', c.np * 0.5 + lp * 0.25, c.ny * 0.5 + ly * 0.3, c.hr * 0.3);
    R.rot('head', c.hp + lp * 0.5, c.hy + ly * 0.4, c.hr * 0.7);
    R.rot('jaw', mix(PT.tigerJawShut, PT.tigerJawOpen, clamp(c.jaw, 0, 1.1)));
    R.rot('tongue', -0.04 * c.tongue); R.rot('tongue2', 0.35 * c.tongue); R.move('tongue', 0, 0.002 * c.tongue, 0.025 * c.tongue);
    for (const [sd, sg, f] of [['L', 1, c.earL], ['R', -1, c.earR]]) {
      const e = clamp(c.ears + f * 0.6, 0, 1.2);
      R.rot('ear' + sd, -0.45 * e, sg * (0.7 * e + 0.25 * f), -sg * 0.2 * e);
      R.move('lip' + sd, sg * 0.005 * c.snarl, 0.026 * c.snarl, -0.01 * c.snarl);
    }
    R.solve();

    for (const L of this.legs) {
      const l = L.l, ox = c[l + 'x'], oy = c[l + 'y'], oz = c[l + 'z'], w = clamp(c[l + 'w']);
      // target on the ground, or carried with the body
      _t.copy(L.paw.at); _t.x += ox; _t.y += oy; _t.z += oz;
      if (w > 0) { _o.copy(_t).sub(L.host.at).applyQuaternion(L.host.wq).add(L.host.wp); _t.lerp(_o, w); }
      _q.identity().slerp(L.host.wq, w);
      if (L.scap) { // shoulder blade slides with the reach
        _o.copy(_t).sub(L.host.wp).applyQuaternion(_q2.copy(L.host.wq).invert());
        const reach = clamp((_o.z - (L.paw.at.z - L.host.at.z)) * 0.9, -0.35, 0.35);
        R.rot(L.scap, -reach * 0.8, 0, 0); R.move(L.scap.name, 0, c.gait * 0.02 * (1 - Math.abs(reach) * 3), 0); R.fk(L.scap);
      }
      R.fk(L.limb.a);
      // lower segment angle
      const S0 = L.limb.a.wp; _d.subVectors(_t, S0); const dist = _d.length(); _d.normalize();
      let ang = c[l + 'a'];
      if (!L.front) { // the hock folds as the hip drops
        const ext = clamp(dist / (L.limb.reach + L.len), 0.3, 1.1); ang += (1 - ext) * 1.2 - 0.1;
      }
      _w.copy(L.seg).applyAxisAngle(X, -ang);
      if (L.front && w < 0.5) { // keep the wrist roughly under the shoulder line
        const lean = clamp(Math.atan2(_d.z, -_d.y), -0.8, 0.8); _w.applyAxisAngle(X, -lean * 0.5 * (1 - clamp(ang)));
      }
      _w.applyQuaternion(_q);
      // stretch the lower segment toward the target when out of reach
      const over = dist - (L.limb.reach + L.len * 0.6);
      if (over > 0) _w.lerp(_o.copy(_d).multiplyScalar(L.len), clamp(over / (L.len * 0.5)) * 0.8).setLength(L.len);
      _t.y = Math.max(_t.y, 0.05);
      _o.subVectors(_t, _w);
      if (_o.y < 0.05) { // keep wrist and hock off the floor
        const dy = clamp(0.05 - _t.y, -L.len * 0.9, L.len * 0.9), h = Math.hypot(_w.x, _w.z) || 1, k = Math.sqrt(L.len * L.len - dy * dy) / h;
        _o.set(_t.x - _w.x * k, _t.y + dy, _t.z - (_w.z || -1e-3) * k);
      }
      _p.set(L.sg * (0.15 + c[l + 'o']), 0, L.front ? -1 : 1).applyQuaternion(L.host.wq);
      if (w < 1 && Math.abs(c.roll) < 0.6) _p.y *= 0.5;
      const end = L.limb.solve(_o, _p);
      R.aim(L.limb.c, L.seg, _d.subVectors(_t, end).lengthSq() > 1e-8 ? _d : _w, L.limb.b.wq);
      _q2.setFromAxisAngle(X, c[l + 'p']); _q.multiply(_q2);
      R.world(L.paw, _q);
    }
    this.poseTail(c, s, dt);
    R.apply();
  }

  poseTail(c, s, dt) {
    const R = this.rig, hips = R.get('hips'), n = this.tail.length;
    for (let i = 0; i < n; i++) {
      const b = this.tail[i], u = i / (n - 1); R.fk(b);
      // desired direction in hip space: angle below horizontal and heading
      const down = mix(1.25 - c.tl, 1.25 - c.tl - c.tc * 2.2, u * u * 0.8 + (i === 0 ? -0.2 : 0));
      const head = c.ts * (0.4 + u) + c.tcurl * (0.3 + u * 1.2) + S(s.time * 1.7 - i * 0.7) * c.tsw * (0.2 + u);
      _d.set(S(head) * C(down), -S(down), -C(head) * C(down)).applyQuaternion(hips.wq);
      if (i === 0) _d.lerp(_o.copy(this.tailDir[0]).applyQuaternion(hips.wq), 0.5).normalize();
      // follow-through
      const lag = this.lag[i];
      if (this.fresh || dt <= 0 && lag.lengthSq() === 0) lag.copy(_d); else lag.lerp(_d, 1 - Math.exp(-(16 - u * 11) * dt)).normalize();
      _d.copy(lag);
      const floor = 0.045 - (b.wp.y), len = this.tailLen[i];
      if (_d.y * len < floor) { _d.y = clamp(floor / len, -1, 1); const h = Math.hypot(_d.x, _d.z) || 1, k = Math.sqrt(1 - _d.y * _d.y) / h; _d.x *= k; _d.z *= k; }
      R.aim(b, this.tailDir[i], _d, b.p.wq);
    }
    this.fresh = false;
  }
}
