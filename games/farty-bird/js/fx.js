// Particles, floating words and camera trauma. Purely cosmetic.
import { TAU, canvas, circle, ellipse, poly, star, fillStroke, text, line, easeOutBack } from './paint.js';
import { T, clamp } from './tuning.js';
import { rng } from './course.js';

const puffs = new Map();
// A lumpy cartoon cloud sprite with a soft outline.
export function puffSprite(pal, v = 0) {
  const key = pal.join() + v;
  let s = puffs.get(key);
  if (s) return s;
  s = canvas(128, 128);
  const c = s.getContext('2d'), r = rng(v * 31 + 7);
  const lobes = [[64, 66, 30]];
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + r(); const d = 20 + r() * 7; lobes.push([64 + Math.cos(a) * d, 64 + Math.sin(a) * d * 0.85, 16 + r() * 8]); }
  c.fillStyle = 'rgba(60,70,20,0.55)';
  for (const [x, y, q] of lobes) { circle(c, x, y, Math.min(q + 5.5, 60)); c.fill(); }
  c.fillStyle = pal[1];
  for (const [x, y, q] of lobes) { circle(c, x, y, q + 3); c.fill(); }
  c.fillStyle = pal[0];
  for (const [x, y, q] of lobes) { circle(c, x - 1, y - 4, q - 1); c.fill(); }
  c.fillStyle = pal[2];
  for (const [x, y, q] of lobes.slice(0, 8)) if (y < 70) { circle(c, x - q * 0.25, y - q * 0.35, q * 0.45); c.fill(); }
  puffs.set(key, s);
  return s;
}
export const GAS = ['#c9ec5a', '#86b83a', '#efffb0'];
export const FOUL = ['#c9b86a', '#8a7a3a', '#efe6b0']; // somebody else's
export const GAS2 = ['#d8d36a', '#a39a3a', '#f7f3b0'];
export const FIRE = [['#fff3a0', '#ffc93c', '#ffffff'], ['#ffb02e', '#f0701e', '#ffe27a'], ['#ff6a2e', '#c8321e', '#ffb02e'], ['#6b5a6e', '#463a4c', '#8a7a8e']];
export const SMOKE = ['#f4f0f8', '#c9c0d6', '#ffffff'];

let glowSpr;
function glow() {
  if (glowSpr) return glowSpr;
  glowSpr = [ ['255,250,200', '255,190,60'], ['255,170,50', '255,90,20'], ['255,90,30', '180,30,20'] ].map(([a, b]) => {
    const s = canvas(64, 64), c = s.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${a},1)`); g.addColorStop(0.45, `rgba(${b},0.75)`); g.addColorStop(1, `rgba(${b},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); return s;
  });
  return glowSpr;
}

