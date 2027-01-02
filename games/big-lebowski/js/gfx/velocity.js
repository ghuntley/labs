// Per-object motion vectors. Draws that move are noted during the main pass and drawn once more
// into the motion target, over the camera motion every other pixel gets from its depth.
import * as THREE from './three.js';
import { VEL_PARS, VEL_MAIN, VEL_FRAG_PARS, VEL_FRAG } from './taashaders.js';
import { TUNE } from './tuning.js';

const TAG = Symbol('velocity');
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;

export function moved(a, b, eps = 1e-5) {
  for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > eps) return true;
  return false;
}
function differs(a, b, n, eps = 1e-5) {
  for (let i = 0; i < n; i++) if (Math.abs(a[i] - b[i]) > eps) return true;
  return false;
}

// Whether a compact, roughly round body turned sharply between two frames.
export function spins(a, b, g) {
  const la = Math.hypot(a[0], a[1], a[2]) || 1, lb = Math.hypot(b[0], b[1], b[2]) || 1;
  const c1 = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb), c2 = (a[4] * b[4] + a[5] * b[5] + a[6] * b[6]) / ((Math.hypot(a[4], a[5], a[6]) * Math.hypot(b[4], b[5], b[6])) || 1);
  if (Math.min(c1, c2) > Math.cos(TUNE.velocitySpinDeg * Math.PI / 180)) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const S = g.boundingSphere; if (!S || S.center.length() > S.radius * 0.25 || S.radius * lb > 1) return false;
  if (!g.boundingBox) g.computeBoundingBox();
  const B = g.boundingBox, d = [B.max.x - B.min.x, B.max.y - B.min.y, B.max.z - B.min.z].sort((p, q) => p - q);
  return d[1] > d[2] * 0.85;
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

// Code written for a lit material's vertex shader may lean on `skinMatrix` and the normals, which a depth shader leaves out.
const DEPTH_NORMALS = /#ifdef USE_DISPLACEMENTMAP\s*#include <beginnormal_vertex>\s*#include <morphnormal_vertex>\s*#include <skinnormal_vertex>\s*#endif/;
export function withNormals(vs, extra = '') {
  const all = vs + extra;
  if (!/\b(skinMatrix|objectNormal|transformedNormal|vNormal)\b/.test(all)) return vs;
  const N = '#include <beginnormal_vertex>\n#include <morphnormal_vertex>\n#include <skinnormal_vertex>\n#include <defaultnormal_vertex>\n#include <normal_vertex>';
  let v;
  if (DEPTH_NORMALS.test(vs)) v = vs.replace(DEPTH_NORMALS, N);
  else if (vs.includes('#include <skinbase_vertex>') && !vs.includes('#include <beginnormal_vertex>')) v = vs.replace('#include <skinbase_vertex>', '#include <skinbase_vertex>\n' + N);
  else return vs;
  return v.includes('#include <normal_pars_vertex>') ? v : v.replace('#include <common>', '#include <common>\n#include <normal_pars_vertex>');
}

// Turns a depth-style shader pair into one that writes motion. Returns null when it cannot.
export function velocityShader(vs, fs, o = {}) {
  if (!vs.includes('#include <project_vertex>') || !MAIN.test(vs) || !MAIN.test(fs)) return null;
  let v = withNormals(vs, (o.now || '') + (o.prev || '') + (o.pars || ''));
  const skin = '#include <skinning_vertex>', at = v.includes(skin) ? skin : '#include <project_vertex>';
  // deformation of the author's own, now and a frame ago, before skinning
  let pre = o.now ? `{\n${o.now}\n}\n` : '';
  pre += 'vec3 gvRest = transformed;\n';
  if (o.prev) pre += `vec3 gvPrev = transformed;\n{ vec3 transformed = gvPrev;\n${o.prev}\ngvPrev = transformed; }\n#define GV_OLD_POS gvPrev\n`;
  v = v.replace(at, () => pre + at);
  v = VEL_PARS + (o.pars || '') + '\n' + v.replace('#include <project_vertex>', '#include <project_vertex>\n' + VEL_MAIN);
  const f = VEL_FRAG_PARS + fs.replace(MAIN, 'void gvInner(){') + `\nvoid main(){ gvInner(); ${VEL_FRAG} }`;
  return { vs: v, fs: f };
}

