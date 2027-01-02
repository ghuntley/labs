// Live full-screen channels, one-shot pulses and the comfort limits applied to them.
import { clamp } from './util.js';
import { rgb } from './descriptors.js';

export const MAX_FLASHES_PER_SEC = 3;
export const CHANNELS = ['fade', 'flash', 'damage', 'desaturate', 'blur', 'exposure', 'vignette', 'aberration', 'distort', 'letterbox', 'tintAmount', 'frost', 'wet', 'glitch', 'heat',
  'radialBlur', 'warp', 'swirl', 'ripple', 'ghost', 'posterize', 'static', 'thermal', 'warmth'];
const COLORS = { fade: 'fadeColor', flash: 'flashColor', damage: 'damageColor', tintAmount: 'tint' };

export const makePost = () => ({
  fade: 0, fadeColor: [0, 0, 0], flash: 0, flashColor: [1, 1, 1], damage: 0, damageColor: [0.5, 0.02, 0.01],
  desaturate: 0, blur: 0, exposure: 0, vignette: 0, aberration: 0, distort: 0, letterbox: 0, tint: [1, 1, 1], tintAmount: 0, frost: 0, wet: 0, glitch: 0, heat: 0,
  radialBlur: 0, warp: 0, swirl: 0, ripple: 0, ghost: 0, posterize: 0, static: 0, thermal: 0, warmth: 0,
  center: [0.5, 0.5], waves: [],
});
const ALIASES = { tint: 'tintAmount', water: 'wet', desat: 'desaturate', saturation: 'desaturate', speedBlur: 'radialBlur', zoomBlur: 'radialBlur', posterise: 'posterize', ghosting: 'ghost', noise: 'static' };
// Channels that move the picture obey comfort.motion.
export const MOTION_CHANNELS = ['aberration', 'distort', 'heat', 'radialBlur', 'warp', 'swirl', 'ripple', 'ghost'];
export const channelName = n => ALIASES[n] || n;
export const comfortOf = (c, k) => { const v = c?.[k]; return v === undefined || v === null ? 1 : typeof v === 'boolean' ? +v : Number.isFinite(+v) ? clamp(+v) : 1; };

// At most three flashes start in any second; extra ones are held down.
export class FlashLimiter {
  constructor(max = MAX_FLASHES_PER_SEC) { this.max = max; this.starts = []; this.clock = 0; this.prev = 0; this.gain = 1; this.out = 0; }
  allow(now = this.clock) { this.starts = this.starts.filter(t => now - t < 1); if (this.starts.length >= this.max) return false; this.starts.push(now); return true; }
  update(v, dt, comfort = 1) {
    this.clock += Math.max(0, dt);
    if (v - this.prev > 0.15) this.gain = this.allow() ? 1 : 0.1;
    this.prev = v;
    let t = clamp(v, 0, 1.5) * this.gain * comfort;
    if (comfort < 1 && t > this.out && dt > 0) t = this.out + (t - this.out) * Math.min(1, dt * (8 + 60 * comfort));
    return (this.out = comfort <= 0 ? 0 : t);
  }
}

export class PostState {
  constructor(channels = makePost()) { this.layer = {}; this.channels = channels; this.pulses = []; this.limiter = new FlashLimiter(); this.out = makePost(); this.ramps = {}; }
  pulse(name, amount = 1, seconds = 0.3, color) {
    name = ALIASES[name] || name;
    if (!CHANNELS.includes(name)) return;
    if (color && COLORS[name]) this.channels[COLORS[name]] = rgb(color);
    this.pulses.push({ name, amount, seconds: Math.max(seconds, 1e-3), t: 0 });
  }
  // A second, independent set of channels owned by an effects module. Replaces the previous one.
  setLayer(s) { this.layer = s || {}; }
  // Ease a channel to a value.
  to(name, value, seconds = 0.5) { name = ALIASES[name] || name; if (seconds <= 0) { this.channels[name] = value; delete this.ramps[name]; } else this.ramps[name] = { from: this.channels[name], to: value, t: 0, s: seconds }; }
  update(dt, comfort) {
    const c = this.channels, o = this.out;
    for (const k in this.ramps) { const r = this.ramps[k]; r.t += dt; const u = clamp(r.t / r.s); c[k] = r.from + (r.to - r.from) * u; if (u >= 1) delete this.ramps[k]; }
    for (const k of CHANNELS) o[k] = Number.isFinite(c[k]) ? c[k] : 0;
    const L = this.layer; let flashC = null;
    for (const k in L) {
      const v = L[k], n = ALIASES[k] || k;
      if (k === 'flash' && Array.isArray(v)) { o.flash += v[3] || 0; if (v[3] > 0) flashC = v; }
      else if (typeof v === 'number' && Number.isFinite(v) && n in o) o[n] += v;
    }
    o.waves = [...(c.waves || []), ...(L.waves || [])].slice(0, 4);
    for (const p of this.pulses) {
      const u = p.t / p.seconds, a = Math.min(1, u * 8 + 0.35), k = a * (1 - u) * (1 - u);
      o[p.name] += p.amount * k; p.t += dt;
    }
    this.pulses = this.pulses.filter(p => p.t < p.seconds);
    const flash = comfortOf(comfort, 'flash'), motion = comfortOf(comfort, 'motion');
    for (const k of CHANNELS) o[k] = k === 'exposure' ? clamp(o[k], -8, 8) : k === 'warmth' || k === 'swirl' ? clamp(o[k], -1, 1) : k === 'flash' ? o[k] : clamp(o[k]);
    o.flash = this.limiter.update(o.flash, dt, flash);
    if (o.exposure > 0) o.exposure *= flash;
    for (const k of MOTION_CHANNELS) o[k] *= motion;
    o.static *= flash; o.center = L.center || c.center || [0.5, 0.5]; o.glitch *= Math.max(motion, flash * 0.5) * (flash > 0 || motion > 0 ? 1 : 0); if (motion <= 0) o.waves = []; else if (motion < 1) o.waves = o.waves.map(w => ({ ...w, strength: (w.strength ?? 1) * motion })); o.damage *= 0.4 + 0.6 * flash;
    o.motion = motion;
    for (const k of Object.values(COLORS)) o[k] = rgb(c[k], o[k]);
    if (flashC) o.flashColor = [flashC[0], flashC[1], flashC[2]];
    return o;
  }
}

// Uniforms of a custom pass in one form: { name: { value } }. Plain numbers, arrays and textures are accepted.
export function passUniforms(u = {}) {
  const o = {};
  for (const k in u) { const v = u[k]; o[k] = v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype && 'value' in v ? v : { value: v }; }
  return o;
}
