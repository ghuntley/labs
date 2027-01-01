// Mouse, keyboard, touch and gamepad, mapped onto game intents.
import { F, shapeStick, clamp } from './tuning.js';
import { ACTIONS, keyFor } from './records.js';

export class Input {
  constructor(app, stage) {
    this.app = app; this.stage = stage; this.keys = new Set(); this.mouse = { x: innerWidth / 2, y: innerHeight / 2, in: false };
    this.stick = { id: null, x: 0, y: 0 }; this.hold = null; this.ptrs = new Map(); this.padPrev = []; this.attackHeld = false;
    const on = (t, ev, f, o) => t.addEventListener(ev, f, o);
    on(window, 'keydown', e => this.key(e, true)); on(window, 'keyup', e => this.key(e, false));
    on(window, 'blur', () => this.clear());
    on(stage, 'pointerdown', e => this.down(e)); on(window, 'pointermove', e => this.move(e));
    on(window, 'pointerup', e => this.up(e)); on(window, 'pointercancel', e => this.up(e, true));
    on(stage, 'wheel', e => { const g = this.game; if (!g) return; e.preventDefault(); g.zoom(e.deltaY > 0 ? F.camZoomStep : 1 / F.camZoomStep); }, { passive: false });
    on(stage, 'contextmenu', e => e.preventDefault());
    on(document, 'mouseleave', () => { this.mouse.in = false; });
  }
  get game() { const a = this.app; return a.screen === 'play' && !a.menuOpen ? a.game : null; }
  clear() { this.keys.clear(); this.hold = null; this.ptrs.clear(); this.releaseStick(); this.attackHeld = false; this.drag = null; const g = this.app.game; if (g) { g.endSteer(); g.aim = null; g.buffer.clear(); } }
  action(code) { for (const a in ACTIONS) if (keyFor(this.app.prefs, a) === code) return a; return null; }

  key(e, down) {
    if (this.app.capture && down) { e.preventDefault(); this.app.capture(e.code); return; }
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') { if (down && e.code === 'Escape') this.app.escape?.(); return; }
    if (document.querySelector('dialog[open]')) return;
    if (!down) {
      this.keys.delete(e.code);
      const a = this.action(e.code);
      if (a === 'scores') this.app.hud?.scores(false);
      return;
    }
    if (e.code === 'Escape') { if (this.app.escape?.()) e.preventDefault(); return; }
    const g = this.game; if (!g) return;
    if (e.ctrlKey || e.metaKey) { const a = this.action(e.code); if (a && /^a[0-2]$/.test(a)) { e.preventDefault(); g.order({ t: 'learn', i: +a[1] }); } return; }
    const a = this.action(e.code);
    if (e.code.startsWith('Arrow')) { e.preventDefault(); this.keys.add(e.code); return; }
    if (!a) { if (e.code === 'Enter' && g.over) g.endT = 99; return; }
    if ((e.code === 'Space' || e.code === 'Enter') && tag === 'BUTTON' && e.target.matches(':focus-visible') && !e.target.closest('#hud')) return;
    e.preventDefault();
    if (e.repeat) return;
    this.app.setTouch(false);
    this.act(a, e);
  }
  ground() { return this.app.scene.toGround(this.mouse.x, this.mouse.y); }
  act(a, e = {}) {
    const g = this.game; if (!g) return;
    const hud = this.app.hud, P = this.app.prefs;
    if (/^a[0-3]$/.test(a) || a === 'gambit') {
      const i = a === 'gambit' ? 4 : +a[1], ab = g.ability(i);
      if (g.aim && g.aim.i === i) { g.use(i, this.ground()); return; }
      if (ab.aim === 'self' || P.quickCast || e.pad) { g.use(i, this.mouse.in && !e.pad ? this.aimPoint(i) : null); return; }
      const why = g.blocked(i); if (why) { g.use(i); return; }
      g.aim = { i, ...this.ground(), sticky: true }; return;
    }
    switch (a) {
      case 'attack': if (this.mouse.in && !e.pad) { const o = g.pick(this.mouse.x, this.mouse.y, 40); if (o) g.attack(o); else { const p = this.ground(); g.moveTo(p.x, p.z, true); } } else g.attackNearest(); break;
      case 'stop': g.stop(); break;
      case 'i0': case 'i1': case 'i2': g.useActive(+a[1]); break;
      case 'recall': g.recall(); break;
      case 'shop': hud.shop(); break;
      case 'buy': g.quickBuy(); break;
      case 'ping': { const p = this.mouse.in ? this.ground() : g.pos; g.ping(e.shiftKey ? 2 : e.altKey ? 1 : 0, p.x, p.z); break; }
      case 'scores': hud.scores(e.pad ? hud.$.scores.hidden : true); break;
      case 'center': g.center(); break;
    }
  }
  // With quick cast, pointing at your own feet falls back to auto aim.
  aimPoint(i) {
    const g = this.game, p = this.ground(), me = g.pos;
    if (Math.hypot(p.x - me.x, p.z - me.z) < 0.6 && g.ability(i).id !== 'castle') return null;
    if (i === 4 || g.ability(i).aim !== 'self') { const o = g.pick(this.mouse.x, this.mouse.y, 10); if (o && o.k < 3) return { x: o.x, z: o.z }; }
    return p;
  }

