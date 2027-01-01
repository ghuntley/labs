// Procedural low-poly models. Vertex: pos3 normal3 color3 extra2 (glow, part).
import { Rng } from './util.js';

const hex = c => typeof c === 'number' ? [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255] : c;

export class Mesh {
  constructor(seed = 1) { this.v = []; this.rng = new Rng(seed); this.glow = 0; this.part = 0; this.jit = 0.06; this.tf = null; }
  // transform scope: translate, rotate y, scale
  at(x, y, z, fn, { ry = 0, rx = 0, rz = 0, s = 1, sy = s } = {}) {
    const prev = this.tf;
    const cy = Math.cos(ry), sy_ = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
    const f = p => {
      let a = p[0] * s, b = p[1] * sy, c = p[2] * s;
      [a, b] = [a * cz - b * sz, a * sz + b * cz];
      [b, c] = [b * cx - c * sx, b * sx + c * cx];
      [a, c] = [a * cy + c * sy_, -a * sy_ + c * cy];
      const q = [a + x, b + y, c + z];
      return prev ? prev(q) : q;
    };
    this.tf = f; fn(this); this.tf = prev; return this;
  }
  g(glow, fn) { const o = this.glow; this.glow = glow; fn(this); this.glow = o; return this; }
  pt(part, fn) { const o = this.part; this.part = part; fn(this); this.part = o; return this; }
  tri(a, b, c, col, jit = this.jit) {
    if (this.tf) { a = this.tf(a); b = this.tf(b); c = this.tf(c); }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = 1 + (this.rng.next() - 0.5) * 2 * jit, cc = hex(col);
    for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], nx, ny, nz, cc[0] * k, cc[1] * k, cc[2] * k, this.glow, this.part);
    return this;
  }
  quad(a, b, c, d, col) { // counter-clockwise seen from outside
    const j = 1 + (this.rng.next() - 0.5) * 2 * this.jit, cc = hex(col).map(v => v * j);
    this.tri(a, b, c, cc, 0); this.tri(a, c, d, cc, 0); return this;
  }
  box(x, y, z, w, h, d, col, top = 1, topd = top) { // y is the base
    const a = w / 2, b = d / 2, c = a * top, e = b * topd, y1 = y + h;
    const p = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]];
    const q = [[x - c, y1, z + e], [x + c, y1, z + e], [x + c, y1, z - e], [x - c, y1, z - e]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(p[i], p[j], q[j], q[i], col); }
    if (top > 0.01) this.quad(q[0], q[1], q[2], q[3], col);
    this.quad(p[3], p[2], p[1], p[0], col);
    return this;
  }
  // surface of revolution from [[r, y], ...] bottom to top
  lathe(x, y, z, prof, n, col, { rot = 0, rough = 0, cap = true, sz = 1 } = {}) {
    const rings = prof.map(([r, h], k) => Array.from({ length: n }, (_, i) => {
      const a = rot + i / n * Math.PI * 2, j = rough && r > 0 ? 1 + (this.rng.next() - 0.5) * rough : 1;
      return [x + Math.cos(a) * r * j, y + h + (rough && k > 0 && r > 0 ? (this.rng.next() - 0.5) * rough * 0.3 : 0), z + Math.sin(a) * r * j * sz];
    }));
    for (let k = 0; k < rings.length - 1; k++) {
      const cc = col.list ? col.list[Math.min(k, col.list.length - 1)] : col;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, A = rings[k], B = rings[k + 1];
        if (prof[k + 1][0] === 0) this.tri(A[j], A[i], B[i], cc);
        else if (prof[k][0] === 0) this.tri(A[i], B[i], B[j], cc);
        else this.quad(A[j], A[i], B[i], B[j], cc);
      }
    }
    if (cap) {
      const last = prof.length - 1, cc = col.list ? col.list[col.list.length - 1] : col;
      if (prof[last][0] > 0) for (let i = 0; i < n; i++) this.tri(rings[last][(i + 1) % n], rings[last][i], [x, y + prof[last][1], z], cc);
      if (prof[0][0] > 0) for (let i = 0; i < n; i++) this.tri(rings[0][i], rings[0][(i + 1) % n], [x, y + prof[0][1], z], cc);
    }
    return this;
  }
  cyl(x, y, z, r0, r1, h, n, col, o) { return this.lathe(x, y, z, [[r0, 0], [r1, h]], n, col, o); }
  ball(x, y, z, r, col, { n = 6, m = 4, sy = 1, rough = 0.15, sz = 1 } = {}) {
    const prof = [];
    for (let i = 0; i <= m; i++) { const a = -Math.PI / 2 + i / m * Math.PI; prof.push([i === 0 || i === m ? 0 : Math.cos(a) * r, Math.sin(a) * r * sy]); }
    return this.lathe(x, y, z, prof, n, col, { rough, sz, rot: this.rng.next() * 3 });
  }
  // Curved, upturned hip roof.
  roof(x, y, z, w, d, h, col, ridge = 0.4, lift = 0.35) {
    const n = 4, rc = hex(col), dark = rc.map(v => v * 0.72), gold = hex(0xd9a441);
    const ring = (s, hh, up) => {
      const pts = [], hw = w / 2 * s + (1 - s) * w / 2 * ridge * 0.9, hd = d / 2 * s + (1 - s) * 0.08;
      const cs = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
      for (let c = 0; c < 4; c++) for (let i = 0; i < n; i++) {
        const [ax, az] = cs[c], [bx, bz] = cs[(c + 1) % 4], t = i / n;
        const px = ax + (bx - ax) * t, pz = az + (bz - az) * t, corner = Math.pow(Math.abs(t * 2 - 1), 3);
        pts.push([x + px * hw * (1 + corner * 0.08 * s), y + hh + corner * up, z + pz * hd * (1 + corner * 0.08 * s)]);
      }
      return pts;
    };
    const R0 = ring(1, 0, lift), R1 = ring(0.62, h * 0.3, lift * 0.3), R2 = ring(0.3, h * 0.68, 0), R3 = ring(0, h, 0);
    const L = R0.length, under = R0.map(p => [p[0], p[1] - 0.14, p[2]]);
    for (let i = 0; i < L; i++) {
      const j = (i + 1) % L, c = i % 2 ? rc : rc.map(v => v * 0.9);
      this.quad(R0[i], R0[j], R1[j], R1[i], c); this.quad(R1[i], R1[j], R2[j], R2[i], c); this.quad(R2[i], R2[j], R3[j], R3[i], c);
      this.quad(under[i], under[j], R0[j], R0[i], gold);
      this.tri(under[j], under[i], [x, y + h * 0.2, z], dark);
    }
    return this;
  }
  build() { return new Float32Array(this.v); }
}
const list = (...l) => ({ list: l });

