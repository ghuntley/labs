// Draws what scatter.js plans: small clutter, decals and the soft shade where things meet the ground.
// Also finds the windows of a room so daylight can fall through them in shafts.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, U } from './materials.js';
import { solids, chamferBox } from './relief.js';
import { plan, occupancy, kindOf } from './scatter.js';
import { rng } from '../util.js';

// ---------------------------------------------------------------- shapes
class Shape {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.i = []; this.r = rng(seed); this.m = new THREE.Matrix4(); }
  add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = [1, 1, 1]) {
    const P = g.attributes ? g.attributes.position.array : g.pos, N = g.attributes ? g.attributes.normal.array : g.nrm, I = g.attributes ? (g.index ? g.index.array : Array.from({ length: P.length / 3 }, (_, i) => i)) : g.idx;
    this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(...s));
    const nm = new THREE.Matrix3().getNormalMatrix(this.m), v = new THREE.Vector3(), c = new THREE.Color(color), o = this.p.length / 3;
    for (let i = 0; i < P.length; i += 3) {
      v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(this.m); this.p.push(v.x, v.y, v.z);
      const ao = 0.55 + 0.45 * Math.min(1, Math.max(0, v.y) / 0.25);
      v.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(c.r, c.g, c.b, ao);
    }
    for (let i = 0; i < I.length; i++) this.i.push(I[i] + o);
    g.dispose?.();
    return this;
  }
  box(c, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(chamferBox(w, h, d, Math.min(0.012, Math.min(w, h, d) * 0.2)), c, x, y + h / 2, z, rx, ry, rz); }
  lathe(c, prof, n = 10, x = 0, y = 0, z = 0, rx = 0, rz = 0) { return this.add(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), n), c, x, y, z, rx, 0, rz); }
  rod(c, r, len, x, y, z, ry = 0, tilt = 0, n = 5, r2 = r) { return this.add(new THREE.CylinderGeometry(r2, r, len, n, 1), c, x, y, z, 0, ry, Math.PI / 2 + tilt); }
  lump(c, r, s, x = 0, y = 0, z = 0, rough = 0.3, detail = 0, flat = true) {
    const g = new THREE.IcosahedronGeometry(r, detail); const P = g.attributes.position, seen = new Map(), R = this.r;
    for (let i = 0; i < P.count; i++) {
      const k = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
      if (!seen.has(k)) seen.set(k, 1 + (R() - 0.5) * 2 * rough);
      const f = seen.get(k); P.setXYZ(i, P.getX(i) * f, Math.max(P.getY(i) * f, -r * 0.3), P.getZ(i) * f);
    }
    g.computeVertexNormals();
    if (!flat) { // soften: lean normals outward
      const N = g.attributes.normal, v = new THREE.Vector3();
      for (let i = 0; i < P.count; i++) { v.set(P.getX(i), P.getY(i) + r * 0.3, P.getZ(i)).normalize(); N.setXYZ(i, v.x, v.y, v.z); }
    }
    return this.add(g, c, x, y, z, 0, R() * 6, 0, s);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4)); g.setIndex(this.i);
    return g;
  }
}

