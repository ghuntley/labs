import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { buildRoom, buildEnvironment } from './room.js';
import { Post } from './post.js';
import { SEAT_R, SEAT_ANGLES } from './layout.js';

export const QUALITY = ['low', 'medium', 'high'];

export function detectQuality(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  if (SOFT.test(name)) return { level: 0, software: true };
  const mobile = matchMedia('(pointer: coarse)').matches;
  return { level: mobile || (navigator.deviceMemory || 8) < 4 ? 1 : 2, software: false };
}

export function seatTransform(i, o) {
  const a = SEAT_ANGLES[i];
  o.position.set(Math.sin(a) * SEAT_R, 0, Math.cos(a) * SEAT_R); o.rotation.set(0, a, 0); o.updateMatrixWorld(true);
  return o;
}

export function createRenderer(canvas, preserve = false) {
  // software rasterizers skip multisampling
  let soft = false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
    soft = !!ext && SOFT.test(String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)));
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* the real context will report it */ }
  return new THREE.WebGLRenderer({ canvas, antialias: !soft, powerPreference: 'high-performance', preserveDrawingBuffer: preserve, stencil: false });
}
const SOFT = /swiftshader|llvmpipe|software|basic render/i;

export class Stage {
  constructor(renderer, { quality = null } = {}) {
    const r = (this.renderer = renderer);
    const det = detectQuality(r);
    this.software = det.software;
    this.q = quality ?? det.level;
    r.shadowMap.enabled = this.q > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x15110f);
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.03, 40);
    this.scene.add(this.camera);
    this.scene.environment = buildEnvironment(r);
    this.scene.environmentIntensity = 0.55;
    this.room = buildRoom(this.scene, { quality: this.q });

    // key: the pendant, pushed off-axis so hands get modelling light
    const key = (this.key = new THREE.SpotLight(0xffe2c4, 5.5, 6, 0.95, 0.8, 1.6));
    key.position.set(0.9, 2.5, 1.0); key.target.position.set(0, 0.7, 0.2);
    key.castShadow = this.q > 0;
    const sm = this.q > 1 ? 2048 : 1024; key.shadow.mapSize.set(sm, sm);
    key.shadow.camera.near = 0.8; key.shadow.camera.far = 4; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 3;
    this.scene.add(key, key.target);
    // dusk through the window: rim on the far side
    const rim = (this.rim = new THREE.DirectionalLight(0xffa27a, 0.9)); rim.position.set(-1.5, 2.2, -4); this.scene.add(rim);
    const fill = new THREE.HemisphereLight(0x9aa4d0, 0x4a3828, 0.7); this.scene.add(fill);
    this.fill = fill;
    // practicals
    const warm = (x, y, z, i, d, c = 0xffa860) => { const l = new THREE.PointLight(c, i, d, 1.5); l.position.set(x, y, z); this.scene.add(l); return l; };
    this.lite = this.software && this.q === 0;
    if (!this.lite) warm(-2.6, 1.9, 0, 2.2, 5, 0xffb878);
    if (this.q > 0) { warm(2.6, 1.7, -0.9, 2.0, 5, 0xffb878); warm(0, 2.5, -2.6, 0.8, 4); }
    // soft frontal fill for the first-person hands
    this.handFill = warm(-0.5, 1.5, 1.7, 0.35, 3, 0xdfe8ff);

    if (this.q > 0) { this.post = new Post(r, { samples: this.q > 1 ? 4 : 2, levels: this.q > 1 ? 5 : 4 }); r.toneMapping = THREE.NoToneMapping; }
    else { r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.62; }
    if (this.lite) { this.scene.environment = null; fill.intensity = 1.5; fill.groundColor.set(0x6a5040); }
    this.scale = 1; this.time = 0;
    this.fx = { slow: 0, flash: 0, fade: 1, exposure: 1.0 };
  }
  /** Lite mode: true once the last frame has really finished, so frames never queue up ahead of input. */
  idle(now, gap) {
    const gl = this.renderer.getContext();
    if (this.fence) {
      if (gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED && now - this.drewAt < 2000) return false;
      gl.deleteSync(this.fence); this.fence = null;
      this.rest = now + Math.max(0, (now - this.drewAt) * 0.5);
    }
    return now >= (this.rest || 0) && now - (this.drewAt || 0) >= gap;
  }
  mark(now) { const gl = this.renderer.getContext(); this.drewAt = now; this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
  get maxRatio() { return this.lite ? Math.min(0.6, 480 / Math.max(this.w || 800, this.h || 600)) : [1, 1.5, 2][this.q]; }
  /** Software rasterizers get diffuse-only stand-ins for every lit material. */
  simplify() { if (this.lite) simplifyMaterials(this.scene); }
  resize(w, h, ratio) {
    this.w = w; this.h = h;
    const pr = ratio ?? Math.min(devicePixelRatio || 1, this.maxRatio) * this.scale;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.post?.setSize(v.x, v.y);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  render(dt) {
    this.time += dt; this.room.update(this.time);
    if (this.post) {
      const u = this.post.u; u.time.value = this.time; u.slow.value = this.fx.slow; u.flash.value = this.fx.flash; u.fade.value = this.fx.fade; u.exposure.value = this.fx.exposure;
      this.post.render(this.scene, this.camera);
    } else this.renderer.render(this.scene, this.camera);
  }
}

const liteCache = new Map();
export function liteMaterial(m) {
  if (!m || !m.isMeshStandardMaterial) return m;
  let l = liteCache.get(m);
  if (l) return l;
  l = new THREE.MeshLambertMaterial({
    color: m.color, map: m.map, emissive: m.emissive, emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest,
    depthWrite: m.depthWrite, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits,
  });
  l.color = m.color; l.emissive = m.emissive;
  if (m.metalness > 0.5) { l.emissive = m.color.clone().multiplyScalar(0.25); l.emissiveIntensity = 1; }
  else Object.defineProperty(l, 'emissiveIntensity', { get: () => m.emissiveIntensity, set() {} });
  const key = m.customProgramCacheKey();
  if (key === 'padshell' || key === 'outfit' || key === 'dome') { l.onBeforeCompile = m.onBeforeCompile; l.customProgramCacheKey = m.customProgramCacheKey; }
  liteCache.set(m, l);
  return l;
}
function simplifyMaterials(root) { root.traverse(o => { if (o.isMesh && !Array.isArray(o.material)) o.material = liteMaterial(o.material); }); }