// ---------------------------------------------------------------- hand-written vertex shaders
const DECL = /\b(uniform|attribute)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;{}()]+);/g;
const SIZE = { float: 1, vec2: 2, vec3: 3, vec4: 4 };

// The uniforms and attributes a vertex shader declares at its top level.
export function declarations(vs) {
  const out = [];
  for (const m of vs.replace(/\/\/[^\n]*/g, '').matchAll(DECL)) {
    for (const raw of m[3].split(',')) { const name = raw.trim(); out.push({ kind: m[1], type: m[2], name: name.replace(/\[.*$/, '').trim(), array: name.includes('[') }); }
  }
  return out;
}

// Wraps any vertex shader so that it runs twice, once with last frame's inputs and once with this frame's.
// `track` names the uniforms and attributes whose past values are supplied.
export function wrapVertex(vs, track = []) {
  if (!MAIN.test(vs) || !/gl_Position/.test(vs)) return null;
  const want = new Set(track), now = [], then = [], kept = [], used = [];
  // declarations are set aside while the uses of tracked names are pointed at working copies
  let src = vs.replace(/\/\/[^\n]*/g, '').replace(DECL, (all, kind, type, list) => list.split(',').map(raw => {
    const name = raw.trim(); let d = `${kind} ${type} ${name};`;
    if (want.has(name) && SIZE[type]) {
      now.push(`gvC_${name} = ${name};`); then.push(`gvC_${name} = gvO_${name};`);
      d += ` ${kind} ${type} gvO_${name}; ${type} gvC_${name};`;
      used.push(name);
    }
    kept.push(d); return `@${kept.length - 1}@`;
  }).join('\n'));
  for (const name of used) src = src.replace(new RegExp(`(^|[^.\\w])${name}\\b`, 'g'), `$1gvC_${name}`);
  src = src.replace(/@(\d+)@/g, (_, i) => kept[i]).replace(MAIN, 'void gvInner(){');
  return `uniform mat4 gvCurP, gvOldP, gvOldV, gvOldModel; uniform float gvJump;
#define GFX_VELOCITY
bool gfxThen = false;
varying vec4 vGvCur, vGvOld;
mat4 gvV, gvP, gvM, gvMV; vec4 gvPos;
#define viewMatrix gvV
#define projectionMatrix gvP
#define modelMatrix gvM
#define modelViewMatrix gvMV
#define gl_Position gvPos
${src}
#undef viewMatrix
#undef projectionMatrix
#undef modelMatrix
#undef modelViewMatrix
#undef gl_Position
void main(){
  gvV = gvOldV; gvP = gvOldP; gvM = gvOldModel; gvMV = gvOldV * gvOldModel;
  ${then.join(' ')}
  gfxThen = true;
  gvInner(); vGvOld = gvPos;
  gfxThen = false;
  gvV = viewMatrix; gvP = gvCurP; gvM = modelMatrix; gvMV = modelViewMatrix;
  ${now.join(' ')}
  gvInner(); vGvCur = gvPos;
  if (distance(gvOldModel[3].xyz, modelMatrix[3].xyz) > gvJump || abs(vGvOld.w - vGvCur.w) > gvJump) vGvOld = vGvCur;
  gvP = projectionMatrix;
  gvInner(); gl_Position = gvPos;
}`;
}

function dataTex(n) {
  const size = Math.max(4, Math.ceil(Math.sqrt(n * 4) / 4) * 4), arr = new Float32Array(size * size * 4);
  const t = new THREE.DataTexture(arr, size, size, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return t;
}

// How readily a transparent draw sheds the history behind it: 0 not at all, 1 mildly, 2 fully.
export function reactive(m, o) {
  if (o.isInstancedMesh && !o.count) return 0;
  const u = o.userData?.reactive ?? m.userData?.reactive;
  if (u !== undefined) return u === true ? 2 : u ? (u > 0.5 ? 2 : 1) : 0;
  if (!m.transparent || m.colorWrite === false || m.depthWrite) return 0;
  if (m.userData?.kind || o.isSkinnedMesh) return 0; // soft hair, lashes and lenses ride on the head
  if (m.polygonOffset) return 0; // decals and contact shadows lie on the surface beneath
  if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) return 0; // glass stays put
  if (o.isPoints || o.isInstancedMesh || o.geometry?.isInstancedBufferGeometry) return 2;
  if (m.isShaderMaterial && m.userData.gvMoves === undefined) m.userData.gvMoves = declarations(m.vertexShader).some(d => d.kind === 'uniform' && SIZE[d.type] && /time|^uT$|^uD$|phase|age/i.test(d.name)) && !/fog_vertex/.test(m.vertexShader);
  if (m.userData.gvMoves) return 2;
  return 1;
}

// Whether an opaque surface shows something that changes without moving: a screen, a mirror.
function liveSurface(m) {
  if (m.userData.gvLive !== undefined) return m.userData.gvLive;
  let live = 0;
  if (m.isShaderMaterial) { for (const k in m.uniforms) if (m.uniforms[k]?.value?.isRenderTargetTexture) live = 0.5; }
  else if (m.map?.isRenderTargetTexture || m.emissiveMap?.isRenderTargetTexture) live = 0.5;
  return live;
}

export class Velocity {
  constructor(r) {
    this.r = r;
    this.U = { gvCurVP: { value: new THREE.Matrix4() }, gvOldVP: { value: new THREE.Matrix4() }, gvOldModel: { value: new THREE.Matrix4() }, gvOldBindInv: { value: new THREE.Matrix4() }, gvOldData: { value: null }, gvJump: { value: 3 },
      gvSceneDepth: { value: null }, gvVelP: { value: new THREE.Vector4() }, gvCurP: { value: new THREE.Matrix4() }, gvOldP: { value: new THREE.Matrix4() }, gvOldV: { value: new THREE.Matrix4() } };
    this.none = dataTex(1); this.U.gvOldData.value = this.none;
    this.mats = new Map(); this.custom = new WeakMap(); this.owned = new Set(); this.skels = new WeakMap(); this.kept = new Set();
    this.list = []; this.seen = []; this.seenSkel = []; this.frame = 0; this.n = 0; this.gen = 0;
    this.frustum = new THREE.Frustum(); this.ball = new THREE.Sphere();
    this.on = false; this.count = 0; this.level = 0; this.onReactive = null;
    this.host = new THREE.Scene();
    this.proxy = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.proxy.frustumCulled = false; this.host.add(this.proxy); this.host.matrixWorldAutoUpdate = false;
    this.proxy.onBeforeRender = (rr, sc, camera) => this.drawAll(camera);
  }
  keep(t) { this.kept.add(t); return t; }
  make(vs, fs, uniforms, defines) {
    const m = new THREE.ShaderMaterial({ name: 'gfx:velocity', vertexShader: vs, fragmentShader: fs, uniforms: { ...uniforms, ...this.U }, defines, blending: THREE.NoBlending, depthTest: true, depthWrite: true, side: THREE.DoubleSide });
    m.userData.gfxOwn = true; this.owned.add(m);
    return m;
  }
  stock(inst) {
    const k = inst ? 'i' : 's';
    let m = this.mats.get(k);
    if (!m) { const s = velocityShader(VERT, FRAG); this.mats.set(k, (m = this.make(s.vs, s.fs, {}, inst ? { GV_OLD_INST: '' } : {}))); }
    return m;
  }
  // Geometry shaped in a vertex shader of its own is followed through its depth material or a description.
  derived(own, src, inst) {
    const key = own || src;
    let e = this.custom.get(key);
    if (!e) {
      e = {}; this.custom.set(key, e);
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader, defines: {} };
      try {
        if (own?.vertexShader) sh.vertexShader = own.vertexShader;
        else if (src) src.onBeforeCompile(sh, this.r);
        if (own?.uniforms) Object.assign(sh.uniforms, own.uniforms);
        // only a cut-out written by the author is worth keeping from the fragment stage
        const cutAt = sh.fragmentShader.indexOf('// Higher precision equivalent');
        let fs = cutAt > 0 ? sh.fragmentShader.slice(0, cutAt).replace(/#if DEPTH_PACKING == 3200[\s\S]*?#endif/g, '') + '}' : FRAG;
        if (!/discard/.test(fs) || /\b(map|alphaMap|alphaTest|opacity)\b/.test(fs.replace(/#include <\w+>/g, ''))) fs = FRAG;
        const s = velocityShader(sh.vertexShader, own?.fragmentShader || fs, { prev: own?.prev, pars: own?.pars, now: own?.now });
        if (s) e.sh = { ...s, uniforms: sh.uniforms, defines: { ...(src?.defines || {}), ...(own?.defines || {}) } };
      } catch (err) { console.warn('gfx: velocity', err); }
    }
    if (!e.sh || e.broken) return null;
    const k = inst ? 'i' : 's';
    if (!e[k]) { e[k] = this.make(e.sh.vs, e.sh.fs, e.sh.uniforms, { ...e.sh.defines, ...(inst ? { GV_OLD_INST: '' } : {}) }); e[k].userData.of = e; }
    return e[k];
  }

  // What can be followed of a hand-written shader.
  wrapped(m, g, own) {
    const key = own || m;
    let e = this.custom.get(key);
    if (e) return e;
    e = { ok: false, uni: [], att: [] }; this.custom.set(key, e);
    const vs = own ? own.vertexShader : m.vertexShader, src = own ? { ...m.uniforms, ...own.uniforms } : m.uniforms;
    if (m.isRawShaderMaterial || m.glslVersion || !/(projectionMatrix|modelViewMatrix)/.test(vs)) return e;
    for (const d of declarations(vs)) {
      if (d.array || !SIZE[d.type]) continue;
      if (d.kind === 'uniform') {
        const u = src[d.name]; if (!u || (own && !(own.track || []).includes(d.name))) continue;
        const v = u.value;
        if (typeof v === 'number' || v?.isVector2 || v?.isVector3 || v?.isVector4) e.uni.push({ name: d.name, u, old: { value: typeof v === 'number' ? v : v.clone() }, at: -9 });
      } else {
        const a = g.attributes[d.name];
        if (own && !(own.track || []).includes(d.name)) continue;
        if (a && !a.isInterleavedBufferAttribute && a.usage === THREE.DynamicDrawUsage && a.itemSize === SIZE[d.type] && a.array instanceof Float32Array && e.att.length < 4) e.att.push(d.name);
      }
    }
    const w = wrapVertex(vs, [...e.uni.map(q => q.name), ...e.att]);
    if (!w) return e;
    const U = { ...src };
    for (const q of e.uni) U['gvO_' + q.name] = q.old;
    e.mat = this.make(w, VEL_FRAG_PARS + (own?.fragmentShader ? own.fragmentShader.replace(MAIN, 'void gvInner(){') + `\nvoid main(){ gvInner(); ${VEL_FRAG} }` : `void main(){ ${VEL_FRAG} }`), U, { ...(m.defines || {}), ...(own?.defines || {}) });
    e.ok = true;
    return e;
  }

  begin(on) { this.frame++; this.n = 0; this.seen.length = 0; this.seenSkel.length = 0; this.on = on; this.level = 0; this.count = 0; }

  // Called for every draw of the main pass.
  note(geometry, material, object) {
    if (material.transparent) {
      if (this.level < 2 && this.on) { const l = reactive(material, object); if (l > this.level) { this.onReactive?.(l); this.level = l; } }
      if (!material.depthWrite) return;
    }
    if (!object.isMesh || object.isBatchedMesh || material.depthWrite === false || material.colorWrite === false) return;
    const want = object.userData.velocity ?? material.userData.velocity;
    if (want === false) return;
    let s = object[TAG];
    const e = object.matrixWorld.elements, frame = this.frame;
    if (!s || s.gen !== this.gen) s = object[TAG] = { prev: new Float64Array(e), at: -9, moving: false, gen: this.gen };
    if (s.at === frame) { if (s.draw && Array.isArray(object.material) && this.n < TUNE.velocityDraws) this.push(geometry, material, object, s); return; }
    const live = s.at === frame - 1;
    s.at = frame; s.moving = false; s.inst = false; s.draw = false; s.mark = 1; s.wrap = null; s.jump = TUNE.velocityJumpM;
    if (!live) s.prev.set(e);
    else if (moved(s.prev, e)) {
      s.moving = true;
      // something that jumped far has no past to follow
      if (Math.hypot(s.prev[12] - e[12], s.prev[13] - e[13], s.prev[14] - e[14]) > TUNE.velocityJumpM) { s.prev.set(e); s.moving = false; }
      else if (!object.isSkinnedMesh && !object.isInstancedMesh && spins(s.prev, e, geometry)) {
        // a ball or wheel turning fast keeps its outline and its shading; only its travel counts
        const p = s.prev, x = p[12], y = p[13], z = p[14]; p.set(e); p[12] = x; p[13] = y; p[14] = z;
      }
    }
    let loose = object.userData.loose ?? material.userData.loose ?? 0;
    const own = want && typeof want === 'object' ? want : null;
    if (material.isShaderMaterial && (!own || (own.vertexShader && !own.vertexShader.includes('#include <project_vertex>')))) {
      const w = this.wrapped(material, geometry, own);
      if (!w.ok) { if (s.moving) s.prev.set(e); return; }
      s.wrap = w;
      for (const q of w.uni) {
        const v = q.u.value, same = typeof v === 'number' ? v === q.old.value : v.equals(q.old.value);
        if (q.at !== frame - 1 && q.at !== frame) { if (typeof v === 'number') q.old.value = v; else q.old.value.copy(v); }
        else if (!same) s.moving = true;
        q.at = frame;
      }
      for (const name of w.att) {
        const a = geometry.attributes[name]; let o = geometry.attributes['gvO_' + name];
        if (!o || o.array.length !== a.array.length) {
          o = new (a.isInstancedBufferAttribute ? THREE.InstancedBufferAttribute : THREE.BufferAttribute)(a.array.slice(), a.itemSize).setUsage(THREE.DynamicDrawUsage);
          o.gvVer = a.version; geometry.setAttribute('gvO_' + name, o);
        }
        if (!live) { o.array.set(a.array); o.needsUpdate = true; o.gvVer = a.version; }
        else if (o.gvVer !== a.version) s.moving = true;
      }
      if (!loose) loose = liveSurface(material);
    } else if (object.isSkinnedMesh && object.skeleton) {
      const sk = object.skeleton; let k = this.skels.get(sk);
      if (!sk.boneTexture) return;
      if (!k || k.cur.length !== sk.boneMatrices.length) {
        if (k) { k.tex.dispose(); this.kept.delete(k.tex); }
        const im = sk.boneTexture.image, cur = new Float32Array(sk.boneMatrices.length);
        k = { cur, tex: this.keep(new THREE.DataTexture(cur, im.width, im.height, THREE.RGBAFormat, THREE.FloatType)), at: -9, moving: false };
        this.skels.set(sk, k);
      }
      if (k.at !== frame) {
        const was = k.at === frame - 1; k.at = frame;
        k.moving = was && differs(k.cur, sk.boneMatrices, k.cur.length, 2e-5);
        if (!was) { k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
        if (k.moving) this.seenSkel.push(sk);
      }
      s.k = k; if (k.moving) s.moving = true;
      // bones are kept in world space, so the way back into the mesh's own frame moves with the mesh
      s.bind ||= new Float64Array(16); if (!live) s.bind.set(object.bindMatrixInverse.elements);
    } else if (object.isInstancedMesh) {
      const im = object.instanceMatrix, cnt = object.count;
      if (cnt > 0 && cnt <= TUNE.velocityInstances && (im.usage === THREE.DynamicDrawUsage || (s.ver !== undefined && s.ver !== im.version) || s.itex)) {
        if (!s.itex || s.icap < im.array.length) { if (s.itex) { s.itex.dispose(); this.kept.delete(s.itex); } s.itex = this.keep(dataTex(im.array.length / 16)); s.icap = im.array.length; s.iver = -1; }
        const D = s.itex.image.data;
        if (!live || s.iver === -1) { D.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; s.icount = cnt; }
        else if (s.iver !== im.version) {
          if (cnt > s.icount) { D.set(im.array.subarray(s.icount * 16, cnt * 16), s.icount * 16); s.itex.needsUpdate = true; }
          if (differs(D, im.array, Math.min(cnt, s.icount) * 16)) { s.inst = s.moving = true; s.jump = TUNE.velocityInstJumpM; } else s.iver = im.version;
          s.icount = cnt;
        }
      }
      s.ver = im.version;
    } else if (!loose && (material.map || material.emissiveMap)) loose = liveSurface(material);
    if (own && (own.prev || own.always || (s.wrap && /gfxThen/.test(own.vertexShader))) && live) s.moving = true;
    if (s.moving) this.seen.push(object);
    if (!this.on || (!s.moving && !loose) || this.n >= TUNE.velocityDraws) return;
    if (!s.moving) { s.prev.set(e); if (s.bind) s.bind.set(object.bindMatrixInverse.elements); }
    s.mark = (s.moving ? 1 : 0) + Math.min(0.9, loose); s.draw = true;
    this.push(geometry, material, object, s);
  }
  push(geometry, material, object, s) {
    const d = this.list[this.n] ||= {}; this.n++;
    d.g = geometry; d.m = material; d.o = object; d.s = s;
    d.grp = Array.isArray(object.material) ? geometry.groups.find(q => object.material[q.materialIndex] === material) || null : null;
    d.start = geometry.drawRange.start; d.count = geometry.drawRange.count; d.index = geometry.index;
  }

  // Draw the noted objects into `target`.
  render(camera, target, cur, old, proj, oldProj, oldView, depth) {
    const U = this.U, r = this.r, n = this.n;
    this.count = n;
    if (n) {
      U.gvCurVP.value.copy(cur); U.gvOldVP.value.copy(old); U.gvSceneDepth.value = depth;
      U.gvCurP.value.copy(proj); U.gvOldP.value.copy(oldProj); U.gvOldV.value.copy(oldView);
      this.frustum.setFromProjectionMatrix(cur);
      r.setRenderTarget(target); r.clear(false, true, false);
      const ac = r.autoClear; r.autoClear = false;
      try { r.render(this.host, camera); } finally { r.autoClear = ac; }
    }
    for (const o of this.seen) {
      const s = o[TAG]; s.prev.set(o.matrixWorld.elements); if (s.bind) s.bind.set(o.bindMatrixInverse.elements);
      if (s.inst) { s.itex.image.data.set(o.instanceMatrix.array); s.itex.needsUpdate = true; s.iver = o.instanceMatrix.version; }
      if (s.wrap) {
        for (const q of s.wrap.uni) { if (typeof q.u.value === 'number') q.old.value = q.u.value; else q.old.value.copy(q.u.value); }
        for (const name of s.wrap.att) { const a = o.geometry.attributes[name], b = o.geometry.attributes['gvO_' + name]; if (b && b.gvVer !== a.version) { b.array.set(a.array); b.needsUpdate = true; b.gvVer = a.version; } }
      }
    }
    for (const sk of this.seenSkel) { const k = this.skels.get(sk); k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
    for (let i = 0; i < n; i++) { const d = this.list[i]; d.g = d.m = d.o = d.s = d.index = d.grp = null; }
    this.n = 0; this.seen.length = 0; this.seenSkel.length = 0;
  }

  drawAll(camera) {
    const U = this.U;
    for (let i = 0; i < this.n; i++) {
      const d = this.list[i], o = d.o, s = d.s, g = d.g;
      let m, tol = 0.015;
      // traffic kept unculled by its owner need not be drawn twice out of sight
      if (!o.frustumCulled && !o.isInstancedMesh && !o.isSkinnedMesh && !g.isInstancedBufferGeometry && g.boundingSphere && this.frustum && !this.frustum.intersectsSphere(this.ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld))) continue;
      const w = o.userData.velocity ?? d.m.userData.velocity, own = w && typeof w === 'object' ? w : null;
      if (s.wrap) { m = s.wrap.mat; tol = 0.01; }
      else {
        const cd = o.customDepthMaterial;
        const shaped = own || (cd && cd.isMeshDepthMaterial && cd.userData.gvShaped !== false && this.shapes(cd));
        m = shaped ? this.derived(own, cd, s.inst) : null;
        if (m) tol = 0.01;
        else if (own && !o.isSkinnedMesh) continue;
        else { m = this.stock(s.inst); if (o.isSkinnedMesh) tol = 0.03; }
      }
      if (own?.tolerance) tol = own.tolerance; else if (d.m.userData.strand || d.m.defines?.C_STRAND) tol = Math.max(tol, 0.03);
      U.gvOldModel.value.fromArray(s.prev); U.gvJump.value = s.jump; if (s.bind) U.gvOldBindInv.value.fromArray(s.bind);
      U.gvOldData.value = o.isSkinnedMesh && s.k ? s.k.tex : s.inst ? s.itex : this.none;
      U.gvVelP.value.set(camera.near, camera.far, tol, s.mark);
      m.side = d.m.side; m.uniformsNeedUpdate = true;
      o.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld);
      const r = g.drawRange, st = r.start, ct = r.count, ix = g.index;
      r.start = d.start; r.count = d.count; if (ix !== d.index) g.index = d.index;
      try { this.r.renderBufferDirect(camera, null, g, m, o, d.grp); }
      finally { r.start = st; r.count = ct; if (ix !== d.index) g.index = ix; }
      // a description that does not compile gives way to the plain one
      const of = m.userData.of;
      if (of && !m.userData.tried) { m.userData.tried = true; if (this.r.properties.get(m).currentProgram?.diagnostics?.runnable === false) of.broken = true; }
    }
  }
  // Whether a depth material carries code of its author's. linkFog wraps every material, so look at what it does.
  shapes(cd) {
    if (cd.userData.gvShaped === undefined) {
      const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.depth.vertexShader, fragmentShader: THREE.ShaderLib.depth.fragmentShader, defines: {} };
      try { cd.onBeforeCompile(sh, this.r); } catch { /* leave it */ }
      cd.userData.gvShaped = sh.vertexShader !== THREE.ShaderLib.depth.vertexShader || sh.fragmentShader !== THREE.ShaderLib.depth.fragmentShader;
    }
    return cd.userData.gvShaped;
  }
  // Forget the past, after a cut.
  reset() { this.frame += 2; }
  // Free the copies kept for skeletons and instances.
  clear() { for (const t of this.kept) t.dispose(); this.kept.clear(); this.skels = new WeakMap(); this.gen++; this.frame += 2; }
}
