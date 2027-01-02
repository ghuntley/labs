// Per-object motion vectors. Draws that move are noted during the main pass and drawn once more
// into the velocity target, over the camera motion every other pixel gets from its depth.
import * as THREE from '../vendor/three.module.min.js';
import { VEL_PARS, VEL_MAIN, VEL_FRAG } from './taaglsl.js';
import { TUNE } from './tune.js';

const TAG = Symbol('gVel');

export function differs(a, b, n = 16, eps = 1e-5) {
  for (let i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > eps) return true;
  return false;
}

const VERT = `#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
void main(){
#include <skinbase_vertex>
#include <morphinstance_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
#include <skinning_vertex>
#include <project_vertex>
}`;

// Turns a depth-style vertex shader into one that writes motion, or null when it cannot.
export function velocityShader(vs, o = {}) {
  const P = '#include <project_vertex>', K = '#include <skinning_vertex>';
  if (!vs.includes(P)) return null;
  let v = vs.includes(K) ? vs.replace(K, 'vec3 gvRest = transformed;\n' + K) : vs.replace(P, 'vec3 gvRest = transformed;\n' + P);
  if (o.prev) v = v.replace(P, `vec3 gvPrev = transformed;\n{ vec3 transformed = gvPrev;\n${o.prev}\ngvPrev = transformed; }\n#define GV_OLD_POS gvPrev\n${P}`);
  return VEL_PARS + (o.pars || '') + '\n' + v.replace(P, P + '\n' + VEL_MAIN);
}

// The crowd rig of folk/crowd.js keeps its bones in one float texture; read last frame's copy for the old pose.
export function crowdMotion(vs, uniforms) {
  if (!uniforms.uCrowd || !vs.includes('void cSkin()')) return null;
  const a = vs.indexOf('mat4 cBoneM('), b = vs.indexOf('\n}', vs.indexOf('void cSkin()'));
  if (a < 0 || b < a) return null;
  const body = vs.slice(a, b + 2);
  if (!body.includes('uCrowd')) return null;
  const old = body.replace(/\buCrowd\b/g, 'gvOldRig').replace(/\bcBoneM\b/g, 'gvBoneM').replace(/\bcSkin\b/g, 'gvSkin').replace(/\bcSkinM\b/g, 'gvSkinM');
  return { history: 'uCrowd', pars: `uniform highp sampler2D gvOldRig; mat4 gvSkinM;\n${old}`, prev: 'gvSkin(); transformed = (gvSkinM * vec4(position, 1.)).xyz;' };
}

