import { tuning } from './tuning.js';
import { bufferPitch, clearPitch } from './flight.js';

// One input owner per physical key/pointer. No controls travel with a save.
export class Controls {
  pumps = new Set();
  pitches = new Map();
  repeatInSec = 0;

  reset(flight) {
    this.pumps.clear();
    this.repeatInSec = 0;
    this.pitches.clear();
    if (flight) {
      clearPitch(flight);
      flight.nextPrediction = 0;
    }
  }

  // The first stroke is immediate. Only fresh presses can go past green.
  pressPump(id) {
    if (this.pumps.has(id)) return false;
    this.pumps.add(id);
    this.repeatInSec = tuning.pump.firstRepeatSec;
    return true;
  }

  releasePump(id) {
    this.pumps.delete(id);
  }

  repeatPump(dt, psi) {
    const pump = tuning.pump;
    if (!pump.enabled || !this.pumps.size || psi + pump.strokePsi > pump.targetPsi) return false;
    this.repeatInSec -= dt;
    if (this.repeatInSec > 1e-9) return false;
    // Keep overshoot so the rhythm is independent of display rate.
    this.repeatInSec += pump.repeatIntervalSec;
    return true;
  }

  get steer() {
    let direction = 0;
    for (const held of this.pitches.values()) {
      if (!tuning.newestPitch.enabled && direction && held !== direction) return 0;
      direction = held; // Map preserves press order, including mixed keys and fingers.
    }
    return direction;
  }

  pressPitch(flight, id, direction) {
    if (flight.landed || flight.chuteOpen || this.pitches.has(id)) return;
    this.pitches.set(id, direction);
    takeControl(flight);
    bufferPitch(flight, this.steer);
  }

  releasePitch(flight, id, cancelled = false) {
    const before = this.steer;
    if (!this.pitches.delete(id)) return;
    // Lifting an older finger must not cancel the newer finger's nudge.
    if (before !== this.steer && (cancelled || this.pitches.size)) flight.pitchTap = null;
    flight.nextPrediction = 0;
  }
}

// Cancel time compression before applying a manual command, not after the
// next batch of physics steps. Also refresh the released-controls forecast.
export function takeControl(flight) {
  if (tuning.manualWarpExit.enabled) flight.warp = 1;
  flight.nextPrediction = 0;
}
