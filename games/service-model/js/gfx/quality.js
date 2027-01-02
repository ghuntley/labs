// Graphics tiers and the choice between them.
// relief: most steps marched through a height field; reliefM: how far it reaches;
// reliefSh: steps of self-shadowing; hgt: size of height fields.
// contact, gi, vol: steps of contact shadows, screen bounce and volumetric light.
// With vol 0 only lamps and beams light the air; with contact 0 the decals along wall feet stand in.
export const QUALITY = {
  min: { scale: 0.5, maxPx: 0.12e6, lights: 2, shadow: 0, bloom: 0, fxaa: false, parts: 0.3, detail: 0, tex: 128, atlas: 0.25, lod: 1, keep: 4 },
  low: { scale: 0.75, maxPx: 0.7e6, lights: 4, shadow: 1024, bloom: 3, fxaa: false, parts: 0.5, detail: 1, tex: 512, atlas: 0.5, lod: 1, keep: 3,
    relief: 8, reliefM: 12, reliefSh: 0, hgt: 256, ao: 4, aoDiv: 3, contact: 0, gi: 0, vol: 0, dof: 6 },
  medium: { scale: 1, maxPx: 1.4e6, lights: 6, shadow: 2048, bloom: 4, fxaa: true, parts: 0.8, detail: 2, tex: 512, atlas: 1, ao: 8, refl: 0.35, aniso: 4, keep: 4,
    relief: 20, reliefM: 28, reliefSh: 6, hgt: 512, contact: 6, gi: 6, vol: 10, dof: 8 },
  high: { scale: 1.5, maxPx: 2.4e6, lights: 8, shadow: 2048, bloom: 5, fxaa: true, soft: true, parts: 1, detail: 2, tex: 1024, atlas: 1, ao: 12, refl: 0.5, dof: 12, streak: true, aniso: 8, keep: 3,
    relief: 32, reliefM: 40, reliefSh: 10, hgt: 512, contact: 10, gi: 8, vol: 16 },
  ultra: { scale: 2, maxPx: 4.2e6, lights: 12, shadow: 4096, bloom: 6, fxaa: true, soft: true, parts: 1.3, detail: 2, tex: 1024, atlas: 1, ao: 16, refl: 0.75, dof: 20, streak: true, aniso: 16, keep: 4,
    relief: 48, reliefM: 60, reliefSh: 14, hgt: 512, contact: 14, gi: 12, vol: 24 },
};
export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
export const TIER_NAMES = { auto: 'Automatic', min: 'Lowest', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
export const validQuality = q => q === 'auto' || TIERS.includes(q);

// What "Automatic" picks for a device. `gpu` is the unmasked renderer string.
export function autoQuality({ gpu = '', mobile = false, cores = 4, memory = 8, cap = null } = {}) {
  let q;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) q = 'min';
  else if (mobile) q = 'low';
  else if (memory <= 4 || cores <= 2) q = 'medium';
  // integrated laptop graphics start a step down
  else if (/intel/i.test(gpu) && !/arc/i.test(gpu)) q = 'medium';
  else if (/mali|adreno|powervr/i.test(gpu)) q = 'low';
  else q = 'high';
  // a step down learned from an earlier slow session
  if (cap && TIERS.includes(cap) && TIERS.indexOf(cap) < TIERS.indexOf(q)) q = cap;
  return q;
}
// `crawl`: even Low runs far too slowly to play
export const lowerTier = (q, crawl = false) => TIERS[Math.max(crawl ? 0 : 1, TIERS.indexOf(q) - 1)];

// Trades resolution for frame rate, then asks for a lower tier.
export class Governor {
  // `capped`: the device may hold frames to 30 a second to save power, as iPhones do
  constructor(capped = false) { this.t = 0; this.n = 0; this.dyn = 1; this.stuck = 0; this.grace = 3; this.capped = capped; this.even = 0; }
  // returns 'resize', 'lower' or null
  sample(dt) {
    if (this.grace > 0) { this.grace -= dt; return null; }
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < 2.5) return null;
    const avg = this.avg = this.t / this.n, held = this.capped && this.even > this.n * 0.85; this.t = this.n = this.even = 0;
    if (held) { this.stuck = 0; return null; } // a steady 30 is a power-saving cap, and fewer pixels would not lift it
    let d = this.dyn;
    if (avg > 1 / 40) d = Math.max(0.6, d - (avg > 1 / 22 ? 0.2 : 0.1)); else if (avg < 1 / 57) d = Math.min(1, d + 0.05);
    d = Math.round(d * 100) / 100;
    this.stuck = d <= 0.6 && avg > 1 / 26 ? this.stuck + 1 : 0;
    if (this.stuck >= 3) { this.stuck = 0; return 'lower'; }
    if (d !== this.dyn) { this.dyn = d; return 'resize'; }
    return null;
  }
}
