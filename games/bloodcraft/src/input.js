// Keyboard, mouse and multi-touch, mapped to named actions.
import { T } from './tuning.js';

export const BINDS = {
  forward: ['KeyW', 'Move forward'], back: ['KeyS', 'Move back'], left: ['KeyA', 'Move left'], right: ['KeyD', 'Move right'],
  a1: ['Digit1', 'Ability 1'], a2: ['Digit2', 'Ability 2'], a3: ['Digit3', 'Ability 3'], a4: ['Digit4', 'Ability 4'], a5: ['Digit5', 'Ability 5'],
  pact: ['KeyR', 'Blood Pact'], dodge: ['ShiftLeft', 'Sidestep'], flask: ['KeyF', 'Flask'],
  target: ['Tab', 'Next target'], interact: ['KeyE', 'Interact'], jump: ['Space', 'Jump'],
  char: ['KeyC', 'Character'], party: ['KeyP', 'Party'], map: ['KeyM', 'Map'], recall: ['KeyH', 'Recall home'], autorun: ['KeyT', 'Auto-run'],
};
export const defaultKeys = () => Object.fromEntries(Object.entries(BINDS).map(([k, v]) => [k, v[0]]));
const ALIAS = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', ShiftRight: 'dodge', KeyB: 'char', KeyI: 'char', KeyQ: 'a1' };
export const keyName = (c) => ({ ShiftLeft: 'Shift', ShiftRight: 'Shift', Space: 'Space', ControlLeft: 'Ctrl', AltLeft: 'Alt', Backquote: '`', CapsLock: 'Caps' }[c] || (c || '?').replace(/^(Key|Digit|Numpad|Arrow)/, ''));
const codeOf = (e) => e.code || (e.key?.length === 1 ? (/\d/.test(e.key) ? 'Digit' + e.key : e.key === ' ' ? 'Space' : 'Key' + e.key.toUpperCase()) : e.keyCode === 16 ? 'ShiftLeft' : e.key);

export function stick(x, y) {
  const r = Math.hypot(x, y);
  if (r < T.stickDeadRatio) return { x: 0, y: 0 };
  const m = Math.min(1, (r - T.stickDeadRatio) / (1 - T.stickDeadRatio)) ** T.stickPower;
  // A generous full-tilt band: thumbs rarely reach the rim.
  const k = Math.min(1, m * 1.25);
  return { x: (x / r) * k, y: (y / r) * k };
}

