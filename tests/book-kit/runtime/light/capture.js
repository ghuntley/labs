// Exports the static part of a host three.js scene as a description for the baker (py/light).
// Runs in the page and in Node. Works with any three.js revision the host uses.
import * as THREE from '../three.js';

// ------------------------------------------------------------------ kit pack writer
const TYPES = [[Uint8Array, 'u8'], [Int8Array, 'i8'], [Uint16Array, 'u16'], [Int16Array, 'i16'], [Uint32Array, 'u32'], [Int32Array, 'i32'], [Float32Array, 'f32']];
export class PackWriter {
  constructor(meta = {}) { this.meta = meta; this.arrays = {}; this.parts = []; this.size = 0; }
  add(name, a, stride = 1) {
    const t = TYPES.find(([T]) => a instanceof T)?.[1]; if (!t) throw new Error('pack: unsupported array ' + name);
    this.arrays[name] = [t, this.size, a.length, stride];
    this.parts.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    this.size += a.byteLength; const pad = (4 - this.size % 4) % 4;
    if (pad) { this.parts.push(new Uint8Array(pad)); this.size += pad; }
    return name;
  }
  async bytes() {
    let h = JSON.stringify({ meta: this.meta, arrays: this.arrays });
    let head = new TextEncoder().encode(h); const pad = (4 - head.length % 4) % 4;
    if (pad) head = new TextEncoder().encode(h + ' '.repeat(pad));
    const pre = new Uint8Array(8); pre.set([66, 75, 84, 49]); new DataView(pre.buffer).setUint32(4, head.length, true);
    const s = new Blob([pre, head, ...this.parts]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
}

// ------------------------------------------------------------------ reading geometry
const comp = (a, i, k) => k === 0 ? a.getX(i) : k === 1 ? a.getY(i) : k === 2 ? a.getZ(i) : a.getW(i);
export function readAttr(a, k = a.itemSize, fill = 1) {
  const n = a.count, o = new Float32Array(n * k);
  if (!a.isInterleavedBufferAttribute && !a.normalized && a.itemSize === k && a.array instanceof Float32Array) { o.set(a.array.subarray(0, n * k)); return o; }
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * k + j] = j < a.itemSize ? comp(a, i, j) : fill;
  return o;
}
export function readIndex(g) {
  const n = g.index ? g.index.count : g.attributes.position.count - g.attributes.position.count % 3;
  const o = new Uint32Array(n);
  if (g.index) for (let i = 0; i < n; i++) o[i] = g.index.getX(i); else for (let i = 0; i < n; i++) o[i] = i;
  return o;
}

function fnv(h, v) { return Math.imul(h ^ (v | 0), 16777619) >>> 0; }
// A fingerprint of a geometry that survives reloads.
export function fingerprint(g) {
  const p = g.attributes.position, n = p.count; let h = fnv(2166136261, n); h = fnv(h, g.index ? g.index.count : 0);
  const step = Math.max(1, Math.floor(n / 16));
  for (let i = 0; i < n; i += step) h = fnv(fnv(fnv(h, Math.round(p.getX(i) * 50)), Math.round(p.getY(i) * 50)), Math.round(p.getZ(i) * 50));
  return h.toString(36);
}

// Stable keys for every mesh under root. Capture and relight must agree, so both call this.
export function meshKeys(root, custom) {
  const out = new Map(), seen = new Map();
  const walk = (o, path) => {
    const here = o === root ? '' : o.name ? path + '/' + o.name : path;
    if (o.isMesh && o.geometry?.attributes?.position) {
      let k = custom?.(o) ?? o.userData?.lightKey;
      if (k == null) { const e = o.matrixWorld.elements; k = `${here}#${fingerprint(o.geometry)}@${Math.round(e[12] * 10)},${Math.round(e[13] * 10)},${Math.round(e[14] * 10)}`; }
      const c = seen.get(k) || 0; seen.set(k, c + 1);
      out.set(o, c ? `${k}~${c}` : String(k));
    }
    for (const ch of o.children) walk(ch, here);
  };
  root.updateMatrixWorld(true); walk(root, '');
  return out;
}

// ------------------------------------------------------------------ textures
const texCache = new WeakMap();
const toLin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const toSrgb = c => c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;

// Small RGBA copy of a texture as stored (sRGB bytes for colour maps), row 0 at v = 0.
export function thumb(t, size = 64) {
  if (!t?.image) return null;
  const hit = texCache.get(t); if (hit && hit.size === size) return hit.v;
  let v = null; const img = t.image, w = img.width, h = img.height;
  try {
    if (w && h && img.data) {
      const ch = Math.round(img.data.length / (w * h)), S = Math.min(size, w), R = Math.min(size, h), d = new Uint8Array(S * R * 4);
      const half = t.type === 1016, fl = img.data instanceof Float32Array;
      for (let y = 0; y < R; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 4; c++) {
        if (c >= ch) { d[(y * S + x) * 4 + c] = c === 3 ? 255 : d[(y * S + x) * 4]; continue; }
        const raw = img.data[(Math.floor((y + 0.5) / R * h) * w + Math.floor((x + 0.5) / S * w)) * ch + c];
        d[(y * S + x) * 4 + c] = half || fl ? Math.min(255, toSrgb(Math.min(1, half ? THREE.DataUtils.fromHalfFloat(raw) : raw)) * 255) : raw;
      }
      v = { w: S, h: R, data: d, srgb: true };
    } else if (w && h && !t.isRenderTargetTexture && (typeof OffscreenCanvas !== 'undefined' || typeof document !== 'undefined')) {
      const S = Math.min(size, w), R = Math.min(size, h);
      const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, R) : Object.assign(document.createElement('canvas'), { width: S, height: R });
      const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, S, R);
      const src = x.getImageData(0, 0, S, R).data, d = new Uint8Array(S * R * 4);
      for (let y = 0; y < R; y++) d.set(src.subarray(y * S * 4, (y + 1) * S * 4), (t.flipY ? R - 1 - y : y) * S * 4);
      v = { w: S, h: R, data: d, srgb: true };
    }
  } catch { v = null; }
  if (v) {
    const lin = t.colorSpace === 'srgb' || t.encoding === 3001 || v.srgb && img.data;
    let r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < v.data.length; i += 4) {
      const al = v.data[i + 3] / 255, f = c => lin ? toLin(c / 255) : c / 255;
      r += f(v.data[i]) * al; g += f(v.data[i + 1]) * al; b += f(v.data[i + 2]) * al; a += al;
    }
    const n = v.data.length / 4; v.avg = a > 0 ? [r / a, g / a, b / a] : [1, 1, 1]; v.cover = a / n;
    if (!lin) for (let i = 0; i < v.data.length; i++) if (i % 4 !== 3) v.data[i] = toSrgb(v.data[i] / 255) * 255;
  }
  texCache.set(t, { size, v });
  return v;
}

