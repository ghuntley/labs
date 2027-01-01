import { T } from './tuning.js';
import { rng, TAU, clamp, outCubic, outBack } from './util.js';
import { fillC, glow, text, star, rr, INK } from './paint.js';

export const CONF = ['#ff5a6e', '#ffc93c', '#39d0c0', '#4aa8ff', '#b07cff', '#7ad84a'];

export class Fx {
  constructor(seed = 1) { this.r = rng(seed); this.p = []; this.rings = []; this.labels = []; this.flyers = []; this.trauma = 0; this.stamps = []; }
  clear() { this.p.length = this.rings.length = this.labels.length = this.flyers.length = this.stamps.length = this.trauma = 0; }
  add(o) { if (this.p.length > 700) this.p.shift(); this.p.push({ vx: 0, vy: 0, vz: 0, z: 0, g: 0, drag: 3, life: 0.5, t: 0, size: 5, c: '#fff', k: 'dot', rot: 0, vr: 0, ...o }); }
  shake(n) { this.trauma = Math.min(1, this.trauma + n); }
  burst(x, y, c, n = 12, { sp = 260, size = 6, life = 0.5, k = 'dot', z = 20, up = 120, g = 500, dir, spread = TAU } = {}) {
    for (let i = 0; i < n; i++) {
      const a = dir === undefined ? this.r() * TAU : dir + (this.r() - 0.5) * spread, s = sp * (0.4 + this.r() * 0.8);
      this.add({ x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: up * (0.5 + this.r()), g, size: size * (0.6 + this.r() * 0.7), life: life * (0.6 + this.r() * 0.6), c: Array.isArray(c) ? c[i % c.length] : c, k, rot: this.r() * TAU, vr: (this.r() - 0.5) * 20 });
    }
  }
  confetti(x, y, n = 40, sp = 380) { this.burst(x, y, CONF, n, { sp, size: 7, life: 1.3, k: 'conf', z: 40, up: 420, g: 700 }); }
  dust(x, y, n = 5, dx = 0, dy = 0) {
    for (let i = 0; i < n; i++) this.add({ x: x + this.r.range(-8, 8), y: y + this.r.range(-3, 3), z: 4, vx: dx * 80 + this.r.range(-60, 60), vy: dy * 50 + this.r.range(-30, 30), vz: 30, size: this.r.range(6, 11), life: this.r.range(0.3, 0.5), c: '#fff6e8', k: 'dust', drag: 4 });
  }
  sparks(x, y, c, n = 10, dir, z = 24) { this.burst(x, y, c, n, { sp: 520, size: 4, life: 0.3, k: 'spark', z, up: 60, g: 0, dir, spread: dir === undefined ? TAU : 1.6 }); }
  ring(x, y, c, r = 80, life = 0.4, w = 8, flat = 0.6) { this.rings.push({ x, y, c, r, life, t: 0, w, flat }); }
  label(x, y, s, c = '#fff', { size = 22, life = 1.1, f = 'ui', rise = 50, sub } = {}) {
    // Nudge away from fresh neighbours.
    for (let k = 0; k < 4; k++) {
      const hitL = this.labels.find(l => l.t < l.life * 0.7 && Math.abs(l.x - x) < 170 && Math.abs(l.y - l.rise * 0.5 - y) < 40);
      const hitS = this.stamps.find(o => Math.abs(o.x - x) < 190 && Math.abs(o.y - y) < 60);
      if (hitS) y = hitS.y - 62; else if (hitL) y = hitL.y - hitL.rise * 0.5 - 42; else break;
    }
    this.labels.push({ x, y, s, c, size, life, t: 0, f, rise, sub });
    if (this.labels.length > 14) this.labels.shift();
  }
  stamp(x, y, s, c, { sub, life = 1.3, size = 30, rot = -0.12 } = {}) {
    this.stamps = this.stamps.filter(o => Math.hypot(o.x - x, o.y - y) > 260);
    this.labels = this.labels.filter(l => Math.abs(l.x - x) > 200 || Math.abs(l.y - y) > 70);
    this.stamps.push({ x, y, s, c, sub, life, t: 0, size, rot });
  }
  fly(o) { this.flyers.push({ t: 0, life: 0.6, h: 80, ...o }); }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * T.traumaDecay);
    for (const p of this.p) {
      p.t += dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.vz -= p.g * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.k === 'conf') { p.vz = Math.max(p.vz, -110); }
      if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.vx *= 0.7; p.vy *= 0.7; p.vr *= 0.5; }
    }
    this.p = this.p.filter(p => p.t < p.life);
    for (const l of [this.rings, this.labels, this.stamps]) for (const o of l) o.t += dt;
    for (const f of this.flyers) { f.t += dt; if (f.t >= f.life && !f.done) { f.done = true; f.end?.(); } }
    this.flyers = this.flyers.filter(f => !f.done);
    this.rings = this.rings.filter(o => o.t < o.life);
    this.labels = this.labels.filter(o => o.t < o.life);
    this.stamps = this.stamps.filter(o => o.t < o.life);
  }

  drawGround(g) {
    for (const r of this.rings) {
      const u = r.t / r.life, R = r.r * outCubic(u);
      g.globalAlpha = 1 - u; g.strokeStyle = r.c; g.lineWidth = r.w * (1 - u) + 1;
      g.beginPath(); g.ellipse(r.x, r.y, R, R * r.flat, 0, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1;
  }
  drawAir(g) {
    for (const p of this.p) {
      const u = p.t / p.life, y = p.y - p.z;
      switch (p.k) {
        case 'dust': g.globalAlpha = 0.55 * (1 - u); fillC(g, p.x, y, p.size * (0.6 + u * 0.8), p.c); break;
        case 'conf': g.globalAlpha = Math.min(1, (1 - u) * 3); g.save(); g.translate(p.x, y); g.rotate(p.rot); g.fillStyle = p.c; g.fillRect(-p.size / 2, -p.size * 0.3 * Math.cos(p.rot * 1.7), p.size, p.size * 0.6 * Math.abs(Math.cos(p.rot * 1.7)) + 1); g.restore(); break;
        case 'spark': g.globalAlpha = 1 - u; g.strokeStyle = p.c; g.lineWidth = p.size * (1 - u) + 0.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, y); g.lineTo(p.x - p.vx * 0.05, y - p.vy * 0.05); g.stroke(); break;
        case 'star': g.globalAlpha = 1 - u * u; g.fillStyle = p.c; star(g, p.x, y, p.size * (1 - u * 0.5), 4, 0.4, p.rot); g.fill(); break;
        case 'glow': g.globalAlpha = 1; glow(g, p.x, y, p.size * (1 - u), p.c, 0.8); break;
        default: g.globalAlpha = 1 - u * u; fillC(g, p.x, y, p.size * (1 - u * 0.7), p.c);
      }
    }
    g.globalAlpha = 1;
    for (const f of this.flyers) {
      if (f.t < 0) continue;
      const u = clamp(f.t / f.life, 0, 1), e = f.ease ? f.ease(u) : u;
      const tx = f.to.x, ty = f.to.y - (f.tz ?? 30);
      f.draw(g, f.x + (tx - f.x) * e, f.y + (ty - f.y) * e - Math.sin(u * Math.PI) * f.h, u);
    }
  }
  drawText(g, scale = 1) {
    for (const l of this.labels) {
      const u = l.t / l.life, s = outBack(l.t / 0.22, 2.5) * scale;
      g.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
      g.save(); g.translate(l.x, l.y - outCubic(u) * l.rise); g.scale(s, s);
      text(g, l.s, 0, 0, { size: l.size, c: l.c, stroke: INK, sw: l.size * 0.28, f: l.f });
      if (l.sub) text(g, l.sub, 0, l.size * 0.95, { size: l.size * 0.62, c: '#fff', stroke: INK, sw: 4, f: 'mono' });
      g.restore();
    }
    for (const s of this.stamps) {
      const u = s.t / s.life, k = (s.t < 0.12 ? 2.2 - 1.2 * (s.t / 0.12) : 1) * scale;
      g.globalAlpha = Math.min(1, s.t / 0.06) * (u > 0.8 ? (1 - u) / 0.2 : 1);
      g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.scale(k, k);
      g.font = `500 ${s.size}px "DM Mono GR", monospace`;
      const w = Math.max(g.measureText(s.s).width, s.sub ? s.sub.length * s.size * 0.3 : 0) + 30, h = s.size * (s.sub ? 2.1 : 1.5);
      rr(g, -w / 2, -h / 2, w, h, 10); g.fillStyle = 'rgba(255,250,240,.94)'; g.fill(); g.lineWidth = 5; g.strokeStyle = s.c; g.stroke();
      rr(g, -w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 6); g.lineWidth = 1.5; g.stroke();
      const ty = s.sub ? -s.size * 0.3 : 1;
      text(g, s.s, 0, ty, { size: s.size, f: 'mono', c: s.c, stroke: s.c, sw: 1.2 });
      if (s.sub) text(g, s.sub, 0, s.size * 0.58, { size: s.size * 0.52, c: INK, w: 800 });
      g.restore();
    }
    g.globalAlpha = 1;
  }
}