const WOOD = 0x6a4c34, DARKW = 0x4a3424, CLAY = 0x8a5a40, IRON = 0x34363a, SNOWC = 0xdfe6f0;
const each = (n, f) => { for (let i = 0; i < n; i++) f(i); };
// name: [roughness, metalness, build]
const SHAPES = {
  pebble: [0.85, 0, s => { s.lump(0x77736e, 0.07, [1.3, 0.7, 1]); s.lump(0x66625e, 0.04, [1, 0.7, 1.2], 0.14, 0, 0.05); }],
  stone: [0.9, 0, s => { s.lump(0x6e6a66, 0.4, [1.3, 0.8, 1], 0, 0.05, 0, 0.25, 1); s.lump(0x625e5a, 0.18, [1, 0.8, 1], 0.5, 0, 0.2); }],
  cinder: [0.95, 0, s => { s.lump(0x2a2624, 0.08, [1.2, 0.7, 1], 0, 0, 0, 0.4); s.lump(0x3a302a, 0.05, [1, 0.8, 1], -0.13, 0, 0.08, 0.4); }],
  char: [0.95, 0, s => { s.box(0x1e1a18, 0.7, 0.07, 0.12, 0, 0, 0, 0.3); s.box(0x2a221e, 0.5, 0.06, 0.1, 0.1, 0.04, 0.1, 1.4, 0, 0.15); }],
  chip: [0.9, 0, s => each(4, i => s.box(i % 2 ? 0x9a7a58 : 0x7a5c40, 0.12, 0.015, 0.035, s.r.range(-0.15, 0.15), 0, s.r.range(-0.15, 0.15), s.r() * 3))],
  straw: [1, 0, s => each(9, () => s.box(0xb89a58, 0.22, 0.008, 0.012, s.r.range(-0.2, 0.2), 0.005, s.r.range(-0.2, 0.2), s.r() * 3, 0, s.r.range(-0.1, 0.1)))],
  twig: [0.95, 0, s => { s.rod(DARKW, 0.014, 0.5, 0, 0.015, 0, 0, 0, 4, 0.008); s.rod(DARKW, 0.008, 0.22, 0.08, 0.02, 0.08, -0.7, 0.05, 3); }],
  branch: [0.95, 0, s => { s.rod(0x4e3a2a, 0.06, 1.8, 0, 0.06, 0, 0, 0.03, 6, 0.03); each(4, i => s.rod(0x4e3a2a, 0.02, 0.6, -0.4 + i * 0.35, 0.1, i % 2 ? 0.22 : -0.22, i % 2 ? -0.8 : 0.8, 0.15, 4, 0.008)); }],
  cone: [0.9, 0, s => { s.lump(0x5a3e28, 0.035, [1.6, 1, 1], 0, 0.02); s.lump(0x4e3622, 0.03, [1.6, 1, 1], 0.1, 0.02, 0.07); }],
  tuft: [0.9, 0, s => each(7, i => { const a = i * 0.9; s.add(new THREE.ConeGeometry(0.018, 0.22, 3, 1, true).translate(0, 0.11, 0), i % 2 ? 0x6a6a34 : 0x56602c, Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); })],
  paper: [0.9, 0, s => { s.box(0xc8c2b4, 0.21, 0.006, 0.28, 0, 0.004, 0, 0.4, 0.03); s.lump(0xb8b2a4, 0.04, [1, 0.8, 1], 0.25, 0.03, 0.1, 0.4); }],
  scrap: [0.5, 0.7, s => { s.box(0x6a6e72, 0.16, 0.02, 0.06, 0, 0, 0, 0.5); s.rod(0x55585c, 0.02, 0.14, 0.15, 0.02, 0.1, 1.2, 0, 6); s.box(0x7a5a44, 0.08, 0.03, 0.08, -0.12, 0, 0.12, 1); }],
  lump: [0.8, 0, s => { s.lump(SNOWC, 0.12, [1.3, 0.6, 1], 0, 0, 0, 0.25, 1, false); s.lump(SNOWC, 0.07, [1, 0.7, 1], 0.22, 0, 0.1, 0.3); }],
  shard: [0.25, 0, s => { s.lump(0x9cc0d8, 0.08, [1.5, 0.5, 0.8], 0, 0.01, 0, 0.45); s.lump(0xb0cce0, 0.05, [1.2, 0.6, 1], -0.15, 0, 0.1, 0.45); }],
  bank: [0.85, 0, s => s.lump(SNOWC, 0.8, [1.6, 0.4, 1], 0, -0.05, 0, 0.15, 2, false)],
  slab: [0.3, 0, s => { s.box(0x8ab0cc, 0.9, 0.18, 0.7, 0, 0.05, 0, 0.3, 0.35, 0.2); s.box(0xa8c4d8, 0.5, 0.14, 0.4, 0.6, 0, 0.3, 1.2, -0.2, 0.1); }],
  stump: [0.95, 0, s => { s.lathe(0x4a3a2c, [[0.36, -0.05], [0.26, 0.12], [0.24, 0.4], [0.22, 0.42]], 9); s.lathe(0x9a8060, [[0.22, 0.42], [0, 0.42]], 9); }],
  pot: [0.6, 0, s => s.lathe(CLAY, [[0, 0], [0.13, 0], [0.2, 0.12], [0.22, 0.25], [0.17, 0.38], [0.11, 0.43], [0.13, 0.47], [0.1, 0.47], [0.09, 0.4], [0, 0.38]], 12)],
  urn: [0.4, 0.6, s => s.lathe(0x8a6a3a, [[0, 0], [0.16, 0], [0.16, 0.04], [0.08, 0.1], [0.1, 0.2], [0.24, 0.45], [0.22, 0.6], [0.12, 0.72], [0.16, 0.8], [0.13, 0.8], [0, 0.7]], 14)],
  jug: [0.35, 0, s => { s.lathe(0x5a6a70, [[0, 0], [0.09, 0], [0.14, 0.12], [0.12, 0.24], [0.06, 0.32], [0.07, 0.38], [0, 0.34]], 12); s.lathe(0x7a4a34, [[0, 0], [0.07, 0], [0.1, 0.1], [0.05, 0.22], [0.06, 0.26], [0, 0.24]], 10, 0.24, 0, 0.05); }],
  bucket: [0.85, 0, s => { s.lathe(WOOD, [[0, 0], [0.14, 0], [0.18, 0.32], [0.16, 0.32], [0.13, 0.04], [0, 0.04]], 12); each(2, i => s.lathe(IRON, [[0.152 + i * 0.022, 0.07 + i * 0.17], [0.158 + i * 0.022, 0.1 + i * 0.17]], 12)); s.add(new THREE.TorusGeometry(0.17, 0.008, 4, 10, Math.PI), IRON, 0, 0.31, 0, 0.5); }],
  basket: [1, 0, s => { s.lathe(0x9a7c50, [[0, 0], [0.16, 0], [0.22, 0.1], [0.25, 0.3], [0.26, 0.32], [0.23, 0.32], [0.2, 0.1], [0, 0.05]], 12); each(4, i => s.lump(i % 2 ? 0x8a6a3a : 0x7a3a2a, 0.08, [1, 0.9, 1], Math.cos(i * 1.6) * 0.1, 0.24, Math.sin(i * 1.6) * 0.1, 0.1, 1, false)); }],
  box: [0.85, 0, s => { s.box(0x7a5e44, 0.5, 0.4, 0.4, 0, 0, 0); each(2, i => s.box(DARKW, 0.05, 0.42, 0.42, i ? 0.18 : -0.18, -0.005, 0)); s.box(0x6e5440, 0.32, 0.24, 0.28, 0.04, 0.4, 0, 0.4); }],
  case: [0.5, 0, s => { s.box(0x4a3024, 0.5, 0.34, 0.18, 0, 0, 0); s.box(0x8a7040, 0.12, 0.03, 0.03, 0, 0.34, 0); }],
  sack: [1, 0, s => { s.lump(0x9a8a6c, 0.26, [1, 1.15, 0.85], 0, 0.2, 0, 0.12, 2, false); s.lathe(0x8a7a5e, [[0.08, 0.44], [0.04, 0.5], [0.08, 0.57], [0, 0.56]], 7); }],
  logs: [0.95, 0, s => { for (const [n, y] of [[4, 0], [3, 1], [2, 2]]) each(n, i => { const z = (i - (n - 1) / 2) * 0.15; s.rod(0x4e3c2e, 0.075, 0.6, s.r.range(-0.03, 0.03), 0.075 + y * 0.13, z, 0, 0, 7); s.rod(0xa08060, 0.062, 0.615, 0, 0.075 + y * 0.13, z, 0, 0, 7); }); }],
  books: [0.7, 0, s => each(5, i => s.box([0x6a2a20, 0x3a4a30, 0x4a3a28, 0x2a3448, 0x7a6040][i], 0.26 - i * 0.015, 0.055, 0.19, s.r.range(-0.02, 0.02), i * 0.056, 0, s.r.range(-0.3, 0.3)))],
  bin: [0.5, 0.6, s => { s.lathe(0x5c6468, [[0, 0], [0.22, 0], [0.26, 0.7], [0.27, 0.72], [0, 0.72]], 12); s.lathe(0x4a5256, [[0.28, 0.71], [0.28, 0.75], [0.1, 0.8], [0, 0.8]], 12); }],
  drum: [0.55, 0.5, s => { s.lathe(0x6a4a3a, [[0, 0], [0.28, 0], [0.29, 0.02], [0.29, 0.86], [0.28, 0.88], [0, 0.87]], 14); each(2, i => s.lathe(0x4a3a32, [[0.29, 0.28 + i * 0.3], [0.305, 0.3 + i * 0.3], [0.29, 0.32 + i * 0.3]], 14)); }],
  pipe: [0.5, 0.6, s => each(3, i => s.rod(0x5a5e62, 0.07, 1.4, 0, i === 2 ? 0.19 : 0.07, i === 2 ? 0 : i * 0.15 - 0.075, 0, 0, 8))],
};
const LOW = new Set(['pebble', 'cinder', 'chip', 'straw', 'twig', 'cone', 'tuft', 'paper', 'scrap', 'lump', 'shard']);
const geos = new Map(), mats = new Map();
function shape(k) { if (!geos.has(k)) { const s = new Shape(k.length * 31 + k.charCodeAt(0)); SHAPES[k][2](s); geos.set(k, s.build()); } return geos.get(k); }
function stuff(k, indoor) {
  const [r, m] = SHAPES[k], snowy = k === 'lump' || k === 'bank', key = `${r}|${m}|${indoor}|${snowy}`;
  if (!mats.has(key)) mats.set(key, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: m }), 'clutter' + (indoor ? 'i' : '') + (snowy ? 's' : ''), {
    color: `vec3 cn = texture2D(uNoise, vW.xz * 1.3 + vW.y * 1.7).rgb; diffuseColor.rgb *= .75 + .5 * cn.r;
      ${indoor || snowy ? '' : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82,.86,.92), smoothstep(.5, .9, normalize(vWN).y + (cn.g - .5) * .4) * min(uSnow, 1.) * .8);'}`,
    rough: 'roughnessFactor += (cn.g - .5) * .3;',
    normal: 'normal = normalize(normal + (cn - .5) * .35);',
    light: indoor ? 'reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * .6 + diffuseColor.rgb * uLoose * 1.2 * vAO;' : snowy ? 'reflectedLight.indirectDiffuse += diffuseColor.rgb * uAmb * vec3(.1,.16,.25);' : '',
  }));
  return mats.get(key);
}

