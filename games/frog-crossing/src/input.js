// Keyboard, touch, mouse and gamepad, translated into frog verbs.

export const DEFAULT_KEYS = {
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  leap: ['Space', 'ShiftLeft'], tongue: ['KeyE', 'KeyJ'], croak: ['KeyQ', 'KeyC'],
};
export const EXTRA_KEYS = { tongue: ['KeyF', 'KeyK', 'Enter'], leap: ['ShiftRight'] };
export const ACTION_NAMES = { up: 'Hop forward', down: 'Hop back', left: 'Hop left', right: 'Hop right', leap: 'Charged leap', tongue: 'Tongue', croak: 'Croak' };
const DIRS = ['up', 'down', 'left', 'right'];

// Some virtual keyboards and automation fill in only `key` or `keyCode`.
const NAMED = { 32: 'Space', 13: 'Enter', 27: 'Escape', 16: 'ShiftLeft', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown' };
export function codeOf(e) {
  if (e.code) return e.code;
  const k = e.key ?? '';
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  if (k === ' ') return 'Space';
  if (k === 'Shift') return 'ShiftLeft';
  const c = e.keyCode;
  if (NAMED[c]) return NAMED[c];
  if (c >= 65 && c <= 90) return 'Key' + String.fromCharCode(c);
  return k;
}

export function keyLabel(code) {
  if (!code) return '—';
  const map = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', Enter: 'Enter', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', Tab: 'Tab', Backspace: 'Bksp' };
  return map[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'Num ');
}
export function cleanKeys(k) {
  const out = {};
  for (const a of Object.keys(DEFAULT_KEYS)) {
    const v = k?.[a];
    out[a] = Array.isArray(v) && v.length === 2 && v.every(c => typeof c === 'string' && /^[A-Za-z0-9]{1,24}$/.test(c)) ? [...v] : [...DEFAULT_KEYS[a]];
  }
  return out;
}

export class Input {
  constructor({ surface, pad, leapBtn, tongueBtn, croakBtn, on }) {
    this.on = on; // { press, release, leapDown, leapUp, tongue, croak, any }
    this.enabled = false;
    this.toggleLeap = false;
    this.leaping = false;
    this.held = [];
    this.pointers = new Map();
    this.setKeys(DEFAULT_KEYS);
    this.surface = surface;

    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());

