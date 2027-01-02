// Dragon: a spline neck that carries the head to its target, a trailing tail, folding wings and her own moves.
import * as THREE from '../vendor/three.module.min.js';
import { clamp, mix, follow } from '../engine/math.js';
import { H } from './moves.js';

const { S, C, TAU, sm, env, bump, strike, legs, leg, F, B, ALL, air, crouch } = H;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), q3 = Q(), e1 = new THREE.Euler(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

export const DRAGON = {
  headRate: 3.2, headTurnRate: 4, reachFrac: 0.97, gazeLean: 0.35, closeM: 14, closeGap: 5, minHeadY: 1.8,
  tailLag: 5, tailSway: 0.5, tailHz: 0.25, flapHz: 0.75, flapAmp: 0.75, wingRate: 3, blinkFlutterHz: 7,
};

// ---- moves. hx, hy, hz move the head in leg lengths on top of the shared channels.
const lie = (p, w = 1) => { p.y -= 0.55 * w; legs(p, F, 0.15 * w, 0, 0.45 * w, 0); legs(p, B, 0.3 * w, 0, 0.35 * w, 0.2 * w); p.hy2 -= 0.5 * w; p.hz += 0.3 * w; p.curl += 0.8 * w; };
const fly = (p, t, w = 1) => { air(p, w); p.wing = w; p.flap = w; legs(p, F, 0, 0.45 * w, -0.1 * w, 0.8 * w); legs(p, B, 0, 0.4 * w, -0.6 * w, 0.8 * w); p.hy2 -= 0.7 * w; p.hz += 0.6 * w; p.y += 0.06 * S(t * TAU * DRAGON.flapHz) * w; p.tp += 0.3 * w; };
const rear = (p, w = 1) => { p.pitch += 0.55 * w; p.y += 0.25 * w; p.z -= 0.2 * w; p.fFree = Math.max(p.fFree, w); legs(p, F, 0.15 * w, 0.3 * w, 0.3 * w, 0.5 * w); p.wing = Math.max(p.wing, w); p.wingUp += 0.4 * w; p.hy2 += 0.3 * w; };

const DMOVES = {
  idle: { loop: 1, f(p, u, t) { p.hp -= 0.15; p.hx += 0.08 * S(t * 0.5); p.hy2 += 0.05 * S(t * 0.7); p.hr += 0.05 * S(t * 0.4); } },
  walk: { loop: 1, gait: 'walk', f(p) { p.hy2 -= 0.3; p.hz += 0.3; } },
  run: { loop: 1, gait: 'gallop', f(p) { p.hy2 -= 0.6; p.hz += 0.5; p.wing = 0.3; } },
  gallop: { loop: 1, gait: 'gallop', f(p) { p.hy2 -= 0.6; p.hz += 0.5; p.wing = 0.3; } },
  prowl: { loop: 1, gait: 'sneak', face: 'sly', f(p, u, t) { p.y -= 0.2; p.hy2 -= 0.9; p.hz += 0.6; p.hx += 0.25 * S(t * 1.2); p.tw += 0.4; } },
  lurk: { loop: 1, face: 'sly', f(p, u, t) { p.y -= 0.25; p.hy2 -= 0.9; p.hz += 0.5; p.hx += 0.3 * S(t * 0.8); p.tw += 0.3; } },
  perch: { loop: 1, f(p) { p.pitch += 0.35; p.y -= 0.2; p.z -= 0.15; legs(p, B, 0.1, 0, 0.3); legs(p, F, 0, 0, -0.1); p.curl += 0.6; p.hy2 += 0.1; } },
  sit: { loop: 1, f(p) { p.pitch += 0.4; p.y -= 0.3; p.z -= 0.15; legs(p, B, 0.15, 0, 0.4); legs(p, F, 0.05, 0, -0.15); p.curl += 0.8; p.hy2 -= 0.2; } },
  lie: { loop: 1, f(p) { lie(p); } },
  lie_front: { loop: 1, f(p) { lie(p); p.hy2 -= 0.6; p.hz += 0.4; } },
  lounge: { loop: 1, face: 'smug', f(p, u, t) { lie(p); p.roll += 0.3; p.bend += 0.4; p.curl += 0.6; p.hx += 0.4; p.hr += 0.2; p.hy2 += 0.1 + 0.05 * S(t); leg(p, 'fL', 0.2, 0.3, 0.2, 0.6); } },
  sleep: { loop: 1, face: 'sleep', f(p) { lie(p); p.bend += 0.5; p.curl += 1.0; p.hy2 -= 0.75; p.hx += 0.9; p.hz -= 0.3; p.look = 0; p.breathe = 2.5; } },
  knocked_out: { loop: 1, face: 'sleep', f(p) { lie(p); p.roll += 0.5; p.hy2 -= 0.8; p.hz += 0.5; p.hx -= 0.5; p.look = 0; p.wing = 0.5; p.wingUp = -0.5; p.jaw = 0.3; } },
  stargaze: { loop: 1, f(p) { lie(p); p.hy2 += 0.6; p.hp += 0.6; } },
  cower: { loop: 1, face: 'fear', f(p) { crouch(p, 0.8); p.hz -= 0.5; p.hy2 -= 0.5; } },
  cower_low: { loop: 1, face: 'fear', f(p) { lie(p); p.hy2 -= 0.6; p.hz -= 0.4; } },
  guard: { loop: 1, face: 'angry', f(p, u, t) { p.y -= 0.15; p.hy2 -= 0.6; p.hz += 0.5; p.wing = 0.6; p.wingUp = 0.3; p.jaw = 0.2; p.tw += 0.5; } },
  angry: { loop: 1, face: 'angry', f(p, u, t) { p.hy2 -= 0.4; p.hz += 0.4; p.wing = 0.5; p.wingUp = 0.3; p.tw += 0.6; p.jaw = 0.15; } },
  sad: { loop: 1, face: 'sad', f(p) { p.hy2 -= 1.0; p.hz += 0.3; p.hp -= 0.3; p.curl += 0.5; } },
  cry: { loop: 1, face: 'cry', f(p, u, t) { lie(p, 0.8); p.hy2 -= 0.5 + 0.05 * S(t * 8); p.hp -= 0.3; } },
  swoon: { loop: 1, face: 'dreamy', f(p, u, t) { p.hx += 0.3 * S(t * 1.5); p.hr += 0.3 * S(t * 1.5); p.hy2 -= 0.3; p.tw += 0.3; } },
  talk: { loop: 1, f(p, u, t) { p.hx += 0.1 * S(t * 0.9); p.hy2 += 0.06 * S(t * 2.1); p.hr += 0.08 * S(t * 0.7); } },
  talk_big: { loop: 1, f(p, u, t) { p.hx += 0.25 * S(t * 1.4); p.hy2 += 0.15 * S(t * 2.5); p.wing = 0.4; p.hr += 0.15 * S(t * 2); } },
  cheer: { loop: 1, face: 'laugh', f(p, u, t) { rear(p, 0.6); p.flap = 0.5; p.jaw = 0.5; p.hx += 0.2 * S(t * 4); } },
  dance: { loop: 1, face: 'grin', f(p, u, t) { const b = t * 4; p.roll += 0.1 * S(b); p.bend += 0.3 * S(b); p.hx += 0.5 * S(b * 0.5); p.hy2 += 0.2 * S(b); p.wing = 0.7; p.flap = 0.4; p.flapRate = 1.5; p.tw += 1; } },
  dance2: { loop: 1, face: 'grin', f(p, u, t) { const b = t * 5; rear(p, 0.7); p.yaw += 0.3 * S(b * 0.5); p.hx += 0.3 * C(b); p.hy2 += 0.2 * S(b); p.flap = 0.5; } },
  dance3: { loop: 1, face: 'smug', f(p, u, t) { const b = t * 4; p.hx += 0.4 * C(b); p.hy2 += 0.3 * S(b) - 0.3; p.hz += 0.3 * S(b * 2); p.roll += 0.12 * C(b); p.tw += 1; } },
  carry: { loop: 1, f(p) { p.hy2 -= 0.2; p.hz += 0.3; p.jaw = 0.25; } },

  // flight
  fly: { loop: 1, f(p, u, t) { fly(p, t); } },
  glide: { loop: 1, f(p, u, t) { fly(p, t); p.flap = 0.08; p.wingUp = 0.15; p.roll += 0.06 * S(t * 0.7); } },
  hover: { loop: 1, f(p, u, t) { fly(p, t); p.pitch += 0.5; p.hy2 += 0.5; p.hz -= 0.5; legs(p, B, 0, -0.3, 0.5); legs(p, F, 0.1, -0.1, 0.4); p.flapRate = 1.25; p.y += 0.1 * S(t * TAU * DRAGON.flapHz * 1.25); } },
  takeoff: { hold: 1, f(p, u, t, c) { const pre = bump(u, 0, c.hit), w = sm(c.hit * 0.6, c.hit + 0.15, u); p.y -= 0.25 * pre; fly(p, t, w); p.wing = sm(0, c.hit * 0.7, u); p.wingUp = 0.6 * pre; p.pitch += 0.4 * bump(u, c.hit * 0.7, 1); p.y += 0.6 * sm(c.hit, 1, u); p.flapRate = 1.4; } },
  touchdown: { f(p, u, t, c) { const w = 1 - sm(c.hit * 0.8, c.hit + 0.1, u); fly(p, t, w); p.pitch += 0.45 * bump(u, 0, c.hit + 0.15); p.y += 0.6 * (1 - sm(0, c.hit, u)) - 0.2 * bump(u, c.hit, 1); legs(p, B, 0, -0.3 * w, 0.8 * w); p.wing = 1 - sm(c.hit, 1, u); p.flapRate = 1.3; } },
  fall: { loop: 1, face: 'fear', f(p, u, t) { fly(p, t); p.flapRate = 2; p.pitch -= 0.3; } },
  jump: { f(p, u, t) { const w = env(u); fly(p, t, w); p.pitch += 0.3 * w; } },
  leap: { f(p, u, t) { const w = env(u); fly(p, t, w); p.y += 0.3 * bump(u); } },
  gust: { face: 'determined', f(p, u, t, c) { const k = strike(u, c.hit); rear(p, 0.6 * env(u)); p.wing = env(u, 0.15, 0.2); p.wingUp = -k * 1.2; p.wingSweep = k; } },

  // fire and jaws
  roar: { face: 'roar', f(p, u, t, c) { const a = bump(u, 0, c.hit + 0.05), k = sm(c.hit * 0.6, c.hit, u) * (1 - sm(0.75, 1, u)); p.hz += 0.7 * k - 0.4 * a; p.hy2 += 0.3 * a - 0.5 * k; p.hp += 0.25 * k; p.jaw = k; p.hr += 0.06 * S(t * 30) * k; p.wing = Math.max(k, a * 0.5); p.wingUp = 0.4 * k; p.tw += 0.6 * k; } },
  inhale: { f(p, u) { const w = sm(0, 0.8, u) * (1 - 0.3 * sm(0.9, 1, u)); p.hz -= 0.6 * w; p.hy2 += 0.4 * w; p.pitch += 0.12 * w; p.puff = w; p.glow = 0.4 * w; p.wing = 0.4 * w; p.jaw = 0.2 * w; } },
  breathe: { face: 'roar', f(p, u, t, c) { const a = c.loop ? 0 : bump(u, 0, c.hit + 0.05), k = c.loop ? 1 : sm(c.hit * 0.7, c.hit, u) * (1 - sm(0.85, 1, u)); p.hz += 0.8 * k - 0.5 * a; p.hy2 += 0.4 * a - 0.5 * k; p.hx += 0.15 * S(t * 2) * k; p.jaw = k; p.glow = Math.max(k, a * 0.5); p.puff = a; p.wing = 0.5 * k; p.aim = k; } },
  smoke: { face: 'pucker', f(p, u, t, c) { const k = bump(u, c.hit - 0.2, c.hit + 0.4); p.hz += 0.3 * k; p.hp += 0.2 * k; p.glow = 0.3 * k; p.hr += 0.2 * env(u); } },
  bite: { face: 'angry', f(p, u, t, c) { const k = strike(u, c.hit); p.hz += 1.1 * k; p.hy2 -= 0.8 * Math.max(k, 0); p.z += 0.15 * k; p.jaw = u < c.hit ? sm(0, c.hit * 0.7, u) : 0.8 * (1 - sm(c.hit, c.hit + 0.08, u)); p.aim = Math.max(k, 0); p.snap = Math.max(k, 0); } },
  snatch: { f(p, u, t, c) { const k = strike(u, c.hit); p.hz += 1.0 * k; p.hy2 -= 1.0 * Math.max(k, 0) * (u < c.hit ? 1 : 1 - sm(c.hit, 1, u)); p.jaw = u < c.hit ? sm(0, c.hit * 0.7, u) : 0.3; p.aim = 1; p.snap = Math.max(k, 0); } },
  gulp: { f(p, u, t, c) { const up = bump(u, 0, 0.7); p.hy2 += 0.5 * up; p.hp += 0.9 * up; p.hz -= 0.3 * up; p.jaw = bump(u, 0, c.hit); p.puff = 0.5 * bump(u, 0.6, 1); } },
  tail_swipe: { face: 'angry', f(p, u, t, c) { const k = strike(u, c.hit); p.yaw += (k > 0 ? 1.6 * k : 0.8 * k); p.bend -= 0.5 * k; p.ty += 2.2 * k; p.tp += 0.5 * Math.abs(k); p.hx -= 0.6 * k; p.y -= 0.1; } },
  rear: { face: 'roar', f(p, u, t) { const w = env(u, 0.25, 0.3); rear(p, w); p.jaw = 0.7 * w; p.flap = 0.3 * w; } },
  slam: { face: 'effort', f(p, u, t, c) { const up = sm(0, c.hit * 0.7, u) * (1 - sm(c.hit * 0.8, c.hit, u)); rear(p, up); const d = bump(u, c.hit, 1); p.y -= 0.2 * d; p.hy2 -= 0.5 * d; } },
  swipe: { face: 'angry', f(p, u, t, c) { const k = strike(u, c.hit), w = env(u, 0.15, 0.3); p.pitch += 0.2 * w; leg(p, c.n % 2 ? 'fL' : 'fR', (0.4 - 0.6 * k) * w, 0.6 * w, (0.6 + 0.3 * k) * w, 0); p.z += 0.1 * k; } },
  headbutt: { f(p, u, t, c) { const k = strike(u, c.hit); p.hz += 1.0 * k; p.hy2 -= 0.6 * Math.abs(k); p.hp -= 0.4 * Math.max(k, 0); } },
  charge: { face: 'determined', f(p, u, t, c) { const k = strike(u, c.hit); p.z += 0.5 * Math.max(k, 0); p.hy2 -= 0.6 * Math.abs(k); p.hz += 0.5 * k; p.wing = 0.4 * Math.abs(k); } },
  buck: { f(p, u, t, c) { DMOVES.tail_swipe.f(p, u, t, c); } },
  kick: { f(p, u, t, c) { DMOVES.tail_swipe.f(p, u, t, c); } },
  hit: { face: 'pain', f(p, u) { const w = bump(u); p.hz -= 0.4 * w; p.hx += 0.3 * w; p.z -= 0.08 * w; } },
  hit_big: { face: 'pain', f(p, u, t) { const w = env(u, 0.1, 0.6); p.hz -= 0.6 * w; p.hx += 0.5 * S(t * 6) * w; p.z -= 0.2 * w; p.wing = 0.5 * w; } },
  knockdown: { hold: 1, face: 'pain', f(p, u, t) { const w = sm(0.1, 0.7, u); lie(p, w); p.roll += 0.5 * w; p.hy2 -= 0.8 * w; p.hx -= 0.5 * w; p.wing = 0.5 * w; p.wingUp = -0.5 * w; p.look = 1 - w; } },
  launched: { hold: 1, face: 'shock', f(p, u, t) { DMOVES.knockdown.f(p, u, t); } },
  faint: { hold: 1, face: 'sleep', f(p, u, t) { p.hr += 0.4 * bump(u, 0, 0.4); DMOVES.knockdown.f(p, u, t); } },
  flattened: { hold: 1, face: 'pain', f(p, u) { const w = sm(0, 0.2, u); lie(p, w); legs(p, ALL, 0.5 * w); p.hy2 -= 0.8 * w; p.hz += 0.5 * w; p.wing = w; p.wingUp = -0.4 * w; } },
  lie_down: { hold: 1, f(p, u) { lie(p, sm(0, 0.85, u)); } },
  get_up: { f(p, u) { lie(p, 1 - sm(0.1, 0.9, u)); } },
  wake: { f(p, u, t) { lie(p); const w = 1 - sm(0.2, 0.8, u); p.hy2 -= 0.7 * w; p.hx += 0.8 * w; p.jaw = 0.8 * bump(u, 0.5, 1); } },
  sit_down: { hold: 1, f(p, u) { const w = sm(0, 0.8, u); p.pitch += 0.4 * w; p.y -= 0.3 * w; legs(p, B, 0.15 * w, 0, 0.4 * w); p.curl += 0.8 * w; } },
  stand_up: { f(p, u) { DMOVES.sit_down.f(p, 1 - u); } },
  startle: { face: 'shock', f(p, u) { const w = env(u, 0.1, 0.5); p.hz -= 0.6 * w; p.hy2 += 0.3 * w; p.wing = 0.7 * w; p.jaw = 0.5 * w; } },
  recoil: { face: 'fear', f(p, u) { const w = env(u, 0.15, 0.5); p.hz -= 0.7 * w; p.z -= 0.15 * w; } },

  // affection
  flutter: { up: 1, face: 'love', f(p, u) { const w = env(u); p.hr += 0.3 * w; p.hy2 -= 0.4 * w; p.hz += 0.3 * w; p.hp -= 0.15 * w; p.flutter = w; } },
  purr: { up: 1, face: 'dreamy', f(p, u, t) { const w = env(u); p.hr += 0.25 * S(t * 3) * w; p.hx += 0.15 * S(t * 3) * w; p.hy2 -= 0.4 * w; p.y += 0.004 * S(t * 50) * w; p.tw += 0.4 * w; p.arch += 0.15 * w; } },
  whimper: { up: 1, face: 'sad', f(p, u, t) { const w = env(u); p.hy2 -= 0.8 * w; p.hp += 0.2 * w + 0.04 * S(t * 9) * w; p.jaw = 0.12 * w; p.ears -= w; } },
  nuzzle: { face: 'love', f(p, u, t) { const w = env(u); p.hz += 0.6 * w; p.hy2 -= 0.7 * w; p.hr += 0.35 * S(t * 4) * w; p.hx += 0.1 * S(t * 4) * w; p.aim = w; p.snap = 0.8 * w; } },
  lick: { face: 'smile', f(p, u, t) { const w = env(u); p.hz += 0.6 * w; p.hy2 -= 0.7 * w; p.hp += 0.3 * S(u * TAU * 2) * w; p.jaw = 0.5 * w; p.lick = w; p.aim = w; p.snap = 0.8 * w; } },
  hug: { face: 'love', f(p, u) { const w = env(u); p.wing = w; p.wingSweep = w; p.hy2 -= 0.6 * w; p.hz += 0.4 * w; p.hr += 0.3 * w; } },
  kiss_blow: { up: 1, face: 'pucker', f(p, u) { const w = env(u); p.hz += 0.5 * w; p.hy2 -= 0.5 * w; p.hr += 0.25 * w; } },
  use: { f(p, u, t, c) { const k = Math.max(0, strike(u, c.hit)); p.hz += 0.6 * k; p.hy2 -= 0.6 * k; p.aim = k; } },
  pick_up: { f(p, u) { const w = env(u, 0.35, 0.4); p.hy2 -= 1.6 * w; p.hz += 0.5 * w; p.hp -= 0.5 * w; p.jaw = 0.4 * bump(u, 0.2, 0.55); } },
  give: { f(p, u) { const w = env(u, 0.3, 0.3); p.hz += 0.6 * w; p.hy2 -= 0.6 * w; p.aim = w; } },
  bow: { f(p, u) { const w = env(u, 0.3, 0.3); p.hy2 -= 1.2 * w; p.hz += 0.4 * w; p.pitch -= 0.1 * w; p.wing = 0.6 * w; p.hp -= 0.3 * w; } },
  celebrate: { face: 'laugh', f(p, u, t) { const w = env(u); rear(p, 0.8 * w); p.flap = w; p.jaw = 0.6 * w; p.hx += 0.3 * S(t * 5) * w; } },
  stretch: { f(p, u) { const w = env(u, 0.3, 0.3); p.wing = w; p.wingUp = 0.5 * w; p.hz += 0.5 * w; p.hy2 -= 0.4 * w; p.jaw = 0.6 * w; } },
  look_around: { up: 1, f(p, u) { const w = env(u); p.hx += 0.8 * S(u * TAU) * w; p.hy += 0.6 * S(u * TAU) * w; } },
  shake_off: { f(p, u, t) { const w = env(u); p.twist += 0.25 * S(t * 14) * w; p.hr += 0.3 * S(t * 14) * w; p.wing = 0.3 * w; p.tw += w; } },
  tumble: { f(p, u, t) { DMOVES.hit_big.f(p, u, t); } },
  roll: { f(p, u, t) { const w = env(u); air(p, w); p.wing = w; p.roll += TAU * sm(0, 1, u); } },
  carried: { loop: 1, f(p) { lie(p, 0.5); } },
  ride: { loop: 1, f(p) { lie(p, 0.5); } },
};

// ---- kinematics helpers
const yv = V();
function frameQ(out, dir, up) {
  const z = t3.copy(dir).normalize(), x = t4.crossVectors(up, z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
  yv.crossVectors(z, x); return out.setFromRotationMatrix(m1.makeBasis(x, yv, z));
}
function bez(out, a, b, c, d, t) { const s = 1 - t, k0 = s * s * s, k1 = 3 * s * s * t, k2 = 3 * s * t * t, k3 = t * t * t; return out.set(a.x * k0 + b.x * k1 + c.x * k2 + d.x * k3, a.y * k0 + b.y * k1 + c.y * k2 + d.y * k3, a.z * k0 + b.z * k1 + c.z * k2 + d.z * k3); }

class DragonRig {
  constructor(an) {
    this.an = an; const R = this.R = an.rig, fig = this.fig = an.fig, J = fig.J;
    // neck
    this.nb = R.neck; const pts = [...R.neck.map(b => J[b.name]), J.head]; this.rest = pts;
    this.seg = pts.slice(1).map((p, i) => p.distanceTo(pts[i])); this.len = this.seg.reduce((a, b) => a + b, 0);
    this.restQ = this.seg.map((_, i) => frameQ(Q(), t1.subVectors(pts[i + 1], pts[i]), new THREE.Vector3(0, 0.3, -1)).invert());
    this.d0 = pts[1].clone().sub(pts[0]).normalize(); this.d1 = pts.at(-1).clone().sub(pts.at(-2)).normalize();
    this.P = pts.map(p => p.clone()); this.curve = Array.from({ length: 25 }, V); this.acc = new Float32Array(25);
    this.head = J.head.clone(); this.headQ = Q(); this.goal = V(); this.c1 = V(); this.c2 = V(); this.base = V(); this.fresh = true;
    this.mouth = new THREE.Vector3(...fig.meta.sockets.mouth.at);
    // tail
    this.tb = R.tail; const tp = [...R.tail.map(b => J[b.name]), J[R.tail.at(-1).name].clone().add(new THREE.Vector3(...R.meta.tailTip))];
    this.trest = tp; this.tseg = tp.slice(1).map((p, i) => p.distanceTo(tp[i])); this.tdir = tp.slice(1).map((p, i) => p.clone().sub(tp[i]).normalize());
    this.T = tp.map(p => p.clone()); this.TW = tp.map(p => p.clone());
    // wings
    const W = fig.meta.wing; this.wings = W ? ['L', 'R'].map((s, i) => {
      const k = i ? -1 : 1, b = n => fig.bones[n + s], j = n => J[n + s];
      const tips = W.tips.map(t => new THREE.Vector3(t[0] * k, t[1], t[2]));
      const up = new THREE.Vector3(0, 1, 0);
      const mk = (bone, dir) => ({ b: bone, inv: frameQ(Q(), dir, up).invert(), dir: dir.clone().normalize() });
      return { k, w1: mk(b('w1'), t1.subVectors(j('w2'), j('w1'))), w2: mk(b('w2'), t1.subVectors(j('w3'), j('w2'))), w3: b('w3'),
        f: tips.map((t, n) => ({ a: mk(b(`wf${n}a`), t1.subVectors(j(`wf${n}b`), j(`wf${n}a`))), b: b(`wf${n}b`) })) };
    }) : [];
    this.flapPh = 0; this.open = 0;
  }
  reset() { this.fresh = true; }

  toModel(out, g) { m2.copy(this.fig.root.matrixWorld).invert(); return out.set(g[0] ?? g.x, g[1] ?? g.y, g[2] ?? g.z).applyMatrix4(m2); }

  pre(P, a, dt) {
    this.a = a; this.dt = dt;
    const d = a.data || {};
    if (d.wings !== undefined && d.wings !== null) P.wing = +d.wings;
    if (a.held && (a.held.mouth || a.held.handR)) { P.jaw = Math.max(P.jaw, 0.25); }
    this.flapPh += dt * TAU * DRAGON.flapHz * P.flapRate;
    if (P.flap > 0.05) P.y += 0.05 * Math.sin(this.flapPh + 2) * P.flap;
  }

  neck(R, P) {
    const a = this.a, dt = this.dt, L = R.L, chest = this.nb[0].parent, cw = R.W.get(chest), d = a.data || {};
    const base = this.base.copy(this.fig.rest[this.nb[0].name]).applyQuaternion(cw).add(R.P.get(chest));
    // where the head wants to be
    const goal = this.goal.copy(this.fig.J.head).sub(this.rest[0]);
    const reach = P.reach * 0.4;
    goal.x += (P.hx + P.ny * 0.5) * L; goal.y += (P.hy2 + P.np * 0.6) * L; goal.z += (P.hz + reach - P.np * 0.2) * L;
    goal.applyQuaternion(cw).add(base);
    const g = a.gazePoint; let look = null;
    if (g) {
      look = this.toModel(this._look ||= V(), g);
      const to = t1.subVectors(look, base), dist = to.length();
      // lean toward nearby company so she can act at close range
      const lean = (d.lean ?? (dist < DRAGON.closeM ? 1 : DRAGON.gazeLean)) * clamp(P.look + P.aim);
      const want = t2.copy(look).addScaledVector(to.normalize(), -(d.gap ?? DRAGON.closeGap) * (1 - 0.55 * clamp(P.snap)));
      want.y = Math.max(want.y, look.y + 1.2);
      const k = clamp(Math.max(lean * (dist < DRAGON.closeM ? 0.85 : 0.5), P.aim * (0.4 + 0.6 * P.snap)));
      if (dist < DRAGON.closeM * 2.5 || P.aim > 0) { if (dist >= DRAGON.closeM && P.snap < 0.1) want.lerp(goal, 0.6); goal.lerp(want, k * (a.mode === 'fly' ? 0.3 : 1)); }
    }
    const ht = d.head || d.headAt;
    if (ht) { const w = Array.isArray(ht) ? ht : ht.eye || ht.pos; if (w) goal.copy(this.toModel(t1, w)); }
    if (P.plant > 0.5 && a.mode !== 'fly') goal.y = Math.max(goal.y, DRAGON.minHeadY);
    // keep within reach
    t1.subVectors(goal, base); let dist = t1.length(); const max = this.len * DRAGON.reachFrac, min = this.len * 0.35;
    if (dist > max || dist < min) goal.copy(base).addScaledVector(t1.normalize(), clamp(dist, min, max));
    const rate = DRAGON.headRate * (1 + 3 * clamp(P.snap + P.aim * 0.5)) * (d.headRate || 1);
    if (this.fresh) this.head.copy(goal); else { const k = 1 - Math.exp(-rate * dt); this.head.lerp(goal, k); }
    t1.subVectors(this.head, base); dist = t1.length(); if (dist > max) this.head.copy(base).addScaledVector(t1.normalize(), max);

    // head orientation
    const fwd = t2.set(0, -0.15, 1).applyQuaternion(cw);
    fwd.y *= 0.5; fwd.normalize();
    if (look && (P.look > 0.01 || P.aim > 0.01)) { t1.subVectors(look, this.head).normalize(); fwd.lerp(t1, clamp(Math.max(P.look, P.aim))).normalize(); }
    else if (P.plant > 0.5) { t1.subVectors(this.head, base); t1.y *= 0.3; if (t1.lengthSq() > 1e-4) fwd.lerp(t1.normalize(), 0.6).normalize(); }
    const yaw = Math.atan2(fwd.x, fwd.z) + P.hy * 0.8, pitch = clamp(Math.asin(clamp(fwd.y, -1, 1)) + P.hp * 0.8, -1.2, 1.2);
    q1.setFromEuler(e1.set(-pitch, yaw, P.hr + P.nr * 0.5, 'YXZ'));
    if (this.fresh) this.headQ.copy(q1); else this.headQ.slerp(q1, 1 - Math.exp(-DRAGON.headTurnRate * (1 + 2 * P.aim) * dt));

    // bezier through the slack
    const slack = Math.max(0, this.len - this.head.distanceTo(base)), h = this.len * 0.3 + slack * 0.9;
    const d0 = t1.copy(this.d0).applyQuaternion(cw); this.c1.copy(base).addScaledVector(d0, h);
    const back = t2.set(0, 0.25, -1).normalize().applyQuaternion(this.headQ); this.c2.copy(this.head).addScaledVector(back, h * 0.8);
    this.c2.y += slack * 0.5;
    let acc = 0; this.acc[0] = 0;
    for (let i = 0; i <= 24; i++) { bez(this.curve[i], base, this.c1, this.c2, this.head, i / 24); if (i) acc += this.curve[i].distanceTo(this.curve[i - 1]); this.acc[i] = acc; }
    let s = 0, ci = 1; this.P[0].copy(base);
    for (let i = 0; i < this.seg.length; i++) {
      s += this.seg[i] / this.len * acc; while (ci < 24 && this.acc[ci] < s) ci++;
      const f = clamp((s - this.acc[ci - 1]) / Math.max(1e-6, this.acc[ci] - this.acc[ci - 1])); this.P[i + 1].lerpVectors(this.curve[ci - 1], this.curve[ci], f);
    }
    const upv = (this._up ||= V()).set(0, 0.3, -1).applyQuaternion(cw);
    for (let i = 0; i < this.nb.length; i++) {
      const b = this.nb[i]; frameQ(q2, t1.subVectors(this.P[i + 1], this.P[i]), upv).multiply(this.restQ[i]);
      q2.slerp(this.headQ, (i / this.nb.length) ** 3 * 0.5);
      if (i > 0) { const par = this.nb[i - 1]; b.position.subVectors(this.P[i], R.P.get(par)).applyQuaternion(q3.copy(R.W.get(par)).invert()); }
      R.setWorld(b, q2);
    }
    const last = this.nb.at(-1); R.head.position.subVectors(this.P.at(-1), R.P.get(last)).applyQuaternion(q3.copy(R.W.get(last)).invert());
    R.setWorld(R.head, this.headQ);
    return true;
  }

  tail(R, P) {
    const dt = this.dt, n = this.tb.length, hw = R.W.get(R.hips), root = this.fig.root, t = this.an.t;
    const grounded = P.plant > 0.5 && this.a.mode !== 'fly';
    this.T[0].copy(this.fig.rest[this.tb[0].name]).applyQuaternion(hw).add(R.P.get(R.hips));
    m2.copy(root.matrixWorld).invert();
    let yaw = 0, pitch = 0; const sway = DRAGON.tailSway * 0.3 + P.tw * 0.5;
    for (let i = 0; i < n; i++) {
      const u = (i + 1) / n;
      yaw += (P.ty * 1.2 + P.curl * 2.6 + Math.sin(t * TAU * DRAGON.tailHz * (1 + P.tw * 2) - i * 0.5) * sway * 1.5) / n * (0.5 + u);
      pitch += (P.tp * 0.8) / n;
      const dir = t1.copy(this.tdir[i]);
      if (grounded) { dir.applyAxisAngle(UP, yaw); dir.y += pitch * 0.5 - (i < 4 ? 0.1 * P.curl : 0); dir.applyAxisAngle(UP, P.yaw); }
      else { dir.y = dir.y * 0.3 + pitch * 0.5 + Math.sin(t * 2 - i * 0.6) * 0.08; dir.applyAxisAngle(UP, yaw * 0.6).applyQuaternion(hw); }
      dir.normalize();
      const target = t2.copy(this.T[i]).addScaledVector(dir, this.tseg[i]);
      if (grounded) target.y = Math.max(target.y, mix(1.0, 0.15, u));
      // follow-through in world space
      const w = this.TW[i + 1];
      if (this.fresh) w.copy(target).applyMatrix4(root.matrixWorld);
      else {
        const cur = (this._c ||= V()).copy(w).applyMatrix4(m2);
        const k = 1 - Math.exp(-DRAGON.tailLag * mix(3, 0.6, u) * (1 + Math.abs(P.ty)) * dt);
        cur.lerp(target, k); target.copy(cur);
      }
      dir.subVectors(target, this.T[i]).normalize();
      this.T[i + 1].copy(this.T[i]).addScaledVector(dir, this.tseg[i]);
      if (grounded && this.T[i + 1].y < 0.1) this.T[i + 1].y = 0.1;
      w.copy(this.T[i + 1]).applyMatrix4(root.matrixWorld);
      // orientation
      const ref = (this._r ||= V()).copy(this.tdir[i]).applyQuaternion(hw);
      q2.setFromUnitVectors(ref, dir).multiply(hw);
      R.setWorld(this.tb[i], q2);
    }
    return true;
  }

  post(P, a, dt) {
    const R = this.R;
    this.open = this.fresh ? clamp(P.wing) : follow(this.open, clamp(P.wing), DRAGON.wingRate, dt);
    const o = this.open, fl = Math.sin(this.flapPh) * DRAGON.flapAmp * P.flap, lag = Math.sin(this.flapPh - 0.9) * P.flap;
    for (const W of this.wings) {
      const k = W.k, cw = R.W.get(W.w1.b.parent);
      const up = (this._wu ||= V());
      const set = (j, fold, spread, parentQ) => {
        const dir = (this._d ||= V()).set(mix(fold[0], spread[0], o) * k, mix(fold[1], spread[1], o), mix(fold[2], spread[2], o)).normalize();
        up.set(mix(-0.8, 0, o) * k, mix(0.6, 1, o), 0).normalize();
        const wq = frameQ(j.q ||= Q(), dir, up).multiply(j.inv).premultiply(cw);
        j.b.quaternion.copy(parentQ).invert().multiply(wq); return wq;
      };
      const lift = fl + P.wingUp * 0.8, sw = P.wingSweep;
      const s1 = W.w1.dir, s2 = W.w2.dir;
      const A = set(W.w1, [0.5, 0.4, -0.8], [Math.abs(s1.x), s1.y + lift, s1.z + sw * 0.6], cw);
      const Bq = set(W.w2, [0.05, 0.45, 1], [Math.abs(s2.x), s2.y + lift + lag * 0.4, s2.z + sw * 0.9], A);
      W.w3.quaternion.identity();
      W.f.forEach((f, i) => {
        const s = f.a.dir;
        set(f.a, [0.1 + i * 0.03, -0.3 - i * 0.1, -1], [Math.abs(s.x) * (1 - 0.3 * Math.max(0, -lag)), s.y + lift * 0.8 + lag * 0.6, s.z + sw * 0.8], Bq);
        f.b.quaternion.setFromEuler(e1.set(0, 0, k * (lag * 0.35 - (1 - o) * 0.1)));
      });
    }
    this.fig.U.uGlow.value = clamp(P.glow);
    // coy flutter
    if (P.flutter > 0.05) { const b = (0.5 + 0.5 * Math.sin(this.an.t * TAU * DRAGON.blinkFlutterHz * 0.5)) * P.flutter * 0.8; this.fig.face.extra.blinkL = this.fig.face.extra.blinkR = b; }
    else if (this.fig.face.extra.blinkL) this.fig.face.extra.blinkL = this.fig.face.extra.blinkR = 0;
    this.fresh = false;
  }
}

export const dragonStyle = {
  moves: DMOVES, speeds: [1.6, 3.2], maxHz: 1.8, maxSweep: 1.0, amp: 0.8, talk: 0.8, breathHz: 0.22, wagHz: 0.5, jaw: 0.8, stab: 0,
  gaits: {
    walk: { ph: [0.25, 0.75, 0, 0.5], duty: 0.65, stride: 1.3, lift: 0.18, bob: 0.03, rock: 0.02, nod: 0.05, sway: 0.05, curl: 0.5 },
    gallop: { ph: [0.5, 0.62, 0, 0.12], duty: 0.4, stride: 2.6, lift: 0.28, bob: 0.08, rock: 0.1, nod: 0.1, sway: 0.02, curl: 0.7, flex: 0.12 },
  },
  map: { sneak: 'prowl', tiptoe: 'prowl', lurk: 'lurk', glide: 'glide', hover: 'hover', hover_flap: 'hover', fly: 'fly', takeoff: 'takeoff', touchdown: 'touchdown',
    snatch: 'snatch', grab: 'snatch', smoke_ring: 'smoke', blow: 'smoke', cough: 'smoke', perch: 'perch', carry: 'carry', carry_walk: 'carry', bray: 'roar', search: 'prowl', kiss: 'nuzzle' },
  fidgets: ['look_around', 'stretch', 'shake_off', 'yawn'],
  def: () => ({ rest: { smile: 0.2 }, faces: {
    roar: { jawOpen: 1.1 }, love: { blush: 1, smile: 1, blink: 0.3 }, smug: { smileL: 1, smileR: 0.7, blink: 0.4 }, sly: { smileL: 1, smileR: 0.8 },
    smile: { smile: 1 }, grin: { upperUp: 0.8, lowerDown: 0.6 }, angry: { upperUp: 0.8, lowerDown: 0.6, frown: 0.8, jawOpen: 0.1 },
    sad: { frown: 1.1, browIn: 0.8, chinUp: 0 }, pucker: { pucker: 1.1 }, dreamy: { smile: 0.9 },
  } }),
  init(an) { const D = an.dragon = new DragonRig(an); an.neckSolver = (R, P) => D.neck(R, P); an.tailSolver = (R, P) => D.tail(R, P); const r = an.reset.bind(an); an.reset = () => { r(); D.reset(); }; },
  pre(an, P, a, dt) { an.dragon.pre(P, a, dt); },
  post(an, P, a, dt) { an.dragon.post(P, a, dt); },
};
