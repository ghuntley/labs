// Turns game state into craft, gates, trails and sparks each frame.
import { T } from './tuning.js';
import { rng } from './noise.js';
import { clamp, smooth, lerp, add, dot, sub, madd, scale, norm, cross, dist, mix3, surface, geodetic, rotate, east, north } from './geo.js';
import { offset, lineAt } from './course.js';
import { PALETTE, colorFor } from './expedition.js';

const along = (g, run) => dot(sub(run.pos, g.c), g.S.t);
const GOLD = [1.0, 0.62, 0.2], COOL = [0.4, 0.78, 1.0], WHITE = [1, 1, 1];

export class Scene {
  constructor(fx) { this.fx = fx; this.pilots = []; this.reset(); }
  reset() { this.rnd = rng(99); this.sparks = []; this.waves = []; this.trails = new Map(); this.roll = 0; this.ghosts = this.ghosts || []; }
  burst(g, perfect) {
    this.waves.push({ g, t: 0, perfect });
    const n = perfect ? 36 : 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + this.rnd() * 0.2, dir = add(scale(g.S.r, Math.cos(a)), scale(g.S.u, Math.sin(a)));
      this.sparks.push({ p: madd(g.c, dir, g.rad), v: madd(scale(dir, g.rad * (0.6 + this.rnd() * 1.4)), g.S.t, g.rad * (2.5 + this.rnd() * 3)), t: 0, life: 0.5 + this.rnd() * 0.5, r: g.rad * 0.05, c: perfect ? GOLD : COOL });
    }
  }
  update(dt) {
    for (const s of this.sparks) { s.t += dt; s.p = madd(s.p, s.v, dt); s.v = scale(s.v, Math.exp(-dt * 2.5)); }
    this.sparks = this.sparks.filter((s) => s.t < s.life);
    for (const w of this.waves) w.t += dt;
    this.waves = this.waves.filter((w) => w.t < 0.8);
  }
  trail(id, pos, scaleM, t) {
    let tr = this.trails.get(id);
    if (!tr) this.trails.set(id, (tr = []));
    const last = tr[tr.length - 1];
    if (last && dist(last.p, pos) > scaleM * 3) tr.length = 0;
    if (!last || !tr.length || t - last.t > 0.05) tr.push({ p: pos, t, s: scaleM });
    while (tr.length && (t - tr[0].t > 0.9 || tr.length > 40)) tr.shift();
    return tr;
  }

  draw({ cam, S, exp, live, heightAt, sitePos, dt }) {
    const fx = this.fx; fx.begin(cam);
    this.pilots = [];
    const run = exp.run, t = S.t;

    if (run && (S.mode === 'dive' || S.mode === 'scan' || S.mode === 'result')) {
      const C = run.course;
      if (S.mode === 'dive') {
        this.drawCourse(run, cam, t);
        // own craft
        const size = run.S.s * T.craftRatio * clamp(Math.tan(cam.fov / 2) / 0.5, 1, 1.5);
        const target = clamp(run.va / T.steerPerSec, -1, 1) * 0.7;
        this.roll += (target - this.roll) * (1 - Math.exp(-8 * dt));
        const fwd = norm(madd(madd(run.S.t, run.S.r, run.va * 1.6), run.S.u, run.vb * 1.2 - 0.3));
        const vis = smooth(0.3, 1, S.blendK);
        if (vis > 0.01) this.pilot('me', run.pos, fwd, run.S.u, size * vis, PALETTE[0], this.roll, run.S.s, t, run.pace / C.pace, true);
        this.motes(run, cam);
      }
      for (const b of exp.bots) {
        const r = b.run;
        if (r.phase === 'count' && b.delay > 0 && S.mode !== 'dive') continue;
        let pos = r.pos, fwd = r.S.t, up = r.S.u, s = r.S.s, roll = clamp(r.va / T.steerPerSec, -1, 1) * 0.6;
        if (r.phase === 'scan' || r.phase === 'done') {
          // circle the site after landing
          b.orbit = (b.orbit || 0) + dt;
          const c = sitePos(C.site), n = C.n, e = east(n), no = north(n), rad = C.site.range * (0.35 + b.i * 0.08), a = b.ph + b.orbit * 0.12;
          const ring = (a) => madd(madd(madd(c, e, Math.cos(a) * rad), no, Math.sin(a) * rad), n, C.site.range * 0.12 + b.i * 150);
          const k = smooth(0, 6, b.orbit), o = ring(a);
          pos = mix3(r.pos, o, k); fwd = norm(mix3(r.S.t, norm(sub(ring(a + 0.05), o)), k)); up = n; s = lerp(s, C.site.range * 0.5, k); roll = -0.4 * k;
        }
        const d = dist(pos, cam.pos);
        // keep distant wingmates legible, and hide any that crowd the lens
        const size = clamp(s * T.craftRatio, d * 0.008, d * 0.035);
        if (d > s * 0.08) this.pilot('b' + b.i, pos, fwd, up, size, b.color, roll, s, t, 1, false);
        if (S.mode !== 'result') this.pilots.push({ pos, name: b.name, color: b.color, bot: true });
      }
    }
    for (const g of this.ghosts) { this.pilot(g.id, g.pos, g.fwd, g.up, g.size, g.color, g.roll || 0, g.s, t, 1.2, false); if (g.name) this.pilots.push({ pos: g.pos, name: g.name, color: g.color, bot: true }); }

    if (live?.online) for (const p of live.peers.values()) {
      if (!p.pos) continue;
      const q = geodetic(p.pos), d = dist(p.pos, cam.pos), col = colorFor(p.seat);
      const s = Math.max(200, (q.h - (q.h < 20000 ? heightAt(q.n) : 0)) * 1.3);
      if (d < Math.max(s, cam.focusDist) * 6) { if (d > s * 0.1) this.pilot('p' + p.seat, p.pos, p.fwd, q.n, clamp(s * T.craftRatio, d * 0.008, d * 0.04), col, 0, s, t, 1, false); }
      else fx.sprite(p.pos, d * 0.012, col, 0.9);
      this.pilots.push({ pos: p.pos, name: p.name, color: col, peer: p, wave: p.wave && t - p.wave < 4 });
    }

    // beacon over the expedition site
    if (S.screen !== 'title' && (S.mode === 'free' || S.mode === 'approach') && !S.noBeacon) {
      const site = S.mode === 'free' ? exp.upcoming : exp.site, c = sitePos(site), n = site.n, d = dist(c, cam.pos);
      const h = clamp(d * 0.12, 500, 1.5e6) ;
      const a = 0.55 * smooth(site.range * 1.5, site.range * 5, d);
      if (a > 0.01) fx.ribbon([c, madd(c, n, h * 0.5), madd(c, n, h)], (k) => h * 0.03, GOLD, (k) => a * (1 - k), 3);
    }
    for (const p of S.pings) {
      const c = surface(p.n, heightAt(p.n)), d = dist(c, cam.pos), h = clamp(d * 0.15, 200, 2e6), age = t - p.t;
      const a = 1 - smooth(50, 60, age);
      fx.ribbon([c, madd(c, p.n, h)], h * 0.025, p.color, (k) => 0.8 * a * (1 - k), 3);
      const ph = (age % 2) / 2;
      fx.ring(madd(c, p.n, h * 0.01), east(p.n), north(p.n), h * (0.1 + ph * 0.5), h * 0.015, p.color, a * (1 - ph) * 0.8, 40);
    }
    for (const w of this.waves) {
      // the ring rides ahead with the craft as it opens, so it never fills the lens
      const k = w.t / 0.8, g = w.g, e = 1 - (1 - k) ** 3;
      const c = run && S.mode === 'dive' ? madd(madd(g.c, g.S.t, Math.max(0, along(g, run)) ), g.S.t, g.rad * 0.5 * e) : g.c;
      fx.ring(c, g.S.r, g.S.u, g.rad * (1 + e * 0.7), g.rad * 0.06 * (1 - k), w.perfect ? GOLD : COOL, (1 - k) * (1 - k) * 0.7);
    }
    for (const s of this.sparks) fx.sprite(s.p, s.r * (1 - s.t / s.life) * 1.5, s.c, 1 - s.t / s.life, 1.5);
  }

  pilot(id, pos, fwd, up, size, col, roll, s, t, pace, me) {
    const fx = this.fx;
    fx.craft(pos, fwd, up, size, col, roll);
    let r = norm(cross(fwd, up)), u = cross(r, fwd);
    r = rotate(r, fwd, roll); u = rotate(u, fwd, roll);
    const tail = madd(pos, fwd, -size * 0.9);
    fx.sprite(tail, size * (0.18 + 0.14 * Math.min(pace, 1.6)), col, me ? 0.5 : 0.7);
    const tr = this.trail(id, tail, s, t);
    if (tr.length > 2) {
      if (!me) {
        const pts = tr.map((e) => e.p); pts.push(tail);
        const at = (k) => tr[Math.min(tr.length - 1, Math.floor(k * tr.length))];
        // width follows the scale each sample was laid at; fade close to the lens
        fx.ribbon(pts, (k) => (at(k).s / s) * size * 0.16 * (0.3 + 0.7 * k), col, (k) => k * k * 0.35 * smooth(size * 14, size * 45, dist(at(k).p, fx.cam.pos)), 1);
      }
    }
    if (me) for (const sx of [-1, 1]) {
      const tip = madd(madd(madd(pos, r, sx * 1.28 * size), u, 0.18 * size), fwd, -0.5 * size);
      const off = sub(tip, tail);
      if (tr.length > 2) { const pts = tr.slice(-8).map((e) => add(e.p, off)); pts.push(tip); fx.ribbon(pts, size * 0.05, col, (k) => k * k * 0.5 * clamp(pace - 0.3, 0, 1.2), 1); }
    }
  }

  drawCourse(run, cam, t) {
    const fx = this.fx, C = run.course;
    for (let i = run.next; i < Math.min(C.gates.length, run.next + 4); i++) {
      const g = C.gates[i], k = i - run.next;
      const ahead = run.l - g.l;
      const a = (k === 0 ? 1 : 0.55 / k) * (1 - smooth(1.2, 1.9, ahead)) * smooth(-0.02, 0.06, ahead);
      if (a <= 0.01) continue;
      const col = k === 0 ? GOLD : COOL, { r, u } = g.S;
      const pulse = k === 0 ? 1 + 0.015 * Math.sin(t * 6) : 1;
      fx.ring(g.c, r, u, g.rad * pulse, g.rad * 0.05, col, a, 64, 0, Math.PI * 2, true);
      if (k === 0) {
        fx.disc(g.c, r, u, g.rad, col, 0.6 * a);
        for (let j = 0; j < 4; j++) { const a0 = t * 0.8 + (j * Math.PI) / 2; fx.ring(g.c, r, u, g.rad * 1.16, g.rad * 0.035, col, a * 0.8, 10, a0, a0 + 0.7, true); }
      }
    }
    // breadcrumbs along the suggested line
    const end = Math.max(C.l1, run.l - 1.0), stepL = 0.06;
    for (let l = Math.floor((run.l - 0.08) / stepL) * stepL; l > end; l -= stepL) {
      const [a, b] = lineAt(C, l), S = C.section(l), ahead = run.l - l;
      fx.sprite(offset(S, a, b), S.s * 0.006, WHITE, 0.5 * smooth(0.08, 0.25, ahead) * (1 - smooth(0.6, 1.0, ahead)), 1.5);
    }
  }
  // Faint streaks fixed in the scaled frame give a sense of speed in empty sky.
  motes(run, cam) {
    if (run.pace < 0.02 || this.noMotes || this.moteK === 0) return;
    const fx = this.fx, C = run.course, gap = 0.05, strength = this.moteK ?? 1;
    const i0 = Math.floor(run.l / gap);
    for (let i = i0 - 14; i <= i0 + 3; i++) {
      for (let j = 0; j < 2; j++) {
        const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453, h2 = Math.sin(i * 269.5 + j * 183.3) * 43758.5453;
        const a1 = h - Math.floor(h), a2 = h2 - Math.floor(h2);
        const l = (i + a1) * gap, ang = a2 * 6.283, rad = 0.12 + 0.3 * ((a1 * 7.3) % 1);
        const key = i * 2 + j;
        this.mc ??= new Map();
        let m = this.mc.get(key);
        if (!m || m.c !== C) { const S = C.section(l); m = { c: C, p: offset(S, Math.cos(ang) * rad, Math.sin(ang) * rad), t: S.t, s: S.s }; this.mc.set(key, m); if (this.mc.size > 200) this.mc.delete(this.mc.keys().next().value); }
        const ahead = run.l - l, len2 = m.s * run.pace * 0.5;
        const al = 0.22 * strength * smooth(0.7, 0.3, ahead) * smooth(-0.15, 0.0, ahead) * clamp(run.pace / C.pace - 0.4, 0, 1.2);
        if (al > 0.01) fx.ribbon([m.p, madd(m.p, m.t, -len2)], m.s * 0.0015, WHITE, (k) => al * (1 - k), 1);
      }
    }
  }
}
