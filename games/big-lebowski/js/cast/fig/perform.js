// Drives one figure's face from what the stage says about it: mood, speech and gaze.
// Reads actor.perf (core/speech.js), actor.lips, actor.talking, actor.jaw, actor.eyesShut and actor.an.{face, gaze, time}.
import * as THREE from '../../gfx/three.js';
import { T as TUNE } from '../../core/tuning.js';
import { express, moodOf } from './express.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
// Mouth shapes of core/speech.js onto this rig's visemes.
const MAP = { aa: { vA: 1 }, uh: { vA: 0.6, vL: 0.2 }, eh: { vE: 0.8, vA: 0.3 }, ee: { vI: 0.9, vE: 0.2 }, oh: { vO: 1 }, oo: { vU: 1 }, mm: { vM: 1 }, ff: { vF: 1 },
  th: { vL: 0.8 }, dd: { vL: 0.7 }, kk: { vL: 0.4, vE: 0.2 }, ss: { vS: 1 }, ch: { vC: 1 }, rr: { vC: 0.5, vO: 0.4 } };
const KEYS = ['vA', 'vO', 'vE', 'vI', 'vU', 'vM', 'vF', 'vL', 'vS', 'vC'];

export class Performer {
  constructor(actor, rec) {
    this.a = actor; this.fig = actor.fig;
    this.talk = 0; this.stress = 0; this.moodIn = null; this.mood = {}; this.dirty = true; this.key = '';
    this.vis = { browUp: 0 }; for (const k of KEYS) this.vis[k] = 0;
    this.fig.face.lips(this.vis); this.fig.face.lid = rec.lid || 0;
  }
  setMood(m, k = 0.8) { this.moodIn = m; this.moodK = k; this.dirty = true; }
  read() {
    if (!this.dirty) return; this.dirty = false;
    this.mood = express(this.moodIn, this.moodK, this.a.jaw);
    this.name = moodOf(this.moodIn, this.a.jaw)?.name || null;
    this.key = null;
  }
  settle() { this.read(); this.apply(); this.fig.face.settle(); }
  apply() {
    const mv = this.a.an.face, rec = this.fig.rec;
    let key = '';
    if (mv) for (const k in mv) key += k + Math.round(mv[k] * 20);
    if (key === this.key) return; this.key = key;
    const out = {};
    let tot = 0; for (const k in this.mood) { out[k] = this.mood[k] * TUNE.faceGain; tot += out[k]; }
    if (rec.rest) for (const k in rec.rest) out[k] = Math.max(out[k] || 0, rec.rest[k] * (1 - Math.min(1, tot)));
    if (mv) {
      let s = 0; for (const k in mv) s = Math.max(s, mv[k]);
      for (const k in out) out[k] *= 1 - 0.6 * Math.min(1, s);
      for (const k in mv) out[k] = Math.max(out[k] || 0, mv[k]);
    }
    this.fig.face.set(out);
  }
  // Before the body moves. Returns the beat the head nods to.
  beat(dt) {
    const A = this.a, t = A.an.time;
    const beat = A.talking ? (A.lips ? A.lips.stress || 0 : Math.max(0, Math.sin(t * 4.3) * Math.sin(t * 1.7))) : 0;
    return (this.stress = damp(this.stress, beat, 9, dt));
  }
  // After the body has moved.
  update(dt) {
    const A = this.a, F = this.fig.face, V = this.vis, t = A.an.time, U = TUNE;
    this.read(); this.apply();
    this.talk = damp(this.talk, A.talking ? 1 : 0, 12, dt);
    for (const k of KEYS) V[k] = 0;
    if (A.lips?.vis) {
      const g = clamp(A.jaw, 0.7, 1.2) * 1.15;
      for (const s in MAP) { const w = A.lips.vis[s]; if (w > 0.003) for (const k in MAP[s]) V[k] += w * MAP[s][k] * (k === 'vM' || k === 'vF' ? 1 : g); }
    } else {
      let open = 0, round = 0, wide = 0;
      if (A.lips) ({ open, round, wide } = A.lips);
      else if (A.talking) { open = Math.max(0, Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.4 + 0.25); round = Math.max(0, Math.sin(t * 4.1)); wide = Math.max(0, Math.sin(t * 3.3 + 2)); }
      const k = this.talk * A.jaw, o = clamp(open * k, 0, 1.2), r = round * this.talk, w = wide * this.talk * (1 - r), sh = Math.min(1, o * 1.6);
      V.vA = o * U.jawOpen * 1.1 * (1 - 0.6 * r) * (1 - 0.5 * w);
      V.vO = r * sh * U.lipRound * 1.1; V.vU = r * sh * 0.3;
      V.vE = w * sh * U.lipWide; V.vI = w * sh * 0.4;
      V.vM = this.talk * (1 - Math.min(1, o * 5)) * 0.5;
    }
    V.browUp = this.stress * U.browLift * (this.mood.angry ? 0.3 : 1);
    F.blinkIn = A.eyesShut ? 1 : null;
    _q.setFromEuler(_e.set(-clamp(A.an.gaze[1], -0.3, 0.3), clamp(A.an.gaze[0], -0.5, 0.5), 0, 'YXZ'));
    this.fig.eyeBase[0].copy(_q); this.fig.eyeBase[1].copy(_q);
  }
}
