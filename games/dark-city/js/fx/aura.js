// Marks on things: what can be tuned, what is held, a shield, the presence inside a Stranger.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH, GLSL_FORCE } from './env.js';
import { S, M, D, tint, vel } from './recipes.js';
import { PALETTE } from './tuning.js';
import { col, num, clamp, damp, objOf, attached, shown, wob, NONE, mixc } from './util.js';
import { pxAt } from './will.js';

const KINDS = { tunable: 0, held: 1, shield: 2, alien: 3 };
const COLORS = { tunable: [0.9, 0.92, 0.9], held: [0.82, 0.9, 0.98], shield: PALETTE.shield, alien: PALETTE.alien };

const SHELL_VS = /* glsl */`
#include <skinning_pars_vertex>
uniform float aPush; uniform vec3 aC; uniform float aR; uniform vec4 aS, aHit; uniform float aHitT;
varying vec3 vN, vV, vL, vW;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vec3 n = normalize(mat3(modelMatrix) * objectNormal);
  if (aS.x > 1.5 && aS.x < 2.5) {
    // a shield is no true sphere: it heaves, and dents where it is struck
    vec3 s = normalize(position);
    float t = aS.z;
    float h = sin(s.x * 3.1 + t * 1.3 + aS.w * 9.0) * sin(s.y * 2.7 - t * 1.1) * sin(s.z * 3.3 + t * 0.9) + 0.5 * sin(s.y * 5.0 + s.x * 4.0 + t * 2.3);
    vec3 rel = w.xyz - aC;
    w.xyz = aC + rel * (1.0 + h * 0.07);
    if (aHit.w > 0.0) { float dd = length(w.xyz - aHit.xyz) / aR; w.xyz -= rel * exp(-dd * dd * 8.0) * 0.12 * aHit.w * max(0.0, 1.0 - aHitT * 2.5); }
  }
  w.xyz += n * aPush;
  vW = w.xyz; vL = (w.xyz - aC) / aR; vN = n; vV = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SHELL_FS = /* glsl */`
