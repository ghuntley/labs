const $ = id => document.getElementById(id);
const physical = e =>
  e.code && e.code !== 'Unidentified'
    ? e.code
    : e.key === ' '
      ? 'Space'
      : /^[a-z]$/i.test(e.key)
        ? 'Key' + e.key.toUpperCase()
        : e.key;

export function controls(command, unlock) {
  const keys = { steer: 0, pump: 0, hold: false, release: false };
  const stick = $('stick'),
    knob = $('knob'),
    ollie = $('ollie');
  const held = new Set();
  const playing = () => document.body.dataset.screen === 'play' && !$('drive').hidden;
  let drag = null,
    dx = 0,
    dy = 0;
  function update() {
    const pressed = (key, arrow) => Number(held.has(key) || held.has(arrow));
    keys.steer = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft') || dx;
    keys.pump = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') || dy;
    keys.hold = held.has('Space') || [...held].some(v => typeof v === 'number');
    ollie.setAttribute('aria-pressed', String(keys.hold));
  }
  function center() {
    drag = null;
    dx = dy = 0;
    knob.style.transform = '';
    update();
  }
  function clear() {
    held.clear();
    keys.release = false;
    center();
  }
  function move(e) {
    if (drag?.id !== e.pointerId) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    const scale = drag.radius / Math.max(drag.radius, Math.hypot(x, y));
    knob.style.transform = `translate(${x * scale}px,${y * scale}px)`;
    const axis = (d, dead) => Math.sign(d) * Math.max(0, ((Math.abs(d) * scale) / drag.radius - dead) / (1 - dead));
    // Small thumb corrections should register without also changing speed.
    dx = axis(x, 0.075);
    dy = -axis(y, 0.12);
    update();
  }
  function release(id, intentional) {
    if (id === drag?.id) return center();
    if (!held.delete(id)) return;
    const was = keys.hold;
    update();
    if (was && !keys.hold) keys.release = intentional && playing();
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
        update();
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
    el.addEventListener('lostpointercapture', e => release(e.pointerId, false));
  }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerup', e => release(e.pointerId, true), true);
  window.addEventListener('pointercancel', e => release(e.pointerId, false), true);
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
      update();
    }
  });
  window.addEventListener('keyup', e => release(physical(e), true));
  window.addEventListener('blur', clear);
  window.addEventListener('resize', center);
  for (const b of $('game').querySelectorAll('button:not(#ollie)')) b.onclick = () => command(b.id);
  return { keys, clear };
}
