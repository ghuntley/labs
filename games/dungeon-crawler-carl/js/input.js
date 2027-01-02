// Keyboard, mouse, touch and gamepad, folded into one set of actions.
import { T } from '../core/tuning.js';

export const KEYS = {
  KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right', ArrowLeft: 'turnL', ArrowRight: 'turnR',
  KeyJ: 'light', KeyK: 'heavy', KeyF: 'stomp', Space: 'roll', ShiftLeft: 'roll', ShiftRight: 'roll', KeyE: 'use', Enter: 'enter', NumpadEnter: 'enter',
  KeyT: 'taunt', KeyG: 'gift', Tab: 'menu', KeyI: 'menu', KeyC: 'menu', KeyM: 'map', Escape: 'esc', KeyP: 'esc', KeyX: 'skip', Backspace: 'skip', KeyH: 'heal', KeyQ: 'potion', KeyR: 'missile', KeyB: 'bomb', KeyV: 'item',
  Digit1: 's0', Digit2: 's1', Digit3: 's2', Digit4: 's3', Digit5: 's4', Digit6: 's5', Digit7: 's6', Digit8: 's7', Digit9: 's8', Digit0: 's9', Minus: 's10', Equal: 's11',
};
export const SLOT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];
const PADMAP = { 0: 'roll', 1: 'stomp', 2: 'light', 3: 'heavy', 5: 'use', 4: 'cycle', 7: 'fire', 6: 'heal', 12: 'potion', 13: 'taunt', 14: 'item', 15: 'cycle', 8: 'menu', 9: 'esc', 10: 'gift' };
// Actions the player may rebind, with their default key.
export const BINDABLE = [['fwd', 'Move forward', 'KeyW'], ['back', 'Move back', 'KeyS'], ['left', 'Move left', 'KeyA'], ['right', 'Move right', 'KeyD'], ['light', 'Punch', 'KeyJ'], ['heavy', 'Powerful Strike', 'KeyK'],
  ['stomp', 'Stomp', 'KeyF'], ['roll', 'Dodge roll', 'Space'], ['use', 'Interact', 'KeyE'], ['heal', 'Heal', 'KeyH'], ['potion', 'Potion', 'KeyQ'], ['missile', 'Magic Missile', 'KeyR'], ['bomb', 'Dynamite', 'KeyB'],
  ['item', 'Quick item', 'KeyV'], ['taunt', 'Showboat', 'KeyT'], ['gift', 'Gift a potion', 'KeyG'], ['menu', 'Crawler menu', 'Tab'], ['map', 'Map', 'KeyM'], ['skip', 'Skip conversation', 'KeyX']];
export const keyName = c => !c ? '—' : c.replace(/^Key|^Digit/, '').replace('Arrow', '').replace('Left', c.startsWith('Arrow') ? '←' : ' L').replace('Right', c.startsWith('Arrow') ? '→' : ' R').replace(/^Up$/, '↑').replace(/^Down$/, '↓').replace('Minus', '-').replace('Equal', '=');
export function keymap(over = {}) {
  const m = { ...KEYS };
  for (const [a, , def] of BINDABLE) if (typeof over[a] === 'string' && over[a] !== def) delete m[def];
  for (const [a] of BINDABLE) if (typeof over[a] === 'string' && over[a] !== 'Escape') m[over[a]] = a;
  return m;
}

const NAMED = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'ShiftLeft', 27: 'Escape', 32: 'Space', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 189: 'Minus', 187: 'Equal' };
/** The physical key of an event. Some remote desktops, on-screen keyboards and test drivers leave `code` empty. */
export function codeOf(e) {
  if (e.code) return e.code;
  const k = e.keyCode || e.which;
  return k >= 65 && k <= 90 ? 'Key' + String.fromCharCode(k) : k >= 48 && k <= 57 ? 'Digit' + (k - 48) : NAMED[k] || '';
}

