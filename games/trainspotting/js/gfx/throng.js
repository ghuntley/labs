// Masses of background people, drawn many to a call. Each model's movement is baked once into a texture of bone
// matrices, and every person in the mass reads it at a moment of their own. See Director.throng().
import * as THREE from './three.js';
import { G } from './materials.js';
import { lightFigure } from './figlight.js';
import { crowdMesh } from '../cast/skin.js';
import { Actor, clipDur, clipFor } from '../cast/anim.js';
import { mulberry, clamp, wrap, dampAngle } from '../core/world.js';

const FPS = 15, MAXSEC = 6;
const SHARE = [0, 0.35, 0.6, 1];
const baked = new Map(); // model -> { mesh, clips: {name: {row, n, dur, speed}}, tex, rows }

const SKIN_PARS = `
uniform highp sampler2D tBones; attribute vec4 bIdx, bWgt; attribute vec4 iAnim; attribute vec4 iTint; attribute float slot, skin;
uniform float uClock;
mat4 boneAt(float b, float r){ int x = int(b) * 3, y = int(r);
  vec4 a = texelFetch(tBones, ivec2(x, y), 0), c = texelFetch(tBones, ivec2(x + 1, y), 0), d = texelFetch(tBones, ivec2(x + 2, y), 0);
  return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }
mat4 crowdSkin(){
  float f = mod(iAnim.z + uClock * iAnim.w, iAnim.y), f0 = floor(f), f1 = mod(f0 + 1.0, iAnim.y), u = f - f0;
  mat4 m = mat4(0.0);
  for (int i = 0; i < 4; i++) { float w = bWgt[i]; if (w <= 0.0) continue;
    m += (boneAt(bIdx[i], iAnim.x + f0) * (1.0 - u) + boneAt(bIdx[i], iAnim.x + f1) * u) * w; }
  return m; }
`;
const skinned = vs => vs.replace('#include <common>', `#include <common>\n${SKIN_PARS}\nvarying float vSlot; varying float vCloth; varying vec4 vTint;`)
  .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat4 cM = crowdSkin(); objectNormal = mat3(cM) * objectNormal;')
  .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (cM * vec4(transformed, 1.0)).xyz; vSlot = slot; vCloth = slot < 0.5 ? 1.0 - skin : 0.0; vTint = iTint;');

// Bakes the clips a model needs.
function bake(model, asset, names) {
  let B = baked.get(model);
  if (B && B.asset !== asset) { B.tex?.dispose(); baked.delete(model); B = null; }
  if (!B) { const mesh = crowdMesh(asset); B = { asset, mesh, clips: {}, data: [], rows: 0 }; baked.set(model, B); }
  if (!B.mesh) return null;
  const need = [...new Set(names)].filter(n => !B.clips[n]);
  if (!need.length) return B;
  const f = new Actor(asset, model), nb = f.bones.length, inv = f.rest.map(r => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z)), M = new THREE.Matrix4();
  for (const name of need) {
    const walk = name.startsWith('>'); let dur, speed = 0;
    if (walk) {
      speed = +name.slice(1); f.move(0); f.speed = speed; f.gait = 'walk';
      const c = clipFor(f.sex, speed > 3 ? 'run' : 'walk'); dur = c.dur * (c.speed * f.hip) / speed;
      for (let i = 0; i < 20; i++) f.update(0.05);
      f.phase = 0; dur = Math.max(0.4, dur);
    } else { dur = Math.min(MAXSEC, clipDur(name)); f.play(name, 0); f.t = 0; f.update(0.001); }
    const n = Math.max(2, Math.round(dur * FPS)), D = new Float32Array(n * nb * 12);
    for (let i = 0; i < n; i++) {
      f.root.updateMatrixWorld(true);
      for (let b = 0; b < nb; b++) {
        const e = M.multiplyMatrices(f.bones[b].matrixWorld, inv[b]).elements, o = (i * nb + b) * 12;
        for (let r = 0; r < 3; r++) { D[o + r * 4] = e[r]; D[o + r * 4 + 1] = e[4 + r]; D[o + r * 4 + 2] = e[8 + r]; D[o + r * 4 + 3] = e[12 + r]; }
      }
      f.update(dur / n);
    }
    B.clips[name] = { row: B.rows, n, dur, speed }; B.rows += n; B.data.push(D);
  }
  f.dispose();
  const all = new Float32Array(B.rows * nb * 12); let o = 0; for (const D of B.data) { all.set(D, o); o += D.length; }
  const old = B.tex; B.tex = new THREE.DataTexture(all, nb * 3, B.rows, THREE.RGBAFormat, THREE.FloatType); B.tex.needsUpdate = true;
  for (const u of B.users || []) u.value = B.tex; old?.dispose();
  return B;
}

