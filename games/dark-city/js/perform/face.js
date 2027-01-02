// What a face does: mood, speech, gaze and blinks. Mixed into Figure (js/cast/figure.js),
// which applies the weights in `wOut` with `this.showFace(wOut)`.
import * as THREE from '../vendor/three.js';
import { clamp, damp, lerp, smooth } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { MOODS, CARRIAGE, GAIN } from './moods.js';
import { trackOf, textTrack, sample, mouthFrame, beatAt, C_OPEN, C_ROUND, C_WIDE, C_SEAL, C_ACT } from './speech.js';
import { rigOf, layVisemes } from './rig.js';

const e3 = new THREE.Euler();

export class Face {
  face(dt, s, fresh) {
    const S = this.kit.S, r = this.rand, c = this.cur, a = this.acting;
    const asleep = !!s.asleep || (!!c?.shut && !(a && a.w > 0.5)) || (!!a?.c.shut && a.t > a.c.dur * 0.5);
    let mood = s.mood, mk = s.moodK ?? 0.8;
    if (a?.c.mood && a.w > 0.3 && (!mood || mood === 'calm' || a.c.mask === 'full')) { mood = a.c.mood; mk = 0.8 * a.w; }
    else if ((!mood || mood === 'calm') && (c?.mood || this.overClip?.mood) && !s.asleep) { mood = c?.mood || this.overClip.mood; mk = 0.7; }
    if (!mood || mood === 'calm' && this.def.mood) { mood = this.def.mood || 'calm'; if (this.def.mood) mk = 0.6; }
    const M = asleep ? MOODS.asleep : MOODS[mood] || MOODS.calm, k = (asleep ? 1 : mk) * T.faceGain * (this.def.faceK ?? 1);
    const rate = fresh ? 1 : 1 - Math.exp(-T.facePerSec * dt), W = this.w;
    const strain = this.tuneK * (this.def.alien ? 0.3 : 0.8), SM = MOODS.strain;
    for (let i = 0; i < W.length; i++) { const n = this.kit.shapes[i]; W[i] += (Math.min(1.1, (M[n] || 0) * k * (GAIN[n] || 1) + (SM[n] || 0) * strain) - W[i]) * rate; }
    for (const n of CARRIAGE) { const d = n === 'gaze' ? 1 : 0, v = M[n] ?? d; this.carry[n] += ((n === 'gaze' ? lerp(1, v, k) : v * k) - this.carry[n]) * rate; }
    if (this.asset.shared) return;

    // speech
    const L = s.lips, ln = s.line && !s.line.inner && !asleep ? s.line : null;
    const tr = ln ? trackOf(ln.key) || (!L && ln.text ? textTrack(ln.key, ln.text, ln.dur, ln.mood) : null) : null;
    const V = (this.vis ||= mouthFrame());
    if (tr) { sample(tr, ln.voiced || !tr.real ? ln.t : ln.t * tr.dur / Math.max(0.1, ln.dur), V); this.visK = 1; }
    else if (this.visK > 0) { this.visK = fresh ? 0 : damp(this.visK, 0, 18, dt); if (this.visK < 0.01) { this.visK = 0; V.fill(0); } }
    this.talkHold = +s.talk > 0.02 ? 0.15 : Math.max(0, (this.talkHold || 0) - dt); const tv = tr ? (ln.t < tr.end ? 1 : 0) : L ? 1 : this.talkHold > 0 ? 0.8 : 0;
    const singing = !!c?.sing && !tv && !asleep;
    this.talk = fresh ? tv : damp(this.talk, tv > 0 ? 1 : 0, 10, dt);
    let open = 0, round = 0, wide = 0, stress = 0;
    if (tr) { open = V[C_OPEN]; round = V[C_ROUND]; wide = V[C_WIDE]; stress = beatAt(tr, ln.t); }
    else if (L) { open = +L.open || 0; round = +L.round || 0; wide = +L.wide || 0; stress = +L.stress || 0; }
    else if (tv > 0) {
      // no lip track: syllables of varied shape
      this.sylT -= dt;
      if (this.sylT <= 0) { this.syl++; const pause = r() < 0.12; this.sylT = pause ? 0.25 + r() * 0.2 : 0.09 + r() * 0.11; const v = r();
        this.sylV = pause ? [0, 0, 0, 0] : this.syl % 2 ? [0.35 + r() * 0.6, v < 0.3 ? 0.8 : 0, v > 0.65 ? 0.8 : 0, r() < 0.3 ? 1 : 0.2] : [0.08, this.sylV[1] * 0.5, this.sylV[2] * 0.5, 0]; }
      [open, round, wide, stress] = this.sylV; open *= 0.4 + 0.6 * tv;
    }
    if (singing) {
      // held notes, with a breath between phrases
      this.sylT -= dt;
      if (this.sylT <= 0) { this.syl++; const v = r(), rest = this.syl % 6 === 0; this.sylT = rest ? 0.5 + r() * 0.5 : 0.25 + r() * 0.7;
        this.sylV = rest ? [0.04, 0, 0, 0] : [0.22 + r() * 0.3, v < 0.3 ? 0.4 : 0, v > 0.6 ? 0.45 : 0.15, 0]; }
      [open, round, wide] = this.sylV;
    }
    const m = this.mouth, lr = fresh || tr ? 1e3 : singing ? T.lipPerSec * 0.35 : T.lipPerSec;
    m.open = damp(m.open, open, lr, dt); m.round = damp(m.round, round, lr * 0.7, dt); m.wide = damp(m.wide, wide, lr * 0.7, dt);
    this.stress = damp(this.stress, stress, 8, dt);

    // eyes
    const still = Math.max(this.carry.still, this.def.alien ? 0.8 : 0);
    this.glanceT -= dt;
    if (this.glanceT <= 0) {
      const wander = 1 - this.carry.gaze, away = r() < (this.talk > 0.5 ? 0.22 : 0.1) + wander * 0.5, g = T.glanceRad * (away ? 4 : 1) * (1 - still * 0.7);
      this.glance[0] = (r() * 2 - 1) * g; this.glance[1] = (r() * 1.4 - 0.7) * g * 0.6;
      if (!away && r() < 0.4) this.glance[0] = this.glance[1] = 0;
      this.glanceT = T.glanceEverySec * (0.4 + r() * 1.2) * (away ? 0.6 : 1) * (1 + still * 2) * (1 - wander * 0.6);
      if (away && this.blink < 0 && r() < 0.5) this.blinkT = 0;
    }
    const to = this.gazeTo || [0, 0];
    this.gaze[0] = damp(this.gaze[0], clamp(to[0] + this.glance[0], -T.gazeMaxRad, T.gazeMaxRad), fresh ? 1e3 : T.gazePerSec, dt);
    this.gaze[1] = damp(this.gaze[1], clamp(to[1] + this.glance[1] + this.carry.down * 0.25 * (1 - this.lookW), -0.35, 0.4), fresh ? 1e3 : T.gazePerSec, dt);
    for (const [b, sg] of [[this.B.eyeL, 1], [this.B.eyeR, -1]]) this.bones[b].quaternion.setFromEuler(e3.set(this.gaze[1], this.gaze[0] - sg * 0.03, 0, 'YXZ'));

    if (!fresh && (this.dist > T.faceM && !this.hero || this.lod && !(this.cast.thrifty && this.dist < T.faceM * 0.5))) return;
    // blinking: quick to close, slower to open
    this.blinkT -= dt * (1 - still * 0.75);
    if (this.blinkT < 0 && this.blink < 0) { this.blink = 0; this.blinkT = r() < 0.12 ? 0.28 : T.blinkEverySec * (0.5 + r()); }
    let bl = 0;
    if (this.blink >= 0) { this.blink += dt / T.blinkSec; const u = this.blink; bl = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6); if (u >= 1) this.blink = -1; }

