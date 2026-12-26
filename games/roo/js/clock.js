import { tuning } from "./tuning.js";

// Only the fight runs in fixed steps. Rendering, UI, particles and audio
// continue in real time, including during contact stops.
export class FightClock {
  constructor() { this.reset(); }

  reset() {
    this.remainderSec = this.hitstopSec = this.slowSec = 0;
  }

  get previewSec() {
    if (this.hitstopSec > 0) return 0;
    return this.remainderSec * (this.slowSec > 0 ? tuning.clock.knockoutSpeedRatio : 1);
  }

  advance(realSec, tick) {
    const { enabled, stepSec, maxCatchUpSec, knockoutSpeedRatio } = tuning.clock;
    this.remainderSec += Math.min(realSec, maxCatchUpSec);
    while (this.remainderSec > 0) {
      // A hit can happen inside this delta. Spend only the actual freeze,
      // never discard the rest of the time on a slower display.
      if (this.hitstopSec > 0) {
        const frozenSec = Math.min(this.hitstopSec, this.remainderSec);
        this.hitstopSec -= frozenSec;
        this.remainderSec -= frozenSec;
        continue;
      }
      const sliceSec = enabled ? stepSec : this.remainderSec;
      if (this.remainderSec + 1e-9 < sliceSec) break;
      this.remainderSec = Math.max(0, this.remainderSec - sliceSec);
      const slow = Math.min(sliceSec, this.slowSec);
      this.slowSec -= slow;
      tick(sliceSec - slow + slow * knockoutSpeedRatio);
    }
  }
}
