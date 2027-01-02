// Ribbons, debris and marks for the gl backend.
import * as THREE from '../../three.gl.js';
import { PREMUL, SCENE_GLSL, OUT_GLSL, tag } from './common.js';
import { RIB, MARKV, SHAPES } from '../batches.js';
import { Rand } from '../util.js';

function interleaved(geo, arr, stride, layout) {
  const ib = new THREE.InterleavedBuffer(arr, stride); ib.setUsage(THREE.DynamicDrawUsage);
  let o = 0; for (const [n, k] of layout) { geo.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, k, o)); o += k; }
  return ib;
}
const upload = (b, n) => { b.clearUpdateRanges(); b.addUpdateRange(0, n); b.needsUpdate = true; };

// ------------------------------------------------------------------ ribbons
const RIB_VS = /* glsl */`
attribute vec2 aUv; attribute vec4 aCol; attribute vec3 aS;
varying vec2 vUv; varying vec4 vCol; varying vec3 vS; varying float vZ;
void main() { vUv = aUv; vCol = aCol; vS = aS; vec4 mv = viewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const RIB_FS = /* glsl */`
uniform sampler2D uNoise; uniform sampler2D uNoise2; uniform float uTime; uniform vec4 uFog;
varying vec2 vUv; varying vec4 vCol; varying vec3 vS; varying float vZ;
${SCENE_GLSL}
${OUT_GLSL}
void main() {
  int st = int(vS.x + 0.5); float u = vUv.x, v = vUv.y, d = abs(v), seed = vS.z, add = vS.y;
  float pk = max(vCol.r, max(vCol.g, vCol.b));
  vec3 white = mix(vCol.rgb, vec3(pk), 0.6);
  float edge = 1.0 - smoothstep(0.7, 1.0, d);
  vec3 g = vec3(0.0); float a = 0.0; vec3 body = vec3(0.0);
  if (st == 0) { g = vCol.rgb * exp(-d * d * 4.5) * edge; }
  else if (st == 1) { // lightning: thin white core in a wide halo
    float core = exp(-d * d * 90.0), mid = exp(-d * d * 14.0), halo = exp(-d * 4.0) * edge;
    g = white * core * 3.0 + vCol.rgb * (mid * 0.7 + halo * 0.22);
  } else if (st == 2) { g = vCol.rgb * (1.0 - d * d) * (1.0 - d * d); }
  else if (st == 3) { // flowing energy
    float n = texture2D(uNoise, vec2(u * 0.35 - uTime * 0.9 + seed, v * 0.25 + seed)).r;
    float r = texture2D(uNoise2, vec2(u * 0.5 - uTime * 1.6, v * 0.3 + seed * 0.7)).r;
    float w = exp(-d * d * 5.0) * edge;
    float e = w * (0.25 + 1.6 * smoothstep(0.35, 0.75, n)) + r * r * w * 1.2;
    g = vCol.rgb * e + white * pow(clamp(e - 0.6, 0.0, 2.0), 2.0) * 0.8;
  } else if (st == 4) { // slash: v = 1 at the tip, u = 0 at the head
    float n = texture2D(uNoise2, vec2(u * 0.6 + seed, v * 0.8)).g;
    float lead = 1.0 - u;
    float e = smoothstep(0.0, 1.0, v) * smoothstep(1.0, 0.93, v);
    float cut = smoothstep(u * 0.9 - 0.1, u * 0.9 + 0.3, n + lead * 0.3);
    float rim = exp(-(1.0 - v - 0.08) * (1.0 - v - 0.08) * 250.0) * smoothstep(1.0, 0.95, v);
    g = (vCol.rgb * e * e * cut + white * rim * 1.5 * lead) * lead;
  } else if (st == 5) { // smoke trail
    vec2 q = vec2(u * 0.5 + seed, v * 0.12 + seed * 0.37);
    float n = texture2D(uNoise, q).r, n2 = texture2D(uNoise, q * 2.3 + 0.5).b, n3 = texture2D(uNoise, q * 3.1).g;
    float prof = 1.0 - d * d;
    a = smoothstep(0.1, 0.7, prof * (0.55 + n * 1.1 + (n2 - 0.4) * 0.6 + (n3 - 0.5) * 0.6) - (1.0 - vCol.a) * 0.2) * edge;
    body = vCol.rgb * (0.55 + 0.9 * n2 * (0.6 + 0.4 * n));
  } else if (st == 6) { // beam
    float n = texture2D(uNoise2, vec2(u * 0.25 - uTime * 2.0 + seed, v * 0.3)).g, n2 = texture2D(uNoise, vec2(u * 0.4 - uTime * 3.0, v * 0.25 + seed)).r;
    float pulse = 0.8 + 0.4 * n2;
    float core = exp(-d * d * 45.0 / pulse), mid = exp(-d * d * 7.0);
    g = white * core * 1.8 + vCol.rgb * (mid * (0.3 + 1.2 * n * n2 * 2.0) + exp(-d * 3.5) * 0.2) * edge;
  } else if (st == 8) { // marker line: crisp core, short halo, dark keyline
    float core = 1.0 - smoothstep(0.2, 0.34, d);
    g = (vCol.rgb * core * 1.2 + white * (1.0 - smoothstep(0.0, 0.2, d)) * 0.5 + vCol.rgb * exp(-d * 4.0) * 0.3) * edge;
    a = (1.0 - smoothstep(0.35, 0.6, d)) * 0.45;
  } else { a = 1.0 - smoothstep(0.6, 1.0, d); body = vCol.rgb; }
  float k = vCol.a * smoothstep(0.1, 0.6, vZ);
  float fog = uFog.a > 0.0 ? 1.0 - exp(-uFog.a * vZ) : 0.0;
  float cover = a * k + (1.0 - add) * clamp(max(g.r, max(g.g, g.b)) / max(pk, 1e-3), 0.0, 1.0) * k;
  gl_FragColor = fxOut(mix(body, uFog.rgb, fog), cover, g * k * (1.0 - fog * 0.75));
}`;

export class RibbonBatch {
  constructor(U, src, order = 24) {
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: RIB_VS, fragmentShader: RIB_FS, uniforms: U }); this.mat.name = 'fx-ribbons';
    this.geo = new THREE.BufferGeometry(); this.bind(src);
    this.mesh = tag(new THREE.Mesh(this.geo, this.mat), order); this.mesh.name = 'fx:ribbons'; this.mesh.visible = false;
  }
  bind(src) {
    this.src = src; this.ib = interleaved(this.geo, src.v, RIB, [['position', 3], ['aUv', 2], ['aCol', 4], ['aS', 3]]);
    this.idx = new THREE.BufferAttribute(src.idx, 1); this.idx.setUsage(THREE.DynamicDrawUsage); this.geo.setIndex(this.idx);
  }
  flush() {
    const s = this.src; if (this.ib.array !== s.v) { this.geo.dispose(); this.bind(s); }
    this.mesh.visible = s.ni > 0; if (!s.ni) return;
    upload(this.ib, s.n * RIB); upload(this.idx, s.ni); this.geo.setDrawRange(0, s.ni);
  }
  get tris() { return this.mesh.visible ? this.src.ni / 3 : 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}

// ------------------------------------------------------------------ marks
const MARK_VS = /* glsl */`
attribute vec2 aUv; attribute vec4 aCol; attribute vec4 aHot; attribute float aTile; uniform vec4 uGrid;
varying vec2 vUv; varying vec4 vCol; varying vec4 vHot;
void main() {
  float t = floor(aTile + 0.5); vec2 cell = vec2(mod(t, uGrid.x), floor(t / uGrid.x));
  vUv = (cell + uGrid.z + vec2(aUv.x, 1.0 - aUv.y) * (1.0 - 2.0 * uGrid.z)) / uGrid.xy;
  vCol = aCol; vHot = aHot; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const MARK_FS = /* glsl */`
uniform sampler2D uMarks; varying vec2 vUv; varying vec4 vCol; varying vec4 vHot;
${OUT_GLSL}
void main() {
  vec3 m = texture2D(uMarks, vUv).rgb;
  float a = m.r * vCol.a;
  float h = clamp((m.g - (1.0 - vHot.a) * 0.8) * 1.6, 0.0, 1.5) * min(1.0, vHot.a * 3.0);
  if (a < 0.004 && h < 0.004) discard;
  gl_FragColor = fxOut(vCol.rgb * (0.3 + 1.4 * m.b), a, vHot.rgb * h * h * 1.2);
}`;
export class MarkBatch {
  constructor(U, src) {
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: MARK_VS, fragmentShader: MARK_FS, uniforms: U, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.mat.name = 'fx-marks'; this.geo = new THREE.BufferGeometry(); this.src = src; this.bind();
    this.mesh = tag(new THREE.Mesh(this.geo, this.mat), 10); this.mesh.name = 'fx:marks'; this.mesh.visible = false;
  }
  bind() {
    this.ib = interleaved(this.geo, this.src.v, MARKV, [['position', 3], ['aUv', 2], ['aCol', 4], ['aHot', 4], ['aTile', 1]]);
    this.idx = new THREE.BufferAttribute(this.src.idx, 1); this.idx.setUsage(THREE.DynamicDrawUsage); this.geo.setIndex(this.idx); this.src.dirty = true;
  }
  flush() {
    const s = this.src; if (this.ib.array !== s.v) { this.geo.dispose(); this.bind(); }
    if (s.build()) {
      this.mesh.visible = s.ni > 0;
      if (s.ni) { upload(this.ib, s.n * MARKV); upload(this.idx, s.ni); this.geo.setDrawRange(0, s.ni); }
    }
  }
  get tris() { return this.mesh.visible ? this.src.ni / 3 : 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}

// ------------------------------------------------------------------ debris
export function debrisGeometry(shape) {
  const R = Rand(11 + shape * 7), name = SHAPES[shape];
  let g;
  if (name === 'rock') g = new THREE.IcosahedronGeometry(1, 0);
  else if (name === 'chunk') g = new THREE.BoxGeometry(1.5, 1.2, 1.3, 2, 2, 2);
  else if (name === 'splinter') g = new THREE.OctahedronGeometry(1, 0).scale(0.25, 0.2, 2.2);
  else if (name === 'shard') g = new THREE.TetrahedronGeometry(1.2, 0).scale(1, 0.25, 1.3);
  else g = new THREE.BoxGeometry(1.8, 0.18, 1.2, 2, 1, 2);
  if (g.index) g = g.toNonIndexed();
  g.deleteAttribute('uv');
  const P = g.attributes.position, seen = new Map(), jit = name === 'rock' ? 0.35 : name === 'chunk' ? 0.18 : 0.12;
  const cut = new THREE.Vector3(...R.dir()), cut2 = new THREE.Vector3(...R.dir()), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i); const k = v.toArray().map(c => c.toFixed(3)).join();
    if (!seen.has(k)) {
      const w = v.clone().multiplyScalar(1 + R.sym(jit)); w.x += R.sym(jit * 0.5); w.y += R.sym(jit * 0.5); w.z += R.sym(jit * 0.5);
      if (name === 'rock' || name === 'chunk') for (const c of [cut, cut2]) { const d = w.dot(c); if (d > 0.6) w.addScaledVector(c, 0.6 - d); }
      if (name === 'plate') w.y += w.x * w.x * 0.25;
      seen.set(k, w);
    }
    const w = seen.get(k); P.setXYZ(i, w.x, w.y, w.z);
  }
  g.computeVertexNormals(); return g;
}

