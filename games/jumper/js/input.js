// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T, FEEL } from './tuning.js';
import { NO_INPUT } from './sim.js';

export const ACTIONS = [['left', 'Left'], ['right', 'Right'], ['up', 'Aim up / stairs up'], ['down', 'Aim down / stairs down'], ['jump', 'Jump'], ['act', 'Act'], ['recall', 'Recall a place'],
  ['walk', 'Walk slowly'], ['give', 'Lend focus'], ['skip', 'Skip dialogue'], ['journal', 'Journal'], ['pause', 'Pause']];
export const DEFAULT_KEYS = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  jump: ['Space'], act: ['KeyE', 'Enter'], recall: ['KeyR', 'KeyF'], walk: ['ShiftLeft', 'ShiftRight'],
  give: ['KeyG'], skip: ['KeyX'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'journal', 'give', 'skip']);
const HOLDABLE = ['act', 'recall', 'jump'];

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = '';
    this.held = new Set(); this.edge = new Set(); this.latch = new Set(); this.order = [];
    this.aimAt = null; this.hover = null; this.site = -1; this.ptr = null; this.padAim = null;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.resets = [];
    // what a press on the world means right now: 'aim', or the name of an action to hold
    this.point = 'aim'; this.holdable = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    surface.addEventListener('pointerdown', e => this.down(surface, e));
    surface.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { this.hover = { x: e.clientX, y: e.clientY }; this.padAim = null; } });
    surface.addEventListener('pointerleave', () => { this.hover = null; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.up(e));
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  capture_(el, e) { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
  setDevice(d) { if (d !== this.device) { this.device = d; if (d !== 'keys') this.hover = null; this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }

  down(el, e) {
    if (e.pointerType === 'touch') this.setDevice('touch'); else this.setDevice('keys');
    if (!this.enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (this.mode === 'talk') { this.onMenu?.('next'); return; }
    if (this.mode !== 'play' || this.ptr) return;
    this.capture_(el, e); this.poke(e);
  }
  // Answer on the press itself.
  poke(e) {
    const a = this.point === 'aim' ? 'jump' : this.point;
    this.ptr = { id: e.pointerId, a };
    if (this.point === 'aim') { this.aimAt = { x: e.clientX, y: e.clientY }; this.hover = e.pointerType === 'mouse' ? { ...this.aimAt } : null; }
    else this.press(a, this.touch.held);
  }
  up(e) { const p = this.ptr; if (!p || e.pointerId !== p.id) return; this.ptr = null; this.touch.held.delete(p.a); }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) { this.held.delete(a); this.order = this.order.filter(o => o !== a); } return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
    if (n && !a) {
      if (this.mode === 'choice') { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); }
      else if (this.mode === 'play' && !e.repeat) this.site = +n[1] - 1;
      return;
    }
    if (!a) return;
    const go = a === 'act' || a === 'jump';
    if ((this.mode === 'menu' || this.mode === 'choice') && e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
    if (this.mode === 'menu' && a !== 'pause' && !go) return;
    if (['up', 'down', 'left', 'right'].includes(a) && this.mode !== 'play') {
      if (this.mode === 'choice') { e.preventDefault(); this.onMenu?.('focus', a === 'up' || a === 'left' ? -1 : 1); }
      return;
    }
    e.preventDefault();
    if (e.repeat) return;
    if (go && this.mode !== 'play') { this.onMenu?.('next'); return; }
    if (this.mode !== 'play' && !MENU.has(a)) return;
    this.hover = null;
    this.press(a, this.held);
    if (a === 'left' || a === 'right') this.order = [...this.order.filter(o => o !== a), a];
  }
  press(a, set = this.held) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (this.opts.toggleHold && this.holdable && HOLDABLE.includes(a)) { if (this.latch.has(a)) this.latch.delete(a); else this.latch.add(a); }
    set.add(a); this.edge.add(a);
  }
  tap(a) { this.edge.add(a); if (this.opts.toggleHold && this.holdable) this.latch.add(a); }
  clear() { this.held.clear(); this.edge.clear(); this.latch.clear(); this.order = []; this.aimAt = null; this.site = -1; this.ptr = null; this.padAim = null; this.touch.held.clear(); this.touch.x = this.touch.y = 0; for (const r of this.resets) r(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || this.latch.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0); const [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const map = { 0: 'jump', 2: 'act', 1: 'recall', 7: 'recall', 6: 'walk', 3: 'give', 9: 'pause', 8: 'journal' };
    const held = new Set(), ui = !this.enabled || this.mode !== 'play';
    if (!ui) { if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1; }
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (ui) { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 && this.mode !== 'choice' ? 'next' : i === 3 && this.mode === 'talk' ? 'skip' : 'pad', i); continue; }
      if (i === 4 || i === 5) { if (hit) this.onMenu?.('site', i === 5 ? 1 : -1); continue; }
      const a = map[i]; if (!a) continue;
      if (a === 'jump' && this.padAim && this.point === 'aim') { if (hit) { this.padJump = { ...this.padAim }; this.padAim = null; } continue; }
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (!ui && (rx || ry)) { this.padAim ||= { x: 0, y: 1 }; this.padAim.x += rx * T.padAimMps * dt; this.padAim.y -= ry * T.padAimMps * dt; const d = Math.hypot(this.padAim.x, this.padAim.y), m = T.jumpRangeM * 1.3; if (d > m) { this.padAim.x *= m / d; this.padAim.y *= m / d; } }
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble || !FEEL.haptics) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  axes() {
    const last = this.order.filter(o => this.held.has(o)).at(-1);
    let mx = last ? (last === 'right' ? 1 : -1) : 0, my = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    if (this.touch.x || this.touch.y) { mx = this.touch.x; my = this.touch.y; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; my = this.pad.y; }
    return [mx, my];
  }
  // Once per simulation step. `toWorld` turns a screen point into a point on the plane of play.
  read(toWorld, p) {
    const [mx, my] = this.axes(), E = this.edge;
    const aim = this.aimAt ? toWorld(this.aimAt.x, this.aimAt.y) : this.padJump ? { x: p.x + this.padJump.x, y: p.y + this.padJump.y } : null;
    const s = { ...NO_INPUT, mx, my, jump: E.has('jump'), aim, act: E.has('act'), actHeld: this.isHeld('act'), recall: this.isHeld('recall'), recallP: E.has('recall'), jumpHeld: this.isHeld('jump'), site: this.site, walk: this.isHeld('walk') };
    E.clear(); this.aimAt = null; this.padJump = null; this.site = -1;
    return s;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    let id = null, cx = 0, cy = 0, t0 = 0, far = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); far = Math.max(far, d);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.15);
      if (Math.abs(this.touch.x) > 0.6) this.touch.x = Math.sign(this.touch.x);
    };
    zone.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      e.preventDefault(); this.setDevice('touch');
      if (id !== null) { if (!this.ptr && this.mode === 'play') { this.capture_(zone, e); this.poke(e); } return; }
      if (this.point !== 'aim' && this.rooted) { this.capture_(zone, e); if (!this.ptr) this.poke(e); return; }
      id = e.pointerId; cx = e.clientX; cy = e.clientY; t0 = performance.now(); far = 0; this.capture_(zone, e);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on');
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => {
      this.up(e);
      if (e.pointerId !== id) return;
      // a quick tap on this side is still a jump
      if (t === 'pointerup' && far < T.tapPx && performance.now() - t0 < T.tapS * 1000 && this.enabled && this.mode === 'play') { if (this.point === 'aim') this.aimAt = { x: cx, y: cy }; else this.tap(this.point); }
      reset();
    });
    this.resets.push(reset);
    const world = root.querySelector('#aimzone');
    world.addEventListener('pointerdown', e => { e.preventDefault(); this.down(world, e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) world.addEventListener(t, e => this.up(e));
    for (const btn of root.querySelectorAll('[data-act]')) {
      const a = btn.dataset.act; let pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      this.resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; this.capture_(btn, e);
        btn.setAttribute('aria-pressed', 'true'); this.press(a, this.touch.held);
      });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.tap(a); });
    }
  }
}
