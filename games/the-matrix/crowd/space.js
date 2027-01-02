// Keeps drawn bodies out of one another where several independently driven crowds share the floor.
// Only the drawn position moves; what callers set and read back is untouched. Pure.
import { TUNE, ease } from './tuning.js';

const cell = (x, z) => (Math.floor(x) + 8192) * 16384 + Math.floor(z) + 8192;

export class Spacing {
  constructor() { this.m = new Map(); this.list = []; }
  /**
   * crowds: those taking part. cx, cz: centre of interest. Adjusts p.wx, p.wz of people nearby.
   */
  apply(crowds, cx, cz, dt, snap) {
    const L = this.list, M = this.m, R = TUNE.spaceM, reach = TUNE.spaceReachM;
    L.length = 0; for (const c of M.values()) c.length = 0;
    if (M.size > 4000) M.clear();
    for (const C of crowds) for (const p of C.people) {
      if (!p.vis || p.y < -400) continue;
      if (Math.abs(p.wx - cx) > reach || Math.abs(p.wz - cz) > reach) { p.sx = p.sz = 0; continue; }
      p.tx = p.tz = 0; p.mob = p.anim?.gait ? 1 : 0.25;
      if (p.sx === undefined || snap || p.snapLod) { p.sx = p.sz = 0; p.fresh = true; } else p.fresh = false;
      L.push(p);
      const k = cell(p.wx, p.wz), c = M.get(k); if (c) c.push(p); else M.set(k, [p]);
    }
    for (let it = 0; it < 2; it++) for (const p of L) {
      const i0 = Math.floor(p.wx), j0 = Math.floor(p.wz);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const c = M.get((i0 + i + 8192) * 16384 + j0 + j + 8192); if (!c) continue;
        for (const q of c) {
          if (q.k <= p.k || Math.abs(q.wy - p.wy) > 1) continue;
          let dx = p.wx + p.tx - q.wx - q.tx, dz = p.wz + p.tz - q.wz - q.tz;
          const d = Math.hypot(dx, dz); if (d >= R) continue;
          // pass side by side: push across the direction of travel of whoever is walking
          const w = p.mob >= q.mob ? p : q;
          if (w.mob === 1) {
            const ax = Math.cos(w.wyaw), az = -Math.sin(w.wyaw);
            // remember which side this pair chose
            const prev = (p.wx + p.sx - q.wx - q.sx) * ax + (p.wz + p.sz - q.wz - q.sz) * az;
            const s = Math.abs(prev) > 0.02 ? Math.sign(prev) : (p.k * 977 + q.k * 131) % 1 < 0.5 ? 1 : -1;
            const along = Math.abs(dx * -az + dz * ax), lat = (dx * ax + dz * az) * s;
            const need = Math.sqrt(Math.max(0, R * R - along * along)) - lat;
            if (need <= 0) continue;
            dx = ax * s * need; dz = az * s * need;
          } else {
            const l = d || 1; if (d < 1e-3) { dx = 1; dz = 0; } else { dx /= l; dz /= l; }
            dx *= R - d; dz *= R - d;
          }
          const a = p.mob / (p.mob + q.mob), b = 1 - a;
          p.tx += dx * a; p.tz += dz * a; q.tx -= dx * b; q.tz -= dz * b;
        }
      }
    }
    const e = ease(TUNE.spaceEaseHz, dt), max = TUNE.spaceMaxM;
    for (const p of L) {
      const l = Math.hypot(p.tx, p.tz); if (l > max) { p.tx *= max / l; p.tz *= max / l; }
      const k = p.fresh ? 1 : e;
      p.sx += (p.tx - p.sx) * k; p.sz += (p.tz - p.sz) * k;
      p.wx += p.sx; p.wz += p.sz;
    }
  }
}
