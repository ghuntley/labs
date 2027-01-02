import { clamp, wrap } from '../util.js';

export const fwd = (yaw, pitch = 0) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const pitchTo = (dx, dy, dz) => Math.atan2(dy, Math.hypot(dx, dz));
export const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Angle between the view direction and the direction to a point.
export function offAxis(p, t) {
  const dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z, d = Math.hypot(dx, dy, dz) || 1, f = fwd(p.yaw, p.pitch);
  return Math.acos(clamp((dx * f[0] + dy * f[1] + dz * f[2]) / d, -1, 1));
}
export function turnToward(p, t, rate) {
  const dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z;
  const ey = wrap(yawTo(dx, dz) - p.yaw), ep = pitchTo(dx, dy, dz) - p.pitch;
  p.yaw = wrap(p.yaw + clamp(ey, -rate, rate)); p.pitch += clamp(ep, -rate, rate);
  return Math.hypot(ey, ep);
}

export class Mode {
  constructor(g) { this.g = g; this.o = g.o; this.kind = g.o.kind || g.mode; this.p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }; this.meters = []; this.prompt = ''; this.marks = []; }
  look(inp, lim = 1.45) { const p = this.p; p.yaw = wrap(p.yaw - inp.lx); p.pitch = clamp(p.pitch + inp.ly, -lim, lim); }
  idle(dt, inp) { if (this.freeLook !== false) this.look(inp); }
  step() {}
  // Controls shown on touch and in hints.
  get pad() { return { act: 'Use', alt: null, run: null, look: true, move: true }; }
  get hint() { return ''; }
  bot() { return {}; }
}
export class Talk extends Mode {
  constructor(g) { super(g); this.holdIntro = true; }
  get pad() { return { look: true }; }
}
