// Hand-rolled 64x64 pixel textures. Alpha below 1 marks emissive texels in "lit" layers;
// for cutout layers alpha 0 is a hole. Layers are mostly greyscale so vertex colour tints them.
import { rng } from '../util.js';

export const TS = 64;
export const TEX = {};
const layers = [];

function layer(name, fn, mode = 'solid') {
  const c = document.createElement('canvas'); c.width = c.height = TS;
  const g = c.getContext('2d', { willReadFrequently: true });
  const r = rng(layers.length * 977 + 13);
  const api = {
    g, r,
    fill(col, x = 0, y = 0, w = TS, h = TS) { g.fillStyle = col; g.fillRect(x, y, w, h); },
    px(col, x, y) { g.fillStyle = col; g.fillRect(x, y, 1, 1); },
    grey: v => { v = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${v},${v},${v})`; },
    noise(base, amp, x = 0, y = 0, w = TS, h = TS, cell = 1) {
      for (let j = 0; j < h; j += cell) for (let i = 0; i < w; i += cell) api.fill(api.grey(base + (r() - 0.5) * amp), x + i, y + j, cell, cell);
    },
    grain(amp, n = 900, x = 0, y = 0, w = TS, h = TS) {
      for (let i = 0; i < n; i++) { const v = r() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${(r() * amp).toFixed(3)})`; g.fillRect(x + ((r() * w) | 0), y + ((r() * h) | 0), 1 + ((r() * 2) | 0), 1); }
    },
    blotch(n, col, a, rmax = 10) {
      for (let i = 0; i < n; i++) {
        const cx = r() * TS, cy = r() * TS, rad = 2 + r() * rmax;
        g.fillStyle = col; g.globalAlpha = a;
        for (let k = 0; k < rad * rad * 1.5; k++) {
          const an = r() * 6.283, d = Math.sqrt(r()) * rad;
          g.fillRect(((cx + Math.cos(an) * d + TS) | 0) % TS, ((cy + Math.sin(an) * d * 0.8 + TS) | 0) % TS, 1, 1);
        }
      }
      g.globalAlpha = 1;
    },
    frame(col, x, y, w, h) { api.fill(col, x, y, w, 1); api.fill(col, x, y + h - 1, w, 1); api.fill(col, x, y, 1, h); api.fill(col, x + w - 1, y, 1, h); },
    bevel(x, y, w, h, base) { api.fill(api.grey(base), x, y, w, h); api.fill(api.grey(base + 35), x, y, w, 1); api.fill(api.grey(base + 20), x, y, 1, h); api.fill(api.grey(base - 60), x, y + h - 1, w, 1); api.fill(api.grey(base - 45), x + w - 1, y, 1, h); },
    glow: [], // rects that emit
    lit(col, x, y, w, h) { api.fill(col, x, y, w, h); api.glow.push([x, y, w, h]); },
  };
  fn(api);
  const d = g.getImageData(0, 0, TS, TS).data;
  const out = new Uint8Array(d);
  if (mode === 'cut') { for (let i = 3; i < out.length; i += 4) out[i] = out[i] > 110 ? 255 : 0; }
  else {
    // alpha encodes emission: 255 none, 128 full (0 reserved for cutouts)
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
    for (const [x, y, w, h, k = 1] of api.glow) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < TS && j < TS) out[(j * TS + i) * 4 + 3] = 255 - Math.round(120 * k);
  }
  TEX[name] = layers.length;
  layers.push(out);
}

