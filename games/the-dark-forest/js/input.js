// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './sim.js';
import { clamp } from './util.js';

export const ACTIONS = [['up', 'Forward / climb'], ['down', 'Back / descend'], ['left', 'Left'], ['right', 'Right'], ['act', 'Use / act'], ['alt', 'Dodge / roll / brake / rise'],
  ['sink', 'Sink when weightless'], ['run', 'Run / boost'], ['lookL', 'Look left'], ['lookR', 'Look right'], ['lookU', 'Look up'], ['lookD', 'Look down'],
  ['next', 'Next line'], ['skip', 'Skip dialogue'], ['flare', 'Relay signal'], ['journal', 'Archive'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  act: ['KeyE', 'KeyF'], alt: ['Space'], sink: ['KeyC', 'KeyQ'], run: ['ShiftLeft', 'ShiftRight'],
  lookL: ['ArrowLeft'], lookR: ['ArrowRight'], lookU: ['ArrowUp'], lookD: ['ArrowDown'],
  next: ['Enter', 'NumpadEnter'], skip: ['KeyX'], flare: ['KeyG'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc', NumpadEnter: 'Num Enter' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'journal', 'flare', 'next', 'skip']);

export function shapeStick(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m; return [x * k, y * k];
}

export class Input {
  // `surface` receives drags; `rigRect()` gives the on-screen box of an instrument panel.
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = ''; this.look = true; this.rig = false; this.fly = false;
    this.held = new Set(); this.edge = new Set(); this.lx = 0; this.ly = 0; this.pick = -1;
    this.touch = { x: 0, y: 0, held: new Set(), far: false }; this.padPrev = []; this.drag = null; this.rigRect = null;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    this.bindDrag(surface);
  }
  bindDrag(el) {
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      if (!this.enabled || this.drag || e.button > 0) return;
      if (e.pointerType === 'touch') this.setDevice('touch');
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, touch: e.pointerType === 'touch' };
    });
    el.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      if (this.rig) return;
      const k = d.touch ? T.touchRadPerPx : T.mouseRadPerPx * 1.6;
      this.addLook(dx * k, -dy * k * (d.touch ? 0.75 : 1));
    });
    const up = e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.moved < 10 && e.type === 'pointerup' && this.enabled && !this.rig) this.onTap?.(e.clientX, e.clientY);
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
  }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.held.delete(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
    if (n && (this.mode === 'talk' || this.rig)) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
    if (this.mode === 'talk' || this.mode === 'menu') {
      const onButton = e.target instanceof HTMLButtonElement && e.target.getClientRects().length > 0;
      if (e.code === 'Space' || a === 'next' || a === 'act') {
        if (onButton && (e.code === 'Enter' || e.code === 'Space')) return;
        e.preventDefault(); if (!e.repeat) this.onMenu?.('next'); return;
      }
      if (this.mode === 'talk' && (a === 'up' || a === 'down' || a === 'lookU' || a === 'lookD' || a === 'left' || a === 'right' || a === 'lookL' || a === 'lookR') && this.choosing) {
        e.preventDefault(); this.onMenu?.('move', a === 'up' || a === 'lookU' || a === 'left' || a === 'lookL' ? -1 : 1); return;
      }
    }
    if (!a) return;
    if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space') && e.target.matches(':focus-visible') && this.mode !== 'play') return;
    e.preventDefault();
    if (e.repeat) return;
    this.press(a);
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    this.held.add(a); this.edge.add(a);
  }
  tap(a) { this.edge.add(a); }
  clear() { this.held.clear(); this.edge.clear(); this.lx = this.ly = 0; this.pick = -1; this.drag = null; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 2: 'act', 1: 'alt', 5: 'alt', 4: 'sink', 7: 'run', 6: 'run', 10: 'run', 3: 'next', 12: 'flare', 13: 'skip', 9: 'pause', 8: 'journal' };
    const held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (this.mode === 'talk' || this.mode === 'menu') { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 ? 'next' : i === 3 ? 'skip' : i === 12 ? 'flare' : 'pad', i); continue; }
      if (this.rig && (i === 14 || i === 15)) { held.add(i === 14 ? 'left' : 'right'); continue; }
      let a = map[i]; if (!a) continue; if (this.holdFire && i === 7) a = 'act';
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled) this.addLook(rx * T.padTurnRadS * dt, -ry * T.padTurnRadS * 0.7 * dt);
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  // Once per simulation step.
  read(dt) {
    const H = a => (this.isHeld(a) ? 1 : 0);
    // with both directions held, the newer one wins
    const axis = (a, b) => { if (this.held.has(a) && this.held.has(b)) { const o = [...this.held]; return o.indexOf(b) > o.indexOf(a) ? 1 : -1; } return H(b) - H(a); };
    let mx = axis('left', 'right'), my = axis('down', 'up');
    const kx = H('lookR') - H('lookL'), ky = H('lookU') - H('lookD');
    let lx = this.lx, ly = this.ly; this.lx = this.ly = 0;
    if (this.look && !this.rig) { lx += kx * T.keyTurnRadS * dt; ly += ky * T.keyTurnRadS * 0.7 * dt; }
    else { mx = clamp(mx + kx, -1, 1); my = clamp(my + ky, -1, 1); }
    let run = this.isHeld('run');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; my = this.touch.y; if (this.touch.far && this.mode === 'play' && this.autoRun) run = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; my = this.pad.y; }
    if (this.fly && this.opts.invertFly) my = -my;
    const E = this.edge;
    const s = { ...NO_INPUT, mx, my, lx, ly, up: H('sink') ? -1 : 0, act: this.isHeld('act') || E.has('act'), actP: E.has('act'), alt: this.isHeld('alt') || E.has('alt'), altP: E.has('alt'), run, pick: this.pick };
    // Space doubles as the main action wherever it has no other job.
    if (this.spaceActs) { if (s.alt) s.act = true; if (s.altP) s.actP = true; s.alt = s.altP = false; }
    if (this.holdFire && this.drag && !this.drag.touch) { s.act = true; if (!this.drag.used) { s.actP = true; this.drag.used = true; } }
    if (this.autoGo && this.device === 'touch') s.auto = true;
    if (this.point && this.drag) { s.sx = this.drag.x; s.sy = this.drag.y; s.drag = true; }
    if (this.rig && this.drag && this.rigRect) {
      const r = this.rigRect();
      s.px = clamp((this.drag.x - r.x) / (r.sx || r.s), -1.2, 1.2); s.py = clamp((r.y - this.drag.y) / r.s, -1.2, 1.2); s.drag = true;
    }
    this.edge.clear(); this.pick = -1;
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      this.touch.far = d > R * 1.5;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1, 1.2);
    };
    const cap = (el, pid) => { try { el.setPointerCapture(pid); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    this.bindDrag(root.querySelector('#lookzone'));
    const resets = [reset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; cap(btn, pid);
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.edge.add(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.edge.add(a); });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
