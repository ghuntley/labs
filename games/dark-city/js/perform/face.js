// What a face does: feeling, speech, gaze, blinks and the small motions of the head. Mixed into Figure
// (js/cast/figure.js), which applies the weights in `wOut` with `this.showFace(wOut)`.
import * as THREE from '../vendor/three.js';
import { clamp, damp, lerp, smooth, hash } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { MOODS, CARRIAGE } from './moods.js';
import { trackOf, textTrack, sample, mouthFrame, effort, C_OPEN, C_ROUND, C_WIDE, C_SEAL, C_ACT, C_LAUGH } from './speech.js';
import { rigOf, lay, layVisemes, controls, C, NCTL, G } from './rig.js';
import { expression, beatShape, mannerOf, FAMILY, familyOf } from './express.js';
import { scoreOf, replyOf, swell, turned, awayAt, awaySlow, browAt, headAt, replyHead } from './score.js';

const e3 = new THREE.Euler();
const UPPER = new Uint8Array(NCTL); for (const i of G.upper) UPPER[i] = 1;
const LAUGH = controls({ smile: 0.6, cheek: 0.4, squint: 0.3 });
const scaleG = (X, g, k) => { for (let i = 0; i < g.length; i++) X[g[i]] *= k; };
const addV = (X, V, k) => { if (k > 0.001) for (let i = 0; i < NCTL; i++) X[i] += V[i] * k; };

// The track for a line being said, and the time within it.
export function heardTrack(ln, live) {
  if (!ln) return null;
  return trackOf(ln.key) || (!live && ln.text ? textTrack(ln.key || ln.id, ln.text, ln.dur, ln.mood) : null);
}
export const trackTime = (tr, ln) => (ln.voiced || !tr.real ? ln.t : (ln.t * tr.dur) / Math.max(0.1, ln.dur));

function persona(f) {
  const rig = rigOf(f.kit), man = { ...mannerOf(f.id) }, h = hash(String(f.id));
  man.side ||= h & 1 ? 1 : -1;
  man.alien = f.def.alien ? man.alien ?? 1 : 0;
  if (man.alien && man.blink == null) man.blink = 0.25;
  const asym = new Float32Array(NCTL).fill(1);
  // no face is quite even
  for (let i = 2; i < C.jaw; i += 2) { const d = (((h >>> (i % 24)) & 7) / 7 - 0.5) * T.faceAsym * (man.alien ? 0.5 : 1); asym[i] = 1 + d; asym[i + 1] = 1 - d; }
  return (f.pf = {
    rig, man, asym, rest: man.rest ? controls(man.rest) : null, X: new Float32Array(NCTL), Y: new Float32Array(NCTL), V: mouthFrame(), visK: 0,
    say: null, hear: null, head: [0, 0, 0], hd: [0, 0, 0], hd2: [0, 0, 0], aw: [0, 0, 0], aw2: [0, 0], sac: [0, 0], sacT: f.rand() * 1.5,
    mood: 'calm', fam: FAMILY.plain, since: 9, energy: 0, laugh: 0, drift: f.rand() * 100, follow: [0, 0],
  });
}

