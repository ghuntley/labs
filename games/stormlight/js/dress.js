// Draws what core/dress.js lays out: decals, procedural clutter and the baked field of contact shade and bounced light.
import * as THREE from './three.js';
import { lib, loadTex, bevelBox } from './models.js';
import { LIGHT, LIGHT_PARS, BOUNCE, litShader } from './light.js';
import { DECAL, DECAL_LOOK, DRESS, dressPlan, bakeField } from '../core/dress.js';
import { rng } from '../core/util.js';

// ------------------------------------------------------------------ decals
let decalMat = null;
export async function loadDecals() {
  if (decalMat) return decalMat;
  const t = await loadTex('decals'); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const m = decalMat = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 1 });
  m.name = 'decals';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, LIGHT, { uWet: lib.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aDec; varying vec2 vDec;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDec = aDec;');
    sh.fragmentShader = litShader(sh.fragmentShader, false).replace('#include <common>', '#include <common>\nvarying vec2 vDec; uniform float uWet;' + LIGHT_PARS)
      .replace('#include <map_fragment>', `vec3 dc = texture2D(map, vMapUv).rgb; diffuseColor.rgb *= 0.35 + dc.r*1.3; diffuseColor.a *= dc.g;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vDec.x, min(vDec.x, 0.3), uWet*0.7);')
      .replace('#include <normal_fragment_maps>', `{ vec2 e = vec2(1.5/1024.0); float hx = texture2D(map, vMapUv + vec2(e.x, 0.0)).b - texture2D(map, vMapUv - vec2(e.x, 0.0)).b, hy = texture2D(map, vMapUv + vec2(0.0, e.y)).b - texture2D(map, vMapUv - vec2(0.0, e.y)).b;
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv);
        vec3 a = cross(q1, normal), b = cross(normal, q0); vec3 T = a*s0.x + b*s1.x, B = a*s0.y + b*s1.y; float k = inversesqrt(max(max(dot(T,T), dot(B,B)), 1e-20));
        normal = normalize(normal - (T*hx + B*hy)*k*2.5); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vDec.y;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        vec3 wP = cameraPosition + (-vViewPosition)*mat3(viewMatrix), wN = transformDirectionByInverseViewMatrix(normal, viewMatrix); vec4 fld = fieldAt(wP); ${BOUNCE}`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 1.0 - fld.a*0.8; reflectedLight.directDiffuse *= 1.0 - fld.a*0.35; reflectedLight.indirectSpecular *= 1.0 - uShut;');
  };
  m.customProgramCacheKey = () => 'decals';
  lib.mats.decals = m; return m;
}

export class Decals {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.d = []; this.i = []; }
  /** o, u, v: centre and half axes. `h` drapes the mark over uneven ground. */
  add(kind, o, u, v, { tint, alpha, rough, glow = 0, h, seg = 1 } = {}) {
    const L = DECAL_LOOK[kind], cell = DECAL[kind], col = new THREE.Color(tint || L[0]), base = this.p.length / 3;
    const nrm = new THREE.Vector3().crossVectors(u, v).normalize(), cx = (cell % 4) / 4, cy = (cell >> 2) / 4, pad = 3 / 1024;
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      const a = i / seg, b = j / seg, x = o.x + u.x * (a * 2 - 1) + v.x * (b * 2 - 1), z = o.z + u.z * (a * 2 - 1) + v.z * (b * 2 - 1);
      const y = h ? h(x, z) + o.y : o.y + u.y * (a * 2 - 1) + v.y * (b * 2 - 1);
      this.p.push(x, y, z); this.n.push(nrm.x, nrm.y, nrm.z); this.uv.push(cx + pad + a * (0.25 - 2 * pad), cy + pad + (1 - b) * (0.25 - 2 * pad));
      this.c.push(col.r, col.g, col.b, alpha ?? L[1]); this.d.push(rough ?? L[2], glow);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const q = base + j * (seg + 1) + i; this.i.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); }
  }
  floor(kind, x, z, s, ry, o = {}) { const r = s / 2, c = Math.cos(ry) * r, n = Math.sin(ry) * r; this.add(kind, new THREE.Vector3(x, o.y ?? 0.015, z), new THREE.Vector3(c, 0, -n), new THREE.Vector3(-n, 0, -c), o); }
  wall(kind, x, y, z, nx, nz, s, tall = 1, o = {}) { const r = s / 2; this.add(kind, new THREE.Vector3(x + nx * 0.012, y, z + nz * 0.012), new THREE.Vector3(nz * r, 0, -nx * r), new THREE.Vector3(0, r * tall, 0), o); }
  build() {
    if (!this.i.length || !decalMat) return null;
    const g = new THREE.BufferGeometry(), A = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', A(this.n, 3)); g.setAttribute('uv', A(this.uv, 2)); g.setAttribute('color', A(this.c, 4)); g.setAttribute('aDec', A(this.d, 2)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, decalMat); m.receiveShadow = true; m.renderOrder = 0.5; m.matrixAutoUpdate = false; return m;
  }
}

// ------------------------------------------------------------------ clutter shapes
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** Collects small generated solids straight into a Batch, without measuring each one. */
class Kit {
  constructor(B) { this.B = B; this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.v = V3(); this.c = new THREE.Color(); this.base = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.l = new THREE.Matrix4(); }
  at(x, y, z, ry, s) { this.base.compose(V3(x, y, z), this.q.setFromEuler(this.e.set(0, ry, 0)), V3(s, s, s)); this.s = s; return this; }
  put(mat, G, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sc = [1, 1, 1]) {
    const M = lib.mats[mat], b = this.B.get(M), t = 1 / M.userData.tile, o = b.n; this.c.set(color);
    this.l.compose(V3(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), V3(...sc)); this.m.multiplyMatrices(this.base, this.l); this.nm.getNormalMatrix(this.m);
    const off = (this.base.elements[12] * 0.37) % 1;
    for (let i = 0; i < G.pos.length; i += 3) {
      const px = G.pos[i], py = G.pos[i + 1], pz = G.pos[i + 2], nx = Math.abs(G.nor[i]), ny = Math.abs(G.nor[i + 1]), nz = Math.abs(G.nor[i + 2]);
      this.v.set(px, py, pz).applyMatrix4(this.m); b.pos.push(this.v.x, this.v.y, this.v.z);
      this.v.set(G.nor[i], G.nor[i + 1], G.nor[i + 2]).applyMatrix3(this.nm).normalize(); b.nor.push(this.v.x, this.v.y, this.v.z);
      b.col.push(this.c.r, this.c.g, this.c.b, 0.7 + 0.3 * Math.min(1, Math.max(0, (y + py * sc[1]) * 4)));
      if (ny > nx && ny > nz) b.uv.push(px * t + off, pz * t); else if (nx > nz) b.uv.push(pz * t + off, -py * t); else b.uv.push(px * t + off, -py * t);
      if (G.edge) b.edge.push(G.edge[i / 3 * 4] * this.s, G.edge[i / 3 * 4 + 1] * this.s, G.edge[i / 3 * 4 + 2] * this.s, G.edge[i / 3 * 4 + 3] * this.s); else b.edge.push(1000, 1000, 1000, 1000);
      b.form.push(0, 0, -0.004, G.wear || 0);
    }
    for (const i of G.idx) b.idx.push(o + i); b.n += G.pos.length / 3; return this;
  }
}
const shapes = new Map();
const shape = (k, f) => { let s = shapes.get(k); if (!s) shapes.set(k, (s = f())); return s; };
const fromG = g => { const r = { pos: Array.from(g.attributes.position.array), nor: Array.from(g.attributes.normal.array), idx: g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i) }; g.dispose(); return r; };
const box = (w, h, d, b = 0.008) => shape(`b${w},${h},${d},${b}`, () => {
  const G = bevelBox(w, h, d, b), H = [w / 2, h / 2, d / 2], per = G.pos.length / 18; G.edge = [];
  for (let i = 0; i < G.pos.length / 3; i++) { const a = ((i / per) | 0) >> 1, [x, y, z] = G.pos.slice(i * 3, i * 3 + 3); const [u, v, hu, hv] = a === 0 ? [z, -y, H[2], H[1]] : a === 1 ? [x, z, H[0], H[2]] : [x, -y, H[0], H[1]]; G.edge.push(u + hu, v + hv, hu - u, hv - v); }
  return G;
});
const lathe = (k, prof, seg = 10) => shape('l' + k, () => fromG(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg)));
const cyl = (r0, r1, h, seg = 7) => shape(`c${r0},${r1},${h},${seg}`, () => fromG(new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0)));
const ball = (seg = 7) => shape('s' + seg, () => fromG(new THREE.SphereGeometry(1, seg, Math.max(3, seg - 2))));
const stone = (k, flat = false) => shape(`r${k}${flat}`, () => {
  const R = rng(k * 7 + 1), g = new THREE.IcosahedronGeometry(1, flat ? 0 : 1), P = g.attributes.position, seen = new Map();
  for (let i = 0; i < P.count; i++) { const key = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(2)).join(); if (!seen.has(key)) seen.set(key, R.range(0.7, 1.2)); const s = seen.get(key); P.setXYZ(i, P.getX(i) * s, P.getY(i) * s, P.getZ(i) * s); }
  g.computeVertexNormals(); return { ...fromG(g), wear: 0.5 };
});
const torus = (r, t) => shape(`t${r},${t}`, () => fromG(new THREE.TorusGeometry(r, t, 5, 14).rotateX(Math.PI / 2)));
const quad = (w, d) => shape(`q${w},${d}`, () => ({ pos: [-w / 2, 0, -d / 2, -w / 2, 0.01, d / 2, w / 2, 0, d / 2, w / 2, 0.015, -d / 2], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], idx: [0, 1, 2, 0, 2, 3] }));

const WOODS = ['#a08870', '#907860', '#806850'], CLOTHS = ['#8a7a60', '#7a6a50', '#9a8a70'], CLAYS = ['#a0603c', '#8a5034', '#b07a50', '#6a5a4a'], SPINES = ['#6a2a20', '#2a3a5a', '#3a4a2a', '#7a5a30', '#4a2a40'];
const POT = [[0, 0], [0.12, 0], [0.2, 0.15], [0.19, 0.28], [0.1, 0.38], [0.12, 0.45], [0.09, 0.45], [0.08, 0.38]];
const URN = [[0, 0], [0.14, 0], [0.1, 0.08], [0.24, 0.35], [0.22, 0.55], [0.1, 0.68], [0.16, 0.8], [0.12, 0.8], [0.08, 0.7]];
const KEG = [[0, 0], [0.2, 0], [0.25, 0.3], [0.2, 0.6], [0, 0.6]];
const SACK = [[0, 0], [0.22, 0.02], [0.26, 0.18], [0.18, 0.38], [0.05, 0.46], [0.09, 0.52], [0, 0.5]];

const MAKE = {
  pebble: (K, R, C) => K.put('rock', stone(R.int(0, 3), true), C.stone, 0, 0.02, 0, 0, 0, 0, [R.range(0.06, 0.14), 0.06, R.range(0.05, 0.11)]),
  shard: (K, R, C) => K.put(C.shardMat, stone(R.int(0, 3), true), C.shard, 0, 0.02, 0, 0.2, 0, 0.1, [0.16, 0.04, 0.08]),
  bud: (K, R) => K.put('shell', lathe('bud', [[0.1, 0], [0.09, 0.05], [0.05, 0.1], [0, 0.11]], 7), R.pick(['#a89880', '#988870', '#b0a088'])),
  bone: (K, R) => { K.put('plain', cyl(0.018, 0.015, 0.36, 5), '#cfc4a8', -0.18, 0.025, 0, 0, 0, -Math.PI / 2); for (const s of [-1, 1]) K.put('plain', ball(5), '#cfc4a8', s * 0.18, 0.028, 0, 0, 0, 0, [0.035, 0.03, 0.045]); },
  twig: (K, R) => { K.put('bark', cyl(0.015, 0.008, 0.5, 4), '#a09080', -0.25, 0.015, 0, 0, 0, -Math.PI / 2); K.put('bark', cyl(0.01, 0.005, 0.2, 4), '#a09080', 0, 0.015, 0, 0, 0.7, -Math.PI / 2); },
  straw: (K, R) => { for (let i = 0; i < 6; i++) K.put('plain', quad(0.22, 0.012), R.pick(['#b09a58', '#9a8448', '#c0aa68']), R.range(-0.25, 0.25), 0.012, R.range(-0.25, 0.25), 0, R() * 3); },
  chipwood: (K, R) => K.put('wood', box(0.16, 0.02, 0.05, 0), R.pick(WOODS), 0, 0.012, 0, 0.1),
  arrow: (K, R) => { K.put('wood', cyl(0.008, 0.008, 0.6, 4), '#c0a080', 0, 0.015, 0, 0, 0, -1.45); K.put('plain', box(0.1, 0.004, 0.04, 0), '#d8d0c0', 0.08, 0.03, 0); },
  paper: (K, R) => K.put('paper', quad(0.21, 0.28), R.pick(['#a89c84', '#988a70', '#b0a690']), 0, 0.012, 0),
  fruit: (K, R) => K.put('plain', ball(6), R.pick(['#a04030', '#c09030', '#708030']), 0, 0.04, 0, 0, 0, 0, [0.045, 0.04, 0.045]),
  shellbit: (K, R) => K.put('shell', lathe('sb', [[0.06, 0], [0.04, 0.03], [0, 0.04]], 6), R.pick(['#d8c8b8', '#c8a090', '#b0a8a0']), 0, 0, 0, 0, 0, 0, [1, 1, 0.7]),
  bead: (K, R) => K.put('crystal', ball(6), R.pick(['#6070a0', '#8060a0', '#508090']), 0, 0.02, 0, 0, 0, 0, [0.025, 0.025, 0.025]),
  mug: (K, R) => { K.put('wood', cyl(0.045, 0.04, 0.12, 8), '#b08860'); K.put('iron', torus(0.046, 0.006), '#ffffff', 0, 0.09, 0); },
  rubble: (K, R, C) => { for (let i = 0; i < 4; i++) { const s = R.range(0.1, 0.26); K.put('rock', stone(R.int(0, 3)), C.stone, R.range(-0.3, 0.3), s * 0.4, R.range(-0.3, 0.3), 0, R() * 6, 0, [s, s * 0.7, s]); } },
  plank: (K, R) => { for (let i = 0; i < 3; i++) K.put('wood', box(1.2, 0.035, 0.16), R.pick(WOODS), R.range(-0.1, 0.1), 0.02 + i * 0.035, R.range(-0.15, 0.15), 0, R.range(-0.5, 0.5), R.range(-0.05, 0.05)); },
  spear: (K, R) => { K.put('wood', cyl(0.018, 0.016, 1.3, 5), '#a08060', 0, -0.1, 0, 0.3); K.put('iron', cyl(0.035, 0.002, 0.25, 4), '#c0c0c0', 0, -0.1 + 1.3 * Math.cos(0.3), 1.3 * Math.sin(0.3), 0.3); },
  shield: (K, R, C) => { K.put('wood', cyl(0.32, 0.32, 0.04, 12), R.pick(WOODS), 0, 0.28, 0, 1.1); K.put('iron', torus(0.32, 0.02), '#ffffff', 0, 0.29, 0.018, 1.1); K.put('plain', cyl(0.2, 0.2, 0.01, 10), C.tint, 0, 0.3, 0.036, 1.1); },
  sack: (K, R) => K.put('cloth', lathe('sack', SACK, 9), R.pick(CLOTHS), 0, 0, 0, R.range(-0.1, 0.1), 0, 0, [1, R.range(0.8, 1.1), 0.85]),
  keg: (K, R) => { K.put('planks', lathe('keg', KEG, 12), R.pick(WOODS)); for (const y of [0.12, 0.48]) K.put('iron', torus(0.222, 0.012), '#ffffff', 0, y, 0); },
  box: (K, R) => { const c = R.pick(WOODS); K.put('planks', box(0.5, 0.4, 0.4, 0.01), c, 0, 0.2, 0); for (const x of [-0.2, 0.2]) K.put('wood', box(0.05, 0.42, 0.42, 0.006), '#806048', x, 0.2, 0); },
  rope: (K, R) => { for (let i = 0; i < 3; i++) K.put('cloth', torus(0.22, 0.028), '#9a8460', R.range(-0.02, 0.02), 0.03 + i * 0.05, R.range(-0.02, 0.02)); K.put('cloth', torus(0.16, 0.028), '#9a8460', 0, 0.03, 0); },
  pot: (K, R) => K.put('plain', lathe('pot', POT, 12), R.pick(CLAYS)),
  urn: (K, R, C) => { K.put('plain', lathe('urn', URN, 14), R.pick(['#2c4a7a', '#7a2a2a', '#c8b898', '#3a6a5a'])); K.put('gold', torus(0.235, 0.012), '#ffffff', 0, 0.42, 0); },
  logs: (K, R) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) K.put('bark', cyl(0.08, 0.08, 0.8, 7), '#b0a090', -0.4, 0.08 + r * 0.14, (i - (2 - r) / 2) * 0.17, 0, R.range(-0.06, 0.06), -Math.PI / 2); },
  stool: (K, R) => { const c = R.pick(WOODS); K.put('wood', cyl(0.18, 0.18, 0.04, 10), c, 0, 0.41, 0); for (let i = 0; i < 3; i++) { const a = i * 2.094; K.put('wood', cyl(0.022, 0.02, 0.43, 5), c, Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16, -Math.sin(a) * 0.15, 0, Math.cos(a) * 0.15); } },
  basket: (K, R) => { K.put('cloth', lathe('bask', [[0, 0], [0.18, 0], [0.25, 0.32], [0.23, 0.32], [0.17, 0.05], [0, 0.05]], 10), '#a08050'); for (let i = 0; i < 5; i++) K.put('plain', ball(6), R.pick(['#a04030', '#c09030', '#708030']), Math.cos(i * 1.3) * 0.1, 0.28, Math.sin(i * 1.3) * 0.1, 0, 0, 0, [0.07, 0.06, 0.07]); },
  fruitpile: (K, R) => { K.put('wood', box(0.6, 0.25, 0.4), '#a08060', 0, 0.125, 0); const c = R.pick(['#a04030', '#c09030', '#708030', '#704060']); for (let i = 0; i < 9; i++) K.put('plain', ball(6), c, ((i % 3) - 1) * 0.16, 0.3 + (i === 4 ? 0.08 : 0), (((i / 3) | 0) - 1) * 0.11, 0, 0, 0, [0.08, 0.07, 0.08]); },
  candelabra: (K, R) => { K.put('gold', lathe('cand', [[0, 0], [0.2, 0], [0.05, 0.1], [0.025, 0.2], [0.025, 1.2], [0.06, 1.25], [0, 1.26]], 8), '#c0a070'); K.put('gold', box(0.5, 0.025, 0.025, 0.005), '#c0a070', 0, 1.2, 0); for (const x of [-0.24, 0, 0.24]) { K.put('plain', cyl(0.025, 0.025, 0.16, 6), '#e8e0c8', x, 1.21, 0); K.put('glow', ball(5), '#ffb060', x, 1.41, 0, 0, 0, 0, [0.02, 0.04, 0.02]); } },
  cushion: (K, R, C) => K.put('cloth', ball(10), C.tint, 0, 0.07, 0, 0, 0, 0, [0.3, 0.08, 0.3]),
  books: (K, R) => { let y = 0; for (let i = 0, n = R.int(3, 6); i < n; i++) { const r = R.range(-0.4, 0.4); K.put('plain', box(0.26, 0.06, 0.19, 0.006), R.pick(SPINES), 0, y + 0.03, 0, 0, r); K.put('paper', box(0.25, 0.044, 0.175, 0), '#d8ccb0', Math.cos(r) * 0.01, y + 0.03, -Math.sin(r) * 0.01, 0, r); y += 0.06; } },
  scrolls: (K, R) => { for (let i = 0; i < 5; i++) K.put('paper', cyl(0.035, 0.035, 0.4, 7), '#d8c8a0', -0.2, 0.035 + (i > 2 ? 0.06 : 0), (i > 2 ? i - 3.5 : i - 1) * 0.075, 0, R.range(-0.1, 0.1), -Math.PI / 2); },
  candles: (K, R) => { K.put('iron', cyl(0.16, 0.18, 0.02, 10), '#ffffff'); for (let i = 0; i < 4; i++) { const h = R.range(0.08, 0.22), x = Math.cos(i * 1.7) * 0.08, z = Math.sin(i * 1.7) * 0.08; K.put('plain', cyl(0.03, 0.028, h, 7), '#e0d4b8', x, 0.02, z); K.put('glow', ball(5), '#ffb060', x, h + 0.05, z, 0, 0, 0, [0.015, 0.03, 0.015]); } },
};
export const CLUTTER_KINDS = Object.keys(MAKE);

/** Onlookers in the stands of an arena, too far off for faces, shifting and cheering. */
export function onlookers(seats, R, amount, tint) {
  const pick = seats.filter(s => R() < amount * (0.85 - s.row * 0.06) * (0.6 + 0.4 * Math.sin(s.seg * 1.7 + 1)));
  if (!pick.length) return null;
  const pos = [], nor = [], col = [], idx = [];
  // `part` tells cloth from skin and hair
  const part = [];
  const add = (g, k, shade = 1) => {
    const o = pos.length / 3, P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); const v = shade * (0.55 + 0.45 * Math.min(1, P.getY(i) / 0.9)); col.push(v, v, v); part.push(k); }
    for (const i of g.index.array) idx.push(o + i); g.dispose();
  };
  const turn = (pts, n = 7) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n);
  add(turn([[0.2, 0], [0.19, 0.3], [0.17, 0.55], [0.22, 0.85], [0.2, 0.95], [0.07, 1.03]]).scale(1.15, 1, 0.7), 0);
  add(turn([[0.06, 1.0], [0.06, 1.1]], 5), 1, 0.8);
  add(new THREE.SphereGeometry(0.12, 7, 5).scale(0.9, 1.1, 1).translate(0, 1.2, 0.01), 1);
  add(new THREE.SphereGeometry(0.132, 7, 4, 0, Math.PI * 2, 0, 1.7).scale(0.92, 1.1, 1.05).rotateX(-0.45).translate(0, 1.22, -0.01), 2);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 5, 1, true).rotateX(-0.5).translate(s * 0.27, 0.7, 0.1), 0, 0.85);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = lib.time;
    sh.vertexShader = 'attribute float part; uniform float uTime;\n' + sh.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vec3 seat = instanceMatrix[3].xyz; float hs = fract(sin(dot(seat.xz, vec2(12.9898, 78.233)))*43758.5453);
        if (part > 1.5) vColor.rgb = color.rgb*mix(vec3(0.02, 0.015, 0.012), vec3(0.25, 0.16, 0.08), step(0.8, hs));
        else if (part > 0.5) vColor.rgb = color.rgb*mix(vec3(0.2, 0.12, 0.08), vec3(0.38, 0.25, 0.18), fract(hs*7.0));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float cheer = step(0.8, fract(hs*13.0 + floor(uTime*0.25 + hs*4.0)*0.37));
        transformed.y += cheer*abs(sin(uTime*7.0 + hs*40.0))*0.08; transformed.x += sin(uTime*1.3 + hs*30.0)*0.03*position.y;`);
  };
  m.customProgramCacheKey = () => 'onlookers';
  const im = new THREE.InstancedMesh(g, m, pick.length), o = new THREE.Object3D(), c = new THREE.Color();
  const coats = ['#3a4660', '#3e4a3a', '#5e3a34', '#6e5a3a', '#4e3a48', '#5a4e40', '#6e6454', '#3a3a40', '#34484a', '#847a6a'];
  pick.forEach((s, i) => {
    o.position.set(s.x + R.range(-0.1, 0.1), s.y - 0.1, s.z + R.range(-0.1, 0.1)); o.rotation.y = s.ry + R.range(-0.4, 0.4); o.scale.setScalar(R.range(0.9, 1.15)); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    c.set(coats[(s.seg * 7 + (R() < 0.5 ? 0 : R.int(0, 10))) % coats.length]); if (tint && s.seg % 5 === 0) c.lerp(tint, 0.5); im.setColorAt(i, c.multiplyScalar(R.range(0.75, 1.15)));
  });
  im.receiveShadow = true; im.frustumCulled = false; return im;
}

