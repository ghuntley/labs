// Keyboard, mouse, gamepad and touch, folded into one frame of intent.
import { T } from '../core/tuning.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['a', 'Act / fire / land the line'], ['b', 'Dodge / second action'], ['c', 'Special / third action'], ['n', 'Next line'], ['skip', 'Skip scene (hold)'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['cheer', 'Cheer the audience'], ['pause', 'Pause']];
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], a: ['Space', 'KeyE', 'KeyJ'], b: ['ShiftLeft', 'KeyK', 'KeyF'], c: ['KeyQ', 'KeyL', 'KeyR'], n: ['Enter'], skip: ['KeyX'], lookL: ['KeyZ'], lookR: ['KeyC'], cheer: ['KeyG'], pause: ['Escape', 'KeyP'] };
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', Escape: 'Esc', ControlLeft: 'Ctrl' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit|Numpad)/, ''));
export const PAD = { a: 'A', b: 'B', c: 'X', n: 'A', skip: 'Y', cheer: 'RB', pause: 'Start' };
const shape = (x, y, dz = 0.15) => { const m = Math.hypot(x, y); if (m <= dz) return [0, 0]; const k = Math.min(1, (m - dz) / (1 - dz)) / m; return [x * k, y * k]; };
const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };

export class Controls {
  constructor(surface, opts) {
    this.s = surface; this.opts = opts; this.on = false; this.mode = {}; this.held = new Set(); this.edge = new Set(); this.touch = { x: 0, y: 0, held: new Set() };
    this.lx = this.ly = 0; this.ax = this.ay = 0; this.pick = -1; this.tap = null; this.mouse = false; this.skipT = 0; this.prev = []; this.padHeld = new Set();
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => this.pdown(e)); surface.addEventListener('pointermove', e => this.pmove(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.pup(e));
  }
  label(b) { return this.device === 'pad' ? PAD[b] : this.device === 'touch' ? '' : keyName(this.opts.keys[b]?.[0]); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  find(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
    const a = this.find(e.code);
    if (!down) { if (a) this.held.delete(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea') && !(e.code === 'Escape' && !this.on && !e.target.closest('dialog'))) return;
    if (!this.on) { if (e.code === 'Escape' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const d = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (d && this.mode.picks) { e.preventDefault(); if (!e.repeat) this.pick = this.mode.picks(d[1]); return; }
    if (!a) return;
    e.preventDefault(); if (e.repeat) return;
    if ('updownleftright'.includes(a) && a.length > 1) this.mouse = false;
    this.press(a);
  }
  press(a) {
    if (a === 'pause' || a === 'cheer') { this.onMenu?.(a); return; }
    this.held.add(a); this.edge.add(a);
  }
  tapBtn(a) { this.edge.add(a); }
  clear() { this.held.clear(); this.edge.clear(); this.lx = this.ly = 0; this.drag = null; this.pick = -1; this.tap = null; this.skipT = 0; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || this.padHeld.has(a); }
  look(x, y) { const k = this.opts.sens || 1; this.lx += x * k; this.ly += y * k * (this.opts.invert ? -1 : 1); }
  aimAt(e) { const r = this.s.getBoundingClientRect(); this.ax = (e.clientX - r.left) / r.width * 2 - 1; this.ay = 1 - (e.clientY - r.top) / r.height * 2; }

  pdown(e) {
    if (!this.on) return;
    const touch = e.pointerType === 'touch'; this.setDevice(touch ? 'touch' : 'keys');
    if (this.drag) return;
    cap(this.s, e.pointerId); this.aimAt(e);
    const M = this.mode, b = e.button === 2 ? 'b' : 'a';
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, b, touch };
    if (M.aim) { this.mouse = true; this.drag.sent = true; this.press(b); }
    else if (M.tapNow) { this.drag.sent = true; this.press(M.tapBtn || 'a'); this.drag.b = M.tapBtn || 'a'; }
    else if (M.fight && !touch) { this.drag.sent = true; this.press(b); }
  }
  pmove(e) {
    if (!this.on) return;
    const d = this.drag;
    if (this.mode.aim && (e.pointerType !== 'touch' || d)) { this.aimAt(e); this.mouse = true; }
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
    if (!this.mode.aim) { const k = d.touch ? T.touchRadPerPx : T.mouseRadPerPx; this.look(dx * k, dy * k * 0.8); }
  }
  pup(e) {
    const d = this.drag; if (!d || d.id !== e.pointerId) return; this.drag = null;
    if (d.sent) this.held.delete(d.b);
    else if (d.moved < 10 && e.type === 'pointerup' && this.on) { this.tap = { x: this.ax, y: this.ay }; if (this.mode.talk) this.tapBtn('n'); else if (!d.touch) this.tapBtn(d.b); }
    if (d.touch && this.mode.aim) this.mouse = false;
  }

  pad(dt) {
    let gp = null; try { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; this.padHeld.clear(); this.px = this.py = 0; if (!gp) return;
    const [x, y] = shape(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shape(gp.axes[2] || 0, gp.axes[3] || 0), on = i => !!gp.buttons[i]?.pressed;
    const map = { 0: 'a', 7: 'a', 1: 'b', 2: 'c', 6: 'b', 3: 'skip', 5: 'cheer', 9: 'pause' };
    for (let i = 0; i < 17; i++) {
      const v = on(i), hit = v && !this.prev[i]; this.prev[i] = v; if (!v) continue;
      if (hit) { this.setDevice('pad'); this.mouse = false; }
      if (!this.on) { if (hit) this.onMenu?.('pad', i); continue; }
      const a = map[i]; if (!a) continue;
      if (a === 'pause' || a === 'cheer') { if (hit) this.onMenu?.(a); continue; }
      this.padHeld.add(a); if (hit) this.edge.add(a);
    }
    this.px = x || (on(15) ? 1 : 0) - (on(14) ? 1 : 0); this.py = -y || (on(12) ? 1 : 0) - (on(13) ? 1 : 0);
    if (x || y || rx || ry) { this.setDevice('pad'); this.mouse = false; }
    if (this.on) { if (this.mode.aim && (rx || ry)) { this.px = rx; this.py = -ry; } else this.look(rx * T.camTurnPerS * dt, ry * T.camTurnPerS * 0.7 * dt); }
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }

  // Once per frame, before stepping.
  frame(dt) {
    this.pad(dt);
    if (this.mode.talk && this.isHeld('skip')) { this.skipT += dt; if (this.skipT >= T.skipHoldS) { this.skipNow = true; this.skipT = -99; } } else if (!this.isHeld('skip')) this.skipT = 0;
    this.lx += ((this.held.has('lookR') ? 1 : 0) - (this.held.has('lookL') ? 1 : 0)) * T.camTurnPerS * dt;
  }
  read() {
    let x = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), y = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    if (x && y) { x *= 0.7071; y *= 0.7071; }
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; this.mouse = false; }
    if (this.px || this.py) { x = this.px; y = this.py; }
    if (this.mode.fly && this.opts.invertFly) y = -y;
    const down = {}, hit = {};
    for (const b of ['a', 'b', 'c', 'n']) { down[b] = this.isHeld(b); hit[b] = this.edge.has(b); }
    if (hit.n && this.mode.nIsA) hit.a = true;
    const r = { x, y, lx: this.lx, ly: this.ly, ax: this.ax, ay: this.ay, pointer: this.mouse && !!this.mode.aim, down, hit, pick: this.pick, tap: this.tap, device: this.device, skip: this.skipNow };
    this.edge.clear(); this.lx = this.ly = 0; this.pick = -1; this.tap = null; this.skipNow = false;
    return r;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, R = T.touchStickPx;
    let id = null, cx = 0, cy = 0;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => { let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; [this.touch.x, this.touch.y] = shape(dx / R, -dy / R, 0.1); };
    zone.addEventListener('pointerdown', e => { if (id !== null || !this.on) return; e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id); stick.style.transform = ''; const r = stick.getBoundingClientRect(); stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    const resets = [reset];
    for (const btn of root.querySelectorAll('[data-btn]')) resets.push(this.bindButton(btn, () => btn.dataset.btn));
    this.resetTouch = () => resets.forEach(f => f());
  }
  // A button that acts on press, for touch and mouse alike.
  bindButton(btn, which) {
    let pid = null, a = null, lx = 0, ly = 0;
    const off = () => { if (a) this.touch.held.delete(a); pid = a = null; btn.classList.remove('down'); };
    btn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.on) return; if (e.pointerType === 'touch') this.setDevice('touch'); pid = e.pointerId; a = which(); lx = e.clientX; ly = e.clientY; cap(btn, pid); this.touch.held.add(a); this.edge.add(a); btn.classList.add('down'); });
    btn.addEventListener('pointermove', e => { if (e.pointerId === pid && this.mode.look) { this.look((e.clientX - lx) * T.touchRadPerPx, (e.clientY - ly) * T.touchRadPerPx * 0.7); lx = e.clientX; ly = e.clientY; } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
    btn.addEventListener('click', e => { if (e.detail === 0 && this.on) this.tapBtn(which()); });
    return off;
  }
}
