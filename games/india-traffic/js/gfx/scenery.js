// Turns the street plan into chunked static geometry.
import { Geo, M, shade, mixc, rgb } from './geo.js';
import { vehicleBuilder, VARIANTS } from './models.js';
import { PAINT } from '../vehicles.js';
import { cells } from './atlas.js';
import { city, XS, ZS, CHOWK, WALK, SEA_X, KERB } from '../city.js';
import { rng } from '../util.js';

const CH = 110;
const WALLS = {
  bazaar: [0xe8a33d, 0xd9667a, 0x5fa8a0, 0xe6c35c, 0x7fa7d9, 0xe07b4f, 0xc9d6a3, 0xf0e0c0, 0xb583c4, 0xef9a9a],
  colony: [0xf0d9b5, 0xe9b8a0, 0xcfe0c3, 0xf3e3a1, 0xbfd7e6, 0xe8c5c5, 0xd8cfc4],
  station: [0xd9b48a, 0xc98f6b, 0xe3cfa6, 0xb7a58f, 0xd6a6a0, 0xa9bfa8],
  sea: [0xf6e7c8, 0xf4c7b8, 0xbfe3d6, 0xfbe3a0, 0xc9dcf0, 0xf7f3ea],
  film: [0xf2d0e0, 0xfff0d0, 0xd0c4f0, 0xffd8b0, 0xc8ecec],
  transport: [0xb8a48c, 0x9aa5a8, 0xc4b49a, 0xa89880],
  tech: [0x5d8aa8, 0x4f7f86, 0x6c7fa8, 0x7a95a5, 0x3f6f8f],
  maidan: [0xe8d8b8],
};
const AWN = [0xd32f2f, 0x1976d2, 0xf9a825, 0x388e3c, 0xf57c00, 0x8e24aa, 0x00897b];
const TRIM = [0xfff8e7, 0x6d4c41, 0x2e5e4e, 0x8c2f39, 0x37507a];

export class Scenery {
  constructor(detail = 1) {
    this.detail = detail;
    this.chunks = new Map();
    this.lights = []; // [x, z, r, color, strength] baked into the night light map
    this.glows = [];  // lamp heads for halos
    this.build();
  }
  at(x, z, layer = 'main') {
    const k = `${Math.floor(x / CH)},${Math.floor(z / CH)}`;
    let c = this.chunks.get(k);
    if (!c) { c = { main: new Geo(8192), fine: new Geo(4096), x: (Math.floor(x / CH) + 0.5) * CH, z: (Math.floor(z / CH) + 0.5) * CH }; this.chunks.set(k, c); }
    return c[layer];
  }
  light(x, z, r, col, k = 1) { this.lights.push([x, z, r, col, k]); }

  build() {
    this.ground();
    for (const s of city.solids) {
      const f = this['b_' + s.kind];
      if (f) f.call(this, s, this.at(s.x, s.z), this.at(s.x, s.z, 'fine'), rng(s.seed ?? Math.floor(s.x * 73 + s.z * 131)));
    }
    for (const p of city.props) {
      if (p.smash) continue;
      const f = this['p_' + p.kind];
      if (f) f.call(this, p, this.at(p.x, p.z), this.at(p.x, p.z, 'fine'), rng(Math.floor(p.seed * 1e9)));
    }
    for (const r of city.ramps) this.ramp(r);
    this.chowk();
    this.dress();
    this.metro();
    this.wires();
    this.skyline();
    this.signals();
  }

