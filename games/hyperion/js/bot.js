// Autopilot used by the attract demo, the trailer and the tests.
import { NO_INPUT } from './sim.js';
import { clamp, dist2 } from './util.js';

// Grid path search over a layout's walkable area.
export function findPath(L, from, to, cell = 0.75) {
  const b = L.path && !L.roomSize ? { x0: Math.min(from.x, to.x) - 30, x1: Math.max(from.x, to.x) + 30, z0: -L.path.len - 4, z1: 6 } : L.bounds;
  const W = Math.ceil((b.x1 - b.x0) / cell) + 1, H = Math.ceil((b.z1 - b.z0) / cell) + 1;
  const idx = (x, z) => clamp(Math.round((z - b.z0) / cell), 0, H - 1) * W + clamp(Math.round((x - b.x0) / cell), 0, W - 1);
  const pos = i => ({ x: b.x0 + (i % W) * cell, z: b.z0 + Math.floor(i / W) * cell });
  const free = new Int8Array(W * H);
  const ok = i => {
    if (!free[i]) { const q = pos(i), c = L.confine({ ...q }, 0.4); free[i] = Math.hypot(c.x - q.x, c.z - q.z) < 0.05 ? 1 : 2; }
    return free[i] === 1;
  };
  const s = idx(from.x, from.z), g = idx(to.x, to.z);
  const prev = new Int32Array(W * H).fill(-1); prev[s] = s;
  const queue = [s]; let best = s, bd = 1e9;
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h], q = pos(i), d = dist2(q, to);
    if (d < bd) { bd = d; best = i; }
    if (i === g || d < 1.2) { best = i; break; }
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (prev[j] >= 0 || !ok(j)) continue;
      if (dx && dy && (!ok(y * W + nx) || !ok(ny * W + x))) continue;
      prev[j] = i; queue.push(j);
    }
  }
  const out = [];
  for (let i = best; i !== s; i = prev[i]) out.push(pos(i));
  out.reverse(); out.push({ x: to.x, z: to.z });
  return out;
}

export class Bot {
  constructor(g, o = {}) { this.g = g; this.o = o; this.t = 0; this.cool = 0; this.path = null; this.goal = null; this.talkT = 0; this.yaw = g.p.yaw; }
  // Drives dialogue too. Returns an input frame.
  think(dt) {
    const g = this.g, p = g.p, inp = { ...NO_INPUT, yaw: Math.PI };
    this.t += dt; this.cool -= dt;
    if (g.talk) {
      this.talkT += dt;
      if (this.o.listen && g.voice && !(g.line.q && !g.talk.reply && !g.voice.on)) return inp; // let the line be heard
      if (this.talkT > (this.o.talkS ?? 0)) {
        this.talkT = 0; const b = g.line;
        if (b.q && !g.talk.reply) g.choose(0); else g.advance();
      }
      return inp;
    }
    if (g.done || g.failed) return inp;
    // world-space steering with yaw = PI: forward is -z, right is +x
    const go = (x, z, m = 1) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1; inp.mx = dx / d * m; inp.mz = -dz / d * m; };
    const press = (k, every = 0.2) => { if (this.cool <= 0) { inp[k] = true; this.cool = every; return true; } return false; };

