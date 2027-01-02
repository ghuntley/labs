// Choices that depend on the screen and the machine. Pure, so they can be tested.
import { T } from './tuning.js';

export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];

// What each tier draws. ao, dof: 0 off, 1 light, 2 full. gi: bounced light. vol: steps of volumetric light.
// relief: row of RELIEF. dress: share of clutter and decals.
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.25e6, post: 0, msaa: 0, bloom: 0, ao: 0, gi: 0, vol: 0, rays: 0, dof: 0, shadow: 0, detail: 0, relief: 0, dress: 0, lights: 0, scatter: 0.15, crowd: 2, fx: 0.3, aniso: 1, texMax: 256 },
  low: { name: 'Low', scale: 0.7, maxPx: 0.8e6, post: 1, msaa: 0, bloom: 4, ao: 0, gi: 0, vol: 0, rays: 0, dof: 0, shadow: 1024, detail: 1, relief: 1, dress: 0.4, lights: 2, scatter: 0.4, crowd: 4, fx: 0.5, aniso: 2, texMax: 512 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, post: 1, msaa: 0, bloom: 5, ao: 1, gi: 0, vol: 10, rays: 1, dof: 1, shadow: 2048, detail: 1, relief: 2, dress: 0.7, lights: 4, scatter: 0.7, crowd: 6, fx: 0.8, aniso: 4, texMax: 1024 },
  high: { name: 'High', scale: 1, maxPx: 2.3e6, post: 1, msaa: 4, bloom: 6, ao: 2, gi: 1, vol: 20, rays: 1, dof: 2, shadow: 2048, detail: 1, relief: 3, dress: 1, lights: 6, scatter: 1, crowd: 8, fx: 1, aniso: 8, texMax: 2048 },
  ultra: { name: 'Ultra', scale: 1.3, maxPx: 4.5e6, post: 1, msaa: 4, bloom: 6, ao: 2, gi: 1, vol: 32, rays: 1, dof: 2, shadow: 4096, detail: 1, relief: 4, dress: 1.3, lights: 8, scatter: 1.4, crowd: 10, fx: 1.3, aniso: 16, texMax: 2048 },
};
// Cost of relief at each tier: most steps, refinements, shadow steps, reach in metres.
export const RELIEF = [null, { steps: 8, refine: 0, shade: 0, reach: 9, clip: 1 }, { steps: 14, refine: 1, shade: 4, reach: 16, clip: 1 }, { steps: 24, refine: 2, shade: 8, reach: 26, clip: 1 }, { steps: 32, refine: 3, shade: 12, reach: 36, clip: 1 }];

// Which arrangement of the interface suits this screen.
export const layoutFor = (w, h) => (h > w || (w < 560 && h > 420) ? 'tall' : h <= 540 || w < 900 ? 'short' : 'wide');

// iPads introduce themselves as Macs; their touch points give them away.
export function isHandheld({ ua = '', platform = '', touchPoints = 0, coarse = false }) {
  return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (platform === 'MacIntel' && touchPoints > 1);
}

export function tierFor(gpu, handheld, { memory = 8, cores = 8 } = {}) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (handheld) {
    if (memory <= 3 || cores <= 2) return 'low';
    return /Apple|Adreno.*(7[3-9]|8)\d\d|Immortalis|Xclipse 9/i.test(gpu) ? 'medium' : 'low';
  }
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(gpu)) return 'medium';
  return 'high';
}
export const lower = (tier, n = 1) => TIERS[Math.max(0, TIERS.indexOf(tier) - n)];

// Trades resolution for frame rate. A screen held at a steady 30 frames a second,
// as phones do to save power, is left sharp.
export class Governor {
  constructor() { this.reset(); this.capped = false; }
  reset() { this.t = 0; this.n = 0; this.sq = 0; this.good = 0; this.slow = 0; this.scale = 1; this.probe = null; }
  // Returns true when `scale` changed. `strained` is set when even the lowest scale is too slow.
  sample(dt) {
    if (dt > 0.5 || dt <= 0) return false;
    this.t += dt; this.sq += dt * dt; this.n++;
    if (this.t < T.adaptWindowS) return false;
    const fps = this.n / this.t, mean = this.t / this.n, jitter = Math.sqrt(Math.max(0, this.sq / this.n - mean * mean)) / mean;
    this.t = this.sq = this.n = 0;
    const was = this.scale;
    if (this.capped) { if (fps > 40) this.capped = false; else if (fps > 26) return false; }
    if (this.probe) {
      const p = this.probe; this.probe = null;
      if (fps < p.fps * 1.08 && jitter < 0.12 && fps > 27 && fps < 32) { this.capped = true; this.scale = p.scale; return true; }
    }
    if (fps < T.adaptLowFps) {
      this.good = 0;
      if (this.scale > T.adaptMinScale + 1e-6) {
        const steady = fps > 27 && fps < 32 && jitter < 0.12;
        if (steady) this.probe = { fps, scale: this.scale };
        this.scale = Math.max(T.adaptMinScale, this.scale - (steady ? 0.3 : 0.1));
      } else if (fps < T.adaptFloorFps && ++this.slow >= 3) { this.strained = true; this.slow = 0; }
    } else {
      this.slow = 0;
      if (fps > T.adaptHighFps && this.scale < 1 && ++this.good > 3) { this.scale = Math.min(1, this.scale + 0.05); this.good = 0; }
    }
    return this.scale !== was;
  }
}