export class Face {
  // Follows what is said and heard. Runs before the body moves, so that the head and the face agree.
  attend(dt, s, fresh) {
    const F = this.pf || persona(this);
    const ln = s.line, hn = s.heard;
    if (ln) {
      if (!F.say || F.say.key !== ln.key || ln.t < F.say.raw - 0.5) {
        const tr = heardTrack(ln, !!s.lips);
        F.say = tr ? { key: ln.key, tr, S: scoreOf(tr, ln.mood || tr.mood, this.id, F.man), t: 0, raw: 0, gone: 0, inner: !!ln.inner, on: true, mood: ln.mood || tr.mood } : null;
      }
      if (F.say) { F.say.t = trackTime(F.say.tr, ln); F.say.raw = ln.t; F.say.on = true; F.say.gone = 0; F.say.inner = !!ln.inner; }
    } else if (F.say) { F.say.on = false; F.say.t += dt; F.say.gone += dt; if (F.say.t > F.say.tr.dur + T.afterglowSec || fresh) F.say = null; }
    if (hn && (s.attend ?? 1) > 0) {
      if (!F.hear || F.hear.key !== hn.key || hn.t < F.hear.raw - 0.5) {
        const tr = heardTrack(hn, false);
        F.hear = tr ? { key: hn.key, tr, R: replyOf(tr, hn.mood || tr.mood, this.id, F.man), t: 0, raw: 0, on: true, k: 1, gone: 0 } : null;
      }
      if (F.hear) { F.hear.t = trackTime(F.hear.tr, hn); F.hear.raw = hn.t; F.hear.on = true; F.hear.k = s.attend ?? 1; F.hear.gone = 0; }
    } else if (F.hear) { F.hear.on = false; F.hear.t += dt; F.hear.gone += dt; if (F.hear.gone > 3 || fresh) F.hear = null; }

    // the head's share
    const H = F.hd; H[0] = H[1] = H[2] = 0; F.aw2[0] = F.aw2[1] = 0;
    if ((!F.say || F.hear?.on) && F.idleAway && !s.asleep) { F.aw2[0] = F.idleAway[0]; F.aw2[1] = F.idleAway[1]; }
    if (!s.asleep) {
      if (F.say) {
        const k = (F.say.inner ? 0.25 : 1) * (F.say.on ? 1 : 0.6);
        headAt(F.say.S, F.say.t, H); H[0] *= k; H[1] *= k; H[2] *= k;
        if (!F.hear?.on) awaySlow(F.say.S, F.say.t, F.aw2);
      }
      if (F.hear && !F.say?.on) {
        const Q = replyHead(F.hear.R, F.hear.t, F.hd2), k = F.hear.k * (F.hear.on ? 1 : clamp(1 - (F.hear.t - Math.min(F.hear.tr.dur, F.hear.t - F.hear.gone)) / 1.5, 0, 1));
        H[0] += Q[0] * k; H[2] += Q[2] * k;
      }
    }
    const g = T.headGain * (0.4 + 0.6 * (this.R.settings?.motion ?? 1)), r = fresh ? 1 : 1 - Math.exp(-25 * dt);
    for (let i = 0; i < 3; i++) F.head[i] += (H[i] * g - F.head[i]) * r;
    const fr = fresh ? 1 : 1 - Math.exp(-6 * dt), fk = 1 - 0.5 * (this.bd?.close || 0); F.follow[0] += (F.aw2[0] * fk - F.follow[0]) * fr; F.follow[1] += (F.aw2[1] * fk - F.follow[1]) * fr;
    F.energy = F.say?.on && !F.say.inner ? effort(F.say.tr, F.say.t) : damp(F.energy, 0, 3, dt);
    return F;
  }