  // ------------------------------------------------------------ ground dressing
  ground() {
    for (const b of city.blocks) {
      const g = this.at(b.x, b.z);
      // pavement ring with painted kerb
      const pave = b.district === 'tech' ? 0xa39e96 : b.district === 'bazaar' ? 0x968670 : 0x9e9384;
      const ring = (x0, z0, x1, z1) => {
        // split long strips so they can stop at the chowk
        const horiz = x1 - x0 > z1 - z0, len = horiz ? x1 - x0 : z1 - z0, n = Math.ceil(len / 6);
        for (let i = 0; i < n; i++) {
          const a0 = i / n, a1 = (i + 1) / n;
          const X0 = horiz ? x0 + len * a0 : x0, X1 = horiz ? x0 + len * a1 : x1, Z0 = horiz ? z0 : z0 + len * a0, Z1 = horiz ? z1 : z0 + len * a1;
          if (b.cut && Math.hypot((X0 + X1) / 2, (Z0 + Z1) / 2) < CHOWK.ring + 3) continue;
          g.paint(shade(pave, 0.94 + ((i * 7) % 5) * 0.025));
          g.floor(X0, Z0, X1, Z1, KERB);
        }
      };
      ring(b.x0, b.z0, b.x1, b.iz0); ring(b.x0, b.iz1, b.x1, b.z1);
      ring(b.x0, b.iz0, b.ix0, b.iz1); ring(b.ix1, b.iz0, b.x1, b.iz1);
      const kerb = (ax, az, bx, bz) => {
        const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 1.5);
        for (let i = 0; i < n; i++) {
          const x0 = ax + ((bx - ax) * i) / n, z0 = az + ((bz - az) * i) / n, x1 = ax + ((bx - ax) * (i + 1)) / n, z1 = az + ((bz - az) * (i + 1)) / n;
          if (b.cut && Math.hypot(x0, z0) < CHOWK.ring + 3) continue;
          const near = i < 8 || i > n - 9;
          g.paint(near || b.district === 'tech' || b.district === 'sea' ? (i % 2 ? 0x222222 : 0xe8c020) : i % 2 ? 0x8d857a : 0xcfc8ba);
          g.quad([x0, 0, z0], [x1, 0, z1], [x1, KERB, z1], [x0, KERB, z0]);
        }
      };
      kerb(b.x0, b.z1, b.x1, b.z1); kerb(b.x1, b.z0, b.x0, b.z0); kerb(b.x1, b.z1, b.x1, b.z0); kerb(b.x0, b.z0, b.x0, b.z1);
      // interior floor
      const inner = b.green ? 0x5d7f3a : b.dirt ? 0xa47c55 : b.special === 'towyard' || b.special === 'dhaba' ? 0x9c8468 : b.special === 'market' ? 0xa08468 : b.district === 'tech' ? 0xaaa59c : 0x8c7c6a;
      g.paint(inner);
      if (b.cut) {
        // fill around the roundabout with a fan-free grid
        const n = 12;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const x0 = b.ix0 + ((b.ix1 - b.ix0) * i) / n, x1 = b.ix0 + ((b.ix1 - b.ix0) * (i + 1)) / n;
          const z0 = b.iz0 + ((b.iz1 - b.iz0) * j) / n, z1 = b.iz0 + ((b.iz1 - b.iz0) * (j + 1)) / n;
          const cl = (x, z) => { const d = Math.hypot(x, z), m = CHOWK.ring + WALK; return d < m ? [x / d * m, 0.05, z / d * m] : [x, 0.05, z]; };
          g.quad(cl(x0, z1), cl(x1, z1), cl(x1, z0), cl(x0, z0));
        }
      } else if (b.green) {
        const R = rng(b.i * 9 + b.j), n = 8;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          g.paint(shade(inner, b.special === 'maidan' ? (i % 2 ? 0.93 : 1.05) : R.range(0.9, 1.08)));
          const w = (b.ix1 - b.ix0) / n, d = (b.iz1 - b.iz0) / n;
          g.floor(b.ix0 + i * w, b.iz0 + j * d, b.ix0 + (i + 1) * w, b.iz0 + (j + 1) * d, 0.05);
        }
      } else if (b.special) {
        const R = rng(b.i * 9 + b.j + 3), n = Math.round((b.ix1 - b.ix0) / 6), m = Math.round((b.iz1 - b.iz0) / 6), w = (b.ix1 - b.ix0) / n, d = (b.iz1 - b.iz0) / m;
        const paved = b.special === 'station' || b.special === 'market' || b.special === 'studio' || b.special === 'towers';
        for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
          g.paint(shade(inner, paved ? ((i + j) % 2 ? 0.9 : 1.04) * R.range(0.97, 1.03) : R.range(0.9, 1.08)));
          g.floor(b.ix0 + i * w, b.iz0 + j * d, b.ix0 + (i + 1) * w, b.iz0 + (j + 1) * d, 0.05);
        }
      } else g.floor(b.ix0, b.iz0, b.ix1, b.iz1, 0.05);
    }
    for (const gl of city.galis) {
      if (gl.open) continue;
      const g = this.at((gl.x0 + gl.x1) / 2, (gl.z0 + gl.z1) / 2);
      g.paint(0x8f8273); g.floor(gl.x0, gl.z0, gl.x1, gl.z1, 0.07);
    }
    // outer pavement and promenade
    const gN = (x, z, x0, z0, x1, z1, col) => { const g = this.at(x, z); g.paint(col); g.boxMM(x0, 0, z0, x1, KERB, z1, 'b'); };
    for (let i = 0; i < 6; i++) {
      gN(XS[i] + 50, ZS[0] - 10, XS[i], ZS[0] - 7 - WALK - 30, XS[i + 1], ZS[0] - 7, 0xa89c8c);
      gN(XS[i] + 50, ZS[6] + 10, XS[i], ZS[6] + 7.5, XS[i + 1], ZS[6] + 7.5 + WALK + 30, 0xa89c8c);
      gN(XS[6] + 10, ZS[i] + 50, XS[6] + 7.5, ZS[i], XS[6] + 7.5 + WALK + 30, ZS[i + 1], 0xa89c8c);
    }
    const px = XS[0] - 8.5;
    for (let z = -440; z < 440; z += 40) {
      const g = this.at(px - 10, z + 20);
      for (let k = 0; k < 10; k++) {
        g.paint(k % 2 ? 0xc9a58a : 0xbfae98); g.floor(SEA_X + 9, z + k * 4, px, z + k * 4 + 4, KERB);
        g.paint(0x9c5b45); g.floor(px - 12, z + k * 4, px - 11, z + k * 4 + 4, KERB + 0.01);
      }
      for (let k = 0; k < 20; k++) { g.paint(k % 2 ? 0x222222 : 0xe8c020); g.quad([px, 0, z + k * 2 + 2], [px, 0, z + k * 2], [px, KERB, z + k * 2], [px, KERB, z + k * 2 + 2]); }
      g.paint(0xd8cbb5); g.boxMM(SEA_X + 7.6, -3, z, SEA_X + 9, 1.0, z + 40, 'bns');
      g.paint(0xefe6d6); g.boxMM(SEA_X + 7.5, 1.0, z, SEA_X + 9.15, 1.12, z + 40, 'bns');
      // tetrapods
      const R = rng(z + 999);
      for (let k = 0; k < 16 * this.detail + 6; k++) {
        g.paint(shade(0x8f8a84, R.range(0.7, 1.1)));
        const x = SEA_X + R.range(-1, 6.5), zz = z + R() * 40;
        g.push(x, -1.6 + (x - SEA_X) * 0.12, zz, R() * 6, R() - 0.5, R() - 0.5);
        for (let a = 0; a < 4; a++) { const an = a * 2.094; g.rod([0, 0, 0], a === 3 ? [0, 1.5, 0] : [Math.cos(an) * 1.4, -0.5, Math.sin(an) * 1.4], 0.55, 0.3, 5, true); }
        g.pop();
      }
    }
    // road markings
    for (const e of city.edges) {
      const g = this.at(e.mx, e.mz);
      const s0 = e.t0 + 4, s1 = e.len - e.t1 - 4;
      const mark = (s, l, len, w) => {
        const cx = e.a.x + e.dx * s + e.dz * l, cz = e.a.z + e.dz * s - e.dx * l;
        const hx = e.axis === 'x' ? len / 2 : w / 2, hz = e.axis === 'x' ? w / 2 : len / 2;
        g.floor(cx - hx, cz - hz, cx + hx, cz + hz, 0.02);
      };
      const R = rng(e.id + 5);
      const worn = e.district === 'bazaar' || e.district === 'transport';
      for (let s = s0; s < s1; s += 7) {
        if (worn && R() < 0.55) continue;
        g.paint(worn ? 0xa8a294 : 0xd8d4c8);
        if (!(e.axis === 'z' && e.a.x === city.metro.x)) mark(s, 0, 3, 0.16);
        if (e.w >= 7.5) { g.paint(0xbdb8ac); mark(s, e.w / 2, 2.5, 0.13); mark(s, -e.w / 2, 2.5, 0.13); }
      }
      for (const [s, n] of [[e.t0 + 1.2, e.a], [e.len - e.t1 - 1.2, e.b]]) {
        if (n.chowk || (worn && !n.signal)) continue;
        g.paint(0xd0ccc0);
        for (let l = -e.w + 0.8; l < e.w - 0.5; l += 1.3) mark(s, l, 3, 0.6);
      }
    }
  }

  // ------------------------------------------------------------ generic buildings
  b_building(s, g, f, R) {
    const st = s.style;
    const col = R.pick(WALLS[st] || WALLS.colony);
    if (st === 'tech') return this.tower(s, g, f, R, col);
    const outer = s.x > XS[6] || s.z < ZS[0] || s.z > ZS[6];
    const fh = 3.3, floors = Math.max(1, Math.round((s.h - 4) / fh)), H = 4 + floors * fh;
    s.top = H;
    const faces = { s: [s.x, s.z1, 0, s.w], n: [s.x, s.z0, Math.PI, s.w], e: [s.x1, s.z, Math.PI / 2, s.d], w: [s.x0, s.z, -Math.PI / 2, s.d] };
    // which faces look onto a street
    const open = Object.keys(faces).filter((k) => {
      if (k === s.face) return true;
      if (outer) return false;
      const [x, z, a] = faces[k];
      const ox = x + Math.sin(a) * 6, oz = z + Math.cos(a) * 6;
      return nearStreet(ox, oz);
    });
    g.paint(col);
    g.boxMM(s.x0, 0, s.z0, s.x1, H, s.z1, 'bt', 0.62);
    // roof
    g.paint(0x8a837a); g.floor(s.x0, s.z0, s.x1, s.z1, H);
    const trim = st === 'sea' ? R.pick([0xffffff, 0x4db6ac, 0xe57373, 0x64b5f6]) : R.pick(TRIM);
    g.paint(mixc(col, 0xffffff, 0.35));
    const t = 0.25, ph = 0.9;
    g.boxMM(s.x0, H, s.z0, s.x1, H + ph, s.z0 + t); g.boxMM(s.x0, H, s.z1 - t, s.x1, H + ph, s.z1);
    g.boxMM(s.x0, H, s.z0 + t, s.x0 + t, H + ph, s.z1 - t); g.boxMM(s.x1 - t, H, s.z0 + t, s.x1, H + ph, s.z1 - t);

    if (st === 'transport') return this.godown(s, g, f, R, col, faces, H);

    // rooftop clutter: black water tanks, stair room, dish, the odd billboard
    if (!outer || R() < 0.5) {
      const rx = s.x + R.range(-s.w / 4, s.w / 4), rz = s.z + R.range(-s.d / 4, s.d / 4);
      g.paint(shade(col, 0.9)); g.box(rx, H + 1.3, rz, 3, 2.6, 3);
      const tanks = R.int(1, 3);
      for (let i = 0; i < tanks; i++) {
        g.paint(R() < 0.85 ? 0x1e1e22 : 0xe8e8e8, { gloss: 0.35 });
        g.lathe(rx - 0.8 + (i % 2) * 1.5, H + 2.6, rz + (i > 1 ? 0.9 : -0.5) + (i === 1 ? 0.6 : 0), [[0.62, 0], [0.68, 0.5], [0.62, 1.0], [0.66, 1.2], [0.3, 1.4], [0, 1.42]], 8);
      }
      if (R() < 0.3 && this.detail > 0.6) { f.paint(0xdddddd); f.push(s.x0 + 1.5, H + 1.4, s.z0 + 1.5, R() * 6, 0.9); f.lathe(0, 0, 0, [[0, 0], [0.5, 0.2]], 8); f.pop(); f.paint(0x555555); f.box(s.x0 + 1.5, H + 0.7, s.z0 + 1.5, 0.08, 1.4, 0.08); }
      if (R() < 0.12 && s.w > 9) { // rooftop garden or tin shed
        g.paint(R.pick([0x3f7fbf, 0x4c8c4a, 0xa0522d]), { cell: cells.tin }); g.box(s.x0 + s.w * 0.7, H + 1.1, s.z, 3.5, 2.2, 3.5);
      }
    }
    const [fx, fz, fa, fw] = faces[s.face];
    if ((st === 'film' || st === 'station' || st === 'sea' || R() < 0.12) && fw > 11 && R() < (st === 'film' ? 0.75 : 0.35) && H < 26) {
      const cell = st === 'film' || R() < 0.5 ? R.pick(cells.posters) : R.pick(cells.ads);
      this.billboard(g, fx - Math.sin(fa) * 2, H, fz - Math.cos(fa) * 2, fa, Math.min(fw - 1, 14), cell);
    }

    const winStyle = R.int(0, 2), balcony = R() < (st === 'colony' ? 0.8 : 0.5);
    const shutterCol = R.pick([0x2e7d5b, 0x2f6690, 0x7b4a2a, 0x3c8d8c, 0xa33b3b]);
    for (const k of open) {
      const [x, z, a, w] = faces[k];
      const main = k === s.face;
      g.push(x, 0, z, a); f.push(x, 0, z, a);
      // ---- ground floor
      if (s.shop && (main || R() < 0.6)) {
        const n = Math.max(1, Math.round(w / 5)), bw = w / n;
        for (let i = 0; i < n; i++) {
          const cx = -w / 2 + bw * (i + 0.5), sw = bw - 0.7;
          const closed = R() < 0.15;
          if (closed) { g.paint(R.pick([0x9fb4c4, 0xc4b49f, 0x9fc4a8]), { cell: cells.shutter }); g.panel(cx, 1.45, 0.03, sw, 2.8); }
          else {
            g.paint(0xffffff, { cell: R.pick(cells.interior), mode: M.GLOW, emit: 1.1 });
            g.panel(cx, 1.45, 0.03, sw, 2.8);
            if (!outer && main) {
              const ox = x + Math.cos(a) * cx + Math.sin(a) * 2.5, oz = z - Math.sin(a) * cx + Math.cos(a) * 2.5;
              this.light(ox, oz, 7, R.pick([0xffc070, 0xfff0d0, 0xffd090, 0xc0e0ff]), 0.55);
            }
          }
          g.paint(shade(col, 0.7)); g.box(cx - bw / 2 + 0.17, 1.5, 0.1, 0.34, 3, 0.2, 'bn');
          const sign = R.pick(cells.shops);
          g.paint(0x333333); g.box(cx, 3.5, 0.12, sw + 0.3, 1.15, 0.24, 'n');
          g.paint(0xffffff, { cell: sign, mode: M.GLOW, emit: 0.9 }); g.panel(cx, 3.5, 0.25, sw + 0.2, 1.08);
          if (R() < 0.6 && !closed) {
            const ac = R.pick(AWN), d = R.range(1.1, 1.7), stripes = this.detail > 0.6 && !outer ? 6 : 1;
            for (let q = 0; q < stripes; q++) {
              const x0 = cx - sw / 2 + (sw * q) / stripes, x1 = x0 + sw / stripes;
              f.paint(q % 2 ? 0xf5f0e6 : ac);
              f.quad([x0, 2.45, d], [x1, 2.45, d], [x1, 2.95, 0.05], [x0, 2.95, 0.05]);
              f.quad([x0, 2.2, d], [x1, 2.2, d], [x1, 2.45, d], [x0, 2.45, d]);
            }
          }
          if (!closed && !outer && this.detail > 0.6 && R() < 0.5) { // goods spilling out
            for (let q = 0; q < 3; q++) { f.paint(R.pick(AWN)); f.box(cx - sw / 2 + 0.5 + q * 0.7, 0.45, 0.4, 0.6, 0.6, 0.5); f.paint(R.pick([0xffb300, 0xe53935, 0x7cb342, 0xff7043])); f.ball(cx - sw / 2 + 0.5 + q * 0.7, 0.78, 0.4, 0.28, 0.14, 0.24, 5, 2); }
          }
        }
      } else {
        g.paint(shade(col, 0.75)); g.panel(0, 0.5, 0.02, w, 1.0);
        if (main) { g.paint(0x5d4037); g.panel(0, 1.3, 0.04, 1.6, 2.5); }
        if (w > 8 && R() < 0.5) { g.paint(0xffffff, { cell: R.pick(cells.wallArt) }); g.panel(w / 4, 1.9, 0.04, 4.4, 2.2); }
      }
      // ---- upper floors
      const bays = Math.max(1, Math.floor(w / 3.4)), bw = w / bays;
      const lite = outer || this.detail < 0.6;
      for (let fl = 0; fl < floors; fl++) {
        const y = 4 + fl * fh + 0.2;
        g.paint(st === 'sea' ? trim : shade(col, 1.12));
        if (!lite || st === 'sea') g.box(0, y, 0.12, w, 0.18, 0.26, 'n');
        const runBalc = balcony && main && (fl + winStyle) % 2 === 0 && !lite;
        if (runBalc) {
          g.paint(shade(col, 0.95)); g.box(0, y + 0.05, 0.6, w - 0.8, 0.16, 1.2, 'n');
          if (st === 'bazaar') { g.paint(shutterCol); g.box(0, y + 0.55, 1.17, w - 0.8, 0.9, 0.08, 'nb'); for (let i = 0; i <= bays; i++) { f.paint(shutterCol); f.box(-w / 2 + 0.45 + ((w - 0.9) * i) / bays, y + 1.6, 1.12, 0.1, 3, 0.1, 'tb'); } }
          else {
            g.paint(mixc(col, trim, 0.5)); g.box(0, y + 0.5, 1.17, w - 0.8, 0.8, 0.1, 'n');
          }
          for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.45), y + 0.5, 0.6, 0.1, 0.8, 1.2, 'nb');
        }
        for (let i = 0; i < bays; i++) {
          const cx = -w / 2 + bw * (i + 0.5), wy = y + 1.65, seed = R();
          const ww = winStyle === 2 ? 1.9 : 1.4, wh = runBalc ? 2.2 : 1.6, wY = runBalc ? y + 1.25 : wy;
          if (lite) {
            g.paint(seed < 0.5 ? 0x39424e : 0x4a4038, { mode: M.GLASS, gloss: 0.5, emit: 1.3, aux: seed });
            g.panel(cx, wY, 0.03, ww, wh);
            continue;
          }
          g.paint(trim === 0xfff8e7 || st === 'sea' ? 0xfafafa : mixc(trim, 0xffffff, 0.5));
          g.panel(cx, wY, 0.02, ww + 0.3, wh + 0.3);
          if (winStyle === 1 && !runBalc) {
            g.paint(seed < 0.45 ? 0xffe2b0 : 0x8090a0, { cell: cells.grille, mode: M.NIGHT, emit: 1.6, aux: 0.1 + seed * 0.9 });
            g.panel(cx, wY, 0.04, ww, wh);
          } else {
            g.paint(0x2c3644, { mode: M.GLASS, gloss: 0.8, emit: 1.5, aux: seed });
            g.panel(cx, wY, 0.04, ww, wh);
            f.paint(0x3a3030); f.panel(cx, wY, 0.05, 0.06, wh);
          }
          if (st === 'bazaar' || (winStyle === 0 && st !== 'sea')) {
            f.paint(shutterCol);
            for (const sx of [-1, 1]) f.box(cx + sx * (ww / 2 + 0.42), wY, 0.06, 0.55, wh, 0.06, 'n');
          }
          if (!runBalc) { // chajja sunshade
            g.paint(st === 'sea' ? trim : shade(col, 0.85));
            g.box(cx, wY + wh / 2 + 0.28, 0.3, ww + 0.7, 0.1, 0.6, 'n');
          }
          const r = R();
          if (r < 0.16 && !runBalc && st !== 'bazaar') { f.paint(0xe6e6e0); f.box(cx + 0.3, wY - wh / 2 - 0.45, 0.25, 0.8, 0.5, 0.45, 'n'); f.paint(0x555555); f.panel(cx + 0.15, wY - wh / 2 - 0.45, 0.48, 0.36, 0.36); }
          else if (r < 0.42 && runBalc) { // laundry
            for (let q = 0; q < 4; q++) {
              f.paint(R.pick([0xe91e63, 0xffeb3b, 0x00bcd4, 0xff5722, 0x8bc34a, 0xffffff, 0x9c27b0]), { mode: M.CLOTH, aux: 0.5 });
              const lx = cx - 1.1 + q * 0.6, ll = R.range(0.6, 1.3);
              f.quad([lx, y + 2.3 - ll, 1.0], [lx + 0.5, y + 2.3 - ll, 1.0], [lx + 0.5, y + 2.3, 1.0], [lx, y + 2.3, 1.0]);
            }
          } else if (r < 0.55 && runBalc) {
            f.paint(0xb5603a); f.box(cx, y + 1.05, 1.15, 0.4, 0.3, 0.3);
            f.paint(0x4c8c3a, { mode: M.LEAF, aux: 0.3 }); f.ball(cx, y + 1.4, 1.15, 0.35, 0.3, 0.3, 5, 3);
          }
        }
      }
      if (st === 'sea' && main) { // deco fins
        g.paint(trim);
        g.box(0, H + 1, 0.2, Math.min(4, w / 3), 4, 0.5, 'n');
        for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.3), H / 2 + 2, 0.2, 0.5, H - 4, 0.4, 'n');
      }
      if (st === 'bazaar' && main && R() < 0.3) { // jharokha
        const y = 4 + fh * Math.min(1, floors - 1) + 0.3;
        g.paint(shutterCol); g.box(0, y + 1.2, 0.7, 2.6, 2.4, 1.4, 'n');
        g.paint(0xffffff, { cell: cells.jali, mode: M.NIGHT, emit: 0.8, aux: 0.3 }); g.panel(0, y + 1.3, 1.42, 2.0, 1.5);
        g.paint(0xa0522d); g.push(0, y + 2.4, 0.7); g.lathe(0, 0, 0, [[1.9, 0], [0.2, 1.0]], 4, { a0: Math.PI / 4, a1: Math.PI * 2.25, sz: 0.6 }); g.pop();
      }
      g.pop(); f.pop();
    }
    // a few windows on the blind sides so courtyards aren't bare
    if (!outer) for (const k of Object.keys(faces)) {
      if (open.includes(k)) continue;
      const [x, z, a, w] = faces[k];
      g.push(x, 0, z, a);
      for (let fl = 0; fl < floors; fl++) for (let i = -1; i <= 1; i += 2) {
        if (w < 8 && i > 0) continue;
        g.paint(0x39424e, { mode: M.GLASS, gloss: 0.5, emit: 1.2, aux: R() });
        g.panel(w < 8 ? 0 : (i * w) / 4, 4 + fl * fh + 1.8, 0.03, 1.3, 1.4);
      }
      g.pop();
    }
  }

  billboard(g, x, y, z, a, w, cell) {
    const h = w / cell.aspect;
    g.push(x, y, z, a);
    g.paint(0x3a3a3a);
    for (const s of [-0.35, 0, 0.35]) g.box(s * w, 1.5 + h / 4, -0.3, 0.25, 3 + h / 2, 0.25);
    g.box(0, 2.5 + h / 2, -0.1, w + 0.4, h + 0.4, 0.25, '');
    g.paint(0xffffff, { cell, mode: M.GLOW, emit: 0.9 });
    g.panel(0, 2.5 + h / 2, 0.04, w, h);
    g.pop();
  }

  godown(s, g, f, R, col, faces, H) {
    const roofC = R.pick([0x5b7c99, 0x8c5a48, 0x6f8f72, 0x9a9a9a]);
    const alongX = s.w > s.d, rh = 3;
    g.paint(roofC, { gloss: 0.3 });
    const { x0, x1, z0, z1, x, z } = s;
    if (alongX) {
      g.quad([x0, H, z1], [x1, H, z1], [x1, H + rh, z], [x0, H + rh, z]); g.quad([x1, H, z0], [x0, H, z0], [x0, H + rh, z], [x1, H + rh, z]);
      g.paint(col); g.tri3([x1, H, z1], [x1, H, z0], [x1, H + rh, z]); g.tri3([x0, H, z0], [x0, H, z1], [x0, H + rh, z]);
    } else {
      g.quad([x1, H, z1], [x1, H, z0], [x, H + rh, z0], [x, H + rh, z1]); g.quad([x0, H, z0], [x0, H, z1], [x, H + rh, z1], [x, H + rh, z0]);
      g.paint(col); g.tri3([x0, H, z1], [x1, H, z1], [x, H + rh, z1]); g.tri3([x1, H, z0], [x0, H, z0], [x, H + rh, z0]);
    }
    const [fx, fz, fa, fw] = faces[s.face];
    g.push(fx, 0, fz, fa);
    const n = Math.max(1, Math.floor(fw / 8));
    for (let i = 0; i < n; i++) {
      const cx = -fw / 2 + (fw / n) * (i + 0.5);
      g.paint(R.pick([0x6d8fb0, 0xb07a5a, 0x7fa080]), { cell: cells.shutter }); g.panel(cx, 2.2, 0.04, 5, 4.4);
      g.paint(0xffffff, { cell: cells.shops[[13, 9, 22, 26, 20][R.int(0, 4)]], mode: M.GLOW, emit: 0.5 }); g.panel(cx, 5.4, 0.06, 6, 1.5);
    }
    g.paint(0xffe0a0, { mode: M.NIGHT, emit: 4, aux: 0.3 }); g.box(0, 6.6, 0.3, 0.6, 0.2, 0.4, '');
    g.pop();
    this.light(fx + Math.sin(fa) * 4, fz + Math.cos(fa) * 4, 10, 0xffb060, 0.5);
  }

  tower(s, g, f, R, col) {
    const H = s.h; s.top = H;
    // podium
    g.paint(0xd8d2c8); g.boxMM(s.x0, 0, s.z0, s.x1, 5, s.z1, 'b', 0.7);
    const faces = [[s.x, s.z1, 0, s.w], [s.x, s.z0, Math.PI, s.w], [s.x1, s.z, Math.PI / 2, s.d], [s.x0, s.z, -Math.PI / 2, s.d]];
    for (const [x, z, a, w] of faces) {
      g.push(x, 0, z, a);
      g.paint(0x30404c, { mode: M.GLASS, gloss: 0.9, emit: 0.9, aux: 0.02 }); g.panel(0, 2, 0.03, w - 2, 3.6);
      g.pop();
    }
    const inset = 1.5, tiers = s.hero ? 3 : R() < 0.4 ? 2 : 1;
    let y = 5, x0 = s.x0 + inset, x1 = s.x1 - inset, z0 = s.z0 + inset, z1 = s.z1 - inset;
    const band = R.pick([0xe8e8e8, 0x2b3a48, 0xc8b8a0]);
    for (let t = 0; t < tiers; t++) {
      const top = t === tiers - 1 ? H : y + (H - 5) / tiers;
      const fc = [[(x0 + x1) / 2, z1, 0, x1 - x0], [(x0 + x1) / 2, z0, Math.PI, x1 - x0], [x1, (z0 + z1) / 2, Math.PI / 2, z1 - z0], [x0, (z0 + z1) / 2, -Math.PI / 2, z1 - z0]];
      for (const [x, z, a, w] of fc) {
        g.push(x, 0, z, a);
        const rows = Math.max(1, Math.round((top - y) / 3.8)), cols = Math.max(2, Math.round(w / 4.5)), rh = (top - y) / rows, cw = w / cols;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            g.paint(shade(col, 0.75 + R() * 0.3), { mode: M.GLASS, gloss: 1, emit: 0.9, aux: R() });
            g.panel(-w / 2 + cw * (c + 0.5), y + rh * (r + 0.5), 0, cw, rh);
          }
          g.paint(band, { gloss: 0.4 }); g.panel(0, y + rh * r + 0.2, 0.05, w, 0.45);
        }
        g.paint(band, { gloss: 0.4 });
        for (let c = 0; c <= cols; c += s.hero ? 1 : 2) g.box(-w / 2 + cw * c, (y + top) / 2, 0.15, 0.3, top - y, 0.3, 'ntb');
        g.pop();
      }
      g.paint(0x777777); g.floor(x0, z0, x1, z1, top);
      g.paint(s.hero ? 0x40e0ff : 0xfff0d0, { mode: M.NIGHT, emit: 3, aux: 0.3 });
      g.boxMM(x0 - 0.1, top - 0.5, z0 - 0.1, x1 + 0.1, top, z1 + 0.1, 'tb');
      y = top; const k = Math.min(x1 - x0, z1 - z0) * 0.14; x0 += k; x1 -= k; z0 += k; z1 -= k;
    }
    g.paint(0x999999); g.box(s.x, H + 2, s.z, 6, 4, 6);
    if (H > 55 || s.hero) {
      g.paint(0xcccccc); g.cyl(s.x, H + 4, s.z, 0.5, 0.1, s.hero ? 26 : 12, 6);
      g.paint(0xff2020, { emit: 5 }); g.ball(s.x, H + (s.hero ? 30 : 16), s.z, 0.7, 0.7, 0.7, 6, 4);
    }
    this.light(s.x, s.z1 + 4, 14, 0xa0c8ff, 0.5); this.light(s.x, s.z0 - 4, 14, 0xa0c8ff, 0.5);
  }
}

