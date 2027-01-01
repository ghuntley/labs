// Procedural surface textures, packed into one array texture.
import * as THREE from 'three';
import { rng } from '../util.js';

export const L = { plain: 0, asphalt: 1, concrete: 2, paving: 3, grass: 4, sand: 5, planks: 6, brick: 7, render: 8, roof: 9, corr: 10, wood: 11, sandstone: 12, facade: 13, facade2: 14, tiles: 15, granite: 16, gravel: 17, weather: 18, glasswall: 19, metal: 20, shutter: 21, deco: 22, container: 23 };
// metres covered by one repeat
export const LS = { 0: 4, 1: 7, 2: 6, 3: 4, 4: 6, 5: 8, 6: 4, 7: 2.4, 8: 6, 9: 8, 10: 3, 11: 2.4, 12: 4, 13: 12, 14: 12, 15: 3, 16: 3, 17: 5, 18: 3, 19: 12, 20: 2, 21: 3, 22: 12, 23: 2.6 };

const cv = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function tileNoise(size, seed, octaves = [4, 8, 16, 32, 64]) {
  const r = rng(seed), out = new Float32Array(size * size);
  let amp = 0.5, tot = 0;
  for (const n of octaves) {
    const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = r();
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n, iy = fy | 0; let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
      const y0 = (iy % n) * n, y1 = ((iy + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n, ix = fx | 0; let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
        const x0 = ix % n, x1 = (ix + 1) % n;
        const a = g[y0 + x0], b = g[y0 + x1], c = g[y1 + x0], d = g[y1 + x1];
        out[y * size + x] += (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty) * amp;
      }
    }
    tot += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

export function buildTextures(size = 512) {
  const S = size, k = S / 512;
  const names = Object.keys(L), n = names.length;
  const data = new Uint8Array(S * S * 4 * n);
  const c = cv(S), g = c.getContext('2d', { willReadFrequently: true });
  const m = cv(S), mg = m.getContext('2d', { willReadFrequently: true }); // mask
  const nz = tileNoise(256, 11), nz2 = tileNoise(256, 12, [8, 16, 32, 64, 128]), nz3 = tileNoise(256, 13, [2, 4, 8, 16]);
  const r = rng(77);
  const sample = (f, x, y) => f[(((y * 256) / S) | 0) * 256 + (((x * 256) / S) | 0)];

  // per-pixel fill: fn(u,v,x,y) -> [r,g,b] 0..1 or grey
  const fill = (fn, ctx = g) => {
    const im = ctx.createImageData(S, S), d = im.data;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = fn(x, y), i = (y * S + x) * 4;
      if (typeof o === 'number') d[i] = d[i + 1] = d[i + 2] = o * 255; else { d[i] = o[0] * 255; d[i + 1] = o[1] * 255; d[i + 2] = o[2] * 255; }
      d[i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
  };
  const grain = a => (r() - 0.5) * a;
  const wrapDraw = fn => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };
  const speckle = (cnt, a, s0 = 1, s1 = 3, light = 0.5) => { for (let i = 0; i < cnt * k * k; i++) { g.fillStyle = r() < light ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`; const s = (s0 + r() * (s1 - s0)) * Math.max(k, 0.6); g.fillRect(r() * S, r() * S, s, s); } };
  const blotch = (cnt, a, rad, col = '0,0,0') => { for (let i = 0; i < cnt; i++) { const x = r() * S, y = r() * S, R = rad * k * (0.5 + r()); for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox + R < 0 || x + ox - R > S || y + oy + R < 0 || y + oy - R > S) continue; const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, R); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x + ox - R, y + oy - R, R * 2, R * 2); } } };
  const crack = (cnt, a = 0.35) => { g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = 1.3 * Math.max(k, 0.7); for (let i = 0; i < cnt; i++) { let x = r() * S, y = r() * S, an = r() * 6; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 14; j++) { an += (r() - 0.5) * 1.1; x += Math.cos(an) * 9 * k; y += Math.sin(an) * 9 * k; g.lineTo(x, y); } g.stroke(); } };
  const grey = v => { const b = Math.max(0, Math.min(255, v * 255)) | 0; return `rgb(${b},${b},${b})`; };

  const store = (i, maskDefault = 1) => {
    const d = g.getImageData(0, 0, S, S).data, md = maskDefault === null ? mg.getImageData(0, 0, S, S).data : null;
    const o = i * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const si = (y * S + x) * 4, di = o + ((S - 1 - y) * S + x) * 4; // flip so v goes up
      data[di] = d[si]; data[di + 1] = d[si + 1]; data[di + 2] = d[si + 2]; data[di + 3] = md ? md[si] : maskDefault * 255;
    }
  };
  const bricks = (rows, cols, mortar, vary, base = 0.85, tint = 0.04) => {
    g.fillStyle = grey(mortar); g.fillRect(0, 0, S, S);
    const bh = S / rows, bw = S / cols, gap = Math.max(1, 2.2 * k * (16 / rows) ** 0.5);
    for (let j = 0; j < rows; j++) for (let i = -1; i < cols; i++) {
      const v = base + (r() - 0.5) * vary, t = (r() - 0.5) * tint;
      const x = (i + (j % 2) * 0.5) * bw;
      g.fillStyle = `rgb(${(v + t) * 255},${v * 255},${(v - t) * 255})`;
      g.fillRect(x + gap / 2, j * bh + gap / 2, bw - gap, bh - gap);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x + gap / 2, j * bh + bh - gap * 1.8, bw - gap, gap);
    }
  };
  // multiply current canvas by noise
  const grime = (amt, f = nz) => { const im = g.getImageData(0, 0, S, S), d = im.data; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const q = 1 + (sample(f, x, y) - 0.5) * amt + grain(amt * 0.25), i = (y * S + x) * 4; d[i] *= q; d[i + 1] *= q; d[i + 2] *= q; } g.putImageData(im, 0, 0); };

  const windows = (cols, rows, o) => {
    // facade: wall colour near white, windows darker; mask marks glass
    mg.fillStyle = '#000'; mg.fillRect(0, 0, S, S);
    const cw = S / cols, ch = S / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const w = cw * o.w, h = ch * o.h, x = i * cw + (cw - w) / 2, y = j * ch + ch * (o.top ?? 0.22);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 3 * k, y - 3 * k, w + 6 * k, h + 6 * k);
      const lit = r(), v = 0.16 + r() * 0.12;
      const gr = g.createLinearGradient(x, y, x + w * 0.6, y + h); gr.addColorStop(0, `rgb(${v * 255 + 40},${v * 255 + 48},${v * 255 + 62})`); gr.addColorStop(1, `rgb(${v * 200},${v * 210},${v * 240})`);
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      if (r() < 0.4) { g.fillStyle = `rgba(${200 + r() * 40},${190 + r() * 30},${160 + r() * 40},0.55)`; const bh = h * (0.2 + r() * 0.6); if (o.curtain) { g.fillRect(x, y, w * 0.25, h); g.fillRect(x + w * 0.75, y, w * 0.25, h); } else g.fillRect(x, y, w, bh); }
      g.fillStyle = o.frame || 'rgba(230,230,225,0.9)';
      const fw = Math.max(1, 3 * k);
      g.fillRect(x, y, w, fw); g.fillRect(x, y + h - fw, w, fw); g.fillRect(x, y, fw, h); g.fillRect(x + w - fw, y, fw, h);
      g.fillRect(x + w / 2 - fw / 2, y, fw, h); if (o.transom) g.fillRect(x, y + h * 0.4, w, fw);
      if (o.sill) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(x - 6 * k, y + h, w + 12 * k, 6 * k); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 6 * k, y + h + 6 * k, w + 12 * k, 5 * k); const sg = g.createLinearGradient(0, y + h, 0, y + h + 40 * k); sg.addColorStop(0, 'rgba(0,0,0,0.18)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(x, y + h + 8 * k, w, 40 * k); }
      if (o.arch) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(x - 5 * k, y - 12 * k, w + 10 * k, 9 * k); }
      mg.fillStyle = lit < 0.45 ? `rgb(${150 + r() * 105},0,0)` : 'rgb(40,0,0)'; mg.fillRect(x + fw, y + fw, w - fw * 2, h - fw * 2);
    }
  };

  const P = {
    plain() { fill((x, y) => 0.94 + (sample(nz2, x, y) - 0.5) * 0.08); return 1; },
    asphalt() {
      fill((x, y) => { const s = r(); return 0.8 + (sample(nz, x, y) - 0.5) * 0.1 + (sample(nz2, x, y) - 0.5) * 0.1 + grain(0.2) + (s > 0.98 ? 0.14 : s < 0.02 ? -0.14 : 0); });
      blotch(8, 0.07, 70); blotch(5, 0.05, 80, '255,255,255'); crack(2, 0.16);
      return 1;
    },
    concrete() {
      fill((x, y) => 0.86 + (sample(nz, x, y) - 0.5) * 0.16 + grain(0.07));
      blotch(8, 0.08, 50); speckle(500, 0.25, 1, 3, 0.2);
      g.fillStyle = 'rgba(0,0,0,0.3)'; for (let i = 0; i < 4; i++) { g.fillRect(i * S / 4, 0, 2 * Math.max(k, 0.6), S); g.fillRect(0, i * S / 4, S, 2 * Math.max(k, 0.6)); }
      crack(3, 0.2); return 1;
    },
    paving() { bricks(16, 8, 0.55, 0.22, 0.82, 0.08); grime(0.25); blotch(6, 0.1, 50); return 1; },
    grass() {
      fill((x, y) => { const a = sample(nz, x, y), b = sample(nz2, x, y); const v = 0.72 + (a - 0.5) * 0.5 + grain(0.25); return [v * (0.95 + (b - 0.5) * 0.4), v, v * 0.8]; });
      for (let i = 0; i < 5000 * k * k; i++) { const x = r() * S, y = r() * S; g.strokeStyle = r() < 0.5 ? 'rgba(255,255,200,0.13)' : 'rgba(0,20,0,0.2)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 5 * k - 2); g.stroke(); }
      return 1;
    },
    sand() { fill((x, y) => 0.88 + (sample(nz, x, y) - 0.5) * 0.12 + grain(0.1) + Math.sin((y / S) * Math.PI * 24 + sample(nz3, x, y) * 12) * 0.025); return 1; },
    planks() {
      const rows = 20; for (let j = 0; j < rows; j++) { let x = -r() * S * 0.5; while (x < S) { const w = S * (0.3 + r() * 0.4), v = 0.72 + r() * 0.22; g.fillStyle = `rgb(${v * 255},${v * 245},${v * 235})`; g.fillRect(x, j * S / rows, w, S / rows); g.fillRect(x - S, j * S / rows, w, S / rows); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, j * S / rows, 2, S / rows); x += w; } g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, j * S / rows, S, Math.max(1.5, 2.5 * k)); }
      for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(r() * S, r() * S, 40 * k * r() + 5, 1); }
      grime(0.2); return 1;
    },
    brick() { bricks(28, 10, 0.95, 0.3, 0.68, 0.1); grime(0.3, nz2); return 1; },
    render() { fill((x, y) => 0.9 + (sample(nz, x, y) - 0.5) * 0.12 + grain(0.05)); for (let i = 0; i < 14; i++) { const x = r() * S, w = (5 + r() * 25) * k; const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(60,50,40,0.10)'); gr.addColorStop(0.5, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(60,50,40,0.10)'); g.fillStyle = gr; g.fillRect(x, 0, w, S); } return 1; },
    roof() { fill((x, y) => 0.75 + (sample(nz, x, y) - 0.5) * 0.3 + grain(0.2)); g.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = 0; i < 8; i++) g.fillRect(0, i * S / 8, S, 2); blotch(8, 0.15, 60); return 1; },
    corr() { fill((x, y) => 0.78 + Math.sin((x / S) * Math.PI * 2 * 32) * 0.16 + (sample(nz, x, y) - 0.5) * 0.2); blotch(6, 0.18, 50, '110,60,30'); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, S, 3); return 1; },
    wood() { // plywood sheets
      fill((x, y) => 0.85 + Math.sin(x / S * 40 + sample(nz, x, y) * 14) * 0.04 + (sample(nz2, x, y) - 0.5) * 0.15);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(0, 0, S, 2); g.fillRect(0, S / 2, S, 2); g.fillRect(0, 0, 2, S / 2); g.fillRect(S / 2, S / 2, 2, S / 2);
      g.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 16; i++) for (const yy of [8, S / 2 - 8, S / 2 + 8, S - 8]) g.fillRect(i * S / 16 + 8, yy, 2, 2);
      for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(30,20,10,0.10)'; g.fillRect(r() * S, 0, (4 + r() * 20) * k, S); }
      return 1;
    },
    sandstone() { bricks(8, 4, 0.62, 0.14, 0.86, 0.05); grime(0.25); blotch(5, 0.1, 60); return 1; },
    facade() { P.render(); g.fillStyle = 'rgba(0,0,0,0.12)'; for (let j = 0; j < 4; j++) g.fillRect(0, j * S / 4, S, 5 * k); windows(4, 4, { w: 0.5, h: 0.55, sill: true, transom: true, curtain: true }); return null; },
    facade2() { bricks(56, 20, 0.8, 0.2, 0.7, 0.08); grime(0.2); windows(4, 4, { w: 0.42, h: 0.55, sill: true, transom: true, arch: true, curtain: true }); return null; },
    tiles() { const rows = 12, cols = 12; for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const v = 0.7 + r() * 0.25, w = S / cols, h = S / rows; const gr = g.createLinearGradient(i * w, 0, i * w + w, 0); gr.addColorStop(0, grey(v * 0.7)); gr.addColorStop(0.5, grey(v)); gr.addColorStop(1, grey(v * 0.7)); g.fillStyle = gr; g.fillRect(i * w, j * h, w, h); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(i * w, j * h + h - 4 * k, w, 4 * k); } grime(0.3); return 1; },
    granite() { fill((x, y) => 0.8 + grain(0.3) + (sample(nz, x, y) - 0.5) * 0.1); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, S, 2); g.fillRect(0, 0, 2, S); g.fillRect(S / 2, 0, 2, S); return 1; },
    gravel() { fill((x, y) => 0.7 + grain(0.5) + (sample(nz, x, y) - 0.5) * 0.3); speckle(3000, 0.4, 2, 5); return 1; },
    weather() { fill((x, y) => { const t = ((y / S) * 16) % 1; return 0.95 - t * 0.25 - (t > 0.93 ? 0.3 : 0) + (sample(nz, x, y) - 0.5) * 0.1; }); return 1; },
    glasswall() {
      mg.fillStyle = '#000'; mg.fillRect(0, 0, S, S); g.fillStyle = grey(0.75); g.fillRect(0, 0, S, S);
      const cw = S / 8, ch = S / 4;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const v = 0.25 + r() * 0.15; const gr = g.createLinearGradient(0, j * ch, 0, j * ch + ch); gr.addColorStop(0, `rgb(${v * 300},${v * 340},${v * 400})`); gr.addColorStop(1, `rgb(${v * 180},${v * 210},${v * 260})`); g.fillStyle = gr; g.fillRect(i * cw + 2, j * ch + ch * 0.25, cw - 4, ch * 0.72); mg.fillStyle = r() < 0.35 ? '#ddd' : '#333'; mg.fillRect(i * cw + 2, j * ch + ch * 0.25, cw - 4, ch * 0.72); }
      return null;
    },
    metal() { fill((x, y) => 0.85 + (sample(nz2, x, y) - 0.5) * 0.15 + grain(0.05)); return 1; },
    shutter() { fill((x, y) => { const t = ((y / S) * 30) % 1; return 0.6 + 0.35 * Math.sin(t * Math.PI) + (sample(nz, x, y) - 0.5) * 0.2; }); return 1; },
    deco() { P.render(); for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(i * S / 4 + S / 32, 0, S / 4 - S / 16, S); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(i * S / 4, 0, 6 * k, S); } windows(4, 4, { w: 0.55, h: 0.6, transom: true, frame: 'rgba(60,70,70,0.9)' }); return null; },
    container() { fill((x, y) => { const t = ((x / S) * 10) % 1; return (t < 0.3 ? 0.95 : t < 0.45 ? 0.8 : t < 0.8 ? 0.68 : 0.85) + (sample(nz, x, y) - 0.5) * 0.25; }); blotch(8, 0.25, 40, '100,50,20'); return 1; },
  };
  names.forEach((nm, i) => { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; const a = P[nm](); store(i, a); });
  const arr = new THREE.DataArrayTexture(data, S, S, n);
  arr.format = THREE.RGBAFormat; arr.type = THREE.UnsignedByteType;
  arr.wrapS = arr.wrapT = THREE.RepeatWrapping; arr.magFilter = THREE.LinearFilter; arr.minFilter = THREE.LinearMipmapLinearFilter;
  arr.generateMipmaps = true; arr.colorSpace = THREE.SRGBColorSpace; arr.anisotropy = 8; arr.needsUpdate = true;
  return arr;
}

// Foliage atlas: 2x2 cards. 0 broadleaf, 1 dense fig, 2 gum, 3 palm/pine frond.
export function foliageTexture() {
  const S = 512, c = cv(S * 2), g = c.getContext('2d'), r = rng(5);
  const leaf = (x, y, len, wid, a, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -wid, len, 0); g.quadraticCurveTo(len * 0.5, wid, 0, 0); g.fill(); g.restore(); };
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  const cell = (i, fn) => { g.save(); g.translate((i % 2) * S, (i >> 1) * S); g.beginPath(); g.rect(2, 2, S - 4, S - 4); g.clip(); fn(); g.restore(); };
  const cluster = (n, len, wid, hue, sat, lo, hi, spread) => {
    g.strokeStyle = 'hsl(30,20%,22%)'; g.lineWidth = 5;
    const pts = [];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + r(), d = i ? spread * (0.5 + r() * 0.5) : 0; pts.push([S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d]); g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
    for (let i = 0; i < n; i++) {
      const p = pts[(r() * pts.length) | 0], a = r() * 6.283, d = Math.sqrt(r()) * spread * 0.62, t = i / n;
      leaf(p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d, len * (0.7 + r() * 0.6), wid * (0.7 + r() * 0.6), r() * 6.283, hsl(hue + (r() - 0.5) * 24, sat + (r() - 0.5) * 16, lo + (hi - lo) * (t * 0.7 + r() * 0.3)));
    }
  };
  cell(0, () => cluster(1300, 26, 12, 78, 34, 20, 52, 150));
  cell(1, () => cluster(1900, 24, 11, 85, 28, 14, 42, 165));
  cell(2, () => cluster(520, 52, 8, 100, 20, 28, 62, 150));
  cell(3, () => { // frond along x from left to right... drawn vertically centred
    g.strokeStyle = hsl(70, 30, 35); g.lineWidth = 7; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(S / 2, 10); g.stroke();
    for (let i = 0; i < 46; i++) { const t = i / 46, y = S - 20 - t * (S - 40), len = 230 * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) + 20; for (const s of [-1, 1]) leaf(S / 2, y, len, 9, s > 0 ? -0.75 + t * 0.2 : Math.PI + 0.75 - t * 0.2, hsl(85 + r() * 20, 38, 30 + r() * 25)); }
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export const FOL = i => { const u = (i % 2) * 0.5, v = i >> 1 ? 0 : 0.5; return [u, v, u + 0.5, v + 0.5]; };
