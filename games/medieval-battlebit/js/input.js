// Keyboard, mouse, touch and gamepad, folded into one action state.
import { T, F } from '../core/tuning.js';
import { clamp } from '../core/util.js';
import { blankInput } from './player.js';

export const ACTIONS = [
  ['forward', 'Move forward', 'KeyW'], ['back', 'Move back', 'KeyS'], ['left', 'Move left', 'KeyA'], ['right', 'Move right', 'KeyD'],
  ['jump', 'Jump / climb / give up', 'Space'], ['sprint', 'Sprint', 'ShiftLeft'], ['crouch', 'Crouch / descend', 'KeyC'],
  ['fire', 'Attack', 'Mouse0'], ['aim', 'Aim / guard / alt fire', 'Mouse2'], ['melee', 'Quick strike', 'KeyV'], ['reload', 'Reload', 'KeyR'],
  ['swap', 'Swap weapon', 'KeyX'], ['slot1', 'Primary weapon', 'Digit1'], ['slot2', 'Secondary weapon', 'Digit2'],
  ['use', 'Revive / ride / dismount', 'KeyE'], ['gadget', 'Class gadget', 'KeyF'], ['throw', 'Throw pot', 'KeyG'], ['bandage', 'Bandage', 'KeyH'],
  ['order', 'Order squad / mark foe', 'KeyQ'], ['follow', 'Squad: follow me', 'KeyZ'], ['barrage', 'Call barrage', 'KeyB'],
  ['scores', 'Scoreboard', 'Tab'], ['map', 'Battle map', 'KeyM'],
];
export const DEFAULT_KEYS = Object.fromEntries(ACTIONS.map(a => [a[0], a[2]]));
const ALT = { ArrowUp: 'lookUp', ArrowDown: 'lookDown', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', KeyJ: 'fire', KeyK: 'aim', Enter: 'fire', Mouse1: 'order'};

export function keyName(code) {
  if (!code) return '—';
  const n = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', Mouse4: 'M5', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', CapsLock: 'Caps', Backquote: '`', Escape: 'Esc' }[code];
  return n || code.replace(/^Key|^Digit/, '').replace('Arrow', '');
}
// Some synthetic and remote keyboards send only `key`.
export function codeOf(e) {
  if (e.code) return e.code;
  const k = e.key || '';
  if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
  if (/^[0-9]$/.test(k)) return 'Digit' + k;
  return { ' ': 'Space', Spacebar: 'Space', Shift: 'ShiftLeft', Control: 'ControlLeft', Esc: 'Escape' }[k] || ({ 32: 'Space', 27: 'Escape', 9: 'Tab', 13: 'Enter', 16: 'ShiftLeft' }[e.keyCode]) || (e.keyCode >= 65 && e.keyCode <= 90 ? 'Key' + String.fromCharCode(e.keyCode) : k);
}
export function shapeStick(x, y, dz = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m < dz) return [0, 0];
  const k = Math.pow(Math.min(1, (m - dz) / (1 - dz)), curve) / m; return [x * k, y * k];
}

