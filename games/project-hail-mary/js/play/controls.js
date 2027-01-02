// Controls shared by the puzzle views.
import { h } from '../ui.js';

export const HOW = { tap: 'Press as the marker crosses the band', stop: 'Press the moment the marker reaches the band', hold: 'Hold, and let go inside the band', pat: 'Tap for short, hold for long' };

/** A bar showing a timing check. */
export function timingBar(t, label, verb) {
  const band = h('i.band'), cur = h('i.cur'), bar = h('div.tbar', band, cur);
  const b = h('button.primary.press#press', { type: 'button' });
  const lab = h('div.tlabel', label || HOW[t.kind]);
  const pct = v => (Math.max(0, Math.min(1, v)) * 100).toFixed(1) + '%';
  const place = () => {
    const w = t.band; bar.className = 'tbar ' + t.kind;
    const [l, r] = t.kind === 'tap' ? [0.5 - w, w * 2] : t.kind === 'hold' ? [t.at - w, w * 2] : t.kind === 'stop' ? [(1 - w) / 1.25, w * 2 / 1.25] : [0.5, 0.5];
    band.style.left = pct(l); band.style.width = pct(r);
    b.textContent = verb || (t.kind === 'hold' ? 'Hold' : t.kind === 'pat' ? 'Tap or hold' : 'Press');
  };
  place();
  return { el: h('div.timing', { 'data-game-controls': '' }, lab, bar, b), btn: b, bar, lab, set(n, text) { t = n; place(); if (text) lab.textContent = text; }, show() { cur.style.left = pct(t.kind === 'stop' ? t.pos / 1.25 : t.pos); bar.classList.toggle('wait', t.rest > 0); } };
}

/** Press and release on a button, for mouse and touch alike. */
export function bindPress(el, down, up) {
  let on = null;
  el.addEventListener('pointerdown', e => { if (on !== null || e.button > 0) return; e.preventDefault(); on = e.pointerId; try { el.setPointerCapture(on); } catch { /* synthetic */ } el.classList.add('held'); down(e); });
  const end = e => { if (e.pointerId !== on) return; on = null; el.classList.remove('held'); up(e); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  el.addEventListener('click', e => { if (e.detail === 0 && on === null) { down(e); setTimeout(() => up(e), 60); } });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
