// Buildings seen from outside. Methods mixed into SetCtx.
import * as THREE from './three.js';
import { Batch, model, modelSize, instanced, plain, surf } from './build.js';
import { rng, noise2, clamp, smooth, hash } from '../../core/util.js';
import { quality, patch } from './materials.js';

export class FACADES {
  // A building whose front faces +z in its own frame.
  house(x, z, ry, w, d, floors, o = {}) {
    const r = this.r, b = o.far ? this.far : this.b, fh = o.fh || 3.4, H = floors * fh, y0 = o.y ?? this.height(x, z);
    const wall = o.wall || 'plaster', col = o.color ?? 0xffffff, trimC = o.trim ?? 0xd8d0c0;
    const glass = o.lit ? [plain(0x1a2026, 0.15, 0.5), plain(0xffa850, 0.5, 0, 0.7), plain(0xffd0a0, 0.5, 0, 0.45), plain(0xc8d8ff, 0.5, 0, 0.4)] : [plain(0x1c242c, 0.12, 0.6)];
    const fr = plain(o.frame ?? 0x4a4038, 0.7), tm = o.trimM || ['concrete', { macro: 0.1 }];
    b.at(x, y0, z, ry, () => {
      // on a slope, carry the footing down to the lowest corner
      let foot = 2;
      if (this.land && o.y === undefined) for (const i of [-0.5, 0.5]) for (const j of [0, -1]) { const c = Math.cos(ry), s = Math.sin(ry); foot = Math.max(foot, y0 - this.height(x + i * w * c + j * d * s, z - i * w * s + j * d * c) + 1); }
      b.box(wall, w, H + foot, d, 0, -foot, -d / 2, { color: col });
      const orn = !o.far && this.ornate && Math.hypot(x, z) < (this.ornate > 1 ? 60 : 35) ? this.ornate : 0, dr = this.dr, cs = Math.cos(ry), sn = Math.sin(ry);
      if (orn) { // downpipe, quoins or pilasters, stepped cornice
        const pipe = plain(0x3a3836, 0.6, 0.4);
        b.cyl(pipe, 0.06, H - 0.2, w / 2 - 0.25, 0.1, 0.1, { n: 6 });
        b.box(tm, w + 0.6, 0.14, d + 0.6, 0, H + 0.25, -d / 2, { color: trimC }); b.box(tm, w + 0.2, 0.15, d + 0.2, 0, H - 0.25, -d / 2, { color: trimC, k: 0.9 });
        if (orn > 1) for (let i = 0.3; i < w - 0.2; i += 0.6) b.box(tm, 0.18, 0.16, 0.16, -w / 2 + i, H - 0.26, 0.16, { color: trimC, k: 0.85, bevel: 0 });
        const wn = Array.isArray(wall) ? wall[0] : wall;
        if (wn !== 'concrete' && orn > 1) for (const s of [-1, 1]) for (let y = 0.5, i = 0; y < H - 0.6; y += 0.45, i++) b.box(tm, i % 2 ? 0.35 : 0.55, 0.4, 0.08, s * (w / 2 - (i % 2 ? 0.175 : 0.275)), y, 0.03, { color: trimC, k: 0.85, bevel: 0 });
        else for (const s of [-1, 1]) b.box(tm, 0.4, H - 0.6, 0.2, s * (w / 2 - 0.2), 0.5, 0.08, { color: trimC, k: 0.8 });
      }
      if (!o.far || o.detail) {
        b.box(tm, w + 0.2, 0.5, 0.3, 0, 0, 0.05, { color: trimC, k: 0.8 });
        b.box(tm, w + 0.4, 0.35, d + 0.4, 0, H - 0.1, -d / 2, { color: trimC });
        const cols = Math.max(1, Math.floor(w / (o.bay || 3))), bw = w / cols;
        for (let f = 0; f < floors; f++) {
          if (f && o.bands !== false) b.box(tm, w + 0.15, 0.18, 0.2, 0, f * fh, 0.05, { color: trimC });
          for (let i = 0; i < cols; i++) {
            const cx = -w / 2 + (i + 0.5) * bw, y = f * fh;
            if (f === 0 && o.shop) {
              b.box(glass[o.lit ? (r() < 0.75 ? 1 + (i % 3) : 0) : 0], bw - 0.8, 2.3, 0.1, cx, 0.4, 0.02); if (o.lit) { b.box(fr, 0.08, 2.3, 0.14, cx, 0.4, 0.03); b.box(fr, bw - 0.8, 0.08, 0.14, cx, 2.1, 0.03); }
              b.box(fr, bw - 0.6, 0.5, 0.25, cx, 2.75, 0.1);
              if (orn) { for (const s of [-1, 1]) b.box(fr, 0.14, 2.4, 0.2, cx + s * (bw / 2 - 0.4), 0.35, 0.08); b.box(fr, bw - 0.5, 0.08, 0.35, cx, 3.25, 0.14); b.box(fr, bw - 0.8, 0.1, 0.16, cx, 0.35, 0.06); if (!o.lit) b.box(fr, 0.06, 2.3, 0.14, cx, 0.4, 0.03); }
              if (o.awning && r() < 0.6) b.box(plain(r.pick(o.awning), 0.9), bw - 0.5, 0.06, 1.4, cx, 2.6, 0.75, { rx: 0.35 });
              continue;
            }
            if (f === 0 && i === (cols >> 1)) { b.box(plain(0x2a1e16, 0.6), 1.4, 2.5, 0.12, cx, 0, 0.03); b.box(tm, 1.9, 0.25, 0.3, cx, 2.5, 0.1, { color: trimC });
              if (orn) { for (const s of [-1, 1]) { b.box(tm, 0.2, 2.5, 0.22, cx + s * 0.8, 0, 0.08, { color: trimC }); for (const y of [0.4, 1.4]) b.box(plain(0x3a2a1e, 0.6), 0.45, 0.8, 0.04, cx + s * 0.32, y, 0.1, { cls: 2 }); }
                b.box(tm, 2.1, 0.1, 0.4, cx, 2.75, 0.15, { color: trimC }); b.box(tm, 1.9, 0.16, 0.5, cx, 0, 0.25, { color: trimC, k: 0.7 }); }
              continue; }
            const ww = o.ww || Math.min(1.4, bw * 0.5), wh = o.wh || fh * 0.52, wy = y + fh * 0.28;
            const g = o.lit && r() < o.lit ? glass[1 + r.int(0, 2)] : glass[0];
            b.box(g, ww, wh, 0.06, cx, wy, 0.01);
            b.box(fr, 0.06, wh, 0.1, cx, wy, 0.03); b.box(fr, ww, 0.06, 0.1, cx, wy + wh * 0.6, 0.03);
            b.box(tm, ww + 0.3, 0.12, 0.25, cx, wy - 0.12, 0.1, { color: trimC }); b.box(tm, ww + 0.3, 0.2, 0.18, cx, wy + wh, 0.07, { color: trimC });
            if (orn) {
              for (const s of [-1, 1]) b.box(fr, 0.09, wh, 0.16, cx + s * ww / 2, wy, 0.06, { bevel: 0 });
              b.box(fr, ww + 0.09, 0.08, 0.16, cx, wy + wh - 0.06, 0.06, { bevel: 0 }); b.box(fr, ww, 0.07, 0.16, cx, wy, 0.06, { bevel: 0 });
              if (orn > 1) { b.box(fr, ww, 0.04, 0.09, cx, wy + wh * 0.3, 0.03, { bevel: 0 }); b.box(tm, ww + 0.45, 0.07, 0.26, cx, wy + wh + 0.2, 0.1, { color: trimC, bevel: 0 }); for (const s of [-1, 1]) b.box(tm, 0.12, 0.16, 0.16, cx + s * ww * 0.4, wy - 0.28, 0.07, { color: trimC, k: 0.85, bevel: 0 }); }
              this.sills.push({ x: x + cx * cs, y: y0 + wy - 0.12, z: z - cx * sn, nx: sn, nz: cs, w: ww });
              if (this.era === 90 && f && dr() < 0.12) b.box(plain(0xb8b4a8, 0.6), 0.7, 0.45, 0.4, cx + ww * 0.2, wy - 0.62, 0.2);
            }
            if (o.shutters) for (const s of [-1, 1]) b.box(plain(o.shutters, 0.8), ww * 0.45, wh, 0.06, cx + s * (ww * 0.75), wy, 0.04);
            if (o.balcony && f === 1) { b.box(tm, bw - 0.4, 0.15, 0.9, cx, y + 0.1, 0.45, { color: trimC }); b.box(plain(0x1a1a1a, 0.5, 0.6), bw - 0.4, 0.05, 0.05, cx, y + 1.15, 0.88); for (let k = 0; k < 7; k++) b.box(plain(0x1a1a1a, 0.5, 0.6), 0.03, 0.9, 0.03, cx - (bw - 0.5) / 2 + k * (bw - 0.5) / 6, y + 0.25, 0.88); }
          }
        }
        if (o.cols) for (let i = 0; i <= cols; i++) { b.cyl(tm, 0.3, H - 0.6, -w / 2 + i * bw, 0.5, 0.5, { color: trimC });
          if (orn) { b.box(tm, 0.8, 0.4, 0.8, -w / 2 + i * bw, 0.5, 0.5, { color: trimC }); b.box(tm, 0.85, 0.3, 0.85, -w / 2 + i * bw, H - 0.4, 0.5, { color: trimC }); b.cyl(tm, 0.3, 0.3, -w / 2 + i * bw, H - 0.7, 0.5, { r2: 0.42, color: trimC }); } }
      } else if (o.lit) {
        for (let f = 1; f < floors; f++) for (let i = 0; i < w / 4; i++) if (r() < o.lit) b.box(glass[1 + (i % 2)], 1.6, 1.4, 0.2, -w / 2 + 2 + i * 4, f * fh + 1, 0.05);
      }
      if (o.roof) b.at(0, H + 0.2, -d / 2, Math.PI / 2, () => b.roof(o.roof, d, o.roofH || d * 0.3, w, 0, 0, 0, { gable: wall, gableO: { color: col }, detail: orn }));
      if (orn && o.roof) { // chimneys
        const rh = o.roofH || d * 0.3;
        for (let i = 0, n = dr.int(1, 2); i < n; i++) { const cx = dr.range(-w / 3, w / 3), cz = -d / 2 + dr.range(-1, 1); b.box('brick', 0.9, rh + 1.4, 0.7, cx, H, cz); b.box(tm, 1.1, 0.15, 0.9, cx, H + rh + 1.4, cz, { color: trimC, k: 0.7 }); for (const s of [-0.2, 0.2]) b.cyl(plain(0x8a4a30, 0.9), 0.12, 0.4, cx + s, H + rh + 1.55, cz, { n: 8, r2: 0.1, cls: 5 }); }
      } else if (!o.roof && (orn || (o.far && this.ornate > 1))) { // parapet and rooftop plant
        const y = H + (orn ? 0.39 : 0), top = orn ? tm : wall, tc = orn ? trimC : col;
        if (orn) { for (const s of [0, -1]) b.box(top, w, 0.7, 0.25, 0, y, s * d + (s ? 0.125 : -0.125), { color: tc, k: 0.85 }); for (const s of [-1, 1]) b.box(top, 0.25, 0.7, d, s * (w / 2 - 0.125), y, -d / 2, { color: tc, k: 0.85 }); }
        const k = dr(), px = dr.range(-w / 4, w / 4), pz = -d / 2 + dr.range(-d / 5, d / 5);
        if (k < 0.35) { const m = plain(this.era === 90 ? 0x8a9096 : 0x5a4a3a, 0.7, this.era === 90 ? 0.5 : 0); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(plain(0x2a2a2a, 0.6, 0.5), 0.12, 1.5, 0.12, px + i * 0.8, y, pz + j * 0.8); b.cyl(m, 1.3, 2.2, px, y + 1.5, pz, { n: 12 }); b.cyl(m, 1.4, 0.7, px, y + 3.7, pz, { r2: 0.1, n: 12 }); }
        else if (k < 0.75) { b.box(wall, 3, 2.6, 3, px, y, pz, { color: col, k: 0.85 }); b.box(plain(0x707478, 0.6, 0.4), 1.6, 1, 1.2, px + (px > 0 ? -3 : 3), y, pz + 1); }
        if (this.era === 90 && dr() < 0.6) { b.cyl(plain(0x555555, 0.5, 0.6), 0.08, dr.range(4, 9), -px, y, pz, { n: 5, r2: 0.03 }); b.box(plain(0x555555, 0.5, 0.6), 1.6, 0.06, 0.06, -px, y + 3, pz); }
        else if (dr() < 0.5) b.box('brick', 1, 2.2, 0.8, -px * 0.8 + 1, y, -d + 1.5);
      }
    });
    if (!o.far) { const c = Math.cos(ry), s = Math.sin(ry); this.solid(x - s * d / 2, z - c * d / 2, w, d, ry); }
  }
  // rows of houses along both sides of a street running down z
  street(half, z0, z1, pick, o = {}) {
    for (const s of [-1, 1]) {
      let z = z0;
      while (z < z1) {
        const p = pick(this.r), w = p.w || this.r.range(9, 15);
        this.house(s * half, z + w / 2, -s * Math.PI / 2, w - (o.gap || 0), p.d || 10, p.floors || this.r.int(2, 4), p);
        z += w;
      }
    }
  }
  skyline(n, r0, r1, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = (o.a0 ?? 0) + this.r() * ((o.a1 ?? 6.283) - (o.a0 ?? 0)), d = this.r.range(r0, r1), x = Math.cos(a) * d, z = Math.sin(a) * d;
      this.house(x, z, Math.atan2(-x, -z), this.r.range(12, 30), 15, this.r.int(o.f0 || 3, o.f1 || 8), { far: true, y: o.y ?? -1, wall: o.wall || 'concrete', color: o.color ?? 0x9a948a, lit: o.lit, fh: 3.5 });
    }
  }
  // a nipa hut on stilts
  hut(x, z, ry, s = 1) {
    const y = this.height(x, z);
    this.b.at(x, y, z, ry, b => {
      for (const i of [-1, 1]) for (const j of [-1, 1]) b.cyl('pine', 0.12, 1.4, i * 1.8, -0.3, j * 1.4, { n: 6 });
      b.box('planks', 4.2, 0.15, 3.4, 0, 1.1, 0); b.box('bamboo', 4, 2, 3.2, 0, 1.25, 0);
      b.box(plain(0x15100c, 1), 0.9, 1.6, 0.05, 0.6, 1.25, 1.61); b.box(plain(0x15100c, 1), 1, 0.7, 0.05, -1, 2.1, 1.61);
      b.roof('thatch', 4.4, 2, 3.6, 0, 3.1, 0, { over: 0.6, gable: 'bamboo', detail: this.ornate });
      if (this.ornate) {
        for (const i of [-1, 1]) for (const j of [-1, 1]) b.cyl('bamboo', 0.09, 2.1, i * 2, 1.2, j * 1.6, { n: 6 });
        for (const y of [1.3, 2.3, 3.15]) for (const j of [-1, 1]) b.cyl('pine', 0.05, 4.1, 2.05, y, j * 1.64, { rz: Math.PI / 2, n: 6 });
        for (const s of [-1, 1]) b.box('pine', 0.08, 1.7, 0.08, 0.6 + s * 0.49, 1.25, 1.66);
        b.box('bamboo', 1.1, 0.04, 0.7, -1, 2.75, 1.95, { rx: 0.5 });
        for (let i = 0; i < 4; i++) b.box('planks', 0.9, 0.05, 0.25, 0.6, 0.2 + i * 0.25, 2.7 - i * 0.25);
        for (const s of [-1, 1]) b.box('pine', 0.06, 0.08, 1.5, 0.6 + s * 0.45, 0.55, 2.3, { rx: 0.78 });
      }
    }, s);
    this.solid(x, z, 4.2 * s, 3.4 * s, ry);
  }
  shed(x, z, ry, w, d, h, wall = 'planks', roof = 'iron', o = {}) {
    const y = this.height(x, z);
    this.b.at(x, y, z, ry, b => {
      b.box(wall, w, h + 1, d, 0, -1, 0, { color: o.color });
      b.roof(roof, w, w * 0.28, d, 0, h, 0, { gable: wall, gableO: { color: o.color }, detail: this.ornate });
      b.box(plain(0x2a2018, 0.8), 1.1, 2.1, 0.1, 0, 0, d / 2);
      const g = o.lit ? plain(0xffb060, 0.5, 0, 1.5) : plain(0x1c242c, 0.15, 0.5);
      for (let k = -d / 2 + 1.5; k < d / 2 - 1; k += 2.6) for (const s of [-1, 1]) b.box(g, 0.1, 1, 1.1, s * w / 2, h * 0.4, k);
      if (this.ornate) {
        const fr = plain(0x3e3228, 0.8), y = h * 0.4;
        for (let k = -d / 2 + 1.5; k < d / 2 - 1; k += 2.6) for (const s of [-1, 1]) {
          const x = s * (w / 2 + 0.04);
          b.box(fr, 0.16, 0.08, 1.3, x, y - 0.08, k); b.box(fr, 0.12, 0.08, 1.26, x, y + 1, k); b.box(fr, 0.1, 1, 0.05, x, y, k); b.box(fr, 0.1, 0.05, 1.1, x, y + 0.5, k);
          for (const t of [-1, 1]) b.box(fr, 0.12, 1, 0.08, x, y, k + t * 0.59);
        }
        for (const s of [-1, 1]) { b.box(fr, 0.1, 2.2, 0.16, s * 0.6, 0, d / 2 + 0.03); for (const t of [-1, 1]) b.box(fr, 0.18, h, 0.18, s * w / 2, 0, t * d / 2); }
        b.box(fr, 1.4, 0.12, 0.2, 0, 2.1, d / 2 + 0.05); b.box('concrete', 1.6, 0.15, 0.6, 0, -0.03, d / 2 + 0.3);
        b.box('concrete', w + 0.12, 0.6, d + 0.12, 0, -0.3, 0, { k: 0.7 });
        b.cyl(plain(0x2a2a2a, 0.6, 0.5), 0.12, w * 0.28 + 0.8, w * 0.2, h, -d / 4, { n: 8 }); b.cyl(plain(0x2a2a2a, 0.6, 0.5), 0.2, 0.15, w * 0.2, h + w * 0.28 + 0.85, -d / 4, { r2: 0.02, n: 8 });
      }
    });
    this.solid(x, z, w, d, ry);
  }
};
