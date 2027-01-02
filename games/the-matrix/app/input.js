// Keyboard, mouse, gamepad and touch folded into the simulation's actions.
import { BINDINGS, LABELS, PAD } from '../core/input.js';
import { T } from '../core/tuning.js';

export const DEFAULT_KEYS = { ...Object.fromEntries(Object.entries(BINDINGS).map(([k, v]) => [k, v.filter(c => !/^(Alt|Control)/.test(c))])), emote: ['KeyB'], camL: ['KeyN'], camR: ['KeyM'] };
DEFAULT_KEYS.dodge = ['KeyC', 'KeyH'];
export const NAMES = { up: 'Move forward', down: 'Move back', left: 'Move left', right: 'Move right', ...LABELS, emote: 'Signal crew', camL: 'Turn camera left', camR: 'Turn camera right' };
const KN = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'RShift', Escape: 'Esc', Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Space: 'Space', Backquote: '`', CapsLock: 'Caps' };
export const keyName = c => (!c ? '—' : KN[c] || c.replace(/^(Key|Digit|Numpad)/, ''));
const PADN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→'];
export const TOUCHN = { jump: 'Jump', attack: 'Hit', heavy: 'Heavy', aim: 'Aim', dodge: 'Dodge', counter: 'Parry', interact: 'Use', focus: 'Focus', special: 'Power', sprint: 'Run', crouch: 'Duck', reload: 'Reload', swap: 'Swap', lock: 'Lock', skip: 'Skip' };
const HOLD = ['sprint', 'aim'];

export function shape(x, y, dz = 0.18, curve = 1.6) { const m = Math.hypot(x, y); if (m <= dz) return [0, 0]; const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m; return [x * k, y * k]; }