  face(dt, s, fresh) {
    const r = this.rand, c = this.cur, a = this.acting, F = this.pf || this.attend(dt, s, fresh), man = F.man, rich = F.rig.rich;
    const asleep = !!s.asleep || (!!c?.shut && !(a && a.w > 0.5)) || (!!a?.c.shut && a.t > a.c.dur * 0.5);
    const say = asleep ? null : F.say, hear = asleep ? null : F.hear;

    // ---------------------------------------------------------------- feeling
    let mood = s.mood, mk = (s.moodK ?? 0.8) * T.moodRest, forced = false;
    if (a?.c.mood && a.w > 0.3 && (!mood || mood === 'calm' || a.c.mask === 'full')) { mood = a.c.mood; mk = 0.8 * a.w; forced = true; }
    else if ((!mood || mood === 'calm') && (c?.mood || this.overClip?.mood) && !s.asleep) { mood = c?.mood || this.overClip.mood; mk = 0.7; }
    if (!mood || (mood === 'calm' && this.def.mood)) { mood = this.def.mood || 'calm'; if (this.def.mood) mk = 0.6; }
    if (!MOODS[mood]) mood = 'calm';
    const gain = T.faceGain * (this.def.faceK ?? 1) * (man.k ?? 1) * (rich ? T.richGain : 1);
    const Y = F.Y; Y.fill(0);
    let E = expression(asleep ? 'asleep' : mood, man.side, rich), k = (asleep ? 1 : mk) * gain;
    if (asleep) k = T.faceGain;
    if (say && !forced && (say.on || s.mood === say.mood || !s.mood)) {
      const tr = say.tr, S = say.S, base = tr.k * gain * (say.inner ? 0.6 : 1) * (man.alien ? 0.8 : 1);
      const after = say.on && say.t <= tr.end + 0.2 ? 1 : lerp(T.afterglow, 1, Math.exp(-Math.max(0, say.on ? say.t - tr.end : say.gone) / 1.2));
      k = base * swell(S, say.t) * after;
      if (tr.first && tr.second && MOODS[tr.first] && MOODS[tr.second]) {
        const u = turned(S, say.t), A = expression(tr.first, man.side, rich), B = expression(tr.second, man.side, rich);
        addV(Y, A.v, k * (1 - u)); addV(Y, B.v, k * u); E = u < 0.5 ? A : B;
      } else {
        E = expression(MOODS[say.mood] ? say.mood : mood, man.side, rich);
        // the colouring the director asked for comes and goes beneath, or comes forward
        const tint = tr.tint && tr.tint !== E.name && MOODS[tr.tint] ? expression(tr.tint, man.side, rich) : null;
        const u = tint ? turned(S, say.t) * S.shift : 0;
        addV(Y, E.v, k * (tint ? 0.88 - 0.4 * u : 1));
        if (tint) addV(Y, tint.v, k * (T.tintK * (0.7 + 0.3 * Math.sin(say.t * 1.3 + (tr.seed % 7))) + 0.5 * u));
      }
      mood = E.name;
    } else addV(Y, E.v, k);
    if (hear && !say?.on && !forced) {
      const R = hear.R, since = hear.t - R.at, gone = hear.gone;
      const w = smooth(since / 0.9) * (1 - smooth(gone / 2.5)) * R.k * T.listenK * hear.k * gain * (mood === 'calm' || mood === this.def.mood ? 1 : 0.5);
      if (w > 0.01 && MOODS[R.echo]) { const Ev = expression(R.echo, man.side, rich).v, q = w * (0.8 + 0.4 * effort(hear.tr, hear.t - 0.3)); for (let i = 0; i < NCTL; i++) Y[i] += Ev[i] * (i >= C.jaw && i < C.lookDown ? q * 0.3 : q); }
    }
    if (F.rest && !asleep) addV(Y, F.rest, gain);
    const strain = this.tuneK * (this.def.alien ? 0.3 : 0.8);
    if (strain > 0.01) addV(Y, expression('strain', man.side, rich).v, strain);

    // muscles take hold faster than they let go, and the brows lead the mouth
    const fam = E.fam, X = F.X;
    if (E.name !== F.mood) { F.mood = E.name; F.fam = fam; if (!fresh && r() < 0.5) this.blinkT = Math.min(this.blinkT, 0.05); }
    const up = fresh ? 1 : 1 - Math.exp((-dt * 3) / Math.max(0.08, fam.on)), upM = fresh ? 1 : 1 - Math.exp((-dt * 2.2) / Math.max(0.1, fam.on));
    const dn = fresh ? 1 : 1 - Math.exp((-dt * 3) / (asleep || forced ? 0.4 : Math.max(0.3, (F.lastFam || fam).off * 0.6)));
    for (let i = 0; i < NCTL; i++) { const to = Math.min(1.1, Y[i] * F.asym[i]); X[i] += (to - X[i]) * (to > X[i] ? (UPPER[i] ? up : upM) : dn); }
    if (k > 0.3) F.lastFam = fam;
    const rate = fresh ? 1 : 1 - Math.exp(-T.facePerSec * 0.6 * dt), ck = Math.min(1, k);
    for (const n of CARRIAGE) { const d = n === 'gaze' ? 1 : 0, v = E.carry[n] ?? d; this.carry[n] += ((n === 'gaze' ? lerp(1, v, ck) : v * ck) - this.carry[n]) * rate; }
    if (this.asset.shared) return;

    // ---------------------------------------------------------------- speech
    const L = s.lips, V = F.V, speaking = say && say.on && !say.inner;
    if (speaking) { sample(say.tr, say.t, V); F.visK = 1; }
    else if (F.visK > 0) { F.visK = fresh ? 0 : damp(F.visK, 0, 16, dt); if (F.visK < 0.01) { F.visK = 0; V.fill(0); } }
    this.talkHold = +s.talk > 0.02 ? 0.15 : Math.max(0, (this.talkHold || 0) - dt);
    const tv = speaking ? (say.t < say.tr.end ? 1 : 0) : L ? 1 : this.talkHold > 0 ? 0.8 : 0;
    const singing = !!c?.sing && !tv && !asleep;
    this.talk = fresh ? tv : damp(this.talk, tv > 0 ? 1 : 0, 10, dt);
    let open = 0, round = 0, wide = 0, stress = 0;
    if (speaking) { open = V[C_OPEN]; round = V[C_ROUND]; wide = V[C_WIDE]; stress = browAt(say.S, say.t); }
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
    const m = this.mouth, lr = fresh || speaking ? 1e3 : singing ? T.lipPerSec * 0.35 : T.lipPerSec;
    m.open = damp(m.open, open, lr, dt); m.round = damp(m.round, round, lr * 0.7, dt); m.wide = damp(m.wide, wide, lr * 0.7, dt);
    this.stress = speaking ? stress : damp(this.stress, stress, 8, dt);

    // ---------------------------------------------------------------- eyes
    const still = Math.max(this.carry.still * 0.8, man.alien * 0.9);
    let tx = 0, ty = 0;
    const to = this.gazeTo;
    if (to) { tx = to[0]; ty = to[1]; }
    // small jumps between the eyes and mouth of whoever is looked at
    F.sacT -= dt;
    if (F.sacT <= 0) {
      const near = this.lookW > 0.5, g = (near ? T.saccadeRad : T.glanceRad * 1.6) * (1 - still * 0.8);
      const pick = r();
      if (near) { F.sac[0] = pick < 0.4 ? -g : pick < 0.8 ? g : (r() - 0.5) * g; F.sac[1] = pick < 0.8 ? (r() - 0.5) * g * 0.4 : g * 1.6; }
      else { F.sac[0] = (r() * 2 - 1) * g; F.sac[1] = (r() - 0.5) * g; }
      F.sacT = (0.35 + r() * r() * 2.2) * (1 + still * 3);
    }
    // looking away
    let ax = 0, ay = 0;
    const gazing = say && !hear?.on;
    if (gazing) { awayAt(say.S, say.t, F.aw); ax = F.aw[0]; ay = F.aw[1]; }
    else {
      this.glanceT -= dt;
      if (this.glanceT <= 0) {
        const ch = fam.avert * (man.avert ?? 1) * (hear ? 0.35 : this.talk > 0.5 ? 0.8 : 0.6) * (1 - still);
        if (r() < ch) { const g = 0.2 + r() * 0.18; this.glance[0] = (r() < 0.5 ? -1 : 1) * fam.dir[0] * g; this.glance[1] = fam.dir[1] * g * 0.8; this.glanceT = 0.5 + r() * 1.1; if (this.blink < 0 && r() < 0.4) this.blinkT = 0; }
        else { this.glance[0] = this.glance[1] = 0; this.glanceT = T.glanceEverySec * (0.5 + r() * 1.5) * (1 + still * 2); }
      }
      ax = this.glance[0]; ay = this.glance[1];
    }
    F.idleAway = gazing ? null : this.glance;
    const ex = clamp(tx + F.sac[0] + ax, -T.gazeMaxRad, T.gazeMaxRad), ey = clamp(ty + F.sac[1] + ay + this.carry.down * 0.2 * (1 - this.lookW), -0.35, 0.4);
    const jump = Math.hypot(ex - this.gaze[0], ey - this.gaze[1]);
    if (!fresh && jump > 0.3 && this.blink < 0 && F.since > 1 && r() < 0.5 * (1 - still)) this.blinkT = 0;
    const gk = fresh ? 1e3 : T.gazePerSec;
    this.gaze[0] = damp(this.gaze[0], ex, gk, dt); this.gaze[1] = damp(this.gaze[1], ey, gk, dt);
    const verg = clamp(0.032 / Math.max(0.4, this.lookD || 3), 0.01, 0.07);
    this.bones[this.B.eyeL].quaternion.setFromEuler(e3.set(this.gaze[1], this.gaze[0] - verg, 0, 'YXZ'));
    this.bones[this.B.eyeR].quaternion.setFromEuler(e3.set(this.gaze[1], this.gaze[0] + verg, 0, 'YXZ'));

    // the subject of a shot keeps a living face however long the lens
    if (!fresh && !s.subject && ((this.dist > T.faceM && !this.hero) || (this.lod && !(this.cast.thrifty && this.dist < T.faceM * 0.5)))) return;

    // ---------------------------------------------------------------- blinking: quick to close, slower to open
    F.since += dt;
    const planned = speaking ? say.S.blinks : hear?.on ? hear.R.blinks : null, now = speaking ? say.t : hear?.t;
    if (planned) for (const b of planned) if (b <= now && b > now - Math.max(dt, 0.02) - 0.001 && F.since > 0.7) { this.blinkT = -1; break; }
    this.blinkT -= dt * (1 - still * 0.75) * fam.blink * (man.alien ? 1 : man.blink ?? 1) * (speaking ? 0.45 : 1);
    if (this.blinkT < 0 && this.blink < 0) { this.blink = 0; F.since = 0; this.blinkT = r() < 0.1 ? 0.3 : T.blinkEverySec * (0.5 + r()); }
    let bl = 0;
    if (this.blink >= 0) {
      this.blink += dt / (T.blinkSec * (fam === FAMILY.tired || fam === FAMILY.sad ? 1.4 : 1)); const u = this.blink;
      bl = u < 0.3 ? smooth(u / 0.3) : u < 0.4 ? 1 : 1 - smooth((u - 0.4) / 0.6); if (u >= 1) this.blink = -1;
    }

    // ---------------------------------------------------------------- compose
    const Z = Y; Z.set(X);
    const alive = asleep ? 0 : 1 - man.alien * 0.9, tm = this.time + F.drift;
    // a face at rest is never fixed
    if (alive > 0) {
      const d1 = Math.sin(tm * 0.7) * Math.sin(tm * 0.31 + 1), d2 = Math.sin(tm * 0.53 + 2) * Math.sin(tm * 0.23), q = T.faceDrift * alive;
      Z[C.browUpL] += Math.max(0, d1) * q; Z[C.browUpR] += Math.max(0, d1 * 0.8 + d2 * 0.3) * q;
      Z[C.browInL] += Math.max(0, -d2) * q; Z[C.browInR] += Math.max(0, -d2) * q;
      Z[C.squintL] += Math.max(0, d2) * q * 0.8; Z[C.squintR] += Math.max(0, d2) * q * 0.8;
      Z[C.pressL] += Math.max(0, -d1) * q; Z[C.pressR] += Math.max(0, -d1) * q;
    }
    const sp = this.talk, op = clamp(m.open, 0, 1.2), rd = clamp(m.round, 0, 1), wd = clamp(m.wide, 0, 1) * (1 - rd);
    const beat = this.stress * alive;
    if (beat > 0.01) addV(Z, beatShape(fam.beat, man.side), beat * T.browBeat * (say ? 0.6 + 0.6 * say.tr.ar : 0.8));
    if (say && !speaking && say.on && say.inner) addV(Z, beatShape(fam.beat, man.side), browAt(say.S, say.t) * 0.4 * alive);
    if (speaking) {
      // a question lifts the brows as it ends
      for (const p of say.S.P) if (p.end === '?' && say.t > p.t1 - 0.6 && say.t < p.t1 + 0.8) { const q = smooth((say.t - p.t1 + 0.6) / 0.4) * (1 - smooth((say.t - p.t1) / 0.8)) * 0.3 * alive; Z[C.browUpL] += q; Z[C.browUpR] += q; }
    }
    if (hear?.on) for (const l of hear.R.lifts) { const d = hear.t - l.t; if (d > 0 && d < 0.9) addV(Z, beatShape(FAMILY[familyOf(hear.R.echo)].beat, man.side), l.k * Math.sin((d / 0.9) * Math.PI) * 0.7 * hear.k * alive); }

    const vk = F.visK;
    if (vk > 0) {
      const act = V[C_ACT] * vk, seal = V[C_SEAL] * vk, o = Math.min(1, V[C_OPEN] * vk * 1.6), rr = V[C_ROUND] * vk, ww = V[C_WIDE] * vk;
      F.laugh = damp(F.laugh, V[C_LAUGH] * vk, 8, dt); addV(Z, LAUGH, F.laugh);
      // speech takes the mouth over from the mood
      scaleG(Z, G.open, 1 - 0.85 * act); scaleG(Z, G.shut, 1 - act);
      scaleG(Z, G.pull, (1 - 0.45 * act) * (1 - 0.8 * seal) * (1 - 0.5 * rr));
      scaleG(Z, G.smile, Math.max(0.3, 1 - 0.08 * act - 0.5 * rr - 0.1 * seal));
      scaleG(Z, G.lift, (1 - 0.7 * seal) * (1 - 0.4 * rr));
      // cheeks and lower lids move with the mouth
      const ch = (o * 0.5 + ww) * T.speechCheek * alive;
      Z[C.cheekL] += ch; Z[C.cheekR] += ch * 0.9; Z[C.squintL] += ch * 0.5 + beat * 0.05; Z[C.squintR] += ch * 0.5 + beat * 0.05;
      if (rich) { Z[C.flare] += o * 0.15 * alive; Z[C.neckTense] += o * beat * 0.3; }
    } else {
      const vis = Math.min(1, op * 2.5 + 0.15 * sp), duck = 1 - 0.6 * Math.min(1, op * 1.5);
      if (sp > 0.001 || op > 0.001) {
        scaleG(Z, G.open, duck); scaleG(Z, G.pull, duck); scaleG(Z, G.shut, 1 - 0.9 * sp); scaleG(Z, G.smile, 1 - 0.5 * rd);
        Z[C.aa] += op * T.jawGain * (1 - 0.7 * rd) * (1 - 0.5 * wd);
        Z[C.oh] += rd * vis * T.lipRound * smooth(op * 2); Z[C.oo] += rd * vis * T.lipRound * (1 - smooth(op * 2)) * 0.9 + rd * 0.2 * vis;
        Z[C.ee] += wd * vis * T.lipWide;
        if (sp > 0.1 && op < 0.12 && !L) { Z[C.pressL] += 0.3 * sp; Z[C.pressR] += 0.3 * sp; }
      }
    }
    // lids follow the eyes
    Z[C.lookDown] = clamp(this.gaze[1] / 0.4, 0, 1) * 0.8; Z[C.lookUp] = clamp(-this.gaze[1] / 0.35, 0, 1) * 0.7;
    for (let i = 0; i < 2; i++) {
      const b = C.blinkL + i, w = C.wideL + i, rest = Math.min(1, Z[b] + T.lidRest * (1 - Math.min(1, Z[w] * 2)) * (man.alien ? 0.5 : 1));
      Z[b] = clamp(rest + (1 - rest) * bl, 0, 1); Z[w] *= 1 - bl; Z[C.squintL + i] *= 1 - Z[b] * 0.7;
    }
    const O = this.wOut; lay(F.rig, Z, O);
    if (vk > 0) layVisemes(F.rig, V, O, vk * (man.alien ? lerp(T.alienSpeech, 1, V[C_SEAL]) : 1));
    let diff = 0; for (let i = 0; i < O.length; i++) { if (O[i] > 1.2) O[i] = 1.2; else if (O[i] < 0) O[i] = 0; const d = Math.abs(O[i] - this.wLast[i]); if (d > diff) diff = d; }
    if (diff > 0.004) { this.showFace(O); this.wLast.set(O); }
  }
}
