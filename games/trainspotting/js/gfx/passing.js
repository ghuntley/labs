// Scenery streaming past the windows of a vehicle that travels toward -Z: a street, a motorway, or country seen from a train.
// Everything is one mesh; each piece slides along and wraps round in the vertex shader.
import * as THREE from './three.js';
import { G } from './materials.js';
import { META } from './meta.js';
import { rng } from './flora.js';

const LEN = 240;
// kinds understood by the shader
const PLAIN = 0, WALL = 1, SHOP = 2, GLOW = 3, ROAD = 4, LEAF = 5, FIELD = 6, ROOF = 7, HALO = 8;

const VERT = `attribute vec3 aC; attribute vec4 aU; attribute vec2 aM; uniform float uZ; varying vec3 vW; varying vec3 vC; varying vec3 vN; varying vec4 vU; varying vec3 vL;
void main(){
  vec3 p = position; vL = position; vC = aC; vN = normal; vU = aU;
  float z = mod(aM.x + uZ * aM.y + ${(LEN / 2).toFixed(1)}, ${LEN.toFixed(1)}) - ${(LEN / 2).toFixed(1)};
  p.z += z - aM.x;
  if (aU.z > 7.5) { // a halo always faces the eye
    vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0); mv.xy += aU.xy * aU.w; vW = p; gl_Position = projectionMatrix * mv; return; }
  vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `uniform sampler2D uNoise; uniform vec3 uHaze, uSun, uSunC, uAmbC; uniform float uNight, uFogK, uBlur, uDir; uniform vec3 uHead;
