// Sea life and sailors' things, for the aquarium, Karl's rooms and the shore.
import * as THREE from '../../vendor/three.js';
import { PI, TAU, H, arc, circle, lerp, mix, add, norm, noise, lin } from './geo.js';
import { col } from './kit.js';
import { T } from './tuning.js';

// Body shapes: [depth, width, tail, dorsal, bill]
export const FISH = {
  perch: { d: 0.36, w: 0.14, tail: 0.3, fin: 0.14 },
  angel: { d: 0.7, w: 0.1, tail: 0.25, fin: 0.4 },
  tuna: { d: 0.28, w: 0.2, tail: 0.4, fin: 0.1, fork: 1 },
  marlin: { d: 0.2, w: 0.12, tail: 0.4, fin: 0.28, fork: 1, bill: 0.45 },
  shark: { d: 0.2, w: 0.18, tail: 0.32, fin: 0.16, fork: 1, shark: 1 },
  eel: { d: 0.09, w: 0.07, tail: 0.05, fin: 0.03 },
  puffer: { d: 0.7, w: 0.65, tail: 0.2, fin: 0.08 },
  gold: { d: 0.5, w: 0.3, tail: 0.5, fin: 0.2 },
};

// A fish of length L along +Z, centred. Draws in the current finish; `belly` and `back` tint it.
// o.paint(t, a) may return a brightness; o.each(part) is called before each part.
export function fish(g, L, kind = 'perch', o = {}) {
  const F = { ...(FISH[kind] || FISH.perch), ...o.shape };
  const n = o.n || g.n(10, 5), m = o.m || g.n(10, 6), prof = t => (F.shark || kind === 'eel' ? Math.max(0, Math.sin(PI * Math.min(1, t * 0.95 + 0.05))) ** 0.7 : Math.max(0, Math.sin(PI * (0.08 + 0.92 * t))) ** (kind === 'puffer' ? 0.5 : 0.75) * (0.75 + 0.5 * t));
  const body = L * (1 - F.tail * 0.6), z0 = -L / 2 + L * F.tail * 0.6;
  const R = t => Math.max(0.004, prof(t)) * L;
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, r = R(t), z = z0 + t * body, ring = [];
    for (let j = 0; j < m; j++) { const a = j / m * TAU; ring.push([Math.sin(a) * r * F.w / 2, Math.cos(a) * r * F.d / 2 * (Math.cos(a) < 0 ? 0.9 : 1.05), z]); }
    rings.push(ring);
  }
  const k = o.k || ((i, j) => { const a = Math.cos(j / m * TAU); return a > 0.3 ? 0.55 : a < -0.3 ? 1.5 : 1; });
  g.loft(rings, { caps: 'ab', k: (i, j) => k(i / n, j) });
  const fin = (pts, part) => { o.each?.(part); g.poly(pts.map(([z, y]) => [z, y]), 0); };
  g.at(0, 0, 0, -H, () => { // in this frame x runs along +Z
    const tl = L * F.tail, th = L * Math.max(0.12, F.d * 0.55), r0 = R(0.02) * F.d / 2;
    if (kind !== 'eel') fin(F.fork ? [[z0 + 0.02 * L, r0], [z0 - tl, th * 1.3], [z0 - tl * 0.45, 0], [z0 - tl * (F.shark ? 0.6 : 1), -th * (F.shark ? 0.8 : 1.3)], [z0 + 0.02 * L, -r0]] : [[z0 + 0.02 * L, r0], [z0 - tl * 0.9, th], [z0 - tl, 0], [z0 - tl * 0.9, -th], [z0 + 0.02 * L, -r0]], 'fin');
    const top = t => R(t) * F.d / 2, Z = t => z0 + t * body, fh = F.fin * L;
    if (F.shark) fin([[Z(0.4), top(0.4) * 0.9], [Z(0.42), top(0.45) + fh], [Z(0.62), top(0.62) * 0.9]], 'fin');
    else if (fh > 0.02 * L) fin([[Z(0.2), top(0.2) * 0.9], [Z(0.25), top(0.3) + fh * (kind === 'marlin' ? 0.3 : 0.8)], [Z(0.5), top(0.5) + fh], [Z(0.7), top(0.7) + fh * (kind === 'marlin' ? 1.2 : 0.6)], [Z(0.78), top(0.78) * 0.9]], 'fin');
    if (!F.shark && kind !== 'eel' && kind !== 'puffer') fin([[Z(0.2), -top(0.2) * 0.8], [Z(0.22), -top(0.3) - fh * 0.7], [Z(0.5), -top(0.5) * 0.8]], 'fin');
  });
  if (F.bill) { o.each?.('body'); g.rod([0, 0, z0 + body * 0.95], [0, 0.01 * L, z0 + body + F.bill * L], L * 0.015, { r2: 0.001, seg: 5 }); }
  if (!g.min && o.eyes !== false) for (const s of [-1, 1]) {
    const t = 0.82, x = s * R(t) * F.w / 2 * 0.95;
    o.each?.('eye'); if (o.eye) g.use(o.eye, () => g.ball(x, R(t) * 0.05, z0 + t * body, L * 0.022, { seg: 6 }));
    o.each?.('fin');
    const p = [s * R(0.65) * F.w / 2, -R(0.65) * F.d * 0.15, z0 + 0.65 * body], q = L * (F.shark ? 0.2 : 0.12);
    g.quad(p, [p[0] + s * q, p[1] - q * 0.6, p[2] - q], [p[0] + s * q * 0.8, p[1] - q * 0.7, p[2] - q * 1.2], [p[0], p[1] - q * 0.2, p[2] - q * 0.5]);
  }
  o.each?.('body');
}

