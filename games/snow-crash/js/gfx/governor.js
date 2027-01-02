// Trades sharpness for frame rate. Resolution gives way first; if frames stay
// slow at the lowest resolution, the next scene is built one level lower.
import { T } from '../../core/tuning.js';

const ORDER = ['low', 'medium', 'high', 'ultra'];

export class Governor {
  constructor() { this.reset(); }
  reset() { this.t = this.n = this.good = this.slow = 0; this.lower = false; }
  // Feed one frame's length. Returns the resolution scale to use.
  frame(dt, dyn) {
    if (dt > 3) return dyn; // a stalled or hidden tab says nothing about speed
    this.t += dt; this.n++;
    if (this.t < T.adaptWindowS) return dyn;
    const fps = this.n / this.t; this.t = this.n = 0;
    if (fps < T.adaptSlowFps && dyn <= T.adaptFloor + 1e-6) { if (++this.slow >= T.adaptSlowWindows) this.lower = true; } else this.slow = 0;
    if (fps < T.adaptMinFps && dyn > T.adaptFloor) { this.good = 0; return Math.max(T.adaptFloor, dyn - 0.1); }
    if (fps > T.adaptFastFps && dyn < 1 && ++this.good > 3) { this.good = 0; return Math.min(1, dyn + 0.05); }
    return dyn;
  }
  // The level to build the next scene at.
  next(level) { const i = ORDER.indexOf(level); return this.lower && i > 0 ? ORDER[i - 1] : level; }
}