varying vec3 vW; varying vec3 vC; varying vec3 vN; varying vec4 vU; varying vec3 vL;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float box(vec2 f, vec2 a, vec2 b, float e){ vec2 s = smoothstep(a - e, a + e, f) * (1.0 - smoothstep(b - e, b + e, f)); return s.x * s.y; }
void main(){
  float kind = floor(vU.z + 0.5), seed = floor(vU.w + 0.5) / 97.0; vec2 uv = vU.xy; vec3 c = vC, glow = vec3(0.0);
  float dist = length(vW - cameraPosition);
  if (kind == 8.0) { float r = max(0.0, 1.0 - length(vU.xy)); gl_FragColor = vec4(c * r * r * r * exp(-dist * uFogK * 0.5), 0.0); return; }
  vec3 N = normalize(vN); float e = 0.02 + uBlur * 0.02;
  float n = texture2D(uNoise, uv * 0.13 + seed).r, n2 = texture2D(uNoise, uv * 0.9 + seed).g;
  if (kind == 1.0 || kind == 2.0) {
    c *= 0.8 + 0.3 * n + 0.1 * n2; c *= 0.75 + 0.25 * smoothstep(0.0, 3.0, uv.y);
    vec2 cell = vec2(2.8, 3.3), id = floor(uv / cell), f = fract(uv / cell); float r = h21(id + seed * 31.0);
    if (kind == 2.0 && uv.y < 3.6) { // shopfronts
      float bay = floor(uv.x / 7.0); vec2 s = vec2(fract(uv.x / 7.0), uv.y / 3.6); float q = h21(vec2(bay, seed * 17.0));
      vec3 paint = 0.5 + 0.5 * cos(6.283 * (q + vec3(0.0, 0.33, 0.67))); paint = mix(vec3(0.2), paint, 0.6) * 0.5;
      float win = box(s, vec2(0.08, 0.12), vec2(0.92, 0.7), e), sign_ = box(s, vec2(0.05, 0.76), vec2(0.95, 0.94), e);
      // shelves of goods behind mullions, lit from above
      vec2 sh = vec2(uv.x / 0.6, uv.y / 0.5), si = floor(sh), sf = fract(sh); float sr = h21(si + q * 9.0);
      vec3 stock = mix(vec3(0.55), 0.5 + 0.5 * cos(6.283 * (sr + vec3(0.0, 0.33, 0.67))), 0.25) * (0.55 + 0.45 * box(sf, vec2(0.15, 0.1), vec2(0.85, 0.3 + 0.5 * fract(sr * 7.0)), 0.15));
      float mull = smoothstep(0.02, 0.05, abs(fract(s.x * 4.0 + 0.5) - 0.5));
      vec3 goods = mix(vec3(1.0, 0.72, 0.42), vec3(0.7, 0.85, 1.0), step(0.75, q)) * mix(stock * 1.3, vec3(1.0), smoothstep(0.45, 0.7, s.y)) * (0.5 + 0.8 * s.y) * mull;
      c = mix(c * 0.6, paint, sign_); c = mix(c, goods * 0.3, win);
      float on = step(0.3, fract(q * 7.0));
      float word = box(s, vec2(0.25, 0.82), vec2(0.75, 0.88), e) * (0.4 + 0.6 * smoothstep(0.2, 0.6, fract(s.x * 30.0 + q)));
      c = mix(c, vec3(0.6, 0.55, 0.45), word * 0.7);
      glow += goods * win * mix(0.12, 0.9 * on, uNight) + (paint * 1.2 + 0.05) * sign_ * uNight * on * 0.5 + vec3(1.0, 0.9, 0.7) * word * uNight * on * 0.6;
    } else {
      float win = box(f, vec2(0.3, 0.25), vec2(0.7, 0.8), e), frame = box(f, vec2(0.26, 0.21), vec2(0.74, 0.84), e);
      float bar = max(1.0 - smoothstep(0.01, 0.01 + e, abs(f.x - 0.5)), 1.0 - smoothstep(0.01, 0.01 + e, abs(f.y - 0.53)));
      c = mix(c, vec3(0.6, 0.58, 0.54), frame * 0.8); c = mix(c, mix(vec3(0.04, 0.05, 0.06), uHaze * 0.35, f.y * r), win * (1.0 - bar));
      c *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.06, f.y));
      vec3 lamp = mix(vec3(1.0, 0.6, 0.28), vec3(0.6, 0.75, 1.0), step(0.93, r));
      glow += lamp * win * (1.0 - bar) * step(0.62, r) * uNight * (0.5 + 0.8 * fract(r * 13.0)) * (0.6 + 0.4 * smoothstep(0.3, 0.45, abs(f.x - 0.5) * 2.0 + 0.2));
    }
  } else if (kind == 3.0) { glow = c; c = vec3(0.0); }
  else if (kind == 4.0) { // tarmac with lane markings
    c *= 0.7 + 0.5 * n2 + 0.2 * n;
    float lane = abs(fract(uv.x / 3.6 + 0.5) - 0.5) * 3.6; float dash = step(fract(uv.y / 10.0), 0.3);
    float mark = (1.0 - smoothstep(0.06, 0.1, lane)) * dash * step(abs(uv.x), vU.w);
    c = mix(c, vec3(0.6), mark * 0.8);
    if (uNight > 0.5) { float pool = 0.5 + 0.5 * cos(uv.y / 30.0 * 6.283); glow += c * vec3(1.0, 0.55, 0.2) * (0.3 + pool * 1.2) * 1.5;
      glow += vec3(1.5, 1.2, 0.8) * (1.0 - smoothstep(0.05, 0.15, length(vec2(lane, (fract(uv.y / 10.0) - 0.66) * 10.0)))) * step(abs(uv.x), vU.w); }
  } else if (kind == 5.0) { c *= 0.65 + 0.7 * texture2D(uNoise, vL.zy * 0.2 + vL.x * 0.13).g; }
  else if (kind == 6.0) { // a patchwork of fields
    vec2 g = mat2(0.94, 0.34, -0.34, 0.94) * uv / vec2(40.0, 60.0); vec2 id = floor(g), f = fract(g); float r = h21(id);
    c = mix(c, c * vec3(1.5, 1.2, 0.6), step(0.65, r)) * (0.75 + 0.5 * r) * (0.8 + 0.4 * n);
    c *= 0.9 + 0.1 * sin((r > 0.5 ? g.x : g.y) * 120.0);
    float hedge = 1.0 - smoothstep(0.0, 0.03, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))); c *= 1.0 - 0.6 * hedge;
  } else if (kind == 7.0) c *= 0.75 + 0.4 * n + 0.1 * step(0.5, fract(uv.y * 3.0));
  float lit = max(dot(N, uSun), 0.0);
  vec3 o = c * (uAmbC * (0.7 + 0.3 * N.y) + uSunC * lit);
  if (uNight > 0.5 && kind != 4.0) { // sodium light washing up the fronts
    float pool = 0.55 + 0.45 * cos(vL.z / 30.0 * 6.283); o += c * vec3(1.0, 0.55, 0.22) * pool * exp(-max(uv.y, 0.0) * 0.18) * 0.9 * step(kind, 2.5); }
  // headlamps on whatever lies ahead
  vec3 hd = vL - uHead; hd.z = vW.z * uDir - uHead.z; float ahead = max(-hd.z, 0.0);
  o += c * vec3(1.0, 0.9, 0.75) * uNight * 2.5 * exp(-ahead * 0.05) * smoothstep(0.0, 4.0, ahead) * (1.0 - smoothstep(1.5, 5.0 + ahead * 0.2, abs(hd.x)));
  o += glow;
  o = mix(o, uHaze, 1.0 - exp(-dist * uFogK));
  gl_FragColor = vec4(o, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.m = []; this.at = 0; this.rate = 1; this.seed = 0; this.C = new THREE.Color(); }
  piece(z, rate = 1) { this.at = z; this.rate = rate; this.seed = Math.floor(Math.abs(z * 13.7) % 97); }
  col(c, k = 1) { if (Array.isArray(c)) return c.map(x => x * k); this.C.set(c); return [this.C.r * k, this.C.g * k, this.C.b * k]; }
  quad(a, b, c, d, col, kind = PLAIN, w = 1, h = 1, u0 = 0, v0 = 0, s = this.seed) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const P = [a, b, c, d], T = [[u0, v0], [u0 + w, v0], [u0 + w, v0 + h], [u0, v0 + h]], C = this.col(col);
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...P[i]); this.n.push(nx, ny, nz); this.c.push(...C); this.u.push(T[i][0], T[i][1], kind, s); this.m.push(this.at, this.rate); }
  }
  box(x, y, z, w, h, d, col, kind = PLAIN, top = col) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    const W = kind === WALL || kind === SHOP ? Math.max(1, Math.round(w / 2.8)) * 2.8 : w, D = kind === WALL || kind === SHOP ? Math.max(1, Math.round(d / 2.8)) * 2.8 : d;
    this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], col, kind, W, h); this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], col, kind, W, h, 5.6);
    this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], col, kind, D, h); this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], col, kind, D, h, 2.8);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top, PLAIN, w, d);
  }
  roof(x, y, z, w, h, d, col, wall) { // ridge along z
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    this.quad([x1, y, z1], [x1, y, z0], [x, y + h, z0], [x, y + h, z1], col, ROOF, d, w / 2); this.quad([x0, y, z0], [x0, y, z1], [x, y + h, z1], [x, y + h, z0], col, ROOF, d, w / 2);
    this.quad([x0, y, z1], [x1, y, z1], [x, y + h, z1], [x, y + h, z1], wall); this.quad([x1, y, z0], [x0, y, z0], [x, y + h, z0], [x, y + h, z0], wall);
  }
  blob(x, y, z, rx, ry, rz, col, R) {
    const S = 8, T = 5, P = [], from = this.p.length;
    for (let j = 0; j <= T; j++) for (let i = 0; i < S; i++) { const a = i / S * 6.283, e = (j / T - 0.5) * 3.14, k = j % T ? 0.85 + R() * 0.3 : 1; P.push([x + Math.cos(a) * Math.cos(e) * rx * k, y + Math.sin(e) * ry, z + Math.sin(a) * Math.cos(e) * rz * k]); }
    for (let j = 0; j < T; j++) for (let i = 0; i < S; i++) { const q = (a, b) => P[b * S + a % S]; this.quad(q(i, j), q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), col, LEAF); }
    for (let i = from; i < this.p.length; i += 3) { // shaded round, and darker underneath
      const nx = (this.p[i] - x) / rx, ny = (this.p[i + 1] - y) / ry, nz = (this.p[i + 2] - z) / rz, l = Math.hypot(nx, ny, nz) || 1, k = 0.75 + 0.35 * ny / l;
      this.n[i] = nx / l; this.n[i + 1] = ny / l; this.n[i + 2] = nz / l; this.c[i] *= k; this.c[i + 1] *= k; this.c[i + 2] *= k; }
  }
  tree(x, y, z, s, R) {
    this.box(x, y, z, 0.35 * s, 3 * s, 0.35 * s, '#3a2e24');
    const g = ['#3c5226', '#4a5e2c', '#33482a', '#56622e'][(R() * 4) | 0];
    this.blob(x, y + 4.6 * s, z, 2.6 * s, 2.6 * s, 2.6 * s, g, R); this.blob(x + s, y + 3.8 * s, z + s * 0.8, 1.8 * s, 1.6 * s, 1.8 * s, g, R);
  }
  halo(x, y, z, r, col) {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { this.p.push(x, y, z); this.n.push(0, 1, 0); this.c.push(...col); this.u.push(a, b, HALO, r); this.m.push(this.at, this.rate); }
  }
  car(x, y, z, col, dir, night, R) {
    const van = R() < 0.2;
    this.box(x, y + 0.25, z, 1.75, 0.7, 4.1, col); this.box(x, y + 0.95, z + (van ? 0.3 : 0.2) * dir, 1.5, van ? 1.0 : 0.55, van ? 3.2 : 2.1, van ? col : '#20262c', PLAIN, col);
    this.box(x, y, z + 1.3, 1.8, 0.5, 0.6, '#111111'); this.box(x, y, z - 1.3, 1.8, 0.5, 0.6, '#111111');
    if (night) for (const s of [-0.6, 0.6]) {
      // dir 1 travels with us (-Z), so we see its tail
      const back = z + 2.07 * dir, front = z - 2.07 * dir;
      this.box(x + s, y + 0.65, back, 0.35, 0.14, 0.05, [3, 0.15, 0.08], GLOW); this.box(x + s, y + 0.6, front, 0.35, 0.16, 0.05, [6, 5.5, 4.5], GLOW);
      this.halo(x + s, y + 0.7, front - 0.2 * dir, 1.6, [1.2, 1.1, 0.9]); this.halo(x + s, y + 0.72, back + 0.2 * dir, 0.8, [0.8, 0.05, 0.03]);
    }
  }
  lamp(x, y, z, h, side, night) {
    this.box(x, y, z, 0.16, h, 0.16, '#2a2c2e'); this.box(x + side * 0.7, y + h, z, 1.5, 0.1, 0.12, '#2a2c2e');
    this.box(x + side * 1.4, y + h - 0.12, z, 0.6, 0.12, 0.3, night ? [8, 4, 1.2] : '#888888', night ? GLOW : PLAIN);
    if (night) this.halo(x + side * 1.4, y + h - 0.2, z, 4, [0.9, 0.42, 0.12]);
  }
  geo(filter) {
    const g = new THREE.BufferGeometry(), pick = (a, n) => { const o = []; for (let i = 0; i < this.u.length / 4; i++) if (filter(this.u[i * 4 + 2])) for (let k = 0; k < n; k++) o.push(a[i * n + k]); return new THREE.Float32BufferAttribute(o, n); };
    g.setAttribute('position', pick(this.p, 3)); g.setAttribute('normal', pick(this.n, 3)); g.setAttribute('aC', pick(this.c, 3)); g.setAttribute('aU', pick(this.u, 4)); g.setAttribute('aM', pick(this.m, 2));
    return g;
  }
}

