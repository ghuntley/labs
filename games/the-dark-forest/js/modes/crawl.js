// An ant climbing the face of a tombstone.
import { Mode } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp, dampA, lerp } from '../util.js';

// Paths along the inscription on the face (assets/tex/carving.webp), in the plane z = 0.
const TRACE = { date: [[-10, 25.2], [10, 25.2], [10, 30.8], [-10, 30.8]], name: [[-9.5, 39.5], [-9.5, 46], [-11, 47], [-4, 49], [-2, 44], [-4, 40], [3, 44], [7, 50], [11.5, 45], [7.5, 44], [6, 40], [9, 39.5]] };
const SPOTS = { web: [-7, 9], quake: [3, 17] };

export class Crawl extends Mode {
  constructor(g) {
    super(g);
    this.seq = true; Object.assign(this.p, { x: 0, y: 2.5, z: 0, a: 0, speed: 0 });
    this.vx = 0; this.vy = 0; this.quake = 0; this.slips = 0; this.grip = false; this.gait = 0;
    for (const t of g.tasks) {
      if (TRACE[t.id]) {
        const P = TRACE[t.id], S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
        Object.assign(t, { path: P, S, len: S.at(-1), x: P[0][0], y: P[0][1], z: 0 });
      } else Object.assign(t, { x: SPOTS[t.id][0], y: SPOTS[t.id][1], z: 0 });
    }
  }
  get pad() { return { act: 'Grip', run: 'Scurry', move: true, look: false }; }
  get hint() { return 'Climb the stone. When it shakes, hold on.'; }
  at(t, k) { const d = clamp(k, 0, 1) * t.len; let i = 1; while (i < t.S.length - 1 && t.S[i] < d) i++; const u = (d - t.S[i - 1]) / (t.S[i] - t.S[i - 1]); return [lerp(t.path[i - 1][0], t.path[i][0], u), lerp(t.path[i - 1][1], t.path[i][1], u)]; }
  save() { return { p: [this.p.x, this.p.y] }; }
  restore(s) { if (Array.isArray(s.p) && s.p.every(Number.isFinite)) { this.p.x = clamp(s.p[0], -16, 16); this.p.y = clamp(s.p[1], 0.5, 56); } }
  idle(dt) { this.p.speed = damp(this.p.speed, 0, 10, dt); this.quake = 0; this.grip = false; this.prompt = ''; this.warn = ''; }
  step(dt, inp) {
    const g = this.g, p = this.p, t = g.next; if (!t) return;
    this.prompt = ''; this.warn = '';
    let mx = inp.mx, my = inp.my; const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
    let v = T.crawlMs * (inp.run || g.boost > 0 ? 1.6 : 1);
    if (this.quake) {
      this.grip = inp.act; this.warn = 'The ground trembles! Hold on!'; this.prompt = 'Hold on';
      v = 0;
      if (this.grip) { t.k += dt / (T.crawlGripS * 1.5); if (t.k >= 1) { this.quake = 0; this.grip = false; this.warn = ''; this.prompt = ''; g.complete(t, { perfect: !this.slips }); } }
      else { this.slipT = (this.slipT || 0) + dt; if (this.slipT > 1.2) { p.y -= T.crawlSlipMs * dt; if (!this.slipping) { this.slips++; this.slipping = true; g.emit('stumble'); } if (p.y < t.y - 5) { this.quake = 0; this.slipping = false; } } }
      if (this.grip) { this.slipT = 0; this.slipping = false; }
    }
    this.vx = damp(this.vx, mx * v, 10, dt); this.vy = damp(this.vy, my * v, 10, dt);
    p.x = clamp(p.x + this.vx * dt, -16, 16); p.y = clamp(p.y + this.vy * dt, 0.5, 56);
    p.speed = Math.hypot(this.vx, this.vy); this.gait += p.speed * dt * 5;
    if (p.speed > 0.3) p.a = dampA(p.a, Math.atan2(-this.vx, this.vy), 10, dt);
    if (t.done || this.quake) return;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (t.path) {
      if (d < T.crawlTraceR * 1.4 * g.ease) {
        if (t.k === 0) g.emit('work', { id: t.id });
        t.k = Math.min(1, t.k + dt * T.crawlMs * 2.2 * (g.boost > 0 ? 1.5 : 1) / t.len); g.idleT = 0;
        [t.x, t.y] = this.at(t, t.k);
        if (t.k >= 1) g.complete(t);
      } else if (t.k > 0) this.prompt = '';
    } else if (d < 2) {
      if (t.id === 'quake') { this.quake = 1; this.slipT = 0; g.emit('quake'); } else g.complete(t);
    }
    this.meters = this.quake ? [{ id: 'n', label: 'Grip', v: t.k }] : [];
  }
  marks() { const t = this.g.next; return t && !this.quake ? [{ x: t.x, y: t.y, z: 0.2, t, k: t.k, dist: Math.hypot(t.x - this.p.x, t.y - this.p.y) * 1.5, shape: t.path ? 'ring' : undefined }] : []; }
  bot() {
    const t = this.g.next; if (!t) return {};
    if (this.quake) return { act: true };
    const dx = t.x - this.p.x, dy = t.y - this.p.y, d = Math.hypot(dx, dy) || 1;
    return { mx: dx / d, my: dy / d, run: d > 6 };
  }
}
