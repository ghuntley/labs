// Skinned cast. People are driven by motion capture; scramblers and grunts move procedurally.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { lin } from './kit.js';
import { noiseTexture, settings, U } from './materials.js';
import { thinness } from './shape.js';
import { LIGHT_PARS, BOUNCE_PARS, BOUNCE } from './surface.js';
import { Pose, AnimLib, TRACKS, UPPER, makePose } from '../anim.js';
import { qaxis } from '../math.js';
import { clamp, lerp, damp, smooth } from '../util.js';
import { hub, reg } from './core/hub.js';
import { Body } from './core/figure.js';
import { BONE, LEGACY } from './core/rig.js';

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) } };
// roughness, metalness per surface kind
const SURF = [[0.52, 0], [0.85, 0], [0.5, 0], [0.08, 0], [0.3, 0], [0.4, 0], [0.95, 0], [0.3, 1], [0.38, 0.1], [0.6, 0], [0.1, 0.6], [0.95, 0], [0.35, 0], [0.4, 0.2], [0.32, 0], [0.42, 0.05], [0.45, 0.6]];
const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown'];

let lib = null, POSES = null;
const UPPER_ONLY = new Set(['pull', 'brace', 'gawk', 'point']);
export async function loadClips() {
  if (lib) return lib;
  const pk = await pack('anims.bin');
  if (lib) return lib;
  lib = new AnimLib(pk);
  const lie = makePose({ hips: [-90, 0, 0], root: [0, 0.13, 0], air: true, arms: [[0.3, -1, 0.05], [0.1, -1, 0.25]], legs: [[0.1, -1, 0.02], [0.08, -1, -0.02], 30] });
  const float = makePose({ root: [0, 1, 0], air: true, spine: [8, 0, 0], head: [-8, 0, 0], arms: [[0.35, -0.85, 0.3], [0.1, -0.5, 0.85]], legL: [[0.14, -0.8, 0.55], [0.06, -1, -0.3], 35], legR: [[0.14, -0.9, 0.35], [0.06, -1, -0.4], 35] });
  const glide = makePose({ hips: [62, 0, 0], root: [0, 1.25, 0], air: true, spine: [-18, 0, 0], head: [-45, 0, 0], armL: [[0.3, -0.9, 0.1], [0.2, -0.9, 0.4]], armR: [[0.3, 0.5, 0.8], [0.1, 0.8, 0.6]], legL: [[0.1, -1, 0.1], [0.05, -1, -0.25], 45], legR: [[0.1, -1, -0.05], [0.05, -1, -0.4], 45] });
  const curl = makePose({ hips: [10, 0, 0], root: [0, 1.2, 0], air: true, spine: [45, 0, 0], head: [30, 0, 0], arms: [[0.3, -0.5, 0.8], [-0.7, 0.3, 0.6]], legs: [[0.15, 0.35, 0.95], [0.05, -1, -0.25], 40] });
  const adrift = makePose({ hips: [-35, 0, 12], root: [0, 1.3, 0], air: true, spine: [-12, 0, 6], head: [-30, 15, 10], armL: [[0.8, 0.1, 0.5], [0.5, 0.6, 0.6]], armR: [[0.7, -0.4, 0.5], [0.4, 0.2, 0.9]], legL: [[0.2, -0.9, 0.4], [0.1, -1, -0.2], 45], legR: [[0.25, -1, 0.1], [0.1, -1, -0.3], 45] });
  const seize = makePose({ hips: [-84, 0, 0], root: [0, 0.16, 0], air: true, spine: [-10, 0, 0], head: [-25, 0, 0], arms: [[0.8, -0.5, 0.2], [0.2, 0.3, 0.9]], legL: [[0.15, -1, 0.2], [0.1, -1, -0.1], 40], legR: [[0.2, -0.9, 0.4], [0.1, -1, -0.2], 40] });
  const pull = makePose({ spine: [10, -15, 0], head: [5, 15, 0], armR: [[0.15, -0.3, 0.95], [-0.05, 0.1, 1]], armL: [[0.3, -0.9, 0.2], [0.1, -0.6, 0.8]], fist: 0.9 });
  const brace = makePose({ spine: [8, 0, 0], head: [10, 0, 0], arms: [[0.35, -0.5, 0.8], [-0.5, 0.8, 0.3]], fist: 0.8 });
  const gawk = makePose({ spine: [-10, 0, 0], head: [-45, 0, 0], arms: [[0.25, -0.95, 0.1], [0.15, -0.8, 0.6]] });
  const point = makePose({ spine: [-10, 0, 0], head: [-45, 0, 0], armR: [[0.3, 0.75, 0.6], [0.2, 0.85, 0.5]], armL: [[0.25, -0.95, 0.1], [0.1, -0.8, 0.6]] });
  POSES = { lie, float, glide, curl, adrift, seize, pull, brace, gawk, point };
  return lib;
}
export const clipLength = n => lib?.clips[n]?.dur ?? 1;

