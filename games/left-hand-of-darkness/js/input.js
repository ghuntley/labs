// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './sim.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act: heave, strike, hold'], ['alt', 'Brace, dodge, crouch'],
  ['use', 'Interact, eat, call out'], ['run', 'Hurry'], ['share', 'Share warmth'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['journal', 'Field notes'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['Space', 'KeyJ'], alt: ['ShiftLeft', 'ShiftRight', 'KeyK'], use: ['KeyE', 'Enter', 'KeyF'], run: ['KeyR'], share: ['KeyG'],
  lookL: ['KeyZ', 'KeyQ'], lookR: ['KeyC'], journal: ['Tab', 'KeyN'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const DIR = { up: 0, right: 1, down: 2, left: 3 };

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.lx = 0; this.ly = 0; this.dir = -1; this.point = null; this.order = [];
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.drag = null; this.toggle = false;
    this.device = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && !matchMedia('(any-pointer: fine)').matches) ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    let tap = null;
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') {
        this.setDevice('touch');
        if (!this.enabled) return;
        // a touch anywhere moves the story on, or works a trial of holding and striking
        if (this.mode === 'talk') tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
        else if (this.mode === 'rite' && this.anywhere?.()) { e.preventDefault(); tap = { id: e.pointerId, hold: true }; try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ } this.touch.held.add('act'); this.edge.add('act'); }
        return;
      }
      if (!this.enabled) return;
      this.setDevice('keys');
      if (this.mode === 'talk') { this.onMenu?.('next'); return; }
      if (this.mode === 'choice') return;
      const a = e.button === 2 ? 'alt' : e.button === 0 ? 'act' : null; if (!a) return;
      try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      this.drag = { a, x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
      if (this.mode !== 'walk') { this.press(a); this.drag.sent = true; }
    });
    surface.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      this.addLook(dx * T.mouseRadPerPx, dy * T.mouseRadPerPx);
    });
    const up = e => {
      if (tap && e.pointerId === tap.id) {
        const t = tap; tap = null;
        if (t.hold) this.touch.held.delete('act');
        else if (e.type === 'pointerup' && this.enabled && this.mode === 'talk' && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 14) this.onMenu?.('next');
        return;
      }
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.sent) this.held.delete(d.a); else if (d.moved < 8 && e.type === 'pointerup' && this.enabled) this.onMenu?.('tap', { x: e.clientX, y: e.clientY });
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) { this.held.delete(a); this.order = this.order.filter(o => o !== a); } return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    if (this.mode === 'talk' || this.mode === 'choice') {
      const n = /^Digit([1-4])$/.exec(e.code);
      if (n) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
      if (this.mode === 'choice') {
        if (e.code === 'KeyI' || e.code === 'KeyR') { e.preventDefault(); if (!e.repeat) this.onMenu?.('insight'); return; }
        if (a === 'up' || a === 'down') { e.preventDefault(); this.onMenu?.('pad', a === 'up' ? 12 : 13); return; }
        if (e.code === 'Tab') return;
        if (e.code === 'Space' || e.code === 'Enter') { if (e.target instanceof HTMLButtonElement && e.target.closest('#talk')) return; e.preventDefault(); if (!e.repeat) this.onMenu?.('next'); return; }
      } else {
        if (e.code === 'Space' || e.code === 'Enter' || a === 'use' || a === 'act') { e.preventDefault(); if (!e.repeat) this.onMenu?.('next'); return; }
        if (e.code === 'KeyX') { e.preventDefault(); if (!e.repeat) this.onMenu?.('skip'); return; }
      }
      if (a !== 'pause' && a !== 'journal' && a !== 'share') return;
    }
    if (!a) return;
    e.preventDefault();
    if (e.repeat) return;
    this.press(a);
  }
  press(a) {
    if (a === 'pause' || a === 'journal' || a === 'share') { this.onMenu?.(a); return; }
    if (DIR[a] !== undefined) { this.dir = DIR[a]; this.order = this.order.filter(o => o !== a); this.order.push(a); }
    if (a === 'alt' && this.latching) this.toggle = !this.toggle;
    this.held.add(a); this.edge.add(a);
  }
  clear() { this.held.clear(); this.edge.clear(); this.order = []; this.dir = -1; this.point = null; this.toggle = false; this.lx = this.ly = 0; this.drag = null; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  // Two thumbs cannot steer, look and hold a crouch at once, so on touch a crouch stays down.
  get latching() { return this.opts.toggle || (this.device === 'touch' && this.mode === 'sneak'); }
  isHeld(a) { if (a === 'alt' && this.latching) return this.toggle; return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }
  // The newest of two opposite keys wins.
  axis(neg, pos) { for (let i = this.order.length - 1; i >= 0; i--) { const o = this.order[i]; if (this.held.has(o)) { if (o === neg) return -1; if (o === pos) return 1; } } return 0; }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 7: 'act', 1: 'alt', 6: 'alt', 2: 'use', 3: 'share', 5: 'run', 9: 'pause', 8: 'journal' };
    const ui = !this.enabled || ['talk', 'choice', 'menu'].includes(this.mode);
    const held = new Set();
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (ui) { if (hit) this.onMenu?.(!this.enabled || this.mode === 'choice' || this.mode === 'menu' ? (i === 3 && this.mode === 'choice' ? 'insight' : i === 9 && this.enabled ? 'pause' : 'pad') : i === 9 ? 'pause' : i === 0 ? 'next' : i === 3 ? 'skip' : 'pad', i); continue; }
      if (i >= 12) { if (hit) this.dir = [0, 2, 3, 1][i - 12]; continue; }
      const a = i === 0 && this.mode === 'walk' ? 'use' : map[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    this.flick(x, -y, 'padFlick');
    if (this.enabled) this.addLook(rx * T.stickRadPerS * dt, ry * T.stickRadPerS * 0.7 * dt);
    this.pad = { x, y: -y, held };
  }
  flick(x, y, k) {
    const m = Math.hypot(x, y);
    if (m > 0.6 && !this[k]) { this[k] = true; this.dir = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : y > 0 ? 0 : 2; }
    else if (m < 0.3) this[k] = false;
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  takeLook(dt) {
    const k = (this.held.has('lookR') ? 1 : 0) - (this.held.has('lookL') ? 1 : 0);
    const o = [this.lx + k * T.keyLookRadPerS * dt, this.ly]; this.lx = this.ly = 0; return o;
  }
  // Once per simulation step.
  read(yaw) {
    let mx = this.axis('left', 'right'), mz = this.axis('down', 'up'), run = this.isHeld('run');
    if (this.touch.x || this.touch.y) {
      mx = this.touch.x; mz = this.touch.y; if (this.touch.far) run = true;
      // on the road a thumb rests forward; only a push past the rim hurries
      if (this.gentle?.() && mz > 0 && !this.touch.far) mz = Math.min(mz, 0.28);
    }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; mz = this.pad.y; }
    const E = this.edge;
    let alt = this.isHeld('alt'), altP = E.has('alt');
    if (this.mode === 'walk' && alt) run = true;
    const s = { ...NO_INPUT, mx, mz, yaw, act: this.isHeld('act') || E.has('act'), actP: E.has('act'), alt, altP, use: this.isHeld('use'), useP: E.has('use'), run, dir: this.dir, fwdP: E.has('up') };
    if (this.point) { s.px = this.point.x; s.py = this.point.y; }
    this.edge.clear(); this.dir = -1;
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0, far = 0, t0 = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; this.tFlick = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); far = Math.max(far, d);
      this.touch.far = d > R * 1.5;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1);
      this.flick(this.touch.x, this.touch.y, 'tFlick');
    };
    const cap = (el, pid) => { try { el.setPointerCapture(pid); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; far = 0; t0 = e.timeStamp; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId !== id) return; reset(); if (t === 'pointerup' && far < 10 && e.timeStamp - t0 < 300 && this.mode === 'walk') this.onMenu?.('tap', { x: e.clientX, y: e.clientY }); });
    let lid = null, lx = 0, ly = 0, lm = 0;
    const lreset = () => { lid = null; };
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; lm = 0; cap(lookZ, lid); });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const dx = e.clientX - lx, dy = e.clientY - ly; lm += Math.abs(dx) + Math.abs(dy); this.addLook(dx * T.touchRadPerPx, dy * T.touchRadPerPx * 0.7); lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId !== lid) return; lreset(); if (t === 'pointerup' && lm < 10 && this.mode === 'walk') this.onMenu?.('tap', { x: e.clientX, y: e.clientY }); });
    const resets = [reset, lreset];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', String(a === 'alt' && this.toggle)); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; cap(btn, pid);
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a); this.held.delete(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