export function buildTextures() {
  if (layers.length) return pack();
  layer('white', t => { t.fill('#fff'); });
  layer('noise', t => { t.noise(200, 40); t.blotch(6, '#000', 0.12); });
  layer('plate', t => {
    t.noise(170, 18, 0, 0, 64, 64, 2);
    for (const [x, y] of [[0, 0], [32, 0], [0, 32], [32, 32]]) {
      const b = 160 + t.r() * 25; t.bevel(x, y, 32, 32, b);
      for (const [i, j] of [[3, 3], [28, 3], [3, 28], [28, 28]]) { t.px(t.grey(90), x + i, y + j); t.px(t.grey(215), x + i, y + j - 1); }
    }
    t.grain(0.12, 1400); t.blotch(5, '#201810', 0.18, 9);
    for (let i = 0; i < 8; i++) t.fill('rgba(255,255,255,.12)', (t.r() * 60) | 0, (t.r() * 64) | 0, 3 + ((t.r() * 6) | 0), 1);
  });
  layer('tile', t => {
    for (let y = 0; y < 64; y += 16) for (let x = 0; x < 64; x += 16) { t.bevel(x, y, 16, 16, 165 + t.r() * 30 - ((x + y) / 16 % 2) * 12); }
    t.grain(0.1, 1200); t.blotch(6, '#100c08', 0.16, 10);
    for (let i = 0; i < 3; i++) { let x = (t.r() * 64) | 0, y = (t.r() * 64) | 0; for (let k = 0; k < 14; k++) { t.px(t.grey(80), x & 63, y & 63); x += t.r() < 0.6 ? 1 : 0; y += 1; } }
  });
  layer('grate', t => {
    t.fill(t.grey(40));
    for (let y = 0; y < 64; y += 4) { t.fill(t.grey(150), 0, y, 64, 2); t.fill(t.grey(190), 0, y, 64, 1); }
    for (let x = 0; x < 64; x += 16) { t.fill(t.grey(120), x, 0, 3, 64); t.fill(t.grey(175), x, 0, 1, 64); }
    t.fill(t.grey(110), 0, 0, 64, 3); t.fill(t.grey(70), 0, 31, 64, 2);
    t.grain(0.2, 900); t.blotch(4, '#3a1c08', 0.3, 8);
  });
  layer('concrete', t => {
    t.noise(165, 26, 0, 0, 64, 64, 2); t.grain(0.16, 2200);
    t.blotch(10, '#000', 0.13, 12); t.blotch(5, '#fff', 0.08, 8);
    t.fill(t.grey(95), 0, 0, 64, 1); t.fill(t.grey(95), 0, 0, 1, 64); t.fill(t.grey(190), 0, 1, 64, 1);
    for (let i = 0; i < 2; i++) { let x = (t.r() * 64) | 0, y = (t.r() * 64) | 0; for (let k = 0; k < 30; k++) { t.px(t.grey(85), x & 63, y & 63); x += t.r() < 0.5 ? 1 : (t.r() < 0.3 ? -1 : 0); y += t.r() < 0.7 ? 1 : 0; } }
  });
  layer('plank', t => {
    for (let y = 0; y < 64; y += 8) {
      const b = 130 + t.r() * 50; t.fill(t.grey(b), 0, y, 64, 8);
      for (let i = 0; i < 18; i++) t.fill(t.grey(b - 25 + t.r() * 40), (t.r() * 64) | 0, y + ((t.r() * 7) | 0), 4 + ((t.r() * 14) | 0), 1);
      t.fill(t.grey(45), 0, y + 7, 64, 1); t.fill(t.grey(b + 30), 0, y, 64, 1);
      const s = (t.r() * 60) | 0; t.fill(t.grey(50), s, y, 1, 8); t.px(t.grey(60), (s + 3) & 63, y + 3); t.px(t.grey(60), (s + 61) & 63, y + 4);
    }
    t.grain(0.12, 800);
  });
  layer('moss', t => {
    t.noise(120, 50, 0, 0, 64, 64, 2); t.blotch(16, '#000', 0.25, 8); t.blotch(14, '#fff', 0.18, 6);
    for (let i = 0; i < 260; i++) { const x = (t.r() * 64) | 0, y = (t.r() * 64) | 0; t.fill(t.grey(170 + t.r() * 80), x, y, 1, 2); t.px(t.grey(60), x, (y + 2) & 63); }
  });
  layer('marble', t => {
    t.noise(205, 10, 0, 0, 64, 64, 2);
    for (let i = 0; i < 5; i++) { let x = t.r() * 64, y = 0; for (; y < 64; y++) { x += (t.r() - 0.4) * 2.2; t.fill('rgba(60,50,60,.35)', ((x | 0) + 64) & 63, y, 1, 1); if (t.r() < 0.3) t.fill('rgba(60,50,60,.15)', ((x | 0) + 65) & 63, y, 2, 1); } }
    t.frame(t.grey(120), 0, 0, 64, 64); t.frame(t.grey(225), 1, 1, 62, 62);
    t.fill(t.grey(150), 31, 0, 1, 64); t.fill(t.grey(150), 0, 31, 64, 1);
    t.grain(0.06, 600);
  });
  layer('hazard', t => {
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) t.px(((x + y) >> 3) & 1 ? '#d8a520' : '#1c1a18', x, y);
    t.grain(0.25, 1500); t.blotch(8, '#555048', 0.5, 6);
  });
  layer('dark', t => {
    t.noise(120, 14, 0, 0, 64, 64, 2);
    t.bevel(0, 0, 64, 64, 120); t.frame(t.grey(85), 6, 6, 52, 52); t.frame(t.grey(140), 7, 7, 52, 52);
    for (let i = 0; i < 64; i += 8) t.fill(t.grey(100), i, 30, 4, 4);
    t.grain(0.12, 1200); t.blotch(4, '#000', 0.2, 12);
  });
  layer('carpet', t => {
    t.noise(150, 30);
    for (let y = 0; y < 64; y += 2) t.fill('rgba(0,0,0,.12)', 0, y, 64, 1);
    t.fill('#e8d8b0', 4, 0, 2, 64); t.fill('#e8d8b0', 58, 0, 2, 64);
    for (let y = 0; y < 64; y += 16) for (let k = 0; k < 6; k++) { t.fill('rgba(255,240,220,.35)', 32 - k, y + 2 + k, 1, 1); t.fill('rgba(255,240,220,.35)', 32 + k, y + 2 + k, 1, 1); t.fill('rgba(255,240,220,.35)', 32 - k, y + 13 - k, 1, 1); t.fill('rgba(255,240,220,.35)', 32 + k, y + 13 - k, 1, 1); }
    t.blotch(4, '#000', 0.2, 10);
  });
  layer('wall', t => {
    t.bevel(0, 0, 64, 64, 150); t.bevel(4, 6, 56, 30, 135); t.bevel(8, 10, 48, 22, 150);
    t.fill(t.grey(90), 0, 44, 64, 20); t.fill(t.grey(200), 0, 43, 64, 1);
    for (let x = 6; x < 60; x += 6) t.fill(t.grey(60), x, 50, 3, 9);
    for (const x of [2, 61]) for (let y = 4; y < 60; y += 12) t.px(t.grey(220), x, y);
    t.grain(0.14, 1500);
    for (let i = 0; i < 10; i++) t.fill('rgba(40,20,10,.18)', (t.r() * 64) | 0, 0, 1 + ((t.r() * 3) | 0), 10 + ((t.r() * 40) | 0));
  });
  layer('wall2', t => {
    t.bevel(0, 0, 64, 64, 140);
    for (let y = 8; y < 34; y += 4) { t.fill(t.grey(50), 10, y, 44, 2); t.fill(t.grey(185), 10, y + 2, 44, 1); }
    t.fill('#7a2a20', 0, 40, 64, 6); t.fill(t.grey(80), 0, 52, 64, 12);
    t.bevel(40, 48, 14, 12, 110); t.lit('#ff3020', 44, 52, 3, 2); t.lit('#40ff90', 49, 52, 2, 2);
    t.grain(0.14, 1400); t.blotch(5, '#000', 0.2, 10);
  });
  layer('cliff', t => {
    t.noise(120, 40, 0, 0, 64, 64, 2);
    for (let y = 0; y < 64; y += 16) { t.fill(t.grey(70), 0, y, 64, 2); t.fill(t.grey(150), 0, y + 2, 64, 1); }
    for (let x = 0; x < 64; x += 32) t.fill(t.grey(75), x, 0, 2, 64);
    for (let i = 0; i < 26; i++) t.fill(`rgba(20,25,20,${0.2 + t.r() * 0.3})`, (t.r() * 64) | 0, (t.r() * 30) | 0, 1 + ((t.r() * 4) | 0), 20 + ((t.r() * 44) | 0));
    t.grain(0.2, 1500);
  });
  layer('container', t => {
    for (let x = 0; x < 64; x += 4) { t.fill(t.grey(200), x, 0, 1, 64); t.fill(t.grey(165), x + 1, 0, 2, 64); t.fill(t.grey(105), x + 3, 0, 1, 64); }
    t.fill(t.grey(90), 0, 0, 64, 4); t.fill(t.grey(90), 0, 60, 64, 4); t.fill(t.grey(210), 0, 0, 64, 1);
    t.fill('rgba(255,255,255,.7)', 10, 12, 18, 3); t.fill('rgba(255,255,255,.7)', 10, 18, 10, 3); t.fill('rgba(255,255,255,.5)', 10, 24, 14, 2);
    t.grain(0.18, 1500); t.blotch(8, '#4a2008', 0.35, 7);
  });
  layer('crate', t => {
    t.bevel(0, 0, 64, 64, 150); t.bevel(6, 6, 52, 52, 120);
    for (let i = 0; i < 52; i++) { t.fill(t.grey(165), 6 + i, 6 + i, 4, 2); t.fill(t.grey(165), 56 - i, 6 + i, 4, 2); }
    t.frame(t.grey(60), 0, 0, 64, 64);
    for (const [x, y] of [[0, 0], [54, 0], [0, 54], [54, 54]]) t.bevel(x, y, 10, 10, 190);
    t.grain(0.15, 1000);
  });
  layer('rack', t => {
    t.fill('#17191c'); t.frame('#555a60', 0, 0, 64, 64);
    for (let y = 3; y < 60; y += 7) {
      t.fill('#2c3036', 4, y, 56, 6); t.fill('#454a52', 4, y, 56, 1);
      for (let x = 7; x < 30; x += 4) if (t.r() < 0.55) t.lit(t.r.pick(['#ff3b2a', '#ffb030', '#50ffa0', '#60d0ff', '#ff3b2a']), x, y + 2, 2, 2);
      for (let x = 36; x < 57; x += 2) t.fill('#15171a', x, y + 2, 1, 3);
    }
  });
  layer('screen', t => {
    t.fill('#06201c');
    for (let y = 0; y < 64; y += 2) t.fill('#0a2c26', 0, y, 64, 1);
    for (let y = 8; y < 54; y += 6) { let x = 7; while (x < 50) { const w = 2 + ((t.r() * 10) | 0); if (t.r() < 0.8) t.lit(t.r() < 0.15 ? '#ffd080' : '#70ffd8', x, y, w, 3); x += w + 3; } }
    t.frame('#70ffd8', 3, 3, 58, 58); t.glow.push([0, 0, 64, 64, 0.5]);
  });
  layer('screenRed', t => {
    t.fill('#2a0606');
    for (let y = 0; y < 64; y += 2) t.fill('#3a0a0a', 0, y, 64, 1);
    for (let i = 0; i < 18; i++) { t.lit('#ff4030', 32 - i, 14 + i * 2, 2 + i * 2 > 36 ? 36 : i * 2, 2); }
    t.fill('#2a0606', 30, 24, 4, 14); t.fill('#2a0606', 30, 42, 4, 4);
    t.glow.length = 0; t.glow.push([0, 0, 64, 64, 0.9]);
  });
  layer('console', t => {
    t.bevel(0, 0, 64, 64, 120);
    for (let y = 8; y < 56; y += 8) for (let x = 6; x < 58; x += 7) {
      if (t.r() < 0.4) t.lit(t.r.pick(['#ff3020', '#ffc040', '#40ff80', '#e0e0e0']), x, y, 4, 4); else t.fill(t.grey(50 + t.r() * 60), x, y, 5, 5);
    }
    t.grain(0.1, 500);
  });
  layer('reels', t => {
    t.bevel(0, 0, 64, 64, 150);
    t.fill('#222', 6, 6, 52, 28);
    for (const cx of [19, 45]) { t.g.fillStyle = '#bbb'; t.g.beginPath(); t.g.arc(cx, 20, 11, 0, 7); t.g.fill(); t.g.fillStyle = '#4a3020'; t.g.beginPath(); t.g.arc(cx, 20, 7, 0, 7); t.g.fill(); t.fill('#ddd', cx - 2, 18, 4, 4); for (let k = 0; k < 3; k++) t.fill('#333', cx + Math.round(Math.cos(k * 2.1) * 8) - 1, 20 + Math.round(Math.sin(k * 2.1) * 8) - 1, 3, 3); }
    for (let x = 8; x < 56; x += 8) { t.fill('#333', x, 42, 5, 8); t.lit(x % 16 ? '#ffb040' : '#ff4030', x + 1, 54, 3, 3); }
    t.grain(0.1, 500);
  });
  layer('rust', t => { t.noise(160, 40, 0, 0, 64, 64, 2); t.blotch(14, '#5a2a10', 0.4, 9); t.blotch(6, '#000', 0.25, 8); for (let y = 0; y < 64; y += 21) { t.fill('rgba(0,0,0,.4)', 0, y, 64, 2); for (let x = 3; x < 64; x += 8) t.px('#eee', x, y + 4); } t.grain(0.15, 900); });
  layer('hull', t => {
    t.bevel(0, 0, 64, 32, 175); t.bevel(0, 32, 40, 32, 160); t.bevel(40, 32, 24, 32, 185);
    t.fill(t.grey(110), 8, 8, 20, 2); t.fill(t.grey(110), 8, 13, 12, 2);
    for (let i = 0; i < 5; i++) t.fill(t.grey(90), 44 + i * 3, 40, 1, 14);
    t.grain(0.12, 900); t.blotch(4, '#000', 0.15, 8);
  });
  layer('cloth', t => { t.noise(200, 22); for (let x = 0; x < 64; x += 8) { t.fill('rgba(0,0,0,.13)', x, 0, 3, 64); t.fill('rgba(255,255,255,.1)', x + 4, 0, 2, 64); } });
  layer('bark', t => { t.noise(120, 40, 0, 0, 64, 64, 2); for (let i = 0; i < 40; i++) t.fill(t.r() < 0.5 ? 'rgba(0,0,0,.4)' : 'rgba(255,255,255,.15)', (t.r() * 64) | 0, (t.r() * 64) | 0, 2, 8 + ((t.r() * 20) | 0)); });
  layer('leaves', t => {
    t.noise(110, 40, 0, 0, 64, 64, 4);
    for (let i = 0; i < 160; i++) { const x = (t.r() * 62) | 0, y = (t.r() * 62) | 0, v = 90 + t.r() * 160; t.fill(t.grey(v * 0.5), x, y + 2, 4, 2); t.fill(t.grey(v), x, y, 4, 3); t.fill(t.grey(v + 40), x, y, 2, 1); }
  });
  layer('rock', t => { t.noise(140, 50, 0, 0, 64, 64, 4); t.grain(0.25, 2000); t.blotch(10, '#000', 0.25, 10); for (let i = 0; i < 12; i++) t.fill('rgba(255,255,255,.15)', (t.r() * 60) | 0, (t.r() * 60) | 0, 6, 2); });
  layer('windows', t => {
    t.fill('#15171b');
    for (let y = 4; y < 64; y += 10) for (let x = 4; x < 64; x += 10) { if (t.r() < 0.3) t.lit(t.r.pick(['#ffcf80', '#ffe0b0', '#ff6040', '#90c0ff']), x, y, 5, 5); else t.fill('#262a31', x, y, 5, 5); }
  });
  layer('flesh', t => { t.noise(150, 60, 0, 0, 64, 64, 2); t.blotch(12, '#300', 0.4, 8); for (let i = 0; i < 30; i++) t.fill(t.r() < 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.35)', (t.r() * 64) | 0, (t.r() * 64) | 0, 4 + ((t.r() * 12) | 0), 1 + ((t.r() * 2) | 0)); });
  layer('glyph', t => {
    t.fill(t.grey(70)); t.frame(t.grey(120), 2, 2, 60, 60);
    for (let y = 8; y < 56; y += 12) for (let x = 10; x < 54; x += 12) { for (let k = 0; k < 5; k++) t.lit('#ff5040', x + ((t.r() * 4) | 0) * 2, y + ((t.r() * 4) | 0) * 2, t.r() < 0.5 ? 6 : 2, t.r() < 0.5 ? 2 : 6); }
  });
  layer('face', t => {
    // projected flat onto the front of the head
    t.fill('#f6e0d6'); t.fill('#efd2c8', 0, 0, 64, 16);
    for (const [x, d] of [[10, 1], [38, -1]]) {
      t.fill('#ffffff', x + 1, 29, 14, 12);
      t.fill('#5a0c1c', x + 3, 28, 10, 14); t.fill('#b01c2c', x + 4, 33, 8, 8); t.lit('#ff5a48', x + 5, 37, 6, 4); t.fill('#2a0610', x + 6, 31, 4, 6);
      t.fill('#ffffff', x + 4, 30, 4, 4); t.fill('#ffd0c0', x + 10, 39, 2, 2);
      t.fill('#1c1018', x, 25, 16, 4); t.fill('#1c1018', d > 0 ? x - 2 : x + 15, 26, 3, 5);
      t.fill('#c09aa0', x + 4, 42, 8, 1);
    }
    t.fill('#e2b8ae', 31, 45, 2, 2); t.fill('#b05a60', 29, 51, 6, 2);
    t.fill('rgba(255,110,120,.28)', 10, 45, 12, 3); t.fill('rgba(255,110,120,.28)', 42, 45, 12, 3);
  });
  layer('hair', t => { t.fill(t.grey(215)); for (let x = 0; x < 64; x += 4) { const v = 195 + t.r() * 50; t.fill(t.grey(v), x, 0, 4, 64); } t.fill('rgba(255,255,255,.45)', 0, 16, 64, 6); for (let x = 0; x < 64; x += 16) t.fill('rgba(0,0,0,.12)', x, 0, 2, 64); });
  layer('silk', t => { t.noise(225, 12); for (let y = 0; y < 64; y += 4) t.fill('rgba(0,0,0,.05)', 0, y, 64, 1); });
  layer('visor', t => { t.fill('#101014'); for (let x = 4; x < 60; x += 1) t.lit('#ff3020', x, 28, 1, 8); t.lit('#ffd0c0', 24, 30, 16, 4); });
  layer('grass', t => {
    t.g.clearRect(0, 0, 64, 64);
    for (let i = 0; i < 22; i++) { const x = 4 + t.r() * 56, h = 20 + t.r() * 42, lean = (t.r() - 0.5) * 14; for (let y = 0; y < h; y++) { const w = y < h * 0.5 ? 3 : y < h * 0.8 ? 2 : 1; t.fill(t.grey(90 + (y / h) * 165), Math.round(x + lean * (y / h) ** 2), 63 - y, w, 1); } }
  }, 'cut');
  layer('rail', t => { t.g.clearRect(0, 0, 64, 64); t.fill('#ccc', 0, 4, 64, 5); t.fill('#999', 0, 30, 64, 3); for (let x = 0; x < 64; x += 32) t.fill('#bbb', x, 4, 4, 60); }, 'cut');
  layer('fence', t => { t.g.clearRect(0, 0, 64, 64); for (let i = -64; i < 64; i += 8) for (let k = 0; k < 64; k++) { t.fill('#aaa', i + k, k, 1, 1); t.fill('#aaa', i + 64 - k, k, 1, 1); } t.fill('#ddd', 0, 0, 64, 3); t.fill('#ddd', 0, 0, 3, 64); }, 'cut');
  layer('weed', t => {
    t.g.clearRect(0, 0, 64, 64);
    for (let i = 0; i < 7; i++) { const x = 6 + i * 8 + t.r() * 4, h = 30 + t.r() * 34; for (let y = 0; y < h; y++) t.fill(t.grey(80 + y * 2.5), Math.round(x + Math.sin(y * 0.15 + i) * 3), y, 3, 1); }
  }, 'cut');
  layer('banner', t => {
    t.g.clearRect(0, 0, 64, 64); t.fill('#b01818', 12, 0, 40, 54);
    for (let i = 0; i < 10; i++) { t.fill('#b01818', 12, 54 + i, 20 - i * 2, 1); t.fill('#b01818', 32 + i * 2, 54 + i, 20 - i * 2, 1); }
    t.fill('#e8c890', 12, 0, 40, 3); t.fill('#e8c890', 15, 3, 1, 50); t.fill('#e8c890', 48, 3, 1, 50);
    // crown sigil
    t.fill('#f0e0c0', 22, 28, 20, 5); for (const x of [22, 31, 40]) t.fill('#f0e0c0', x, 18, 3, 10); t.fill('#f0e0c0', 26, 23, 2, 5); t.fill('#f0e0c0', 36, 23, 2, 5);
  }, 'cut');
  layer('stain', t => {
    t.g.clearRect(0, 0, 64, 64);
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const dx = (x - 31.5) / 30, dy = (y - 31.5) / 30, a = Math.atan2(dy, dx);
      const d = Math.hypot(dx, dy) / (0.8 + 0.12 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5));
      if ((1 - d) * 1.3 > (B[(x & 3) + (y & 3) * 4] + 0.5) / 16) t.px(t.grey(200), x, y);
    }
  }, 'cut');
  layer('inlay', t => {
    t.noise(190, 12, 0, 0, 64, 64, 2);
    for (let i = 0; i < 4; i++) { let x = t.r() * 64; for (let y = 0; y < 64; y++) { x += (t.r() - 0.45) * 2; t.fill('rgba(60,50,60,.25)', ((x | 0) + 64) & 63, y, 1, 1); } }
    t.fill(t.grey(120), 0, 0, 64, 1); t.fill(t.grey(130), 0, 0, 1, 64); t.fill(t.grey(215), 1, 1, 63, 1);
    t.grain(0.06, 500);
  });
  layer('porcelain', t => { t.noise(225, 10, 0, 0, 64, 64, 2); let x = 40; for (let y = 0; y < 30; y++) { x += (t.r() - 0.6) * 2; t.px(t.grey(120), x | 0, y); } });
  return pack();
}
function pack() {
  const all = new Uint8Array(TS * TS * 4 * layers.length);
  layers.forEach((l, i) => all.set(l, i * TS * TS * 4));
  return { data: all, count: layers.length };
}
