// Graphics tiers and the choice between them.
// `dense` lets a small, high-density screen spend up to `fillPx` of the tier's budget.
// pom: fewest and most steps through relief; pomShadow: steps toward the light; pomReach: metres it lasts.
// rich: 0 trims surface shading for phones. contact: steps of screen-space contact shadow. gi: screen-space bounce.
// vol: lamps that light the haze; volSteps: steps through sunlit haze. dof: samples of depth of field. dress: share of clutter.
export const QUALITY = {
  min: { scale: 0.5, maxPx: 0.16e6, lights: 0, shadow: 0, bloom: 0, ao: 0, refl: 0, tex: 256, aniso: 1, crowd: 0.25, parts: 0.25, detail: 0, lite: true, pom: [0, 0], pomShadow: 0, pomReach: 0, rich: 0, contact: 0, gi: 0, vol: 0, volSteps: 0, dof: 0, dress: 0.3 },
  low: { scale: 0.75, dense: 1.25, fillPx: 0.45e6, maxPx: 0.7e6, lights: 2, shadow: 1024, bloom: 3, ao: 4, refl: 0, tex: 512, skin: 768, aniso: 2, crowd: 0.5, parts: 0.5, detail: 1, pom: [3, 8], pomShadow: 0, pomReach: 8, rich: 0, contact: 4, gi: 0, vol: 4, volSteps: 0, dof: 6, dress: 0.5 },
  medium: { scale: 1, dense: 1.75, fillPx: 0.9e6, maxPx: 1.4e6, lights: 4, shadow: 2048, bloom: 4, ao: 8, refl: 0.35, tex: 1024, aniso: 4, crowd: 0.8, parts: 0.8, detail: 2, msaa: 0, pom: [5, 14], pomShadow: 5, pomReach: 14, rich: 1, contact: 8, gi: 1, vol: 8, volSteps: 8, dof: 8, dress: 0.8 },
  high: { scale: 1.5, dense: 2, fillPx: 1.4e6, maxPx: 2.4e6, lights: 6, shadow: 2048, bloom: 5, ao: 12, refl: 0.5, tex: 1536, aniso: 8, crowd: 1, parts: 1, detail: 2, msaa: 4, pom: [8, 24], pomShadow: 8, pomReach: 22, rich: 2, contact: 12, gi: 1, vol: 12, volSteps: 14, dof: 12, dress: 1 },
  ultra: { scale: 2, maxPx: 4.2e6, lights: 8, shadow: 4096, bloom: 6, ao: 16, refl: 0.75, tex: 2048, aniso: 16, crowd: 1.2, parts: 1.3, detail: 2, msaa: 4, pom: [12, 36], pomShadow: 12, pomReach: 32, rich: 2, contact: 16, gi: 1, vol: 16, volSteps: 20, dof: 16, dress: 1 },
};
export const TIERS = ['min', 'low', 'medium', 'high', 'ultra'];
export const TIER_NAMES = { auto: 'Automatic', min: 'Lowest', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
export const validQuality = q => q === 'auto' || TIERS.includes(q);

// Rendered pixels per CSS pixel.
export function renderScale(q, w, h, dpr = 1, dyn = 1) {
  const area = Math.max(1, w * h);
  let s = Math.min(dpr, q.scale);
  if (q.dense && area * s * s < q.fillPx) s = Math.max(s, Math.min(dpr, q.dense, Math.sqrt(q.fillPx / area)));
  return Math.min(s, Math.sqrt(q.maxPx / area)) * dyn;
}

// Phones and tablets recent enough to start on the middle tier.
// `side` is the short side of the screen in CSS pixels; Safari hides the chip, and newer iPhones are wider.
export function strongMobile(gpu, memory, side) {
  if (/apple/i.test(gpu)) return side >= 390;
  if (memory < 6) return false;
  const adreno = /adreno\D*(\d{3})/i.exec(gpu); if (adreno) return +adreno[1] >= 640;
  const mali = /mali-g(\d{2,3})/i.exec(gpu); if (mali) { const n = +mali[1]; return n >= 610 || n === 77 || n === 78; }
  return /immortalis|xclipse|maleoon/i.test(gpu);
}

export function autoQuality({ gpu = '', mobile = false, cores = 4, memory = 8, side = 0, cap = null } = {}) {
  let q;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) q = 'min';
  else if (mobile || /mali|adreno|powervr/i.test(gpu)) q = strongMobile(gpu, memory, side) ? 'medium' : 'low';
  else if (memory <= 4 || cores <= 2) q = 'medium';
  else if (/intel/i.test(gpu) && !/arc/i.test(gpu)) q = 'medium';
  else q = 'high';
  if (cap && TIERS.includes(cap) && TIERS.indexOf(cap) < TIERS.indexOf(q)) q = cap;
  return q;
}
export const lowerTier = (q, crawl = false) => TIERS[Math.max(crawl ? 0 : 1, TIERS.indexOf(q) - 1)];

// Trades resolution for frame rate, then asks for a lower tier.
export class Governor {
  constructor() { this.t = 0; this.n = 0; this.dyn = 1; this.stuck = 0; this.grace = 3; this.even = 0; this.probe = 0; this.capped = false; }
  sample(dt) {
    if (this.grace > 0) { this.grace -= dt; return null; }
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < 2.5) return null;
    const avg = this.avg = this.t / this.n, steady = this.even / this.n > 0.9; this.t = this.n = this.even = 0;
    // Battery savers hold the browser at a steady 30 frames a second. Fewer pixels buy nothing there.
    if (this.capped) { if (avg < 1 / 40) this.capped = false; else if (avg < 1 / 24) return null; else this.capped = false; }
    if (this.probe) {
      this.probe = 0;
      if (steady && avg > 1 / 34) { this.capped = true; this.dyn = 1; return 'resize'; }
    } else if (steady && this.dyn === 1) { this.probe = 1; this.dyn = 0.8; return 'resize'; }
    let d = this.dyn;
    if (avg > 1 / 40) d = Math.max(0.65, d - (avg > 1 / 22 ? 0.2 : 0.1)); else if (avg < 1 / 56) d = Math.min(1, d + 0.05);
    d = Math.round(d * 100) / 100;
    this.stuck = d <= 0.65 && avg > 1 / 26 ? this.stuck + 1 : 0;
    if (this.stuck >= 3) { this.stuck = 0; return 'lower'; }
    if (d !== this.dyn) { this.dyn = d; return 'resize'; }
    return null;
  }
}
