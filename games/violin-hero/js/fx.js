// Particles, shockwaves and floating text.
import { TAU, rng, glow, star, clamp } from './paint.js';

export class Fx {
  constructor(seed = 1) { this.p = []; this.r = rng(seed); this.max = 700; this.rings = []; this.texts = []; }
  clear() { this.p.length = 0; this.rings.length = 0; this.texts.length = 0; }
  add(o) { if (this.p.length >= this.max) this.p.shift(); o.age = 0; o.drag ??= 2; o.g ??= 0; this.p.push(o); return o; }
  burst(x, y, n, { col = '#ffffff', speed = 400, life = 0.45, size = 4, dir = -Math.PI / 2, spread = Math.PI, g = 600, drag = 3, kind = 'spark' } = {}) {
    const r = this.r;
    for (let i = 0; i < n; i++) {
      const a = dir + (r() - 0.5) * 2 * spread, v = speed * (0.35 + r() * 0.75);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + r() * 0.7), size: size * (0.6 + r() * 0.8), col: Array.isArray(col) ? col[(r() * col.length) | 0] : col, g, drag, kind, rot: r() * TAU, vr: (r() - 0.5) * 14 });
    }
  }
  ring(x, y, col, r0, r1, life = 0.35, w = 4, sy = 1) { this.rings.push({ x, y, col, r0, r1, life, w, sy, age: 0 }); }
  text(x, y, str, { col = '#ffffff', size = 28, life = 0.9, vy = -60, font = 'italic 800' } = {}) { this.texts.push({ x, y, str, col, size, life, vy, age: 0, font }); if (this.texts.length > 12) this.texts.shift(); }
  update(dt) {
    let k = 0;
    for (const p of this.p) {
      p.age += dt; if (p.age >= p.life) continue;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; if (p.vr) p.rot += p.vr * dt;
      if (p.sway) p.x += Math.sin(p.age * 5 + p.rot) * p.sway * dt;
      this.p[k++] = p;
    }
    this.p.length = k;
    this.rings = this.rings.filter(o => (o.age += dt) < o.life);
    this.texts = this.texts.filter(o => (o.age += dt) < o.life);
  }
  draw(g) {
    // solid kinds first
    for (const p of this.p) {
      const u = p.age / p.life;
      if (p.kind === 'confetti') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.age * 9 + p.rot)); g.globalAlpha = Math.min(1, (1 - u) * 4); g.fillStyle = p.col; g.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2); g.restore(); }
      else if (p.kind === 'smoke') { g.globalAlpha = (1 - u) * 0.25 * Math.min(1, u * 6); g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.size * (0.6 + u), 0, TAU); g.fill(); g.globalAlpha = 1; }
      else if (p.kind === 'note') {
        g.save(); g.translate(p.x, p.y); g.rotate(Math.sin(p.age * 4) * 0.3); const s = p.size; g.globalAlpha = Math.min(1, u * 8, (1 - u) * 2.5);
        g.fillStyle = p.col; g.strokeStyle = p.col; g.lineWidth = s * 0.22;
        g.beginPath(); g.ellipse(0, 0, s * 0.55, s * 0.4, -0.4, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(s * 0.45, 0); g.lineTo(s * 0.45, -s * 1.7); g.quadraticCurveTo(s * 1.1, -s * 1.3, s * 1.0, -s * 0.7); g.stroke(); g.restore();
      }
    }
    g.globalAlpha = 1;
    const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const p of this.p) {
      const u = p.age / p.life, a = 1 - u;
      if (p.kind === 'spark') {
        g.strokeStyle = p.col; g.globalAlpha = a; g.lineWidth = p.size * (0.4 + a * 0.6);
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); g.stroke();
      } else if (p.kind === 'glow') { g.globalAlpha = 1; glow(g, p.col, p.x, p.y, p.size * (1 - u * 0.5), a * Math.min(1, u * 10)); }
      else if (p.kind === 'ember') { g.globalAlpha = a; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.size * (0.3 + a * 0.7), 0, TAU); g.fill(); }
      else if (p.kind === 'star') { g.globalAlpha = a; g.fillStyle = p.col; star(g, p.x, p.y, p.size * (0.5 + a * 0.5), 4, 0.3, p.rot); g.fill(); }
      else if (p.kind === 'fire') { g.globalAlpha = 1; glow(g, u < 0.3 ? '#ffd070' : p.col, p.x, p.y, p.size * (0.7 + u * 0.9), a * 0.8); }
    }
    for (const o of this.rings) {
      const u = o.age / o.life, e = 1 - (1 - u) ** 3, rr = o.r0 + (o.r1 - o.r0) * e;
      g.globalAlpha = (1 - u) * 0.9; g.strokeStyle = o.col; g.lineWidth = o.w * (1 - u) + 0.5;
      g.beginPath(); g.ellipse(o.x, o.y, rr, rr * o.sy, 0, 0, TAU); g.stroke();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = op;
    for (const o of this.texts) {
      const u = o.age / o.life, pop = u < 0.15 ? 1 + (0.15 - u) * 3 : 1;
      g.globalAlpha = clamp((1 - u) * 3); g.font = `${o.font} ${Math.round(o.size * pop)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const y = o.y + o.vy * (1 - (1 - u) ** 2) * o.life;
      g.lineWidth = o.size * 0.22; g.strokeStyle = 'rgba(10,5,15,.85)'; g.strokeText(o.str, o.x, y); g.fillStyle = o.col; g.fillText(o.str, o.x, y);
    }
    g.globalAlpha = 1;
  }
}
