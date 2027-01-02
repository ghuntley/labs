// Graphics tiers. surf: weathering, wear and seams. pom: steps marched through surface relief, poms: steps of its
// self-shadow, reach: metres it is drawn to. cs: contact shadow steps. gi: screen bounce samples. dof: blur samples.
export const QUALITY = {
  min: { scale: 0.5, maxPx: 0.1e6, lights: 2, shadow: 0, shq: 0, occ: 0, bloom: 0, ao: 0, vol: 0, fxaa: false, lite: true, tex: 128, atlas: 0.25, parts: 0.3, aniso: 1, far: 45, clutter: 0.4, decals: 0.3, detail: 0 },
  low: { scale: 0.8, maxPx: 0.6e6, lights: 4, shadow: 1024, shq: 0, occ: 0, bloom: 3, ao: 0, vol: 0, fxaa: false, lite: true, tex: 512, atlas: 0.5, parts: 0.5, aniso: 2, far: 70, clutter: 0.6, decals: 0.6, detail: 0.5, worn: 1 },
  medium: { scale: 1, maxPx: 1.3e6, lights: 6, shadow: 1024, shq: 1, occ: 4, bloom: 4, ao: 8, vol: 10, fxaa: true, tex: 512, atlas: 1, parts: 0.8, aniso: 4, far: 90, clutter: 0.85, decals: 0.85, detail: 0.8, surf: 1, pom: 14, poms: 0, reach: 11, cs: 6, gi: 0, dof: 12 },
  high: { scale: 1.5, maxPx: 2.3e6, lights: 8, shadow: 2048, shq: 2, occ: 6, bloom: 5, ao: 12, vol: 16, fxaa: true, tex: 1024, atlas: 1, parts: 1, aniso: 8, far: 120, clutter: 1, decals: 1, detail: 1, surf: 2, pom: 24, poms: 6, reach: 16, cs: 10, gi: 6, dof: 20 },
  ultra: { scale: 2, maxPx: 4e6, lights: 12, shadow: 4096, shq: 2, occ: 8, bloom: 6, ao: 16, vol: 24, fxaa: true, tex: 1024, atlas: 1, parts: 1.3, aniso: 16, far: 160, clutter: 1, decals: 1, detail: 1, surf: 2, pom: 36, poms: 10, reach: 24, cs: 14, gi: 8, dof: 28 },
};
export const TIERS = Object.keys(QUALITY);
export const TIER_NAMES = { auto: 'Auto', min: 'Lowest', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };

export function autoQuality({ gpu = '', mobile = false, cores = 4, memory = 8, tablet = false } = {}) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (mobile || /mali|adreno|powervr/i.test(gpu)) {
    // recent Apple and flagship Android chips carry the fuller look; the governor steps down if they cannot
    const adreno = +(/adreno\D*(\d{3})/i.exec(gpu)?.[1] || 0);
    if (/apple/i.test(gpu) || adreno >= 730 || /immortalis|xclipse/i.test(gpu) || (tablet && memory >= 8 && !/mali|powervr/i.test(gpu))) return memory >= 4 ? 'medium' : 'low';
    return 'low';
  }
  if (memory <= 4 || cores <= 2 || (/intel/i.test(gpu) && !/arc/i.test(gpu))) return 'medium';
  return 'high';
}
export const lowerTier = q => TIERS[Math.max(0, TIERS.indexOf(q) - 1)];

// Lowers internal resolution when frames run long, then asks for a lower tier.
// A steady 30 frames a second that does not improve at lower resolution is a cap
// (battery saver), and is left alone.
export class Governor {
  constructor() { this.capped = false; this.reset(); }
  reset() { this.t = 0; this.n = 0; this.even = 0; this.dyn = 1; this.stuck = 0; this.grace = 3; this.trial = 0; }
  sample(dt) {
    if (dt > 0.5) return null;
    if (this.grace > 0) { this.grace -= dt; return null; }
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < 2.5) return null;
    const avg = this.t / this.n, steady = this.even / this.n > 0.85; this.t = 0; this.n = 0; this.even = 0;
    if (this.capped && avg < 1 / 45) this.capped = false;
    if (steady && !this.capped) {
      if (++this.trial > 2) { this.capped = true; this.dyn = 1; this.stuck = 0; return 'resize'; }
    } else if (!steady) this.trial = 0;
    const slow = this.capped ? 1 / 24 : 1 / 40, fast = this.capped ? 1 / 28.5 : 1 / 57;
    let d = this.dyn;
    if (avg > slow) d = Math.max(0.6, d - (avg > slow * 1.5 ? 0.2 : 0.1)); else if (avg < fast) d = Math.min(1, d + 0.05);
    d = Math.round(d * 100) / 100;
    this.stuck = d <= 0.6 && avg > slow ? this.stuck + 1 : 0;
    if (this.stuck >= 3) { this.stuck = 0; return 'lower'; }
    if (d !== this.dyn) { this.dyn = d; return 'resize'; }
    return null;
  }
}
