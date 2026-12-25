const keymap = {
  KeyW: 'tuck', ArrowUp: 'tuck', KeyS: 'brake', ArrowDown: 'brake',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hop',
};
export function controls(press, unlock) {
  const $ = id => document.getElementById(id);
  const held = new Map(), keys = {};
  const playing = () => document.body.dataset.screen === 'play';
  const cancel = event => event.preventDefault();
  const raw = { passive: false };
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) $('game').addEventListener(type, cancel, raw);
  function set(id, name) {
    if (!name) return;
    held.set(id, name);
    keys[name] = true;
    $(name).setAttribute('aria-pressed', 'true');
  }
  function release(id) {
    const name = held.get(id);
    held.delete(id);
    if (name && ![...held.values()].includes(name)) {
      if (name !== 'hop') keys[name] = false;
      $(name).setAttribute('aria-pressed', 'false');
    }
  }
  function clear() {
    for (const id of held.keys()) release(id);
    keys.hop = false;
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
      surface.setPointerCapture(e.pointerId);
      set(e.pointerId, surface.id);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(event, e => release(e.pointerId));
    }
  }
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const screen = document.body.dataset.screen;
    if (e.code === 'Escape' && !e.repeat) return press(playing() ? 'pause' : 'resume');
    if (e.code === 'KeyR' && screen !== 'title' && !e.repeat) return press('restart');
    if (!playing()) return;
    if (e.code === 'KeyC' && !e.repeat) return press('camera');
    if (!keymap[e.code]) return;
    e.preventDefault();
    if (!e.repeat) { unlock(); set(e.code, keymap[e.code]); }
  });
  window.addEventListener('keyup', e => release(e.code));
  window.addEventListener('blur', clear);
  return { keys, clear };
}