export class Input {
  constructor(canvas, touchRoot, hooks) {
    this.canvas = canvas; this.root = touchRoot; this.h = hooks; this.s = blankInput();
    this.keys = { ...DEFAULT_KEYS }; this.sens = 1; this.invert = false; this.toggleAim = false; this.toggleSprint = false;
    this.held = new Map(); this.down = []; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.touch = { mx: 0, mz: 0, stick: null, look: null, held: new Map(), sprint: false };
    this.enabled = false; this.locked = false; this.noLock = !!hooks.noLock; this.latch = {}; this.padPrev = []; this.dragLook = false;
    this.rebind(this.keys); this.bind();
  }
  rebind(keys) { this.keys = { ...DEFAULT_KEYS, ...keys }; this.map = { ...ALT }; for (const a in this.keys) this.map[this.keys[a]] = a; }
  isDown(a) { return this.held.has(a); }
  press(a) {
    if (!a) return;
    if (a === 'scores' || a === 'map') { this.h.ui(a, true); this.held.set(a, true); return; }
    if ((a === 'aim' && this.toggleAim) || (a === 'sprint' && this.toggleSprint)) { this.latch[a] = !this.latch[a]; if (this.latch[a]) this.s.pressed.add(a); return; }
    if (!this.held.has(a)) { this.s.pressed.add(a); this.down.push(a); }
    this.held.set(a, true);
  }
  release(a) {
    if (!a) return;
    if (a === 'scores' || a === 'map') this.h.ui(a, false);
    this.held.delete(a); const i = this.down.indexOf(a); if (i >= 0) this.down.splice(i, 1);
  }
  axis(neg, pos) {
    if (!F.newestWins) return (this.held.has(pos) ? 1 : 0) - (this.held.has(neg) ? 1 : 0);
    for (let i = this.down.length - 1; i >= 0; i--) { if (this.down[i] === pos) return 1; if (this.down[i] === neg) return -1; }
    return 0;
  }
  clear() { this.held.clear(); this.down.length = 0; this.latch = {}; const p = this.s.pressed; p.clear(); Object.assign(this.s, blankInput(), { pressed: p }); this.resetTouch(); this.dragLook = false; }
  setDevice(d) { if (d !== this.device) { this.device = d; this.h.device?.(d); } }

  lock() {
    if (this.noLock || this.device !== 'keys' || this.locked || !this.canvas.requestPointerLock) return;
    try { const r = this.canvas.requestPointerLock(); if (r?.catch) r.catch(() => { this.lockFails = (this.lockFails || 0) + 1; }); } catch { this.lockFails = 9; }
  }
  unlock() { this.wantUnlock = true; if (document.pointerLockElement) document.exitPointerLock(); this.wantUnlock = !!document.pointerLockElement; }

  bind() {
    const c = this.canvas;
    addEventListener('keydown', e => {
      const code = codeOf(e);
      if (this.capture) { e.preventDefault(); const f = this.capture; this.capture = null; f(code === 'Escape' ? null : code); return; }
      if (e.metaKey || ((e.ctrlKey || e.altKey) && !this.enabled)) return;
      if (e.composedPath().some(n => n.matches?.('input, textarea, select, dialog'))) return;
      if (code === 'Escape' || (code === 'KeyP' && !this.map[code])) { if (!e.repeat && this.h.pause(code)) e.preventDefault(); return; }
      if (!this.enabled) { this.h.menuKey?.(code, e); return; }
      const a = this.map[code]; if (!a) return;
      e.preventDefault(); this.setDevice('keys');
      if (!e.repeat) this.press(a);
    });
    addEventListener('keyup', e => { const a = this.map[codeOf(e)]; if (a && this.held.has(a) || a === 'scores') { if (this.enabled) e.preventDefault(); this.release(a); } });
    addEventListener('blur', () => this.clear());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === c; if (this.locked) { this.lockFails = 0; this.everLocked = true; }
      if (was && !this.locked) { if (!this.wantUnlock && this.enabled) { this.clear(); this.h.pause('unlock'); } }
      if (this.locked && !this.enabled) this.unlock();
      this.wantUnlock = false; this.h.lockChange?.(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { if (!('onpointerrawupdate' in document)) this.lockFails = (this.lockFails || 0) + 1; });
    c.addEventListener('mousedown', e => {
      if (!this.enabled || this.device === 'touch' && performance.now() - (this.touchedAt || 0) < 800) return;
      this.setDevice('keys'); e.preventDefault();
      if (!this.locked && !this.noLock && ((this.lockFails || 0) < 3 || this.everLocked) && c.requestPointerLock) { this.lock(); this.dragLook = true; return; }
      if (!this.locked) this.dragLook = true;
      this.press(this.map['Mouse' + e.button]);
    });
    addEventListener('mouseup', e => { this.dragLook = false; const a = this.map['Mouse' + e.button]; if (a && this.held.has(a)) this.release(a); });
    addEventListener('mousemove', e => {
      if (!this.enabled || !(this.locked || this.dragLook)) return;
      const mx = clamp(e.movementX || 0, -400, 400), my = clamp(e.movementY || 0, -400, 400), k = T.mouseRadPerPx * this.sens;
      this.s.lookX += mx * k; this.s.lookY -= my * k * (this.invert ? -1 : 1);
    });
    c.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('wheel', e => { if (this.enabled && this.locked && Math.abs(e.deltaY) > 4) { const n = performance.now(); if (n - (this.wheelAt || 0) > 200) { this.wheelAt = n; this.s.pressed.add('swap'); } } }, { passive: true });
    this.bindTouch();
  }

