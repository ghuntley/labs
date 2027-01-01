// Particles, bolts, rings and floating words. Positions in world space (y up).
import { rng, TAU, clamp, easeOut } from './util.js';
import { glow, puff, circle, star, lightning, text, poly, rgba, SERIF, SANS } from './paint.js';

export class Fx {
  constructor(seed = 1) { this.r = rng(seed); this.p = []; this.bolts = []; this.rings = []; this.words = []; this.decals = []; this.budget = 1; this.ghosts = []; }
  clear() { this.p.length = this.bolts.length = this.rings.length = this.words.length = this.decals.length = this.ghosts.length = 0; }
  add(o) { if (this.p.length < 700 * this.budget + 60) this.p.push({ vx: 0, vy: 0, g: 0, drag: 0, t: 0, life: 0.5, size: 6, col: '#ffffff', kind: 'spark', rot: 0, vr: 0, ...o }); }
  burst(x, y, n, { col = '#ffe08a', sp = 400, life = 0.45, size = 5, g = 0, drag = 4, kind = 'spark', dir = null, spread = 0.8, up = 0 } = {}) {
    n = Math.max(1, Math.round(n * this.budget)); const r = this.r;
    for (let i = 0; i < n; i++) {
      const a = dir == null ? r() * TAU : dir + (r() - 0.5) * 2 * spread, v = sp * (0.35 + r() * 0.75);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + up, life: life * (0.6 + r() * 0.7), size: size * (0.6 + r() * 0.8), col: Array.isArray(col) ? col[i % col.length] : col, g, drag, kind, rot: r() * TAU, vr: (r() - 0.5) * 16 });
    }
  }
  dust(x, y, n = 6, col = '#c8b8a8', sp = 160) { for (let i = 0; i < n * this.budget; i++) { const d = i % 2 ? 1 : -1; this.add({ x: x + d * this.r() * 14, y: y + 6, vx: d * sp * (0.4 + this.r()), vy: 20 + this.r() * 60, drag: 5, life: 0.4 + this.r() * 0.3, size: 10 + this.r() * 10, col, kind: 'dust' }); } }
  smoke(x, y, n, col = '#403848', size = 40, sp = 120) { this.burst(x, y, n, { col, sp, life: 0.9, size, kind: 'dust', drag: 3, up: 60 }); }
  bolt(x0, y0, x1, y1, o = {}) { this.bolts.push({ x0, y0, x1, y1, t: 0, life: 0.28, w: 5, col: '#58b8ff', seed: (this.r() * 1e6) | 0, branches: 3, ...o }); if (this.bolts.length > 40) this.bolts.shift(); }
  ring(x, y, r, col = '#ffffff', life = 0.4, w = 8, flat = 1, r0 = 10) { this.rings.push({ x, y, r, r0, col, life, w, t: 0, flat }); }
  word(x, y, s, col = '#ffffff', size = 26, o = {}) {
    // nudge stacked words apart
    for (const q of this.words) if (q.t < 0.3 && Math.abs(q.x - x) < 90 && Math.abs(q.y - y) < 26) y = q.y + 28;
    this.words.push({ x, y, s, col, size, t: 0, life: 1, ...o }); if (this.words.length > 18) this.words.shift();
  }
  decal(x, w, col = '#000000') { this.decals.push({ x, w, col, t: 0 }); if (this.decals.length > 40) this.decals.shift(); }

  update(dt) {
    for (const p of this.p) {
      p.t += dt; p.vy -= p.g * dt; if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.g && p.y < 0 && p.kind === 'rock') { p.y = 0; p.vy *= -0.3; p.vx *= 0.6; }
      if (p.home) { p.vx += (p.home.x - p.x) * 8 * dt; p.vy += (p.home.y + 70 - p.y) * 8 * dt; }
    }
    this.p = this.p.filter(p => p.t < p.life);
    for (const L of [this.bolts, this.rings, this.words, this.ghosts]) for (const q of L) q.t += dt;
    for (const q of this.words) q.y += 50 * dt * (1 - q.t / q.life);
    for (const d of this.decals) d.t += dt;
    this.bolts = this.bolts.filter(q => q.t < q.life); this.rings = this.rings.filter(q => q.t < q.life);
    this.words = this.words.filter(q => q.t < q.life); this.ghosts = this.ghosts.filter(q => q.t < q.life);
  }

  // c is in world-draw space: x right, y = -worldY
  drawDecals(c) { for (const d of this.decals) { c.globalAlpha = 0.35 * clamp(1 - d.t / 30, 0, 1); c.fillStyle = d.col; c.beginPath(); c.ellipse(d.x, 5, d.w, 7, 0, 0, TAU); c.fill(); } c.globalAlpha = 1; }
  draw(c) {
    for (const p of this.p) {
      const u = p.t / p.life, y = -p.y;
      switch (p.kind) {
        case 'dust': puff(c, p.x, y, p.size * (0.6 + u * 0.9), p.col, 0.5 * (1 - u)); break;
        case 'rock': c.save(); c.translate(p.x, y); c.rotate(p.rot); c.globalAlpha = 1 - u * u; poly(c, [-p.size, -p.size * 0.6, p.size * 0.5, -p.size, p.size, p.size * 0.4, -p.size * 0.3, p.size], p.col); c.restore(); break;
        case 'leaf': case 'feather': c.save(); c.translate(p.x + Math.sin(p.t * 6 + p.rot) * 8, y); c.rotate(p.rot); c.globalAlpha = 1 - u * u; c.fillStyle = p.col; c.beginPath(); c.ellipse(0, 0, p.size, p.size * 0.4, 0, 0, TAU); c.fill(); c.restore(); break;
        case 'drop': c.globalAlpha = 1 - u; circle(c, p.x, y, p.size * (1 - u * 0.5), p.col); c.globalAlpha = 1; break;
      }
    }
    c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const p of this.p) {
      const u = p.t / p.life, y = -p.y, a = 1 - u;
      if (p.kind === 'spark') { c.globalAlpha = a; c.strokeStyle = p.col; c.lineWidth = p.size * a + 0.5; c.beginPath(); c.moveTo(p.x, y); c.lineTo(p.x - p.vx * 0.035, y + p.vy * 0.035); c.stroke(); }
      else if (p.kind === 'glow') { c.globalAlpha = 1; glow(c, p.x, y, p.size * (1 - u * 0.6), p.col, a); }
      else if (p.kind === 'star') { c.globalAlpha = a; star(c, p.x, y, p.size * (1 - u * 0.5), 4, 0.3, p.rot, p.col); }
      else if (p.kind === 'mote') { c.globalAlpha = Math.sin(u * Math.PI); circle(c, p.x, y, p.size, p.col); }
    }
    for (const q of this.rings) {
      const u = q.t / q.life, r = q.r0 + (q.r - q.r0) * easeOut(u);
      c.globalAlpha = 1 - u; c.strokeStyle = q.col; c.lineWidth = q.w * (1 - u) + 1;
      c.beginPath(); c.ellipse(q.x, -q.y, r, r * q.flat, 0, 0, TAU); c.stroke();
    }
    c.restore();
    for (const b of this.bolts) {
      const u = b.t / b.life, fl = Math.floor(b.t * 30);
      lightning(c, b.x0, -b.y0, b.x1, -b.y1, { seed: b.seed + (fl >> 1), w: b.w * (1 - u * 0.6), col: b.col, a: 1 - u * u, branches: b.branches, jag: b.jag ?? 0.12 });
    }
  }
  drawWords(c, k = 1) {
    for (const q of this.words) {
      const u = q.t / q.life, pop = q.t < 0.12 ? 1 + (1 - q.t / 0.12) * 0.6 : 1;
      c.globalAlpha = clamp((1 - u) * 3, 0, 1);
      text(c, q.s, q.x, -q.y, { size: q.size * pop * k, col: q.col, stroke: 'rgba(20,8,16,0.9)', sw: 5 * k, font: q.serif ? SERIF : SANS, weight: 900 });
    }
    c.globalAlpha = 1;
  }
}
