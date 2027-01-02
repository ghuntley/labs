// Expression blending, blinking and lip flap.
import { FACES } from '../core/vocab.js';
import { clamp, damp } from './math.js';
import { TUNE } from './tuning.js';

// Letters -> viseme.
const VIS = {};
for (const [v, s] of [['A', 'a'], ['E', 'e'], ['I', 'iy'], ['O', 'o'], ['U', 'uwq'], ['M', 'mbp'], ['F', 'fv']]) for (const c of s) VIS[c] = v;
const OPEN = { A: 1, E: 0.7, I: 0.55, O: 0.85, U: 0.55, M: 0.05, F: 0.25, C: 0.45, sil: 0 };

const KEYS = FACES.filter(f => f !== 'neutral');

export class Face {
  constructor(rand, blinkRate = 1) {
    this.w = {}; for (const f of KEYS) this.w[f] = 0; this.live = false;
    this.out = {}; this.rand = rand; this.rate = blinkRate;
    this.next = 1 + rand() * TUNE.blinkEverySec; this.bt = -1; this.mouth = 0; this.vis = 'sil'; this.visT = 0; this.sent = false;
  }
  reset() { for (const k in this.w) this.w[k] = 0; this.mouth = 0; this.bt = -1; this.live = true; }
  blink() { if (this.bt < 0 && this.rate > 0) this.bt = 0; }
  // extra/extraW: an expression the current clip asks for.
  update(dt, a, fig, extra, extraW, snap) {
    const face = a.face || 'neutral', fw = a.faceW ?? 1;
    const out = this.out, W = this.w; let any = false;
    if (this.live || face !== 'neutral' || extra) for (let i = 0; i < KEYS.length; i++) {
      const k = KEYS[i], cur = W[k];
      if (cur === 0 && k !== face && k !== extra) { if (out[k] !== undefined) delete out[k]; continue; }
      let tgt = k === face ? fw : 0;
      if (k === extra) tgt = Math.max(tgt, face === 'neutral' || !face ? extraW : extraW * 0.5);
      let v = snap ? tgt : damp(cur, tgt, tgt > cur ? TUNE.faceInK : TUNE.faceOutK, dt);
      if (v < 0.004 && tgt === 0) v = 0;
      W[k] = v;
      if (v > 0) { out[k] = v; any = true; } else if (out[k] !== undefined) delete out[k];
    }
    this.live = any;
    // blink
    const shut = Math.max(this.w.sleep, a.alive === false ? 1 : 0);
    let b = 0;
    if (this.rate > 0) {
      this.next -= dt * this.rate;
      if (this.next <= 0 && this.bt < 0) { this.bt = 0; this.next = TUNE.blinkEverySec * (0.5 + this.rand()) * (this.rand() < 0.12 ? 0.08 : 1); }
      if (this.bt >= 0) { this.bt += dt; const u = this.bt / TUNE.blinkSec; if (u >= 1) this.bt = -1; else b = u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6; }
    }
    out.blink = Math.max(b, shut);

    // mouth
    let talk = clamp(a.talk || 0, 0, 1), vis = 'sil';
    const L = a.speaking;
    if (L && typeof L.viseme === 'string') vis = L.viseme;
    else if (L && L.text && talk > 0.02) {
      this.visT -= dt;
      if (this.visT <= 0 || this.vis === 'sil') {
        const txt = L.text, n = txt.length, i = clamp(Math.floor((L.t / Math.max(0.1, L.dur - 0.2)) * n), 0, n - 1);
        // look ahead a little for the nearest vowel so shapes change at syllable rate
        let v = null;
        for (let k = 0; k < 3 && i + k < n; k++) { const c = txt[i + k].toLowerCase(); if (VIS[c]) { v = VIS[c]; break; } if (c === ' ' || c === ',' || c === '.') { if (k === 0) v = 'C'; break; } }
        this.vis = v || 'C'; this.visT = 0.07 + this.rand() * 0.05;
      }
      vis = this.vis;
      talk *= 0.35 + 0.65 * (OPEN[vis] ?? 0.6);
      if (vis === 'C') vis = 'E';
    } else if (talk > 0.02) vis = 'A';
    else this.vis = 'sil';
    if (a.fx?.mouthseal > 0.5) { talk = 0; vis = 'sil'; }
    // a battle cry dies with the one shouting it
    else if (a.alive === false && L && (L.bark || this.hush)) { talk = 0; vis = 'sil'; }
    this.mouth = snap ? talk : damp(this.mouth, talk, TUNE.mouthK, dt);
    if (this.mouth < 0.005) this.mouth = 0;
    if (any || out.blink > 0 || this.sent) { fig.setFace?.(out); this.sent = any || out.blink > 0; }
    if (this.mouth > 0 || this.mSent) { fig.setMouth?.(this.mouth, this.mouth > 0 ? (vis === 'sil' ? 'A' : vis) : 'sil'); this.mSent = this.mouth > 0; }
  }
}
