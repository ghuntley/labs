// Blender-made vehicles and props. One material reads per-vertex finish.
import * as THREE from './three.js';
import { loadPack } from './assets.js';
import { patch, shared } from './mats.js';

export const GROUPS = {
  cars: 'pizza sedan cop taxi olds van pickup ngvan suv coupe',
  traffic: 'sedan_lo cop_lo taxi_lo van_lo pickup_lo suv_lo coupe_lo semi flatbed bago',
  bikes: 'bike metabike chopper plank rathing',
  props: 'katana waki sheath rebar knife razor spear harpoon machete bat pistol rifle loogie reason pizzabox case card scroll tablet vial poon guitar computer',
  air: 'chinook heli gunship jet airliner',
  boats: 'yacht kowloon zodiac liferaft speedboat kayak trawler sampan junk houseboat shanty sub',
  ships: 'carrier freighter tanker turret',
  street: 'barrier cone barrel crate dumpster hydrant lamp container hutch desk chair table rtable stool sofa bed tent sandbags terminal amp dummy egg drone monorail',
};
const GROUP_OF = {}; for (const g in GROUPS) for (const n of GROUPS[g].split(' ')) GROUP_OF[n] = g;
export const MODELS = {};
const jobs = {};
export const hasModel = n => !!GROUP_OF[n];

const srgb = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function build(pk) {
  const mats = pk.meta.mats.map(([r, g, b, ro, me, em, pa]) => [srgb(r), srgb(g), srgb(b), ro, me, em, pa]);
  for (const [name, M] of Object.entries(pk.meta.models)) {
    const def = { name, lo: M.lo, hi: M.hi, marks: M.marks, parts: {}, size: M.hi.map((h, i) => h - M.lo[i]) };
    const all = { p: [], n: [], c: [], s: [], i: [], k: 0 };
    for (const [pn, P] of Object.entries(M.parts)) {
      const n = P.nv, q = pk.u16(P.p), N = pk.i8(P.n), mi = pk.u8(P.m), ao = pk.u8(P.o);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), c = new Float32Array(n * 4), s = new Float32Array(n * 4);
      for (let k = 0; k < 3; k++) {
        let a = 0; const sc = (M.hi[k] - M.lo[k]) / 65535;
        for (let i = 0; i < n; i++) { a = (a + q[k * n + i]) & 65535; pos[i * 3 + k] = M.lo[k] + a * sc; nor[i * 3 + k] = N[i * 3 + k] / 127; }
      }
      for (let i = 0; i < n; i++) {
        const m = mats[mi[i]];
        c.set([m[0], m[1], m[2], m[6]], i * 4); s.set([m[3], m[4], m[5], m[5] > 0.3 ? 1 : ao[i] / 255], i * 4);
      }
      const idx = (n < 65536 ? pk.u16(P.i) : pk.u32(P.i)).slice();
      all.p.push(pos); all.n.push(nor); all.c.push(c); all.s.push(s); all.i.push([idx, all.k]); all.k += n;
      const local = pos.slice(); for (let i = 0; i < n * 3; i++) local[i] -= P.piv[i % 3];
      def.parts[pn] = { piv: P.piv, g: geometry(local, nor, c, s, idx) };
    }
    const cat = (arr, w) => { const o = new Float32Array(all.k * w); let k = 0; for (const a of arr) { o.set(a, k); k += a.length; } return o; };
    const I = new Uint32Array(all.i.reduce((t, [a]) => t + a.length, 0)); let k = 0;
    for (const [a, o] of all.i) for (let i = 0; i < a.length; i++) I[k++] = a[i] + o;
    def.g = geometry(cat(all.p, 3), cat(all.n, 3), cat(all.c, 4), cat(all.s, 4), I);
    MODELS[name] = def;
  }
}
function geometry(p, n, c, s, i) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 4)); g.setAttribute('aSurf', new THREE.BufferAttribute(s, 4));
  g.setIndex(new THREE.BufferAttribute(i, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.shared = true;
  return g;
}
export function loadModels(names) {
  const gs = new Set(); for (const n of names) { const g = GROUPS[n] ? n : GROUP_OF[n]; if (g) gs.add(g); }
  return Promise.all([...gs].map(g => jobs[g] ||= loadPack(`models/${g}.bin`, false).then(build).catch(e => { delete jobs[g]; throw e; })));
}

function modelMat(inst, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  return patch(m, 'model', {
    key: inst ? 'i' : 's', u,
    vpars: 'attribute vec4 aCol; attribute vec4 aSurf; varying vec4 vC; varying vec4 vS; varying vec3 vO;\n' + (inst ? 'attribute vec4 aPaint; varying vec4 vPaint;\n' : ''),
    vmain: 'vC = aCol; vS = aSurf; vO = position;' + (inst ? 'vPaint = aPaint;' : ''),
    fpars: 'varying vec4 vC; varying vec4 vS; varying vec3 vO; uniform vec4 uGlow;' + (inst ? 'varying vec4 vPaint;\n#define PAINT vPaint\n' : 'uniform vec4 uPaint;\n#define PAINT uPaint\n'),
    frag: [
      ['#include <color_fragment>', `vec3 base = mix(vC.rgb, vC.rgb * PAINT.rgb, vC.a);
        float grime = texture2D(tNoise, vO.xz * 0.37 + vO.y * 0.21).g;
        diffuseColor.rgb = base * (0.9 + grime * 0.2) * mix(0.35, 1.0, vS.a);`],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vS.x + (grime - 0.5) * 0.12 * uGlow.z, 0.04, 1.0);'],
      ['#include <metalnessmap_fragment>', 'float metalnessFactor = vS.y;'],
      ['#include <emissivemap_fragment>', `float isTail = step(vC.g * 4.0, vC.r) * step(0.7, vS.z) * step(vS.z, 0.9);
        totalEmissiveRadiance += base * vS.z * uGlow.x * mix(1.0, PAINT.a, isTail) + vec3(uGlow.y) * (0.4 + 0.6 * vS.a);`],
      ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vS.a; reflectedLight.indirectSpecular *= mix(0.3, 1.0, vS.a); reflectedLight.directDiffuse *= mix(0.6, 1.0, vS.a);'],
    ],
  });
}
export const GLOW = { value: new THREE.Vector4(4, 0, 1, 0) };

