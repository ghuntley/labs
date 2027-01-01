// Autopilot used by the attract screen, tests, ?quick runs and capture.
import { T } from './tuning.js';
import { isOpen, inZone, shotPos, ST, ZK } from './world.js';
import { bestMove } from './math.js';
import { counter } from './game.js';
import { blocked, network, padAt, onPad } from './arena.js';
import { SHELL } from './content.js';

export class Pilot {
  constructor(game, { think = 0.7, miss = 0, lazy = false, seed = 3 } = {}) {
    this.g = game; this.think = think; this.miss = miss; this.lazy = lazy; this.t = 0.5; this.s = seed; this.strafe = 1; this.flip = 0;
    this.wander = [0, 0];
  }
  rnd() { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647; }

  update(dt) {
    const g = this.g, p = g.p, w = g.w, inp = g.input;
    inp.mx = inp.mz = 0; inp.aim = null;
    if (g.offer && (this.t -= dt) < -0.5) { g.choose(0); this.t = 0.5; }
    if (p.down || g.over) return;
    let mx = 0, mz = 0, danger = false;
    const now = g.host.now;
    // flee telegraphs and bolts
    for (const z of w.zones) {
      if (now > z.at + 0.1 || !inZone(z, p.x, p.z, 1.0)) continue;
      let dx = p.x - z.x, dz = p.z - z.z;
      if (z.kind === ZK.LINE) { const lx = z.x2 - z.x, lz = z.z2 - z.z, side = Math.sign(lx * dz - lz * dx) || 1; dx = -lz * side; dz = lx * side; }
      const d = Math.hypot(dx, dz) || 1; mx += (dx / d) * 3 + 0.01; mz += (dz / d) * 3;
      if (z.at - now < 0.3) danger = true;
    }
    for (const s of w.shots) {
      const [x, z] = shotPos(s, now), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d > 4) continue;
      const sp = Math.hypot(s.vx, s.vz), ux = s.vx / sp, uz = s.vz / sp, along = dx * ux + dz * uz, side = dx * -uz + dz * ux;
      if (along > 0 && Math.abs(side) < 1.3) { const k = side >= 0 ? 1 : -1; mx += -uz * k * 2; mz += ux * k * 2; if (along < 1.8) danger = true; }
    }
    let nearF = null, nd = 99;
    for (const f of w.foes) {
      if (f.st === ST.SPAWN) continue;
      const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 0.1;
      if (!f.core && d < nd) { nd = d; nearF = f; }
      const keep = f.harm ? 5 : f.core ? f.r + 2.5 : 3.6;
      if (d < keep) { const k = ((keep - d) / keep) * (f.harm ? 4 : 1.6); mx += (dx / d) * k; mz += (dz / d) * k; if (f.harm && d < f.r + 1.8) danger = true; }
    }
    // objective
    const f = g.target;
    let goal = null, want = 6;
    const downed = [...w.players.values()].find(q => q.down && q.id !== g.host.me);
    if (downed) { goal = [downed.x, downed.z]; want = 0.5; }
    else if (f) {
      goal = [f.x, f.z]; want = 7;
      if (f.shell && f.shell !== SHELL.firewall && f.shell !== SHELL.gloom) want = T.surgeRadius - 2.5;
      if (f.shell === SHELL.firewall) want = 2.4;
      if (f.shell === SHELL.volt) {
        const a = g.arena, pad = a.pads.findIndex(q => onPad(q, f.x, f.z, f.r * 0.8));
        if (pad >= 0) {
          const net = network(a, pad, w.closed), here = padAt(a, p.x, p.z);
          if (net.includes(here)) { goal = [p.x, p.z]; want = 0; }
          else { const q = a.pads[net.slice().sort((i, j) => Math.hypot(a.pads[i].x - p.x, a.pads[i].z - p.z) - Math.hypot(a.pads[j].x - p.x, a.pads[j].z - p.z))[0]]; goal = [q.x, q.z]; want = 0.3; }
        } else want = 2.5;
      }
      if (f.shell === SHELL.gloom && g.beam && !g.beam.hit) { goal = [f.x * 0.3, f.z + 6]; want = 1; }
    } else if (nearF) { goal = [nearF.x, nearF.z]; want = 6; }
    else { const r = w.relays.find(r => !r.done); if (r && g.fighting()) { goal = [r.x, r.z]; want = 1; } else goal = [0, 3]; }
    for (const k of g.pickups) if (k.kind === 'heal' && p.hp < 70 && !downed) { goal = [k.x, k.z]; want = 0; }
    if ((this.flip -= dt) < 0) { this.flip = 2 + this.rnd() * 2; this.strafe = this.rnd() < 0.5 ? 1 : -1; }
    if (goal) {
      const dx = goal[0] - p.x, dz = goal[1] - p.z, d = Math.hypot(dx, dz) || 0.1;
      const k = d > want + 0.8 ? 1.2 : d < want - 2 ? -0.8 : 0;
      mx += (dx / d) * k; mz += (dz / d) * k;
      if (want > 3) { mx += (-dz / d) * 0.6 * this.strafe; mz += (dx / d) * 0.6 * this.strafe; }
    }
    // stay off the walls, slide round posts
    if (Math.abs(p.x) > 13) mx -= Math.sign(p.x) * 1.5;
    if (Math.abs(p.z) > 9) mz -= Math.sign(p.z) * 1.5;
    let l = Math.hypot(mx, mz);
    if (l > 0.15) {
      let ang = Math.atan2(mz, mx);
      for (let i = 0; i < 8; i++) {
        const a2 = ang + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5 * this.strafe;
        if (!blocked(g.arena, p.x + Math.cos(a2) * 1.3, p.z + Math.sin(a2) * 1.3, 0.5)) { ang = a2; break; }
      }
      const m = Math.min(1, l); inp.mx = Math.cos(ang) * m; inp.mz = Math.sin(ang) * m;
      if (danger && p.dashCd <= 0 && !this.lazy) g.pressDash();
    }
    if (g.offer || this.lazy) return;

