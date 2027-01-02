// Common ground for every puzzle view: a small stage of its own, picking, and easing.
import * as THREE from 'three';
import { Kit } from '../gfx/kit.js';
import { dress } from '../gfx/dress.js';
import { scrap, marker } from '../gfx/props.js';
import { Diorama } from '../gfx/scene.js';
import { Actor, preload } from '../gfx/actors.js';
import { stepCursor } from '../input.js';
import { refill, $ } from '../ui.js';
import { T } from '../../core/tuning.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ROLE_COL = ['#6ab8ff', '#ffb060'];

export class View {
  /** g: the session. */
  constructor(g, d) {
    this.g = g; this.d = d; this.st = g.st; this.app = g.app; this.time = 0; this.picks = []; this.cursor = -1; this.hoverI = -1; this.tweens = []; this.ticks = []; this.cast = {}; this.timers = [];
    this.cam = { x: 0, y: 0, z: 0, w: 4, h: 2.5, pitch: 0.4, yaw: 0 };
  }
  get s() { return this.g.s; }
  get me() { return this.g.me; }
  get tall() { return this.st.w < this.st.h; }
  get mine() { return this.g.myTurn && !this.g.auto; }
  /** The look Grace or Rocky wears in the scene this puzzle came from. */
  lookOf(id, dflt) { return this.g.o.diorama?.actors.get(id)?.key || dflt || id; }

  /** Build a backdrop. o: { mood, over, r, theme, open, fov, weather, lamps, unit, dress } */
  async stage(fn, o = {}) {
    const k = this.kit = new Kit(), st = this.st; o = { ...o };
    k.detail = st.q.detail; k.q = st.q; k.unit = o.unit || 1;
    fn?.(k, o);
    const r = o.r || 4;
    let place = { age: 0.3, unit: k.unit };
    k.beforeBuild = () => { place = dress(k, { name: this.d.theme || this.d.k, theme: o.theme || 'none', r, clear: o.clear ?? r * 0.5, open: !!o.open, amount: st.q.clutter ?? 1, ...(o.dress || {}) }); };
    await k.build();
    if (this.dead) { k.dispose(); return k; }
    st.world.add(k.root); this.root = k.root;
    await st.setMood(o.mood || 'bench', { open: !!o.open, ...(o.over || {}) });
    st.setExtent(r, { shadow: o.shadow || r, fog0: o.fog?.[0] ?? r * 3, fog1: o.fog?.[1] ?? r * 9, depth: -30, dens: 0.02, bounds: r, fov: o.fov || 32, reach: o.reach || 600, follow: 4, dofK: o.dofK || 2.5, place, indoors: !o.open, haze: o.haze ?? 0.5, airK: o.airK });
    if (o.key !== false) k.lamps.unshift({ x: (o.keyAt?.[0] ?? r * 0.3), y: o.keyAt?.[1] ?? r * 0.6, z: o.keyAt?.[2] ?? r * 0.8, c: o.key || '#fff0e0', i: o.keyI ?? 3 * r, d: r * 4, pin: true });
    st.setLamps(k.lamps); st.fx.clear();
    k.fx?.(st.fx);
    if (o.weather) for (const w of o.weather.split(',')) st.weather(w);
    return k;
  }
  /** Play inside a story set, borrowing the one already standing when it fits. */
  async inSet(id, cast) {
    let D = this.g.o.diorama;
    if (D && D.ready && !D.def.vista && (!id || D.id === id) && D.actors.size) { this.borrowed = D; this.heldWas = D.held; D.hide(false); await D.light(); }
    else { D = this.own = new Diorama(this.st, id || 'tunnel+lock'); await D.init(cast.map(c => c.look)); if (this.dead) { D.dispose(); return D; } await D.cast(cast); }
    D.auto = false; D.held = null; this.D = D; this.root = D.kit.root;
    this.layer = new THREE.Group(); this.root.add(this.layer);
    return D;
  }
  /** Put a character on this stage. */
  async actor(id, look, x, y, z, yaw = 0, o = {}) {
    await preload([look]); if (this.dead) return null;
    const a = new Actor(look, o); a.id = id; a.airborne = !!o.air; a.place(x, y, z, yaw); a.pose(o.pose || 'stand', true);
    this.add(a.root); a.snap(); this.cast[id] = a; return a;
  }
  who(id) { return this.cast[id] || this.D?.get(id); }
  later(s, fn) { if (this.g.quick) fn(); else this.timers.push({ t: s, fn }); }
  /** Redraw the controls under the view and the panel beside it. */
  ctl(...kids) { refill(this.g.el.ctl, kids); }
  side(...kids) { refill(this.g.el.side, kids); }
  /** Light up a control as the hint. */
  point2(sel) { this.tipSel = sel; this.tipT = 5; this.markTip(); return true; }
  markTip() { for (const e of $('hud').querySelectorAll('.tip')) e.classList.remove('tip'); if (this.tipSel) $('hud').querySelector(this.tipSel)?.classList.add('tip'); }
  add(o, x, y, z) { if (x !== undefined) o.position.set(x, y, z); (this.layer || this.root).add(o); return o; }
  tick(fn) { this.ticks.push(fn); return fn; }
  tween(dur, fn, done) { const t = { t: 0, dur: Math.max(0.001, dur), fn, done }; this.tweens.push(t); fn(0); return t; }