// Multiplies vertex colours by the texture seen around each vertex's triangles.
function sampleAtlas(t, uv, idx, c) {
  const n = c.length / 4, acc = new Float32Array(n * 4), lut = Float32Array.from({ length: 256 }, (_, i) => toLin(i / 255));
  const at = (u, v) => { u -= Math.floor(u); v -= Math.floor(v); return (Math.min(t.h - 1, (v * t.h) | 0) * t.w + Math.min(t.w - 1, (u * t.w) | 0)) * 4; };
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], d = idx[i + 2];
    const cu = (uv[a * 2] + uv[b * 2] + uv[d * 2]) / 3, cv = (uv[a * 2 + 1] + uv[b * 2 + 1] + uv[d * 2 + 1]) / 3;
    for (let k = 0; k < 3; k++) {
      const j = idx[i + k];
      for (const s of [0.35, 0.7, 1]) {
        const p = at(uv[j * 2] + (cu - uv[j * 2]) * s, uv[j * 2 + 1] + (cv - uv[j * 2 + 1]) * s);
        acc[j * 4] += lut[t.data[p]]; acc[j * 4 + 1] += lut[t.data[p + 1]]; acc[j * 4 + 2] += lut[t.data[p + 2]]; acc[j * 4 + 3]++;
      }
    }
  }
  for (let i = 0; i < n; i++) if (acc[i * 4 + 3]) for (let k = 0; k < 3; k++) c[i * 4 + k] *= acc[i * 4 + k] / acc[i * 4 + 3];
}

