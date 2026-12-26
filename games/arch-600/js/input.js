const keys = { KeyQ: 'q', KeyW: 'w', KeyO: 'o', KeyP: 'p',
  ShiftLeft: 'chalk', ShiftRight: 'chalk', KeyC: 'chalk',
  KeyS: 'look', ArrowDown: 'look', KeyV: 'camera', Escape: 'pause' };
const $ = id => document.getElementById(id);
export function bind(play, press, release) {
  const controls = $('controls'), scene = $('scene');
  const held = new Map(), drags = new Map();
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
    drags.delete(token);
    if (!name) return;
    held.delete(token);
    if (!active(name)) {
      $(name).classList.remove('down');
      $(name).setAttribute('aria-pressed', 'false');
      release(name);
    }
  }
  function drag(token, y) {
    if (drags.has(token) && y > drags.get(token) + 18) down(token, 'look');
  }
  // WebKit may deliver the whole changed list once per starting target. Only
  // handle our surface's fingers, never the other thumb's UI click or drag.
  function touch(e) {
    if (!play()) return;
    if (e.cancelable) e.preventDefault();
    for (const t of e.changedTouches) {
      const target = t.target || e.target;
      if (!e.currentTarget.contains(target)) continue;
      const token = `touch:${t.identifier}`;
      if (e.type === 'touchend' || e.type === 'touchcancel') {
        up(token);
      } else if (e.currentTarget === scene) {
        if (e.type === 'touchstart') drags.set(token, t.clientY);
        else drag(token, t.clientY);
      } else {
        // A reset (pause, blur, slip) disowns even fingers still on glass.
        if (e.type === 'touchmove' && !held.has(token)) continue;
        let pad = document.elementFromPoint(t.clientX, t.clientY)?.closest('button');
        if (e.type === 'touchstart' && !controls.contains(pad)) pad = target.closest?.('button');
        // Keep the old pad through the gap, switch as soon as we enter another.
        if (!pad || !controls.contains(pad) || held.get(token) === pad.id) continue;
        up(token);
        down(token, pad.id);
      }
    }
  }
  for (const surface of [controls, scene]) {
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      surface.addEventListener(type, touch, { passive: false });
    }
    surface.addEventListener('contextmenu', e => { if (play()) e.preventDefault(); });
  }
  // Touch has a single source of truth above, including on browsers that
  // emit pointer events as well. Capture is only useful for mouse and pen.
  for (const el of [...controls.children, scene]) {
    el.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch' || !play() || e.button !== 0) return;
      try { el.setPointerCapture(e.pointerId); } catch { /* Window still handles up/cancel. */ }
      if (el === scene) drags.set(e.pointerId, e.clientY);
      else down(e.pointerId, el.id);
    });
    if (el !== scene) el.addEventListener('click', e => {
      if (!e.detail && !e.pointerType) { down(el.id, el.id); up(el.id); }
    });
  }
  window.addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') drag(e.pointerId, e.clientY);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, e => { if (e.pointerType !== 'touch') up(e.pointerId); });
  }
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
  // UI clicks (including SVG targets in the menu) are never touch-cancelled.
  const prevent = e => e.preventDefault();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) $('game').addEventListener(type, prevent, { passive: false });
  $('game').addEventListener('touchmove', e => { if (e.touches.length > 1) prevent(e); }, { passive: false });
  return () => {
    for (const token of held.keys()) up(token);
    drags.clear();
  };
}