function nearStreet(x, z) {
  if (Math.hypot(x, z) < CHOWK.ring + 22) return true;
  for (const e of city.edges) {
    if (e.axis === 'x' ? Math.abs(z - e.a.z) < e.w + 5 && x > e.a.x && x < e.b.x : Math.abs(x - e.a.x) < e.w + 5 && z > e.a.z && z < e.b.z) return true;
  }
  return false;
}

// ------------------------------------------------------------ landmarks
const dome = (g, x, y, z, r, col, seg = 12) => {
  g.paint(col, { gloss: 0.3 });
  g.lathe(x, y, z, [[r, 0], [r * 1.08, r * 0.3], [r * 0.95, r * 0.7], [r * 0.6, r * 1.05], [r * 0.2, r * 1.3], [0, r * 1.5]], seg);
  g.paint(0xd4a017, { mode: M.CHROME, gloss: 0.9 }); g.cyl(x, y + r * 1.4, z, r * 0.06, 0.01, r * 0.6, 5);
};
const chhatri = (g, x, y, z, r, col, top) => {
  g.paint(col);
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; g.box(x + Math.cos(a) * r, y + r, z + Math.sin(a) * r, r * 0.22, r * 2, r * 0.22); }
  g.box(x, y + r * 2.1, z, r * 2.3, r * 0.3, r * 2.3, '');
  dome(g, x, y + r * 2.25, z, r * 1.05, top, 8);
};
const arch = (g, x, y, z, w, h, col, o) => { // flat arched opening on a +z wall
  g.paint(col, o);
  g.panel(x, y + (h - w / 2) / 2, z, w, h - w / 2);
  const cy = y + h - w / 2, n = 7;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI;
    g.tri3([x, cy, z], [x + Math.cos(a0) * w / 2, cy + Math.sin(a0) * w / 2, z], [x + Math.cos(a1) * w / 2, cy + Math.sin(a1) * w / 2, z]);
  }
};
const signBoard = (g, x, y, z, a, w, cell, posts = 0) => {
  const h = w / cell.aspect;
  g.push(x, y, z, a);
  g.paint(0x2a2a2a); g.box(0, 0, -0.1, w + 0.2, h + 0.2, 0.16, '');
  if (posts) for (const s of [-1, 1]) g.box(s * w * 0.4, -posts / 2, -0.15, 0.15, posts, 0.15);
  g.paint(0xffffff, { cell, mode: M.GLOW, emit: 0.9 }); g.panel(0, 0, 0, w, h);
  g.panel(0, 0, -0.2, w, h, Math.PI);
  g.pop();
};
const P = Scenery.prototype;

P.b_station = function (s, g, f, R) {
  const sand = 0xd9a066, red = 0xa8452f, cream = 0xf3e2c0;
  const fz = s.z1 - 3;
  g.paint(sand); g.boxMM(s.x0, 0, s.z0, s.x1, 14, fz, 'b', 0.65);
  g.paint(0xcfc0a8); g.boxMM(s.x0, 0, fz, s.x1, 0.3, s.z1);
  g.paint(red); g.boxMM(s.x0 - 0.3, 13.5, s.z0 - 0.3, s.x1 + 0.3, 15, fz + 0.3, '');
  g.boxMM(s.x0 - 0.2, 6.6, s.z0 - 0.2, s.x1 + 0.2, 7.2, fz + 0.2, 'tb');
  // central block and great dome
  g.paint(sand); g.box(s.x, 11, s.z, 26, 22, s.d, 'b', 0.65);
  g.paint(red); g.box(s.x, 22.3, s.z, 27, 1, s.d + 1, '');
  g.paint(cream); g.cyl(s.x, 22.8, s.z + 2, 9, 9, 5, 16);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; g.push(s.x + Math.sin(a) * 9.05, 0, s.z + 2 + Math.cos(a) * 9.05, a); arch(g, 0, 23.5, 0, 1.6, 3.4, 0x4a3020, { mode: M.NIGHT, emit: 6, aux: 0.2 }); g.pop(); }
  dome(g, s.x, 27.8, s.z + 2, 9.5, 0xf1e6d0, 18);
  for (const sx of [-1, 1]) {
    chhatri(g, s.x + sx * 11.5, 22.8, s.z1 - 1.8, 1.6, cream, 0xf1e6d0);
    // end towers
    const tx = s.x + sx * (s.w / 2 - 5);
    g.paint(sand); g.box(tx, 11, s.z + 3.5, 10, 22, 15, 'b', 0.65);
    g.paint(red); g.box(tx, 22.3, s.z + 3.5, 11, 1, 16, '');
    g.paint(cream); g.cyl(tx, 22.8, s.z + 3.5, 4.5, 4.5, 3, 8);
    dome(g, tx, 25.8, s.z + 3.5, 5, red, 10);
    for (let i = 0; i < 3; i++) chhatri(g, s.x + sx * (20 + i * 10), 15, s.z1 - 2, 1.1, cream, red);
  }
  g.push(s.x, 0, fz, 0);
  for (let x = -s.w / 2 + 13; x < s.w / 2 - 12; x += 5) {
    if (Math.abs(x) < 15) continue;
    arch(g, x, 0.5, 0.04, 3, 5.4, 0x3b2a20, { mode: M.NIGHT, emit: 7, aux: 0.25 });
    arch(g, x, 8.2, 0.04, 2.4, 4.2, 0x3b2a20, { mode: M.NIGHT, emit: 6, aux: 0.3 + R() * 0.3 });
    g.paint(cream); g.box(x + 2.5, 7, 0.25, 0.7, 13, 0.5, 'bn');
  }
  for (const x of [-8, 0, 8]) { arch(g, x, 0, 3.04, 5.5, 9, 0x2e2018, { mode: M.NIGHT, emit: 9, aux: 0.2 }); }
  g.paint(0xffffff, { cell: cells.clock, mode: M.GLOW, emit: 1.2 }); g.panel(0, 18.3, 3.06, 5, 5);
  g.paint(0xffffff, { cell: cells.stationSign, mode: M.GLOW, emit: 1.2 }); g.panel(0, 12.6, 3.08, 20, 3.75);
  g.pop();
  for (const sx of [-1, 1]) { g.push(s.x + sx * (s.w / 2 - 5), 0, s.z + 11); arch(g, 0, 9, 0.04, 4, 8, 0x3b2a20, { mode: M.NIGHT, emit: 6, aux: 0.3 }); g.pop(); }
  for (let x = s.x0; x <= s.x1; x += 14) this.light(x, s.z1 + 6, 16, 0xffc880, 0.8);
};
P.b_platform = function (s, g) {
  g.paint(0xb0a898); g.boxMM(s.x0, 0, s.z0, s.x1, 1, s.z1);
  g.paint(0x7a2e22); g.boxMM(s.x0, 5.5, s.z0 - 1, s.x1, 5.9, s.z1 + 2, '');
  g.paint(0x2f4f4f); for (let x = s.x0 + 3; x < s.x1; x += 9) g.box(x, 3.2, s.z, 0.4, 4.6, 0.4);
  g.paint(0xfff0c0, { mode: M.NIGHT, emit: 4, aux: 0.3 }); for (let x = s.x0 + 7; x < s.x1; x += 9) g.box(x, 5.4, s.z, 2, 0.15, 0.4, '');
};
P.b_train = function (s, g) { for (let x = s.x0; x + 19 <= s.x1 + 1; x += 20) coach(g, x + 10, 0.3, s.z, Math.PI / 2, 0x7b1f2e, 0xf0d9a0); };
function coach(g, x, y, z, a, c1, c2, len = 19.4) {
  g.push(x, y, z, a);
  g.paint(c1, { gloss: 0.5 }); g.rbox(0, 2.1, 0, 3.1, 3.2, len, 0.25, 2, 0.2);
  g.paint(c2, { gloss: 0.5 }); g.box(0, 2.3, 0, 3.14, 1.1, len - 0.6, 'tb');
  for (let i = -len / 2 + 1.6; i < len / 2 - 1; i += 1.9) for (const s of [-1, 1]) { g.paint(0x26303a, { mode: M.GLASS, gloss: 0.8, emit: 1.2, aux: 0.03 }); g.panel(s * 1.58, 2.35, i, 1.3, 0.8, s * Math.PI / 2); }
  g.paint(0x222222); g.box(0, 0.35, 0, 2.4, 0.5, len - 3);
  g.pop();
}
export { coach };
P.p_tracks = function (p, g) {
  for (const dz of [-1.3, 6]) {
    g.paint(0x6e6258); g.floor(p.x - p.len / 2, p.z + dz - 2.2, p.x + p.len / 2 + 60, p.z + dz + 2.2, 0.08);
    g.paint(0x8a8f96, { gloss: 0.8 }); for (const o of [-0.8, 0.8]) g.box(p.x + 30, 0.18, p.z + dz + o, p.len + 60, 0.15, 0.12);
  }
  for (let i = 0; i < 4; i++) coach(g, p.x + 20 + i * 20 - 10, 0.3, p.z + 6, Math.PI / 2, 0x1f4e8c, 0xd8dde3);
};

