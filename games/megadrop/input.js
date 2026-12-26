import { tuning } from './tuning.js';

const keyMap = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', KeyW: 'tuck',
  ArrowUp: 'tuck', Space: 'tuck', KeyS: 'pump', ArrowDown: 'pump', KeyF: 'flip', KeyE: 'trick', ShiftLeft: 'trick' };
const shortcuts = { KeyR: 'retry', KeyC: 'camera', KeyM: 'sound', Escape: 'pause' };
function codeFor({ code, key }) {
  if (code && code !== 'Unidentified') return code;
  return key === ' ' ? 'Space' : key.length === 1 ? 'Key' + key.toUpperCase() : key;
}
export function stickResponse(d) {
  const { enabled, deadZoneRatio, exponentRatio, legacyThresholdRatio } = tuning.stick;
  const travel = Math.min(1, Math.abs(d));
  if (!enabled) return travel > legacyThresholdRatio ? Math.sign(d) * travel : 0;
  if (travel <= deadZoneRatio) return 0;
  return Math.sign(d) * ((travel - deadZoneRatio) / (1 - deadZoneRatio)) ** exponentRatio;
}
export function input(press, unlock, phase, clearPending) {
  const $ = id => document.getElementById(id);
  const held = new Map(), keys = { steer: 0 }, stick = $('steer'), knob = stick.querySelector('i');
  let drag, stickValue = 0;
  const raw = { passive: false }, cancel = e => e.preventDefault();
  for (const kind of ['gesturestart', 'gesturechange', 'gestureend']) $('game').addEventListener(kind, cancel, raw);
  function steer() {
    // Map insertion order tracks each physical key, including A + ArrowLeft.
    let axis = 0;
    if (tuning.newestDirection.enabled) {
      for (const action of held.values()) {
        if (action === 'left') axis = -1;
        if (action === 'right') axis = 1;
      }
    } else {
      const controls = Array.from(held.values());
      axis = Number(controls.includes('right')) - Number(controls.includes('left'));
    }
    keys.steer = axis || stickValue;
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = Math.max(-1, Math.min(1, (e.clientX - drag.x) / drag.limit));
    stickValue = stickResponse(d);
    knob.style.transform = `translateX(${d * drag.limit}px)`;
    steer();
  }
  function down(id, action) {
    unlock(); held.set(id, action);
    if (action === 'left' || action === 'right') return steer();
    // Centre the stick after tapping Flip without changing a requested 360.
    if (action === 'flip') keys.flipSteer = keys.steer;
    keys[action] = true;
    $(action).classList.add('held');
  }
  function up(id, deliberate) {
    if (drag?.id === id) {
      drag = null; stickValue = 0;
      knob.style.transform = '';
    }
    const action = held.get(id);
    held.delete(id);
    steer();
    if (!action || !$(action) || Array.from(held.values()).includes(action)) return;
    $(action).classList.remove('held');
    if (action === 'tuck') {
      keys.tuck = false;
      if (deliberate) keys.pump = true;
    } else if (!deliberate) {
      keys[action] = false;
      clearPending(action);
    }
  }
  function consume() {
    keys.flip = keys.trick = keys.pump = false;
    keys.flipSteer = undefined;
  }
  function clear() {
    if (drag) up(drag.id, false);
    for (const id of held.keys()) up(id, false);
    consume();
    clearPending();
  }
  // Safari's synthesized clicks on menu buttons must never be cancelled.
  for (const surface of [$('scene'), stick, ...$('actions').children]) {
    let last = -Infinity;
    surface.addEventListener('contextmenu', cancel);
    surface.addEventListener('dblclick', cancel, raw);
    for (const kind of ['touchstart', 'touchmove']) surface.addEventListener(kind, e => {
      if (e.touches.length > 1) cancel(e);
    }, raw);
    surface.addEventListener('touchend', e => {
      if (e.timeStamp - last < 320) cancel(e);
      last = e.timeStamp;
    }, raw);
    surface.addEventListener('pointerdown', e => {
      const lean = surface.id === 'scene';
      if (lean && phase() !== 'lip' || (lean || surface === stick) && drag) return;
      try { surface.setPointerCapture(e.pointerId); } catch { /* Window listeners still track the pointer. */ }
      if (lean) {
        drag = { id: e.pointerId, x: e.clientX, limit: tuning.stick.lipTravelPx };
        return;
      }
      if (surface !== stick) return down(e.pointerId, surface.id);
      const rect = stick.getBoundingClientRect();
      drag = { id: e.pointerId, x: rect.left + rect.width / 2, limit: Math.max(1, (rect.width - knob.offsetWidth) / 2 - tuning.stick.knobInsetPx) };
      move(e);
    });
    surface.addEventListener('lostpointercapture', e => up(e.pointerId, false));
  }
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', e => up(e.pointerId, true), true);
  window.addEventListener('pointercancel', e => up(e.pointerId, false), true);
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const code = codeFor(e);
    if ($('sheet').open && !(code === 'KeyR' && phase() === 'result')) return;
    if (!keyMap[code] && !shortcuts[code] && code !== 'Enter') return;
    if (code === 'Enter' && document.activeElement?.tagName === 'BUTTON') return;
    e.preventDefault();
    if (e.repeat) return;
    if (shortcuts[code]) return press(shortcuts[code]);
    if (phase() === 'lip' && (code === 'Space' || code === 'Enter')) return press('drop');
    if (keyMap[code]) down(code, keyMap[code]);
  });
  window.addEventListener('keyup', e => up(codeFor(e), true));
  window.addEventListener('blur', clear);
  window.addEventListener('resize', clear);
  return { keys, clear, consume };
}
