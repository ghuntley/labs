// Sentinels as scripted props.
import { clamp, lerp, damp, add, sub, madd } from './stage.js';
import { dampAngle } from '../../../core/util.js';

let seq = 0;
export function aimAt(p, to, k = 0, dt = 0) {
  const d = sub(to, p.pos), yaw = Math.atan2(d[0], d[2]), pitch = -Math.atan2(d[1], Math.hypot(d[0], d[2]));
  p.rot = [k ? lerp(p.rot[0], pitch, 1 - Math.exp(-k * dt)) : pitch, k ? dampAngle(p.rot[1], yaw, k, dt) : yaw, p.rot[2] || 0]; p.yaw = p.rot[1];
}
export function squid(g, pos, o = {}) {
  const id = 'sq' + (++seq);
  const p = g.addProp(id, { kind: 'sentinel', model: 'sentinel', pos: [...pos], yaw: o.yaw || 0, size: [3, 3, 10], data: { mode: o.mode || 'swim', speed: 1, eyes: 1, laser: 0, reach: 1.2, lod: o.lod ?? 0, scale: o.scale ?? 1, seed: seq * 3.7 } });
  if (o.look) aimAt(p, o.look);
  p.sq = { to: null, v: o.v ?? 20, ph: seq * 1.3, wob: o.wob ?? 1, vel: [0, 0, 0], look: o.look || null };
  return p;
}
// Steers a group of sentinels toward their `sq.to` points.
export function flock(g, list) {
  return g.every(dt => {
    for (const p of list) {
      const s = p.sq; if (!s || s.off) continue;
      if (s.dead) { s.vel[1] -= 14 * dt; p.pos = madd(p.pos, s.vel, dt); if (p.pos[1] < (s.floor ?? -20)) { p.pos[1] = s.floor ?? -20; s.vel = [0, 0, 0]; } p.rot[2] += dt * (s.vel[1] ? 1.5 : 0); continue; }
      if (s.to) {
        const t = g.time + s.ph, goal = add(s.to, [Math.sin(t * 0.9) * s.wob, Math.sin(t * 1.3) * s.wob * 0.6, Math.cos(t * 0.7) * s.wob]);
        const d = sub(goal, p.pos), l = Math.hypot(...d), sp = Math.min(s.v, l * 1.5);
        for (let i = 0; i < 3; i++) s.vel[i] = damp(s.vel[i], l > 0.01 ? d[i] / l * sp : 0, s.k ?? 3, dt);
        p.pos = madd(p.pos, s.vel, dt);
        const sp2 = Math.hypot(...s.vel); p.data.speed = clamp(sp2 / 10, 0.4, 2);
        if (s.look && l < (s.near ?? 12)) aimAt(p, s.look, 4, dt); else if (sp2 > 1) aimAt(p, add(p.pos, s.vel), 4, dt);
        if (l < (s.near ?? 3) && s.arrive) { const f = s.arrive; s.arrive = null; f(p); }
      } else if (s.look) aimAt(p, s.look, 4, dt);
    }
  });
}
export function kill(p, floor) { p.data.mode = 'dead'; p.data.laser = 0; p.data.eyes = 0; p.sq.dead = true; p.sq.floor = floor; }

// A swarm pouring out of the northern tunnel toward the ship.
export function swarm(g, n = 14, o = {}) {
  const list = [], z0 = o.z ?? -220;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = 3 + (i % 5) * 3;
    const p = squid(g, [Math.cos(a) * r, 8 + Math.sin(a) * r * 0.7, z0 - i * 4], { lod: i < (o.hero ?? 1) ? 0 : 1, v: o.v ?? 45, wob: 3 });
    const b = i * 2.4 + 0.5, R = 12 + (i % 4) * 5;
    p.sq.to = o.to ? o.to(i) : [Math.cos(b) * R, -6 + (i % 5) * 4, Math.sin(b) * R * 1.3]; p.sq.look = o.look || [0, -10, 0]; p.sq.near = 14;
    p.sq.arrive = s => { s.data.mode = i % 3 ? 'open' : 'attack'; };
    list.push(p);
  }
  flock(g, list); g.sfx('sentinel');
  return list;
}
// Points on top of the hull where machines can settle.
export const hullSpots = y => [[-3, y + 6.5, 6], [3.5, y + 6.5, -4], [0, y + 7.5, -10], [-6.5, y + 3, -2], [6.5, y + 3.5, 8], [1, y + 7, 12]];
