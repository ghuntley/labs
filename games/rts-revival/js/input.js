// Mouse, keyboard and multi-touch, translated into game intents.
import { F, clamp } from './tuning.js';
import { ACTIONS, keyFor } from './records.js';

const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

export class Input {
  constructor(app, el) {
    this.app = app; this.el = el; this.keys = []; this.ptr = new Map(); this.box = null; this.mouse = null; this.boxMode = false;
    const on = (t, f, o) => el.addEventListener(t, f, o);
    on('pointerdown', e => this.down(e));
    on('pointermove', e => this.move(e));
    on('pointerup', e => this.up(e));
    on('pointercancel', e => this.cancel(e));
    on('lostpointercapture', e => { if (this.ptr.has(e.pointerId)) this.cancel(e); });
    on('pointerleave', e => { if (e.pointerType === 'mouse') { this.mouse = null; if (this.g) this.g.hover = 0; } });
    on('wheel', e => this.wheel(e), { passive: false });
    on('contextmenu', e => e.preventDefault());
    addEventListener('keydown', e => this.key(e, true));
    addEventListener('keyup', e => this.key(e, false));
    addEventListener('blur', () => this.clear());
    document.addEventListener('mouseleave', () => { this.mouse = null; });
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') this.edge = { x: e.clientX, y: e.clientY }; }, { passive: true });
  }
  get g() { const g = this.app.game; return g && !g.over && !this.app.menuOpen && this.app.screen === 'play' ? g : null; }
  clear() { this.keys = []; this.ptr.clear(); this.box = null; this.drag = null; clearTimeout(this.lp); this.edge = null; if (this.app.game?.mode) this.app.game.mode.a = null; }

