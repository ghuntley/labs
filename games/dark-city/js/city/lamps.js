// Every light the city owns. The nearest few become real lights; the rest live on in the light map
// and as glints on wet ground.
import { TUNE } from './tuning.js';
import { isBare } from './host.js';

const rgb = c => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map(v => v * v);

export class Lamps {
  constructor(R, root, map) {
    this.R = R; this.root = root; this.map = map; this.fixed = []; this.owned = new Map(); this.pool = []; this.clock = 1e9; this.near = []; this.on = 1;
    const lv = R.q?.level ?? 2; this.max = TUNE.maxLamps[lv] ?? 8;
    if (isBare(R)) this.max = Math.min(this.max, R.q?.lights ?? 2); // the placeholder pays for every light everywhere
  }
  // k is relative: 1 is a street lamp.
  make(x, y, z, c, k = 1, o = {}) { return { x, y, z, c, rgb: rgb(c), k, g: k * (o.glint ?? 1) * TUNE.glintK, size: o.size || 0, range: o.range || TUNE.lampRangeM * (0.6 + 0.4 * Math.min(k, 1.5)), pool: o.pool ?? 9 * Math.sqrt(k), flicker: o.flicker, baked: !!o.baked }; }
  add(...a) { const l = this.make(...a); this.fixed.push(l); this.stale = true; return l; }
  own(key, list) { if (list) this.owned.set(key, list); else this.owned.delete(key); this.stale = true; }
  all() { const out = this.fixed.slice(); for (const l of this.owned.values()) out.push(...l); return out; }
  bake(buildings) {
    const m = this.map; m.clear();
    for (const b of buildings) m.block(b);
    this.list = this.all();
    for (const l of this.list) m.splat(l.x, l.z, l.pool, l.c, l.k * TUNE.poolK);
    m.commit(); this.stale = false; this.clock = 1e9;
  }
  update(dt, cam, fwd, night) {
    this.clock += dt;
    const moved = !this.last || Math.hypot(cam.x - this.last[0], cam.z - this.last[1]) > 20;
    if (this.clock > 0.3 || moved) {
      this.clock = 0; this.last = [cam.x, cam.z];
      const list = this.list || [];
      const sc = [];
      for (const l of list) {
        const dx = l.x - cam.x, dz = l.z - cam.z, d = Math.hypot(dx, dz); if (d > 220) continue;
        const ahead = (dx * fwd.x + dz * fwd.z) / (d || 1);
        sc.push([d * (ahead < -0.2 && d > 12 ? 2.5 : 1) / (0.6 + 0.4 * Math.min(l.k, 1.5)) - (l.h ? 4 : 0), l, ahead, d]);
      }
      sc.sort((a, b) => a[0] - b[0]);
      this.near = sc.filter(s => s[2] > 0.1 || s[3] < 8).slice(0, 24).map(s => s[1]);
      const want = new Set(night > 0.05 ? sc.filter(s => !s[1].baked).slice(0, this.max).filter(s => s[3] < 90).map(s => s[1]) : []);
      for (const l of this.pool) if (!want.has(l)) { l.h.remove(); l.h = null; }
      for (const l of want) if (!l.h) {
        try { l.h = this.R.light({ type: 'point', pos: [l.x, l.y, l.z], color: l.c, intensity: TUNE.lampK * l.k * night, range: l.range, parent: this.root, flicker: l.flicker, priority: 0 }); } catch { l.h = null; }
      }
      this.pool = [...want].filter(l => l.h);
      this.changed = true;
    }
    if (Math.abs(night - this.on) > 0.01) { this.on = night; for (const l of this.pool) l.h.set({ intensity: TUNE.lampK * l.k * night }); }
  }
  dispose() { for (const l of this.pool) { l.h?.remove(); l.h = null; } this.pool = []; }
}