const bodies = new Map(); let weave = null;
// Bodies replaced by an overhaul module load through it; the first cast remains the fallback.
export function loadBody(name) {
  const R = reg.bodies[name];
  if (R && hub.on(R.owner || 'cast') && hub.level >= (R.minLevel ?? 1)) {
    const k = 'new:' + name + hub.level;
    if (!bodies.has(k)) bodies.set(k, Promise.all([R.load(name, { hub }), loadClips(), hub.services.act?.load?.(name)]).then(([def]) => ({ ...def, name, via: R })).catch(e => { console.error('[body ' + name + ']', e?.stack || e); hub.errors = (hub.errors || 0) + 1; bodies.delete(k); return legacyBody(name); }));
    return bodies.get(k);
  }
  return legacyBody(name);
}
export function makeFigure(def, o = {}) {
  if (!def.via) return new Figure(def, o);
  const f = def.via.create(def, o);
  if (f instanceof Body) {
    if (o.scale && o.scale !== 1) { f.root.scale.setScalar(o.scale); f.height *= o.scale; f.eyeH *= o.scale; }
    f.def = def; f.scale = o.scale || 1;
    const A = hub.services.act;
    if (!(A?.attach && hub.on('act') && A.attach(f, o) !== false)) drive(f);
  }
  return f;
}
// Moves a canonical body with the first animator's poses.
export function drive(f) {
  const d = Object.create(Figure.prototype), J = new Float32Array(3); J[1] = f.hipHeight;
  Object.assign(d, { def: { J, expr: false }, o: f.o, u: { uFx: { value: new THREE.Vector4() } }, hip: f.hipHeight, scale: f.scale || 1, t: f.o.seed ?? Math.random() * 10, sp: 0, move: 0, talkW: 0, lookA: 0, lookP: 0,
    state: '', stateT: 0, fade: 1, fadeT: 0.3, init: false, oneShot: null, cur: new Pose(), from: new Pose(), tgt: new Pose(), bones: [{ position: new THREE.Vector3() }] });
  d.phase = d.t % 1; d.def.rig = 'human';
  const map = TRACKS.map(n => BONE[LEGACY[n]]); d.map = map.map(i => ({ quaternion: { set: (x, y, z, w) => f.pose.q.set([x, y, z, w], i * 4) } }));
  f.onAct = c => d.act(c);
  f.on('anim', (dt, b, s) => {
    d.init = b.init; d.u.uFx.value.y = b.fx.meat; d.update(dt, s);
    const p = d.bones[0].position, k = b.hipHeight; b.pose.hips[0] = p.x / k - b.joints[0] / k; b.pose.hips[1] = p.y / k - 1; b.pose.hips[2] = p.z / k;
    const F = b.face, m = s.talk ? (s.mouth ?? 0.4) : 0; F.jawOpen = damp(F.jawOpen || 0, m * 0.5, 25, dt);
    F.mouthSmileL = F.mouthSmileR = s.face === 'smile' ? 0.6 : 0; F.browInnerUp = s.face === 'worry' ? 0.7 : 0; F.browDownL = F.browDownR = s.face === 'frown' ? 0.7 : 0;
    for (const [S, g] of [['L', 1], ['R', -1]]) for (const n of ['idx', 'idx2', 'fing', 'fing2', 'ring', 'ring2', 'pinky', 'pinky2']) b.pose.q.set(qaxis(0, 0, 1, -0.45 * g, Q), BONE[n + S] * 4);
  });
  return d;
}
export const clipLib = () => lib;
export function legacyBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      const [pk, map] = await Promise.all([pack(`cast/${name}.bin`), tex(`cast/${name}.webp`, { repeat: false, flip: false }), loadClips(), settings.detail && !weave ? tex('tex/knit_n.webp', { srgb: false }).then(t => { weave = t; }) : null]);
      const v = pk.v, n = v.kind.length, g = new THREE.BufferGeometry();
      const col = new Float32Array(n * 4), rm = new Float32Array(n * 4), thin = thinness(v);
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) col[i * 4 + c] = lin[v.col[i * 4 + c]];
        col[i * 4 + 3] = v.col[i * 4 + 3] / 255;
        const k = v.kind[i] & 31; rm[i * 4] = SURF[k][0]; rm[i * 4 + 1] = SURF[k][1]; rm[i * 4 + 2] = v.kind[i]; rm[i * 4 + 3] = thin[i];
      }
      g.setAttribute('position', new THREE.BufferAttribute(v.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(v.nrm, 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(v.uv, 2, true));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      g.setAttribute('rm', new THREE.BufferAttribute(rm, 4));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(v.si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(v.sw, 4, true));
      const solid = [], cut = [];
      for (let i = 0; i < v.tri.length; i += 3) { const k = v.kind[v.tri[i]]; (k === 2 || k === 9 ? cut : solid).push(v.tri[i], v.tri[i + 1], v.tri[i + 2]); }
      g.setIndex(solid.concat(cut)); g.addGroup(0, solid.length, 0); if (cut.length) g.addGroup(solid.length, cut.length, 1);
      const expr = pk.expr.length > 0;
      if (expr) {
        g.morphAttributes.position = EXPR.map(e => { const d = new Float32Array(n * 3), s = v['e.' + e]; if (s) v.emask.forEach((m, i) => d.set(s.subarray(i * 3, i * 3 + 3), m * 3)); return new THREE.BufferAttribute(d, 3); });
        g.morphTargetsRelative = true;
      }
      const bi = Object.fromEntries(pk.bones.map((b, i) => [b, i]));
      const rig = bi.upperChest !== undefined ? 'human' : bi.core !== undefined ? 'scrambler' : 'grunt';
      return { name, g, map, J: v.joints, bones: pk.bones, par: pk.parents, bi, rig, expr, cut: cut.length > 0, height: pk.height, eye: pk.eye, marks: pk.marks };
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name);
}

