// Exposure metering and live post channels. Stands in for core/exposure.js and core/poststate.js.
import { rgb } from './desc.js';

// lum: Float32Array of scene luminance, w*h. subject: {x,y,r} in 0..1 uv or null. Returns log2 average.
export function meter(lum, w, h, subject = null, weight = 0.6) {
  const n = w * h, logs = new Float32Array(n);
  for (let i = 0; i < n; i++) logs[i] = Math.log2(Math.min(1e4, Math.max(1e-4, lum[i] || 0)));
  const sorted = Float32Array.from(logs).sort(), lo = sorted[Math.floor(n * 0.1)], hi = sorted[Math.floor(n * 0.95)];
  let s = 0, ws = 0, ss = 0, sw = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w, v = (y + 0.5) / h, l = logs[x + y * w], dx = u - 0.5, dy = v - 0.5;
    if (l >= lo && l <= hi) { const k = 1.2 - Math.min(1, (dx * dx + dy * dy) * 2.5); s += l * k; ws += k; }
    if (subject) { const d = Math.hypot((u - subject.x) * w / h, v - subject.y) / subject.r; if (d < 1) { ss += l; sw++; } }
  }
  const avg = ws ? s / ws : -2;
  return sw ? avg + (ss / sw - avg) * weight : avg;
}

// Target exposure in stops for a metered log2 luminance.
export function targetEV(logAvg, E) {
  if (!E.auto) return Math.log2(E.fixed || 1) + (E.bias || 0);
  const ev = (Math.log2(E.key) - logAvg) * E.adapt;
  return Math.min(E.max, Math.max(E.min, ev)) + (E.bias || 0);
}
export function adaptEV(cur, target, E, dt) {
  const sp = target > cur ? E.speedUp : E.speedDown;   // opening up (into the dark) vs closing down
  return cur + (target - cur) * (1 - Math.exp(-sp * dt));
}

export const CHANNELS = { fade: 0, flash: 0, damage: 0, desaturate: 0, blur: 0, exposure: 0, vignette: 0, aberration: 0, distort: 0, letterbox: 0, tintAmount: 0, frost: 0, wet: 0 };
const COLORS = { fadeColor: [0, 0, 0], flashColor: [1, 1, 1], damageColor: [0.6, 0.02, 0.02], tint: [1, 1, 1] };

export class PostState {
  constructor(comfort = { flash: 1, motion: 1 }) {
    this.comfort = comfort; this.channels = { ...CHANNELS }; for (const k in COLORS) this.channels[k] = [...COLORS[k]];
    this.pulses = []; this.out = { ...CHANNELS }; for (const k in COLORS) this.out[k] = [...COLORS[k]];
    this.t = 0; this.flashes = [];
  }
  pulse(name, amount = 1, seconds = 0.3, color) {
    if (name === 'tint') name = 'tintAmount';
    if (!(name in CHANNELS)) return;
    if (name === 'flash' || (name === 'exposure' && amount > 0.5)) {
      this.flashes = this.flashes.filter(t => this.t - t < 1);
      if (this.flashes.length >= 3) return;
      this.flashes.push(this.t);
    }
    if (color) this.channels[name === 'tintAmount' ? 'tint' : name + 'Color'] = rgb(color);
    this.pulses.push({ name, amount, dur: Math.max(0.01, seconds), t: 0 });
  }
  update(dt) { this.t += dt; for (const p of this.pulses) p.t += dt; this.pulses = this.pulses.filter(p => p.t < p.dur); }
  resolve() {
    const o = this.out, c = this.channels;
    for (const k in CHANNELS) o[k] = +c[k] || 0;
    for (const k in COLORS) o[k] = rgb(c[k], COLORS[k]);
    for (const p of this.pulses) { const x = 1 - p.t / p.dur; o[p.name] += p.amount * x * x; }
    const fl = this.comfort.flash ?? 1, mo = this.comfort.motion ?? 1;
    o.flash = Math.min(1, o.flash * fl); if (o.exposure > 0) o.exposure *= fl;
    o.distort *= mo; o.aberration *= mo;
    return o;
  }
  reset() { Object.assign(this.channels, CHANNELS); this.pulses.length = 0; }
}