function material(B) {
  const [body, head, hair] = B.mesh.maps;
  const m = new THREE.MeshStandardMaterial({ map: body, vertexColors: true, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
  const u = { tBones: { value: B.tex }, uClock: G.uTime, tHead: { value: head }, tHair: { value: hair || head } };
  (B.users ||= new Set()).add(u.tBones); m.userData.u = u;
  m.onBeforeCompile = s => {
    lightFigure(s); Object.assign(s.uniforms, u);
    s.vertexShader = skinned(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tHead, tHair; varying float vSlot; varying float vCloth; varying vec4 vTint;')
      .replace('#include <map_fragment>', `if (vSlot < 0.5) { diffuseColor *= texture2D(map, vMapUv);
          // each person dresses a little differently
          vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
          vec3 k = vec3(0.57735); float ca = cos(vTint.x), sa = sin(vTint.x);
          vec3 t = c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
          t = mix(vec3(l), t, vTint.y) * vTint.z; diffuseColor.rgb = mix(c, max(t, 0.0), vCloth); }
        else if (vSlot < 1.5) diffuseColor.rgb *= texture2D(tHead, vMapUv).rgb * vTint.w;
        else if (vSlot < 2.5) { vec4 h = texture2D(tHair, vMapUv); if (h.a < 0.35) discard; diffuseColor.rgb *= h.rgb * vTint.w; }
        diffuseColor.a = 1.0;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vSlot > 1.5 && vSlot < 2.5) normal = normalize(vNormal);')
      .replace('#include <lights_fragment_begin>', 'figAO = mix(0.55, 1.0, smoothstep(0.0, 0.8, vAW.y - uWear.z));\n#include <lights_fragment_begin>');
  };
  m.customProgramCacheKey = () => 'throng';
  return m;
}
function depthMaterial(m) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = s => { Object.assign(s.uniforms, m.userData.u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SKIN_PARS}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (crowdSkin() * vec4(transformed, 1.0)).xyz;'); };
  d.customProgramCacheKey = () => 'throngDepth';
  return d;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const walkName = v => '>' + (v > 3.2 ? 4.5 : v > 1.9 ? 2.4 : 1.35);

export class Throng {
  constructor(stage, spec) {
    this.stage = stage; this.spec = spec; this.groups = []; this.people = []; this.ready = false; this.root = new THREE.Group();
    this.rand = mulberry(spec.seed || 1); stage.v.dyn.add(this.root);
    this.lay();
  }
  lay() {
    const S = this.spec, d = this.stage.d, w = d.w, R = this.rand, lv = this.stage.v.q.mat;
    const n = Math.round((S.at ? S.at.length : S.n) * (S.fixed ? (lv ? 1 : 0) : SHARE[lv] ?? 1));
    const clear = (x, z) => !(S.clear || []).some(c => Math.hypot(c[0] - x, c[1] - z) < c[2]);
    const pick = L => L[Math.floor(R() * L.length)];
    const add = (x, z, ry, anim, o = {}) => {
      const p = { x, z, y: (S.y ?? w.height(x, z)) + (S.dy || 0), ry, anim: anim || pick(S.anims), model: S.models[this.people.length % S.models.length], s: 0.95 + R() * 0.1, ph: R(), rate: 0.9 + R() * 0.2,
        tint: [(R() - 0.5) * (S.vary ?? 1.2), 0.55 + R() * 0.55, 0.65 + R() * 0.45, 0.85 + R() * 0.2], ox: 0, oz: 0, ...o };
      if (S.face != null && !S.path) p.ry = typeof S.face === 'number' ? S.face + (R() - 0.5) * 0.5 : Math.atan2(S.face.x - x, S.face.z - z);
      this.people.push(p); return p;
    };
    if (S.at) for (let i = 0; i < n; i++) { const a = S.at[Math.floor(i * S.at.length / n)]; add(a[0], a[1], a[2] || 0, a[3], a[4] !== undefined ? { y: a[4] } : {}); }
    else if (S.path) {
      const P = S.path, seg = []; let L = 0;
      for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push({ a: P[i - 1], b: P[i], l, s: L }); L += l; }
      this.seg = seg; this.len = L;
      for (let i = 0; i < n; i++) { const dir = S.oneway ? 1 : i % 2 ? 1 : -1; add(0, 0, 0, walkName(S.speed), { along: R() * L, dir, off: (S.oneway ? R() - 0.5 : dir * (0.1 + R() * 0.4)) * S.width, pace: 0.85 + R() * 0.3 }); }
      for (const p of this.people) this.walk(p, 0);
    } else if (S.area) {
      const [x0, z0, x1, z1] = S.area; let tries = 0;
      const ok = (x, z) => clear(x, z) && (S.free || !w.blocked(x, z, 0.3)) && !this.people.some(p => Math.hypot(p.x - x, p.z - z) < S.gap) && !Object.values(d.cast).some(c => !c.hidden && Math.hypot(c.x - x, c.z - z) < 0.7);
      while (this.people.length < n && tries++ < n * 30) {
        const x = x0 + (x1 - x0) * R(), z = z0 + (z1 - z0) * R();
        if (S.groups && R() < S.groups) { // a knot of people talking
          const k = 2 + Math.floor(R() * 3), r = 0.45 + k * 0.1, a0 = R() * 6.28;
          for (let i = 0; i < k && this.people.length < n; i++) { const a = a0 + i / k * 6.28, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (ok(px, pz)) add(px, pz, a + Math.PI); }
        } else if (ok(x, z)) add(x, z, R() * 6.28);
      }
    }
  }
  walk(p, dt) {
    const S = this.spec, v = S.speed * p.pace; p.along = (((p.along + p.dir * v * dt) % this.len) + this.len) % this.len;
    let g = this.seg[0]; for (const s of this.seg) if (p.along >= s.s) g = s;
    const u = (p.along - g.s) / (g.l || 1), dx = (g.b[0] - g.a[0]) / (g.l || 1), dz = (g.b[1] - g.a[1]) / (g.l || 1);
    p.x = g.a[0] + (g.b[0] - g.a[0]) * u + dz * p.off; p.z = g.a[1] + (g.b[1] - g.a[1]) * u - dx * p.off;
    const ry = Math.atan2(dx * p.dir, dz * p.dir); p.ry = dt ? dampAngle(p.ry, ry, 6, dt) : ry;
    p.y = (S.y ?? this.stage.d.w.height(p.x, p.z)) + (S.dy || 0);
  }
  build() {
    const S = this.spec, by = new Map();
    const assets = S.models.map(m => this.stage.asset(m)); if (assets.some(a => !a)) return false;
    for (const p of this.people) { if (!by.has(p.model)) by.set(p.model, []); by.get(p.model).push(p); }
    for (const [model, list] of by) {
      const asset = assets[S.models.indexOf(model)], B = bake(model, asset, [...list.map(p => p.anim), ...(S.more || [])]); if (!B) continue;
      const src = B.mesh.g, g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv', 'color', 'slot', 'skin']) g.setAttribute(k, src.attributes[k]);
      g.setAttribute('bIdx', src.attributes.skinIndex); g.setAttribute('bWgt', src.attributes.skinWeight); g.setIndex(src.index);
      const anim = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
      g.setAttribute('iAnim', anim); g.setAttribute('iTint', tint);
      const m = material(B), mesh = new THREE.InstancedMesh(g, m, list.length);
      mesh.customDepthMaterial = depthMaterial(m); mesh.frustumCulled = false;
      mesh.castShadow = this.stage.v.q.mat >= 3 && S.shadow !== false; mesh.receiveShadow = this.stage.v.q.shadow > 0;
      list.forEach((p, i) => tint.setXYZW(i, ...p.tint));
      this.root.add(mesh); this.groups.push({ model, asset, B, list, mesh, anim });
    }
    this.pose(); this.place(); return true;
  }
  pose() {
    const S = this.spec; this.shown = S.anim;
    for (const G_ of this.groups) {
      if (S.anim) bake(G_.model, G_.asset, [S.anim]);
      G_.list.forEach((p, i) => {
        const c = G_.B.clips[S.anim || p.anim] || G_.B.clips[p.anim];
        const rate = c.speed ? S.speed * p.pace / c.speed : p.rate * (S.rate || 1);
        G_.anim.setXYZW(i, c.row, c.n, p.ph * c.n, FPS * rate);
      });
      G_.anim.needsUpdate = true;
    }
  }
  place() {
    const cam = this.stage.v.cam.position, S = this.spec;
    for (const G_ of this.groups) {
      const show = Math.round(G_.list.length * clamp(S.k ?? 1, 0, 1)); G_.mesh.count = show;
      for (let i = 0; i < show; i++) {
        const p = G_.list[i], x = p.x + p.ox, z = p.z + p.oz;
        // nobody stands in the lens
        const near = Math.hypot(x - cam.x, z - cam.z) < (S.lens ?? 0.9) && cam.y < p.y + 2.4;
        _s.setScalar(near ? 0.0001 : p.s); _m.compose(_p.set(x, p.y, z), _q.setFromAxisAngle(UP, p.ry), _s); G_.mesh.setMatrixAt(i, _m);
      }
      G_.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  update(dt) {
    const S = this.spec; if (!this.people.length) return;
    if (!this.ready) { this.ready = this.build(); if (!this.ready) return; }
    this.root.visible = !S.hidden; if (S.hidden) return;
    if (S.anim !== this.shown || S.speed !== (this.speed ??= S.speed)) { this.speed = S.speed; this.pose(); }
    const me = this.stage.d.me;
    for (const p of this.people) {
      if (this.seg) this.walk(p, dt);
      else if (S.face !== this.face && this.face !== undefined && S.face != null) p.to = typeof S.face === 'number' ? S.face : Math.atan2(S.face.x - p.x, S.face.z - p.z);
      if (p.to !== undefined && !this.seg) p.ry = dampAngle(p.ry, p.to, 4, dt);
      // step aside for the player
      let tx = 0, tz = 0; const dx = p.x - me.x, dz = p.z - me.z, l = Math.hypot(dx, dz), r = S.part ?? 1.1;
      if (l < r && l > 1e-3 && !me.hidden) { tx = dx / l * (r - l) * 0.8; tz = dz / l * (r - l) * 0.8; }
      const e = 1 - Math.exp(-5 * dt); p.ox += (tx - p.ox) * e; p.oz += (tz - p.oz) * e;
    }
    this.face = S.face;
    this.place();
  }
  dispose() {
    for (const G_ of this.groups) { G_.B.users.delete(G_.mesh.material.userData.u.tBones); G_.mesh.material.dispose(); G_.mesh.customDepthMaterial.dispose(); G_.mesh.geometry.dispose(); G_.mesh.dispose(); }
    this.root.removeFromParent(); this.groups = [];
  }
}
