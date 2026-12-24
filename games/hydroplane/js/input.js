const keys = { KeyW: 'gas', ArrowUp: 'gas', ShiftLeft: 'boost', ShiftRight: 'boost', Space: 'boost',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyQ: 'up', KeyE: 'down', KeyS: 'down', ArrowDown: 'down' };

export function controls(press, resumeAudio) {
  const drive = document.getElementById('drive');
  const buttons = [...drive.querySelectorAll('button')], held = new Map();
  const state = {};
  function sync() {
    const down = new Set(held.values());
    for (const b of buttons) b.setAttribute('aria-pressed', String(down.has(b.id)));
    state.steer = Number(down.has('right')) - Number(down.has('left'));
    state.trim = Number(down.has('up')) - Number(down.has('down'));
    state.gas = down.has('gas'); state.boost = down.has('boost');
  }
  function release(id) { if (held.delete(id)) sync(); }
  function clear() { held.clear(); sync(); }
  clear();
  for (const b of buttons) {
    b.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      try { b.setPointerCapture(e.pointerId); } catch { /* implicit touch capture; release on window */ }
      held.set(e.pointerId, b.id); sync(); resumeAudio();
    });
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(type, e => release(e.pointerId));
  addEventListener('keyup', e => release(e.code));
  addEventListener('blur', clear);
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const screen = document.body.dataset.screen;
    const playing = screen === 'hud';
    if (playing && keys[e.code]) {
      e.preventDefault();
      if (!e.repeat) { held.set(e.code, keys[e.code]); sync(); resumeAudio(); }
      return;
    }
    if (e.repeat) return;
    let id;
    if (playing || screen === 'result') {
      if (e.code === 'KeyR') id = 'retry';
      if (e.code === 'KeyN') id = 'swap';
    }
    if (e.code === 'Escape') id = playing ? 'pause' : screen === 'paused' ? 'resume' : 'home';
    if (screen === 'title' && ['ArrowRight','KeyN','ArrowLeft'].includes(e.code)) id = e.code === 'ArrowLeft' ? 'prev' : 'next';
    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement))
      id = { title: 'play', paused: 'resume', result: 'advance' }[screen];
    if (id) { e.preventDefault(); press(id); }
  });
  // Only pointer-driven surfaces own double taps. In particular a touch
  // beginning on a menu icon or its text must reach Safari's click synthesis.
  const prevent = e => e.preventDefault();
  const canvas = document.getElementById('scene'), game = document.getElementById('game');
  // Releasing Gas after the HUD disappears can synthesize a click on the
  // new button underneath. Ignore that click, not the touch or a fresh tap.
  let fromDrive = false;
  game.addEventListener('pointerdown', e => { fromDrive = drive.contains(e.target); });
  for (const id of ['result', 'paused']) document.getElementById(id).addEventListener('click', e => {
    if (fromDrive && e.detail) e.stopPropagation(); // keyboard/assistive clicks have detail 0
  }, true);
  const pinch = e => { if (e.touches.length > 1) e.preventDefault(); };
  game.addEventListener('touchmove', pinch, { passive: false });
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu'])
    canvas.addEventListener(type, prevent, { passive: false });
  canvas.addEventListener('touchstart', pinch, { passive: false });
  let last = -Infinity;
  canvas.addEventListener('touchend', e => {
    if (e.touches.length) return;
    if (e.timeStamp - last < 340) e.preventDefault();
    last = e.timeStamp;
  }, { passive: false });
  return { state, clear };
}
