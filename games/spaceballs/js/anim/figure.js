// Baseline animator: motion capture, crossfades, faces and trailing cloth.
import * as THREE from '../gfx/three.js';
import { pack } from '../app/assets.js';
import { clamp, lerp, damp, smooth } from '../core/util.js';
import { T as TUNE } from '../core/tuning.js';
import { SHAPES, visemes } from './feel.js';

const NB = 26;
export const LIB = { clips: null, B: {}, par: [] };
export let UPPER; let  TMP, TMP2, TMP3;
export async function loadClips() {
  if (LIB.clips) return;
  const pk = await pack('anim/anim.bin');
  if (LIB.clips) return;
  const m = pk.meta;
  LIB.q = Float32Array.from(pk.i16n(m.q), v => v / 32767);
  LIB.h = Float32Array.from(pk.i16n(m.h), v => v / 32767 * 4);
  LIB.par = m.par; LIB.names = m.bones;
  m.bones.forEach((b, i) => { LIB.B[b] = i; });
  UPPER = Float32Array.from(m.bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));
  TMP = newPose(); TMP2 = newPose(); TMP3 = newPose();
  LIB.clips = m.clips;
}

// ------------------------------------------------------------------ poses
export const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
export function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3;
  for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
export function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// Post-multiply a rotation about a local axis.
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = LIB.B[bone] * 4;
  const bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx;
  q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
export const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);
export const clipLength = n => LIB.clips?.[n]?.d ?? 1;
const EU = new THREE.Euler(), QQ = new THREE.Quaternion();
export function set(P, bone, x, y = 0, z = 0, order = 'YXZ') { QQ.setFromEuler(EU.set(x, y, z, order)); QQ.toArray(P.q, LIB.B[bone] * 4); }
// An arm set outright: `down` lowers it from the T, `fwd` swings it forward, `bend` folds the elbow.
export function arm(P, s, down, fwd, bend, twist = 0, curl = 0.5) {
  const g = s === 'L' ? 1 : -1;
  set(P, 'clav' + s, 0); set(P, 'ua' + s, twist, -g * fwd, -g * down, 'YZX'); set(P, 'fa' + s, 0, -g * bend, 0); set(P, 'hand' + s, 0, 0, -g * 0.2);
  set(P, 'fing' + s, 0, 0, -g * curl); set(P, 'fing2' + s, 0, 0, -g * curl);
}
// The Shrike at rest: hunched, arms held out and ready, claws flexing, head turning in sudden jerks.
function loom(P, t, k) {
  const br = Math.sin(t * 1.3), jerk = Math.floor(t / 2.3), snap = smooth(clamp((t / 2.3 - jerk) * 8, 0, 1));
  const h = i => Math.sin(i * 12.9898) * 0.5;
  rx(P, 'spine', 0.14); rx(P, 'chest', 0.14 + br * 0.025); rx(P, 'neck', -0.16); rx(P, 'head', -0.08);
  ry(P, 'head', lerp(h(jerk), h(jerk + 1), snap) * 0.7); rz(P, 'head', lerp(h(jerk + 7), h(jerk + 8), snap) * 0.5);
  for (const [s, o] of [['L', 0], ['R', 1.7]]) {
    const w = Math.sin(t * 0.9 + o), f = 0.35 + 0.3 * Math.sin(t * 2.1 + o);
    arm(P, s, 1.05 - k * 0.4 + w * 0.05, 0.45 + k * 0.4 + w * 0.06, 0.95 + k * 0.3 + br * 0.08, 0.6, f);
  }
}

const LIPS = ['aa', 'oo', 'ee', 'ff'];

