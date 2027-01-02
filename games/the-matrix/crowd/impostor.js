// Distant people as camera-facing cards. Each body is photographed once, at load, from eight
// sides in a few poses; the cards keep albedo, normals and garment masks so they take the
// scene's light and each person's own colours.
import * as THREE from '../vendor/three.module.min.js';
import { Skeleton, newPose } from './rig.js';
import { Batch } from './render.js';
import { ROW, ROW_W, VPARS, DYE, NOISE, skin } from './shaders.js';

const VIEWS = 8, POSES = 5; // four phases of a stride, then standing
const CW = 1.3, CH = 2.1;   // metres covered by a cell

const BAKE_V = VPARS + `
varying vec3 vUv; varying vec3 vN; varying float vPart;
void main(){` + skin(3) + `
  vec3 w = cW, n = vec3(dot(cM0.xyz, aNrm), dot(cM1.xyz, aNrm), dot(cM2.xyz, aNrm));
  float view = mod(float(cRow), ${VIEWS}.0), an = view * ${(Math.PI * 2 / VIEWS).toFixed(6)}, cs = cos(an), sn = sin(an);
  mat2 R = mat2(cs, -sn, sn, cs); w.xz = R * w.xz; n.xz = R * n.xz;
  vUv = vec3(aUv, cPart < 0.5 ? cT(${ROW + 4}, cRow).w : cPart > 1.5 && cPart < 2.5 ? cH4.w : cH4.z); vN = n; vPart = cPart;
  vec2 q = clamp(vec2(w.x / ${CW.toFixed(2)} + 0.5, (w.y + 0.05) / ${CH.toFixed(2)}), 0.0, 1.0);
  vec2 at = vec2(view, floor(float(cRow) / ${VIEWS}.0));
  gl_Position = vec4(((at + q) / vec2(${VIEWS}.0, ${POSES}.0)) * 2.0 - 1.0, -w.z * 0.5, 1.0);
}`;
const BAKE_F = `
uniform highp sampler2DArray tCol; uniform highp sampler2DArray tMask; uniform highp sampler2DArray tCard; uniform vec3 uCard; uniform float uOut; uniform float uAcc;
varying vec3 vUv; varying vec3 vN; varying float vPart;
void main(){
  vec3 n = normalize(vN); vec2 m = vec2(0.0); vec3 c;
  if (vPart > 1.5 && vPart < 2.5) { c = texture(tCard, vUv).rgb; if (c.g < 0.35) discard; c = pow(clamp(uCard * c.r * c.r * 4.0, 0.0, 1.0), vec3(1.0 / 2.2)); }
  else { c = texture(tCol, vUv).rgb; if (!gl_FrontFacing) n = -n; if (vPart < 0.5) { vec3 k = texture(tMask, vUv).rgb; m = k.rg; c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * uAcc, k.b); } }
  gl_FragColor = uOut < 0.5 ? vec4(c, 1.0) : vec4(n.xy * 0.5 + 0.5, m);
}`;

export class Impostors {
  constructor(R, lib, tier, cr) {
    this.cr = cr; this.R = R; this.lib = lib; this.tier = tier; this.slots = new Map(); this.queue = [];
    const big = tier.detail >= 3 && tier.name !== 'handheld';
    this.px = big ? 40 : tier.detail >= 2 ? 28 : 20;
    this.perRow = big ? 6 : 4; this.maxBodies = this.perRow * (big ? 4 : tier.detail >= 2 ? 4 : 3);
    this.n = 0; this.cap = 0;
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0;
    this.alloc(256);
    this.U = { tImpA: { value: null }, tImpB: { value: null }, uGrid: { value: new THREE.Vector4() }, uImpL: { value: new THREE.Vector2(1, 1) } };
    this.mat = this.material();
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.receiveShadow = true; this.mesh.name = 'crowd-impostors';
    Object.assign(this.mesh.userData, { noGI: true, noAO: true, character: true, keepGpu: true, contact: false, velocity: false, noReflect: true });
  }
  alloc(cap) {
    const mk = (name, old) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); if (old) a.array.set(old.array); this.g.setAttribute(name, a); return a; };
    if (this.cap) this.g.dispose();
    this.A = mk('iA', this.A); this.Bv = mk('iB', this.Bv); this.T = mk('iT', this.T); this.L = mk('iL', this.L); this.cap = cap;
  }
  material() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
    m.name = 'crowd-impostor'; m.userData.finish = false; m.userData.character = true;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 iA; attribute vec4 iB; attribute vec4 iT; attribute vec4 iL; uniform vec4 uGrid;
varying vec2 vIUv; varying vec4 vIT; varying vec4 vIL; varying vec3 vIR; varying float vIFade;`)
        .replace('#include <beginnormal_vertex>', `
