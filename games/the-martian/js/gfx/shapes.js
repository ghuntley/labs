// Geometry helpers: boxes with softened edges, merged batches and contact shadows.
import * as THREE from './three.js';

// A box whose edges carry a small rounded bevel, so that they catch the light. UVs are in metres.
// The `edge` attribute is 1 on the bevel, where paint wears first.
export function bevelBox(w, h, d, r = 0.01, seg = 1) {
  r = Math.min(r, w * 0.3, h * 0.3, d * 0.3);
  const H = [w / 2, h / 2, d / 2], pos = [], nor = [], uv = [], edge = [], idx = [];
  // sample positions along one axis: across the bevel, then the flat span
  const stops = (e) => { const s = []; for (let i = seg; i >= 0; i--) s.push(-(e - r) - r * Math.tan((i / seg) * Math.PI / 4)); for (let i = 0; i <= seg; i++) s.push(e - r + r * Math.tan((i / seg) * Math.PI / 4)); return s; };
  for (let a = 0; a < 3; a++) for (const sg of [1, -1]) {
    // (u, v) axes chosen so that u x v = outward normal
    const [ua, va, us] = a === 0 ? [2, 1, -sg] : a === 1 ? [0, 2, 1] : [0, 1, sg], vs = a === 1 ? -sg : 1;
    const U = stops(H[ua]), V = stops(H[va]), base = pos.length / 3, n = U.length;
    for (const v of V) for (const u of U) {
      const p = [0, 0, 0]; p[a] = sg * H[a]; p[ua] = u * us; p[va] = v * vs;
      const c = p.map((x, i) => Math.max(-(H[i] - r), Math.min(H[i] - r, x))), q = p.map((x, i) => x - c[i]), l = Math.hypot(...q) || 1;
      pos.push(c[0] + (q[0] / l) * r, c[1] + (q[1] / l) * r, c[2] + (q[2] / l) * r); nor.push(q[0] / l, q[1] / l, q[2] / l);
      uv.push(u + H[ua], v + H[va]); edge.push(Math.abs(u) > H[ua] - r + 1e-6 || Math.abs(v) > H[va] - r + 1e-6 ? 1 : 0);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const k = base + j * n + i; idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx);
  return g;
}

// Collects static pieces that share a material and emits one mesh each.
export class Batch {
  constructor() { this.parts = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(geo.applyMatrix4(m));
    return this;
  }
  box(mat, w, h, d, x, y, z, ry = 0, r = 0.008) { return this.add(bevelBox(w, h, d, r), mat, x, y, z, ry); }
  build(parent, { cast = true } = {}) {
    const out = [];
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(merge(list), mat); mesh.castShadow = cast; mesh.receiveShadow = true; parent.add(mesh); out.push(mesh);
      for (const g of list) g.dispose();
    }
    this.parts.clear(); return out;
  }
}

export function merge(list) {
  const names = ['position', 'normal', 'uv', 'edge'].filter((k) => list.every((g) => g.attributes[k]) || k === 'edge');
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = new (nv > 65535 ? Uint32Array : Uint16Array)(ni);
  for (const k of names) {
    const size = k === 'uv' ? 2 : k === 'edge' ? 1 : 3, arr = new Float32Array(nv * size); let o = 0;
    for (const g of list) { const a = g.attributes[k]; if (a) arr.set(a.array, o); o += g.attributes.position.count * size; }
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  let o = 0, b = 0;
  for (const g of list) { const c = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) idx[o++] = g.index.array[i] + b; else for (let i = 0; i < c; i++) idx[o++] = i + b; b += c; }
  out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere();
  return out;
}

// Soft darkening on the ground beneath a figure or vehicle. Works at every quality level.
let blobMat = null;
export function blob(w, d, k = 0.5) {
  if (!blobMat) {
    blobMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uK; varying vec2 vU; void main(){ float r = length(vU); float a = (1.0 - smoothstep(0.15, 1.0, r)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * uK); }',
      uniforms: { uK: { value: 0.5 } },
    });
    blobMat.userData.geo = new THREE.PlaneGeometry(1, 1, 4, 4).rotateX(-Math.PI / 2); blobMat.userData.geo.userData.shared = true;
  }
  const m = blobMat.clone(); m.uniforms.uK.value = k;
  const mesh = new THREE.Mesh(blobMat.userData.geo, m); mesh.scale.set(w, 1, d); mesh.renderOrder = 1; mesh.userData.k = k;
  return mesh;
}