export function shapeStick(x, y) {
  const m = Math.hypot(x, y);
  if (m < T.stickDeadZone) return [0, 0];
  const k = Math.min(1, (m - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve;
  return [x / m * k, y / m * k];
}

export class Input {
  constructor(surface, prefs) {
    this.surface = surface; this.prefs = prefs; this.enabled = false; this.rebind();
    this.down = new Map(); this.order = 0; this.mouse = null; this.look = { x: 0, y: 0, zoom: 1 };
    this.stick = { id: null, x: 0, y: 0, ox: 0, oy: 0, kx: 0, ky: 0 }; this.touches = new Map(); this.pad = { x: 0, y: 0, prev: [] }; this.held = new Set();
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('pointerdown', e => this.pdown(e));
    addEventListener('pointermove', e => this.pmove(e));
    addEventListener('pointerup', e => this.pup(e));
    addEventListener('pointercancel', e => this.pup(e, true));
    surface.addEventListener('lostpointercapture', e => this.pup(e, true));
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('wheel', e => { if (!this.enabled) return; e.preventDefault(); this.look.zoom *= Math.exp(Math.sign(e.deltaY) * 0.1); }, { passive: false });
  }
  rebind() { this.map = keymap(this.prefs.keys || {}); }
  keyFor(a) { const b = BINDABLE.find(x => x[0] === a); const c = b && (this.prefs.keys?.[a] || b[2]); return c && this.map[c] === a ? c : Object.keys(this.map).find(k => this.map[k] === a); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  clear() { this.down.clear(); this.held.clear(); this.mouse = null; Object.assign(this.stick, { id: null, x: 0, y: 0, kx: 0, ky: 0 }); this.touches.clear(); this.look.x = this.look.y = 0; this.look.zoom = 1; this.drawStick?.(); }

  key(e, down) {
    const code = codeOf(e);
    if (this.capture) { if (down) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(code); } return; }
    const a = this.map[code];
    if (!down) { this.down.delete(code); if (a) this.held.delete(a); return; }
    const t = e.target;
    if (t instanceof HTMLInputElement && !['range', 'checkbox'].includes(t.type) || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (!a) return;
    if (!this.enabled) { if (!e.repeat) this.onMenuKey?.(a, e); return; }
    if (this.onKey && this.onKey(a, e)) return;
    e.preventDefault(); this.setDevice('keys');
    if (e.repeat) return;
    this.down.set(code, { a, n: ++this.order }); this.press(a);

  }
  press(a) { this.held.add(a); this.onAction?.(a); }
  axis(pos, neg) { let p = 0, n = 0; for (const d of this.down.values()) { if (d.a === pos) p = Math.max(p, d.n); if (d.a === neg) n = Math.max(n, d.n); } return p > n ? 1 : n > p ? -1 : 0; }

  /** Touch buttons fire on press, so several can be held with the stick. */
  bindPad(root) {
    const ids = new Map();
    root.addEventListener('pointerdown', e => {
      const b = e.target.closest('[data-act]'); if (!b || !this.enabled) return;
      e.preventDefault(); e.stopPropagation();
      if (e.pointerType === 'touch') this.setDevice('touch');
      try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      ids.set(e.pointerId, b); b.classList.add('down'); this.press(b.dataset.act);
    });
    const up = e => { const b = ids.get(e.pointerId); if (!b) return; ids.delete(e.pointerId); b.classList.remove('down'); this.held.delete(b.dataset.act); };
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(n, up);
    // keyboard activation of the same buttons
    root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && e.detail === 0 && this.enabled) { this.onAction?.(b.dataset.act); b.blur(); } });
  }

  pdown(e) {
    if (!this.enabled) return;
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    if (e.pointerType === 'touch') {
      this.setDevice('touch');
      if (e.clientX < innerWidth * 0.45 && this.stick.id === null && this.canMove?.() !== false) { Object.assign(this.stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, kx: 0, ky: 0, moved: false }); this.drawStick?.(); }
      else this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, drag: false });
      return;
    }
    this.setDevice('keys'); document.activeElement?.blur?.();
    if (this.mouse) { if (e.button === 2) this.onAction?.('heavy'); return; }
    this.mouse = { b: e.button, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, drag: false };
    // strikes answer on press; dragging afterwards still turns the camera
    if (this.instant?.()) { this.mouse.fired = true; this.onAction?.(e.button === 2 ? 'heavy' : 'light'); if (e.button === 0) this.held.add('light'); }
  }
  pmove(e) {
    if (!this.enabled) return;
    const sens = this.prefs.sens, inv = this.prefs.invert ? -1 : 1;
    if (e.pointerType === 'touch') {
      const s = this.stick;
      if (e.pointerId === s.id) {
        const R = 54; let dx = e.clientX - s.ox, dy = e.clientY - s.oy; const d = Math.hypot(dx, dy);
        if (d > 8) s.moved = true;
        if (d > R) { dx *= R / d; dy *= R / d; }
        [s.x, s.y] = shapeStick(dx / R, dy / R); s.kx = dx; s.ky = dy; this.drawStick?.(); return;
      }
      const t = this.touches.get(e.pointerId); if (!t) return;
      if (!t.drag && Math.hypot(e.clientX - t.sx, e.clientY - t.sy) > 10) t.drag = true;
      if (t.drag) { this.look.x += (e.clientX - t.x) * T.touchRadPerPx * sens; this.look.y += (e.clientY - t.y) * T.touchRadPerPx * 0.7 * sens * inv; }
      t.x = e.clientX; t.y = e.clientY; return;
    }
    const m = this.mouse; if (!m) return;
    if (e.pointerType === 'mouse' && (e.buttons & 2) && !m.r && m.b !== 2) { m.r = true; this.onAction?.('heavy'); }
    if (!(e.buttons & 2)) m.r = false;
    if (!m.drag && Math.hypot(e.clientX - m.sx, e.clientY - m.sy) > T.clickSlopPx) { m.drag = true; this.held.delete('light'); }
    if (m.drag) { this.look.x += (e.clientX - m.x) * T.mouseRadPerPx * sens; this.look.y += (e.clientY - m.y) * T.mouseRadPerPx * 0.7 * sens * inv; m.x = e.clientX; m.y = e.clientY; }
  }
  pup(e, cancel = false) {
    if (e.pointerType === 'touch') {
      const s = this.stick;
      if (e.pointerId === s.id) { const tap = !s.moved; Object.assign(s, { id: null, x: 0, y: 0, kx: 0, ky: 0 }); this.drawStick?.(); if (tap && !cancel && this.enabled) this.onTap?.(); return; }
      const t = this.touches.get(e.pointerId); if (!t) return;
      this.touches.delete(e.pointerId); if (!cancel && !t.drag && this.enabled) this.onTap?.(); return;
    }
    const m = this.mouse; if (!m) return;
    this.mouse = null; this.held.delete('light');
    if (!cancel && !m.drag && !m.fired && this.enabled) this.onAction?.(m.b === 2 ? 'heavy' : 'click');
  }

  pollPad(dt) {
    const p = [...(navigator.getGamepads?.() || [])].find(q => q && q.connected && q.mapping === 'standard');
    if (!p) { this.pad.x = this.pad.y = 0; return; }
    const b = i => !!p.buttons[i]?.pressed, hit = i => b(i) && !this.pad.prev[i];
    const [x, y] = shapeStick(p.axes[0] || 0, p.axes[1] || 0), [rx, ry] = shapeStick(p.axes[2] || 0, p.axes[3] || 0);
    if (x || y || rx || ry || p.buttons.some(q => q.pressed)) this.setDevice('pad');
    if (this.enabled) {
      this.pad.x = x; this.pad.y = y;
      this.look.x += rx * 3 * dt * this.prefs.sens; this.look.y += ry * 1.8 * dt * (this.prefs.invert ? -1 : 1);
      for (const i in PADMAP) { if (hit(+i)) this.press(PADMAP[i]); else if (!b(+i) && this.pad.prev[i]) this.held.delete(PADMAP[i]); }
    } else { this.pad.x = this.pad.y = 0; for (const i in PADMAP) if (hit(+i)) this.onMenuKey?.(PADMAP[i], null); }
    this.pad.prev = p.buttons.map(q => q.pressed);
  }
  read() {
    let x = this.axis('right', 'left'), z = this.axis('fwd', 'back'); const turn = this.axis('turnR', 'turnL');
    if (this.stick.x || this.stick.y) { x = this.stick.x; z = -this.stick.y; }
    else if (this.pad.x || this.pad.y) { x = this.pad.x; z = -this.pad.y; }
    const m = Math.hypot(x, z); if (m > 1) { x /= m; z /= m; }
    return { x, z, turn };
  }
  takeLook() { const l = { ...this.look }; this.look.x = this.look.y = 0; this.look.zoom = 1; return l; }
}
