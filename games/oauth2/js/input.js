// Keyboard, mouse, touch and gamepad, folded into actions.
export const ACTIONS = { up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right', dash: 'Dash / confirm', act: 'Refresh / revoke', drop: 'Back out', wave: 'Wave' };
export const DEFAULT_KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', dash: 'Space', act: 'KeyR', drop: 'KeyQ', wave: 'KeyG' };
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'dash', Enter: 'dash', KeyE: 'act', KeyK: 'act', KeyF: 'act', Backspace: 'drop' };

export function keyName(code) {
  if (!code) return '—';
  const nice = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', Enter: 'Enter', Backspace: 'Bksp', Tab: 'Tab', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc' };
  return nice[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ');
}
// Some virtual keyboards and test drivers omit `code`.
const NAMED = { 8: 'Backspace', 9: 'Tab', 13: 'Enter', 16: 'ShiftLeft', 27: 'Escape', 32: 'Space', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
export function codeOf(e) {
  if (e.code && e.code !== 'Unidentified') return e.code;
  const c = e.keyCode, k = e.key ?? '';
  if (c >= 65 && c <= 90) return 'Key' + String.fromCharCode(c);
  if (c >= 48 && c <= 57) return 'Digit' + (c - 48);
  if (NAMED[c]) return NAMED[c];
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  return k === ' ' ? 'Space' : k;
}
export function shape(x, y, dead = 0.18) {
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) ** 1.3;
  const s = Math.min(1, k * 1.25); // reach full speed before the rim
  return [(x / m) * s, (y / m) * s];
}

export class Input {
  constructor({ canvas, stickZone, stick, knob, onPress, onDevice, keys }) {
    Object.assign(this, { canvas, stickZone, stick, knob, onPress, onDevice });
    this.keys = { ...DEFAULT_KEYS, ...keys };
    this.held = []; this.enabled = false;
    this.touchV = [0, 0]; this.padV = [0, 0]; this.mouse = null; this.padPrev = [];
    this.pointers = new Map();
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());

