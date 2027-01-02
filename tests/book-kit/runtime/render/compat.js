// Lets code written for three.js r170 run on the kit's r188. See MIGRATION.md.
//   import { installCompat, wrapRenderer } from './kit/render/compat.js';
//   installCompat();                 // before any game module reads THREE.ShaderChunk
//   const renderer = wrapRenderer(new THREE.WebGLRenderer(...));
// `three.compat.js` at the kit root does both and can stand in for the game's three.js import.
import * as THREE from '../three.gl.js';
import { CHUNKS, LIB } from './compat-chunks.js';

const LIBS = { standard: 'meshphysical_frag', physical: 'meshphysical_frag', lambert: 'meshlambert_frag', phong: 'meshphong_frag', toon: 'meshtoon_frag' };
let saved = null;

// Restores the r170 lighting model and chunk text. Call before game modules evaluate.
export function installCompat({ chunks = true } = {}) {
  if (saved || !chunks) return;
  const C = THREE.ShaderChunk, L = THREE.ShaderLib; saved = { chunks: {}, lib: {} };
  const put = (k, v) => { saved.chunks[k] = C[k]; C[k] = v; };
  for (const k in CHUNKS) put(k, CHUNKS[k]);
  // r188 keeps prefiltered environments in a mipmapped cube map; answer the r170 names with it.
  put('envmap_common_pars_fragment', `#ifdef ENVMAP_TYPE_PMREM
#define ENVMAP_TYPE_CUBE_UV
#endif
` + C.envmap_common_pars_fragment + `
#ifdef USE_ENVMAP
const float flipEnvMap = 1.0;
#endif
#ifdef ENVMAP_TYPE_PMREM
vec4 textureCubeUV( samplerCube envMap, vec3 sampleDir, float roughness ) { return textureLod( envMap, sampleDir, roughness >= 1.0 ? ENVMAP_MAX_LOD : roughnessToMip( roughness ) ); }
#endif
`);
  put('cube_uv_reflection_fragment', '');
  put('distanceRGBA_vert', C.distance_vert); put('distanceRGBA_frag', C.distance_frag);
  for (const [id, k] of Object.entries(LIBS)) { saved.lib[id] = L[id].fragmentShader; L[id].fragmentShader = LIB[k]; }
  if (!('onBuild' in THREE.Material.prototype)) THREE.Material.prototype.onBuild = function () {};
}
export function uninstallCompat() {
  if (!saved) return;
  for (const k in saved.chunks) { if (saved.chunks[k] === undefined) delete THREE.ShaderChunk[k]; else THREE.ShaderChunk[k] = saved.chunks[k]; }
  for (const id in saved.lib) THREE.ShaderLib[id].fragmentShader = saved.lib[id];
  saved = null;
}
export const compatInstalled = () => !!saved;

// Per-renderer fixes.
//   packedShadows: keep RGBA-packed depth in light.shadow.map.texture, for shaders using unpackRGBAToDepth.
//   softRadius:    shadow.radius given to lights when the game asked for PCFSoftShadowMap.
export function wrapRenderer(renderer, { packedShadows = true, softRadius = 2 } = {}) {
  if (renderer.__kitCompat) return renderer; renderer.__kitCompat = true;
  let packing = false;
  const hook = () => {
    const sm = renderer.shadowMap; let type = sm.type, soft = false;
    Object.defineProperty(sm, 'type', { configurable: true, enumerable: true, get: () => type,
      set(v) { soft = v === THREE.PCFSoftShadowMap; type = soft ? THREE.PCFShadowMap : v; } });
    const draw = renderer.renderBufferDirect, render = sm.render;
    if (packedShadows) renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (packing && material.isMeshDepthMaterial && material.depthPacking === THREE.BasicDepthPacking) { material.depthPacking = THREE.RGBADepthPacking; material.needsUpdate = true; }
      return draw.call(this, camera, scene, geometry, material, object, group);
    };
    sm.render = function (lights, scene, camera) {
      if (!lights.length || lights[0].name === 'kit:shadow') return render.call(this, lights, scene, camera);
      if (soft) for (const l of lights) if (l.shadow && l.shadow.radius === 1) l.shadow.radius = softRadius;
      const pack = packedShadows && type !== THREE.VSMShadowMap; packing = pack;
      try { render.call(this, lights, scene, camera); } finally { packing = false; }
      if (pack) for (const l of lights) {
        const t = l.shadow?.map?.texture;
        if (t && t.minFilter !== THREE.NearestFilter) { t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; }
      }
    };
  };
  hook(); renderer.domElement?.addEventListener?.('webglcontextrestored', hook);
  return renderer;
}

// Removed exports.
export const CubeUVReflectionMapping = THREE.CubeReflectionMapping;
export const LuminanceFormat = THREE.RedFormat, LuminanceAlphaFormat = THREE.RGFormat;
export class WebGLMultipleRenderTargets extends THREE.WebGLRenderTarget {
  constructor(width, height, count, options = {}) { super(width, height, { ...options, count }); this.isWebGLMultipleRenderTargets = true; }
  get texture() { return this.textures; }
  set texture(v) { if (Array.isArray(v)) this.textures = v; else if (this.textures) this.textures[0] = v; }
}
export class Clock {
  constructor(autoStart = true) { this.autoStart = autoStart; this.startTime = 0; this.oldTime = 0; this.elapsedTime = 0; this.running = false; }
  start() { this.startTime = this.oldTime = performance.now(); this.elapsedTime = 0; this.running = true; }
  stop() { this.getElapsedTime(); this.running = false; this.autoStart = false; }
  getElapsedTime() { this.getDelta(); return this.elapsedTime; }
  getDelta() {
    if (this.autoStart && !this.running) { this.start(); return 0; }
    if (!this.running) return 0;
    const t = performance.now(), d = (t - this.oldTime) / 1000; this.oldTime = t; this.elapsedTime += d; return d;
  }
}
