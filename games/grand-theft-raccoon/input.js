import { T, clamp, wrap } from './tuning.js';
const $ = (id) => document.getElementById(id);
export const defaults = {
  forward: 'KeyW',
  left: 'KeyA',
  back: 'KeyS',
  right: 'KeyD',
  jump: 'Space',
  boost: 'ShiftLeft',
  grab: 'KeyE',
  ride: 'KeyF',
  honk: 'KeyH',
  pause: 'Escape',
  sound: 'KeyM',
};
const aliases = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'boost' };
export const keyLabel = (code) => code.replace(/^Key|^Digit/g, '').replace(/^Shift(Left|Right)$/, 'Shift');
const keyCode = (e) => e.code || (/^[a-z]$/i.test(e.key) ? 'Key' + e.key.toUpperCase() : e.key === ' ' ? 'Space' : e.key);
export function stickVector(x, z) {
  const r = Math.hypot(x, z),
    mag = clamp((r - T.stickDeadRatio) / (1 - T.stickDeadRatio), 0, 1) ** T.stickPower;
  return { x: r ? (x / r) * mag : 0, z: r ? (z / r) * mag : 0, boost: r >= T.autoSprintRatio };
}
export function controls(settings, actions) {
  let stick = stickVector(0, 0),
    orbit = 0,
    pitch = 0,
    dragDelay = 0,
    binding,
    order = 0;
  const keys = new Map(),
    pointers = new Map(),
    knob = $('stick').firstElementChild;
  function down(code) {
    return Object.keys(settings.keys).find((k) => settings.keys[k] === code) || aliases[code];
  }
  function updateBinds() {
    for (const [name, code] of Object.entries(settings.keys))
      $('key-' + name).textContent = binding === name ? 'Press key…' : keyLabel(code);
  }
  for (const name of Object.keys(defaults)) {
    const row = document.createElement('div'),
      button = document.createElement('button');
    row.className = 'row';
    row.textContent = name[0].toUpperCase() + name.slice(1);
    button.id = 'key-' + name;
    row.append(button);
    $('binds').append(row);
    button.onclick = () => {
      binding = name;
      updateBinds();
    };
  }
  updateBinds();
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const code = keyCode(e);
    if (binding) {
      e.preventDefault();
      const old = down(code);
      if (old) settings.keys[old] = settings.keys[binding];
      settings.keys[binding] = code;
      binding = null;
      updateBinds();
      actions.save();
      return;
    }
    const k = down(code);
    if ($('panel').open) {
      if (k === 'pause' && e.code !== 'Escape') actions.pause();
      return;
    }
    if (e.composedPath().some((n) => n.matches?.('button:focus-visible')) && ['Enter', 'Space'].includes(code)) return;
    if (k === 'sound') {
      actions.sound();
      return;
    }
    if (!actions.playing()) {
      if (['Space', 'Enter'].includes(code)) {
        e.preventDefault();
        actions.start();
      }
      if (k === 'pause') actions.pause();
      return;
    }
    if (!k) return;
    e.preventDefault();
    keys.set(code, { k, order: ++order });
    if (k === 'pause') actions.pause();
    if (['jump', 'ride', 'grab', 'honk'].includes(k)) actions.press(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyCode(e)));
  function move(e) {
    const entry = pointers.get(e.pointerId);
    if (!entry) return;
    if (entry.k === 'stick') {
      const x = (e.clientX - entry.x) / T.stickRadiusPx,
        z = (entry.y - e.clientY) / T.stickRadiusPx;
      stick = stickVector(x, z);
      const px = T.stickRadiusPx / Math.max(1, Math.hypot(x, z));
      knob.style.transform = `translate(${x * px}px,${-z * px}px)`;
    }
    if (entry.k === 'scene') {
      orbit = wrap(orbit - (e.clientX - entry.x) * T.orbitRadPerPx);
      pitch = clamp(pitch + (e.clientY - entry.y) * T.orbitRadPerPx, -0.27, 0.69);
      entry.x = e.clientX;
      entry.y = e.clientY;
      dragDelay = T.orbitHoldSec;
    }
  }
  function release(id) {
    const entry = pointers.get(id);
    if (!entry) return;
    pointers.delete(id);
    const el = $(entry.k);
    el.setAttribute('aria-pressed', 'false');
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    if (entry.k === 'stick') {
      stick = stickVector(0, 0);
      knob.style.transform = '';
    }
  }
  for (const k of ['stick', 'scene', 'jump', 'ride', 'grab', 'honk']) {
    const el = $(k);
    el.addEventListener('pointerdown', (e) => {
      if (!actions.playing() || e.button !== 0 || [...pointers.values()].some((p) => p.k === k)) return;
      const r = el.getBoundingClientRect();
      el.setPointerCapture(e.pointerId);
      el.setAttribute('aria-pressed', 'true');
      pointers.set(e.pointerId, {
        k,
        x: k === 'stick' ? r.x + r.width / 2 : e.clientX,
        y: k === 'stick' ? r.y + r.height / 2 : e.clientY,
      });
      if (k !== 'scene' && k !== 'stick') actions.press(k);
      else move(e);
    });
    el.addEventListener('pointermove', move);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
      el.addEventListener(name, (e) => release(e.pointerId));
    if (el.tagName === 'BUTTON')
      el.addEventListener('click', (e) => {
        if (!e.detail && actions.playing()) actions.press(k);
      });
  }
  function held(k) {
    let n = 0;
    for (const key of keys.values()) if (key.k === k) n = Math.max(n, key.order);
    return n;
  }
  function axis(a, b) {
    return Math.sign(held(a) - held(b));
  }
  return {
    clear() {
      keys.clear();
      for (const id of pointers.keys()) release(id);
      binding = null;
      updateBinds();
    },
    reset() {
      orbit = pitch = dragDelay = 0;
    },
    get pitch() {
      return pitch;
    },
    read(p, dt) {
      dragDelay -= dt;
      if (p.ride && dragDelay < 0 && p.speed > 0.5)
        orbit = wrap(orbit + wrap(p.yaw - orbit) * (1 - Math.exp(-T.autoTurnPerSec * dt)));
      let x = stick.x || axis('right', 'left'),
        z = stick.z || axis('forward', 'back');
      const scale = p.ride ? 1 : Math.max(1, Math.hypot(x, z));
      return {
        x: x / scale,
        z: z / scale,
        orbit,
        boost: !!held('boost') || stick.boost || settings.sprint,
        held: !!held('jump') || $('jump').getAttribute('aria-pressed') === 'true',
      };
    },
  };
}
