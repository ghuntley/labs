// Dressing laid over a finished set: decals, scattered clutter, soft contact shadows
// and shafts of window light. It has its own random stream and adds no collision, so
// the layout and play of every set stay as authored.
import * as THREE from './three.js';
import { Batch, LIB } from './build.js';
import { patch, imageTex, quality, track, plain, U } from './materials.js';
import { light } from './lighting.js';
import { loadImage } from './assets.js';
import { inside } from '../../core/nav.js';
import { rng, hash, clamp } from '../../core/util.js';
import { T, FEEL } from '../../core/tuning.js';
import { adopt } from './rooms/surfaces.js';
import { clutter } from './rooms/home.js';

// ---------------------------------------------------------------- decals
export const DECAL = { crack: 0, crack2: 1, grime: 2, oil: 3, leak: 4, rust: 5, tide: 6, moss: 7, peel: 8, soot: 9, scuff: 10, leaves: 11, manhole: 12, grate: 13, poster: 14, hazard: 15 };
const GLOSS = new Set([DECAL.oil, DECAL.manhole, DECAL.grate]);
const decalU = { value: null }; let decalJob, decalMat, decalKey;
export function loadDecals() { return decalJob ||= track(loadImage('decals.webp', quality().lite ? 512 : 0).then(img => { decalU.value = imageTex(img, { repeat: false }); })); }
function decalMaterial() {
  const q = quality(); if (decalMat && decalKey === q) return decalMat; decalKey = q;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return decalMat = patch(m, 'decal' + !!q.lite, sh => {
    sh.uniforms.tDecal = decalU;
    sh.vertexShader = 'attribute vec2 dinfo; varying vec2 vDUv; varying vec2 vDInfo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDUv = uv; vDInfo = dinfo;');
    sh.fragmentShader = 'uniform sampler2D tDecal; varying vec2 vDUv; varying vec2 vDInfo;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `vec4 dc = texture2D(tDecal, vDUv); diffuseColor *= vec4(dc.rgb, dc.a * vDInfo.x);
        diffuseColor.a *= 1.0 - smoothstep(30.0, 50.0, length(vViewPosition)); if (diffuseColor.a < 0.01) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.9, 0.3, vDInfo.y);')
      .replace('#include <normal_fragment_maps>', q.lite ? '' : `{ // relief read from the decal itself
        vec2 e = vec2(1.5 / 1024.0, 0.0); vec4 a = texture2D(tDecal, vDUv + e.xy), b = texture2D(tDecal, vDUv + e.yx);
        float h0 = dc.a * (0.5 + dc.g), hx = a.a * (0.5 + a.g) - h0, hy = b.a * (0.5 + b.g) - h0;
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vDUv), uy = dFdy(vDUv);
        vec3 r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1);
        vec3 tu = (r1 * ux.x + r2 * uy.x) * sign(det), tv = (r1 * ux.y + r2 * uy.y) * sign(det);
        if (dot(tu, tu) > 0.0 && dot(tv, tv) > 0.0) normal = normalize(normal - (normalize(tu) * hx + normalize(tv) * hy) * 1.5); }`);
    light(sh, { lean: !!q.lite });
  });
}

class Decals {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.d = []; this.i = []; }
  get count() { return this.p.length / 12; }
  // centre c, half axes u (right) and v (up), normal n
  add(kind, c, u, v, n, { a = 1, tint = [1, 1, 1], seg = 1, height = null } = {}) {
    const k = typeof kind === 'string' ? DECAL[kind] : kind, o = this.p.length / 3, cx = (k % 4) / 4, cy = (k >> 2) / 4, g = GLOSS.has(k) ? 1 : 0;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const s = i / seg, t = j / seg, x = c[0] + u[0] * (s * 2 - 1) + v[0] * (t * 2 - 1), z = c[2] + u[2] * (s * 2 - 1) + v[2] * (t * 2 - 1);
      const y = height ? height(x, z) + 0.03 : c[1] + u[1] * (s * 2 - 1) + v[1] * (t * 2 - 1);
      this.p.push(x, y, z); this.n.push(...n); this.uv.push(cx + 0.002 + s * 0.246, cy + 0.002 + (1 - t) * 0.246); this.c.push(...tint); this.d.push(a, g);
      if (i < seg && j < seg) { const q = o + j * (seg + 1) + i; this.i.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); }
    }
  }
  floor(kind, x, y, z, size, rot, o = {}) { const c = Math.cos(rot) * size / 2, s = Math.sin(rot) * size / 2; this.add(kind, [x, y + 0.006, z], [c, 0, s], [s, 0, -c], [0, 1, 0], o); }
  wall(kind, x, y, z, nx, nz, w, h, o = {}) { this.add(kind, [x + nx * 0.008, y, z + nz * 0.008], [nz * w / 2, 0, -nx * w / 2], [0, h / 2, 0], [nx, 0, nz], o); }
  build() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.uv, 2); A('color', this.c, 3); A('dinfo', this.d, 2); g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, decalMaterial()); m.receiveShadow = true; m.renderOrder = 2; m.name = 'decals'; return m;
  }
}

