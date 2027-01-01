// Keyboard, mouse, touch and gamepad, folded into actions.
import { T } from './tuning.js';

export const ACTIONS = { left: 'Steer left', right: 'Steer right', send: 'Send it', cheer: 'Cheer', pause: 'Pause' };
export const DEFAULT_BINDS = { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], send: ['Space', 'KeyW'], cheer: ['KeyE', 'KeyC'], pause: ['Escape', 'KeyP'] };
const EXTRA = { ArrowUp: 'send', KeyJ: 'send', Enter: 'send' };

export function keyName(code) {
  if (!code) return '—';
  const names = { Space: 'SPACE', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'ESC', ShiftLeft: 'SHIFT', ShiftRight: 'R-SHIFT', ControlLeft: 'CTRL', Enter: 'ENTER', Backspace: 'BKSP', Tab: 'TAB' };
  return names[code] ?? code.replace(/^Key|^Digit/, '').replace('Numpad', 'NUM ').toUpperCase();
}

export class Input {
  constructor({ binds, onPress, onDevice, active }) {
    this.onPress = onPress; this.onDevice = onDevice; this.active = active;
    this.setBinds(binds);
    this.held = []; this.touchSteer = 0; this.padSteer = 0; this.padPrev = []; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.pointers = new Map(); this.capture = null;

    addEventListener('keydown', e => {
      if (this.capture) { e.preventDefault(); e.stopPropagation(); const f = this.capture; this.capture = null; f(e.code); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.composedPath().some(n => n.matches?.('input, textarea, select, dialog'))) return;
      this.use('keys');
      const a = this.map[e.code];
      if (!this.active()) { if (!e.repeat) this.onPress('menu', e); return; }
      if (e.code === 'KeyM' && !a) { if (!e.repeat) this.onPress('mute', e); return; }
      if (!a) return;
      e.preventDefault();
      if (e.repeat) return;
      if (a === 'left' || a === 'right') { this.held = this.held.filter(h => h.code !== e.code); this.held.push({ code: e.code, dir: a === 'left' ? -1 : 1 }); }
      this.onPress(a, e);
    });
    addEventListener('keyup', e => { this.held = this.held.filter(h => h.code !== e.code); });
    addEventListener('blur', () => this.clear());
  }
  setBinds(b) {
    this.binds = b; this.map = { ...EXTRA };
    for (const a in EXTRA) if (Object.values(b).some(l => l.includes(a))) delete this.map[a];
    for (const [a, codes] of Object.entries(b)) for (const c of codes) if (c) this.map[c] = a;
    this.map.Escape = 'pause';
  }
  use(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  clear() { this.held = []; this.touchSteer = 0; this.pointers.clear(); this.mouse = null; document.querySelectorAll('.tc.down').forEach(n => n.classList.remove('down')); }
  // Newest direction wins.
  get steer() {
    if (this.held.length) return this.held[this.held.length - 1].dir;
    return this.touchSteer || this.padSteer || this.mouse?.dir || 0;
  }
  label(a) { return this.device === 'touch' ? '' : this.device === 'pad' ? { send: 'A', cheer: 'Y', pause: 'START', left: '◀', right: '▶' }[a] : keyName(this.binds[a][0]); }

  bindSurface(surface, touch) {
    const pad = touch.querySelector('#steer-pad'), zone = touch.querySelector('#steer-zone'), send = touch.querySelector('#t-send'), cheer = touch.querySelector('#t-cheer');
    const [bl, br] = pad.children;
    const paint = () => { bl.classList.toggle('down', this.touchSteer < 0); br.classList.toggle('down', this.touchSteer > 0); };
    const steerAt = (p, x) => {
      // On the pad, each half is a direction. Above it, drag from where the thumb landed.
      if (p.drag) { const dx = x - p.x0; if (Math.abs(dx) > 46) p.x0 = x - Math.sign(dx) * 46; return Math.abs(dx) < 8 ? 0 : Math.max(-1, Math.min(1, dx / 40)); }
      const r = pad.getBoundingClientRect(); return x < r.left + r.width / 2 ? -1 : 1;
    };
    const refresh = () => { let v = 0; for (const p of this.pointers.values()) if (p.kind === 'steer') v = p.v; this.touchSteer = v; paint(); };
    const grab = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } };
    zone.addEventListener('pointerdown', e => {
      e.preventDefault(); this.use(e.pointerType === 'mouse' ? this.device : 'touch'); grab(zone, e);
      const r = pad.getBoundingClientRect(), p = { kind: 'steer', x0: e.clientX, drag: e.clientY < r.top - 30 };
      p.v = steerAt(p, e.clientX); this.pointers.set(e.pointerId, p); refresh();
    });
    zone.addEventListener('pointermove', e => { const p = this.pointers.get(e.pointerId); if (p?.kind === 'steer') { p.v = steerAt(p, e.clientX); refresh(); } });
    const button = (el, act) => {
      el.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse') this.use('touch'); grab(el, e); this.pointers.set(e.pointerId, { kind: act, el }); el.classList.add('down'); if (this.active()) this.onPress(act, e); });
      el.addEventListener('click', e => { if (e.detail === 0 && this.active()) this.onPress(act, e); }); // assistive tech
    };
    button(send, 'send'); button(cheer, 'cheer');
    const up = e => {
      const p = this.pointers.get(e.pointerId);
      if (p) { p.el?.classList.remove('down'); this.pointers.delete(e.pointerId); refresh(); }
      if (this.mouse?.id === e.pointerId) this.mouse = null;
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(t, up);

    // The open surface: click or tap to send; hold and drag sideways to steer.
    surface.addEventListener('pointerdown', e => {
      if (!this.active() || e.button > 0) return;
      if (e.pointerType !== 'mouse') this.use('touch');
      grab(surface, e);
      this.mouse = { id: e.pointerId, x0: e.clientX, dir: 0 };
      this.onPress('send', e);
    });
    surface.addEventListener('pointermove', e => {
      if (this.mouse?.id !== e.pointerId) return;
      const dx = e.clientX - this.mouse.x0;
      if (Math.abs(dx) > 60) this.mouse.x0 = e.clientX - Math.sign(dx) * 60;
      this.mouse.dir = Math.abs(dx) < 12 ? 0 : Math.max(-1, Math.min(1, dx / 50));
    });
    surface.addEventListener('contextmenu', e => e.preventDefault());
  }