  down(e) {
    const g = this.game; if (!g) return;
    if (g.over) { if (g.endT > 1) g.endT = 99; return; }
    this.app.hud.closeTransient?.();
    if (e.pointerType === 'touch') {
      this.app.setTouch(true);
      this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp });
      try { this.stage.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      return;
    }
    this.app.setTouch(false);
    this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.in = true;
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
    const p = this.ground();
    if (e.altKey && e.button === 0) { g.ping(e.shiftKey ? 2 : 0, p.x, p.z); return; }
    if (this.app.hud.pingMode) { g.ping(this.app.hud.pingMode - 1, p.x, p.z); this.app.hud.setPing(0); return; }
    if (e.button === 1) { e.preventDefault(); this.drag = { x: e.clientX, y: e.clientY }; return; }
    if (g.aim) { if (e.button === 0) g.use(g.aim.i, this.aimPoint(g.aim.i) || p); g.aim = null; return; }
    if (e.button === 2 || (e.button === 0 && this.app.prefs.leftMove)) {
      g.command(e.clientX, e.clientY, { attack: e.shiftKey });
      if (!g.target && !g.self.dead) this.hold = { b: e.button, t: 0 };
    } else if (e.button === 0) { const o = g.pick(e.clientX, e.clientY, F.pickPadPx); if (o) g.attack(o); }
  }
  move(e) {
    if (e.pointerType === 'touch') {
      const t = this.ptrs.get(e.pointerId); if (!t) return;
      const g = this.game;
      if (g && this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y);
        t.x = e.clientX; t.y = e.clientY; t.moved = true; a.moved = b.moved = true;
        const d1 = Math.hypot(a.x - b.x, a.y - b.y); if (d0 > 10 && d1 > 10) g.zoom(d0 / d1);
        return;
      }
      const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY;
      if (Math.hypot(t.x - t.x0, t.y - t.y0) > 14) t.moved = true;
      if (g && t.moved) this.dragPan(dx, dy);
      return;
    }
    this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.in = true;
    const g = this.game; if (!g) return;
    if (this.drag) { this.dragPan(e.clientX - this.drag.x, e.clientY - this.drag.y); this.drag = { x: e.clientX, y: e.clientY }; }
    if (g.aim && g.aim.sticky) Object.assign(g.aim, this.ground());
    this.hoverDirty = e.target === this.stage || this.stage.contains(e.target);
    if (!this.hoverDirty) this.app.scene.ui.hover = 0;
  }
  dragPan(dx, dy) {
    const g = this.game, k = this.app.scene.cam.dist / innerHeight * 0.75;
    const [wx, wz] = this.app.scene.dirToWorld(-dx * k, -dy * k * 1.2); g.pan(wx, wz);
  }
  up(e, cancel) {
    if (e.pointerType === 'touch') {
      const t = this.ptrs.get(e.pointerId); this.ptrs.delete(e.pointerId);
      const g = this.game; if (!t || !g || cancel) return;
      if (!t.moved && e.timeStamp - t.t < F.tapMaxMs * 1.5) {
        const hud = this.app.hud;
        if (hud.pingMode) { const p = this.app.scene.toGround(t.x, t.y); g.ping(hud.pingMode - 1, p.x, p.z); hud.setPing(0); return; }
        if (g.free && !g.self.dead) { g.center(); return; }
        g.command(t.x, t.y, { touch: true });
      }
      return;
    }
    if (e.button === 1) { this.drag = null; }
    if (this.hold && this.hold.b === e.button) this.hold = null;
  }

  // ---- on-screen stick
  bindStick(zone, base, knob) {
    this.stickEl = { zone, base, knob };
    zone.addEventListener('pointerdown', e => {
      if (this.stick.id !== null || !this.game) return;
      e.preventDefault(); this.app.setTouch(true);
      try { zone.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      const r = zone.getBoundingClientRect();
      Object.assign(this.stick, { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0 });
      base.style.left = `${e.clientX - r.left}px`; base.style.top = `${e.clientY - r.top}px`; base.classList.add('on');
      knob.style.transform = 'translate(-50%,-50%)';
    });
    zone.addEventListener('pointermove', e => {
      if (e.pointerId !== this.stick.id) return;
      let dx = (e.clientX - this.stick.cx) / F.stickRadiusPx, dy = (e.clientY - this.stick.cy) / F.stickRadiusPx; const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      [this.stick.x, this.stick.y] = shapeStick(dx, dy);
      knob.style.transform = `translate(calc(-50% + ${dx * F.stickRadiusPx}px), calc(-50% + ${dy * F.stickRadiusPx}px))`;
    });
    const end = e => { if (e.pointerId === this.stick.id) this.releaseStick(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, end);
  }
  releaseStick() {
    if (this.stick.id === null) return;
    Object.assign(this.stick, { id: null, x: 0, y: 0 });
    const s = this.stickEl; if (s) { s.base.classList.remove('on'); s.base.style.left = s.base.style.top = ''; s.knob.style.transform = ''; }
    this.app.game?.endSteer();
  }
  // Ability button: fires on press for mouse and instant casts; on touch, drag to aim.
  bindAbility(el, i) {
    let st = null;
    el.addEventListener('pointerdown', e => {
      const g = this.game; if (!g) return; e.preventDefault();
      const ab = g.ability(i);
      if (e.pointerType !== 'touch') {
        if (ab.aim === 'self') { g.use(i); return; }
        const why = g.blocked(i); if (why) { g.refuse(why, i); return; }
        g.aim = g.aim && g.aim.i === i ? null : { i, ...g.autoAim(i), sticky: true }; return;
      }
      this.app.setTouch(true);
      if (ab.aim === 'self' || g.blocked(i)) { g.use(i); return; }
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, drag: false };
      el.classList.add('held');
    });
    el.addEventListener('pointermove', e => {
      const g = this.game; if (!st || e.pointerId !== st.id || !g) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y, l = Math.hypot(dx, dy);
      if (!st.drag && l < F.aimDragPx) return;
      st.drag = true;
      const ab = g.ability(i), k = clamp(l / F.aimDragRangePx, 0.15, 1) * (ab.range || 5), [wx, wz] = this.app.scene.dirToWorld(dx / l, dy / l), p = g.pos;
      const cancel = this.app.hud.overCancel(e.clientX, e.clientY);
      this.app.hud.aiming(true, cancel);
      g.aim = { i, x: p.x + wx * k, z: p.z + wz * k, cancel };
    });
    const end = (e, cancel) => {
      if (!st || e.pointerId !== st.id) return;
      const g = this.game, s = st; st = null; el.classList.remove('held'); this.app.hud.aiming(false);
      if (!g) return;
      const aim = g.aim; g.aim = null;
      if (cancel || (aim && aim.cancel)) return;
      g.use(i, s.drag && aim ? { x: aim.x, z: aim.z } : null);
    };
    el.addEventListener('pointerup', e => end(e, false));
    el.addEventListener('pointercancel', e => end(e, true));
    el.addEventListener('lostpointercapture', e => end(e, true));
    el.addEventListener('click', e => { if (e.detail === 0 && this.game) this.game.use(i); }); // keyboard activation
  }
  bindAttack(el, prefer) {
    el.addEventListener('pointerdown', e => { const g = this.game; if (!g) return; e.preventDefault(); this.attackHeld = true; this.prefer = prefer; this.atkT = 0.25; g.attackNearest(prefer); el.classList.add('held'); try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ } });
    const end = () => { this.attackHeld = false; el.classList.remove('held'); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, end);
    el.addEventListener('click', e => { if (e.detail === 0) this.game?.attackNearest(prefer); });
  }

  frame(dt) {
    const g = this.game; if (!g) return;
    let x = 0, y = 0;
    if (this.keys.has('ArrowLeft')) x--; if (this.keys.has('ArrowRight')) x++; if (this.keys.has('ArrowUp')) y--; if (this.keys.has('ArrowDown')) y++;
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    if (this.stick.id !== null) { x = this.stick.x; y = this.stick.y; }
    const pad = this.pollPad(g);
    if (pad) { x = pad[0] || x; y = pad[1] || y; }
    if (this.attackHeld) { this.atkT -= dt; if (this.atkT <= 0) { this.atkT = 0.3; if (!g.target) g.attackNearest(this.prefer); } }
    if ((x || y) && !this.attackHeld) {
      const [wx, wz] = this.app.scene.dirToWorld(x, y);
      // touch sticks: any tilt past the dead zone walks at a useful pace
      const l = Math.hypot(wx, wz), k = this.stick.id !== null ? Math.max(0.45, l) / l : 1;
      if (g.free && !g.self.dead) g.center();
      g.setSteer(wx * k, wz * k); this.steering = true;
    } else if (this.steering && !this.attackHeld) { this.steering = false; g.endSteer(); }
    else if (this.attackHeld) this.steering = false;
    if (this.hold) { this.hold.t += dt * 1000; if (this.hold.t > F.holdMoveRepeatMs * 2) { this.hold.t = F.holdMoveRepeatMs; const p = this.ground(); g.moveTo(p.x, p.z, false, true); } }
    if (this.hoverDirty && !this.app.touch) { this.hoverT = (this.hoverT || 0) - dt; if (this.hoverT <= 0) { this.hoverT = 0.05; const o = g.pick(this.mouse.x, this.mouse.y, F.pickPadPx); this.app.scene.ui.hover = o ? o.id : 0; this.stage.style.cursor = g.aim || this.app.hud.pingMode ? 'crosshair' : o ? 'pointer' : ''; } }
  }
  pollPad(g) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; let p = null;
    for (const q of pads) if (q && q.connected && q.mapping === 'standard') { p = q; break; }
    if (!p) return null;
    const b = i => !!p.buttons[i]?.pressed, hit = i => b(i) && !this.padPrev[i];
    const map = { 2: 'a0', 3: 'a1', 1: 'a2', 5: 'a3', 7: 'gambit', 4: 'i0', 12: 'recall', 13: 'buy', 14: 'shop', 15: 'ping', 8: 'scores' };
    for (const i in map) if (hit(+i)) this.act(map[i], { pad: true });
    if (hit(0) || hit(6)) g.attackNearest(hit(6) ? 'creep' : 'hero');
    if (hit(9)) this.app.pause();
    this.padPrev = p.buttons.map(q => q.pressed);
    return shapeStick(p.axes[0] || 0, p.axes[1] || 0, 0.2);
  }
}
