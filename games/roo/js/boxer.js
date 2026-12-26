import { tuning } from "./tuning.js";

const epsilonSec = 1e-9; // Roundoff at an exact boundary, not extra input grace.

// Combat state only. Input sources share the same move rules, including taps
// that have already ended by the time a recovery finishes.
export class Boxer {
  fingers = new Map();
  guards = new Set();

  constructor(whoosh = () => {}) {
    this.whoosh = whoosh;
    this.reset();
  }

  clearInput() {
    this.guards.clear();
    this.fingers.clear();
    this.queued = null;
  }

  stop() {
    this.clearInput();
    this.grabbed = false;
    this.move = null;
    this.dodge = this.dodgeT = this.duckT = 0;
  }

  finish() {
    // Let a landed KO retract, but never deliver a new hit after the bell.
    const retract = this.move?.contacted ? this.move : null;
    this.finished = true;
    this.stop();
    this.move = retract;
  }

  reset() {
    this.stop();
    this.ko = this.finished = false;
    this.st = tuning.stamina.maxStamina;
    this.vegT = 0;
  }

  clinch(grabbed) {
    // A shove to escape must never turn into a free strike on release.
    this.grabbed = grabbed;
    if (grabbed || !this.move?.contacted) this.move = null;
    this.queued = null;
    this.fingers.clear();
  }

  get block() { return this.guards.size > 0; }

  startTouch(id, x, y) { this.fingers.set(id, { x, y }); }

  // Commit once on crossing, not on lift. A pointerup without a final move
  // sample can still be a swipe. Cancelled or already used fingers do nothing.
  moveTouch(id, x, y, released = false, offsetSec = 0) {
    const start = this.fingers.get(id);
    const { enabled, thresholdPx, releaseThresholdPx } = tuning.swipe;
    if (!start || (!enabled && !released)) return;
    const dx = x - start.x, dy = y - start.y;
    const tap = Math.hypot(dx, dy) < (enabled ? thresholdPx : releaseThresholdPx);
    if (tap && !released) return;
    this.fingers.delete(id);
    if (tap) this.press("jab", offsetSec);
    else if (Math.abs(dx) > Math.abs(dy)) this.press(dx < 0 ? "dodgeL" : "dodgeR", offsetSec);
    else this.press(dy > 0 ? "duck" : "hook", offsetSec);
  }

  spend(costStamina) {
    if (this.vegT <= 0) this.st = Math.max(0, this.st - costStamina);
  }

  // The press can be partway through a fixed step. Don't count time before
  // that press towards travel, and timestamp follow-ups at the same precision.
  press(kind, offsetSec = 0) {
    if (this.ko || this.finished || (this.grabbed && kind !== "shove")) return false;
    if (kind === "dodgeL" || kind === "dodgeR" || kind === "duck") return this.evade(kind, offsetSec);

    if (this.move) {
      if (tuning.buffer.enabled && kind !== "eat" && this.move.kind !== "eat") {
        this.queued = { kind, pressedSec: this.move.elapsedSec + offsetSec };
      }
      return false;
    }
    const spec = tuning.punch[this.grabbed ? "break" : kind];
    const weak = this.vegT <= 0 && this.st < spec.costStamina;
    const scale = weak ? tuning.punch.tiredDurationRatio : 1;
    const ratio = kind === "hook" ? tuning.punch.originalHookContactRatio : tuning.punch.originalContactRatio;
    const contactSec = tuning.punch.enabled ? spec.contactSec : spec.durationSec * ratio;
    this.move = { kind, weak, contacted: false, elapsedSec: -offsetSec, durationSec: spec.durationSec * scale, contactSec: contactSec * scale };
    if (kind !== "eat") {
      this.spend(spec.costStamina);
      this.whoosh();
    }
    return true;
  }

  // Punch travel is sampled, not chased by another spring. The glove is
  // fully extended at the same instant damage, sound and hit stop begin.
  extension(previewSec = 0, stopped = false) {
    const m = this.move;
    if (!m) return 0;
    const t = Math.max(0, Math.min(m.durationSec, m.elapsedSec + previewSec));
    if (!tuning.punch.enabled || m.kind === "eat") return Math.sin(Math.PI * t / m.durationSec);
    if (stopped && m.contacted) return 1;
    if (t < m.contactSec) return Math.sin(Math.PI / 2 * t / m.contactSec);
    const recovery = (t - m.contactSec) / (m.durationSec - m.contactSec);
    return (1 + Math.cos(Math.PI * recovery)) / 2;
  }

  evade(kind, offsetSec) {
    const { duckSec, dodgeSec, dodgeCostStamina } = tuning.evade;
    if (kind === "duck") {
      if (this.duckT > offsetSec + epsilonSec) return false;
      this.duckT = duckSec + offsetSec;
    } else {
      if (this.dodgeT > offsetSec + epsilonSec) return false;
      this.dodge = kind === "dodgeL" ? -1 : 1;
      this.dodgeT = dodgeSec + offsetSec;
      this.spend(dodgeCostStamina);
    }
    this.whoosh();
    return true;
  }

  avoids(threat) {
    const e = tuning.evade;
    const side = this.dodgeT > e.dodgeRecoverySec + epsilonSec;
    if (threat === "kick") return side && (e.enabled || this.dodgeT < e.dodgeSec - e.originalKickStartupSec);
    if (threat === "grab") return side;
    if (threat === "magpie") return this.duckT > epsilonSec;
    return side || this.duckT > e.duckRecoverySec + epsilonSec;
  }

  step(dt, contact) {
    const m = this.move;
    const usedSec = m ? Math.min(dt, m.durationSec - m.elapsedSec) : dt;
    const { maxStamina, regenStaminaPerSec, guardingStaminaPerSec } = tuning.stamina;
    if (this.vegT > 0) {
      this.vegT = Math.max(0, this.vegT - usedSec);
      this.st = maxStamina;
    } else {
      this.st = Math.min(maxStamina, this.st + (this.block ? guardingStaminaPerSec : regenStaminaPerSec) * usedSec);
    }
    this.dodgeT = Math.max(0, this.dodgeT - usedSec);
    this.duckT = Math.max(0, this.duckT - usedSec);
    if (!m) return;
    m.elapsedSec += usedSec;
    if (!m.contacted && m.elapsedSec + epsilonSec >= m.contactSec) {
      m.contacted = true;
      contact(m.kind);
    }
    if (this.move !== m || m.elapsedSec + epsilonSec < m.durationSec) return;

    // Judge at the recovery boundary, not the end of a long render delta.
    const next = this.queued;
    this.move = this.queued = null;
    if (next && tuning.buffer.enabled && m.durationSec - next.pressedSec <= tuning.buffer.windowSec + epsilonSec) {
      this.press(next.kind);
    }
    if (dt > usedSec) this.step(dt - usedSec, contact);
  }
}

// Quick departure, a planted beat off the centre line, then ease home.
export function slip(remainingSec, durationSec) {
  if (remainingSec <= 0 || remainingSec >= durationSec) return 0;
  const e = tuning.evade;
  if (!e.enabled) return Math.sin(Math.PI * remainingSec / durationSec);
  const out = Math.min(1, (durationSec - remainingSec) / e.outSec);
  const back = Math.min(1, remainingSec / e.returnSec);
  return Math.sin(Math.PI / 2 * out) * (1 - Math.cos(Math.PI * back)) / 2;
}
