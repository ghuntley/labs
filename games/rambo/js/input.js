import { clamp } from './rules.js';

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
    surface.addEventListener('dblclick', prevent);
  }
}

export function controls({ active, pause, mute, unlock }) {
  const $ = id => document.getElementById(id);
  const canvas = $('scene'),
    stick = $('stick'),
    fire = $('fire');
  lockZoom(canvas, stick, fire);
  const keys = new Set();
  const state = { x: 0, z: 0, dx: 0, dy: 0, shoot: false, trigger: false, puff: false, swap: null, reload: false };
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
  function clear() {
    keys.clear();
    joystick = aim = firing = null;
    mouse = false;
    sx = sz = 0;
    lastX = lastY = undefined;
    stick.firstElementChild.style.transform = '';
    fire.classList.remove('held');
    Object.assign(state, {
      x: 0,
      z: 0,
      dx: 0,
      dy: 0,
      shoot: false,
      trigger: false,
      puff: false,
      swap: null,
      reload: false,
    });
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  function drag(x, y, mult = 1) {
    state.dx += clamp(x, -140, 140) * 0.00325 * mult;
    state.dy -= clamp(y, -100, 100) * 0.00235 * mult;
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
    keys.add(code);
    if (e.repeat) return;
    if (code === 'Space') state.trigger = true;
    if (code === 'KeyF') state.puff = true;
    if (code === 'KeyR') state.reload = true;
    if (code === 'KeyQ') state.swap = -1;
    if (code.startsWith('Digit')) state.swap = Number(code[5]) - 1;
  });
  document.addEventListener('keyup', e => keys.delete(physicalKey(e)));
  canvas.oncontextmenu = e => e.preventDefault();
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
      if (aim === null) drag(e.clientX - fireX, e.clientY - fireY, 1.66);
      fireX = e.clientX;
      fireY = e.clientY;
      return;
    } else if (e.pointerId !== aim) return;
    if (lastX !== undefined) drag(e.clientX - lastX, e.clientY - lastY, e.pointerType === 'mouse' ? 1 : 1.66);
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
    const limit = r.width * 0.32,
      len = Math.max(limit, Math.hypot(dx, dy));
    sx = dx / len;
    sz = -dy / len;
    stick.firstElementChild.style.transform = `translate(${sx * limit}px,${-sz * limit}px)`;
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
  function sample(dt) {
    state.x = sx + keys.has('KeyD') - keys.has('KeyA');
    state.z = sz + keys.has('KeyW') - keys.has('KeyS');
    state.dx += (keys.has('ArrowRight') - keys.has('ArrowLeft')) * dt * 2;
    state.dy += (keys.has('ArrowUp') - keys.has('ArrowDown')) * dt * 0.92;
    state.shoot = mouse || firing !== null || keys.has('Space') || state.trigger;
    const result = { ...state };
    state.dx = state.dy = 0;
    state.puff = state.trigger = state.reload = false;
    state.swap = null;
    return result;
  }
  return { sample, clear };
}
