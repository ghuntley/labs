// The light module's own shading path for WebGLRenderer.
import * as THREE from '../../three.gl.js';
import { patch, unpatch, patchable, cloneMaterial, isPatched } from './patch.js';
import { volumeTexture } from '../textures.js';
import { linearSH } from '../volume.js';
import { LIGHT_GLSL } from './glsl.js';
export { LIGHT_GLSL, patchable, cloneMaterial, unpatch, isPatched };

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
let blank = null;
function blankVolume() {
  if (!blank) { blank = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); blank.needsUpdate = true; }
  return blank;
}

// Shared uniforms for one lit set.
export class Shading {
  constructor(engine, tier, o = {}) {
    this.engine = engine; this.tier = tier; this.o = o; this.mats = new Set(); this.tex = null;
    this.u = {
      klK: v4(1, o.ambient === 'add' ? 1 : +o.ambient || 0, o.direct === 'keep' ? 1 : +o.direct || 0, o.localSpec ?? 0),
      klK2: v4(0.5, o.reflections ?? 1, o.directional ?? 1, o.specular ?? 0.6),
      klK3: v4(0.35, o.maxBoost ?? 2, 1, 0),
      klSun: v4(0, 1, 0, 0),
      klVol: { value: blankVolume() }, klVolMin: v3(), klVolInv: v3(1, 1, 1), klVolDim: v3(2, 2, 2), klVolK: v4(1, 0, 0, o.offset ?? 0.35), klOutside: v3(0.5, 0.5, 0.5), klFar: v4(), klFarDown: v3(),
    };
    this.gain = 1; this.maps = new Map();
  }
  setField(field, vol, { sun, level, ownEnv, far } = {}) {
    this.field = field; this.ownEnv = !!ownEnv;
    const u = this.u;
    if (vol) {
      this.setVolume(vol, field.hasSun);
      u.klVol.value = this.tex; u.klVolMin.value.fromArray(vol.min); u.klVolDim.value.fromArray(vol.dims);
      u.klVolInv.value.set(1 / vol.step[0], 1 / vol.step[1], 1 / vol.step[2]); u.klVolK.value.set(this.gain, 5, 1, this.o.offset ?? 0.35);
    } else { this.tex?.dispose(); this.tex = null; this.vol = null; u.klVol.value = blankVolume(); u.klVolK.value.y = 0; }
    far ||= field.far;
    if (far) { u.klFar.value.set(far.up[0], far.up[1], far.up[2], 1); u.klFarDown.value.fromArray(far.down); } else u.klFar.value.w = 0;
    u.klK2.value.x = Math.max(level || field.avg, 1e-3);
    const mode = this.o.sun || 'auto';
    if (sun) u.klSun.value.set(sun[0], sun[1], sun[2], mode === 'off' ? 0 : mode === 'baked' ? 2 : 1); else u.klSun.value.w = 0;
  }
  // Replaces the volume's contents, reusing the texture when the grid matches.
  setVolume(vol, hasSun = true) {
    const same = this.tex && this.vol && this.vol.dims.every((d, i) => d === vol.dims[i]);
    if (!same) this.tex?.dispose();
    const k = this.o.volumeDirect ?? 1, cheap = !this.tier.dir && (k === 1 || k === 0);   // the cheap path evaluates linearly
    this.tex = cheap ? volumeTexture({ ...vol, sh: linearSH(vol, k === 1) }, hasSun, 1, same ? this.tex : null) : volumeTexture(vol, hasSun, k, same ? this.tex : null);
    this.vol = vol; this.u.klVol.value = this.tex;
  }
  setGain(k) { this.gain = k; this.u.klK.value.x = k; this.u.klVolK.value.x = k; }
  setMix(k) { this.u.klK3.value.z = k; }
  debug(n) { this.u.klK3.value.w = n; }

  base(extra) {
    const t = this.tier;
    return { dir: t.dir, spec: t.spec && this.u.klK2.value.w > 0, occ: t.volTaps > 1, cheap: !t.dir, ownEnv: this.ownEnv, ao: 0.6, chunks: this.o.chunks, hook: this.o.hook, hookKey: this.o.hookKey, early: !!this.o.early, debug: !!this.o.debug, ...extra };
  }
  // bake: render-style descriptor, or null for the volume.
  bind(m, bake, extra = {}) {
    if (!patchable(m)) return false;
    let o, u = this.u;
    if (bake?.map) {
      o = this.base({ mode: 'map', enc: bake.encoding || 'log', dir: this.tier.dir && !!bake.dirMap && bake.directional !== false, sun: !!bake.hasSun, uv: extra.uv || 'uv' + (bake.channel ?? 1), ...extra });
      u = { ...this.u, klMap: { value: bake.map }, klDirMap: { value: bake.dirMap }, klScale: { value: bake.scale } };
    } else if (bake?.vertex) o = this.base({ mode: 'vertex', sun: !!bake.hasSun, ...extra });
    else o = this.base({ mode: 'volume', ...extra });
    patch(m, o, u); this.mats.add(m);
    return true;
  }
  // Per-object light through uniforms owned by this binding.
  binder() {
    const u = { ...this.u, klSH: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, klKeyD: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(0, 1, 0)) },
      klKeyC: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) }, klS: v4(1, 1, 0, 0), klK: v4(1, 0, this.o.direct === 'keep' ? 1 : 0, 0) };
    return {
      bind: (m, extra) => { if (!patchable(m)) return false; patch(m, this.base({ mode: 'sample', ao: 1, ...extra }), u); this.mats.add(m); return true; },
      set: s => {
        for (let i = 0; i < 4; i++) u.klSH.value[i].fromArray(s.sh, i * 3);
        const n = Math.min(4, s.keys.length);
        for (let i = 0; i < n; i++) { u.klKeyD.value[i].fromArray(s.keys[i].dir); u.klKeyC.value[i].fromArray(s.keys[i].col); }
        u.klS.value.set(s.sun, s.spec, n, 0);
      },
    };
  }
  release(m) { unpatch(m); this.mats.delete(m); }
  dispose() { for (const m of this.mats) unpatch(m); this.mats.clear(); this.tex?.dispose(); }
}

export function prefilter(renderer, tex) {
  const g = new THREE.PMREMGenerator(renderer), rt = g.fromEquirectangular(tex); g.dispose();
  return rt;
}

export function standard(p) {
  const m = new THREE.MeshStandardMaterial();
  for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'roughness', 'metalness', 'emissiveIntensity', 'alphaTest', 'opacity', 'transparent', 'side', 'vertexColors', 'depthWrite', 'envMap', 'aoMapIntensity'])
    if (p[k] !== undefined && p[k] !== null) m[k] = p[k];
  if (p.color) m.color.setRGB(...p.color);
  if (typeof p.normalScale === 'number') m.normalScale.setScalar(p.normalScale);
  if (p.emissive) m.emissive.setRGB(...p.emissive);
  return m;
}
export function unlit(p) {
  const m = new THREE.MeshBasicMaterial({ map: p.map || null, side: p.side ?? THREE.FrontSide, alphaTest: p.alphaTest || 0, vertexColors: !!p.vertexColors });
  m.color.setRGB(...(p.color || [1, 1, 1]));
  return m;
}
