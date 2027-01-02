// Sets any text into a shared atlas of distance fields, so signs stay sharp at every size.
import * as THREE from '../vendor/three.js';

export const FONTS = ['deco', 'cond', 'slab', 'sans', 'fat'];

export function cleanText(s) {
  return String(s ?? '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘`]/g, "'").replace(/[–—]/g, '-').replace(/[^A-Z0-9&'.,\-:!?/$#%+() \n]/g, '').trim();
}

export class SignAtlas {
  constructor(glyphs, size = 2048) {
    this.G = glyphs; this.size = size;
    this.data = new Uint8Array(size * size);
    this.tex = new THREE.DataTexture(this.data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
    this.tex.magFilter = THREE.LinearFilter; this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.tex.generateMipmaps = true; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
    this.map = new Map(); this.x = 0; this.y = 0; this.rowH = 0; this.dirty = false;
    this.scale = size >= 2048 ? 1 : 0.5;
  }

  // Measures a line in glyph texels.
  measure(font, line, track = 0) {
    const F = this.G.fonts[font]; let w = 0;
    for (const ch of line) w += (ch === ' ' ? F.sp : F.g[ch]?.[5] ?? F.sp) + track;
    return Math.max(1, w - track);
  }

  // Returns { u, v, w, h, aspect } in atlas uv, or null when there is no text.
  // o.vertical stacks letters; o.track adds spacing in cap heights.
  get(text, o = {}) {
    text = cleanText(text); if (!text) return null;
    const font = FONTS.includes(o.font) ? o.font : 'cond';
    const key = `${font}|${o.vertical ? 1 : 0}|${o.track ?? 0}|${text}`;
    if (this.map.has(key)) return this.map.get(key);
    let r;
    if (!this.G) {
      const n = text.length; r = { u: 0, v: 0, w: 0, h: 0, aspect: o.vertical ? 1 / (n * 1.3) : Math.max(1, n * 0.62), blank: true };
    } else r = this.compose(text, font, o);
    this.map.set(key, r);
    return r;
  }

  compose(text, font, o) {
    const { cap, pad } = this.G, F = this.G.fonts[font], src = this.G.v.sdf;
    const track = (o.track ?? 0.08) * cap;
    const lines = o.vertical ? [...text.replace(/\s+/g, ' ')] : text.split('\n');
    const lead = cap * (o.vertical ? 1.32 : 1.45);
    const widths = lines.map(l => this.measure(font, l, track));
    const margin = pad;
    const W = Math.ceil(Math.max(...widths) + margin * 2), H = Math.ceil(cap + lead * (lines.length - 1) + margin * 2);
    const buf = new Uint8Array(W * H);
    lines.forEach((l, i) => {
      let x = margin + (W - margin * 2 - widths[i]) / 2; const base = Math.round(margin + cap + i * lead);
      for (const ch of l) {
        const g = F.g[ch];
        if (!g) { x += F.sp + track; continue; }
        const [off, gw, gh, gx, gy, adv] = g, ox = Math.round(x) + gx, oy = base + gy;
        for (let j = 0; j < gh; j++) {
          const ty = oy + j; if (ty < 0 || ty >= H) continue;
          for (let k = 0; k < gw; k++) {
            const tx = ox + k; if (tx < 0 || tx >= W) continue;
            const v = src[off + j * gw + k], t = ty * W + tx; if (v > buf[t]) buf[t] = v;
          }
        }
        x += adv + track;
      }
    });
    let k = Math.min(this.scale, (this.size - 4) / W, 1);
    let w = Math.max(2, Math.floor(W * k)), h = Math.max(2, Math.floor(H * k));
    if (this.x + w + 2 > this.size) { this.x = 0; this.y += this.rowH + 2; this.rowH = 0; }
    if (this.y + h + 2 > this.size) return { u: 0, v: 0, w: 0, h: 0, aspect: W / H, blank: true };
    for (let j = 0; j < h; j++) {
      const sy = Math.min(H - 1, Math.floor((j + 0.5) / k)), row = (this.y + (h - 1 - j)) * this.size + this.x;
      for (let i = 0; i < w; i++) this.data[row + i] = buf[sy * W + Math.min(W - 1, Math.floor((i + 0.5) / k))];
    }
    const S = this.size, r = { u: this.x / S, v: this.y / S, w: w / S, h: h / S, aspect: W / H, pad: pad / H };
    this.x += w + 2; this.rowH = Math.max(this.rowH, h); this.dirty = true;
    return r;
  }

  flush() { if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; } }
  dispose() { this.tex.dispose(); }
}

// One atlas per texture set.
export function signAtlas(T, level) {
  if (!T.signs) {
    T.signs = new SignAtlas(T.glyphs, !T.glyphs ? 4 : level >= 3 ? 2048 : 1024);
    (T.onRelease ||= []).push(() => T.signs.dispose());
  }
  return T.signs;
}
