// Per-object motion vectors. Draws that move are noted during the main pass and drawn once more
// into the velocity target, over the camera motion every other pixel gets from its depth.
import * as THREE from '../vendor/three.js';
import { VEL_PARS, VEL_MAIN, VEL_FRAG_PARS, VEL_FRAG } from './taaglsl.js';
import { TUNE } from './tuning.js';

const TAG = Symbol('gqVel');
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;

export function moved(a, b, eps = 1e-5) {
  for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > eps) return true;
  return false;
}
function differs(a, b, n, eps = 1e-5) {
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
const FRAG = 'void main(){ }';

// Turns a depth-style shader pair into one that writes motion. Returns null when it cannot.
export function velocityShader(vs, fs, o = {}) {
  if (!vs.includes('#include <project_vertex>') || !MAIN.test(vs) || !MAIN.test(fs)) return null;
  let v = vs;
  const skin = '#include <skinning_vertex>';
  if (v.includes(skin)) v = v.replace(skin, 'vec3 gqRest = transformed;\n' + skin);
  else v = v.replace('#include <project_vertex>', 'vec3 gqRest = transformed;\n#include <project_vertex>');
  if (o.prev) v = v.replace('#include <project_vertex>', `vec3 gqPrev = transformed;\n{ vec3 transformed = gqPrev;\n${o.prev}\ngqPrev = transformed; }\n#define GQ_OLD_POS gqPrev\n#include <project_vertex>`);
  v = VEL_PARS + (o.pars || '') + '\n' + v.replace('#include <project_vertex>', '#include <project_vertex>\n' + VEL_MAIN);
  const f = VEL_FRAG_PARS + fs.replace(MAIN, 'void gqInner(){') + `\nvoid main(){ gqInner(); ${VEL_FRAG} }`;
  return { vs: v, fs: f };
}

function dataTex(n) {
  const size = Math.max(4, Math.ceil(Math.sqrt(n * 4) / 4) * 4), arr = new Float32Array(size * size * 4);
  const t = new THREE.DataTexture(arr, size, size, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return t;
}

const lit = m => m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial;
// How readily a draw sheds the history behind it, 0..1.
export function reactive(m, o) {
  const u = o.userData?.reactive ?? m.userData?.reactive;
  if (u !== undefined) return u === true ? 1 : Math.max(0, Math.min(1, +u || 0));
  if (!m.transparent || m.colorWrite === false) return 0;
  if (o.userData?.fx) return m.depthWrite ? 0.35 : 1;
  if (m.depthWrite || lit(m) || m.userData?.gfx) return 0; // glass and decals stay put
  return 1;
}

export function createVelocity(R) {
  const r3 = R.renderer;
  const U = { gqCurVP: { value: new THREE.Matrix4() }, gqOldVP: { value: new THREE.Matrix4() }, gqOldModel: { value: new THREE.Matrix4() }, gqOldData: { value: null }, gqJump: { value: 3 }, gqSceneDepth: { value: null }, gqVelP: { value: new THREE.Vector4() } };
  const none = dataTex(1); U.gqOldData.value = none;
  const mats = new Map(), custom = new WeakMap(), owned = new Set();
  let skels = new WeakMap();
  const list = [], seen = [], seenSkel = [];
  let frame = 0, n = 0, gen = 0;
  const kept = new Set(), keep = t => { kept.add(t); return t; };

  function make(vs, fs, uniforms, defines) {
    const m = new THREE.ShaderMaterial({ name: 'gfx:velocity', vertexShader: vs, fragmentShader: fs, uniforms: { ...uniforms, ...U }, defines, blending: THREE.NoBlending, depthTest: true, depthWrite: true, side: THREE.DoubleSide });
    m.defaultAttributeValues = { color: [1, 1, 1], edge: [0, 0, 0, 0], surf: [0, 0, 0, 0], uv: [0, 0] };
    owned.add(m);
    return m;
  }
  function stock(inst) {
    const k = inst ? 'i' : 's';
    let m = mats.get(k);
    if (!m) { const s = velocityShader(VERT, FRAG); mats.set(k, (m = make(s.vs, s.fs, {}, inst ? { GQ_OLD_INST: '' } : {}))); m.userData.stock = true; }
    return m;
  }
  // Geometry shaped in a vertex shader of its own is followed through its depth material.
  function derived(o, src, inst) {
    const own = o.userData.velocity && typeof o.userData.velocity === 'object' ? o.userData.velocity : null;
    const key = own || src;
    let e = custom.get(key);
    if (!e) {
      e = {}; custom.set(key, e);
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader, defines: {} };
      try {
        if (own?.vertexShader) { sh.vertexShader = own.vertexShader; Object.assign(sh.uniforms, own.uniforms); }
        else if (src) src.onBeforeCompile(sh, r3);
        if (own?.uniforms) Object.assign(sh.uniforms, own.uniforms);
        const s = velocityShader(sh.vertexShader, FRAG, { prev: own?.prev, pars: own?.pars });
        if (s) e.sh = { ...s, uniforms: sh.uniforms, defines: { ...(src?.defines || {}), ...(own?.defines || {}) }, plain: !own && !/transformed\s*[-+*/]?=[^=]|cyPos\s*[-+*/]?=[^=]|gl_Position\s*[-+*/]?=[^=]/.test(sh.vertexShader.replace('cyPos = vec3(position);', '')) };
      } catch (err) { console.warn('gfx: velocity', err); }
    }
    if (!e.sh) return null;
    if (e.sh.plain && src.userData.gfxShadow) return stock(inst);
    const k = inst ? 'i' : 's';
    return (e[k] ||= make(e.sh.vs, e.sh.fs, e.sh.uniforms, { ...e.sh.defines, ...(inst ? { GQ_OLD_INST: '' } : {}) }));
  }

  const host = new THREE.Scene(), proxy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  proxy.frustumCulled = false; host.add(proxy); host.matrixWorldAutoUpdate = false;
  let draw = null;

  const V = {
    on: false, count: 0, anyReactive: false, onReactive: null,
    set draw(f) { draw = f; },
    begin(on) { frame++; n = 0; seen.length = 0; seenSkel.length = 0; V.on = on; V.anyReactive = false; V.count = 0; },

    // Called for every draw of the main pass.
    note(geometry, material, object, group) {
      let mark = 1;
      if (material.transparent || object.userData.reactive || material.userData?.reactive) {
        const k = reactive(material, object);
        if (material.depthWrite && k > 0 && object.isMesh) mark = 1.5 + k;
        else if (k > 0 && !V.anyReactive) { V.anyReactive = true; V.onReactive?.(); }
        if (!material.depthWrite) return;
      }
      if (!object.isMesh || object.isBatchedMesh || material.isShaderMaterial && !object.userData.velocity || material.depthWrite === false) return;
      const want = object.userData.velocity ?? material.userData?.velocity;
      if (want === false) return;
      let s = object[TAG];
      const e = object.matrixWorld.elements;
      if (!s || s.gen !== gen) s = object[TAG] = { prev: new Float64Array(e), at: -9, moving: false, gen };
      if (s.at !== frame) {
        const live = s.at === frame - 1;
        s.at = frame; s.moving = false; s.inst = false; s.mark = mark;
        if (!live) s.prev.set(e);
        else if (moved(s.prev, e)) s.moving = true;
        if (object.isSkinnedMesh && object.skeleton) {
          const sk = object.skeleton; let k = skels.get(sk);
          if (!sk.boneTexture) return;
          if (!k || k.cur.length !== sk.boneMatrices.length) {
            k?.tex.dispose();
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
          if (cnt > 0 && cnt <= TUNE.velocityInstances && (im.usage === THREE.DynamicDrawUsage || s.ver !== undefined && s.ver !== im.version)) {
            if (!s.itex || s.icap < im.array.length) { s.itex?.dispose(); s.itex = keep(dataTex(im.array.length / 16)); s.icap = im.array.length; s.iver = -1; }
            if (!live || s.iver === -1) { s.itex.image.data.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; s.icount = cnt; }
            else if (s.iver !== im.version) {
              // instances reshuffled by culling have no usable past
              if (cnt === s.icount || object.userData.velocity) { s.inst = s.moving = true; } else { s.itex.image.data.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; }
              s.icount = cnt;
            }
          }
          s.ver = im.version;
        }
        if (want && typeof want === 'object' && want.prev && live) s.moving = true;
        if (mark > 1) s.moving = true;
        if (s.moving) seen.push(object);
      }
      if (!s.moving || n >= TUNE.velocityDraws) return;
      const d = list[n] ||= {}; n++;
      d.g = geometry; d.m = material; d.o = object; d.grp = group; d.s = s;
      d.start = geometry.drawRange.start; d.count = geometry.drawRange.count; d.index = geometry.index;
    },

    // Draw the noted objects. `target` is bound by the caller.
    render(camera, target, cur, old, depth) {
      V.count = n;
      if (n) {
        U.gqCurVP.value.copy(cur); U.gqOldVP.value.copy(old); U.gqSceneDepth.value = depth; U.gqJump.value = TUNE.velocityJumpM;
        V.cam = camera;
        r3.setRenderTarget(target); r3.clear(false, true, false);
        const ac = r3.autoClear; r3.autoClear = false;
        try { r3.render(host, camera); } finally { r3.autoClear = ac; }
      }
      for (const o of seen) o[TAG].prev.set(o.matrixWorld.elements);
      for (const sk of seenSkel) { const k = skels.get(sk); k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
      for (const o of seen) { const s = o[TAG]; if (s.inst) { s.itex.image.data.set(o.instanceMatrix.array); s.itex.needsUpdate = true; s.iver = o.instanceMatrix.version; } }
      for (let i = 0; i < n; i++) { const d = list[i]; d.g = d.m = d.o = d.grp = d.s = d.index = null; }
      n = 0; seen.length = 0; seenSkel.length = 0;
    },
    // Forget the past, after a cut.
    reset() { frame += 2; },
    // Free the copies kept for skeletons and instances.
    clear() { for (const t of kept) t.dispose(); kept.clear(); skels = new WeakMap(); gen++; frame += 2; },
    dispose() { V.clear(); for (const m of owned) m.dispose(); owned.clear(); mats.clear(); skels = new WeakMap(); none.dispose(); proxy.geometry.dispose(); proxy.material.dispose(); },
  };

  proxy.onBeforeRender = (rr, sc, camera) => {
    for (let i = 0; i < n; i++) {
      const d = list[i], o = d.o, s = d.s, g = d.g;
      const cd = o.customDepthMaterial || V.shapeOf?.(o, d.m), own = o.userData.velocity && typeof o.userData.velocity === 'object';
      const shaped = own || (cd && cd.isMeshDepthMaterial && cd.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile);
      let m = shaped ? derived(o, cd, s.inst) : null;
      const tol = s.mark > 1 ? 0.2 : m ? 0.01 : 0.02;
      if (!m) { if (shaped && !o.isSkinnedMesh && s.mark <= 1) continue; m = stock(s.inst); }
      U.gqOldModel.value.fromArray(s.prev);
      U.gqOldData.value = o.isSkinnedMesh && s.k ? s.k.tex : s.inst ? s.itex : none;
      U.gqVelP.value.set(camera.near, camera.far, tol, s.mark > 1 ? s.mark : own || m.userData.stock || o.isSkinnedMesh ? 1 : 1.7);
      m.side = d.m.side; m.uniformsNeedUpdate = true;
      o.normalMatrix?.getNormalMatrix(o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld));
      o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
      const r = g.drawRange, st = r.start, ct = r.count, ix = g.index;
      r.start = d.start; r.count = d.count; if (ix !== d.index) g.index = d.index;
      try { draw.call(r3, camera, null, g, m, o, d.grp); }
      finally { r.start = st; r.count = ct; if (ix !== d.index) g.index = ix; }
    }
  };
  return V;
}
