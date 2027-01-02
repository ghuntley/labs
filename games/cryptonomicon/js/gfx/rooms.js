// Room shells with windows, wainscot and trim. Methods mixed into SetCtx.
import * as THREE from './three.js';
import { Batch, model, modelSize, instanced, plain, surf } from './build.js';
import { rng, noise2, clamp, smooth, hash } from '../../core/util.js';
import { quality, patch } from './materials.js';
import { vista } from './vista.js';

export class ROOMS {
  // A closed room. Windows are openings on the given walls.
  room(w, d, h, { floor = 'floor', wall = 'plaster', ceil = 'plaster', wains = 'panel', wallC, floorC, ceilC, win = ['n', 'w'], winW = 1.6, winH = 2.2, sill = 1, every = 4, beams, outside = 0xbfd4e8, glow = 2.2, trim = 'wood', frame = 0x3a2a1e, skirt = true, vista: view = 'city', dado, dadoH = 1.3, curtain } = {}) {
    this.indoor = true; this.camMax = 4.2; this.ceil = h; this.b.age = 0.4;
    const b = this.b, hw = w / 2, hd = d / 2;
    b.ao = (p, n) => { // soft corner occlusion
      const dx = hw - Math.abs(p.x), dz = hd - Math.abs(p.z), dy = Math.min(p.y, h - p.y);
      const e = Math.abs(n.y) > 0.7 ? Math.min(dx, dz) : Math.abs(n.x) > 0.7 ? Math.min(dz, dy) : Math.min(dx, dy);
      return 0.55 + 0.45 * smooth(e / 1.6);
    };
    b.box(floor, w, 0.2, d, 0, -0.2, 0, { color: floorC, seg: 10, shell: true });
    this.shellOf = { floor, wall, ceil, wains, trim, w, d, h, boxed: true, outside, glow };
    this.fit = { dado, dadoH, curtain, winW, winH, sill };
    if (ceil) b.box(ceil, w, 0.2, d, 0, h, 0, { color: ceilC, seg: 8, k: 0.8, shell: true });
    const walls = { n: [0, -hd, 0, w], s: [0, hd, Math.PI, w], w: [-hw, 0, Math.PI / 2, d], e: [hw, 0, -Math.PI / 2, d] };
    this.windows = [];
    for (const [k, [x, z, ry, len]] of Object.entries(walls)) {
      b.at(x, 0, z, ry, () => {
        const cnt = win.includes(k) ? Math.max(1, Math.floor(len / every)) : 0, holes = [];
        for (let i = 0; i < cnt; i++) holes.push(-len / 2 + (i + 0.5) * len / cnt);
        const slabW = (m, x0, x1, y0, y1) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) b.box(m, x1 - x0, y1 - y0, 0.3, (x0 + x1) / 2, y0, -0.15, { color: wallC, shell: true }); };
        const W = (x0, x1, y0, y1) => { if (!dado || y0 >= dadoH) return slabW(wall, x0, x1, y0, y1); slabW(dado, x0, x1, y0, Math.min(y1, dadoH)); slabW(wall, x0, x1, dadoH, y1); };
        let cur = -len / 2;
        for (const c of holes) {
          W(cur, c - winW / 2, 0, h); W(c - winW / 2, c + winW / 2, 0, sill); W(c - winW / 2, c + winW / 2, sill + winH, h); cur = c + winW / 2;
          const fm = this.scheme && trim?.room && frame === 0x3a2a1e ? trim : plain(frame, 0.6);
          b.box(fm, winW, 0.08, 0.36, c, sill - 0.04, -0.12); b.box(fm, 0.06, winH, 0.08, c, sill, -0.2); b.box(fm, winW, 0.06, 0.08, c, sill + winH * 0.55, -0.2);
          for (const s of [-1, 1]) b.box(fm, 0.08, winH, 0.12, c + s * winW / 2, sill, -0.15);
          b.box(fm, winW + 0.1, 0.08, 0.12, c, sill + winH - 0.04, -0.15);
          if (this.ornate) { // architrave, glazing bars and a moulded sill
            for (const s of [-1, 1]) b.box(fm, 0.1, winH + 0.1, 0.04, c + s * (winW / 2 + 0.07), sill - 0.02, 0.02);
            b.box(fm, winW + 0.34, 0.12, 0.06, c, sill + winH + 0.04, 0.03); b.box(fm, winW + 0.3, 0.04, 0.14, c, sill - 0.06, 0.07);
            if (winH > 1.5) b.box(fm, winW, 0.04, 0.06, c, sill + winH * 0.27, -0.2);
            if (winW > 2.2) for (const s of [-1, 1]) b.box(fm, 0.04, winH, 0.06, c + s * winW / 4, sill, -0.2);
          }
          this.far.at(x, 0, z, ry, f => f.quad(vista(this, outside, glow, view), winW + 3, winH + 2.4, c, sill - 1.4, -1.2, { uv: 'keep', rep: [1, 1] }));
          const cs = Math.cos(ry), sn = Math.sin(ry); this.windows.push({ x: x + c * cs, z: z - c * sn, k, y: sill, w: winW, h: winH, nx: sn, nz: cs });
        }
        W(cur, len / 2, 0, h);
        if (wains && trim) { const wh = Math.min(sill - 0.05, 1.1) || 1.1; b.box(wains, len, cnt ? wh : 1.1, 0.06, 0, 0, 0.03); b.box(trim, len, 0.06, 0.1, 0, cnt ? wh : 1.1, 0.05);
          if (this.ornate) { // stiles and a plinth divide the wainscot into panels
            const H = cnt ? wh : 1.1, n = Math.max(1, Math.round(len / 1.1));
            b.box(trim, len, 0.16, 0.09, 0, 0, 0.045); b.box(trim, len, 0.03, 0.13, 0, H + 0.06, 0.065);
            for (let i = 0; i <= n; i++) b.box(trim, 0.08, H - 0.16, 0.08, -len / 2 + 0.04 + i * (len - 0.08) / n, 0.16, 0.04);
          } }
        else if (skirt && trim) { if (this.ornate) { b.box(trim, len, 0.1, 0.05, 0, 0, 0.025); b.box(trim, len, 0.06, 0.03, 0, 0.1, 0.015); } else b.box(trim, len, 0.15, 0.04, 0, 0, 0.02); }
        if (ceil && trim) { if (this.ornate) { b.box(trim, len, 0.06, 0.2, 0, h - 0.06, 0.1); b.box(trim, len, 0.1, 0.11, 0, h - 0.16, 0.055); b.box(trim, len, 0.05, 0.05, 0, h - 0.21, 0.025); } else b.box(trim, len, 0.14, 0.1, 0, h - 0.14, 0.05); }
      });
    }
    if (beams && trim) for (let x = -hw + 1.5; x < hw; x += beams) { b.box(trim, 0.25, 0.3, d, x, h - 0.3, 0); if (this.ornate) for (const s of [-1, 1]) { b.box(trim, 0.22, 0.25, 0.3, x, h - 0.55, s * (hd - 0.15)); b.box(trim, 0.2, 0.15, 0.15, x, h - 0.7, s * (hd - 0.075)); } }
    b.ao = null;
    this.area(-hw + 0.3, hw - 0.3, -hd + 0.3, hd - 0.3); this.spawn = { x: 0, z: hd - 1.5, yaw: Math.PI };
    this.W = hw; this.D = hd; this.shellOf.wainH = wains && trim ? (this.windows.length ? Math.min(sill - 0.05, 1.1) || 1.1 : 1.1) : 0;
  }
  hang(x, z, color = 0xffc890, power = 14, range = 12) { this.b.put('bulb', x, this.ceil, z); this.lamp(x, this.ceil - 1.1, z, color, power, range); }
};
