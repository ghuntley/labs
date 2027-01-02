// Looking closely: find each subject and hold it in view.
import { Mode, offAxis, turnToward, aimAt, faceTo } from './base.js';
import { T, FEEL } from '../tuning.js';
import { clamp, damp, dampA, lerp, smooth, wrap } from '../util.js';

const VERB = { sophons: 'Demand', assembly: 'Look', pick: 'Consider', voyage: 'Weigh', radar: 'Consider' };

export class Scan extends Mode {
  constructor(g) {
    super(g);
    const L = this.L, [x, y, z] = L.eye || [0, 1.65, 0];
    Object.assign(this.p, { x, y: y + (L.terrain && y < 5 ? L.ground(x, z) : 0), z });
    this.stage({ hero: false });
    this.seq = true; this.shareable = true; this.ownsLook = true; this.base = L.fov || 60; this.fov = this.base; this.zoom = this.base; this.u = 0;
    for (const t of g.tasks) {
      const a = L.marks[t.id]; if (!a?.goal) throw new Error(`nothing to see for ${t.id} in ${L.id}`);
      Object.assign(t, { x: a.x, y: a.y, z: a.z, a, u: 0 });
      if (a.who) { t.who = this.cast.find(c => c.id === a.who); if (t.who) { t.x = t.who.x; t.y = t.who.y + t.who.h * 0.9; t.z = t.who.z; } }
    }
    const f = g.tasks[0]; if (f) { aimAt(this.p, f); this.p.yaw = wrap(this.p.yaw + 0.35); this.p.pitch = clamp(this.p.pitch * 0.5, -0.3, 0.3); }
    this.move(0);
  }
  get pad() { return { act: VERB[this.kind] || 'Focus', look: true, move: true }; }
  get hint() { return this.g.tasks.some(t => t.a.move) ? 'Find each subject and keep it in the ring.' : 'Centre each subject in the ring and hold it there.'; }
  get aim() { const t = this.g.next; return T.scanConeRad * (this.fov / 60) * (t?.a.move ? 1.7 : 1.2) * this.g.ease; }
  canShare(t) { return !t.a.move; }
  save() { return { y: this.p.yaw, p: this.p.pitch }; }
  restore(s) { this.linger = null; if (Number.isFinite(s.y) && Number.isFinite(s.p)) { this.p.yaw = s.y; this.p.pitch = clamp(s.p, -1.4, 1.4); } this.move(0); }
  completed(t) { this.linger = t; this.lingerT = 0; if (t.a.move) t.u = 1; }
  // Moving subjects travel while they are watched, and wait at the end.
  move(dt) {
    this.u += dt;
    for (const t of this.g.tasks) {
      const M = t.a.move; if (!M) continue;
      if (t.done) t.u = 1; else if (t === this.g.next && this.g.phase === 'play') t.u = Math.min(1, Math.max(t.u + dt / 6, t.k));
      const f = smooth(t.u) * (M.length - 1), i = Math.min(M.length - 2, Math.floor(f)), k = f - i;
      t.x = lerp(M[i][0], M[i + 1][0], k); t.y = lerp(M[i][1], M[i + 1][1], k); t.z = lerp(M[i][2], M[i + 1][2], k);
    }
    for (const c of this.cast) if (c.turn) { const t = this.g.task(c.id); c.yaw = dampA(c.yaw, t?.done ? faceTo(this.p.x - c.x, this.p.z - c.z) : c.home.yaw, dt ? 3 : 1e3, dt || 1); }
  }
  common(dt, inp, on) {
    const p = this.p, k = this.fov / 60, user = !!(inp.mx || inp.my || inp.lx || inp.ly);
    p.yaw = wrap(p.yaw - (inp.lx + inp.mx * T.keyTurnRadS * 0.6 * dt) * k); p.pitch = clamp(p.pitch + (inp.ly + inp.my * T.keyTurnRadS * 0.5 * dt) * k, -1.45, 1.45);
    this.move(dt);
    let t = on;
    if (this.linger) { // stay with what was found while it is described
      this.lingerT += dt;
      const said = this.g.line && (this.linger.say.includes(this.g.line) || this.linger.after?.includes(this.g.line));
      if ((user && this.lingerT > 0.3) || (this.lingerT > 1.5 && !said) || this.lingerT > 12) this.linger = null;
      else { t = this.linger; turnToward(p, t, offAxis(p, t) * Math.min(1, dt * 4)); }
    }
    this.subject = t;
    this.fov = Math.exp(damp(Math.log(this.fov), Math.log(t?.a.zoom || this.base), 4, dt));
  }
  idle(dt, inp) { this.common(dt, inp, null); this.near = null; this.prompt = ''; }
  step(dt, inp) {
    const g = this.g, p = this.p, t = g.next; if (!t) return;
    let off = offAxis(p, t);
    const cone = this.aim;
    // holding the button draws the eye toward the subject
    if (inp.act && off > cone * 0.3) { turnToward(p, t, Math.max(0.4, off * 3) * dt); off = offAxis(p, t); }
    this.common(dt, inp, off < Math.max(cone * 1.5, 0.12) ? t : null);
    off = offAxis(p, t);
    this.near = null; this.prompt = '';
    if (off < this.aim) {
      this.near = t; if (t.k === 0) g.emit('scan');
      t.k += dt / (T.scanHoldS * (t.a.hold || 1.2) * (g.boost > 0 ? 0.6 : 1) * (inp.act ? 0.7 : 1) / g.ease);
      if (t.k >= 1) { g.complete(t); this.near = null; return; }
      if (!inp.mx && !inp.my && !inp.lx) turnToward(p, t, off * Math.min(1, dt * 3));
    } else {
      t.k = Math.max(0, t.k - dt * (t.a.move ? 0.3 : 1));
      if (FEEL.aimAssist && g.assistAim && off < cone * 3 && (inp.mx || inp.my)) turnToward(p, t, T.scanAssist * 0.4 * dt);
      if (g.idleT > 4) this.prompt = 'Hold to find it';
    }
  }
  marks() { const t = this.g.next; return t ? [{ x: t.x, y: t.y, z: t.z, t, k: t.k, shape: 'ring' }] : []; }
  bot(dt) { const t = this.g.next; if (t) { this.linger = null; turnToward(this.p, t, 2.5 * dt); } return {}; }
}
