// Faces: lip sync from the aligned voice tracks, expression, blinking and gaze.
import * as THREE from './three.js';
import { pack } from './assets.js';
import { clamp, damp, hashStr } from '../util.js';
import { duration } from '../voice.js';
import { Performer } from '../areas/cast/perform.js';
import { fromText } from '../areas/cast/speech.js';
import { expand, faceNormals } from '../areas/cast/kit.js';

export const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown'];
const FACE = { smile: 2, worry: 3, frown: 4 };
let lips = null;
export async function loadLips() { lips ||= await pack('lips.bin').catch(() => null); return lips; }
// The mouth track of a line: { d: Uint8Array of (shape << 4 | openness), hz, gesture } or null.
export function trackOf(l) {
  const e = l && lips?.l[`${l.c + 1}:${l.v}`]; if (!e) return null;
  return { d: lips.v.d.subarray(e[0], e[0] + e[1]), hz: lips.hz, gesture: lips.gestures[e[2]] || '', vis: lips.vis };
}
const guessed = new WeakMap();
function guess(l) {
  if (!l?.t) return null;
  if (!guessed.has(l)) guessed.set(l, fromText(l.t, l.c !== undefined ? duration(l.c + 1, l.v) : 0));
  return guessed.get(l);
}

// The five shapes of the older bodies.
class OldFace {
  constructor(f) { this.f = f; this.def = f.def; this.blink = 2; this.w = [0, 0, 0, 0, 0]; this.mouth = 0; this.t = f.t || 0; }
  // s: { talk, mouth, face, mood, line, at, listen, look, lookUp, pose, ... }
  update(dt, s) {
    this.t += dt;
    if (!this.def.expr) return;
    const pose = s.pose;
    this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
    const want = FACE[s.face], inf = this.f.mesh.morphTargetInfluences;
    this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
    inf[0] = this.blink < 0 ? 1 : pose === 'lie' && s.asleep ? 1 : 0;
    inf[1] = clamp(this.mouth, 0, 1) * 0.8;
    for (let i = 2; i < 5; i++) inf[i] = this.w[i] = damp(this.w[i], i === want ? 0.8 : 0, 6, dt);
  }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _h = new THREE.Quaternion();

export class Face {
  constructor(f) {
    if (!f.def.cast) return new OldFace(f);
    this.f = f; this.def = f.def; this.t = f.t || 0; this.mouth = 0; this.w = [0, 0, 0, 0, 0]; this.blink = 2;
    const H = f.headPart; if (!H) return;
    const rec = f.def.rec, seed = hashStr(f.def.name) + Math.floor((f.t || 0) * 1000);
    this.p = new Performer({ seed, rest: rec.rest, gain: rec.express ?? 1, flip: !!(hashStr(f.def.name) & 1) });
    this.K = f.def.K; this.base = H.P; this.P = new Float32Array(H.P); this.N = new Float32Array(H.N); this.last = {}; this.acc = 0; this.fresh = true;
    this.s = {}; this.g = [0, 0]; this.hq = new THREE.Quaternion(); this.applied = new THREE.Quaternion();
  }
  // Holds one mood for inspection; null lets go.
  force(mood) { if (this.p) { this.p.forced = mood || null; this.fresh = true; } }

  gazeAt(s) {
    if (s.gaze) return s.gaze;
    const f = this.f, a = s.target, v = s.view; if (!a || !v) return null;
    const o = v.figs?.get(a);
    if (o?.def.cast) { o.bone('eyeL').getWorldPosition(_v).lerp(o.bone('eyeR').getWorldPosition(_w), 0.5); }
    else if (o) { o.headPos(_v); _v.y += 0.05 * o.height / 1.7; } else if (v.eyeOf) _v.copy(v.eyeOf(a)); else return null;
    const head = f.bone('head'); head.updateWorldMatrix(true, false);
    head.worldToLocal(_v); const e = f.bone('eyeL').position; _v.y -= e.y; _v.z -= e.z;
    const d = _v.length(); if (d < 0.05) return null;
    let yaw = Math.atan2(_v.x, _v.z), pitch = Math.asin(clamp(_v.y / d, -1, 1));
    // turned toward the camera for a shot, the eyes keep only a hint of where the other stands
    if (f.cheat !== undefined) { yaw *= 0.35; pitch *= 0.6; }
    if (Math.abs(yaw) > 1.6) return null;
    this.s.near = clamp(1.2 / d, 0.4, 1.5);
    this.g[0] = yaw; this.g[1] = pitch; return this.g;
  }