// ---------------------------------------------------------------- contact shadows
// Soft darkening where things meet the ground. Works on every tier.
let blobMat;
function contactMaterial() {
  return blobMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uK: { value: 1 } },
    vertexShader: 'attribute vec4 blob; varying vec4 vB; varying vec2 vP; void main(){ vB = blob; vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec4 vB; varying vec2 vP; void main(){ vec2 q = max(abs(vP) - vB.xy, 0.0); float d = length(q) / vB.z; float a = (1.0 - smoothstep(0.0, 1.0, d)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * vB.w * uK); }' });
}
class Blobs {
  constructor() { this.p = []; this.uv = []; this.b = []; this.i = []; }
  add(x, y, z, hw, hd, ry, soft, k, height = null) {
    const o = this.p.length / 3, c = Math.cos(ry), s = Math.sin(ry), n = height ? 3 : 1;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const lx = (i / n * 2 - 1) * (hw + soft), lz = (j / n * 2 - 1) * (hd + soft), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      this.p.push(wx, (height ? height(wx, wz) : y) + 0.015, wz); this.uv.push(lx, lz); this.b.push(hw, hd, soft, k);
      if (i < n && j < n) { const q = o + j * (n + 1) + i; this.i.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
    }
  }
  build() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('blob', new THREE.Float32BufferAttribute(this.b, 4));
    g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, contactMaterial()); m.renderOrder = 3; m.name = 'contact'; return m;
  }
}
// A pool of round contact shadows that follow people and vehicles.
export class Contacts {
  constructor(max = 48) {
    this.max = max; const g = this.g = new THREE.BufferGeometry();
    this.p = new Float32Array(max * 12); this.uv = new Float32Array(max * 8); this.b = new Float32Array(max * 16);
    const idx = []; for (let i = 0; i < max; i++) { const o = i * 4; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    for (const [k, a, n] of [['position', this.p, 3], ['uv', this.uv, 2], ['blob', this.b, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx); this.mesh = new THREE.Mesh(g, contactMaterial()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.n = 0;
  }
  begin() { this.n = 0; }
  add(x, y, z, hw, hd, ry, soft, k, height) {
    if (this.n >= this.max) return; const o = this.n++, c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < 4; i++) {
      const lx = (i & 1 ? 1 : -1) * (hw + soft), lz = (i & 2 ? 1 : -1) * (hd + soft), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c, v = o * 4 + i;
      this.p[v * 3] = wx; this.p[v * 3 + 1] = (height ? height(wx, wz) : y) + 0.02; this.p[v * 3 + 2] = wz;
      this.uv[v * 2] = lx; this.uv[v * 2 + 1] = lz; this.b.set([hw, hd, soft, k], v * 4);
    }
  }
  end() { this.g.setDrawRange(0, this.n * 6); for (const k of ['position', 'uv', 'blob']) this.g.attributes[k].needsUpdate = true; this.mesh.visible = this.n > 0; }
}

// ---------------------------------------------------------------- light shafts
// A beam of lit air, drawn as a soft volume with drifting dust.
export function shaftMat(color, k) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(k) }, uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: 'varying vec2 vU; varying float vF; varying vec3 vW; varying float vZ; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; vZ=-mv.z; vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 c; uniform float uTime; uniform sampler2D uNoise; varying vec2 vU; varying float vF; varying vec3 vW; varying float vZ;
      void main(){ float n = texture2D(uNoise, vec2(vU.x * 1.5 + vW.x * 0.05, vU.y * 0.15 + uTime * 0.01)).g; float d = texture2D(uNoise, vW.xy * 0.3 + vW.z * 0.2 + uTime * 0.02).r;
      gl_FragColor=vec4(c*vF*vF*(0.55+0.9*n)*(0.7+0.6*d)*smoothstep(0.,.6,vU.y)*smoothstep(1.,.85,vU.y)*smoothstep(0.5,3.0,vZ),1.); }` });
}
// The prism of air lit through a rectangular opening.
function beam(S, w, dir, color, k) {
  const len = Math.min(14, (w.y + w.h) / Math.max(0.25, -dir.y)), tx = w.nz, tz = -w.nx;
  const C = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector3(w.x + tx * a * w.w / 2, w.y + b * w.h, w.z + tz * a * w.w / 2));
  const E = C.map(p => p.clone().addScaledVector(dir, Math.min(len, p.y / Math.max(0.2, -dir.y))));
  const pos = [], uv = [], idx = [];
  // nested shells approximate a filled volume
  for (const s of [1, 0.7, 0.4]) {
    const mid = C.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(0.25), midE = E.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(0.25);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, o = pos.length / 3, f = (p, m) => m.clone().lerp(p, s);
      for (const [p, u, v] of [[f(C[i], mid), 0, 1], [f(C[j], mid), 1, 1], [f(E[j], midE), 1, 0], [f(E[i], midE), 0, 0]]) { pos.push(p.x, p.y, p.z); uv.push(u, v); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color(color).multiplyScalar(k) }, uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: 'varying vec2 vU; varying vec3 vW; varying float vZ; void main(){ vU=uv; vW=position; vec4 mv=viewMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 c; uniform float uTime; uniform sampler2D uNoise; varying vec2 vU; varying vec3 vW; varying float vZ;
      void main(){ float e = smoothstep(0.,.35,vU.x)*smoothstep(1.,.65,vU.x); float d = texture2D(uNoise, vW.xz*0.25+vW.y*0.2+uTime*0.015).r;
      gl_FragColor=vec4(c*e*(0.6+0.8*d)*smoothstep(0.,.7,vU.y)*smoothstep(1.,.95,vU.y)*smoothstep(0.4,2.5,vZ),1.); }` });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; mesh.userData.own = true; S.add(mesh);
}

