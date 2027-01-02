// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './sim.js';

export const ACTIONS = [['up', 'Forward / climb'], ['down', 'Back / dive'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / hold / fire'], ['alt', 'Sonar ping'],
  ['sprint', 'Run / boost'], ['give', 'Share telemetry'], ['lookL', 'Turn left'], ['lookR', 'Turn right'], ['skip', 'Skip dialogue'], ['journal', 'Archive'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['Space', 'KeyE', 'Enter'], alt: ['KeyF', 'KeyR'], sprint: ['ShiftLeft', 'ShiftRight'],
  give: ['KeyG'], lookL: ['KeyQ', 'KeyZ'], lookR: ['KeyC'], skip: ['KeyX'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'journal', 'give', 'skip']);
// Modes: talk, menu, idle, wait, walk, move (dive), fly, tap, hold, aim, fire, choose.
const ROAM = new Set(['walk', 'move']), AIM = new Set(['aim', 'fire']), TAP = new Set(['tap', 'hold']);

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = ''; this.surface = surface;
    this.held = new Set(); this.edge = new Set(); this.lx = this.ly = 0; this.pick = -1; this.latch = false; this.aim = null;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.drag = null;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === surface;
      if (this.locked) { this.wantsLock = true; if (!this.enabled || !ROAM.has(this.mode)) { this.release(); return; } }
      else if (was && !this.freeing) this.wantsLock = false;
      if (was && !this.locked) { this.held.delete('act'); if (!this.freeing && this.enabled && ROAM.has(this.mode)) this.onMenu?.('pause'); }
      this.freeing = false;
    });
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled) return;
      this.setDevice('keys');
      if (e.button === 2) { if (this.mode === 'move') this.tap('alt'); return; }
      if (e.button !== 0) return;
      if (this.mode === 'talk') { this.onMenu?.('next'); return; }
      if (TAP.has(this.mode) || AIM.has(this.mode) || this.mode === 'fly') { if (AIM.has(this.mode)) this.point(e); this.capture_(surface, e); this.drag = { id: e.pointerId, hold: true }; this.press('act'); return; }
      if (!ROAM.has(this.mode)) return;
      if (this.locked) { this.drag = { id: e.pointerId, hold: true }; this.press('act'); return; }
      this.grab();
      this.capture_(surface, e);
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
    });
    surface.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      if (this.locked) { const k = T.lockRadPerPx; if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) this.addLook(e.movementX * k, e.movementY * k); return; }
      if (this.enabled && AIM.has(this.mode)) { this.point(e); return; }
      const d = this.drag; if (!d || d.hold || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      this.addLook(dx * T.mouseRadPerPx, dy * T.mouseRadPerPx);
    });
    const up = e => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.hold) this.held.delete('act'); else if (d.moved < 8 && e.type === 'pointerup' && this.enabled && this.mode === 'walk') { this.press('act'); this.held.delete('act'); }
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
  }
  point(e) { if (this.toField) this.aim = this.toField(e.clientX, e.clientY); }
  setMode(m) {
    if (m === this.mode) return;
    this.mode = m; this.clear(); this.aim = null;
    if (!ROAM.has(m)) this.release();
  }
  grab() {
    const s = this.surface; if (!this.opts.lock || !s.requestPointerLock || this.noLock || this.locked || !this.enabled || !ROAM.has(this.mode)) return;
    const no = () => { this.noLock = true; setTimeout(() => { this.noLock = false; }, 2000); };
    try { s.requestPointerLock()?.catch?.(no); } catch { no(); }
  }
  release() { if (this.locked && document.pointerLockElement) { this.freeing = true; document.exitPointerLock(); } }
  capture_(el, e) { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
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
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && (this.mode === 'talk' || this.mode === 'choose')) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
    if (!a) return;
    // buttons keep their native activation where the interface is a menu
    if ((this.mode === 'menu' || this.mode === 'choose' || (this.mode === 'talk' && e.target?.dataset?.pick !== undefined)) && e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
    if (this.mode === 'menu' && a !== 'pause' && a !== 'act') return;
    if ((this.mode === 'choose' || this.mode === 'talk') && ['up', 'down', 'left', 'right'].includes(a)) { if (e.code.startsWith('Arrow')) { e.preventDefault(); this.onMenu?.('focus', a === 'up' || a === 'left' ? -1 : 1); } return; }
    e.preventDefault();
    if (e.repeat) return;
    if (a === 'act' && (this.mode === 'talk' || this.mode === 'menu')) { this.onMenu?.('next'); return; }
    if (AIM.has(this.mode) && ['up', 'down', 'left', 'right'].includes(a)) this.aim = null;
    this.press(a);
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (a === 'act' && this.opts.toggleHold && this.holds) this.latch = !this.latch;
    this.held.add(a); this.edge.add(a);
  }
  clear() { this.held.clear(); this.edge.clear(); this.lx = this.ly = 0; this.drag = null; this.pick = -1; this.latch = false; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  get holds() { return this.mode === 'hold' || this.mode === 'move'; }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0); const [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 7: 'act', 1: 'alt', 2: 'sprint', 6: 'sprint', 3: 'give', 9: 'pause', 8: 'journal' };
    const held = new Set(), ui = !this.enabled || ['talk', 'menu', 'choose'].includes(this.mode);
    if (!ui) { if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1; }
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (ui) { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 ? 'next' : i === 3 && this.mode === 'talk' ? 'skip' : i === 2 ? 'give' : 'pad', i); continue; }
      const a = map[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled && !ui) { if (AIM.has(this.mode)) { if (rx || ry) { x = rx; y = ry; } if (x || y) this.aim = null; } else this.addLook(rx * T.stickRadPerS * dt, ry * T.stickRadPerS * 0.7 * dt); }
    this.pad = { x, y: -y, held };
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
    let mx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), mz = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    let sprint = this.isHeld('sprint');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; mz = this.touch.y; if (this.touch.far) sprint = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; mz = this.pad.y; }
    if (this.mode === 'fly' && this.opts.invertFly) mz = -mz;
    const E = this.edge, toggle = this.opts.toggleHold && this.holds;
    const s = { ...NO_INPUT, mx, mz, yaw, act: toggle ? this.latch : this.isHeld('act') || E.has('act'), actP: E.has('act'), altP: E.has('alt'), sprint, assist: this.device !== 'keys', pick: this.pick, aim: AIM.has(this.mode) ? this.aim : null };
    this.edge.clear(); this.pick = -1;
    return s;
  }
  tap(a) { this.edge.add(a); }

  // A surface that holds or taps the main action, and steers the reticle under a finger.
  bindHold(el) {
    let pid = null, t0 = 0, x0 = 0, y0 = 0, far = false;
    const off = () => { pid = null; this.touch.held.delete('act'); el.classList.remove('down'); };
    el.addEventListener('pointerdown', e => {
      if (!this.enabled || pid !== null) return; e.preventDefault();
      if (e.pointerType === 'touch') this.setDevice('touch'); else this.setDevice('keys');
      pid = e.pointerId; t0 = performance.now(); x0 = e.clientX; y0 = e.clientY; far = false; this.capture_(el, e); el.classList.add('down');
      if (AIM.has(this.mode)) this.point(e);
      if (this.mode === 'fire' && e.pointerType === 'touch') { this.press('act'); this.held.delete('act'); return; }
      if (this.mode === 'aim' && e.pointerType === 'touch') return; // a tap reaches, a drag steers
      this.touch.held.add('act'); this.press('act'); this.held.delete('act');
    });
    el.addEventListener('pointermove', e => {
      if (!this.enabled || !AIM.has(this.mode)) return;
      if (e.pointerId === pid || e.pointerType !== 'touch') { this.point(e); if (Math.hypot(e.clientX - x0, e.clientY - y0) > 14) far = true; }
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => {
      if (e.pointerId !== pid) return;
      if (t === 'pointerup' && this.mode === 'aim' && e.pointerType === 'touch' && !far && performance.now() - t0 < 400) this.tap('act');
      off();
    });
    el.addEventListener('click', e => { if (e.detail === 0 && this.enabled && pid === null) { this.press('act'); this.held.delete('act'); } });
    (this.resets ||= []).push(off);
  }
  // A separate button over that surface.
  bindButton(btn, a) {
    let pid = null;
    const off = () => { pid = null; this.touch.held.delete(a); btn.classList.remove('down'); };
    btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.enabled) return; if (e.pointerType === 'touch') this.setDevice('touch'); pid = e.pointerId; this.capture_(btn, e); btn.classList.add('down'); this.touch.held.add(a); this.press(a); this.held.delete(a); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
    btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.tap(a); });
    (this.resets ||= []).push(off);
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      this.touch.far = d > R * 1.4;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.08);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; this.capture_(zone, e);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    let lid = null, lx = 0, ly = 0;
    const lreset = () => { lid = null; };
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; this.capture_(lookZ, e); });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const dx = e.clientX - lx, dy = e.clientY - ly; this.addLook(dx * T.touchRadPerPx, dy * T.touchRadPerPx * 0.7); lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId === lid) lreset(); });
    const resets = (this.resets ||= []); resets.push(reset, lreset);
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; this.capture_(btn, e);
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a); this.held.delete(a);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(a); this.held.delete(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