// A mounted trophy on a plaque, on a wall.
export function trophy(g, x, y, L, kind, c, o = {}) {
  g.at(x, y, o.z || 0, { rz: o.tilt || 0 }, () => {
    if (o.plaque !== false) g.use(o.wood || 'lacquer', () => g.ext(kind === 'marlin' || L > 1 ? [[-L * 0.3, -L * 0.1], [L * 0.3, -L * 0.1], [L * 0.36, 0], [L * 0.3, L * 0.1], [-L * 0.3, L * 0.1], [-L * 0.36, 0]] : circle(L * 0.36, 16, 0, 0, L * 0.24), 0, 0.03, { bev: 0.01 }));
    const F = FISH[kind];
    g.at(0, 0, 0.03 + F.w * L * 0.5, { ry: o.flip ? -H : H }, () => g.use(col(o.f || 'trophy', c), () => fish(g, L, kind, { eye: 'trophy#0a0a0a', k: o.k })));
  });
}
// Declares the varnished, double-sided finish trophies are made in.
export const trophyFinish = D => D.def('trophy', 'enamel', { side: 'double', rough: 0.3, coat: 0.3, sss: 0.3 }, 0x6a7a70);

export function sharkJaw(g, x, y, s = 1) {
  g.at(x, y, 0, { s }, () => {
    g.use('lacquer', () => g.ext(circle(0.42, 20, 0, 0, 0.36), 0, 0.03, { bev: 0.01 }));
    g.use('matte#3a1410', () => g.poly(circle(0.3, 16, 0, 0, 0.24), 0.035));
    g.use('bone', () => {
      for (const sg of [1, -1]) {
        const P = arc(0, 0, 0.3, 0, PI, 12, 0.24).map(([a, b]) => [a, b * sg, 0.08 + 0.08 * b / 0.24]);
        g.tube(P, t => 0.025 + 0.02 * Math.sin(t * PI), { seg: 6, flat: 1.4 });
        if (!g.min) for (let row = 0; row < (g.hi ? 2 : 1); row++) for (let i = 1; i < 16; i++) {
          const a = i / 16 * PI, px = Math.cos(a) * (0.28 - row * 0.02), py = Math.sin(a) * (0.22 - row * 0.02) * sg, l = 0.03 + 0.04 * Math.sin(a);
          g.rod([px, py, 0.09 + 0.08 * Math.sin(a) - row * 0.03], [px * 0.85, py - sg * l, 0.1 + 0.08 * Math.sin(a) - row * 0.03], 0.012, { r2: 0, seg: 4 });
        }
      }
    });
  });
}
export function sawbill(g, x, y, L = 1.2, tilt = 0) {
  g.at(x, y, 0.03, { rz: tilt }, () => g.use('bone#b8a888', () => {
    g.ext([[-L / 2, -0.05], [L / 2, -0.025], [L / 2 + 0.02, 0], [L / 2, 0.025], [-L / 2, 0.05]], 0, 0.015);
    if (!g.min) for (let i = 0; i < 18; i++) for (const s of [-1, 1]) { const t = i / 18, w = lerp(0.05, 0.025, t); g.rod([-L / 2 + 0.08 + t * (L - 0.1), s * w, 0.008], [-L / 2 + 0.1 + t * (L - 0.1), s * (w + 0.05), 0.008], 0.008, { r2: 0, seg: 4 }); }
  }));
}
export function starfish(g, x, y, z, r, c = 0xb0603a, f = 'matte') {
  g.use(col(f, c), () => g.at(x, y, z, { rz: g.r() * 3 }, () => { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.tube([[0, 0, 0], [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.05], [Math.cos(a + 0.15) * r, Math.sin(a + 0.15) * r, 0]], [r * 0.22, r * 0.15, r * 0.03], { seg: 5, flat: 0.6, up: [0, 0, 1] }); } }));
}
export function shell(g, x, y, z, r, c = 0xd8c0a0, f = 'bone') {
  g.use(col(f, c), () => g.surf(g.n(12, 6), 3, (u, v) => { const a = lerp(0.5, PI - 0.5, u), rr = r * v * (1 + 0.04 * Math.cos(u * 60)); return [x + Math.cos(a) * rr, y + Math.sin(v * PI * 0.8) * r * 0.3 + (Math.round(u * 12) % 2) * r * 0.04, z - Math.sin(a) * rr + r * 0.5]; }, { out: [0, 1, 0] }));
}
export function conch(g, x, y, z, r, c = 0xd8b098, f = 'bone') {
  g.use(col(f, c), () => g.at(x, y + r * 0.6, z, { rz: 1.3, ry: g.r() * 6 }, () => g.lathe([[0, -r], [r * 0.3, -r * 0.5], [r * 0.7, r * 0.2], [r * 0.6, r * 0.5], [r * 0.35, r * 0.6], [r * 0.3, r * 0.8], [0, r * 1.2]], 0, 0, 0, { seg: 10 })));
}
// Branching coral.
export function coral(g, x, y, z, s, c, f = 'matte', depth = 3) {
  g.use(col(f, c), () => {
    const br = (p, d, l, r, n) => {
      const q = add(p, [d[0] * l, d[1] * l, d[2] * l]);
      g.tube([p, mix(p, q, 0.5), q], [r, r * 0.85, r * 0.65], { seg: 5 });
      if (n > 0) for (let i = 0; i < 2; i++) br(q, norm([d[0] + g.r.range(-0.8, 0.8), d[1] + 0.3, d[2] + g.r.range(-0.8, 0.8)]), l * 0.72, r * 0.68, n - 1);
    };
    for (let i = 0; i < 3; i++) br([x, y, z], norm([g.r.range(-0.6, 0.6), 1, g.r.range(-0.6, 0.6)]), s * 0.4, s * 0.06, g.lo ? depth - 1 : depth);
  });
}
export function wheel(g, x, y, z, r = 0.4) { // ship's wheel in XY
  g.at(x, y, z, { rx: H }, () => {
    g.use('timber#6a4428', () => { g.ring(0, 0, 0, r, r * 0.07, { seg: 28 }); g.cyl(0, -0.04, 0, r * 0.2, 0.08, { seg: 12 }); for (let i = 0; i < 8; i++) g.at(0, 0, 0, i / 8 * TAU, () => g.aim([0, 0, 0], [1, 0, 0], () => g.lathe([[r * 0.04, 0], [r * 0.06, r * 0.5], [r * 0.04, r], [r * 0.07, r * 1.2], [r * 0.04, r * 1.35], [0, r * 1.38]], 0, 0, 0, { seg: 6 }))); });
    g.use('brass', () => { g.cyl(0, -0.05, 0, r * 0.1, 0.1, { seg: 10 }); g.ring(0, -r * 0.06, 0, r, r * 0.02, { seg: 28 }); });
  });
}
export function lifebuoy(g, x, y, z, r = 0.3) {
  g.at(x, y, z, { rx: H }, () => {
    for (let i = 0; i < 8; i++) g.use(i % 2 ? 'paint#d8d0b8' : 'paint#a02a1c', () => g.ring(0, 0, 0, r, r * 0.24, { seg: 4, a0: i / 8 * TAU, a1: (i + 1) / 8 * TAU, k: 8 }));
    if (!g.min) g.use('cloth#a89870', () => g.tube(Array.from({ length: 32 }, (_, i) => { const a = i / 32 * TAU, q = r * 1.26 + 0.04 * Math.abs(Math.sin(a * 2)); return [Math.cos(a) * q, 0, Math.sin(a) * q]; }), 0.012, { closed: true, seg: 4 }));
  });
}
export function anchor(g, x, y, z, s = 1, f = 'iron') {
  g.at(x, y, z, { s }, () => g.use(f, () => {
    g.rod([0, -0.5, 0], [0, 0.5, 0], 0.035, { r2: 0.025 }); g.rod([-0.3, 0.36, 0], [0.3, 0.36, 0], 0.025);
    g.tube(arc(0, -0.15, 0.36, PI * 1.1, PI * 1.9, 10).map(([a, b]) => [a, b, 0]), 0.03, { seg: 6 });
    for (const q of [-1, 1]) g.ext([[q * 0.34, -0.28], [q * 0.44, -0.3], [q * 0.4, -0.1], [q * 0.27, -0.24]], -0.015, 0.015);
    g.at(0, 0.57, 0, { rx: H }, () => g.ring(0, 0, 0, 0.07, 0.015, { seg: 12 }));
  }));
}
// A draped fishing net between two top corners, sagging.
export function net(g, a, b, drop, o = {}) {
  if (g.min) return;
  const n = o.n || (g.hi ? 14 : 8), m = Math.round(n * 0.6), out = o.out || [0, 0, 0.1];
  const P = (u, v) => { const p = mix(a, b, u), s = Math.sin(u * PI); return [p[0] + out[0] * s * Math.sin(v * PI) + (0.5 - u) * (b[0] - a[0]) * v * 0.15, p[1] - v * drop * (0.6 + 0.4 * s) - s * drop * 0.2, p[2] + out[2] * s * Math.sin(v * PI) + (0.5 - u) * (b[2] - a[2]) * v * 0.15]; };
  g.use(o.f || 'cloth#8a7c60', () => {
    for (let i = -m; i <= n; i++) for (const d of [1, -1]) {
      const pts = []; for (let j = 0; j <= m; j++) { const u = (d > 0 ? i + j : n - i - j) / n; if (u >= 0 && u <= 1) pts.push(P(u, j / m)); }
      if (pts.length > 1) g.tube(pts, 0.005, { seg: 3 });
    }
  });
  for (let i = 1; i < 6; i++) { const p = P(i / 6, 1); g.use(i % 2 ? 'paint#a03a24' : 'paint#c8b890', () => g.ball(p[0], p[1], p[2], 0.045, { seg: 8 })); }
}
// Carved gull with spread wings, flying toward +Z.
export function gull(g, s = 1, flap = 0.2) {
  g.at(0, 0, 0, { s }, () => {
    g.use('paint#d8d4c8', () => { g.ball(0, 0, 0, 0.06, { sz: 3, seg: 8 }); g.ball(0, 0.03, 0.17, 0.04, { seg: 6 }); g.extY([[-0.02, -0.12], [0.02, -0.12], [0.07, -0.28], [-0.07, -0.28]], -0.005, 0.005); });
    g.use('paint#c89030', () => g.rod([0, 0.03, 0.2], [0, 0.02, 0.27], 0.012, { r2: 0.002, seg: 4 }));
    for (const q of [-1, 1]) {
      const W = (u, v) => [q * (0.03 + u * 0.55), Math.sin(u * PI * 0.9) * flap * 0.6 + u * flap * 0.3 - v * 0.01, 0.08 - u * 0.12 + Math.sin(u * PI) * 0.06 - v * (0.16 * (1 - u * 0.85))];
      g.use('paint#b8bcc0', () => g.surf(5, 1, (u, v) => W(u * 0.75, v), { both: true, out: [0, 1, 0] }));
      g.use('paint#202020', () => g.surf(2, 1, (u, v) => W(0.75 + u * 0.25, v), { both: true, out: [0, 1, 0] }));
    }
  });
}
export function rope(g, x, y, z, r = 0.25) { if (g.min) return; g.use('cloth#8a7858', () => { const p = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * TAU * 5; p.push([x + Math.cos(a) * r * (1 - (i % 24 > 12 ? 0.15 : 0)), y + 0.02 + t * 0.12, z + Math.sin(a) * r * (1 - (i % 24 > 12 ? 0.15 : 0))]); } g.tube(p, 0.022, { seg: 5 }); }); }
// Diving helmet.
export function helmet(g, x, y, z, yaw = 0) {
  g.at(x, y, z, yaw, () => {
    g.use('bronze#a06a40', () => { g.lathe([[0.26, 0], [0.24, 0.06], [0.15, 0.14], [0.14, 0.16]], 0, 0, 0, { seg: 16, sz: 0.85 }); g.ball(0, 0.3, 0, 0.17, { seg: 16, sy: 1.05 }); });
    for (const [a, r] of [[0, 0.08], [1.5, 0.055], [-1.5, 0.055]]) g.at(0, 0.3, 0, a, () => g.aim([0, 0, 0.15], [0, 0, 1], () => { g.use('brass', () => { g.cyl(0, 0, 0, r * 1.25, 0.04, { seg: 14 }); if (g.hi) for (const o of [-0.4, 0.4]) g.cc(o * r, 0.05, 0, 0.008, 0.008, r * 2.2, { bev: 0 }); }); g.use('window', () => g.cyl(0, 0.04, 0, r, 0.004, { seg: 14 })); }));
  });
}