// ---------------------------------------------------------------- clutter kit
const P = (c, r = 0.7, m = 0) => plain(c, r, m);
const BOOKS = [0x6a1e1a, 0x1e3a2a, 0x2a2e4a, 0x6a4a2a, 0x8a7a5a, 0x3a2a20];
const rock = (b, r, x, y, z, s, col, flat = 0.6) => {
  const g = new THREE.IcosahedronGeometry(s, 0), A = g.attributes.position, k = r() * 10;
  for (let i = 0; i < A.count; i++) { const f = 0.75 + 0.5 * Math.abs(Math.sin(A.getX(i) * 91 + A.getY(i) * 57 + A.getZ(i) * 33 + k)); A.setXYZ(i, A.getX(i) * f, A.getY(i) * f * flat, A.getZ(i) * f); }
  g.computeVertexNormals(); g.rotateY(r() * 6); g.translate(x, y + s * flat * 0.3, z); b.add(g, P(col, 0.95), { cls: 5, age: 0.6 });
};
const KIT = {
  books(b, r) { let y = 0; const n = r.int(2, 6); for (let i = 0; i < n; i++) { const h = r.range(0.03, 0.06); b.box(P(r.pick(BOOKS), 0.7), r.range(0.16, 0.24), h, r.range(0.22, 0.3), r.range(-0.02, 0.02), y, r.range(-0.02, 0.02), { ry: r.range(-0.4, 0.4), cls: 0 }); y += h; } },
  papers(b, r) { for (let i = 0; i < r.int(1, 3); i++) b.box(P(0x9a9280, 0.9), 0.21, 0.004, 0.29, r.range(-0.3, 0.3), i * 0.004, r.range(-0.3, 0.3), { ry: r() * 3, cls: 0 }); },
  stack(b, r) { const h = r.range(0.08, 0.3); b.box(P(0xa89e88, 0.9), 0.22, h, 0.3, 0, 0, 0, { cls: 0 }); b.box(P(0xa88a58, 0.9), 0.24, 0.03, 0.32, 0.01, h, 0, { ry: 0.2, cls: 0 }); },
  carton(b, r) { const s = r.range(0.3, 0.45); b.box(P(0x8a6a48, 0.9), s, s * 0.7, s * 0.8, 0, 0, 0, { cls: 0 }); b.box(P(0xb09a78, 0.6), s + 0.004, 0.004, 0.05, 0, s * 0.7, 0, { cls: 0 }); if (r() < 0.5) b.box(P(0x7a5c3e, 0.9), s * 0.7, s * 0.5, s * 0.6, 0.03, s * 0.7, 0, { ry: 0.3, cls: 0 }); },
  bin(b, r, S) { b.cyl(P(S.era === 90 ? 0x3a3c40 : 0x5a4a38, 0.6, 0.3), 0.13, 0.32, 0, 0, 0, { r2: 0.16, n: 10 }); b.cyl(P(0x151515, 1), 0.145, 0.01, 0, 0.315, 0, { n: 10, cls: 0 }); },
  bottle(b, r) { for (let i = 0; i < r.int(1, 3); i++) { const c = P(r.pick([0x1e3a20, 0x4a2a10, 0x6a7a70]), 0.15), x = i * 0.11, z = r.range(-0.1, 0.1); b.cyl(c, 0.04, 0.2, x, 0, z, { n: 8 }); b.cyl(c, 0.04, 0.06, x, 0.2, z, { r2: 0.015, n: 8 }); b.cyl(c, 0.015, 0.06, x, 0.26, z, { n: 6 }); } },
  cup(b, r) { b.cyl(P(r.pick([0xd8d4c8, 0x8a3a2a, 0x3a5a7a]), 0.3), 0.035, 0.09, 0, 0, 0, { r2: 0.042, n: 10 }); b.cyl(P(0x1a0e08, 0.2), 0.036, 0.004, 0, 0.088, 0, { n: 10, cls: 0 }); },
  can(b, r) { for (let i = 0; i < r.int(1, 3); i++) b.cyl(P(r.pick([0x8a8c90, 0x7a2a20, 0x2a4a6a, 0x6a6a50]), 0.4, 0.6), 0.04, 0.12, i * 0.13, r() < 0.5 ? 0 : 0.04, r.range(-0.1, 0.1), { n: 8, rz: i % 2 ? Math.PI / 2 : 0 }); },
  shoes(b, r) { const c = P(r.pick([0x2a1a12, 0x151515, 0x5a3a22]), 0.5); for (const s of [-1, 1]) b.box(c, 0.1, 0.09, 0.27, s * 0.08, 0, r.range(-0.03, 0.03), { ry: s * 0.15, cls: 0 }); },
  bag(b, r) { b.box(P(r.pick([0x4a3a2a, 0x2a2e3a, 0x5a5a40]), 0.95), 0.5, 0.28, 0.25, 0, 0, 0, { bevel: 0.05 }); },
  logs(b, r) { for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) b.cyl(P(0x5a4030, 0.9), 0.07, 0.45, (i - (3 - j) / 2) * 0.14, 0.07 + j * 0.12, -0.22, { rx: Math.PI / 2, n: 7, cls: 2 }); },
  bucket(b, r) { b.cyl(P(r.pick([0x7a7e80, 0x6a6e70]), 0.5, 0.7), 0.12, 0.3, 0, 0, 0, { r2: 0.16, n: 10 }); b.cyl(P(0x202020, 1), 0.15, 0.01, 0, 0.295, 0, { n: 10, cls: 0 }); },
  toolbox(b, r) { b.box(P(r.pick([0x8a2a20, 0x3a4a5a, 0x4d5234]), 0.5, 0.3), 0.5, 0.2, 0.22); b.box(P(0x222222, 0.5, 0.6), 0.2, 0.03, 0.03, 0, 0.22, 0); },
  cable(b, r) { const g = new THREE.TorusGeometry(0.25, 0.025, 5, 16); for (let i = 0; i < 3; i++) b.add(g.clone().rotateX(Math.PI / 2).translate(r.range(-0.03, 0.03), 0.025 + i * 0.04, 0), P(0x1a1a1a, 0.6), { cls: 0 }); },
  rope(b, r) { const g = new THREE.TorusGeometry(0.3, 0.035, 5, 16); for (let i = 0; i < 3; i++) b.add(g.clone().rotateX(Math.PI / 2).translate(r.range(-0.02, 0.02), 0.035 + i * 0.06, 0), P(0x8a7a58, 0.95), { cls: 4 }); },
  bricks(b, r) { for (let i = 0; i < r.int(4, 9); i++) b.box(P(r.pick([0x7a4030, 0x6a3a2c, 0x8a8070, 0x5a5550]), 0.95), 0.22, 0.07, 0.11, r.range(-0.5, 0.5), i > 5 ? 0.06 : 0, r.range(-0.4, 0.4), { ry: r() * 3, rz: r.range(-0.2, 0.2), cls: 5 }); },
  planks(b, r) { for (let i = 0; i < r.int(2, 5); i++) b.box(P(r.pick([0x6a5038, 0x5a4430, 0x7a6448]), 0.9), r.range(0.6, 1.4), 0.03, 0.14, r.range(-0.2, 0.2), i * 0.03, r.range(-0.2, 0.2), { ry: r.range(-0.5, 0.5), cls: 2 }); },
  pallet(b) { const w = P(0x8a7050, 0.9); for (let i = 0; i < 5; i++) b.box(w, 1.1, 0.025, 0.14, 0, 0.1, -0.4 + i * 0.2, { cls: 2 }); for (const x of [-0.5, 0, 0.5]) b.box(w, 0.08, 0.1, 0.95, x, 0, 0, { cls: 2 }); },
  litter(b, r) { for (let i = 0; i < r.int(3, 7); i++) b.box(P(r.pick([0x8a8478, 0x7a7264, 0x6e6048, 0x787878]), 0.9), r.range(0.08, 0.22), 0.006, r.range(0.08, 0.2), r.range(-0.5, 0.5), 0.004, r.range(-0.5, 0.5), { ry: r() * 3, rx: r.range(-0.1, 0.1), cls: 0 }); },
  stones(b, r, S, col = 0x6e685e) { for (let i = 0; i < r.int(3, 7); i++) rock(b, r, r.range(-0.6, 0.6), -0.02, r.range(-0.6, 0.6), r.range(0.05, 0.2), col); },
  twigs(b, r) { for (let i = 0; i < r.int(2, 5); i++) b.box(P(0x5a4836, 0.95), r.range(0.25, 0.7), 0.02, 0.02, r.range(-0.5, 0.5), 0.01, r.range(-0.5, 0.5), { ry: r() * 3, cls: 2 }); },
  log(b, r) { const l = r.range(1, 2.2), rad = r.range(0.1, 0.18); b.cyl('bark', rad, l, -l / 2, rad * 0.7, 0, { rz: -Math.PI / 2, n: 8, r2: rad * 0.8 }); },
  drift(b, r) { const l = r.range(0.6, 1.6); b.cyl(P(0x8a8070, 0.95), 0.06, l, -l / 2, 0.04, 0, { rz: -Math.PI / 2, n: 6, r2: 0.03, cls: 2 }); },
  shells(b, r) { for (let i = 0; i < 6; i++) rock(b, r, r.range(-0.5, 0.5), 0, r.range(-0.5, 0.5), r.range(0.02, 0.05), r.pick([0xd8ccb8, 0xb8a890, 0x8a8078]), 0.5); },
  shrooms(b, r) { for (let i = 0; i < r.int(2, 5); i++) { const x = r.range(-0.2, 0.2), z = r.range(-0.2, 0.2), h = r.range(0.05, 0.12); b.cyl(P(0xc8bca0, 0.8), 0.012, h, x, 0, z, { n: 5, cls: 0 }); b.cyl(P(0x7a4a2a, 0.6), 0.045, 0.03, x, h, z, { r2: 0.01, n: 7, cls: 0 }); } },
  flowers(b, r) { const c = P(r.pick([0xd8c040, 0xe0e0d8, 0xb04030, 0x8060b0]), 0.8); for (let i = 0; i < 7; i++) { const x = r.range(-0.5, 0.5), z = r.range(-0.5, 0.5), h = r.range(0.15, 0.3); b.box(P(0x3a5a20, 0.8), 0.01, h, 0.01, x, 0, z, { cls: 8 }); b.box(c, 0.05, 0.02, 0.05, x, h, z, { ry: r(), cls: 8 }); } },
  cone(b) { b.box(P(0x202020, 0.8), 0.36, 0.03, 0.36, 0, 0, 0, { cls: 0 }); b.cyl(P(0xd85a18, 0.6), 0.14, 0.6, 0, 0.03, 0, { r2: 0.03, n: 10 }); b.cyl(P(0xd8d8d8, 0.5), 0.095, 0.1, 0, 0.3, 0, { r2: 0.077, n: 10 }); },
  trash(b) { b.cyl(P(0x6a6e70, 0.5, 0.7), 0.25, 0.75, 0, 0, 0, { r2: 0.28, n: 12 }); b.cyl(P(0x5a5e60, 0.5, 0.7), 0.3, 0.05, 0, 0.75, 0, { r2: 0.2, n: 12 }); },
  sacks(b, r) { for (let i = 0; i < 2; i++) b.box(P(0x8a7a5a, 0.95), 0.5, 0.18, 0.75, i * 0.1, i * 0.17, 0, { ry: r.range(-0.3, 0.3), bevel: 0.07 }); },
  ammo(b, r) { for (let i = 0; i < r.int(1, 3); i++) b.box(P(0x4d5234, 0.6, 0.2), 0.3, 0.18, 0.15, i * 0.05, i === 2 ? 0.18 : 0, (i % 2) * 0.18, { ry: r.range(-0.3, 0.3) }); },
  vase(b, r) { b.cyl(P(r.pick([0x3a5a7a, 0x8a5a3a, 0xc8c0b0]), 0.3), 0.1, 0.25, 0, 0, 0, { r2: 0.16, n: 12 }); b.cyl(P(0x3a5a7a, 0.3), 0.16, 0.2, 0, 0.25, 0, { r2: 0.07, n: 12 }); },
  pot(b, r) { b.cyl(P(0x8a4a30, 0.9), 0.14, 0.3, 0, 0, 0, { r2: 0.2, n: 10, cls: 5 }); for (let i = 0; i < 7; i++) { const a = i * 0.9; b.box(P(0x2e4a22, 0.7), 0.08, 0.5, 0.01, Math.cos(a) * 0.05, 0.28, Math.sin(a) * 0.05, { ry: -a + Math.PI / 2, rx: 0.5, cls: 8 }); } },
  candle(b) { b.cyl(P(0x8a7040, 0.4, 1), 0.05, 0.01); b.cyl(P(0xd8d0b8, 0.6), 0.02, 0.14, 0, 0.01, 0, { n: 8, cls: 0 }); },
  inkwell(b) { b.box(P(0x101820, 0.15), 0.06, 0.05, 0.06); b.box(P(0x1a1a1a, 0.4), 0.14, 0.01, 0.01, 0.12, 0, 0.05, { ry: 0.6 }); },
  mug(b, r) { KIT.cup(b, r); },
  ashtray(b) { b.cyl(P(0x5a6068, 0.2, 0.3), 0.07, 0.025, 0, 0, 0, { n: 10 }); },
  floppy(b, r) { for (let i = 0; i < 3; i++) b.box(P(r.pick([0x1a1a1a, 0x2a3a7a, 0x7a2a2a]), 0.5), 0.09, 0.005, 0.09, i * 0.03, i * 0.005, 0, { ry: r(), cls: 0 }); },
  plate(b) { b.cyl(P(0xd8d4c8, 0.25), 0.09, 0.015, 0, 0, 0, { r2: 0.12, n: 12 }); },
  kit(b) { b.box(P(0xc8c8c0, 0.4, 0.5), 0.3, 0.04, 0.2); b.cyl(P(0x5a3a1a, 0.15), 0.025, 0.1, 0.05, 0.04, 0, { n: 8 }); },
};
// model stand-ins
const MODELS = { case: ['case', 0.8], sack: ['sack', 0.8], jerrycan: ['jerrycan', 1], bowl: ['bowl', 1], cards: ['cards', 0.6], deck: ['deck', 1], coconut: ['coconut', 0.7], mcrate: ['mcrate', 0.6] };

