// Baked bone motion for instanced crowds.
// Layout: one texture row per frame, three RGBA texels per bone holding the rows of a 3x4
// skinning matrix that takes a bind-space point to its posed model-space position.
import * as THREE from '../three.js';
import { BONES, BONE, PARENTS } from '../core/rig.js';
import { KIT, OWNER, B, Pose, Skel, REF_JOINTS } from './skeleton.js';
import { KINDS, gripFrame } from './props.js';
import { TIERS } from './tuning.js';

export function bakeCrowd(sys, names, o = {}) {
  const tier = sys.tier || TIERS.high, fps = o.fps || tier.crowdFps;
  let joints = o.joints ? Float32Array.from(o.joints.length && o.joints[0]?.length ? o.joints.flat() : o.joints) : null;
  if (!joints) {
    const k = (o.height || 1.75) / 1.75; joints = new Float32Array(BONES.length * 3);
    for (let i = 0; i < BONES.length; i++) for (let d = 0; d < 3; d++) joints[i * 3 + d] = REF_JOINTS[OWNER[i] * 3 + d] * k;
  }
  const sk = new Skel(joints);
  const bones = (o.bones || KIT).map(b => (typeof b === 'string' ? BONE[b] : b));
  const col = new Map(bones.map((b, i) => [b, i]));
  // every kit bone follows its nearest baked ancestor
  const remap = new Uint8Array(Math.max(BONES.length, ...bones.map(b => b + 1)));
  for (let i = 0; i < remap.length; i++) {
    let j = i < BONES.length ? i : 0;
    while (j >= 0 && !col.has(j)) j = PARENTS[j];
    remap[i] = col.has(i) ? col.get(i) : col.get(j) ?? 0;
  }
  const clips = {}, list = []; let rows = 0;
  for (const n of names) {
    const r = sys.lib.find(n, o.sex); if (!r) { sys.lib.warn(n); continue; }
    const c = r.clip, frames = Math.max(2, Math.round(c.dur * fps) + (c.loop ? 0 : 1));
    clips[n] = { row: rows, frames, dur: c.dur, loop: c.loop, speed: (c.m.speed || 0) * sk.k, clip: c.name };
    list.push({ r, frames, row: rows }); rows += frames;
  }
  const width = bones.length * 3, height = Math.max(1, rows), data = new Float32Array(width * height * 4);
  const pose = new Pose(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), A = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), t = new THREE.Matrix4();
  const put = (row, c, b) => {
    q.fromArray(sk.wq, b * 4); if (sk.fixed) q.multiply(A.fromArray(sk.A, b * 4));
    m.compose(p.fromArray(sk.wp, b * 3), q, one).multiply(t.makeTranslation(-sk.bind[b * 3], -sk.bind[b * 3 + 1], -sk.bind[b * 3 + 2]));
    const e = m.elements, at = (row * width + c * 3) * 4;
    for (let i = 0; i < 3; i++) { data[at + i * 4] = e[i]; data[at + i * 4 + 1] = e[4 + i]; data[at + i * 4 + 2] = e[8 + i]; data[at + i * 4 + 3] = e[12 + i]; }
  };
  for (const { r, frames, row } of list) {
    const c = r.clip;
    for (let f = 0; f < frames; f++) {
      c.sample((f / (c.loop ? frames : frames - 1)) * c.dur, pose, true, false);
      if (r.mirror) pose.mirror();
      sk.fk(sk.fit(pose));
      for (let i = 0; i < bones.length; i++) put(row + f, i, bones[i] < BONES.length ? OWNER[bones[i]] : 0);
    }
  }
  if (!rows) for (let i = 0; i < bones.length; i++) { data[i * 12] = data[i * 12 + 5] = data[i * 12 + 10] = 1; }
  const half = o.half ?? false;
  let tex;
  if (half) { const h = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) h[i] = THREE.DataUtils.toHalfFloat(data[i]); tex = new THREE.DataTexture(h, width, height, THREE.RGBAFormat, THREE.HalfFloatType); }
  else tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true; tex.name = 'anim-crowd';
  return { texture: tex, data, width, height, bones, remap, clips, fps, skel: sk, bytes: width * height * (half ? 8 : 16), dispose() { tex.dispose(); } };
}

