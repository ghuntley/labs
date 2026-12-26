import { T, clamp } from './tuning.js';

const keys = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'ping', KeyF: 'fire', KeyJ: 'fire', ShiftLeft: 'boost', ShiftRight: 'boost',
  KeyM: 'mute', KeyP: 'pause', Escape: 'pause', KeyR: 'restart', Enter: 'enter',
};
const $ = id => document.getElementById(id);
export function controls(command) {
  const held = new Map(), captures = new Map(), pad = $('stick');
  const stick = { x: 0, y: 0 };
  let thumb;
  function steer() {
    if (thumb != null) return;
    let x = 0, y = 0;
    // Newest direction wins; releasing it restores the previous one.
    for (const d of held.values()) {
      if (d === 'right' || d === 'left') x = d === 'left' ? -1 : 1;
      else y = d === 'up' ? -1 : 1;
    }
    const scale = Math.max(1, Math.hypot(x, y));
    stick.x = x / scale;
    stick.y = y / scale;
  }
  addEventListener('keydown', e => {
    const action = keys[e.code];
    if (!action || e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
    if ((e.code === 'Enter' || e.code === 'Space' && document.body.dataset.screen !== 'play') &&
        e.composedPath().some(n => n.matches?.('button:focus-visible'))) return;
    e.preventDefault();
    if (e.repeat) return;
    if (['left', 'right', 'up', 'down'].includes(action)) {
      held.set(e.code, action);
      steer();
    } else command(action);
  });
  addEventListener('keyup', e => { if (held.delete(e.code)) steer(); });

  function drag(e) {
    if (thumb !== e.pointerId) return;
    const r = pad.getBoundingClientRect(), radius = r.width * .34;
    const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    const d = Math.hypot(x, y), reach = Math.min(1, radius / (d || 1));
    const speed = clamp((d / radius - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickPower;
    stick.x = x / (d || 1) * speed;
    stick.y = y / (d || 1) * speed;
    $('knob').style.transform = `translate(${x * reach}px, ${y * reach}px)`;
  }
  function release({ pointerId }) {
    const el = captures.get(pointerId);
    if (!el) return;
    captures.delete(pointerId);
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId);
    el.setAttribute('aria-pressed', 'false');
    if (pointerId === thumb) {
      thumb = null;
      $('knob').style.transform = '';
      steer();
    }
  }
  pad.addEventListener('pointermove', drag);
  for (const el of [pad, $('ping'), $('fire'), $('boost')]) {
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0 || (el === pad && thumb != null)) return;
      el.setPointerCapture(e.pointerId);
      captures.set(e.pointerId, el);
      el.setAttribute('aria-pressed', 'true');
      if (el === pad) { thumb = e.pointerId; drag(e); }
      else command(el.id);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, release);
    if (el !== pad) el.addEventListener('click', e => { if (!e.detail) command(el.id); });
  }
  $('scope').addEventListener('pointerdown', e => { if (e.button === 0) command('fire', e); });
  function clear() {
    held.clear();
    for (const pointerId of captures.keys()) release({ pointerId });
    steer();
  }
  return { stick, clear };
}