// What each kind of place collects.
// wall: clutter against walls. floor: flat clutter anywhere. top: things on tables.
// wd, fd: decals for walls and floors.
const THEMES = {
  home: { wall: ['books', 'books', 'stack', 'shoes', 'bag', 'pot', 'vase', 'logs'], floor: [], top: ['cup', 'inkwell', 'candle', 'books'], wd: ['crack2', 'tide'], fd: ['scuff'], n: 0.8, d: 0.5 },
  grand: { wall: ['vase', 'pot', 'case'], floor: [], top: ['cup', 'candle', 'plate'], wd: ['crack2'], fd: ['scuff'], n: 0.5, d: 0.3 },
  office: { wall: ['stack', 'carton', 'bin', 'books', 'bag'], floor: [], top: ['cup', 'inkwell', 'stack', 'ashtray'], wd: ['crack2', 'tide', 'scuff'], fd: ['scuff', 'grime'], n: 1, d: 0.6 },
  works: { wall: ['carton', 'toolbox', 'cable', 'bucket', 'can', 'stack'], floor: [], top: ['cup', 'ashtray', 'cards'], wd: ['crack', 'leak', 'grime', 'poster', 'hazard'], fd: ['oil', 'grime', 'crack', 'scuff'], n: 1, d: 1.2 },
  clinic: { wall: ['bin', 'bucket', 'carton'], floor: [], top: ['kit', 'cup'], wd: ['scuff', 'tide'], fd: ['scuff'], n: 0.6, d: 0.5 },
  old: { wall: ['logs', 'bucket', 'sacks', 'vase', 'planks'], floor: [], top: ['candle', 'bowl', 'cup'], wd: ['crack', 'leak', 'moss', 'soot', 'grime'], fd: ['crack', 'grime', 'scuff'], n: 0.7, d: 1.1 },
  church: { wall: [], floor: [], top: ['candle'], wd: ['crack', 'leak', 'tide'], fd: ['crack', 'scuff'], n: 0, d: 0.9 },
  bar: { wall: ['sacks', 'carton', 'bottle'], floor: [], top: ['cup', 'bottle', 'plate', 'ashtray'], wd: ['crack2', 'grime', 'soot'], fd: ['grime', 'scuff'], n: 0.7, d: 0.8 },
  zen: { wall: ['vase', 'pot'], floor: [], top: ['cup', 'bowl'], wd: [], fd: [], n: 0.5, d: 0 },
  hull: { wall: ['toolbox', 'cable', 'can', 'rope', 'bucket', 'ammo'], floor: [], top: ['cup', 'inkwell'], wd: ['rust', 'leak', 'grime', 'oil'], fd: ['oil', 'grime', 'rust'], n: 0.6, d: 1.2 },
  cabin: { wall: [], floor: [], top: ['cup'], wd: [], fd: ['scuff'], n: 0, d: 0.4 },
  cave: { wall: ['stones', 'stones', 'planks', 'bucket', 'toolbox', 'rope'], floor: ['stones'], top: [], wd: [], fd: ['grime', 'oil'], n: 1.3, d: 0.8 },
  hold: { wall: ['sacks', 'rope', 'planks', 'bucket', 'pallet'], floor: ['litter'], top: [], wd: ['rust', 'leak', 'grime', 'crack'], fd: ['oil', 'grime', 'scuff'], n: 1.2, d: 1.3 },
  jail: { wall: ['bucket', 'bin'], floor: ['litter'], top: ['cup'], wd: ['crack', 'leak', 'grime', 'peel', 'tide'], fd: ['crack', 'grime', 'oil'], n: 0.5, d: 1.5 },
  street: { wall: ['litter', 'carton', 'sacks', 'trash', 'bottle', 'planks'], floor: ['litter'], wd: ['leak', 'grime', 'peel', 'poster', 'crack', 'soot'], fd: ['grime', 'oil', 'crack', 'manhole', 'leaves'], n: 1, d: 1.2 },
  ruin: { wall: ['bricks', 'bricks', 'planks', 'stones'], floor: ['bricks', 'stones', 'planks'], wd: ['soot', 'crack'], fd: ['soot', 'grime'], n: 1.6, d: 1.2 },
  quay: { wall: ['rope', 'pallet', 'sacks', 'jerrycan', 'bucket', 'planks'], floor: ['litter'], wd: ['rust', 'leak', 'grime', 'crack'], fd: ['oil', 'grime', 'crack', 'rust', 'grate'], n: 1, d: 1.3 },
  deck: { wall: ['rope', 'bucket', 'ammo', 'toolbox'], floor: [], wd: ['rust', 'leak', 'grime'], fd: ['oil', 'scuff', 'rust'], n: 0.8, d: 1 },
  boat: { wall: ['rope', 'bucket'], floor: [], wd: [], fd: ['scuff', 'grime'], n: 0.5, d: 0.6 },
  wild: { wall: ['stones', 'twigs'], floor: ['stones', 'twigs', 'twigs', 'log', 'shrooms'], wd: ['moss', 'leak', 'crack'], fd: ['leaves', 'leaves', 'grime'], n: 1.2, d: 1 },
  lawn: { wall: ['pot', 'stones'], floor: ['flowers', 'twigs', 'stones'], wd: ['leak', 'moss', 'crack', 'grime'], fd: ['leaves'], n: 0.7, d: 0.8 },
  shore: { wall: ['stones'], floor: ['drift', 'shells', 'stones', 'shells'], wd: ['leak', 'grime'], fd: ['grime'], n: 1, d: 0.4 },
  dry: { wall: ['stones', 'vase', 'sacks'], floor: ['stones', 'stones', 'twigs'], wd: ['crack', 'peel', 'grime', 'leak'], fd: ['grime', 'crack'], n: 1, d: 0.8 },
  road: { wall: ['stones', 'litter'], floor: ['stones', 'twigs'], wd: ['crack', 'grime', 'leak'], fd: ['oil', 'crack', 'grime'], n: 0.8, d: 1 },
  fort: { wall: ['bricks', 'stones', 'ammo'], floor: ['bricks', 'stones'], wd: ['soot', 'crack', 'rust'], fd: ['soot', 'crack', 'oil', 'grime'], n: 1, d: 1.3 },
  snow: { wall: ['stones'], floor: ['stones', 'log'], wd: [], fd: [], n: 0.4, d: 0 },
  none: { wall: [], floor: [], wd: [], fd: [], n: 0, d: 0 },
};
const THEME_OF = { study: 'home', hut: 'office', lab: 'works', hotel: 'home', house: 'home', cabinwood: 'old', office: 'office', hospital: 'clinic', hall: 'grand', tokyo: 'zen', church: 'church', castle: 'old', bar: 'bar',
  sub: 'hull', plane: 'hull', tunnel: 'cave', vault: 'cave', crypt: 'works', jail: 'jail', hold: 'hold',
  shanghai: 'street', london: 'street', manila: 'street', modern: 'street', intramuros: 'lawn', ruins: 'ruin', beach: 'shore', jungle: 'wild', gorge: 'wild', lake: 'wild', forest: 'wild', baltic: 'shore', estate: 'lawn',
  med: 'dry', moor: 'wild', docks: 'quay', deck: 'deck', boat: 'boat', open: 'none', road: 'road', garden: 'lawn', cemetery: 'lawn', bluff: 'lawn', fortress: 'fort', command: 'wild', dig: 'wild', dive: 'none' };