// ------------------------------------------------------------------ nature
function pine(seed, snowy) {
  const m = new Mesh(seed); m.jit = 0.1;
  m.cyl(0, -0.3, 0, 0.16, 0.1, 1.2, 5, 0x5a3d2b, { cap: false });
  m.pt(1, () => {
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const y = 0.6 + i * 0.62, r = 1.0 - i * 0.2;
      m.lathe(0, y, 0, [[r, 0], [r * 0.55, 0.45], [0, 1.15]], 7, snowy ? list(0x2f5a4a, 0xe8f0f5) : list(0x24492f, 0x35663c), { rough: 0.3, rot: i });
    }
  });
  return m;
}
function broadleaf(seed, cols) {
  const m = new Mesh(seed); m.jit = 0.1;
  m.cyl(0, -0.3, 0, 0.2, 0.12, 1.6, 5, 0x5e4330, { cap: false });
  m.at(0, 0.9, 0, q => q.cyl(0, 0, 0, 0.09, 0.05, 0.8, 4, 0x5e4330, { cap: false }), { rz: 0.7 });
  m.pt(1, () => {
    m.ball(0, 2.0, 0, 1.05, cols[0], { sy: 0.8, n: 7, rough: 0.3 });
    m.ball(0.65, 1.65, 0.3, 0.7, cols[1], { sy: 0.8, rough: 0.3 });
    m.ball(-0.6, 1.75, -0.25, 0.72, cols[1], { sy: 0.8, rough: 0.3 });
    m.ball(0.1, 2.6, -0.1, 0.62, cols[2], { sy: 0.8, rough: 0.3 });
  });
  return m;
}
function palm(seed) {
  const m = new Mesh(seed);
  let x = 0;
  for (let i = 0; i < 5; i++) { m.cyl(x, i * 0.5 - 0.2, 0, 0.15 - i * 0.015, 0.13 - i * 0.015, 0.55, 5, i % 2 ? 0x8a6a48 : 0x7a5c3e, { cap: false }); x += i * 0.04; }
  m.pt(1, () => {
    for (let i = 0; i < 7; i++) m.at(x, 2.3, 0, q => {
      const c = i % 2 ? 0x4f8a3a : 0x6aa043;
      const P = [[0, 0, 0], [0.7, 0.3, 0.22], [0.7, 0.3, -0.22], [1.5, -0.35, 0]];
      q.tri(P[0], P[1], P[2], c); q.tri(P[2], P[1], P[3], c); q.tri(P[0], P[2], P[1], c); q.tri(P[2], P[3], P[1], c);
    }, { ry: i * 0.9, rz: (i % 3) * 0.15 });
  });
  return m;
}
function deadTree(seed) {
  const m = new Mesh(seed);
  m.cyl(0, -0.3, 0, 0.18, 0.06, 2.4, 5, 0x2b2320);
  for (let i = 0; i < 4; i++) m.at(0, 0.9 + i * 0.3, 0, q => q.cyl(0, 0, 0, 0.07, 0.02, 0.9 - i * 0.12, 4, 0x2b2320), { ry: i * 2.1, rz: 0.9 });
  return m;
}
function tuft(seed) {
  const m = new Mesh(seed);
  m.pt(8, () => {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3, x = Math.cos(a) * 0.25, z = Math.sin(a) * 0.25, h = 0.4 + m.rng.next() * 0.35;
      const c = i % 2 ? 0xc8c8c8 : 0xa0a0a0;
      m.tri([x - 0.09, -0.05, z], [x + 0.09, -0.05, z], [x * 1.8, h, z * 1.8], c);
      m.tri([x + 0.09, -0.05, z], [x - 0.09, -0.05, z], [x * 1.8, h, z * 1.8], c);
    }
  });
  return m;
}
function rock(seed, col = 0x8a8478) {
  const m = new Mesh(seed); m.jit = 0.12;
  m.ball(0, 0.25, 0, 0.8, col, { n: 6, m: 3, sy: 0.75, rough: 0.45 });
  m.ball(0.6, 0.1, 0.3, 0.4, col, { n: 5, m: 3, sy: 0.8, rough: 0.4 });
  return m;
}
function boulder() { const m = new Mesh(9); m.jit = 0.14; m.ball(0, 0, 0, 1, 0x8c8070, { n: 7, m: 5, rough: 0.35 }); return m; }
function crystal() {
  const m = new Mesh(4);
  m.g(1, () => m.lathe(0, 0, 0, [[0, -1], [0.55, 0], [0, 1.2]], 6, 0xffffff));
  return m;
}