  // ------------------------------------------------------------ touch
  resetTouch() {
    const t = this.touch; t.mx = t.mz = 0; t.stick = t.look = null; t.held.clear(); t.sprint = false;
    this.root.querySelector('#stick')?.classList.remove('on');
    for (const b of this.root.querySelectorAll('.held')) b.classList.remove('held');
  }
  bindTouch() {
    const root = this.root, t = this.touch, stick = root.querySelector('#stick'), knob = stick.firstElementChild;
    const lookBy = (dx, dy, k = 1) => { const s = T.touchRadPerPx * this.sens * k; this.s.lookX += dx * s; this.s.lookY -= dy * s * 0.8 * (this.invert ? -1 : 1); };
    root.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || !this.enabled) return;
      this.touchedAt = performance.now(); this.setDevice('touch'); e.preventDefault();
      const btn = e.composedPath().find(n => n.dataset?.act);
      try { root.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      if (btn) {
        const a = btn.dataset.act; btn.classList.add('held');
        t.held.set(e.pointerId, { a, btn, x: e.clientX, y: e.clientY });
        if (btn.dataset.toggle !== undefined) { this.latch[a] = !this.latch[a]; if (this.latch[a]) this.s.pressed.add(a); }
        else if (a === 'use') { this.s.pressed.add('use'); this.held.set('use', true); }
        else this.press(a);
        return;
      }
      if (e.clientX < innerWidth * 0.42 && !t.stick) {
        t.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
        stick.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; knob.style.transform = ''; stick.classList.add('on');
      } else if (!t.look) t.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    root.addEventListener('pointermove', e => {
      if (!this.enabled) return;
      if (t.stick?.id === e.pointerId) {
        const R = 56; let dx = e.clientX - t.stick.x, dy = e.clientY - t.stick.y; const m = Math.hypot(dx, dy);
        t.sprint = m > R * 1.5 && dy < -m * 0.7;
        if (m > R) { dx *= R / m; dy *= R / m; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        [t.mx, t.mz] = shapeStick(dx / R, -dy / R, 0.12, 1.2);
        const l = Math.hypot(t.mx, t.mz); if (l > 0.8) { t.mx /= l; t.mz /= l; }
      } else if (t.look?.id === e.pointerId) { lookBy(e.clientX - t.look.x, e.clientY - t.look.y); t.look.x = e.clientX; t.look.y = e.clientY; }
      else { const h = t.held.get(e.pointerId); if (h && (h.a === 'fire' || h.a === 'aim' || h.a === 'jump')) { lookBy(e.clientX - h.x, e.clientY - h.y, 0.9); h.x = e.clientX; h.y = e.clientY; } }
    });
    const end = e => {
      if (t.stick?.id === e.pointerId) { t.stick = null; t.mx = t.mz = 0; t.sprint = false; stick.classList.remove('on'); }
      if (t.look?.id === e.pointerId) t.look = null;
      const h = t.held.get(e.pointerId);
      if (h) { t.held.delete(e.pointerId); h.btn.classList.remove('held'); if (h.btn.dataset.toggle === undefined) this.release(h.a); }
    };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(ev, end);
  }

  // ------------------------------------------------------------ gamepad
  pad(dt) {
    const pads = navigator.getGamepads?.(); if (!pads) return null;
    let gp = null; for (const p of pads) if (p && p.connected && p.mapping === 'standard') { gp = p; break; }
    if (!gp) return null;
    const B = i => !!gp.buttons[i]?.pressed, edge = i => B(i) && !this.padPrev[i];
    const MAP = { 0: 'jump', 1: 'crouch', 2: 'reload', 3: 'swap', 4: 'gadget', 5: 'throw', 6: 'aim', 7: 'fire', 10: 'sprint', 11: 'melee', 12: 'order', 13: 'bandage', 14: 'follow', 15: 'barrage', 8: 'scores' };
    if (edge(9)) this.h.pause('pad');
    if (this.enabled) {
      // X doubles as interact when something is in reach
      for (const k in MAP) { let a = MAP[k]; if (k === '2') { if (edge(2)) this.padX = this.h.context?.() ? 'use' : 'reload'; a = this.padX || 'reload'; }
        if (k === '10') { if (edge(10)) { this.latch.sprint = !this.latch.sprint; this.setDevice('pad'); } continue; }
        if (edge(k)) { this.setDevice('pad'); this.press(a); } else if (!B(k) && this.padPrev[k]) this.release(a); }
    } else if (edge(0)) { this.setDevice('pad'); this.h.menuKey?.('Enter', null); }
    this.padPrev = gp.buttons.map(b => b.pressed);
    if (!this.enabled) return null;
    const [mx, mz] = shapeStick(gp.axes[0], -gp.axes[1], 0.18, 1.2), [lx, ly] = shapeStick(gp.axes[2], gp.axes[3], 0.15, 1.8);
    if (mx || mz || lx || ly) this.setDevice('pad');
    if (mz < 0.3) this.latch.sprint = this.device === 'pad' ? false : this.latch.sprint;
    this.s.lookX += lx * T.padTurnRadPerS * this.sens * dt; this.s.lookY -= ly * T.padTurnRadPerS * 0.7 * this.sens * dt * (this.invert ? -1 : 1);
    return [mx, mz];
  }

  poll(dt) {
    const s = this.s, pd = this.pad(dt), t = this.touch;
    let mx = this.axis('left', 'right'), mz = this.axis('back', 'forward');
    if (t.stick) { mx = t.mx; mz = t.mz; } else if (pd && (pd[0] || pd[1])) { mx = pd[0]; mz = pd[1]; }
    s.mx = mx; s.mz = mz;
    const kt = T.keyTurnRadPerS * dt;
    s.lookX += ((this.held.has('turnRight') ? 1 : 0) - (this.held.has('turnLeft') ? 1 : 0)) * kt;
    s.lookY += ((this.held.has('lookUp') ? 1 : 0) - (this.held.has('lookDown') ? 1 : 0)) * kt * 0.6;
    s.fire = this.held.has('fire'); s.jump = this.held.has('jump'); s.use = this.held.has('use'); s.crouch = this.held.has('crouch');
    s.aim = this.held.has('aim') || !!this.latch.aim;
    if (this.toggleSprint && this.latch.sprint && mz <= 0 && this.device === 'keys' && !s.pressed.size && this.moving) this.latch.sprint = false;
    this.moving = mz > 0;
    s.sprint = this.held.has('sprint') || !!this.latch.sprint || t.sprint;
    const soft = this.device !== 'keys';
    s.autoFire = soft; s.tapShot = this.device === 'touch'; s.toggleUse = this.device === 'touch'; s.steerView = this.device !== 'keys';
    return s;
  }
  // call after the simulation consumed this frame's edges
  flush() { this.s.pressed.clear(); this.s.lookX = this.s.lookY = 0; }
  rumble(k, ms) { if (this.device === 'pad') { try { for (const p of navigator.getGamepads()) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k }); } catch { } } else if (this.device === 'touch') { try { navigator.vibrate?.(Math.round(ms * 0.4)); } catch { } } }
}
