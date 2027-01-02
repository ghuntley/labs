// Keyboard, mouse, touch and gamepad folded into one input record.
import { F } from '../core/feel.js';
import { blankInput } from '../core/game.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['use', 'Interact / strike / continue'], ['tune', 'Tune / focus (hold)'],
  ['jump', 'Jump / dodge / rise'], ['run', 'Run'], ['down2', 'Descend'], ['lookL', 'Turn left'], ['lookR', 'Turn right'], ['aid', 'Lend will'], ['skip', 'Skip scene'], ['journal', 'Notebook'], ['pause', 'Pause']];
export const KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], use: ['KeyE', 'Enter'], tune: ['KeyF', 'KeyQ'],
  jump: ['Space'], run: ['ShiftLeft', 'ShiftRight'], down2: ['KeyC'], lookL: ['KeyZ'], lookR: ['KeyX'], aid: ['KeyG'], skip: ['KeyK'], journal: ['KeyJ', 'Tab'], pause: ['Escape', 'KeyP'] };
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
export function shapeStick(x, y) {
  const m = Math.hypot(x, y); if (m < F.stickDeadZone) return [0, 0];
  const k = Math.min(1, (m - F.stickDeadZone) / (1 - F.stickDeadZone)) ** F.stickCurve / m; return [x * k, y * k];
}
const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };

