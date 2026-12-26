import { clamp } from './rules.js';
import { tuning } from './tuning.js';

// iOS Safari can ignore the viewport scale limits. Cancel zoom gestures, not
// individual pointer events: steering, aiming and firing can happen together.
export function lockZoom(...surfaces) {
  const options = { passive: false, capture: true };
  const prevent = e => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, prevent, options);
  function pinch(e) {
    if (e.touches.length > 1) e.preventDefault();
  }
  document.addEventListener('touchmove', pinch, options);
  // Only these surfaces use pointer events instead of a synthesized click.
  // Bind directly so text nodes and SVG children need no special handling.
  let lastTap = -Infinity;
  function tap(e) {
    if (e.touches.length) return;
    if (e.timeStamp - lastTap < 320) e.preventDefault();
    lastTap = e.timeStamp;
  }
  for (const surface of surfaces) {
    surface.addEventListener('touchstart', pinch, options);
    surface.addEventListener('touchend', tap, options);
    surface.addEventListener('dblclick', prevent, options);
  }
}

export function controls({ active, pause, mute, unlock }) {
  const $ = id => document.getElementById(id);
  const canvas = $('scene'),
    stick = $('stick'),
    fire = $('fire');
  lockZoom(canvas);
  const keys = new Set();
  const state = { dx: 0, dy: 0, trigger: false, cancelFire: false, puff: false, swap: null, reload: false };
  // Set iteration is press order. Releasing the winner reveals the older key.
  function axis(negative, positive) {
    if (!tuning.newestDirectionEnabled) return keys.has(positive) - keys.has(negative);
    let value = 0;
    for (const key of keys) {
      if (key === negative) value = -1;
      if (key === positive) value = 1;
    }
    return value;
  }
  let joystick = null,
    aim = null,
    firing = null,
    mouse = false,
    lastX,
    lastY,
    sx = 0,
    sz = 0;
  let fireX = 0,
    fireY = 0;
  function clear(releaseLock = true) {
    keys.clear();
    joystick = aim = firing = null;
    mouse = false;
    sx = sz = 0;
    lastX = lastY = undefined;
    stick.firstElementChild.style.transform = '';
    fire.classList.remove('held');
    state.dx = state.dy = 0;
    state.puff = state.trigger = state.cancelFire = state.reload = false;
    state.swap = null;
    if (releaseLock && document.pointerLockElement === canvas) document.exitPointerLock();
  }
  function drag(x, y, mult = 1) {
    state.dx += clamp(x, -tuning.maxDragXPx, tuning.maxDragXPx) * tuning.yawRadPerPx * mult;
    state.dy -= clamp(y, -tuning.maxDragYPx, tuning.maxDragYPx) * tuning.pitchRadPerPx * mult;
  }
  function physicalKey(e) {
    if (/^(Key[A-Z]|Digit[0-9]|Arrow\w+|Escape|Space)$/.test(e.code)) return e.code;
    if (/^[a-z]$/i.test(e.key)) return 'Key' + e.key.toUpperCase();
    if (/^[123]$/.test(e.key)) return 'Digit' + e.key;
    return e.key === ' ' || e.key === 'Spacebar' ? 'Space' : e.key;
  }
  document.addEventListener('keydown', e => {
    const code = physicalKey(e);
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (code === 'KeyM' && !e.repeat) return mute();
    if (code === 'Escape' && !e.repeat) return pause();
    if (
      !active() ||
      ![
        'KeyW',
        'KeyS',
        'KeyA',
        'KeyD',
        'KeyF',
        'KeyR',
        'KeyQ',
        'Space',
        'Digit1',
        'Digit2',
        'Digit3',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
      ].includes(code)
    )
      return;
    e.preventDefault();
    if (e.repeat) return; // Also ignore repeats from before pause or respawn.
    keys.add(code);
    if (code === 'Space') state.trigger = true;
    if (code === 'KeyF') state.puff = true;
    if (code === 'KeyR') state.reload = true;
    if (code === 'KeyQ') state.swap = -1;
    if (code.startsWith('Digit')) state.swap = Number(code[5]) - 1;
  });
  document.addEventListener('keyup', e => keys.delete(physicalKey(e)));
  canvas.onwheel = e => {
    if (active()) {
      e.preventDefault();
      state.swap = e.deltaY < 0 ? -2 : -1;
    }
  };
  canvas.onpointerdown = e => {
    if (!active()) return;
    unlock();
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      mouse = state.trigger = true;
      try {
        canvas.requestPointerLock?.()?.catch(() => {});
      } catch {
        /* fallback below */
      }
    } else {
      aim = e.pointerId;
      canvas.setPointerCapture(aim);
    }
    lastX = e.clientX;
    lastY = e.clientY;
  };
  window.addEventListener('pointermove', e => {
    if (!active()) return;
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement === canvas) return drag(e.movementX, e.movementY);
      if (e.target !== canvas && !mouse) {
        lastX = undefined;
        return;
      }
    } else if (e.pointerId === firing) {
      if (aim === null) drag(e.clientX - fireX, e.clientY - fireY, tuning.touchAimRatio);
      fireX = e.clientX;
      fireY = e.clientY;
      return;
    } else if (e.pointerId !== aim) return;
    if (lastX !== undefined) drag(e.clientX - lastX, e.clientY - lastY, e.pointerType === 'mouse' ? 1 : tuning.touchAimRatio);
    lastX = e.clientX;
    lastY = e.clientY;
  });
  let locked = false;
  document.addEventListener('pointerlockchange', () => {
    if (locked && !document.pointerLockElement && active()) pause();
    locked = document.pointerLockElement === canvas;
  });
  function steer(e) {
    const r = stick.getBoundingClientRect(),
      dx = e.clientX - r.left - r.width * 0.5,
      dy = e.clientY - r.top - r.height * 0.5;
    const limit = r.width * tuning.stickTravelWidthRatio;
    const distance = Math.hypot(dx, dy);
    const travel = limit ? Math.min(1, distance / limit) : 0;
    const dead = tuning.stickDeadZoneRatio;
    const speed = tuning.precisionStickEnabled
      ? Math.pow(Math.max(0, travel - dead) / (1 - dead), tuning.stickCurveExponent)
      : travel;
    // The knob follows the thumb even inside the dead zone. Shape only speed,
    // never bearing, so a diagonal reaches the same top speed as straight ahead.
    const x = dx / (distance || 1), y = dy / (distance || 1);
    sx = x * speed;
    sz = -y * speed;
    stick.firstElementChild.style.transform = `translate(${x * travel * limit}px,${y * travel * limit}px)`;
  }
  stick.onpointerdown = e => {
    if (active()) {
      joystick = e.pointerId;
      stick.setPointerCapture(joystick);
      steer(e);
    }
  };
  stick.onpointermove = e => {
    if (e.pointerId === joystick) steer(e);
  };
  fire.onpointerdown = e => {
    if (!active()) return;
    unlock();
    e.preventDefault();
    firing = e.pointerId;
    fire.setPointerCapture(firing);
    fire.classList.add('held');
    state.trigger = true;
    fireX = e.clientX;
    fireY = e.clientY;
  };
  fire.onclick = e => {
    if (!e.detail) state.trigger = true;
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(type, e => {
      const cancelledMouse = mouse && e.pointerType === 'mouse' && type === 'pointercancel';
      if (cancelledMouse || (e.pointerId === firing && type !== 'pointerup')) {
        state.trigger = false;
        state.cancelFire = true;
      }
      if (e.pointerType === 'mouse' && type !== 'lostpointercapture') mouse = false;
      if (e.pointerId === joystick) {
        joystick = null;
        sx = sz = 0;
        stick.firstElementChild.style.transform = '';
      }
      if (e.pointerId === firing) {
        firing = null;
        fire.classList.remove('held');
      }
      if (e.pointerId === aim) aim = null;
    });
  function command(id, action) {
    const button = $(id);
    button.onclick = action;
    // A second thumb while steering doesn't get a synthesized click. Leave
    // primary taps, mouse and keyboard activation to the native button.
    button.onpointerdown = e => {
      if (e.pointerType === 'touch' && !e.isPrimary && !button.disabled && active()) action();
    };
  }
  command('puff', () => {
    state.puff = true;
  });
  command('switch', () => {
    state.swap = -1;
  });
  command('pause', pause);
  // Hit stop can consume look without taking a tap, swap or reload with it.
  function sampleAim(dt) {
    const dx = state.dx + axis('ArrowLeft', 'ArrowRight') * dt * tuning.keyYawRadPerSec;
    const dy = state.dy + axis('ArrowDown', 'ArrowUp') * dt * tuning.keyPitchRadPerSec;
    state.dx = state.dy = 0;
    return { dx, dy };
  }
  function sample(dt) {
    const result = {
      ...state,
      ...sampleAim(dt),
      x: sx + axis('KeyA', 'KeyD'),
      z: sz + axis('KeyS', 'KeyW'),
      shoot: mouse || firing !== null || keys.has('Space') || state.trigger,
    };
    state.puff = state.trigger = state.cancelFire = state.reload = false;
    state.swap = null;
    return result;
  }
  return { sample, sampleAim, clear };
}
