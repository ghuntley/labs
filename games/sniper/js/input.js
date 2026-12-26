import { tuning } from './tuning.js';

const $ = (id) => document.getElementById(id);

// Leave the knob under the thumb; shape only the velocity, never each axis.
export function shapeStick(x, z) {
  const r = Math.hypot(x, z);
  if (!tuning.precisionStickEnabled) return { x, z };
  if (r <= tuning.stickDeadZoneRatio) return { x: 0, z: 0 };
  const travel = (Math.min(1, r) - tuning.stickDeadZoneRatio) / (1 - tuning.stickDeadZoneRatio);
  const gain = travel ** tuning.stickCurvePower / r;
  return { x: x * gain, z: z * gain };
}

export function controls(command, unlock) {
  const canvas = $('scene'),
    stick = $('stick'),
    focus = $('focus');
  const keys = new Set();
  const screen = () => document.body.dataset.screen;
  const playing = () => screen() === 'play';
  let locked = false;
  let dx = 0,
    dy = 0,
    x = 0,
    z = 0,
    joystick = null,
    finger = null,
    aiming = null,
    lastX,
    lastY;
  function clear() {
    keys.clear();
    joystick = finger = aiming = null;
    dx = dy = x = z = 0;
    lastX = lastY = undefined;
    stick.firstElementChild.style.transform = '';
    locked = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  function code(e) {
    return e.code || (/^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key === ' ' ? 'Space' : e.key);
  }
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const k = code(e);
    if (
      !playing() &&
      k !== 'KeyM' &&
      k !== 'Escape' &&
      !(screen() === 'cinema' && k === 'Space') &&
      !(screen() === 'dead' && k === 'KeyR')
    )
      return;
    const action = {
      Escape: 'pause',
      KeyM: 'mute',
      KeyC: 'crouch',
      KeyE: 'scope',
      KeyQ: 'zoom',
      Space: 'fire',
      KeyR: 'replay',
    }[k];
    if (!action && !/^(Key[WASD]|Arrow\w+|Shift\w*)$/.test(k)) return;
    e.preventDefault();
    if (e.repeat) return; // Don't resurrect a held key after clear().
    keys.add(k);
    if (action) command(action, e.timeStamp);
  });
  document.addEventListener('keyup', (e) => keys.delete(code(e)));
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (playing()) command(e.deltaY > 0 ? 'less' : 'zoom');
  };
  canvas.onpointerdown = (e) => {
    if (!playing() || (aiming !== null && aiming !== e.pointerId)) return;
    unlock();
    aiming = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      if (e.button === 2) command('scope');
      if (e.button === 0) command('fire', e.timeStamp);
      if (!document.pointerLockElement)
        try {
          canvas.requestPointerLock?.()?.catch(() => {});
        } catch {
          /* drag instead */
        }
    }
  };
  canvas.onpointermove = (e) => {
    if (!playing()) return;
    if (document.pointerLockElement === canvas && e.pointerType === 'mouse') {
      dx += e.movementX;
      dy += e.movementY;
    } else if (e.pointerId === aiming) {
      const mult = e.pointerType === 'touch' ? tuning.touchGainRatio : 1;
      dx += (e.clientX - lastX) * mult;
      dy += (e.clientY - lastY) * mult;
      lastX = e.clientX;
      lastY = e.clientY;
    }
  };
  document.addEventListener('pointerlockchange', () => {
    // A first click can already be a lethal shot when the async grant
    // arrives. Release late grants so Skip and menu buttons remain clickable.
    const owns = document.pointerLockElement === canvas;
    if (owns && !playing()) document.exitPointerLock();
    if (locked && !owns && playing()) command('pause');
    locked = owns && playing();
  });
  function steer(e) {
    const r = stick.getBoundingClientRect(),
      a = e.clientX - r.x - r.width / 2,
      b = e.clientY - r.y - r.height / 2;
    const radius = r.width * tuning.stickTravelWidthRatio,
      length = Math.max(radius, Math.hypot(a, b));
    x = a / length;
    z = -b / length;
    stick.firstElementChild.style.transform = `translate(${x * radius}px,${-z * radius}px)`;
  }
  stick.onpointerdown = (e) => {
    if (joystick !== null) return;
    joystick = e.pointerId;
    stick.setPointerCapture(joystick);
    steer(e);
  };
  stick.onpointermove = (e) => {
    if (e.pointerId === joystick) steer(e);
  };
  focus.onpointerdown = (e) => {
    if (finger !== null) return;
    finger = e.pointerId;
    focus.setPointerCapture(finger);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(type, (e) => {
      if (e.pointerId === joystick) {
        joystick = null;
        x = z = 0;
        stick.firstElementChild.style.transform = '';
      }
      if (e.pointerId === finger) finger = null;
      if (e.pointerId === aiming) aiming = null;
    });
  for (const id of ['scope', 'zoom', 'fire', 'crouch', 'replay', 'postReplay', 'deadReplay', 'skip', 'pause']) {
    const node = $(id),
      combat = ['scope', 'zoom', 'fire', 'crouch'].includes(id);
    let handled = false;
    // Secondary touches may never click; a long press may click much later.
    // Pair the click with its press, not a time threshold. Keep native UI taps.
    node.onpointerdown = (e) => {
      if (node.disabled || e.button !== 0) return;
      handled = (combat && tuning.pressActionsEnabled) || (e.pointerType === 'touch' && !e.isPrimary);
      if (!handled) return;
      if (combat) node.setPointerCapture(e.pointerId);
      command(id, e.timeStamp);
    };
    node.onclick = (e) => {
      if (!handled || !e.detail) command(id, e.timeStamp);
    };
  }
  return {
    clear,
    sample(dt) {
      const held = (k) => +keys.has(k),
        move = shapeStick(x, z);
      const state = {
        x: move.x + held('KeyD') - held('KeyA'),
        z: move.z + held('KeyW') - held('KeyS'),
        dx: dx * tuning.lookRadPerPx + (held('ArrowRight') - held('ArrowLeft')) * dt * tuning.yawRadPerSec,
        dy: -dy * tuning.lookRadPerPx + (held('ArrowUp') - held('ArrowDown')) * dt * tuning.pitchRadPerSec,
        focus: finger !== null || held('ShiftLeft') || held('ShiftRight') || held('Shift'),
      };
      dx = dy = 0;
      return state;
    },
  };
}
