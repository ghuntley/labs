// Keyboard, mouse, gamepad and touch.
import { KEYS, PAD, ACTIONS } from '../engine/input.js';
import { TUNE } from '../engine/tune.js';

const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3'];
export const TOUCH_NAMES = { use: 'Use', jump: 'Jump', hit: 'Hit', heavy: 'Smash', grab: 'Grab', dodge: 'Dodge', roar: 'Roar', run: 'Run', sneak: 'Sneak', skip: 'Skip' };
// Activities played with one button and no stick: a touch anywhere presses it.
export const ONE_BUTTON = /^(charge|steady|tug|rhythm|creep|hush|pluck|pour)$/;
export const NO_STICK = /^(charge|steady|tug|rhythm|echo|cook|creep|hush|pluck|pour|evade)$/;
export const keyName = k => ({ Mouse0: 'Click', Mouse1: 'Middle click', Mouse2: 'Right click', ShiftLeft: 'Shift', ShiftRight: 'R Shift', ControlLeft: 'Ctrl', Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter' }[k] || k.replace(/^(Key|Digit)/, ''));

export class Devices {
  constructor(canvas, prefs) {
    this.canvas = canvas; this.prefs = prefs; this.g = null; this.on = false; this.keys = new Set(); this.sent = {}; this.queue = []; this.lx = 0; this.ly = 0; this.stick = [0, 0]; this.padPrev = []; this.cursor = null; this.sel = 0;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.rebind();
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.clear());
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousedown', e => {
      if (!this.on || this.device === 'touch' && performance.now() - (this.touched || 0) < 800) return;
      this.setDevice('keys'); this.drag = true;
      const g = this.g; if (!g) return;
      if (g.ui.prompt && !g.ui.choice) { this.mouseAct = g.ui.prompt.action; this.send(this.mouseAct, true); return; }
      if (g.cine || g.still) { const a = g.ui.use?.action || 'use'; this.send(a, true); this.send(a, false); return; }
      if (g.ui.game && g.control === 'none') { this.aimAt(e); const L = g.ui.buttons || [], m = this.map['Mouse' + e.button], b = this.half(e) || (e.button && L.includes(m) ? m : L[0]); if (b) { this.mouseAct = b; this.send(b, true); } return; }
      if (!this.locked && !prefs.dragLook && g.free && canvas.requestPointerLock) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} this.lockTry = true; return; }
      const a = this.map['Mouse' + e.button]; if (a) this.send(a, true);
    });
    addEventListener('mouseup', e => { this.drag = false; if (this.mouseAct) { this.send(this.mouseAct, false); this.mouseAct = null; return; } const a = this.map['Mouse' + e.button]; if (a) this.send(a, false); });
    addEventListener('mousemove', e => {
      if (!this.on || !this.g) return;
      if (this.g.ui.game && this.g.control === 'none' && !this.locked) { this.aimAt(e); return; }
      if (this.locked || this.drag) this.look(e.movementX || 0, e.movementY || 0, 1);
    });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === canvas; if (was && !this.locked && this.on && !this.quietUnlock) this.onPause?.(); this.quietUnlock = false; });
  }
  rebind() { this.map = {}; for (const [a, ks] of Object.entries(this.prefs.keys || KEYS)) for (const k of ks) this.map[k] = a; }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  unlock() { if (this.locked) { this.quietUnlock = true; document.exitPointerLock(); } }
  clear() { this.keys.clear(); this.sent = {}; this.mouseAct = null; this.queue = []; this.stick = [0, 0]; this.lx = this.ly = 0; this.drag = false; this.cursor = null; this.g?.input.clear(); this.resetTouch?.(); }
  look(dx, dy, k) { const s = TUNE.camRadPerPx * this.prefs.sens * k; this.lx += dx * s; this.ly += dy * s * (this.prefs.invert ? -1 : 1); }
  aimAt(e) { this.cursor = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; }
  send(a, down) { this.queue.push([a, down]); }
  label(a) {
    if (a === 'move') return { keys: ['up', 'left', 'down', 'right'].map(k => keyName(this.prefs.keys[k][0])).join(''), pad: 'left stick', touch: 'the stick' }[this.device];
    if (this.device === 'touch') return a === 'up' ? 'the stick up' : this.g?.ui.labels?.[a] || TOUCH_NAMES[a] || a;
    if (this.device === 'pad') return a === 'up' ? 'the stick up' : PAD_NAMES[PAD[a]] || a;
    const ks = this.prefs.keys[a] || KEYS[a] || [a], L = this.lanes();
    if (L) { const i = L.indexOf(a); if (i >= 0) return String(i + 1); }
    if (this.g?.ui.prompt?.action === a && /^Mouse/.test(ks[0])) return keyName(ks.find(k => !/^Mouse/.test(k)) || ks[0]);
    return keyName(ks[0]);
  }
  // Minigames with several buttons answer to 1, 2, 3, 4 as well.
  lanes() { const u = this.g?.ui; return u?.game && this.g.control === 'none' && u.buttons?.length > 1 && u.buttons.length <= 4 && u.game.kind !== 'course' && u.game.kind !== 'evade' ? u.buttons : null; }
  // Dodging left and right: each half of the screen is a direction.
  half(e) { const u = this.g?.ui; return u?.game?.kind === 'evade' && u.buttons?.length === 2 ? u.buttons[e.clientX < innerWidth / 2 ? 0 : 1] : null; }
  // What a press means right now.
  route(a) {
    const G = this.g.ui;
    if (G.prompt && (a === 'use' || a === 'jump')) return G.prompt.action;
    if (G.game && G.game.kind !== 'evade' && (a === 'use' || a === 'jump') && G.buttons?.length && !G.buttons.includes(a)) return G.buttons[0];
    if (G.use && !G.game && (a === 'use' || (a === 'jump' && this.g.still))) return G.use.action;
    return a;
  }
  press(src, a, down) { if (down) { this.sent[src] = a; this.send(a, true); } else { this.send(this.sent[src] || a, false); delete this.sent[src]; } }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    if (!this.on || !this.g || e.target?.matches?.('input,select,textarea')) return;
    if (down && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); this.onPause?.(); return; }
    if (down && e.code === 'KeyG' && !e.repeat) this.onEmote?.();
    this.setDevice('keys');
    const ch = this.g.ui.choice;
    if (ch && down) {
      const n = /^(Digit|Numpad)([1-9])$/.exec(e.code); if (n) { this.queue.push(['pick', +n[2] - 1]); return; }
      const k = this.map[e.code], len = ch.items.length;
      if (k === 'up' || k === 'down') { e.preventDefault(); this.sel = this.keyed === ch ? (this.sel + (k === 'up' ? len - 1 : 1)) % len : k === 'up' ? len - 1 : 0; this.keyed = ch; return; }
      if ((k === 'use' || k === 'jump') && this.keyed === ch) { e.preventDefault(); if (!e.repeat) this.queue.push(['pick', Math.min(this.sel, len - 1)]); return; }
    }
    const num = /^(Digit|Numpad)([1-4])$/.exec(e.code);
    if (num && !this.map[e.code]) { const L = this.lanes(); if (down ? L?.[num[2] - 1] : this.sent[e.code]) { e.preventDefault(); if (!e.repeat) this.press(e.code, L?.[num[2] - 1], down); } return; }
    const a = this.map[e.code]; if (!a) return;
    e.preventDefault(); if (e.repeat) return;
    if (down) this.keys.add(a); else this.keys.delete(a);
    if (ACTIONS.includes(a)) this.press(e.code, this.route(a), down);
  }
  poll(dt) {
    const pads = navigator.getGamepads?.() || []; this.padMove = null;
    for (const p of pads) {
      if (!p?.connected) continue;
      const dz = (x, y) => { const l = Math.hypot(x, y); if (l < 0.18) return [0, 0]; const k = Math.min(1, (l - 0.18) / 0.8) ** 1.4 / l; return [x * k, y * k]; };
      const [x, y] = dz(p.axes[0] || 0, p.axes[1] || 0), [rx, ry] = dz(p.axes[2] || 0, p.axes[3] || 0);
      const now = p.buttons.map(b => b.pressed), edge = i => now[i] && !this.padPrev[i];
      if (x || y || rx || ry || now.some(Boolean)) this.setDevice('pad');
      if (!this.on) { for (let i = 0; i < now.length; i++) if (edge(i)) this.onMenu?.(i); }
      else if (this.g) {
        this.padMove = [x, -y]; this.look(rx * 900 * dt, ry * 650 * dt, 1);
        if (edge(9)) this.onPause?.(); if (edge(8)) this.onEmote?.();
        const ch = this.g.ui.choice;
        if (ch) { if (edge(12)) this.sel = (this.sel + ch.items.length - 1) % ch.items.length; if (edge(13)) this.sel = (this.sel + 1) % ch.items.length; if (edge(0)) this.queue.push(['pick', Math.min(this.sel, ch.items.length - 1)]); }
        else {
          for (const [a, i] of Object.entries(PAD)) if (!!now[i] !== !!this.padPrev[i]) this.press('pad' + i, this.route(a), !!now[i]);
          if (!!now[14] !== !!this.padPrev[14]) this.send('skip', !!now[14]);
        }
      }
      this.padPrev = now; break;
    }
  }
  apply() {
    const g = this.g; if (!g) return; const i = g.input; i.device = this.device; i.namer ||= a => this.label(a); i.assist = this.prefs.assist;
    if (g.auto) { this.queue = []; return; }
    for (const [a, d] of this.queue) { if (a === 'pick') { i.pick = d; this.sel = 0; } else if (d) i.press(a); else i.release(a); }
    this.queue = [];
    // With opposite keys down, the newest wins.
    let x = 0, y = 0; for (const k of this.keys) { if (k === 'left') x = -1; else if (k === 'right') x = 1; else if (k === 'up') y = 1; else if (k === 'down') y = -1; }
    if (this.padMove && (this.padMove[0] || this.padMove[1])) [x, y] = this.padMove;
    if (this.device === 'touch') { [x, y] = this.stick; i.held.run = Math.hypot(x, y) > 0.97 && !g.ui.game; }
    if (this.prefs.toggleRun && this.device !== 'touch') { if (i.hit.run) this.runOn = !this.runOn; i.held.run = !!this.runOn; }
    i.x = x; i.y = y; i.lookX = this.lx; i.lookY = this.ly; this.lx = this.ly = 0;
    if (this.cursor && (x || y)) this.cursor = null;
    if (this.cursor && g.ui.game) { const k = g.ui.game.cursorScale || [1, 1]; i.cx = this.cursor[0] * k[0]; i.cy = this.cursor[1] * k[1]; }
    if (!g.ui.game) this.cursor = null;
  }
  bindTouch(el) {
    const pad = el.querySelector('#stick'), knob = pad.firstElementChild, zone = el.querySelector('#lookzone');
    let sid = null, ox = 0, oy = 0; const looks = new Map();
    this.resetTouch = () => { sid = null; looks.clear(); knob.style.transform = ''; pad.classList.remove('on'); pad.style.left = pad.style.top = ''; };
    const R = 52;
    const moveStick = e => { let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy); if (l > R) { dx *= R / l; dy *= R / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; this.stick = [dx / R, -dy / R]; };
    zone.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return; this.touched = performance.now(); this.setDevice('touch'); e.preventDefault();
      try { zone.setPointerCapture(e.pointerId); } catch {}
      const g = this.g; if (!g) return;
      const still = g.ui.game && g.control === 'none';
      if (g.ui.prompt && !g.ui.choice) { this.send(g.ui.prompt.action, true); looks.set(e.pointerId, { act: g.ui.prompt.action }); return; }
      if (g.cine || g.still) { const a = g.ui.use?.action || 'use'; this.send(a, true); this.send(a, false); return; }
      if (still && ONE_BUTTON.test(g.ui.game.kind) && g.ui.buttons?.length === 1) { const a = g.ui.buttons[0]; this.send(a, true); looks.set(e.pointerId, { act: a }); return; }
      if (still && this.half(e)) { const a = this.half(e); this.send(a, true); looks.set(e.pointerId, { act: a }); return; }
      if (still && NO_STICK.test(g.ui.game.kind)) return;
      if (g.ui.game?.kind === 'scrub') { looks.set(e.pointerId, { rub: true, x: e.clientX, d: 0 }); return; }
      if (g.ui.game?.cursor) { this.aimAt(e); looks.set(e.pointerId, { aim: true, t: performance.now(), x: e.clientX, y: e.clientY }); return; }
      if (sid === null && (still || (e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.35))) { sid = e.pointerId; ox = e.clientX; oy = e.clientY; pad.style.left = ox + 'px'; pad.style.top = oy + 'px'; pad.classList.add('on'); moveStick(e); }
      else looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId === sid) return moveStick(e);
      const l = looks.get(e.pointerId); if (!l || l.act) return;
      if (l.aim) return this.aimAt(e);
      if (l.rub) { const dx = e.clientX - l.x; if (Math.abs(dx) > 24) { const d = Math.sign(dx); if (d !== l.d) { const b = this.g?.ui.buttons?.[0] || 'use'; this.send(b, true); this.send(b, false); } l.d = d; l.x = e.clientX; } return; }
      this.look(e.clientX - l.x, e.clientY - l.y, 1.8); l.x = e.clientX; l.y = e.clientY;
    });
    const up = e => { this.touched = performance.now(); if (e.pointerId === sid) { sid = null; this.stick = [0, 0]; knob.style.transform = ''; pad.classList.remove('on'); pad.style.left = pad.style.top = ''; } const l = looks.get(e.pointerId); looks.delete(e.pointerId);
      if (l?.act) this.send(l.act, false);
      // A quick tap on a target throws at it.
      if (l?.aim && e.type === 'pointerup' && this.g?.ui.game?.kind === 'aim' && performance.now() - l.t < 350 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 16) { const b = this.g.ui.buttons?.[0] || 'hit'; this.send(b, true); this.send(b, false); } };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, up);
  }
  bindButton(b, a) {
    let id = null;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.touched = performance.now(); id = e.pointerId; try { b.setPointerCapture(id); } catch {} b.classList.add('down'); this.send(b.dataset.act || a, true); b._act = b.dataset.act || a; });
    const up = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('down'); this.send(b._act, false); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
  }
  rumble(k, ms) { if (!this.prefs.rumble) return; if (this.device === 'touch') navigator.vibrate?.(Math.min(40, ms)); else if (this.device === 'pad') for (const p of navigator.getGamepads?.() || []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k })?.catch?.(() => {}); }
}
