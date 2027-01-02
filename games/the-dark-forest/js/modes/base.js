import { clamp, wrap } from '../util.js';
import { buildLayout } from '../places.js';
import { heroOf, heightOf } from '../cast.js';

// The player's yaw is 0 looking toward -z and grows turning left. Figures and models face +z at yaw 0.
export const fwd = (yaw, pitch = 0) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const faceTo = (dx, dz) => Math.atan2(dx, dz);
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
export function aimAt(p, t) { const dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z; p.yaw = yawTo(dx, dz); p.pitch = pitchTo(dx, dy, dz); }

export class Mode {
  constructor(g) {
    this.g = g; this.o = g.o; this.kind = g.o.kind || g.mode; this.p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }; this.meters = []; this.prompt = ''; this.cast = []; this.hero = null;
    this.L = buildLayout(g.beat);
  }
  look(inp, lim = 1.45) { const p = this.p; p.yaw = wrap(p.yaw - inp.lx); p.pitch = clamp(p.pitch + inp.ly, -lim, lim); }
  idle(dt, inp) { if (this.freeLook !== false) this.look(inp); }
  step() {}
  // Controls shown on touch and in hints.
  get pad() { return { act: 'Use', alt: null, run: null, look: true, move: true }; }
  get hint() { return ''; }
  // Markers for the heads-up display: [{ x, y, z, t, c, k, edge, shape, dist }]
  marks() { return []; }
  bot() { return {}; }

  actor(id, m, i = 0) {
    const L = this.L, y = m.y ?? (L.float ? 0 : L.ground(m.x, m.z));
    return { id, x: m.x, y, z: m.z, yaw: m.yaw ?? 0, speed: 0, slot: i, pose: m.pose || (L.float ? 'float' : 'idle'), seat: m.seat, h: heightOf(id, this.g.beat),
      stay: !!m.stay || !!m.pose, follow: !!m.follow, hidden: !!m.hidden, until: m.hidden, run: m.run, leave: m.leave, turn: m.turn, ghost: m.ghost, late: m.late, home: m };
  }
  // Seats the cast on the marks a place offers.
  stage({ hero = true, around = null } = {}) {
    const L = this.L, M = L.marks, ids = [...(this.o.cast || []), ...(L.extraCast || [])];
    const free = ['@a', '@b', '@c', '@d'].filter(k => M[k]);
    const c = around || M['@hero'] || { x: L.spawn.x, z: L.spawn.z };
    if (hero && !L.noHero) { const id = heroOf(this.g.beat); this.hero = this.actor(id, M['@hero'] || { x: c.x - 1, z: c.z, y: c.y, yaw: Math.PI / 2 }); this.hero.me = true; }
    ids.forEach((id, i) => {
      let m = M['@' + id + '2'] && (this.g.mode === 'scan' || this.g.mode === 'rig') ? M['@' + id + '2'] : M['@' + id];
      if (!m && free.length) m = M[free.shift()];
      if (!m) { const a = i * 1.3 + 1.2; m = { x: c.x + Math.sin(a) * 2, z: c.z + Math.cos(a) * 2, y: L.float ? (c.y || 0) - 1 : undefined, yaw: a + Math.PI }; if (!L.float) L.confine(m, 0.4); }
      const a = this.actor(id, m, i);
      if (a.late) a.hidden = true;
      this.cast.push(a);
    });
  }
}