const rgb = c => c ? [c.r, c.g, c.b] : [1, 1, 1];
const r4 = a => a.map(x => Math.round(x * 1e4) / 1e4);
const mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];

function guessFromUniforms(m) {
  const u = m.uniforms || {}; let color = null, map = null;
  for (const [k, { value: v } = {}] of Object.entries(u)) {
    if (!v) continue;
    if (!color && (v.isColor || v.isVector3) && /col|tint|albedo|base|diff/i.test(k)) color = v.isColor ? rgb(v) : [v.x, v.y, v.z];
    if (!map && v.isTexture && /map|tex|diff|albedo|col|base/i.test(k) && !/norm|rough|noise|shadow|depth/i.test(k)) map = v;
  }
  return { color, map };
}

// ------------------------------------------------------------------ lights
export function hostLights(root) {
  const lights = []; let sun = null, amb = [0, 0, 0], sky = [0, 0, 0], ground = [0, 0, 0], any = false;
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverseVisible(o => {
    if (!o.isLight || !(o.intensity > 0)) return;
    const c = rgb(o.color), I = o.intensity; o.getWorldPosition(p);
    if (o.isAmbientLight) { any = true; amb = amb.map((v, i) => v + c[i] * I); }
    else if (o.isHemisphereLight) { any = true; const g = rgb(o.groundColor); sky = sky.map((v, i) => v + c[i] * I); ground = ground.map((v, i) => v + g[i] * I); }
    else if (o.isDirectionalLight) {
      o.target.getWorldPosition(q);
      if (!sun || I > sun.intensity) sun = { dir: r4(p.clone().sub(q).normalize().toArray()), color: r4(c), intensity: I };
    } else if (o.isPointLight || o.isSpotLight) {
      const L = { id: o.name || undefined, type: o.isSpotLight ? 'spot' : 'point', pos: r4(p.toArray()), color: r4(c), intensity: I, decay: o.decay ?? 2 };
      if (o.distance > 0) L.range = o.distance;
      if (o.isSpotLight) { o.target.getWorldPosition(q); L.dir = r4(q.clone().sub(p).normalize().toArray()); L.angle = o.angle; L.penumbra = o.penumbra; }
      lights.push(L);
    } else if (o.isRectAreaLight) {
      const d = new THREE.Vector3(0, 0, -1).transformDirection(o.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(o.matrixWorld);
      lights.push({ type: 'area', pos: r4(p.toArray()), dir: r4(d.toArray()), up: r4(up.toArray()), size: [o.width, o.height], color: r4(c), intensity: I });
    }
  });
  // hemisphere irradiance E corresponds to a uniform radiance of E / PI
  const env = any ? { zenith: r4(sky.map((v, i) => (v + amb[i]) / Math.PI)), horizon: r4(sky.map((v, i) => ((v + ground[i]) / 2 + amb[i]) / Math.PI)), ground: r4(ground.map((v, i) => (v + amb[i]) / Math.PI)) } : null;
  return { lights, sun, sky: env };
}

// ------------------------------------------------------------------ capture
export function skipReason(o) {
  const k = o.userData?.kit || {};
  if (o.isSkinnedMesh) return 'skinned';
  if (k.dynamic || k.character || k.noGI || o.userData?.dynamic || o.userData?.noBake) return 'dynamic';
  if (!o.geometry?.attributes?.position?.count) return 'empty';
  if (o.geometry.isInstancedBufferGeometry) return 'instanced-shader';
  return null;
}

export function describe(m) {
  if (!m || m.visible === false || m.colorWrite === false) return null;
  if (m.blending === 2 || m.blending === 3 || m.blending === 4) return null;   // additive, subtractive, multiply
  const d = {};
  let color = rgb(m.color), map = m.map;
  if (m.isShaderMaterial) { const g = guessFromUniforms(m); color = g.color || (g.map ? [1, 1, 1] : [0.5, 0.5, 0.5]); map = g.map; }
  const t = thumb(map);
  d.avg = m.userData?.avg ? [...m.userData.avg] : mul(color, t ? t.avg : [1, 1, 1]);
  d.roughness = m.roughness ?? 0.8; d.metalness = m.metalness ?? 0;
  if (m.side === 2) d.doubleSide = true;
  let em = m.userData?.emit ? [...m.userData.emit] : null;
  if (!em && m.emissive) { const k = m.emissiveIntensity ?? 1; em = rgb(m.emissive).map(x => x * k); const et = thumb(m.emissiveMap); if (et) em = mul(em, et.avg); }
  if (m.isMeshBasicMaterial && !em) { d.kind = 'unlit'; }
  if (em && Math.max(...em) > 1e-3) d.emissive = em;
  if (m.transmission > 0.5 || (m.transparent && m.opacity < 0.6 && !(m.alphaTest > 0))) d.kind = 'glass';
  else if (m.transparent && m.depthWrite === false) d.kind = 'decal';
  else if (m.alphaTest > 0 || (m.transparent && t && t.cover < 0.95)) { d.kind = 'cutout'; d.alphaTest = m.alphaTest || 0.5; d._map = map; d.color = color; }
  return d;
}

/**
 * captureScene(root, opts) -> { desc, bytes, report }
 * opts: id, mode, bounds, indoor, lights, hostLights, lightRoot, sun, sky, portals, probes, volumes, marks, cameras, bake, variants,
 *       filter(obj), material(mat, obj, guess), key(obj), vertexColor, emissiveAttr, extra, maxInstances, textures,
 *       hostLight { attr, scale, add }: the host's own per-vertex irradiance, for bake.exposure 'match'
 *       emissiveAttr may also be a list, or a function (obj, material) -> { attr, channel, scale } | number | null.
 * material() may return { atlas: true } to carry an atlas texture's colours per vertex, or { vertexEmit: gain } for
 * glow equal to vertex colour times gain (also read from material.userData.vertexEmit).
 */
export async function captureScene(root, o = {}) {
  const pk = new PackWriter(), keys = meshKeys(root, o.key);
  const desc = pk.meta = { kind: 'light-scene', v: 1, id: o.id || 'capture', mode: o.mode || 'relight', materials: {}, geometry: {}, meshes: [], instances: [], lights: [] };
  const report = { meshes: 0, instances: 0, tris: 0, materials: 0, lights: 0, skipped: {} };
  const skip = why => { report.skipped[why] = (report.skipped[why] || 0) + 1; };
  const matIds = new Map(), matByJson = new Map(), geoIds = new Map();
  const vc = { attr: 'color', ...(o.vertexColor || {}) };
  const clip = o.clip ? new THREE.Box3(new THREE.Vector3(...o.clip.slice(0, 3)), new THREE.Vector3(...o.clip.slice(3))) : null;

  const matId = (m, obj) => {
    if (matIds.has(m) && !o.material) return matIds.get(m);
    let d = describe(m);
    if (o.material) { const r = o.material(m, obj, d ? { ...d } : null); if (r === null || r === false) d = null; else if (r) d = { ...(d || { avg: [0.5, 0.5, 0.5] }), ...r }; }
    let id = null;
    if (d) {
      const src = d._map || (d.map?.isTexture ? d.map : null); delete d._map;
      if (d.atlas) { delete d.atlas; atlasOf.set(m, thumb(src || m.map, 512)); d.avg = rgb(m.color); delete d.map; delete d.color; }
      if (src && !atlasOf.has(m)) {
        const t = thumb(src, 128);
        if (t && (d.kind === 'cutout' || d.kind === 'foliage' || o.textures)) {
          const name = 'tex' + (texName.get(src) ?? texName.size); if (!texName.has(src)) { texName.set(src, texName.size); pk.add(name, t.data, 4); }
          d.map = { array: name, width: t.w, height: t.h };
        } else delete d.map;
      }
      for (const k of ['avg', 'color', 'emissive']) if (Array.isArray(d[k])) d[k] = r4(d[k]);
      for (const k of ['roughness', 'metalness']) if (typeof d[k] === 'number') d[k] = Math.round(d[k] * 100) / 100;
      const j = JSON.stringify(d);
      id = matByJson.get(j);
      if (!id) { id = 'm' + matByJson.size; matByJson.set(j, id); desc.materials[id] = d; report.materials++; }
    }
    matIds.set(m, id);
    return id;
  };
  const texName = new Map(), atlasOf = new Map();

  const geoId = (g, mats, obj) => {
    const ids = mats.map(m => matId(m, obj));
    if (ids.every(i => !i)) return null;
    const ck = g.uuid + '|' + ids.join(',');
    if (geoIds.has(ck)) return geoIds.get(ck);
    const id = 'g' + geoIds.size, A = g.attributes, n = A.position.count, arrays = {};
    const put = (k, a, s) => { arrays[k] = pk.add(`${id}.${k}`, a, s); };
    let idx = readIndex(g);
    const pos = readAttr(A.position, 3);
    put('pos', pos, 3);
    if (A.normal) put('nrm', readAttr(A.normal, 3), 3);
    if (A.uv) put('uv', readAttr(A.uv, 2), 2);
    const ca = A[vc.attr], atlas = atlasOf.get(mats[0]); let gain = 1;
    const vg = mats.map((m, i) => (ids[i] && desc.materials[ids[i]]?.vertexEmit) || m?.userData?.vertexEmit || 0);
    const hasCol = ca && vc.attr && (mats.some(m => m?.vertexColors) || o.vertexColor);
    if (hasCol || (atlas && A.uv)) {
      const c = hasCol ? readAttr(ca, 4) : new Float32Array(n * 4).fill(1), q = new Uint8Array(n * 4);
      if (hasCol && vc.scale !== undefined) for (let i = 0; i < n * 4; i++) c[i] *= vc.scale;
      if (atlas && A.uv) sampleAtlas(atlas, readAttr(A.uv, 2), idx, c);
      // colours above 1 move their excess into the material
      let top = 1; for (let i = 0; i < n * 4; i++) if (i % 4 !== 3 && c[i] > top) top = c[i];
      if (top > 1.01 && ids.length === 1 && ids[0]) {
        const d = desc.materials[ids[0]], k = Math.min(top, 8), nd = { ...d, avg: r4((d.avg || [1, 1, 1]).map(v => v * k)) };
        if (d.color) nd.color = r4(d.color.map(v => v * k));
        const j = JSON.stringify(nd); let nid = matByJson.get(j);
        if (!nid) { nid = 'm' + matByJson.size; matByJson.set(j, nid); desc.materials[nid] = nd; report.materials++; }
        ids[0] = nid; gain = k;
      }
      for (let i = 0; i < n * 4; i++) q[i] = i % 4 === 3 ? 255 : Math.max(0, Math.min(255, Math.round(c[i] / gain * 255)));
      put('col', q, 4);
    }
    let spec = typeof o.emissiveAttr === 'function' ? o.emissiveAttr(obj, mats[0]) : o.emissiveAttr;
    if (typeof spec === 'number') spec = { value: spec };
    const specs = [].concat(spec || []).filter(s => s && (!s.when || s.when(obj)) && (s.value !== undefined || A[s.attr]));
    if (specs.length || vg.some(Boolean)) {
      const e = new Float32Array(n); let anyE = false;
      for (const s of specs) {
        const ea = A[s.attr], ch = s.channel ?? 0, k = (s.scale ?? 1) * gain, min = s.min ?? 0;
        for (let i = 0; i < n; i++) { const v = s.value !== undefined ? s.value : comp(ea, i, ch); if (v > min) e[i] += v * k; }
      }
      if (vg.some(Boolean)) {
        const gs = mats.length > 1 && g.groups.length ? g.groups : [{ start: 0, count: idx.length, materialIndex: 0 }];
        for (const gr of gs) { const k = vg[gr.materialIndex] * gain; if (k) for (let i = gr.start; i < Math.min(idx.length, gr.start + gr.count); i++) e[idx[i]] = Math.max(e[idx[i]], k); }
      }
      for (let i = 0; i < n; i++) if (e[i] > 0.02) { anyE = true; break; }
      if (anyE) put('emit', e, 1);
    }
    const ha = o.hostLight && A[o.hostLight.attr];
    if (ha) {
      const e = new Float32Array(n), k = o.hostLight.scale ?? 1, add = o.hostLight.add ?? 0;
      for (let i = 0; i < n; i++) e[i] = (ha.itemSize < 3 ? ha.getX(i) : 0.2126 * ha.getX(i) + 0.7152 * ha.getY(i) + 0.0722 * ha.getZ(i)) * k + add;
      put('hostE', e, 1);
    }
    // groups must tile the index buffer in order for rebinding to hold
    let groups = [{ start: 0, count: idx.length, material: ids[0] || 'skip' }];
    let exact = true;
    if (mats.length > 1 && g.groups.length) {
      const gs = [...g.groups].sort((a, b) => a.start - b.start); let at = 0; groups = [];
      for (const gr of gs) {
        const s = Math.max(at, gr.start), e = Math.min(idx.length, gr.start + gr.count);
        if (s > at) { groups.push({ start: at, count: s - at, material: 'skip' }); }
        if (e > s) { groups.push({ start: s, count: e - s, material: ids[gr.materialIndex] || 'skip' }); at = e; }
      }
      if (at < idx.length) groups.push({ start: at, count: idx.length - at, material: 'skip' });
    } else if (mats.length > 1) exact = false;
    if (groups.some(gr => gr.material === 'skip')) desc.materials.skip = { kind: 'decal', cast: false, avg: [0.5, 0.5, 0.5] };
    if (mats[0]?.side === 1) { idx = idx.slice(); for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } exact = false; }
    put('idx', idx, 1);
    desc.geometry[id] = { kind: 'mesh', v: 1, groups, arrays };
    const r = { id, exact, tris: idx.length / 3 };
    geoIds.set(ck, r);
    return r;
  };

  const box = new THREE.Box3(), all = new THREE.Box3(), M = new THREE.Matrix4();
  const visit = obj => {
    if (!obj.visible && !o.hidden) return;
    let how = o.filter ? o.filter(obj) : undefined;
    if (how === false || how === 'skip') { skip('filtered'); return; }
    if (obj.isMesh && !obj.isSprite) {
      const why = skipReason(obj);
      if (why && how !== 'static' && how !== 'occluder') skip(why);
      else if (why === 'empty') skip(why);
      else {
        const g = obj.geometry; if (!g.boundingBox) g.computeBoundingBox();
        box.copy(g.boundingBox).applyMatrix4(obj.matrixWorld);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const G = clip && !obj.isInstancedMesh && !clip.intersectsBox(box) ? (skip('outside'), null) : geoId(g, mats, obj);
        if (!G) { if (!(clip && !clip.intersectsBox(box))) skip('material'); }
        else {
          const extra = typeof how === 'object' && how ? how : {};
          const lit = how === 'occluder' || !G.exact ? 'probe' : obj.userData?.lit;
          if (obj.isInstancedMesh) {
            const cnt = Math.min(obj.count, o.maxInstances ?? 4000), arr = new Float32Array(cnt * 16);
            for (let i = 0; i < cnt; i++) { obj.getMatrixAt(i, M); M.premultiply(obj.matrixWorld); arr.set(M.elements, i * 16); }
            if (cnt) { desc.instances.push({ mesh: G.id, matrices: { array: pk.add(`i${desc.instances.length}`, arr, 16) }, lit: 'probe', ...extra }); report.instances += cnt; report.tris += G.tris * cnt; }
          } else if (obj.isBatchedMesh) skip('batched');
          else {
            const e = { mesh: G.id, key: keys.get(obj), ...extra };
            const el = obj.matrixWorld.elements;
            if (el.some((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) > 1e-7)) e.matrix = Array.from(el, v => +v.toFixed(6));
            if (lit) e.lit = lit;
            desc.meshes.push(e); report.meshes++; report.tris += G.tris; all.union(box);
          }
        }
      }
    }
    for (const c of obj.children) visit(c);
  };
  visit(root);

  // extra geometry from other systems, e.g. nature.exportBake()
  for (const x of [].concat(o.extra || [])) {
    for (const m of x.meshes || []) {
      const id = 'x' + Object.keys(desc.geometry).length, arrays = { pos: pk.add(id + '.pos', Float32Array.from(m.pos), 3) };
      if (m.nrm) arrays.nrm = pk.add(id + '.nrm', Float32Array.from(m.nrm), 3);
      const idx = m.idx ? Uint32Array.from(m.idx) : Uint32Array.from({ length: m.pos.length / 3 }, (_, i) => i);
      arrays.idx = pk.add(id + '.idx', idx, 1);
      desc.geometry[id] = { kind: 'mesh', v: 1, groups: [{ start: 0, count: idx.length, material: id }], arrays };
      desc.materials[id] = { avg: m.albedo || [0.3, 0.3, 0.3], ...(m.alphaTest ? { kind: 'foliage' } : {}) };
      desc.meshes.push({ mesh: id, lit: 'occluder', ...(m.matrix ? { matrix: Array.from(m.matrix) } : {}) });
    }
    if (x.lights) desc.lights.push(...x.lights);
    if (x.sun && o.sun === undefined) desc.sun = x.sun;
    if (x.sky && o.sky === undefined) desc.sky = x.sky;
  }

  let top = o.lightRoot || root; if (!o.lightRoot) while (top.parent) top = top.parent;
  const H = hostLights(top);
  if (o.hostLights !== false) desc.lights.push(...H.lights);
  if (o.lights) desc.lights.push(...o.lights);
  report.lights = desc.lights.length;
  const sun = o.sun !== undefined ? o.sun : desc.sun ?? H.sun;
  desc.sun = sun || false;
  let sky = o.sky !== undefined ? o.sky : desc.sky ?? H.sky;
  if (sky?.data?.rgb || sky?.data instanceof Float32Array || sky?.rgb) {
    const d = sky.rgb ? sky : sky.data, src = d.rgb || d.data;
    sky = { ...(sky.rgb ? {} : sky), data: { array: pk.add('skydata', Float32Array.from(src), 3), width: d.width, height: d.height } };
  }
  desc.sky = sky || false;
  desc.bounds = o.bounds ? (o.bounds.isBox3 ? [...o.bounds.min.toArray(), ...o.bounds.max.toArray()] : o.bounds) : all.isEmpty() ? [-5, 0, -5, 5, 3, 5] : r4([...all.min.toArray(), ...all.max.toArray()]);
  for (const k of ['indoor', 'portals', 'probes', 'volumes', 'marks', 'cameras', 'bake', 'variants', 'data', 'env', 'look', 'shape', 'layout', 'default']) if (o[k] !== undefined) desc[k] = o[k];
  return { desc, report, bytes: o.encode === false ? null : await pk.bytes(), pack: pk };
}
