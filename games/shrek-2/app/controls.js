// Keyboard, mouse, gamepad and touch, mapped onto core Input.
import { KEYS, PAD, ACTION_NAMES } from '../core/input.js';
import { TUNE } from '../core/tuning.js';

const SHORT = { jump: 'Jump', act: 'Act', special: 'Special', dodge: 'Dodge', use: 'Use', sprint: 'Run', sneak: 'Sneak', swap: 'Swap', skip: 'Skip', cheer: 'Cheer', emote: 'Wave' };
const PADN = { jump: 'A', dodge: 'B', act: 'X', use: 'Y', special: 'RB', sprint: 'RT', sneak: 'LT', swap: 'LB', skip: 'Y', move: 'Left stick', cheer: 'D-pad ↑', emote: 'D-pad ↓' };
const KEYN = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', Mouse0: 'Click', Mouse2: 'Right click', Enter: 'Enter', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backspace: '⌫', CapsLock: 'Caps' };
export const keyName = k => KEYN[k] || String(k).replace(/^(Key|Digit|Arrow)/, '');
const META = new Set(['cheer', 'emote']);

export class Controls {
  constructor({ canvas, pad, active, onPause, game, onMeta }) {
    this.onMeta = onMeta;
    Object.assign(this, { canvas, pad, active, onPause, game, keys: { ...KEYS }, held: new Set(), device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', sens: 1, invert: false, stick: [0, 0], prevPad: [], shown: '' });
    this.remap();
    const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName);
    addEventListener('keydown', e => {
      if (this.capture?.(e) || typing(e) || document.querySelector('dialog[open]')) return;
      if (e.code === 'Escape' || (e.code === 'KeyP' && !this.map.KeyP)) { if (!e.repeat) onPause(); return; }
      const g = game(); if (!active() || !g) return;
      this.setDevice('keys');
      if (/^Digit[1-9]$/.test(e.code)) g.input.choice = +e.code[5] - 1;
      if (g.ui.choices && this.menuKey(g, e.code)) { e.preventDefault(); return; }
      const a = this.map[e.code]; if (!a) return; e.preventDefault(); if (e.repeat) return;
      if (META.has(a)) return this.onMeta?.(a);
      this.held.add(a); g.input.press(a);
    });
    addEventListener('keyup', e => { const a = this.map[e.code]; if (a && !META.has(a)) { this.held.delete(a); game()?.input.release(a); } });
    addEventListener('blur', () => this.clear());
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousedown', e => {
      const g = game(); if (!active() || !g || this.device === 'touch' && performance.now() - (this.touched || 0) < 800) return;
      this.setDevice('keys'); this.drag = true;
      if (g.cine) { g.input.tap('use'); return; }
      if (g.free && !document.pointerLockElement && this.lock !== false) { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {} }
      const a = this.primary(g, e.button); if (a) { this.mouseA = a; g.input.press(a); }
    });
    addEventListener('mouseup', () => { this.drag = false; if (this.mouseA) { game()?.input.release(this.mouseA); this.mouseA = null; } });
    addEventListener('mousemove', e => {
      const g = game(); if (!active() || !g) return; const k = TUNE.camLookRadPerPx * this.sens;
      if (g.ui.game && g.control === 'none' && !document.pointerLockElement) { g.input.aimX = (e.clientX / innerWidth) * 2 - 1; g.input.aimY = 1 - (e.clientY / innerHeight) * 2; g.input.pointer = [e.clientX / innerWidth, e.clientY / innerHeight]; return; }
      if (document.pointerLockElement || this.drag) { g.input.lookX += e.movementX * k; g.input.lookY += e.movementY * k * (this.invert ? -1 : 1); }
    });
    this.buildTouch();
  }
  remap(keys) { if (keys) this.keys = { ...KEYS, ...keys }; this.map = {}; for (const [a, ks] of Object.entries(this.keys)) for (const k of ks) this.map[k] = a; }
  primary(g, b) { const u = g.ui; if (b === 0) { if (u.timing) return u.timing.action; if (u.game && u.buttons?.length) return u.buttons[0]; if (u.prompt && !g.play?.fight) return u.prompt.action; } return this.map['Mouse' + b]; }
  menuKey(g, code) {
    const n = g.ui.choices.items.length; this.sel = this.selFor === g.ui.choices ? this.sel : 0; this.selFor = g.ui.choices;
    if (/ArrowDown|KeyS/.test(code)) this.sel = (this.sel + 1) % n; else if (/ArrowUp|KeyW/.test(code)) this.sel = (this.sel + n - 1) % n;
    else if (/Enter|Space|KeyE/.test(code)) g.input.choice = this.sel; else return false; return true;
  }
  setDevice(d) { if (this.device !== d || !document.body.dataset.device) { this.device = d; document.body.dataset.device = d; this.shown = ''; } const g = this.game(); if (g) g.input.device = d; }
  bind(g) { g.input.device = this.device; g.input.namer = a => this.name(a, g); }
  name(a, g) {
    if (this.device === 'touch') return a === 'move' ? 'left stick' : g?.ui.labels?.[a] || SHORT[a] || a;
    if (this.device === 'pad') return PADN[a] || a;
    if (a === 'move') { const m = ['up', 'left', 'down', 'right'].map(d => this.name(d, g)); return m.every(k => k.length === 1) ? m.join('') : m.join(' '); }
    const ks = this.keys[a] || [a], k = ks.find(k => !k.startsWith('Mouse')) || ks[0]; return keyName(k);
  }
  buzz(ms = 30, k = 0.4) {
    if (!this.rumble) return;
    try {
      if (this.device === 'touch') navigator.vibrate?.(ms);
      else if (this.device === 'pad') [...navigator.getGamepads()].find(p => p?.connected)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms * 2, strongMagnitude: k, weakMagnitude: k })?.catch?.(() => {});
    } catch {}
  }
  clear() { this.held.clear(); this.stick = [0, 0]; this.drag = false; this.game()?.input.clear(); this.run = false; if (this.knob) { this.knob.style.transform = ''; this.base.classList.remove('on'); this.base.style.left = this.base.style.top = ''; for (const b of this.btns.children) b.classList.remove('on'); } this.touches?.clear(); }
  unlock() { if (document.pointerLockElement) { this.freed = true; document.exitPointerLock(); } }

  buildTouch() {
    const p = this.pad; p.innerHTML = '<div class="zone"></div><div class="stick"><i></i></div><div class="btns"></div>';
    this.zone = p.children[0]; this.base = p.children[1]; this.knob = this.base.firstChild; this.btns = p.children[2]; this.touches = new Map();
    const down = e => {
      const g = this.game(); if (!g || !this.active()) return; this.touched = performance.now(); this.setDevice('touch'); e.preventDefault();
      const b = e.target.closest?.('button[data-a]'); p.setPointerCapture?.(e.pointerId);
      const t = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0 };
      if (b) { t.a = b.dataset.a; t.b = b; b.classList.add('on'); g.input.press(t.a); }
      else if (g.cine && !g.ui.timing && !g.ui.game) { g.input.tap('use'); return; }
      else if (e.clientX < innerWidth * 0.45 && !g.ui.game?.noStick && ![...this.touches.values()].some(o => o.stick)) { t.stick = true; this.base.style.left = e.clientX + 'px'; this.base.style.top = e.clientY + 'px'; this.base.classList.add('on'); }
      else t.look = true;
      this.touches.set(e.pointerId, t);
    };
    const move = e => {
      const t = this.touches.get(e.pointerId), g = this.game(); if (!t || !g) return;
      const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY; t.moved += Math.abs(dx) + Math.abs(dy);
      if (t.stick) { let x = (t.x - t.x0) / 55, y = (t.y - t.y0) / 55; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.stick = l < 0.15 ? [0, 0] : [x, -y]; this.run = l > 1.6; this.knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; }
      else { const k = 0.006 * this.sens; g.input.lookX += dx * k; g.input.lookY += dy * k * (this.invert ? -1 : 1); }
    };
    const up = e => {
      const t = this.touches.get(e.pointerId), g = this.game(); if (!t) return; this.touches.delete(e.pointerId); this.touched = performance.now();
      if (t.a) { g?.input.release(t.a); t.b.classList.remove('on'); }
      if (t.stick) { this.stick = [0, 0]; this.run = false; this.knob.style.transform = ''; this.base.classList.remove('on'); this.base.style.left = this.base.style.top = ''; }
      if (g && !t.a && t.moved < 12 && e.type === 'pointerup') { g.input.pointer = [t.x / innerWidth, t.y / innerHeight]; if (g.ui.tap && g.ui.buttons?.[0]) g.input.tap(g.ui.buttons[0]); else if (g.ui.timing) g.input.tap(g.ui.timing.action); }
    };
    p.addEventListener('pointerdown', down); p.addEventListener('pointermove', move);
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(ev, up);
    addEventListener('touchstart', () => { this.touched = performance.now(); if (this.active()) this.setDevice('touch'); }, { passive: true, capture: true });
  }
  buttonsFor(g) {
    const u = g.ui; let list;
    if (u.timing) list = [u.timing.action];
    else if (u.game && u.buttons) list = u.buttons;
    else if (g.cine || g.control === 'none') list = [];
    else list = g.play?.hud?.buttons || ['jump', ...(g.can('brawl') ? ['act'] : []), ...(g.can('special') ? ['special'] : []), ...(g.can('dodge') ? ['dodge'] : []), ...(g.can('sneak') ? ['sneak'] : []), ...(g.can('sprint') || g.player?.mount ? ['sprint'] : []), ...(u.party ? ['swap'] : [])];
    list = [...list]; if (u.prompt && !list.includes(u.prompt.action)) list.unshift(u.prompt.action);
    return list;
  }
  poll(g) {
    if (g.auto) return; const i = g.input; i.device = this.device;
    let x = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0) + this.stick[0], y = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0) + this.stick[1];
    if (this.device === 'touch' && !this.buttonsFor(g).includes('sprint')) i.down.sprint = !!this.run;
    const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p?.connected) : null;
    if (gp) {
      const dz = v => (Math.abs(v) < 0.18 ? 0 : v), [ax, ay, rx, ry] = gp.axes;
      if (dz(ax) || dz(ay) || dz(rx) || dz(ry)) { this.setDevice('pad'); x += dz(ax); y -= dz(ay); i.lookX += dz(rx) * 0.05 * this.sens; i.lookY += dz(ry) * 0.035 * this.sens * (this.invert ? -1 : 1); }
      gp.buttons.forEach((b, n) => {
        const on = b.pressed; if (on === !!this.prevPad[n]) return; this.prevPad[n] = on; if (on) this.setDevice('pad');
        if (on && n === 9) return this.onPause();
        if (g.ui.choices) { if (on) this.menuKey(g, { 12: 'ArrowUp', 13: 'ArrowDown', 0: 'Enter' }[n] || ''); return; }
        for (const [a, m] of Object.entries(PAD)) if (m === n && (a !== 'skip' || g.cine)) { if (META.has(a)) { if (on) this.onMeta?.(a); } else on ? i.press(a) : i.release(a); }
      });
    }
    i.x = Math.max(-1, Math.min(1, x)); i.y = Math.max(-1, Math.min(1, y)); i.assist = !!this.assist;
    if (this.autoRun && g.free && !g.ui.game) i.down.sprint = !this.held.has('sprint') && Math.hypot(i.x, i.y) > 0.5;
    if ((i.held.skip || 0) > TUNE.skipHoldSec || (g.cine && (i.held.use || 0) > TUNE.skipHoldSec + 0.3)) g.skip();
    if (document.pointerLockElement && (g.ui.choices || (g.ui.game && g.control === 'none'))) this.unlock();
  }
  draw(g) {
    const on = this.device === 'touch' && this.active() && !g.ui.choices; if (!on && !this.pad.hidden && this.touches.size) this.clear(); this.pad.hidden = !on; if (!on) return;
    const list = this.buttonsFor(g), lab = a => g.ui.labels?.[a] || (g.ui.prompt?.action === a ? 'Use' : g.play?.hud?.labels?.[a]) || SHORT[a] || ACTION_NAMES[a] || a, k = list.map(a => a + lab(a)).join();
    this.pad.classList.toggle('idle', (!list.length && !g.free && !g.ui.game) || !!g.ui.game?.noStick);
    if (k !== this.shown) {
      this.shown = k; this.btns.replaceChildren(...list.map((a, n) => { const b = document.createElement('button'); b.dataset.a = a; b.className = 'b' + n; b.textContent = lab(a); b.tabIndex = -1; return b; }));
      for (const [id, t] of this.touches) if (t.a) { const b = [...this.btns.children].find(b => b.dataset.a === t.a); if (b) { t.b = b; b.classList.add('on'); } else { g.input.release(t.a); this.touches.delete(id); } }
    }
  }
}
