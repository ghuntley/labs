// Keyboard, mouse, gamepad and touch folded into one set of actions.
import { T } from '../core/tuning.js';
import { idleInput } from '../core/sim.js';

export const ACTIONS = [['up', 'Forward'], ['down', 'Back'], ['left', 'Left'], ['right', 'Right'], ['fire', 'Fire'], ['aim', 'Aim'], ['use', 'Use / next line'], ['jump', 'Jump'], ['dash', 'Dodge'], ['run', 'Sprint / boost'], ['crouch', 'Crouch'], ['reload', 'Reload / hear again'], ['swap', 'Switch weapon'], ['melee', 'Strike'], ['stasis', 'Stasis field'], ['lookL', 'Turn left'], ['lookR', 'Turn right'], ['skip', 'Skip conversation (hold)'], ['signal', 'Signal other players'], ['pause', 'Pause']];
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA'], right: ['KeyD'], fire: ['KeyJ', 'Enter'], aim: ['KeyK'], use: ['KeyE'], jump: ['Space'], dash: ['KeyQ', 'AltLeft'], run: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC', 'ControlLeft'], reload: ['KeyR'], swap: ['KeyX'], melee: ['KeyF'], stasis: ['KeyV'], lookL: ['ArrowLeft'], lookR: ['ArrowRight'], skip: ['Tab'], signal: ['KeyG'], pause: ['Escape', 'KeyP'] };
export const keyName = c => ({ Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', AltLeft: 'Alt', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab' }[c] || String(c || '—').replace(/^(Key|Digit)/, ''));
export const PAD = { use: 'A', jump: 'A', fire: 'RT', aim: 'LT', dash: 'B', reload: 'X', swap: 'Y', run: 'L3', melee: 'RB', stasis: 'LB', crouch: 'R3', skip: 'Y', signal: 'Back' };

export function shapeStick(x, y, dead = T.stickDeadzone, curve = T.stickCurve) {
  const m = Math.hypot(x, y); if (m < dead) return [0, 0];
  const k = Math.min(1, (m - dead) / (1 - dead)) ** curve / m; return [x * k, y * k];
}
const TOGGLES = { aim: 'toggleAim', run: 'toggleRun', crouch: 'toggleCrouch' };