// Expects aSkin (4 column indices) and aSkinW (4 weights) per vertex, and per instance
// aAnim = (row0, row1, blend, 0), aAnim2 = same for the outgoing clip, with aAnim.w its weight.
export const CROWD_GLSL = /* glsl */`
uniform highp sampler2D uAnimTex;
attribute vec4 aSkin; attribute vec4 aSkinW; attribute vec4 aAnim; attribute vec4 aAnim2;
mat4 animBone(float b, float row) {
  ivec2 c = ivec2(int(b) * 3, int(row));
  vec4 x = texelFetch(uAnimTex, c, 0), y = texelFetch(uAnimTex, c + ivec2(1, 0), 0), z = texelFetch(uAnimTex, c + ivec2(2, 0), 0);
  return mat4(x.x, y.x, z.x, 0.0, x.y, y.y, z.y, 0.0, x.z, y.z, z.z, 0.0, x.w, y.w, z.w, 1.0);
}
mat4 animFrame(vec4 a) {
  mat4 m0 = mat4(0.0), m1 = mat4(0.0);
  for (int i = 0; i < 4; i++) { float w = aSkinW[i]; if (w > 0.0) { m0 += animBone(aSkin[i], a.x) * w; m1 += animBone(aSkin[i], a.y) * w; } }
  return m0 * (1.0 - a.z) + m1 * a.z;
}
mat4 animSkin() { mat4 m = animFrame(aAnim); return aAnim.w > 0.001 ? m * (1.0 - aAnim.w) + animFrame(aAnim2) * aAnim.w : m; }
mat4 animM;
`;

// Patch a built-in material to skin from a bake.
export function crowdMaterial(mat, bake) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uAnimTex = { value: bake.texture };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + CROWD_GLSL)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nanimM = animSkin(); objectNormal = mat3(animM) * objectNormal;')
      .replace('#include <begin_vertex>', 'animM = animSkin();\nvec3 transformed = (animM * vec4(position, 1.0)).xyz;');
  };
  const k = key ? key() : '';
  mat.customProgramCacheKey = () => k + '|animcrowd';
  return mat;
}

// Copy a skinned geometry, remapping skinIndex from kit bones to bake columns.
export function crowdGeometry(src, bake, remapped = false) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'color']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index); for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  const si = src.attributes.skinIndex || src.attributes.aSkin, sw = src.attributes.skinWeight || src.attributes.aSkinW, n = si.count;
  const idx = new Float32Array(n * 4), w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let d = 0; d < 4; d++) { const b = si.getComponent(i, d); idx[i * 4 + d] = remapped ? b : bake.remap[b] ?? 0; s += (w[i * 4 + d] = sw.getComponent(i, d)); }
    if (s > 0) for (let d = 0; d < 4; d++) w[i * 4 + d] /= s; else w[i * 4] = 1;
  }
  g.setAttribute('aSkin', new THREE.BufferAttribute(idx, 4)); g.setAttribute('aSkinW', new THREE.BufferAttribute(w, 4));
  return g;
}

// A prop in the grip convention, moved into bind space and bound to one hand, to draw beside a crowd.
export function crowdProp(bake, geometry, { kind = 'sword', hand } = {}) {
  const K = KINDS[kind] || KINDS.generic, s = (hand || K.side || 'R') === 'L' ? 0 : 1, b = s ? B.handR : B.handL, sk = bake.skel;
  const f = gripFrame(K.grip, s, sk.palm), A = new THREE.Quaternion().fromArray(sk.A, b * 4).invert();
  const M = new THREE.Matrix4().compose(new THREE.Vector3().fromArray(f.at).applyQuaternion(A).add(new THREE.Vector3().fromArray(sk.bind, b * 3)), new THREE.Quaternion().fromArray(f.q).premultiply(A), new THREE.Vector3(1, 1, 1));
  const g = geometry.clone().applyMatrix4(M), n = g.attributes.position.count, idx = new Float32Array(n * 4), w = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { idx[i * 4] = bake.remap[KIT[b]]; w[i * 4] = 1; }
  g.setAttribute('aSkin', new THREE.BufferAttribute(idx, 4)); g.setAttribute('aSkinW', new THREE.BufferAttribute(w, 4));
  return g;
}

