// Keyboard, mouse, gamepad and touch, folded into the game's Input.
import { KEYS, PAD, ACTIONS } from '../core/input.js';
import { TUNE } from '../core/tuning.js';
import { KNACKS } from '../core/catalog.js';

const PAD_NAMES = { use: 'A', back: 'B', alt: 'X', swap: 'Y', clue: 'LB', run: 'RT', board: 'View', skip: 'RB', cheer: 'LT', move: 'L stick' };
const BTN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→'];
const pretty = c => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab', Backspace: 'Bksp' }[c] || c.replace(/^(Key|Digit)/, ''));
export { pretty, BTN };

export class Controls {
  constructor(surface, pad, o = {}) {
    this.surface = surface; this.padEl = pad; this.o = o;
    this.keys = { ...KEYS, ...(o.keys || {}) }; this.padMap = { ...PAD }; this.toggleRun = false; this.runOn = false; this.down = new Set(); this.order = [];
    this.g = null; this.enabled = false; this.stick = { x: 0, y: 0, id: null }; this.look = { x: 0, y: 0 }; this.drag = null;
    this.sens = 1; this.invert = false; this.padPrev = []; this.queue = [];
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.release());
    surface.addEventListener('pointerdown', e => this.pdown(e));
    surface.addEventListener('pointermove', e => this.pmove(e));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, e => this.pup(e));
    surface.addEventListener('contextmenu', e => e.preventDefault());
    this.bindStick();
  }
  attach(g) { this.g = g; this.release(); g.input.device = this.device; g.input.namer = a => this.name(a); }
  setDevice(d) { if (this.device === d) return; this.device = d; if (this.g) this.g.input.device = d; this.o.onDevice?.(d); }
  name(a) {
    if (this.device === 'pad') return BTN[this.padMap[a]] || PAD_NAMES[a] || a;
    if (this.device === 'touch') return a === 'move' ? 'the stick' : this.g?.ui.labels?.[a] || (a === 'clue' && KNACKS[this.g?.me?.who]?.label) || { use: 'Use', alt: 'Alt', back: 'Back', swap: 'Swap', clue: 'Knack', run: 'Run', board: 'Board', skip: 'Skip', cheer: 'Back up' }[a];
    if (a === 'move') return ['up', 'left', 'down', 'right'].map(k => pretty(this.keys[k][0])).join('');
    return pretty(this.keys[a]?.[0] || a);
  }
  actionFor(code) { for (const a in this.keys) if (this.keys[a].includes(code)) return a; return null; }
  key(e, on) {
    if (e.composedPath().some(n => n.matches?.('input,textarea,select'))) return;
    if (!on) { const a = this.actionFor(e.code); if (a) { this.down.delete(a); this.order = this.order.filter(k => k !== a); if (ACTIONS.includes(a) && !(a === 'run' && this.toggleRun)) this.g?.input.release(a); } return; }
    if (this.o.onKey?.(e)) { e.preventDefault(); return; }
    if (!this.enabled || !this.g || e.metaKey || e.ctrlKey) return;
    this.setDevice('keys');
    const g = this.g, n = /^(Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && g.ui.menu) { g.input.pick = +n[2] - 1; e.preventDefault(); return; }
    const a = this.actionFor(e.code); if (!a) return;
    if (g.ui.menu && this.o.menuKey?.(a, e)) { e.preventDefault(); return; }
    e.preventDefault();
    if (e.repeat) return;
    if (a === 'board') { this.o.onBoard?.(); return; }
    if (a === 'cheer') { this.o.onCheer?.(); return; }
    if (a === 'run' && this.toggleRun) { this.runOn = !this.runOn; return; }
    this.down.add(a); this.order = this.order.filter(k => k !== a); this.order.push(a);
    if (ACTIONS.includes(a)) g.input.press(a);
  }
  release() { this.down.clear(); this.order = []; this.stick.x = this.stick.y = 0; this.stick.id = null; this.drag = null; this.look.x = this.look.y = 0; this.g?.input.clear(); this.drawStick(); for (const b of this.padEl?.querySelectorAll('.on') || []) b.classList.remove('on'); }

  norm(e) { const r = this.surface.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }; }
  pdown(e) {
    if (!this.enabled || !this.g) return;
    this.setDevice(e.pointerType === 'mouse' ? 'keys' : 'touch');
    const g = this.g, p = this.norm(e);
    // In free roam a touch on the left part of the screen summons the stick.
    if (e.pointerType !== 'mouse' && this.stick.id === null && this.wantsStick() && p.x < -0.1 && p.y < 0.3) { this.grabStick(e, this.surface); return; }
    if (this.drag) return;
    try { this.surface.setPointerCapture(e.pointerId); } catch {}
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: 0, button: e.button };
    Object.assign(g.input.aim, p, { on: true });
    const s = g.ui.game;
    if (s?.def.pointer) { g.input.point = p; if (s.def.pointer === 'hold') { this.drag.act = s.def.buttons?.[0] || 'use'; g.input.press(this.drag.act); } this.drag.used = true; }
    else if (e.button === 0 && !g.ui.menu) {
      // Pressing anywhere works a prompt or a one-button game at once, and can be held.
      const q = g.ui.cue, act = q ? q.action : s && s.def.tap !== false && !s.def.walk && (!g.ui.stick || s.def.tap) && g.ui.buttons?.length === 1 ? g.ui.buttons[0] : null;
      if (act) { this.drag.act = act; this.drag.used = true; g.input.press(act); }
    }
  }
  pmove(e) {
    if (!this.g) return;
    if (this.stick.id === e.pointerId && this.stick.el === this.surface) return this.moveStick(e);
    if (e.pointerType === 'mouse' || this.drag) Object.assign(this.g.input.aim, this.norm(e), { on: true });
    const d = this.drag; if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
    if (d.used) return;
    const k = TUNE.camRadPerPx * this.sens * (e.pointerType === 'mouse' ? 1 : 1.5);
    this.look.x += dx * k; this.look.y += dy * k * (this.invert ? -1 : 1);
  }
  pup(e) {
    if (this.stick.id === e.pointerId && this.stick.el === this.surface) return this.dropStick();
    const d = this.drag; if (!d || d.id !== e.pointerId || !this.g) return;
    this.drag = null; const g = this.g;
    if (d.act) g.input.release(d.act);
    if (e.pointerType !== 'mouse') g.input.aim.on = false;
    if (e.type !== 'pointerup' || d.used || d.moved > 12) return;
    g.input.point = this.norm(e);
    if (g.cine || g.ui.prompt || g.ui.cue || (g.ui.game && g.ui.game.def.tap !== false && g.ui.buttons?.length)) g.input.tap(d.button === 2 ? 'alt' : g.ui.cue?.action || (g.ui.game ? g.ui.buttons[0] : 'use'));
    else this.o.onTap?.(g.input.point);
  }
  wantsStick() { const g = this.g; return g && !g.ui.menu && ((g.free && !g.ui.game) || (g.ui.game && g.ui.stick)); }

  bindStick() {
    const el = this.stickEl = this.padEl?.querySelector('.stick'); if (!el) return;
    el.addEventListener('pointerdown', e => { e.preventDefault(); this.setDevice('touch'); this.grabStick(e, el); });
    el.addEventListener('pointermove', e => { if (e.pointerId === this.stick.id) this.moveStick(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === this.stick.id) this.dropStick(); });
  }
  grabStick(e, el) {
    try { el.setPointerCapture(e.pointerId); } catch {}
    const r = this.stickEl.getBoundingClientRect(), own = el === this.stickEl;
    Object.assign(this.stick, { id: e.pointerId, el, cx: own ? r.left + r.width / 2 : e.clientX, cy: own ? r.top + r.height / 2 : e.clientY, R: Math.max(40, r.width / 2 || 56) });
    this.moveStick(e);
  }
  moveStick(e) { const s = this.stick; let x = (e.clientX - s.cx) / s.R, y = (s.cy - e.clientY) / s.R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } s.x = x; s.y = y; s.far = l > 1.5; this.drawStick(); }
  dropStick() { Object.assign(this.stick, { id: null, x: 0, y: 0, far: false }); if (this.g) this.g.input.held.run = this.down.has('run'); this.drawStick(); }
  drawStick() { const k = this.stickEl?.firstElementChild; if (k) k.style.transform = `translate(${this.stick.x * 36}px, ${-this.stick.y * 36}px)`; }
  // Wire an on-screen button to an action.
  button(b, a) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); this.setDevice(e.pointerType === 'mouse' ? this.device : 'touch'); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); if (a === 'board') this.o.onBoard?.(); else if (a === 'cheer') this.o.onCheer?.(); else if (a === 'skip') this.g?.skip(); else this.g?.input.press(b.dataset.act || a); });
    const up = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); this.g?.input.release(b.dataset.act || a); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    b.addEventListener('click', e => { if (e.detail === 0 && this.g) { if (a === 'board') this.o.onBoard?.(); else if (a === 'cheer') this.o.onCheer?.(); else this.g.input.tap(b.dataset.act || a); } });
  }

  // Called before each simulation step.
  poll(dt) {
    const g = this.g; if (!g || !this.enabled || g.auto) return;
    const inp = g.input, last = (p, n) => { for (let i = this.order.length - 1; i >= 0; i--) { if (this.order[i] === p) return 1; if (this.order[i] === n) return -1; } return 0; };
    let x = last('right', 'left'), y = last('up', 'down');
    const shape = (sx, sy) => { const l = Math.hypot(sx, sy); if (l < TUNE.stickDeadZone) return [0, 0]; const k = Math.min(1, (l - TUNE.stickDeadZone) / (1 - TUNE.stickDeadZone)) ** TUNE.stickCurve / l; return [sx * k, sy * k]; };
    if (this.stick.id !== null) { [x, y] = shape(this.stick.x, this.stick.y); if (g.free) inp.held.run = !!this.stick.far; }
    let lx = this.look.x, ly = this.look.y; this.look.x = this.look.y = 0;
    lx += last('turnR', 'turnL') * 2.4 * dt;
    if (this.toggleRun) inp.held.run = this.runOn;
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.mapping === 'standard');
    let py = 0;
    if (pad) {
      let px; [px, py] = shape(pad.axes[0], -pad.axes[1]); const [rx, ry] = shape(pad.axes[2], pad.axes[3]);
      if (px || py) { x = px; y = py; this.setDevice('pad'); }
      lx += rx * 2.8 * dt * this.sens; ly += ry * 1.8 * dt * this.sens * (this.invert ? -1 : 1);
      pad.buttons.forEach((b, i) => {
        const on = b.pressed; if (on === !!this.padPrev[i]) return; this.padPrev[i] = on;
        if (on) this.setDevice('pad');
        if (on && i === 9) return this.o.onPause?.();
        const dir = { 12: 'up', 13: 'down', 14: 'left', 15: 'right' }[i];
        if (g.ui.menu && on && this.o.menuKey?.(dir || (i === 0 ? 'use' : ''))) return;
        const a = Object.keys(this.padMap).find(k => this.padMap[k] === i); if (!a) return;
        if (a === 'board') { if (on) this.o.onBoard?.(); return; }
        if (a === 'cheer') { if (on) this.o.onCheer?.(); return; }
        if (a === 'run' && this.toggleRun) { if (on) this.runOn = !this.runOn; return; }
        if (a === 'skip') { if (on) g.skip(); return; }
        on ? inp.press(a) : inp.release(a);
      });
    }
    if (inp.held.skip && inp.heldFor.skip > TUNE.skipHoldSec) g.skip();
    if (pad && g.ui.game?.kind === 'drive' && !y) y = pad.buttons[7]?.value || 0;
    if (pad && g.ui.menu) { const dir = py > 0.6 ? 'up' : py < -0.6 ? 'down' : ''; if (dir && dir !== this.padDir) this.o.menuKey?.(dir); this.padDir = dir; }
    if (pad) { if (pad.buttons[12]?.pressed) y = 1; else if (pad.buttons[13]?.pressed) y = -1; if (pad.buttons[15]?.pressed) x = 1; else if (pad.buttons[14]?.pressed) x = -1; }
    inp.x = x; inp.y = y; inp.lookX = lx; inp.lookY = ly;
  }
}