    const O = this.wOut; O.set(W);
    const sp = this.talk, rd = clamp(m.round, 0, 1), wd = clamp(m.wide, 0, 1) * (1 - rd), op = clamp(m.open, 0, 1.2), vis = Math.min(1, op * 2.5 + 0.15 * sp);
    if (this.visK > 0) {
      const k = this.visK, act = V[C_ACT] * k, seal = V[C_SEAL] * k, o = Math.min(1, V[C_OPEN] * k * 2);
      for (const n of ['aa', 'jaw', 'oh', 'oo', 'ee']) O[S[n]] *= 1 - 0.85 * act;
      O[S.press] *= 1 - act;
      O[S.frown] *= 1 - 0.5 * act; O[S.stretch] *= (1 - 0.5 * act) * (1 - 0.8 * seal);
      O[S.sneer] *= 1 - 0.6 * seal; O[S.sneerL] *= 1 - 0.6 * seal;
      const sm = 1 - (0.25 * act + 0.5 * V[C_ROUND] * k + 0.2 * seal);
      O[S.smileL] *= Math.max(0.2, sm); O[S.smileR] *= Math.max(0.2, sm);
      layVisemes(rigOf(this.kit), V, O, k);
      O[S.squint] += 0.06 * o;
    } else {
    // speech takes the mouth over from the mood
    const duck = 1 - 0.6 * Math.min(1, op * 1.5) ;
    for (const n of ['press', 'frown', 'stretch', 'aa', 'jaw', 'oh', 'oo']) O[S[n]] *= n === 'press' ? 1 - 0.9 * sp : duck;
    O[S.smileL] *= 1 - 0.5 * rd; O[S.smileR] *= 1 - 0.5 * rd;
    O[S.aa] += op * T.jawGain * (1 - 0.7 * rd) * (1 - 0.5 * wd);
    O[S.oh] += rd * vis * T.lipRound * smooth(op * 2); O[S.oo] += rd * vis * T.lipRound * (1 - smooth(op * 2)) * 0.9 + rd * 0.2 * vis;
    O[S.ee] += wd * vis * T.lipWide;
    if (sp > 0.1 && op < 0.12 && !L) O[S.press] += 0.3 * sp;
    }
    O[S.browUpL] += this.stress * T.browLift * (1 - W[S.browDown]); O[S.browUpR] += this.stress * T.browLift * (1 - W[S.browDown]);
    O[S.lookDown] = clamp(this.gaze[1] / 0.4, 0, 1) * 0.8; O[S.lookUp] = clamp(-this.gaze[1] / 0.35, 0, 1) * 0.7;
    const rest = (W[S.blink] + T.lidRest * (1 - Math.min(1, W[S.wide] * 2))) ;
    O[S.blink] = clamp(rest + (1 - rest) * bl, 0, 1); O[S.wide] *= 1 - bl; O[S.squint] *= 1 - O[S.blink] * 0.7;
    let diff = 0; for (let i = 0; i < O.length; i++) { O[i] = Math.min(O[i], 1.2); diff = Math.max(diff, Math.abs(O[i] - this.wLast[i])); }
    if (diff > 0.004) { this.showFace(O); this.wLast.set(O); }
  }
}