// ---------------------------------------------------------------- living water
const CAUST = `
float caust(vec2 p, float t){
  vec2 i = p; float c = 0.0;
  for (int n = 0; n < 3; n++) { float tt = t * (1.0 - (3.0 / float(n + 1))); i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005))); }
  c /= 3.0; c = 1.17 - pow(c, 1.4); return clamp(pow(abs(c), 8.0), 0.0, 3.0);
}`;

// Everything under water in a set shares one self-lit material.
// Tanks are registered with tank(); contents are drawn with g.aux = [sway, heightInTank 0..1, tankIndex, kind].
export class Water {
  constructor(D, max = 16) {
    this.D = D; this.max = max; this.tanks = []; this.fish = []; this.bubbles = [];
    this.U = { uClock: { value: 0 }, uGain: { value: 1 }, uTint: { value: Array.from({ length: max }, () => new THREE.Vector4(0.2, 0.6, 0.6, 1)) }, uBox: { value: Array.from({ length: max }, () => new THREE.Vector4(0, 0, 1, 1)) }, uRot: { value: Array.from({ length: max }, () => new THREE.Vector4(1, 0, 1, 1)) } };
    const common = `uniform float uClock; uniform float uGain; uniform vec4 uTint[${max}]; uniform vec4 uBox[${max}]; uniform vec4 uRot[${max}];`;
    // uBox: centre x, floor y, centre z, height.  uRot: cos, sin of yaw, half width, depth
    const local = `vec3 tq(vec3 w, int i){ vec3 d = w - uBox[i].xyz; vec4 r = uRot[i]; return vec3((d.x * r.x - d.z * r.y) / r.z, d.y / uBox[i].w, (d.x * r.y + d.z * r.x) / r.w); }`;
    this.mat = D.custom('sea', {
      side: THREE.DoubleSide, uniforms: this.U,
      vertexShader: `${common} attribute vec4 aux; varying vec3 vC; varying vec3 vW; varying vec3 vN; varying vec3 vQ; varying vec4 vT; varying float vK; ${local}
        void main(){ int i = int(aux.z + 0.5); vec3 p = position; float s = aux.x;
          p.x += sin(uClock * ${(T.weedSwayHz * 6.283).toFixed(2)} + p.x * 2.0 + p.y * 3.0 + aux.y * 6.0) * s * ${T.weedSwayM.toFixed(3)};
          p.z += cos(uClock * ${(T.weedSwayHz * 5).toFixed(2)} + p.z * 3.0 + aux.y * 4.0) * s * ${(T.weedSwayM * 0.6).toFixed(3)};
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color; vQ = tq(w.xyz, i); vT = uTint[i]; vK = aux.w;
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uClock; uniform float uGain; varying vec3 vC; varying vec3 vW; varying vec3 vN; varying vec3 vQ; varying vec4 vT; varying float vK; ${D.lo ? 'float caust(vec2 p, float t){ return 0.5 + 0.5 * sin(p.x * 3.0 + t) * sin(p.y * 3.0 - t); }' : CAUST}
        void main(){ vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
          float h = clamp(vQ.y, 0.0, 1.0), deep = clamp(-vQ.z, 0.0, 1.0);
          float c = caust(mod(vW.xz * 5.0 + vW.y * 1.5, 6.2831) - 250.0, uClock * ${T.causticHz.toFixed(2)});
          float top = 0.3 + 0.7 * max(n.y, 0.0) + 0.3 * max(dot(n, normalize(cameraPosition - vW)), 0.0);
          float grain = 0.85 + 0.15 * sin(vW.x * 61.0 + sin(vW.z * 47.0) * 2.0) * sin(vW.y * 53.0 + vW.z * 31.0);
          vec3 L = vT.rgb * vT.a;
          vec3 col;
          if (vK > 0.5) { // the painted deep behind
            float rays = 0.75 + 0.25 * sin(vQ.x * 7.0 + vQ.y * 2.0 + uClock * 0.4) * sin(vQ.x * 3.1 - uClock * 0.3);
            col = L * vC * (0.03 + 0.5 * h * h * h + 0.08 * h) * rays + L * c * 0.05;
          } else {
            vec3 key = mix(L, vec3(dot(L, vec3(0.33))), 0.45);
            col = vC * grain * key * (top * top * (0.5 + 1.3 * h) + c * max(n.y, 0.1) * 0.8);
            col = mix(col, L * (0.04 + 0.3 * h * h), deep * 0.5);
          }
          col *= uGain; gl_FragColor = vec4(mix(col, uFogCol, fogK(vW)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    // the body of water seen through the glass
    this.veil = D.custom('veil', {
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.U, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `${common} attribute vec4 aux; varying vec3 vW; varying vec3 vN; varying vec3 vQ; varying vec4 vT; varying float vA; ${local}
        void main(){ int i = int(aux.z + 0.5); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vQ = tq(w.xyz, i); vT = uTint[i]; vA = aux.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uClock; uniform float uGain; varying vec3 vW; varying vec3 vN; varying vec3 vQ; varying vec4 vT; varying float vA;
        void main(){ vec3 V = normalize(cameraPosition - vW); float f = pow(1.0 - abs(dot(normalize(vN), V)), 4.0);
          float h = clamp(vQ.y, 0.0, 1.0); float x = vQ.x + vQ.z;
          float rays = pow(0.5 + 0.5 * sin(x * 9.0 + h * 3.0 + uClock * 0.5) * sin(x * 4.3 - h + uClock * 0.31), 3.0) * h;
          float edge = smoothstep(0.75, 1.0, abs(vQ.x)) + smoothstep(0.12, 0.0, h);
          vec3 L = vT.rgb * vT.a * uGain;
          vec3 c = L * (0.01 + 0.05 * h * h + rays * 0.22) + vec3(0.5, 0.6, 0.6) * f * 0.08 * uGain;
          float a = clamp(vA * (0.1 + 0.15 * (1.0 - h)) + f * 0.4 + edge * 0.3, 0.0, 0.9);
          gl_FragColor = vec4(c * (1.0 - fogK(vW)), a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }, { order: 2 });
    D.tick(dt => { this.U.uClock.value += dt * (D.game.frozen && this.still ? 0 : 1); });
  }
  // A tank whose glass is centred on (x, z) at floor height y, facing yaw, w wide, h high, d deep.
  tank(x, y, z, yaw, w, h, d, tint, k = 1) {
    const i = this.tanks.length; if (i >= this.max) throw new Error('too many tanks');
    const c = lin(tint); this.U.uTint.value[i].set(c[0], c[1], c[2], k); this.U.uBox.value[i].set(x, y, z, h); this.U.uRot.value[i].set(Math.cos(yaw), Math.sin(yaw), w / 2, d);
    const t = { i, x, y, z, yaw, w, h, d, tint, k }; this.tanks.push(t); return t;
  }
  gain(t, k) { this.U.uTint.value[t.i].w = t.k * k; }
  // Draws inside a tank. In fn the glass is at z = 0 and the back at z = -d.
  inside(g, t, fn, o = {}) {
    g.at(t.x, t.y, t.z, t.yaw, () => {
      const w = t.w / 2, h = t.h, d = t.d;
      g.aux = [0, 0, t.i, 1];
      if (!o.open) g.use('sea', () => { g.wall(-w, 0, w, h, -d); g.quad([-w, 0, 0], [-w, 0, -d], [-w, h, -d], [-w, h, 0]); g.quad([w, 0, -d], [w, 0, 0], [w, h, 0], [w, h, -d]); g.ceil(-w, -d, w, 0, h); });
      g.aux = [0, 0, t.i, 0];
      fn(g, t);
      g.aux = [o.murk ?? 0.6, 0, t.i, 0];
      g.use('veil', () => { g.wall(-w, 0, w, h, -0.01); if (o.open) { g.wall(-w, 0, w, h, -d); g.quad([-w, 0, 0], [-w, 0, -d], [-w, h, -d], [-w, h, 0]); g.quad([w, 0, -d], [w, 0, 0], [w, h, 0], [w, h, -d]); } });
      g.aux = null;
    });
  }
  // Stock furnishing: sand, rock, weed, coral.
  furnish(g, t, kind = 'reef') {
    const r = g.r, w = t.w / 2, d = t.d, h = t.h, s = Math.min(1.4, h / 1.2);
    const bed = (x, z) => 0.05 * s + 0.12 * s * (-z / d) + 0.03 * noise(x * 3, z * 3, t.i);
    g.use(col('sea', kind === 'deep' ? 0x6a6458 : 0xc8b890), () => g.surf(g.n(10, 4), g.n(5, 2), (u, v) => { const x = lerp(-w, w, u), z = -v * d; return [x, bed(x, z), z]; }, { out: [0, 1, 0] }));
    g.use(col('sea', 0x8a7a60), () => g.wall(-w, 0, w, 0.06 * s, -0.015));
    const rocks = kind === 'kelp' ? 3 : 5;
    for (let i = 0; i < rocks; i++) {
      const x = r.range(-w * 0.8, w * 0.8), z = -r.range(0.45, 0.85) * d, q = r.range(0.2, 0.45) * s * (kind === 'deep' ? 1.1 : 1);
      g.use(col('sea', r.pick([0x6a5a50, 0x5a5048, 0x7a6a58, 0x4a4a44])), () => g.blob(x, bed(x, z) + q * 0.3, z, q * 1.3, q * (kind === 'deep' ? 1.5 : 1), q, { seg: 14, wob: 0.35, sq: 0.7 }));
    }
    if (kind === 'reef' || kind === 'wreck') for (let i = 0; i < (g.lo ? 3 : 6); i++) { const x = r.range(-w * 0.85, w * 0.85), z = -r.range(0.2, 0.7) * d; coral(g, x, bed(x, z), z, r.range(0.25, 0.45) * s, r.pick([0xe06a40, 0xd8a040, 0xc04a70, 0xe8d0b0, 0x9060c0]), 'sea', 2); }
    if (kind === 'reef') for (let i = 0; i < 3; i++) { const x = r.range(-w * 0.8, w * 0.8), z = -r.range(0.15, 0.5) * d; g.use(col('sea', r.pick([0xa0a050, 0xc07050, 0x70a080])), () => g.blob(x, bed(x, z), z, 0.22 * s, 0.16 * s, 0.2 * s, { seg: 8, wob: 0.15 })); }
    if (kind === 'wreck') { // a sunken hull
      g.at(w * 0.2, 0.15 * s, -d * 0.6, { rz: 0.25, rx: 0.3, ry: 0.3 }, () => g.use('sea#5a4030', () => {
        g.surf(8, 4, (u, v) => { const a = lerp(-1.4, 1.4, v), q = Math.sin(u * PI) * 0.25 * s + 0.02; return [(u - 0.5) * 1.1 * s, -Math.cos(a) * q * 0.8 + 0.15 * s, Math.sin(a) * q]; }, { out: [0, -1, 0] });
        g.rod([0, 0, 0], [0.05, 0.7 * s, 0], 0.02 * s); g.rod([-0.2 * s, 0.5 * s, 0], [0.25 * s, 0.55 * s, 0], 0.012 * s);
      }));
    }
    const weeds = (kind === 'kelp' ? 22 : kind === 'deep' ? 6 : 10) * (g.lo ? 0.5 : 1);
    for (let i = 0; i < weeds; i++) {
      const x = r.range(-w * 0.9, w * 0.9), z = -r.range(0.3, 0.92) * d, y0 = bed(x, z), L = Math.min(h - y0 - 0.05, r.range(0.3, kind === 'kelp' ? 1.1 : 0.7) * h), ph = r(), a = r() * PI, bw = r.range(0.02, 0.05) * s;
      g.aux = (px, py) => [((py - y0) / L) ** 1.5 * Math.min(1.5, L * 1.5), ph, t.i, 0];
      g.use(col('sea', r.pick(kind === 'kelp' ? [0x6a7a20, 0x8a7a28, 0x4a6a20] : [0x3a8a30, 0x5aa040, 0x2a6a40, 0x8a4a30])), () => g.surf(1, g.n(7, 3), (u, v) => { const ww = bw * Math.sin(Math.min(1, v * 0.9 + 0.1) * PI) * (u - 0.5) * 2, o = Math.sin(v * 7 + ph * 9) * 0.03; return [x + Math.cos(a) * ww + o, y0 + v * L, z + Math.sin(a) * ww]; }));
      g.aux = [0, 0, t.i, 0];
    }
    if (!g.min) for (let i = 0; i < 2; i++) { const x = r.range(-w * 0.7, w * 0.7), z = -r.range(0.1, 0.3) * d; g.at(x, bed(x, z) + 0.01, z, { rx: -H }, () => starfish(g, 0, 0, 0, 0.07 * s, 0xd06030, 'sea')); }
  }
  // Adds swimmers. o: kind, n, size, colors, school
  stock(t, o = {}) {
    const r = this.D.r, n = Math.max(1, Math.round((o.n || 6) * (this.D.min ? 0.3 : this.D.lo ? 0.6 : 1)));
    const lead = { ph: r() * 10, sp: r.range(0.7, 1.2) };
    for (let i = 0; i < n; i++) this.fish.push({ t, kind: o.kind || 'perch', size: (o.size || 0.16) * r.range(0.8, 1.2), c: lin(r.pick(o.colors || [0xe8a030, 0xe86a20, 0xd8d0b0])), stripe: o.stripe || 0,
      ph: o.school ? lead.ph + r.range(-0.5, 0.5) : r() * 20, sp: (o.school ? lead.sp : r.range(0.6, 1.3)) * (o.speed || 1) * (o.school || r() < 0.5 ? 1 : -1),
      y: o.school ? 0.55 + r.range(-0.12, 0.12) : r.range(0.3, 0.8), rx: r.range(0.55, 0.85), rz: r.range(0.4, 0.7), off: r() * 6 });
  }
  air(t, x, z, n = 14) { if (this.D.min) return; for (let i = 0; i < n; i++) this.bubbles.push({ t, x, z, ph: i / n, s: this.D.r.range(0.006, 0.016) }); }

  // Builds the swimmers. Call once everything is stocked.
  build(parent = this.D.root) {
    const D = this.D;
    const kinds = [...new Set(this.fish.map(f => f.kind))];
    const mat = D.shader({
      side: THREE.DoubleSide, uniforms: { uClock: this.U.uClock, uGain: this.U.uGain },
      vertexShader: `uniform float uClock; attribute vec4 swim; attribute vec4 tintI; varying vec3 vC; varying vec3 vW; varying float vS;
        void main(){ vec3 p = position; float tail = clamp(0.5 - p.z, 0.0, 1.2);
          p.x += sin(uClock * ${(T.fishWagHz * 6.283).toFixed(1)} * (0.7 + swim.w * 0.5) + swim.w * 40.0 - p.z * 5.0) * 0.09 * tail * tail * 1.6;
          vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = w.xyz;
          vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          float band = tintI.a > 0.0 ? step(0.5, fract(position.z * tintI.a)) : 1.0;
          vec3 body = mix(swim.rgb * 0.15 + 0.02, swim.rgb, band) * mix(1.25, 0.6, smoothstep(-0.1, 0.15, position.y));
          vC = body * tintI.rgb * (0.3 + 0.8 * max(n.y, 0.0) + 0.45 * abs(dot(n, normalize(cameraPosition - w.xyz))));
          vS = 0.0; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uGain; varying vec3 vC; varying vec3 vW; void main(){ gl_FragColor = vec4(mix(vC * uGain, uFogCol, fogK(vW)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
    for (const kind of kinds) {
      const list = this.fish.filter(f => f.kind === kind), g = D.geo();
      g.m('sea'); g.aux = [0, 0, 0, 0]; fish(g, 1, kind, { n: D.hi ? 8 : 5, m: D.hi ? 8 : 6 });
      const geo = g.geometry(g.b); geo.deleteAttribute('color'); geo.deleteAttribute('uv'); geo.deleteAttribute('aux');
      const sw = new Float32Array(list.length * 4), ti = new Float32Array(list.length * 4);
      list.forEach((f, i) => { sw.set([...f.c, (i * 0.618) % 1], i * 4); const c = lin(f.t.tint); ti.set([0.55 + c[0] * f.t.k * 0.6, 0.55 + c[1] * f.t.k * 0.6, 0.55 + c[2] * f.t.k * 0.6, f.stripe], i * 4); });
      geo.setAttribute('swim', new THREE.InstancedBufferAttribute(sw, 4)); geo.setAttribute('tintI', new THREE.InstancedBufferAttribute(ti, 4));
      const im = new THREE.InstancedMesh(geo, mat, list.length); im.frustumCulled = false; im.userData.own = true; im.userData.noBake = true; parent.add(im); D.end(() => im.dispose());
      const at = (f, a, out) => { const t = f.t, lx = Math.cos(a) * t.w / 2 * f.rx * 0.9, lz = -t.d / 2 + Math.sin(a) * t.d / 2 * f.rz, c = Math.cos(t.yaw), s = Math.sin(t.yaw); return out.set(t.x + lx * c + lz * s, t.y + t.h * f.y + Math.sin(a * 2.3 + f.off) * t.h * 0.08, t.z - lx * s + lz * c); };
      const P2 = new THREE.Vector3();
      D.tick(() => {
        if (!parent.visible) return;
        const time = this.U.uClock.value;
        list.forEach((f, i) => {
          const per = (f.t.w + f.t.d) * 0.5, a = f.ph + time * f.sp * T.fishMps / per * 1.5;
          at(f, a, P); at(f, a + 0.05 * Math.sign(f.sp), P2); P2.sub(P);
          E.set(-Math.atan2(P2.y, Math.hypot(P2.x, P2.z)), Math.atan2(P2.x, P2.z), 0, 'YXZ');
          im.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S.setScalar(f.hide ? 0.0001 : f.size)));
        });
        im.instanceMatrix.needsUpdate = true;
      });
    }
    if (this.bubbles.length) {
      const n = this.bubbles.length, pos = new Float32Array(n * 3), dat = new Float32Array(n * 4);
      this.bubbles.forEach((b, i) => { const t = b.t, c = Math.cos(t.yaw), s = Math.sin(t.yaw); pos.set([t.x + b.x * c + b.z * s, t.y + 0.1, t.z - b.x * s + b.z * c], i * 3); dat.set([b.ph, t.h - 0.15, b.s, i * 1.7], i * 4); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('dat', new THREE.BufferAttribute(dat, 4));
      const bm = D.shader({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uClock: this.U.uClock, uGain: this.U.uGain, uPx: { value: 600 } },
        vertexShader: `uniform float uClock; uniform float uPx; attribute vec4 dat; varying float vA; void main(){ float u = fract(dat.x + uClock * ${T.bubbleMps.toFixed(2)} / dat.y); vec3 p = position + vec3(sin(u * 20.0 + dat.w) * 0.02, u * dat.y, cos(u * 17.0 + dat.w) * 0.02);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(dat.z * (1.0 + u) * uPx / -mv.z, 1.0, 24.0); vA = smoothstep(0.0, 0.1, u) * smoothstep(1.0, 0.9, u); }`,
        fragmentShader: 'uniform float uGain; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.7, r) * (0.25 + 0.75 * smoothstep(0.4, 0.9, r)); gl_FragColor = vec4(vec3(0.7, 0.9, 0.9) * a * vA * 0.8 * uGain, 1.0); }' });
      const pts = new THREE.Points(geo, bm); pts.frustumCulled = false; pts.userData.own = true; pts.renderOrder = 3; parent.add(pts);
    }
  }
}