P.b_haveli = function (s, g, f, R) {
  const pink = 0xe08a6a, cream = 0xfbe8cc;
  g.paint(pink); g.boxMM(s.x0, 0, s.z0, s.x1, 13, s.z1, 'b', 0.65);
  g.paint(cream); for (const y of [4.4, 8.8, 13]) g.boxMM(s.x0 - 0.4, y, s.z0 - 0.4, s.x1 + 0.4, y + 0.5, s.z1 + 0.4, '');
  g.paint(pink); g.box(s.x, 16, s.z, 18, 6, 14);
  dome(g, s.x, 19, s.z, 6, cream, 14);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.paint(pink); g.cyl(s.x + sx * (s.w / 2 - 1.5), 0, s.z + sz * (s.d / 2 - 1.5), 3, 3, 15, 8);
    chhatri(g, s.x + sx * (s.w / 2 - 1.5), 15, s.z + sz * (s.d / 2 - 1.5), 2, cream, 0xf6f0e0);
  }
  for (const [x, z, a, w] of [[s.x, s.z1, 0, s.w], [s.x, s.z0, Math.PI, s.w], [s.x1, s.z, Math.PI / 2, s.d], [s.x0, s.z, -Math.PI / 2, s.d]]) {
    g.push(x, 0, z, a);
    const n = Math.floor((w - 8) / 4);
    for (let i = 0; i < n; i++) {
      const cx = (i - (n - 1) / 2) * 4;
      for (let fl = 0; fl < 3; fl++) {
        const y = fl * 4.4 + 0.9;
        arch(g, cx, y - 0.2, 0.03, 2.6, 3.3, cream);
        if (fl === 1 && i % 2 === 0) {
          g.paint(cream); g.box(cx, y + 1.3, 0.6, 2.8, 2.8, 1.2, 'n');
          g.paint(0xffffff, { cell: cells.jali, mode: M.NIGHT, emit: 1.2, aux: 0.2 + R() * 0.3 }); g.panel(cx, y + 1.4, 1.22, 2.2, 2);
          g.paint(pink); g.push(cx, y + 2.7, 0.6); g.lathe(0, 0, 0, [[1.7, 0], [1.2, 0.7], [0, 1.2]], 8, { sz: 0.6 }); g.pop();
        } else arch(g, cx, y, 0.06, 1.9, 2.9, 0x4a2a1c, { mode: M.NIGHT, emit: 6, aux: 0.2 + R() * 0.6 });
      }
      g.paint(cream); g.box(cx, 14, 0, 1.6, 1.2, 0.4);
    }
    g.pop();
    this.light(x + Math.sin(a) * 6, z + Math.cos(a) * 6, 18, 0xffb070, 0.8);
  }
};

P.b_kund = function (s, g) {
  // stepped tank seen from outside: a raised rim with a pavilion
  g.paint(0xc8a27a); g.boxMM(s.x0, 0, s.z0, s.x1, 0.9, s.z1, 'bt');
  for (let i = 0; i < 4; i++) {
    const o = i * 1.1, y = 0.9 - i * 0.2;
    g.paint(shade(0xd8b48a, 1 - i * 0.1));
    const x0 = s.x0 + o, x1 = s.x1 - o, z0 = s.z0 + o, z1 = s.z1 - o, t = 1.1;
    g.floor(x0, z0, x1, z0 + t, y); g.floor(x0, z1 - t, x1, z1, y); g.floor(x0, z0 + t, x0 + t, z1 - t, y); g.floor(x1 - t, z0 + t, x1, z1 - t, y);
  }
  g.paint(0x2f8f8a, { gloss: 1, mode: M.GLASS }); g.floor(s.x0 + 4.4, s.z0 + 4.4, s.x1 - 4.4, s.z1 - 4.4, 0.25);
  chhatri(g, s.x, 0.2, s.z, 1.8, 0xf0dcc0, 0xe8e0d0);
  for (let i = 0; i < 16; i++) { const t = i / 16 * 4, side = Math.floor(t), u = (t % 1) * s.w; const [x, z] = [[s.x0 + u, s.z0 + 0.5], [s.x1 - 0.5, s.z0 + u], [s.x1 - u, s.z1 - 0.5], [s.x0 + 0.5, s.z1 - u]][side]; g.paint(0xffa030, { mode: M.GLOW, emit: 5 }); g.ball(x, 1.0, z, 0.12, 0.12, 0.12, 4, 2); }
  this.light(s.x, s.z, 22, 0xffa850, 0.9);
};
P.b_stall = function (s, g, f, R) {
  const c = R.pick(AWN), c2 = R.pick([0xfff3e0, 0xffeb3b, 0xff4081]);
  g.paint(0x7a5230); g.boxMM(s.x0 + 0.2, 0, s.z0 + 0.3, s.x1 - 0.2, 0.9, s.z1 - 0.3);
  for (const sx of [s.x0, s.x1]) for (const sz of [s.z0, s.z1]) { g.paint(0x5d4037); g.box(sx, 1.4, sz, 0.1, 2.8, 0.1); }
  const n = 6;
  for (let i = 0; i < n; i++) {
    const x0 = s.x0 - 0.3 + ((s.w + 0.6) * i) / n, x1 = x0 + (s.w + 0.6) / n;
    g.paint(i % 2 ? c : c2, { mode: M.CLOTH, aux: 0.15 });
    g.quad([x0, 2.6, s.z1 + 0.4], [x1, 2.6, s.z1 + 0.4], [x1, 3.3, s.z], [x0, 3.3, s.z]);
    g.quad([x1, 2.6, s.z0 - 0.4], [x0, 2.6, s.z0 - 0.4], [x0, 3.3, s.z], [x1, 3.3, s.z]);
  }
  const kind = R.int(0, 2);
  for (let i = 0; i < 10; i++) {
    const x = s.x0 + 0.6 + (i % 5) * 0.8, z = s.z + (i < 5 ? -0.6 : 0.6);
    if (kind === 0) { g.paint(R.pick([0xd84315, 0xffb300, 0x8d1f0f, 0x689f38, 0xff7043])); g.cyl(x, 0.9, z, 0.38, 0.02, 0.4, 7); } // spice cones
    else if (kind === 1) { g.paint(R.pick([0xff9800, 0xffc107, 0xe91e63, 0xffffff])); g.ball(x, 1.0, z, 0.4, 0.22, 0.4, 6, 3); }
    else { g.paint(R.pick(AWN)); g.box(x, 1.05 + (i % 3) * 0.05, z, 0.7, 0.3 + (i % 3) * 0.1, 0.9); }
  }
  if (kind === 2 || R() < 0.4) for (let i = 0; i < 6; i++) { f.paint(R.pick([0xff9800, 0xffd600, 0xd81b60, 0x00acc1]), { mode: M.CLOTH, aux: 0.6 }); f.box(s.x0 + 0.4 + i * 0.72, 2.1, s.face > 0 ? s.z0 - 0.3 : s.z1 + 0.3, 0.18, 1.0, 0.05, ''); }
  g.paint(0xffd080, { mode: M.GLOW, emit: 5 }); g.ball(s.x, 2.5, s.z, 0.15, 0.15, 0.15, 5, 3);
  this.light(s.x, s.z, 9, 0xffb060, 0.6);
};