export class Input {
  constructor(surface, opts) {
    this.opts = opts; this.held = new Map(); this.order = 0; this.edge = {}; this.look = [0, 0]; this.latch = {};
    this.touch = { x: 0, y: 0, held: new Set() }; this.mouse = new Set(); this.pad = { x: 0, y: 0, lx: 0, ly: 0, held: new Set(), prev: [] };
    this.enabled = false; this.ctx = ''; this.wantLock = false; this.noLock = false;
    this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', e => {
      const d = this.drag; if (!d || this.locked || !this.enabled) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy); this.turn(dx, dy, T.mouseRadPerPx * 2);
    });
    addEventListener('mouseup', e => {
      if (this.locked) this.click(e.button, false);
      else if (this.drag && !this.drag.held && this.drag.moved < 8 && this.enabled && !this.drag.asked) this.tap('use');
      this.drag = null; if (!this.locked) this.mouse.clear();
    });
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') { this.touched = performance.now(); this.setDevice('touch'); } }, true);
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = !!document.pointerLockElement; if (this.locked) { this.everLocked = true; this.lockFails = 0; this.drag = null; }
      if (was && !this.locked) { this.mouse.clear(); if (this.enabled && this.wantLock && !this.freeing) this.onPause?.(); }
      this.freeing = false; this.onLock?.(this.locked);
    });
    document.addEventListener('pointerlockerror', () => { this.lockFails = (this.lockFails || 0) + 1; if (this.lockFails > 2 && !this.everLocked) { this.noLock = true; this.onLock?.(false); } });
    document.addEventListener('mousemove', e => {
      if (!this.locked || !this.enabled) return;
      const dx = e.movementX || 0, dy = e.movementY || 0; if (Math.abs(dx) > 600 || Math.abs(dy) > 600) return; // spurious jumps some browsers report
      this.turn(dx, dy, T.mouseRadPerPx);
    });
    this.bindSurface(surface);
  }
  turn(dx, dy, k) { k *= this.opts.sens || 1; this.look[0] += dx * k; this.look[1] += dy * k * (this.opts.invert ? -1 : 1); }
  get canLock() { return this.wantLock && !this.noLock && this.device === 'keys' && !!this.surface.requestPointerLock; }
  lock() {
    if (this.locked || !this.enabled || !this.canLock) return false;
    try { this.surface.requestPointerLock()?.catch?.(() => {}); } catch { this.noLock = true; return false; }
    clearTimeout(this.lockT); this.lockT = setTimeout(() => { if (!this.locked && !this.everLocked && this.wantLock && (this.silent = (this.silent || 0) + 1) > 1) { this.noLock = true; this.onLock?.(false); } }, 700);
    return true;
  }
  unlock() { if (document.pointerLockElement) { this.freeing = true; document.exitPointerLock(); } }
  bindSurface(s) {
    this.surface = s;
    s.addEventListener('mousedown', e => {
      if (!this.enabled || performance.now() - (this.touched || -1e9) < 800) return; this.setDevice('keys');
      if (this.locked) { this.click(e.button, true); return; }
      this.drag = { x: e.clientX, y: e.clientY, moved: 0, asked: this.lock() };
      // without pointer lock the same button holds and drags
      if (!this.drag.asked && (this.ctx === 'fight' || this.ctx === 'task')) { this.drag.held = true; this.click(e.button, true); }
    });
    s.addEventListener('wheel', e => { if (this.enabled && Math.abs(e.deltaY) > 4) { e.preventDefault(); this.edge.wheel = Math.sign(e.deltaY); } }, { passive: false });
    s.addEventListener('contextmenu', e => e.preventDefault());
  }
  click(b, down) {
    const a = b === 2 ? 'aim' : b === 1 ? 'melee' : b === 0 ? (this.ctx === 'fight' || this.ctx === 'task' ? 'fire' : this.ctx === 'fly' ? 'run' : 'use') : null; if (!a) return;
    if (down) { this.mouse.add(a); this.press(a); } else for (const k of b === 0 ? ['fire', 'use', 'run'] : [a]) this.mouse.delete(k);
  }
  setDevice(d) { if (d !== this.device) { this.device = d; if (d !== 'keys') this.unlock(); this.onDevice?.(d); } }
  actionFor(code) { for (const a in this.opts.keys) if (this.opts.keys[a].includes(code)) return a; return null; }
  // Outside a fight, jump and fire double as "use".
  map(a) { return (a === 'jump' || a === 'fire') && (this.ctx === 'talk' || this.ctx === 'task' || this.ctx === 'choose' || this.ctx === 'down' || (this.ctx === 'walk' && a === 'fire') || (this.ctx === 'walk' && a === 'jump' && this.prompt)) ? 'use' : a; }
  key(e, down) {
    if (this.capture && down) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
    const raw = this.actionFor(e.code);
    if (!down) { if (raw) { this.held.delete(raw); this.held.delete(this.mapped?.[raw]); } return; }
    if (!this.enabled || e.metaKey) return;
    if (e.code === 'Escape' && !raw) { this.onPause?.(); return; }
    if (e.composedPath().some(n => n instanceof Element && n.matches('dialog,input,select,textarea'))) return;
    const n = /^(Digit|Numpad)([1-4])$/.exec(e.code);
    if (this.ctx === 'choose' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); if (!e.repeat) this.edge[e.code === 'ArrowLeft' ? 'up' : 'down'] = true; return; }
    if (n) { if (!e.repeat) this.edge.pick = +n[2] - 1; e.preventDefault(); return; }
    if (!raw) return;
    if ((e.code === 'Enter' || e.code === 'Space') && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible') && this.ctx !== 'choose') return;
    if (e.code === 'Tab' && this.ctx === 'choose') return;
    e.preventDefault(); if (e.repeat) return;
    this.setDevice('keys');
    if (raw === 'pause') { this.onPause?.(); return; }
    const a = this.map(raw); (this.mapped ||= {})[raw] = a;
    this.held.set(a, ++this.order); this.press(a);
  }
  press(a) {
    if (a === 'signal') { this.onSignal?.(); return; }
    this.edge[a] = true;
    if (TOGGLES[a] && this.opts[TOGGLES[a]]) this.latch[a] = !this.latch[a];
  }
  tap(a) { this.press(a); }
  down(a) {
    if (TOGGLES[a] && this.opts[TOGGLES[a]]) return !!this.latch[a];
    return this.held.has(a) || this.mouse.has(a) || this.touch.held.has(a) || this.pad.held.has(a);
  }
  clear() { this.held.clear(); this.mouse.clear(); this.drag = null; this.edge = {}; this.look = [0, 0]; this.latch = {}; this.resetTouch?.(); this.pad.held.clear(); this.pad.x = this.pad.y = this.pad.lx = this.pad.ly = 0; }
  axis(neg, pos) { const a = this.held.get(neg) || 0, b = this.held.get(pos) || 0; return a === b ? 0 : b > a ? 1 : -1; } // the newest key wins

  takeLook(dt) {
    let [x, y] = this.look; this.look = [0, 0];
    x += this.axis('lookL', 'lookR') * T.keyTurnRadPerSec * dt;
    x += this.pad.lx * T.padRadPerSec * dt; y += this.pad.ly * T.padRadPerSec * 0.7 * dt * (this.opts.invert ? -1 : 1);
    return [x, y];
  }
  read() {
    const i = idleInput(), E = this.edge; this.edge = {};
    i.mx = this.axis('left', 'right') || this.touch.x || this.pad.x; i.mz = this.axis('down', 'up') || this.touch.y || this.pad.y;
    i.fire = this.down('fire') || !!E.fire; i.fireP = !!E.fire; i.aim = this.down('aim');
    i.sprint = this.down('run') || (this.device === 'touch' && this.touch.y > 0.97 && this.ctx !== 'fly');
    i.jump = !!E.jump; i.dash = !!E.dash; i.reload = !!E.reload; i.melee = !!E.melee; i.stasis = !!E.stasis; i.crouch = this.down('crouch');
    i.swap = E.swap ? 1 : E.wheel || 0; i.slot = E.pick ?? -1; i.pick = E.pick ?? -1;
    i.use = !!E.use; i.useHeld = this.down('use'); i.skip = !!E.use; i.skipHeld = this.down('skip');
    i.nav = E.up || (this.ctx === 'choose' && E.left) ? -1 : E.down || (this.ctx === 'choose' && E.right) ? 1 : 0; i.again = !!E.reload;
    if (this.latch.run && (i.fire || i.aim)) this.latch.run = false;
    return i;
  }

  pollPad() {
    const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.mapping === 'standard'); if (!g) return;
    const P = this.pad, B = g.buttons.map(b => b.pressed || b.value > 0.4), hit = i => B[i] && !P.prev[i];
    const [x, y] = shapeStick(g.axes[0], g.axes[1], T.stickDeadzone, 1.2), [lx, ly] = shapeStick(g.axes[2], g.axes[3]);
    if (B.some(Boolean) || x || y || lx || ly) this.setDevice('pad');
    if (!this.enabled) { for (const i of [0, 1, 9, 12, 13]) if (hit(i)) this.onPadMenu?.(i); P.prev = B; return; }
    P.x = x; P.y = -y; P.lx = lx; P.ly = ly;
    const calm = this.ctx !== 'fight';
    const map = { 0: calm ? 'use' : 'jump', 1: 'dash', 2: calm ? 'use' : 'reload', 3: calm ? 'skip' : 'swap', 4: 'stasis', 5: 'melee', 6: 'aim', 7: this.ctx === 'task' || this.ctx === 'talk' ? 'use' : 'fire', 8: 'signal', 10: 'run', 11: 'crouch', 12: 'up', 13: 'down', 14: 'crouch', 15: 'use' };
    P.held.clear();
    for (const i in map) { if (B[i]) P.held.add(map[i]); if (hit(+i)) this.press(map[i]); }
    if (hit(9)) this.onPause?.();
    P.prev = B;
  }
  rumble(k, ms) { if (!this.opts.rumble) return; try { if (this.device === 'pad') navigator.getGamepads?.()[0]?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k })?.catch?.(() => {}); else if (this.device === 'touch') navigator.vibrate?.(Math.min(ms, 40)); } catch { /* unsupported */ } }

  bindTouch(root) {
    const zone = root.querySelector('#stickzone'), stick = root.querySelector('#stick'), knob = stick.firstElementChild, lookz = root.querySelector('#lookzone'), R = 52;
    const cap = (el, id) => { try { el.setPointerCapture(id); } catch { /* synthetic */ } };
    const ends = ['pointerup', 'pointercancel', 'lostpointercapture'];
    let id = null, cx = 0, cy = 0;
    const place = () => { const r = zone.getBoundingClientRect(); stick.style.transform = `translate(${cx - r.left - stick.offsetLeft - stick.offsetWidth / 2}px,${cy - r.top - stick.offsetTop - stick.offsetHeight / 2}px)`; };
    const reset = () => { id = null; this.touch.x = this.touch.y = 0; knob.style.transform = ''; stick.style.transform = ''; stick.classList.remove('on'); };
    const move = e => {
      let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy);
      if (d > R) { cx += dx * (1 - R / d); cy += dy * (1 - R / d); dx = e.clientX - cx; dy = e.clientY - cy; place(); }
      knob.style.transform = `translate(${dx}px,${dy}px)`; [this.touch.x, this.touch.y] = shapeStick(dx / R, -dy / R, 0.1, 1.1);
    };
    zone.addEventListener('pointerdown', e => { if (id !== null || !this.enabled) return; e.preventDefault(); this.setDevice('touch'); id = e.pointerId; cx = e.clientX; cy = e.clientY; cap(zone, id); stick.classList.add('on'); place(); move(e); });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ends) zone.addEventListener(t, e => { if (e.pointerId === id) reset(); });
    const resets = [reset];

    // drag to look; a quick tap uses or advances
    const dragger = (el, onTap) => {
      let pid = null, x = 0, y = 0, moved = 0, t0 = 0;
      el.addEventListener('pointerdown', e => { if (pid !== null || !this.enabled) return; e.preventDefault(); pid = e.pointerId; x = e.clientX; y = e.clientY; moved = 0; t0 = performance.now(); cap(el, pid); });
      el.addEventListener('pointermove', e => { if (e.pointerId !== pid) return; const dx = e.clientX - x, dy = e.clientY - y; x = e.clientX; y = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) this.turn(dx, dy, T.touchRadPerPx); });
      for (const t of ends) el.addEventListener(t, e => { if (e.pointerId !== pid) return; pid = null; if (t === 'pointerup' && moved < 10 && performance.now() - t0 < 350 && this.enabled) onTap?.(); });
      resets.push(() => { pid = null; });
    };
    dragger(lookz, () => { if (this.ctx !== 'fight') this.tap('use'); });

    this.offs = [];
    for (const btn of document.querySelectorAll('[data-act]')) {
      let a = btn.dataset.act, pid = null;
      const off = () => { pid = null; this.touch.held.delete(a); btn.classList.remove('on'); };
      resets.push(off); this.offs.push([btn, off]);
      if (btn.hasAttribute('data-drag')) dragger(btn); // keep aiming while holding fire
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); if (!this.enabled) return; if (e.pointerType === 'touch') this.setDevice('touch');
        a = btn.dataset.act; pid = e.pointerId; cap(btn, pid); btn.classList.add('on');
        if (a === 'aim' && !this.opts.toggleAim) { this.touchAim = !this.touchAim; btn.classList.toggle('latched', this.touchAim); return; }
        this.touch.held.add(a); this.press(a);
      });
      for (const t of ends) btn.addEventListener(t, e => { if (e.pointerId === pid) off(); });
      btn.addEventListener('click', e => { if (e.detail === 0 && this.enabled) this.press(btn.dataset.act); });
    }
    this.dropHidden = () => { for (const [b, off] of this.offs) if (b.classList.contains('on') && !b.getClientRects().length) off(); };
    this.resetTouch = () => { resets.forEach(f => f()); this.touchAim = false; for (const b of document.querySelectorAll('.latched')) b.classList.remove('latched'); };
    const down = this.down.bind(this); this.down = a => (a === 'aim' && this.touchAim) || down(a);
  }
}