  // s: { talk, mouth, face, mood, line, track, gesture, at, listen, heard, target, look, lookUp, pose, ... }
  update(dt, s) {
    this.t += dt; if (!this.p) return;
    const f = this.f, S = this.s, live = f.faceLive !== false;
    this.acc += dt;
    if (!live && !this.fresh && this.acc < 0.5) return;
    const step = this.acc; this.acc = 0;
    S.talk = !!s.talk; S.mood = s.mood || ''; S.face = s.face || ''; S.line = s.line || null; S.heard = s.heard || null; S.listen = !!s.listen;
    S.track = s.talk ? s.track || guess(s.line) : null; S.at = s.at || 0; S.mouth = s.mouth; S.gesture = s.gesture || S.track?.gesture || '';
    S.asleep = s.pose === 'lie' && !!s.asleep; S.gaze = live ? this.gazeAt(s) : null;
    const w = this.p.update(step, S), p = this.p;
    this.mouth = p.open; this.blink = p.nextBlink;

    // eyes
    const still = p.lids > 0.9;
    _q.setFromEuler(_e.set(still ? 0 : -p.gaze[1], still ? 0 : p.gaze[0], 0, 'YXZ'));
    f.bone('eyeL').quaternion.copy(_q); f.bone('eyeR').quaternion.copy(_q);
    const u = f.headU; u.uEyeRot.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q));

    // a little of the feeling goes into how the head is carried
    const hb = f.bone('head'), mo = f.motion ?? 1;
    if (hb.quaternion.equals(this.applied)) hb.quaternion.copy(this.hq);
    this.hq.copy(hb.quaternion);
    if (mo > 0 && s.pose !== 'lie') hb.quaternion.multiply(_h.setFromEuler(_e.set(p.head[0] * mo, p.head[1] * mo, p.head[2] * mo, 'YXZ')));
    this.applied.copy(hb.quaternion);

    if (!this.changed(w, p.lids) && !this.fresh) return;
    this.fresh = false;
    this.apply(w, p.lids);
  }
  changed(w, lids) {
    let n = 0, diff = Math.abs(lids - (this.lastLids ?? -1)) > 0.004;
    for (const k in w) { n++; if (!diff && Math.abs(w[k] - (this.last[k] || 0)) > 0.004) diff = true; }
    if (!diff && n === this.lastN) return false;
    this.last = w; this.lastN = n; this.lastLids = lids; return true;
  }
  add(m, w) {
    const P = this.P, I = m.idx, D = m.d, k = w * this.f.headPart.scale;
    for (let i = 0, j = 0; i < I.length; i++, j += 3) { const o = I[i] * 3; P[o] += D[j] * k; P[o + 1] += D[j + 1] * k; P[o + 2] += D[j + 2] * k; }
  }
  apply(w, lids) {
    const f = this.f, M = this.K.morphs, H = f.headPart; this.P.set(this.base);
    let top = 0, bot = 0;
    for (const k in w) { const m = M[k]; if (!m) continue; this.add(m, w[k]); top += m.top * w[k]; bot += m.bot * w[k]; }
    if (lids > 0.003) { this.add(M.blink, lids); this.add(f.def.head.blink, lids); }
    const u = f.headU, o = f.def.head.lids, wr = this.p.wr, age = f.def.rec.skinp?.age || 0;
    u.uWr.value.set(wr[0] + age * 0.3, wr[1] + age * 0.35, wr[2] + age * 0.4);
    const b = o[3] + bot, t = Math.max(b + 0.02, o[2] + top), meet = b + (t - b) * 0.2;
    u.uEyeP.value.y = lids; u.uLids.value.set(o[0], o[1], t + (meet - t) * lids, b + (meet - b) * lids);
    faceNormals(this.K, this.P, this.N, H.L.from);
    const a = f.headGeo.attributes; expand(H.L.src, this.P, 3, a.position.array); expand(H.L.src, this.N, 3, a.normal.array);
    a.position.needsUpdate = a.normal.needsUpdate = true;
    const F = f.follow;
    if (F) {
      const out = F.attr.array, B = F.base, { at, of } = F;
      for (let i = 0; i < at.length; i++) { const d = at[i] * 3, j = of[i] * 3; out[d] = B[d] + this.P[j] - this.base[j]; out[d + 1] = B[d + 1] + this.P[j + 1] - this.base[j + 1]; out[d + 2] = B[d + 2] + this.P[j + 2] - this.base[j + 2]; }
      F.attr.needsUpdate = true;
    }
  }
}
