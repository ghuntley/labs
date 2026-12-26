import { tuning } from "./tuning.js";

// Include the boundary, even after repeated subtractions of the fixed step.
export const countdown = (sec, dt) => sec - dt < 1e-9 ? 0 : sec - dt;

function age(press, dt) {
  if (!press || press.leftSec - dt < -1e-9) return null;
  press.leftSec = countdown(press.leftSec, dt);
  return press;
}

// Map insertion order is press order. Releasing one key or finger must not
// release another that happens to be bound to the same action.
export class Controls {
  sources = new Map();

  reset(b) {
    this.sources.clear();
    this.flap = this.action = null;
    // Freeze recovery, not a pending contact or held pose, across a pause.
    if (b) {
      b.reachFace = 0;
      b.tuck = b.glide = false;
    }
  }

  down(source, act) {
    if (this.sources.has(source)) return;
    this.sources.set(source, act);
    // Wings and beak can act together. Only the newest beak command survives.
    if (act === "flap") this.flap = { source, leftSec: tuning.flapBuffer.bufferSec };
    if (act === "peck" || act === "honk") this.action = { source, act, leftSec: tuning.actionBuffer.bufferSec };
  }

  up(source, cancelled = false) {
    // A normal pointerup is followed by lostpointercapture. Don't erase a tap.
    if (!this.sources.delete(source) || !cancelled) return;
    if (this.flap?.source === source) this.flap = null;
    if (this.action?.source === source) this.action = null;
  }

  held(act) {
    for (const value of this.sources.values()) if (value === act) return true;
    return false;
  }

  direction() {
    if (!tuning.newestDirection.enabled) return Number(this.held("right")) - Number(this.held("left"));
    let dir = 0;
    for (const act of this.sources.values()) {
      if (act === "left") dir = -1;
      if (act === "right") dir = 1;
    }
    return dir;
  }

  // Sample before moving. A released tap can spend its one stroke, but cannot
  // repeat or glide. Holding FLAP retains the original automatic climb.
  sample(b, dt) {
    const free = b.stun <= 0;
    const dir = free ? this.direction() : 0;
    if (dir) b.face = dir;
    const dive = this.held("tuck");
    const heldFlap = this.held("flap");
    const wantsFlap = heldFlap || (tuning.flapBuffer.enabled && !!this.flap);
    const flap = free && wantsFlap && b.flapCd <= 0 && (b.ground || b.vy > -tuning.flapRearmRisePxPerSec);
    this.flap = flap || !tuning.flapBuffer.enabled ? null : age(this.flap, dt);
    b.tuck = free && !flap && b.ground && dive;

    let act;
    if (this.action) {
      const ready = this.action.act === "peck" ? !b.tuck && b.peckT <= 0 : b.honkCd <= 0;
      if (free && ready) act = this.action.act;
      this.action = act || !tuning.actionBuffer.enabled ? null : age(this.action, dt);
    }
    return { dir, dive, heldFlap, flap, act };
  }
}