// ------------------------------------------------------------------ buildings
function temple() {
  const m = new Mesh(21); m.jit = 0.04;
  const stone = 0xb5ab98, stone2 = 0x9c9282, red = 0xa83226, jade = 0x23786e, cream = 0xd8cbb0, gold = 0xe0b04a;
  m.cyl(0, -1.5, 0, 5.2, 5.0, 2.0, 8, stone2, { rot: Math.PI / 8 });
  m.cyl(0, 0.5, 0, 4.3, 4.2, 0.5, 8, stone, { rot: Math.PI / 8 });
  m.cyl(0, 1.0, 0, 3.5, 3.4, 0.4, 8, stone2, { rot: Math.PI / 8 });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, q => { for (let s = 0; s < 4; s++) q.box(0, -0.2 + s * 0.0, 5.3 - s * 0.45, 1.8, 0.55 + s * 0.36, 0.5, stone); }, { ry: i * Math.PI / 2 });
  // lanterns
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, q => {
    q.cyl(3.3, 1.0, 0, 0.18, 0.14, 0.9, 6, stone2);
    q.g(0.9, () => q.box(3.3, 1.9, 0, 0.42, 0.42, 0.42, 0xffc860));
    q.cyl(3.3, 2.32, 0, 0.42, 0, 0.35, 4, jade, { rot: 0.78 });
  }, { ry: Math.PI / 4 + i * Math.PI / 2 });
  const tier = (y, w, h, rh) => {
    m.box(0, y, 0, w * 0.78, h, w * 0.78, cream);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * w * 0.42, y, sz * w * 0.42, 0.28, h, 0.28, red);
    for (let i = 0; i < 4; i++) m.at(0, y, 0, q => {
      q.box(w * 0.14, 0, w * 0.42, 0.2, h, 0.2, red); q.box(-w * 0.14, 0, w * 0.42, 0.2, h, 0.2, red);
      q.g(0.55, () => q.box(0, h * 0.12, w * 0.395, w * 0.2, h * 0.62, 0.05, 0xffcf7a));
      q.box(0, h * 0.86, w * 0.42, w * 0.9, h * 0.14, 0.24, red);
    }, { ry: i * Math.PI / 2 });
    m.roof(0, y + h, 0, w * 1.5, w * 1.5, rh, jade, 0.45, 0.5 * w / 4);
  };
  tier(1.4, 4.2, 1.9, 1.5);
  tier(4.2, 3.0, 1.5, 1.3);
  tier(6.5, 2.0, 1.2, 1.5);
  m.cyl(0, 9.0, 0, 0.16, 0.05, 1.6, 6, gold);
  m.ball(0, 9.5, 0, 0.28, gold, { rough: 0 });
  return m;
}

