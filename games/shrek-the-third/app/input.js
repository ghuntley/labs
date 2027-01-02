// Keyboard, mouse, gamepad and touch folded into abstract actions.
import { BINDINGS, LABELS, PAD, SHORT } from '../core/input.js';
import { T } from '../core/tuning.js';

export const DEFAULT_KEYS = { ...Object.fromEntries(Object.entries(BINDINGS).map(([k, v]) => [k, [...v]])), camL: ['KeyR'], camR: ['KeyT'], emote: ['KeyG'] };
export const NAMES = { up: 'Move forward', down: 'Move back', left: 'Move left', right: 'Move right', ...LABELS, camL: 'Turn camera left', camR: 'Turn camera right', emote: 'Wave to friends' };
const KN = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'RShift', Escape: 'Esc', Mouse0: 'Click', Mouse1: 'Middle click', Mouse2: 'Right click' };
export const keyName = c => (!c ? '—' : KN[c] || c.replace(/^(Key|Digit|Numpad)/, ''));
export const PADN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', '↑', '↓', '←', '→'];
export function shape(x, y, dz = 0.18, curve = 1.4) { const m = Math.hypot(x, y); if (m <= dz) return [0, 0]; const k = Math.min(1, (m - dz) / (1 - dz)) ** curve / m; return [x * k, y * k]; }
const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };

