// Exposure metering and adaptation shared by both backends.
import { clamp } from './util.js';

export const METER = { trimLow: 0.1, trimHigh: 0.97, centre: 0.6, highlightCap: 6, maxPullStops: 1, subjectKey: 1.25, subjectRangeStops: 1.5 };

// Weighted mean of log2 luminance with the darkest and brightest shares trimmed.
// logs: array of log2 luminance; weights optional.
export function meter(logs, weights = null, lo = METER.trimLow, hi = METER.trimHigh) {
  const n = logs.length; if (!n) return { mean: 0, high: 0 };
  const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => logs[a] - logs[b]);
  let total = 0; for (let i = 0; i < n; i++) total += weights ? weights[i] : 1;
  if (total <= 0) return { mean: 0, high: 0 };
  let acc = 0, sum = 0, wsum = 0, high = logs[idx[n - 1]], got = false;
  for (const i of idx) {
    const w = weights ? weights[i] : 1, a = acc / total; acc += w; const b = acc / total;
    const part = Math.max(0, Math.min(b, hi) - Math.max(a, lo)) * total;
    if (part > 0) { sum += logs[i] * part; wsum += part; }
    if (!got && b >= 0.98) { high = logs[i]; got = true; }
  }
  return { mean: wsum ? sum / wsum : logs[idx[n >> 1]], high };
}

export function centreWeights(w, h, k = METER.centre) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = ((x + 0.5) / w) * 2 - 1, dy = ((y + 0.5) / h) * 2 - 1;
    o[x + y * w] = 1 - k + k * Math.exp(-(dx * dx + dy * dy) * 2.5) * 2;
  }
  return o;
}

// Target exposure in stops. `subject` is log2 luminance of the subject or null.
export function targetEV(m, e, subject = null, weight = 1) {
  const key = Math.log2(Math.max(e.key, 1e-4));
  let ev = (key - m.mean) * e.adapt;
  // give up at most a stop to hold broad highlights
  const over = m.high + ev - Math.log2(METER.highlightCap);
  if (over > 0) ev -= Math.min(over, METER.maxPullStops);
  if (subject !== null && subject !== undefined && e.subject > 0) {
    const want = (key + Math.log2(METER.subjectKey) - subject) * e.adapt;
    const d = clamp(want - ev, -METER.subjectRangeStops, METER.subjectRangeStops);
    ev += d * clamp(e.subject * weight);
  }
  return clamp(ev, e.min, e.max);
}

export class Exposure {
  constructor() { this.ev = 0; this.target = 0; this.ready = false; this.value = 1; }
  reset() { this.ready = false; }
  // Feed a meter reading.
  measure(m, e, subject = null, weight = 1) {
    this.target = targetEV(m, e, subject, weight);
    if (!this.ready) { this.ev = this.target; this.ready = true; }
  }
  // Returns the multiplier for scene light. extra = stops from environment and post.
  update(dt, e, extra = 0, base = 1, snap = false) {
    if (!e.auto) { this.value = e.fixed * base * Math.pow(2, e.bias + extra); return this.value; }
    if (snap) this.ev = this.target;
    else if (dt > 0) {
      const d = this.target - this.ev, speed = d < 0 ? e.speedUp : e.speedDown; // stopping down is quicker
      this.ev += d * (1 - Math.exp(-speed * dt));
    }
    this.value = base * Math.pow(2, this.ev + e.bias + extra);
    return this.value;
  }
}

// Guess of scene luminance before any frame is metered, from ambient and sun irradiance.
export const guessLuminance = (ambientE, sunE) => Math.max(1e-3, (0.25 * (ambientE + sunE * 0.5)) / Math.PI);
