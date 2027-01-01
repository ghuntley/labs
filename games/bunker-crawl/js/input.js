// Touch stick, drag-to-aim skills, mouse, keyboard and gamepad, folded into actions.
import { T } from './tuning.js';
import { $ } from './dom.js';

export const ACTIONS = {
  up: ['Move up', 'KeyW'], down: ['Move down', 'KeyS'], left: ['Move left', 'KeyA'], right: ['Move right', 'KeyD'],
  attack: ['Attack', 'KeyJ'], s0: ['Skill 1', 'Digit1'], s1: ['Skill 2', 'Digit2'], s2: ['Skill 3', 'Digit3'], s3: ['Skill 4', 'Digit4'],
  dodge: ['Dodge', 'Space'], flask: ['Flask', 'KeyQ'], rampage: ['Rampage', 'KeyR'], use: ['Interact', 'KeyE'],
  rally: ['Rally crew', 'KeyF'], emote: ['Signal crew', 'KeyG'], equip: ['Equip upgrade', 'KeyT'],
  gear: ['Gear', 'KeyI'], skills: ['Skills', 'KeyK'], stats: ['Stats', 'KeyC'], map: ['Map', 'KeyM'],
};
export const DEFAULT_KEYS = Object.fromEntries(Object.entries(ACTIONS).map(([k, v]) => [k, v[1]]));
const ALT = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ShiftLeft: 'dodge', Tab: 'map', KeyB: 'gear' };
export const keyName = c => (c || '').replace(/^Key|^Digit|^Numpad/, '').replace('Arrow', '').replace('ShiftLeft', 'Shift').replace('ShiftRight', 'RShift').replace('ControlLeft', 'Ctrl').replace('Escape', 'Esc');

