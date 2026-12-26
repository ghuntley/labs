import { tuning } from './tuning.js';

const $ = id => document.getElementById(id);
const physical = e =>
  e.code && e.code !== 'Unidentified'
    ? e.code
    : e.key === ' '
      ? 'Space'
      : /^[a-z]$/i.test(e.key)
        ? 'Key' + e.key.toUpperCase()
        : e.key;

// The HUD sees physical input immediately. Physics sees each change only in
// its own time interval, not retroactively over a whole slow draw.
export function inputTimeline() {
  const neutral = { steer: 0, pump: 0, hold: false };
  const keys = { ...neutral }, pending = [];
  let current = { ...neutral, release: false };
  function set(atSec, steer, pump, hold, intentional = true) {
    if (keys.steer === steer && keys.pump === pump && keys.hold === hold) return;
    const release = intentional && keys.hold && !hold;
    Object.assign(keys, { steer, pump, hold });
    pending.push({ atSec, ...keys, release });
  }
  function sample(untilSec) {
    const { enabled, stepSec, boundaryEpsilonSec } = tuning.timedInput;
    // A change right on the boundary belongs to the next interval, even
    // when subtraction in the render accumulator rounds a little high.
    let releaseSec;
    while (pending.length && (!enabled || pending[0].atSec < untilSec - boundaryEpsilonSec)) {
      current = pending.shift();
      if (current.release) releaseSec = current.atSec;
    }
    current.release = releaseSec !== undefined;
    current.releaseOffsetSec = enabled && current.release ? Math.max(0, releaseSec - untilSec + stepSec) : 0;
    return current;
  }
  function clear() {
    pending.length = 0;
    Object.assign(keys, neutral);
    current = { ...neutral, release: false };
  }
  return { keys, set, sample, clear };
}

const horizontal = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
const vertical = { KeyS: -1, ArrowDown: -1, KeyW: 1, ArrowUp: 1 };

// Set iteration follows press order. Releasing the newest alias uncovers
// the previous one; key repeats and Ollie pointers don't change priority.
export function directions(held, dx = 0, dy = 0) {
  function axis(mapping, stick) {
    let latest = 0, opposite = false;
    for (const code of held) {
      const sign = mapping[code];
      if (!sign) continue;
      if (latest === -sign) opposite = true;
      latest = sign;
    }
    return !tuning.newestDirection.enabled && opposite ? stick : latest || stick;
  }
  return { steer: axis(horizontal, dx), pump: axis(vertical, dy) };
}

// Inputs in stick radii, positive up. Shape the length, not each axis:
// a small diagonal nudge has the same strength as a straight one.
export function stickInput(x, y) {
  const { enabled, deadZoneRatio, curveExponent, steerSlopRatio, pumpSlopRatio } = tuning.stick;
  const length = Math.hypot(x, y);
  const trim = (v, slop) => Math.sign(v) * Math.max(0, (Math.abs(v) - slop) / (1 - slop));
  if (!enabled) {
    const radius = Math.max(1, length);
    return { steer: trim(x / radius, steerSlopRatio), pump: trim(y / radius, pumpSlopRatio) };
  }
  if (length <= deadZoneRatio) return { steer: 0, pump: 0 };
  const strength = trim(Math.min(1, length), deadZoneRatio) ** curveExponent;
  // Allow a little angular error on pure carves without also pumping.
  const steer = trim(x / length, steerSlopRatio), pump = trim(y / length, pumpSlopRatio);
  const scale = strength / Math.hypot(steer, pump);
  return { steer: steer * scale, pump: pump * scale };
}