export function createCrowd(sys, bake, o = {}) {
  const tier = sys.tier || TIERS.high, count = Math.min(o.count ?? 100, o.max ?? tier.crowd);
  if (sys.engine?.backend === 'gpu') {
    // no TSL skinner yet: an inert handle keeps callers running
    if (!sys.engine.impl?.crowd) { console.warn('anim.crowd: WebGPU skinning is not available yet'); const c = { object: new THREE.Group(), count: 0, bake, set: () => c, play: () => c, update() {}, dispose() { c.object.removeFromParent(); sys.crowds?.delete(c); } }; return c; }
    const c = sys.engine.impl.crowd({ ...o, bake, count }); const d = c.dispose?.bind(c);
    c.update ||= () => {}; c.play ||= (i, clip) => c.set(i, { clip }); c.dispose = () => { d?.(); sys.crowds?.delete(c); }; return c;
  }
  const g = crowdGeometry(o.geometry, bake, o.remapped);
  const a1 = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const a2 = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aAnim', a1); g.setAttribute('aAnim2', a2);
  const mats = [].concat(o.material || new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 0.8 })).map(m => crowdMaterial(m.clone(), bake));
  const mesh = new THREE.InstancedMesh(g, Array.isArray(o.material) ? mats : mats[0], count);
  mesh.customDepthMaterial = crowdMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), bake);
  mesh.frustumCulled = false; mesh.castShadow = (o.shadows ?? true) && (sys.engine?.q?.shadow ?? 1) > 0; mesh.receiveShadow = true; mesh.name = 'crowd';
  // props share the crowd's instances and clocks
  const props = (o.props || []).map(p => {
    const pg = crowdGeometry(crowdProp(bake, p.geometry, p), bake, true); pg.setAttribute('aAnim', a1); pg.setAttribute('aAnim2', a2);
    const pm = new THREE.InstancedMesh(pg, crowdMaterial((p.material || new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.5, metalness: 0.5 })).clone(), bake), count);
    pm.instanceMatrix = mesh.instanceMatrix; pm.frustumCulled = false; pm.castShadow = mesh.castShadow; pm.customDepthMaterial = mesh.customDepthMaterial; mesh.add(pm); return pm;
  });
  const first = Object.values(bake.clips)[0] || { row: 0, frames: 1, dur: 1, loop: true };
  const S = Array.from({ length: count }, () => ({ c: first, t: 0, rate: 1, old: null, ot: 0, orate: 1, fade: 0, left: 0, pos: new THREE.Vector3(), yaw: 0, scale: 1 }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const rows = (arr, i, c, t) => {
    let f = (t / c.dur) * (c.loop ? c.frames : c.frames - 1);
    f = c.loop ? ((f % c.frames) + c.frames) % c.frames : Math.min(Math.max(f, 0), c.frames - 1);
    const a = Math.floor(f), b = c.loop ? (a + 1) % c.frames : Math.min(a + 1, c.frames - 1);
    arr[i * 4] = c.row + a; arr[i * 4 + 1] = c.row + b; arr[i * 4 + 2] = f - a;
  };
  const crowd = {
    object: mesh, count, bake, auto: o.auto ?? true,
    set(i, s) {
      const I = S[i]; if (!I) return crowd;
      if (s.pos) Array.isArray(s.pos) ? I.pos.fromArray(s.pos) : I.pos.copy(s.pos);
      if (s.yaw != null) I.yaw = s.yaw; if (s.scale != null) I.scale = s.scale;
      if (s.clip && bake.clips[s.clip]) { I.c = bake.clips[s.clip]; I.t = 0; }
      if (s.phase != null) I.t = s.phase * I.c.dur; if (s.t != null) I.t = s.t; if (s.speed != null) I.rate = s.speed;
      if (s.tint != null) { mesh.setColorAt(i, Array.isArray(s.tint) ? col.fromArray(s.tint) : col.set(s.tint)); mesh.instanceColor.needsUpdate = true; }
      mesh.setMatrixAt(i, M.compose(I.pos, Q.setFromAxisAngle(up, I.yaw), V.setScalar(I.scale))); mesh.instanceMatrix.needsUpdate = true;
      rows(a1.array, i, I.c, I.t); a1.needsUpdate = true;
      return crowd;
    },
    play(i, clip, fade = 0.3) {
      const I = S[i], c = bake.clips[clip]; if (!I || !c || c === I.c) return crowd;
      I.old = I.c; I.ot = I.t; I.orate = I.rate; I.fade = I.left = fade; I.c = c; I.t = c.loop && I.old.loop ? (I.ot / I.old.dur) * c.dur : 0;
      return crowd;
    },
    // Put every instance (or those passing `only`) at one phase, for crowds in unison.
    setPhase(p, only) { for (let i = 0; i < count; i++) if (!only || only(i)) { S[i].t = p * S[i].c.dur; rows(a1.array, i, S[i].c, S[i].t); } a1.needsUpdate = true; return crowd; },
    update(dt) {
      for (let i = 0; i < count; i++) {
        const I = S[i]; I.t += dt * I.rate; rows(a1.array, i, I.c, I.t);
        if (I.left > 0) { I.left -= dt; I.ot += dt * I.orate; rows(a2.array, i, I.old, I.ot); a1.array[i * 4 + 3] = Math.max(0, I.left / I.fade); a2.needsUpdate = true; }
        else a1.array[i * 4 + 3] = 0;
      }
      a1.needsUpdate = true;
    },
    dispose() { for (const p of props) { p.geometry.dispose(); p.material.dispose(); } mesh.removeFromParent(); g.dispose(); mats.forEach(m => m.dispose()); mesh.customDepthMaterial.dispose(); mesh.dispose(); sys.crowds?.delete(crowd); },
  };
  for (let i = 0; i < count; i++) crowd.set(i, {});
  return crowd;
}
