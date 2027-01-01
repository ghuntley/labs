// Chooses the lesson to show. Authored strokes wait for the moment they make
// sense and bend toward the fire, lava or column that is actually there.
import { W, H, N, idx } from './sim.js';
import { F } from './tuning.js';
import { BREACH } from './bot.js';
import { clamp } from './util.js';

const inside = ([x, y]) => [clamp(x, 3, W - 4), clamp(y, 3, H - 4)];
const WEAK_KIND = { flood: 'flood', fire: 'fire', lava: 'lava', shatter: 'shock', mud: 'mud' };

// The cell of `field` nearest a point, sampled coarsely.
function nearest(field, x, y, min, skip) {
  let best = null, bd = 1e9;
  for (let i = 0; i < N; i += 3) {
    if (field[i] <= min || (skip && skip[i])) continue;
    const cx = i % W, cy = (i / W) | 0, d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bd) { bd = d; best = [cx + 0.5, cy + 0.5]; }
  }
  return best;
}

// Returns a stroke to suggest, null to wait, or 'skip' when it can never apply.
export function resolve(b, g) {
  const s = b.sim, [a, z] = [g.path[0], g.path[g.path.length - 1]], w = g.when;
  if (w === undefined) return g;
  if (typeof w === 'number') { const f = b.forges[w]; return !f || f.dead ? 'skip' : f.ward > 0 ? null : g; }
  if (w === 'primed') {
    const f = b.forges.find(f => !f.dead && f.chillMark > 0);
    return f ? g : b.forges.every(f => f.dead) ? 'skip' : null;
  }
  if (w === 'foes') return b.units.some(u => Math.hypot(u.x - z[0], u.y - z[1]) < 22) ? g : null;
  if (w === 'ice') {
    const u = b.units.find(u => !u.d.flies && u.y > 22 && u.y < 66 && s.ice[idx(u.x - 6, u.y)] > 1 && s.ice[idx(u.x, u.y)] > 0.8);
    return u ? { ...g, path: [inside([u.x - 5, u.y - 7]), inside([u.x - 6, u.y + 7])] } : null;
  }
  if (w === 'fire') {
    if (s.stats.burning < 12) return null;
    const c = nearest(s.fire, a[0], a[1], 0.3); if (!c) return null;
    if (g.tech === 6) {
      const f = b.forges.filter(f => !f.dead).sort((p, q) => Math.hypot(p.x - c[0], p.y - c[1]) - Math.hypot(q.x - c[0], q.y - c[1]))[0];
      if (!f) return 'skip';
      const l = Math.hypot(f.x - c[0], f.y - c[1]) || 1, dx = (f.x - c[0]) / l, dy = (f.y - c[1]) / l;
      return { ...g, path: [inside([c[0] - dx * 8, c[1] - dy * 8]), inside([c[0] + dx * 14, c[1] + dy * 14])] };
    }
    return { ...g, path: [inside(c), inside([c[0] + 9, c[1] + 2])] };
  }
  if (w === 'lava') {
    const c = nearest(s.lava, z[0], z[1], 0.1, s.vent);
    return c && Math.hypot(c[0] - a[0], c[1] - a[1]) < 36 ? { ...g, path: [a, inside(c)] } : null;
  }
  return g;
}

