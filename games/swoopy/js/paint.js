// Canvas-painted textures: foliage cards and shop signage.
import { THREE } from './kit.js';
import { rng } from './course.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 2x2 atlas of foliage clusters, painted in greys so vertex colour tints them.
export const LEAF = { broad: [0, 0.5, 0.5, 1], gum: [0.5, 0.5, 1, 1], bloom: [0, 0, 0.5, 0.5], frond: [0.5, 0, 1, 0.5] };
export function leafAtlas() {
  const S = 256, [c, g] = canvas(S * 2, S * 2), r = rng(7);
  const grey = v => `rgb(${v},${v},${v})`;
  const leaf = (x, y, len, wid, a, v) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = grey(v);
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -wid, len, 0); g.quadraticCurveTo(len * 0.5, wid, 0, 0); g.fill();
    g.strokeStyle = grey(Math.max(0, v - 40)); g.lineWidth = 1.5; g.beginPath(); g.moveTo(2, 0); g.lineTo(len * 0.85, 0); g.stroke();
    g.restore();
  };
  // broad leaves
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 70, v = 150 + Math.floor(105 * (i / 46));
    leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 34 + r() * 18, 15 + r() * 6, a + (r() - 0.5) * 1.4, v);
  }
  // gum leaves: long drooping blades
  g.save(); g.translate(S, 0);
  for (let i = 0; i < 60; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 72, v = 150 + Math.floor(105 * (i / 60));
    leaf(128 + Math.cos(a) * d, 110 + Math.sin(a) * d * 0.8, 44 + r() * 22, 8 + r() * 3, Math.PI / 2 + (r() - 0.5) * 1.8, v);
  }
  g.restore();
  // blossom clusters
  g.save(); g.translate(0, S);
  for (let i = 0; i < 16; i++) { const a = r() * 6.283, d = r() * 70; leaf(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 36, 12, a, 150); }
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 100, v = 170 + Math.floor(85 * (i / 150));
    g.fillStyle = grey(v); g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 6 + r() * 7, 0, 7); g.fill();
  }
  g.restore();
  // palm frond along x
  g.save(); g.translate(S, S);
  for (let i = 0; i < 26; i++) {
    const u = i / 26, x = 8 + u * 236, len = 110 * Math.sin(Math.PI * (0.15 + u * 0.85)) + 10;
    for (const s of [-1, 1]) leaf(x, 128, Math.min(len, 120), 7, s * (1.15 - u * 0.6), 190 + Math.floor(r() * 60));
  }
  g.strokeStyle = grey(230); g.lineWidth = 6; g.beginPath(); g.moveTo(4, 128); g.lineTo(250, 128); g.stroke();
  g.restore();
  const t = tex(c);
  return t;
}

// Shelf-packed sign atlas.
export class Signs {
  constructor(size = 2048) {
    [this.c, this.g] = canvas(size, size);
    this.size = size; this.x = 0; this.y = 0; this.row = 0;
    this.g.fillStyle = '#888'; this.g.fillRect(0, 0, size, size);
  }
  add(w, h, draw) {
    const pad = 6;
    if (this.x + w + pad > this.size) { this.x = 0; this.y += this.row + pad; this.row = 0; }
    const x = this.x + pad / 2, y = this.y + pad / 2;
    this.x += w + pad; this.row = Math.max(this.row, h);
    const g = this.g;
    g.save(); g.beginPath(); g.rect(x - 2, y - 2, w + 4, h + 4); g.clip(); g.translate(x, y); draw(g, w, h); g.restore();
    const S = this.size;
    return [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];
  }
  label(w, h, text, { bg = '#fff', fg = '#222', font = 'Lilita', size = 0.62, border, sub, subFg, stripe } = {}) {
    return this.add(w, h, (g) => {
      g.fillStyle = bg; g.fillRect(-3, -3, w + 6, h + 6);
      if (stripe) { g.fillStyle = stripe; g.fillRect(0, h * 0.82, w, h * 0.2); }
      if (border) { g.strokeStyle = border; g.lineWidth = h * 0.07; g.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12); }
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      let px = h * size * (sub ? 0.78 : 1);
      const set = () => { g.font = font === 'Lilita' ? `${px}px Lilita, Impact, sans-serif` : `900 ${px}px Nunito, Arial, sans-serif`; };
      set();
      const mw = g.measureText(text).width;
      if (mw > w * 0.9) { px *= (w * 0.9) / mw; set(); }
      g.fillText(text, w / 2, sub ? h * 0.4 : h * 0.54);
      if (sub) { g.fillStyle = subFg || fg; g.font = `900 ${h * 0.17}px Nunito, Arial, sans-serif`; g.fillText(sub, w / 2, h * 0.78, w * 0.9); }
    });
  }
  texture() { this.tex ??= tex(this.c); this.tex.needsUpdate = true; return this.tex; }
}

export function glowTexture() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return tex(c, false);
}
