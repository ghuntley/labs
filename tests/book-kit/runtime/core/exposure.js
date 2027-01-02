// Exposure metering, adaptation, adaptive levels and white balance shared by both backends.
import { clamp, smooth } from './util.js';

export const METER = {
  trimLow: 0.1, trimHigh: 0.97, centre: 0.5, highAt: 0.92,
  highlightCap: 9,            // exposed level broad highlights may reach, in multiples of the key
  maxPullStops: 1.2, subjectKey: 1.15, subjectRangeStops: 1.0, anchorSlackStops: 1.5, trust: 0.5, brightAdapt: 0.75,
  // Dim scenes are shown darker than bright ones, as the eye sees them: stops per stop below `dimFrom`.
  dimFrom: -3.5, dimSlope: 0.25, dimMax: 1.0, daylitDim: 0.25,
  // Adaptive levels.
  veilFloor: 0.2, veilRemoval: 0.6, veilMax: 0.25, rangeStops: 4.5, maxGain: 1.2,
  // Local exposure acts fully once the frame spans this many stops.
  localFrom: 3.5, localFull: 6.5, localHigh: 0.35, localLow: 0.4,
};

// Weighted mean of log2 luminance with the darkest and brightest shares trimmed, plus percentiles.
// logs: array of log2 luminance; weights optional.
export function meter(logs, weights = null, lo = METER.trimLow, hi = METER.trimHigh) {
  const n = logs.length; if (!n) return { mean: 0, high: 0, low: 0, top: 0 };
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => logs[a] - logs[b]);
  let total = 0; for (let i = 0; i < n; i++) total += weights ? weights[i] : 1;
  if (total <= 0) return { mean: 0, high: 0, low: 0, top: 0 };
  let acc = 0, sum = 0, wsum = 0, high = logs[idx[n - 1]], got = false;
  for (const i of idx) {
    const w = weights ? weights[i] : 1, a = acc / total; acc += w; const b = acc / total;
    const part = Math.max(0, Math.min(b, hi) - Math.max(a, lo)) * total;
    if (part > 0) { sum += logs[i] * part; wsum += part; }
    if (!got && b >= METER.highAt) { high = logs[i]; got = true; }
  }
  return { mean: wsum ? sum / wsum : logs[idx[n >> 1]], high, low: logs[idx[Math.floor(n * 0.05)]], top: logs[idx[Math.min(n - 1, Math.floor(n * 0.95))]] };
}

export function centreWeights(w, h, k = METER.centre) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = ((x + 0.5) / w) * 2 - 1, dy = ((y + 0.5) / h) * 2 - 1;
    o[x + y * w] = 1 - k + k * Math.exp(-(dx * dx + dy * dy) * 2.5) * 2;
  }
  return o;
}

// Compensation in stops (<= 0) for scenes dimmer than daylight.
export const dimming = (level, e) => -clamp((METER.dimFrom - level) * METER.dimSlope, 0, METER.dimMax) * (e.dim ?? 1);

// Target exposure in stops. `subject` is log2 luminance of the subject or null.
// `anchor` is the log2 luminance typical of the whole environment. The eye adapts fully to that,
// and only partly (`adapt`) to how the current view differs from it, so shade stays darker than sunlight.
export function targetEV(m, e, subject = null, weight = 1, anchor = null) {
  const fixedPivot = e.anchor !== null && e.anchor !== undefined;
  const key = Math.log2(Math.max(e.key, 1e-4)) + (fixedPivot ? 0 : dimming(anchor ?? m.mean, e));
  const pivot = fixedPivot ? e.anchor : anchor === null ? 0 : key - anchor;
  // Views brighter than the scene's norm keep more of their brightness, so open sunlight stays sunny.
  const solve = l => { const d = key - l - pivot; return pivot + d * (d < 0 && anchor !== null && !fixedPivot ? e.adapt * METER.brightAdapt : e.adapt); };
  let ev = solve(m.mean);
  // give up some exposure to hold broad highlights
  const over = m.high + ev - (key + Math.log2(METER.highlightCap));
  if (over > 0) ev -= Math.min(over, METER.maxPullStops);
  if (subject !== null && subject !== undefined && e.subject > 0) {
    const want = solve(subject - Math.log2(METER.subjectKey));
    ev += clamp(want - ev, -METER.subjectRangeStops, METER.subjectRangeStops * 1.5) * clamp(e.subject * weight);
  }
  // limits are relative to the anchor, so scenes authored at any scale still expose
  const c = e.absolute ? 0 : pivot;
  return clamp(ev, c + e.min, c + e.max);
}

