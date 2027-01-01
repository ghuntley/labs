// Full-screen set pieces drawn through the same renderer: title, visions,
// the airship flight, the time tunnel and the epilogue.
import { Pix, mix, noise, hash, rng } from './pix.js';
import { sprite, misc, glowSprite } from './art.js';
import { PAL, explosion } from './fx.js';
import { clamp, easeOut, easeIn } from './tuning.js';
import { cloudBand } from './skies.js';

const blank = document.createElement('canvas'); blank.width = blank.height = 1;
const EMPTY = { map: { amb: [1, 1, 1] }, ground: blank, W: 0, H: 0, water: [], props: [], lights: [], emitters: [], th: {} };
const cache = {};
const once = (k, f) => (cache[k] ??= f());
const R = Math.random;

function ledge(w, h, dark, rim, grass) {
  return once('ledge' + w + dark, () => {
    const p = new Pix(w, h);
    for (let x = 0; x < w; x++) {
      const u = x / w, top = Math.floor(8 + u * u * 10 + noise(x / 9, 1, 3) * 4 + (u > 0.8 ? (u - 0.8) * 200 : 0));
      for (let y = top; y < h; y++) {
        const d = y - top, n = noise(x / 7, y / 5, 2);
        p.px(x, y, d < 1 ? rim : d < 5 + n * 3 ? grass : mix(dark, '#000000', clamp(d / h + (n - 0.5) * 0.4)));
      }
      if (hash(x, 3) < 0.3 && top < h) p.vl(x, top - 1 - ((hash(x, 4) * 3) | 0), 3, grass);
    }
    return p.canvas();
  });
}
function city(w) {
  return once('city', () => {
    const h = 90, p = new Pix(w, h), r = rng(5);
    for (let x = 0; x < w;) {
      const bw = 10 + ((r() * 22) | 0), bh = 18 + ((r() * 50) | 0), y = h - bh;
      p.rect(x, y, bw, bh, '#160810');
      if (r() < 0.5) p.poly([x - 1, y, x + bw / 2, y - 8 - r() * 14, x + bw + 1, y], '#160810');
      if (r() < 0.2) p.rect(x + bw / 2, y - 24, 2, 24, '#160810');
      for (let j = y + 4; j < h - 4; j += 6) for (let i = x + 3; i < x + bw - 3; i += 5) if (r() < 0.35) p.rect(i, j, 2, 3, r() < 0.5 ? '#ffb050' : '#ff7030');
      x += bw + ((r() * 4) | 0);
    }
    return p.canvas();
  });
}
function clockFace(g, x, y, r, t, a = 0.5, col = '#ffe0a0') {
  g.save(); g.globalAlpha = a; g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1;
  for (const k of [1, 0.94, 0.7]) { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.stroke(); }
  for (let i = 0; i < 60; i++) { const an = (i / 60) * 6.2832, l = i % 5 ? 0.03 : 0.1; g.lineWidth = i % 5 ? 1 : 2; g.beginPath(); g.moveTo(x + Math.cos(an) * r * 0.93, y + Math.sin(an) * r * 0.93); g.lineTo(x + Math.cos(an) * r * (0.93 - l), y + Math.sin(an) * r * (0.93 - l)); g.stroke(); }
  for (let i = 0; i < 12; i++) { const an = (i / 12) * 6.2832 + t * 0.05; g.fillRect(Math.round(x + Math.cos(an) * r * 0.76) - 1, Math.round(y + Math.sin(an) * r * 0.76) - 1, 3, 3); }
  const hand = (an, l, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(x - Math.cos(an) * r * 0.1, y - Math.sin(an) * r * 0.1); g.lineTo(x + Math.cos(an) * r * l, y + Math.sin(an) * r * l); g.stroke(); };
  hand(t * 0.4 - 1.57, 0.8, 1.5); hand(t * 0.05 + 1, 0.55, 3);
  g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
  g.restore();
}
const glow = (g, c, x, y, r, a = 1) => { const o = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(glowSprite(c), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = o; };
const put = (g, s, x, y, k = 1) => g.drawImage(s.c, Math.round(x - s.ax * k), Math.round(y - s.ay * k), Math.round(s.w * k), Math.round(s.h * k));

export class Cinema {
  constructor(game, kind, o = {}) { this.g = game; this.kind = kind; this.o = o; this.t = 0; this.fx = game.fx; this.bits = []; this.fx.clear(); }
  update(dt) {
    this.t += dt;
    const { vw: W, vh: H } = this.g.r, fx = this.fx;
    if (this.kind === 'title') {
      if (R() < dt * 6) fx.p({ x: R() * W, y: H + 5, vx: 4 + R() * 8, vy: -10 - R() * 16, life: 14, s: 1.5, s1: 1, c: R() < 0.5 ? '#ffc070' : '#ff9060', k: R() < 0.3 ? 'glow' : undefined, wob: R() * 6, a: 0.8 });
      if (R() < dt * 0.25) this.bits.push({ x: R() * W * 0.8, y: R() * H * 0.3, t: 0 });
    }
    if (this.kind === 'doom') {
      if (this.t > 1.2 && R() < dt * 5) {
        const x0 = W / 2 + (R() - 0.5) * 80, y0 = H * 0.5, x1 = R() * W, y1 = H - 10 - R() * 30;
        const b = { x0, y0, x1, y1, t: 0 }; this.bits.push(b);
        fx.after(0.7, () => { explosion(fx, x1, y1, PAL.fire, 1); fx.shake(0.25); if (R() < 0.3) this.g.sfx('boom', { vol: 0.35 }); });
      }
    }
    if (this.kind === 'flight' && R() < dt * 30) { const [x, y] = this.shipPos(); fx.p({ x: x - 60, y: y - 22 + (R() - 0.5) * 6, vx: -120, vy: (R() - 0.5) * 10, life: 0.8, s: 3, s1: 0, c: this.t > 3 ? '#80e0ff' : '#ffe0b0' }); }
    if (this.kind === 'flight' && this.t > 3.2 && !this.warped) { this.warped = true; this.g.sfx('warp'); fx.flash('#c0f0ff', 0.7, 0.8); }
    if (this.kind === 'ending' && R() < dt * 8) fx.p({ x: R() * W, y: H, vx: 10, vy: -15 - R() * 15, life: 12, s: 1.5, s1: 1, c: '#fff0b0', k: 'spark', wob: R() * 6 });
    for (const b of this.bits) b.t += dt;
    this.bits = this.bits.filter(b => b.t < 0.8);
  }
  shipPos() {
    const { vw: W, vh: H } = this.g.r, t = this.t;
    const x = t < 3.4 ? -100 + (W * 0.45 + 100) * easeOut(clamp(t / 2.6)) : W * 0.45 + easeIn(clamp((t - 3.4) / 1.2)) * (W + 200);
    return [x, H * 0.62 + Math.sin(t * 1.8) * 5];
  }
  tunnel(g, W, H, t, k = 1) {
    g.globalAlpha = k; g.fillStyle = '#07051a'; g.fillRect(0, 0, W + 2, H + 2);
    g.globalCompositeOperation = 'lighter';
    const cx = W / 2, cy = H / 2, M = Math.hypot(W, H) * 0.6;
    for (let i = 0; i < 14; i++) {
      const z = ((i / 14 + t * 0.6) % 1), r = 4 + z * z * z * M;
      g.globalAlpha = k * Math.min(1, z * 3) * (1 - z * 0.6) * 0.55; g.strokeStyle = ['#50c0ff', '#9060ff', '#ffd070', '#60ffd0'][i % 4]; g.lineWidth = 1 + z * 3;
      g.beginPath();
      for (let j = 0; j <= 24; j++) { const a = (j / 24) * 6.2832 + t * 0.8 + i * 0.3; g.lineTo(cx + Math.cos(a) * r + Math.sin(t + i) * 6 * (1 - z), cy + Math.sin(a) * r * 0.8); }
      g.stroke();
    }
    for (let i = 0; i < 70; i++) {
      const a = hash(i, 1) * 6.2832, z = (hash(i, 2) + t * (0.6 + hash(i, 3))) % 1, r0 = z * z * M, r1 = r0 + 6 + z * 50;
      g.globalAlpha = k * z; g.strokeStyle = '#e0f4ff'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    glow(g, '#a0d8ff', cx, cy, 60 + Math.sin(t * 8) * 8, k);
  }
  view() {
    const r = this.g.r, W = r.vw, H = r.vh, t = this.t, v = { scene: EMPTY, cam: { x: 0, y: 0 }, actors: [], fx: this.fx, mood: {}, amb: [1, 1, 1] };
    const heroes = this.o.heroes ?? ['lyra', 'tam', 'bram', 'isolde', 'hob'];
    switch (this.kind) {
      case 'title': {
        v.mood.sky = 'title';
        v.mid = g => {
          const wideV = W > H, cx = wideV && !this.o.center ? W * 0.36 : W / 2, cy = wideV ? H * 0.4 : H * 0.3, cr = Math.min(W, H) * (wideV ? 0.36 : 0.42);
          for (const [k, x, y, s] of [['gear3', -0.9, 0.5, 0.1], ['gear', 0.95, -0.45, -0.16], ['gear2', 1.15, 0.1, 0.25]]) { const m = misc(k); g.save(); g.globalAlpha = 0.18; g.translate(cx + x * cr, cy + y * cr); g.rotate(t * s); g.drawImage(m.c, -m.w / 2, -m.h / 2); g.restore(); }
          glow(g, '#ffb070', cx, cy, cr * 1.3, 0.25);
          clockFace(g, cx, cy, cr, t, 0.28);
          g.globalCompositeOperation = 'lighter';
          for (const b of this.bits) { const x = b.x + b.t * 160, y = b.y + b.t * 60; g.globalAlpha = 1 - b.t / 0.8; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 24, y - 9); g.stroke(); }
          g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
          const ship = misc('ship'), sx = ((t * 9 + W * 0.6) % (W + 300)) - 150;
          g.globalAlpha = 0.75; put(g, ship, sx, H * (wideV ? 0.16 : 0.1) + Math.sin(t) * 3, 0.35); g.globalAlpha = 1;
          // the party on a cliff, watching the dawn
          const lw = Math.min(300, Math.round(W * 0.6)), L = ledge(lw, 70, '#1a1430', '#f0a070', '#3a2a50');
          g.drawImage(L, 0, H - 52);
          const n = W < 320 ? 3 : 5;
          ['hob', 'isolde', 'bram', 'tam', 'lyra'].slice(5 - n).forEach((id, i) => {
            const x = lw * 0.74 - (n - 1 - i) * 21, u = x / lw, y = H - 52 + 8 + u * u * 10 + 4;
            put(g, sprite(id, 3, 'idle', Math.floor(t * 1.5 + i) % 2), x, y);
          });
        };
        break;
      }
      case 'doom': {
        v.mood = { sky: 'doom', weather: 'embers' };
        v.mid = g => {
          const s = sprite('m:b_shell', 3, 'idle', Math.floor(t * 4) % 4), rise_ = easeOut(clamp(t / 3));
          const k = Math.min(1, (H * 0.78 - 56) / s.h), rest = Math.max(52 + s.h * k, Math.min(H * 0.72, H - 60)), y = H + s.h + (rest - H - s.h) * rise_;
          glow(g, '#ff5020', W / 2, y - 70, 180, 0.7);
          put(g, s, W / 2, y, k);
          const rc = sprite('rictus', 0, 'cheer', Math.floor(t * 4) % 2);
          if (t > 2) { const ry = Math.max(46, y - s.h * k + 10) + Math.sin(t * 3) * 2; glow(g, '#ff40a0', W / 2, ry - 16, 34, 0.9 * clamp(t - 2)); g.globalAlpha = clamp(t - 2); put(g, rc, W / 2, ry); g.globalAlpha = 1; }
          r.tileX(g, city(640), t * 3, H - 80);
          g.globalCompositeOperation = 'lighter';
          for (const b of this.bits) { const u = clamp(b.t / 0.7); if (u >= 1) continue; const x = b.x0 + (b.x1 - b.x0) * u, yy = b.y0 + (b.y1 - b.y0) * u - Math.sin(u * 3.14) * 90; glow(g, '#ff8030', x, yy, 12); g.fillStyle = '#fff0c0'; g.fillRect(x - 1, yy - 1, 3, 3); }
          g.globalCompositeOperation = 'source-over';
          glow(g, '#ff4010', W / 2, H + 20, W * 0.7, 0.5);
        };
        v.over = g => { g.fillStyle = 'rgba(0,20,10,0.18)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1); g.fillStyle = 'rgba(120,255,180,0.06)'; g.fillRect(0, (t * 60) % H, W, 14); };
        break;
      }
      case 'flight': {
        v.mood.sky = 'dawn'; v.cam = { x: 0, y: 0 };
        const near = once('near', () => cloudBand('dawn', 640, 110, 21, 0.9).canvas());
        v.mid = g => {
          r.tileX(g, r.sky('dawn').c2, t * 90, H * 0.35, 0.6);
          const [x, y] = this.shipPos();
          if (t > 2.4) { const k = clamp((t - 2.4) / 1); glow(g, '#60c0ff', W * 0.85, H * 0.45, 120 * k); clockFace(g, W * 0.85, H * 0.45, 70 * k + 1, t * 10, 0.8 * k, '#c0f0ff'); }
          put(g, misc('ship'), x, y, W < 320 ? 0.7 : 0.8);
          r.tileX(g, near, t * 220, H - 70);
          if (t > 4.2) this.tunnel(g, W, H, t, clamp((t - 4.2) / 0.5));
        };
        break;
      }
      case 'warp': {
        v.mid = g => {
          this.tunnel(g, W, H, t);
          clockFace(g, W / 2, H / 2, Math.min(W, H) * 0.3, t * (this.o.back ? -30 : 30), 0.6, '#e0f8ff');
          heroes.forEach((id, i) => { const a = t * 2 + (i / heroes.length) * 6.28; put(g, sprite(id, Math.floor(t * 8 + i) % 4, 'hurt', 0), W / 2 + Math.cos(a) * 34, H / 2 + 16 + Math.sin(a) * 22); });
        };
        break;
      }
      case 'ending': {
        const sad = this.o.sad;
        v.mood = { sky: sad ? 'dusk' : 'ending', weather: sad ? 'ash' : 'petals', rays: !sad };
        v.mid = g => {
          const sx = ((t * 14 + 260) % (W + 400)) - 150; put(g, misc('ship'), sx, H * 0.3 + Math.sin(t) * 4, 0.5);
          const lw = Math.min(300, W), L = ledge(lw, 70, sad ? '#2a1420' : '#3a4a40', sad ? '#e08050' : '#e8f0a0', sad ? '#5a2a30' : '#5a9a50');
          g.drawImage(L, 0, H - 56);
          heroes.forEach((id, i) => { const x = lw * 0.72 - i * 20, u = x / lw; put(g, sprite(id, 3, !sad && Math.floor(t / 3 + i) % 4 === 0 ? 'cheer' : 'idle', Math.floor(t * 2 + i) % 2), x, H - 56 + 12 + u * u * 10); });
        };
        break;
      }
    }
    return v;
  }
}
