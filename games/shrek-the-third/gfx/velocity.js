// Per-object motion vectors. Draws that move are noted during the main pass and drawn once more
// into the velocity target, over the camera motion every other pixel gets from its depth.
import * as THREE from '../vendor/three.module.min.js';
import { VEL_PARS, VEL_THEN, velOut, VEL_FRAG } from './taagsl.js';
import { TAA } from './tuning.js';
import { specOf } from './shade.js';

const TAG = Symbol('s3vel');
const differs = (a, b, n, eps) => { for (let i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > eps) return true; return false; };

const STOCK = `#include <common>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
void main(){
#include <skinbase_vertex>
#include <morphinstance_vertex>
#include <begin_vertex>
vec3 velRest = transformed;
#include <morphtarget_vertex>
#include <skinning_vertex>
#include <project_vertex>
${VEL_THEN}
vec4 velNow = vec4(transformed, 1.);
#ifdef USE_INSTANCING
velNow = instanceMatrix * velNow;
#endif
${velOut('modelMatrix * velNow')}
}`;

// Turns the vertex shader of a patched material into one that also finds where each vertex was.
// `prev` is GLSL that moves `transformed` to where it was a frame ago.
export function velocityVertex(vs, prev) {
  const skin = '#include <skinning_vertex>', at = 'vW = s3w.xyz;';
  if (!vs.includes(skin) || !vs.includes(at) || !vs.includes('vec4 s3w = vec4(transformed, 1.);')) return null;
  let v = vs.replace(skin, 'vec3 velRest = transformed;\n' + skin);
  v = v.replace('vec4 s3w = vec4(transformed, 1.);', `${prev ? `{ vec3 keep = transformed; transformed = velRest;\n${prev}\nvelRest = transformed; transformed = keep; }\n#define VEL_PREV` : ''}
vec4 s3w = vec4(transformed, 1.);`);
  v = v.replace(at, `${at}\n${VEL_THEN}\nvelThen.xyz += s3w.xyz - velRaw;\n${velOut('s3w')}`);
  v = v.replace('s3w = modelMatrix * s3w;', 's3w = modelMatrix * s3w; vec3 velRaw = s3w.xyz;');
  return VEL_PARS + v;
}

function dataTex(n) {
  const size = Math.max(4, Math.ceil(Math.sqrt(n * 4) / 4) * 4);
  const t = new THREE.DataTexture(new Float32Array(size * size * 4), size, size, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return t;
}

export function createVelocity(r3, draw) {
  const U = { velCur: { value: new THREE.Matrix4() }, velOld: { value: new THREE.Matrix4() }, velModel: { value: new THREE.Matrix4() }, velData: { value: null }, velJump: { value: TAA.velJumpM }, velDepth: { value: null }, velP: { value: new THREE.Vector4() } };
  const none = dataTex(1); U.velData.value = none;
  const stock = {}, owned = new Set(), kept = new Set();
  let custom = new WeakMap(), skels = new WeakMap();
  const list = [], seen = [], seenSkel = [];
  let frame = 0, n = 0, gen = 0;
  const keep = t => { kept.add(t); return t; }, drop = t => { if (t) { t.dispose(); kept.delete(t); } };

  const make = (vs, uniforms, defines, colors) => {
    const m = new THREE.ShaderMaterial({ name: 'gfx:velocity', vertexShader: vs, fragmentShader: VEL_FRAG, uniforms: { ...uniforms, ...U }, defines, vertexColors: !!colors, blending: THREE.NoBlending, depthTest: true, depthWrite: true });
    owned.add(m); return m;
  };
  const stockFor = inst => (stock[inst ? 1 : 0] ||= make(VEL_PARS + STOCK, {}, inst ? { VEL_INST: '' } : {}));

  // Materials that shape their own vertices lend their vertex shader.
  function shaped(src, own, inst) {
    const key = own || src; let e = custom.get(key);
    if (!e || e.ver !== src.version) {
      e = { ver: src.version, vs: null }; custom.set(key, e);
      const s = specOf(src);
      if (s || own) {
        try {
          const lib = THREE.ShaderLib.physical, sh = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} };
          src.onBeforeCompile(sh, r3);
          e.vs = velocityVertex(sh.vertexShader, own?.prev); e.u = { ...sh.uniforms, ...(own?.uniforms || {}) };
        } catch { e.vs = null; }
      }
    }
    if (!e.vs) return null;
    const k = inst ? 'i' : 's';
    return (e[k] ||= make(e.vs, e.u, { ...(src.defines || {}), ...(inst ? { VEL_INST: '' } : {}) }, src.vertexColors));
  }

  const host = new THREE.Scene(), proxy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  proxy.frustumCulled = false; host.add(proxy); host.matrixWorldAutoUpdate = false;

  const V = {
    count: 0, budget: TAA.velDraws, skinOnly: false,
    begin() { frame++; n = 0; seen.length = 0; seenSkel.length = 0; V.count = 0; },

    // After every opaque draw of the main pass.
    note(geometry, material, object, group) {
      if (!object.isMesh || object.isBatchedMesh || material.isShaderMaterial || material.depthWrite === false) return;
      const skinned = object.isSkinnedMesh && object.skeleton;
      if (V.skinOnly && !skinned && !specOf(material)?.fig) return;
      const want = object.userData.velocity ?? material.userData.velocity;
      if (want === false) return;
      let s = object[TAG]; const e = object.matrixWorld.elements;
      if (!s || s.gen !== gen) s = object[TAG] = { prev: new Float64Array(e), at: -9, moving: false, gen };
      if (s.at !== frame) {
        const live = s.at === frame - 1;
        s.at = frame; s.moving = false; s.inst = false;
        if (!live) s.prev.set(e); else if (differs(s.prev, e, 16, 1e-5)) s.moving = true;
        if (skinned) {
          const sk = object.skeleton; if (!sk.boneTexture) return;
          let k = skels.get(sk);
          if (!k || k.cur.length !== sk.boneMatrices.length) {
            drop(k?.tex);
            const im = sk.boneTexture.image, cur = new Float32Array(sk.boneMatrices.length);
            k = { cur, tex: keep(new THREE.DataTexture(cur, im.width, im.height, THREE.RGBAFormat, THREE.FloatType)), at: -9, moving: false };
            skels.set(sk, k);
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
          if (cnt > 0 && cnt <= TAA.velInstances && s.ver !== undefined && (s.itex || s.ver !== im.version)) {
            if (!s.itex || s.icap < im.array.length) { drop(s.itex); s.itex = keep(dataTex(im.array.length / 16)); s.icap = im.array.length; s.iver = -1; }
            // fewer instances than before means the rest have shifted places
            if (!live || s.iver === -1 || (cnt < s.cnt && !want)) { s.itex.image.data.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; }
            else if (s.iver !== im.version) s.inst = s.moving = true;
          }
          s.ver = im.version; s.cnt = cnt;
        }
        if (want && want.prev && live) s.moving = true;
        if (s.moving) seen.push(object);
      }
      if (!s.moving || n >= V.budget) return;
      const d = list[n] ||= {}; n++;
      d.g = geometry; d.m = material; d.o = object; d.grp = group; d.s = s; d.own = want && typeof want === 'object' ? want : null;
      d.start = geometry.drawRange.start; d.count = geometry.drawRange.count; d.index = geometry.index;
    },

    render(camera, target, cur, old, depth) {
      V.count = n;
      if (n) {
        U.velCur.value.copy(cur); U.velOld.value.copy(old); U.velDepth.value = depth;
        r3.setRenderTarget(target); r3.clear(false, true, false);
        r3.render(host, camera);
      }
      for (const o of seen) {
        const s = o[TAG]; s.prev.set(o.matrixWorld.elements);
        if (s.inst) { s.itex.image.data.set(o.instanceMatrix.array); s.itex.needsUpdate = true; s.iver = o.instanceMatrix.version; }
      }
      for (const sk of seenSkel) { const k = skels.get(sk); k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
      for (let i = 0; i < n; i++) { const d = list[i]; d.g = d.m = d.o = d.grp = d.s = d.index = d.own = null; }
      n = 0; seen.length = 0; seenSkel.length = 0;
    },
    reset() { frame += 2; },
    clear() { for (const t of kept) t.dispose(); kept.clear(); skels = new WeakMap(); gen++; frame += 2; },
    dispose() { V.clear(); for (const m of owned) m.dispose(); owned.clear(); custom = new WeakMap(); delete stock[0]; delete stock[1]; },
  };

  proxy.onBeforeRender = (rr, sc, camera) => {
    for (let i = 0; i < n; i++) {
      const d = list[i], o = d.o, s = d.s, g = d.g;
      // fur shells: the innermost one speaks for all of them
      const fur = o.isSkinnedMesh && g.isInstancedBufferGeometry, shells = g.instanceCount;
      let m = d.m.isMeshStandardMaterial ? shaped(d.m, d.own, s.inst) : null;
      if (!m) m = stockFor(s.inst);
      U.velModel.value.fromArray(s.prev);
      U.velData.value = o.isSkinnedMesh && s.k ? s.k.tex : s.inst ? s.itex : none;
      U.velP.value.set(camera.near, camera.far, 0.01, fur ? 1 + TAA.furReachM : 1 + (d.own?.reach || 0));
      if (fur) g.instanceCount = 1;
      m.side = d.m.side; m.uniformsNeedUpdate = true;
      o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
      const r = g.drawRange, st = r.start, ct = r.count, ix = g.index;
      r.start = d.start; r.count = d.count; if (ix !== d.index) g.index = d.index;
      try { draw.call(r3, camera, null, g, m, o, d.grp); }
      finally { r.start = st; r.count = ct; if (ix !== d.index) g.index = ix; if (fur) g.instanceCount = shells; }
    }
  };
  return V;
}
