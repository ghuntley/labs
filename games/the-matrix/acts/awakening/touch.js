// Direct touch for act 1 set pieces. The shell offers a stick and buttons; this adds the finger itself,
// so a player can tap a target, drag a probe or hold anywhere on the screen. The model is pure; the
// browser adapter attaches only when a painter first runs in a page.
//
// Modes, set per activity as `finger` on its state:
//   'press'  a finger anywhere presses and holds `interact`
//   'drag'   a finger anywhere is tracked here (position, travel, taps) and the shell's stick steps aside
//   'both'   as 'drag', and the finger also holds `interact`
// Without a mode the shell's own controls apply.

export function makeFinger() {
  const f = {
    id: null, down: false, x: 0, y: 0, x0: 0, y0: 0, dx: 0, dy: 0, travel: 0, t0: 0, w: 1280, h: 720,
    hit: false, tap: false, up: false, tx: 0, ty: 0, used: false,
    // Normalised position, -1..1 with y up.
    get nx() { return f.x / f.w * 2 - 1; }, get ny() { return 1 - f.y / f.h * 2; },
    // Travel this step as a fraction of the shorter screen side, y up.
    get mx() { return f.dx / Math.min(f.w, f.h); }, get my() { return -f.dy / Math.min(f.w, f.h); },
    start(id, x, y, t = 0) { if (f.down) return false; Object.assign(f, { id, down: true, x, y, x0: x, y0: y, travel: 0, t0: t, hit: true, used: true }); return true; },
    move(id, x, y) { if (!f.down || id !== f.id) return; const dx = x - f.x, dy = y - f.y; f.dx += dx; f.dy += dy; f.travel += Math.abs(dx) + Math.abs(dy); f.x = x; f.y = y; },
    end(id, t = 0, cancel = false) {
      if (!f.down || id !== f.id) return false;
      f.down = false; f.id = null; f.up = true;
      if (!cancel && f.travel < 14 && t - f.t0 < 0.6) { f.tap = true; f.tx = f.x; f.ty = f.y; }
      return true;
    },
    // Called after each simulation step.
    flush() { f.dx = f.dy = 0; f.hit = f.tap = f.up = false; },
    reset() { f.down = false; f.id = null; f.used = false; f.travel = 0; f.flush(); },
  };
  return f;
}
const NONE = makeFinger();
export const finger = g => g.awkFinger || NONE;

// The adapter outlives act 1, and other acts keep a `finger` of their own (an object) on their activities.
const modeOf = s => (typeof s?.finger === 'string' ? s.finger : null);

// Route one finger event into the game. Shared by the adapter and the tests.
export function feed(g, type, id, x, y, t) {
  const f = g.awkFinger ||= makeFinger(), s = g.ui.activity, mode = modeOf(s);
  const holds = mode === 'press' || mode === 'both';
  if (type === 'down') {
    if (!mode || g.cine || g.ctrl !== 'none' || g.state !== 'play') return false;
    if (!f.start(id, x, y, t)) return true;
    f.owner = s; f.holds = holds; if (holds) g.input.press('interact');
    return true;
  }
  if (id !== f.id) return false;
  if (type === 'move') { f.move(id, x, y); return true; }
  f.end(id, t, type === 'cancel');
  if (f.holds) { g.input.release('interact'); f.holds = false; }
  return true;
}
// A finger still down when its activity ends must not carry into the next one.
export function dropFinger(g) {
  const f = g.awkFinger; if (!f) return;
  if (f.holds) { g.input.release('interact'); f.holds = false; }
  f.reset(); f.owner = null;
}

let bound = false;
export function attachTouch() {
  if (bound || typeof document === 'undefined') return;
  const root = document.getElementById('touch'); if (!root) return;
  bound = true;
  const css = document.createElement('style');
  css.textContent = 'body.awk-direct #stick{display:none}';
  document.head.appendChild(css);
  const dev = () => globalThis.__MX__?.dev, now = () => performance.now() / 1000;
  let owner = null;
  root.addEventListener('pointerdown', e => {
    const d = dev(), g = d?.g; if (!g || !d.enabled || g.auto) return;
    const id = e.target?.id; if (id !== 'lookzone' && id !== 'stickzone' && e.target?.parentElement?.id !== 'stick') return;
    const f = g.awkFinger ||= makeFinger(); f.w = innerWidth; f.h = innerHeight;
    if (!feed(g, 'down', e.pointerId, e.clientX, e.clientY, now())) return;
    owner = g; d.setDevice?.('touch'); e.preventDefault(); e.stopPropagation();
    try { root.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
  }, true);
  const relay = type => e => { if (owner && feed(owner, type, e.pointerId, e.clientX, e.clientY, now())) e.stopPropagation(); };
  root.addEventListener('pointermove', relay('move'), true);
  root.addEventListener('pointerup', relay('up'), true);
  root.addEventListener('pointercancel', relay('cancel'), true);
  root.addEventListener('lostpointercapture', relay('cancel'), true);
  addEventListener('blur', () => owner && dropFinger(owner));
  // The class follows the live activity, also when a beat is reset under it.
  const sync = () => { const d = dev(), g = d?.g, on = !!modeOf(g?.ui.activity) && g.ctrl === 'none' && !g.cine; if (on !== document.body.classList.contains('awk-direct')) document.body.classList.toggle('awk-direct', on); if (owner?.awkFinger?.down && (!d?.enabled || g !== owner)) dropFinger(owner); requestAnimationFrame(sync); };
  requestAnimationFrame(sync);
}
