// Comfort limits applied to post channels. Pure JS so the timing rules can be unit tested.
// `settings` is the live preferences object; every value is read again each frame.
import { TUNE } from './tuning.js';

const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const num = v => (Number.isFinite(v) ? v : 0);

export function comfortOf(settings, key) {
  const v = settings?.[key];
  if (v === undefined || v === null) return 1;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return Number.isFinite(+v) ? clamp01(+v) : 1;
}

// Limits full-screen flashes to TUNE.maxFlashesPerSec and scales them by settings.flash.
export class FlashLimiter {
  constructor() { this.reset(); }
  reset() { this.prev = 0; this.out = 0; this.starts = []; this.clock = 0; this.gain = 1; this.held = 0; }
  update(v, dt, comfort = 1) {
    v = Math.max(0, num(v));
    this.clock += Math.max(0, dt);
    this.starts = this.starts.filter(t => this.clock - t < 1);
    if (v - this.prev > 0.15) {
      // a new flash: refuse extra ones beyond the safe rate
      if (this.starts.length >= TUNE.maxFlashesPerSec) this.gain = 0.15;
      else { this.starts.push(this.clock); this.gain = 1; }
    }
    this.prev = v;
    let target = Math.min(v, 1.5) * this.gain * comfort;
    // reduced settings also soften the onset
    if (comfort < 1 && target > this.out && dt > 0) target = this.out + (target - this.out) * Math.min(1, dt * (8 + 60 * comfort));
    this.out = comfort <= 0 ? 0 : target;
    return this.out;
  }
}

// Turn raw post channels into what is actually drawn.
export function comfortPost(post = {}, settings = {}, limiter = null, dt = 0, out = {}) {
  const flash = comfortOf(settings, 'flash'), motion = comfortOf(settings, 'motion'), shake = comfortOf(settings, 'shake');
  out.flashK = flash; out.motionK = motion; out.shakeK = shake;
  out.fade = clamp01(num(post.fade));
  out.slowmo = clamp01(num(post.slowmo));
  out.code = clamp01(num(post.code));
  out.desat = clamp01(num(post.desat));
  out.blur = clamp01(num(post.blur));
  out.damage = clamp01(num(post.damage));
  out.vignette = clamp01(num(post.vignette));
  out.exposure = Math.max(-8, Math.min(8, num(post.exposure)));
  out.letterbox = clamp01(num(post.letterbox));
  out.flash = limiter ? limiter.update(post.flash, dt, flash) : Math.min(1.5, Math.max(0, num(post.flash))) * flash;
  const gl = clamp01(num(post.glitch));
  out.glitch = gl * Math.max(flash, 0.25 * motion);          // colour tearing and blocks
  out.glitchMove = gl * motion;                              // displacement
  out.glitchShake = gl * shake;                              // frame jitter
  out.aberration = clamp01(num(post.aberration)) * (0.3 + 0.7 * motion);
  out.warp = out.slowmo * motion;                            // bullet-time lens push and radial streaks
  out.damagePulse = out.damage * flash;
  // whiteout is a story transition: it still completes at 0, but arrives gently
  out.whiteout = clamp01(num(post.whiteout));
  out.whiteoutBloom = out.whiteout * flash;
  out.motionBlur = motion;
  return out;
}

// Deterministic lightning schedule.
export class Lightning {
  constructor(seed = 1) { this.reset(seed); }
  reset(seed = 1) { this.s = (seed * 2654435761) >>> 0 || 1; this.wait = 1.5 + this.rand() * 3; this.t = -1; this.power = 0; this.az = 0; this.el = 0.3; this.seed = 0; }
  rand() { this.s = (this.s * 1664525 + 1013904223) >>> 0; return this.s / 4294967296; }
  strike(power = 1, az, el) { this.t = 0; this.power = power; this.az = az ?? this.rand() * Math.PI * 2; this.el = el ?? 0.15 + this.rand() * 0.35; this.seed = this.rand() * 100; }
  // amount 0..1 scales frequency and strength. Returns current brightness.
  update(dt, amount, comfort = 1) {
    if (this.t < 0) {
      if (amount > 0) { this.wait -= dt * (0.4 + 0.6 * amount); if (this.wait <= 0) { this.strike(0.5 + 0.5 * this.rand() * Math.min(1, amount + 0.3)); this.wait = TUNE.lightningMinGapSec + this.rand() * (TUNE.lightningMaxGapSec - TUNE.lightningMinGapSec); } }
      if (this.t < 0) return 0;
    }
    this.t += dt;
    const u = this.t / TUNE.lightningSec;
    if (u >= 1) { this.t = -1; return 0; }
    // two return strokes, then a fade; with reduced flashing a single soft swell
    const hard = Math.exp(-u * 5) * (0.65 + 0.35 * Math.cos(u * 22)) + 0.6 * Math.exp(-Math.abs(u - 0.3) * 18);
    const soft = Math.sin(Math.PI * u) * 0.5;
    return Math.max(0, (soft + (hard - soft) * comfort) * this.power * comfort);
  }
}