export function themeFor(set, v = {}) {
  let t = THEME_OF[set] || 'none';
  if (set === 'hotel' && v.kind === 'lobby') t = 'grand';
  if (set === 'house' && v.kind === 'rich') t = 'grand';
  if (set === 'hall' && v.kind === 'air') t = 'office';
  if (set === 'bar' && v.kind === 'japan') t = 'zen';
  if (set === 'plane' && ['air', 'first', 'train'].includes(v.kind)) t = 'cabin';
  if (set === 'hold' && v.kind === 'cellar') t = 'old';
  if (set === 'forest' && v.kind === 'snow') t = 'snow';
  if (set === 'deck' && v.kind === 'uboat') t = 'none';
  return t;
}

const TOPS = { desk40: [0.79, 0.72, 0.3], desk: [0.79, 0.85, 0.3], table: [0, 0.5, 0.18], longtable: [0.795, 0.55, 2.2], rtable: [0, 0.35, 0.35], barcounter: [1.115, 1.8, 0.2], cabinet: [0, 0.35, 0.1], filecab: [1.35, 0.05, 0.1] };
const FLAT = new Set(['rug', 'papers', 'note', 'cards', 'deck']);
const HANGING = new Set(['bulb', 'sconce', 'painting', 'door', 'lamp', 'chute']);