/** Footprint of a placed model near the ground. */
function foot(p) {
  if (p.box) return { x: p.x, z: p.z, hx: p.box[0] / 2, hz: p.box[2] / 2, ry: p.ry, k: Math.min(0.65, 0.3 + p.box[1] * 0.3) };
  const M = p.M;
  if (!M.foot) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const top = M.min[1] + Math.min(0.6, M.size[1] * 0.5);
    for (let i = 0; i < M.nv; i++) if (M.pos[i * 3 + 1] < top && M.mat[i] !== 24 && M.mat[i] !== 12) { const x = M.pos[i * 3], z = M.pos[i * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    M.foot = x1 > x0 ? [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2] : [0, 0, 0, 0];
  }
  const [cx, cz, hx, hz] = M.foot, H = M.size[1] * p.sy; if (hx * hz === 0 || H < 0.12) return null;
  const c = Math.cos(p.ry), s = Math.sin(p.ry), lx = cx * p.sx, lz = cz * p.sz, round = /boulder|rock|barrel|pillar|column|tree|well|pool|stalag|chrysalis|planter|brazier|lamp|statue|obelisk|crystals|tower|hut|stump/.test(M.name);
  return { x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, hx: Math.max(0.1, hx * p.sx * 0.92), hz: Math.max(0.1, hz * p.sz * 0.92), ry: p.ry, round, k: Math.min(0.7, 0.35 + H * 0.2) * (/table|cart|stall|bench|tent|bars|fence/.test(M.name) ? 0.7 : 1) };
}

/** Adds decals, clutter and the baked field to a world being built. */
export async function dressWorld(W, B) {
  const L = W.L, D = W.dress = W.dressAs || DRESS[L.env] || DRESS.plains, amount = W.q.clutter;
  await loadDecals();
  const plan = W.noDecor ? { floor: [], wall: [], clutter: [] } : dressPlan(L, amount, W.room, D);
  const dec = W.decals || new Decals(), feet = [];
  const uneven = !!L.def.out && !W.flat && !['plains', 'shadesmar', 'vision', 'ship', 'city', 'market'].includes(L.env);
  const hAt = (x, z) => (uneven ? W.h(x, z) : 0), ok = (x, z) => !W.skipDress?.(x, z);
  const glowK = L.env === 'shadesmar' || L.env === 'depths' ? 1.5 : L.env === 'vision' ? 0.8 : 0;
  for (const f of plan.floor) {
    if (!ok(f.x, f.z) || W.rugs?.some(r => Math.abs(f.x - r[0]) < r[2] + f.s * 0.3 && Math.abs(f.z - r[1]) < r[3] + f.s * 0.3)) continue;
    const o = { h: uneven ? hAt : null, seg: uneven ? 4 : 1, y: uneven ? 0.03 : 0.012 };
    if (glowK && (f.kind === 'sigil' || f.kind.startsWith('glyph'))) Object.assign(o, { tint: W.hue || '#a0b8ff', glow: glowK * 0.6, alpha: 0.7 });
    if (f.kind === 'puddle' && L.env === 'tavern') Object.assign(o, { tint: '#3a1408', alpha: 0.6 });
    dec.floor(f.kind, f.x, f.z, f.s, f.ry, o);
  }
  for (const w of plan.wall) if (!W.skipWall?.(w)) dec.wall(w.kind, w.x, w.y, w.z, w.nx, w.nz, w.s, w.tall);
  for (const f of W.fires) if (f.y < 0.6 && Math.abs(f.x) < 60 && Math.abs(f.z) < 60) dec.floor('scorch', f.x, f.z, 2.6 * f.s, f.x, { h: uneven ? hAt : null, seg: uneven ? 4 : 1, y: uneven ? 0.035 : 0.014 });
  const dm = dec.build(); if (dm) W.add(dm);

  const avg = new THREE.Color().setRGB(...(lib.avg[W.groundTex || D.ground] || [0.5, 0.45, 0.4]), THREE.SRGBColorSpace);
  W.albedo = avg;
  const C = { stone: L.env === 'depths' || L.env === 'battlefield' ? '#8a8480' : '#d8d0c8', shardMat: /shadesmar|depths/.test(L.env) ? 'crystal' : 'rock', shard: /shadesmar|depths/.test(L.env) ? W.hue || '#8090c0' : '#c8c0b8', tint: W.tint ? '#' + W.tint.getHexString() : '#7a3030' };
  const K = new Kit(B);
  for (const c of plan.clutter) {
    if (!ok(c.x, c.z) || W.rugs?.some(r => Math.abs(c.x - r[0]) < r[2] && Math.abs(c.z - r[1]) < r[3])) continue;
    MAKE[c.kind](K.at(c.x, hAt(c.x, c.z) - 0.005, c.z, c.ry, c.s), rng(c.seed), C);
    if (!['pebble', 'shard', 'bud', 'bone', 'twig', 'straw', 'chipwood', 'arrow', 'paper', 'fruit', 'shellbit', 'bead', 'mug'].includes(c.kind)) feet.push({ x: c.x, z: c.z, hx: 0.25 * c.s, hz: 0.25 * c.s, round: true, k: 0.5, soft: 0.4 });
  }
  for (const p of B.placed) { if (p.y > hAt(p.x, p.z) + 0.4 || Math.abs(p.x) > 70 || Math.abs(p.z) > 70) continue; const f = foot(p); if (f) feet.push(f); }
  for (const f of W.feet || []) feet.push(f);

  if (L.env === 'sky') { W.field = null; return; }
  const size = Math.min(140, Math.max(L.hx, L.hz) * 2 + 24), N = W.q.detail > 1 ? 256 : 128;
  const glows = W.lamps.filter(l => l.y < 12).map(l => ({ x: l.x, z: l.z, r: Math.min(14, l.d * 0.6), c: [l.color.r, l.color.g, l.color.b].map(v => v * Math.min(0.8, l.I / 50)) }));
  for (const s of W.beams || []) glows.push({ x: s.b.x, z: s.b.z, r: 5, c: [s.color.r, s.color.g, s.color.b].map((v, i) => v * (0.25 + [avg.r, avg.g, avg.b][i])) });
  const t = new THREE.DataTexture(bakeField(size, N, feet, glows, W.room), N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  W.field = { t, size };
}
