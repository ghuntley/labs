import { T, biomes, clamp, pads } from './tuning.js';
import { COLS, ROWS, movers } from './world.js';

const cars = ['#f25c54', '#f4d35e', '#4cc9f0', '#90be6d', '#f4a261', '#c77dff'];

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camY = 0;
    this.shake = 0;
    this.flash = 0;
    this.trauma = 0;
  }
  resize() {
    const dpr = Math.min(T.maxDpr, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const scale = Math.min(dpr, Math.sqrt(T.pixelBudget / Math.max(1, w * h)));
    this.canvas.width = Math.max(1, Math.round(w * scale));
    this.canvas.height = Math.max(1, Math.round(h * scale));
    this.w = w; this.h = h; this.s = scale;
  }
  cell() {
    return Math.min(this.w / (COLS + 0.6), this.h / 11.2);
  }
  origin(game) {
    const cell = this.cell();
    const target = clamp(game.player.y - 3.4, 0, ROWS - 8);
    this.camY += (target - this.camY) * 0.12;
    return {
      cell,
      ox: (this.w - COLS * cell) / 2,
      oy: this.h - cell * 1.3 + this.camY * cell,
    };
  }
  xy(game, x, y) {
    const { cell, ox, oy } = this.layout;
    return { x: ox + (x + 0.5) * cell, y: oy - (y + 0.5) * cell, cell };
  }
  bump(trauma, flash) {
    this.trauma = Math.min(1, this.trauma + trauma);
    this.flash = Math.max(this.flash, flash);
  }
  draw(game, peers, prefs, title) {
    const ctx = this.ctx;
    ctx.setTransform(this.s, 0, 0, this.s, 0, 0);
    this.layout = this.origin(game);
    const biome = biomes[game.biome % biomes.length];
    this.trauma = Math.max(0, this.trauma - 0.035);
    const shake = prefs.shake * this.trauma * this.trauma * T.shakePx;
    ctx.save();
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.fillStyle = biome.sky;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.fillStyle = biome.bank;
    ctx.fillRect(0, this.h * 0.72, this.w, this.h * 0.28);
    this.skyBits(game, biome);
    this.lanes(game, biome);
    this.flies(game);
    this.movers(game);
    if (!title) {
      for (const r of game.rivals) if (r.alive) this.frog(game, r.x, r.y, 0, 0, '#6fbf73', r.name, false);
      for (const peer of peers.values()) {
        const s = peer.state;
        this.frog(game, s.x / 100, s.y / 100, s.f, s.a, '#f0c14a', peer.name, false);
      }
      const p = game.player;
      const hopLift = p.hopT > 0 ? Math.sin((1 - p.hopT / p.hopDur) * Math.PI) * (p.leaping ? T.leapHeightCells : T.hopHeightCells) : 0;
      this.frog(game, p.x, p.y + hopLift, p.facing, p.tongueT > 0 ? 3 : 0, p.alive ? '#3dcc5a' : '#8aa08a', '', true, p);
    }
    ctx.restore();
    if (this.flash > 0 && prefs.flash > 0) {
      ctx.fillStyle = `rgba(255,255,230,${this.flash * prefs.flash * T.flashAlpha})`;
      ctx.fillRect(0, 0, this.w, this.h);
      this.flash = Math.max(0, this.flash - 0.08);
    }
  }
  skyBits(game, biome) {
    const ctx = this.ctx;
    ctx.fillStyle = biome.accent + '55';
    for (let i = 0; i < 8; i++) {
      const x = ((i * 97 + game.t * 12) % (this.w + 40)) - 20;
      const y = 30 + (i * 37) % 90;
      ctx.beginPath(); ctx.ellipse(x, y, 28, 10, 0, 0, 6.28); ctx.fill();
    }
    ctx.fillStyle = biome.bank;
    ctx.beginPath();
    ctx.moveTo(0, this.h * 0.42);
    for (let x = 0; x <= this.w; x += 24) ctx.lineTo(x, this.h * 0.38 + Math.sin(x * 0.02) * 10);
    ctx.lineTo(this.w, this.h); ctx.lineTo(0, this.h); ctx.fill();
    for (let i = 0; i < 7; i++) {
      const x = 20 + i * (this.w / 7);
      ctx.fillStyle = '#2f6a34';
      ctx.fillRect(x, this.h * 0.34, 6, 28);
      ctx.fillStyle = '#3f8a44';
      ctx.beginPath(); ctx.arc(x + 3, this.h * 0.33, 14, 0, 6.28); ctx.fill();
    }
  }
  lanes(game, biome) {
    const ctx = this.ctx;
    for (let y = 0; y < ROWS; y++) {
      const lane = game.course.lanes[y];
      const a = this.xy(game, -0.4, y), b = this.xy(game, COLS - 0.6, y);
      const top = Math.min(a.y, b.y) - a.cell * 0.5;
      ctx.fillStyle = lane.kind === 'road' || lane.kind === 'rail' ? biome.road
        : lane.kind === 'river' ? biome.water : biome.bank;
      ctx.fillRect(0, top, this.w, a.cell);
      if (lane.kind === 'road') {
        ctx.strokeStyle = '#f2e6b055'; ctx.setLineDash([10, 12]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, top + a.cell / 2); ctx.lineTo(this.w, top + a.cell / 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      if (lane.kind === 'river') {
        ctx.strokeStyle = '#ffffff33'; ctx.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
          const yy = top + 8 + i * 6;
          ctx.beginPath();
          for (let x = 0; x < this.w; x += 12) ctx.lineTo(x, yy + Math.sin(game.t * 2 + x * 0.04 + i) * 2);
          ctx.stroke();
        }
      }
      if (lane.kind === 'rail') {
        ctx.strokeStyle = '#d9c7a0'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, top + a.cell * 0.35); ctx.lineTo(this.w, top + a.cell * 0.35); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, top + a.cell * 0.65); ctx.lineTo(this.w, top + a.cell * 0.65); ctx.stroke();
        const warn = movers(game.course, game.t).find(m => m.kind === 'train')?.warning;
        ctx.fillStyle = warn && Math.floor(game.t * 8) % 2 ? '#ff3b3b' : '#5a2020';
        ctx.beginPath(); ctx.arc(18, top + 12, 6, 0, 6.28); ctx.fill();
      }
      if (lane.kind === 'goal') {
        for (const px of pads) {
          const p = this.xy(game, px, y);
          ctx.fillStyle = '#2f9e57';
          ctx.beginPath(); ctx.ellipse(p.x, p.y, p.cell * 0.38, p.cell * 0.28, 0, 0, 6.28); ctx.fill();
          ctx.fillStyle = '#f7d56a';
          ctx.beginPath(); ctx.arc(p.x, p.y - 2, 4, 0, 6.28); ctx.fill();
        }
      }
    }
  }
  flies(game) {
    const ctx = this.ctx;
    game.course.flies.forEach((f, i) => {
      if (game.player.eaten.has(i)) return;
      const p = this.xy(game, f.x, f.y + Math.sin(game.t * 6 + f.bob) * 0.08);
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 3.2, 2.2, 0, 0, 6.28); ctx.fill();
      ctx.fillStyle = '#cde7ffaa';
      ctx.beginPath(); ctx.ellipse(p.x - 3, p.y - 2, 3, 1.6, -0.5, 0, 6.28); ctx.fill();
      ctx.beginPath(); ctx.ellipse(p.x + 3, p.y - 2, 3, 1.6, 0.5, 0, 6.28); ctx.fill();
    });
  }
  movers(game) {
    const ctx = this.ctx;
    for (const m of movers(game.course, game.t)) {
      if (m.kind === 'train' && !m.passing) continue;
      const p = this.xy(game, m.x + m.len / 2, m.y);
      const w = m.len * p.cell * 0.92, h = p.cell * 0.62;
      if (m.kind === 'log') {
        ctx.fillStyle = '#8a5a32';
        round(ctx, p.x - w / 2, p.y - h / 2, w, h, 8); ctx.fill();
        ctx.strokeStyle = '#5c3a20'; ctx.stroke();
      } else if (m.kind === 'turtle') {
        ctx.globalAlpha = m.dive ? 0.28 : 1;
        ctx.fillStyle = '#3d8b62';
        ctx.beginPath(); ctx.ellipse(p.x, p.y, w / 2, h / 2, 0, 0, 6.28); ctx.fill();
        ctx.fillStyle = '#d9f0c2';
        ctx.beginPath(); ctx.arc(p.x + (m.dir > 0 ? w / 3 : -w / 3), p.y, 4, 0, 6.28); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (m.kind === 'train') {
        ctx.fillStyle = '#c44536';
        round(ctx, p.x - w / 2, p.y - h / 2, w, h, 6); ctx.fill();
        ctx.fillStyle = '#ffe08a';
        ctx.fillRect(p.x - w / 2 + 6, p.y - 4, 10, 8);
      } else {
        ctx.fillStyle = cars[m.hue % cars.length];
        round(ctx, p.x - w / 2, p.y - h / 2, w, h * 0.9, 7); ctx.fill();
        ctx.fillStyle = '#d7f1ff';
        ctx.fillRect(p.x - w * 0.18, p.y - h * 0.28, w * 0.36, h * 0.32);
        ctx.fillStyle = '#1b1b1b';
        ctx.beginPath(); ctx.arc(p.x - w * 0.28, p.y + h * 0.32, 4, 0, 6.28); ctx.fill();
        ctx.beginPath(); ctx.arc(p.x + w * 0.28, p.y + h * 0.32, 4, 0, 6.28); ctx.fill();
        if (game.biome % biomes.length === 4 || game.biome % biomes.length === 1) {
          ctx.fillStyle = '#fff6c2aa';
          ctx.beginPath();
          ctx.moveTo(p.x + (m.dir > 0 ? w / 2 : -w / 2), p.y);
          ctx.lineTo(p.x + (m.dir > 0 ? w / 2 + 18 : -w / 2 - 18), p.y - 8);
          ctx.lineTo(p.x + (m.dir > 0 ? w / 2 + 18 : -w / 2 - 18), p.y + 8);
          ctx.fill();
        }
      }
    }
  }
  frog(game, x, y, facing, action, colour, label, hero, p) {
    const ctx = this.ctx;
    const pos = this.xy(game, x, y);
    const s = pos.cell * (hero ? 0.52 : 0.4);
    const squash = hero && p ? 1 + p.squash : 1;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(1 / squash, squash);
    if (hero && p && !p.alive) ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#0003';
    ctx.beginPath(); ctx.ellipse(0, s * 0.55, s * 0.9, s * 0.28, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.ellipse(0, 2, s, s * 0.82, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#d8ffb0';
    ctx.beginPath(); ctx.ellipse(0, s * 0.18, s * 0.55, s * 0.38, 0, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#1f6b32';
    ctx.beginPath(); ctx.ellipse(-s * 0.7, s * 0.45, s * 0.38, s * 0.22, -0.4, 0, 6.28); ctx.fill();
    ctx.beginPath(); ctx.ellipse(s * 0.7, s * 0.45, s * 0.38, s * 0.22, 0.4, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-s * 0.32, -s * 0.35, s * 0.28, 0, 6.28); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.32, -s * 0.35, s * 0.28, 0, 6.28); ctx.fill();
    ctx.fillStyle = '#142016';
    const look = facing === 1 ? 2 : facing === 3 ? -2 : 0;
    ctx.beginPath(); ctx.arc(-s * 0.32 + look, -s * 0.35, s * 0.12, 0, 6.28); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.32 + look, -s * 0.35, s * 0.12, 0, 6.28); ctx.fill();
    if (action === 3) {
      ctx.strokeStyle = '#e85d75'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 2.1); ctx.stroke();
    }
    if (hero && p?.charging) {
      ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, s * 1.25, -1.2, -1.2 + (p.charge / T.leapChargeMaxSec) * 4); ctx.stroke();
    }
    ctx.restore();
    if (label) {
      ctx.fillStyle = '#fff8e0';
      ctx.font = '700 11px Barlow, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, pos.x, pos.y - s - 8);
    }
  }
}

function round(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