function forge(variant) {
  const m = new Mesh(30 + variant); m.jit = 0.08;
  const iron = 0x3a3a40, iron2 = 0x55504e, brass = 0xa8763a, dark = 0x26252a, hot = 0xff6a1e, plate = [0x6e2a22, 0x4a4038, 0x39485a, 0x6a4a2a][variant % 4];
  m.cyl(0, -1.5, 0, 4.6, 4.2, 2.3, 6, dark);
  m.cyl(0, 0.8, 0, 3.7, 3.3, 1.0, 6, iron);
  // buttress spikes
  for (let i = 0; i < 6; i++) m.at(0, 0, 0, q => {
    q.at(3.7, 0.2, 0, r => { r.box(0, 0, 0, 1.0, 2.6, 0.7, iron2, 0.5); r.cyl(0, 2.6, 0, 0.3, 0, 1.0, 4, brass, { rot: 0.78 }); }, { rz: 0.28 });
  }, { ry: i * Math.PI / 3 + Math.PI / 6 });
  // furnace body
  m.lathe(0, 1.8, 0, [[2.7, 0], [2.9, 1.0], [2.3, 2.4], [1.5, 3.0]], 8, list(iron, plate, iron));
  m.cyl(0, 2.7, 0, 3.0, 2.95, 0.3, 8, brass);
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, q => {
    q.box(0, 1.0, 3.0, 1.7, 1.7, 0.9, dark, 0.8);
    q.g(1, () => q.box(0, 1.15, 3.42, 1.15, 1.15, 0.12, hot, 0.75));
    for (let b = -1; b <= 1; b++) q.box(b * 0.36, 1.15, 3.5, 0.1, 1.15, 0.1, dark);
  }, { ry: i * Math.PI / 2 });
  // stacks
  const stack = (x, z, h, r) => {
    m.cyl(x, 3.5, z, r, r * 0.7, h, 7, iron2);
    m.cyl(x, 3.5 + h * 0.55, z, r * 0.92, r * 0.9, 0.3, 7, brass);
    m.cyl(x, 3.5 + h, z, r * 0.95, r * 1.05, 0.45, 7, dark, { cap: false });
    m.g(1, () => m.cyl(x, 3.5 + h + 0.1, z, r * 0.8, r * 0.8, 0.3, 7, hot));
  };
  stack(0.3, -0.2, 4.6, 0.85); stack(-1.5, 0.8, 2.8, 0.55); stack(1.5, 1.0, 2.0, 0.5);
  // pipes
  for (let i = 0; i < 3; i++) m.at(0, 0, 0, q => { q.at(2.6, 1.6, 1.2, r => r.cyl(0, 0, 0, 0.22, 0.22, 2.6, 5, brass), { rz: 0.5 }); }, { ry: i * 2.1 + 0.4 });
  // banner
  m.cyl(-1.2, 4, -1.4, 0.07, 0.07, 4.5, 4, dark);
  m.pt(1, () => { m.box(-0.5, 7.2, -1.4, 1.4, 1.1, 0.06, 0xa3201c, 1); });
  return m;
}
function ruin() {
  const m = new Mesh(77); m.jit = 0.15;
  m.cyl(0, -1.5, 0, 4.4, 3.8, 2.0, 7, 0x2a2624, { rough: 0.2 });
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, r = 1 + (i % 4) * 0.7;
    m.at(Math.cos(a) * r, 0.4, Math.sin(a) * r, q => q.box(0, 0, 0, 1.4, 0.8 + (i % 3) * 0.5, 1.0, i % 3 ? 0x3a3634 : 0x5a4030, 0.6), { ry: a, rz: (i % 5 - 2) * 0.25 });
  }
  m.at(0.5, 0.3, 0, q => q.cyl(0, 0, 0, 0.8, 0.6, 3, 7, 0x3e3a38), { rz: 0.6 });
  m.g(0.7, () => m.cyl(0, 0.45, 0, 1.6, 1.2, 0.15, 7, 0xff5a1a));
  return m;
}