  poll() {
    const pads = navigator.getGamepads?.() ?? [];
    let gp = null; for (const g of pads) if (g?.connected && g.mapping === 'standard') { gp = g; break; }
    if (!gp) { this.padSteer = 0; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let x = gp.axes[0] ?? 0; const y = gp.axes[1] ?? 0, mag = Math.hypot(x, y);
    x = mag < T.stickDeadZone ? 0 : Math.sign(x) * (Math.min(1, Math.max(0, Math.abs(x) - T.stickDeadZone) / (1 - T.stickDeadZone)) ** T.stickCurve);
    if (b(14)) x = -1; if (b(15)) x = 1;
    this.padSteer = x;
    const now = [b(0) || b(7) || b(5), b(3) || b(2), b(9), b(1), b(12), b(13)];
    const hit = i => now[i] && !this.padPrev[i];
    if (now.some(Boolean) || Math.abs(x) > 0.3) this.use('pad');
    if (this.active()) { if (hit(0)) this.onPress('send'); if (hit(1)) this.onPress('cheer'); if (hit(2)) this.onPress('pause'); }
    else { if (hit(0)) this.onPress('confirm'); if (hit(3) || hit(2)) this.onPress('back'); if (hit(4)) this.onPress('up'); if (hit(5)) this.onPress('down'); }
    this.padPrev = now;
  }
}
