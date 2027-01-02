// Trades resolution, and then a graphics tier, for a steady frame rate.

export class Pace {
  constructor() { this.t = 0; this.n = 0; this.slow = 0; this.capped = false; }
  /** Feed one frame's length. Returns null, or { scale, lower } once every few seconds. */
  feed(sec, scale) {
    if (sec >= 0.5) return null; // a stall, such as a hidden tab
    this.t += sec; this.n++;
    if (this.t <= 3) return null;
    const avg = this.t / this.n; this.t = this.n = 0;
    // Battery savers hold the browser at 30 frames a second; fewer pixels buy nothing there.
    if (scale <= 0.81 && Math.abs(avg - 1 / 30) < 0.0015) this.capped = true; else if (avg < 1 / 40) this.capped = false;
    const floor = this.capped ? 1 / 26 : 1 / 32, ceil = this.capped ? 1 / 28 : 1 / 55;
    const s = avg > floor ? Math.max(0.6, scale - 0.1) : avg < ceil ? Math.min(1, scale + 0.05) : scale;
    const next = Math.abs(s - scale) > 0.01 ? s : scale;
    // Still struggling at the lowest resolution: the next scene loads one tier down.
    this.slow = next <= 0.61 && avg > 1 / 24 ? this.slow + 1 : 0;
    const lower = this.slow >= 3; if (lower) { this.slow = 0; this.capped = false; }
    return { scale: next, lower };
  }
}
/** The tier to fall back to, never below Low. */
export const lowerTier = (tiers, tier) => { const i = tiers.indexOf(tier); return i > 1 ? tiers[i - 1] : tier; };
