// Trades resolution for frame rate when quality is automatic, then asks for a lower preset.
export class Governor {
  constructor() { this.dyn = 1; this.capped = false; this.probe = false; this.good = 0; this.bad = 0; this.clear(); }
  clear() { this.t = this.n = this.even = 0; }
  reset() { this.dyn = 1; this.probe = false; this.good = this.bad = 0; this.clear(); }
  // Returns 'resize', 'lower' or null.
  sample(dt) {
    if (dt > 0.5 || dt <= 0) return null; // a stall, such as loading
    this.t += dt; this.n++; if (Math.abs(dt - 1 / 30) < 0.004) this.even++;
    if (this.t < 3) return null;
    const fps = this.n / this.t, steady = this.even / this.n > 0.9; this.clear();
    // Battery savers hold the browser at a steady 30 frames a second, where fewer pixels buy nothing.
    if (this.capped) { if (fps > 25 && fps < 40) return null; this.capped = false; }
    if (this.probe) {
      this.probe = false;
      if (steady) { this.capped = true; this.dyn = 1; return 'resize'; }
    } else if (steady && this.dyn === 1) { this.probe = true; this.dyn = 0.8; return 'resize'; }
    let d = this.dyn;
    if (fps < 24 && d <= 0.6) { if (++this.bad > 2) { this.reset(); return 'lower'; } } else this.bad = 0;
    if (fps < 38 && d > 0.6) { d = Math.max(0.6, d - 0.1); this.good = 0; }
    else if (fps > 56 && d < 1 && ++this.good > 3) { d = Math.min(1, d + 0.05); this.good = 0; }
    d = Math.round(d * 100) / 100;
    if (d === this.dyn) return null;
    this.dyn = d; return 'resize';
  }
}
