import { tuning } from "./tuning.js";

// Move the knob with the thumb, but apply the dead zone and power curve to
// the whole vector. This preserves the heading at every stick angle.
export function sampleStick(dxPx, dyPx, cfg = tuning.input) {
  const distancePx = Math.hypot(dxPx, dyPx);
  const radiusPx = Math.min(cfg.stickRadiusPx, distancePx);
  const fraction = radiusPx / cfg.stickRadiusPx;
  const magnitude = cfg.shapedStickEnabled
    ? Math.pow(Math.max(0, fraction - cfg.deadZoneRatio) / (1 - cfg.deadZoneRatio), cfg.curvePower)
    : fraction;
  const x = dxPx / (distancePx || 1), y = dyPx / (distancePx || 1);
  return { x: x * magnitude, y: y * magnitude, dxPx: x * radiusPx, dyPx: y * radiusPx };
}

// Set iteration is press order. Releasing an override reveals the previous
// direction, even when the player mixes WASD and the arrow keys.
export function direction(keys, stick, cfg = tuning.input) {
  let x = 0, y = 0;
  for (const key of keys) {
    switch (key) {
      case "KeyA": case "ArrowLeft": x = -1; break;
      case "KeyD": case "ArrowRight": x = 1; break;
      case "KeyW": case "ArrowUp": y = -1; break;
      case "KeyS": case "ArrowDown": y = 1; break;
    }
  }
  if (!cfg.newestDirectionEnabled) {
    if ((keys.has("KeyA") || keys.has("ArrowLeft")) && (keys.has("KeyD") || keys.has("ArrowRight"))) x = 0;
    if ((keys.has("KeyW") || keys.has("ArrowUp")) && (keys.has("KeyS") || keys.has("ArrowDown"))) y = 0;
  }
  return { x: x || stick.x, y: y || stick.y };
}

export function trickIndex({ x, y }, fallback) {
  const threshold = tuning.input.trickThresholdRatio;
  if (Math.abs(x) > threshold) return x > 0 ? 0 : 5;
  if (Math.abs(y) > threshold) return y > 0 ? 2 : 1;
  return fallback;
}

// Each independent cooldown has exactly one slot. Recovery has a known
// duration, so compare the press to the unlock time in *simulation* seconds.
// No wall-clock expiry during hitstop, and no extra tick after recovery.
class TimedAction {
  constructor(start, windowSec) {
    this.start = start;
    this.windowSec = windowSec;
    this.reset();
  }

  reset() {
    this.current = this.pending = null;
    this.remainingSec = 0;
  }

  press(intent) {
    if (!this.current) {
      this.current = this.start(intent);
      this.remainingSec = this.current.durationSec;
    } else if (tuning.buffer.enabled && this.remainingSec <= this.windowSec + 1e-9) {
      this.pending = intent;
    }
  }

  advance(dt) {
    if (!this.current) return false;
    this.remainingSec -= dt;
    if (this.remainingSec > 1e-9) return false;
    const next = this.pending, overrunSec = Math.max(0, -this.remainingSec);
    this.reset();
    if (!next) return false;
    this.press(next);
    this.remainingSec -= overrunSec;
    return true;
  }
}

export class FlightControls {
  keys = new Set();
  grabs = new Set();
  flares = new Set();
  stick = { x: 0, y: 0 };
  grabSec = 0;

  constructor(startTrick, fireSwat) {
    this.trick = new TimedAction(startTrick, tuning.buffer.trickWindowSec);
    this.swat = new TimedAction(fireSwat, tuning.buffer.swatWindowSec);
  }

  get direction() { return direction(this.keys, this.stick); }
  get grabbing() { return this.grabs.size > 0; }
  get flaring() { return this.flares.size > 0; }

  // A tap commits a trick/swat; a hold must still be down to grab or flare.
  release(source) {
    this.keys.delete(source);
    this.grabs.delete(source);
    this.flares.delete(source);
    if (!this.grabbing) this.grabSec = 0;
  }

  grabDue(dt) {
    if (!this.grabbing) return false;
    this.grabSec += dt;
    if (this.grabSec + 1e-9 < tuning.timing.grabRepeatSec) return false;
    this.grabSec = Math.max(0, this.grabSec - tuning.timing.grabRepeatSec);
    return true;
  }

  deploy() {
    this.trick.reset();
    this.swat.pending = null;
    this.grabs.clear();
    this.grabSec = 0;
  }

  pause() {
    this.keys.clear();
    this.stick.x = this.stick.y = 0;
    this.grabs.clear();
    this.flares.clear();
    this.grabSec = 0;
    this.trick.pending = this.swat.pending = null;
  }

  reset() {
    this.pause();
    this.trick.reset();
    this.swat.reset();
  }
}
