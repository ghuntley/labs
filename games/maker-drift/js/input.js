import { clamp } from './desert.js';
import { tuning } from './tuning.js';

// Map order is press order. Releasing an alias restores the newest direction
// still held, without a neutral tick or cancelling a simultaneous thumb drag.
export function readHeld(keys, held, axis) {
  let left = false, right = false, turn = 0, below = false, boost = false;
  for (const action of held.values()) {
    if (action === 'left') { left = true; turn = -1; }
    if (action === 'right') { right = true; turn = 1; }
    if (action === 'dive') below = true;
    if (action === 'surge') boost = true;
  }
  if (below && !keys.dive) keys.divePressed = true;
  if (boost && !keys.surge) keys.surgePressed = true;
  keys.steer = (tuning.newestDirectionEnabled ? turn : Number(right) - Number(left)) || axis;
  keys.dive = below; keys.surge = boost;
}

// A maker hook has only one axis. Keep the knob under the thumb; shape
// the pull, not the pointer position. Full travel still gives a full carve.
export function hookPull(offset) {
  const curved = tuning.touchCurveEnabled;
  const dead = curved ? tuning.touchDeadZoneRatio : tuning.linearDeadZoneRatio;
  const pull = clamp((Math.abs(offset) - dead) / (1 - dead));
  return pull ? Math.sign(offset) * (curved ? pull ** tuning.touchCurvePower : pull) : 0;
}

export function controls(command, unlock, cancelAction) {
  const $ = id => document.getElementById(id), stick = $('stick'), knob = $('knob');
  const surface = $('scene'), dive = $('dive'), surge = $('surge');
  const keys = { steer: 0, dive: false, surge: false, divePressed: false, surgePressed: false };
  const held = new Map();
  let drag, axis = 0;
  const playing = () => document.body.dataset.screen === 'play';
  function update() {
    readHeld(keys, held, axis);
    surge.setAttribute('aria-pressed', String(keys.surge)); dive.setAttribute('aria-pressed', String(keys.dive));
  }
  function center() {
    axis = 0; drag = null; knob.style.transform = '';
  }
  function clear() {
    center(); held.clear(); keys.divePressed = keys.surgePressed = false; update();
    cancelAction();
  }
  function move(e) {
    if (drag?.id !== e.pointerId) return;
    const offset = clamp((e.clientX - drag.x) / drag.range, -1, 1);
    axis = hookPull(offset);
    knob.style.transform = `translateX(${offset * drag.radius}px)`;
    update();
  }
  function release(id, cancel) {
    const action = held.get(id);
    if (id === drag?.id) center();
    else if (!held.delete(id)) return;
    update();
    if (cancel && action && !keys[action]) {
      keys[`${action}Pressed`] = false;
      cancelAction(action);
    }
  }
  // Leave native taps on menu buttons (including their SVG children) alone.
  const raw = { passive: false }, cancel = e => e.preventDefault();
  for (const type of ['gesturestart','gesturechange','gestureend']) document.addEventListener(type, cancel, raw);
  for (const el of [surface, stick, dive, surge]) {
    let last = -Infinity;
    for (const type of ['touchstart','touchmove']) el.addEventListener(type, e => {
      if (e.touches.length > 1) e.preventDefault();
    }, raw);
    el.addEventListener('touchend', e => {
      if ((e.timeStamp - last) / 1000 < tuning.doubleTapGuardSec) e.preventDefault();
      last = e.timeStamp;
    }, raw);
    el.addEventListener('contextmenu', cancel); el.addEventListener('dblclick', cancel, raw);
    el.addEventListener('pointerdown', e => {
      if (!playing() || e.button !== 0) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* window also handles release */ }
      if (el === surge || el === dive) {
        held.set(e.pointerId, el.id); update();
      } else if (!drag) {
        const box = stick.getBoundingClientRect(), radius = Math.max(1, (box.width - knob.offsetWidth) / 2);
        drag = { id: e.pointerId, radius, x: el === stick ? box.left + box.width / 2 : e.clientX,
          range: el === stick ? radius : Math.min(tuning.dragMaxPx, innerWidth * tuning.dragWidthRatio) };
        move(e);
      }
    });
    el.addEventListener('lostpointercapture', e => release(e.pointerId, true));
  }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointercancel', e => release(e.pointerId, true), true);
  window.addEventListener('pointerup', e => release(e.pointerId, false), true);
  const actions = { KeyA:'left', ArrowLeft:'left', KeyD:'right', ArrowRight:'right', KeyW:'surge', ArrowUp:'surge',
    ShiftLeft:'surge', ShiftRight:'surge', Space:'dive', KeyS:'dive', ArrowDown:'dive' };
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    if (!e.repeat) unlock();
    const screen = document.body.dataset.screen;
    if (playing() && actions[e.code]) {
      e.preventDefault();
      if (!e.repeat) { held.set(e.code, actions[e.code]); update(); }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'Escape') command(screen === 'paused' ? 'resume' : 'pause');
    if (e.code === 'KeyM') command('sound');
    if (e.code === 'KeyC') command('camera');
    if (e.code === 'KeyR' && screen === 'result') command('again');
    if (!playing() && (e.code === 'Enter' || e.code === 'Space') && e.target.tagName !== 'BUTTON') {
      e.preventDefault(); command(screen === 'paused' ? 'resume' : screen === 'result' ? 'again' : 'play');
    }
  });
  window.addEventListener('keyup', e => release(e.code, false));
  window.addEventListener('blur', clear); window.addEventListener('resize', clear);
  for (const b of $('game').querySelectorAll('button:not(#surge,#dive)')) b.onclick = () => command(b.id);
  return { keys, clear };
}