// ------------------------------------------------------------------ soldiers (face +x)
// parts: 2 left leg, 3 right leg, 4 weapon arm, 1 cloth
function soldier(kind) {
  const m = new Mesh(5); m.jit = 0.05;
  const iron = 0x4a4c55, dark = 0x2a2a30, red = 0xb02a20, skin = 0xd9a47e, brass = 0xc08a3e, bone = 0xd8d0c0;
  const legs = (c = dark, w = 0.2) => {
    m.pt(2, () => m.box(0, 0, -0.14, w, 0.62, w, c)); m.pt(3, () => m.box(0, 0, 0.14, w, 0.62, w, c));
  };
  const body = (c, s = 1) => {
    m.box(0, 0.58, 0, 0.36 * s, 0.62, 0.52 * s, c, 1.15);
    m.box(0, 0.56, 0, 0.4 * s, 0.12, 0.56 * s, dark);
    m.box(0, 1.2, 0, 0.3, 0.3, 0.3, skin);
  };
  const helm = (c = iron, crest = red) => {
    m.cyl(0, 1.36, 0, 0.27, 0.2, 0.2, 6, c); m.cyl(0, 1.56, 0, 0.2, 0, 0.22, 6, c);
    m.box(-0.02, 1.66, 0, 0.36, 0.14, 0.08, crest);
  };
  switch (kind) {
    case 'grunt':
      legs(); body(red); helm();
      m.box(0, 1.08, 0, 0.42, 0.14, 0.72, iron);
      m.pt(4, () => { m.box(0.1, 0.8, 0.36, 0.4, 0.16, 0.16, red); m.at(0.25, 0.2, 0.38, q => { q.cyl(0, 0, 0, 0.04, 0.04, 2.0, 4, 0x6a4a30); q.cyl(0, 2.0, 0, 0.09, 0, 0.4, 4, bone); }, { rz: -0.25 }); });
      m.box(0.12, 0.7, -0.38, 0.4, 0.46, 0.1, iron);
      break;
    case 'runner':
      legs(0x3a2e28, 0.17); m.box(0, 0.58, 0, 0.32, 0.55, 0.44, 0xd2692a, 1.1); m.box(0, 1.13, 0, 0.28, 0.28, 0.28, skin);
      m.cyl(0, 1.33, 0, 0.42, 0, 0.24, 7, 0xc9a45a);
      m.pt(1, () => m.box(-0.4, 1.0, 0, 0.6, 0.14, 0.3, 0xe8c070));
      m.pt(4, () => { m.box(0.3, 0.85, 0.3, 0.6, 0.07, 0.07, bone); m.box(0.3, 0.85, -0.3, 0.6, 0.07, 0.07, bone); });
      break;
    case 'shield':
      legs(iron, 0.26); body(iron, 1.3); helm(0x5c6070, brass);
      m.ball(0, 1.2, 0.42, 0.24, brass, { rough: 0 }); m.ball(0, 1.2, -0.42, 0.24, brass, { rough: 0 });
      m.pt(4, () => { m.box(0.48, 0.25, 0, 0.14, 1.25, 1.0, 0x6a6e7c, 0.9); m.box(0.56, 0.7, 0, 0.06, 0.4, 0.4, brass); m.box(0.56, 0.3, 0, 0.05, 1.15, 0.12, red); });
      break;
    case 'brand':
      legs(); body(0x7a2a1a, 1.1); m.cyl(0, 1.18, 0, 0.24, 0.2, 0.42, 6, dark);
      m.g(1, () => m.box(0.2, 1.36, 0, 0.06, 0.08, 0.26, 0xffa030));
      m.cyl(-0.36, 0.6, 0.14, 0.16, 0.16, 0.7, 6, brass); m.cyl(-0.36, 0.6, -0.14, 0.16, 0.16, 0.7, 6, 0xa33a1a);
      m.pt(4, () => { m.box(0.4, 0.85, 0.25, 0.8, 0.14, 0.14, iron); m.g(1, () => m.box(0.85, 0.82, 0.25, 0.16, 0.2, 0.2, 0xff7a20)); });
      break;
    case 'sapper':
      legs(0x4a3a2a, 0.24); body(0x8a6a3a, 1.25); m.cyl(0, 1.38, 0, 0.36, 0.22, 0.2, 7, brass);
      m.g(1, () => m.box(0.26, 1.48, 0, 0.1, 0.12, 0.12, 0xfff0b0));
      m.box(-0.35, 0.7, 0, 0.35, 0.55, 0.5, 0x5a4030);
      m.pt(4, () => m.at(0.3, 0.85, 0, q => { q.cyl(0, 0, 0, 0.3, 0.02, 0.95, 6, list(0x9a9aa0)); q.cyl(0, 0.25, 0, 0.26, 0.2, 0.1, 6, dark); }, { rz: -Math.PI / 2 }));
      break;
    case 'kite':
      m.box(0, 0, 0, 1.3, 0.3, 0.36, dark, 0.8);
      m.box(0.1, 0.25, 0, 0.3, 0.3, 0.3, red);
      for (const s of [-1, 1]) m.pt(s < 0 ? 5 : 6, () => {
        const A = [0.6, 0.2, 0], B = [-0.5, 0.2, 0], C = [-0.3, 0.45, s * 2.0], D = [-0.9, 0.3, s * 1.5];
        const c1 = 0xc8402a, c2 = 0xe8d8b0;
        for (const [p, q, r, c] of [[A, B, C, c1], [B, D, C, c2]]) { m.tri(p, q, r, c); m.tri(p, r, q, c); }
      });
      m.g(1, () => m.ball(-0.75, 0.12, 0, 0.16, 0xff8a30, { rough: 0 }));
      break;
    case 'golem': {
      const c = 0x4e4a4c, c2 = 0x6e2a22;
      m.pt(2, () => { m.box(0, 0, -0.6, 0.7, 1.5, 0.7, dark, 0.8); m.box(0.15, 0, -0.6, 1.1, 0.35, 0.9, c); });
      m.pt(3, () => { m.box(0, 0, 0.6, 0.7, 1.5, 0.7, dark, 0.8); m.box(0.15, 0, 0.6, 1.1, 0.35, 0.9, c); });
      m.box(0, 1.4, 0, 1.5, 1.7, 2.0, c, 1.2);
      m.box(0.1, 2.0, 0, 1.75, 0.9, 2.3, c2, 0.9);
      m.g(1, () => { m.box(0.86, 1.75, 0, 0.1, 0.7, 0.8, 0xff7a20); m.box(0.72, 3.3, 0, 0.1, 0.16, 0.6, 0xffc040); });
      m.box(0.3, 3.1, 0, 0.8, 0.6, 0.9, iron, 0.8);
      m.cyl(-0.5, 3.0, 0.6, 0.22, 0.18, 1.2, 6, dark); m.cyl(-0.5, 3.0, -0.6, 0.22, 0.18, 1.2, 6, dark);
      for (const s of [-1, 1]) {
        m.ball(0, 2.9, s * 1.35, 0.6, brass, { rough: 0 });
        m.pt(s < 0 ? 3 : 2, () => { m.box(0.1, 1.3, s * 1.45, 0.6, 1.5, 0.6, c); m.box(0.2, 0.7, s * 1.45, 0.95, 0.8, 0.95, iron); });
      }
      break;
    }
  }
  return m;
}