// ------------------------------------------------------------------ figure
export class Figure {
  // o: { dye, tint, scale, chrome, holo, idle, carry, prop, width }
  constructor(def, o = {}) {
    this.body = def; this.o = o; def = this.def = this.body.def; this.u = this.body.u;
    this.body.rig(LIB.names, LIB.par); this.bones = this.body.bones; this.extra = this.body.extra || {};
    if (def.face) {
      this.open = 0; this.stress = 0; this.blinkT = 1 + Math.random() * TUNE.blinkEveryS;
      this.feel = {}; this.lips = {}; this.tone = [0, 0, 0]; this.gaze = 0; this.gazeTo = 0; this.gazeT = 0;
    }
    this.root = this.body.root; this.mesh = this.body.mesh; this.scale = this.body.scale;
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = Math.random() * 5; this.phase = Math.random(); this.sp = 0; this.move = 0; this.guard = 0; this.talkW = 0; this.aimW = 0;
    this.state = ''; this.fade = 1; this.fadeT = 0.15; this.init = false; this.lookA = 0; this.lookP = 0; this.flash = 0; this.flinch = 0; this.lean = 0;
    this.idle = o.idle ? this.clipFor(o.idle) : def.female ? 'idleF' : 'idle';
    this.alt = Math.random() < 0.5; this.gesture = this.clipFor(this.alt ? 'say2' : 'say'); this.was = null; this.swap = 1;
    this.hear = null; this.hearW = 0; this.loomW = 0; this.drift = new THREE.Vector3(); this.last = null; this.lastYaw = 0;
    this.height = this.body.height;
  }
  clipFor(n) { return this.def.female && LIB.clips[n + 'F'] ? n + 'F' : LIB.clips[n] ? n : 'talk'; }
  bone(n) { return this.bones[LIB.B[n]]; }
  hit(k = 1) { this.flash = k; this.flinch = 1; }
  attach(n, obj, x = 0, y = 0, z = 0) { obj.position.set(x, y, z); this.bone(n).add(obj); return obj; }
  worldOf(n, out) { return this.bone(n).getWorldPosition(out); }

