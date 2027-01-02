// Poses and moves for quadrupeds. Every shared move name maps to a four-legged equivalent.
import { MOVES } from '../core/ids.js';
import { clamp, lerp, easeOut, easeInOut } from '../core/math.js';
import { sin, cos, ease, seg, env, bump, frac, nz, TAU } from './pose.js';
import { ANIM as T } from './tuning.js';

const BODY = ['hx', 'hy', 'hz', 'pitch', 'yaw', 'roll', 'pivot', 'bend', 'twist', 'side', 'npitch', 'nyaw', 'nod', 'turn', 'tilt', 'earBack', 'earDown', 'earL', 'earR', 'tail', 'tailUp', 'jaw', 'look', 'level', 'squash', 'gait'];
const LEG = ['x', 'y', 'z', 'free', 'fold', 'toe'];
export const QC = {}, QL = {};
BODY.forEach((n, i) => (QC[n] = i)); LEG.forEach((n, i) => (QL[n] = i));
export const Q0 = BODY.length, QN = LEG.length, QSIZE = Q0 + 4 * QN;
const C = QC, UPPER = ['npitch', 'nyaw', 'nod', 'turn', 'tilt', 'earBack', 'earDown', 'earL', 'earR', 'tail', 'tailUp', 'jaw', 'look'].map(n => C[n]);