export class DebrisBatch {
  constructor(fx, root) { this.fx = fx; this.root = root; this.meshes = {}; this.tris = 0; this.calls = 0; }
  make(shape, O) {
    const g = debrisGeometry(shape);
    const e = new THREE.InstancedBufferAttribute(O.e, 3); e.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aEmit', e);
    const metal = SHAPES[shape] === 'plate', glass = SHAPES[shape] === 'shard';
    const m = new THREE.MeshStandardMaterial({ roughness: glass ? 0.15 : metal ? 0.45 : 0.9, metalness: metal ? 0.7 : 0 });
    m.name = 'fx-debris';
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aEmit; varying vec3 vEmit; varying vec3 vLoc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmit = aEmit; vLoc = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEmit; varying vec3 vLoc;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float n = sin(vLoc.x * 9.0 + sin(vLoc.y * 7.0) * 2.0) * sin(vLoc.z * 8.0 + vLoc.y * 5.0); totalEmissiveRadiance += vEmit * (0.35 + 1.3 * smoothstep(0.0, 0.6, n)); diffuseColor.rgb *= 0.85 + 0.2 * n; }');
    };
    m.customProgramCacheKey = () => 'fx-debris';
    const mesh = new THREE.InstancedMesh(g, m, O.cap);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(O.m, 16).setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(O.c, 3).setUsage(THREE.DynamicDrawUsage);
    tag(mesh, 0); mesh.receiveShadow = true; mesh.name = 'fx:debris'; mesh.count = 0;
    this.root.add(mesh); return mesh;
  }
  flush() {
    const out = this.fx.debris.build(); this.tris = this.calls = 0;
    for (const k in out) {
      const O = out[k]; let m = this.meshes[k];
      if (m && m.instanceMatrix.array !== O.m) { this.drop(k); m = null; }
      if (!m) { if (!O.n) continue; m = this.meshes[k] = this.make(+k, O); }
      m.count = O.n; m.visible = O.n > 0;
      if (O.n) { upload(m.instanceMatrix, O.n * 16); upload(m.instanceColor, O.n * 3); upload(m.geometry.attributes.aEmit, O.n * 3); this.calls++; this.tris += O.n * m.geometry.attributes.position.count / 3; }
    }
  }
  drop(k) { const m = this.meshes[k]; m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); delete this.meshes[k]; }
  dispose() { for (const k in this.meshes) this.drop(k); }
}