// ---------------------------------------------------------------- the pass
// Reads the batch before it is built; returns meshes to add afterwards.
export function dress(S) {
  const q = quality(), dens = q.clutter ?? 1, r = rng(hash(`${S.name}${S.seed}${JSON.stringify(S.v)}`));
  const th = THEMES[themeFor(S.name, S.v)], B = S.bounds, sh = S.shellOf, land = !!S.land;
  const out = new THREE.Group(), boxes = S.b.boxes, items = S.b.items.slice();
  const area = (B.x1 - B.x0) * (B.z1 - B.z0);
  const inWater = (x, z) => land && (S.waters || []).some(w => Math.abs(x - w.x) < w.w / 2 && Math.abs(z - w.z) < w.d / 2 && S.height(x, z) < w.y + 0.05);
  const upright = s => Math.abs(s.ax[1][1]) > 0.99;
  const floors = boxes.filter(s => upright(s) && s.half[0] > 0.8 && s.half[2] > 0.8 && s.hi[1] < 0.6 && s.hi[1] > -0.5);
  const over = (s, x, z, pad = 0) => { const dx = x - s.c[0], dz = z - s.c[2]; return Math.abs(dx * s.ax[0][0] + dz * s.ax[0][2]) < s.half[0] + pad && Math.abs(dx * s.ax[2][0] + dz * s.ax[2][2]) < s.half[2] + pad; };
  // walking surface height, or null over a drop
  const prismFloor = !land && !sh && ['deck', 'fortress'].includes(S.name);
  const floorAt = (x, z) => {
    let y = land ? S.height(x, z) : prismFloor ? 0 : null;
    for (const s of floors) if (over(s, x, z) && (y === null || s.hi[1] > y)) y = s.hi[1];
    return y;
  };
  S.floorAt = (x, z) => floorAt(x, z) ?? S.height(x, z);
  const onLand = (x, z) => land && !floors.some(s => over(s, x, z));
  const blocked = (x, z, pad) => S.cols.some(c => inside(c, x, z, pad));
  const low = boxes.filter(s => upright(s) && s.lo[1] < 1 && s.hi[1] > 0.03 && !floors.includes(s) && s.half[1] > 0.02);
  const rugs = items.filter(i => i.name === 'rug');
  const taken = (x, z, pad) => blocked(x, z, pad) || low.some(s => over(s, x, z, pad)) || items.some(i => !FLAT.has(i.name) && i.y < 1.5 && Math.hypot(i.x - x, i.z - z) < Math.max(i.size[0], i.size[2]) * i.s * 0.5 + pad);
  const nearSpawn = (x, z, d = 1.5) => Math.hypot(x - S.spawn.x, z - S.spawn.z) < d || (S.lane && Math.abs(x) < S.lane);

  // ---- contact shadows
  if (FEEL.contact) {
    const bl = new Blobs(), k = q.ao ? 0.45 : 0.6;
    for (const i of items) {
      if (FLAT.has(i.name) || HANGING.has(i.name) || i.tilted) continue;
      const w = i.size[0] * i.s, h = i.size[1] * i.s, d = i.size[2] * i.s; if (h < 0.15 || Math.max(w, d) > 12) continue;
      const f = floorAt(i.x, i.z); if (f === null || Math.abs(i.y - f) > 0.25 || inWater(i.x, i.z)) continue;
      const cx = (i.lo.x + i.hi.x) / 2 * i.s, cz = (i.lo.z + i.hi.z) / 2 * i.s, c = Math.cos(i.ry), s = Math.sin(i.ry);
      const thin = Math.min(w, d) < 0.7 && h > 2.5 ? 0.4 : 0.8;
      bl.add(i.x + cx * c + cz * s, f, i.z - cx * s + cz * c, w / 2 * thin, d / 2 * thin, i.ry, clamp(Math.min(w, d, h) * 0.5, 0.15, 0.8), k, onLand(i.x, i.z) ? S.height : null);
    }
    for (const s of low) {
      if (s.half[1] < 0.15 || Math.max(s.half[0], s.half[2]) > 30 || s.P.o.shell) continue;
      const f = floorAt(s.c[0], s.c[2]); if (f === null || s.lo[1] > f + 0.1) continue;
      if (Math.abs(s.c[0] - (B.x0 + B.x1) / 2) > 70 || Math.abs(s.c[2] - (B.z0 + B.z1) / 2) > 70) continue;
      bl.add(s.c[0], f, s.c[2], s.half[0], s.half[2], Math.atan2(s.ax[2][0], s.ax[2][2]), clamp(s.half[1] * 0.8, 0.2, 1.2), k * 0.8, onLand(s.c[0], s.c[2]) ? S.height : null);
    }
    for (const c of S.cols) if (c.tree && land && c.x > B.x0 - 10 && c.x < B.x1 + 10 && c.z > B.z0 - 10 && c.z < B.z1 + 10) bl.add(c.x, 0, c.z, c.r * 0.6, c.r * 0.6, 0, c.r * 2 + 0.5, k * 0.8, S.height);
    const m = bl.build(); if (m) out.add(m);
  }

  // ---- wall faces that look into the play area
  const walls = [];
  const cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;
  for (const s of boxes) {
    if (!upright(s) || s.half[1] < 0.6 || s.P.kind === 'x' || (s.P.plain && s.P.plain.cls !== 1 && s.P.plain.cls !== 3)) continue;
    for (const k of [0, 2]) for (const sg of [-1, 1]) {
      const o = 2 - k, len = s.half[o] * 2; if (len < 1.2) continue;
      const nx = s.ax[k][0] * sg, nz = s.ax[k][2] * sg, x = s.c[0] + nx * s.half[k], z = s.c[2] + nz * s.half[k];
      if (x < B.x0 - 25 || x > B.x1 + 25 || z < B.z0 - 25 || z > B.z1 + 25) continue;
      if ((cx - x) * nx + (cz - z) * nz < 0 && Math.hypot(cx - x, cz - z) > len / 2) continue;
      const f = floorAt(x + nx * 0.6, z + nz * 0.6); if (f === null || s.lo[1] > f + 0.3) continue;
      if (boxes.some(b => b !== s && b.hi[1] > f + 1 && b.lo[1] < f + 1 && upright(b) && over(b, x + nx * 0.3, z + nz * 0.3))) continue;
      walls.push({ s, x, z, nx, nz, tx: nz, tz: -nx, len, f, top: s.hi[1], kind: s.P.S?.name || 'paint' });
    }
  }
  const wallLen = walls.reduce((a, w) => a + Math.min(w.len, 40), 0);
  const pickWall = () => { let t = r() * wallLen; for (const w of walls) { t -= Math.min(w.len, 40); if (t <= 0) return w; } return walls[walls.length - 1]; };
  const along = (w, m) => { const L = Math.min(w.len, 40) / 2 - m; return L > 0 ? r.range(-L, L) : null; };

  // ---- decals
  if (FEEL.decals && th.d > 0) {
    const D = new Decals();
    const nW = walls.length && th.wd.length ? Math.round(clamp(wallLen / 5, 2, 40) * th.d * Math.max(0.5, dens)) : 0;
    for (let i = 0; i < nW; i++) {
      const w = pickWall(), kind = r.pick(th.wd), size = r.range(1, 2.4), t = along(w, size / 2 + 0.1); if (t === null) continue;
      if (w.s.P.S?.room && ['damask', 'floral', 'silk', 'stripe', 'panels', 'ceiling', 'coffer'].includes(w.s.P.S.room)) continue;
      const hard = ['brick', 'stone', 'fort', 'planks', 'floor', 'marble', 'tiles', 'rust', 'iron', 'paint'].includes(w.kind);
      if (kind === 'peel' && hard) continue;
      if ((kind === 'crack' || kind === 'crack2') && ['planks', 'floor', 'rust', 'iron', 'paint', 'marble'].includes(w.kind)) continue;
      if (kind === 'poster' && w.kind === 'marble') continue;
      const base = w.f + (sh?.boxed ? sh.wainH || 0.15 : 0), room = Math.min(w.top, w.f + 6) - base; if (room < 0.8) continue;
      let sw = size, shh = Math.min(size, room - 0.1), y = base + shh / 2 + r() * Math.max(0, Math.min(room - shh, 2));
      let a = r.range(0.5, 0.9);
      if (kind === 'rust' || kind === 'soot' || kind === 'peel') a *= 0.7;
      if (kind === 'leak' || kind === 'rust') { shh = Math.min(room - 0.05, r.range(1.5, 3.5)); sw = shh * 0.8; y = Math.min(w.top, w.f + 7) - shh / 2 - 0.05; if (y - shh / 2 < base) continue; }
      if (kind === 'grime' || kind === 'moss' || kind === 'scuff') y = base + shh / 2;
      if (kind === 'poster') { sw = shh = 1.1; y = w.f + 1.6; if (y + 0.5 > w.top || y - 0.5 < base) continue; }
      if (kind === 'hazard') { sw = shh = 1.2; y = base + 0.4; }
      const x = w.x + w.tx * t, z = w.z + w.tz * t;
      if (items.some(it => Math.hypot(it.x - x, it.z - z) < Math.max(it.size[0], it.size[2]) * it.s * 0.5 + sw * 0.3 && it.y < y + shh / 2 && it.y + it.size[1] * it.s > y - shh / 2)) continue;
      if (boxes.some(b => b !== w.s && upright(b) && b.lo[1] < y + shh / 2 && b.hi[1] > y - shh / 2 && over(b, x + w.nx * 0.05, z + w.nz * 0.05, sw * 0.4))) continue;
      D.wall(kind, x, y, z, w.nx, w.nz, sw, shh, { a: sh?.boxed && th.d < 0.7 ? a * 0.6 : a });
    }
    // streaks under every window of the street fronts
    for (const wn of (S.sills || [])) if (r() < 0.35 * dens && Math.hypot(wn.x - cx, wn.z - cz) < 50) D.wall(r() < 0.8 ? 'leak' : 'grime', wn.x, wn.y - 0.7, wn.z, wn.nx, wn.nz, wn.w * 1.1, 1.4, { a: 0.6 });
    const nF = th.fd.length ? Math.round(clamp(area / 18, 3, 45) * th.d * Math.max(0.5, dens)) : 0;
    for (let i = 0; i < nF; i++) {
      let kind = r.pick(th.fd); const x = r.range(B.x0 - 2, B.x1 + 2), z = r.range(B.z0 - 2, B.z1 + 2), y = floorAt(x, z);
      if (y === null || inWater(x, z) || blocked(x, z, 0.3)) continue;
      const soft = onLand(x, z), fl = typeof sh?.floor === 'string' ? sh.floor : sh?.floor?.[0];
      if (soft && !['leaves', 'grime', 'soot'].includes(kind)) kind = 'grime';
      if (['floor', 'parquet', 'planks', 'carpet', 'tatami', 'deck'].includes(fl) && ['crack', 'crack2'].includes(kind)) kind = 'scuff';
      if (fl === 'carpet' && kind !== 'grime') kind = 'grime';
      let size = r.range(1.2, 3), rot = r() * 6.28, a = r.range(0.4, 0.8);
      if (kind === 'manhole' || kind === 'grate') { if (i % 4 || soft) continue; size = 1.1; a = 1; }
      if (kind === 'leaves') size = r.range(1.5, 2.6);
      if (kind === 'oil' || kind === 'rust' || kind === 'soot') { a *= 0.55; size *= 0.8; }
      if (th.d < 0.7 || fl === 'carpet' || fl === 'marble') a *= 0.5;
      if (rugs.some(g => Math.hypot(g.x - x, g.z - z) < 2.4 * g.s + size / 2)) continue;
      if (!soft && [[1, 1], [-1, 1], [1, -1], [-1, -1]].some(([u, v]) => Math.abs((floorAt(x + u * size * 0.6, z + v * size * 0.6) ?? -9) - y) > 0.01)) continue;
      if (sh && (Math.abs(x) > sh.w / 2 - size / 2 || Math.abs(z) > sh.d / 2 - size / 2)) continue;
      D.floor(kind, x, y, z, size, rot, { a, ...(soft ? { seg: 4, height: S.height } : {}) });
    }
    const m = D.build(); if (m) out.add(m);
  }

  // ---- clutter
  if (FEEL.clutter && th.n > 0 && !S.flooded) {
    const b = adopt(new Batch({ ground: land ? S.height : null, age: S.indoor ? 0.4 : 0.9 })), placed = [];
    const modern = S.era === 90;
    const swap = k => (modern ? { inkwell: 'floppy', candle: 'cup', ashtray: 'can', sacks: S.indoor ? 'carton' : 'sacks', cards: 'floppy' }[k] || k : k);
    const put = (k, x, y, z, ry) => {
      k = swap(k);
      let done = false;
      if (S.rr) { b.push(x, y, z, ry); done = clutter(k, b, r, S); b.pop(); }
      if (done) { /* drawn by the interiors kit */ }
      else if (MODELS[k]) { const [n, s] = MODELS[k]; if (LIB.models.has(n)) b.put(n, x, y, z, ry, s); }
      else b.at(x, y, z, ry, () => KIT[k](b, r, S));
      placed.push([x, z]);
    };
    const clear = (x, z, d) => !placed.some(p => Math.hypot(p[0] - x, p[1] - z) < d);
    const nW = walls.length && th.wall.length ? Math.round(clamp(wallLen / 4, 2, 30) * th.n * dens) : 0;
    for (let i = 0, made = 0; i < nW * 4 && made < nW; i++) {
      const w = pickWall(), t = along(w, 0.6); if (t === null) continue;
      const off = r.range(0.35, 0.6) + (sh?.boxed ? 0.1 : 0.15), x = w.x + w.tx * t + w.nx * off, z = w.z + w.tz * t + w.nz * off, y = floorAt(x, z);
      if (y === null || Math.abs(y - w.f) > 0.3 || inWater(x, z) || taken(x, z, 0.25) || nearSpawn(x, z) || !clear(x, z, 1.5)) continue;
      if (S.windows?.some(wn => wn.y < 0.7 && Math.hypot(wn.x - x, wn.z - z) < wn.w / 2)) continue;
      put(r.pick(th.wall), x, y, z, Math.atan2(w.nx, w.nz) + r.range(-0.3, 0.3)); made++;
    }
    // in vaulted spaces, hug the sides
    if (sh && !sh.boxed && th.wall.length) {
      const n = Math.round(clamp(sh.d / 2.5, 3, 16) * th.n * dens);
      for (let i = 0, made = 0; i < n * 4 && made < n; i++) {
        const s = r() < 0.5 ? -1 : 1, x = s > 0 ? B.x1 + (sh.rough ? 0.6 : -0.1) : B.x0 - (sh.rough ? 0.6 : -0.1), z = r.range(B.z0, B.z1);
        if (taken(x, z, 0.3) || nearSpawn(x, z) || !clear(x, z, 1.5)) continue;
        put(r.pick(th.wall), x, 0, z, r() * 6.28); made++;
      }
    }
    const nF = th.floor.length ? Math.round(clamp(area / (land ? 25 : 90), 2, 60) * th.n * dens) : 0;
    for (let i = 0; i < nF; i++) {
      const m = land ? 8 : 0, x = r.range(B.x0 - m, B.x1 + m), z = r.range(B.z0 - m, B.z1 + m), y = floorAt(x, z); let k = r.pick(th.floor);
      if (y === null || inWater(x, z) || taken(x, z, 0.4) || nearSpawn(x, z, 2)) continue;
      if (land && !onLand(x, z)) { if (['stones', 'twigs', 'log', 'flowers', 'shrooms'].includes(k)) k = 'litter'; }
      if (k === 'log' && (S.arena || (x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1))) k = th === THEMES.snow ? 'drift' : 'twigs';
      if (land && Math.abs(S.height(x + 1, z) - S.height(x - 1, z)) > 0.8) continue;
      if (rugs.some(g => Math.hypot(g.x - x, g.z - z) < 2.5 * g.s)) continue;
      if (S.name === 'cemetery' || (S.name === 'dig' && k === 'log')) continue;
      put(k, x, y, z, r() * 6.28);
    }
    // odds and ends on tables and desks
    if (th.top?.length) for (const it of items) {
      const tp = TOPS[it.name]; if (!tp || r() > 0.75 * Math.max(dens, 0.5)) continue;
      const c = Math.cos(it.ry), s = Math.sin(it.ry), top = it.y + (tp[0] || it.hi.y) * it.s;
      for (let j = 0; j < (it.name === 'longtable' || it.name === 'barcounter' ? 3 : 1); j++) {
        const lx = (r() < 0.5 ? -1 : 1) * tp[1] * r.range(0.6, 1) * it.s, lz = (r() < 0.5 ? -1 : 1) * tp[2] * r.range(0.3, 1) * it.s;
        const x = it.x + lx * c + lz * s, z = it.z - lx * s + lz * c;
        if (items.some(o => o !== it && Math.abs(o.y - top) < 0.15 && Math.hypot(o.x - x, o.z - z) < 0.3 + Math.max(o.size[0], o.size[2]) * o.s * 0.4)) continue;
        let k = r.pick(th.top); if (k === 'bottle' && it.name !== 'barcounter' && it.name !== 'rtable') k = 'cup';
        if (it.name === 'filecab' || it.name === 'cabinet') k = r() < 0.5 ? 'stack' : 'books';
        if (k === 'books' && tp[1] < 0.3) k = 'stack';
        put(k, x, top, z, r() * 6.28);
      }
    }
    const m = b.build({ shadow: !q.lite && dens > 0.6 }); m.name = 'clutter'; out.add(m);
  }

  // ---- daylight falling through windows
  if (FEEL.volumetric && sh?.boxed && S.windows?.length && !S.shafted && S.grade.sun > 1 && S.grade.sunDir) {
    const d = new THREE.Vector3(...S.grade.sunDir).normalize().negate();
    for (const w of S.windows) if (d.x * w.nx + d.z * w.nz > 0.2) beam(S, w, d, S.grade.sunCol || [1, 0.9, 0.8], (q.vol ? 0.012 : 0.025) * Math.min(1.5, S.grade.sun / 2) * T.volK);
  }
  return out;
}
