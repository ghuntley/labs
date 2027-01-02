// Drives one figure's face from what the stage says about it: mood, speech and gaze.
// Reads actor.perf (core/speech.js), actor.lips, actor.talking, actor.jaw, actor.eyesShut and actor.an.{face, gaze, time}.
import * as THREE from '../../gfx/three.js';
import { T as TUNE } from '../../core/tuning.js';
import { TUNING as T } from './tuning.js';
import { express, moodOf, mirror, familyOf, readNote, LEADS, EXPRESS, TEMPERS } from './express.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
// Mouth shapes of core/speech.js onto this rig's visemes.
const MAP = { aa: { vA: 1 }, uh: { vUh: 1 }, eh: { vE: 0.9, vA: 0.2 }, ee: { vI: 1 }, oh: { vO: 1 }, oo: { vU: 1 }, mm: { vM: 1.1 }, ff: { vF: 1.1 },
  th: { vTh: 1 }, dd: { vL: 1 }, kk: { vK: 1 }, ss: { vS: 1 }, ch: { vC: 1 }, rr: { vR: 1 } };
const KEYS = ['vA', 'vO', 'vE', 'vI', 'vU', 'vM', 'vF', 'vL', 'vS', 'vC', 'vUh', 'vTh', 'vR', 'vK'];
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export class Performer {
  constructor(actor, rec) {
    this.a = actor; this.fig = actor.fig;
    this.talk = 0; this.stress = 0; this.moodIn = null; this.mood = {}; this.dirty = true; this.key = '';
    this.vis = { browUp: 0 }; for (const k of KEYS) this.vis[k] = 0;
    this.fig.face.lips(this.vis); this.fig.face.lid = rec.lid || 0;
    // each person favours one side of the face and has a manner of their own
    this.side = hash(rec.id || '') & 1; this.manner = { life: 1, avert: 1, blink: 1, listen: 1, ...rec.manner }; this.temper = TEMPERS[rec.temper] || null;
    this.level = 1; this.n = -1; this.seed = 1; this.away = 0; this.awayFor = 0; this.phrase = -1; this.beatAt = -1; this.beatK = 1; this.beatSide = 0;
    this.fidget = null; this.fidgetT = 0; this.fidgetIn = 2 + this.rand() * 4; this.gazeWas = [0, 0]; this.clock = 0; this.heardBeat = 0; this.nod = 0;
    this.flip = {}; for (const k of ['browUpL', 'browUpR', 'browDownL', 'browDownR', 'smileL', 'smileR', 'mouthL', 'mouthR']) this.flip[k] = Object.keys(mirror({ [k]: 1 }))[0];
  }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  setMood(m, k = 0.8) { this.moodIn = m; this.moodK = k; this.dirty = true; }
  read() {
    const P = this.a.perf;
    if (P && (P.mood !== this.pm || P.k !== this.pk)) { this.pm = P.mood; this.pk = P.k; this.dirty = true; }
    if (!this.dirty) return; this.dirty = false;
    // the stage names the mood outright; otherwise it is recognised from its weights
    if (P?.mood && EXPRESS[P.mood] && this.moodIn && typeof this.moodIn === 'object') { this.mood = express(P.mood, P.k ?? 1, undefined, this.temper); this.name = P.mood; }
    else { this.mood = express(this.moodIn, this.moodK, this.a.jaw, this.temper); this.name = moodOf(this.moodIn, this.a.jaw)?.name || null; }
    if (this.side) this.mood = mirror(this.mood);
    this.fam = familyOf(this.name);
    this.key = null;
  }
  settle() { this.read(); this.level = 1; this.snap = true; this.apply(); this.fig.face.settle(); }
  apply() {
    const mv = this.a.an.face, rec = this.fig.rec;
    let key = String(Math.round(this.level * 40));
    if (mv) for (const k in mv) key += k + Math.round(mv[k] * 20);
    if (key === this.key) return; this.key = key;
    const out = {};
    let tot = 0; for (const k in this.mood) { out[k] = this.mood[k] * TUNE.faceGain * this.level; tot += out[k]; }
    if (rec.rest) { const left = 1 - (1 - (this.temper?.keep || 0)) * Math.min(1, tot); for (const k in rec.rest) out[k] = Math.max(out[k] || 0, rec.rest[k] * left); }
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
    let beat = A.talking ? (A.lips ? A.lips.stress || 0 : Math.max(0, Math.sin(t * 4.3) * Math.sin(t * 1.7))) : 0;
    if (A.perf?.state === 'listen') beat = this.nod;
    return (this.stress = damp(this.stress, beat, 9, dt));
  }
  add(k, w) { if (this.temper) w *= this.temper.gain[k] ?? 1; if (w <= 0.003) return; if (this.side && this.flip[k]) k = this.flip[k]; const A = this.fig.face.act; A[k] = Math.max(A[k] || 0, w); }
  lay(set, g) { for (const k in set) this.add(k, set[k] * g); }

  /** Let the eyes leave the listener for a while. */
  avert(fam, note, len = 0.8) {
    const F = this.fig.face, r = T.avertRad * (0.7 + 0.6 * this.rand()), s = this.rand() < 0.5 ? -1 : 1;
    if (note.look) { F.look[0] = note.look[0] * r * (this.side ? -1 : 1); F.look[1] = note.look[1] * r * 0.7; }
    else { F.look[0] = s * r * (0.5 + 0.5 * this.rand()); F.look[1] = -fam.down * r * 0.7 + (this.rand() - 0.5) * r * 0.4; }
    this.away = len * (0.7 + 0.6 * this.rand());
    if (this.rand() < 0.5) F.blinkNow();
  }

  // After the body has moved.
  update(dt) {
    const A = this.a, F = this.fig.face, V = this.vis, t = A.an.time, U = TUNE, P = A.perf;
    this.clock += dt;
    this.read();
    this.talk = damp(this.talk, A.talking ? 1 : 0, 12, dt);
    const line = P?.line || null, note = readNote(line?.note);
    for (const k of KEYS) V[k] = 0;
    if (A.lips?.vis) {
      const g = clamp(A.jaw, 0.75, 1.15) * T.speechGain * note.gain;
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
    F.speaking = this.talk;
    for (const k in F.act) F.act[k] = 0;
    this.nod = 0;
    if (P) { V.browUp = 0; this.perform(P, line, note, dt); }
    else { V.browUp = this.stress * U.browLift * (this.mood.angry ? 0.3 : 1); this.level = 1; }
    this.apply();
    if (this.snap) { this.snap = false; F.settle(); } // the stage names the mood just after asking for it to be settled
    F.blinkIn = A.eyesShut ? 1 : null;
    // a wide turn of the eyes often brings a blink with it
    const gx = clamp(A.an.gaze[0], -0.5, 0.5), gy = clamp(A.an.gaze[1], -0.3, 0.3);
    if (P) {
      const jump = Math.hypot(gx - this.gazeWas[0], gy - this.gazeWas[1]);
      if (jump > 0.18) { F.blinkNow(); this.gazeWas[0] = gx; this.gazeWas[1] = gy; }
      else { this.gazeWas[0] = damp(this.gazeWas[0], gx, 3, dt); this.gazeWas[1] = damp(this.gazeWas[1], gy, 3, dt); }
    }
    _q.setFromEuler(_e.set(-gy, gx, 0, 'YXZ'));
    this.fig.eyeBase[0].copy(_q); this.fig.eyeBase[1].copy(_q);
  }

  perform(P, line, note, dt) {
    const A = this.a, F = this.fig.face, M = this.manner, life = T.speechLife * M.life;
    const fam = familyOf(line?.mood || this.name), energy = P.energy ?? 0.4;
    if (P.n !== this.n) {
      // a new line or a change of part
      const was = this.state; this.n = P.n; this.state = P.state;
      this.seed = hash((line?.key || P.heard?.key || '') + (this.fig.rec.id || '')) || 1;
      this.phrase = -1; this.beatAt = -1; this.away = 0; this.trailed = false; this.ack = 0; this.react = 0.6 + 0.6 * this.rand(); this.delay = T.listenDelay * (0.6 + 0.8 * this.rand());
      if (was && was !== P.state && this.rand() < 0.6) F.blinkNow();
      if (was === 'speak' && P.state !== 'speak') { this.fidget = this.rand() < 0.6 ? 'press' : 'chinUp'; this.fidgetT = 0; this.fidgetK = 0.35; }
    }
    F.blinkRate = fam.blink * note.blink * M.blink; F.dartK = fam.dart;
    let level = 1;
    const chance = T.avertChance * fam.avert * note.avert * M.avert;

    if (P.state === 'speak' && line) {
      const t = P.t, dur = Math.max(line.dur || 2, 0.5), u = clamp(t / dur, 0, 1);
      // the mood arrives, eases through the middle and swells on the beats
      const on = note.snap ? 1 : 0.55 + 0.45 * ease(0, T.moodOnset, t + 0.1);
      level = on * (T.moodPeak + (T.moodSettle - T.moodPeak) * ease(0.15, 0.6, u));
      if (note.rise) level = 0.6 + 0.6 * ease(0, 0.9, u); else if (note.fall) level *= 1 - 0.5 * ease(0.4, 1, u);
      level *= 0.85 + 0.3 * energy;
      // beats
      const beats = line.beats || [];
      let bi = this.beatAt; while (bi + 1 < beats.length && beats[bi + 1] - 0.12 <= t) bi++;
      if (bi !== this.beatAt) {
        this.beatAt = bi; this.beatK = (0.5 + 0.8 * this.rand()) * (this.rand() < 0.2 ? 0.3 : 1); this.beatSide = this.rand();
        if (this.rand() < 0.18 * F.blinkRate) F.blinkNow();
      }
      // the brows rise just before the stress and take longer to come down than the voice does
      const since = bi >= 0 ? t - beats[bi] : 9, held = ease(-0.12, 0.05, since) * (1 - ease(0.15, 0.7, since));
      const b = Math.max(P.beat || 0, held * 0.8) * this.beatK * note.beat * (0.6 + 0.7 * energy);
      level += 0.12 * b;
      for (const k in fam.brow) {
        let key = k; if (key === 'browUp' && this.beatSide < 0.35) key = this.beatSide < 0.17 ? 'browUpL' : 'browUpR';
        this.add(key, fam.brow[k] * b * TUNE.browLift * 1.5 * T.beatLift * life);
      }
      // cheeks and the corners of the mouth join in
      const open = A.lips?.open || 0, wide = A.lips?.wide || 0;
      this.add('cheek', (wide * 0.35 + open * 0.12) * life * (fam.name === 'glad' ? 1.5 : 1));
      this.add('smileL', (0.06 + 0.1 * open) * life * (fam.name === 'hot' || fam.name === 'low' ? 0 : 1));
      if (fam.name === 'hot') { this.add('wrinkle', open * 0.25 * energy * life); this.add('stretch', open * 0.2 * energy * life); }
      if (fam.name === 'fret' || fam.name === 'low') this.add('stretch', open * 0.15 * life);
      this.lay(note.act, life * ease(0, 0.3, t));
      // phrases: the eyes wander off as one begins and come back for its end
      const ph = line.phrases || [];
      let pi = this.phrase; while (pi + 1 < ph.length && ph[pi + 1] - 0.1 <= t) pi++;
      if (pi === -1 && !ph.length) pi = 0;
      if (pi !== this.phrase) {
        this.phrase = pi;
        const len = (ph[pi + 1] ?? dur) - (ph[pi] ?? 0);
        if (note.look || this.rand() < chance * (pi === 0 ? 1 : 0.7)) this.avert(fam, note, clamp(len * (note.look ? 0.8 : 0.45), 0.35, 1.6));
        else if (pi > 0 && this.rand() < 0.4) F.blinkNow();
      }
      const end = ease(dur - 0.7, dur - 0.1, t);
      if (line.ask) { this.add(fam.name === 'hot' || fam.name === 'arch' ? 'browUpL' : 'browUp', 0.5 * end * life); if (end > 0.3) this.away = 0; }
      if (line.trail) { level *= 1 - 0.3 * end; this.add('lipsApart', 0.4 * end); if (end > 0.2 && this.away <= 0 && !this.trailed) { this.trailed = true; this.avert(fam, note, 1); } }
      if (line.cut) this.add('wide', 0.3 * end);
      // a sound before the words
      const L = LEADS[line.lead];
      if (L) {
        const len = line.leadEnd > 0.1 ? line.leadEnd : L[0], e = ease(-0.05, 0.12, t) * (1 - ease(len * 0.7, len + 0.25, t));
        const pulse = L[2] ? 0.65 + 0.35 * Math.sin(t * L[2] * 6.283) : 1;
        this.lay(L[1], e * pulse);
        if (line.lead === 'sigh' || line.lead === 'groan') { F.look[0] = 0.04; F.look[1] = -0.08 * e; this.away = e > 0.1 ? 0.1 : 0; }
      }
    } else if (P.state === 'ready' && line) {
      // gathering to speak: a breath, the lips part, the coming mood shows
      const e = ease(-0.6, 0, P.t), since = ease(0, 0.25, P.since);
      this.lay(this.temper?.moods[line.mood] || EXPRESS[line.mood] || {}, 0.35 * e * life);
      this.add('lipsApart', 0.6 * e * since); this.add('browUp', 0.15 * e * energy);
      if (this.phrase < 0) { this.phrase = 0; if (this.rand() < chance * 0.8) this.avert(fam, note, 0.6); }
    } else if (P.state === 'listen' && P.heard) {
      const H = P.heard, hf = familyOf(H.mood), g = T.listenGain * M.listen * this.react * (H.toMe ? 1 : 0.5) * (0.5 + 0.8 * (H.energy ?? 0.4));
      const t = H.t - this.delay, e = ease(0, 0.6, t) * (1 - 0.4 * ease(2.5, 6, t));
      // someone already showing a strong feeling of their own shows less of the speaker's
      let own = 0; for (const k in this.mood) own += this.mood[k];
      this.lay(hf.react, g * e * (1 - 0.35 * Math.min(1, own)));
      if (H.ask) this.add('browUpL', 0.4 * g * ease((H.dur || 2) - 0.6, H.dur || 2, H.t));
      // small acknowledgements of the speaker's stresses
      if (H.beat > 0.6 && this.heardBeat <= 0.6) { this.ack = this.rand() < 0.4 ? 1 : 0; if (this.ack && this.rand() < 0.3) F.blinkNow(); }
      this.heardBeat = H.beat || 0;
      if (this.ack) { this.add('browUp', 0.35 * this.heardBeat * g); this.nod = 0.5 * this.heardBeat * Math.min(1, g * 1.5); }
      if (this.rand() < dt * 0.12 * chance) this.avert(fam, note, 0.6);
      level = 0.9;
    } else {
      if (this.rand() < dt * 0.15 * M.avert) this.avert(fam, note, 1.2);
      level = 0.95 + 0.05 * Math.sin(this.clock * 0.7);
    }

    // idle business of the mouth between lines
    if (P.state !== 'speak' && P.state !== 'ready') {
      this.fidgetIn -= dt;
      if (this.fidgetIn <= 0 && !this.fidget) {
        const set = ['press', 'mouthL', 'mouthR', 'chinUp', 'lipsApart', 'browUpL', 'smileL'];
        this.fidget = set[Math.floor(this.rand() * set.length)]; this.fidgetT = 0; this.fidgetK = 0.2 + 0.2 * this.rand(); this.fidgetIn = 3 + this.rand() * 6;
      }
    }
    if (this.fidget) {
      this.fidgetT += dt; const e = ease(0, 0.25, this.fidgetT) * (1 - ease(0.6, 1.2, this.fidgetT));
      if (P.state !== 'speak') this.add(this.fidget, e * this.fidgetK * life);
      if (this.fidgetT > 1.2) this.fidget = null;
    }
    if (this.away > 0) { this.away -= dt; if (this.away <= 0 && this.rand() < 0.3) F.blinkNow(); }
    if (this.away <= 0) { F.look[0] = 0; F.look[1] = 0; }
    this.level = damp(this.level, clamp(level, 0.3, 1.25), 8, dt);
  }
}
