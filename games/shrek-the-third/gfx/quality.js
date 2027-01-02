// Quality tiers, the automatic choice and the dynamic resolution governor. Pure logic.

// pom: [most march steps, reach in metres, self-shadow steps, self-shadow strength]
// ao: 0 off, 1 cheap, 2 full. gi: bounce samples. vol: volumetric steps. dof: blur taps.
// rig: shaped light on characters. faceShadow: size of the shadow map for the subject of a shot.
// taa: 1 temporal antialiasing with motion of characters, 2 with motion of everything. mblur: motion blur taps.
// msaa is the fallback where taa cannot run. meter: exposure measured from the frame.
// kit: [layer size, most layer slots] of the shared kit texture array, which grows as a set needs it.
export const TIERS = {
  min: { scale: 0.5, maxPixels: 2.2e5, shadows: 0, texSize: 256, lights: 2, particles: 0.2, debris: 0.2, cloth: 0, crowd: 0.2, foliage: 0.1, post: 0, detail: 0,
    msaa: 0, bloom: 0, ao: 0, gi: 0, vol: 0, rays: 0, dof: 0, fxaa: false, pom: [0, 0, 0, 0], aniso: 1, reflect: 0, kit: [128, 40], clouds: 0, shadowR: 20, water: 24, rig: 0, faceShadow: 0, taa: 0, mblur: 0, meter: 0 },
  low: { scale: 0.75, maxPixels: 8e5, shadows: 1024, texSize: 512, lights: 4, particles: 0.4, debris: 0.4, cloth: 0, crowd: 0.4, foliage: 0.35, post: 1, detail: 1,
    msaa: 0, bloom: 4, ao: 1, gi: 0, vol: 0, rays: 0, dof: 8, fxaa: true, pom: [8, 12, 0, 0], aniso: 2, reflect: 0, kit: [256, 44], clouds: 1, shadowR: 18, water: 48, rig: 1, faceShadow: 0, taa: 0, mblur: 0, meter: 1 },
  medium: { scale: 0.9, maxPixels: 1.5e6, shadows: 2048, texSize: 512, lights: 6, particles: 0.7, debris: 0.7, cloth: 1, crowd: 0.7, foliage: 0.65, post: 2, detail: 2,
    msaa: 0, bloom: 5, ao: 2, gi: 6, vol: 10, rays: 1, dof: 12, fxaa: true, pom: [14, 20, 4, 0.7], aniso: 4, reflect: 512, kit: [512, 44], clouds: 2, shadowR: 22, water: 72, rig: 1, faceShadow: 0, taa: 1, mblur: 0, meter: 1 },
  high: { scale: 1, maxPixels: 2.6e6, shadows: 2048, texSize: 1024, lights: 10, particles: 1, debris: 1, cloth: 1, crowd: 1, foliage: 1, post: 3, detail: 3,
    msaa: 4, bloom: 6, ao: 2, gi: 10, vol: 16, rays: 1, dof: 16, fxaa: true, pom: [24, 30, 8, 0.8], aniso: 8, reflect: 768, kit: [512, 48], clouds: 3, shadowR: 16, water: 110, rig: 1, faceShadow: 1024, taa: 2, mblur: 10, meter: 1 },
  ultra: { scale: 1.15, maxPixels: 5e6, shadows: 4096, texSize: 1024, lights: 14, particles: 1.3, debris: 1.3, cloth: 1, crowd: 1.2, foliage: 1.3, post: 4, detail: 4,
    msaa: 4, bloom: 6, ao: 2, gi: 14, vol: 24, rays: 1, dof: 24, fxaa: true, pom: [36, 44, 12, 0.85], aniso: 16, reflect: 1024, kit: [512, 56], clouds: 4, shadowR: 20, water: 150, rig: 1, faceShadow: 2048, taa: 2, mblur: 14, meter: 1 },
};
export const LEVELS = Object.keys(TIERS);

export function pickTier(gpu = '', mobile = false, memory = 8, cores = 8) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (mobile) {
    if (memory <= 3 || cores <= 4 && !/Apple/i.test(gpu)) return 'low';
    return /Apple/i.test(gpu) || /Adreno.*\b(7[3-9]\d|8\d\d)\b|Immortalis|Mali-G7[12]\d|Xclipse/i.test(gpu) ? 'medium' : 'low';
  }
  if (memory <= 2) return 'low';
  if (/Mali|Adreno|PowerVR/i.test(gpu)) return 'low';
  if (/Intel(?!.*Arc)/i.test(gpu) || /UHD|Iris/i.test(gpu)) return 'medium';
  return 'high';
}

export const GOV = { windowSec: 2, graceSec: 3, slowSec: 1 / 40, fastSec: 1 / 56, minScale: 0.6, stepDown: 0.1, stepUp: 0.05, stuckWindows: 3 };

// Trades resolution for frame rate. sample(dt) -> null | 'resize' | 'lower'.
export class Governor {
  constructor() { this.capped = false; this.reset(); }
  reset() { this.t = 0; this.n = 0; this.even = 0; this.scale = 1; this.stuck = 0; this.grace = GOV.graceSec; this.tries = 0; }
  sample(dt) {
    if (!(dt > 0) || dt > 0.5) return null;
    if (this.grace > 0) { this.grace -= dt; return null; }
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < GOV.windowSec) return null;
    const avg = this.t / this.n, even = this.even / this.n > 0.85; this.t = this.n = this.even = 0;
    // A steady 30 fps that ignores two cuts is a capped display (phones saving power).
    if (this.capped && avg < 1 / 40) this.capped = false;
    else if (!this.capped && even && this.tries >= 2) { this.capped = true; this.tries = 0; this.scale = 1; return 'resize'; }
    const slow = this.capped ? 1 / 24 : GOV.slowSec, fast = this.capped ? 1 / 28 : GOV.fastSec;
    let s = this.scale;
    if (avg > slow) { s = Math.max(GOV.minScale, s - (avg > 1 / 22 ? 0.2 : GOV.stepDown)); this.tries = even ? this.tries + 1 : 0; }
    else { this.tries = 0; if (avg < fast) s = Math.min(1, s + GOV.stepUp); }
    s = Math.round(s * 100) / 100;
    this.stuck = s <= GOV.minScale && avg > (this.capped ? 1 / 20 : 1 / 26) ? this.stuck + 1 : 0;
    if (this.stuck >= GOV.stuckWindows) { this.stuck = 0; return 'lower'; }
    if (s !== this.scale) { this.scale = s; return 'resize'; }
    return null;
  }
}