  loco(P, dt, s) {
    const C = LIB.clips, F = this.def.female, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.def.leg * this.scale);
    const walk = C[this.o.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = walk, k;
    if (v > run.v) { a = run; b = C.sprint; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.6); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else { b = jog; k = clamp((v - walk.v * 1.3) / (jog.v * 0.9 - walk.v * 1.3), 0, 1); }
    this.phase += (s.back ? -1 : 1) * dt * Math.min(v, 11) / lerp(a.v * a.d, b.v * b.d, k);
    sample(C[this.idle], this.t, P);
    // listening, then speaking, each in the manner of the moment
    const mood = s.mood;
    if (s.hear) { const c = this.clipFor(mood?.hear || 'listen'); if (!this.hear || this.hearW < 0.05 || c !== this.hear) { if (this.hear && c !== this.hear && this.hearW > 0.3) this.crossfade(0.5); this.hear = c; } }
    this.hearW = damp(this.hearW, s.hear && !s.talk ? 1 : 0, 3, dt);
    if (this.hearW > 0.01 && this.hear) blend(P, sample(C[this.hear], this.t, TMP), this.hearW * 0.85);
    if (s.talk) {
      const g = this.clipFor(!mood || mood.say === 'say' ? (this.alt ? 'say2' : 'say') : mood.say);
      if (g !== this.gesture) { this.was = this.talkW > 0.05 ? this.gesture : null; this.swap = this.was ? 0 : 1; this.gesture = g; }
    }
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    if (this.talkW > 0.01) {
      sample(C[this.gesture], this.t, TMP);
      if (this.swap < 1) { this.swap = Math.min(1, this.swap + dt * 2.5); blend(TMP, sample(C[this.was], this.t, TMP3), 1 - smooth(this.swap)); }
      blend(P, TMP, this.talkW * (s.still ? 0.3 : 0.9));
    }
    this.guard = damp(this.guard, s.combat ? 1 : 0, 8, dt);
    if (this.guard > 0.01) blend(P, sample(C[this.o.guard || 'guard'], this.t, TMP), this.guard);
    this.move = this.init ? damp(this.move, clamp((sp - 0.1) / 0.6, 0, 1), 14, dt) : clamp((sp - 0.1) / 0.6, 0, 1);
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP);
      if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
    }
    if (s.crouch) { blend(P, sample(C.crouch, this.t, TMP), 1 - this.move * 0.55); }
    this.aimW = damp(this.aimW, s.aim ? 1 : 0, 14, dt);
    if (this.o.gun) blend(P, sample(C.gun, this.t, TMP), 0.85, UPPER);
    if (this.aimW > 0.01) blend(P, sample(C.aim, 0, TMP), this.aimW, UPPER);
    if (this.def.bare) { TMP.q.set(P.q); TMP.h.set(P.h); loom(TMP, this.t, s.menace || 0); blend(P, TMP, 1 - this.move * 0.6); }
  }
  crossfade(t) { if (this.init) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = 0; this.fadeT = t; } }

  // Lips follow the recording; without one they move to a made-up rhythm. The face wears the feeling of the line.
  face(dt, s) {
    let want = s.mouth; const tone = this.tone;
    if (want === undefined) {
      want = s.talk ? Math.max(0, Math.sin(this.t * 13) * 0.5 + Math.sin(this.t * 7.3) * 0.4) * (Math.sin(this.t * 1.7) > -0.5 ? 0.8 : 0) : 0;
      tone[0] = Math.max(0, Math.sin(this.t * 5.1)); tone[1] = Math.max(0, Math.sin(this.t * 3.7 + 2)); tone[2] = 0;
    } else for (let i = 0; i < 3; i++) tone[i] = damp(tone[i], s.tone ? s.tone[i] : 0, 25, dt);
    const down = s.act === 'down';
    if (down) want = 0;
    const mood = down ? null : s.mood;
    want *= mood ? mood.open : 1;
    this.open = damp(this.open, want, want > this.open ? 36 : 26, dt);
    this.stress = damp(this.stress, want, 5, dt);
    this.blinkT -= dt;
    if (this.blinkT < -TUNE.blinkS) this.blinkT = TUNE.blinkEveryS * (0.5 + Math.random());
    const shut = down ? 1 : this.blinkT < 0 ? Math.sin(-this.blinkT / TUNE.blinkS * Math.PI) : 0;
    const W = this.u.uFace.value, S = this.def.face.at, k = (mood ? mood.k : 0) * (s.feelK ?? 1) * TUNE.feelK;
    const hurt = s.act === 'hurt' ? 1 : s.combat ? 0.45 : 0;
    for (const n of SHAPES) {
      let v = (mood?.face[n] || 0) * k;
      if (n === 'frown') v = Math.max(v, hurt); if (n === 'sneer' && s.act === 'hurt') v = 0.6;
      this.feel[n] = damp(this.feel[n] || 0, Math.min(1.1, v), n === 'frown' && hurt === 1 ? 20 : TUNE.feelPerS, dt);
      W[S[n]] = this.feel[n] < 0.01 ? 0 : this.feel[n];
    }
    W[S.blink] = Math.max(shut, this.feel.blink);
    // a stressed syllable lifts the brows
    W[S.wide] = Math.min(1.2, W[S.wide] + Math.max(0, this.open - this.stress) * 0.5 * (1 - this.feel.frown));
    const L = visemes(this.open * TUNE.mouthK, tone, this.lips);
    for (const n of LIPS) W[S[n]] = L[n] < 0.01 ? 0 : L[n];
    // eyes dart a little, and lead the head when it turns
    this.gazeT -= dt; if (this.gazeT < 0) { this.gazeT = 0.6 + Math.random() * 2.2; this.gazeTo = (Math.random() - 0.5) * 0.5; }
    this.gaze = damp(this.gaze, down ? 0 : clamp(this.gazeTo + ((s.look || 0) - this.lookA) * 3, -1, 1), 18, dt);
    W[S.gaze] = this.gaze;
  }

  // s: { speed, act, actT, lead, clip, clipT, wind, combat, talk, hear, mood, aim, look, crouch, key, mouth, tone, far }
  update(dt, s) {
    const C = LIB.clips, P = this.tgt;
    this.t += dt;
    let key = 'loco', fadeT = 0.16;
    const T = s.actT || 0;
    if (s.clip) { key = 'c:' + s.clip + (s.key ?? ''); fadeT = s.fade ?? 0.2; sample(C[s.clip], s.clipT ?? this.t, P); }
    else if (s.act === 'strike') {
      const c = C[s.move] || C.cross, h = c.h ?? c.d * 0.4, lead = s.lead ?? 0.08, t0 = Math.max(0, h - 0.2);
      key = 's' + (s.key ?? 0); fadeT = 0.05;
      sample(c, T < lead ? lerp(t0, h, T / lead) : h + (T - lead) * (s.rate || 1.3), P);
    } else if (s.act === 'wind') {
      const c = C[s.move] || C.cross, h = c.h ?? c.d * 0.4, p = clamp(T / (s.wind || 0.5), 0, 1), hold = Math.max(0.02, h - Math.min(0.16, h * 0.6));
      key = 'w' + (s.key ?? 0); fadeT = 0.12;
      sample(c, p < 0.85 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, h, (p - 0.85) / 0.15), P);
    } else if (s.act === 'follow') {
      const c = C[s.move] || C.cross; key = 'f' + (s.key ?? 0); fadeT = 0.04; sample(c, (c.h ?? c.d * 0.4) + T, P);
    } else if (s.act === 'roll') { key = 'roll'; fadeT = 0.05; sample(C.roll, 0.12 + T * 2.4, P); }
    else if (s.act === 'hurt') { key = 'h' + (s.key ?? 0); fadeT = 0.05; sample((s.key || 0) % 2 ? C.hit : C.hit2, T * 1.1, P); }
    else if (s.act === 'down') { key = 'down'; fadeT = 0.08; sample(s.slow ? C.die : C.knock, s.slow ? 0.2 + T * 1.2 : 0.05 + T * 1.1, P); }
    else if (s.act === 'shoot') { key = 'shoot'; fadeT = 0.04; this.loco(P, dt, s); blend(P, sample(C.shoot, T * 1.5, TMP), 0.8, UPPER); }
    else if (s.act === 'upper') { key = 'u' + (s.key ?? 0); fadeT = 0.08; this.loco(P, dt, s); blend(P, sample(C[s.move] || C.reach, T, TMP), 0.9, UPPER); }
    else if (s.act === 'use') { key = 'use'; fadeT = 0.15; sample(C.reach, 0.2 + T, P); }
    else if (s.act === 'stun') { key = 'stun'; fadeT = 0.1; sample(C.stun, this.t * 1.4, P); rx(P, 'spine', 0.2); }
    else if (s.act === 'air') { key = 'air'; fadeT = 0.1; sample(C.jump, 0.15 + T, P); }
    else this.loco(P, dt, s);

    if (this.flinch > 0.01) { rx(P, 'chest', -0.18 * this.flinch); rx(P, 'head', -0.2 * this.flinch); this.flinch = damp(this.flinch, 0, 10, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(((s.speed || 0) - this.sp) * 0.04, -0.1, 0.14) + (s.lean || 0) : 0, 8, dt);
    rx(P, 'spine', this.lean);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    const pitch = (s.mood && key === 'loco' ? s.mood.pitch * s.mood.k * (s.feelK ?? 1) : 0) + (s.pitch || 0);
    this.lookP = damp(this.lookP, pitch, 3, dt);
    if (Math.abs(this.lookP) > 0.005) rx(P, 'head', this.lookP);
    if (this.feel) {
      if (!s.far) this.face(dt, s);
      if (this.stress > 0.01 && key === 'loco') { rx(P, 'head', (this.open - this.stress) * TUNE.nodRad); rz(P, 'head', Math.sin(this.t * 1.3) * this.stress * TUNE.nodRad); }
    }
    if (s.over) s.over(P, { rx, ry, rz, arm, set });

    if (key !== this.state) { if (this.init) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1; this.init = true;
    this.cur.q.set(P.q); this.cur.h.set(P.h);
    if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    const q = this.cur.q, h = this.cur.h, L = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[0].position.set(h[0] * L, h[1] * L, h[2] * L + this.def.J[2]);
    if (this.extra.loL) this.lowerArms(dt, s);
    if (this.def.sways && dt > 0) this.trail(dt);
    
  }
  // The Shrike's second pair of arms moves against the first.
  lowerArms(dt, s) {
    const X = this.extra, t = this.t, hit = s.act === 'strike' || s.act === 'follow' ? Math.sin(clamp((s.actT || 0) / 0.5, 0, 1) * Math.PI) : 0;
    this.loomW = damp(this.loomW, Math.max(hit, (s.menace || 0) * 0.6), 10, dt);
    for (const [n, g, o] of [['L', 1, 0], ['R', -1, 2.1]]) {
      const w = Math.sin(t * 1.1 + o), k = this.loomW;
      X['lo' + n].rotation.set(-0.15 - k * 0.7 + w * 0.08, 0, g * (0.1 + k * 0.5 + w * 0.06));
      X['lf' + n].rotation.set(-0.2 - k * 0.3 + Math.sin(t * 1.7 + o) * 0.12, g * (0.25 - k * 0.4), 0);
    }
  }
  // Loose cloth lags behind the body's motion and turning.
  trail(dt) {
    const p = this.root.position, yaw = this.root.rotation.y;
    if (!this.last) { this.last = p.clone(); this.lastYaw = yaw; }
    const vx = (p.x - this.last.x) / dt, vy = (p.y - this.last.y) / dt, vz = (p.z - this.last.z) / dt;
    let spin = yaw - this.lastYaw; spin = Math.atan2(Math.sin(spin), Math.cos(spin)) / dt;
    this.last.copy(p); this.lastYaw = yaw;
    const c = Math.cos(yaw), sn = Math.sin(yaw), far = Math.hypot(vx, vz) > 20;
    const lx = far ? 0 : vx * c - vz * sn, lz = far ? 0 : vx * sn + vz * c, K = TUNE.clothTrail;
    const d = this.drift;
    d.x = damp(d.x, clamp(-lx * K - spin * 0.01, -0.15, 0.15), 5, dt); d.z = damp(d.z, clamp(-lz * K, -0.22, 0.12), 5, dt);
    d.y = damp(d.y, clamp(Math.abs(lz) * K * 0.25 - (far ? 0 : vy) * K, -0.05, 0.1), 5, dt);
    this.u.uSway.value.set(d.x, d.y, d.z, this.t);
  }
  dispose() {}
}