// A movable instance with separate parts. paint tints paintable surfaces.
export function model(name, paint = 0x808080, { shadow = true, own = false } = {}) {
  const def = MODELS[name]; if (!def) throw new Error('model not loaded: ' + name);
  const c = new THREE.Color(paint);
  const make = () => modelMat(false, { uPaint: { value: new THREE.Vector4(c.r, c.g, c.b, 1) }, uGlow: own ? { value: GLOW.value.clone() } : GLOW });
  const mat = own ? make() : shared('model' + c.getHex(), make);
  const root = new THREE.Group(); root.userData.def = def; root.userData.parts = {}; root.userData.mat = mat;
  for (const [pn, P] of Object.entries(def.parts)) {
    const mesh = new THREE.Mesh(P.g, mat); mesh.position.set(...P.piv); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.name = pn;
    root.add(mesh); root.userData.parts[pn] = mesh;
  }
  return root;
}

// Many copies of one model.
export class Fleet {
  constructor(name, max, { shadow = true } = {}) {
    const def = this.def = MODELS[name]; if (!def) throw new Error('model not loaded: ' + name);
    const g = new THREE.BufferGeometry(); g.index = def.g.index; g.boundingSphere = def.g.boundingSphere;
    for (const k in def.g.attributes) g.setAttribute(k, def.g.attributes[k]);
    this.paint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aPaint', this.paint);
    this.mesh = new THREE.InstancedMesh(g, shared('fleet', () => modelMat(true, { uGlow: GLOW })), max);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.max = max; this.n = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.c = new THREE.Color();
  }
  begin() { this.n = 0; }
  add(x, y, z, ry = 0, color = 0x808080, s = 1, rx = 0, rz = 0, brake = 1) {
    if (this.n >= this.max) return;
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.s.setScalar(s));
    this.mesh.setMatrixAt(this.n, this.m);
    const c = color.isColor ? color : this.c.set(color);
    this.paint.setXYZW(this.n++, c.r, c.g, c.b, brake);
  }
  end() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.paint.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); }
}