const wallRun = (s, g, col, cap, h = s.h) => {
  g.paint(col); g.boxMM(s.x0, 0, s.z0, s.x1, h, s.z1, 'b', 0.7);
  if (cap) { g.paint(cap); g.boxMM(s.x0 - 0.08, h, s.z0 - 0.08, s.x1 + 0.08, h + 0.18, s.z1 + 0.08, ''); }
};
const along = (s, step, fn) => {
  const horiz = s.w > s.d, len = horiz ? s.w : s.d, n = Math.max(1, Math.floor(len / step));
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; fn(horiz ? s.x0 + len * t : s.x, horiz ? s.z : s.z0 + len * t, horiz, len / n, i); }
};
P.b_wall = (s, g) => wallRun(s, g, 0xd8c8b0, 0xa0522d);
P.b_studioWall = function (s, g, f, R) {
  wallRun(s, g, 0xf3e5d0, 0x8e0f3a);
  along(s, 9, (x, z, horiz, l, i) => {
    if (l < 6) return;
    const cell = cells.posters[Math.abs(i + Math.floor(s.x)) % 6];
    for (const d of [-1, 1]) { g.paint(0xffffff, { cell, mode: M.GLOW, emit: 0.5 }); horiz ? g.panel(x, 1.7, z + d * 0.27, 4.6, 2.3, d > 0 ? 0 : Math.PI) : g.panel(x + d * 0.27, 1.7, z, 4.6, 2.3, d * Math.PI / 2); }
  });
};
P.b_fortWall = function (s, g) {
  g.paint(0x8d7b68); g.boxMM(s.x0 - 0.6, 0, s.z0 - 0.6, s.x1 + 0.6, s.h, s.z1 + 0.6, 'b', 0.6);
  g.paint(0x9c8a76); along(s, 2.4, (x, z, h) => g.box(x, s.h + 0.5, z, h ? 1.3 : 1.7, 1, h ? 1.7 : 1.3));
};
P.b_fence = function (s, g) {
  g.paint(0xf5f0e6); along(s, 3, (x, z) => g.box(x, 0.7, z, 0.25, 1.4, 0.25));
  g.paint(0x8d6e63); for (const y of [0.5, 1.1]) g.boxMM(s.x0 + (s.w > s.d ? 0 : 0.2), y, s.z0 + (s.w > s.d ? 0.2 : 0), s.x1 - (s.w > s.d ? 0 : 0.2), y + 0.12, s.z1 - (s.w > s.d ? 0.2 : 0), '');
};
P.b_hedge = function (s, g) { g.paint(0x3f7a34, { cell: cells.leaves }); g.boxMM(s.x0 - 0.2, 0, s.z0 - 0.2, s.x1 + 0.2, s.h, s.z1 + 0.2, 'b', 0.6); along(s, 6, (x, z, h, l, i) => { g.paint(i % 2 ? 0xff4081 : 0xffc107, { mode: M.GLOW, emit: 2.5 }); g.ball(x, s.h + 0.2, z, 0.25, 0.25, 0.25, 5, 3); }); };
P.b_tinWall = function (s, g) {
  along(s, 4, (x, z, h, l, i) => { g.paint(i % 2 ? 0x7e57c2 : 0x9575cd, { cell: cells.tin }); h ? g.box(x, 1.5, z, l, 3, 0.3) : g.box(x, 1.5, z, 0.3, 3, l); });
  g.paint(0xffc400); g.boxMM(s.x0 - 0.05, 2.6, s.z0 - 0.05, s.x1 + 0.05, 2.9, s.z1 + 0.05, 'tb');
};
P.b_stage = function (s, g) {
  g.paint(0xd7c4a3); g.boxMM(s.x0, 0, s.z0, s.x1, s.h - 3, s.z1, 'bt', 0.7);
  g.paint(0x90a4ae, { gloss: 0.4 });
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI, a1 = ((i + 1) / n) * Math.PI, r = s.d / 2;
    const p = (a, x) => [x, s.h - 3 + Math.sin(a) * 4, s.z + Math.cos(a) * r];
    g.paint(0x90a4ae, { gloss: 0.4 }); g.quad(p(a0, s.x0), p(a0, s.x1), p(a1, s.x1), p(a1, s.x0));
    g.paint(0xc7b493); g.tri3([s.x1, s.h - 3, s.z], p(a0, s.x1), p(a1, s.x1)); g.tri3([s.x0, s.h - 3, s.z], p(a1, s.x0), p(a0, s.x0));
  }
  g.paint(0x5d4037); g.panel(s.x, 3, s.z1 + 0.04, 8, 6);
  g.paint(0xffffff, { cell: s.label === 'STAGE 1' ? cells.stage1 : cells.stage2 }); g.panel(s.x, 7.8, s.z1 + 0.05, 9, 2.25);
};
P.b_vanity = function (s, g) { g.paint(0xfafafa, { gloss: 0.6 }); g.rbox(s.x, 2, s.z, 3, 2.8, s.d, 0.2); g.paint(0xe91e63); g.box(s.x, 1.6, s.z, 3.04, 0.4, s.d - 0.5, 'tb'); g.paint(0xffe9a0, { mode: M.GLOW, emit: 3 }); for (let i = 0; i < 8; i++) g.ball(s.x + 1.55, 3, s.z0 + 1 + i * 1.7, 0.12, 0.12, 0.12, 4, 2); g.paint(0x222222); g.boxMM(s.x0, 0, s.z0, s.x1, 0.6, s.z1); };
P.p_studioGate = function (p, g) {
  g.push(p.x, 0, p.z, p.a);
  for (const s of [-1, 1]) { g.paint(0xf3e5d0); g.box(s * 9.5, 4.5, 0, 2, 9, 2); g.paint(0xffc107, { mode: M.CHROME, gloss: 0.9 }); g.ball(s * 9.5, 12.6, 0, 1, 1, 1, 8, 6); }
  g.paint(0x8e0f3a); g.box(0, 10.2, 0, 22, 3.6, 1.2, '');
  g.paint(0xffffff, { cell: cells.studioSign, mode: M.GLOW, emit: 1.4 }); g.panel(0, 10.2, 0.62, 15, 3.2); g.panel(0, 10.2, -0.62, 15, 3.2, Math.PI);
  g.paint(0xffe082, { mode: M.GLOW, emit: 5 }); for (let i = 0; i <= 22; i++) { g.ball(-11 + i, 12.1, 0.6, 0.16, 0.16, 0.16, 4, 2); g.ball(-11 + i, 8.3, 0.6, 0.16, 0.16, 0.16, 4, 2); }
  g.pop(); this.light(p.x, p.z + 3, 20, 0xff80c0, 0.9);
};
P.p_lightTower = function (p, g) {
  g.paint(0x555555); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.rod([p.x + a, 0, p.z + b], [p.x + a * 0.4, 10, p.z + b * 0.4], 0.08, 0.08, 4);
  g.paint(0x222222); g.box(p.x, 10.5, p.z, 3, 1.4, 1, ''); g.paint(0xffffff, { mode: M.GLOW, emit: 5 }); g.panel(p.x, 10.5, p.z - 0.52, 2.7, 1.1, Math.PI); g.panel(p.x, 10.5, p.z + 0.52, 2.7, 1.1, 0);
  this.light(p.x, p.z, 24, 0xd0e0ff, 0.8);
};
P.p_fountain = function (p, g) {
  g.paint(0xd0d0d0); g.lathe(p.x, 0, p.z, [[5, 0], [5, 0.8], [4.6, 0.8], [4.6, 0.5]], 20);
  g.paint(0x4fc3f7, { gloss: 1, mode: M.GLASS }); g.disc(p.x, 0.6, p.z, 4.6, 20);
  g.paint(0xc0c8d0, { mode: M.CHROME, gloss: 1 }); g.lathe(p.x, 0.6, p.z, [[1, 0], [0.4, 2], [1.6, 3], [0.3, 3.4], [0.2, 6], [0, 7]], 10);
  this.light(p.x, p.z, 14, 0x60c0ff, 0.8);
};
P.p_gazebo = function (p, g) { g.paint(0xeeeeee); g.cyl(p.x, 0, p.z, 4.2, 4.2, 0.5, 8); for (let i = 0; i < 8; i++) { const a = i * 0.785; g.cyl(p.x + Math.cos(a) * 3.6, 0.5, p.z + Math.sin(a) * 3.6, 0.18, 0.18, 3.2, 6); } g.paint(0x2e7d5b); g.lathe(p.x, 3.7, p.z, [[4.8, 0], [2, 1.6], [0, 3]], 8); this.light(p.x, p.z, 16, 0xffd090, 0.7); };
P.p_pitch = function (p, g) {
  g.paint(0xc8b48a); g.floor(p.x - 1.6, p.z - 11, p.x + 1.6, p.z + 11, 0.08);
  g.paint(0xffffff); for (const s of [-1, 1]) { g.floor(p.x - 1.6, p.z + s * 9 - 0.05, p.x + 1.6, p.z + s * 9 + 0.05, 0.1); for (let i = -1; i <= 1; i++) g.box(p.x + i * 0.12, 0.4, p.z + s * 10, 0.04, 0.75, 0.04); }
  for (let i = 0; i < 48; i++) { const a = (i / 48) * 6.283, b = a + 0.13; g.paint(0xf5f5f5); g.quad([p.x + Math.cos(a) * 34, 0.09, p.z + Math.sin(a) * 34], [p.x + Math.cos(a) * 33.6, 0.09, p.z + Math.sin(a) * 33.6], [p.x + Math.cos(b) * 33.6, 0.09, p.z + Math.sin(b) * 33.6], [p.x + Math.cos(b) * 34, 0.09, p.z + Math.sin(b) * 34]); }
};
P.b_pavilion = function (s, g) {
  for (let i = 0; i < 5; i++) { g.paint(i % 2 ? 0x1565c0 : 0xeceff1); g.boxMM(s.x0, 0, s.z0, s.x1 - i * 1.5, 0.8 + i * 0.8, s.z1); }
  g.paint(0xfafafa); g.quad([s.x1 + 1, 7, s.z1], [s.x1 + 1, 7, s.z0], [s.x0, 8, s.z0], [s.x0, 8, s.z1]);
  g.paint(0x455a64); for (let z = s.z0; z <= s.z1; z += 8) g.box(s.x0 + 0.3, 4, z, 0.3, 8, 0.3);
};
P.p_bastion = function (p, g) { g.paint(0x8d7b68); g.cyl(p.x, 0, p.z, 6.6, 5.8, 9, 14); g.paint(0x9c8a76); for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.push(p.x + Math.cos(a) * 5.5, 9.5, p.z + Math.sin(a) * 5.5, -a); g.box(0, 0, 0, 0.8, 1.2, 1.6); g.pop(); } };
P.p_lighthouse = function (p, g) {
  for (let i = 0; i < 6; i++) { g.paint(i % 2 ? 0xf5f5f5 : 0xd32f2f); g.cyl(p.x, i * 5, p.z, 4 - i * 0.3, 3.7 - i * 0.3, 5, 14, false); }
  g.paint(0x333333); g.cyl(p.x, 30, p.z, 3.4, 3.4, 0.5, 14, 2);
  g.paint(0xfff2b0, { mode: M.GLOW, emit: 8 }); g.cyl(p.x, 30.5, p.z, 1.8, 1.8, 3, 10);
  g.paint(0xd32f2f); g.lathe(p.x, 33.5, p.z, [[2.4, 0], [1.2, 1.6], [0, 2.6]], 10);
  this.glows.push([p.x, 32, p.z, 0xfff0c0, 14]);
};
P.b_shed = function (s, g) {
  g.paint(0x8d6e63); for (let x = s.x0; x <= s.x1 + 0.1; x += s.w / 7) for (const z of [s.z0, s.z1]) g.box(x, 2, z, 0.3, 4, 0.3);
  g.paint(0xb5562e); g.quad([s.x0 - 1, 3.8, s.z1 + 1], [s.x1 + 1, 3.8, s.z1 + 1], [s.x1 + 1, 6, s.z], [s.x0 - 1, 6, s.z]); g.quad([s.x1 + 1, 3.8, s.z0 - 1], [s.x0 - 1, 3.8, s.z0 - 1], [s.x0 - 1, 6, s.z], [s.x1 + 1, 6, s.z]);
  g.paint(0xe0c070); g.boxMM(s.x0 + 1, 0, s.z - 1, s.x1 - 1, 1.2, s.z + 2);
  g.paint(0xefe0c8); g.boxMM(s.x0, 0, s.z1 - 0.3, s.x1, 2, s.z1);
  const b = city.blocks.find((q) => q.special === 'gaushala');
  signBoard(g, b.x, 5.2, b.iz0, Math.PI, 9, cells.gauSign);
  g.paint(0x8d6e63); for (const sx of [-1, 1]) g.box(b.x + sx * 8.3, 3.3, b.iz0, 0.5, 6.6, 0.5); g.box(b.x, 6.6, b.iz0, 17.5, 0.4, 0.5, '');
};
P.p_hay = function (p, g) { g.paint(0xd9b45a); g.lathe(p.x, 0, p.z, [[1.6, 0], [1.7, 1], [1.1, 2.2], [0, 3]], 9); };
P.p_trough = function (p, g) { g.paint(0xaaaaaa); g.box(p.x, 0.35, p.z, 5, 0.7, 1.4); g.paint(0x4fa3c7, { gloss: 1 }); g.floor(p.x - 2.3, p.z - 0.5, p.x + 2.3, p.z + 0.5, 0.72); };
P.b_office = function (s, g) {
  g.paint(0xe0d6f0); g.boxMM(s.x0, 0, s.z0, s.x1, s.h, s.z1, 'b', 0.7);
  g.paint(0x5b1f99); g.boxMM(s.x0 - 0.3, s.h, s.z0 - 0.3, s.x1 + 0.3, s.h + 1, s.z1 + 0.3, '');
  for (let i = 0; i < 5; i++) { g.paint(0x2c3644, { mode: M.GLASS, gloss: 0.9, emit: 1.5, aux: 0.01 * i }); g.panel(s.x0 + 2.5 + i * 3.7, 5.5, s.z0 - 0.04, 2.6, 1.8, Math.PI); g.panel(s.x0 - 0.04, 5.5, s.z0 + 2 + i * 2.6, 1.8, 1.8, -Math.PI / 2); }
  this.billboard(g, s.x, s.h + 1, s.z, -Math.PI * 0.75, 14, cells.towSign);
  g.paint(0x222222); g.panel(s.x, 1.5, s.z0 - 0.04, 3, 3, Math.PI);
};
P.p_towSign = function (p, g) {
  signBoard(g, p.x, 6, p.z + 12, -Math.PI / 2, 12, cells.towSign);
  g.paint(0x333333); for (const s of [-1, 1]) g.box(p.x, 4, p.z + 12 + s * 8.3, 0.5, 8, 0.5); g.box(p.x, 8.1, p.z + 12, 0.5, 0.5, 17, '');
  for (const [dx, dz] of [[20, -20], [70, -25], [60, 30]]) { g.paint(0x444444); g.cyl(p.x + dx, 0, p.z + 12 + dz, 0.2, 0.15, 10, 5); g.paint(0xfff0d0, { mode: M.NIGHT, emit: 6, aux: 0.3 }); g.box(p.x + dx, 10, p.z + 12 + dz, 1.6, 0.4, 1, ''); this.light(p.x + dx, p.z + 12 + dz, 26, 0xffe0c0, 0.7); }
};
P.p_clamped = function (p, g, f, R) {
  g.push(p.x, 0, p.z, p.a);
  g.paint(R.pick([0xc62828, 0x90a4ae, 0x1565c0, 0xeeeeee, 0x2e7d32]), { gloss: 0.6 }); g.rbox(0, 0.75, 0, 1.7, 0.8, 3.8, 0.4); g.rbox(0, 1.35, -0.2, 1.4, 0.6, 2, 0.4);
  g.paint(0x1c2630, { gloss: 0.9 }); g.box(0, 1.35, -0.2, 1.43, 0.36, 1.6, 'tb');
  g.paint(0x111111); for (const sx of [-0.8, 0.8]) for (const sz of [-1.2, 1.2]) g.box(sx, 0.32, sz, 0.25, 0.64, 0.64, '');
  g.paint(0xffc400); g.box(0.95, 0.35, 1.2, 0.12, 0.6, 0.7, '');
  g.pop();
};
P.b_dhaba = function (s, g, f, R) {
  g.paint(0xf2c14e); g.boxMM(s.x0, 0, s.z0 + 6, s.x1, 5, s.z1, 'b', 0.7);
  g.paint(0xc1440e); g.quad([s.x1 + 1, 3.6, s.z0 - 2], [s.x0 - 1, 3.6, s.z0 - 2], [s.x0 - 1, 5.2, s.z0 + 6], [s.x1 + 1, 5.2, s.z0 + 6]);
  g.paint(0x6d4c41); for (let x = s.x0; x <= s.x1; x += s.w / 6) g.box(x, 1.9, s.z0 - 1.5, 0.3, 3.8, 0.3);
  for (let i = 0; i < 6; i++) { g.paint(0xffffff, { cell: cells.interior[(i * 2 + 2) % 6], mode: M.GLOW, emit: 1.3 }); g.panel(s.x0 + 4 + i * 7.2, 1.8, s.z0 + 5.96, 5, 3.2, Math.PI); }
  signBoard(g, s.x, 7.4, s.z0 + 6, Math.PI, 16, cells.dhabaSign);
  for (let i = 0; i < 40; i++) { g.paint([0xff5252, 0xffeb3b, 0x69f0ae, 0x40c4ff][i % 4], { mode: M.GLOW, emit: 5 }); g.ball(s.x0 + (i / 39) * s.w, 3.4 - Math.sin((i % 8) / 8 * Math.PI) * 0.4, s.z0 - 2.1, 0.13, 0.13, 0.13, 4, 2); }
  for (let x = s.x0; x <= s.x1; x += 11) this.light(x, s.z0 - 6, 18, 0xffb060, 0.9);
};
P.p_charpai = function (p, g, f) { f.push(p.x, 0, p.z, p.a); f.paint(0xd84315); f.box(0, 0.5, 0, 1.1, 0.06, 2, ''); f.paint(0x6d4c41); for (const a of [-0.55, 0.55]) for (const b of [-1, 1]) f.box(a, 0.27, b, 0.1, 0.55, 0.1); f.pop(); };
P.p_mandap = function (p, g) {
  g.paint(0xc62828); g.box(p.x, 0.3, p.z, 11, 0.6, 11);
  g.paint(0xffd54f); g.box(p.x, 0.62, p.z, 9, 0.05, 9);
  for (const [u, v] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { g.paint(0xffffff, { cell: cells.marigold }); g.cyl(p.x + u, 0.6, p.z + v, 0.4, 0.4, 4.6, 8); }
  g.paint(0xd81b60, { mode: M.CLOTH, aux: 0.1 }); g.lathe(p.x, 5.2, p.z, [[7, 0], [4, 1.6], [1, 3.4], [0, 4.4]], 4, { a0: Math.PI / 4, a1: Math.PI * 2.25 });
  g.paint(0xffb300, { mode: M.GLOW, emit: 1 }); g.cyl(p.x, 4.7, p.z, 6.6, 6.9, 0.5, 4, false);
  // strings of fairy lights out to the lawn corners
  for (let k = 0; k < 8; k++) {
    const a = k * 0.785 + 0.39, ex = p.x + Math.cos(a) * 30, ez = p.z + Math.sin(a) * 26;
    g.paint(0xeeeeee); g.cyl(ex, 0, ez, 0.1, 0.1, 5, 4);
    festoon(g, [p.x, 9, p.z], [ex, 5, ez], 16, k);
  }
  g.paint(0xff6d00, { emit: 4 }); g.ball(p.x, 1, p.z, 0.4, 0.5, 0.4, 6, 4);
  this.light(p.x, p.z, 40, 0xffa040, 1.1);
};
function festoon(g, a, b, n, k = 0, sag = 1.2) {
  const cols = [0xffd54f, 0xff7043, 0xfff3c4, 0xff4081, 0x69f0ae];
  for (let i = 1; i < n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag;
    g.paint(cols[(i + k) % (k % 2 ? 3 : 5)], { mode: M.GLOW, emit: 5 });
    g.box(x, y, z, 0.16, 0.2, 0.16, 't');
  }
}
function bunting(g, a, b, n, R, sag = 0.8) {
  const dx = (b[0] - a[0]) / n, dz = (b[2] - a[2]) / n;
  const cols = [0xff1744, 0xffea00, 0x00e676, 0x2979ff, 0xff9100, 0xf50057];
  const o = R.int(0, 5);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag;
    const x = a[0] + dx * i, z = a[2] + dz * i;
    g.paint(cols[(i + o) % 6], { mode: M.CLOTH, aux: 0 });
    const i0 = g.vert(x, y, z, 0, 1, 0, 0, 0, 1, 0.1); g.vert(x + dx * 0.9, y, z + dz * 0.9, 0, 1, 0, 0, 0, 1, 0.1); g.vert(x + dx * 0.45, y - 0.6, z + dz * 0.45, 0, 1, 0, 0, 0, 1, 1.6);
    g.tri(i0, i0 + 1, i0 + 2);
  }
}
P.p_weddingGate = function (p, g) {
  for (const s of [-1, 1]) { g.paint(0xffffff, { cell: cells.marigold }); g.cyl(p.x + s * 8.3, 0, p.z, 0.6, 0.6, 6, 8); g.paint(0xff4081); g.ball(p.x + s * 8.3, 6.6, p.z, 1.1, 1.1, 1.1, 8, 5); }
  g.paint(0xd81b60); g.box(p.x, 6.2, p.z, 17, 0.8, 0.8, '');
  signBoard(g, p.x, 7.6, p.z, 0, 8, cells.wedSign);
};
P.p_table = function (p, g, f) { f.paint(0xfff8e1); f.cyl(p.x, 0, p.z, 1.1, 1.0, 0.8, 10); f.paint(0xff7043); f.ball(p.x, 1, p.z, 0.25, 0.25, 0.25, 5, 3); for (let i = 0; i < 5; i++) { const a = i * 1.256; f.paint(0xc62828); f.box(p.x + Math.cos(a) * 1.6, 0.45, p.z + Math.sin(a) * 1.6, 0.45, 0.9, 0.45); } };
P.b_shamiana = function (s, g) {
  along(s, 3, (x, z, h, l, i) => { g.paint(i % 2 ? 0xff7043 : 0xffca28); g.box(x, 4, z, l, 0.3, s.d, ''); g.paint(0xfff3e0); g.box(x, 2, s.z0, l, 4, 0.2); });
  g.paint(0xffffff); g.box(s.x, 0.5, s.z, s.w - 4, 1, 1.5);
  g.paint(0xd4a017, { mode: M.CHROME, gloss: 0.9 }); for (let x = s.x0 + 3; x < s.x1 - 2; x += 2) g.ball(x, 1.2, s.z, 0.5, 0.35, 0.5, 8, 4);
  g.paint(0xdddddd); for (const x of [s.x0, s.x, s.x1]) g.box(x, 2, s.z1, 0.2, 4, 0.2);
};
P.p_pillar = function (p, g) { g.paint(0xa8a8a0); g.cyl(p.x, 0, p.z, 1.6, 1.4, 10, 10); g.box(p.x, 11, p.z, 3, 2, 9, ''); g.paint(0x6d3b1e); for (let i = 0; i < 6; i++) g.box(p.x + (i % 3 - 1), 13, p.z + (i - 2.5), 0.06, 2.5, 0.06); };
P.b_cabin = function (s, g) { g.paint(0x1e88e5, { cell: cells.tin }); g.boxMM(s.x0, 0, s.z0, s.x1, s.h, s.z1); };
P.p_pipes = function (p, g) { g.paint(0x9e9e9e); g.rod([p.x, 0.7, p.z - 3], [p.x, 0.7, p.z + 3], 0.7, 0.7, 10); g.paint(0x333333); g.rod([p.x, 0.7, p.z - 2.9], [p.x, 0.7, p.z + 2.9], 0.55, 0.55, 10, true); };
P.p_crane = function (p, g) {
  g.paint(0xf9a825); g.box(p.x, 22, p.z, 2, 44, 2); g.box(p.x - 12, 44, p.z, 44, 1.6, 1.6, ''); g.box(p.x, 48, p.z, 1.2, 8, 1.2);
  g.paint(0xeeeeee); g.box(p.x - 1.5, 42, p.z + 1.5, 2.4, 2.4, 2, ''); g.paint(0x616161); g.box(p.x + 8, 42.5, p.z, 3, 3, 3, '');
  g.paint(0x222222); g.box(p.x - 26, 36, p.z, 0.08, 16, 0.08); g.paint(0x8d6e63); g.box(p.x - 26, 27.5, p.z, 6, 1, 2, '');
  g.paint(0xff2020, { emit: 6 }); g.ball(p.x, 52.3, p.z, 0.5, 0.5, 0.5, 5, 3); g.ball(p.x - 34, 45, p.z, 0.5, 0.5, 0.5, 5, 3);
  const b = city.blocks.find((q) => q.special === 'works');
  signBoard(g, b.ix0 + 30, 3.5, b.iz1 - 1, 0, 8, cells.works, 3.5);
};

