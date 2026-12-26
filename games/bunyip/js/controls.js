import { tuning } from './tuning.js';

// A press buys at most one turn. A hold is a separate, interruptible request
// to keep walking, never a stream of buffered presses from the OS.
export class TurnInput {
  constructor(settings = tuning) {
    this.settings = settings;
    this.held = new Map();
    this.reset();
  }

  reset() {
    this.readyAtSec = 0;
    this.stop();
  }

  stop() {
    this.pending = null;
    this.held.clear();
    this.repeatAtSec = Infinity;
  }

  endTurn(nowSec) {
    this.readyAtSec = nowSec + this.settings.turnRecoverySec;
  }

  press(action, nowSec, source = null) {
    const cfg = this.settings;
    this.pending = null;
    if (cfg.holdWalkEnabled && source !== null && action.kind === 'move') {
      this.held.delete(source);
      this.held.set(source, action); // Map insertion order: newest direction wins.
      this.repeatAtSec = nowSec + cfg.holdDelaySec;
    } else this.stop();

    if (nowSec >= this.readyAtSec) return action;
    if (cfg.actionBufferEnabled) this.pending = { action, source, atSec: nowSec };
  }

  release(source, nowSec, cancelled = false) {
    // A completed tap survives release. A cancelled gesture does not.
    if (cancelled && this.pending?.source === source) this.pending = null;
    if (!this.held.has(source)) return;
    const newest = [...this.held.keys()].at(-1);
    this.held.delete(source);
    if (source === newest) {
      this.repeatAtSec = this.held.size ? nowSec + this.settings.holdDelaySec : Infinity;
    }
  }

  poll(nowSec) {
    if (nowSec < this.readyAtSec) return;
    const cfg = this.settings;
    if (this.pending) {
      const { action, atSec } = this.pending;
      this.pending = null;
      if (cfg.actionBufferEnabled && nowSec <= atSec + cfg.actionBufferSec) return action;
      this.stop(); // Don't replay an old order after a long stall.
    }
    if (!cfg.holdWalkEnabled || nowSec < this.repeatAtSec) return;
    // Preserve cadence across refresh rates, but never catch up missed turns.
    this.repeatAtSec += cfg.repeatIntervalSec;
    if (this.repeatAtSec <= nowSec) this.repeatAtSec = nowSec + cfg.repeatIntervalSec;
    return { ...[...this.held.values()].at(-1), repeat: true };
  }
}

// Use the nearest of eight grid directions, not the sign of tiny cross-axis
// errors. Taps are in tiles (the font isn't square), swipes in screen pixels.
export function direction(dx, dy, ratio = tuning.diagonalRatio) {
  const x = Math.abs(dx), y = Math.abs(dy);
  return [x < y * ratio ? 0 : Math.sign(dx), y < x * ratio ? 0 : Math.sign(dy)];
}

export function mapGesture(dxPx, dyPx, elapsedSec, released, cfg = tuning) {
  if (!released && !cfg.directMapEnabled) return;
  if (Math.hypot(dxPx, dyPx) >= cfg.swipeThresholdPx) {
    return direction(dxPx, dyPx, cfg.directMapEnabled ? cfg.diagonalRatio : 0.5);
  }
  if (released && elapsedSec <= cfg.tapTimeoutSec) return 'tap';
}
