// Graphics tiers and the automatic governor.
// pom: 0 flat, 1 a short march, 2 full relief with clipped silhouettes, 3 adds self-shadowing.
// mirror: shores reflected in still water. taa: temporal antialiasing. cascades: nested sun shadow maps. meter: metered exposure. spots: lamps that cast shadows indoors. field: indirect light gathered through the place (1 coarse, 2 fine).
// ao: occlusion and contact shadows; gi: screen-space bounce; vol: volumetric light steps; dof: depth of field.
export const QUALITY = {
  min: { mirror: 0, taa: 0, cascades: 0, meter: 0, spots: 0, field: 0, name: 'Minimal', scale: 0.5, maxPx: 0.2e6, msaa: 0, bloom: 0, ao: 0, gi: 0, vol: 0, pom: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 0, fx: 0.3, detail: 0, grass: 0, density: 0.3, lights: 1, aniso: 1, fxaa: false, skyBake: 256 },
  low: { mirror: 0, taa: 0, cascades: 1, meter: 1, spots: 0, field: 1, name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 1, gi: 0, vol: 6, pom: 2, rays: 0, flare: 0, blur: 0, dof: 1, shadow: 1024, fx: 0.5, detail: 1, half: 1, grass: 0.35, density: 0.6, lights: 2, aniso: 2, skyBake: 512 },
  medium: { mirror: 1, taa: 1, cascades: 2, meter: 1, spots: 1, field: 1, name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 1, gi: 0, vol: 10, pom: 2, rays: 1, flare: 0, blur: 0, dof: 1, shadow: 2048, fx: 0.8, detail: 1, grass: 0.7, density: 0.85, lights: 4, aniso: 4, skyBake: 1024 },
  high: { mirror: 2, taa: 1, cascades: 3, meter: 1, spots: 2, field: 2, name: 'High', scale: 1, maxPx: 2.4e6, msaa: 0, bloom: 6, ao: 1, gi: 1, vol: 16, pom: 3, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 2048, fx: 1, detail: 1, grass: 1, density: 1, lights: 6, aniso: 8 },
  ultra: { mirror: 2, taa: 1, cascades: 3, meter: 1, spots: 3, field: 2, name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 1, gi: 1, vol: 24, pom: 3, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 4096, fx: 1.3, detail: 1, grass: 1.5, density: 1.2, lights: 8, aniso: 16 },
};
// Phones and tablets keep every technique but spend less on each.
const HANDHELD = { mirror: 0, taa: 0, cascades: 2, shadow: 1024, spots: 0, field: 1, gi: 0, vol: 8, pom: 2, dof: 1, msaa: 0, grass: 0.5, density: 0.7, lights: 3, fx: 0.7, rays: 0 };
export function tier(level, mobile = false) {
  const q = { ...QUALITY[level] };
  if (mobile) { for (const k in HANDHELD) q[k] = Math.min(q[k], HANDHELD[k]); q.skyBake ||= 1024; }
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