// ------------------------------------------------------------ trees and street furniture
function canopy(g, x, y, z, r, col, R, n = 5, flat = 0.75) {
  g.ao = 0.55;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R() , d = i === 0 ? 0 : r * 0.62, rr = i === 0 ? r : r * R.range(0.55, 0.75);
    g.paint(shade(col, R.range(0.85, 1.15)), { mode: M.LEAF, aux: 0.5 + i * 0.1, cell: cells.leaves });
    g.ball(x + Math.cos(a) * d, y + (i === 0 ? r * 0.2 : R.range(-0.3, 0.25) * r), z + Math.sin(a) * d, rr, rr * flat, rr, 7, 5, 0.16, i + x);
  }
  g.ao = 0;
}
const trunk = (g, x, z, h, r) => {
  g.paint(0x5b4636); g.cyl(x, 0, z, r * 1.3, r * 0.8, h, 6, false);
  g.paint(0xe8e8e8); g.cyl(x, 0.5, z, r * 1.25, r * 1.18, 0.5, 6, false); // whitewash band
  g.paint(0xb23a2a); g.cyl(x, 0, z, r * 1.34, r * 1.26, 0.5, 6, false);
};
P.p_neem = function (p, g, f, R) {
  const s = p.s; trunk(g, p.x, p.z, 3.6 * s, 0.28 * s);
  g.paint(0x5b4636); for (let i = 0; i < 3; i++) g.rod([p.x, 3 * s, p.z], [p.x + Math.cos(i * 2.1) * 1.6 * s, 4.8 * s, p.z + Math.sin(i * 2.1) * 1.6 * s], 0.16, 0.08, 4);
  canopy(g, p.x, 5.4 * s, p.z, 2.9 * s, 0x4f8a35, R, this.detail < 0.6 ? 3 : 5);
};
P.p_gulmohar = function (p, g, f, R) {
  const s = p.s; trunk(g, p.x, p.z, 3.4 * s, 0.26 * s);
  g.paint(0x5b4636); for (let i = 0; i < 3; i++) g.rod([p.x, 2.8 * s, p.z], [p.x + Math.cos(i * 2.1) * 2.4 * s, 4.6 * s, p.z + Math.sin(i * 2.1) * 2.4 * s], 0.16, 0.08, 4);
  canopy(g, p.x, 5.0 * s, p.z, 3.3 * s, 0x5c8f32, R, 3, 0.5);
  canopy(g, p.x, 5.7 * s, p.z, 2.9 * s, 0xf2501e, R, this.detail < 0.6 ? 3 : 5, 0.45);
};
P.p_ashoka = function (p, g, f, R) {
  const s = p.s; g.paint(0x5b4636); g.cyl(p.x, 0, p.z, 0.2, 0.15, 2, 5, false);
  g.paint(shade(0x3d7a30, R.range(0.9, 1.1)), { mode: M.LEAF, aux: 0.4, cell: cells.leaves });
  g.lathe(p.x, 1.4, p.z, [[0.3, 0], [1.1 * s, 1.2], [1.0 * s, 3.5 * s], [0.6 * s, 6 * s], [0, 8 * s]], 7, { k: (t) => 0.6 + t * 0.5 });
};
P.p_banyan = function (p, g, f, R) {
  const s = p.s;
  g.paint(0xc8b8a0); g.cyl(p.x, 0, p.z, 3.2, 3.2, 0.6, 12);
  g.paint(0x6b5644); g.cyl(p.x, 0.5, p.z, 1.3, 0.9, 5 * s, 8, false);
  for (let i = 0; i < 9; i++) { const a = i * 0.7, d = R.range(3, 6) * s; g.rod([p.x + Math.cos(a) * d, 5.5 * s, p.z + Math.sin(a) * d], [p.x + Math.cos(a) * d, i % 3 ? 1.5 : 0, p.z + Math.sin(a) * d], 0.07, i % 3 ? 0.03 : 0.14, 4); g.rod([p.x, 4 * s, p.z], [p.x + Math.cos(a) * d, 5.6 * s, p.z + Math.sin(a) * d], 0.4, 0.15, 5); }
  canopy(g, p.x, 6.8 * s, p.z, 5.5 * s, 0x3f7a30, R, 8, 0.55);
};
P.p_palm = function (p, g, f, R) {
  const s = p.s, h = R.range(7, 10) * s, la = R() * 6.28, lean = R.range(0.6, 1.8);
  let prev = [p.x, 0, p.z];
  const N = 5;
  for (let i = 1; i <= N; i++) {
    const t = i / N, q = [p.x + Math.cos(la) * lean * t * t, h * t, p.z + Math.sin(la) * lean * t * t];
    g.paint(i % 2 ? 0x8a7560 : 0x7a6652); g.rod(prev, q, 0.26 - t * 0.08 + 0.03, 0.26 - t * 0.1, 6); prev = q;
  }
  const fr = this.detail < 0.6 ? 6 : 9, col = R.pick([0x4f8f2f, 0x5d9a35, 0x467f2c]);
  for (let i = 0; i < fr; i++) {
    const a = (i / fr) * 6.283 + R(), up = i % 2 ? 0.9 : 0.4, L = R.range(3.2, 4.2) * s;
    const cx = Math.cos(a), cz = Math.sin(a);
    g.paint(shade(col, R.range(0.85, 1.2)), { mode: M.LEAF });
    let base = g.n; const K = 5;
    for (let k = 0; k <= K; k++) {
      const t = k / K, d = t * L, y = prev[1] + up * L * 0.5 * Math.sin(t * 2.2) - t * t * 1.6, w = Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08)) * 0.75;
      const X = prev[0] + cx * d, Z = prev[2] + cz * d;
      g.vert(X - cz * w, y - 0.25, Z + cx * w, -cz * 0.4, 0.9, cx * 0.4, 0, 0, 0.8, t * 1.5);
      g.vert(X, y, Z, 0, 1, 0, 0, 0, 1.1, t * 1.5);
      g.vert(X + cz * w, y - 0.25, Z - cx * w, cz * 0.4, 0.9, -cx * 0.4, 0, 0, 0.8, t * 1.5);
      if (k) { const b = base + (k - 1) * 3; g.tri(b, b + 3, b + 1); g.tri(b + 1, b + 3, b + 4); g.tri(b + 1, b + 4, b + 2); g.tri(b + 2, b + 4, b + 5); }
    }
  }
  g.paint(0x6d5a1e); for (let i = 0; i < 3; i++) g.ball(prev[0] + Math.cos(i * 2) * 0.3, prev[1] - 0.35, prev[2] + Math.sin(i * 2) * 0.3, 0.22, 0.22, 0.22, 5, 3);
};
P.p_lamp = function (p, g) {
  g.push(p.x, 0, p.z, p.a);
  g.paint(0x4a5560, { gloss: 0.4 }); g.cyl(0, 0, 0, 0.13, 0.08, 7.5, 6, false);
  g.rod([0, 7.4, 0], [0, 8, 1.2], 0.07, 0.06, 4); g.rod([0, 8, 1.2], [0, 8, 2.4], 0.06, 0.05, 4);
  g.box(0, 7.95, 2.6, 0.4, 0.14, 0.9, '');
  g.paint(0xffd9a0, { mode: M.NIGHT, emit: 9, aux: 0.25 }); g.box(0, 7.86, 2.6, 0.32, 0.06, 0.75, 't');
  g.pop();
  const x = p.x + Math.sin(p.a) * 2.6, z = p.z + Math.cos(p.a) * 2.6;
  this.light(x, z, 15, 0xffb868, 0.75); this.glows.push([x, 7.7, z, 0xffc080, 3.2]);
};
P.p_pole = function (p, g, f) {
  g.push(p.x, 0, p.z, p.a);
  g.paint(0x8f8a80); g.box(0, 4.5, 0, 0.24, 9, 0.24);
  g.paint(0x333333); g.box(0, 8.4, 0, 0.1, 0.1, 2.2, ''); g.box(0, 7.8, 0, 0.1, 0.1, 1.6, '');
  if (p.seed < 0.3) { g.paint(0x707a80); g.box(0.5, 6, 0, 0.8, 1.1, 0.8, ''); }
  g.pop();
};
P.p_cart = function (p, g, f, R) {
  f.push(p.x, 0, p.z, p.a);
  f.paint(0x8a5a32); f.box(0, 0.9, 0, 2, 0.1, 1.1, '');
  f.paint(0x3e2723); for (const s of [-0.7, 0.7]) for (const q of [-0.5, 0.5]) { f.push(s, 0.4, q, Math.PI / 2); f.wheel(0, 0, 0, 0.4, 0.06, 8, 0x5d4037); f.pop(); }
  const kind = p.food ?? 0;
  if (kind === 1) { // chai cart with kettle and glasses
    f.paint(0xc0c0c0, { mode: M.CHROME, gloss: 0.8 }); f.lathe(-0.5, 0.95, 0, [[0.25, 0], [0.28, 0.25], [0.12, 0.42], [0, 0.45]], 8);
    f.paint(0xd7a86e); for (let i = 0; i < 6; i++) f.cyl(0.1 + (i % 3) * 0.15, 0.95, -0.2 + Math.floor(i / 3) * 0.2, 0.04, 0.05, 0.12, 5);
    f.paint(0xffcc80); f.box(0.6, 1.15, 0.25, 0.5, 0.4, 0.35);
  } else {
    const cs = kind === 2 ? [0x7cb342, 0x558b2f] : kind === 3 ? [0xff7043, 0xe53935, 0xffca28] : [0xffb300, 0xff8f00, 0xc0ca33];
    for (let i = 0; i < 14; i++) { f.paint(cs[i % cs.length], { gloss: 0.4 }); f.ball(-0.8 + (i % 7) * 0.27, 1.05 + (i % 2) * 0.05, i < 7 ? -0.22 : 0.22, 0.16, 0.15, 0.16, 5, 3); }
  }
  f.paint(0xdddddd); f.rod([0.8, 0.9, -0.4], [0.8, 2.7, -0.4], 0.03, 0.03, 4);
  const uc = R.pick(AWN);
  for (let i = 0; i < 8; i++) { f.paint(i % 2 ? 0xffffff : uc); f.lathe(0.8, 2.35, -0.4, [[1.5, 0], [0, 0.5]], 1, { a0: i * 0.7854, a1: (i + 1) * 0.7854 }); }
  f.paint(0xffe0a0, { mode: M.NIGHT, emit: 8, aux: 0.3 }); f.ball(0.8, 2.3, -0.3, 0.08, 0.1, 0.08, 4, 3);
  f.pop();
  this.light(p.x, p.z, 6, 0xffc070, 0.6);
};
P.p_bench = function (p, g, f) { f.push(p.x, 0, p.z, p.a); f.paint(0x2e7d5b); f.box(0, 0.6, 0, 2.2, 0.08, 0.5, ''); f.box(0, 0.95, 0.25, 2.2, 0.4, 0.06, ''); f.paint(0x333333); for (const s of [-1, 1]) f.box(s, 0.35, 0, 0.08, 0.5, 0.5); f.pop(); };

