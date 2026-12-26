import { clamp } from './set.js';
import { tuning } from './tuning.js';

export function dragSteer(dxPx, widthPx) {
  const travelPx = Math.min(tuning.dragTravelPx, widthPx * tuning.dragTravelWidthRatio);
  const raw = clamp(dxPx / travelPx, -1, 1);
  if (!tuning.shapedDragEnabled) return raw;
  const dead = tuning.dragDeadZoneRatio;
  if (Math.abs(raw) <= dead) return 0;
  return Math.sign(raw) * ((Math.abs(raw) - dead) / (1 - dead)) ** tuning.dragExponentUnitless;
}

// Key codes and pointer IDs share one press order. A meme tap or resting
// finger never steals steering. Releasing a winner restores pressure, not a tap.
export function createControls() {
  const held = new Map();
  return {
    has: source => held.has(source),
    press(source, id, xPx = 0) {
      if (held.has(source)) return false;
      held.set(source, { id, xPx, steer: id === 'left' ? -1 : id === 'right' ? 1 : 0 });
      return true;
    },
    drag(source, xPx, widthPx) {
      const p = held.get(source);
      if (p?.id !== 'scene') return;
      const steer = dragSteer(xPx - p.xPx, widthPx);
      // Take priority on a new direction, not on every bit of pointer jitter.
      if (steer && Math.sign(steer) !== Math.sign(p.steer)) {
        held.delete(source);
        held.set(source, p);
      }
      p.steer = steer;
    },
    get steer() {
      let value = 0;
      for (const p of held.values()) {
        if (p.steer) value = tuning.newestInputEnabled ? p.steer : value + p.steer;
      }
      return clamp(value, -1, 1);
    },
    release(source) {
      const id = held.get(source)?.id;
      held.delete(source);
      for (const p of held.values()) if (p.id === id) return;
      return id;
    },
    clear(set) {
      held.clear();
      if (set) set.queued = null;
    },
  };
}