uniform vec3 aCol; uniform vec4 aS; // kind, strength, time, seed
uniform vec4 aHit; uniform float aHitT, aR; uniform vec4 aFocus; uniform vec4 aB; // bend, wear, skin, loose
uniform mat4 aView;
varying vec3 vN, vV, vL, vW;
${GLSL_DEPTH}
${GLSL_FORCE}
void main() {
  vec3 N = normalize(vN), V = normalize(vV);
  if (!gl_FrontFacing) N = -N;
  float nv = abs(dot(N, V)), fr = 1.0 - nv;
  float kind = aS.x, t = aS.z, I = aS.y;
  float bigK = smoothstep(2.0, 10.0, aR) * step(kind, 1.5);
  vec3 P = vL * mix(1.0, aR / 4.0, bigK);   // on large things the pattern keeps a human scale
  vec2 q = vec2(P.x * 0.8 + P.z * 0.6, P.y * 0.9 + (P.z * 0.8 - P.x * 0.6) * 0.45) * 0.4 + aS.w * 3.0;
  if (aB.z > 0.5) q = (mat3(aView) * vL).xy * vec2(0.8, 0.6) + aS.w * 3.0;
  float g = 0.0, dark = 0.0; vec2 off = vec2(0.0); float cover = 0.0;
  vec2 vn = (mat3(aView) * N).xy;

  if (kind < 0.5) {
    // something that will answer: light gathers unevenly at its edges and drifts over it like light under water
    vec4 L = fxStir(q, t * 0.8);
    float m = texture2D(fxForce, q * 0.4 + vec2(t * 0.02, -t * 0.03)).b;
    float patchy = smoothstep(0.35, 0.75, m);
    float rim = pow(fr, 2.6 + bigK * 2.0) * (0.5 + 0.8 * patchy);
    g = rim * 1.1 * (1.0 - 0.5 * bigK) + (L.w * 0.6 * (0.3 + patchy) + 0.05 + 0.08 * patchy) * (1.0 - 0.6 * bigK);
    off = L.xy * 0.3; cover = 0.5 * patchy;
  } else if (kind < 1.5) {
    // held: the surface itself swims
    vec4 L = fxStir(q * 1.2 + vec2(0.0, -t * 0.08), t * 2.5);
    float cr = texture2D(fxForce, q * 1.3 + L.xy * 0.08 + vec2(0.0, -t * 0.12)).g;
    float tr = 0.8 + 0.2 * sin(t * 27.0 + L.z * 15.0);
    float k = 1.0;
    if (aFocus.w > 0.0) { // a large mass: the strain gathers where it is gripped
      float fd = length(vW - aFocus.xyz), reach = 2.5 + aR * 0.45;
      k = mix(1.0, 0.08 + exp(-fd / reach), aFocus.w);
    }
    float skin = aB.z > 0.5 ? 0.8 : 1.0;
    float inner = mix((L.w * 0.9 + cr * cr * 0.35) * smoothstep(0.25, 0.65, L.z) + 0.05, smoothstep(0.4, 0.9, L.z) * 0.25 + L.w * 0.15, aB.z);
    g = (pow(fr, 2.2) * (0.7 + 0.8 * L.z) + inner) * k * skin;
    off = L.xy * 1.0 * tr * k; cover = k * skin * 0.8;
    dark = (0.5 - L.z) * 0.3 * k;
  } else if (kind < 2.5) {
    // shield: long glassy scratches of light sliding around the body, in broken sheaves
    vec3 s = normalize(vL);
    float f2 = fr * fr, f4 = f2 * f2;
    float edgeK = smoothstep(0.1, 0.8, fr);
    float lines = 0.0, sheaf = 0.0; vec2 sl = vec2(0.0);
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      // each sheaf turns about its own tilted axis
      vec3 ax = normalize(vec3(sin(fi * 2.4 + aS.w * 7.0) * 0.9, 1.0 - fi * 0.55, cos(fi * 2.4 + aS.w * 5.0) * 0.9));
      vec3 t1 = normalize(cross(ax, vec3(0.3, 0.1, 1.0))), t2 = cross(ax, t1);
      float lat = dot(s, ax), lon = atan(dot(s, t2), dot(s, t1)) / 6.28318;
      float dirn = i == 1 ? -1.0 : 1.0;
      vec2 uvs = vec2(lon + dirn * t * (0.05 + fi * 0.02) + fi * 0.31, lat * 0.5 + fi * 0.27);
      float m = textureLod(fxForce, vec2(uvs.x, uvs.y * 0.8) + aS.w, 1.0).b;
      float here = smoothstep(0.47 + aB.y * 0.2, 0.62 + aB.y * 0.2, m) * smoothstep(0.95, 0.6, abs(lat));
      vec3 F1 = textureLod(fxFlow, vec2(uvs.x * 2.0, uvs.y * 2.0), 1.0).rgb;
      // fine parallel scratches, wavering
      float v = lat * (14.0 + fi * 6.0) + (F1.b - 0.5) * 3.0 + m * 5.0;
      float id = floor(v), fv = fract(v) - 0.5;
      float hsh = fract(sin(id * 12.9898 + fi * 78.233) * 43758.5453);
      float along = textureLod(fxNoise, vec2(uvs.x * 3.0 + hsh, hsh * 7.0), 0.0).r;
      float len = smoothstep(0.45, 0.7, along) * step(0.35, hsh);
      float wd = 0.05 + 0.1 * hsh;
      float ln = exp(-fv * fv / (wd * wd)) * len * here;
      lines += ln * (0.5 + hsh);
      sheaf = max(sheaf, here);
      sl += (F1.rg * 2.0 - 1.0) * here;
    }
    float caus = texture2D(fxForce, vec2(s.x + s.z * 0.6, s.y - s.z * 0.4) * 0.8 + t * 0.04).r;
    g = lines * (0.6 + 1.8 * edgeK) + f4 * (0.06 + 1.5 * sheaf) + sheaf * (caus * 0.2 + 0.04) * (0.3 + edgeK);
    // as a guard wears down, fissures open across it
    if (aB.y > 0.01) { float cr = texture2D(fxForce, vec2(s.x - s.z * 0.5, s.y + s.z * 0.3) * 1.3).g; g += smoothstep(0.7, 1.0, cr) * aB.y * 1.3 * (0.4 + fr) * (0.7 + 0.3 * sin(t * 17.0 + cr * 20.0)); }
    off = sl * 1.0 + vn * f2 * (0.8 + sheaf * 1.5);
    cover = clamp(0.25 + sheaf * 0.75, 0.0, 1.0) * (0.35 + 0.65 * edgeK);
    dark = f2 * (1.0 - sheaf) * 0.45;
    if (!gl_FrontFacing) { g *= 0.3; cover = 0.0; dark = 0.0; }
  } else {
    // the thing inside: cold veins crawling under the skin
    vec4 L = fxStir(q * 1.4 + vec2(0.0, -t * 0.1), t * 2.0);
    float crawl = smoothstep(0.45, 0.8, L.z + 0.1 * sin(t * 3.0 + vL.y * 8.0));
    float veins = texture2D(fxForce, q * 1.8 + L.xy * 0.1).g;
    g = pow(fr, 2.4) * (0.6 + 0.9 * crawl) + crawl * 0.18 + veins * veins * 1.4 * (0.3 + crawl);
    off = L.xy * 0.6 * crawl; cover = crawl * 0.6;
  }
  if (aB.w > 0.5) g *= smoothstep(0.0, 0.5, nv) * 0.6;   // no surface of its own: never show the outline of a ball
  if (aHit.w > 0.0) {
    float d = length(vW - aHit.xyz) / aR;
    vec3 H = texture2D(fxFlow, q * 1.5 + 0.3).rgb;
    float cr = texture2D(fxForce, q * 2.0 + (H.rg - 0.5) * 0.2).g;
    float x = d - aHitT * 1.5 + (H.b - 0.5) * 0.5;
    float fade = max(0.0, 1.0 - aHitT) * exp(-d * 1.6) * aHit.w;
    float band = exp(-x * x * 18.0), inside = smoothstep(0.1, -0.4, x);
    g += fade * ((band * 1.0 + inside * 0.25) * (0.15 + cr * cr * 1.8) + exp(-d * 5.0) * max(0.0, 1.0 - aHitT * 3.0) * 1.2);
    off += (H.rg * 2.0 - 1.0) * band * fade * 2.0; cover = max(cover, band * min(fade, 1.0));
  }
  vec3 glow = aCol * g * I * fxGlow;
  if (fxGrab.z < 0.5 || cover <= 0.01) { gl_FragColor = vec4(fxOut(glow), clamp(dark, 0.0, 1.0) * 0.3 * min(I, 1.0)); return; }
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  float a = clamp(cover, 0.0, 1.0) * min(1.0, I * 1.5);
  vec3 c = fxBehind(uv, off * aB.x * fxBendK * a, 0.0, 0.3);
  c *= max(0.3, 1.0 - dark * 0.6);
  // light lies in the surface more than over it
  vec3 lit = glow * 0.75 + min(c, vec3(2.0)) * aCol * g * I * 0.8;
  gl_FragColor = vec4(c * a + fxOut(lit), a);
}`;

// Contact shadows, decals and other effects are no part of the thing.
const skip = c => { const u = c.userData, m = [].concat(c.material)[0]; return u.fx === true || u.contact || m?.userData?.decal || /contact|^decal/.test(c.name) || !m; };
const _w = new THREE.Box3(), _b = new THREE.Box3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4();

export class Auras {
  constructor(fx) { this.fx = fx; this.list = []; this.sphere = null; this.mats = []; this.panes = []; }

  mat() {
    const m = this.mats.pop(); if (m) return m;
    const u = { aPush: { value: 0 }, aC: { value: new THREE.Vector3() }, aR: { value: 1 }, aCol: { value: new THREE.Vector3() }, aS: { value: new THREE.Vector4() }, aHit: { value: new THREE.Vector4() }, aHitT: { value: 1 }, aFocus: { value: new THREE.Vector4() }, aB: { value: new THREE.Vector4() }, aView: this.view ||= { value: new THREE.Matrix4() } };
    const mat = this.fx.env.refractor({ vs: SHELL_VS, fs: SHELL_FS, u, name: 'fxAura' });
    mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2;
    return mat;
  }

  add(target, o = {}) {
    const fx = this.fx, obj = objOf(target);
    const isB = !obj && target && typeof target.w === 'number' && typeof target.h === 'number';
    const isBox = !obj && !isB && (target?.isBox3 || o.box);
    if (!obj && !isB && !isBox && !o.pos) return NONE;
    const A = { obj, bld: isB ? target : null, fig: target?.bone ? target : null, kind: KINDS[o.kind] !== undefined ? o.kind : 'tunable', power: num(o.power, 1), on: true, k: 0, t: 0, seed: fx.rand(),
      c: [0, 0, 0], half: [0.5, 0.5, 0.5], r: 0.5, shells: [], acc: 0, hitT: 9, hit: 0, hp: [0, 0, 0], color: col(o.color), local: new THREE.Box3(), fixed: null, o };
    A.pw = A.power;
    if (isBox) A.fixed = (target?.isBox3 ? target : o.box.isBox3 ? o.box : new THREE.Box3(new THREE.Vector3(...o.box.slice(0, 3)), new THREE.Vector3(...o.box.slice(3)))).clone();
    else if (!obj && !isB) { const r = num(o.radius, 0.5); A.fixed = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...o.pos), new THREE.Vector3(r * 2, r * 2, r * 2)); }
    if (obj) this.measure(A);
    this.locate(A);
    A.mat = this.mat();
    this.build(A);
    const self = this;
    const h = { obj: A.shells[0]?.m || null, get alive() { return A.on; }, get kind() { return A.kind; },
      set(p = {}) {
        if (p.power !== undefined) A.power = clamp(num(p.power, 1), 0, 3);
        if ('color' in p) A.color = col(p.color);
        if (p.kind && p.kind in KINDS && p.kind !== A.kind) { A.kind = p.kind; self.unbuild(A); self.build(A); h.obj = A.shells[0]?.m || null; }
        if (p.hit) self.strike(A, p.hit, 1.2);
        if (p.wear !== undefined) A.o = { ...A.o, wear: clamp(num(p.wear, 0), 0, 1) };
        return h;
      },
      hit(p, k = 1) { self.strike(A, p, k); return h; },
      stop() { A.on = false; }, remove() { A.on = false; A.k = 0; } };
    A.h = h; this.list.push(A);
    return h;
  }

  // Bounds in the target's own frame, so that turning it does not pump the size.
  measure(A) {
    const o = A.obj; o.updateWorldMatrix(true, true);
    _m.copy(o.matrixWorld).invert(); A.local.makeEmpty(); A.meshes = []; let tris = 0; A.skinned = false;
    o.traverse(c => {
      if (!c.isMesh || !c.geometry?.attributes?.position || !c.visible || skip(c)) return;
      const g = c.geometry;
      if (c.isInstancedMesh) { A.instanced = true; if (!c.boundingBox) c.computeBoundingBox(); _b.copy(c.boundingBox); }
      else if (c.isSkinnedMesh) { A.skinned = true; c.computeBoundingBox?.(); _b.copy(c.boundingBox || (g.computeBoundingBox(), g.boundingBox)); }
      else { if (!g.boundingBox) g.computeBoundingBox(); _b.copy(g.boundingBox); }
      if (_b.isEmpty()) return;
      _b.applyMatrix4(new THREE.Matrix4().multiplyMatrices(_m, c.matrixWorld));
      A.local.union(_b);
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n;
      A.meshes.push({ c, n });
    });
    A.tris = tris; A.empty = A.local.isEmpty();
    if (A.empty) { const h = A.fig?.height || 1; A.local.set(new THREE.Vector3(-0.3, 0, -0.3), new THREE.Vector3(0.3, h, 0.3)); }
    // remember panes, so that glass falling as dust keeps their shape
    const s = A.local.getSize(new THREE.Vector3()), thin = Math.min(s.x, s.z), wide = Math.max(s.x, s.z);
    if (!A.empty && thin < wide * 0.2 && s.y > 0.3 && wide < 12) {
      const c = A.local.getCenter(new THREE.Vector3()).applyMatrix4(o.matrixWorld), u = new THREE.Vector3(s.x > s.z ? 1 : 0, 0, s.x > s.z ? 0 : 1).transformDirection(o.matrixWorld);
      this.panes = this.panes.filter(p => p.obj !== o).slice(-5); this.panes.push({ obj: o, c: c.toArray(), u: u.toArray(), w: wide, h: s.y });
    }
  }
  paneAt(p) { for (let i = this.panes.length - 1; i >= 0; i--) { const q = this.panes[i]; if (Math.hypot(q.c[0] - p[0], q.c[1] - p[1], q.c[2] - p[2]) < Math.max(0.6, q.w * 0.4)) return q; } return null; }
  // The point on a nearby shield where a blow lands.
  surface(p) {
    for (const A of this.list) {
      if (!A.on || A.kind !== 'shield') continue;
      const r = A.o.radius || Math.max(Math.max(A.half[0], A.half[2]) * 1.25 + 0.25, (A.half[1] * 1.12 + 0.25) * 0.72), ry = A.o.radius || A.half[1] * 1.12 + 0.25;
      let d = [p[0] - A.c[0], (p[1] - A.c[1]) * 0.5, p[2] - A.c[2]], l = Math.hypot(d[0], d[1], d[2]);
      if (l > r + 3) continue;
      if (Math.hypot(d[0], d[2]) < 0.2) { d = [this.fx.camDir[0], 0.15, this.fx.camDir[2]]; l = Math.hypot(...d) || 1; }
      const n = d.map(v => v / l);
      return { n, p: [A.c[0] + n[0] * r, A.c[1] + n[1] * ry, A.c[2] + n[2] * r] };
    }
    return null;
  }
  locate(A) {
    if (A.bld) { const b = A.bld; A.c[0] = b.x; A.c[1] = (b.y || 0) + b.h / 2; A.c[2] = b.z; A.half[0] = b.w / 2; A.half[1] = b.h / 2; A.half[2] = (b.d || b.w) / 2; }
    else {
      if (A.obj && !A.empty && !A.skinned && A.meshes.length <= 24) { // parts may turn and grow inside the group
        A.obj.updateWorldMatrix(true, true); _w.makeEmpty();
        for (const { c } of A.meshes) { const bb = c.isInstancedMesh ? c.boundingBox : c.geometry.boundingBox; if (bb) _w.union(_b.copy(bb).applyMatrix4(c.matrixWorld)); }
        _b.copy(_w);
      } else if (A.obj) { A.obj.updateWorldMatrix(true, false); _b.copy(A.local).applyMatrix4(A.obj.matrixWorld); } else _b.copy(A.fixed);
      _b.getCenter(_v); _b.getSize(_s);
      A.c[0] = _v.x; A.c[1] = _v.y; A.c[2] = _v.z; A.half[0] = _s.x / 2; A.half[1] = _s.y / 2; A.half[2] = _s.z / 2;
    }
    A.r = Math.max(0.05, Math.hypot(...A.half));
  }

  build(A) {
    const fx = this.fx, u = A.mat.uniforms;
    const bubble = A.kind === 'shield' || A.o.shell === false;
    const budget = [3000, 12000, 30000, 60000, 100000][fx.level] ?? 30000;
    A.mat.side = THREE.FrontSide;
    if (!bubble && A.meshes?.length && !A.instanced && A.r < 40) {
      let used = 0;
      const size = m => { const b = m.c.geometry.boundingBox; return b ? b.getSize(_s).length() * m.c.matrixWorld.getMaxScaleOnAxis() : 0; };
      for (const { c, n } of A.meshes.map(m => ({ ...m, s: size(m) })).sort((a, b) => b.s - a.s)) {
        if (A.shells.length >= 16 || (used + n > budget && A.shells.length)) break;
        const sm = [].concat(c.material)[0];
        if (!c.geometry.attributes.normal || !sm || sm.isShaderMaterial || sm.visible === false || (sm.transparent && sm.opacity < 0.5) || c.isBatchedMesh) continue;
        if (sm.transparent && sm.alphaTest === 0 && sm.map && sm.depthWrite === false) continue;
        let m;
        if (c.isSkinnedMesh) { m = new THREE.SkinnedMesh(c.geometry, A.mat); m.bindMode = c.bindMode; m.bind(c.skeleton, c.bindMatrix); if (c.morphTargetInfluences) { m.morphTargetInfluences = c.morphTargetInfluences; m.morphTargetDictionary = c.morphTargetDictionary; } }
        else m = new THREE.Mesh(c.geometry, A.mat);
        if (sm.side === THREE.DoubleSide && n <= 4) A.mat.side = THREE.DoubleSide;
        used += n; this.attach(A, m, c);
      }
    }
    A.bubble = !A.shells.length;
    // With no surface to follow, strain is laid on whatever stands there instead of on a ball or a box.
    A.loose = A.bubble && A.kind !== 'shield' && fx.F.deep;
    if (A.bubble && !A.loose) {
      if (A.kind === 'shield' || A.r < 6) {
        this.sphere ||= new THREE.SphereGeometry(1, fx.level ? 48 : 16, fx.level ? 32 : 12);
        const m = new THREE.Mesh(this.sphere, A.mat); this.attach(A, m, null);
        if (A.kind === 'shield') A.mat.side = THREE.DoubleSide;
      } else { this.boxG ||= new THREE.BoxGeometry(2, 2, 2); this.attach(A, new THREE.Mesh(this.boxG, A.mat), null); A.boxy = true; }
    }
    u.aPush.value = A.bubble ? 0 : clamp(A.r * 0.01, 0.002, 0.05);
    if (A.kind !== 'tunable' && !A.lamp && fx.level > 0) A.lamp = fx.lamp(A.c, COLORS[A.kind], 5);
  }
  attach(A, m, src) { m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 12; m.userData.fx = true; m.raycast = () => {}; m.name = 'fxAura'; this.fx.root.add(m); A.shells.push({ m, src }); }
  unbuild(A) { for (const s of A.shells) s.m.removeFromParent(); A.shells.length = 0; A.boxy = false; }

  strike(A, p, k) {
    if (!p) return;
    const q = Array.isArray(p) ? p : [p.x, p.y, p.z];
    A.hp = q.slice(0, 3); A.hit = Math.max(k, A.hitT < 0.3 ? A.hit : 0); A.hitT = 0;
  }
  hitAt(p, k) {
    for (const A of this.list) {
      if (!A.on || A.kind === 'tunable' && k < 1) continue;
      if (Math.hypot(p[0] - A.c[0], p[1] - A.c[1], p[2] - A.c[2]) < A.r * 1.3 + 0.3) { if (k >= 0.5 || A.hitT > 0.6) this.strike(A, p, k); }
    }
  }

  update(dt) {
    const fx = this.fx, { T, K, W, rand: R, P } = fx;
    if (this.view && fx.cam) this.view.value.copy(fx.cam.matrixWorldInverse);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const A = this.list[i];
      if (A.obj) { if (attached(A.obj, fx.R.scene)) A.seen = true; else if (A.seen) { A.on = false; A.k = 0; } }
      A.t += dt; A.hitT += dt * 1.4;
      A.k = clamp(A.k + (A.on ? dt / T.auraInS : -dt / T.auraOutS), 0, 1);
      if (!A.on && A.k <= 0) { this.release(i); continue; }
      A.pw = damp(A.pw, A.power, 8, dt);
      this.locate(A);
      const vis = (!A.obj || shown(A.obj)) && A.k > 0;
      const c = A.color || COLORS[A.kind], kind = KINDS[A.kind];
      const breath = 0.72 + 0.28 * Math.sin((A.t / T.auraBreatheS + A.seed) * 6.283);
      const I = A.k * A.pw * (vis ? 1 : 0);
      const [x, y, z] = A.c, [hx, hy, hz] = A.half, r = A.r;
      const dist = Math.hypot(x - fx.camPos[0], y - fx.camPos[1], z - fx.camPos[2]);

      const u = A.mat.uniforms;
      // the stage dims auras on middling things; refraction and matter should not fade with that
      const Im = kind < 2 && fx.ctx ? Math.max(I, A.k * Math.min(1, A.pw * 2.2) * (vis ? 1 : 0)) : I;
      const gain = [0.8 * breath, 0.75, 0.9, 0.9][kind] * (r > 8 ? 0.6 : 1), sh = T.on.shimmer ? 1 : 0;
      u.aC.value.set(x, y, z); u.aR.value = r; u.aCol.value.set(c[0] * sh, c[1] * sh, c[2] * sh);
      u.aS.value.set(kind, I * gain, A.t, A.seed); u.aHit.value.set(A.hp[0], A.hp[1], A.hp[2], A.hitT < 1 ? A.hit : 0); u.aHitT.value = A.hitT;
      const guard = kind === 2 && fx.ctx?.stage?.guard && fx.ctx.stage.guard === A.h ? fx.ctx.game.task?.guard : undefined;
      const wear = A.o.wear ?? (guard > 0 ? 1 - guard : 0);
      const scr = clamp((r / Math.max(dist, 0.3)) / fx.tanFov, 0.05, 1);
      u.aB.value.set([0.008, 0.012, 0.03, 0.012][kind] * scr * (A.skinned ? 0.6 : 1), wear, A.skinned ? 1 : 0, A.bubble && kind !== 2 ? 1 : 0);
      const large = kind === 1 ? clamp((r - T.auraLargeM * 0.6) / T.auraLargeM, 0, 1) : 0;
      let F = A.c;
      if (large > 0) {
        for (const B of fx.beams.list) if (B.on && B.kind !== 'alien' && Math.hypot(B.end[0] - x, B.end[1] - y, B.end[2] - z) < r * 1.2 + 1) { F = B.end; break; }
        if (F === A.c) F = [clamp(fx.camPos[0], x - hx, x + hx), clamp(fx.camPos[1], y - hy, y + hy), clamp(fx.camPos[2], z - hz, z + hz)];
      }
      u.aFocus.value.set(F[0], F[1], F[2], large);
      for (const s of A.shells) {
        s.m.visible = vis && I > 0.001 && (!s.src || s.src.visible);
        if (!s.m.visible) continue;
        if (kind > 0 || fx.level >= 2) fx.wantsGrab = true;
        if (s.src) { s.src.updateWorldMatrix(true, false); s.m.matrixWorld.copy(s.src.matrixWorld); }
        else {
          const pad = A.kind === 'shield' ? 1.25 : A.boxy ? 1.0 : 1.15, add = A.kind === 'shield' ? 0.25 : 0.03 + r * 0.01;
          let sx = hx * pad + add, sy = hy * (A.kind === 'shield' ? 1.12 : pad) + add, sz = hz * pad + add;
          if (A.kind === 'shield') { sx = sz = Math.max(sx, sz, sy * 0.72); if (A.o.radius) sx = sy = sz = A.o.radius; }
          if (A.boxy && A.bld) { _m.makeRotationY(A.bld.yaw || 0); s.m.matrixWorld.makeScale(hx + 0.15, hy + 0.15, hz + 0.15).premultiply(_m).setPosition(x, y, z); }
          else s.m.matrixWorld.makeScale(sx, sy, sz).setPosition(x, y, z);
        }
      }
      if (A.lamp) { // stand the light off the surface, toward the viewer, so that it does not burn a spot
        const lx = F[0], ly = large > 0.5 ? F[1] : y + hy * 0.3, lz = F[2], dl = Math.hypot(fx.camPos[0] - lx, fx.camPos[1] - ly, fx.camPos[2] - lz) || 1;
        const off = Math.min(dl * 0.5, 0.4 + Math.min(r, 3) * 0.6) / dl;
        A.lamp.set(lx + (fx.camPos[0] - lx) * off, ly + (fx.camPos[1] - ly) * off, lz + (fx.camPos[2] - lz) * off, I * [0, 1.0, 1.5, 3][kind] * clamp(r, 0.5, 2.5), c, 3 + Math.min(r, 6) * 3);
      }
      if (!vis || I < 0.01 || dist > 160 + r * 4) continue;

      // never smaller on screen than a thumbnail, so that it reads on a phone
      const minR = (T.auraMinPx / 720) * dist * fx.tanFov; // radius in metres of a mark auraMinPx across at 720p
      const rr = Math.max(r, Math.min(minR, r * 4 + 0.3));
      const big = clamp(r, 0.15, 12), gs = Math.max(clamp(0.012 * (1 + big), 0.012, 0.12), pxAt(fx, A.c, 1.6));

      if (kind === 0) {
        if (r < 2 || !fx.F.deep) { const s = P.sprite(S.HALO, x, y, z, Math.min(rr, 6) * 3); tint(s, c, (r < minR * 1.5 ? 0.12 : 0.06) * I * breath); }
        if (A.loose) W.strain(A.c, Math.min(rr * 1.1, 14), c, 0.8 * breath, Math.min(1, Im) * 0.8, A.t * 0.4, A.seed, 0.012);
        if (r < 3) { // a slow stir of the air now and then draws the eye without shouting
          const ph = ((A.t + A.seed * 7) % (T.auraBreatheS * 1.5)) / 1.8;
          if (ph < 1) fx.Dz.sprite(D.LENS, A.c, rr * 1.5, { c, k: 0.3, a: I * Math.sin(ph * Math.PI) * 0.8, bend: 0.025, age: A.t, seed: A.seed, pull: 0.6 });
        }
        A.acc += dt * 6 * Math.max(0.5, fx.pk) * Im;
        while (A.acc >= 1) { // a few specks that will not settle
          A.acc--;
          const b = R.ball(), m = W.mote(x + b[0] * hx, y + b[1] * hy, z + b[2] * hz, gs, R.range(1.5, 2.5), c, 0.9);
          vel(m, R.s(0.05), (0.08 + r * 0.08) * R(), R.s(0.05)); m.turb = 0.3;
        }
      } else if (kind === 1) {
        const lr = Math.min(rr, 8), bk = 1 - 0.5 * large, A1 = Math.min(1, Im);
        if (A.loose) W.strain(F, Math.max(0.4, large > 0.5 ? lr : rr * 1.25), c, 0.6, A1, A.t, A.seed, 0.05);
        if (T.on.distortion) fx.Dz.sprite(D.LENS, F, lr * 1.4, { c, k: 0.25, a: A1 * (A.skinned ? 0.6 : 1), bend: 0.035 * bk, age: A.t * 1.3, seed: A.seed, aspect: large > 0.5 ? 1 : clamp(Math.max(hx, hz) / Math.max(hy, 0.01), 0.6, 1.8), pull: 0.7 });
        if (!fx.F.deep) { const s = P.sprite(S.HALO, F[0], F[1], F[2], Math.min(rr, 6) * 3); tint(s, c, 0.1 * I); }
        const day = fx.env.day;
        A.acc += dt * 18 * (1 + day) * fx.pk * Math.min(1.5, Im);
        const g0 = fx.groundAt(x, z, y - hy + 0.1);
        while (A.acc >= 1) {
          A.acc--;
          const pick = R();
          if (pick < 0.45 && y - hy - g0 < 3 + r) W.stir(x, g0, z, Math.max(hx, hz) * 1.1 + 0.2, 1 / Math.max(fx.pk, 0.15), { rise: 0.4 + big * 0.5, hang: 1.3, size: gs * 1.2, c });
          else if (pick < 0.52 && y - hy - g0 < 1 + r * 0.3 && r > 0.4) { const an = R() * 6.283; W.creep(x + Math.cos(an) * hx, g0, z + Math.sin(an) * hz, Math.cos(an), Math.sin(an), clamp(r * 0.4, 0.25, 3), 0.6 + r * 0.4, 0.12, 2); }
          else if (day > 0.3 && pick < 0.6 && !W.ground.empty) {
            const an = R() * 6.283, rr2 = Math.min(4, Math.max(hx, hz) * 0.7), yy = Math.max(g0, y - hy) + R() * Math.min(hy * 1.5, 4);
            W.drift(x + Math.cos(an) * rr2, yy, z + Math.sin(an) * rr2, -Math.sin(an) * 1.5, 0.8 + big * 0.2, Math.cos(an) * 1.5, clamp(r * 0.25, 0.2, 1.2), 1.4, 0.25 * day);
          } else if (day > 0.3 && pick < 0.85 && !W.ground.empty) { // grains wheeling up around it
            const o = large > 0.5 ? F : A.c, m = K.chip(o[0], o[1], o[2], gs * R.range(1.6, 3.2), R.range(1, 1.8), W.ground.chip.map(v => v * 0.6));
            m.motion = M.ORBIT; m.cx = o[0]; m.cy = o[1] - hy * R.range(0.2, 1); m.cz = o[2]; m.m0 = R() * 6.283; m.m1 = R.range(1.2, 2.4); m.m2 = Math.min(4, Math.max(hx, hz) * (A.loose ? 0.6 : 1)) * R.range(1, 1.5) + 0.05; m.m3 = -0.05; m.vy = (0.4 + big * 0.5) * R.range(0.5, 1.2); m.fin = 0.15;
            m.x = m.cx + Math.cos(m.m0) * m.m2; m.y = m.cy; m.z = m.cz + Math.sin(m.m0) * m.m2;
          } else { // dust shaken loose from the thing, hanging about it
            const b = R.ball(), o = large > 0.5 ? F : A.c, e = large > 0.5 ? [2, 2, 2] : A.half;
            const m = W.mote(o[0] + b[0] * e[0], o[1] + b[1] * e[1], o[2] + b[2] * e[2], gs * R.range(0.6, 1.3), R.range(1, 1.8), c, 0.35);
            m.motion = M.HANG; m.m0 = m.life * 0.7; m.m1 = 0.15 + gs * 4; m.grav = 1; m.drag = 1;
            vel(m, b[0] * 0.4 * (0.5 + big * 0.5), b[1] * 0.3 + 0.2, b[2] * 0.4 * (0.5 + big * 0.5));
          }
        }
      } else if (kind === 2) {
        const sr = A.o.radius || Math.max(Math.max(hx, hz) * 1.25 + 0.25, (hy * 1.12 + 0.25) * 0.72), sy = A.o.radius || hy * 1.12 + 0.25;
        if (T.on.distortion && fx.level < 1) fx.Dz.sprite(D.SHROUD, A.c, sy * 1.3, { c, k: 0.3, a: Math.min(1, I) * 0.7, bend: 0.03, age: A.t, seed: A.seed, aspect: clamp(sr / sy, 0.6, 1.5), pull: 0.8 });
        A.acc += dt * 14 * fx.pk * I;
        const g0 = fx.groundAt(x, z, y);
        while (A.acc >= 1) { // grit swept around the outside
          A.acc--;
          const m = W.mote(x, y, z, gs * R.range(0.7, 1.4), R.range(0.6, 1.2), c, 0.45);
          m.motion = M.ORBIT; m.cx = x; m.cy = y + R.s(sy * 0.8); m.cz = z; m.m0 = R() * 6.283; m.m1 = R.range(1.5, 3); m.m2 = sr * R.range(0.95, 1.2); m.m3 = 0.1; m.vy = R.s(0.4);
          m.x = x + Math.cos(m.m0) * m.m2; m.y = m.cy; m.z = z + Math.sin(m.m0) * m.m2;
          if (y - g0 < sy * 1.3 && R() < 0.15) { const an = R() * 6.283; W.creep(x + Math.cos(an) * sr, g0, z + Math.sin(an) * sr, -Math.sin(an) + Math.cos(an) * 0.5, Math.cos(an) + Math.sin(an) * 0.5, 0.35, 1.5, 0.12, 1.2); }
        }
      } else {
        if (A.loose) W.strain(A.c, rr * 1.3, c, 0.8, Math.min(1, I), A.t, A.seed, 0.04);
        const s = P.sprite(S.HALO, x, y + hy * 0.4, z, rr * 2.4); tint(s, c, 0.07 * I * (0.7 + 0.3 * wob(A.t * 5, A.seed)));
        if (T.on.distortion) fx.Dz.sprite(D.LENS, A.c, rr * 1.3, { c, k: 0.3, a: Math.min(1, I), bend: 0.03, age: A.t * 2, seed: A.seed, aspect: clamp(Math.max(hx, hz) / Math.max(hy, 0.01), 0.6, 1.8), pull: 0.7 });
        A.acc += dt * 8 * fx.pk * I;
        while (A.acc >= 1) {
          A.acc--;
          const b = R.ball(), p = W.vapour(x + b[0] * hx, y + R.s(hy), z + b[2] * hz, clamp(r * 0.45, 0.15, 3), R.range(0.7, 1.3), mixc(c, PALETTE.glimpse, 0.5), 0.25 * I);
          vel(p, b[0] * 0.2, 0.5, b[2] * 0.2); p.drag = 1;
        }
      }
    }
  }
  release(i) { const A = this.list[i]; this.unbuild(A); A.on = false; A.lamp?.remove(); this.mats.push(A.mat); this.list.splice(i, 1); }
  clear() { while (this.list.length) this.release(this.list.length - 1); this.panes.length = 0; }
  dispose() { this.clear(); this.sphere?.dispose(); this.boxG?.dispose(); }
}
