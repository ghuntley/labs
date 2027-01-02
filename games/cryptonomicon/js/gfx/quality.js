// pom: most steps along a view ray through surface relief; pomM: how far relief reaches.
// ao, contact, gi, vol, dof: samples for occlusion, contact shadows, bounced light,
// volumetric light and depth of field. taa: temporal antialiasing. fine: smoothed characters.
// clutter: density of scattered dressing.
export const QUALITY = {
  min: { scale: 0.5, maxPx: 0.16e6, shadow: 0, lights: 2, post: false, tex: 128, foliage: 0.35, parts: 0.3, msaa: 0, lite: true,
    pom: 3, refine: 0, pomShade: 0, pomM: 8, bevel: 0, clutter: 0.3, detail: 0 },
  low: { scale: 0.8, maxPx: 0.8e6, shadow: 1024, lights: 3, post: true, bloom: 3, ao: 6, contact: 4, gi: 0, vol: 6, dof: 6, tex: 256, foliage: 0.55, parts: 0.5, msaa: 0, aniso: 2,
    pom: 8, refine: 2, pomShade: 0, pomM: 12, bevel: 300, clutter: 0.5, detail: 1 },
  medium: { scale: 1, maxPx: 1.5e6, shadow: 2048, lights: 5, post: true, bloom: 4, ao: 8, contact: 8, gi: 6, vol: 12, dof: 12, tex: 512, foliage: 0.8, parts: 0.8, msaa: 2, taa: 1, keyShadow: 1024, probe: 1, aniso: 4,
    pom: 16, refine: 3, pomShade: 4, pomM: 24, bevel: 1200, clutter: 0.8, detail: 2 },
  high: { scale: 1.5, maxPx: 2.4e6, shadow: 2048, lights: 6, post: true, bloom: 5, ao: 12, contact: 12, gi: 8, vol: 20, dof: 16, rays: 16, tex: 1024, foliage: 1, parts: 1, msaa: 4, taa: 1, keyShadow: 1024, probe: 1, aniso: 8,
    pom: 24, refine: 4, pomShade: 6, pomM: 34, bevel: 2500, clutter: 1, detail: 2, fine: 1 },
  ultra: { scale: 2, maxPx: 4.2e6, shadow: 4096, lights: 8, post: true, bloom: 6, ao: 16, contact: 16, gi: 12, vol: 32, dof: 24, rays: 24, tex: 1024, foliage: 1.3, parts: 1.3, msaa: 4, taa: 1, keyShadow: 2048, probe: 1, aniso: 16,
    pom: 40, refine: 5, pomShade: 10, pomM: 50, bevel: 4000, clutter: 1.3, detail: 2, fine: 1 },
};
export const TIERS = Object.keys(QUALITY);

export function autoQuality({ gpu = '', mobile = false, cores = 4, memory = 8, hdr = true } = {}) {
  if (!hdr) return 'min'; // a few phones cannot render to floating-point targets
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (mobile || /mali|adreno|powervr/i.test(gpu)) return 'low';
  if (memory <= 4 || cores <= 2 || (/intel/i.test(gpu) && !/arc/i.test(gpu))) return 'medium';
  return 'high';
}

// Lowers render scale when frames run long, then asks for a cheaper tier.
// Phones saving power hold every frame to 30 a second; that steady pace is left alone.
export class Governor {
  constructor() { this.reset(); }
  reset() { this.t = 0; this.n = 0; this.even = 0; this.dyn = 1; this.stuck = 0; this.grace = 3; }
  sample(dt) {
    if (this.grace > 0) { this.grace -= dt; return null; }
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.0025) this.even++;
    if (this.t < 2.5) return null;
    const avg = this.t / this.n, capped = this.even > this.n * 0.9; this.t = this.n = this.even = 0;
    if (capped) { this.stuck = 0; return null; }
    let d = this.dyn;
    if (avg > 1 / 38) d = Math.max(0.65, d - 0.1); else if (avg < 1 / 56) d = Math.min(1, d + 0.05);
    this.stuck = d <= 0.66 && avg > 1 / 28 ? this.stuck + 1 : 0;
    if (this.stuck >= 3) { this.stuck = 0; return 'lower'; }
    if (Math.abs(d - this.dyn) > 0.01) { this.dyn = d; return 'resize'; }
    return null;
  }
}
