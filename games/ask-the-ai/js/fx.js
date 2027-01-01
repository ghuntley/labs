// Particles, floating words and springs. Purely cosmetic.
import { INK, TAU, circ, star, heart, poly, fs, text, title, outBack, sat, KCOL } from './paint.js';
import { FX, FEEL } from './tuning.js';
import { rng } from './rules.js';

export class Spring {
  constructor(v = 0, k = 260, d = 16) { this.x = v; this.v = 0; this.to = v; this.k = k; this.d = d; }
  step(dt) {
    const n = Math.ceil(dt / 0.008), h = dt / (n || 1);
    for (let i = 0; i < n; i++) { this.v += ((this.to - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; }
    return this.x;
  }
  kick(v) { this.v += v; }
  set(v) { this.x = this.to = v; this.v = 0; }
}

export class Particles {
  constructor(seed = 1) { this.list = []; this.r = rng(seed); }
  clear() { this.list.length = 0; }
  add(p) {
    if (!FEEL.particles) return;
    if (this.list.length >= FX.maxParticles) this.list.shift();
    this.list.push({ t: 0, life: 0.6, vx: 0, vy: 0, g: 0, drag: 0, rot: this.r() * TAU, vr: 0, size: 8, col: '#fff', kind: 'dot', ...p });
  }
  burst(x, y, n, o = {}) {
    const { speed = 400, dir = 0, spread = TAU, cols = ['#fff'], size = 8, life = 0.5 } = o;
    for (let i = 0; i < n; i++) {
      const a = dir + (this.r() - 0.5) * spread, v = speed * (0.4 + this.r() * 0.8);
      this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3, g: 300, ...o, size: size * (0.6 + this.r() * 0.8), life: life * (0.6 + this.r() * 0.7),
        col: cols[i % cols.length], vr: (this.r() - 0.5) * 16, ch: o.chars?.[i % o.chars.length] });
    }
  }
  confetti(x, y, w, n, s = 1) {
    for (let i = 0; i < n; i++) this.add({ kind: 'conf', x: x + this.r() * w, y: y - this.r() * 100 * s, vx: (this.r() - 0.5) * 200 * s, vy: 100 + this.r() * 250 * s, g: 120 * s, drag: 1.2,
      size: (7 + this.r() * 6) * s, life: 2.5 + this.r() * 1.5, col: [...KCOL, '#ffffff', '#7dff6a'][i % 6], vr: (this.r() - 0.5) * 12 });
  }
  step(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) { L.splice(i, 1); continue; }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.kind === 'conf') p.x += Math.sin(p.t * 5 + p.rot) * 40 * dt;
    }
  }
  draw(c) {
    for (const p of this.list) {
      const k = p.t / p.life, s = p.size * (p.kind === 'conf' || p.kind === 'ring' ? 1 : k < 0.7 ? 1 : (1 - k) / 0.3);
      c.globalAlpha = p.kind === 'conf' ? Math.min(1, (1 - k) * 4) : 1;
      switch (p.kind) {
        case 'dot': circ(c, p.x, p.y, s); c.fillStyle = p.col; c.fill(); break;
        case 'puff': c.globalAlpha = 0.7 * (1 - k); circ(c, p.x, p.y, p.size * (0.6 + k)); c.fillStyle = p.col; c.fill(); break;
        case 'spark': { const a = Math.atan2(p.vy, p.vx), l = s * 3; c.strokeStyle = p.col; c.lineWidth = s * 0.8; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - Math.cos(a) * l, p.y - Math.sin(a) * l); c.stroke(); break; }
        case 'star': star(c, p.x, p.y, s * 1.5, 5, 0.5, p.rot); fs(c, p.col, Math.max(1.5, s * 0.3)); break;
        case 'glint': star(c, p.x, p.y, s * 1.8 * Math.sin(k * Math.PI), 4, 0.28, 0); c.fillStyle = p.col; c.fill(); break;
        case 'heart': heart(c, p.x, p.y, s); fs(c, p.col, Math.max(1.5, s * 0.25)); break;
        case 'conf': case 'paper':
          c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, Math.cos(p.t * 9 + p.rot));
          c.fillStyle = p.col; c.fillRect(-s / 2, -s * 0.35, s, s * 0.7);
          if (p.kind === 'paper') { c.strokeStyle = INK; c.lineWidth = 1.5; c.strokeRect(-s / 2, -s * 0.35, s, s * 0.7); }
          c.restore(); break;
        case 'ring': c.globalAlpha = 1 - k; circ(c, p.x, p.y, p.size * (0.3 + k * 1.2)); c.lineWidth = p.size * 0.18 * (1 - k) + 1; c.strokeStyle = p.col; c.stroke(); break;
        case 'char': c.save(); c.translate(p.x, p.y); c.rotate(p.rot * 0.15); text(c, p.ch, 0, 0, s * 3, { fill: p.col, stroke: INK, lw: s * 0.6, face: '"Bowlby One", Impact, sans-serif' }); c.restore(); break;
        case 'shard': c.save(); c.translate(p.x, p.y); c.rotate(p.rot); poly(c, [-s, -s * 0.6, s, -s * 0.2, -s * 0.2, s * 0.8]); fs(c, p.col, 2); c.restore(); break;
      }
    }
    c.globalAlpha = 1;
  }
}

// Words that pop and float up.
export class Popups {
  constructor() { this.list = []; }
  clear() { this.list.length = 0; }
  add(str, x, y, o = {}) { this.list.push({ str, x, y, t: 0, life: 1, size: 28, col: '#fff', rise: 50, rot: 0, ...o }); if (this.list.length > 14) this.list.shift(); }
  step(dt) { for (const p of this.list) p.t += dt; this.list = this.list.filter(p => p.t < p.life); }
  draw(c, W, top = 0) {
    for (const p of this.list) {
      const k = p.t / p.life, sc = outBack(p.t / 0.22, 3) * (k > 0.8 ? 1 - (k - 0.8) * 2 : 1);
      c.save(); c.globalAlpha = sat((1 - k) * 5);
      const half = Math.min(W / 2, p.str.length * p.size * 0.36);
      c.translate(Math.max(half + 6, Math.min(W - half - 6, p.x)), Math.max(top + p.size * 0.6, p.y - p.rise * (1 - (1 - k) ** 2)));
      c.rotate(p.rot); c.scale(sc, sc);
      if (p.plain) text(c, p.str, 0, 0, p.size, { fill: p.col, stroke: INK, lw: p.size * 0.28 });
      else title(c, p.str, 0, 0, p.size, { fill: p.col, max: W * 0.9 });
      c.restore();
    }
  }
}
