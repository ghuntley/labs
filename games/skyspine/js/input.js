const keymap = {
  KeyW: 'tuck', ArrowUp: 'tuck', Space: 'tuck',
  KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1,
  KeyS: 'flip', ArrowDown: 'flip', KeyF: 'flip',
  KeyE: 'trick', KeyJ: 'trick', ShiftLeft: 'trick', ShiftRight: 'trick',
};
function physicalKey({ code, key, location }) {
  if (code && code !== 'Unidentified') return code;
  if (key === 'Shift') return location === 2 ? 'ShiftRight' : 'ShiftLeft';
  if (/^[a-z]$/i.test(key)) return 'Key' + key.toUpperCase();
  return key === ' ' ? 'Space' : key;
}
// Other games share this adapter. Keep their original opposite-key policy.
export function controls(press, unlock, disarm, options = {}) {
  const $ = id => document.getElementById(id);
  const stick = $('stick'), knob = $('knob');
  const held = new Map(), keys = { steer: 0, stickY: 0 };
  let drag = null, stickX = 0;
  const playing = () => document.body.dataset.screen === 'play';
  const cancel = event => event.preventDefault();
  const raw = { passive: false };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) $('game').addEventListener(type, cancel, raw);
  function steer() {
    // Map order is physical press order. Removing the newest key restores
    // the previous alias, or the still-captured stick if no keys remain.
    let direction;
    for (const control of held.values()) {
      if (typeof control !== 'number') continue;
      if (!options.newestDirectionEnabled && direction && direction !== control) {
        direction = 0;
        break;
      }
      direction = control;
    }
    keys.steer = direction ?? stickX;
  }
  function move(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const x = e.clientX - drag.x, y = e.clientY - drag.y;
    const distance = Math.hypot(x, y), scale = drag.radius / Math.max(drag.radius, distance);
    knob.style.transform = `translate3d(${x * scale}px,${y * scale}px,0)`;
    // Radial dead zone, then continuous travel to the rim. Up is negative Y.
    const magnitude = (Math.min(1, distance / drag.radius) - 0.12) / 0.88;
    stickX = magnitude > 0 ? x / distance * magnitude : 0;
    keys.stickY = magnitude > 0 ? y / distance * magnitude : 0;
    steer();
  }
  function center() {
    drag = null;
    stickX = keys.stickY = 0;
    steer();
    stick.classList.remove('active');
    knob.style.transform = '';
  }
  function set(id, name) {
    held.set(id, name);
    if (typeof name === 'number') return steer();
    // Preserve a whole tap (and its direction) even between render frames.
    if ((name === 'flip' || name === 'trick') && !keys[name]) {
      const { steer, stickY, tuck } = keys;
      keys[name + 'Tap'] = { steer, stickY, tuck };
    }
    keys[name] = true;
    $(name).setAttribute('aria-pressed', 'true');
  }
  function release(id, intentional) {
    if (drag?.id === id) return center();
    const name = held.get(id);
    held.delete(id);
    if (typeof name === 'number') return steer();
    if (name && ![...held.values()].includes(name)) {
      keys[name] = false;
      if (name === 'tuck') keys.jump = intentional && playing();
      if (!intentional) {
        if (name === 'flip' || name === 'trick') keys[name + 'Tap'] = false;
        disarm(name);
      }
      $(name).setAttribute('aria-pressed', 'false');
    }
  }
  function clear() {
    held.clear();
    center();
    for (const name of ['tuck', 'flip', 'trick']) {
      keys[name] = false;
      $(name).setAttribute('aria-pressed', 'false');
    }
    keys.jump = keys.flipTap = keys.trickTap = false;
    disarm();
  }
  // A four-finger chord can move all pads together. Suppress native motion
  // without cancelling the start or release of any of those controls.
  const pinch = e => { if (e.touches.length > 1) e.preventDefault(); };
  for (const surface of [$('scene'), stick, ...$('drive').querySelectorAll('button')]) {
    surface.addEventListener('touchmove', pinch, raw);
    if (surface === $('scene')) {
      let last = -Infinity;
      surface.addEventListener('dblclick', cancel, raw);
      surface.addEventListener('touchstart', pinch, raw);
      surface.addEventListener('touchend', e => {
        if (e.timeStamp - last < 320) e.preventDefault();
        last = e.timeStamp;
      }, raw);
      continue;
    }
    surface.addEventListener('pointerdown', e => {
      if (!playing() || (surface === stick && drag)) return;
      unlock();
      try { surface.setPointerCapture(e.pointerId); } catch { /* Window listeners still track this pointer. */ }
      if (surface !== stick) return set(e.pointerId, surface.id);
      const rect = stick.getBoundingClientRect();
      drag = { id: e.pointerId, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
        radius: Math.max(1, (rect.width - knob.offsetWidth) / 2) };
      stick.classList.add('active');
      move(e);
    });
    surface.addEventListener('lostpointercapture', e => release(e.pointerId, false));
  }
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', e => release(e.pointerId, true), true);
  window.addEventListener('pointercancel', e => release(e.pointerId, false), true);
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const screen = document.body.dataset.screen, code = physicalKey(e);
    if (code === 'Escape' && !e.repeat) return press(playing() ? 'pause' : 'resume');
    if (code === 'KeyR' && screen !== 'title' && !e.repeat) return press('restart');
    if (!playing()) return;
    if (code === 'KeyC' && !e.repeat) return press('camera');
    if (!keymap[code]) return;
    e.preventDefault();
    if (!e.repeat) { unlock(); set(code, keymap[code]); }
  });
  window.addEventListener('keyup', e => release(physicalKey(e), true));
  window.addEventListener('resize', center);
  window.addEventListener('blur', clear);
  return { keys, clear };
}