// Levels for a metered frame shown at `ev` stops: subtract `veil` (exposed units) softly, scale contrast
// around `pivot` (log2 exposed) by `gain`, and apply `local` 0..1 of local exposure.
export function levels(m, e, ev) {
  const out = { veil: 0, gain: 1, pivot: m.mean + ev, local: 0 };
  if (m.low === undefined || !e.auto) return out;
  // Flat, bright daylight is usually meant to be flat; veils matter in dim scenes.
  const range = m.top - m.low, k = clamp(e.levels ?? 1) * (0.3 + 0.7 * (1 - smooth(-4.5, -2.5, m.mean))), mid = Math.pow(2, out.pivot), low = Math.pow(2, m.low + ev);
  out.veil = clamp((low - METER.veilFloor * mid) * METER.veilRemoval, 0, METER.veilMax * mid) * k;
  out.gain = 1 + (clamp(METER.rangeStops / Math.max(range, 1), 1, METER.maxGain) - 1) * k;
  out.local = clamp(e.local ?? 0) * (0.35 + 0.65 * smooth(METER.localFrom, METER.localFull, range));
  return out;
}

// Gains that remove `amount` of the warm or cool cast of an illuminant, keeping luminance.
// Casts off the warm-cool axis and very saturated light are treated as intended and left alone.
export function whiteBalance(c, amount, out = [1, 1, 1]) {
  out[0] = out[1] = out[2] = 1;
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  if (!(l > 1e-6) || !(amount > 0)) return out;
  const r = Math.max(c[0], l * 0.1), g = Math.max(c[1], l * 0.1), b = Math.max(c[2], l * 0.1);
  const t = Math.log2(r / b), off = Math.abs(Math.log2(g / Math.sqrt(r * b)) - 0.12 * t);
  const k = amount * (1 - smooth(0.5, 1.2, off)) * (1 - smooth(3.5, 5.5, Math.abs(t))) * (t < 0 ? 0.6 : 1);
  const s = Math.pow(2, clamp(t, -4, 4) * k * 0.5);
  out[0] = 1 / s; out[2] = s;
  const n = (0.2126 * c[0] * out[0] + 0.7152 * c[1] + 0.0722 * c[2] * out[2]) / l;
  for (let i = 0; i < 3; i++) out[i] /= n;
  return out;
}

export class Exposure {
  constructor() { this.ev = 0; this.target = 0; this.ready = false; this.value = 1; this.anchor = null; this.guess = null; this.last = null; this.lv = { veil: 0, gain: 1, pivot: -3, local: 0 }; this.lvT = { ...this.lv }; }
  reset() { this.ready = false; }
  // Expected log2 luminance of a new environment. The first reading corrects a poor guess.
  // `pivot` (stops) is an exposure suggested by whoever lit the scene; metering then only trims around it.
  // `daylit` marks an interior lit by daylight, which the eye adapts to almost fully.
  setScene(guess, pivot = null, daylit = false) { this.guess = guess; this.anchor = null; this.pivot = pivot; this.daylit = daylit; }
  // Feed a meter reading.
  measure(m, e, subject = null, weight = 1) {
    if (this.anchor === null && this.guess !== null) this.anchor = clamp(this.guess, m.mean - METER.anchorSlackStops, m.mean + METER.anchorSlackStops);
    if (this.pivot !== null && this.pivot !== undefined && (e.anchor === null || e.anchor === undefined)) e = { ...e, anchor: this.pivot, adapt: e.adapt * METER.trust };
    if (this.daylit) e = { ...e, dim: (e.dim ?? 1) * METER.daylitDim };
    this.last = m; this.target = targetEV(m, e, subject, weight, this.anchor);
    this.lvT = levels(m, e, this.target + (e.bias || 0));
    if (!this.ready) { this.ev = this.target; this.lv = { ...this.lvT }; this.ready = true; }
  }
  // Returns the multiplier for scene light. extra = stops from environment and post.
  update(dt, e, extra = 0, base = 1, snap = false) {
    if (!e.auto) { this.lv.veil = 0; this.lv.gain = 1; this.lv.local = 0; this.value = e.fixed * base * Math.pow(2, e.bias + extra); return this.value; }
    if (snap) { this.ev = this.target; Object.assign(this.lv, this.lvT); }
    else if (dt > 0) {
      const d = this.target - this.ev, speed = d < 0 ? e.speedUp : e.speedDown; // stopping down is quicker
      this.ev += d * (1 - Math.exp(-speed * dt));
      const k = 1 - Math.exp(-1.5 * dt); for (const q in this.lvT) this.lv[q] += (this.lvT[q] - this.lv[q]) * k;
    }
    this.value = base * Math.pow(2, this.ev + e.bias + extra);
    return this.value;
  }
}

// Guess of scene luminance before any frame is metered, from ambient and sun irradiance.
export const guessLuminance = (ambientE, sunE) => Math.max(1e-3, (0.2 * (ambientE + sunE * 0.35)) / Math.PI);