function skin(def, u, cut) {
  const mat = new THREE.MeshStandardMaterial({ map: def.map, vertexColors: true, roughness: 1, metalness: 1 });
  if (cut) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; }
  const lit = settings.lit;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uNoise: { value: noiseTexture() }, uSunV: U.uSunV, uBounce: U.uBounce, uBounce2: U.uBounce2, uGroundC: U.uGroundC, uRimC: U.uRimC });
    if (weave) sh.uniforms.tWeave = { value: weave };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rm; varying vec4 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform sampler2D uNoise;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = vColor.a; vColor.a = 1.;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vRest = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${weave ? 'uniform sampler2D tWeave;' : ''}
      ${lit ? BOUNCE_PARS + 'uniform vec3 uSunV;' : ''}
      varying vec4 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uAura; uniform sampler2D uNoise;
      bool K(float k){ return abs(mod(vRM.z, 32.)-k)<.5; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float nz = texture2D(uNoise, vRest.xy*1.3+vRest.z*.7).r;
        if (uFx2.y > 0. && nz < uFx2.y*1.1-.05) discard; // dissolving
        vec2 wv = vec2(0.);
        if (vRM.z > 31.) { // plain cloth: folds and a fine weave
          vec3 an = abs(vRN); vec2 q = an.x > an.z ? vRest.zy : vRest.xy;
          float fold = texture2D(uNoise, vec2(q.x*2.2, q.y*.35)).r*.6 + texture2D(uNoise, vec2(q.x*5.+q.y*1.5, q.y*1.2)).g*.4;
          diffuseColor.rgb *= .72 + .56*fold; wv = vec2(fold-.5, 0.)*.5;
          ${weave ? `vec2 wq = q*(K(6.) ? 7. : 11.); float near = 1.-smoothstep(.02, .08, length(fwidth(wq)));
          vec2 w2 = (texture2D(tWeave, wq).xy*2.-1.)*near*(K(6.) ? 1.6 : .8); wv += w2; diffuseColor.rgb *= 1.+w2.x*.5;` : ''}
        }
        if (K(15.)) diffuseColor.rgb *= .7+.6*texture2D(uNoise, vRest.xy*3.+vRest.z*2.).g; // mottled chitin
        if (!K(0.) && !K(3.)) diffuseColor.rgb *= uTint;
        if (uFx.y > 0.) { // seen as nothing but meat
          float fib = texture2D(uNoise, vec2(vRest.x*14.+vRest.z*9., vRest.y*2.)).g, vein = 1.-smoothstep(0., .03, abs(texture2D(uNoise, vRest.xy*2.5+vRest.z).r-.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.25,.03,.03), vec3(.55,.14,.12), fib)*(1.-vein*.6), uFx.y);
        }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vRM.x;
        ${lit ? `if (K(0.)) { // pores and the uneven sheen of skin
          vec2 pq = (vRest.xy + vRest.z*.7)*38.; float near = 1.-smoothstep(.01, .05, length(fwidth(pq)));
          vec2 pore = texture2D(uNoise, pq).gb-.5; wv += pore*near*.22;
          roughnessFactor += (texture2D(uNoise, vRest.xy*6.+vRest.z*3.).r-.5)*.18;
        } else if (K(4.) || K(7.) || K(8.) || K(16.)) roughnessFactor += (nz-.5)*.16;
        else if (K(15.)) { vec2 cq = vRest.xy*9.+vRest.z*4.; vec2 ch = texture2D(uNoise, cq).gb-.5; wv += ch*.5; roughnessFactor += ch.x*.4; }` : ''}
        roughnessFactor = mix(roughnessFactor, .3, uFx.y);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(wv, 0.));')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .4);
        ${lit ? `if (K(0.)) { // light that wandered under the skin warms the shade in its creases
          reflectedLight.indirectDiffuse *= mix(vec3(1.25, .95, .9), vec3(1.), vAO);
          reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.10,.035,.02)*reflectedLight.indirectDiffuse;
        }
        if (K(1.) || K(6.)) { float fr = pow(1.-saturate(dot(normal, geometryViewDir)), 3.); reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse+reflectedLight.directDiffuse*.4)*fr*.8; }`
        : `if (K(0.)) reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.10,.035,.02)*(reflectedLight.directDiffuse+.2);`}`)
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * vAO;
        ${lit ? `{ // a rim from behind and above, leaning toward the key light
          vec3 rn = nonPerturbedNormal; float edge = pow(1.-saturate(dot(rn, geometryViewDir)), 3.5);
          vec3 back = normalize(vec3(uSunV.x*.8 + (uSunV.x < 0. ? -.3 : .3), .55, -.75));
          float lean = .25 + 1.1*saturate(dot(rn, back)*.8+.35);
          outgoingLight += uRim * edge * lean * (.55+.45*vAO) * mix(vec3(1.), diffuseColor.rgb*2.5+.2, .35) * (K(2.) ? 1.2 : 1.); }`
        : `outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y) * 1.;`}
        if (K(5.)) outgoingLight = diffuseColor.rgb * (2.5 + 2.*uFx2.z);
        if (K(10.)) outgoingLight += vec3(.5,.6,.8)*(.1+.4*pow(1.-nv,2.));
        if (K(15.)) outgoingLight += (.5+.5*cos(6.283*(nv*1.3+nz+vec3(0.,.33,.67))))*pow(1.-nv,2.5)*.12*vAO; // the oily sheen of chitin
        if (uFx.y > 0.) outgoingLight += vec3(.5,.06,.05)*uFx.y*(.15+.8*pow(1.-nv,2.));
        outgoingLight += uAura * uFx.z * (.25 + 2.*pow(1.-nv, 2.)) * (.7+.6*nz);
        if (uFx.x > 0.) { // a projection: scan lines and a bright edge
          float sh = .82+.18*sin(vRest.y*420.-uFx.w*6.);
          float band = smoothstep(.92, 1., fract(vRest.y*.7-uFx.w*.4));
          outgoingLight = mix(outgoingLight, uAura*(.06+1.5*pow(1.-nv,2.)+dot(diffuseColor.rgb,vec3(.33))*1.3+band*.3)*sh, uFx.x);
        }
        if (uFx2.y > 0.) outgoingLight += uAura*4.*(1.-smoothstep(0.,.12,nz-(uFx2.y*1.1-.05)));
        outgoingLight += vec3(1.,.9,.8)*uFx2.x;
        if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
      }
      #include <opaque_fragment>`);
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT_PARS)
      .replace('#include <lights_fragment_begin>', `gScatterN = normal;
        if (K(0.)) { gScatter = vec3(1., .42, .28); gWrap = .45 + vRM.w*.3; gThrough = .1 + vRM.w*1.1; }
        else if (K(15.)) { gScatter = vec3(1., .6, .5); gWrap = .35; gThrough = .2 + vRM.w*.9; }
        else if (K(9.)) { gScatter = vec3(1.); gWrap = .5; gThrough = 1.2; }
        else if (K(2.)) { gScatter = vec3(1., .8, .65); gWrap = .5; gThrough = .5; }
        else if (K(1.) || K(6.)) { gScatter = vec3(1.); gWrap = .25; }
        #include <lights_fragment_begin>`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + BOUNCE);
  };
  mat.customProgramCacheKey = () => 'cast' + (lit ? '+' : '') + (weave ? 'w' : '') + (cut ? 'c' : '');
  return mat;
}