const CARS = ['#7a1e1a', '#1e3050', '#8a8c90', '#c8c8c0', '#2a4a34', '#1a1a1c', '#a08a50'];

export class Passing {
  // kind: 'street' | 'motorway' | 'country'. ground: height of the road. left, right: distance to the kerb or verge.
  constructor(view, parent, { kind = 'street', speed = 11, night = false, ground = -0.4, left, right, seed = 7, dir = -1 } = {}) {
    this.v = view; this.speed = speed; this.z = 0;
    const R = rng(seed), pick = a => a[(R() * a.length) | 0], B = new Build(), y = ground, low = view.q.mat < 2;
    const L = left ?? (kind === 'street' ? 3.2 : kind === 'motorway' ? 4 : 3), Rt = right ?? (kind === 'street' ? 8 : kind === 'motorway' ? 16 : 4.5);
    const road = kind !== 'country';
    // the ground runs in strips, each a whole number of repeats long
    const strip = (x0, x1, yy, col, k, w = 0, u0 = x0) => { for (let z = -LEN / 2; z < LEN / 2; z += 30) { B.piece(z + 15); B.quad([x0, yy, z + 30], [x1, yy, z + 30], [x1, yy, z], [x0, yy, z], col, k, x1 - x0, 30, u0, -z - 30, w); } };
    if (road) {
      if (kind === 'motorway') strip(-L, Rt, y, '#3a3a3c', ROAD, 12, -L - 5); else strip(-L, Rt, y, '#3a3a3c', ROAD, 1, -(L + Rt) / 2);
      strip(-200, -L, y + (kind === 'street' ? 0.12 : -0.02), kind === 'street' ? '#6a6864' : '#3e4a2a', kind === 'street' ? ROOF : FIELD);
      strip(Rt, 200, y + (kind === 'street' ? 0.12 : -0.02), kind === 'street' ? '#6a6864' : '#3e4a2a', kind === 'street' ? ROOF : FIELD);
    } else {
      strip(-L, Rt, y - 0.3, '#4a4440', ROOF); strip(-300, -L, y - 0.8, '#4a5a2a', FIELD); strip(Rt, 300, y - 0.8, '#4a5a2a', FIELD);
      for (const o of [-0.72, 0.72]) strip(3.6 + o - 0.04, 3.6 + o + 0.04, y - 0.15, '#8a8a88', PLAIN); // the other track
    }

    const each = (step, fn) => { const n = Math.round(LEN / step); for (let i = 0; i < n; i++) { const z = -LEN / 2 + (i + 0.5) * LEN / n; B.piece(z); fn(z, LEN / n, i); } };
    if (kind === 'street') {
      const stone = ['#8a7c68', '#7a7064', '#9a8c74', '#6e5a4c', '#8a5a48', '#a09a90'];
      for (const [s, k] of [[-1, L], [1, Rt]]) {
        each(10, (z, w) => { const h = 9.9 + 3.3 * ((R() * 3) | 0), c = pick(stone); B.box(s * (k + 3.5 + 5), y, z, 10, h, w, c, SHOP, '#3a3a3e'); B.box(s * (k + 3.4 + 5), y + h, z, 10.4, 0.4, w, '#5a5650'); if (R() < 0.6) B.box(s * (k + 8), y + h, z + w / 2 - 1, 3, 1.8, 1, c); });
        each(30, z => B.lamp(s * (k + 0.4), y, z + (s > 0 ? 15 : 0), 7, -s, night));
        each(6, z => { if (R() < 0.55) B.car(s * (k - 1.1), y, z, pick(CARS), s < 0 ? 1 : -1, false, R); });
        each(20, z => { if (R() < 0.4) B.tree(s * (k + 1.2), y, z, 0.9, R); else if (R() < 0.5) B.box(s * (k + 0.8), y, z, 0.5, 1.2, 0.5, pick(['#a01818', '#1e3a2a', '#333333'])); });
      }
      for (let i = 0; i < (low ? 3 : 6); i++) { const z = -LEN / 2 + i * LEN / 6 + R() * 10; B.piece(z, 1.8); B.car(Math.min(Rt - 3.2, 3.4), y, z, pick(CARS), -1, night, R); }
    } else if (kind === 'motorway') {
      each(30, z => { B.lamp(8, y, z, 11, -1, night); B.lamp(8.2, y, z, 11, 1, night); });
      each(8, (z, w) => { B.box(8, y + 0.5, z, 0.1, 0.3, w, '#8a8c90'); B.box(-L - 0.5, y + 0.5, z, 0.1, 0.3, w, '#8a8c90'); B.box(-L - 0.6, y, z, 0.12, 0.8, 0.12, '#555555'); B.box(8, y, z, 0.12, 0.8, 0.12, '#555555'); });
      each(low ? 12 : 6, z => { for (const [s, k] of [[-1, L], [1, Rt]]) if (R() < 0.7) B.tree(s * (k + 8 + R() * 30), y, z, 1 + R() * 1.2, R); });
      each(120, z => { // an overbridge
        B.box(6, y + 6, z, 60, 1.4, 10, '#7a7874'); for (const x of [-L - 3, 8, Rt + 3]) B.box(x, y, z, 1.2, 6, 6, '#6a6864'); });
      each(240, z => { B.box(2, y + 6.2, z + 50, 8, 2.4, 0.3, '#1a3a8a'); B.box(2, y + 7.2, z + 50.2, 6, 0.25, 0.05, night ? [1, 1, 1] : '#dddddd', night ? GLOW : PLAIN); B.box(-L - 1, y, z + 50, 0.4, 8, 0.4, '#777777'); B.box(1, y + 7.6, z + 49.8, 12, 0.4, 0.4, '#777777'); });
      for (let i = 0; i < (low ? 4 : 8); i++) { const z = -LEN / 2 + i * 30 + R() * 12; B.piece(z, 2); B.car(10.5 + (i % 2) * 3.4, y, z, pick(CARS), -1, night, R); }
      for (let i = 0; i < 3; i++) { const z = -LEN / 2 + i * 80; B.piece(z, 0.25); B.car(3.8, y, z, pick(CARS), 1, night, R); }
    } else {
      each(40, z => { for (const s of [-1, 1]) { B.box(s * (s < 0 ? L : Rt), y - 0.5, z, 0.3, 7, 0.3, '#55585a'); B.box(s * ((s < 0 ? L : Rt) - 1.5), y + 6, z, 3.2, 0.2, 0.2, '#55585a'); } });
      each(8, (z, w) => { for (const s of [-1, 1]) { const k = s < 0 ? L : Rt; for (let i = -1; i <= 1; i++) B.blob(s * (k + 4.5), y - 0.4, z + i * w / 3, 1.1, 1.0 + R() * 0.3, w / 4, '#34482a', R); B.box(s * k, y + 5.6, z, 0.04, 0.04, w, '#222222'); B.box(s * (k + 3), y - 0.8, z, 0.1, 1.3, 0.1, '#4a3c30'); B.box(s * (k + 3), y + 0.2, z, 0.04, 0.08, w, '#4a3c30');
        if (R() < 0.5) B.blob(s * (k + 6 + R() * 3), y - 0.3, z, 2.5, 1.6, 4, '#34482a', R); } });
      each(low ? 16 : 8, z => { for (const s of [-1, 1]) if (R() < 0.6) B.tree(s * (18 + R() * 70), y - 0.8, z, 1.2 + R() * 1.3, R); });
      each(60, z => { const s = R() < 0.5 ? -1 : 1, x = s * (50 + R() * 60), c = pick(['#b8b0a0', '#8a6a58', '#9a9488']); B.box(x, y - 0.8, z, 7, 5, 10, c, WALL); B.roof(x, y + 4.2, z, 7.4, 3, 10.4, '#4a4a50', c); });
    }
    if (kind !== 'street') { // far hills and the lights of distant towns creep by
      for (const s of [-1, 1]) each(20, (z, w, i) => {
        B.piece(z, 0.15); const hh = q => 14 + 10 * Math.sin(q / LEN * 6.283 * 2 + s) + 5 * Math.sin(q / LEN * 6.283 * 5);
        const x = s * 220; B.quad([x, y - 5, z - w / 2], [x, y - 5, z + w / 2], [x, y + hh(z + w / 2), z + w / 2], [x, y + hh(z - w / 2), z - w / 2], '#4a5a48', LEAF, w, 20);
        if (night) for (let j = 0; j < 4; j++) B.halo(s * (150 + R() * 60), y + R() * 6, z + R() * w, 1.5 + R() * 2, pick([[1.5, 0.8, 0.3], [1.2, 1.1, 0.9], [1.2, 0.2, 0.1]]));
      });
    }

    const look = view.look, info = META.sky[look.sky];
    const U = { uZ: { value: 0 }, uNoise: G.uNoise, uNight: { value: night ? 1 : 0 }, uDir: { value: dir === 1 ? -1 : 1 }, uBlur: { value: 0 }, uFogK: { value: night ? 0.008 : kind === 'street' ? 0.006 : 0.004 },
      uHaze: { value: night ? new THREE.Color(0.03, 0.028, 0.035) : new THREE.Color(...info.hor.map(c => Math.min(c, 1) * look.skyI * 0.8)) },
      uSun: { value: new THREE.Vector3(view.sunDir.x, Math.max(0.4, view.sunDir.y), view.sunDir.z).normalize() },
      uSunC: { value: night ? new THREE.Color(0.01, 0.012, 0.02) : new THREE.Color(...look.sunCol).multiplyScalar(look.sunI * 0.3) },
      uAmbC: { value: night ? new THREE.Color(0.03, 0.035, 0.05) : new THREE.Color(...info.avg).multiplyScalar(look.env * 0.9) }, uHead: { value: new THREE.Vector3(0, y + 1, -3) } };
    this.U = U;
    this.root = new THREE.Group(); if (dir === 1) this.root.rotation.y = Math.PI;
    const solid = new THREE.Mesh(B.geo(k => k !== HALO), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, side: THREE.DoubleSide }));
    const glow = new THREE.Mesh(B.geo(k => k === HALO), new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
    solid.frustumCulled = glow.frustumCulled = false; glow.renderOrder = 7;
    this.root.add(solid, glow); parent.add(this.root);
    // the still ground a cabin was built over gives way
    this.hid = view.world.children.filter(o => o.visible && /^(asphalt|road|wettarmac)$/.test(o.userData.m || '') && (o.geometry.computeBoundingBox(), o.geometry.boundingBox.max.y < -0.1));
    for (const o of this.hid) o.visible = false;
  }
  update(dt) {
    // wrapped where every rate in use comes round together
    this.z = (this.z + this.speed * dt) % (LEN * 20);
    this.U.uZ.value = this.z; this.U.uBlur.value = Math.min(1, this.speed / 30);
  }
  dispose() { for (const o of this.hid) o.visible = true; this.root.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.root.removeFromParent(); }
}
