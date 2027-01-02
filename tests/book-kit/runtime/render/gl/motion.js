// Per-object motion vectors and a reactive mask for TAA and motion blur. Only objects that ask for it
// are drawn here; everything else reprojects with the camera.
import * as THREE from '../../three.gl.js';
import { target, targetBytes } from './pass.js';

const VERT = `#include <common>
#include <skinning_pars_vertex>
uniform mat4 curVP, prevVP, prevModel; uniform float keep;
varying vec4 vCur, vPrev;
void main(){
#include <skinbase_vertex>
#include <begin_vertex>
#include <skinning_vertex>
  vec4 p = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  vCur = curVP * modelMatrix * p;
  vPrev = keep > 0.5 ? vCur : prevVP * prevModel * p;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
}`;
const FRAG = `uniform highp sampler2D tDepth; uniform vec4 mp; // 1/w, 1/h, reactive, has motion
varying vec4 vCur, vPrev;
void main(){
  float d = texture2D(tDepth, gl_FragCoord.xy * mp.xy).r;
  if (gl_FragCoord.z > d + 2e-5 + (1.0 - d) * 0.01) discard;
  vec2 v = (vCur.xy / vCur.w - vPrev.xy / max(vPrev.w, 1e-4)) * 0.5;
  gl_FragColor = vec4(v, mp.w, mp.z);
}`;

export function createMotion(renderer) {
  const items = new Map(), prev = new WeakMap(); let rt = null, mat = null, job = null;
  // Draws happen inside a render call of an otherwise empty scene, where three's state is valid.
  const host = new THREE.Scene(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const trigger = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false })); trigger.frustumCulled = false; host.add(trigger);
  trigger.onBeforeRender = () => {
    if (!job) return; const { camera, cut } = job, u = mat.uniforms;
    for (const it of items.values()) {
      if (!it.enabled) continue;
      let shown = true; for (let p = it.root; p; p = p.parent) if (!p.visible) { shown = false; break; }
      if (!shown) continue;
      u.keep.value = it.keep ? 1 : 0; u.mp.value.z = it.reactive; u.mp.value.w = it.motion ? 1 : 0;
      it.root.traverseVisible(o => {
        if (!o.isMesh || !o.geometry) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m?.transparent && !it.reactive) return;
        let pm = prev.get(o); if (!pm) prev.set(o, (pm = o.matrixWorld.clone()));
        u.prevModel.value.copy(cut ? o.matrixWorld : pm); pm.copy(o.matrixWorld);
        mat.uniformsNeedUpdate = true;
        const groups = Array.isArray(o.material) ? o.geometry.groups : [null];
        for (const gr of groups) renderer.renderBufferDirect(camera, host, o.geometry, mat, o, gr);
      });
    }
  };
  const M = {
    get size() { return items.size; },
    // o: { reactive 0..1, keep (moves with the camera), motion }
    add(obj, o = {}) {
      const root = obj.root?.isObject3D ? obj.root : obj;
      const h = { root, reactive: o.reactive === true ? 1 : +o.reactive || 0, keep: !!o.keep || !!o.attached, motion: o.motion ?? true, enabled: true, remove() { items.delete(root); } };
      h.dispose = h.remove; items.set(root, h); return h;
    },
    clear() { items.clear(); },
    render(camera, vp, prevVP, depth, w, h, cut) {
      if (!items.size) return null;
      mat ||= new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
        uniforms: { curVP: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() }, prevModel: { value: new THREE.Matrix4() }, keep: { value: 0 }, tDepth: { value: null }, mp: { value: new THREE.Vector4() } } });
      if (!rt || rt.width !== w || rt.height !== h) { rt?.dispose(); rt = target(w, h, { filter: THREE.NearestFilter, name: 'velocity' }); }
      const u = mat.uniforms, before = renderer.getRenderTarget(), ac = renderer.autoClear;
      u.curVP.value.copy(vp); u.prevVP.value.copy(cut ? vp : prevVP); u.tDepth.value = depth; u.mp.value.set(1 / w, 1 / h, 0, 0);
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false;
      job = { camera, cut };
      try { renderer.render(host, camera); } finally { job = null; renderer.autoClear = ac; renderer.setRenderTarget(before); }
      return rt.texture;
    },
    bytes: () => targetBytes(rt),
    reset() { rt = null; },
    dispose() { rt?.dispose(); mat?.dispose(); items.clear(); },
  };
  return M;
}