function dataTex(n) {
  const size = Math.max(4, Math.ceil(Math.sqrt(n * 4) / 4) * 4);
  const t = new THREE.DataTexture(new Float32Array(size * size * 4), size, size, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return t;
}

// Whether a transparent draw should loosen the history behind it.
export function reactive(m, o) {
  const u = o.userData?.reactive ?? m.userData?.reactive;
  if (u !== undefined) return !!u && u > 0;
  if (!m.transparent || m.colorWrite === false || m.depthWrite) return false;
  if (m.userData?.fx) return true;
  return !!(o.isPoints || (o.geometry?.isInstancedBufferGeometry && Object.values(o.geometry.attributes).some(a => a.isInstancedBufferAttribute && a.usage === THREE.DynamicDrawUsage)));
}

export function createVelocity(R, draw) {
  const r3 = R.renderer;
  const U = { gvCurVP: { value: new THREE.Matrix4() }, gvOldVP: { value: new THREE.Matrix4() }, gvOldModel: { value: new THREE.Matrix4() }, gvOldData: { value: null }, gvJump: { value: 3 }, gvSceneDepth: { value: null }, gvP: { value: new THREE.Vector4() }, gvOldRig: { value: null } };
  const none = dataTex(1); U.gvOldData.value = U.gvOldRig.value = none;
  const mats = new Map(), owned = new Set(), kept = new Set(), keep = t => { kept.add(t); return t; };
  let custom = new WeakMap(), skels = new WeakMap(), rigs = new WeakMap();
  const list = [], seen = [], seenSkel = [], seenRig = [];
  let frame = 0, n = 0, gen = 0;

  function make(vs, uniforms, defines) {
    const m = new THREE.ShaderMaterial({ name: 'gfx:velocity', vertexShader: vs, fragmentShader: VEL_FRAG, uniforms: { ...uniforms, ...U }, defines, blending: THREE.NoBlending, depthTest: true, depthWrite: true, side: THREE.DoubleSide });
    owned.add(m); return m;
  }
  const stock = inst => { const k = inst ? 'i' : 's'; let m = mats.get(k); if (!m) mats.set(k, m = make(velocityShader(VERT), {}, inst ? { GV_OLD_INST: 1 } : {})); return m; };

  // Geometry shaped in a vertex shader of its own is followed through its depth material.
  function derived(o) {
    const own = o.userData.velocity && typeof o.userData.velocity === 'object' ? o.userData.velocity : null, src = o.customDepthMaterial;
    const key = own || src;
    let e = custom.get(key);
    if (e) return e;
    custom.set(key, e = {});
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader, defines: {} };
    try {
      if (own?.vertexShader) sh.vertexShader = own.vertexShader; else if (src) src.onBeforeCompile(sh, r3);
      if (own?.uniforms) Object.assign(sh.uniforms, own.uniforms);
      const how = own || crowdMotion(sh.vertexShader, sh.uniforms) || {};
      let vs = sh.vertexShader;
      if (how.pars) vs = vs.replace(/void\s+main\s*\(/, () => how.pars + '\nvoid main(');
      vs = velocityShader(vs, { prev: how.prev });
      if (vs) Object.assign(e, { vs, uniforms: sh.uniforms, defines: { ...(src?.defines || {}), ...(own?.defines || {}) }, how, rig: how.history ? sh.uniforms[how.history] : null });
    } catch (err) { console.warn('gfx: velocity', err); }
    return e;
  }
  const shaped = o => (o.userData.velocity && typeof o.userData.velocity === 'object') || (o.customDepthMaterial?.isMeshDepthMaterial && o.customDepthMaterial.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile);

  const host = new THREE.Scene(), proxy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  proxy.frustumCulled = false; host.add(proxy); host.matrixWorldAutoUpdate = false;

  const V = {
    on: false, count: 0, anyReactive: false, onReactive: null, limit: TUNE.velocityDraws,
    begin(on) { frame++; n = 0; seen.length = seenSkel.length = seenRig.length = 0; V.on = on; V.anyReactive = false; V.count = 0; },

    // Called for every draw of the main pass.
    note(geometry, material, object, group) {
      if (material.transparent) {
        if (!V.anyReactive && reactive(material, object)) { V.anyReactive = true; V.onReactive?.(); }
        if (!material.depthWrite) return;
      }
      if (!object.isMesh || object.isBatchedMesh || material.depthWrite === false) return;
      const want = object.userData.velocity ?? material.userData?.velocity;
      if (want === false || (material.isShaderMaterial && !want)) return;
      let s = object[TAG];
      const e = object.matrixWorld.elements;
      if (!s || s.gen !== gen) s = object[TAG] = { prev: new Float64Array(e), at: -9, moving: false, gen, d: shaped(object) ? derived(object) : null };
      if (s.at !== frame) {
        const live = s.at === frame - 1;
        s.at = frame; s.moving = false; s.inst = false;
        if (!live) s.prev.set(e); else if (differs(s.prev, e)) s.moving = true;
        if (s.d && !s.d.vs && !object.isSkinnedMesh) return;
        if (object.isSkinnedMesh && object.skeleton) {
          const sk = object.skeleton; let k = skels.get(sk);
          if (!sk.boneTexture) return;
          if (!k || k.cur.length !== sk.boneMatrices.length) {
            if (k) { k.tex.dispose(); kept.delete(k.tex); }
            const im = sk.boneTexture.image, cur = new Float32Array(sk.boneMatrices.length);
            skels.set(sk, k = { cur, tex: keep(new THREE.DataTexture(cur, im.width, im.height, THREE.RGBAFormat, THREE.FloatType)), at: -9, moving: false });
          }
          if (k.at !== frame) {
            const was = k.at === frame - 1; k.at = frame;
            k.moving = was && differs(k.cur, sk.boneMatrices, k.cur.length, 2e-5);
            if (!was) { k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
            if (k.moving) seenSkel.push(sk);
          }
          s.k = k; if (k.moving) s.moving = true;
        } else if (object.isInstancedMesh) {
          const im = object.instanceMatrix, cnt = object.count;
          if (cnt > 0 && cnt <= TUNE.velocityInstances && (im.usage === THREE.DynamicDrawUsage || (s.ver !== undefined && s.ver !== im.version) || s.itex)) {
            if (!s.itex || s.icap < im.array.length) { if (s.itex) { s.itex.dispose(); kept.delete(s.itex); } s.itex = keep(dataTex(im.array.length / 16)); s.icap = im.array.length; s.iver = -1; }
            if (!live || s.iver === -1) { s.itex.image.data.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; s.icount = cnt; }
            else if (s.iver !== im.version) {
              // instances reshuffled by culling have no usable past
              if (cnt === s.icount || want) s.inst = s.moving = true; else { s.itex.image.data.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; }
              s.icount = cnt;
            }
          }
          s.ver = im.version;
        }
        const rig = s.d?.rig?.value;
        if (rig?.image?.data) {
          let k = rigs.get(rig);
          if (!k) { const im = rig.image, cur = new im.data.constructor(im.data.length); rigs.set(rig, k = { cur, src: im.data, tex: keep(new THREE.DataTexture(cur, im.width, im.height, rig.format, rig.type)), at: -9, ver: -1, moving: false }); }
          if (k.at !== frame) {
            const was = k.at === frame - 1; k.at = frame;
            k.moving = was && k.ver !== rig.version;
            if (!was) { k.cur.set(k.src); k.tex.needsUpdate = true; k.ver = rig.version; }
            if (k.moving) { k.next = rig.version; seenRig.push(k); }
          }
          s.rig = k; if (k.moving) s.moving = true;
        } else if (s.d?.how?.prev && live) s.moving = true;
        if (s.moving) seen.push(object);
      }
      if (!s.moving || n >= V.limit) return;
      const d = list[n] ||= {}; n++;
      d.g = geometry; d.m = material; d.o = object; d.grp = group; d.s = s;
      d.start = geometry.drawRange.start; d.count = geometry.drawRange.count; d.index = geometry.index;
    },

    render(camera, target, cur, old, depth) {
      V.count = n;
      if (n) {
        U.gvCurVP.value.copy(cur); U.gvOldVP.value.copy(old); U.gvSceneDepth.value = depth; U.gvJump.value = TUNE.velocityJumpM;
        const ac = r3.autoClear; r3.autoClear = false; r3.setRenderTarget(target); r3.clear(false, true, false);
        try { r3.render(host, camera); } finally { r3.autoClear = ac; }
      }
      for (const o of seen) { const s = o[TAG]; s.prev.set(o.matrixWorld.elements); if (s.inst) { s.itex.image.data.set(o.instanceMatrix.array); s.itex.needsUpdate = true; s.iver = o.instanceMatrix.version; } }
      for (const sk of seenSkel) { const k = skels.get(sk); k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
      for (const k of seenRig) { k.cur.set(k.src); k.tex.needsUpdate = true; k.ver = k.next; }
      for (let i = 0; i < n; i++) { const d = list[i]; d.g = d.m = d.o = d.grp = d.s = d.index = null; }
      n = 0; seen.length = seenSkel.length = seenRig.length = 0;
    },
    reset() { frame += 2; },
    clear() { for (const t of kept) t.dispose(); kept.clear(); skels = new WeakMap(); rigs = new WeakMap(); gen++; frame += 2; },
    dispose() { V.clear(); for (const m of owned) m.dispose(); owned.clear(); mats.clear(); custom = new WeakMap(); none.dispose(); proxy.geometry.dispose(); proxy.material.dispose(); },
  };

  proxy.onBeforeRender = (rr, sc, camera) => {
    for (let i = 0; i < n; i++) {
      const d = list[i], o = d.o, s = d.s, g = d.g, D = s.d?.vs ? s.d : null;
      let m;
      if (D) { const k = s.inst ? 'i' : 's'; m = D[k] ||= make(D.vs, D.uniforms, { ...D.defines, ...(s.inst ? { GV_OLD_INST: 1 } : {}) }); }
      else m = stock(s.inst);
      U.gvOldModel.value.fromArray(s.prev);
      U.gvOldData.value = o.isSkinnedMesh && s.k ? s.k.tex : s.inst ? s.itex : none;
      U.gvOldRig.value = s.rig ? s.rig.tex : none;
      U.gvP.value.set(camera.near, camera.far, D ? .01 : .02, 1);
      m.side = d.m.side; m.uniformsNeedUpdate = true;
      o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
      const r = g.drawRange, st = r.start, ct = r.count, ix = g.index;
      r.start = d.start; r.count = d.count; if (ix !== d.index) g.index = d.index;
      try { draw.call(r3, camera, null, g, m, o, d.grp); }
      finally { r.start = st; r.count = ct; if (ix !== d.index) g.index = ix; }
    }
  };
  return V;
}
