// Particles, floating words and trauma. Purely cosmetic.
import { T } from './tuning.js';
import { rng } from './rng.js';
import { INK, circ, ell, fs, star, heart, sparkle, label, easeBack, sat, TAU } from './paint.js';

export class Fx {
  constructor(seed = 9) { this.r = rng(seed); this.parts = []; this.words = []; this.rings = []; this.trauma = 0; this.marks = []; this.budget = 1; this.beams = []; }
  clear() { this.parts.length = this.words.length = this.rings.length = this.marks.length = this.beams.length = 0; this.trauma = 0; }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }
  add(o) { if (this.parts.length < 420 * this.budget) this.parts.push({ vx: 0, vy: 0, g: 0, drag: 0, life: 0.5, t: 0, size: 6, rot: 0, vr: 0, kind: 'dot', color: '#fff', ...o }); }
  burst(x, y, n, o = {}) {
    const { speed = 300, dir = -Math.PI / 2, spread = TAU, up = 0 } = o;
    n = Math.ceil(n * this.budget);
    for (let i = 0; i < n; i++) {
      const a = dir + (this.r() - 0.5) * spread, v = speed * (0.4 + this.r() * 0.8);
      const color = Array.isArray(o.color) ? o.color[i % o.color.length] : o.color ?? '#fff';
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, g: o.g ?? 600, drag: o.drag ?? 2, life: (o.life ?? 0.6) * (0.6 + this.r() * 0.6), size: (o.size ?? 7) * (0.6 + this.r() * 0.8), kind: o.kind ?? 'dot', color, rot: this.r() * 6, vr: (this.r() - 0.5) * 14 });
    }
  }
  dust(x, y, n = 5, dir = 0) {
    for (let i = 0; i < Math.ceil(n * this.budget); i++) {
      const d = dir || (i % 2 ? 1 : -1);
      this.add({ x: x + d * 8, y: y - 6, vx: d * this.r.range(60, 200), vy: -this.r.range(10, 70), drag: 5, life: this.r.range(0.25, 0.45), size: this.r.range(6, 11), kind: 'puff', color: 'rgba(255,255,255,.85)' });
    }
  }
  ring(x, y, r, color = '#fff', life = 0.35, lw = 8) { this.rings.push({ x, y, r, color, life, t: 0, lw }); }
  word(x, y, text, color = '#fff', size = 26, life = 1.0) {
    if (!text) return;
    // stack above neighbours so callouts stay legible
    for (const w of this.words) if (Math.abs(w.x - x) < 130 && Math.abs(w.y - y) < size && w.t < 0.5) y = w.y - size * 1.05;
    if (this.words.length > 9) this.words.shift();
    this.words.push({ x, y, text, color, size, life, t: 0, rot: (this.r() - 0.5) * 0.16 });
  }
  mark(x, color, w = 40) { this.marks.push({ x, color, w, t: 0 }); if (this.marks.length > 14) this.marks.shift(); }
  confetti(x, y, n = 40, speed = 600) { this.burst(x, y, n, { kind: 'conf', color: ['#ff5d8f', '#ffd23f', '#4fc3f7', '#8bd450', '#b48cff'], speed, g: 700, drag: 2.5, life: 1.6, size: 8, spread: 2.4 }); }

  update(dt) {
    this.trauma = Math.max(0, this.trauma - T.traumaDecayPerSec * dt);
    for (const p of this.parts) {
      p.t += dt; p.vy += p.g * dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.floor && p.y > T.floorY) { p.y = T.floorY; p.vy *= -0.4; p.vx *= 0.6; }
    }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const l of [this.words, this.rings, this.beams]) for (const w of l) w.t += dt;
    for (const w of this.words) w.y -= 38 * dt * (1 - w.t / w.life);
    for (const m of this.marks) m.t += dt;
    this.words = this.words.filter(w => w.t < w.life);
    this.rings = this.rings.filter(w => w.t < w.life);
    this.beams = this.beams.filter(w => w.t < w.life);
    this.marks = this.marks.filter(m => m.t < 8);
  }
  drawMarks(c) {
    for (const m of this.marks) { c.globalAlpha = 0.35 * sat((8 - m.t) / 2); ell(c, m.x, T.floorY + 5, m.w, 6); c.fillStyle = m.color; c.fill(); }
    c.globalAlpha = 1;
  }
  draw(c) {
    for (const r of this.rings) {
      const k = r.t / r.life, e = 1 - (1 - k) ** 3;
      c.globalAlpha = 1 - k; circ(c, r.x, r.y, r.r * (0.25 + e * 0.75)); c.lineWidth = r.lw * (1 - k) + 1; c.strokeStyle = r.color; c.stroke();
    }
    for (const b of this.beams) {
      const k = 1 - b.t / b.life; c.globalAlpha = k;
      c.beginPath(); c.moveTo(b.x0, b.y0); c.quadraticCurveTo((b.x0 + b.x1) / 2, Math.min(b.y0, b.y1) - 30, b.x0 + (b.x1 - b.x0) * k, b.y0 + (b.y1 - b.y0) * k);
      c.lineCap = 'round'; c.lineWidth = 13; c.strokeStyle = INK; c.stroke(); c.lineWidth = 7; c.strokeStyle = '#ff6f91'; c.stroke();
    }
    c.globalAlpha = 1;
    for (const p of this.parts) {
      const k = p.t / p.life, s = p.size * (k > 0.7 ? (1 - k) / 0.3 : 1);
      switch (p.kind) {
        case 'puff': c.globalAlpha = 0.8 * (1 - k); circ(c, p.x, p.y, p.size * (0.6 + k * 0.8)); c.fillStyle = p.color; c.fill(); c.globalAlpha = 1; break;
        case 'star': star(c, p.x, p.y, s * 1.5, 5, 0.5, p.rot); fs(c, p.color, 2.5); break;
        case 'heart': heart(c, p.x, p.y, s * 1.3); fs(c, p.color, 2.5); break;
        case 'spark': sparkle(c, p.x, p.y, s * 1.8, p.color); break;
        case 'conf': c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.rot * 1.3)); c.fillStyle = p.color; c.fillRect(-s, -s * 0.6, s * 2, s * 1.2); c.restore(); break;
        case 'pix': c.fillStyle = p.color; c.fillRect(p.x - s / 2, p.y - s / 2, s, s); break;
        case 'blob': circ(c, p.x, p.y, s); fs(c, p.color, 2.5); break;
        case 'streak': { c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); c.lineWidth = s * 0.6; c.lineCap = 'round'; c.strokeStyle = p.color; c.stroke(); break; }
        case 'note': label(c, '♪', p.x, p.y, s * 3, p.color, { font: 'sans-serif', weight: '700' }); break;
        default: circ(c, p.x, p.y, s); c.fillStyle = p.color; c.fill();
      }
    }
  }
  drawWords(c, scale = 1, lo = 0, hi = 960) {
    for (const w of this.words) {
      const k = w.t / w.life, pop = easeBack(sat(w.t / 0.18));
      c.save(); c.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1;
      const half = w.text.length * w.size * scale * 0.3;
      c.translate(Math.max(lo + half, Math.min(hi - half, w.x)), w.y); c.rotate(w.rot); c.scale(pop * scale, pop * scale);
      label(c, w.text, 0, 0, w.size, w.color, { shadow: 3 });
      c.restore();
    }
  }
}
