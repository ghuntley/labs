// Expression blending, blinking and lip sync.
import { FACES } from '../core/vocab.js';
import { clamp, damp } from './math.js';
import { TUNE } from './tuning.js';
import { NS, SHAPES, mouthAt, leadShape, spell, voiced } from './lips.js';
import { faceRig } from './facerig.js';

const KEYS = FACES.filter(f => f !== 'neutral');
// How quickly each expression arrives and leaves, as multiples of the usual rates, and how far it overshoots.
const PACE = { surprise: [2.2, 0.8, 0.18], fear: [1.6, 0.7, 0.1], pain: [2.4, 0.9, 0.15], rage: [1.5, 0.8, 0.1], effort: [1.8, 1.2, 0], disgust: [1.2, 0.9, 0.05],
  smile: [0.75, 0.7, 0], smirk: [0.8, 0.8, 0], sad: [0.55, 0.6, 0], grief: [0.6, 0.55, 0], awe: [0.7, 0.7, 0], sleep: [0.5, 0.8, 0] };
const USUAL = [1, 1, 0];
// Blinks per usual blink in each state of mind.
const BLINKS = { fear: 1.5, angry: 0.8, rage: 0.7, focus: 0.6, surprise: 0.5, awe: 0.6, sad: 0.8, grief: 1.2, pain: 1.4, effort: 0.6, disgust: 1.1 };
// How widely the mouth moves in each emotion.
const WIDE = { shouting: 1.3, furious: 1.2, angry: 1.12, panicked: 1.15, triumphant: 1.12, urgent: 1.08, commanding: 1.08, desperate: 1.1, surprised: 1.1,
  whisper: 0.6, weary: 0.8, sad: 0.85, grieving: 0.85, tender: 0.88, cold: 0.85, calm: 0.92, menacing: 0.92 };
const SPELT = new WeakMap();

