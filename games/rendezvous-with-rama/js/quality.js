// Graphics tiers and the automatic governor.
// pom: most steps marched through relief (0 = flat); pomShadow: steps toward the light; sil: clip silhouettes.
// ao: occlusion samples; contact: contact shadow steps; gi: bounce light; vol: volumetric light steps (1 = analytic only);
// dof: depth of field samples; clutter: share of scattered dressing.
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.3e6, msaa: 0, bloom: 0, ao: 0, contact: 0, gi: 0, vol: 0, dof: 0, rays: 0, flare: 0, blur: 0, shadow: 0, detail: 0, pom: 0, pomShadow: 0, sil: 0, relief: 128, tex: 0.25, aniso: 1, fxaa: false, density: 0.3, clutter: 0.25, seg: 96, lights: 1 },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 6, contact: 0, gi: 0, vol: 1, dof: 0, rays: 0, flare: 0, blur: 0, shadow: 1024, detail: 1, pom: 8, pomShadow: 0, sil: 1, relief: 256, tex: 0.5, aniso: 2, density: 0.5, clutter: 0.5, seg: 160, lights: 2 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 8, contact: 8, gi: 0, vol: 10, dof: 12, rays: 0, flare: 1, blur: 0, shadow: 2048, detail: 1, pom: 14, pomShadow: 6, sil: 1, relief: 512, tex: 1, aniso: 4, density: 0.75, clutter: 0.75, seg: 256, lights: 3 },
  high: { name: 'High', scale: 1, maxPx: 2.4e6, msaa: 4, bloom: 6, ao: 10, contact: 12, gi: 1, vol: 16, dof: 20, rays: 1, flare: 1, blur: 1, shadow: 2048, detail: 1, pom: 24, pomShadow: 10, sil: 1, relief: 512, tex: 1, aniso: 8, density: 1, clutter: 1, seg: 384, lights: 4 },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 14, contact: 16, gi: 1, vol: 24, dof: 32, rays: 1, flare: 1, blur: 1, shadow: 4096, detail: 1, pom: 32, pomShadow: 14, sil: 1, relief: 512, tex: 1, aniso: 16, density: 1.3, clutter: 1.3, seg: 512, lights: 4 },
};
// Phones and tablets keep every technique but spend less on each.
const HANDHELD = { ao: 8, contact: 6, gi: 0, vol: 8, dof: 10, pom: 12, pomShadow: 4, relief: 256, clutter: 0.6, msaa: 0 };
export function tier(level, mobile = false) {
  const q = { ...QUALITY[level] };
  if (mobile) for (const k in HANDHELD) q[k] = Math.min(q[k], HANDHELD[k]);
  return q;
}
export const LEVELS = Object.keys(QUALITY);

export function pickQuality(gpu = '', mobile = false) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (mobile) return /Apple GPU|Adreno.*(7[3-9]|8)\d|Immortalis|Mali-G7[12]/i.test(gpu) ? 'medium' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(gpu)) return 'medium';
  return 'high';
}

// After the browser has taken the graphics context away, start one tier lower.
export const safer = (level, drops = 0) => LEVELS[Math.max(0, LEVELS.indexOf(level) - Math.max(0, drops | 0))];

// Lowers render scale when frames run long, then asks for a lower tier.
// Phones often hold a steady 30 frames a second to save power, so `low` sits beneath that there.
export class Governor {
  constructor(low = 40) { this.low = low; this.t = 0; this.n = 0; this.good = 0; this.bad = 0; this.scale = 1; }
  reset() { this.t = this.n = this.good = this.bad = 0; }
  sample(dt) {
    if (dt > 0.5) return null;
    this.t += dt; this.n++;
    if (this.t < 2) return null;
    const fps = this.n / this.t; this.t = this.n = 0;
    if (fps < this.low) {
      this.good = 0;
      if (this.scale > 0.65) { this.scale = Math.max(0.65, this.scale - 0.1); return 'scale'; }
      if (++this.bad >= 3) { this.bad = 0; this.scale = 1; return 'tier'; }
    } else {
      this.bad = 0;
      if (fps > 56 && this.scale < 1 && ++this.good > 3) { this.good = 0; this.scale = Math.min(1, this.scale + 0.05); return 'scale'; }
    }
    return null;
  }
}