export class Devices {
  constructor(surface, prefs) {
    Object.assign(this, { surface, prefs, enabled: false, g: null, held: new Map(), order: 0, look: [0, 0], stick: [0, 0], padPrev: [], latch: false, padOff: [] });
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    this.rebind();
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    let drag = null;
    surface.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled || !this.g) return; this.setDevice('keys');
      const g = this.g, code = 'Mouse' + e.button;
      if (g.ui.qte) return this.down(g.ui.qte.action, code);
      if (g.cine) return this.tap('use');
      cap(surface, e.pointerId);
      if (this.staged) { this.point(e); const only = g.ui.touch?.length === 1 ? g.ui.touch[0] : null; const a = e.button === 0 ? only || 'attack' : this.map[code]; if (a) this.down(a, code); return; }
      drag = { x: e.clientX, y: e.clientY, m: 0, a: this.map[code], code };
    });
    addEventListener('pointermove', e => {
      if (!this.enabled || e.pointerType === 'touch') return;
      if (this.staged) { this.point(e); if (!this.g.ui.pointer) { this.look[0] += (e.movementX || 0) * T.camSens; this.look[1] += (e.movementY || 0) * T.camSens; } return; }
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy);
      this.turn(dx * T.camSens * 2, dy * T.camSens * 2);
    });
    const up = e => { if (e.pointerType === 'touch') return; if (drag) { if (drag.a && drag.m < 10 && e.type === 'pointerup') this.tap(drag.a); drag = null; } this.up('Mouse' + e.button); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  get staged() { return !!this.g?.ui.activity && this.g.ctrl === 'none'; }
  point(e) { if (this.g?.ui.pointer) this.pt = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; }
  turn(x, y) { this.look[0] += x * this.prefs.sens; this.look[1] += y * this.prefs.sens * (this.prefs.invert ? -1 : 1); }
  rebind() { this.map = {}; for (const [a, ks] of Object.entries(this.prefs.keys)) for (const k of ks) this.map[k] = a; }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  short(a) { const u = this.g?.ui; return u?.labels?.[a] || (!u?.activity && this.g?.play?.hud?.labels?.[a]) || (a === 'attack' && this.staged ? 'Act' : SHORT[a]) || a; }
  label(a) {
    if (this.device === 'touch') return a === 'move' ? 'the stick' : this.short(a);
    if (a === 'move') { if (this.device === 'pad') return 'left stick'; const k = ['up', 'left', 'down', 'right'].map(k => keyName(this.prefs.keys[k][0])); return k.join(k.every(c => c.length === 1) ? '' : '/'); }
    if (this.device === 'pad') return PADN[PAD[a]] || '';
    return keyName((this.prefs.keys[a] || [])[0]);
  }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); e.stopPropagation(); const c = this.capture; this.capture = null; c(e.code); return; }
    if (!down) this.up(e.code);
    if (!this.enabled || !this.g || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.composedPath().some(n => n.matches?.('dialog,input,select,textarea'))) return;
    const g = this.g;
    if (e.code === 'Escape' || e.code === 'KeyP') { if (down && !e.repeat) { e.preventDefault(); this.onPause?.(); } return; }
    if (/^Digit[1-9]$/.test(e.code)) { if (down && !e.repeat) g.input.choice = +e.code[5] - 1; return; }
    if (g.ui.choices && /^(Enter|Space|ArrowUp|ArrowDown|KeyW|KeyS|KeyE)$/.test(e.code)) { e.preventDefault(); if (down && !e.repeat) this.onChoiceKey?.(e.code === 'KeyE' ? 'Enter' : e.code); return; }
    const a = this.map[e.code]; if (!a) return;
    e.preventDefault(); if (!down || e.repeat) return;
    this.setDevice('keys');
    if (g.ui.qte && (a === 'jump' || a === 'use' || a === 'attack')) return this.down(g.ui.qte.action, e.code);
    this.down(a, e.code);
  }
  down(a, src) {
    if (!this.enabled || !this.g) return;
    if (a === 'emote') return this.onEmote?.();
    this.held.set(src, { a, n: ++this.order });
    if (!LABELS[a] && a !== 'emote') (this.taps ||= new Set()).add(a);
    if (a === 'sprint' && this.prefs.toggle) { this.latch = !this.latch; this.latch ? this.g.input.press(a) : this.g.input.release(a); return; }
    if (LABELS[a]) this.g.input.press(a);
  }
  up(src) { const h = this.held.get(src); if (!h) return; this.held.delete(src); if (h.a === 'sprint' && this.prefs.toggle) return; if (LABELS[h.a] && !this.last(h.a)) this.g?.input.release(h.a); }
  tap(a) { if (this.enabled && this.g) this.g.input.tap(a); }
  last(a) { let n = 0; for (const h of this.held.values()) if (h.a === a && h.n > n) n = h.n; return n; }
  axis(n, p) { const a = this.last(n), b = this.last(p); return a === b ? 0 : b > a ? 1 : -1; }
  clear() { this.held.clear(); this.taps?.clear(); this.latch = false; this.autoRun = false; this.look = [0, 0]; this.stick = [0, 0]; this.pt = null; this.g?.input.clear(); this.resetTouch?.(); }

  poll() {
    let gp = null; try { for (const p of navigator.getGamepads?.() || []) if (p?.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    for (let i = 0; i < 17; i++) {
      const on = !!gp.buttons[i]?.pressed; if (on === !!this.padPrev[i]) continue; this.padPrev[i] = on;
      if (!on) { this.up('p' + i); continue; }
      this.setDevice('pad'); const g = this.g;
      if (!this.enabled || !g) { this.onPadMenu?.(i); continue; }
      if (i === 9) { this.onPause?.(); continue; } if (i === 8) { this.onEmote?.(); continue; }
      if (g.ui.choices) { this.onChoiceKey?.({ 12: 'ArrowUp', 13: 'ArrowDown', 0: 'Enter' }[i]); continue; }
      if (g.ui.qte && i < 4) { this.down(g.ui.qte.action, 'p' + i); continue; }
      if (g.cine) { if (i === 0) this.tap('use'); if (i === 3 || i === 1) this.down('skip', 'p' + i); continue; }
      const a = Object.keys(PAD).find(k => PAD[k] === i && k !== 'skip'); if (a) this.down(a, 'p' + i);
    }
    const [x, y] = shape(gp.axes[0] || 0, -(gp.axes[1] || 0)), [rx, ry] = shape(gp.axes[2] || 0, gp.axes[3] || 0);
    if (x || y || rx || ry) this.setDevice('pad');
    this.pad = { x, y, rx, ry };
  }
  rumble(s, ms) { if (!this.prefs.rumble) return; try { if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s)); } catch { /* optional */ } }
  apply(dt) {
    const g = this.g, I = g.input; I.device = this.device; I.namer ||= a => this.label(a);
    if (g.auto) return;
    let x = this.axis('left', 'right'), y = this.axis('down', 'up');
    if (this.taps?.size) { const k = a => (this.taps.has(a) ? 1 : 0); x ||= k('right') - k('left'); y ||= k('up') - k('down'); this.taps.clear(); } if (x && y) { x *= Math.SQRT2 / 2; y *= Math.SQRT2 / 2; }
    const run = !!(this.stick[0] || this.stick[1]) && this.far && g.free;
    if (this.stick[0] || this.stick[1]) [x, y] = this.stick;
    if (run !== !!this.autoRun) { this.autoRun = run; run ? I.press('sprint') : I.release('sprint'); }
    if (this.pad && (this.pad.x || this.pad.y)) { x = this.pad.x; y = this.pad.y; }
    I.mx = x; I.my = y;
    I.lookX += this.look[0] + (this.axis('camL', 'camR') * 2.4 + (this.pad?.rx || 0) * 3 * this.prefs.sens) * dt;
    I.lookY += this.look[1] + (this.pad?.ry || 0) * 2 * this.prefs.sens * dt * (this.prefs.invert ? -1 : 1);
    this.look = [0, 0];
    if (this.pt) { [I.ax, I.ay] = this.pt; I.pointing = true; this.pt = null; } else if (x || y || I.lookX || I.lookY) I.pointing = false;
    if (this.latch) I.down.sprint = true;
    I.assist = this.device !== 'keys' && this.prefs.assist;
  }

  // A touch that is not steering: answers prompts, advances talk, or presses a tap-anywhere action.
  grab(id) {
    const g = this.g; if (!g || !this.enabled) return false;
    if (g.ui.qte) { this.down(g.ui.qte.action, 'q' + id); return true; }
    if (g.cine) { this.tap('use'); return true; }
    if (g.ui.tap && g.ui.touch?.length && this.staged) { this.down(g.ui.touch[0], 'q' + id); return true; }
    return false;
  }
  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone'), R = 54;
    let id = null, cx = 0, cy = 0, lid = null, lx = 0, ly = 0, lm = 0;
    const reset = () => { id = null; this.stick = [0, 0]; this.far = false; knob.style.transform = stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => { let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); this.far = d > R * 1.45; if (d > R) { dx *= R / d; dy *= R / d; } knob.style.transform = `translate(${dx}px,${dy}px)`; this.stick = shape(dx / R, -dy / R, 0.1, 1.1); };
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => this.up('q' + e.pointerId));
    const pointing = () => this.staged && this.g.ui.pointer;
    const aimTouch = e => { this.point(e); lid = e.pointerId; lm = -1; };
    zone.addEventListener('pointerdown', e => {
      if (!this.enabled || !this.g) return; e.preventDefault(); this.setDevice('touch');
      if (pointing()) { cap(zone, e.pointerId); return aimTouch(e); }
      if ((this.g.cine || !this.g.free) && this.grab(e.pointerId)) return;
      if (id !== null) return; id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id);
      stick.style.transform = ''; const r = stick.getBoundingClientRect(); stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    const lookMove = e => { if (e.pointerId !== lid) return; if (lm < 0) return this.point(e); const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; lm += Math.abs(dx) + Math.abs(dy); this.turn(dx * 0.0065, dy * 0.005); };
    const lookEnd = e => { if (e.pointerId !== lid) return; lid = null; if (e.type === 'pointerup' && this.g) { if (lm < 0 && this.g.ui.touch?.length) this.tap(this.g.ui.touch[0]); else if (lm < 12 && this.g.ui.qte) this.tap(this.g.ui.qte.action); } };
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); else lookMove(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) { zone.addEventListener(t, e => { if (e.pointerId === id) reset(); else lookEnd(e); }); lookZ.addEventListener(t, lookEnd); }
    lookZ.addEventListener('pointerdown', e => {
      if (!this.enabled || !this.g || lid !== null) return; e.preventDefault(); this.setDevice('touch');
      if (pointing()) { cap(lookZ, e.pointerId); return aimTouch(e); }
      if (this.grab(e.pointerId)) return;
      lid = e.pointerId; lx = e.clientX; ly = e.clientY; lm = 0; cap(lookZ, e.pointerId);
    });
    lookZ.addEventListener('pointermove', lookMove);
    this.pads = root.querySelector('#pads');
    this.resetTouch = () => { reset(); lid = null; this.padOff.forEach(f => f()); };
  }
  setPads(list, hot) {
    const narrow = innerWidth < 560, snug = !narrow && innerWidth < 900 && innerHeight < 500, sig = list.join() + (narrow ? '#' : snug ? '~' : ''), key = sig + hot + list.map(a => this.short(a)).join();
    if (key === this.padKey) return; const same = this.sig === sig; this.padKey = key; this.sig = sig;
    if (!same) {
      this.padOff.forEach(f => f()); this.padOff = []; this.pads.classList.toggle('narrow', narrow);
      const S = narrow ? [[0, 0], [90, 0], [84, 66], [10, 92], [84, 132], [10, 158]] : [[0, 0], [100, 4], [84, 80], [8, 100], [170, 10], [158, 86]];
      const k = list.length > 3 && (narrow || snug) ? 0.84 : 1;   // a full set of buttons stays compact on phones
      this.padTop = list.length ? 16 + Math.max(...S.slice(0, list.length).map((q, i) => (q[1] + (i ? 62 : 86)) * k)) : 0;
      this.pads.replaceChildren(...list.slice(0, 6).map((a, i) => {
        const b = document.createElement('button'); b.dataset.act = a; b.className = i ? '' : 'big'; b.style.right = S[i][0] * k + 'px'; b.style.bottom = S[i][1] * k + 'px'; if (k < 1) { b.style.width = b.style.height = (i ? 62 : 86) * k + 'px'; b.style.fontSize = (i ? 12 : 14) + 'px'; }
        let pid = null, px = 0, py = 0; const off = () => { pid = null; this.up('t' + a); b.classList.remove('on'); }; this.padOff.push(off);
        b.addEventListener('pointerdown', e => { e.preventDefault(); if (!this.enabled) return; pid = e.pointerId; px = e.clientX; py = e.clientY; cap(b, pid); b.classList.add('on'); this.down(a, 't' + a); });
        b.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; this.turn((e.clientX - px) * 0.0065, (e.clientY - py) * 0.005); px = e.clientX; py = e.clientY; });
        for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, e => { if (e.pointerId === pid) off(); });
        b.addEventListener('click', e => { if (e.detail === 0) this.tap(a); });
        return b;
      }));
    }
    for (const b of this.pads.children) { const a = b.dataset.act; b.textContent = this.short(a); b.setAttribute('aria-label', this.short(a)); b.classList.toggle('hot', a === hot); }
  }
}
