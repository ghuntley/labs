import { clamp } from './art.js';
import { lean } from './tuning.js';

// Pointer IDs are numbers, key codes are strings. Keep each contact until
// its own release so rolling across two thumbs works just like A → D → A.
export class Controls {
  held = new Map();

  reset(ride = null) {
    this.ride?.resetInput();
    this.held.clear();
    this.ride = ride;
  }
  holding(mode) {
    for (const source of this.held.values()) if (source.mode === mode) return true;
    return false;
  }
  press(id, mode, value = 0, startX = 0) {
    if (this.held.has(id)) return;
    if (mode === 'push' && !this.holding('push')) this.ride.push();
    this.held.set(id, { mode, value, startX, drag: false });
    if (mode === 'balance') this.ride.steer(this.direction, 'press');
  }
  get direction() {
    let latest = 0, left = 0, right = 0;
    for (const source of this.held.values()) {
      if (source.mode !== 'balance') continue;
      latest = source.value;
      left = Math.min(left, latest);
      right = Math.max(right, latest);
    }
    return lean.newestDirectionEnabled ? latest : left + right;
  }
  move(id, x, width) {
    const source = this.held.get(id);
    if (source?.mode !== 'balance') return;
    const dx = x - source.startX;
    if (!source.drag && Math.abs(dx) <= lean.dragThresholdPx) return;
    source.drag = true;
    const previous = this.direction;
    source.value = clamp(dx / Math.min(lean.fullDragPx, width * lean.fullDragWidthRatio), -1, 1);
    if (previous !== this.direction) this.ride.steer(this.direction, 'drag');
  }
  release(id, canceled = false) {
    const source = this.held.get(id);
    if (!source) return;
    const previous = this.direction;
    this.held.delete(id);
    if (source.mode === 'push' && !this.holding('push')) this.ride.release(canceled);
    if (source.mode !== 'balance') return;
    if (!this.holding('balance')) this.ride.steer(0, canceled || source.drag ? 'cancel' : 'release');
    else if (canceled || previous !== this.direction) this.ride.steer(this.direction, 'fallback');
  }
}