export function smashGeo(kind) {
  const g = new Geo(256);
  if (kind === 'crates') { for (let i = 0; i < 3; i++) { g.paint([0x1e88e5, 0xe53935, 0xfdd835][i]); g.box(i === 2 ? 0.1 : (i - 0.5) * 0.75, i === 2 ? 0.75 : 0.25, 0, 0.7, 0.5, 0.5, ''); g.paint(0xff8f00); if (i !== 1) g.box(i === 2 ? 0.1 : -0.37, i === 2 ? 1.02 : 0.52, 0, 0.6, 0.08, 0.4); } }
  else if (kind === 'pots') { for (let i = 0; i < 4; i++) { g.paint(i % 2 ? 0xb5562e : 0xc8693a); g.lathe((i % 2 - 0.5) * 0.6 + (i === 3 ? 0.3 : 0), i === 3 ? 0.5 : 0, i === 2 ? 0.5 : i === 3 ? 0.15 : 0, [[0.14, 0], [0.3, 0.22], [0.26, 0.4], [0.13, 0.5], [0.17, 0.56]], 8); } }
  else if (kind === 'sacks') { for (let i = 0; i < 3; i++) { g.paint(i % 2 ? 0xd8c8a0 : 0xbfa77a); g.rbox(i === 2 ? 0 : (i - 0.5) * 0.68, i === 2 ? 0.6 : 0.22, 0, 0.65, 0.42, 0.9, 0.9, 1, 0.12); } }
  else if (kind === 'barrel') { g.paint(0x1565c0, { gloss: 0.5 }); g.cyl(0, 0, 0, 0.35, 0.35, 1, 10); g.paint(0x0d3c78); g.cyl(0, 0.3, 0, 0.37, 0.37, 0.06, 10, false); g.cyl(0, 0.65, 0, 0.37, 0.37, 0.06, 10, false); }
  else if (kind === 'tyres') { g.paint(0x1c1c1c); for (let i = 0; i < 3; i++) g.lathe(i * 0.04, i * 0.26, 0, [[0.25, 0], [0.42, 0.03], [0.42, 0.23], [0.25, 0.26], [0.25, 0]], 10); }
  else if (kind === 'cones') { for (let i = 0; i < 2; i++) { g.paint(0xff6d00); g.cyl(i * 0.9 - 0.45, 0, 0, 0.25, 0.04, 0.8, 8); g.paint(0xffffff); g.cyl(i * 0.9 - 0.45, 0.35, 0, 0.165, 0.12, 0.16, 8, false); } }
  else if (kind === 'chair') { for (let i = 0; i < 2; i++) { g.paint(i ? 0xd32f2f : 0xf5f5f5, { gloss: 0.4 }); const x = i - 0.5; g.box(x, 0.45, 0, 0.5, 0.06, 0.5, ''); g.box(x, 0.75, -0.24, 0.5, 0.6, 0.06, ''); for (const a of [-0.22, 0.22]) for (const b of [-0.22, 0.22]) g.box(x + a, 0.22, b, 0.05, 0.45, 0.05); } }
  else if (kind === 'barrier') { // police barricade
    g.paint(0xfbc02d, { gloss: 0.4 });
    for (const y of [0.5, 1.3]) g.box(0, y, 0, 3, 0.1, 0.08, '');
    for (let i = 0; i <= 6; i++) g.box(-1.5 + i * 0.5, 0.9, 0, 0.07, 0.9, 0.07, '');
    for (const s of [-1.4, 1.4]) { g.box(s, 0.7, 0, 0.1, 1.4, 0.1); g.box(s, 0.05, 0, 0.12, 0.1, 1, ''); }
    g.paint(0xffffff, { cell: cells.policeSign }); g.panel(0, 0.95, 0.06, 1.8, 0.5); g.panel(0, 0.95, -0.06, 1.8, 0.5, Math.PI);
  }
  return g.build(true);
}

// ------------------------------------------------------------ city-scale pieces
P.ramp = function (r) {
  const g = this.at(r.x, r.z);
  g.push(r.x, 0, r.z, r.a);
  const w = r.w / 2, l = r.len / 2, n = 6;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n;
    g.paint(i % 2 ? 0x222222 : 0xffc400, { gloss: 0.3 });
    g.quad([-w, t1 * r.h, -l + t1 * r.len], [w, t1 * r.h, -l + t1 * r.len], [w, t0 * r.h + 0.02, -l + t0 * r.len], [-w, t0 * r.h + 0.02, -l + t0 * r.len]);
  }
  g.paint(0x8d6e63);
  g.tri3([w, 0, l], [w, 0, -l], [w, r.h, l]); g.tri3([-w, 0, -l], [-w, 0, l], [-w, r.h, l]);
  g.paint(0x5d4037); g.quad([-w, 0, l], [w, 0, l], [w, r.h, l], [-w, r.h, l]);
  for (const s of [-1, 1]) { g.paint(0xff3d00, { mode: M.GLOW, emit: 3 }); g.box(s * w, r.h + 0.15, l - 0.1, 0.2, 0.3, 0.2, ''); g.paint(0xffffff); g.rod([s * (w + 0.05), 0.05, -l], [s * (w + 0.05), r.h + 0.05, l], 0.08, 0.08, 4); }
  g.pop();
  this.light(r.x, r.z, 10, 0xff8020, 0.7);
};

P.chowk = function () {
  const g = this.at(1, 1);
  const r = CHOWK.island;
  for (let i = 0; i < 40; i++) {
    g.paint(i % 2 ? 0x222222 : 0xf0c020);
    g.lathe(0, 0, 0, [[r, 0], [r, 0.45]], 1, { a0: (i / 40) * 6.2832, a1: ((i + 1) / 40) * 6.2832 });
  }
  g.paint(0x5f9a40); g.disc(0, 0.45, 0, r, 40);
  g.paint(0xd8c8b0); g.cyl(0, 0.45, 0, 6.5, 6.5, 0.5, 8); g.cyl(0, 0.95, 0, 5.2, 5.2, 0.6, 8);
  for (let i = 0; i < 28; i++) { const a = i * 0.2244, d = 8.6 + (i % 2); g.paint([0xff9800, 0xe91e63, 0xffeb3b, 0xf44336][(i >> 2) % 4]); g.ball(Math.cos(a) * d, 0.75, Math.sin(a) * d, 0.7, 0.45, 0.7, 6, 3); }
  // ghanta ghar
  const red = 0xb5503a, cream = 0xf5e6c8;
  g.paint(red); g.box(0, 5, 0, 6.4, 7, 6.4, 'b', 0.7);
  g.paint(cream); g.box(0, 8.7, 0, 7.2, 0.6, 7.2, '');
  g.paint(red); g.box(0, 13, 0, 5.2, 8, 5.2);
  g.paint(cream); g.box(0, 17.2, 0, 6.4, 0.6, 6.4, '');
  g.paint(cream); g.box(0, 20, 0, 5.6, 5, 5.6);
  g.paint(red); g.box(0, 22.8, 0, 6.6, 0.6, 6.6, '');
  for (let i = 0; i < 4; i++) {
    g.push(0, 0, 0, i * Math.PI / 2);
    arch(g, 0, 1.6, 3.22, 3, 5.6, 0x3e2218, { mode: M.NIGHT, emit: 6, aux: 0.2 });
    arch(g, -1.1, 10.5, 2.62, 1.3, 4.5, cream); arch(g, 1.1, 10.5, 2.62, 1.3, 4.5, cream);
    arch(g, -1.1, 10.7, 2.64, 0.9, 4.1, 0x3e2218, { mode: M.NIGHT, emit: 6, aux: 0.25 }); arch(g, 1.1, 10.7, 2.64, 0.9, 4.1, 0x3e2218, { mode: M.NIGHT, emit: 6, aux: 0.25 });
    g.paint(0xffffff, { cell: cells.clock, mode: M.GLOW, emit: 1.6 }); g.panel(0, 20, 2.83, 4.2, 4.2);
    g.pop();
    const a = i * Math.PI / 2 + Math.PI / 4;
    chhatri(g, Math.cos(a) * 3.6, 23.1, Math.sin(a) * 3.6, 0.6, cream, cream);
  }
  chhatri(g, 0, 23.1, 0, 2.2, cream, 0xf8f0e0);
  // outer kerb arcs and pavement around the roundabout
  for (let q = 0; q < 4; q++) {
    const a0 = q * Math.PI / 2, n = 14;
    const lim0 = Math.asin(9 / CHOWK.ring), lim1 = Math.PI / 2 - lim0;
    for (let i = 0; i < n; i++) {
      const A = a0 + lim0 + ((lim1 - lim0) * i) / n, Bq = a0 + lim0 + ((lim1 - lim0) * (i + 1)) / n;
      const pt = (a, rr, y) => [Math.cos(a) * rr, y, Math.sin(a) * rr];
      g.paint(0xb3a898); g.quad(pt(A, CHOWK.ring, KERB), pt(Bq, CHOWK.ring, KERB), pt(Bq, CHOWK.ring + 9, KERB - 0.005), pt(A, CHOWK.ring + 9, KERB - 0.005));
      g.paint(i % 2 ? 0x222222 : 0xe8c020); g.quad(pt(A, CHOWK.ring, 0), pt(Bq, CHOWK.ring, 0), pt(Bq, CHOWK.ring, KERB), pt(A, CHOWK.ring, KERB));
    }
    // festoon from the tower to each corner
    const a = a0 + Math.PI / 4, ex = Math.cos(a) * 31, ez = Math.sin(a) * 31;
    g.paint(0x4a5560); g.cyl(ex, 0, ez, 0.15, 0.1, 9, 6);
    festoon(g, [Math.cos(a) * 3, 17, Math.sin(a) * 3], [ex, 9, ez], 22, q, 2);
    this.light(Math.cos(a) * 19, Math.sin(a) * 19, 22, 0xffc080, 0.8);
  }
  // ring lane dashes
  g.paint(0xd8d4c8);
  for (let i = 0; i < 36; i += 1) { const a = (i / 36) * 6.2832; if (i % 2) continue; g.push(Math.cos(a) * 19, 0.02, Math.sin(a) * 19, -a); g.floor(-0.08, -1.2, 0.08, 1.2, 0); g.pop(); }
};

P.b_metroPier = function (s, g) {
  g.paint(0xbdb8ae); g.cyl(s.x, 0, s.z, 1.1, 1.0, 9, 10, false);
  g.paint(0xe8c020); g.cyl(s.x, 0, s.z, 1.14, 1.13, 1.2, 10, false);
  g.push(s.x, 8.6, s.z, 0); g.loft([{ z: -1.2, w: 1.4, wt: 4, y0: 0, y1: 1.6, r: 0.05 }, { z: 1.2, w: 1.4, wt: 4, y0: 0, y1: 1.6, r: 0.05 }], { seg: 1 }); g.pop();
};
P.metro = function () {
  const { x, y } = city.metro;
  for (let z = -700; z < 700; z += 50) {
    const g = this.at(x, Math.max(-380, Math.min(380, z + 25)));
    g.paint(0xc9c4ba); g.boxMM(x - 4.5, y - 0.8, z, x + 4.5, y + 0.4, z + 50, 'ns', 0.75);
    g.paint(0xd8d4cc); for (const s of [-1, 1]) g.boxMM(x + s * 4.5 - 0.15, y + 0.4, z, x + s * 4.5 + 0.15, y + 1.5, z + 50, 'bns');
    g.paint(0x1565c0); for (const s of [-1, 1]) g.panel(x + s * 4.67, y + 0.6, z + 25, 50, 0.5, s * Math.PI / 2);
    if (Math.abs(z) > 380) { g.paint(0xbdb8ae); g.cyl(x, 0, z, 1.1, 1, 10.2, 8, false); }
  }
  // a station straddling the avenue
  const g = this.at(x, -160), z = -158;
  g.paint(0xe0e0e0); g.boxMM(x - 9, y - 1.5, z - 32, x + 9, y + 0.4, z + 32, '');
  for (let i = 0; i < 10; i++) {
    const a0 = (i / 10) * Math.PI, a1 = ((i + 1) / 10) * Math.PI, p = (a, zz) => [x + Math.cos(a) * 10, y + 5 + Math.sin(a) * 4, zz];
    g.paint(i % 2 ? 0x1e88e5 : 0x42a5f5, { gloss: 0.6 }); g.quad(p(a0, z + 34), p(a0, z - 34), p(a1, z - 34), p(a1, z + 34));
  }
  for (const s of [-1, 1]) {
    g.paint(0x37506a, { mode: M.GLASS, gloss: 0.9, emit: 1.2, aux: 0.02 }); g.panel(x + s * 9, y + 2.7, z, 64, 4.6, s * Math.PI / 2);
    g.paint(0xffffff, { cell: cells.metroSign, mode: M.GLOW, emit: 1.5 }); g.panel(x + s * 9.05, y - 0.5, z, 8, 2, s * Math.PI / 2);
    g.paint(0xbdb8ae); for (let k = -30; k <= 30; k += 15) g.box(x + s * 9, y + 2.7, z + k, 0.5, 4.8, 0.5);
  }
  this.light(x, z, 30, 0xc0d8ff, 0.6);
};