    // D-pad: one pointer may roll between directions.
    this.pad = pad;
    const padDir = e => {
      const r = pad.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) < r.width * 0.08) return null;
      return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    };
    this.track(pad, {
      down: (e, p) => { p.dir = padDir(e) ?? 'up'; this.dirDown(p.dir); this.light(p.dir, true); },
      move: (e, p) => {
        const d = padDir(e);
        if (d && d !== p.dir) { this.dirUp(p.dir); this.light(p.dir, false); p.dir = d; this.dirDown(d); this.light(d, true); }
      },
      up: (e, p) => { this.dirUp(p.dir); this.light(p.dir, false); },
    });
    // Leap: hold to charge, drag off the button to aim.
    this.track(leapBtn, {
      down: (e, p) => { p.x = e.clientX; p.y = e.clientY; leapBtn.classList.add('on'); this.leapPress(); },
      move: (e, p) => {
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (Math.hypot(dx, dy) < 34) return;
        const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        if (d !== p.aim) { p.aim = d; this.on.aim(d); }
      },
      up: (e, p, cancel) => { leapBtn.classList.remove('on'); if (cancel) this.cancelLeap(); else this.leapRelease(); },
    });
    this.track(tongueBtn, {
      down: () => { tongueBtn.classList.add('on'); this.on.tongue(); },
      up: () => tongueBtn.classList.remove('on'),
    });
    if (croakBtn) this.track(croakBtn, { down: () => this.on.croak(), up: () => {} });

    // Surface: tap hops forward, swipe hops that way, press and hold charges.
    this.track(surface, {
      down: (e, p) => {
        if (e.pointerType === 'mouse' && e.button === 2) { p.done = true; this.on.tongue(); return; }
        p.x = e.clientX; p.y = e.clientY; p.touch = e.pointerType !== 'mouse';
        this.on.surface?.(e.pointerType);
        p.timer = setTimeout(() => { if (!p.done && this.enabled) { p.charging = true; this.leaping = true; this.on.leapDown(); } }, 230);
      },
      move: (e, p) => {
        if (p.done) return;
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        if (Math.hypot(dx, dy) < (p.touch ? 22 : 30)) return;
        const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        if (p.charging) { if (d !== p.aim) { p.aim = d; this.on.aim(d); } return; }
        clearTimeout(p.timer);
        p.done = true;
        this.tap(d);
      },
      up: (e, p, cancel) => {
        clearTimeout(p.timer);
        if (p.charging) { if (cancel) this.cancelLeap(); else { this.leaping = false; this.on.leapUp(); } return; }
        if (!p.done && !cancel) this.tap('up');
      },
    });
    this.buttons = [leapBtn, tongueBtn];
    this.padState = {};
  }

  setKeys(keys) {
    this.keys = keys;
    this.map = new Map();
    for (const [a, list] of Object.entries(EXTRA_KEYS)) for (const c of list) this.map.set(c, a);
    for (const [a, list] of Object.entries(keys)) for (const c of list) this.map.set(c, a);
  }
  light(dir, on) { this.pad.querySelector(`[data-dir="${dir}"]`)?.classList.toggle('on', on); }

  track(el, h) {
    el.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      const p = { el, h };
      this.pointers.set(e.pointerId, p);
      this.on.any?.();
      h.down(e, p);
    });
    el.addEventListener('pointermove', e => { const p = this.pointers.get(e.pointerId); if (p && p.el === el) h.move?.(e, p); });
    const end = cancel => e => {
      const p = this.pointers.get(e.pointerId);
      if (!p || p.el !== el) return;
      this.pointers.delete(e.pointerId);
      h.up(e, p, cancel);
    };
    el.addEventListener('pointerup', end(false));
    el.addEventListener('pointercancel', end(true));
    el.addEventListener('lostpointercapture', end(true));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  key(e, down) {
    if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    const code = codeOf(e), a = this.map.get(code);
    if (!a) return;
    // Let a focused HUD button keep Enter only when reached by keyboard tabbing.
    if (code === 'Enter' && e.target?.closest?.('button:focus-visible')) return;
    e.preventDefault();
    if (down && e.repeat) return;
    if (down) this.on.any?.();
    if (DIRS.includes(a)) down ? this.dirDown(a) : this.dirUp(a);
    else if (a === 'leap') down ? this.leapPress() : this.leapRelease();
    else if (down && a === 'tongue') this.on.tongue();
    else if (down && a === 'croak') this.on.croak();
  }
  tap(d) { this.on.press(d); this.on.release(d); if (this.held.length) this.on.hold(this.held[this.held.length - 1]); }
  dirDown(d) {
    this.held = this.held.filter(x => x !== d);
    this.held.push(d);
    this.on.press(d);
  }
  dirUp(d) {
    const top = this.held[this.held.length - 1];
    this.held = this.held.filter(x => x !== d);
    this.on.release(d);
    // Newest direction wins; fall back to one still held.
    if (top === d && this.held.length) this.on.hold(this.held[this.held.length - 1]);
  }
  leapPress() {
    if (this.toggleLeap && this.leaping) { this.leaping = false; this.on.leapUp(); return; }
    this.leaping = true;
    this.on.leapDown();
  }
  leapRelease() {
    if (this.toggleLeap || !this.leaping) return;
    this.leaping = false;
    this.on.leapUp();
  }
  cancelLeap() { this.leaping = false; this.on.leapCancel(); }

  clear() {
    for (const p of this.pointers.values()) { clearTimeout(p.timer); if (p.dir) this.light(p.dir, false); }
    this.pointers.clear();
    for (const b of this.buttons ?? []) b.classList.remove('on');
    this.held = [];
    this.leaping = false;
    this.on.clear?.();
  }
  enable(on) { if (!on) this.clear(); this.enabled = on; }

  poll() {
    if (!this.enabled || !navigator.getGamepads) return;
    let gp;
    try { gp = [...navigator.getGamepads()].find(g => g && g.connected); } catch { return; }
    if (!gp) return;
    const b = i => !!gp.buttons[i]?.pressed;
    const ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
    const now = {
      up: b(12) || ay < -0.55, down: b(13) || ay > 0.55, left: b(14) || ax < -0.55, right: b(15) || ax > 0.55,
      leap: b(0) || b(7), tongue: b(2) || b(1) || b(5), croak: b(3), pause: b(9),
    };
    for (const k in now) {
      if (now[k] === !!this.padState[k]) continue;
      this.padState[k] = now[k];
      if (DIRS.includes(k)) now[k] ? this.dirDown(k) : this.dirUp(k);
      else if (k === 'leap') now[k] ? this.leapPress() : this.leapRelease();
      else if (now[k]) this.on[k]?.();
    }
  }
}