export function nudgeFor(f, b) {
  let kind = WEAK_KIND[f.hint] === f.resist ? (f.resist === 'shock' ? 'lava' : 'shatter') : f.hint;
  const ring = [0, 1, 2, 3, 4, 5, 6].map(i => [f.x + Math.cos(i) * 6.5, f.y + Math.sin(i) * 6.5]), cross = [[f.x - 6, f.y - 3], [f.x + 6, f.y + 3]];
  let wave = cross;
  if (b) {
    // Advise from what is actually left around the foundry.
    const s = b.sim;
    const br = (BREACH[b.def.id] || []).find(q => q[0] === f.i);
    if (br && kind === f.hint) {
      const [x, y] = br[2][0], [mx, my] = br[2][1], a = idx(x, y), c = idx(mx, my);
      if (s.w[a] + s.lava[a] > 0.8 && s.h[c] > s.base[c] - 1) return { f: f.i, r: f.resist, tech: br[1], path: br[2], text: `Cleave a channel and let the ${kind === 'lava' ? 'lava' : 'water'} above run down onto ${f.name}.` };
    }
    if (kind === 'fire') { let v = 0; s.disc(f.x, f.y, 12, j => { if (s.veg[j] > 0.3) v++; }); if (v < 40) kind = f.resist === 'shock' ? 'lava' : 'shatter'; }
    if (kind === 'flood') {
      const c = nearest(s.w, f.x, f.y, 1.2);
      if (c && Math.hypot(c[0] - f.x, c[1] - f.y) < 28) wave = [c, [f.x, f.y]];
      else kind = 'shatter';
    }
  }
  const o = {
    flood: [0, wave, `Drive water from the nearest lake onto ${f.name}, or cut it a path.`],
    fire: [4, ring, `Burn everything around ${f.name}.`],
    lava: [5, ring.slice(0, 5), `Smelt a ring of lava around ${f.name}.`],
    shatter: [1, cross, `Freeze ${f.name} until it turns brittle, then strike it with Blaze.`],
    mud: [0, ring, `Soak the ground around ${f.name} into deep mud.`],
  }[kind];
  return { f: f.i, r: f.resist, tech: o[0], path: o[1].map(inside), text: o[2] };
}

export class Guide {
  constructor(b) { this.b = b; this.left = [...(b.def.guide || [])]; this.cur = null; this.src = null; this.t = 0; this.gap = 0; this.done = 0; this.idle = 0; this.poll = 0; this.waited = 0; }
  cast(tech) { if (this.cur && this.src && this.cur.tech === tech && !this.done) this.done = 1.2; }
  skip() { this.left = []; this.cur = this.src = null; this.idle = 0; }
  finish() { this.left = this.left.filter(g => g !== this.src); this.cur = this.src = null; this.done = 0; this.t = 0; this.gap = this.left[0]?.now ? 0 : 3; }
  update(dt) {
    const b = this.b;
    if (b.t < 2.5) return null;
    if (this.gap > 0) { this.gap -= dt; return null; }
    if (this.src) {
      this.t += dt;
      if (this.done) { if ((this.done -= dt) <= 0) { this.finish(); return null; } return this.cur; }
      if (this.t > 30) { this.finish(); return null; }
      if ((this.poll -= dt) <= 0) {
        this.poll = 0.5;
        const r = resolve(b, this.src);
        if (r === 'skip') { this.finish(); return null; }
        if (!r) { this.cur = this.src = null; this.gap = 1; return null; }
        // Keep the suggestion steady unless its subject has moved well away.
        if (r !== this.cur && Math.hypot(r.path[0][0] - this.cur.path[0][0], r.path[0][1] - this.cur.path[0][1]) > 7) this.cur = r;
      }
      return this.cur;
    }
    if (this.left.length) {
      this.waited += dt;
      if ((this.poll -= dt) > 0) return null;
      this.poll = 0.4;
      // Lessons keep their order, but one still waiting yields to a later one after a while.
      const urgent = this.left.find(g => g.now && resolve(b, g) === g);
      if (urgent) { this.src = this.cur = urgent; this.t = 0; this.waited = 0; return urgent; }
      for (let i = 0; i < this.left.length; i++) {
        const g = this.left[i], r = resolve(b, g);
        if (r === 'skip') { this.left.splice(i--, 1); continue; }
        if (r) { this.src = g; this.cur = r; this.t = 0; this.waited = 0; return r; }
        if (g.now && this.waited > 12) { this.left.splice(i--, 1); continue; }
        if (this.waited < 8 || g.now) break;
      }
      if (this.waited < 45) return null;
      this.left = [];
    }
    // A late nudge when nothing has hurt a foundry for a while.
    this.idle += dt;
    if (b.forges.some(f => f.hurtBy)) this.idle = 0;
    const f = b.forges.find(f => !f.dead && f.ward <= 0);
    if (f && this.idle > F.hintAfterS) { if (!this.cur || this.cur.f !== f.i || this.cur.r !== f.resist) this.cur = nudgeFor(f, b); }
    else this.cur = null;
    return this.cur;
  }
}
