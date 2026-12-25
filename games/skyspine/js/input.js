const keymap = {
  KeyW: 'tuck', ArrowUp: 'tuck', Space: 'tuck', KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyJ: 'trick',
};
function physicalKey({ code, key }) {
  if (code && code !== 'Unidentified') return code;
  if (/^[a-z]$/i.test(key)) return 'Key' + key.toUpperCase();
  return key === ' ' ? 'Space' : key;
}
export function controls(press, unlock, cancelPreload) {
  const $ = id => document.getElementById(id);
  const held = new Map(), keys = {};
  const playing = () => document.body.dataset.screen === 'play';
  const cancel = event => event.preventDefault();
  const raw = { passive: false };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) $('game').addEventListener(type, cancel, raw);
  function set(id, name) {
    // Preserve a whole tap (and its direction) even between render frames.
    if (name === 'trick' && !keys.trick) {
      const { left, right, tuck, brake } = keys;
      keys.trickTap = { left, right, tuck, brake };
    }
    held.set(id, name);
    keys[name] = true;
    $(name).setAttribute('aria-pressed', 'true');
  }
  function release(id, intentional) {
    const name = held.get(id);
    held.delete(id);
    if (name && ![...held.values()].includes(name)) {
      keys[name] = false;
      if (name === 'tuck') {
        keys.jump = intentional && playing();
        if (!intentional) cancelPreload();
      }
      if (!intentional && name === 'trick') keys.trickTap = false;
      $(name).setAttribute('aria-pressed', 'false');
    }
  }
  function clear() {
    for (const name of held.values()) {
      keys[name] = false;
      $(name).setAttribute('aria-pressed', 'false');
    }
    held.clear();
    keys.jump = keys.trickTap = false;
    cancelPreload();
  }
  // Only pointer-driven surfaces cancel touch defaults. UI controls keep
  // native Safari clicks, including on nested SVG paths and text nodes.
  for (const surface of [$('scene'), ...$('drive').querySelectorAll('button')]) {
    let last = -Infinity;
    surface.addEventListener('contextmenu', cancel);
    surface.addEventListener('dblclick', cancel, raw);
    for (const type of ['touchstart', 'touchmove']) surface.addEventListener(type, e => {
      if (e.touches.length > 1) e.preventDefault();
    }, raw);
    surface.addEventListener('touchend', e => {
      if (e.timeStamp - last < 320) e.preventDefault();
      last = e.timeStamp;
    }, raw);
    if (surface === $('scene')) continue;
    surface.addEventListener('pointerdown', e => {
      if (!playing()) return;
      unlock();
      try { surface.setPointerCapture(e.pointerId); } catch { return; }
      set(e.pointerId, surface.id);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(event, e => release(e.pointerId, event === 'pointerup'));
    }
  }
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
  window.addEventListener('blur', clear);
  return { keys, clear };
}
