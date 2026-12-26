// Keyboard, mouse and touch -> lane changes and pause.
//   ←/→ or A/D: move one lane     mouse: hover over a third of the screen
//   touch: swipe left/right, or tap the left/right half    P / Esc: pause

import { LANES } from './track/generate.js';
import { tuning } from './tuning.js';

export function attachInput(target, { move, setLane, pause }) {
  let paused = false;
  let mouseLane = null;
  let lastStepSec = -Infinity;
  let travelPx = 0;
  const touches = new Map();
  const width = () => target.clientWidth || window.innerWidth;

  const step = (dir, e) => {
    mouseLane = null;
    lastStepSec = e.timeStamp / 1000;
    travelPx = 0;
    move(dir);
  };
  const onKey = (e) => {
    if (e.repeat || (paused && e.code !== 'KeyP' && e.code !== 'Escape')) return;
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': step(-1, e); break;
      case 'ArrowRight': case 'KeyD': step(1, e); break;
      case 'KeyP': case 'Escape': pause(); break;
      default: return;
    }
    e.preventDefault();
  };

  const onMouse = (e) => {
    const lanePx = width() / LANES;
    const { enabled, guardSec, takeoverPx, boundaryPx } = tuning.handoff;
    if (enabled) {
      if (!e.movementX) return;
      // Net travel, not path length: jitter cancels out, a sweep wins at once.
      travelPx += e.movementX;
      if (e.timeStamp / 1000 - lastStepSec < guardSec && Math.abs(travelPx) < takeoverPx) return;
      lastStepSec = -Infinity;
      if (mouseLane !== null && Math.abs(e.clientX - (mouseLane + 0.5) * lanePx) < lanePx / 2 + boundaryPx) return;
    } else if (!e.movementX && !e.movementY) return;
    mouseLane = Math.max(0, Math.min(LANES - 1, Math.floor(e.clientX / lanePx)));
    setLane(mouseLane);
  };

  const onDown = (e) => {
    if (paused || e.pointerType === 'mouse') return;
    target.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, consumed: false });
  };
  const cancel = (e) => touches.delete(e.pointerId);
  const steer = (e, released) => {
    const touch = touches.get(e.pointerId);
    if (!touch || touch.consumed) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    const { enabled, triggerPx, releaseOnlyPx } = tuning.swipe;
    const threshold = enabled ? triggerPx : releaseOnlyPx;
    if (Math.abs(dx) >= threshold && Math.abs(dx) >= Math.abs(dy)) {
      // Commit at the crossing, even if the finger doubles back before lift.
      touch.consumed = true;
      step(Math.sign(dx), e);
    } else if (released && Math.abs(dy) < threshold) {
      step(touch.x < width() / 2 ? -1 : 1, e);
    }
  };
  const onMove = (e) => {
    if (paused) return;
    if (e.pointerType === 'mouse') onMouse(e);
    else if (tuning.swipe.enabled) steer(e, false);
  };
  const onUp = (e) => {
    steer(e, true); // Also handles a flick with no intermediate move event.
    cancel(e);
  };
  const reset = () => {
    mouseLane = null;
    lastStepSec = -Infinity;
    travelPx = 0;
    for (const id of touches.keys()) {
      if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
    }
    touches.clear();
  };

  window.addEventListener('keydown', onKey);
  window.addEventListener('blur', reset);
  target.addEventListener('pointermove', onMove);
  target.addEventListener('pointerdown', onDown);
  target.addEventListener('pointerup', onUp);
  target.addEventListener('pointercancel', cancel);
  target.addEventListener('lostpointercapture', cancel);
  const detach = () => {
    reset();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('blur', reset);
    target.removeEventListener('pointermove', onMove);
    target.removeEventListener('pointerdown', onDown);
    target.removeEventListener('pointerup', onUp);
    target.removeEventListener('pointercancel', cancel);
    target.removeEventListener('lostpointercapture', cancel);
  };
  return {
    setPaused(value) { paused = value; reset(); },
    detach,
  };
}
