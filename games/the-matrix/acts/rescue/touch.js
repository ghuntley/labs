// Direct touch for the rescue set pieces. The shell's stick and buttons are enough to finish every
// mechanic; this adds what fingers expect on top: touching a target, tapping a cell, swiping.
// Only the overlay painters call `listen`, so none of this runs in the headless simulation.
//
// s.finger = { down, x, y, x0, y0, moved, t }   the finger currently on the scene (CSS pixels)
// s.taps   = [{ x, y, x0, y0, moved, held }]    gestures finished since the last step
// s.press  = number of touches begun since the last step

let cur = null, bound = false, id = null, t0 = 0;

const now = () => (typeof performance !== 'undefined' ? performance.now() : 0);
const live = () => cur && cur.g.ui.activity === cur.s && cur.g.state === 'play' && !cur.g.cine && !cur.g.ui.qte && !cur.g.ui.choices;

function shell() { return typeof window !== 'undefined' ? window.__MX__ : null; }

function onDown(e) {
  if (!cur) return;
  if (!live()) { if (cur.g.ui.activity !== cur.s) release(cur.s); return; }
  if (e.pointerType !== 'touch' || id !== null) return;
  const app = shell(), dev = app?.dev;
  if (dev && !dev.enabled) return;
  if (app && app.screen && app.screen !== 'play') return;
  const path = e.composedPath ? e.composedPath() : [e.target];
  const zone = path.find(n => n?.id === 'lookzone' || n?.id === 'stickzone');
  if (!zone) return;
  const { s, o } = cur, x = e.clientX, y = e.clientY;
  const hit = o.hit ? o.hit(s, x, y) : false;
  if (zone.id === 'stickzone') {
    // The stick keeps its corner unless the touch lands on something of ours or the mechanic has no use for it.
    if (!hit && o.stick !== false) return;
  } else if (o.only && !hit) return;
  dev?.setDevice?.('touch');
  e.preventDefault(); e.stopPropagation();
  id = e.pointerId; t0 = now();
  s.finger = { down: true, x, y, x0: x, y0: y, moved: 0, t: 0, fresh: true };
  s.press = (s.press || 0) + 1;
  if (o.action) cur.g.input.press(o.action);
}
function onMove(e) {
  if (e.pointerId !== id || !cur?.s.finger) return;
  const app = shell(); if (!live() || (app?.dev && !app.dev.enabled)) return drop();
  const f = cur.s.finger; f.moved += Math.hypot(e.clientX - f.x, e.clientY - f.y); f.x = e.clientX; f.y = e.clientY; f.t = (now() - t0) / 1000;
}
function onUp(e) {
  if (e.pointerId !== id) return;
  id = null; if (!cur) return;
  const { s, g, o } = cur, f = s.finger; s.finger = null;
  if (o.action) g.input.release(o.action);
  if (f && e.type === 'pointerup') (s.taps ||= []).push({ x: e.clientX, y: e.clientY, x0: f.x0, y0: f.y0, moved: f.moved, held: (now() - t0) / 1000 });
}

// o: { action (held while the finger is down), stick:false (claim the stick zone too), hit(s,x,y), only (claim hits only) }
export function listen(g, s, o) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || g.auto || g.opts?.headless) return;
  if (cur?.s === s) { cur.o = o; return; }
  if (cur) release(cur.s);
  cur = { g, s, o };
  if (!bound) {
    bound = true;
    addEventListener('pointerdown', onDown, { capture: true, passive: false });
    addEventListener('pointermove', onMove, { capture: true });
    addEventListener('pointerup', onUp, { capture: true });
    addEventListener('pointercancel', onUp, { capture: true });
    addEventListener('blur', () => { if (cur) drop(); });
  }
}
function drop() { if (id !== null && cur?.o.action) cur.g.input.release(cur.o.action); id = null; if (cur) cur.s.finger = null; }
export function release(s) { if (cur && cur.s === s) { drop(); cur = null; } }
