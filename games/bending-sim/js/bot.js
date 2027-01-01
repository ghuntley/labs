// An allied (or demonstration) bender. Reads the field and draws strokes
// through the same press/move/release calls a person uses.
import { W, H, M, idx } from './sim.js';
import { B } from './tuning.js';
import { SURGE, FROST, RAISE, CLEAVE, BLAZE, SMELT, GALE, VORTEX } from './bend.js';
import { Rng, len, clamp, dsin, dcos } from './util.js';

// Known weak points in the land: [forge index, tech, path, seconds]
export const BREACH = {
  reedwater: [[0, CLEAVE, [[87, 22], [92, 30], [98, 44]], 3]],
  cinderfall: [[0, CLEAVE, [[66, 25], [68, 36], [70, 57]], 3.2]],
  confluence: [[0, CLEAVE, [[32, 13], [24, 18], [19, 21]], 2.6], [1, CLEAVE, [[101, 12], [106, 19], [111, 25]], 2.6]],
};
BREACH.skirmish = BREACH.confluence;

export class Bot {
  constructor(battle, id, { skill = 0.7, seed = 5, attack = true, defend = true, rest = 1 } = {}) {
    this.b = battle; this.id = id; this.skill = skill; this.rng = new Rng(seed + id * 31);
    this.attack = attack; this.defend = defend; this.rest = rest;
    this.wait = 1 + this.rng.next(); this.plan = null; this.done = new Set(); this.n = 0;
  }
  get p() { return this.b.players.get(this.id); }
  ok(t) { return !this.b.allowed || this.b.allowed.includes(t); }

