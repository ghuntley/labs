// Graphics tiers. `min` exists for software renderers and automated tests.
// ao, contact, vol, rays: samples per pixel (vol 4 lights only lamps and shafts). gi: screen-space bounced light. dof: far-field softening in play.
export const TIERS = {
  min: { name: 'min', maxPx: 160e3, scale: 0.5, shadow: 0, post: false, msaa: 0, bloom: 0, ao: 0, contact: 0, gi: 0, vol: 0, dof: 0, rays: 0, tex: 0.125, detail: false, aniso: 1, grass: 0, scatter: 0.25, terrain: 48, lights: 0, fx: 0.3, lod: 12, actors: 8, far: 400 },
  low: { name: 'low', maxPx: 0.75e6, scale: 1, shadow: 1024, post: true, msaa: 0, bloom: 4, ao: 4, contact: 4, gi: 0, vol: 4, dof: 0, rays: 0, tex: 0.25, detail: true, aniso: 2, grass: 0.3, scatter: 0.5, terrain: 96, lights: 2, fx: 0.5, lod: 18, actors: 14, far: 900 },
  medium: { name: 'medium', maxPx: 1.4e6, scale: 1, shadow: 2048, post: true, msaa: 2, bloom: 5, ao: 8, contact: 6, gi: 1, vol: 8, dof: 1, rays: 0, tex: 0.5, detail: true, aniso: 4, grass: 0.6, scatter: 0.75, terrain: 128, lights: 3, fx: 0.75, lod: 26, actors: 20, far: 1400 },
  high: { name: 'high', maxPx: 2.3e6, scale: 1, shadow: 2048, post: true, msaa: 4, bloom: 6, ao: 12, contact: 10, gi: 1, vol: 14, dof: 1, rays: 24, tex: 1, detail: true, aniso: 8, grass: 1, scatter: 1, terrain: 160, lights: 4, fx: 1, lod: 36, actors: 28, far: 2000 },
  ultra: { name: 'ultra', maxPx: 4.2e6, scale: 1.25, shadow: 4096, post: true, msaa: 4, bloom: 6, ao: 16, contact: 14, gi: 1, vol: 20, dof: 1, rays: 32, tex: 1, detail: true, aniso: 16, grass: 1.5, scatter: 1.2, terrain: 192, lights: 6, fx: 1.3, lod: 50, actors: 36, far: 2600 },
};
export const ORDER = ['min', 'low', 'medium', 'high', 'ultra'];

export function pickTier(gpu = '', mobile = false, mem = 8) {
  const g = gpu.toLowerCase();
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(g)) return 'min';
  if (mobile) return mem <= 4 || /mali-g5|adreno.*[56]\d\d/.test(g) ? 'low' : 'medium';
  if (/intel/.test(g) && !/arc/.test(g)) return 'medium';
  return 'high';
}

// Lowers resolution when frames run long, then asks for a lower tier.
// A steady 30 frames a second that cheaper frames do not improve is a cap
// (battery saver on phones), and the governor then works to that rate.
export class Governor {
  constructor() { this.dyn = 1; this.acc = 0; this.n = 0; this.slow = 0; this.fast = 0; this.cap = 0; this.even = 0; this.before = 0; }
  sample(dt) {
    if (dt > 2) return null; // a stall, not a slow frame
    this.acc += Math.min(dt, 0.5); this.n++;
    if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.acc < 1.5) return null;
    const avg = this.acc / this.n, steady = this.even / this.n > 0.85; this.acc = 0; this.n = 0; this.even = 0;
    if (this.cap && avg < 1 / 40) this.cap = 0;
    if (this.before && steady && this.dyn <= 0.8 && avg > this.before * 0.95) { this.cap = 1 / 30; this.before = 0; this.dyn = 1; this.slow = 0; return 'resize'; }
    if (!steady) this.before = 0; else if (!this.before && this.dyn === 1) this.before = avg;
    const slowAt = this.cap ? this.cap * 1.25 : 1 / 40, fastAt = this.cap ? this.cap * 1.08 : 1 / 55;
    if (avg > slowAt) { this.fast = 0; if (this.dyn > 0.65) { this.dyn = Math.max(0.6, this.dyn - 0.1); return 'resize'; } if ((this.slow += avg > 0.1 ? 3 : 1) >= 3) { this.slow = 0; this.dyn = 1; return 'down'; } }
    else if (avg < fastAt) { this.slow = 0; if (avg < 1 / 55) this.before = 0; if (this.dyn < 1 && ++this.fast >= 3) { this.fast = 0; this.dyn = Math.min(1, this.dyn + 0.1); return 'resize'; } }
    return null;
  }
}
