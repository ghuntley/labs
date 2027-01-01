// Autopilot used by the attract mode, tests and capture. Drives the same
// inputs a player has.
import { T } from './tuning.js';

export class Autopilot {
  constructor(skill = 1) { this.skill = skill; this.goal = null; this.hold = 0; this.wait = 0; this.boostT = 0; this.idle = 0; this.tx = 0; this.ty = 0; }

  input(g, dt) {
    const p = g.p, out = { tx: this.tx, ty: this.ty, fire: false, missile: false, roll: 0, boost: false };
    if (!p.alive) return out;
    this.hold -= dt; this.wait -= dt; this.idle += dt;

    let e = this.goal;
    if (e && (e.dead || e.gone || e.shield || e.leaving || e.pos[2] < 90)) e = this.goal = null;
    if (!e || this.hold <= 0) {
      let best = null, bs = 1e9;
      for (const o of g.targets()) {
        const z = o.pos[2] - p.z;
        if (z < 110 || z > 1100) continue;
        const [ax, ay] = g.aimFor(o.pos);
        let s = Math.hypot(ax * T.boxHalfWidthM - p.x, ay * T.boxHalfHeightM - p.y) + z * 0.02;
        if (o.isCover) s -= 60;
        if (o.locks && !o.K.heavy) s += 25;
        if (o.inbound && !o.K.heavy) s += 40;
        if (o.kind === 'striker') s -= 15;
        if (Math.abs(ax) > 0.98 || Math.abs(ay) > 0.98) s += 30;
        if (s < bs) { bs = s; best = o; }
      }
      e = this.goal = best; this.hold = 0.7;
    }
    if (e) [this.tx, this.ty] = g.aimFor(e.pos);
    else { this.tx = Math.sin(this.idle * 0.5) * 0.4; this.ty = Math.sin(this.idle * 0.37) * 0.3; }

    // evade
    for (const m of g.threats) {
      if (m.mate || m.dead) continue;
      const tti = g.tti(m);
      if (m.kind === 'flak' && Math.hypot(m.pos[0] - this.tx * T.boxHalfWidthM, m.pos[1] - this.ty * T.boxHalfHeightM) < T.flakRadiusM + 5) {
        this.tx = (m.pos[0] > 0 ? m.pos[0] - 18 : m.pos[0] + 18) / T.boxHalfWidthM;
      } else if (m.kind === 'missile' && m.homing && tti < 0.45 / this.skill + 0.05 && p.rollCool <= 0 && p.rollT < 0) out.roll = 2;
      else if (m.kind === 'bolt' && tti < 0.7) {
        const ix = m.pos[0] + m.vel[0] * tti, iy = m.pos[1] + m.vel[1] * tti;
        if (Math.hypot(ix - p.x, iy - p.y) < 7) {
          if (tti < 0.3 && p.rollCool <= 0 && p.rollT < 0 && this.skill > 0.7) out.roll = 2;
          this.tx = (ix > 0 ? -0.6 : 0.6);
        }
      }
    }
    for (const o of g.enemies) if (o.kind === 'striker' && o.pos[2] < 250 && o.pos[2] > 0 && Math.hypot(o.def.x - p.x, o.def.y - p.y) < 14) {
      this.tx = o.def.x > 0 ? -0.8 : 0.8;
    }
    out.tx = Math.max(-1, Math.min(1, this.tx)); out.ty = Math.max(-1, Math.min(1, this.ty));
    out.fire = !!p.target;
    if (g.locks.length && this.wait <= 0) {
      const age = g.time - g.locks[0].born;
      if (g.locks.length >= 4 || age > 1.1 || g.locks.some(l => l.e.isCover || l.e.pos[2] < 200)) { out.missile = true; this.wait = 0.6; }
    }
    this.boostT -= dt;
    if (this.boostT < -4 && p.boost > 0.7 && g.phase === 'combat') this.boostT = 1.6;
    out.boost = this.boostT > 0;
    return out;
  }
}
