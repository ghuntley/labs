const keys = { KeyQ: 'q', KeyW: 'w', KeyO: 'o', KeyP: 'p',
  ShiftLeft: 'chalk', ShiftRight: 'chalk', KeyC: 'chalk',
  KeyS: 'look', ArrowDown: 'look', KeyV: 'camera', Escape: 'pause' };
const $ = id => document.getElementById(id);
export function bind(play, press, release) {
  const held = new Map();
  let drag;
  const active = name => [...held.values()].includes(name);
  function down(token, name) {
    if (held.has(token) || !play()) return;
    if (name === 'camera' || name === 'pause') { $(name).click(); return; }
    const wasHeld = active(name);
    held.set(token, name);
    $(name).classList.add('down');
    $(name).setAttribute('aria-pressed', 'true');
    if (!wasHeld) press(name);
  }
  function up(token) {
    const name = held.get(token);
    if (drag?.id === token) drag = null;
    if (!name) return;
    held.delete(token);
    if (!active(name)) {
      $(name).classList.remove('down');
      $(name).setAttribute('aria-pressed', 'false');
      release(name);
    }
  }
  for (const el of [...$('controls').children, $('scene')]) {
    el.addEventListener('pointerdown', e => {
      if (!play() || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      if (el.id === 'scene') drag = { id: e.pointerId, y: e.clientY };
      else down(e.pointerId, el.id);
    });
    if (el.id !== 'scene') el.addEventListener('click', e => {
      if (!e.detail && !e.pointerType) { down(el.id, el.id); up(el.id); }
    });
  }
  $('scene').addEventListener('pointermove', e => {
    if (drag?.id === e.pointerId && e.clientY > drag.y + 18) down(e.pointerId, 'look');
  });
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.altKey || e.ctrlKey || e.metaKey) return;
    const name = keys[e.code], screen = document.body.dataset.screen;
    if (e.code === 'KeyM' || (e.code === 'KeyR' && screen !== 'title')) {
      e.preventDefault();
      if (!e.repeat) $(e.code === 'KeyM' ? 'sound' : 'restart').click();
      return;
    }
    if (!play()) {
      if (e.repeat || e.target.tagName === 'BUTTON') return;
      if (screen === 'paused' && ['Escape', 'Enter'].includes(e.code)) $('resume').click();
      if (screen === 'title' && e.code === 'Enter') $('play').click();
      if (screen === 'result' && e.code === 'Enter') $('again').click();
      return;
    }
    if (!name) return;
    e.preventDefault();
    if (!e.repeat) down(e.code, name);
  });
  document.addEventListener('keyup', e => up(e.code));
  // If a capture is interrupted during a screen change, clear only that
  // pointer. Other fingers (even on the same pad) still own their controls.
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, e => up(e.pointerId));
  }
  // UI clicks (including SVG targets in the menu) are never touch-cancelled.
  const prevent = e => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) $('game').addEventListener(type, prevent, { passive: false });
  $('game').addEventListener('touchmove', e => { if (e.touches.length > 1) prevent(e); }, { passive: false });
  for (const surface of [$('scene'), $('controls')]) {
    let last = -Infinity;
    surface.addEventListener('touchstart', e => { if (e.touches.length > 1) prevent(e); }, { passive: false });
    surface.addEventListener('touchend', e => {
      if (e.timeStamp - last < 350) prevent(e);
      last = e.timeStamp;
    }, { passive: false });
  }
  return () => {
    for (const token of held.keys()) up(token);
    drag = null;
  };
}
