import { driver } from './driver.js';
import { tuning } from './tuning.js';

const keys = { KeyW: 'gas', ArrowUp: 'gas', ShiftLeft: 'boost', ShiftRight: 'boost', Space: 'boost',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyQ: 'up', KeyE: 'down', KeyS: 'down', ArrowDown: 'down' };

export function controls(press, resumeAudio) {
  const drive = document.getElementById('drive');
  const buttons = [...drive.querySelectorAll('button')], input = driver();
  // Old WebKit can stamp events with epoch time rather than the RAF clock.
  const seconds = e => Math.min(e.timeStamp, performance.now()) / 1000;
  function sync() {
    const { gas, boost, steer, trim } = input.state;
    const down = { gas, boost, left: steer < 0, right: steer > 0, up: trim > 0, down: trim < 0 };
    for (const b of buttons) b.setAttribute('aria-pressed', String(down[b.id]));
  }
  function change(e, action) {
    if (input.change(e.pointerId ?? e.code, action, seconds(e))) sync();
  }
  function clear() { input.clear(); sync(); }
  clear();
  for (const b of buttons) {
    b.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      try { b.setPointerCapture(e.pointerId); } catch { /* implicit touch capture; release on window */ }
      change(e, b.id); resumeAudio();
    });
  }
  const boost = document.getElementById('boost');
  addEventListener('pointermove', e => {
    if (!e.buttons || !input.state.gas) return;
    // Capture keeps the event target on Gas, not the button under the thumb.
    const overBoost = boost.contains(document.elementFromPoint(e.clientX, e.clientY));
    if (input.slide(e.pointerId, overBoost, seconds(e))) sync();
  });
  for (const type of ['pointerup', 'keyup']) addEventListener(type, e => change(e));
  for (const type of ['pointercancel', 'lostpointercapture']) addEventListener(type, e => {
    if (input.cancel(e.pointerId)) sync();
  });
  addEventListener('blur', clear);
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const screen = document.body.dataset.screen;
    const playing = screen === 'hud';
    if (playing && keys[e.code]) {
      e.preventDefault();
      if (!e.repeat && !drive.hidden) { change(e, keys[e.code]); resumeAudio(); }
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
  for (const surface of [canvas, drive]) {
    for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu'])
      surface.addEventListener(type, prevent, { passive: false });
  }
  canvas.addEventListener('touchstart', pinch, { passive: false });
  let lastTapSec = -Infinity;
  canvas.addEventListener('touchend', e => {
    if (e.touches.length) return;
    const nowSec = seconds(e);
    if (nowSec - lastTapSec < tuning.doubleTapSec) e.preventDefault();
    lastTapSec = nowSec;
  }, { passive: false });
  return { get state() { return input.state; }, clear, advance: input.advance };
}
