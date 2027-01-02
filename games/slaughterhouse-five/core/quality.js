// Graphics tiers.
// pom: most steps marched through surface relief; pomShadow: steps toward the light; pomFar: metres over which relief fades out;
// pomMin: shallowest relief worth marching; carve: corners carved from both faces. contact, gi, dof: samples for those passes.
export const QUALITY = {
  min: { maxPx: 0.16e6, scale: 0.5, shadow: 0, post: false, detail: 0, tex: 0.25, aniso: 1, lights: 2, parts: 0.25, crowd: 0.3, density: 0.35, lod: true, far: 0.5, pom: 0 },
  low: { maxPx: 0.8e6, scale: 0.8, shadow: 1024, post: true, bloom: 4, ao: 0, msaa: 0, dof: 6, haze: 2, detail: 1, tex: 0.5, aniso: 2, lights: 3, parts: 0.5, crowd: 0.5, density: 0.6, lod: true, far: 0.75,
    pom: 8, pomShadow: 0, pomFar: 14, pomMin: 0.012, clutter: 0.4 },
  medium: { maxPx: 1.5e6, scale: 1, shadow: 2048, post: true, bloom: 5, ao: 8, contact: 8, msaa: 2, rays: true, vol: 14, haze: 4, refl: 20, spot: 1024, dof: 10, detail: 2, tex: 1, aniso: 4, lights: 5, parts: 0.8, crowd: 0.8, density: 0.85, far: 1,
    pom: 16, pomShadow: 6, pomFar: 24, pomMin: 0.006, bevel: true, clutter: 0.75 },
  high: { maxPx: 2.4e6, scale: 1.5, shadow: 2048, post: true, bloom: 6, ao: 12, contact: 12, gi: 8, msaa: 4, rays: true, vol: 20, haze: 6, refl: 28, spot: 1024, dof: 16, detail: 2, tex: 1, aniso: 8, lights: 6, parts: 1, crowd: 1, density: 1, far: 1,
    pom: 24, pomShadow: 8, pomFar: 32, pomMin: 0.004, carve: true, bevel: true, clutter: 1 },
  ultra: { maxPx: 4.2e6, scale: 2, shadow: 4096, post: true, bloom: 6, ao: 16, contact: 16, gi: 12, msaa: 4, rays: true, vol: 28, haze: 8, refl: 36, spot: 2048, dof: 24, detail: 2, tex: 1, aniso: 16, lights: 8, parts: 1.3, crowd: 1.2, density: 1.2, far: 1.2,
    pom: 32, pomShadow: 12, pomFar: 45, pomMin: 0.003, carve: true, bevel: true, clutter: 1.3 },
};
export const TIERS = Object.keys(QUALITY);
export const TIER_NAMES = { auto: 'Automatic', min: 'Lowest', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
export const validQuality = q => q === 'auto' || TIERS.includes(q);

export function autoQuality({ gpu = '', mobile = false, cores = 4, memory = 8, cap = null } = {}) {
  let q = 'high';
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) q = 'min';
  else if (mobile || /mali|adreno|powervr/i.test(gpu)) q = 'low';
  else if (memory <= 4 || cores <= 2 || (/intel/i.test(gpu) && !/arc/i.test(gpu))) q = 'medium';
  if (cap && TIERS.includes(cap) && TIERS.indexOf(cap) < TIERS.indexOf(q)) q = cap;
  return q;
}

export function pixelSize(q, w, h, dpr, dyn = 1) {
  const t = QUALITY[q]; let s = Math.min(dpr, t.scale) * dyn;
  if (q === 'min') s = Math.min(s, Math.sqrt(t.maxPx / (w * h)));
  else if (w * h * s * s > t.maxPx) s = Math.sqrt(t.maxPx / (w * h));
  return [Math.max(160, Math.round(w * s)), Math.max(90, Math.round(h * s))];
}

/** Lowers resolution, then the tier, when frames run long. */
export class Governor {
  constructor() { this.reset(); this.dyn = 1; this.capped = false; this.steady = 0; }
  reset() { this.t = 0; this.n = 0; this.even = 0; this.stuck = 0; this.grace = 4; }
  sample(dt) {
    if (dt > 0.5) return null;
    if (this.grace > 0) { this.grace -= dt; return null; }
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < 3) return null;
    const avg = this.t / this.n, even = this.even / this.n > 0.9; this.t = this.n = this.even = 0;
    // Battery savers hold the browser at a steady 30 frames a second whatever is drawn.
    this.steady = even ? this.steady + 1 : 0;
    if (this.steady >= 3) this.capped = true; else if (avg < 1 / 45) this.capped = false;
    const slow = this.capped ? 1 / 24 : 1 / 38, fast = this.capped ? 1 / 28.5 : 1 / 56;
    let d = this.dyn;
    if (avg > slow) d = Math.max(0.65, d - 0.1); else if (avg < fast) d = Math.min(1, d + 0.05);
    d = Math.round(d * 100) / 100;
    this.stuck = d <= 0.65 && avg > (this.capped ? 1 / 20 : 1 / 26) ? this.stuck + 1 : 0;
    if (this.stuck >= 3) { this.stuck = 0; this.dyn = 1; return 'lower'; }
    if (d !== this.dyn) { this.dyn = d; return 'resize'; }
    return null;
  }
}