export function controls(command, unlock, disarm) {
  const timeline = inputTimeline();
  const stick = $('stick'),
    knob = $('knob'),
    ollie = $('ollie');
  const held = new Set();
  const playing = () => document.body.dataset.screen === 'play' && !$('drive').hidden;
  let drag = null,
    dx = 0,
    dy = 0;
  function update(event, intentional = false) {
    const { steer, pump } = directions(held, dx, dy);
    const hold = held.has('Space') || [...held].some(v => typeof v === 'number');
    // Prefer the device event time over handler arrival after a busy draw.
    // Older Safari can supply an epoch timestamp instead of a page timestamp.
    const nowMs = performance.now();
    const atSec = Math.min(event?.timeStamp ?? nowMs, nowMs) / 1000;
    timeline.set(atSec, steer, pump, hold, intentional);
    ollie.setAttribute('aria-pressed', String(hold));
  }
  function center(event) {
    drag = null;
    dx = dy = 0;
    knob.style.transform = '';
    update(event);
  }
  function clear() {
    held.clear();
    center();
    timeline.clear();
    disarm();
  }
  function move(e) {
    if (drag?.id !== e.pointerId) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    const scale = drag.radius / Math.max(drag.radius, Math.hypot(x, y));
    knob.style.transform = `translate(${x * scale}px,${y * scale}px)`;
    const { steer, pump } = stickInput(x / drag.radius, -y / drag.radius);
    dx = steer;
    dy = pump;
    update(e);
  }
  function release(e, id, intentional) {
    if (id === drag?.id) return center(e);
    if (!held.delete(id)) return;
    const wasHolding = timeline.keys.hold;
    update(e, intentional && playing());
    if (!intentional && wasHolding && !timeline.keys.hold) disarm();
  }
  const cancel = e => e.preventDefault(),
    raw = { passive: false };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) $('game').addEventListener(type, cancel, raw);
  // Never swallow a native menu tap (including a nested SVG use on Safari).
  for (const el of [$('scene'), stick, ollie]) {
    let last = -Infinity;
    el.addEventListener('contextmenu', cancel);
    el.addEventListener('dblclick', cancel, raw);
    for (const type of ['touchstart', 'touchmove'])
      el.addEventListener(
        type,
        e => {
          if (e.touches.length > 1) e.preventDefault();
        },
        raw,
      );
    el.addEventListener(
      'touchend',
      e => {
        if (e.timeStamp - last < 330) e.preventDefault();
        last = e.timeStamp;
      },
      raw,
    );
    if (el === $('scene')) continue;
    el.addEventListener('pointerdown', e => {
      if (!playing() || (el === stick && drag)) return;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* window also handles release */
      }
      if (el === ollie) {
        held.add(e.pointerId);
        update(e);
        return;
      }
      const rect = stick.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        radius: Math.max(1, (rect.width - knob.offsetWidth) / 2),
      };
      move(e);
    });
    el.addEventListener('lostpointercapture', e => release(e, e.pointerId, false));
  }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', e => release(e, e.pointerId, true), true);
  window.addEventListener('pointercancel', e => release(e, e.pointerId, false), true);
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.altKey || e.ctrlKey || document.querySelector('dialog[open]')) return;
    const code = physical(e),
      screen = document.body.dataset.screen;
    if (!e.repeat) unlock();
    if (code === 'Escape' && !e.repeat) return command(screen === 'paused' ? 'resume' : 'pause');
    if (code === 'KeyR' && !e.repeat) return command('restart');
    if (screen === 'title' && /^Digit[1-4]$/.test(code)) return command($('styles').children[+code.at(-1) - 1].id);
    if ((code === 'Enter' || code === 'Space') && !playing() && !e.repeat && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      if (screen === 'paused') return command('resume');
      if (screen === 'title' || screen === 'result' || screen === 'play') command('play');
    }
    if (!playing() || !/^(Space|Arrow(Up|Down|Left|Right)|Key[WASD])$/.test(code)) return;
    e.preventDefault();
    if (!e.repeat) {
      held.add(code);
      update(e);
    }
  });
  window.addEventListener('keyup', e => release(e, physical(e), true));
  window.addEventListener('blur', clear);
  window.addEventListener('resize', center);
  for (const b of $('game').querySelectorAll('button:not(#ollie)')) b.onclick = () => command(b.id);
  return { keys: timeline.keys, sample: timeline.sample, clear };
}
