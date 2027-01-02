// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from './tuning.js';
import { NO_INPUT } from './sim.js';

// [action, label, context]. Actions in different contexts may share a key.
export const ACTIONS = [['up', 'Forward / climb'], ['down', 'Back / dive'], ['left', 'Left'], ['right', 'Right'], ['act', 'Act / hold / tap'], ['alt', 'Undo / select all'], ['help', 'Hint'],
  ['sprint', 'Run'], ['give', 'Rally others'], ['lookL', 'Turn camera left'], ['lookR', 'Turn camera right'], ['skip', 'Skip dialogue'], ['journal', 'Journal'], ['pause', 'Pause'],
  ['fire', 'Fire beam', 'battle'], ['launch', 'Launch', 'battle'], ['rise', 'Rise', 'battle'], ['sink', 'Sink', 'battle'], ['shield', 'Shield stance', 'battle'], ['spin', 'Spin', 'battle'], ['brake', 'Brake', 'battle'],
  ['ab1', 'First command', 'fleet'], ['ab2', 'Second command', 'fleet'], ['ab3', 'Third command', 'fleet'], ['ab4', 'Fourth command', 'fleet'], ['cycle', 'Next squadron', 'fleet']];
export const DEFAULT_KEYS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  act: ['Space', 'KeyE', 'Enter'], alt: ['KeyU', 'Backspace'], help: ['KeyH'], sprint: ['ShiftLeft', 'ShiftRight'],
  give: ['KeyG'], lookL: ['KeyQ', 'KeyZ'], lookR: ['KeyR', 'KeyC'], skip: ['KeyX'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
  fire: ['KeyF', 'Enter'], launch: ['Space', 'ShiftLeft'], rise: ['KeyE'], sink: ['KeyQ', 'KeyC'], shield: ['KeyR'], spin: ['KeyV'], brake: ['KeyB'],
  ab1: ['KeyE'], ab2: ['KeyR'], ab3: ['KeyF'], ab4: ['KeyT'], cycle: ['KeyQ', 'KeyC'],
};
export const contextOf = a => ACTIONS.find(x => x[0] === a)?.[2] || '';
const NAMES = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', Escape: 'Esc' };
export const keyName = c => (!c ? '—' : NAMES[c] || c.replace(/^(Key|Digit)/, ''));
const MENU = new Set(['pause', 'journal', 'give', 'skip']);
const CTX = Object.fromEntries(ACTIONS.map(([a, , c]) => [a, c || '']));
const ARROWS = { ArrowLeft: 'lookL', ArrowRight: 'lookR', ArrowUp: 'lookU', ArrowDown: 'lookD' };