// Two-bone reach: place a hand at a point in the figure's own space.
const A_ = new THREE.Vector3(), B_ = new THREE.Vector3(), C_ = new THREE.Vector3(), T_ = new THREE.Vector3(), E_ = new THREE.Vector3(), D_ = new THREE.Vector3(), N_ = new THREE.Vector3();
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion();
function aimBone(bone, from, to) {
  Q1.setFromUnitVectors(from.normalize(), to.normalize());
  bone.getWorldQuaternion(Q2); bone.parent.getWorldQuaternion(Q3);
  bone.quaternion.copy(Q3.invert().multiply(Q1.multiply(Q2)));
  bone.updateMatrixWorld(true);
}
Figure.prototype.reach = function (side, x, y, z, px = 0, py = -1, pz = -0.3) {
  const ua = this.bone('ua' + side), fa = this.bone('fa' + side), hd = this.bone('hand' + side);
  this.root.updateMatrixWorld(true);
  ua.getWorldPosition(A_); fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  const l1 = A_.distanceTo(B_), l2 = B_.distanceTo(C_);
  this.root.localToWorld(T_.set(x, y, z));
  D_.subVectors(T_, A_); const d = clamp(D_.length(), 0.05, (l1 + l2) * 0.995); D_.normalize();
  // elbow bends toward the pole
  this.root.localToWorld(N_.set(px, py, pz)).sub(this.root.getWorldPosition(E_)).normalize();
  N_.addScaledVector(D_, -N_.dot(D_)).normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  E_.copy(A_).addScaledVector(D_, a).addScaledVector(N_, h);
  aimBone(ua, B_.sub(A_), N_.subVectors(E_, A_));
  fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  aimBone(fa, C_.sub(B_), T_.copy(A_).addScaledVector(D_, d).sub(B_));
};