export class Input {
  constructor(canvas, settings, h) {
    this.h = h; this.settings = settings; this.held = new Map(); this.order = 0; this.ptr = new Map(); this.mv = { x: 0, y: 0 }; this.auto = false;
    const $ = (id) => document.getElementById(id);
    addEventListener('keydown', (e) => this.key(e, true));
    addEventListener('keyup', (e) => this.key(e, false));
    addEventListener('blur', () => this.clear());

    // scene: drag to orbit, click to pick, two fingers to zoom
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') h.touch();
      if (!h.active()) return;
      canvas.setPointerCapture?.(e.pointerId);
      this.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, drag: false, b: e.button, type: e.pointerType });
      if (this.ptr.size === 2) for (const p of this.ptr.values()) p.drag = true;
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = this.ptr.get(e.pointerId); if (!p) return;
      if (this.ptr.size === 2) {
        const [a, b] = [...this.ptr.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const d1 = Math.hypot(a.x - b.x, a.y - b.y); if (d0 > 10 && d1 > 10) h.zoom(d0 / d1);
        return;
      }
      if (!p.drag && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > T.dragThresholdPx * (p.type === 'touch' ? 1.5 : 1)) p.drag = true;
      if (p.drag) { const k = T.orbitRadPerPx * settings.sens * (p.type === 'touch' ? 1.3 : 1); h.orbit((e.clientX - p.x) * k, (e.clientY - p.y) * k * 0.8 * (settings.invert ? -1 : 1)); p.x = e.clientX; p.y = e.clientY; }
    });
    const up = (e) => {
      const p = this.ptr.get(e.pointerId); if (!p) return;
      this.ptr.delete(e.pointerId);
      if (e.type === 'pointerup' && !p.drag && h.active()) h.click(e.clientX, e.clientY, p.b, p.type);
    };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (h.active()) h.zoom(Math.exp(Math.sign(e.deltaY) * 0.12)); }, { passive: false });

    // floating stick
    const zone = $('stickZone'), base = $('stick'), knob = base.firstElementChild;
    this.zone = zone;
    const moveStick = (e) => {
      let dx = e.clientX - this.sc.x, dy = e.clientY - this.sc.y; const r = Math.hypot(dx, dy), R = T.stickRadiusPx;
      if (r > R) { dx *= R / r; dy *= R / r; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.mv = stick(dx / R, -dy / R);
    };
    zone.addEventListener('pointerdown', (e) => {
      if (this.sid !== undefined || !h.active()) return;
      e.preventDefault(); this.sid = e.pointerId; zone.setPointerCapture?.(e.pointerId);
      const zr = zone.getBoundingClientRect(), half = base.offsetWidth / 2;
      const cx = Math.max(half, Math.min(zr.width - half * 0.5, e.clientX - zr.left)), cy = Math.max(half * 0.5, Math.min(zr.height - half, e.clientY - zr.top));
      Object.assign(base.style, { left: cx - half + 'px', top: cy - half + 'px', bottom: 'auto' });
      this.sc = { x: zr.left + cx, y: zr.top + cy }; zone.setAttribute('aria-pressed', 'true'); this.auto = false; moveStick(e);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === this.sid) moveStick(e); });
    this.dropStick = () => { if (this.sid !== undefined && zone.hasPointerCapture?.(this.sid)) zone.releasePointerCapture(this.sid); this.sid = undefined; this.mv = { x: 0, y: 0 }; knob.style.transform = ''; base.removeAttribute('style'); zone.removeAttribute('aria-pressed'); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, (e) => { if (e.pointerId === this.sid) this.dropStick(); });
  }
  // Buttons inside the control layer fire on press, so a second thumb works mid-drag.
  pad(el, fn) {
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || !this.h.active()) return;
      e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.setAttribute('aria-pressed', 'true'); this.pads.add(el); fn();
    });
    const off = () => { el.removeAttribute('aria-pressed'); this.pads.delete(el); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, off);
    el.addEventListener('click', (e) => { if (e.detail === 0 && this.h.active()) fn(); });
  }
  pads = new Set();
  action(code) {
    const k = this.settings.keys;
    for (const a in k) if (k[a] === code) return a;
    return ALIAS[code];
  }
  key(e, down) {
    const code = codeOf(e);
    if (!down) { this.held.delete(code); return; }
    if (this.capture) { e.preventDefault(); this.capture(code); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.composedPath?.().some((n) => n.matches?.('input,textarea,select,#labs-panel'))) return;
    if (code === 'Escape') { if (!e.repeat && this.h.escape()) e.preventDefault(); return; }
    if (!this.h.active()) { if ((code === 'Enter' || code === 'NumpadEnter') && !e.repeat) this.h.enter?.(e); return; }
    const a = this.action(code);
    if (!a) { if (code === 'Enter' && this.h.confirm()) e.preventDefault(); return; }
    // Let Tab and Space keep working for keyboard users inside open panels.
    if (this.h.panelOpen() && (code === 'Tab' || ((code === 'Space' || code === 'Enter') && document.activeElement?.matches?.('#sheet button, #dialog button')))) return;
    e.preventDefault();
    if (e.repeat) return;
    this.held.set(code, { a, o: ++this.order });
    if (a === 'autorun') { this.auto = !this.auto; return; }
    if (a === 'forward' || a === 'back') this.auto = false;
    if (!['forward', 'back', 'left', 'right'].includes(a)) this.h.press(a);
  }
  axis(pos, neg) { let p = 0, n = 0; for (const { a, o } of this.held.values()) { if (a === pos) p = Math.max(p, o); if (a === neg) n = Math.max(n, o); } return Math.sign(p - n); }
  read(out) {
    let x = this.axis('right', 'left'), z = this.axis('forward', 'back');
    if (this.auto && !z) z = 1;
    if (x && z) { x *= Math.SQRT1_2; z *= Math.SQRT1_2; }
    out.x = this.mv.x || this.mv.y ? this.mv.x : x; out.z = this.mv.x || this.mv.y ? this.mv.y : z;
  }
  clear() { this.held.clear(); this.ptr.clear(); this.auto = false; this.dropStick(); for (const el of this.pads) el.removeAttribute('aria-pressed'); this.pads.clear(); }
}
