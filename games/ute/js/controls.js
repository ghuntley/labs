import { tuning } from './tuning.js';

// One horizontal axis. Keep the knob under the thumb; shape only the request
// sent to the wheels. Rescale past the slack so full travel still means lock.
export function shapeThumb(raw) {
  const { enabled, deadZoneRatio, curveExponentRatio } = tuning.thumb;
  const travel = Math.min(1, Math.abs(raw));
  if (!enabled) return Math.sign(raw) * travel;
  if (travel <= deadZoneRatio) return 0;
  return Math.sign(raw) * ((travel - deadZoneRatio) / (1 - deadZoneRatio)) ** curveExponentRatio;
}

export class Controls {
  // Insertion order is press order. Physical sources, not actions: releasing W
  // must not release a second finger on GAS or an independently held Up arrow.
  held = new Map();
  thumb = 0;

  press(id, action) {
    if (this.held.has(id)) return false;
    this.held.set(id, action);
    return true;
  }

  release(id) {
    const action = this.held.get(id);
    this.held.delete(id);
    return action;
  }

  has(action) {
    for (const value of this.held.values()) if (value === action) return true;
    return false;
  }

  drag(raw) {
    this.thumb = shapeThumb(raw);
    this.held.delete('wheel');
    if (this.thumb) this.held.set('wheel', 'wheel');
  }

  get steer() {
    if (!tuning.newestDirection.enabled) {
      return Math.max(-1, Math.min(1, Number(this.has('left')) - Number(this.has('right')) - this.thumb));
    }
    let direction = 0;
    for (const action of this.held.values()) {
      if (action === 'left') direction = 1;
      if (action === 'right') direction = -1;
      if (action === 'wheel') direction = -this.thumb;
    }
    return direction;
  }

  clear() {
    this.held.clear();
    this.thumb = 0;
  }
}