// Round dead zone, rescaled, then curved.
export function shape(x, y) {
  const m = Math.hypot(x, y), dz = T.move.stickDeadZone;
  if (m < dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.move.stickCurve;
  return [x / m * k, y / m * k];
}
// Screen direction (x right, y down) to world, for a camera at `yaw`.
export const toWorld = (x, y, yaw) => [x * Math.cos(yaw) + y * Math.sin(yaw), -x * Math.sin(yaw) + y * Math.cos(yaw)];

const PAD = { 0: 'attack', 2: 's0', 3: 's1', 1: 's2', 5: 's3', 4: 'dodge', 7: 'attack', 6: 'flask', 12: 'use', 13: 'rampage', 14: 'rally', 15: 'emote', 9: 'pause', 8: 'gear' };

export class Input {
  // hooks: active(), act(name, aim), aimable(slot), yaw(), click(x,y,phase), tap(x,y), key(e,a), mode(touch)
  constructor(prefs, hooks) {
    Object.assign(this, { prefs, hooks, held: [], stick: null, sx: 0, sy: 0, attack: new Set(), toggled: false, mouse: null, mouseAim: false, padPrev: [], padMove: [0, 0], aimDrag: null });
    const surf = $('surface'), stick = $('stick'), knob = $('knob');
    const cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch {} };

    surf.addEventListener('pointerdown', e => {
      e.preventDefault(); if (!hooks.active()) return;
      if (e.pointerType === 'mouse') {
        hooks.mode(false); this.mouse = { x: e.clientX, y: e.clientY }; this.mouseAim = true;
        if (e.button === 2) return hooks.act('s0', 'mouse');
        if (e.button === 1) return hooks.act('dodge');
        if (e.button !== 0) return;
        cap(surf, e); this.mouseDown = true; hooks.click(e.clientX, e.clientY, 'down', e.shiftKey); return;
      }
      hooks.mode(true);
      if (this.stick) return;
      cap(surf, e);
      this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false };
      stick.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; knob.style.transform = ''; stick.classList.add('on');
    });
    surf.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { this.mouse = { x: e.clientX, y: e.clientY }; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.mouseAim = true; return; }
      const s = this.stick; if (!s || s.id !== e.pointerId) return;
      let dx = e.clientX - s.x, dy = e.clientY - s.y; const R = T.move.stickRadiusPx, d = Math.hypot(dx, dy);
      if (d > 10) s.moved = true;
      if (d > R) { // drag the base along so reversing is instant
        const pull = (d - R) / d; s.x += dx * pull; s.y += dy * pull; dx -= dx * pull; dy -= dy * pull;
        stick.style.transform = `translate(${s.x}px, ${s.y}px)`;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      [this.sx, this.sy] = shape(dx / R, dy / R);
    });
    const end = e => {
      if (e.pointerType === 'mouse') { if (this.mouseDown) { this.mouseDown = false; hooks.click(e.clientX, e.clientY, 'up'); } return; }
      const s = this.stick; if (!s || s.id !== e.pointerId) return;
      if (e.type === 'pointerup' && !s.moved && performance.now() - s.t < 300 && hooks.active()) hooks.tap(e.clientX, e.clientY);
      this.dropStick();
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surf.addEventListener(t, end);
    surf.addEventListener('contextmenu', e => e.preventDefault());

    for (const b of document.querySelectorAll('#controls [data-a]')) {
      const a = /^\d$/.test(b.dataset.a) ? 's' + b.dataset.a : b.dataset.a;
      b.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation(); if (!hooks.active()) return;
        if (e.pointerType !== 'mouse') hooks.mode(true);
        cap(b, e); b.classList.add('down');
        if (a === 'attack') return this.holdAttack(e.pointerId, true);
        if (a[0] === 's' && a.length === 2 && e.pointerType !== 'mouse' && prefs.dragAim && hooks.aimable(+a[1])) { this.aimDrag = { id: e.pointerId, a, x: e.clientX, y: e.clientY, dx: 0, dy: 0, on: false }; return; }
        hooks.act(a);
      });
      b.addEventListener('pointermove', e => { const d = this.aimDrag; if (!d || d.id !== e.pointerId) return; d.dx = e.clientX - d.x; d.dy = e.clientY - d.y; if (Math.hypot(d.dx, d.dy) > T.move.aimDragStartPx) d.on = true; });
      const up = e => {
        b.classList.remove('down');
        if (a === 'attack') this.holdAttack(e.pointerId, false);
        const d = this.aimDrag;
        if (d && d.id === e.pointerId) { this.aimDrag = null; if (e.type === 'pointerup' && hooks.active()) hooks.act(a, d.on ? this.dragVec(d) : null); }
      };
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
      b.addEventListener('click', e => { if (e.detail === 0 && hooks.active()) { if (a === 'attack') hooks.act('attack'); else hooks.act(a); } });
    }

    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || e.target.closest?.('input,select,textarea')) return;
      const a = this.actionFor(e.code);
      if (hooks.key(e, a)) return;
      if (!a || !hooks.active()) return;
      if ((e.code === 'Space' || e.code === 'Enter') && e.target.closest?.('#tr button, #quickEquip') && e.target.matches(':focus-visible')) return;
      e.preventDefault();
      if (e.repeat) return;
      if (['up', 'down', 'left', 'right'].includes(a)) { this.held = this.held.filter(k => k !== a); this.held.push(a); return; }
      if (a === 'attack') return this.holdAttack(e.code, true);
      hooks.act(a, this.mouseAim && this.mouse && prefs.mouseAim ? 'mouse' : null);
    });
    addEventListener('keyup', e => { const a = this.actionFor(e.code); this.held = this.held.filter(k => k !== a); if (a === 'attack') this.holdAttack(e.code, false); });
    addEventListener('blur', () => this.clear());
  }
  actionFor(code) { for (const k in this.prefs.keys) if (this.prefs.keys[k] === code) return k; return ALT[code]; }
  dragVec(d) { const m = Math.min(1, Math.hypot(d.dx, d.dy) / T.move.aimDragFullPx), l = Math.hypot(d.dx, d.dy) || 1; const [x, z] = toWorld(d.dx / l, d.dy / l, this.hooks.yaw()); return { x, z, m }; }
  get aiming() { return this.aimDrag?.on ? { slot: +this.aimDrag.a[1], ...this.dragVec(this.aimDrag) } : null; }
  holdAttack(src, on) {
    if (this.prefs.attackMode === 'toggle') { if (on) { this.toggled = !this.toggled; if (this.toggled) this.hooks.act('attack'); } return; }
    if (on) { this.attack.add(src); this.hooks.act('attack'); } else this.attack.delete(src);
  }
  get attacking() { return this.attack.size > 0 || this.toggled; }
  dropStick() { this.stick = null; this.sx = this.sy = 0; const s = $('stick'); s.classList.remove('on'); s.style.transform = ''; $('knob').style.transform = ''; }
  clear() { this.held = []; this.attack.clear(); this.toggled = false; this.aimDrag = null; this.mouseDown = false; this.dropStick(); for (const b of document.querySelectorAll('.ab.down')) b.classList.remove('down'); }

  poll() {
    const pads = navigator.getGamepads?.() || []; this.padMove = [0, 0];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      this.padMove = shape(p.axes[0] || 0, p.axes[1] || 0);
      p.buttons.forEach((b, i) => {
        const was = this.padPrev[i], now = b.pressed; this.padPrev[i] = now; if (was === now) return;
        const a = PAD[i]; if (!a) return;
        if (now) this.mouseAim = false;
        if (a === 'pause' || a === 'gear') { if (now) this.hooks.act(a); return; }
        if (!this.hooks.active()) { if (now && i === 0) this.hooks.act('confirm'); return; }
        if (a === 'attack') this.holdAttack('pad' + i, now); else if (now) this.hooks.act(a);
      });
      break;
    }
  }
  // World-space movement intent.
  move() {
    let x = this.sx + this.padMove[0], y = this.sy + this.padMove[1];
    // Newest key wins on each axis.
    let kx = 0, ky = 0;
    for (const k of this.held) { if (k === 'left') kx = -1; else if (k === 'right') kx = 1; else if (k === 'up') ky = -1; else ky = 1; }
    if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
    return toWorld(x, y, this.hooks.yaw());
  }
}
