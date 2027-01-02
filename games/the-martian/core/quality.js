// What each quality level draws. Phones start on 'low'; 'min' is for software rendering and very small devices.
// ao, contact, bounce, vol, dof: samples per pixel for each screen effect (0 = off).
// relief: fewest and most steps along a view ray, refinement steps, shadow steps, reach in multiples of the relief depth.
export const QUALITY = {
  min: { name: 'Minimal', tier: 0, scale: 0.5, maxPx: 0.35e6, msaa: 0, post: 0, bloom: 0, ao: 0, contact: 0, bounce: 0, vol: 0, dof: 0, shadow: 0, rocks: 0.25, fx: 0.3, detail: 0, aniso: 1, lights: 2, plants: 0.3, clutter: 0.3, half: true, relief: null },
  low: { name: 'Low', tier: 1, scale: 0.8, maxPx: 0.9e6, msaa: 0, post: 1, bloom: 3, ao: 0, contact: 0, bounce: 0, vol: 0, dof: 8, shadow: 1024, rocks: 0.45, fx: 0.5, detail: 0, aniso: 2, lights: 3, plants: 0.5, clutter: 0.5, half: true,
    relief: { lo: 4, hi: 10, refine: 2, shadow: 0, reach: 110, groundM: 9, rockM: 8, depth: false } },
  medium: { name: 'Medium', tier: 2, scale: 1, maxPx: 1.5e6, msaa: 0, post: 1, bloom: 5, ao: 6, contact: 6, bounce: 0, vol: 10, dof: 16, shadow: 2048, rocks: 0.75, fx: 0.8, detail: 1, aniso: 4, lights: 4, plants: 0.75, clutter: 0.75,
    relief: { lo: 6, hi: 20, refine: 3, shadow: 6, reach: 180, groundM: 16, rockM: 16, depth: false } },
  high: { name: 'High', tier: 3, scale: 1, maxPx: 2.3e6, msaa: 4, post: 1, bloom: 6, ao: 10, contact: 10, bounce: 1, vol: 16, dof: 28, shadow: 2048, rocks: 1, fx: 1, detail: 1, aniso: 8, lights: 6, plants: 1, clutter: 1, terrainShadow: 1,
    relief: { lo: 10, hi: 32, refine: 4, shadow: 10, reach: 260, groundM: 26, rockM: 28, depth: true } },
  ultra: { name: 'Ultra', tier: 4, scale: 1.3, maxPx: 4e6, msaa: 4, post: 1, bloom: 6, ao: 14, contact: 14, bounce: 1, vol: 24, dof: 40, shadow: 4096, rocks: 1.4, fx: 1.3, detail: 1, aniso: 16, lights: 6, plants: 1.2, clutter: 1.2, terrainShadow: 1,
    relief: { lo: 14, hi: 48, refine: 5, shadow: 14, reach: 340, groundM: 36, rockM: 40, depth: true } },
};
export const LEVELS = Object.keys(QUALITY);

// Keeps frames steady: lowers the render scale while frames run slow and raises it again
// when there is room. When even the lowest scale stays too slow, it asks for a lower level.
export class Governor {
  constructor() { this.t = this.n = this.even = this.good = this.bad = 0; this.capped = false; this.lower = false; }
  // Feed one frame time in seconds. Returns the render scale to use.
  frame(dt, scale) {
    if (dt > 0.5) return scale; // a stall while loading says nothing about speed
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < 2.5) return scale;
    const fps = this.n / this.t, even = this.even / this.n; this.t = this.n = this.even = 0;
    // battery savers cap the display at a steady 30 frames a second; lowering resolution cannot help there
    if (fps > 28 && fps < 32 && even > 0.9) this.capped = true; else if (fps > 40) this.capped = false;
    const low = this.capped ? 24 : 35, high = this.capped ? 28 : 56;
    this.bad = fps < low * 0.75 && scale <= 0.6 ? this.bad + 1 : 0;
    if (this.bad >= 4) { this.lower = true; this.bad = 0; }
    if (fps < low && scale > 0.6) { this.good = 0; return Math.max(0.6, scale - 0.1); }
    if (fps > high && scale < 1 && ++this.good > 3) { this.good = 0; return Math.min(1, scale + 0.05); }
    return scale;
  }
}
export const below = (level) => LEVELS[Math.max(0, LEVELS.indexOf(level) - 1)];