// A robed adept standing on a swirl: each player's presence in the world.
function adept() {
  const m = new Mesh(8); m.jit = 0.04;
  const cream = 0xd8ccb4, skin = 0xd8a880, straw = 0xc09a50;
  m.pt(7, () => {
    m.lathe(0, 0, 0, [[0.5, 0], [0.42, 0.5], [0.27, 1.15], [0.33, 1.5], [0.13, 1.68]], 8, 0xb4b4b4);
    // sleeves and trailing sash
    for (const s of [-1, 1]) m.at(0.05, 1.5, s * 0.36, q => q.cyl(0, -0.55, 0, 0.2, 0.12, 0.6, 6, 0x9a9a9a), { rz: 1.1 });
    for (let i = 0; i < 4; i++) { const x0 = -0.25 - i * 0.35, x1 = x0 - 0.35, y0 = 1.1 - i * 0.12, y1 = y0 - 0.12; m.quad([x0, y0, 0.1], [x0, y0 - 0.22, 0.1], [x1, y1 - 0.22, 0.1 + (i % 2) * 0.1], [x1, y1, 0.1 + (i % 2) * 0.1], 0xffffff); }
  });
  m.cyl(0, 1.0, 0, 0.31, 0.3, 0.16, 8, 0x3a2c28);
  m.lathe(0, 1.42, 0, [[0.42, 0], [0.36, 0.14], [0.14, 0.3]], 8, cream);
  m.ball(0.02, 1.9, 0, 0.24, skin, { rough: 0, n: 8 });
  m.lathe(0, 2.02, 0, [[0.66, 0], [0.4, 0.1], [0, 0.36]], 12, list(straw, 0xc9a25a));
  m.pt(4, () => { for (const s of [-1, 1]) m.g(1, () => m.ball(0.62, 1.3, s * 0.36, 0.12, 0xffffff, { rough: 0 })); });
  // cloud mount
  for (let i = 0; i < 6; i++) m.ball(Math.cos(i * 1.05) * 0.5 - 0.1, -0.12 + (i % 2) * 0.06, Math.sin(i * 1.05) * 0.45, 0.36 + (i % 3) * 0.06, 0xcfd6e2, { sy: 0.6, rough: 0.2 });
  m.ball(-0.9, -0.15, 0, 0.3, 0xcfd6e2, { sy: 0.6 }); m.ball(-1.35, -0.1, 0.1, 0.18, 0xcfd6e2, { sy: 0.6 });
  return m;
}

