// Baked light for authored sets. Owned by `light`. See tests/blindsight/CONTRACT.md, "Light".
import * as THREE from '../three.js';
import { pack, tex, release } from '../assets.js';
import { field, makeSample } from '../core/lighting.js';
import { G, bind } from './shade.js';

// Finds the bake that belongs to a set: <dir>/<name>.<variant>.lit.bin, then <dir>/<name>.lit.bin.
function bakeFile(h, o) {
  if (typeof o.lit === 'string') return o.lit;
  const b = h.pk.baked; if (!b) return null;
  return b[h.variant.name] || b.default || null;
}

function volume(pk) {
  const V = pk.volume; if (!V) return null;
  const [nx, ny, nz] = V.dims, n = nx * ny * nz, src = pk.v.vol, texs = [];
  for (let k = 0; k < 4; k++) {
    const d = new Uint16Array(n * 4);
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = THREE.DataUtils.toHalfFloat(src[i * 16 + k * 3 + c]); d[i * 4 + 3] = THREE.DataUtils.toHalfFloat(k ? 0 : src[i * 16 + 12]); }
    const t = new THREE.Data3DTexture(d, nx, ny, nz); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; texs.push(t);
  }
  const at = (x, y, z, out) => {
    const f = [x, y, z].map((v, i) => Math.min(V.dims[i] - 1.001, Math.max(0, (v - V.min[i]) / V.step)));
    const i0 = f.map(Math.floor), w = f.map((v, i) => v - i0[i]); out.fill(0);
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, e = c >> 2, k = (a ? w[0] : 1 - w[0]) * (b ? w[1] : 1 - w[1]) * (e ? w[2] : 1 - w[2]);
      const o = (((i0[2] + e) * ny + i0[1] + b) * nx + i0[0] + a) * 16;
      for (let j = 0; j < 16; j++) out[j] += src[o + j] * k;
    }
    return out;
  };
  return { V, texs, at };
}

export async function apply(h, o) {
  const file = bakeFile(h, o); if (!file) return null;
  const pk = await pack(file), files = [];
  const maps = await Promise.all((pk.lightmaps || []).map(async m => { files.push(m.map); if (m.dir) files.push(m.dir); const [map, dir] = await Promise.all([tex(m.map, { srgb: false, repeat: false, flip: false }), m.dir ? tex(m.dir, { srgb: false, repeat: false, flip: false }) : null]); return { ...m, map, dir }; }));
  const vol = volume(pk), own = [];
  G.uBsGain.value.set(pk.gain ?? 1, pk.spec ?? 1, 0, 0);
  if (vol) {
    vol.texs.forEach((t, i) => { G['tBsVol' + i].value = t; });
    const { min, step, dims } = vol.V;
    G.uBsVolMin.value.set(min[0] - step / 2, min[1] - step / 2, min[2] - step / 2); G.uBsVolInv.value.set(1 / (dims[0] * step), 1 / (dims[1] * step), 1 / (dims[2] * step)); G.uBsVol.value = 1;
  }
  const cache = new Map();
  for (const { mesh, p, i } of h.pieces) {
    const b = pk.bind?.[i]; let mode = null;
    if (b?.map !== undefined && mesh.geometry.attributes.uv1) mode = { mode: 'map', ...maps[b.map] };
    else if (b?.vertex && pk.v[b.vertex] && !Array.isArray(mesh.material)) {
      const a = pk.v[b.vertex], n = a.length / 8;
      if (n === mesh.geometry.attributes.position.count) {
        const E = new Float32Array(n * 4), D = new Float32Array(n * 3);
        for (let k = 0; k < n; k++) { E.set(a.subarray(k * 8, k * 8 + 4), k * 4); D.set(a.subarray(k * 8 + 4, k * 8 + 7), k * 3); }
        mesh.geometry.setAttribute('bakeE', new THREE.BufferAttribute(E, 4)); mesh.geometry.setAttribute('bakeD', new THREE.BufferAttribute(D, 3)); mode = { mode: 'vertex' };
      }
    }
    if (!mode && vol && p.lit !== 'none') mode = { mode: 'volume' };
    if (!mode) continue;
    const one = m => {
      if (!m.isMeshStandardMaterial) return m;
      const k = m.uuid + mode.mode + (b?.map ?? ''); if (!cache.has(k)) { const c = o.clone(m); bind(c, mode); cache.set(k, c); own.push(c); } return cache.get(k);
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  }
  const tmp = new Float32Array(16);
  const provider = vol && { sample(pos, out = makeSample()) { vol.at(pos.x, pos.y, pos.z, tmp); for (let i = 0; i < 12; i++) out.sh[i] = tmp[i] * (pk.gain ?? 1); out.sun = tmp[12]; out.on = true; out.keys = []; out.spec = 1; return out; } };
  if (provider) field.provider = provider;
  return { pk, provider, dispose() { if (field.provider === provider) { field.provider = null; G.uBsVol.value = 0; } vol?.texs.forEach(t => t.dispose()); own.forEach(m => m.dispose()); files.forEach(release); release(file); } };
}

export async function install(hub) { return { apply, bind, G }; }