export class Devices {
  constructor(surface, prefs) {
    this.surface = surface; this.prefs = prefs; this.enabled = false; this.g = null;
    this.held = new Map(); this.order = 0; this.latch = {}; this.look = [0, 0]; this.stick = [0, 0]; this.padPrev = []; 
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.rebind();
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    let drag = null;
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); if (this.enabled) this.tapWorld(); return; }
      if (!this.enabled || e.pointerType !== 'mouse') return;
      this.setDevice('keys');
      if (this.g?.ui.qte && e.button === 0) { this.down(this.g.ui.qte.action, 'Mouse0'); return; }
      if (this.g?.cine) { this.tap('interact'); return; }
      const code = 'Mouse' + e.button, a = this.map[code];
      if (this.setPiece && !this.locked) {
        // Set pieces: the free mouse steers and a held button holds.
        const only = this.g.ui.touch?.length === 1 ? this.g.ui.touch[0] : null;
        const act = e.button === 0 && only && LABELS[only] ? only : a;
        try { surface.setPointerCapture(e.pointerId); } catch { /* */ }
        if (act) this.down(act, code);
        return;
      }
      if (this.locked || (!this.dragMode && this.wantsLock())) {
        if (!this.locked) { this.lock(); if (!this.g.combat?.enc && !this.g.ui.activity) return; }
        if (a) this.down(a, code);
      } else { drag = { x: e.clientX, y: e.clientY, m: 0, a, code }; try { surface.setPointerCapture(e.pointerId); } catch { /* */ } if (a && e.button !== 0) { this.down(a, code); drag.fired = true; } }
    });
    addEventListener('pointermove', e => {
      if (!this.enabled || e.pointerType !== 'mouse') return;
      const s = T.camSens * this.prefs.sens;
      if (this.locked) { this.look[0] += clampD(e.movementX) * s; this.look[1] += clampD(e.movementY) * s * (this.prefs.invert ? -1 : 1); }
      else if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); this.look[0] += dx * s * 1.8; this.look[1] += dy * s * 1.8 * (this.prefs.invert ? -1 : 1); }
      else if (this.setPiece) {
        const I = this.g.input; I.ax = (e.clientX / innerWidth) * 2 - 1; I.ay = 1 - (e.clientY / innerHeight) * 2;
        // steer() adds look to the cursor, so hand it the value that lands back under the pointer.
        const lx = clampD(e.movementX) * s * 1.4, ly = clampD(e.movementY) * s * 1.4;
        this.look[0] += lx; this.look[1] += ly; this.point = [I.ax, I.ay];
      }
    });
    const up = e => { if (e.pointerType !== 'mouse') return; if (drag) { if (!drag.fired && drag.a && drag.m < 10) this.tap(drag.a); drag = null; } this.up('Mouse' + e.button); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === surface; if (this.locked) this.everLocked = true; if (was && !this.locked && this.enabled && this.wantsLock()) this.onPause?.(); });
  }
  rebind() { this.map = {}; for (const [a, ks] of Object.entries(this.prefs.keys)) for (const k of ks) this.map[k] = a; }
  get dragMode() { return this.prefs.dragLook || this.noLock; }
  // A staged interaction with its own controls, as opposed to walking or running.
  get setPiece() { const g = this.g; return !!g?.ui.activity && g.ctrl === 'none'; }
  wantsLock() { const g = this.g; return !!g && !g.auto && !this.dragMode && this.device === 'keys' && !g.ui.choices && (g.free || !!g.ui.activity); }
  lock() { if (this.locked) return; if (!this.surface.requestPointerLock) { this.noLock = true; return; } const no = () => { if (!this.everLocked) this.noLock = true; }; try { this.surface.requestPointerLock()?.catch?.(no); } catch { no(); } }
  unlock() { if (document.pointerLockElement) { this.locked = false; document.exitPointerLock(); } }
  setDevice(d) { if (d !== this.device) { this.device = d; if (d !== 'keys') this.unlock(); this.onDevice?.(d); } }
  label(a) {
    const own = this.device === 'touch' && this.g?.ui.labels?.[a]; if (own) return own;
    if (a === 'move') { if (this.device !== 'keys') return 'left stick'; const k = ['up', 'left', 'down', 'right'].map(k => keyName(this.prefs.keys[k][0])); return k.join(k.every(c => c.length === 1) ? '' : '/'); }
    if (this.device === 'pad') return PAD[a] !== undefined ? PADN[PAD[a]] : '';
    if (this.device === 'touch') return a === 'attack' && this.fireLabel ? this.fireLabel : TOUCHN[a] || '';
    return keyName((this.prefs.keys[a] || [])[0]);
  }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(e.code); return; }
    if (!down) this.up(e.code);
    if (!this.enabled || e.metaKey || e.ctrlKey) return;
    if (e.composedPath().some(n => n.matches?.('dialog,input,select,textarea'))) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (down && !e.repeat) { e.preventDefault(); this.onPause?.(); } return; }
    if (/^Digit[1-9]$/.test(e.code)) { if (down && !e.repeat && this.g) this.g.input.choice = +e.code[5] - 1; return; }
    if (this.g?.ui.choices && (e.code === 'Enter' || e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'KeyW' || e.code === 'KeyS')) { e.preventDefault(); if (down && !e.repeat) this.onChoiceKey?.(e.code); return; }
    const a = this.map[e.code]; if (!a) return;
    e.preventDefault(); if (!down || e.repeat) return;
    this.setDevice('keys'); this.down(a, e.code);
  }
  down(a, src) {
    if (!this.enabled || !this.g) return;
    if (a === 'emote') return this.onEmote?.();
    this.held.set(src, { a, n: ++this.order });
    if (this.prefs.toggle && HOLD.includes(a)) { this.latch[a] = !this.latch[a]; this.latch[a] ? this.g.input.press(a) : this.g.input.release(a); return; }
    if (LABELS[a]) this.g.input.press(a);
  }
  up(src) {
    const h = this.held.get(src); if (!h) return; this.held.delete(src);
    if (this.prefs.toggle && HOLD.includes(h.a)) return;
    if (LABELS[h.a] && !this.has(h.a)) this.g?.input.release(h.a);
  }
  tap(a) { if (this.enabled && this.g) this.g.input.tap(a); }
  tapWorld() { const g = this.g; if (!g) return; if (g.ui.qte) this.tap(g.ui.qte.action); else if (g.cine) this.tap('interact'); else if (g.ui.tap && g.ui.touch?.length) this.tap(g.ui.touch[0]); }
  // Touching anywhere answers a timed prompt at once, and holds it for as long as the finger stays.
  grabQte(id) { const q = this.g?.ui.qte; if (!q || !this.enabled) return false; this.down(q.action, 'q' + id); return true; }
  has(a) { for (const h of this.held.values()) if (h.a === a) return true; return false; }
  last(a) { let n = 0; for (const h of this.held.values()) if (h.a === a && h.n > n) n = h.n; return n; }
  axis(n, p) { const a = this.last(n), b = this.last(p); return a === b ? 0 : b > a ? 1 : -1; }
  clear() { this.held.clear(); this.latch = {}; this.look = [0, 0]; this.stick = [0, 0]; this.g?.input.clear(); this.resetTouch?.(); }

  poll() {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    for (let i = 0; i < 17; i++) {
      const on = !!gp.buttons[i]?.pressed; if (on === !!this.padPrev[i]) continue; this.padPrev[i] = on;
      if (!on) { this.up('p' + i); continue; }
      this.setDevice('pad');
      if (!this.enabled) { this.onPadMenu?.(i); continue; }
      if (i === 9) { this.onPause?.(); continue; } if (i === 8) { this.onEmote?.(); continue; }
      const g = this.g;
      if (g.ui.choices) { this.onChoiceKey?.({ 12: 'ArrowUp', 13: 'ArrowDown', 0: 'Enter' }[i]); continue; }
      if (g.ui.qte && i < 4) { this.down(g.ui.qte.action, 'p' + i); continue; }
      if (g.cine) { if (i === 0) this.tap('interact'); if (i === 3 || i === 1) this.down('skip', 'p' + i); continue; }
      let a = Object.keys(PAD).find(k => PAD[k] === i && k !== 'skip');
      if (i === 7 && g.combat?.hud && g.player?.weapon !== 'fists') a = 'attack'; else if (i === 7 && (!g.can('focus') || g.ui.activity && !g.free && !g.ui.touch?.includes('focus'))) a = 'attack';
      if (a) this.down(a, 'p' + i);
    }
    const [x, y] = shape(gp.axes[0] || 0, -(gp.axes[1] || 0)), [rx, ry] = shape(gp.axes[2] || 0, gp.axes[3] || 0);
    if (x || y || rx || ry) this.setDevice('pad');
    this.pad = { x, y, rx, ry };
  }
  rumble(s, ms) {
    if (!this.prefs.rumble) return;
    try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ }
  }
  // Write continuous state before a simulation step.
  apply(dt) {
    const g = this.g, I = g.input; I.device = this.device; I.namer ||= a => this.label(a);
    if (g.auto) return;
    let x = this.axis('left', 'right'), y = this.axis('down', 'up');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.stick[0] || this.stick[1]) { [x, y] = this.stick; const run = Math.hypot(x, y) > 0.97 && this.stickFar; if (run !== !!this.autoRun) { this.autoRun = run; run ? I.press('sprint') : I.release('sprint'); } }
    else if (this.autoRun) { this.autoRun = false; I.release('sprint'); }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    I.mx = x; I.my = y;
    const k = this.prefs.sens;
    I.lookX += this.look[0] + (this.axis('camL', 'camR') * 2.4 + (this.pad?.rx || 0) * 3 * k) * dt;
    I.lookY += this.look[1] + (this.pad?.ry || 0) * 2 * k * dt * (this.prefs.invert ? -1 : 1);
    this.look = [0, 0];
    if (this.point) { if (g.ui.activity && !x && !y) { I.ax = this.point[0] - I.lookX * 2; I.ay = this.point[1] + I.lookY * 2; } this.point = null; }
    for (const a of HOLD) if (this.latch[a] && !I.down[a]) I.down[a] = true;
    I.assist = this.device !== 'keys' && this.prefs.assist;
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };
    let id = null, cx = 0, cy = 0, moved = 0; const R = 56;
    const place = () => { stick.style.transform = ''; const r = stick.getBoundingClientRect(); stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; };
    const reset = () => { id = null; this.stick = [0, 0]; this.stickFar = false; knob.style.transform = stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); moved = Math.max(moved, d); this.stickFar = d > R * 1.5;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; this.stick = shape(dx / R, -dy / R, 0.1, 1.1);
    };
    const drop = e => this.up('q' + e.pointerId);
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, drop);
    zone.addEventListener('pointerdown', e => { if (this.enabled && this.g?.ui.qte && (this.g.cine || !this.g.free)) { e.preventDefault(); this.grabQte(e.pointerId); return; } if (id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); if (this.g?.cine) return this.tapWorld(); moved = 0; id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id); stick.classList.add('on'); place(); move(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) { reset(); if (t === 'pointerup' && moved < 12 && this.g?.ui.tap) this.tapWorld(); } });
    let lid = null, lx = 0, ly = 0, lm = 0;
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; lm = !this.g?.free && this.grabQte(e.pointerId) ? 99 : 0; cap(lookZ, lid); });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; const s = 0.0065 * this.prefs.sens, dx = e.clientX - lx, dy = e.clientY - ly; lm += Math.abs(dx) + Math.abs(dy); this.look[0] += dx * s; this.look[1] += dy * s * 0.8 * (this.prefs.invert ? -1 : 1); lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId !== lid) return; lid = null; if (t === 'pointerup' && lm < 12) this.tapWorld(); });
    this.pads = root.querySelector('#pads'); this.padOff = [];
    this.resetTouch = () => { reset(); lid = null; this.padOff.forEach(f => f()); };
    this.cap = cap;
  }
  // Lay out context buttons around the bottom-right corner.
  setPads(list, hot) {
    const narrow = innerWidth < 560, sig = list.join() + (narrow ? '#' : '');
    const own = this.g?.ui.labels;
    const key = sig + '|' + hot + '|' + (this.fireLabel || '') + '|' + (own ? JSON.stringify(own) : ''); if (key === this.padKey) return;
    const same = this.padKey?.split('|')[0] === sig; this.padKey = key;
    if (!same) {
      this.padOff.forEach(f => f()); this.padOff = [];
      this.pads.classList.toggle('narrow', narrow);
      const SLOTS = narrow ? [[0, 0], [88, 0], [80, 64], [10, 88], [150, 0], [142, 62], [72, 128], [8, 152]] : [[0, 0], [100, 4], [84, 78], [10, 100], [168, 10], [156, 84], [118, 146], [40, 168]];
      // Height the buttons reach above the bottom edge.
      this.padTop = list.length ? 16 + Math.max(...SLOTS.slice(0, list.length).map((q, i) => q[1] + (i ? (narrow ? 58 : 62) : (narrow ? 80 : 88)))) : 0;
      this.pads.replaceChildren(...list.slice(0, 8).map((a, i) => {
        const b = document.createElement('button'); b.dataset.act = a; b.className = i ? '' : 'big'; b.style.right = SLOTS[i][0] + 'px'; b.style.bottom = SLOTS[i][1] + 'px'; b.setAttribute('aria-pressed', 'false');
        let pid = null; const off = () => { pid = null; this.up('t' + a); b.setAttribute('aria-pressed', 'false'); }; this.padOff.push(off);
        let px = 0, py = 0;
        b.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; pid = e.pointerId; px = e.clientX; py = e.clientY; this.cap(b, pid); b.setAttribute('aria-pressed', 'true'); this.down(a, 't' + a); });
        // Keep aiming with the thumb that holds the button.
        b.addEventListener('pointermove', e => { if (e.pointerId !== pid || !this.enabled) return; const s = 0.0065 * this.prefs.sens; this.look[0] += (e.clientX - px) * s; this.look[1] += (e.clientY - py) * s * 0.8 * (this.prefs.invert ? -1 : 1); px = e.clientX; py = e.clientY; });
        for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { if (e.pointerId === pid) off(); });
        b.addEventListener('click', e => { if (e.detail === 0) this.tap(a); });
        return b;
      }));
    }
    for (const b of this.pads.children) { const a = b.dataset.act; b.textContent = own?.[a] || (a === 'attack' && this.fireLabel ? this.fireLabel : TOUCHN[a] || a); b.setAttribute('aria-label', own?.[a] || LABELS[a] || a); b.classList.toggle('hot', a === hot); }
  }
}
const clampD = v => Math.max(-300, Math.min(300, v || 0));