function spire(seed) { // distant karst peak, unit height
  const m = new Mesh(seed); m.jit = 0.08;
  const r = m.rng, lean = (r.next() - 0.5) * 0.1;
  const one = (ox, oz, sc, wd) => {
    const prof = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8; prof.push([i === 8 ? 0 : wd * (1 - t * 0.55) * (0.85 + r.next() * 0.3) * (t > 0.8 ? 0.75 : 1) + (i === 0 ? wd * 0.6 : 0), t * sc]); }
    m.lathe(ox, 0, oz, prof, 7, list(0x4c5868, 0x525e6c, 0x5a6672, 0x606c76, 0x66727a, 0x62746e, 0x58705e, 0x52705a), { rough: 0.3 });
  };
  one(0, 0, 1, 0.16); one(0.16 + lean, 0.05, 0.7, 0.12); one(-0.13, -0.08, 0.55, 0.11);
  return m;
}

export function buildModels() {
  const out = {
    pine: pine(1), snowpine: pine(2, true),
    oak: broadleaf(3, [0x3f6f34, 0x4d7d38, 0x6f9440]),
    maple: broadleaf(4, [0xa8402a, 0xbf5f2a, 0xd08a36]),
    blossom: broadleaf(5, [0xd08aa0, 0xc07490, 0xe6b0bc]),
    autumn: broadleaf(6, [0xa87a2a, 0x96602a, 0xc4963a]),
    palm: palm(7), dead: deadTree(8), tuft: tuft(9), rock: rock(10), rock2: rock(11, 0x6e6a66),
    boulder: boulder(), crystal: crystal(), temple: temple(), ruin: ruin(), adept: adept(),
    forge0: forge(0), forge1: forge(1), forge2: forge(2), forge3: forge(3),
    spire0: spire(40), spire1: spire(41), spire2: spire(42),
  };
  for (const k of ['grunt', 'runner', 'shield', 'brand', 'sapper', 'kite', 'golem']) out[k] = soldier(k);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.build()]));
}