export class Fx {
  constructor(seed = 9) {
    this.r = rng(seed);
    this.parts = [];
    this.words = [];
    this.trauma = 0;
    this.kick = 0;
    this.quality = 1;
  }
  clear() { this.parts.length = 0; this.words.length = 0; this.trauma = 0; this.kick = 0; }
  rnd(a = 0, b = 1) { return a + (b - a) * this.r(); }
  add(p) {
    const cap = T.maxParticles * this.quality;
    if (this.parts.length >= cap) { if (p.k === 'puff' && !p.keep) return p; this.parts.shift(); }
    p.age = 0; p.rot ??= 0; p.vr ??= 0; p.vx ??= 0; p.vy ??= 0; p.drag ??= 0; p.g ??= 0;
    this.parts.push(p);
    return p;
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  puff(x, y, { vx = -80, vy = 40, size = 22, grow = 1.8, life = 0.7, pal = GAS, a = 0.9, front = false, drag = 3 } = {}) {
    return this.add({ k: 'puff', x, y, vx, vy, size, grow, life, spr: puffSprite(pal, (this.r() * 4) | 0), a, rot: this.rnd(0, 6), vr: this.rnd(-1.5, 1.5), drag, front });
  }
  toot(x, y, power = 1, pal = GAS) {
    const n = Math.round((4 + power * 2) * Math.max(0.6, this.quality));
    for (let i = 0; i < n; i++) {
      const a = 2.2 + (i / n) * 0.9 + this.rnd(-0.1, 0.1), sp = this.rnd(140, 340) * power;
      this.puff(x, y, { vx: Math.cos(a) * sp + 150, vy: Math.sin(a) * sp, size: this.rnd(15, 24) * (0.8 + power * 0.3), grow: 1.7, life: this.rnd(0.5, 0.85), pal, a: 1, drag: 4.5 });
    }
    this.puff(x - 6, y + 6, { vx: 40, vy: 90, size: 24 * power, grow: 1.5, life: 0.6, pal, a: 1, drag: 5 });
    for (let i = 0; i < 4; i++) { const a = 1.9 + i * 0.4; this.add({ k: 'streak', x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, vx: Math.cos(a) * 520 + 200, vy: Math.sin(a) * 520, life: 0.16, size: 26, col: '#fbffd9' }); }
  }
  flame(x, y, n = 3, sp = 200, dir = Math.PI * 0.85, spread = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = dir + this.rnd(-spread, spread), s = this.rnd(0.5, 1.2) * sp;
      this.add({ k: 'fire', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: -160, size: this.rnd(13, 24), life: this.rnd(0.3, 0.6), drag: 2.5, rot: this.rnd(0, 6), vr: 3, v: (this.r() * 4) | 0, front: false });
    }
  }
  feathers(x, y, col, n = 10, sp = 320) {
    for (let i = 0; i < n; i++) {
      const a = this.rnd(0, TAU), s = this.rnd(0.3, 1) * sp;
      this.add({ k: 'feather', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, g: 160, drag: 3.2, size: this.rnd(7, 12), life: this.rnd(0.9, 1.5), rot: a, vr: this.rnd(-8, 8), col: i % 3 ? col : '#fff', front: true, ph: this.rnd(0, 6) });
    }
  }
  shards(x, y, w, h, cols, n = 18, sp = 420) {
    n = Math.round(n * Math.max(0.5, this.quality));
    for (let i = 0; i < n; i++) {
      this.add({ k: 'shard', x: x + this.rnd(-w / 2, w / 2), y: y + this.rnd(-h / 2, h / 2), vx: this.rnd(-0.2, 1.2) * sp, vy: this.rnd(-1, 0.5) * sp, g: 1300, drag: 0.6,
        size: this.rnd(7, 17), life: this.rnd(0.8, 1.3), rot: this.rnd(0, 6), vr: this.rnd(-14, 14), col: cols[i % cols.length], front: true });
    }
  }
  sparkle(x, y, col = '#fff3a0', n = 6, sp = 180) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.rnd(0, 0.6), s = this.rnd(0.6, 1.1) * sp;
      this.add({ k: 'spark', x, y, vx: Math.cos(a) * s + 120, vy: Math.sin(a) * s, drag: 5, size: this.rnd(5, 10), life: this.rnd(0.3, 0.5), col, front: true, rot: a });
    }
  }
  confetti(x, y, n = 40) {
    const cols = ['#ff5d73', '#ffd23f', '#4cc9f0', '#80ed99', '#c77dff'];
    for (let i = 0; i < n; i++) this.add({ k: 'confetti', x: x + this.rnd(-30, 30), y, vx: this.rnd(-300, 400), vy: this.rnd(-600, -150), g: 500, drag: 1.8, size: this.rnd(5, 9), life: this.rnd(1.4, 2.2), rot: this.rnd(0, 6), vr: this.rnd(-10, 10), col: cols[i % 5], front: true });
  }
  ring(x, y, size = 120, col = 'rgba(255,255,255,', life = 0.35, w = 8) { this.add({ k: 'ring', x, y, size: size * 0.2, grow: size, life, col, w, front: true }); }
  burst(x, y, size = 90, col = '#fff3a0') { this.add({ k: 'burst', x, y, size, life: 0.22, col, front: true, rot: this.rnd(0, 3) }); }
  explode(x, y, s = 1) {
    for (let i = 0; i < 7 * s; i++) this.puff(x + this.rnd(-40, 40), y + this.rnd(-40, 40), { vx: this.rnd(-160, 200), vy: this.rnd(-200, 20), size: this.rnd(24, 38) * s, life: this.rnd(0.8, 1.2), pal: FIRE[3], a: 0.75 });
    this.burst(x, y, 120 * s, '#ffb02e');
    this.parts[this.parts.length - 1].front = false;
    this.ring(x, y, 220 * s, 'rgba(255,200,120,', 0.45, 14);
    const n = Math.round(26 * s * Math.max(0.5, this.quality));
    for (let i = 0; i < n; i++) {
      const a = this.rnd(0, TAU), sp = this.rnd(80, 560) * s;
      this.add({ k: 'fire', x, y, vx: Math.cos(a) * sp + 80, vy: Math.sin(a) * sp, g: -200, size: this.rnd(22, 40) * s, life: this.rnd(0.4, 0.8), drag: 4 });
    }
    for (let i = 0; i < 10 * s; i++) { const a = this.rnd(0, TAU); this.add({ k: 'streak', x, y, vx: Math.cos(a) * 800, vy: Math.sin(a) * 800, drag: 3, life: 0.35, size: 30, col: '#ffe27a', front: true }); }
  }
  stink(x, y, n = 3) {
    for (let i = 0; i < n; i++) this.add({ k: 'stink', x: x + (i - (n - 1) / 2) * 16, y: y - this.rnd(0, 10), vy: -50, vx: 0, life: 0.9, size: 16, front: true, ph: i });
  }
  word(x, y, s, { col = '#fff', size = 26, life = 0.9, vy = -60, rot = this.rnd(-0.12, 0.12), sub = null, vx = 0, follow = 0.6 } = {}) {
    // At most three shouts at once; the oldest makes way.
    if (size >= 21) { const big = this.words.filter(w => w.size >= 21 && w.age < w.life * 0.7); if (big.length >= 3) big[0].age = big[0].life * 0.7; }
    // Nudge stacked words apart.
    if (size >= 21) for (let k = 0; k < 4; k++) for (const w of this.words) {
      if (w.size >= 21 && w.age < w.life * 0.7 && Math.abs(w.y - y) < (w.size + size) * 0.75 && Math.abs(w.x - x) < 200) y = w.y - (w.size + size) * 0.8;
    }
    const ceil = this.ceil ?? 50;
    if (y < ceil && size >= 21) {
      y = ceil;
      for (let k = 0; k < 4; k++) for (const w of this.words) if (w.size >= 21 && w.age < w.life * 0.7 && Math.abs(w.y - y) < (w.size + size) * 0.75 && Math.abs(w.x - x) < 200) y = w.y + (w.size + size) * 0.8;
    }
    if (this.words.length > 9) this.words.shift();
    this.words.push({ x, y, s, col, size, life, vy, vx, rot, age: 0, sub, follow });
  }

  update(dt, scroll = 0) {
    this.trauma = Math.max(0, this.trauma - T.shakeDecayPerSec * dt);
    this.kick *= Math.exp(-14 * dt);
    let j = 0;
    for (const p of this.parts) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const d = p.drag ? Math.exp(-p.drag * dt) : 1;
      p.vx *= d; p.vy = p.vy * d + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.k === 'shard' && p.y > T.skyU - 4 && p.vy > 0) { p.y = T.skyU - 4; p.vy *= -0.35; p.vx *= 0.6; p.vr *= 0.5; }
      this.parts[j++] = p;
    }
    this.parts.length = j;
    for (const w of this.words) { w.age += dt; w.y += w.vy * dt * Math.max(0, 1 - w.age / w.life); w.x += (w.vx + scroll * w.follow) * dt; }
    this.words = this.words.filter(w => w.age < w.life);
  }

  draw(c, camX, front) {
    for (const p of this.parts) {
      if (!!p.front !== front) continue;
      const u = p.age / p.life, x = p.x - camX, y = p.y;
      switch (p.k) {
        case 'puff': {
          const e = 1 - (1 - Math.min(1, u * 1.6)) ** 3, shrink = u > 0.55 ? 1 - ((u - 0.55) / 0.45) ** 1.5 * 0.85 : 1;
          const s = p.size * (0.6 + (p.grow - 0.6) * e) * 2.2 * shrink;
          c.globalAlpha = p.a * (u < 0.6 ? 1 : 1 - (u - 0.6) * 2.2);
          c.save(); c.translate(x, y); c.rotate(p.rot); c.drawImage(p.spr, -s / 2, -s / 2, s, s); c.restore();
          break;
        }
        case 'fire': {
          const s = p.size * (1.1 + Math.sin(Math.min(1, u * 1.4) * Math.PI) * 0.9) * (1 - u * 0.5) * 2.6;
          // solid cartoon core under a soft glow keeps fire readable on bright skies
          const k = u < 0.3 ? 0 : u < 0.65 ? 1 : 2;
          c.globalAlpha = (1 - u) * 0.9;
          c.drawImage(glow()[k], x - s * 0.75, y - s * 0.75, s * 1.5, s * 1.5);
          c.globalAlpha = Math.min(1, (1 - u) * 1.6);
          circle(c, x, y, s * 0.3); c.fillStyle = FIRE[k][0]; c.fill();
          circle(c, x + s * 0.05, y - s * 0.04, s * 0.17); c.fillStyle = FIRE[k][2]; c.fill();
          break;
        }
        case 'ring': {
          const e = 1 - (1 - u) ** 3;
          circle(c, x, y, p.size + (p.grow - p.size) * e);
          c.strokeStyle = p.col + (1 - u) * 0.9 + ')'; c.lineWidth = p.w * (1 - u) + 0.5; c.stroke();
          break;
        }
        case 'burst': {
          const s = p.size * (0.6 + u * 0.6);
          c.globalAlpha = 1 - u * u;
          star(c, x, y, s * 0.5, s, 11, p.rot); fillStroke(c, p.col, 4);
          star(c, x, y, s * 0.3, s * 0.6, 9, p.rot + 0.3); c.fillStyle = '#fffbe0'; c.fill();
          break;
        }
        case 'streak': {
          const sp = Math.hypot(p.vx, p.vy) || 1;
          c.globalAlpha = 1 - u;
          line(c, x, y, x - (p.vx / sp) * p.size, y - (p.vy / sp) * p.size, 4 * (1 - u) + 1, p.col);
          break;
        }
        case 'feather': {
          c.globalAlpha = u > 0.7 ? (1 - u) / 0.3 : 1;
          c.save(); c.translate(x + Math.sin(p.age * 8 + p.ph) * 6, y); c.rotate(p.rot + Math.sin(p.age * 6) * 0.6);
          ellipse(c, 0, 0, p.size, p.size * 0.42); fillStroke(c, p.col, 2);
          line(c, -p.size, 0, p.size * 0.7, 0, 1.3, 'rgba(43,26,46,0.5)');
          c.restore();
          break;
        }
        case 'shard': {
          c.globalAlpha = u > 0.75 ? (1 - u) / 0.25 : 1;
          c.save(); c.translate(x, y); c.rotate(p.rot);
          const s = p.size; poly(c, [-s, -s * 0.6, s * 0.8, -s * 0.8, s, s * 0.5, -s * 0.5, s * 0.8]); fillStroke(c, p.col, 2.5);
          c.restore();
          break;
        }
        case 'spark':
          c.globalAlpha = 1 - u * u;
          star(c, x, y, p.size * 0.35, p.size * (1.3 - u * 0.6), 4, p.rot); c.fillStyle = p.col; c.fill();
          break;
        case 'confetti':
          c.globalAlpha = u > 0.8 ? (1 - u) / 0.2 : 1;
          c.save(); c.translate(x, y); c.rotate(p.rot); c.fillStyle = p.col; c.fillRect(-p.size / 2, -p.size / 4, p.size, (p.size / 2) * (0.4 + Math.abs(Math.sin(p.age * 10)))); c.restore();
          break;
        case 'stink': {
          c.globalAlpha = Math.sin(u * Math.PI);
          c.beginPath();
          for (let i = 0; i <= 8; i++) c.lineTo(x + Math.sin(i * 1.1 + p.age * 10 + p.ph) * 4, y - i * 3.4);
          c.lineCap = 'round'; c.strokeStyle = 'rgba(70,90,20,0.6)'; c.lineWidth = 6; c.stroke();
          c.strokeStyle = '#c9ec5a'; c.lineWidth = 3; c.stroke();
          break;
        }
      }
      c.globalAlpha = 1;
    }
  }

  drawWords(c, camX, viewW) {
    for (const w of this.words) {
      const u = w.age / w.life;
      const s = u < 0.25 ? easeOutBack(clamp(u / 0.25)) : 1;
      c.save();
      c.globalAlpha = u > 0.7 ? clamp((1 - u) / 0.3) : 1;
      const half = Math.min(viewW / 2, w.s.length * w.size * 0.3 + 10);
      c.translate(clamp(w.x - camX, half, viewW - half), Math.max(w.y, 40));
      c.rotate(w.rot); c.scale(s, s);
      text(c, w.s, 0, 0, w.size, w.col, { shadow: w.size * 0.12 });
      if (w.sub) text(c, w.sub, 0, w.size * 0.85, w.size * 0.62, '#fff');
      c.restore();
    }
  }
}