export function shapeStick(x, y, dz = T.stickDeadzone) {
  const m = Math.hypot(x, y); if (m <= dz) return [0, 0];
  const k = Math.min(1, (m - dz) / (1 - dz)) ** T.stickCurve / m; return [x * k, y * k];
}

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.enabled = false; this.mode = ''; this.surface = surface;
    this.held = new Set(); this.edge = new Set(); this.lx = this.ly = 0; this.pick = -1; this.tile = -1; this.back = false; this.latch = false; this.cmds = []; this.order = -1;
    this.touch = { x: 0, y: 0, held: new Set() }; this.padPrev = []; this.drag = null; this.locked = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    surface.addEventListener('contextmenu', e => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === surface;
      if (was && !this.locked) { this.held.delete('fire'); if (this.enabled && this.mode === 'battle' && !this.freeing) this.onMenu?.('pause'); }
      this.freeing = false;
    });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; setTimeout(() => { this.noLock = false; }, 3000); });
    document.addEventListener('mousemove', e => { if (this.locked && this.enabled && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) this.addLook(e.movementX * T.mouseAimRadPerPx, e.movementY * T.mouseAimRadPerPx); });
    surface.addEventListener('pointerdown', e => {
      if (this.mode === 'fleet' && this.enabled) { this.fieldDown(surface, e); return; }
      if (e.pointerType === 'touch') { this.setDevice('touch'); return; }
      if (!this.enabled) return;
      if (this.mode === 'battle') {
        this.setDevice('keys');
        if (e.button === 2) { this.edge.add('shield'); return; }
        if (e.button !== 0) return;
        if (this.locked) { this.press('fire'); this.mouseFire = true; return; }
        if (this.captureMouse()) return;
        this.capture_(surface, e); this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, fire: true }; this.press('fire'); return;
      }
      if (e.button !== 0) return;
      this.setDevice('keys');
      if (this.mode === 'talk') { this.onMenu?.('next'); return; }
      if (this.mode === 'hold' || this.mode === 'rhythm') { this.capture_(surface, e); this.drag = { id: e.pointerId, hold: true }; this.press('act'); return; }
      if (this.mode !== 'walk' && this.mode !== 'arena') return;
      this.capture_(surface, e);
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
    });
    surface.addEventListener('pointermove', e => {
      if (this.mode === 'fleet' && this.enabled) { this.fieldMove(e); return; }
      const d = this.drag; if (!d || d.hold || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      this.addLook(dx * T.mouseRadPerPx, dy * T.mouseRadPerPx);
    });
    const up = e => {
      if (this.mouseFire) { this.mouseFire = false; this.held.delete('fire'); }
      if (this.field && e.pointerId === this.field.id) { this.fieldUp(e); return; }
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      if (d.fire) this.held.delete('fire');
      else if (d.hold) this.held.delete('act'); else if (d.moved < 8 && e.type === 'pointerup' && this.enabled) { this.press('act'); this.held.delete('act'); }
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, up);
    addEventListener('mouseup', () => { if (this.mouseFire) { this.mouseFire = false; this.held.delete('fire'); } });
    surface.addEventListener('wheel', e => { if (this.enabled) this.zoom = (this.zoom || 0) + Math.sign(e.deltaY) * 0.1; }, { passive: true });
  }
  capture_(el, e) { try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } }
  // Mouse aim in the Battle Room. Where capture is refused, dragging aims instead.
  captureMouse() {
    const s = this.surface;
    if (this.noLock || this.opts.dragAim || !s.requestPointerLock) return false;
    try { const p = s.requestPointerLock(); p?.catch?.(() => { this.noLock = true; setTimeout(() => { this.noLock = false; }, 1500); }); } catch { this.noLock = true; return false; }
    return true;
  }
  freeMouse() { if (this.locked) { this.freeing = true; document.exitPointerLock?.(); } }

  // The command field: tap to choose or order, drag from a squadron to send it.
  fieldDown(surface, e) {
    if (this.field) return;
    this.setDevice(e.pointerType === 'touch' ? 'touch' : 'keys'); e.preventDefault();
    const p = this.pickAt?.(e.clientX, e.clientY); if (!p) return;
    this.capture_(surface, e);
    this.field = { id: e.pointerId, x: e.clientX, y: e.clientY, p, moved: false, force: e.button === 2 };
    if (this.pilot) this.cmd({ k: 'tap', ...p });
  }
  fieldMove(e) {
    const f = this.field;
    if (!f) { if (e.pointerType === 'mouse') { const p = this.pickAt?.(e.clientX, e.clientY); if (p) this.hover = p; } return; }
    if (e.pointerId !== f.id) return;
    if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > 14) f.moved = true;
    const p = this.pickAt?.(e.clientX, e.clientY); if (!p) return;
    this.hover = p; f.now = p;
    if (this.pilot) this.cmd({ k: 'drag', ...p });
    else if (f.moved && !f.from) { f.from = true; const i = this.squadAt?.(f.p); if (i >= 0) { f.sent = true; this.cmd({ k: 'sel', i }); } }
  }
  fieldUp(e) {
    const f = this.field; this.field = null;
    if (this.pilot) { this.cmd({ k: 'release' }); return; }
    if (e.type !== 'pointerup' || !this.enabled) return;
    const p = f.now || f.p;
    if (f.sent) this.cmd({ k: 'tap', ...p, force: true }); else this.cmd({ k: 'tap', ...(f.moved ? p : f.p), force: f.force });
  }
  cmd(c) { if (c.k === 'drag' && this.cmds[this.cmds.length - 1]?.k === 'drag') this.cmds.pop(); if (this.cmds.length < 8) this.cmds.push(c); }

  addLook(x, y) { const s = this.opts.sens || 1; this.lx += x * s; this.ly += y * s * (this.opts.invert ? -1 : 1); }
  setDevice(d) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  actionFor(code) {
    const ctx = this.mode === 'battle' || this.mode === 'fleet' ? this.mode : '';
    const K = this.opts.keys;
    if (ctx) for (const a in K) if (CTX[a] === ctx && K[a].includes(code)) return a;
    if (ctx === 'battle' && ARROWS[code]) return ARROWS[code];
    for (const a in K) if (!CTX[a] && K[a].includes(code)) {
      if (ctx && (a === 'lookL' || a === 'lookR' || a === 'help')) continue;
      if (ctx === 'battle' && (a === 'act' || a === 'alt' || a === 'sprint')) continue;
      return a;
    }
    return null;
  }

  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const a = this.actionFor(e.code);
    if (!down) { if (a) this.held.delete(a); if (this.codes?.[e.code]) { this.held.delete(this.codes[e.code]); delete this.codes[e.code]; } return; }
    if (e.target instanceof Element && e.target.closest('dialog,input,select,textarea')) return;
    if (!this.enabled) { if (a === 'pause' && !e.repeat) this.onMenu?.('back'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.setDevice('keys');
    const n = /^(?:Digit|Numpad)([0-4])$/.exec(e.code);
    if (n && (this.mode === 'battle' || this.mode === 'fleet')) {
      e.preventDefault(); if (e.repeat) return;
      if (this.mode === 'battle') { if (+n[1]) this.order = +n[1] - 1; } else this.cmd({ k: 'sel', i: +n[1] - 1 });
      return;
    }
    if (n && +n[1] && (this.mode === 'talk' || this.mode === 'quiz')) { e.preventDefault(); if (!e.repeat) this.onMenu?.('pick', +n[1] - 1); return; }
    if (e.code === 'KeyF' && this.mode === 'rhythm') { e.preventDefault(); if (!e.repeat) { this.press('act'); this.held.delete('act'); } return; }
    if (!a) return;
    // buttons keep their native activation where the interface is a menu
    if ((this.mode === 'menu' || this.mode === 'quiz' || (this.mode === 'talk' && e.target?.dataset?.pick !== undefined)) && e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return;
    if (this.mode === 'menu' && a !== 'pause' && a !== 'act') return;
    if ((this.mode === 'quiz' || this.mode === 'talk') && ['up', 'down', 'left', 'right'].includes(a)) { if (e.code.startsWith('Arrow')) { e.preventDefault(); this.onMenu?.('focus', a === 'up' || a === 'left' ? -1 : 1); } return; }
    e.preventDefault();
    if (e.repeat) return;
    if (a === 'act' && (this.mode === 'talk' || this.mode === 'menu')) { this.onMenu?.('next'); return; }
    if (a === 'act' && this.mode === 'fold' && e.shiftKey) this.back = true;
    (this.codes ||= {})[e.code] = a;
    this.press(a);
  }
  press(a) {
    if (MENU.has(a)) { this.onMenu?.(a); return; }
    if (a === 'act' && this.opts.toggleHold && this.mode === 'hold') this.latch = !this.latch;
    if (a === 'fire' && this.opts.toggleHold) this.latch = !this.latch;
    if (a.startsWith('ab')) this.cmd({ k: 'abil', i: +a[2] - 1 });
    if (a === 'cycle') this.cmd({ k: 'next' });
    if (this.mode === 'fleet' && this.pilot && a === 'sprint') this.cmd({ k: 'abil', i: 0 });
    this.held.add(a); this.edge.add(a);
  }
  clear() { this.held.clear(); this.edge.clear(); this.lx = this.ly = 0; this.drag = null; this.field = null; this.hover = null; this.cmds = []; this.order = -1; this.mouseFire = false; this.pick = this.tile = -1; this.back = this.latch = false; this.touch.held.clear(); this.touch.x = this.touch.y = 0; this.resetTouch?.(); }
  isHeld(a) { return this.held.has(a) || this.touch.held.has(a) || !!this.pad?.held.has(a); }

  pollPad(dt) {
    let gp = null;
    try { for (const p of navigator.getGamepads?.() || []) if (p && p.connected && p.mapping === 'standard') { gp = p; break; } } catch { /* blocked */ }
    this.gp = gp; if (!gp) { this.pad = null; return; }
    const b = i => !!gp.buttons[i]?.pressed;
    let [x, y] = shapeStick(gp.axes[0] || 0, gp.axes[1] || 0); const [rx, ry] = shapeStick(gp.axes[2] || 0, gp.axes[3] || 0);
    const battle = this.mode === 'battle', fleet = this.mode === 'fleet';
    const map = battle ? { 0: 'launch', 7: 'fire', 1: 'spin', 2: 'shield', 5: 'rise', 4: 'sink', 6: 'brake', 3: 'give', 9: 'pause', 8: 'journal' }
      : fleet ? { 0: 'act', 7: 'act', 1: 'alt', 2: 'ab1', 3: 'ab2', 5: 'ab3', 6: 'ab4', 4: 'cycle', 9: 'pause', 8: 'journal' }
        : { 0: 'act', 7: 'act', 1: 'alt', 2: 'sprint', 6: 'sprint', 3: this.mode === 'fold' ? 'help' : 'give', 9: 'pause', 8: 'journal' };
    const held = new Set(), ui = !this.enabled || ['talk', 'menu', 'quiz'].includes(this.mode);
    if (!ui && !battle) { if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1; }
    for (let i = 0; i < 16; i++) {
      const on = b(i), hit = on && !this.padPrev[i]; this.padPrev[i] = on;
      if (!on) continue;
      if (hit) this.setDevice('pad');
      if (!this.enabled) { if (hit) this.onMenu?.('pad', i); continue; }
      if (ui) { if (hit) this.onMenu?.(i === 9 ? 'pause' : i === 0 ? 'next' : i === 3 && this.mode === 'talk' ? 'skip' : i === 2 ? 'give' : 'pad', i); continue; }
      if (battle && i >= 12) { if (hit) this.order = { 12: 0, 15: 1, 13: 2, 14: 3 }[i]; continue; }
      const a = map[i]; if (!a) continue;
      held.add(a); if (hit) { this.press(a); this.held.delete(a); }
    }
    if (x || y || rx || ry) this.setDevice('pad');
    if (this.enabled && !ui) { const k = battle && this.steady ? 0.6 : 1; this.addLook(rx * T.stickRadPerS * dt * k, ry * T.stickRadPerS * 0.7 * dt * k); }
    this.pad = { x, y: -y, held };
  }
  rumble(s, ms) {
    if (!this.opts.rumble) return;
    try {
      if (this.device === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.6 })?.catch?.(() => {});
      else if (this.device === 'touch') navigator.vibrate?.(Math.round(ms * s));
    } catch { /* optional */ }
  }
  takeLook(dt) {
    const k = (this.held.has('lookR') ? 1 : 0) - (this.held.has('lookL') ? 1 : 0), v = (this.held.has('lookD') ? 1 : 0) - (this.held.has('lookU') ? 1 : 0);
    const o = [this.lx + k * T.keyLookRadPerS * dt, this.ly + v * T.keyLookRadPerS * 0.7 * dt]; this.lx = this.ly = 0; return o;
  }
  // Once per simulation step.
  read(yaw) {
    let mx = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), mz = (this.held.has('up') ? 1 : 0) - (this.held.has('down') ? 1 : 0);
    let sprint = this.isHeld('sprint');
    if (this.touch.x || this.touch.y) { mx = this.touch.x; mz = this.touch.y; if (this.touch.far) sprint = true; }
    if (this.pad && (this.pad.x || this.pad.y)) { mx = this.pad.x; mz = this.pad.y; }
    if (this.mode === 'fly' && this.opts.invertFly) mz = -mz;
    const E = this.edge, toggle = this.opts.toggleHold && this.mode === 'hold', soft = this.device !== 'keys';
    const s = { ...NO_INPUT, mx, mz, yaw, act: toggle ? this.latch : this.isHeld('act') || E.has('act'), actP: E.has('act'), altP: E.has('alt'), helpP: E.has('help'), sprint, assist: soft, pick: this.pick, tile: this.tile, back: this.back };
    if (this.mode === 'battle') {
      s.act = this.opts.toggleHold ? this.latch : this.isHeld('fire') || E.has('fire'); s.actP = E.has('fire');
      s.my = (this.isHeld('rise') ? 1 : 0) - (this.isHeld('sink') ? 1 : 0);
      s.launchP = E.has('launch'); s.shieldP = E.has('shield'); s.spinP = E.has('spin'); s.brake = this.isHeld('brake');
      s.assist = (soft || this.keyAim) && this.opts.aimHelp !== false;
      s.auto = (this.device === 'touch' && this.opts.autoFire !== false) || !!this.opts.autoFireAll;
      if (this.order >= 0) s.order = this.order;
    } else if (this.mode === 'fleet') {
      s.cmd = this.cmds.shift() || (this.hover ? { k: 'hover', ...this.hover } : undefined); this.hover = null;
      if (this.pilot) { s.auto = soft || !!this.opts.autoFireAll; if (this.field) s.act = s.act || !this.trap; }
    }
    this.keyAim = this.held.has('lookL') || this.held.has('lookR') || this.held.has('lookU') || this.held.has('lookD') || (this.keyAim && !this.locked);
    this.edge.clear(); this.pick = this.tile = this.order = -1; this.back = false;
    return s;
  }
  tap(a) { this.edge.add(a); }

  // A surface that holds or taps the main action.
  bindHold(el) {
    let pid = null;
    const off = () => { pid = null; this.touch.held.delete('act'); el.classList.remove('down'); };
    el.addEventListener('pointerdown', e => {
      if (!this.enabled) return; e.preventDefault();
      if (e.pointerType === 'touch') this.setDevice('touch');
      pid = e.pointerId; this.capture_(el, e); el.classList.add('down'); this.touch.held.add('act'); this.press('act'); this.held.delete('act');
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === pid) off(); });
    el.addEventListener('click', e => { if (e.detail === 0 && this.enabled && pid === null) { this.press('act'); this.held.delete('act'); } });
    (this.resets ||= []).push(off);
  }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookZ = root.querySelector('#lookzone');
    let id = null, cx = 0, cy = 0; const R = T.touchStickPx;
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; this.touch.far = false; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      this.touch.far = d > R * 1.4;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.08);
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null || !this.enabled) return;
      e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; this.capture_(zone, e);
      stick.style.transform = ''; const r = stick.getBoundingClientRect();
      stick.style.transform = `translate(${cx - r.left - r.width / 2}px,${cy - r.top - r.height / 2}px)`; stick.classList.add('on'); move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    let lid = null, lx = 0, ly = 0;
    const lreset = () => { lid = null; };
    const drag = (dx, dy) => { const k = this.mode === 'battle' ? (this.steady ? 0.65 : 1.15) : 1; this.addLook(dx * T.touchRadPerPx * k, dy * T.touchRadPerPx * (this.mode === 'battle' ? 0.9 : 0.7) * k); };
    lookZ.addEventListener('pointerdown', e => { if (lid !== null || !this.enabled) return; e.preventDefault(); lid = e.pointerId; lx = e.clientX; ly = e.clientY; this.capture_(lookZ, e); });
    lookZ.addEventListener('pointermove', e => { if (e.pointerId !== lid) return; drag(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) lookZ.addEventListener(t, e => { if (e.pointerId === lid) lreset(); });
    const resets = (this.resets ||= []); resets.push(reset, lreset);
    for (const btn of root.querySelectorAll('[data-act]')) {
      let a = btn.dataset.act, pid = null, bx = 0, by = 0;
      const off = () => { pid = null; this.touch.held.delete(a); btn.setAttribute('aria-pressed', 'false'); };
      resets.push(off);
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return;
        this.setDevice('touch'); pid = e.pointerId; this.capture_(btn, e); a = btn.dataset.act; bx = e.clientX; by = e.clientY;
        btn.setAttribute('aria-pressed', 'true'); this.touch.held.add(a); this.press(a); this.held.delete(a);
      });
      // a thumb on the trigger can keep aiming
      btn.addEventListener('pointermove', e => { if (e.pointerId === pid && this.mode === 'battle') { drag(e.clientX - bx, e.clientY - by); bx = e.clientX; by = e.clientY; } });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) { this.press(btn.dataset.act); this.held.delete(btn.dataset.act); } });
    }
    this.resetTouch = () => resets.forEach(f => f());
  }
}
