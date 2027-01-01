// Autopilot used by the attract loop, the trailer and the tests.
import { emptyInput } from './sim.js';
import { collide, toWorld } from '../core/world.js';
import { ST } from '../core/battle.js';

export class Autopilot {
  constructor(skill = 1) { this.inp = emptyInput(); this.inp.auto = true; this.skill = skill; this.t = 0; this.away = 0; this.L = { x: 0, y: 0, z: 0 }; this.h = {}; }

  fly(g, dt) {
    const I = this.inp, p = g.p; this.t += dt;
    I.fire = I.torpedo = I.boost = I.brake = I.cycle = false; I.evade = 0; I.x = I.y = 0;
    if (!p.alive) return I;
    // prefer objectives
    let t = g.targets.get(p.target);
    this.retarget = (this.retarget || 0) - dt;
    if (!t || this.retarget <= 0) {
      this.retarget = 3;
      let best = null, bs = 1e9;
      for (const c of g.targets.values()) {
        if (!c.open) continue;
        const dx = c.x - p.pos.x, dy = c.y - p.pos.y, dz = c.z - p.pos.z, d = Math.hypot(dx, dy, dz);
        const s = d + (1 - (dx * p.f.x + dy * p.f.y + dz * p.f.z) / d) * 900 - (c.obj ? 1500 : 0) + (c.sub && !c.obj ? 3000 : 0);
        if (s < bs) { bs = s; best = c; }
      }
      if (best) { p.target = best.id; p.manual = 4; t = best; }
    }
    const S = g.S;
    let tx = S.center[0] + Math.cos(this.t * 0.1) * 800, ty = S.center[1] + 100, tz = S.center[2] + Math.sin(this.t * 0.1) * 800;
    let d = 1e9;
    if (t && g.view.st === ST.FIGHT) {
      g.lead(t, this.L); d = Math.hypot(t.x - p.pos.x, t.y - p.pos.y, t.z - p.pos.z);
      tx = this.L.x; ty = this.L.y; tz = this.L.z;
      if (t.sub) {
        const c = S.caps[t.sub.cap];
        if (this.away > 0) { this.away -= dt; tx = this.ax; ty = this.ay; tz = this.az; I.boost = true; }
        else if (d < 160 + t.r) {
          this.away = 4; const a = Math.atan2(p.pos.x - c.x, p.pos.z - c.z) + 0.8;
          this.ax = t.x + Math.sin(a) * 1100; this.ay = t.y + 350; this.az = t.z + Math.cos(a) * 1100;
        } else {
          // approach from above and outside
          const k = Math.min(1, Math.max(0, (d - 500) / 800));
          const o = toWorld(c, [t.sub.lp[0] * 1.6, t.sub.lp[1] + 260, t.sub.lp[2] - 500]);
          if (k > 0 && p.pos.y < t.y + 60) { tx += (o[0] - tx) * k; ty += (o[1] - ty) * k; tz += (o[2] - tz) * k; }
        }
      } else this.away = 0;
    } else this.away = 0;
    // look ahead for obstacles
    let avoid = false;
    for (let i = 1; i <= 6; i++) {
      const s = i * 0.25;
      if (collide(g.si, g.view.dd, p.pos.x + p.vel.x * s, p.pos.y + p.vel.y * s, p.pos.z + p.vel.z * s, 22, this.h)) {
        if (t && t.sub && d < 260 && this.away <= 0 && i > 2) break;
        tx = p.pos.x + (p.f.x + this.h.nx * 2.5) * 300; ty = p.pos.y + (p.f.y + this.h.ny * 2.5) * 300; tz = p.pos.z + (p.f.z + this.h.nz * 2.5) * 300; avoid = true; break;
      }
    }
    const [x, y] = g.steerTo(tx, ty, tz, avoid ? 6 : 4);
    const wob = (1 - this.skill) * 0.5;
    I.x = x + Math.sin(this.t * 1.3) * wob; I.y = y + Math.cos(this.t * 1.7) * wob;
    if (t && g.view.st === ST.FIGHT && !avoid) {
      const c = ((this.L.x - p.pos.x) * p.f.x + (this.L.y - p.pos.y) * p.f.y + (this.L.z - p.pos.z) * p.f.z) / (Math.hypot(this.L.x - p.pos.x, this.L.y - p.pos.y, this.L.z - p.pos.z) || 1);
      I.fire = c > 0.996 && d < 1000 && (p.heat < 0.85 || (this.firing && p.heat < 0.97)) && !(this.hold && p.heat > 0.3);
      this.hold = p.heat > 0.95 || (this.hold && p.heat > 0.3);
      this.firing = I.fire;
      if (p.lock >= 1 && p.torps > 0 && (t.heavy || d > 500 || p.torps > 2) && this.away <= 0) I.torpedo = true;
      if (d > 1300 && c > 0.9 && p.boost > 0.3) I.boost = true;
      if (!t.sub && d < 300 && c < 0.95) I.brake = true;
    }
    if (g.incoming && g.incoming.age > 0 && Math.hypot(g.incoming.x - p.pos.x, g.incoming.y - p.pos.y, g.incoming.z - p.pos.z) < 160 && p.evadeCd <= 0) I.evade = 1;
    return I;
  }
}

// Gentle cruise for the title backdrop: wide, level turns around the arena.
export function cruise(g, I, t) {
  const p = g.p, S = g.S, a = t * 0.11 + (g.cruiseA || 0), R = 1300;
  const cx = S.center[0], cz = S.center[2] - 300, y = (S.air ? 750 : 250) + Math.sin(t * 0.2) * 60;
  let tx = cx + Math.cos(a) * R, ty = y, tz = cz + Math.sin(a) * R;
  const h = {};
  for (let i = 1; i <= 8; i++) if (collide(g.si, g.view.dd, p.pos.x + p.vel.x * i * 0.4, p.pos.y + p.vel.y * i * 0.4, p.pos.z + p.vel.z * i * 0.4, 80, h)) { tx = p.pos.x + p.f.x * 200 + h.nx * 400; ty = p.pos.y + 300; tz = p.pos.z + p.f.z * 200 + h.nz * 400; break; }
  const [x, yy] = g.steerTo(tx, ty, tz, 1.5);
  I.x = Math.max(-0.35, Math.min(0.35, x)); I.y = Math.max(-0.3, Math.min(0.3, yy));
  const e = g.targets.get(p.target);
  I.fire = false;
  if (e && !e.sub) { const dx = e.x - p.pos.x, dy = e.y - p.pos.y, dz = e.z - p.pos.z, d = Math.hypot(dx, dy, dz); I.fire = d < 900 && (dx * p.f.x + dy * p.f.y + dz * p.f.z) / d > 0.97; }
  return I;
}
