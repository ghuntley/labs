// Keyboard, mouse, gamepad and touch, folded into one set of actions.
import { T } from '../core/tuning.js';
import { noInput } from '../core/sim.js';

export const ACTIONS = [
  ['up', 'Move forward', 'KeyW'], ['down', 'Move back', 'KeyS'], ['left', 'Move left', 'KeyA'], ['right', 'Move right', 'KeyD'],
  ['light', 'Attack', 'KeyJ'], ['heavy', 'Heavy attack', 'KeyK'], ['dodge', 'Dodge', 'Space'], ['block', 'Block / parry', 'KeyQ'], ['sprint', 'Sprint', 'ShiftLeft'],
  ['interact', 'Interact', 'KeyE'], ['a0', 'Ability 1', 'Digit1'], ['a1', 'Ability 2', 'Digit2'], ['a2', 'Ability 3', 'Digit3'], ['tonic', 'Tonic', 'KeyR'],
  ['aid', 'Lend Light', 'KeyG'], ['rise', 'Rise (flight)', 'KeyE'], ['sink', 'Descend (flight)', 'KeyC'], ['sheet', 'Character', 'Tab'], ['journal', 'Journal', 'KeyL'],
];
export const DEFAULT_KEYS = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]]));
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyF: 'interact', Enter: 'interact' };
const PAD = { 0: 'dodge', 2: 'light', 3: 'heavy', 1: 'interact', 4: 'block', 5: 'a0', 7: 'a1', 6: 'a2', 12: 'tonic', 13: 'aid', 10: 'sprint', 9: 'pause', 8: 'sheet' };
export const keyName = c => !c ? '—' : c.replace(/^Key|^Digit/, '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'R-Shift').replace('ControlLeft', 'Ctrl').replace('Arrow', '');

export function shape(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve; return [(x / m) * k, (y / m) * k];
}

export class Input {
  constructor(surface, prefs, on) {
    this.surface = surface; this.prefs = prefs; this.on = on; this.src = new Map(); this.hits = {}; this.order = []; this.stick = [0, 0]; this.pad = [0, 0]; this.lookX = 0; this.lookY = 0; this.zoomD = 0;
    this.enabled = false; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.padPrev = []; this.toggled = {};
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('pointerdown', e => this.down(e)); surface.addEventListener('pointermove', e => this.move(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.up(e));
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('wheel', e => { if (this.enabled) { e.preventDefault(); this.zoomD += Math.sign(e.deltaY) * 0.6; } }, { passive: false });
  }
  use(d) { if (d !== this.device) { this.device = d; this.on.device?.(d); } }
  bind(code) { const k = this.prefs.keys; return Object.keys(k).filter(a => k[a] === code); }
  key(e, down) {
    const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') && e.code !== 'Escape') return;
    if (document.querySelector('dialog[open]')) return;
    if (down) this.use('keys');
    if (down && !e.repeat && this.on.key?.(e)) { e.preventDefault(); return; }
    if (!down) { this.on.keyUp?.(e); for (const [s] of this.src) if (s.startsWith(e.code + ':')) this.set(s, null, false); return; }
    if (!this.enabled) return;
    let acts = this.bind(e.code); if (!acts.length && ALT[e.code]) acts = [ALT[e.code]];
    if (!acts.length) return; e.preventDefault(); if (e.repeat) return;
    for (const a of acts) this.set(e.code + ':' + a, a, true);
  }
  set(src, a, down) {
    if (down) {
      this.src.set(src, a); this.hits[a] = true; this.order = this.order.filter(o => o !== a); this.order.push(a);
      if ((a === 'sprint' && this.prefs.toggleSprint) || (a === 'block' && this.prefs.toggleBlock)) this.toggled[a] = !this.toggled[a];
      this.on.press?.(a);
    } else this.src.delete(src);
  }
  held(a) { if (this.toggled[a]) return true; for (const v of this.src.values()) if (v === a) return true; return false; }
  down(e) {
    if (e.pointerType === 'touch') this.use('touch');
    if (!this.enabled) return;
    if (this.drag) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, b: e.button, touch: e.pointerType === 'touch' };
    try { this.surface.setPointerCapture(e.pointerId); } catch { /* gone */ }
    if (!this.drag.touch && this.fighting) { // in a fight the mouse strikes at once; dragging with the right button held still turns
      if (e.button === 0) { this.set('mouse', 'light', true); this.drag.act = true; }
      if (e.button === 2) { this.set('mouse2', 'heavy', true); this.drag.act = true; }
    }
  }
  move(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
    if (d.act && d.b === 0 && d.moved < 30) return;
    const k = (d.touch ? 0.006 : T.camSens * 1.4) * this.prefs.sens; this.lookX += dx * k; this.lookY += dy * k * (this.prefs.invert ? -1 : 1);
  }
  up(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return; this.drag = null;
    this.set('mouse', null, false); this.set('mouse2', null, false);
    if (!d.act && d.moved < 8 && e.type === 'pointerup') this.on.tap?.(e.clientX, e.clientY);
  }
  clear() { this.src.clear(); this.hits = {}; this.stick = [0, 0]; this.pad = [0, 0]; this.lookX = this.lookY = 0; this.drag = null; this.toggled = {}; this.onClear?.(); }
  enable(on) { this.enabled = on; if (!on) this.clear(); }

  poll(dt) {
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null; if (!gp) return;
    const [x, y] = shape(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shape(gp.axes[2] || 0, gp.axes[3] || 0);
    this.pad = [x, -y]; if (x || y || rx || ry) this.use('pad');
    if (this.enabled) { this.lookX += rx * 2.8 * dt * this.prefs.sens; this.lookY += ry * 1.8 * dt * (this.prefs.invert ? -1 : 1); }
    gp.buttons.forEach((b, i) => {
      const on = b.pressed; if (on === !!this.padPrev[i]) return; this.padPrev[i] = on; if (on) this.use('pad');
      if (this.on.pad?.(i, on)) return;
      const a = PAD[i]; if (!a) return;
      if (a === 'pause') { if (on) this.on.press?.('pause'); return; }
      if (this.enabled || !on) this.set('pad' + i, a, on);
    });
  }
  /** Builds the simulation input for this step, relative to the camera. */
  read(yaw, fly) {
    const i = noInput();
    const axis = (p, n) => { const a = this.held(p), b = this.held(n); if (a && b) return this.order.lastIndexOf(p) > this.order.lastIndexOf(n) ? 1 : -1; return a ? 1 : b ? -1 : 0; };
    let x = axis('right', 'left') + this.stick[0] + this.pad[0], y = axis('up', 'down') + this.stick[1] + this.pad[1];
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    const s = Math.sin(yaw), c = Math.cos(yaw); i.mx = s * y - c * x; i.mz = c * y + s * x;
    for (const a of ['light', 'heavy', 'block', 'sprint', 'dodge']) if (this.held(a)) i.held[a] = true;
    if (this.touchRun) i.held.sprint = true;
    if (fly) i.up = (this.held('rise') || this.held('dodge') ? 1 : 0) - (this.held('sink') || this.held('block') ? 1 : 0);
    i.hit = this.hits; this.hits = {};
    if (this.prefs.holdAttack && i.held.light) i.hit.light = true;
    return i;
  }
  takeLook() { const r = [this.lookX, this.lookY, this.zoomD]; this.lookX = this.lookY = this.zoomD = 0; return r; }
}

const BTNS = [['light', 'Attack'], ['heavy', 'Heavy'], ['dodge', 'Dodge'], ['block', 'Block'], ['a0', '1'], ['a1', '2'], ['a2', '3'], ['tonic', 'Tonic'], ['interact', 'Use'], ['rise', '▲'], ['sink', '▼']];
export class TouchUi {
  constructor(inp, root) {
    this.inp = inp; this.root = root; this.els = {}; this.fingers = new Map();
    root.innerHTML = `<div id="stickzone"><div class="stick"><div class="knob"></div></div></div><div class="pad">${BTNS.map(([a, n]) => `<div class="tb tb-${a}" data-a="${a}" role="button" aria-label="${a === 'rise' ? 'Rise' : a === 'sink' ? 'Descend' : n}"><span>${n}</span><i></i></div>`).join('')}</div>`;
    this.zone = root.firstChild; this.base = this.zone.firstChild; this.knob = this.base.firstChild;
    const grab = (el, e) => { inp.use('touch'); try { el.setPointerCapture(e.pointerId); } catch { /* gone */ } };
    const rel = (el, f) => { for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, f); };
    for (const el of root.querySelectorAll('.tb')) {
      this.els[el.dataset.a] = el;
      el.addEventListener('pointerdown', e => { e.preventDefault(); grab(el, e); this.fingers.set(e.pointerId, el); el.classList.add('down'); inp.set('t' + e.pointerId, el.dataset.a, true); });
      rel(el, e => { if (this.fingers.get(e.pointerId) === el) { this.fingers.delete(e.pointerId); el.classList.remove('down'); inp.set('t' + e.pointerId, null, false); } });
    }
    this.zone.addEventListener('pointerdown', e => {
      e.preventDefault(); if (this.sid != null) return; grab(this.zone, e); this.sid = e.pointerId;
      const r = this.zone.getBoundingClientRect(); this.o = [e.clientX, e.clientY]; this.base.style.left = `${e.clientX - r.left}px`; this.base.style.top = `${e.clientY - r.top}px`; this.base.style.bottom = 'auto'; this.base.classList.add('on');
    });
    this.zone.addEventListener('pointermove', e => {
      if (e.pointerId !== this.sid) return; let x = (e.clientX - this.o[0]) / 50, y = (e.clientY - this.o[1]) / 50; const m = Math.hypot(x, y);
      inp.touchRun = m > 1.5; if (m > 1) { x /= m; y /= m; }
      this.knob.style.transform = `translate(${x * 40}px, ${y * 40}px)`; inp.stick = shape(x, -y, 0.12, 1.1);
    });
    rel(this.zone, e => { if (e.pointerId === this.sid) this.drop(); });
    inp.onClear = () => { for (const el of this.fingers.values()) el.classList.remove('down'); this.fingers.clear(); this.drop(); };
  }
  drop() { this.sid = null; this.inp.stick = [0, 0]; this.inp.touchRun = false; this.knob.style.transform = ''; this.base.style.cssText = ''; this.base.classList.remove('on'); }
  mode(m, canUse) { const k = m + canUse; if (k === this.k) return; this.k = k; this.root.dataset.mode = m; this.els.interact.classList.toggle('on', !!canUse); this.els.block.firstChild.textContent = m === 'carry' ? 'Brace' : 'Block'; }
}