  // ---- picking
  /** Register something clickable. at: Object3D or Vector3; r: radius in metres. */
  pickable(id, at, r = 0.3, o = {}) { const p = { id, at, r, ...o }; this.picks.push(p); return p; }
  where(p, out = V3()) { if (p.at.isObject3D) p.at.getWorldPosition(out); else out.copy(p.at); if (p.dy) out.y += p.dy; return out; }
  live() { return this.picks.filter(p => !p.off?.()); }
  pickAt(x, y, touch) {
    let best = null, bd = 1e9; const v = V3(), q = {};
    const pxPerM = this.st.h / (2 * this.st.cam.size);
    for (const p of this.live()) {
      this.st.project(this.where(p, v), q); if (!q.vis) continue;
      const d = Math.hypot(q.x - x, q.y - y), lim = Math.max(p.r * pxPerM, touch ? T.pickSlopTouchPx : T.pickSlopPx);
      if (d < lim && d / lim < bd) { bd = d / lim; best = p; }
    }
    return best;
  }
  tap(x, y, touch) { const p = this.pickAt(x, y, touch); if (p) { this.cursor = p.id; this.choose(p.id); return true; } return false; }
  hover(x, y) { const p = x < 0 ? null : this.pickAt(x, y); const i = p ? p.id : -1; if (i !== this.hoverI) { this.hoverI = i; this.st.canvas.style.cursor = p ? 'pointer' : ''; this.point?.(i); } }
  /** Keyboard and pad movement over pickables. */
  nav(a) {
    const L = this.live(); if (!L.length) return false;
    if (a === 'confirm') { if (L.some(p => p.id === this.cursor)) { this.choose(this.cursor); return true; } this.cursor = L[0].id; this.kbd = true; this.point?.(this.cursor); return true; }
    if (a === 'next') { const i = L.findIndex(p => p.id === this.cursor); this.cursor = L[(i + 1) % L.length].id; this.kbd = true; this.point?.(this.cursor); return true; }
    if (!['up', 'down', 'left', 'right'].includes(a)) return false;
    const cells = L.map(p => ({ c: p.id, ...this.st.project(this.where(p)) }));
    this.cursor = L.some(p => p.id === this.cursor) ? stepCursor(cells, this.cursor, a) : L[0].id;
    this.kbd = true; this.point?.(this.cursor); return true;
  }
  /** A ring that follows the cursor and one that marks a hint. */
  marks(r, up) {
    this.cur = this.add(marker(r, '#ffffff', { up, kind: 2, a: 0.9 })); this.cur.visible = false;
    this.tip = this.add(marker(r * 1.25, '#ffd060', { up, kind: 4, a: 1.4 })); this.tip.visible = false;
  }
  hintAt(id) { this.hintI = id; this.hintT = 6; }
  placeMarks(dt) {
    if (!this.cur) return;
    const i = this.hoverI >= 0 ? this.hoverI : this.kbd ? this.cursor : -1, p = i >= 0 && this.picks.find(q => q.id === i && !q.off?.());
    this.cur.visible = !!p; if (p) { this.where(p, this.cur.position); if (p.mr) this.cur.scale.setScalar(p.mr); }
    this.hintT -= dt; const h = this.hintT > 0 && this.picks.find(q => q.id === this.hintI);
    this.tip.visible = !!h; if (h) this.where(h, this.tip.position);
  }

  update(dt) {
    this.time += dt;
    if (this.tweens.length) { const L = this.tweens; this.tweens = []; for (const t of L) { t.t = Math.min(1, t.t + dt / t.dur); t.fn(t.t); if (t.t < 1) this.tweens.push(t); else t.done?.(); } }
    if (this.timers.length) { const due = this.timers.filter(t => (t.t -= dt) <= 0); if (due.length) { this.timers = this.timers.filter(t => t.t > 0); for (const t of due) t.fn(); } }
    if (this.tipSel && (this.tipT -= dt) <= 0) { this.tipSel = null; this.markTip(); }
    for (const id in this.cast) this.cast[id].update(dt);
    for (const f of this.ticks) f(dt, this.time);
    if (this.kit) for (const f of this.kit.ticks) f(dt, this.time);
    this.D?.update(dt);
    this.frame?.(dt, this.time);
    this.placeMarks(dt);
  }
  sfx(n, g, r) { this.g.sfx(n, g, r); }
  send(a) { return this.g.send(a); }
  dispose() {
    if (this.dead) return; this.dead = true;
    this.st.canvas.style.cursor = '';
    this.cleanup?.();
    for (const id in this.cast) this.cast[id].dispose();
    if (this.layer) scrap(this.layer);
    this.own?.dispose();
    if (this.borrowed) { this.borrowed.auto = true; this.borrowed.held = this.heldWas || null; for (const a of this.borrowed.actors.values()) { a.say(null); a.calm(); } }
    if (this.kit) this.kit.dispose();
  }
}