    stickZone.addEventListener('pointerdown', e => {
      if (this.stickId !== undefined) return;
      e.preventDefault();
      this.onDevice('touch');
      this.stickId = e.pointerId;
      try { stickZone.setPointerCapture(e.pointerId); } catch {}
      const r = stickZone.getBoundingClientRect();
      this.home = { x: e.clientX, y: e.clientY };
      stick.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
      stick.classList.add('on');
      this.moveStick(e);
    });
    stickZone.addEventListener('pointermove', e => { if (e.pointerId === this.stickId) this.moveStick(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stickZone.addEventListener(t, e => { if (e.pointerId === this.stickId) this.dropStick(); });

    canvas.addEventListener('pointerdown', e => {
      this.onDevice(e.pointerType === 'mouse' ? 'keys' : 'touch');
      if (!this.enabled) return;
      if (this.onPress('point', { x: e.clientX, y: e.clientY, type: e.pointerType, button: e.button })) return;
      if (e.pointerType !== 'mouse') return;
      if (e.button === 2) { this.onPress('act'); return; }
      if (e.button === 0 && this.mouseMove) {
        this.mouse = { x: e.clientX, y: e.clientY, t: performance.now() };
        try { canvas.setPointerCapture(e.pointerId); } catch {}
        if (performance.now() - (this.lastClick ?? 0) < 280) this.onPress('dash');
        this.lastClick = performance.now();
      }
    });
    canvas.addEventListener('pointermove', e => { if (this.mouse) { this.mouse.x = e.clientX; this.mouse.y = e.clientY; } this.hover = { x: e.clientX, y: e.clientY }; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, () => { this.mouse = null; });
  }
  bindPad(btn, act) {
    const ids = new Set();
    const up = e => { ids.delete(e.pointerId); if (!ids.size) btn.classList.remove('on'); };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); ids.add(e.pointerId); btn.classList.add('on');
      try { btn.setPointerCapture(e.pointerId); } catch {}
      this.onDevice('touch');
      if (this.enabled) this.onPress(act);
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, up);
    btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.onPress(act); }); // keyboard activation
  }
  moveStick(e) {
    const R = 52;
    let dx = e.clientX - this.home.x, dy = e.clientY - this.home.y;
    const m = Math.hypot(dx, dy);
    if (m > R * 1.5) { // drag the base along so reversing stays quick
      const k = (m - R * 1.5) / m; this.home.x += dx * k; this.home.y += dy * k; dx *= 1 - k; dy *= 1 - k;
      const r = this.stickZone.getBoundingClientRect();
      this.stick.style.transform = `translate(${this.home.x - r.left}px, ${this.home.y - r.top}px)`;
    }
    const c = Math.min(1, R / (Math.hypot(dx, dy) || 1));
    this.knob.style.transform = `translate(${dx * c}px, ${dy * c}px)`;
    this.touchV = shape(dx / R, dy / R, 0.12);
  }
  dropStick() {
    this.stickId = undefined; this.touchV = [0, 0];
    this.stick.classList.remove('on'); this.stick.style.transform = ''; this.knob.style.transform = '';
  }
  actionFor(code) {
    for (const a in this.keys) if (this.keys[a] === code) return a;
    return ALT[code];
  }
  key(e, down) {
    const code = codeOf(e);
    if (!down) { this.held = this.held.filter(h => h.code !== code); return; }
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.closest?.('dialog, input, select, textarea')) return;
    if (/^Digit[1-4]$/.test(code) && !Object.values(this.keys).includes(code)) { e.preventDefault(); if (!e.repeat) this.onPress('toggle', +code[5] - 1); return; }
    const a = this.actionFor(code);
    if (!a) return;
    if ((code === 'Enter' || code === 'Space') && e.target?.closest?.('button') && !e.target.closest('[data-game-controls]')) return;
    e.preventDefault();
    this.onDevice('keys');
    if (['up', 'down', 'left', 'right'].includes(a)) {
      if (!this.held.some(h => h.code === code)) this.held.push({ code, a });
      if (!e.repeat) this.onPress('nav', a);
    } else if (!e.repeat) this.onPress(a === 'dash' && code === 'Enter' ? 'confirm' : a);
  }
  axis(name) { // newest opposing key wins
    const [n, p] = name === 'x' ? ['left', 'right'] : ['up', 'down'];
    for (let i = this.held.length - 1; i >= 0; i--) { const a = this.held[i].a; if (a === n) return -1; if (a === p) return 1; }
    return 0;
  }
  poll() {
    const pads = navigator.getGamepads?.() ?? [];
    const gp = [...pads].find(p => p && p.connected && p.mapping === 'standard');
    if (!gp) { this.padV = [0, 0]; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shape(gp.axes[0] ?? 0, gp.axes[1] ?? 0, 0.2);
    const dx = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), dy = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    if (dx || dy) { x = dx; y = dy; }
    const edge = (i, fn) => { const on = b(i); if (on && !this.padPrev[i]) { this.onDevice('pad'); fn(); } this.padPrev[i] = on; };
    edge(9, () => this.onPress('pause'));
    if (!this.enabled) { edge(0, () => this.onPress('menuA')); edge(1, () => this.onPress('menuB')); edge(3, () => this.onPress('menuY')); this.padPrev[2] = b(2); this.padPrev[7] = b(7); }
    else {
      edge(0, () => this.onPress('padA')); edge(2, () => this.onPress('act')); edge(1, () => this.onPress('padB'));
      edge(3, () => this.onPress('confirm')); edge(7, () => this.onPress('confirm')); edge(5, () => this.onPress('act')); edge(4, () => this.onPress('wave'));
      const nav = x < -0.6 ? 'left' : x > 0.6 ? 'right' : y < -0.6 ? 'up' : y > 0.6 ? 'down' : '';
      if (nav && nav !== this.padNav) { this.onDevice('pad'); this.onPress('nav', nav); }
      this.padNav = nav;
    }
    this.padV = [x, y];
  }
  vector(from) {
    let x = this.axis('x'), y = this.axis('y');
    if (x || y) { const m = Math.hypot(x, y); return [x / m, y / m]; }
    if (this.touchV[0] || this.touchV[1]) return this.touchV;
    if (this.padV[0] || this.padV[1]) return this.padV;
    if (this.mouse && from) {
      const dx = this.mouse.x - from.x, dy = this.mouse.y - from.y, m = Math.hypot(dx, dy);
      return m < 14 ? [0, 0] : [(dx / m) * Math.min(1, m / 50), (dy / m) * Math.min(1, m / 50)];
    }
    return [0, 0];
  }
  clear() { this.held = []; this.mouse = null; this.dropStick(); }
  labels() {
    const k = this.keys, mv = ['up', 'left', 'down', 'right'].map(a => keyName(k[a]));
    return { dash: keyName(k.dash), act: keyName(k.act), drop: keyName(k.drop), move: mv.every(s => s.length === 1) ? mv.join('') : mv.join(' ') };
  }
}
