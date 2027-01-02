// Per-object motion vectors. Draws that move are noted during the main pass and drawn once more
// into the velocity target, over the camera motion every other pixel gets from its depth.
import * as THREE from './three.js';
import { VEL_PARS, VEL_MAIN, VEL_FRAG_PARS, VEL_FRAG } from './taashaders.js';
import { Redraw } from './redraw.js';
import { GT } from './tuning.js';

const TAG = Symbol('sbVel');
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;

export function moved(a, b, eps = 1e-5, n = 16) {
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

// Turns a vertex shader into one that writes motion. Returns null when it cannot.
export function velocityShader(vs, fs = FRAG, o = {}) {
  if (!vs.includes('#include <project_vertex>') || !MAIN.test(vs) || !MAIN.test(fs)) return null;
  let v = vs;
  const skin = '#include <skinning_vertex>';
  if (v.includes(skin)) v = v.replace(skin, 'vec3 sbRest = transformed;\n' + skin);
  else v = v.replace('#include <project_vertex>', 'vec3 sbRest = transformed;\n#include <project_vertex>');
  if (o.prev) v = v.replace('#include <project_vertex>', `vec3 sbPrev = transformed;\n{ vec3 transformed = sbPrev;\n${o.prev}\nsbPrev = transformed; }\n#define SB_OLD_POS sbPrev\n#include <project_vertex>`);
  v = VEL_PARS + (o.pars || '') + '\n' + v.replace('#include <project_vertex>', '#include <project_vertex>\n' + VEL_MAIN);
  const f = VEL_FRAG_PARS + fs.replace(MAIN, 'void sbInner(){') + `\nvoid main(){ sbInner(); ${VEL_FRAG} }`;
  return { vs: v, fs: f };
}

function dataTex(n) {
  const size = Math.max(4, Math.ceil(Math.sqrt(n * 4) / 4) * 4), arr = new Float32Array(size * size * 4);
  const t = new THREE.DataTexture(arr, size, size, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return t;
}

const top = o => { while (o.parent && !o.parent.isScene) o = o.parent; return o; };

// How far a transparent draw loosens the history behind it. Effects and anything moving on stage do;
// the fixed glows, decals and glass of a set do not.
export function reactive(m, o) {
  const u = o.userData.reactive ?? m.userData?.reactive;
  if (u !== undefined) return +u || 0;
  if (!m.transparent || m.colorWrite === false || m.depthWrite || o.renderOrder < 0) return 0;
  if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) return 0;
  const t = top(o);
  return t.userData.reactiveRoot ? 1 : 0;
}

export class Velocity {
  constructor(r) {
    this.r = r; this.redraw = new Redraw(r);
    this.none = dataTex(1);
    this.U = { sbCurVP: { value: new THREE.Matrix4() }, sbOldVP: { value: new THREE.Matrix4() }, sbOldModel: { value: new THREE.Matrix4() }, sbOldData: { value: this.none }, sbJump: { value: 3 }, sbSceneDepth: { value: null }, sbVelP: { value: new THREE.Vector4() } };
    this.mats = new Map(); this.custom = new WeakMap(); this.owned = new Set(); this.kept = new Set(); this.skels = new WeakMap();
    this.list = []; this.seen = []; this.seenSkel = []; this.frame = 0; this.n = 0; this.gen = 0; this.on = false; this.count = 0; this.react = 0; this.onReactive = null;
    this.pre = (d, cam) => {
      const e = d.x, s = e.s, o = d.o, U = this.U;
      U.sbOldModel.value.fromArray(s.prev);
      U.sbOldData.value = o.isSkinnedMesh && s.k ? s.k.tex : s.inst ? s.itex : this.none;
      U.sbVelP.value.set(cam.near, cam.far, e.tol, s.mark);
      d.m.side = e.m.side;
    };
  }
  keep(t) { this.kept.add(t); return t; }
  make(s, uniforms, defines) {
    const m = new THREE.ShaderMaterial({ name: 'sb:velocity', vertexShader: s.vs, fragmentShader: s.fs, uniforms: { ...uniforms, ...this.U }, defines, blending: THREE.NoBlending, depthTest: true, depthWrite: true, side: THREE.DoubleSide });
    this.owned.add(m); return m;
  }
  stock(inst) {
    let m = this.mats.get(inst);
    if (!m) this.mats.set(inst, (m = this.make(velocityShader(VERT), {}, inst ? { SB_OLD_INST: '' } : {})));
    return m;
  }
  // Geometry shaped in a vertex shader of its own keeps that shape.
  derived(o, src, own, inst) {
    const key = own || src;
    let e = this.custom.get(key);
    if (!e) {
      e = {}; this.custom.set(key, e);
      try {
        const lib = src?.isMeshDepthMaterial ? THREE.ShaderLib.depth : THREE.ShaderLib.physical;
        const sh = { uniforms: {}, vertexShader: src ? lib.vertexShader : VERT, fragmentShader: src ? lib.fragmentShader : FRAG, defines: {} };
        if (src) src.onBeforeCompile(sh, this.r);
        if (own?.uniforms) Object.assign(sh.uniforms, own.uniforms);
        const s = velocityShader(sh.vertexShader, FRAG, { prev: own?.prev, pars: own?.pars });
        if (s) e.sh = { ...s, uniforms: sh.uniforms, defines: { ...(src?.defines || {}), ...(own?.defines || {}) } };
      } catch (err) { console.warn('gfx: velocity', err); }
    }
    if (!e.sh) return null;
    const k = inst ? 'i' : 's';
    return (e[k] ||= this.make(e.sh, e.sh.uniforms, { ...e.sh.defines, ...(inst ? { SB_OLD_INST: '' } : {}) }));
  }

  begin(on) { this.frame++; this.n = 0; this.seen.length = 0; this.seenSkel.length = 0; this.on = on; this.react = 0; this.count = 0; }

  // Called for every draw of the main pass.
  note(geometry, material, object, group) {
    if (material.transparent) {
      if (!this.react) { const k = reactive(material, object); if (k > 0) { this.react = k; this.onReactive?.(k); } }
      if (!material.depthWrite) return;
    }
    if (!object.isMesh || object.isBatchedMesh || material.depthWrite === false || (material.isShaderMaterial && !object.userData.velocity)) return;
    const want = object.userData.velocity ?? material.userData.velocity;
    if (want === false) return;
    let s = object[TAG];
    const e = object.matrixWorld.elements, frame = this.frame;
    if (!s || s.gen !== this.gen) s = object[TAG] = { prev: new Float64Array(e), at: -9, moving: false, gen: this.gen };
    if (s.at !== frame) {
      const live = s.at === frame - 1;
      s.at = frame; s.moving = false; s.inst = false; s.mark = 1;
      if (!live) s.prev.set(e); else if (moved(s.prev, e)) s.moving = true;
      if (object.isSkinnedMesh && object.skeleton) {
        const sk = object.skeleton; let k = this.skels.get(sk);
        if (!sk.boneTexture) return;
        if (!k || k.cur.length !== sk.boneMatrices.length) {
          k?.tex.dispose();
          const im = sk.boneTexture.image, cur = new Float32Array(sk.boneMatrices.length);
          k = { cur, tex: this.keep(new THREE.DataTexture(cur, im.width, im.height, THREE.RGBAFormat, THREE.FloatType)), at: -9, moving: false };
          this.skels.set(sk, k);
        }
        if (k.at !== frame) {
          const was = k.at === frame - 1; k.at = frame;
          k.moving = was && moved(k.cur, sk.boneMatrices, 2e-5, k.cur.length);
          if (!was) { k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
          if (k.moving) this.seenSkel.push(sk);
        }
        s.k = k; if (k.moving) s.moving = true;
      } else if (object.isInstancedMesh) {
        const im = object.instanceMatrix, cnt = object.count;
        if (cnt > 0 && cnt <= GT.velocityInstances && (im.usage === THREE.DynamicDrawUsage || (s.ver !== undefined && s.ver !== im.version) || s.itex)) {
          if (!s.itex || s.icap < im.array.length) { s.itex?.dispose(); s.itex = this.keep(dataTex(im.array.length / 16)); s.icap = im.array.length; s.iver = -1; }
          if (!live || s.iver === -1) { s.itex.image.data.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; s.icount = cnt; }
          else if (s.iver !== im.version) {
            // instances reshuffled by culling have no usable past
            if (cnt === s.icount || want) s.inst = s.moving = true; else { s.itex.image.data.set(im.array); s.itex.needsUpdate = true; s.iver = im.version; }
            s.icount = cnt;
          }
        }
        s.ver = im.version;
      }
      if (want && typeof want === 'object' && want.prev && live) s.moving = true;
      const rk = object.userData.reactive ?? material.userData.reactive;
      if (rk && live) { s.mark = 2 + Math.min(1, +rk); s.moving = true; }
      if (s.moving) this.seen.push(object);
    }
    if (!s.moving || this.n >= GT.velocityDraws) return;
    const d = (this.list[this.n] ||= {}); this.n++;
    d.g = geometry; d.m = material; d.o = object; d.grp = group; d.s = s;
    d.start = geometry.drawRange.start; d.count = geometry.drawRange.count;
  }

  render(cam, target, cur, old, depth, reach = 1) {
    this.count = this.n;
    if (this.n) {
      const U = this.U;
      U.sbCurVP.value.copy(cur); U.sbOldVP.value.copy(old); U.sbSceneDepth.value = depth; U.sbJump.value = GT.velocityJumpM * reach;
      for (let i = 0; i < this.n; i++) {
        const d = this.list[i], o = d.o, s = d.s, cd = o.customDepthMaterial;
        const own = o.userData.velocity && typeof o.userData.velocity === 'object' ? o.userData.velocity : null;
        let m = null;
        if (own) m = this.derived(o, null, own, s.inst);
        else if (cd?.isMeshDepthMaterial && cd.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) m = this.derived(o, cd, null, s.inst);
        else if (o.isSkinnedMesh && d.m.userData.family === 'body') m = this.derived(o, d.m, null, false);
        d.tol = m ? 0.01 : 0.02;
        const q = this.redraw.add(o, d.g, m || this.stock(s.inst), d.grp, this.pre, d);
        q.start = d.start; q.count = d.count;
      }
      this.r.setRenderTarget(target); this.r.clear(false, true, false);
      this.redraw.render(cam, target, false);
    }
    this.skip();
  }
  // Remember where everything stood.
  skip() {
    for (const o of this.seen) {
      const s = o[TAG]; s.prev.set(o.matrixWorld.elements);
      if (s.inst) { s.itex.image.data.set(o.instanceMatrix.array); s.itex.needsUpdate = true; s.iver = o.instanceMatrix.version; }
    }
    for (const sk of this.seenSkel) { const k = this.skels.get(sk); k.cur.set(sk.boneMatrices); k.tex.needsUpdate = true; }
    for (let i = 0; i < this.n; i++) { const d = this.list[i]; d.g = d.m = d.o = d.grp = d.s = null; }
    this.n = 0; this.seen.length = 0; this.seenSkel.length = 0;
  }
  reset() { this.frame += 2; }
  clear() { for (const m of this.owned) m.dispose(); this.owned.clear(); this.mats.clear(); this.custom = new WeakMap(); for (const t of this.kept) t.dispose(); this.kept.clear(); this.skels = new WeakMap(); this.gen++; this.frame += 2; }
  dispose() { this.clear(); this.none.dispose(); this.redraw.dispose(); }
}
