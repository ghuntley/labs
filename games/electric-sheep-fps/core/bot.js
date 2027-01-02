// Plays the game by itself, for tests, demos and the trailer.
import { idleInput } from './sim.js';
import { wrap } from './util.js';

export class Bot {
  constructor(o = {}) { this.o = o; this.inp = idleInput(); this.path = null; this.re = 0; this.t = 0; this.stuck = 0; this.turn = o.turn || 7; }
  look(sim, x, y, z, dt, k = this.turn) {
    const p = sim.p, yaw = Math.atan2(x - p.x, z - p.z), pitch = Math.atan2(y - sim.eyeY, Math.hypot(x - p.x, z - p.z));
    const dy = wrap(yaw - p.yaw), dp = pitch - p.pitch, f = 1 - Math.exp(-k * dt);
    p.yaw += dy * f; p.pitch += dp * f; return Math.hypot(dy, dp);
  }
  go(sim, x, z, dt, inp) {
    const p = sim.p; this.re -= dt;
    if (this.re <= 0 || !this.path || Math.hypot(this.gx - x, this.gz - z) > 1) { this.path = sim.L.path(p.x, p.z, x, z) || [{ x, z }]; this.pi = 0; this.re = 1.5; this.gx = x; this.gz = z; }
    let w = this.path[this.pi]; while (w && Math.hypot(w.x - p.x, w.z - p.z) < 0.35 && this.pi < this.path.length - 1) w = this.path[++this.pi];
    if (!w) return;
    const a = wrap(Math.atan2(w.x - p.x, w.z - p.z) - p.yaw);
    inp.mz = Math.cos(a); inp.mx = -Math.sin(a); this.w = w;
    this.stuck = p.speed < 0.3 ? this.stuck + dt : 0;
    if (this.stuck > 1) { inp.jump = true; inp.mx = Math.sin(this.t * 3) > 0 ? 1 : -1; if (this.stuck > 2.5) { this.stuck = 0; this.path = null; if (this.o.warp) sim.place(w.x, w.z, p.yaw); } }
  }
  fight(sim, dt, inp) {
    const p = sim.p; let best = null, bs = 1e9;
    for (const f of sim.foes) { if (f.dead) continue; const c = sim.center(f), d = Math.hypot(c[0] - p.x, c[2] - p.z), vis = sim.L.sees(p.x, sim.eyeY, p.z, ...c), s = d + (vis ? 0 : 100); if (s < bs) { bs = s; best = f; } }
    if (!best) return;
    const c = sim.center(best), d = Math.hypot(c[0] - p.x, c[2] - p.z);
    if (bs >= 100) { this.go(sim, best.x, best.z, dt, inp); if (this.w) this.look(sim, this.w.x, sim.eyeY, this.w.z, dt, 4); return; }
    const j = (this.o.jitter || 0) * d * 0.02;
    const err = this.look(sim, c[0] + Math.sin(this.t * 2.3) * j, c[1] + (this.o.head && !best.d.model ? 0.45 : 0) + Math.sin(this.t * 3.1) * j, c[2] + Math.cos(this.t * 1.7) * j, dt, this.o.aim || 12);
    if (sim.arms.length > 1 && this.o.mix) inp.slot = d < 8 ? 2 : d < 22 ? 1 : 0;
    if (err < 0.08 + 0.3 / Math.max(d, 1)) { inp.fire = true; inp.fireP = Math.floor(this.t * 8) !== Math.floor((this.t - dt) * 8); }
    inp.mx = Math.sin(this.t * 0.9) > 0 ? 0.7 : -0.7;
    const want = sim.arm?.w.rangeM ? 6 : 9; inp.mz = d > want + 6 ? 1 : d < 4 ? -1 : 0;
    if (sim.stasis && sim.alive > 1) inp.stasis = true;
  }
  input(g, dt) {
    const inp = this.inp = idleInput(); this.t += dt; const sim = g.sim, p = sim.p;
    if (g.choice) { this.ct = (this.ct || 0) + dt; if (this.ct > (this.o.think ?? 0.3)) { this.ct = 0; const c = g.choice; g.choose(c.kind === 'read' ? c.keys.indexOf(g.act.read) : c.kind === 'verdict' ? c.keys.indexOf(g.act.s.verdict) : (this.o.pick || 0) % c.opts.length); } return inp; }
    if (g.line) {
      if (this.o.skip) inp.skip = true;
      const c = g.cast.get(g.line.who) || [...g.cast.values()].find(c => !c.animal && c.pose !== 'dead');
      if (c && !g.line.wire) { const t = g.aimAt(c.id); this.look(sim, t.x, t.y - 0.1, t.z, dt, 3); }
      return inp;
    }
    const a = g.act; if (!a) return inp;
    if (a.type === 'fight') { this.fight(sim, dt, inp); return inp; }
    if (a.type === 'fly') { inp.sprint = !!this.o.skip; return inp; }
    if (a.type === 'test') { const c = [...g.cast.values()][0]; if (c) { const t = g.aimAt(c.id); this.look(sim, t.x, t.y - 0.1, t.z, dt, 3); } return inp; }
    const ts = g.targets().sort((u, v) => Math.hypot(u.x - p.x, u.z - p.z) - Math.hypot(v.x - p.x, v.z - p.z)), t = ts[0];
    const tap = Math.floor(this.t * 5) !== Math.floor((this.t - dt) * 5);
    if (t) {
      const r = g.reach(t), st = t.stand, ds = Math.hypot(st.x - p.x, st.z - p.z);
      const there = a.type === 'go' ? ds < 1.2 : a.task ? a.task.ready && (ds < 1.5 || a.task.aim || a.task.mode === 'scan') : r.near && ds < 1.3;
      if (!there && !a.arrived) { this.go(sim, st.x, st.z, dt, inp); inp.sprint = ds > 12; if (this.w) this.look(sim, this.w.x, sim.eyeY - 0.05, this.w.z, dt, 5); return inp; }
      this.look(sim, t.x, t.y, t.z, dt, 8);
      if (a.type !== 'task') { inp.use = tap; if (a.arrived && this.o.skip) inp.skip = true; return inp; }
    }
    const k = a.task; if (!k) return inp;
    if (k.mode === 'hold') inp.useHeld = true;
    else if (k.mode === 'press') inp.use = tap;
    else if (k.mode === 'react') inp.use = k.lit && k.lt > 0.3;
    else if (k.mode === 'timing') inp.use = Math.abs(k.x - k.c0) < 0.05;
    return inp;
  }
}