vec3 toC = cameraPosition - iA.xyz; toC.y = 0.0; toC = normalize(toC + vec3(1e-4, 0.0, 0.0));
vec3 rgt = vec3(toC.z, 0.0, -toC.x);
vec3 objectNormal = toC; vIR = (viewMatrix * vec4(rgt, 0.0)).xyz;`)
        .replace('#include <begin_vertex>', `
vec3 transformed = iA.xyz + rgt * position.x * ${(CW).toFixed(2)} * iA.w * iB.w + vec3(0.0, (position.y * ${CH.toFixed(2)} - 0.05) * iA.w, 0.0);
vIUv = (iB.xy + position.xy + vec2(0.5, 0.0)) * uGrid.xy; vIT = iT; vIL = iL; vIFade = iB.z;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tImpA; uniform sampler2D tImpB; uniform vec2 uImpL; varying vec2 vIUv; varying vec4 vIT; varying vec4 vIL; varying vec3 vIR; varying float vIFade;` + DYE + NOISE)
        .replace('#include <color_fragment>', `
vec4 ia = texture2D(tImpA, vIUv);
float ign = cIgn(gl_FragCoord.xy);
if (!cCover(ia.a, 0.45, 0.3)) discard;
if (vIFade != 0.0 && (vIFade > 0.0 ? ign > vIFade : ign < 1.0 + vIFade)) discard;
vec4 ib = texture2D(tImpB, vIUv);
vec3 ic = min(ia.rgb / max(ia.a, 0.3), 1.0); ic = ic * (ic * (ic * 0.305306011 + 0.682171111) + 0.012522878);
float il = dot(ic, vec3(0.2126, 0.7152, 0.0722));
ic = cDye(ic, il, vIT, ib.b); ic = cDye(ic, il, vIL, ib.a);
diffuseColor.rgb = ic;`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.directDiffuse *= uImpL.x; reflectedLight.directSpecular *= uImpL.x; reflectedLight.indirectDiffuse *= uImpL.y; reflectedLight.indirectSpecular *= uImpL.y;`)
        .replace('#include <normal_fragment_maps>', `
{ vec2 q = ib.xy * 2.0 - 1.0; vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  normal = normalize(vIR * q.x + up * q.y + normal * sqrt(max(1.0 - dot(q, q), 0.05))); }`);
    };
    m.customProgramCacheKey = () => 'crowd-impostor';
    return m;
  }

  setup() {
    if (this.rtA) return;
    const rows = Math.ceil(this.maxBodies / this.perRow), W = this.perRow * VIEWS * this.px, H = rows * POSES * this.px * 2;
    const mk = () => new THREE.WebGLRenderTarget(W, H, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.rtA = mk(); this.rtB = mk();
    this.U.tImpA.value = this.rtA.texture; this.U.tImpB.value = this.rtB.texture;
    this.U.uGrid.value.set(1 / (this.perRow * VIEWS), 1 / (rows * POSES), 0, 0);
    const N = VIEWS * POSES;
    this.poseData = new Float32Array(ROW_W * 4 * N);
    this.poseTex = new THREE.DataTexture(this.poseData, ROW_W, N, THREE.RGBAFormat, THREE.FloatType);
    this.bU = { tPose: { value: this.poseTex }, tGeo: this.cr.U.tGeo, tCol: this.lib.U.tCol, tMask: this.lib.U.tMask, tCard: this.lib.CU.tCol, uCard: { value: new THREE.Vector3() }, uOut: { value: 0 }, uAcc: { value: 1 } };
    this.bMat = new THREE.ShaderMaterial({ vertexShader: BAKE_V, fragmentShader: BAKE_F, uniforms: this.bU, side: THREE.DoubleSide });
    this.bMat.userData.noMx = true;
    this.scene = new THREE.Scene(); this.batch = new Batch(this.bMat, 'bake', 200000); this.scene.add(this.batch.mesh);
    this.cam = new THREE.Camera();
    const r = this.R.renderer, prev = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0); for (const t of [this.rtA, this.rtB]) { r.setRenderTarget(t); r.clear(); } r.setRenderTarget(prev); r.setClearColor(cc, ca);
  }
  ready(p) {
    const b = p.body; if (!b?.ok) return false;
    const s = this.slots.get(b); if (s !== undefined) return s >= 0;
    // one likeness per body, wearing the first head seen on it
    const own = this.lib.heads.get(b.id), h = own?.ok ? own : p.hd; if (!h?.ok) return false;
    if (this.slots.size >= this.maxBodies) { this.slots.set(b, -1); return false; }
    this.slots.set(b, -2); this.queue.push({ b, h }); return false;
  }
  /** Photograph queued bodies. */
  bake(limit = 99) {
    if (!this.queue.length || !this.lib.rigs || !this.R.renderer) return;
    this.setup();
    const r = this.R.renderer, prev = r.getRenderTarget(), auto = r.autoClear, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), sm = r.shadowMap.autoUpdate;
    r.autoClear = false; r.setClearColor(0x000000, 0);
    const pose = newPose();
    try {
      while (this.queue.length && limit-- > 0) {
        const { b, h } = this.queue.shift(); if (!b.ok || !h.ok) { this.slots.delete(b); continue; }
        const rig = this.lib.rigs[b.sex], S = new Skeleton(rig), walk = rig.group('walk')[0], idle = rig.group('idle')[0];
        const base = this.cr.geo.add(b), hb = this.cr.geo.add(h), D = this.poseData, W = ROW_W * 4, L = b.lods[1], H = h.lods[1];
        this.batch.begin();
        for (let i = 0; i < POSES; i++) {
          if (i < 4) rig.sample(walk, i / 4, pose); else rig.sample(idle, 0.2, pose);
          S.solve(pose);
          for (let v = 0; v < VIEWS; v++) { const r0 = i * VIEWS + v; if (v) D.copyWithin(r0 * W, i * VIEWS * W, i * VIEWS * W + 288); else S.write(D, r0 * W, 0, 0, 0, 0, 1, 1); const o = r0 * W + ROW * 4; D[o + 19] = b.layer; D[o + 24] = base; D[o + 28] = hb; D[o + 30] = h.layer; D[o + 31] = Math.max(0, h.card);
            this.batch.push(b.ib, L[0], L[1], r0 * 2); this.batch.push(h.ib, H[0], H[1] + (h.card >= 0 ? H[2] : 0), r0 * 2, 1); }
        }
        this.batch.flush(); this.poseTex.needsUpdate = true;
        const slot = this.used = (this.used ?? -1) + 1; this.slots.set(b, slot);
        this.bU.uAcc.value = b.meta.tags.includes('suit') && b.meta.acc[1] < 0.18 ? 0.6 : 1; this.bU.uCard.value.fromArray(h.meta.card);
        const bw = VIEWS * this.px, bh = POSES * this.px * 2, x = (slot % this.perRow) * bw, y = Math.floor(slot / this.perRow) * bh;
        [this.rtA, this.rtB].forEach((t, i) => {
          this.bU.uOut.value = i; t.viewport.set(x, y, bw, bh); t.scissor.set(x, y, bw, bh); t.scissorTest = true;
          t.texture.generateMipmaps = this.queue.length === 0 || limit === 0;
          r.setRenderTarget(t); r.clear(); r.render(this.scene, this.cam);
          t.texture.generateMipmaps = true;
        });
      }
    } finally { r.setRenderTarget(prev); r.autoClear = auto; r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sm; }
  }
  begin(cr, camera) {
    if (!this.mesh.parent) cr.root.add(this.mesh);
    if (this.queue.length) this.bake(this.R.capture || cr.sync ? 99 : 2);
    this.n = 0; this.cx = camera.matrixWorld.elements[12]; this.cz = camera.matrixWorld.elements[14];
  }
  add(p, row, level, fade) {
    let f = fade;
    if (level !== 3) { if (p.from !== 3) return; f = -Math.max(0.02, 1 - p.fadeT); }
    const slot = this.slots.get(p.body); if (!(slot >= 0)) return;
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    // which side faces the camera
    const rel = Math.atan2(this.cx - p.wx, this.cz - p.wz) - p.wyaw;
    const v = ((Math.round(-rel / (Math.PI * 2 / VIEWS)) % VIEWS) + VIEWS) % VIEWS;
    const a = p.anim, ph = a.gait ? Math.floor(a.u * 4 + 0.5) % 4 : 4;
    if (!this.n) this.U.uImpL.value.set(p.sun ?? 1, p.amb ?? 1);
    const i = this.n++ * 4, A = this.A.array, Bv = this.Bv.array;
    A[i] = p.wx; A[i + 1] = p.wy; A[i + 2] = p.wz; A[i + 3] = p.s;
    Bv[i] = (slot % this.perRow) * VIEWS + v; Bv[i + 1] = Math.floor(slot / this.perRow) * POSES + ph; Bv[i + 2] = f; Bv[i + 3] = p.w * (p.girth || 1);
    for (let c = 0; c < 4; c++) { this.T.array[i + c] = p.look[c]; this.L.array[i + c] = p.look[4 + c]; }
  }
  end() {
    this.g.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const a of [this.A, this.Bv, this.T, this.L]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
  clear() { this.mesh.visible = false; }
  reset() { this.slots.clear(); this.queue.length = 0; this.used = -1; }
  dispose() { this.rtA?.dispose(); this.rtB?.dispose(); this.poseTex?.dispose(); this.bMat?.dispose(); this.batch?.dispose(); this.g.dispose(); this.mat.dispose(); this.mesh.removeFromParent(); }
}