// ---------------------------------------------------------------- multiply blending shared by decals and shade
const MULT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };

function decalMesh(list, map, H) {
  const P = [], T = [], A = [], I = [];
  for (const d of list) {
    const o = P.length / 3, n = d.wall ? 1 : Math.min(6, Math.max(1, Math.ceil(Math.max(d.w, d.h) / 1.2))), c = Math.cos(d.ry), s = Math.sin(d.ry);
    const cu = (d.c % 4) / 4, cv = 1 - ((d.c >> 2) + 1) / 4;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / n, a = (u - 0.5) * d.w, b = (v - 0.5) * d.h;
      if (d.wall) { const l = (d.lean || 0) * b; P.push(d.x + c * a - s * l, d.y + b, d.z - s * a - c * l); }
      else { const x = d.x + c * a - s * b, z = d.z - s * a - c * b; P.push(x, H(x, z) + 0.03, z); }
      T.push(cu + (0.01 + u * 0.98) / 4, cv + (0.01 + v * 0.98) / 4); A.push(d.a);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = o + j * (n + 1) + i; I.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('al', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MULT, side: THREE.DoubleSide, uniforms: { map: { value: map } },
    vertexShader: 'attribute float al; varying vec2 vU; varying float vA; void main(){ vU=uv; vec4 mv=viewMatrix*vec4(position,1.); vA=al*(1.-smoothstep(45.,80.,-mv.z)); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vU; varying float vA; void main(){ vec3 c=texture2D(map,vU).rgb-128./255.; gl_FragColor=vec4(.5+c*vA,1.); }' }));
  m.renderOrder = 1; m.userData.own = m.userData.ownMat = true;
  return m;
}