const TMP = new Pose(), TMP2 = new Pose(), Q = [0, 0, 0, 1];
const rot = (P, b, x, y, z, a) => { if (a) P.post(b, qaxis(x, y, z, a, Q)); };
const GAIT = { walk: 1.45, march: 1.4, jog: 3.6, run: 6.2 }; // hip heights per second
const FACE = { smile: 2, worry: 3, frown: 4 };

export class Figure {
  // o: { scale, width, tint, ghost, aura, idle, walk, still, twitch }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uFx: { value: new THREE.Vector4(o.ghost || 0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uAura: { value: new THREE.Color(o.aura ?? 0x9ab8ff) } };
    const J = def.J;
    this.bones = def.bones.map((n, i) => {
      const b = new THREE.Bone(), p = def.par[i]; b.name = n;
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (def.par[i] >= 0) this.bones[def.par[i]].add(b); });
    this.mats = [skin(def, this.u, false)]; if (def.cut) this.mats.push(skin(def, this.u, true));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.cut ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = !o.ghost && o.shadow !== false; mesh.receiveShadow = false;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = o.scale || 1; const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.height = def.height * this.scale; this.eyeH = def.eye[1] * this.scale; this.hip = J[1];
    this.t = o.seed ?? Math.random() * 10; this.phase = this.t % 1; this.sp = 0; this.move = 0; this.talkW = 0; this.lookA = 0; this.lookP = 0;
    this.state = ''; this.stateT = 0; this.fade = 1; this.fadeT = 0.3; this.init = false; this.blink = 2; this.face = [0, 0, 0, 0, 0]; this.mouth = 0; this.oneShot = null;
    if (def.rig === 'human') {
      this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose();
      this.map = TRACKS.map(n => this.bones[def.bi[n]]);
      for (const [S, sg] of [['L', 1], ['R', -1]]) {
        const z = (n, a) => this.bone(n + S).quaternion.setFromAxisAngle(Z, -a * sg);
        z('fingers', 0.45); z('fingers2', 0.55); z('index', 0.35); z('index2', 0.45);
        this.bone('thumb' + S).quaternion.setFromEuler(new THREE.Euler(0.15, 0.25 * sg, 0));
      }
    } else if (def.rig === 'scrambler') {
      // each arm bends about the axis square to it in the plane of the body
      this.arms = [];
      for (let i = 0; i < 9; i++) {
        const j = def.bi[`s${i}_0`], d = new THREE.Vector3(J[j * 3], J[j * 3 + 1], 0).normalize();
        this.arms.push({ ax: new THREE.Vector3().crossVectors(d, Z), ph: i * 2.4 + this.t, bones: [0, 1, 2, 3, 4, 5].map(k => this.bone(`s${i}_${k}`)) });
      }
      this.curlW = 0; this.deadW = 0; this.spin = this.t;
    }
  }
  bone(n) { return this.bones[this.def.bi[n]]; }
  set ghost(v) { this.u.uFx.value.x = v; }
  set meat(v) { this.u.uFx.value.y = v; }
  set hit(v) { this.u.uFx2.value.x = v; }
  set aura(v) { this.u.uFx.value.z = v; }
  set dissolve(v) { this.u.uFx2.value.y = v; }
  set pulse(v) { this.u.uFx2.value.z = v; }
  setAura(c) { this.u.uAura.value.set(c); }
  act(clip) { if (lib.clips[clip]) this.oneShot = { clip, t: 0 }; }
  headPos(out) { const b = this.bone('head') || this.bones[0]; return b.getWorldPosition(out); }

  // s: { speed, pose, talk, mouth, face, look, lookUp, air, rage }
  update(dt, s) {
    this.t += dt; this.u.uFx.value.w = this.t;
    const sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const mv = clamp((sp - 0.1) / 0.5, 0, 1);
    this.move = this.init ? damp(this.move, mv, 12, dt) : mv;
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    this.lookP = damp(this.lookP, clamp(s.lookUp || 0, -0.6, 0.6), 5, dt);
    this[this.def.rig](dt, s);
    this.init = true;
  }

  human(dt, s) {
    const P = this.tgt, L = this.hip, still = !!this.o.still, meat = this.u.uFx.value.y > 0.5;
    let pose = s.pose || 'idle';
    const air = s.air || pose === 'float';
    if (air) pose = pose === 'dead' ? 'adrift' : pose === 'curl' ? 'curl' : 'float';
    else if (pose === 'curl') pose = 'crouch';
    else if (this.move > 0.5) pose = 'idle';
    let key = pose, lift = 0;
    const limp = pose === 'dead' || pose === 'lie' || pose === 'adrift' || pose === 'seize';
    if (this.oneShot) { this.oneShot.t += dt; if (this.oneShot.t > clipLength(this.oneShot.clip)) this.oneShot = null; else key = '!' + this.oneShot.clip; }
    if (key !== this.state) { if (this.init) { this.from.copy(this.cur); this.fade = 0; this.fadeT = this.oneShot ? 0.1 : pose === 'dead' ? 0.2 : 0.4; } else this.fade = 1; this.state = key; this.stateT = this.init ? 0 : 9; }
    this.stateT += dt;
    const clock = still ? this.t * 0.25 : this.t;
    if (this.oneShot) lib.sample(this.oneShot.clip, this.oneShot.t, P);
    else if (pose === 'idle') {
      lib.sample(this.o.idle || 'idle', clock, P);
      if (this.talkW > 0.01 && !still) P.blend(lib.sample('talk', this.t, TMP), this.talkW * 0.8);
      if (this.move > 0.01) {
        const v = this.sp / (L * this.scale), walk = meat ? 'shamble' : this.o.walk || 'walk';
        const k = clamp((v - 2.0) / 1.4, 0, 1), k2 = clamp((v - 4.2) / 1.8, 0, 1);
        const a = lib.clips[walk], b = lib.clips[k2 > 0 ? 'run' : 'jog'];
        const stride = lerp(GAIT.walk * a.dur, lerp(GAIT.jog * lib.clips.jog.dur, GAIT.run * lib.clips.run.dur, k2), k);
        this.phase += dt * clamp(v, 0.8, 8) / stride;
        lib.sample(walk, this.phase * a.dur, TMP);
        if (k > 0.01) { lib.sample('jog', this.phase * lib.clips.jog.dur, TMP2); if (k2 > 0.01) TMP2.blend(lib.sample('run', this.phase * b.dur, TMP3), k2); TMP.blend(TMP2, k); }
        P.blend(TMP, this.move);
        rot(P, 'spine', 1, 0, 0, clamp((s.speed - this.sp) * 0.05, -0.08, 0.12));
      }
    } else if (pose === 'sit') {
      lib.sample('sit', clock, P); if (this.talkW > 0.01 && !still) P.blend(lib.sample('sittalk', this.t, TMP), this.talkW * 0.8);
      P.root[2] += 0.3; lift = (s.seat ?? 0.46) / this.scale - 0.59 * L + 0.1 * L;
    } else if (pose === 'dead') lib.sample('fall', this.stateT * 1.3, P);
    else if (POSES[pose]) {
      P.copy(POSES[pose]);
      const br = still ? 0 : Math.sin(this.t * 1.6), t = this.t;
      if (!limp) rot(P, 'chest', 1, 0, 0, br * 0.02);
      if (pose === 'lie') lift = (s.seat || 0) / this.scale;
      if (pose === 'float') {
        P.root[1] += Math.sin(t * 0.9) * 0.06;
        rot(P, 'upperArmL', 0, 0, 1, br * 0.08); rot(P, 'upperArmR', 0, 0, 1, -br * 0.08 - this.talkW * 0.3); rot(P, 'foreArmR', 0, 1, 0, this.talkW * Math.sin(t * 3) * 0.25);
        rot(P, 'thighL', 1, 0, 0, Math.sin(t * 0.7) * 0.08); rot(P, 'thighR', 1, 0, 0, Math.sin(t * 0.7 + 2) * 0.08);
        if (this.move > 0.01) P.blend(POSES.glide, smooth(clamp(this.sp / 3, 0, 1)) * 0.9);
      }
      if (pose === 'curl') { P.root[1] += Math.sin(t * 0.8) * 0.05; rot(P, 'chest', 1, 0, 0, Math.sin(t * 2.2) * 0.08); rot(P, 'head', 0, 1, 0, Math.sin(t * 5) * 0.08); }
      if (pose === 'adrift') { rot(P, 'hips', 0, 0, 1, Math.sin(t * 0.3) * 0.3); rot(P, 'upperArmL', 0, 0, 1, Math.sin(t * 0.5) * 0.1); }
      if (pose === 'seize') {
        const j = (f, o) => Math.sin(t * f + o) * Math.sin(t * f * 0.37 + o * 2);
        rot(P, 'spine', 1, 0, 0, j(23, 0) * 0.12); rot(P, 'chest', 0, 1, 0, j(19, 1) * 0.15); rot(P, 'head', 0, 1, 0, j(27, 2) * 0.3); rot(P, 'head', 1, 0, 0, j(17, 3) * 0.2);
        rot(P, 'upperArmL', 0, 1, 0, j(21, 4) * 0.4); rot(P, 'upperArmR', 0, 1, 0, j(25, 5) * 0.4); rot(P, 'foreArmL', 0, 1, 0, j(29, 6) * 0.4); rot(P, 'foreArmR', 0, 1, 0, j(22, 7) * 0.4);
        rot(P, 'thighL', 1, 0, 0, j(18, 8) * 0.25); rot(P, 'thighR', 1, 0, 0, j(20, 9) * 0.25);
      }
      if (pose === 'pull') { const k = Math.sin(t * 5) * 0.05; rot(P, 'upperArmR', 1, 0, 0, k); rot(P, 'spine', 1, 0, 0, k * 0.4); }
      if (pose === 'brace') rot(P, 'chest', 0, 1, 0, Math.sin(t * 9) * 0.03);
      if (UPPER_ONLY.has(pose)) { lib.sample('idle', this.t, TMP); TMP.blend(P, 1, UPPER); P.copy(TMP); }
    } else lib.sample(pose, this.t, P);
    if (!limp && pose !== 'gawk' && pose !== 'point') {
      const tw = this.o.twitch ? (Math.sin(this.t * 31) * 0.5 + Math.sin(this.t * 47 + 1) * 0.5) * 0.012 : 0;
      rot(P, 'neck', 0, 1, 0, this.lookA * 0.4); rot(P, 'head', 0, 1, 0, this.lookA * 0.6 + tw);
      rot(P, 'head', 1, 0, 0, -this.lookP + (s.talk ? Math.sin(this.t * 5) * (still ? 0.01 : 0.03) * (s.mouth || 0.3) : 0));
      if (tw) { rot(P, 'handR', 0, 0, 1, tw * 6); rot(P, 'handL', 0, 0, 1, -tw * 5); }
    }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1;
    this.cur.copy(P); if (this.fade < 1) this.cur.blend(this.from, 1 - smooth(this.fade));
    this.lift = this.init ? damp(this.lift, lift, 10, dt) : lift;
    const q = this.cur.q, r = this.cur.root;
    for (let i = 0; i < this.map.length; i++) this.map[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    this.bones[0].position.set(r[0] * L, r[1] * L + this.lift, r[2] * L + this.def.J[2]);
    if (this.def.expr) {
      this.blink -= dt * (still ? 0.3 : 1); if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
      const want = FACE[s.face], inf = this.mesh.morphTargetInfluences;
      this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
      inf[0] = pose === 'dead' || pose === 'adrift' ? 0.6 : this.blink < 0 ? 1 : pose === 'lie' && s.asleep ? 1 : 0;
      inf[1] = clamp(this.mouth, 0, 1) * 0.8;
      for (let i = 2; i < 5; i++) inf[i] = this.face[i] = damp(this.face[i], i === want ? 0.8 : 0, 6, dt);
    }
  }

  R(n, x = 0, y = 0, z = 0) { const b = this.bone(n); if (b) b.rotation.set(x, y, z); }
  // Nine jointed arms that never quite agree.
  scrambler(dt, s) {
    const t = this.t, go = (v, w, k) => (this.init ? damp(v, w, k, dt) : w);
    const curl = this.curlW = go(this.curlW, s.pose === 'curl' ? 1 : 0, 5), dead = this.deadW = go(this.deadW, s.pose === 'dead' ? 1 : 0, 4);
    const rage = this.rageW = go(this.rageW || 0, Math.max(s.rage || 0, this.move), 6);
    this.phase += dt * (1.6 + rage * 6) * (1 - dead);
    this.spin += dt * (0.15 + rage * 1.2) * (1 - dead * 0.8);
    const c = this.bones[0];
    // travelling, it turns its face up and trails its arms
    c.rotation.set(-1.2 * this.move * (1 - dead) + Math.sin(t * 0.7) * 0.15, Math.sin(t * 0.5) * 0.2, this.spin, 'YXZ');
    c.position.y = Math.sin(t * 1.1) * 0.05;
    for (const a of this.arms) {
      const jerk = Math.sin(Math.floor(t * 3 + a.ph) * 12.9898 + a.ph) * 0.5; // sudden, unrelated twitches
      for (let k = 0; k < 6; k++) {
        const w = Math.sin(this.phase - k * 0.8 + a.ph), w2 = Math.sin(this.phase * 0.7 - k * 0.6 + a.ph * 1.7);
        let bend = (k ? 0.12 : 0.25) + w * (0.16 + rage * 0.2) + (k === 1 ? jerk * 0.5 : 0);
        bend = lerp(bend, k ? -0.25 + w * 0.25 : -0.9, this.move);
        bend = lerp(bend, k ? 0.55 : 0.9, curl);
        bend = lerp(bend, k ? 0.4 : 0.5, dead);
        a.bones[k].quaternion.setFromAxisAngle(a.ax, bend);
        QQ.setFromAxisAngle(Z, w2 * (0.12 + rage * 0.15) * (1 - dead)); a.bones[k].quaternion.premultiply(QQ);
      }
    }
  }
  grunt(dt, s) {
    const t = this.t, h = this.bones[0];
    h.position.y = Math.sin(t * 1.7) * 0.04; h.rotation.set(this.move * 0.2 + Math.sin(t * 1.1) * 0.03, this.lookA * 0.5, Math.sin(t * 0.9) * 0.04);
    for (let i = 0; i < 2; i++) for (const [S, g] of [['L', 1], ['R', -1]]) {
      const w = t * 1.5 + i * 2 + g;
      this.R(`m${i}${S}0`, Math.sin(w) * 0.15 + this.move * 0.5, 0, g * Math.sin(w * 0.7) * 0.1);
      this.R(`m${i}${S}1`, Math.sin(w * 1.3) * 0.25 - 0.2);
    }
    this.pulse = 0.3 + 0.3 * Math.sin(t * 3);
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
const TMP3 = new Pose(), Z = new THREE.Vector3(0, 0, 1), QQ = new THREE.Quaternion();