export class Input {
  constructor(surface, prefs) {
    this.prefs = prefs; this.on = false; this.mode = ''; this.held = new Set(); this.edge = new Set(); this.keys = new Set(); this.lx = this.ly = 0;
    this.stick = { x: 0, y: 0, far: false }; this.pad = null; this.prev = []; this.pickI = -1; this.dragY = 0;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => { this.keys.clear(); this.clear(); });
    this.attach(surface);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  find(code) { for (const a in this.prefs.keys) if (this.prefs.keys[a].includes(code)) return a; return null; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const f = this.capture; this.capture = null; f(e.code); return; }
    const a = this.find(e.code);
    if (a) { if (down) this.keys.add(a); else this.keys.delete(a); }
    if (!down) { if (a) this.held.delete(a); return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.on) { if (a === 'pause' && !e.repeat) this.menu?.('back'); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    this.setDevice('keys');
    const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code);
    if (n && (this.mode === 'choose' || this.mode === 'watch')) { if (!e.repeat) this.pickI = +n[1] - 1; return; }
    if (!a) return;
    if (this.mode === 'choose' || this.mode === 'menu') {
      if (a === 'up' || a === 'down') { e.preventDefault(); this.menu?.('nav', a === 'up' ? -1 : 1); return; }
      if (a === 'use' || a === 'jump') { e.preventDefault(); if (!e.repeat) this.menu?.('ok'); return; }
    }
    e.preventDefault(); if (e.repeat) return;
    this.press(a);
  }
  press(a) {
    if (a === 'pause' || a === 'journal' || a === 'aid') return this.menu?.(a);
    if (this.mode === 'talk' && (a === 'use' || a === 'jump')) a = 'next';
    this.held.add(a); this.edge.add(a);
  }
  release(a) { this.held.delete(a); if (a === 'use' || a === 'jump') this.held.delete('next'); }
  tap(a) { this.press(a); this.release(a); }
  // Keys still down when a scene comes back keep working.
  resume() { for (const a of this.keys) if (['up', 'down', 'left', 'right', 'run', 'tune'].includes(a)) this.held.add(a); }
  clear() { this.held.clear(); this.edge.clear(); this.lx = this.ly = 0; this.drag = null; this.pickI = -1; this.resets?.forEach(f => f()); }
  look(x, y) { const s = this.prefs.sens || 1; this.lx += x * s; this.ly += y * s * (this.prefs.invert ? -1 : 1); }

  attach(el) {
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('pointerdown', e => {
      if (!this.on) return;
      if (e.pointerType !== 'mouse') { this.setDevice('touch'); if (this.mode === 'talk' || this.mode === 'watch') this.tap(this.mode === 'talk' ? 'next' : 'use'); return; }
      this.setDevice('keys');
      if (this.mode === 'talk') return this.tap('next');
      if (this.mode === 'choose' || this.mode === 'menu') return;
      cap(el, e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, b: e.button };
      if (e.button === 2) { this.press('tune'); this.drag.a = 'tune'; }
      else if (this.mode === 'fixed') { this.press(this.primary || 'use'); this.drag.a = this.primary || 'use'; }
    });
    el.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      if (this.shaping) { this.dragY = Math.max(-1, Math.min(1, this.dragY - dy * 0.02)); return; }
      this.look(dx * F.lookRadPerPx, dy * F.lookRadPerPx);
    });
    const up = e => {
      const d = this.drag; if (!d || d.id !== e.pointerId) return; this.drag = null; this.dragY = 0;
      if (d.a) this.release(d.a); else if (e.type === 'pointerup' && d.moved < 6 && this.on) this.tap('use');
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up);
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lz = root.querySelector('#lookzone'), R = 55;
    let id = null, cx = 0, cy = 0;
    const reset = () => { id = null; this.stick = { x: 0, y: 0, far: false }; knob.style.transform = stick.style.transform = ''; stick.classList.remove('on'); };
    const mv = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); this.stick.far = d > R * 1.45;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const m = Math.min(1, d / R), k = m < 0.12 ? 0 : Math.min(1, (m - 0.12) / 0.6) / (d || 1);
      this.stick.x = (e.clientX - cx) * k; this.stick.y = -(e.clientY - cy) * k;
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.on) return; e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect(); stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); mv(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    let lid = null, px = 0, py = 0, moved = 0;
    lz.addEventListener('pointerdown', e => { if (lid !== null || !this.on) return; e.preventDefault(); this.setDevice('touch'); lid = e.pointerId; px = e.clientX; py = e.clientY; moved = 0; cap(lz, lid); });
    lz.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy); this.look(dx * F.touchLookRadPerPx, dy * F.touchLookRadPerPx * 0.7); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lz.addEventListener(t, e => { if (e.pointerId !== lid) return; lid = null; if (t === 'pointerup' && moved < 10 && this.on) this.tap('use'); });
    this.resets = [reset, () => { lid = null; }];
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; let pid = null, y0 = 0;
      const off = () => { if (pid !== null) { this.release(a); if (a === 'tune') this.dragY = 0; } pid = null; b.classList.remove('down'); };
      this.resets.push(off);
      b.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.on) return; this.setDevice('touch'); pid = e.pointerId; y0 = e.clientY; cap(b, pid); b.classList.add('down'); this.press(a); });
      // sliding the thumb on the Tune button shapes what is held
      b.addEventListener('pointermove', e => { if (e.pointerId === pid && a === 'tune') { const d = (y0 - e.clientY) / 60; this.dragY = Math.abs(d) < 0.2 ? 0 : Math.max(-1, Math.min(1, d)); } });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      b.addEventListener('click', e => { if (e.detail === 0 && this.on) this.tap(a); });
    }
  }

  poll(dt) {
    let gp = null; try { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const map = { 0: 'use', 1: 'jump', 2: 'tune', 7: 'tune', 6: 'down2', 5: 'run', 10: 'run', 3: 'skip', 9: 'pause', 8: 'journal', 12: 'aid' };
    for (let i = 0; i < 16; i++) {
      const on = !!gp.buttons[i]?.pressed, was = this.prev[i]; this.prev[i] = on;
      if (on === !!was) continue;
      if (!on) { if (map[i]) this.release(map[i]); continue; }
      this.setDevice('pad');
      if (!this.on || this.mode === 'choose' || this.mode === 'menu') { if (i === 12 || i === 13) this.menu?.('nav', i === 12 ? -1 : 1); else if (i === 0) this.menu?.('ok'); else if (i === 1 || i === 9) this.menu?.(this.on ? 'pause' : 'back'); continue; }
      if (map[i]) this.press(map[i]);
    }
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.on) this.look(rx * 2.6 * dt, ry * 1.8 * dt);
    this.pad = { x, y: -y };
  }
  rumble(s, ms) {
    if (!this.prefs.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  read(dt) {
    const i = blankInput(), h = a => this.held.has(a), E = this.edge;
    i.mx = (h('right') ? 1 : 0) - (h('left') ? 1 : 0); i.my = (h('up') ? 1 : 0) - (h('down') ? 1 : 0);
    i.run = h('run');
    if (this.stick.x || this.stick.y) {
      i.mx = this.stick.x; i.my = this.stick.y; i.run = this.stick.far;
      if (this.mode === 'drive') { const m = Math.hypot(i.mx, i.my); i.my = i.my < -0.3 && -i.my > Math.abs(i.mx) ? -1 : Math.min(1, 0.4 + m); }
    }
    if (this.pad && (this.pad.x || this.pad.y)) { i.mx = this.pad.x; i.my = this.pad.y; }
    i.lx = this.lx + ((h('lookR') ? 1 : 0) - (h('lookL') ? 1 : 0)) * 2.2 * dt; i.ly = this.ly; this.lx = this.ly = 0;
    i.use = h('use'); i.useP = E.has('use'); i.tune = h('tune'); i.tuneP = E.has('tune'); i.jump = h('jump'); i.jumpP = E.has('jump');
    i.up = this.shaping ? (this.dragY || (h('jump') ? 1 : h('down2') ? -1 : 0)) : h('down2') ? -1 : 0;
    if (this.shaping && i.up) { i.jump = i.jumpP = false; }
    i.next = E.has('next'); i.skip = E.has('skip'); i.pick = this.pickI; this.pickI = -1;
    E.clear();
    return i;
  }
}
