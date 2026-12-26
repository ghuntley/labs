import { tuning } from './tuning.js';

// A desk is event driven. Only a held arrow needs a clock; one-shot actions
// (including both stamps) are never queued or repeated by that clock.
export function createDeskInput(config = tuning) {
  const held = [];
  const horizontal = (dx, dy) => Math.abs(dx) >= Math.abs(dy) * config.swipe.horizontalRatio;
  let remainingSec, lastTap, stroke;
  return {
    reset(keepTap = false) {
      held.length = 0;
      stroke = null;
      if (!keepTap) lastTap = null;
    },
    get repeating() { return held.length > 0; },
    press(key) {
      if (!config.arrows.enabled || held.includes(key)) return false;
      held.push(key);
      remainingSec = config.arrows.repeatDelaySec;
      return true;
    },
    release(key) {
      const i = held.indexOf(key);
      if (i < 0) return;
      held.splice(i, 1);
      if (i === held.length) remainingSec = config.arrows.repeatIntervalSec;
    },
    step(dtSec) {
      if (!held.length) return;
      remainingSec -= dtSec;
      if (remainingSec > 0) return;
      // Carry fractional time, never replay a backlog after a long stall.
      remainingSec += config.arrows.repeatIntervalSec;
      if (remainingSec <= 0) remainingSec = config.arrows.repeatIntervalSec;
      return held.at(-1);
    },

    // Next replaces the entire stamp tray, sometimes right under a thumb.
    // Distinct adjacent fields and taps elsewhere must still work immediately.
    acceptTap(action, x, y, nowSec) {
      const { enabled, repeatWindowSec, radiusPx } = config.tapGuard;
      const before = lastTap;
      if (enabled && action && before) {
        const dtSec = nowSec - before.nowSec;
        const same = action === before.action || action === 'next' || before.action === 'next';
        if (same && dtSec >= 0 && dtSec < repeatWindowSec && Math.hypot(x - before.x, y - before.y) <= radiusPx) return false;
      }
      lastTap = action ? { action, x, y, nowSec } : null;
      return true;
    },

    startSwipe(id, paper, x, y, nowSec) {
      if (config.swipe.enabled) stroke = { id, paper, x, y, nowSec, dragged: false };
    },
    moveSwipe(x, y) {
      if (!stroke) return false;
      const dx = x - stroke.x, dy = y - stroke.y;
      if (Math.hypot(dx, dy) <= config.swipe.slopPx) return false;
      stroke.dragged = true;
      return horizontal(dx, dy);
    },
    cancelSwipe(id) {
      if (stroke?.id === id) stroke = null;
    },
    endSwipe(id, x, y, nowSec) {
      if (!stroke || stroke.id !== id) return;
      const { paper, x: x0, y: y0, nowSec: startSec, dragged } = stroke;
      stroke = null;
      const { slopPx, travelPx, flickSec, flickPx } = config.swipe;
      const dx = x - x0, dy = y - y0, dtSec = nowSec - startSec;
      if (!dragged && Math.hypot(dx, dy) <= slopPx) return;
      lastTap = null;
      const thresholdPx = dtSec <= flickSec ? flickPx : travelPx;
      const turn = Math.abs(dx) >= thresholdPx && horizontal(dx, dy);
      // Even a short drag or a swipe against the end stop isn't a field tap.
      return { paper, direction: turn ? -Math.sign(dx) : 0 };
    },
  };
}

export const clickedButton = e => e.composedPath().find(node => node instanceof HTMLButtonElement);

export function bindDeskInput(game, { navigate, turn, shortcut, refuse }) {
  const input = createDeskInput();
  const reviewing = () => game.dataset.screen === 'review' && !game.querySelector('dialog[open]');
  let timer, lastSec, ignoreClick = false;
  function reset(keepTap = false) {
    cancelAnimationFrame(timer);
    input.reset(keepTap);
    ignoreClick = false;
  }
  function repeat() {
    const nowSec = performance.now() / 1000;
    const key = input.step(nowSec - lastSec);
    lastSec = nowSec;
    if (key) navigate(key);
    if (input.repeating) timer = requestAnimationFrame(repeat);
  }
  window.addEventListener('blur', () => reset());
  window.addEventListener('keyup', e => input.release(e.key));
  window.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    if (reviewing() && tuning.arrows.enabled && e.key.startsWith('Arrow')) {
      e.preventDefault();
      if (e.repeat || !input.press(e.key)) return;
      if (!navigate(e.key)) refuse();
      cancelAnimationFrame(timer);
      lastSec = performance.now() / 1000;
      timer = requestAnimationFrame(repeat);
    } else if (!e.repeat) {
      reset();
      shortcut(e.key.toLowerCase(), e);
    } else if (e.key === 'Enter') {
      e.preventDefault(); // No native repeat on Inspect → Cancel or Interrogate.
    }
  });

  // Touch has implicit pointer capture. Leave native buttons and vertical
  // scrolling alone; discard only the click a browser may send after a drag.
  game.addEventListener('pointerdown', e => {
    reset(true);
    if (e.pointerType !== 'touch' || !e.isPrimary || !reviewing()) return;
    const paper = e.composedPath().find(node => node instanceof HTMLElement && node.matches('#papers article'));
    if (paper) input.startSwipe(e.pointerId, paper, e.clientX, e.clientY, e.timeStamp / 1000);
  });
  // A native fling can eat the very next tap. Claim a horizontal drag as soon
  // as it leaves tap slop, never touchstart/end on a button or vertical pans.
  game.addEventListener('touchmove', e => {
    const finger = e.touches[0];
    if (e.touches.length > 1 || input.moveSwipe(finger.clientX, finger.clientY)) {
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });
  for (const event of ['pointercancel', 'lostpointercapture']) {
    game.addEventListener(event, e => input.cancelSwipe(e.pointerId));
  }
  game.addEventListener('pointerup', e => {
    const drag = input.endSwipe(e.pointerId, e.clientX, e.clientY, e.timeStamp / 1000);
    if (!drag) return;
    ignoreClick = true;
    if (drag.direction && !turn(drag.paper, drag.direction)) refuse();
  });
  game.addEventListener('click', e => {
    if (!e.detail) return; // Keyboard and assistive activation have no tap position.
    if (ignoreClick) { e.stopPropagation(); return; }
    const btn = clickedButton(e);
    const action = btn?.matches('.field, .console button, #advance, #home') ? btn.dataset.field || btn.id : null;
    if (!input.acceptTap(action, e.clientX, e.clientY, e.timeStamp / 1000)) {
      e.stopPropagation();
      refuse();
    }
  }, true);
  return reset;
}