export class Face {
  constructor(rand, blinkRate = 1) {
    this.w = {}; for (const f of KEYS) this.w[f] = 0; this.live = false;
    this.out = {}; this.rand = rand; this.rate = blinkRate;
    this.next = 1 + rand() * TUNE.blinkEverySec; this.bt = -1; this.mouth = 0; this.vis = 'sil'; this.sent = false;
    this.over = {}; this.was = 'neutral';
    this.bLen = 1; this.bDeep = 1; this.since = 9; this.busy = 1;
    this.lip = new Float32Array(NS); this.lipOn = false; this.line = null; this.track = null; this.gain = 1; this.rig = null;
  }
  reset() {
    for (const k in this.w) this.w[k] = 0; this.mouth = 0; this.bt = -1; this.live = true; this.over = {};
    if (this.perf) { for (const k in this.perf.x) delete this.out[k]; this.perf = null; }
    if (this.lipOn) { this.rig?.endLips(); this.lipOn = false; this.lip.fill(0); }
    this.line = this.track = null;
  }
  // `soft` asks for a lighter, partial blink.
  blink(soft) {
    if (this.bt >= 0 || this.rate <= 0 || this.since < 0.25) return;
    this.bt = 0; this.bLen = (0.85 + this.rand() * 0.35) * (this.slow || 1); this.bDeep = soft || this.rand() < 0.12 ? 0.7 + this.rand() * 0.15 : 1;
    this.next = Math.max(this.next, TUNE.blinkEverySec * (0.4 + this.rand() * 0.6));
  }
  // extra/extraW: an expression the current clip asks for.
  update(dt, a, fig, extra, extraW, snap) {
    const face = a.face || 'neutral', fw = a.faceW ?? 1;
    const out = this.out, W = this.w, O = this.perf; let any = false;
    const echo = O && O.echo, shade = O && O.shade && O.of === face ? O.shade : null;
    if (face !== this.was) {
      // a sudden feeling overshoots and settles; a change of mind often comes with a blink
      const P = PACE[face];
      if (!snap && P?.[2] && TUNE.faceLife) this.over[face] = P[2];
      if (!snap && face !== 'neutral' && face !== 'sleep' && this.rand() < 0.4) this.blink();
      this.was = face;
    }
    if (this.live || face !== 'neutral' || extra || echo) for (let i = 0; i < KEYS.length; i++) {
      const k = KEYS[i], cur = W[k];
      if (cur === 0 && k !== face && k !== extra && k !== echo) { if (out[k] !== undefined) delete out[k]; continue; }
      let tgt = k === face ? fw : 0;
      if (O && k === face && k !== 'sleep') tgt = Math.min(1.1, fw * O.gain) * (shade ? 1 - O.shadeW * 0.7 : 1);
      if (k === echo) tgt = Math.max(tgt, face === 'neutral' || !face ? O.echoW : O.echoW * 0.5);
      if (k === extra) tgt = Math.max(tgt, face === 'neutral' || !face ? extraW : extraW * 0.5);
      const P = TUNE.faceLife ? PACE[k] || USUAL : USUAL;
      let v = snap ? tgt : damp(cur, tgt, tgt > cur ? TUNE.faceInK * P[0] : TUNE.faceOutK * P[1], dt);
      if (v < 0.004 && tgt === 0) v = 0;
      W[k] = v;
      let o = this.over[k] || 0;
      if (o) { o = snap || k !== face ? 0 : damp(o, 0, 3.5, dt); if (o < 0.005) { o = 0; delete this.over[k]; } else this.over[k] = o; }
      if (v > 0) { out[k] = Math.min(1.2, v * (1 + o)); any = true; } else if (out[k] !== undefined) delete out[k];
    }
    this.live = any;
    if (O) {
      // a richer expression and single actions, on figures that have them
      if (shade && shade !== this.shade) { if (this.shade) delete out[this.shade]; this.shade = shade; this.shadeW = 0; }
      if (this.shade) {
        const tgt = shade ? Math.min(1.1, fw * O.gain) * O.shadeW : 0;
        this.shadeW = snap ? tgt : damp(this.shadeW, tgt, tgt > this.shadeW ? TUNE.faceInK : TUNE.faceOutK, dt);
        if (this.shadeW < 0.004 && !tgt) { delete out[this.shade]; this.shade = null; } else { out[this.shade] = this.shadeW; any = true; }
      }
      for (const k in O.x) {
        const v = O.x[k], on = v > 0.01 || v < -0.01;
        if (W[k] !== undefined) { if (on) { out[k] = Math.min(1.2, (W[k] > 0 ? out[k] || 0 : 0) + v); any = true; } }
        else if (on) { out[k] = v; any = true; } else if (out[k] !== undefined) delete out[k];
      }
    } else if (this.shade) { delete out[this.shade]; this.shade = null; }

    // blink: the lid drops fast, rests a moment and lifts more slowly
    const shut = Math.max(this.w.sleep, a.alive === false ? 1 : 0);
    let b = 0;
    if (this.rate > 0) {
      this.since += dt;
      this.next -= dt * this.rate * (BLINKS[face] || 1) * this.busy;
      if (this.next <= 0 && this.bt < 0) {
        this.since = 9; this.blink();
        // intervals are skewed: mostly short, now and then long, sometimes a second blink at once
        const r = this.rand();
        this.next = this.rand() < 0.1 ? 0.45 : TUNE.blinkEverySec * clamp(0.25 - Math.log(1 - r * 0.97) * 0.8, 0.3, 2.6);
      }
      if (this.bt >= 0) {
        this.bt += dt;
        const c = TUNE.blinkCloseSec * this.bLen, h = TUNE.blinkHoldSec * this.bLen, o = TUNE.blinkOpenSec * this.bLen, t = this.bt;
        if (t >= c + h + o) { this.bt = -1; this.since = 0; }
        else if (t < c) { const u = t / c; b = u * u * (2 - u); }
        else if (t < c + h) b = 1;
        else { const u = 1 - (t - c - h) / o; b = u * u * (1.6 - 0.6 * u); }
        b *= this.bDeep;
      }
    }
    out.blink = Math.max(b, shut);

    // mouth
    let talk = clamp(a.talk || 0, 0, 1);
    const L = a.speaking || null;
    const mute = a.fx?.mouthseal > 0.5 || !!(a.alive === false && L && (L.bark || this.hush)); // a battle cry dies with the one shouting it
    if (L !== this.line || (L && !this.track?.voiced && voiced(L))) {
      this.line = L; this.track = null;
      if (L && typeof L === 'object') {
        const V = voiced(L);
        if (V) this.track = V.tr;
        else if (L.text && TUNE.lipSync && typeof L.viseme !== 'string') {
          let tr = SPELT.get(L); if (!tr) SPELT.set(L, tr = spell(L.text, L.dur || 1));
          this.track = tr.n ? tr : null;
        }
        this.gain = TUNE.lipGain * (WIDE[L.emo] || 1) * (0.85 + 0.3 * (L.int ?? 0.6)) * (this.wide || 1);
      }
    }
    this.busy = L ? 1.25 : this.hears ? 0.85 : 1;
    const rig = (this.rig ||= faceRig(fig));
    if (this.track && !mute) {
      const V = voiced(L), t = (V ? V.t : L.t || 0) + TUNE.lipLeadSec;
      this.mouth = mouthAt(this.track, t, this.lip, this.gain, dt);
      if (!this.lipOn) { this.lipOn = true; this.mSent = false; }
      rig.setLips(this.lip, this.mouth);
      this.vis = SHAPES[leadShape(this.lip)];
    } else if (this.lipOn) {
      // the mouth settles after the last word
      const k = snap ? 0 : Math.exp(-TUNE.lipReleaseK * dt); let m = 0;
      for (let j = 0; j < NS; j++) { this.lip[j] *= k; if (this.lip[j] > m) m = this.lip[j]; }
      this.mouth *= k;
      if (m < 0.01 || mute || a.clipMouth) { this.lip.fill(0); this.lipOn = false; this.mouth = 0; this.vis = 'sil'; rig.endLips(); }
      else rig.setLips(this.lip, this.mouth);
    }
    if (!this.lipOn) {
      let vis = 'sil';
      // what is left of `talk` after a spoken line has already been shown
      if (!L && !(a.talk > 0.02)) this.spoke = false;
      if (mute || (!L && this.spoke && !a.clipMouth)) talk = 0;
      else if (L && typeof L.viseme === 'string') vis = L.viseme;
      else if (talk > 0.02) vis = 'A';
      this.mouth = snap ? talk : damp(this.mouth, talk, TUNE.mouthK, dt);
      if (this.mouth < 0.005) this.mouth = 0;
      // lips that meet make no sound, so a closure is held whatever the loudness
      if (!mute && L && (vis === 'M' || vis === 'F')) this.mouth = Math.max(this.mouth, 0.3);
      if (this.mouth > 0 || this.mSent) { fig.setMouth?.(this.mouth, this.mouth > 0 ? (vis === 'sil' ? 'A' : vis) : 'sil'); this.mSent = this.mouth > 0; }
    } else this.spoke = true;
    if (any || out.blink > 0 || this.sent) { fig.setFace?.(out); this.sent = any || out.blink > 0; }
  }
}