    // act
    this.t -= dt;
    if (g.cd.surge <= 0 && g.fighting()) {
      const sci = g.world.sci;
      if (f && counter(f.shell)) {
        const d = Math.hypot(f.x - p.x, f.z - p.z);
        let ok = d < T.surgeRadius + f.r - 0.5;
        if (sci === 'circuit') { const a = g.arena, net = network(a, padAt(a, p.x, p.z, 0.3), w.closed); ok = d < T.zapReachM + f.r - 0.3 || net.some(i => onPad(a.pads[i], f.x, f.z, f.r * 0.6)) || (f.type === 'boss' && net.length && d < 8.5 + f.r); }
        if (sci === 'light') ok = !!g.beam?.hit;
        if (ok) g.pressSurge(counter(f.shell));
      } else if (nearF && nd < 5.5 && this.rnd() < 0.05) {
        const close = g.targets().filter(o => Math.hypot(o.x - p.x, o.z - p.z) < 6.5);
        if (close.length >= 2 || nd < 3) {
          const m = nearF.mat;
          g.pressSurge(sci === 'magnet' ? (m === SHELL.S ? 2 : 1) : sci === 'thermal' ? counter(m) : 1);
        }
      }
    }
    if (f && isOpen(f) && this.t <= 0 && g.cd.miss <= 0 && !g.inFlight.size) {
      this.t = this.think * (0.7 + this.rnd() * 0.6);
      let i = f.core.o.indexOf(bestMove(f.core));
      if (this.miss && this.rnd() < this.miss) i = (i + 1) % 3;
      if (i >= 0) g.pressFire(i);
    }
    // unstick: if the locked core stays shut, look elsewhere
    if (f && !isOpen(f)) { this.stuck = (this.stuck || 0) + dt; if (this.stuck > 6) { this.stuck = 0; const o = g.cores().find(isOpen); if (o) g.setLock(o.id, true); } } else this.stuck = 0;
  }
}
