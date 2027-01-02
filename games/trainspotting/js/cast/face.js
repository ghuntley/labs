// What a face does from moment to moment: speech, expression, blinking and gaze.
import { T as TUNE } from '../core/tuning.js';
import { FACES } from '../core/moods.js';

const SHAPES = [...FACES, 'blink', 'talk', 'oo', 'ee'];
const JAW_SCALE = 0.78, JAW_MAX = 0.8;

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// Methods mixed into Actor. `this.face` holds the weight of each shape.
export const Face = {
  // m: weights of the older mixed shapes. name: the mood in core/moods.js they came from, and strength its weight.
  setMood(m, k = 0.7, name, strength) { this.mood = !m ? {} : typeof m === 'string' ? { [m]: k } : m; this.moodName = name; this.moodK = strength; },
  settleFace() { for (const m of FACES) this.face[m] = (this.mood[m] || 0) * TUNE.faceGain; },
  faceUpdate(dt) {
    const F = this.face, t = this.time, U = TUNE, M = this.mouth;
    this.talk = damp(this.talk, this.talking ? 1 : 0, 12, dt);
    // blinking: quick to close, slower to open
    this.blinkT -= dt;
    if (this.blinkT < 0 && this.blink < 0) { this.blink = 0; this.blinkT = Math.random() < 0.15 ? 0.3 : U.blinkEverySec * (0.5 + Math.random()); }
    let shut = 0;
    if (this.blink >= 0) { this.blink += dt / U.blinkSec; const u = this.blink; shut = u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6); if (u >= 1) this.blink = -1; }
    for (const m of FACES) F[m] = damp(F[m] || 0, (this.mood[m] || 0) * U.faceGain, U.faceBlendPerSec, dt);
    // lids rest a little lowered, and open wide in fright or surprise
    const rest = U.lidRest * Math.max(0, 1 - 2.5 * F.fear - F.brow) * (1 - 0.6 * Math.min(1, F.smile + F.sad + F.angry));
    F.blink = this.eyesShut ? 1 : rest + (1 - rest) * shut;

    let open, round, wide;
    if (this.lips) ({ open, round, wide } = this.lips);
    else { open = Math.max(0, Math.sin(t * 13) * 0.5 + Math.sin(t * 7.3 + 1) * 0.4 + 0.25); round = Math.max(0, Math.sin(t * 4.1)); wide = Math.max(0, Math.sin(t * 3.3 + 2)); }
    const k = this.talk * this.jaw;
    M.open = damp(M.open, open * k, 40, dt); M.round = damp(M.round, round * this.talk, 25, dt); M.wide = damp(M.wide, wide * this.talk, 25, dt);
    const has = this.hasShape;
    const r = has.oo || has.jawOpen ? M.round : 0, w = has.ee || has.jawOpen ? M.wide * (1 - r) : 0;
    F.talk = Math.min(JAW_MAX, M.open * U.jawOpen * JAW_SCALE * (1 - 0.55 * r) * (1 - 0.45 * w));
    F.oo = Math.min(1, r * Math.min(1, M.open * 1.6) * U.lipRound); F.ee = Math.min(1, w * Math.min(1, M.open * 1.6) * U.lipWide);

    // small shifts of the eyes, now and then a glance away while speaking
    this.glanceT -= dt;
    if (this.glanceT < 0) {
      const away = Math.random() < (this.talking ? 0.25 : 0.12), g = U.glanceRad * (away ? 3 : 1);
      this.glance[0] = (Math.random() * 2 - 1) * g; this.glance[1] = (Math.random() * 1.4 - 0.6) * g * 0.6;
      if (!away && Math.random() < 0.4) this.glance[0] = this.glance[1] = 0;
      this.glanceT = U.glanceEverySec * (0.4 + Math.random() * 1.2) * (away ? 0.6 : 1);
      if (away && this.blink < 0 && Math.random() < 0.5) this.blinkT = 0;
    }
    const lim = U.gazeMaxRad, cl = v => Math.max(-lim, Math.min(lim, v));
    this.gaze[0] = damp(this.gaze[0], cl(this.gazeTo[0] + this.glance[0]), 30, dt); this.gaze[1] = damp(this.gaze[1], cl(this.gazeTo[1] + this.glance[1]), 30, dt);
    F.lookL = this.gaze[0] / 0.3; F.lookD = Math.max(-0.5, this.gaze[1] / 0.24);

    const lift = this.stress * U.browLift * (1 - F.angry), talkK = Math.min(1, M.open);
    const W = this.shown ||= {};
    for (const n of SHAPES) {
      let v = F[n] || 0;
      if (n === 'brow') v = Math.min(1.1, v + lift);
      else if (n === 'smile') v *= 1 - 0.15 * talkK - 0.4 * F.oo;
      else if (n === 'sad' || n === 'angry') v *= 1 - 0.2 * talkK;
      else if (n === 'fear') v *= 1 - shut;
      if (!has.brow && !has.jawOpen && n === 'fear') v += F.brow * 0.5;
      W[n] = v;
    }
    this.showFace(W);
  },
};