P.wires = function () {
  const R = rng(21);
  const wire = (g, a, b, sag, n = 6) => {
    g.paint(0x151515);
    let prev = a;
    for (let i = 1; i <= n; i++) {
      const t = i / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
      g.quad(prev, q, [q[0], q[1] + 0.05, q[2]], [prev[0], prev[1] + 0.05, prev[2]]);
      prev = q;
    }
  };
  for (const e of city.edges) {
    const g = this.at(e.mx, e.mz, 'fine');
    const old = e.district === 'bazaar' || e.district === 'station' || e.district === 'colony';
    if (!old) continue;
    const at = (s, l, y) => [e.a.x + e.dx * s + e.dz * l, y, e.a.z + e.dz * s - e.dx * l];
    const off = e.w + WALK - 0.2;
    for (let s = e.t0 + 12; s < e.len - e.t1 - 10; s += e.district === 'bazaar' ? R.range(9, 16) : R.range(22, 40)) {
      const r = R();
      if (e.district === 'bazaar' && r < 0.45) bunting(g, at(s, -off, 7.5), at(s + R.range(-3, 3), off, 7.5), 22, R, 1.0);
      else if (e.district === 'bazaar' && r < 0.7) festoon(g, at(s, -off, 7), at(s + 4, off, 7), 18, R.int(0, 4), 1.0);
      else for (let k = 0; k < (this.detail < 0.6 ? 1 : 3); k++) wire(g, at(s + k * 0.7, -off, 7 + k * 0.5 + R()), at(s + R.range(-6, 6), off, 6.5 + R() * 2), R.range(0.6, 1.4));
    }
    if (this.detail > 0.6) for (const side of [-1, 1]) for (let s = e.t0 + 6; s < e.len - e.t1 - 26; s += 20) for (let k = 0; k < 2; k++) wire(g, at(s, side * (e.w + 1), 7.6 + k * 0.7), at(s + 20, side * (e.w + 1), 7.6 + k * 0.7), 0.5 + k * 0.3, 4);
  }
  // bunting across the market
  const m = city.blocks.find((b) => b.special === 'market');
  const g = this.at(m.x, m.z, 'fine');
  for (let i = -2; i <= 2; i++) { bunting(g, [m.x - 30, 6, m.z + i * 12], [m.x + 36, 6, m.z + i * 12 + 5], 50, R, 1.5); festoon(g, [m.x + i * 12, 6.5, m.z - 28], [m.x + i * 12, 6.5, m.z + 36], 40, i + 2, 1.5); }
};

P.signals = function () {
  this.lamps = [];
  for (const n of city.nodes) {
    if (!n.signal) continue;
    const g = this.at(n.x, n.z);
    for (const [sx, sz, axis] of [[1, 1, 'x'], [-1, -1, 'x'], [-1, 1, 'z'], [1, -1, 'z']]) {
      const x = n.x + sx * (n.rx + 1), z = n.z + sz * (n.rz + 1);
      g.paint(0x333333); g.cyl(x, 0, z, 0.1, 0.1, 4.6, 6);
      g.paint(0x1a1a1a); g.box(x, 4.6, z, 0.5, 1.3, 0.5, '');
      this.lamps.push({ x, y: 4.6, z, n, axis });
    }
  }
};

P.skyline = function () {
  // Distant silhouettes so the city never just ends. Windows are drawn in the shader.
  const g = (this.far = new Geo(8192)), R = rng(8);
  const block = (x, z, w, d, h, col) => {
    g.paint(col, { mode: M.FACADE, aux: R() * 50 });
    g.box(x, h / 2 - 1, z, w, h, d, 'b', 0.55);
    if (h > 45 && R() < 0.6) { g.box(x, h + 4, z, w * 0.6, 10, d * 0.6, 'b'); if (R() < 0.5) { g.paint(0x888888); g.cyl(x, h + 9, z, 0.8, 0.2, 16, 4, false); } }
    else if (R() < 0.5) { g.paint(shade(col, 0.8)); g.box(x + w * 0.2, h + 1, z, w * 0.3, 4, d * 0.3); }
  };
  const cols = [0xc8b8a8, 0xb0a8a0, 0xd0b8a0, 0xa8b0b8, 0xc0a090, 0xd8c8b0];
  for (let i = 0; i < 300; i++) {
    const a = R.range(-2.3, 2.3), d = R.range(420, 800);
    const x = Math.cos(a) * d + 40, z = Math.sin(a) * d;
    if (x < -340 || (Math.abs(x) < 395 && Math.abs(z) < 385)) continue;
    const tall = z < -200 && x > -100 ? 1.7 : 1;
    const w = R.range(16, 36), h = R.range(16, 50) * tall * (R() < 0.12 ? 1.9 : 1);
    block(x, z, w, R.range(16, 30), h, R.pick(cols));
  }
  // headland across the bay with its own towers: the far shore
  for (let i = 0; i < 80; i++) {
    const z = R.range(-900, 500), x = -900 - R.range(0, 200) - Math.max(0, z + 300) * 0.5;
    block(x, z, 30, 30, R.range(20, 120), 0x9aa0b0);
  }
};

// ------------------------------------------------------------ dressing for the open lots
const parkedCache = new Map();
P.b_parked = function (s, g) {
  const v = s.v % (VARIANTS[s.key] || 1), id = s.key + v;
  if (!parkedCache.has(id)) parkedCache.set(id, vehicleBuilder(s.key, v, this.detail < 0.9 ? 1 : 0));
  const paints = PAINT[s.key];
  g.push(s.x, 0.05, s.z, s.a); g.merge(parkedCache.get(id), { [M.TINT]: rgb(paints[s.v % paints.length]) }); g.pop();
};
P.p_greenscreen = function (p, g) {
  g.paint(0x1fbf4a); g.box(p.x, 3.5, p.z, 16, 7, 0.3); g.floor(p.x - 8, p.z, p.x + 8, p.z + 6, 0.08);
  g.paint(0x444444); for (const s of [-8, 0, 8]) g.rod([p.x + s, 6, p.z - 0.2], [p.x + s, 0, p.z - 3], 0.1, 0.1, 4);
};
P.p_camera = function (p, g, f) {
  f.push(p.x, 0, p.z, p.a);
  f.paint(0x222222); for (let i = 0; i < 3; i++) f.rod([Math.cos(i * 2.1) * 0.6, 0, Math.sin(i * 2.1) * 0.6], [0, 1.4, 0], 0.03, 0.03, 4);
  f.box(0, 1.6, 0, 0.3, 0.4, 0.7, ''); f.rod([0, 1.6, 0.3], [0, 1.6, 0.7], 0.12, 0.16, 8, true);
  for (const z of [-0.2, 0.2]) f.rod([-0.04, 2.0, z], [0.04, 2.0, z], 0.22, 0.22, 10, true);
  f.paint(0xff2020, { emit: 4 }); f.box(0.16, 1.7, 0.2, 0.03, 0.06, 0.06, '');
  f.paint(0xd32f2f); f.box(1.4, 0.6, -0.6, 0.5, 0.05, 0.5, ''); f.box(1.4, 0.95, -0.85, 0.5, 0.3, 0.04, '');
  f.paint(0x6d4c41); for (const a of [-0.22, 0.22]) f.box(1.4 + a, 0.5, -0.6, 0.04, 1, 0.5);
  f.pop();
};
P.p_cannon = function (p, g) {
  g.push(p.x, 0, p.z, p.a);
  g.paint(0x6d4c41); g.box(0, 0.6, 0, 1, 0.5, 1.8);
  for (const s of [-1, 1]) g.rod([s * 0.55, 0.55, 0.2], [s * 0.7, 0.55, 0.2], 0.55, 0.55, 10, true);
  g.paint(0x2e3236, { gloss: 0.6 }); g.rod([0, 1.1, -1.1], [0, 1.35, 1.8], 0.36, 0.22, 10, true);
  g.paint(0x222222); for (let i = 0; i < 3; i++) g.ball(1.3 + (i % 2) * 0.4, 0.2 + (i > 1 ? 0.3 : 0), -0.5 + (i > 1 ? 0 : 0), 0.2, 0.2, 0.2, 6, 4);
  g.pop();
};
P.b_ruin = function (s, g) {
  g.paint(0x9a8670); g.boxMM(s.x0, 0, s.z0, s.x1, 4, s.z1, 'b', 0.6);
  g.paint(0x8a7662); g.boxMM(s.x0, 4, s.z0, s.x0 + 6, 5.5, s.z1);
  for (let i = 0; i < 4; i++) { arch(g, s.x0 + 2 + i * 3.4, 0, s.z0 - 0.03, 2, 3.2, 0x3a2e26); }
  dome(g, s.x0 + 3, 5.5, s.z, 2.2, 0xa89480, 10);
};
P.dress = function () {
  const lot = (n) => city.blocks.find((b) => b.special === n), R = rng(404);
  const bays = (g, x, z, n, step, len, alongX) => { g.paint(0xd8d2c0); for (let i = 0; i <= n; i++) alongX ? g.floor(x + i * step - 0.1, z - len / 2, x + i * step + 0.1, z + len / 2, 0.08) : g.floor(x - len / 2, z + i * step - 0.1, x + len / 2, z + i * step + 0.1, 0.08); };
  const pole = (g, x, z, h = 6) => { g.paint(0x6d5a4a); g.cyl(x, 0, z, 0.12, 0.1, h, 5); return [x, h, z]; };
  let b = lot('dhaba'), g = this.at(b.x, b.z), f = this.at(b.x, b.z, 'fine');
  bays(g, b.ix1 - 32.5, b.iz0 + 12, 4, 7, 11, true);
  { const A = pole(g, b.ix0 + 16, b.iz1 - 46, 7), Bq = pole(g, b.ix0 + 68, b.iz1 - 46, 7), C = pole(g, b.x, b.iz0 + 6, 7);
    festoon(f, A, Bq, 36, 0, 1.2); festoon(f, A, C, 36, 1, 1.5); festoon(f, Bq, C, 36, 2, 1.5); bunting(f, A, [b.ix0 + 20, 5, b.iz1 - 20], 20, R); bunting(f, Bq, [b.ix0 + 64, 5, b.iz1 - 20], 20, R);
    this.light(b.x, b.z - 4, 26, 0xffb060, 0.7); }
  b = lot('towyard'); g = this.at(b.x, b.z);
  bays(g, b.ix1 - 8, b.iz0 + 7, 6, 6, 6, false); bays(g, b.ix0 + 7, b.iz0 + 10, 5, 6, 6, true);
  for (let i = 0; i < 12; i++) { g.paint(i % 2 ? 0x222222 : 0xe8b800); g.floor(b.ix0 + 2, b.z - 8 + i * 1.33, b.ix0 + 3.2, b.z - 8 + (i + 1) * 1.33, 0.08); }
  b = lot('studio'); g = this.at(b.x, b.z);
  g.paint(0xb71c1c); g.floor(b.ix0 + 14, b.z + 8, b.ix0 + 24, b.z + 10.5, 0.08);
  for (let i = 0; i < 6; i++) { g.paint(0xf0f0f0); g.floor(b.x - 0.3, b.z + 12 + i * 4, b.x + 0.3, b.z + 14 + i * 4, 0.08); }
  for (const s of [-1, 1]) { g.paint(0x555555); g.floor(b.x + s * 14 - 0.6, b.z - 12, b.x + s * 14 - 0.5, b.z + 16, 0.1); g.floor(b.x + s * 14 + 0.5, b.z - 12, b.x + s * 14 + 0.6, b.z + 16, 0.1); }
  b = lot('station'); g = this.at(b.x, b.z);
  bays(g, b.ix0 + 19.5, b.iz1 - 9, 5, 5, 6, true); bays(g, b.ix0 + 93.5, b.iz1 - 9, 4, 5, 6, true);
  g.paint(0xa8452f); g.floor(b.ix0 + 60, b.iz1 - 22, b.ix0 + 74, b.iz1, 0.08);
  b = lot('wedding'); g = this.at(b.x, b.z);
  g.paint(0xc62828); g.floor(b.x - 2.5, b.z - 4, b.x + 2.5, b.iz1, 0.08);
  g.paint(0xffc107); for (const s of [-1, 1]) g.floor(b.x + s * 2.5 - 0.2, b.z - 4, b.x + s * 2.5 + 0.2, b.iz1, 0.1);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { g.paint([0xff4081, 0xffd54f, 0x40c4ff][(i + j) % 3], { mode: M.GLOW, emit: 1.2 }); g.floor(b.x + 3 + i * 1.7, b.z - 3.5 + j * 1.5, b.x + 4.6 + i * 1.7, b.z - 2.1 + j * 1.5, 0.09); }
  b = lot('park'); g = this.at(b.x, b.z);
  g.paint(0xc9b79a); g.floor(b.ix0, b.z - 2, b.ix1, b.z + 2, 0.08); g.floor(b.x - 2, b.iz0, b.x + 2, b.iz1, 0.085); g.disc(b.x, 0.09, b.z, 14, 28);
  g.paint(0x5d7f3a); g.disc(b.x, 0.1, b.z, 10.5, 28);
  for (let i = 0; i < 40; i++) { const a = i * 0.157, d = 7.5 + (i % 3) * 0.8; g.paint([0xff7043, 0xffeb3b, 0xec407a][(i >> 3) % 3]); g.ball(b.x + Math.cos(a) * d, 0.3, b.z + Math.sin(a) * d, 0.6, 0.35, 0.6, 5, 3); }
  b = lot('fort'); g = this.at(b.x, b.z);
  g.paint(0xb0a08a); g.floor(b.x - 8, b.z - 3, b.ix1 - 6, b.z + 3, 0.08); g.floor(b.x - 3, b.iz0 + 6, b.x + 3, b.z, 0.085);
  b = lot('market'); g = this.at(b.x, b.z);
  for (const [u, v] of [[-30, -24], [36, -19], [-30, 24], [36, 29], [-24, 36], [24, 36], [0, 36]]) pole(g, b.x + u, b.z + v, 6.5);
  g.paint(0xb5654a); g.floor(b.x - 3, b.z + 8, b.x + 3, b.iz1, 0.08); g.floor(b.x + 8, b.z - 3, b.ix1, b.z + 3, 0.08);
};
