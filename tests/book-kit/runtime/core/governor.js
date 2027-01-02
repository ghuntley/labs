// Automatic quality governor. Feed it real frame times; it lowers resolution, then asks for a lower tier.
// A steady 30 Hz that ignores lower resolution is a frame cap (battery saver) and is accepted.
export const GOVERNOR = { governor: true, govSlowMs: 1000 / 38, govFastMs: 1000 / 57, govWindowSec: 1.5, govSettleSec: 3, govStepDown: 0.1, govStepUp: 0.05,
  govMinScale: 0.6, govDropSec: 6, govCapMs: 1000 / 30, govRegretSec: 8 };

export class Governor {
  constructor(o = {}) {
    if (o.targetFps) o = { govSlowMs: 1000 / (o.targetFps * 0.76), govFastMs: 1000 / (o.targetFps * 1.14), ...o }; this.t = { ...GOVERNOR, ...o }; this.scale = 1; this.capMs = 0; this.strikes = 0; this.reset(); }
  reset() { this.acc = 0; this.n = 0; this.steady = 0; this.hold = this.t.govSettleSec; this.pinned = 0; this.good = 0; this.trial = null; this.since = 1e9; }
  // Returns 'scale' | 'drop' | null.
  update(sec, canDrop = true) {
    const t = this.t;
    if (!t.governor || !(sec > 0) || sec > 2) return null; // tab switches and long stalls
    if (sec > 0.5) sec = 0.25; // one hitch cannot tip a window, a crawl still counts
    if (this.hold > 0) { this.hold -= sec; return null; }
    this.acc += sec; this.n++;
    if (Math.abs(sec * 1000 - t.govCapMs) < 4) this.steady++;
    if (this.acc < t.govWindowSec) return null;
    const ms = (this.acc / this.n) * 1000, span = this.acc, steady = this.steady / this.n; this.acc = 0; this.n = 0; this.steady = 0;
    this.since += span;
    if (this.capMs && ms < this.capMs * 0.8) this.capMs = 0; // the cap is gone
    if (this.trial) {
      const tr = this.trial;
      if (++tr.n >= 2) {
        this.trial = null;
        if (steady > 0.85 && ms > tr.ms * 0.95) { this.capMs = t.govCapMs; this.scale = tr.scale; this.pinned = 0; this.strikes = 0; return 'scale'; }
      }
    }
    const k = this.capMs ? this.capMs / 16.7 : 1;
    if (ms > t.govSlowMs * k) {
      this.good = 0;
      if (this.since < t.govRegretSec) this.strikes = Math.min(this.strikes + 1, 4); // recovering was premature
      this.since = 1e9;
      if (this.scale > t.govMinScale + 1e-3) {
        if (!this.capMs && !this.trial && steady > 0.85) this.trial = { ms, scale: this.scale, n: 0 };
        this.scale = Math.max(t.govMinScale, this.scale - t.govStepDown * (ms > t.govSlowMs * k * 1.6 ? 2 : 1)); return 'scale';
      }
      this.pinned += span;
      if (canDrop && !this.trial && this.pinned >= t.govDropSec) { this.scale = 0.85; this.strikes = 0; this.reset(); return 'drop'; }
      return null;
    }
    this.pinned = 0;
    if (ms < t.govFastMs * k) {
      if (this.scale < 1) {
        this.good += span;
        if (this.good >= t.govWindowSec * 2 * (1 << this.strikes)) { this.good = 0; this.since = 0; this.scale = Math.min(1, this.scale + t.govStepUp); return 'scale'; }
      }
    } else this.good = 0;
    return null;
  }
}