  action(code) {
    if (ARROWS[code]) return ARROWS[code];
    for (const a in ACTIONS) if (keyFor(this.app.prefs, a) === code) return a;
    return null;
  }
  panAxis() {
    let x = 0, y = 0;
    // newest key on each axis wins
    for (const a of this.keys) { if (a === 'left') x = -1; else if (a === 'right') x = 1; else if (a === 'up') y = -1; else if (a === 'down') y = 1; }
    const p = this.edge;
    if (!x && !y && p && this.app.prefs.edgePan && this.app.edgeOk && !this.app.touch && document.hasFocus()) {
      const E = F.camEdgePx, w = innerWidth, h = innerHeight;
      if (p.x <= E) x = -1; else if (p.x >= w - E - 1) x = 1;
      if (p.y <= E) y = -1; else if (p.y >= h - E - 1) y = 1;
    }
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  }
  key(e, down) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') && !(e.code === 'Escape' && this.app.menuOpen)) return;
    if (this.app.capture) { if (down) { e.preventDefault(); this.app.capture(e.code); } return; }
    const a = this.action(e.code);
    if (!down) { this.keys = this.keys.filter(k => k !== a); return; }
    if (e.code === 'Escape') { if (this.app.escape()) e.preventDefault(); return; }
    const g = this.g; if (!g) return;
    if (e.code === 'Enter' && g.mode?.k === 'build') { e.preventDefault(); g.confirmBuild(e.shiftKey); return; }
    const dm = /^Digit([1-9])$/.exec(e.code);
    if (dm && !a) { e.preventDefault(); g.group(+dm[1], e.ctrlKey || e.altKey || e.metaKey, e.shiftKey); return; }
    if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
    if (t?.tagName === 'BUTTON' && e.code === 'Space') t.blur();
    e.preventDefault();
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right') { g.reveal = null; if (!this.keys.includes(a)) this.keys.push(a); return; }
    if (e.repeat) return;
    this.act(a, e.shiftKey);
  }
  act(a, shift) {
    const g = this.g; if (!g) return;
    if (a === 'army') g.selectArmy();
    else if (a === 'attack' || a === 'retreat' || a === 'hold' || a === 'stop') g.order(a);
    else if (a === 'home') g.goHome();
    else if (a === 'alert') g.jumpAlert();
    else if (a === 'idle') g.nextIdle();
    else if (a[0] === 'p') g.startPower(+a[1]);
    else if (a[0] === 't') g.train(+a[1], shift ? 5 : 1);
  }
  wheel(e) {
    e.preventDefault();
    const g = this.g; if (!g) return;
    g.reveal = null;
    const c = g.sc.cam, k = Math.exp(clamp(e.deltaY, -200, 200) * (e.deltaMode ? 0.05 : 0.0012) * (F.camZoomStep / 1.14));
    this.zoomAt(e.clientX, e.clientY, k);
  }
  zoomAt(sx, sy, k) {
    const g = this.g, c = g.sc.cam, before = c.tdist;
    c.tdist = clamp(c.tdist * k, F.camMinDist, F.camMaxDist);
    const r = 1 - c.tdist / before;
    if (r > 0) { const p = g.sc.toGround(sx, sy); c.x += (p.x - c.x) * r * 0.8; c.z += (p.z - c.z) * r * 0.8; g.glide = null; }
  }
  panBy(x0, y0, x1, y1) {
    const g = this.g, sc = g.sc, c = sc.cam;
    // measure on a fixed plane so the grab point sticks to the pointer
    const a = this.plane(x0, y0), b = this.plane(x1, y1);
    const dx = a.x - b.x, dz = a.z - b.z;
    c.x = clamp(c.x + dx, 4, 92); c.z = clamp(c.z + dz, 4, 92);
    sc.gfx.cam.position.x += dx; sc.gfx.cam.position.z += dz; sc.gfx.cam.updateMatrixWorld();
    g.glide = null; g.reveal = null;
    return [dx, dz];
  }
  plane(sx, sy) { const t = this.g.sc.terrain; this.g.sc.terrain = null; const p = this.g.sc.toGround(sx, sy, 1); this.g.sc.terrain = t; return p; }

  down(e) {
    const g = this.g; if (!g) return;
    const touch = e.pointerType !== 'mouse';
    this.app.setTouch(touch);
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
    try { e.target.setPointerCapture(e.pointerId); } catch {}
    g.reveal = null; g.fling = null;
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), b: e.button, touch, moved: false, vx: 0, vz: 0, lt: performance.now() };
    this.ptr.set(e.pointerId, p);
    const m = g.mode;
    if (touch) {
      clearTimeout(this.lp);
      if (this.ptr.size === 2) { this.box = null; for (const q of this.ptr.values()) { q.multi = true; } if (m) m.a = null; this.pinch = this.spread(); return; }
      if (this.ptr.size > 2) { p.multi = true; return; }
      if (m?.k === 'power') { m.a = g.sc.toGround(p.x, p.y); m.cur = m.a; p.kind = 'aim'; return; }
      if (this.boxMode) { p.kind = 'box'; return; }
      p.kind = 'pan';
      this.lp = setTimeout(() => { if (this.ptr.get(p.id) === p && !p.moved && !p.multi && this.g) { p.kind = 'box'; this.box = { x0: p.x0, y0: p.y0, x1: p.x, y1: p.y }; g.buzz(20); g.sfx('click'); } }, F.longPressMs);
      return;
    }
    if (e.button === 1) { e.preventDefault(); p.kind = 'pan'; return; }
    if (e.button === 2) {
      p.kind = 'right';
      if (m) { g.cancelMode(); p.kind = 'none'; return; }
      // Orders fire on press for instant response.
      g.command(p.x, p.y, undefined, undefined, e.shiftKey, e.ctrlKey ? 'move' : undefined);
      return;
    }
    if (e.button !== 0) return;
    if (m?.k === 'power') { m.a = g.sc.toGround(p.x, p.y); m.cur = m.a; p.kind = 'aim'; return; }
    p.kind = m ? 'click' : 'box';
  }
  spread() { const [a, b] = [...this.ptr.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  move(e) {
    const g = this.g; if (!g) return;
    const p = this.ptr.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') { this.mouse = { x: e.clientX, y: e.clientY }; this.hoverDirty = true; } return; }
    const ox = p.x, oy = p.y; p.x = e.clientX; p.y = e.clientY;
    if (p.multi) {
      if (this.ptr.size >= 2 && this.pinch) {
        const s = this.spread(), c = g.sc.cam;
        this.panBy(this.pinch.x, this.pinch.y, s.x, s.y);
        c.tdist = clamp(c.tdist * this.pinch.d / s.d, F.camMinDist, F.camMaxDist); c.dist = c.tdist;
        this.pinch = s;
      }
      return;
    }
    if (!p.moved && Math.hypot(p.x - p.x0, p.y - p.y0) > (p.touch ? F.touchDragThresholdPx : F.dragThresholdPx)) { p.moved = true; clearTimeout(this.lp); }
    if (p.kind === 'aim' && g.mode) { g.mode.cur = g.sc.toGround(p.x, p.y); g.cursor = g.mode.cur; return; }
    if (!p.moved) return;
    if (p.kind === 'box') this.box = { x0: p.x0, y0: p.y0, x1: p.x, y1: p.y };
    else if (p.kind === 'pan') {
      const [dx, dz] = this.panBy(ox, oy, p.x, p.y), now = performance.now(), dt = Math.max(0.008, (now - p.lt) / 1000);
      p.vx = p.vx * 0.5 + dx / dt * 0.5; p.vz = p.vz * 0.5 + dz / dt * 0.5; p.lt = now;
    }
  }
  up(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    this.ptr.delete(e.pointerId); clearTimeout(this.lp);
    const g = this.g, box = this.box; this.box = null;
    if (this.ptr.size < 2) this.pinch = null;
    if (!g || p.multi) return;
    const now = performance.now();
    if (p.kind === 'aim') { const m = g.mode; if (m?.k === 'power' && m.a) { const c = g.sc.toGround(p.x, p.y), a = m.a; m.a = null; m.cur = null; g.castAt(a.x, a.z, c.x, c.z); } return; }
    if (p.kind === 'pan' && p.moved) {
      if (p.touch && F.on.inertia && now - p.lt < 80) { const s = Math.hypot(p.vx, p.vz), k = s > F.camInertiaMax ? F.camInertiaMax / s : 1; if (s > 8) g.fling = { x: p.vx * k, z: p.vz * k }; }
      return;
    }
    if (p.kind === 'box' && box && p.moved) {
      const list = g.inBox(box.x0, box.y0, box.x1, box.y1);
      if (list.length || !e.shiftKey) g.select(list, e.shiftKey && g.selUnits().length > 0);
      if (this.boxMode) { this.boxMode = false; this.app.hud.dirty = true; }
      return;
    }
    if (p.kind === 'right' || p.kind === 'none' || (p.moved && p.kind !== 'click')) return;
    // event time, so a slow frame cannot split a double click
    const at = e.timeStamp || now;
    const dbl = this.lastTap && at - this.lastTap.t < F.doubleClickMs && Math.hypot(this.lastTap.x - p.x, this.lastTap.y - p.y) < 24;
    this.lastTap = dbl ? null : { t: at, x: p.x, y: p.y };
    g.click(p.x, p.y, { add: e.shiftKey, dbl, touch: p.touch });
  }
  cancel(e) {
    const p = this.ptr.get(e.pointerId); if (!p) return;
    this.ptr.delete(e.pointerId); clearTimeout(this.lp); this.box = null; this.pinch = null;
    const m = this.app.game?.mode; if (m) { m.a = null; m.cur = null; }
  }
  frame() {
    const g = this.g;
    if (g && this.mouse && !this.ptr.size && (this.hoverDirty || (this.hc = (this.hc || 0) + 1) % 6 === 0)) {
      if (this.hoverDirty || g.mode?.k !== 'build') { const e = g.hoverAt(this.mouse.x, this.mouse.y); this.el.dataset.cur = g.mode ? (g.mode.k === 'build' ? 'build' : 'aim') : e ? (e.side === g.me ? 'pick' : g.selUnits().length ? 'attack' : 'pick') : ''; }
      this.hoverDirty = false;
    }
  }
}