  update(dt) {
    const b = this.b, p = this.p;
    if (!p || b.over) return;
    if (this.plan) {
      const pl = this.plan; pl.t += dt;
      const f = Math.min(1, pl.t / pl.dur), pts = pl.pts;
      if (pts.length > 1) {
        const g = f * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(g)), u = g - k;
        b.move(this.id, pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u);
      }
      if (f >= 1 || (!p.s && !p.buf)) {
        b.release(this.id);
        this.plan = null;
        if (pl.next) { this.queue = pl.next; this.wait = 0.15; }
        else this.wait = (1.6 - this.skill) * 2.2 * this.rest + this.rng.next() * 0.8;
      }
      return;
    }
    // drift the cursor while thinking
    this.wait -= dt;
    if (this.idle) { p.x += (this.idle[0] - p.x) * Math.min(1, dt * 2); p.y += (this.idle[1] - p.y) * Math.min(1, dt * 2); }
    if (this.wait > 0) return;
    if (b.harmony >= B.harmonyMax && (b.units.length > 6 || this.attack)) b.tryAscend(this.id);
    let pl = this.queue; this.queue = null;
    if (!pl) {
      if (p.chi < 45 && b.ascend <= 0) { this.wait = 0.5; return; }
      pl = this.think();
    }
    if (!pl) { this.wait = 0.7; this.idle = [b.temple.x + this.rng.range(-15, 15), b.temple.y + this.rng.range(-12, 12)]; return; }
    if (!this.ok(pl.tech)) { this.wait = 0.3; return; }
    pl.pts = pl.pts.map(([x, y]) => [clamp(x, 3, W - 4), clamp(y, 3, H - 4)]);
    pl.t = 0;
    if (b.press(this.id, pl.tech, pl.pts[0][0], pl.pts[0][1])) { this.plan = pl; this.idle = null; this.n++; }
    else { b.release(this.id, true); this.wait = 0.5; }
  }

  // densest knot of invaders, weighted toward the temple
  threat() {
    const b = this.b, T = b.temple; let best = null, bs = 0;
    for (const u of b.units) {
      if (u.rout || u.age < 1) continue;
      const dT = len(u.x - T.x, u.y - T.y);
      let sc = 0;
      for (const o of b.units) if (Math.abs(o.x - u.x) < 6 && Math.abs(o.y - u.y) < 6) sc += o.d.mass > 5 ? 5 : 1;
      sc *= 1 + 60 / (dT + 10);
      // leave room for allies: avoid knots someone else is working
      for (const q of b.players.values()) if (q.id !== this.id && q.s && len(q.s.x - u.x, q.s.y - u.y) < 8) sc *= 0.4;
      if (sc > bs) { bs = sc; best = u; }
    }
    return best && { u: best, score: bs, d: len(best.x - T.x, best.y - T.y) };
  }
  survey(x, y, r) {
    const s = this.b.sim, o = { water: 0, ice: 0, veg: 0, fire: 0, lava: 0, sand: 0, n: 0, wx: 0, wy: 0 };
    s.disc(x, y, r, j => {
      o.n++;
      if (s.w[j] > 0.6) { o.water++; o.wx += j % W; o.wy += (j / W) | 0; }
      if (s.ice[j] > 0.8) o.ice++;
      if (s.veg[j] > 0.3) o.veg++;
      if (s.fire[j] > 0) o.fire++;
      if (s.lava[j] > 0) o.lava++;
      if (s.mat[j] === M.SAND) o.sand++;
    });
    for (const k of ['water', 'ice', 'veg', 'fire', 'lava', 'sand']) o[k + 'K'] = o[k] / (o.n || 1);
    if (o.water) { o.wx /= o.water; o.wy /= o.water; }
    return o;
  }
  findWater(x, y, r) {
    const s = this.b.sim; let best = null, bd = 1e9;
    for (let n = 0; n < 80; n++) {
      const a = this.rng.next() * r, c = this.rng.range(-1, 1), d = this.rng.range(-1, 1), l = len(c, d) || 1;
      const px = x + c / l * a, py = y + d / l * a;
      if (px < 3 || py < 3 || px > W - 4 || py > H - 4) continue;
      const j = idx(px, py);
      if (s.w[j] > 0.9 && a < bd) { bd = a; best = [px, py]; }
    }
    return best;
  }

  think() {
    const th = this.defend ? this.threat() : null;
    const urgent = th && (th.d < (this.b.forges.length > 2 ? 26 : 38) || th.score > 16);
    if (th && (urgent || !this.attack || this.rng.next() < 0.35 || !this.b.forges.some(f => !f.dead && f.ward <= 0))) {
      const pl = this.fight(th.u); if (pl) return pl;
    }
    return this.attack ? this.siege() : null;
  }

  across(u, L, lead = 0.6) {
    const x = u.x + u.fx * u.d.speed * lead, y = u.y + u.fy * u.d.speed * lead;
    return { x, y, pts: [[x - u.fy * L, y + u.fx * L], [x + u.fy * L, y - u.fx * L]], along: [[x - u.fx * L, y - u.fy * L], [x + u.fx * L, y + u.fy * L]] };
  }

  fight(u) {
    const r = this.rng, A = this.across(u, 5), S = this.survey(A.x, A.y, 6), opts = [];
    const add = (w, tech, pts, dur, next) => { if (this.ok(tech) && (!next || this.ok(next.tech))) opts.push({ w, tech, pts, dur, next }); };
    const back = [[A.x + u.fx * 5, A.y + u.fy * 5], [A.x - u.fx * 8, A.y - u.fy * 8]];
    if (u.d.flies) {
      add(3, GALE, back, 1.0); add(3, VORTEX, [[A.x, A.y], [A.x - u.fx * 6, A.y - u.fy * 6]], 1.2);
      add(2, FROST, [A.along[0], A.along[1]], 1.0);
    } else {
      if (u.frozen > 0) { add(5, RAISE, [[u.x, u.y]], 0.3); add(4, BLAZE, A.pts, 0.6); }
      if (S.iceK > 0.4) add(6, BLAZE, this.across(u, 7, 1.0).pts, 1.4);
      const src = this.findWater(A.x, A.y, 16);
      if (src) add(3, SURGE, [src, [A.x, A.y], [A.x + (A.x - src[0]) * 0.5, A.y + (A.y - src[1]) * 0.5]], 1.5);
      if (S.vegK > 0.3 && !u.d.fireRes) add(3, BLAZE, this.across(u, 6, 1.2).pts, 0.8);
      if (S.fireK > 0.08) { add(3, VORTEX, [[A.x, A.y], [u.x, u.y]], 1); }
      if (!u.d.fireRes) add(1.2, BLAZE, [A.along[1], A.along[0], A.along[1]], 1.6);
      add(u.d.armor ? 3 : 1.5, FROST, [A.along[0], A.along[1]], 1.1, r.next() < 0.5 ? { tech: CLEAVE, pts: [[A.x, A.y]], dur: 0.3 } : { tech: BLAZE, pts: A.pts, dur: 0.7 });
      add(1.5, RAISE, [[A.x, A.y]], 0.3);
      add(u.d.mass > 5 ? 4 : 0.8, SMELT, this.across(u, 4, 1.5).pts, 1.6);
      add(1.2, VORTEX, [[A.x, A.y], [A.x - u.fx * 10, A.y - u.fy * 10]], 1.5);
      add(0.8, GALE, back, 1.0);
      if (S.sandK > 0.5) add(2.5, VORTEX, [[A.x, A.y], [u.x, u.y]], 1.2);
      if (!src) add(0.7, SURGE, back, 1.2);
    }
    return this.choose(opts);
  }
  choose(opts) {
    // favour variety
    let tot = 0;
    for (const o of opts) { if (o.tech === this.last) o.w *= 0.4; tot += o.w; }
    let k = this.rng.next() * tot;
    for (const o of opts) { k -= o.w; if (k <= 0) { this.last = o.tech; return o; } }
    return null;
  }

  siege() {
    const b = this.b, r = this.rng;
    const alive = b.forges.filter(f => !f.dead && f.ward <= 0); if (!alive.length) return null;
    for (const [fi, tech, pts, dur] of BREACH[b.def.id] || []) {
      const key = 'br' + fi;
      if (!b.forges[fi].dead && b.forges[fi].ward <= 0 && !this.done.has(key) && !(b.breached?.[fi]) && this.ok(tech) && (this.p.chi > 60 || b.ascend > 0)) {
        this.done.add(key); (b.breached ||= {})[fi] = true;
        return { tech, pts, dur };
      }
    }
    alive.sort((a, c) => (a.hurtBy ? 1 : 0) - (c.hurtBy ? 1 : 0) || ((a.i + this.id) % 4) - ((c.i + this.id) % 4));
    const f = alive[0], S = this.survey(f.x, f.y, 11), opts = [];
    const add = (w, tech, pts, dur, next) => { if (this.ok(tech) && (!next || this.ok(next.tech))) opts.push({ w, tech, pts, dur, next }); };
    const ring = (rad, a0 = r.next() * 6.28, span = 4.5) => Array.from({ length: 7 }, (_, i) => { const a = a0 + span * i / 6; return [f.x + dcos(a) * rad, f.y + dsin(a) * rad]; });
    const cross = (L = 6) => { const a = r.next() * 6.28, c = dcos(a) * L, d = dsin(a) * L; return [[f.x - c, f.y - d], [f.x + c, f.y + d], [f.x - c * 0.6, f.y - d * 0.6]]; };
    const weak = k => (f.hint === k ? 4 : 1) * (({ flood: 'flood', fire: 'fire', lava: 'lava', shatter: 'shock', mud: 'mud' })[k] === f.resist ? 0.1 : 1);
    if (f.chillMark > 0) return this.ok(BLAZE) ? { tech: BLAZE, pts: cross(), dur: 1.6 } : null;
    if (S.vegK > 0.15) {
      const s = b.sim, wl = len(s.windU, s.windV) || 1, ux = s.windU / wl, uy = s.windV / wl;
      const cx = f.x - ux * 9, cy = f.y - uy * 9;
      add(3 * weak('fire'), BLAZE, [[cx - uy * 7, cy + ux * 7], [cx + uy * 7, cy - ux * 7]], 1.0, { tech: GALE, pts: [[cx - ux * 8, cy - uy * 8], [f.x, f.y]], dur: 1.5 });
    }
    if (S.fireK > 0.05) add(2, VORTEX, [[f.x + 8, f.y], [f.x, f.y]], 1.5);
    const src = this.findWater(f.x, f.y, 26);
    if (src) add(2 * weak('flood'), SURGE, [src, [f.x, f.y], [f.x + 3, f.y + 3]], 2.2);
    if (S.lavaK < 0.05) add(1.6 * weak('lava'), SMELT, ring(6, undefined, 3.5), 2.4);
    add(1.5 * weak('shatter'), FROST, cross(), 1.3, { tech: BLAZE, pts: cross(), dur: 1.8 });
    if (S.waterK < 0.3) add(0.6 * weak('mud') * (f.hint === 'mud' ? 2 : 1), SURGE, ring(6.5), 2.4);
    return this.choose(opts);
  }
}
