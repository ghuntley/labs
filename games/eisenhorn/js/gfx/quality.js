// Graphics tiers. pom: most parallax steps, reach in metres, self-shadow steps, self-shadow strength.
// ao: 1 occlusion and contact shadows, 2 adds bounced light. vol: steps through lit air.
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.16e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, vol: 0, shadow: 0, lights: 2, fx: 0.3, tex: 256, aniso: 1, lite: true, lod: 1, detail: 0, fxaa: false, actors: 6, pom: [0, 0, 0, 0] },
  low: { name: 'Low', scale: 0.75, maxPx: 0.8e6, msaa: 0, bloom: 4, ao: 1, rays: 0, flare: 0, blur: 0, dof: 6, vol: 8, shadow: 1024, lights: 4, fx: 0.5, tex: 512, aniso: 2, lod: 1, detail: 1, actors: 10, pom: [10, 14, 0, 0] },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 2, bloom: 5, ao: 2, rays: 1, flare: 0, blur: 1, dof: 8, vol: 12, shadow: 2048, lights: 6, fx: 0.8, tex: 1024, aniso: 4, lod: 0, detail: 2, actors: 14, pom: [18, 22, 4, 0.7] },
  high: { name: 'High', scale: 1, maxPx: 2.4e6, msaa: 4, bloom: 6, ao: 2, rays: 1, flare: 1, blur: 1, dof: 12, vol: 16, shadow: 2048, lights: 8, fx: 1, tex: 1024, aniso: 8, lod: 0, detail: 3, actors: 18, pom: [28, 32, 8, 0.8] },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 2, rays: 1, flare: 1, blur: 1, dof: 16, vol: 24, shadow: 4096, lights: 10, fx: 1.3, tex: 1024, aniso: 16, lod: 0, detail: 3, actors: 24, pom: [44, 48, 12, 0.85] },
};
export const LEVELS = Object.keys(QUALITY);
// What a struggling device gives up first.
export const EASED = { ao: 0, vol: 0, dof: 0, pom: [0, 0, 0, 0] };

export function pickQuality(gpu = '', mobile = false, memory = 8) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpu)) return 'min';
  if (mobile) return /Apple GPU|Adreno.*([78]\d\d)|Immortalis/i.test(gpu) && memory > 4 ? 'medium' : 'low';
  if (memory <= 4) return 'low';
  if (/Mali|Adreno|PowerVR/i.test(gpu)) return 'low';
  if (/Intel(?!.*Arc)/i.test(gpu)) return 'medium';
  return 'high';
}

// Trades resolution for frame rate, then asks for a lower tier.
export class Governor {
  constructor() { this.cap = 0; this.reset(); }
  reset() { this.t = 0; this.n = 0; this.even = 0; this.dyn = 1; this.stuck = 0; this.grace = 3; this.tries = 0; }
  sample(dt) {
    if (this.grace > 0) { this.grace -= dt; return null; }
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < 2.5) return null;
    const avg = this.t / this.n, even = this.even / this.n > 0.85; this.t = this.n = this.even = 0;
    // A steady 30 that ignores two cuts in resolution is a capped display, such as a phone saving power.
    if (this.cap && avg < 1 / 40) this.cap = 0;
    else if (!this.cap && even && this.tries >= 2) { this.cap = 1; this.tries = 0; this.dyn = 1; return 'resize'; }
    const slow = this.cap ? 1 / 24 : 1 / 40, fast = this.cap ? 1 / 28 : 1 / 57;
    let d = this.dyn;
    if (avg > slow) { d = Math.max(0.6, d - (avg > 1 / 22 ? 0.2 : 0.1)); this.tries = even ? this.tries + 1 : 0; }
    else { this.tries = 0; if (avg < fast) d = Math.min(1, d + 0.05); }
    d = Math.round(d * 100) / 100;
    this.stuck = d <= 0.6 && avg > (this.cap ? 1 / 20 : 1 / 26) ? this.stuck + 1 : 0;
    if (this.stuck >= 3) { this.stuck = 0; return 'lower'; }
    if (d !== this.dyn) { this.dyn = d; return 'resize'; }
    return null;
  }
}
