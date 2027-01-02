// Buildings seen from outside. Methods mixed into SetCtx.
import * as THREE from './three.js';
import { Batch, model, modelSize, instanced, plain, surf } from './build.js';
import { rng, noise2, clamp, smooth, hash } from '../../core/util.js';
import { quality, patch } from './materials.js';
import { building } from './land/arch.js';
import { tower } from './land/street.js';
import { fronts } from './land/windows.js';

export class FACADES {
  // A building whose front faces +z in its own frame. See land/arch.js.
  house(x, z, ry, w, d, floors, o = {}) {
    // draw what the first version of this builder drew, so that later layout stays where it was
    if (!o.drawn) this.skipHouse(w, floors, o);
    if (o.far && !o.detail) return tower(this, x, z, ry, w, d, floors, o);
    return building(this, x, z, ry, w, d, floors, o);
  }
  skipHouse(w, floors, o) {
    const r = this.r;
    if (!o.far || o.detail) {
      const cols = Math.max(1, Math.floor(w / (o.bay || 3)));
      for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) {
        if (f === 0 && o.shop) { if (o.lit) r(); if (o.awning && r() < 0.6) r(); continue; }
        if (f === 0 && i === (cols >> 1)) continue;
        if (o.lit && r() < o.lit) r();
      }
    } else if (o.lit) for (let f = 1; f < floors; f++) for (let i = 0; i < w / 4; i++) r();
  }
  // rows of houses along both sides of a street running down z
  street(half, z0, z1, pick, o = {}) {
    for (const s of [-1, 1]) {
      let z = z0;
      while (z < z1) {
        const p = pick(this.r), w = p.w || this.r.range(9, 15), fl = p.floors || this.r.int(2, 4), E = this.streetOf;
        if (E) { // keep the row between the cross streets
          const a = Math.max(z, E.end0), c = Math.min(z + w, E.end1);
          if (c - a < 5) { this.skipHouse(w, fl, p); z += w; continue; }
          if (c - a < w) { this.skipHouse(w, fl, p); this.house(s * half, (a + c) / 2, -s * Math.PI / 2, c - a, p.d || 10, fl, { ...p, drawn: true }); z += w; continue; }
        }
        this.house(s * half, z + w / 2, -s * Math.PI / 2, w - (o.gap || 0), p.d || 10, fl, p);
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
      const F = fronts(this); let n = 0;
      for (let k = -d / 2 + 1.5; k < d / 2 - 1; k += 2.6) for (const s of [-1, 1]) { b.push(s * (w / 2 + 0.02), h * 0.4, k, s * Math.PI / 2); F.pane(b, 1.1, 1, 0, 0, 0, { room: ['colonial', 'office40', 'bedroom', 'parlour'][n++ % 4], lit: !!o.lit, level: o.lit ? 1.2 : undefined, r: (n * 0.37) % 1, curtain: n % 3 ? 1 : 5, bars: [2, 2], tint: o.lit ? 0xffc890 : 0xd0d8e0 }); b.pop(); }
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