    if (g.mode === 'explore' || g.mode === 'investigate') {
      const st = g.stops.find(s => g.open(s)); if (!st) return inp;
      if (g.near) { press('useP', 0.1); return inp; }
      if (this.goal !== st || this.t - this.pathT > 6) { this.goal = st; this.path = findPath(g.L, p, st); this.pathT = this.t; }
      while (this.path.length > 1 && dist2(this.path[0], p) < 0.8) this.path.shift();
      const w = this.path[Math.min(2, this.path.length - 1)];
      go(w.x, w.z); inp.sprint = true;
      return inp;
    }
    if (g.fighting) {
      const foes = g.alive; if (!foes.length) return inp;
      const f = foes.reduce((a, b) => (dist2(a, p) < dist2(b, p) ? a : b)), d = dist2(f, p);
      const threat = foes.find(e => e.st === 'wind' && e.kind !== 'gun' && e.stT > e.wind - 0.15 && (dist2(e, p) < 4.5 || e.move2 === 'charge'));
      const bolt = g.bolts.find(b => dist2(b, p) < 4);
      if ((threat || bolt) && p.rollCd <= 0 && p.act !== 'roll') {
        const src = threat || bolt, a = Math.atan2(src.x - p.x, src.z - p.z) + 1.6;
        go(p.x + Math.sin(a), p.z + Math.cos(a)); inp.dodgeP = true; return inp;
      }
      if (g.o.timeshift && p.shiftCd <= 0 && d < 10) inp.specialP = true;
      if (g.arms === 'rifle') {
        const yaw = Math.atan2(f.x - p.x, f.z - p.z);
        if (p.heat > 0.9) this.vent = true; else if (p.heat < 0.4) this.vent = false;
        inp.yaw = yaw; inp.act = p.over <= 0 && !this.vent; inp.assist = true;
        if (p.cd <= 0 && foes.length > 1) inp.altP = true;
        const side = Math.sin(this.t * 0.7) > 0 ? 1 : -1;
        // in camera space
        inp.mx = side * 0.7; inp.mz = d > 18 ? 1 : d < 7 ? -1 : 0;
        if (g.core && dist2(p, g.core) > 14) { const a = Math.atan2(g.core.x - p.x, g.core.z - p.z) - yaw; inp.mz = Math.cos(a); inp.mx = -Math.sin(a); }
        return inp;
      }
      if (d > 1.8) go(f.x, f.z);
      if (d < 3.6) { if (p.cd <= 0 && this.cool <= 0 && (f.boss || f.brute)) press('altP', 0.3); else press('actP', 0.22); }
      return inp;
    }
    if (g.mode === 'trek' || g.mode === 'stealth') {
      const P = g.L.path, az = p.z - 6; let tx = P.x(az), tz = az;
      const pk = g.pickups.find(k => !k.got && k.z < p.z && k.z > p.z - 12);
      if (pk) { tx = pk.x; tz = pk.z; }
      if (g.hz === 'heat') {
        if (g.inShade && (g.heat > 60 || (this.resting && g.heat > 8))) { this.resting = true; return inp; }
        this.resting = false;
        const s = g.shades.find(s => s.z < p.z - 1 && dist2(s, p) > s.r);
        if (s) { tx = s.x; tz = s.z; }
      }
      if (g.hz === 'wind') { tx = P.x(az) - 1.5; if (g.gust.st !== 'calm') { inp.act = true; return inp; } }
      if (g.hz === 'tail') {
        const q = g.quarry, d = dist2(p, q);
        if (g.glance.st !== 'walk') { inp.act = true; return inp; }
        if (d < 13 && q.z > -g.len + 0.1) return inp;
        tx = P.x(az); tz = az;
        if (g.L.blocked(lerp2(p.x, tx), lerp2(p.z, tz), 0.6) || g.L.blocked(p.x, p.z - 1.5, 0.5)) tx = P.x(az) + (p.x > P.x(p.z) ? -3 : 3);
      }
      for (const h of g.hazards) {
        if (h.kind === 'strike' && !h.hit && dist2(h, p) < h.r + 1.5) {
          const c = P.x(h.z), side = h.x > c ? -1 : 1;
          tx = c + side * P.w; tz = p.z - 4;
          if (h.t > h.warn - 0.2 && dist2(h, p) < h.r) inp.dodgeP = true;
        } else if ((h.kind === 'tide' || h.kind === 'press') && h.z < p.z + 2 && h.z > p.z - 9 && !h.cool) {
          const c = P.x(h.z), left = h.x - (c - P.w), right = c + P.w - h.x;
          if (h.z > p.z - 0.5) continue;
          tx = left > right ? c - P.w + Math.max(0.6, (left - h.r) / 2) : c + P.w - Math.max(0.6, (right - h.r) / 2); tz = Math.min(h.z - 3, p.z - 3);
          if (Math.max(left, right) < h.r + 1 && dist2(h, p) < h.r + 2.5) { tx = p.x; tz = p.z - 5; inp.dodgeP = true; }
          if (h.kind === 'press' && dist2(h, p) < 3) inp.dodgeP = true;
        }
      }
      go(tx, tz); inp.sprint = g.hz === 'none' || g.hz === 'tail' && dist2(p, g.quarry) > 22;
      return inp;
    }
    if (g.mode === 'flight') {
      const ring = g.rings.find(r => r.d > g.dist);
      let tx = ring ? ring.ox : 0, ty = ring ? ring.oy : 0;
      for (const l of g.locks) if (l.t > l.warn * 0.4 && Math.hypot(l.ox - g.fx, l.oy - g.fy) < l.r + 1) {
        tx = l.ox + (l.ox > 0 ? -1 : 1) * (l.r + 4);
        if (l.t > l.warn - 0.2) inp.dodgeP = true;
      }
      for (const o of g.rocks) {
        const ahead = o.d - g.dist; if (o.hit || ahead < -o.r || ahead > g.speed * 1.2) continue;
        const need = o.r + g.veh.r + 2, dx = tx - o.ox, dy = g.F.surface ? 0 : ty - o.oy, d = Math.hypot(dx, dy);
        if (d < need) { const s = (dx || (o.ox > 0 ? -1 : 1)) > 0 ? 1 : -1; tx = o.ox + s * need; if (Math.abs(tx) > g.F.w) tx = o.ox - s * need; }
      }
      inp.mx = clamp((tx - g.fx - g.fvx * 0.2) / (g.steer * 0.25), -1, 1);
      inp.mz = g.F.surface ? 0 : clamp((ty - g.fy - g.fvy * 0.2) / (g.steer * 0.2), -1, 1);
      inp.sprint = !!this.o.boost && g.boost > 0.4;
      return inp;
    }
    if (g.mode === 'rhythm') {
      inp.lanes = g.notes.filter(n => !n.st && n.t - g.clockR <= dt * 0.5).map(n => n.lane);
      return inp;
    }
    return inp;
  }
}
const lerp2 = (a, b) => (a + b) / 2;
