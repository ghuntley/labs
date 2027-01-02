// Thin wrappers over render targets, full-screen passes and buffers.
import * as THREE from '../three.gpu.js';
import { Fn, uniform, renderGroup, texture, storage, vec4, uv } from '../tsl.js';

export const frameU = v => uniform(v).setGroup(renderGroup);
export const u1 = v => frameU(v), u2 = (x = 0, y = 0) => frameU(new THREE.Vector2(x, y)), u3 = (x = 0, y = 0, z = 0) => frameU(new THREE.Vector3(x, y, z));
export const u4 = (x = 0, y = 0, z = 0, w = 0) => frameU(new THREE.Vector4(x, y, z, w)), um = () => frameU(new THREE.Matrix4());

export function target(w, h, { type = THREE.HalfFloatType, format = THREE.RGBAFormat, depth = false, count = 1, filter = THREE.LinearFilter, mips = false, name = 'kit' } = {}) {
  const rt = new THREE.RenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type, format, depthBuffer: !!depth, count, minFilter: mips ? THREE.LinearMipmapLinearFilter : filter, magFilter: filter, generateMipmaps: mips });
  rt.textures.forEach((t, i) => { t.name = i ? `${name}${i}` : name; });
  if (depth) { rt.depthTexture = new THREE.DepthTexture(rt.width, rt.height); rt.depthTexture.name = name + ' depth'; }
  return rt;
}

const quad = new THREE.QuadMesh(new THREE.NodeMaterial());
// A full-screen pass. build(uv) returns a vec4 (or vec3) node.
export class Pass {
  constructor(name, build, { blending } = {}) {
    this.material = new THREE.NodeMaterial(); this.material.name = name;
    this.material.fragmentNode = Fn(() => { const o = build(uv()); return o.isOutputStructNode ? o : vec4(o); })();
    this.material.depthTest = this.material.depthWrite = false;
    if (blending) Object.assign(this.material, { transparent: true, blending: THREE.CustomBlending }, blending);
    this.name = name;
  }
  render(r, rt) { r.setRenderTarget(rt); quad.material = this.material; quad.name = this.name; quad.render(r); }
  dispose() { this.material.dispose(); }
}

// CPU-written storage buffer of vec4s.
export class Vec4Buffer {
  constructor(count, name) {
    this.attr = new THREE.StorageBufferAttribute(new Float32Array(count * 4), 4);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    this.data = this.attr.array; this.count = count;
    this.node = storage(this.attr, 'vec4', count).toReadOnly().setName(name);
    this.rw = null;
  }
  at(i) { return this.node.element(i); }
  set(i, x, y, z, w) { const o = i * 4, d = this.data; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = w; }
  mat(i, m) { this.data.set(m.elements, i * 4); }
  flush() { this.attr.needsUpdate = true; }
  dispose() { this.attr.dispose?.(); }
}

export const toHalf = THREE.DataUtils.toHalfFloat, fromHalf = THREE.DataUtils.fromHalfFloat;
export function halfTexture(w, h, fill) {
  const t = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  if (fill) fill(t.image.data);
  t.needsUpdate = true; return t;
}
export function solid(r = 0, g = 0, b = 0, a = 1) { return halfTexture(1, 1, d => d.set([r, g, b, a].map(toHalf))); }
export function equirectTexture(img, scale = 1) {
  const { width: w, height: h, rgb } = img;
  const t = halfTexture(w, h, d => { for (let i = 0; i < w * h; i++) { d[i * 4] = toHalf(Math.min(6e4, rgb[i * 3] * scale)); d[i * 4 + 1] = toHalf(Math.min(6e4, rgb[i * 3 + 1] * scale)); d[i * 4 + 2] = toHalf(Math.min(6e4, rgb[i * 3 + 2] * scale)); d[i * 4 + 3] = toHalf(1); } });
  t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
export function tex3D(data, w, h, d, type = THREE.HalfFloatType) {
  const t = new THREE.Data3DTexture(data, w, h, d); t.format = THREE.RGBAFormat; t.type = type;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
// A texture node whose texture can be swapped later.
export const slot = t => { const n = texture(t); n.mergeable = false; return n; };

// Tileable fbm noise, the same table the gl backend uses for volumetrics.
export function noiseTexture(r) {
  const N = 128, d = new Uint8Array(N * N * 4);
  for (let c = 0; c < 3; c++) {
    const acc = new Float32Array(N * N); let amp = 0.5;
    for (let f = 4; f <= 32; f *= 2, amp *= 0.5) {
      const g = Float32Array.from({ length: f * f }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * f, v = (y / N) * f, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const G = (p, q) => g[(p % f) + (q % f) * f];
        acc[x + y * N] += amp * ((G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b);
      }
    }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = Math.max(0, Math.min(255, ((acc[i] / 0.9375 - 0.5) * 1.8 + 0.5) * 255));
  }
  for (let i = 0; i < N * N; i++) d[i * 4 + 3] = 255;
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