export function qmix(out, a, b, t, upper = false) {
  if (upper) { if (out !== a) out.set(a); for (const i of UPPER) out[i] = a[i] + (b[i] - a[i]) * t; return out; }
  for (let i = 0; i < QSIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  for (const i of [C.yaw, C.pitch, C.roll]) { const d = b[i] - a[i]; if (Math.abs(d) > Math.PI) { const w = Math.atan2(sin(d), cos(d)); out[i] = b[i] - w * (1 - t); } }
  return out;
}

// Lengths in leg lengths. Legs: 0 front left, 1 front right, 2 hind left, 3 hind right.
export class QPose {
  constructor(F, v) { this.F = F; this.v = v || new Float32Array(QSIZE); }
  copy(o) { this.v.set(o.v || o); return this; }
  rest() { this.v.fill(0); this.v[C.look] = 1; this.v[C.level] = 0.6; this.v[C.gait] = 1; return this; }
  set(n, x) { this.v[C[n]] = x; return this; }
  add(n, x) { this.v[C[n]] += x; return this; }
  move(x = 0, y = 0, z = 0) { const v = this.v; v[C.hx] = x; v[C.hy] = y; v[C.hz] = z; return this; }
  // pitch + nose down. pivot -1 turns about the hind feet, 1 about the fore feet.
  rot(pitch = 0, yaw = 0, roll = 0, pivot = 0) { const v = this.v; v[C.pitch] = pitch; v[C.yaw] = yaw; v[C.roll] = roll; v[C.pivot] = pivot; return this; }
  spine(bend = 0, twist = 0, side = 0) { const v = this.v; v[C.bend] = bend; v[C.twist] = twist; v[C.side] = side; return this; }
  neck(pitch = 0, yaw = 0) { this.v[C.npitch] = pitch; this.v[C.nyaw] = yaw; return this; }
  head(nod = 0, turn = 0, tilt = 0) { const v = this.v; v[C.nod] = nod; v[C.turn] = turn; v[C.tilt] = tilt; return this; }
  ears(back = 0, down = 0) { this.v[C.earBack] = back; this.v[C.earDown] = down; return this; }
  tail(sway = 0, up = 0) { this.v[C.tail] = sway; this.v[C.tailUp] = up; return this; }
  jaw(x) { this.v[C.jaw] = x; return this; }
  look(x) { this.v[C.look] = x; return this; }
  // Hoof offset: outward, up, forward.
  leg(i, out = 0, up = 0, fwd = 0, free = 0, fold = 0) { const o = Q0 + i * QN, v = this.v; v[o] = out; v[o + 1] = up; v[o + 2] = fwd; v[o + 3] = free; v[o + 4] = fold; v[o + 5] = 0; return this; }
  fore(out, up, fwd, free, fold) { return this.leg(0, out, up, fwd, free, fold).leg(1, out, up, fwd, free, fold); }
  hind(out, up, fwd, free, fold) { return this.leg(2, out, up, fwd, free, fold).leg(3, out, up, fwd, free, fold); }
  // Put a hoof at a point in model metres.
  legAt(i, x, y, z, fold = 0) { const g = this.F.legs[i], L = this.F.leg; return this.leg(i, (g.s * x - g.s * g.rest.x) / L, (y - g.rest.y) / L, (z - g.rest.z) / L, 0, fold); }
  // Height of the body's middle in metres.
  height(y) { this.v[C.hy] = (y - this.F.mid.y) / this.F.leg; return this; }
  still() { this.v[C.gait] = 0; return this; }
}

const face = (c, f, w = 0.9) => { c.over = f; c.overW = w; };
const breathe = (P, t, k = 1) => { P.add('bend', sin(t * 1.8) * 0.015 * k); P.add('npitch', sin(t * 1.8) * 0.02 * k); };

export function quadIdle(P, t, c) {
  breathe(P, t);
  // Weight drifts from side to side and settles.
  const w = Math.tanh(sin(t * 0.45 + c.seed) * 2) * 0.8 + sin(t * 0.9 + c.seed) * 0.2;
  P.add('hx', w * 0.03); P.add('roll', w * 0.02); P.add('hz', sin(t * 0.31 + c.seed * 2) * 0.015);
  P.add('turn', nz(t * 0.3, c.seed) * 0.1); P.add('nod', nz(t * 0.25, c.seed + 1) * 0.05); P.add('tilt', -w * 0.03);
  if (c.kind) { P.add('npitch', c.kind.neck * 0.6); P.add('nod', c.kind.chin * 0.6); }
  P.tail(sin(t * 1.3 + c.seed) * 0.15 * Math.max(0, sin(t * 0.4)), 0);
  // Now and then an ear flicks or a hoof paws.
  const f = frac((t + c.seed) / 7); if (f < 0.06) P.set(c.v % 2 ? 'earL' : 'earR', bump(f, 0, 0.06) * 0.5);
}

// ------------------------------------------------------------ shared shapes
function rearUp(P, k, t = 0) {
  P.rot(-0.8 * k, 0, 0, -1); P.move(0, -0.05 * k, 0);
  const w = sin(t * 12);
  P.leg(0, 0.05, 0.45 * k, 0.35 * k + w * 0.12 * k, k, 0.8 * k).leg(1, 0.05, 0.4 * k, 0.3 * k - w * 0.12 * k, k, 0.8 * k);
  P.neck(0.2 * k); P.head(0.1 * k); P.set('level', 0.6 + 0.2 * k); P.tail(0, 0.4 * k); P.still();
}
function buckUp(P, k) {
  P.rot(0.4 * k, 0, 0, 1); P.hind(0.08, 0.55 * k, -0.8 * k, k, 0.2 * k); P.neck(0.35 * k); P.head(0.1 * k); P.ears(0.6 * k); P.tail(0, 0.6 * k); P.spine(0.15 * k); P.still();
}
// Sitting on the haunches.
function sit(P, seat = 0) {
  const F = P.F, L = F.leg, y = seat + F.girth * 0.9, a = clamp(Math.asin(clamp((F.mid.y - F.girth * 0.9) / F.len, 0.2, 0.85)), 0.5, 0.95);
  const sh = F.len * 0.35; P.rot(-a); P.height(y + F.len * 0.5 * sin(a)); P.v[C.hz] = sh / L;
  const hz = F.mid.z + sh - F.len * 0.5 * cos(a), fz = F.mid.z + sh + F.len * 0.5 * cos(a);
  for (const i of [2, 3]) P.legAt(i, F.legs[i].s * (F.girth * 0.85), seat + F.legs[i].rest.y, hz + L * 0.6, -0.8);
  for (const i of [0, 1]) P.legAt(i, F.legs[i].rest.x, seat + F.legs[i].rest.y, fz + L * 0.12);
  P.set('level', 0.9); P.tail(0.3, 0.5); P.still();
}
// Lounging upright like a person in a chair.
function lounge(P, seat) {
  const F = P.F;
  P.rot(-0.95); P.height(seat + F.girth * 0.4 + F.len * 0.4); P.v[C.hz] = 0.15;
  P.hind(0.2, 0.2, 0.45, 1, 0); P.fore(0.25, 0.5, 0.2, 1, 0.6); P.set('level', 1); P.neck(0.1); P.still();
}
// Lying on the side.
function lieSide(P, k = 1) {
  const F = P.F;
  P.rot(0, 0, 1.45 * k); P.height(lerp(F.mid.y, F.girth * 0.95, k));
  P.leg(0, 0, 0.2, 0.3, 1, 0.4).leg(1, 0, 0.1, 0.15, 1, 0.3).leg(2, 0, 0.2, -0.1, 1, 0.3).leg(3, 0, 0.1, -0.2, 1, 0.3);
  P.neck(0.35); P.set('level', 0); P.look(0); P.ears(0.2, 0.4); P.still();
}
// Lying with the legs folded under.
function lieDown(P) {
  const F = P.F; P.height(F.girth * 1.05);
  P.fore(0.02, 0, 0.1, 0, 1); P.hind(0.2, 0, 0.35, 0, 0.6);
  for (let i = 0; i < 4; i++) P.v[Q0 + i * QN + 1] = 0.05;
  P.still();
}
function low(P, k = 1) { P.move(0, -0.3 * k, 0); P.fore(0.08, 0, 0.1); P.hind(0.08, 0, 0.05); P.neck(0.4 * k); P.ears(0.7 * k, 0.2); P.tail(0, -0.4 * k); }
function air(P, k = 1, up = 0) { P.fore(0.05, 0.45 * k, 0.35 * k, 1, 0.9 * k); P.hind(0.08, 0.3 * k, -0.5 * k, 1, 0.4 * k); P.rot(-0.2 * up); P.tail(0, 0.6); P.still(); }
function dangle(P, t, k = 1) {
  P.rot(-1.1 * k); const w = sin(t * 2), F = P.F;
  for (const i of [2, 3]) P.legAt(i, F.legs[i].rest.x * 1.2, F.mid.y - F.len * 0.45 - F.leg * 0.8, F.mid.z - 0.1 * F.leg + (i === 2 ? w : -w) * 0.08 * F.leg, 0.6);
  P.fore(0.15, 0.4, 0.4, 1, 0.6);
  P.set('level', 0.9); P.still();
}
function shackled(P, t, k = 0) {
  // Forelegs held at fixed points either side, matching the prison chains.
  const F = P.F, x = F.H * 0.39, y = F.H * 0.854, w = sin(t * (k ? 11 : 1.6));
  P.rot(-1.35, 0, w * 0.05 * k); const my = y - F.len * 0.5 - F.leg * 0.5; P.height(my); P.v[C.hz] = -F.mid.z / F.leg - 0.2;
  P.legAt(0, x, y, 0.02 * F.H, -1).legAt(1, -x, y, 0.02 * F.H, -1);
  const hy = my - F.len * 0.5 - F.leg * 0.8, sw = (0.06 + 0.3 * k) * F.leg;
  P.legAt(2, F.legs[2].rest.x * 1.5, hy, 0.15 * F.leg + w * sw, 0.6).legAt(3, F.legs[3].rest.x * 1.5, hy, 0.15 * F.leg - w * sw, 0.6);
  P.set('level', 1); P.neck(0.45); P.spine(0, 0, w * 0.15 * k); P.head(0.05, w * 0.4 * k, 0); P.still();
}
function fight(P, t, c) {
  const b = sin(t * 7), s = sin(t * 3.5), f = frac((t + (c?.seed || 0)) / 2.6), paw = bump(f, 0, 0.3);
  P.move(s * 0.04, -0.12 + b * 0.025, b * 0.02); P.rot(b * 0.02, 0, s * 0.03); P.fore(0.1, 0, 0.12); P.hind(0.1, 0, -0.1);
  P.leg(1, 0.1, paw * 0.16, 0.12 + sin(t * 14) * 0.14 * paw, 0, paw * 0.5);
  P.neck(0.3 + b * 0.04, -s * 0.06); P.head(-0.15 + b * 0.03); P.ears(0.7); P.tail(sin(t * 5) * 0.35, 0.3);
}
let ALT;
function dance(P, t, c) {
  const n = Math.floor(c.beat / 8), w = (c.beat - n * 8) / 1.2;
  if (w >= 1 || n < 1) return groove(P, t, c, (n + c.v) % 3);
  ALT ||= new QPose(P.F); ALT.F = P.F; ALT.copy(P);
  groove(ALT, t, c, (n - 1 + c.v) % 3); groove(P, t, c, (n + c.v) % 3); qmix(P.v, ALT.v, P.v, ease(w));
}
function groove(P, t, c, part, k = 1) {
  const b = c.beat, s = sin(b * Math.PI), h = Math.abs(cos(b * Math.PI));
  if (part === 1) { rearUp(P, 0.75, t * 0.6); P.add('roll', s * 0.12); P.add('hy', h * 0.06); P.head(h * 0.2, s * 0.3, s * 0.2); }
  else if (part === 2) { P.move(s * 0.12 * k, -0.08 + h * 0.08, 0); P.spine(0, s * 0.25, s * 0.15); P.leg(0, 0.05, Math.max(0, s) * 0.3, 0.15, 0, 0.5).leg(1, 0.05, Math.max(0, -s) * 0.3, 0.15, 0, 0.5); P.neck(-0.1, -s * 0.3); P.head(h * 0.25, 0, s * 0.25); }
  else { P.move(0, -0.1 + h * 0.12 * k, 0); P.rot(s * 0.12 * k); P.spine(0, 0, s * 0.2); P.neck(s * 0.2, s * 0.3); P.head(-s * 0.2, 0, s * 0.3); P.leg(2, 0.05, Math.max(0, s) * 0.2, 0, 0, 0.4).leg(3, 0.05, Math.max(0, -s) * 0.2, 0, 0, 0.4); }
  P.tail(s * 0.6, 0.5); P.ears(0, 0.2 * h); P.look(0.3);
}

// ------------------------------------------------------------ loops
const LIB = {};
const def = (names, fn, o = {}) => { for (const n of names.split(' ')) LIB[n] = { loop: true, fn, ...o }; };

def('idle listen arms_crossed hands_hips lean think', quadIdle, { free: true });
def('carry carry_person', quadIdle, { talk: 0.5 });
for (const g of 'walk jog run sprint sneak tiptoe strut skip limp crouch_walk'.split(' ')) def(g, (P, t, c) => { quadIdle(P, t, c); if (/sneak|crouch/.test(g)) low(P, 0.6); if (g === 'strut') { P.neck(-0.2); P.tail(0, 0.6); } }, { gait: g });
def('idle_nervous', (P, t, c) => { quadIdle(P, t, c); P.ears(0.5, 0.2); P.neck(0.1, sin(t * 1.5) * 0.4); P.add('hx', sin(t * 3) * 0.03); }, { face: 'fear', faceW: 0.4 });
def('idle_proud', (P, t, c) => { quadIdle(P, t, c); P.neck(-0.25); P.head(0.1); P.tail(0.1, 0.6); P.leg(0, 0, 0.15, 0.15, 0, 0.5); });
def('idle_sad cry', (P, t, c) => { quadIdle(P, t, c); P.neck(0.55); P.head(0.25); P.ears(0.2, 0.7); P.tail(0, -0.3); P.look(0.4); if (c.pose === 'cry') P.add('hy', Math.max(0, sin(t * 9)) * 0.03); }, { face: 'sad', faceW: 0.6 });
def('idle_bored', (P, t, c) => { quadIdle(P, t, c); P.neck(0.25); P.ears(0.2, 0.4); P.leg(3, 0, 0.08, 0.1, 0, 0.6); }, { face: 'bored', faceW: 0.6 });
def('crouch cower', (P, t, c) => { low(P, c.pose === 'cower' ? 1.3 : 1); if (c.pose === 'cower') { P.add('hx', sin(t * 40) * 0.01); face(c, 'fear'); } });
def('fall', (P, t) => { const w = sin(t * 14); for (let i = 0; i < 4; i++) P.leg(i, 0.25, 0.2, (i % 2 ? w : -w) * 0.3, 1, 0.4); P.neck(-0.3); P.ears(0.8); P.still(); }, { face: 'fear', lock: true });
def('fly hover', (P, t) => { air(P, 0.8); P.add('hy', sin(t * 2.2) * 0.05); }, { lock: true });
def('swim tread', (P, t) => { for (let i = 0; i < 4; i++) { const a = t * 8 + i * 1.7; P.leg(i, 0.05, 0.35 + sin(a) * 0.15, cos(a) * 0.25, 1, 0.5); } P.neck(-0.2); P.head(-0.2); P.still(); }, { lock: true });
def('hang swing zipline climb shimmy', (P, t) => dangle(P, t), { lock: true });
def('balance', (P, t) => { P.rot(0, 0, sin(t * 3.5) * 0.12); P.fore(-0.1, 0, 0); P.hind(-0.1, 0, 0); P.neck(0.2, sin(t * 3.5) * 0.2); });
for (const [n, k, f] of [['talk', 1, null], ['talk_calm', 0.6, null], ['talk_excited', 1.5, 'grin'], ['talk_angry', 1.4, 'angry'], ['talk_explain', 1, null]])
  def(n, (P, t, c) => { quadIdle(P, t, c); if (c.a.line) return; const b = Math.max(0, sin(t * 7)); P.add('nod', b * 0.12 * k); P.add('turn', nz(t, c.seed) * 0.25 * k); P.add('tilt', nz(t * 0.8, 3) * 0.15 * k); if (!c.a.line) P.jaw(Math.max(0, sin(t * 11) * sin(t * 3.1)) * 0.5); if (k > 1.2) P.add('hy', b * 0.04); }, { face: f, faceW: 0.7 });
const SEAT = { lock: true, slow: true };
def('sit sit_table sit_talk sit_slump sit_eat sit_drive sit_throne ride ride_gallop ride_shoulder', (P, t, c) => {
  const seat = c.seat ?? (c.a.mode === 'fixed' && !c.a.mount ? 0.5 * Math.min(1.2, P.F.k) : 0);
  if (seat > P.F.leg * 0.3) lounge(P, seat); else sit(P, seat);
  breathe(P, t); if (c.pose === 'sit_eat') P.jaw(Math.abs(sin(t * 9)) * 0.4);
}, SEAT);
def('sit_floor', (P, t, c) => { sit(P, c.seat || 0); breathe(P, t); }, SEAT);
def('carried', (P, t) => { P.rot(-0.5); P.fore(0.1, 0.5, 0.3, 1, 0.8); P.hind(0.15, 0.5, 0.4, 1, 0.6); P.height(P.F.girth); P.still(); }, { lock: true });
const LIE = { lock: true, slow: true, down: true };
def('lie knocked_out', (P, t) => { lieSide(P); breathe(P, t, 1.5); }, LIE);
Object.assign(LIB.knocked_out, { face: 'sleep', faceW: 1 });
def('sleep', (P, t) => { lieSide(P); breathe(P, t * 0.7, 2); P.jaw(0.1 + sin(t * 1.2) * 0.1); }, { ...LIE, face: 'sleep', faceW: 1 });
def('lie_front', (P, t) => { lieDown(P); breathe(P, t); }, LIE);
def('writhe', (P, t) => { lieSide(P); const w = sin(t * 10); for (let i = 0; i < 4; i++) P.leg(i, 0.1, 0.3 + sin(t * 10 + i * 2) * 0.2, cos(t * 10 + i * 2) * 0.35, 1, 0.5); P.add('roll', w * 0.15); P.neck(-0.2 + w * 0.2); P.jaw(0.5); }, { ...LIE, face: 'pain' });
def('kneel beg', (P, t, c) => { if (c.pose === 'beg') { sit(P); P.fore(0, 0.5, 0.4, 1, 0.8); P.head(-0.2, 0, 0.2); face(c, 'pleading'); } else { P.rot(0.3, 0, 0, -1); P.fore(0, 0, -0.2, 0, 1); P.neck(0.1); P.still(); } breathe(P, t); }, { lock: true });
def('read', (P, t) => { P.neck(0.5); P.head(0.3, sin(t * 1.5) * 0.1, 0); P.look(0.3); });
def('dance dance_party', (P, t, c) => dance(P, t, c), { face: 'grin', faceW: 0.8 });
def('dance_slow dance_ball hold_hands', (P, t, c) => { const s = sin(c.beat * 1.5); rearUp(P, 0.8, 0); P.fore(0.1, 0.3, 0.6, 1, 0.3); P.add('roll', s * 0.1); P.head(0, 0, s * 0.15); }, { face: 'smile', faceW: 0.5 });
def('sing', (P, t, c) => { const w = sin(t * 2); P.neck(-0.25, w * 0.2); P.head(-0.3, 0, w * 0.15); P.add('hx', w * 0.05); if (!c.a.line) P.jaw(0.3 + 0.4 * Math.abs(sin(t * 3.3))); }, { face: 'smile', faceW: 0.6 });
def('play_piano play_trumpet play_drum clap work stir sweep_floor bang_door', (P, t) => { const w = sin(t * 10); rearUp(P, 0.6); P.leg(0, 0, 0.3 + w * 0.1, 0.6, 1, 0.3).leg(1, 0, 0.3 - w * 0.1, 0.6, 1, 0.3); P.head(w * 0.1); });
def('cheer_loop', (P, t, c) => { const h = Math.abs(sin(t * 6 + c.seed)); P.move(0, h * 0.2 - 0.05, 0); P.rot(-0.25 * h, 0, 0, -1); P.fore(0.05, h * 0.35, 0.15, 0, 0.6 * h); P.neck(-0.2); P.head(-0.2); P.tail(sin(t * 12) * 0.5, 0.6); if (!c.a.line) P.jaw(0.5); }, { face: 'grin' });
def('shackled', (P, t) => { shackled(P, t); breathe(P, t); }, { lock: true });
def('struggle trapped', (P, t, c) => {
  if (c.chained) return shackled(P, t, 1);
  const w = sin(t * 11), w2 = sin(t * 7.3);
  P.move(w2 * 0.08, -0.08, 0); P.rot(-0.12 + w * 0.08, 0, w2 * 0.1, -1); P.spine(0, w * 0.2, w2 * 0.15);
  P.leg(0, 0.1, 0.15 + w * 0.15, 0.2, 0, 0.5).leg(1, 0.1, 0.15 - w * 0.15, 0.2, 0, 0.5); P.neck(-0.1, w * 0.4); P.head(-0.2, w2 * 0.3, w * 0.2); P.ears(0.8); P.tail(w * 0.6, 0.4); P.look(0.2);
}, { face: 'effort' });
def('panic', (P, t) => { const h = Math.abs(sin(t * 9)), w = sin(t * 9); P.move(w * 0.06, h * 0.15, 0); P.rot(w * 0.15); for (let i = 0; i < 4; i++) P.leg(i, 0.1, h * 0.2, sin(t * 9 + i * 1.6) * 0.25, 0, 0.5); P.neck(-0.2, sin(t * 5) * 0.5); P.ears(0.9); P.jaw(0.6); P.tail(0, 0.8); }, { face: 'fear', faceW: 1 });
def('dizzy', (P, t) => { const a = t * 3.5; P.move(cos(a) * 0.1, -0.08, sin(a) * 0.05); P.rot(0, 0, cos(a) * 0.1); P.fore(0.15, 0, 0); P.hind(0.15, 0, 0); P.neck(0.2 + sin(a) * 0.15, cos(a) * 0.25); P.head(0, 0, cos(a + 1) * 0.3); P.ears(0, 0.5); P.look(0); }, { face: 'dizzy', faceW: 1 });
def('push', (P, t) => { P.move(0, -0.12, 0.1); P.rot(0.1); P.hind(0.05, 0, -0.3); P.neck(0.5); P.head(0.3); P.ears(0.5); P.add('hz', sin(t * 5) * 0.02); }, { face: 'effort', faceW: 0.7 });
def('pull tug', (P, t) => { const w = sin(t * 5); P.move(0, -0.15, -0.25 - w * 0.05); P.rot(-0.12, 0, 0, -1); P.fore(0.1, 0, 0.3); P.neck(0.4); P.head(-0.1, w * 0.15, 0); P.ears(0.6); P.jaw(0.2); }, { face: 'effort', faceW: 0.8 });
def('search', (P, t) => { P.neck(0.9, sin(t * 2) * 0.4); P.head(0.2); P.look(0); });
def('fight_idle fence_idle guard bow_aim crossbow_aim', fight, { face: 'focus', faceW: 0.5, talk: 0.4 });
for (const n of ['push', 'pull', 'tug', 'struggle', 'trapped', 'panic', 'dizzy', 'balance', 'crouch', 'cower', 'search']) LIB[n].talk = 0.3;

// ------------------------------------------------------------ one-shots
// fn(P, k, u, c, t): k rises and falls over the move.
const one = (names, fn, o = {}) => { for (const n of names.split(' ')) LIB[n] = { fn, ...o }; };
// A strike: k goes 0 → -1 at the wind-up → 1 on contact → 0.
const hit = (names, fn, o = {}) => one(names, fn, { strike: true, face: 'effort', faceW: 0.7, ...o });
const up = k => Math.max(0, k), dn = k => Math.max(0, -k);

one('nod', (P, k, u) => { const w = Math.max(0, sin(u * TAU * 1.5)); P.add('nod', w * 0.4); P.add('npitch', w * 0.15); }, { upper: true });
one('shake_head', (P, k, u) => { P.add('turn', sin(u * TAU * 2.5) * 0.45); P.add('nyaw', sin(u * TAU * 2.5) * 0.15); P.look(0.3); }, { upper: true });
one('look_around', (P, k, u) => { const w = sin(u * TAU); P.add('nyaw', w * 0.6); P.add('turn', w * 0.4); P.look(0); }, { upper: true });
one('shrug', (P, k) => { P.add('tilt', 0.3 * k); P.add('hy', 0.05 * k); P.ears(0, 0.4 * k); }, { face: 'confused', faceW: 0.5 });
one('point present cast flick give take reach interact open_door draw sheathe', (P, k) => { P.rot(-0.12 * k, 0, 0, -1); P.add('npitch', 0.25 * k); P.add('nod', -0.25 * k); P.leg(1, 0, 0.6 * k, 0.7 * k, 0, 0.1 * k); P.ears(-0.2 * k); }, { soft: true });
one('wave beckon thumbs_up toast knock pat handshake', (P, k, u, c, t) => { const w = sin(t * 12); P.rot(-0.3 * k, 0, 0, -1); P.leg(1, 0.15 * k, (0.7 + w * 0.12) * k, (0.6 + w * 0.12) * k, 0, 0.4 * k); P.add('tilt', 0.15 * k); }, { soft: true, face: 'grin', faceW: 0.5 });
one('facepalm look_hands', (P, k) => { P.add('npitch', 0.4 * k); P.add('nod', 0.4 * k); P.leg(1, -0.1 * k, 0.7 * k, 0.5 * k, 0, 0.6); P.ears(0, 0.5 * k); P.look(0); }, { face: 'pain', faceW: 0.5 });
one('gasp', (P, k) => { P.add('npitch', -0.3 * k); P.add('nod', -0.2 * k); P.jaw(0.7 * k); P.ears(-0.3 * k); }, { upper: true, face: 'shock' });
one('laugh', (P, k, u, c, t) => { const w = Math.abs(sin(t * 13)); P.add('npitch', -0.3 * k); P.add('nod', (-0.3 + w * 0.2) * k); P.add('hy', w * 0.05 * k); P.jaw((0.4 + w * 0.5) * k); P.tail(sin(t * 10) * 0.4 * k, 0.3); }, { face: 'laugh', faceW: 1 });
one('sigh', (P, k, u) => { const d = ease(seg(u, 0.3, 0.6)); P.add('npitch', lerp(-0.15, 0.4, d) * k); P.add('nod', 0.2 * d * k); P.ears(0, 0.6 * d * k); P.add('hy', -0.05 * d * k); }, { face: 'sad', faceW: 0.6 });
one('drink eat pickup sniff', (P, k, u, c, t) => { P.add('npitch', 0.9 * k); P.add('nod', 0.2 * k + sin(t * 14) * 0.05 * k); P.jaw(c.name === 'eat' ? Math.abs(sin(t * 11)) * 0.5 * k : 0.2 * k); P.look(0); if (c.name === 'sniff') { P.v[C.npitch] = 0.3 * k; P.v[C.nod] = -0.2 * k + sin(t * 16) * 0.06; } }, { soft: true });
one('cheer celebrate', (P, k, u, c, t) => { const h = Math.abs(sin(u * Math.PI * (c.name === 'cheer' ? 2 : 3))); P.add('hy', (h * 0.3 - 0.05) * k); P.rot(-0.3 * h * k, 0, 0, -1); P.fore(0.05, h * 0.45 * k, 0.2 * k, 0, 0.7 * k); P.hind(0, h * 0.15 * k, 0); P.neck(-0.25 * k); P.head(-0.25 * k, sin(t * 8) * 0.2 * k, 0); P.jaw(0.7 * k); P.tail(sin(t * 14) * 0.6, 0.7 * k); }, { face: 'grin', soft: true });
one('wink', (P, k) => { P.add('tilt', 0.25 * k); P.add('turn', -0.15 * k); }, { upper: true, face: 'wink', faceW: 1 });
one('blow_kiss kiss', (P, k) => { P.add('npitch', 0.3 * k); P.add('nod', -0.2 * k); P.add('tilt', 0.2 * k); }, { upper: true, face: 'kiss' });
one('flex pose_hero', (P, k, u, c, t) => { if (c.name === 'pose_hero') rearUp(P, 0.9 * k, t * 0.3); else { P.neck(-0.3 * k); P.head(0.15 * k, 0.3 * k, 0); P.leg(0, 0, 0.35 * k, 0.25 * k, 0, 0.8 * k); } P.tail(0, 0.7 * k); }, { face: 'smirk' });
one('hair_flip hat_off hat_on', (P, k, u) => { const w = sin(u * TAU); P.add('nyaw', w * 0.4 * k); P.add('tilt', -w * 0.4 * k); P.add('nod', -0.3 * k); P.add('turn', -w * 0.3 * k); }, { upper: true, face: 'smirk' });
one('sneeze cough burp hairball huff', (P, k, u, c, t) => {
  const rep = c.name === 'cough' || c.name === 'hairball', w = rep ? Math.max(0, sin(t * 12)) : seg(u, 0.45, 0.55), pre = rep ? 0 : bump(u, 0, 0.5);
  P.add('npitch', (w * 0.4 - pre * 0.3) * k); P.add('nod', (w * 0.3 - pre * 0.4) * k); P.jaw((w * 0.7 + pre * 0.3) * k); P.add('hy', -w * 0.06 * k);
}, { face: 'effort', faceW: 0.6 });
one('yawn stretch', (P, k, u, c) => { P.jaw(0.9 * k); P.add('nod', -0.35 * k); if (c.name === 'stretch') { P.rot(0.25 * k, 0, 0, -1); P.fore(0.05, 0, 0.5 * k); P.spine(-0.2 * k); } }, { face: 'yawn' });
one('shush whisper whistle', (P, k) => { P.add('npitch', 0.2 * k); P.add('nyaw', 0.3 * k); P.add('tilt', 0.2 * k); }, { upper: true, face: 'sly', faceW: 0.5 });

// travel
one('jump leap vault pounce mount dismount takeoff climb_up', (P, k, u, c) => {
  const h = bump(u, 0.1, 0.9), pre = bump(u, 0, 0.2) + bump(u, 0.85, 1);
  air(P, k, cos(u * Math.PI)); P.move(0, (c.lifted ? 0 : h * 0.6) - pre * 0.2, 0); P.neck(-0.1); P.ears(0.4);
}, { in: 0.08, out: 0.12 });
one('land land_hard', (P, k, u, c) => { P.move(0, -(c.name === 'land' ? 0.2 : 0.35) * k, 0); P.neck(0.3 * k); P.set('squash', k); }, { in: 0.05, soft: true });
one('roll flip dive', (P, k, u, c) => { air(P, k); P.move(0, c.name === 'roll' ? -0.4 * k : c.lifted ? 0 : 0.6 * bump(u, 0, 1), 0); P.set(c.name === 'roll' ? 'roll' : 'pitch', easeInOut(seg(u, 0.1, 0.9)) * TAU); }, { in: 0.08, out: 0.12 });
one('cartwheel twirl spin_attack spin_slash', (P, k, u, c) => {
  const n = c.name === 'spin_attack' && (!T.on.brawl || (c.dur || 1) > 1) ? 2 : 1; air(P, 0.5 * k); P.hind(0.05, 0.1 * k, 0, 1); P.move(0, 0.15 * bump(u, 0, 1), 0); const r = seg(u, 0.05, 0.95); P.rot(-0.2 * k, (T.on.brawl ? r - (sin(r * TAU) / TAU) * 0.6 : easeInOut(r)) * TAU * n);
}, { in: 0.08, out: 0.12, face: 'grin', faceW: 0.6 });
one('slide', (P, k) => { P.move(0, -0.45 * k, 0); P.rot(-0.2 * k); P.fore(0.1, 0, 0.5 * k); P.hind(0.1, 0, 0.4 * k); P.ears(0.6); });
one('stumble stagger', (P, k, u, c, t) => { const w = sin(t * 10); P.move(w * 0.12 * k, -0.1 * k, 0); P.rot(0.1 * k, 0, w * 0.15 * k); P.leg(0, 0.15, Math.max(0, w) * 0.2 * k, 0.1).leg(1, 0.15, Math.max(0, -w) * 0.2 * k, 0.1); P.neck(0.2 * k, -w * 0.3 * k); }, { face: 'surprise' });
one('dodge_l dodge_r', (P, k, u, c) => { const s = c.name === 'dodge_l' ? 1 : -1; P.move(s * 0.35 * k, 0.1 * bump(u, 0.1, 0.6), 0); P.rot(0, 0, s * 0.2 * k); P.add('tilt', s * 0.3 * k); P.add('nyaw', s * 0.3 * k); }, { in: 0.08 });
one('dodge_back duck recoil', (P, k, u, c) => { if (c.name === 'duck') { low(P, 1.4 * k); P.add('nod', 0.3 * k); } else { P.move(0, -0.05, -0.35 * k); P.rot(-0.15 * k, 0, 0, -1); P.neck(-0.35 * k); P.ears(0.7 * k); } }, { in: 0.08, face: 'surprise', faceW: 0.6 });
one('startle', (P, k, u) => { const h = bump(u, 0, 0.45); P.move(0, h * 0.4, -0.2 * k); for (let i = 0; i < 4; i++) P.leg(i, 0.15 * k, h * 0.4, 0, 0, h); P.neck(-0.3 * k); P.head(-0.2 * k); P.ears(-0.3 * k, -0.2 * k); P.tail(0, 1 * k); P.jaw(0.6 * k); }, { in: 0.05, face: 'shock', faceW: 1 });

// business
one('sit_down kneel_down', (P, k) => sit(P), { stay: true, force: true });
one('stand_up get_up wake', (P, k, u, c) => { if (c.name === 'stand_up') sit(P); else lieSide(P); }, { from: true, force: true });
one('lie_down', P => lieSide(P), { stay: true, force: true, down: true });
one('hug', (P, k) => { rearUp(P, 0.6 * k); P.fore(0.2, 0.3 * k, 0.6 * k, k, 0.4); P.neck(0.3 * k, 0.2); }, { face: 'smile' });
one('dip_kiss', (P, k) => { rearUp(P, 0.7 * k); P.neck(0.4 * k); }, { face: 'kiss' });
one('bow curtsy', (P, k) => { P.rot(0.3 * k, 0, 0, -1); P.move(0, -0.05 * k, 0); P.leg(0, 0, 0, 0.5 * k).leg(1, 0, 0.25 * k, -0.2 * k, 0, 1 * k); P.neck(0.4 * k); P.head(0.2 * k); P.look(0); });
one('roar', (P, k, u, c, t) => { rearUp(P, 0.7 * k, t); P.neck(-0.1); P.head(-0.4 * k, sin(t * 25) * 0.06, 0); P.jaw(k); P.ears(0.7 * k); }, { face: 'roar', faceW: 1 });
one('fart', (P, k) => { P.tail(0, 1.2 * k); P.leg(3, 0.2 * k, 0.3 * k, 0, 0, 0.5); P.neck(0, 0.5 * k); P.head(0, 0.4 * k, 0); }, { face: 'smirk' });
one('tantrum', (P, k, u, c, t) => { const w = sin(t * 14); for (let i = 0; i < 4; i++) P.leg(i, 0.05, Math.max(0, i % 3 ? w : -w) * 0.3 * k, 0, 0, 0.4); P.neck(0.2, w * 0.3 * k); P.ears(0.8 * k); P.jaw(0.6 * k); }, { face: 'rage' });
one('lift put_down', (P, k, u, c) => { const d = c.name === 'lift' ? 1 - u : u; P.neck(d * k); P.move(0, -0.15 * d * k, 0); });
one('rear', (P, k, u, c, t) => { rearUp(P, k, t); P.jaw(0.8 * k); P.add('nod', -0.3 * k); }, { face: 'grin', in: 0.3, out: 0.35 });
one('shake_off', (P, k, u, c, t) => { const w = sin(t * 26) * k; P.rot(0, 0, w * 0.15); P.spine(0, w * 0.15, w * 0.3); P.neck(0.1, sin(t * 26 - 1) * 0.3 * k); P.head(0, w * 0.4, w * 0.5); P.ears(0, 0.5); P.tail(w, 0.3); });
one('plead', (P, k) => { sit(P); P.head(-0.25, 0, 0.25); P.ears(0, 0.5); }, { face: 'pleading', faceW: 1 });
one('transform', (P, k, u, c, t) => { rearUp(P, 0.6 * k, t * 0.5); P.set('yaw', easeInOut(seg(u, 0.2, 0.8)) * TAU); P.hind(0.05, 0, 0, 1); P.neck(-0.2); P.head(-0.3); }, { face: 'awe', in: 0.2, out: 0.3 });

// fighting
hit('buck kick kick_high kick_spin kick_door sweep flying_kick', (P, k, u) => {
  buckUp(P, up(k)); if (k < 0) { P.move(0, -0.15 * dn(k), 0.1 * dn(k)); P.hind(0, 0, 0.2 * dn(k)); P.neck(0.3 * dn(k)); }
  // Land heavily back on the hind legs.
  const land = bump(u, 0.72, 1); P.add('hy', -0.1 * land); P.add('pitch', -0.05 * land); P.add('npitch', -0.15 * land);
});
hit('headbutt charge belly_bump shove bite grab throw toss', (P, k, u, c) => {
  P.move(0, -0.1 * Math.abs(k), k * 0.35); P.rot(k * 0.12); P.neck(0.3 + k * 0.4); P.head(c.name === 'headbutt' ? 0.5 * up(k) : -0.2 * up(k)); P.ears(0.8);
  P.spine(0.12 * dn(k) - 0.06 * up(k)); P.tail(0, 0.5 * up(k)); P.leg(0, 0.05, 0.12 * bump(u, 0.2, 0.4), 0.3 * up(k)); P.leg(1, 0.05, 0, 0.15 * up(k));
  if (c.name === 'bite' || c.name === 'grab') P.jaw(dn(k) + (u < 0.4 ? 0.8 : 0));
  if (c.name === 'throw' || c.name === 'toss') { P.neck(0.5 * dn(k) - 0.4 * up(k)); P.head(0.3 * dn(k) - 0.4 * up(k)); }
});
hit('stomp slam uppercut hammer overhead punch punch2 hook slap claw slash slash2 slash3 swing_weapon thrust lunge counter carve flurry flourish finisher bow_fire crossbow_fire', (P, k, u, c, t) => {
  if (/slam|hammer|overhead|uppercut|finisher|stomp/.test(c.name)) { rearUp(P, 0.8 * dn(k), t); if (k > 0) { P.move(0, -0.2 * k, 0.1 * k); P.neck(0.4 * k); P.fore(0.15, 0, 0.15); P.set('squash', k); } }
  else { const i = /2|hook|claw/.test(c.name) || (c.name === 'flurry' && Math.floor(u * 5) % 2) ? 0 : 1; P.rot(-0.2 * Math.abs(k), 0, 0, -1); P.leg(i, 0.05, 0.5 * Math.abs(k), 0.6 * k, 0, 0.6 * dn(k)); P.move(0, 0, 0.15 * k); P.ears(0.6); }
});
one('block parry', (P, k) => { P.move(0, -0.15 * k, -0.1 * k); P.neck(0.4 * k); P.head(0.4 * k); P.leg(1, 0, 0.4 * k, 0.3 * k, 0, 0.6); }, { in: 0.06 });
one('windup windup_heavy', (P, k, u, c, t) => { if (c.name === 'windup_heavy') rearUp(P, 0.7 * k, t); else { P.move(0, -0.15 * k, -0.15 * k); P.neck(0.5 * k); P.ears(0.8 * k); P.leg(1, 0, 0.15 * k, sin(t * 14) * 0.2 * k, 0, 0.5); } }, { stay: true, face: 'angry' });
one('taunt', (P, k, u, c, t) => { P.neck(-0.2 * k); P.head(-0.2 * k, sin(t * 8) * 0.3 * k, 0); P.leg(1, 0, 0.2 * k, sin(t * 10) * 0.2 * k, 0, 0.5); P.tail(sin(t * 10) * 0.6, 0.6); P.jaw(0.4 * k); }, { face: 'smirk' });
one('hit hit_head hit_gut hit_heavy', (P, k0, u, c) => { const m = c.name === 'hit_heavy' ? 1.6 : 1, k = T.on.brawl ? k0 * T.reelKeyed : k0; P.move(0.08 * k, -0.1 * k, -0.25 * k * m); P.rot(-0.12 * k * m, 0, 0.1 * k, -1); P.neck(-0.3 * k * m, 0.3 * k); P.head(-0.3 * k, 0.3 * k, 0.2 * k); P.ears(0.8 * k0); P.jaw(0.5 * k0); if (c.name === 'hit_gut') { P.spine(0.3 * k); P.neck(0.5 * k); } }, { in: 0.05, face: 'pain', soft: true });
one('zapped', (P, k, u, c) => { const j = sin(c.t * 60); P.move(j * 0.04, 0.15 * k, 0); for (let i = 0; i < 4; i++) P.leg(i, 0.3 * k, 0.1 * k, (i < 2 ? 0.3 : -0.3) * k, 1); P.neck(-0.3 * k, j * 0.1); P.jaw(k); P.ears(-0.3, -0.3); P.tail(j, 1.2); }, { in: 0.05, face: 'shock', faceW: 1 });
one('collapse faint knockdown launched tossed ko ko_front flattened trip', (P, k, u, c) => {
  if (c.name === 'ko_front' || c.name === 'trip') { lieDown(P); P.neck(0.8); P.fore(0.1, 0, 0.6); P.look(0); }
  else lieSide(P);
  if (/launch|toss/.test(c.name) && !c.lifted) P.add('hy', bump(u, 0, 0.6) * 1.2);
  P.add('hy', bump(u, 0.6, 0.8) * 0.1);
  if (u < 0.6) face(c, 'pain', 1);
}, { stay: true, fall: true, force: true, down: true, face: 'sleep', faceW: 1 });

// ------------------------------------------------------------ evaluation
for (const n in LIB) {
  const d = LIB[n], m = MOVES[n] || { dur: 1, hits: [] }; d.info = m; d.name = n;
  d.h = m.hits.length ? m.hits[0] / m.dur : 0.4;
}
export const QLIB = LIB;

// Weight of a one-shot at progress u. Fills P and returns how strongly to apply it.
export function qsample(d, P, u, c) {
  const real = c.dur || d.info.dur, t = u * real, held = c.mv?.hold || c.mv?.loop;
  c.name = d.name;
  let k, w = 1;
  if (d.loop) { d.fn(P, c.t, c); return held ? 1 : env(u, 0, 1, 0.2); }
  if (d.strike) {
    const h = d.h, wu = h * 0.5, hold = Math.min(0.12, 0.06 / real);
    k = u < wu ? -easeOut(u / wu) : u < h ? lerp(-1, 1, ((u - wu) / (h - wu)) ** 2) : u < h + hold ? 1 : 1 - ease((u - h - hold) / (1 - h - hold));
    w = clamp(Math.min(u / (wu * 0.6 + 1e-3), (1 - u) / 0.25));
  } else if (d.stay) { k = d.fall ? ease(seg(u, 0.05, 0.62)) ** 1.5 : easeOut(seg(u, 0, 0.6)); w = d.fall ? k : ease(seg(u, 0, 0.5)); if (!held && !d.info.hold && !d.fall) w *= 1 - ease(seg(u, 0.8, 1)); }
  else if (d.from) { k = 1; w = 1 - ease(seg(u, 0.1, 0.95)); }
  else {
    const a = Math.min(0.35, (d.in ?? 0.2) / real), b = Math.min(0.4, (d.out ?? 0.3) / real);
    k = ease(u / a) * (held ? 1 : 1 - ease((u - (1 - b)) / b)); w = k;
    if (d.upper) w = 1;
  }
  d.fn(P, k, u, c, t);
  return w;
}
