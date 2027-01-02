// The dark forest: hunters in the trees, and the price of being seen.
import { Walk } from './walk.js';
import { faceTo } from './base.js';
import { T } from '../tuning.js';
import { clamp, dampA, wrap } from '../util.js';

export class Forest extends Walk {
  constructor(g) {
    super(g);
    this.shareable = false; this.roams = false; this.seen = 0; this.caught = 0; this.back = { x: this.p.x, z: this.p.z };
    this.hunters = this.L.posts.map(([x, z, yaw], i) => { const q = this.L.confine({ x, z }, 0.8); return { x: q.x, y: this.L.ground(q.x, q.z), z: q.z, base: yaw, yaw, ph: i * 1.7, alert: 0 }; });
    const at = q => ({ x: q.x, y: this.L.ground(q.x, q.z), z: q.z, yaw: 0, gone: false });
    this.camper = at({ x: this.L.camp.x + 1.8, z: this.L.camp.z }); this.camper.yaw = faceTo(-1.8, 0);
    this.prey = at(this.L.prey); this.prey.yaw = 1.2;
    const f = g.task('fire'), m = g.task('mark');
    f.a = { ...f.a, work: T.markS, gaze: [this.camper.x, this.camper.y + 1.5, this.camper.z], pose: 'look' };
    m.a = { ...m.a, work: T.markS, gaze: [this.prey.x, this.prey.y + 1.5, this.prey.z], pose: 'point' };
    this.camp = false;
  }
  get pad() { return { act: 'Act', run: 'Hurry', look: true, move: true }; }
  get hint() { return 'Keep to the trees and out of the hunters\' sight. Hurrying is loud.'; }
  completed(t) {
    super.completed(t); this.back = { x: t.x, z: t.z }; this.seen = 0;
    if (this.gaze) this.gaze.t = 7;
    if (t.id === 'hide') { this.camp = true; this.g.emit('camp'); }
  }
  cue(fx) {
    if (fx !== 'strike') return;
    const v = !this.camper.gone && this.g.task('fire').done ? this.camper : this.g.task('mark').done ? this.prey : null;
    if (!v) return;
    v.gone = true; if (v === this.camper) this.camp = false;
    this.g.emit('smite', { x: v.x, y: v.y, z: v.z });
  }
  // Tree trunks break a line of sight.
  hidden(h) {
    const p = this.p, dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz) || 1;
    for (const c of this.L.cover) {
      const s = ((c.x - h.x) * dx + (c.z - h.z) * dz) / d;
      if (s > 0 && s < d && Math.abs((c.x - h.x) * dz - (c.z - h.z) * dx) / d < 1.3) return true;
    }
    return false;
  }
  sweep(dt) {
    const p = this.p;
    for (const h of this.hunters) {
      const want = h.alert > 0.2 ? faceTo(p.x - h.x, p.z - h.z) : h.base + Math.sin(this.g.t * T.hunterTurnRadS + h.ph) * 1.1;
      h.yaw = dampA(h.yaw, want, 2.5, dt);
    }
  }
  idle(dt, inp) { super.idle(dt, inp); this.sweep(dt); }
  step(dt, inp) {
    const g = this.g, p = this.p;
    this.look(inp); this.settle(dt);
    const run = !!inp.run;
    this.move(dt, inp, run ? T.sneakRunMs : T.sneakMs * 1.3);
    this.sweep(dt); this.warn = ''; this.prompt = ''; this.working = null; this.near = null;
    const t = g.next; if (!t) return;
    const safe = Math.hypot(t.x - p.x, t.z - p.z) < t.reach + 2 || Math.hypot(this.back.x - p.x, this.back.z - p.z) < 5;
    let rate = 0;
    for (const h of this.hunters) {
      const d = Math.hypot(p.x - h.x, p.z - h.z), sight = T.hunterSightM * (run ? 1.2 : 0.8) / Math.sqrt(g.ease);
      let r = 0;
      if (!safe && d < sight && p.speed > 0.3) {
        const off = Math.abs(wrap(faceTo(p.x - h.x, p.z - h.z) - h.yaw));
        if (off < T.hunterConeRad && !this.hidden(h)) r = T.seenPerS * (1.4 - d / sight) * (run ? 1.5 : 0.8);
        else if (run && d < 9) r = T.seenPerS * 0.6;
      }
      h.alert = clamp(h.alert + (r ? dt * 2 : -dt), 0, 1); rate = Math.max(rate, r);
    }
    if (rate && this.seen < 0.05) g.emit('alarm');
    this.seen = clamp(this.seen + (rate ? rate / g.ease : -T.unseenPerS) * dt, 0, 1);
    if (rate) this.warn = 'Something is watching. Stand still or find cover!';
    if (this.seen >= 1) {
      this.caught++; this.seen = 0; g.emit('smite', { x: p.x, y: p.y, z: p.z, me: true }); g.emit('warn', { text: 'You were seen. Try again, more quietly.' });
      Object.assign(p, { x: this.back.x, z: this.back.z, vx: 0, vz: 0 }); this.L.confine(p, T.bodyR); p.y = this.L.ground(p.x, p.z); this.sync();
      for (const h of this.hunters) h.alert = 0;
      return;
    }
    if (Math.hypot(t.x - p.x, t.z - p.z) < t.reach) {
      if (t.auto) g.complete(t, { perfect: !this.caught });
      else {
        this.near = t; this.prompt = 'Hold: ' + t.label;
        if (inp.act) { if (t.k === 0) g.emit('work', { id: t.id }); t.k += dt / t.a.work; this.working = t.a.pose; this.hero.yaw = dampA(this.hero.yaw, faceTo(t.a.gaze[0] - p.x, t.a.gaze[2] - p.z), 8, dt); if (t.k >= 1) { this.working = null; this.near = null; this.prompt = ''; g.complete(t, { perfect: !this.caught }); this.caught = 0; } }
        else t.k = Math.max(0, t.k - dt);
      }
    }
    this.meters = [{ id: 'seen', label: 'Exposure', v: this.seen, warn: this.seen > 0.4 }];
  }
  marks() { return [...super.marks(), ...this.hunters.filter(h => Math.hypot(h.x - this.p.x, h.z - this.p.z) < 30).map(h => ({ x: h.x, y: h.y + 2.3, z: h.z, c: 'red', shape: 'box', edge: false, opt: true, k: h.alert }))]; }
  bot(dt, B) {
    if (this.seen > 0.5) B.hide = 1.5;
    if (B.hide > 0) { B.hide -= dt; B.stuck = 0; return {}; }
    const i = super.bot(dt, B); i.run = false; return i;
  }
}