// Soft pools of shade. One instanced quad each; `set` moves them for things that walk.
export class Shades {
  constructor(parent, max, strength = 1) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    const q = [], idx = [], n = 4;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) q.push(i / n * 2 - 1, 0, j / n * 2 - 1);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * (n + 1) + i; idx.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(idx);
    const mk = name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.A = mk('ia'); this.B = mk('ib'); this.C = mk('ic'); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MULT, side: THREE.DoubleSide, uniforms: { uK: { value: strength }, uPit: U.uPit },
      vertexShader: `attribute vec4 ia, ib, ic; varying vec2 vQ; varying vec3 vS; varying vec2 vW2;
        void main(){ vQ=position.xz; vS=vec3(ib.y, ib.z, ib.w); float c=cos(ia.w), s=sin(ia.w);
          vec2 l=position.xz*vec2(ib.x, ic.x)*.5; vec2 o=vec2(l.x*c+l.y*s, -l.x*s+l.y*c);
          vec3 p=ia.xyz+vec3(o.x, dot(o, ic.yz)+.04, o.y); vW2=p.xz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uK; uniform vec4 uPit; varying vec2 vQ; varying vec3 vS; varying vec2 vW2;
        void main(){ if (uPit.z>0. && length((vW2-uPit.xy)/uPit.zw)<1.2) discard;
          vec2 q=abs(vQ); float r=mix(length(vQ), sqrt(sqrt(q.x*q.x*q.x*q.x+q.y*q.y*q.y*q.y)), vS.y);
          float a=1.-smoothstep(vS.z,1.,r); a*=a;
          gl_FragColor=vec4(vec3(.5*(1.-a*vS.x*uK)),1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.userData.own = this.mesh.userData.ownMat = true;
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  // gx, gz: slope of the ground beneath
  add(x, y, z, w, d, ry, a, box = 0, core = 0.2, gx = 0, gz = 0) {
    if (this.n >= this.max) return; const o = this.n++ * 4;
    this.A.array[o] = x; this.A.array[o + 1] = y; this.A.array[o + 2] = z; this.A.array[o + 3] = ry;
    this.B.array[o] = w; this.B.array[o + 1] = a; this.B.array[o + 2] = box; this.B.array[o + 3] = core;
    this.C.array[o] = d; this.C.array[o + 1] = gx; this.C.array[o + 2] = gz;
  }
  end() { this.g.instanceCount = this.n; for (const a of [this.A, this.B, this.C]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, this.n * 4)); a.needsUpdate = true; } }
}

const raw = md => md.parts.filter(p => !/^(leaf|glow|pane|glass|banner)$/.test(p.name)).map(p => ({ pos: p.geo.attributes.position.array, idx: p.geo.index.array }));
const probes = new WeakMap();
const probeOf = md => { if (!probes.has(md)) probes.set(md, solids(raw(md))); return probes.get(md); };

// Window openings of a room: [{ c: centre, n: inward normal, w, h, color }].
export function windows(md) {
  const out = [];
  for (const p of md.parts) {
    if (p.name !== 'pane') continue;
    const P = p.geo.attributes.position.array, C = p.geo.attributes.color.array, I = p.geo.index.array;
    for (let t = 0; t + 5 < I.length; t += 6) {
      const b = new THREE.Box3(), v = new THREE.Vector3();
      for (let k = 0; k < 6; k++) b.expandByPoint(v.fromArray(P, I[t + k] * 3));
      const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
      const n = s.x < s.z ? new THREE.Vector3(-Math.sign(c.x), 0, 0) : new THREE.Vector3(0, 0, -Math.sign(c.z));
      out.push({ c, n, w: Math.max(s.x, s.z), h: s.y, color: new THREE.Color().fromArray(C, I[t] * 4) });
    }
  }
  return out;
}

// The sheared box of lit air falling from a window, for the volumetric pass in post.js.
export function beam(win, k = 1) {
  const side = new THREE.Vector3(-win.n.z, 0, win.n.x), dir = win.n.clone().addScaledVector(side, 0.3).setY(-1.05).normalize();
  const len = Math.min(9, (win.c.y + win.h * 0.3) / -dir.y);
  const M = new THREE.Matrix4().makeBasis(side.multiplyScalar(win.w * 0.5), new THREE.Vector3(0, win.h * 0.5, 0), dir.multiplyScalar(len)).setPosition(win.c);
  const c = win.color.clone(), peak = Math.max(c.r, c.g, c.b, 0.05);
  return { inv: M.invert(), color: c.multiplyScalar(0.32 * k / Math.sqrt(peak) / Math.sqrt(Math.max(0.6, win.w * win.h))) };
}

// Furnish a built stage. Returns the plan for inspection.
export async function dress(root, L, lib, q, look) {
  if (!q.clutter || !kindOf(L)) return null;
  const map = await tex('tex/decals.webp', { srgb: false, repeat: false });
  let busy = null;
  if (L.indoor) { const md = lib[L.items[0].m]; busy = occupancy(raw(md), L.room.room[0], L.room.room[1]); }
  const P = plan(L, lib, { density: q.clutter, hits: n => probeOf(lib[n]), busy });
  const H = L.indoor ? (x, z) => L.floorAt(x, z) : L.surface || L.height;
  if (P.decals.length) root.add(decalMesh(P.decals, map, H));
  // grouped by kind and stretch of ground so distant clutter can be skipped
  const groups = new Map();
  for (const p of P.props) { const k = p.k + '|' + Math.floor(p.x / 60) + ',' + Math.floor(p.z / 60); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  const chunks = [];
  for (const list of groups.values()) {
    const k = list[0].k, im = new THREE.InstancedMesh(shape(k), stuff(k, L.indoor), list.length);
    list.forEach((p, i) => { M.compose(V.set(p.x, p.y, p.z), Q.setFromAxisAngle(up, p.ry), S.setScalar(p.s)); im.setMatrixAt(i, M); im.setColorAt(i, C.setScalar(0.8 + p.v * 0.35)); });
    im.receiveShadow = true; im.castShadow = !LOW.has(k) && q.tier >= 3 && !L.indoor;
    im.computeBoundingSphere(); root.add(im); chunks.push({ im, far: LOW.has(k) ? 70 : 140 });
  }
  if (P.shades.length) {
    const sh = new Shades(root, P.shades.length, L.indoor ? 0.8 : look.noShadow ? 0.5 : 0.9);
    for (const s of P.shades) {
      const e = Math.max(0.5, Math.min(s.w, s.d) / 2), y = L.indoor ? s.y : H(s.x, s.z);
      const gx = L.indoor ? 0 : (H(s.x + e, s.z) - H(s.x - e, s.z)) / (2 * e), gz = L.indoor ? 0 : (H(s.x, s.z + e) - H(s.x, s.z - e)) / (2 * e);
      sh.add(s.x, y, s.z, s.w, s.d, s.ry, s.a, s.box ? 1 : 0, s.box ? 0.6 : 0.3, gx, gz);
    }
    sh.end();
  }
  P.update = cam => { for (const c of chunks) { const b = c.im.boundingSphere; c.im.visible = b.center.distanceTo(cam) - b.radius < c.far; } };
  return P;
}
