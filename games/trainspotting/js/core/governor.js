// Trades resolution, and then a whole quality level, for a steady frame rate.
import { T } from './tuning.js';

export const LEVELS = ['low', 'medium', 'high', 'ultra'];
export const lighter = q => LEVELS[Math.max(0, LEVELS.indexOf(q) - 1)];

export class Governor {
  constructor(touch = false) { this.touch = touch; this.scale = 1; this.good = 0; this.slow = 0; this.down = false; this.probe = null; this.capped = 0; this.rest(); }
  rest() { this.t = 0; this.n = 0; this.skip = T.govSettleSec; }
  // Feed one frame's length. Returns true when `scale` changed.
  feed(raw) {
    if (raw > 1) return false; // a hidden tab or a stall
    if (this.skip > 0) { this.skip -= raw; return false; }
    this.t += raw; this.n++; if (this.t < T.govWindowSec) return false;
    const fps = this.n / this.t; this.t = this.n = 0;
    const was = this.scale;
    // A display held at 30 frames a second gains nothing from fewer pixels: give them back.
    if (this.probe) {
      const p = this.probe; this.probe = null;
      this.probed = true; if (fps < p.fps * 1.06 && Math.abs(fps - 30) < 2) { this.capped = 30; this.scale = p.scale; return true; }
    }
    if (this.capped && fps > 40) this.capped = 0;
    const low = this.capped ? 25 : this.touch ? T.govLowTouchFps : T.govLowFps, high = this.capped ? 29 : this.touch ? T.govHighTouchFps : T.govHighFps;
    if (fps < low && this.scale > T.govMinScale) {
      if (!this.capped && !this.probed && Math.abs(fps - 30) < 2) this.probe = { fps, scale: this.scale };
      this.scale = Math.max(T.govMinScale, this.scale - (this.probe ? 0.2 : 0.1)); this.good = 0;
    } else if (fps < T.govDropFps) { if (++this.slow > 3) { this.slow = 0; this.down = true; } }
    else if (fps > high && this.scale < 1 && ++this.good > 3) { this.scale = Math.min(1, this.scale + 0.05); this.good = 0; this.slow = 0; }
    return this.scale !== was;
  }
  // The factor to hand a renderer that clamps to `maxH` after scaling.
  factor(dpr, scale, short, maxH) { const full = Math.min(dpr || 1, 2) * scale; return this.scale * Math.min(1, maxH / (short * full)); }
}
