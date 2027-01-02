// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';
import { isHandheld } from '../core/device.js';

export const ACTIONS = [['up', 'Move forward'], ['down', 'Move back'], ['left', 'Move left'], ['right', 'Move right'], ['act', 'Study / continue'], ['sprint', 'Sprint / sneak'], ['dash', 'Dash'],
  ['p1', 'First power'], ['p2', 'Second power'], ['camL', 'Turn camera left'], ['camR', 'Turn camera right'], ['emote', 'Signal travellers'], ['journal', 'Journal'], ['voice', 'Stop or replay voice'], ['pause', 'Pause']];
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], act: ['KeyE', 'Enter'], sprint: ['ShiftLeft', 'ShiftRight'], dash: ['Space'],
  p1: ['KeyQ'], p2: ['KeyR'], camL: ['KeyZ'], camR: ['KeyC'], emote: ['KeyG'], journal: ['KeyJ', 'Tab'], voice: ['KeyV'], pause: ['Escape', 'KeyP'] };
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit|Numpad)/, ''));
const PADN = { act: 'A', dash: 'B', p1: 'X', p2: 'Y', sprint: 'RT', emote: 'R3', journal: 'Back', pause: 'Start' };

export function shapeStick(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.held = new Map(); this.order = 0; this.edge = {}; this.look = [0, 0]; this.zoom = 0;
    this.touch = { x: 0, y: 0, sprint: false }; this.padPrev = []; this.latch = false;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.device = coarse || (isHandheld({ ua: navigator.userAgent, platform: navigator.platform, touchPoints: navigator.maxTouchPoints }) && !matchMedia('(pointer: fine)').matches) ? 'touch' : 'keys';
    // A finger anywhere brings up the touch controls; a mouse puts them away.
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') this.setDevice('touch'); else if (e.pointerType === 'mouse' && this.device === 'touch' && e.isTrusted && !coarse) this.setDevice('keys'); }, true);
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    let drag = null;
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled) return; drag = { x: e.clientX, y: e.clientY, d: 0 }; try { surface.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    });
    surface.addEventListener('pointermove', e => { if (!drag || e.pointerType === 'touch') return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.d += Math.abs(dx) + Math.abs(dy); this.turn(dx * T.mouseSens, dy * T.mouseSens); });
    surface.addEventListener('pointerup', e => { if (drag && drag.d < 6 && this.enabled && e.button === 0) this.onTap?.(e.clientX, e.clientY); drag = null; });
    surface.addEventListener('pointercancel', () => { drag = null; });
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom += Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  turn(dx, dy) { const s = this.opts.sens || 1; this.look[0] += dx * s; this.look[1] += dy * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  label(a) { return this.device === 'pad' ? PADN[a] || '' : keyName(this.opts.keys[a]?.[0]); }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  key(e, down) {
    if (!e.code) return;
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.held.delete(a); return; }
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey || this.blocked?.()) return;
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    this.setDevice('keys');
    // the interface gets first refusal (answers, boards, continue)
    if (!e.repeat && this.onKey?.(e.code, a)) { e.preventDefault(); return; }
    if (e.repeat && this.swallow?.(e.code, a)) { e.preventDefault(); return; }
    if (!a) return;
    if (e.code === 'Enter' && e.target instanceof HTMLButtonElement) return;
    e.preventDefault(); if (e.repeat) return;
    this.press(a);
  }
  press(a) {
    if (a === 'pause') { this.onPause?.(); return; }
    if (a === 'emote' || a === 'journal' || a === 'voice') { this.onUi?.(a); return; }
    this.held.set(a, ++this.order); this.edge[a] = true;
    if (a === 'sprint' && this.opts.toggleSprint) this.latch = !this.latch;
  }
  clear() { this.held.clear(); this.edge = {}; this.touch.x = this.touch.y = 0; this.touch.sprint = false; this.latch = false; this.look = [0, 0]; this.resetTouch?.(); }
  axis(n, p) { const a = this.held.get(n) || 0, b = this.held.get(p) || 0; return a === b ? 0 : b > a ? 1 : -1; }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    const [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0), [cx, cy] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'act', 1: 'dash', 2: 'p1', 3: 'p2', 9: 'pause', 8: 'journal', 11: 'emote', 4: 'p1', 5: 'p2' };
    for (let i = 0; i < 16; i++) {
      const on = b(i);
      if (on && !this.padPrev[i]) { this.setDevice('pad'); if (!this.onPad?.(i)) { if (this.enabled && map[i]) { this.press(map[i]); this.held.delete(map[i]); } } }
      this.padPrev[i] = on;
    }
    if (x || y || cx || cy) this.setDevice('pad');
    if (this.enabled) this.turn(cx * T.camTurnRate * dt, cy * T.camTurnRate * 0.6 * dt);
    this.pad = { x: x || (b(15) - b(14)), y: -y || (b(12) - b(13)), sprint: b(7) || b(6) || b(10) };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  takeLook(dt) { const l = this.look; l[0] += this.axis('camL', 'camR') * T.camTurnRate * dt; this.look = [0, 0]; return l; }
  // Screen-space intent: x right, y forward.
  read() {
    let x = this.axis('left', 'right'), y = this.axis('down', 'up');
    if (this.touch.x || this.touch.y) { x = this.touch.x; y = this.touch.y; }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    const sprint = (this.opts.toggleSprint && this.device !== 'touch' ? this.latch : this.held.has('sprint')) || this.touch.sprint || !!this.pad?.sprint;
    const e = this.edge; this.edge = {};
    return { x, y, sprint, act: !!e.act, dash: !!e.dash, p1: !!e.p1, p2: !!e.p2 };
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookz = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0, lid = null, lx = 0, ly = 0, ld = 0, ox = 0, oy = 0, moved = 0; const R = 56;
    const place = () => { const z = zone.getBoundingClientRect(); stick.style.left = cx - z.left + 'px'; stick.style.top = cy - z.top + 'px'; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.sprint = false; knob.style.transform = ''; stick.style.left = stick.style.top = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); moved = Math.max(moved, Math.hypot(e.clientX - ox, e.clientY - oy));
      this.touch.sprint = d > R * 1.5;
      if (d > R * 1.8) { cx += dx * (1 - R * 1.8 / d); cy += dy * (1 - R * 1.8 / d); place(); }
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; stick.classList.toggle('run', this.touch.sprint);
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1, 1.1);
    };
    const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => { if (id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = ox = e.clientX; cy = oy = e.clientY; moved = 0; cap(zone, e); stick.classList.add('on'); place(); move(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    zone.addEventListener('pointerup', e => { if (e.pointerId === id) { const tap = moved < 10; reset(); if (tap) this.onTap?.(e.clientX, e.clientY); } });
    for (const t of ['pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    lookz.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; ld = 0; cap(lookz, e); });
    lookz.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; ld += Math.abs(dx) + Math.abs(dy); this.turn(dx * T.touchSens, dy * T.touchSens); });
    lookz.addEventListener('pointerup', e => { if (e.pointerId === lid) { lid = null; if (ld < 10) this.onTap?.(e.clientX, e.clientY); } });
    for (const t of ['pointercancel', 'lostpointercapture']) lookz.addEventListener(t, e => { if (e.pointerId === lid) lid = null; });
    const resets = [reset, () => { lid = null; }];
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; btn.classList.remove('down'); if (a === 'sprint') this.held.delete(a); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; this.padAt = performance.now(); this.setDevice('touch'); pid = e.pointerId; cap(btn, e); btn.classList.add('down'); if (this.onKey?.(null, a)) return;
        if (a === 'sprint') { const on = !this.held.has(a); if (on) this.held.set(a, ++this.order); else this.held.delete(a); btn.classList.toggle('down', on); btn.setAttribute('aria-pressed', String(on)); return; } // one tap on, one tap off
        this.press(a); this.held.delete(a); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) { this.padAt = performance.now(); if (a === 'sprint') pid = null; else off(); } });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled && !this.onKey?.(null, a)) { if (a === 'sprint') { if (this.held.has(a)) off(); else { this.held.set(a, ++this.order); btn.classList.add('down'); } return; } this.press(a); this.held.delete(a); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
