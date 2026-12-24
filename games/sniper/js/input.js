const $ = (id) => document.getElementById(id);
function noZoom(...surfaces) {
  const options = { passive: false, capture: true };
  const prevent = (e) => e.preventDefault();
  const pinch = (e) => {
    if (e.touches.length > 1) prevent(e);
  };
  for (const gesture of ['gesturestart', 'gesturechange', 'gestureend'])
    document.addEventListener(gesture, prevent, options);
  document.addEventListener('touchmove', pinch, options);
  // Never suppress the synthesized click of a button (including SVG targets).
  let last = -Infinity;
  for (const node of surfaces) {
    node.addEventListener('touchstart', pinch, options);
    node.addEventListener(
      'touchend',
      (e) => {
        if (e.touches.length) return;
        if (e.timeStamp - last < 320) prevent(e);
        last = e.timeStamp;
      },
      options
    );
    node.addEventListener('dblclick', prevent);
  }
}
export function controls(command, unlock) {
  const canvas = $('scene'),
    stick = $('stick'),
    focus = $('focus');
  noZoom(canvas, stick);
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
    keys.add(k);
    if (!e.repeat && action) command(action);
  });
  document.addEventListener('keyup', (e) => keys.delete(code(e)));
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (playing()) command(e.deltaY > 0 ? 'less' : 'zoom');
  };
  canvas.onpointerdown = (e) => {
    if (!playing()) return;
    unlock();
    aiming = e.pointerId;
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      if (e.button === 2) command('scope');
      if (e.button === 0) command('fire');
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
      const mult = e.pointerType === 'touch' ? 1.58 : 1;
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
    const radius = r.width * 0.32,
      length = Math.max(radius, Math.hypot(a, b));
    x = a / length;
    z = -b / length;
    stick.firstElementChild.style.transform = `translate(${x * radius}px,${-z * radius}px)`;
  }
  stick.onpointerdown = (e) => {
    joystick = e.pointerId;
    stick.setPointerCapture(joystick);
    steer(e);
  };
  stick.onpointermove = (e) => {
    if (e.pointerId === joystick) steer(e);
  };
  focus.onpointerdown = (e) => {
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
    const node = $(id);
    let handled = -Infinity;
    // Secondary touches during steering may not produce a click. Retain native
    // primary taps and keyboard activation, coalescing any secondary click.
    node.onpointerdown = (e) => {
      if (!node.disabled && e.pointerType === 'touch' && !e.isPrimary) {
        handled = e.timeStamp;
        command(id);
      }
    };
    node.onclick = (e) => {
      if (!e.detail || e.timeStamp - handled > 360) command(id);
    };
  }
  return {
    clear,
    sample(dt) {
      const held = (k) => +keys.has(k);
      const state = {
        x: x + held('KeyD') - held('KeyA'),
        z: z + held('KeyW') - held('KeyS'),
        dx: dx * 0.0021 + (held('ArrowRight') - held('ArrowLeft')) * dt * 1.31,
        dy: -dy * 0.0021 + (held('ArrowUp') - held('ArrowDown')) * dt * 0.87,
        focus: finger !== null || held('ShiftLeft') || held('ShiftRight') || held('Shift'),
      };
      dx = dy = 0;
      return state;
    },
  };
}
