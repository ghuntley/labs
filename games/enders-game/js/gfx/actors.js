// Skinned cast, driven by motion capture and authored poses.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { lin } from './kit.js';
import { noiseTexture, settings, U, SCATTER_GLSL, BOUNCE_GLSL, loadShared } from './materials.js';
import { Pose, AnimLib, TRACKS, UPPER, makePose } from '../anim.js';
import { qaxis } from '../math.js';
import { clamp, lerp, damp, smooth } from '../util.js';

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) }, sun: { value: new THREE.Color(1, 1, 1) } };
// roughness, metalness per surface kind
const SURF = [[0.5, 0], [0.85, 0], [0.48, 0], [0.08, 0], [0.32, 0], [0.4, 0], [0.95, 0], [0.3, 1], [0.38, 0.1], [0.6, 0], [0.1, 0.6], [0.95, 0], [0.35, 0], [0.4, 0.2], [0.32, 0],
  [0.82, 0], [0.6, 0], [0.7, 0], [0.36, 0.15], [0.4, 0]];
const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown'];

let lib = null, POSES = null;
const UPPER_ONLY = new Set(['open', 'cheer', 'pull', 'brace', 'tend', 'guard']);
const AIR = new Set(['float', 'aim', 'dive', 'shield', 'stiff']);
export async function loadClips() {
  if (lib) return lib;
  const pk = await pack('anims.bin');
  if (lib) return lib;
  lib = new AnimLib(pk);
  const lie = makePose({ hips: [-90, 0, 0], root: [0, 0.13, 0], air: true, arms: [[0.3, -1, 0.05], [0.1, -1, 0.25]], legs: [[0.1, -1, 0.02], [0.08, -1, -0.02], 30] });
  const open = makePose({ spine: [-4, 0, 0], head: [-8, 0, 0], arms: [[0.8, -0.3, 0.5], [0.6, 0.1, 0.8], [0, 0.3, 1]], fist: 0.05 });
  const cheer = makePose({ spine: [-6, 0, 0], head: [-12, 0, 0], arms: [[0.6, 0.8, 0.1], [0.3, 1, 0.15]], fist: 0.5 });
  const float = makePose({ root: [0, 1, 0], air: true, spine: [-5, 0, 0], arms: [[0.7, -0.6, 0.1], [0.6, -0.5, 0.4]], legL: [[0.1, -1, 0.15], [0.05, -1, -0.2], 40], legR: [[0.12, -1, -0.05], [0.05, -1, -0.35], 40] });
  const pull = makePose({ spine: [-8, 0, 0], head: [8, 0, 0], arms: [[0.15, -0.6, 0.8], [-0.1, 0.15, 1]], fist: 0.9 });
  const brace = makePose({ spine: [8, 0, 0], head: [10, 0, 0], arms: [[0.35, -0.5, 0.8], [-0.5, 0.8, 0.3]], fist: 0.8 });
  const tend = makePose({ spine: [4, 0, 0], head: [6, 0, 0], armR: [[0.2, -0.5, 0.85], [-0.1, 0.4, 0.9]], fist: 0.3 });
  const guard = makePose({ spine: [10, 15, 0], head: [8, -15, 0], armL: [[0.3, -0.6, 0.7], [-0.3, 0.8, 0.5]], armR: [[0.3, -0.7, 0.5], [-0.4, 0.8, 0.4]], fist: 1 });
  const lotus = makePose({ root: [0, 0.2, 0], air: true, spine: [4, 0, 0], head: [6, 0, 0], arms: [[0.3, -0.9, 0.3], [0.35, -0.35, 0.9], [0, 1, 0]],
    legL: [[0.75, -0.12, 0.65], [-0.95, -0.05, 0.3], 20, [0.8, 0.2, 0.5]], legR: [[0.75, -0.18, 0.65], [-0.95, 0.02, 0.15], 20, [0.8, 0.2, 0.5]], fist: 0.2 });
  // weightless: aiming, diving head first, feet first behind frozen legs, and frozen stiff
  const gun = [[0.1, -0.12, 1], [-0.12, 0.02, 1], [-1, 0, 0]];
  const aim = makePose({ root: [0, 0, 0], air: true, spine: [8, -10, 0], head: [-6, 10, 0], armR: gun, armL: [[0.3, -0.4, 0.85], [-0.75, 0.3, 0.6]],
    legL: [[0.12, -0.8, 0.55], [0.05, -0.9, -0.45], 40], legR: [[0.12, -1, 0.1], [0.05, -0.85, -0.5], 45], fist: 0.9 });
  const dive = makePose({ root: [0, 0, 0], air: true, hips: [70, 0, 0], armSpace: 'body', head: [-55, 0, 0], armR: gun, armL: [[0.25, -0.3, -0.9], [0.15, -0.3, -0.95]],
    legL: [[0.08, -1, 0.05], [0.05, -1, -0.1], 60], legR: [[0.08, -1, 0.15], [0.05, -0.95, -0.3], 60], fist: 0.8 });
  const shield = makePose({ root: [0, 0, 0], air: true, hips: [-62, 0, 0], spine: [40, 0, 0], armSpace: 'body', head: [10, 0, 0], armR: [[0.35, 0.05, 1], [-0.1, 0.05, 1], [-1, 0, 0]], armL: [[0.3, -0.2, 0.9], [-0.8, 0.2, 0.5]],
    legSpace: 'body', legs: [[0.18, 0.25, 1], [0.02, -0.45, 0.9], 10, [0, 1, 0]], fist: 0.9 });
  const stiff = makePose({ root: [0, 0, 0], air: true, spine: [-8, 0, 0], head: [-10, 0, 0], arms: [[0.55, -0.8, 0.2], [0.5, -0.8, 0.3]], legs: [[0.2, -1, 0.05], [0.2, -1, 0], 40], fist: 0.1 });
  POSES = { lie, open, cheer, float, pull, brace, tend, guard, lotus, aim, dive, shield, stiff };
  return lib;
}
export const clipLength = n => lib?.clips[n]?.dur ?? 1;

const bodies = new Map(); let weave = null;
export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      const [pk, map] = await Promise.all([pack(`cast/${name}.bin`), tex(`cast/${name}.webp`, { repeat: false, flip: false }), loadClips(), loadShared(), settings.detail && !weave ? tex('tex/knit_n.webp', { srgb: false }).then(t => { weave = t; }) : null]);
      const v = pk.v, n = v.kind.length, g = new THREE.BufferGeometry();
      const col = new Float32Array(n * 4), rm = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) col[i * 4 + c] = lin[v.col[i * 4 + c]];
        col[i * 4 + 3] = v.col[i * 4 + 3] / 255;
        const k = v.kind[i] & 31; rm[i * 3] = SURF[k][0]; rm[i * 3 + 1] = SURF[k][1]; rm[i * 3 + 2] = v.kind[i];
      }
      g.setAttribute('position', new THREE.BufferAttribute(v.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(v.nrm, 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(v.uv, 2, true));
      g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      g.setAttribute('rm', new THREE.BufferAttribute(rm, 3));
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
      return { name, g, map, J: v.joints, bones: pk.bones, par: pk.parents, bi, expr, cut: cut.length > 0, height: pk.height, eye: pk.eye, marks: pk.marks };
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name);
}

function skin(def, u, cut) {
  const mat = new THREE.MeshStandardMaterial({ map: def.map, vertexColors: true, roughness: 1, metalness: 1 });
  if (cut) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; }
  const M = def.marks || {};
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uNoise: { value: noiseTexture() }, uGrime: U.uGrime, uBounce: U.uBounce, uSunV: U.uSunV, uSunL: look.sun,
      uBody: { value: new THREE.Vector3(...(M.body || [0.15, 1.1, 0.55])) }, uLegs: { value: new THREE.Vector3(...(M.legs || [0.08, 0.8, 0.4])) }, uH: { value: def.height / 1.7 } });
    if (weave) sh.uniforms.tWeave = { value: weave };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rm; varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = vColor.a; vColor.a = 1.;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vRest = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${weave ? 'uniform sampler2D tWeave;' : ''}
      varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uAura; uniform sampler2D uNoise, uGrime;
      uniform vec3 uDye, uTrim, uLampC, uBody, uLegs, uBounce, uSunV, uSunL; uniform float uH; uniform vec2 uIce;
      vec3 gSSS = vec3(0.);
      bool K(float k){ return abs(mod(vRM.z, 32.)-k)<.5; }
      float band(float x, float c, float w){ float e = fwidth(x)+1e-4; return 1.-smoothstep(w-e, w+e, abs(x-c)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float nz = texture2D(uNoise, vRest.xy*1.3+vRest.z*.7).r;
        if (uFx2.y > 0. && nz < uFx2.y*1.1-.05) discard; // dissolving
        vec3 an = abs(vRN); vec2 q = an.x > an.z ? vRest.zy : vRest.xy;
        float ax = abs(vRest.x), rough = vRM.x, metal = vRM.y, lamp = 0.;
        bool arm = ax > uBody.x && vRest.y > uLegs.y;
        float along = (ax - uBody.x) / max(uBody.z - uBody.x, .01);
        vec3 gr = texture2D(uGrime, q*2.1).rgb;
        // uniforms and flash suits take their army's colours
        if (K(15.)) {
          float tr = arm ? max(band(along, .3, .035), band(along, .93, .03)) : max(band(vRest.y, uBody.y - .02*uH, .022*uH) * step(.0, vRest.y), band(ax, uLegs.x + .075*uH, .012*uH) * step(vRest.y, uLegs.y));
          tr = max(tr, arm ? 0. : band(vRest.y - ax*.5, uBody.y - .16*uH, .012*uH) * step(0., vRN.z));
          diffuseColor.rgb *= mix(uDye, uTrim, tr) * 1.25;
          if (!arm) diffuseColor.rgb *= 1. - .5*band(vRest.x, 0., .004*uH)*step(uLegs.y, vRest.y)*step(0., vRN.z);
        }
        if (K(16.)) diffuseColor.rgb *= uTrim;
        if (K(17.)) {
          diffuseColor.rgb *= mix(uDye*.55, vec3(.08), .35) * 1.6;
          float rib = arm ? ax : vRest.y; float quilt = smoothstep(.0, .25, abs(fract(rib*28./uH)-.5));
          diffuseColor.rgb *= .7 + .3*quilt;
        }
        if (K(18.)) {
          float tr = arm ? band(along, .12, .03) : max(band(vRest.y, uBody.y - .1*uH, .018*uH), band(ax, .0, .015*uH)*step(uLegs.y + .6*uH, vRest.y));
          vec3 pc = mix(mix(uDye, vec3(.75), .18), uTrim, tr);
          float chip = smoothstep(.55, .8, gr.g + (1.-vAO)*.3 + texture2D(uNoise, q*6.).b*.5);
          diffuseColor.rgb *= mix(pc, vec3(.6), chip*.6); rough = mix(rough + (gr.r-.4)*.25, .3, chip); metal = mix(metal, .8, chip*.6);
        }
        if (K(19.)) { diffuseColor.rgb = uLampC; lamp = 1.; }
        if (K(4.)) rough += (gr.r-.4)*.2;
        vec2 wv = vec2(0.);
        if (vRM.z > 31.) { // plain cloth: folds and a fine weave
          float fold = texture2D(uNoise, vec2(q.x*2.2, q.y*.35)).r*.6 + texture2D(uNoise, vec2(q.x*5.+q.y*1.5, q.y*1.2)).g*.4;
          diffuseColor.rgb *= .78 + .44*fold; wv = vec2(fold-.5, 0.)*.4;
          ${weave ? `vec2 wq = q*(K(6.) ? 7. : 11.); float near = 1.-smoothstep(.02, .08, length(fwidth(wq)));
          vec2 w2 = (texture2D(tWeave, wq).xy*2.-1.)*near*(K(6.) ? 1.6 : .8); wv += w2; diffuseColor.rgb *= 1.+w2.x*.5;` : ''}
        }
        if (K(0.)) { float pore = texture2D(uNoise, q*9.).b; rough += (pore-.5)*.2 + (nz-.5)*.1; wv = (vec2(pore, texture2D(uNoise, q*9.+.5).g)-.5)*.12; }
        if (!K(0.) && !K(3.)) diffuseColor.rgb *= uTint;
        // a frozen suit glazes over, legs first
        float ice = uIce.x * (vRest.y < uLegs.y && !arm ? 1. : 0.); ice = max(ice, uIce.y);
        float frostN = texture2D(uNoise, q*5.).g;
        ice = smoothstep(.0, .5, ice*1.5 - frostN*.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.75,1.)*(.6+.6*frostN), ice*.7); rough = mix(rough, .2, ice);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(wv, 0.));')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SCATTER_GLSL)
      .replace('#include <lights_fragment_begin>', `if (K(0.)) gSSS = vec3(.42, .17, .11); else if (K(2.) || K(9.)) gSSS = vec3(.5,.4,.3); else if (K(1.) || K(6.) || K(15.)) gSSS = vec3(.15);
        #include <lights_fragment_begin>
        ${BOUNCE_GLSL}`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .4);
        if (K(0.)) reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.03,.014,.01)*(1.-vAO+.3);`)
      .replace('#include <opaque_fragment>', `{
        vec3 Vd = normalize(vViewPosition);
        float nv = saturate(dot(normal, Vd));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * vAO;
        // rim light from behind and above, stronger on the side of the key light
        float side = .45 + .55*saturate(dot(normal, normalize(vec3(uSunV.x, .6, -.5)))*.5+.5);
        outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y) * side * 1.3;
        if (K(5.)) outgoingLight = diffuseColor.rgb * (2.5 + 2.*uFx2.z);
        if (lamp > 0.) outgoingLight = mix(uLampC, vec3(.6,.85,1.), ice) * (2.2 + 3.*uFx2.z);
        if (K(10.)) outgoingLight += vec3(.5,.6,.8)*(.06+.4*pow(1.-nv,2.));
        outgoingLight += vec3(.3,.6,1.)*ice*(.12 + .9*pow(1.-nv, 2.))*(.6+.8*frostN);
        outgoingLight += uAura * uFx.z * (.25 + 2.*pow(1.-nv, 2.)) * (.7+.6*nz);
        if (uFx.x > 0.) { // half-materialised
          float sh = .6+.4*sin(vRest.y*40.-uFx.w*5.+nz*8.);
          outgoingLight = mix(outgoingLight, uAura*(.15+1.8*pow(1.-nv,2.)+dot(diffuseColor.rgb,vec3(.33))*2.)*sh, uFx.x);
        }
        if (uFx2.y > 0.) outgoingLight += uAura*4.*(1.-smoothstep(0.,.12,nz-(uFx2.y*1.1-.05)));
        outgoingLight += vec3(1.,.9,.8)*uFx2.x;
        if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'cast' + (weave ? 'w' : '') + (cut ? 'c' : '');
  return mat;
}

const TMP = new Pose(), TMP2 = new Pose(), Q = [0, 0, 0, 1];
const rot = (P, b, x, y, z, a) => { if (a) P.post(b, qaxis(x, y, z, a, Q)); };
const GAIT = { walk: 1.45, march: 1.4, jog: 3.6, run: 6.2 }; // hip heights per second
const FACE = { smile: 2, worry: 3, frown: 4 };

export class Figure {
  // o: { scale, width, tint, ghost, aura, idle, walk, colors: [name, suit, trim, light] }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uFx: { value: new THREE.Vector4(o.ghost || 0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4() }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uAura: { value: new THREE.Color(o.aura ?? 0x9ab8ff) },
      uDye: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() }, uLampC: { value: new THREE.Color() }, uIce: { value: new THREE.Vector2() } };
    this.dress(o.colors || ['', 0x8a94a0, 0xd8b040, 0xffd060]);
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
    {
      this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose();
      this.map = TRACKS.map(n => this.bones[def.bi[n]]);
      for (const [S, sg] of [['L', 1], ['R', -1]]) {
        const z = (n, a) => this.bone(n + S).quaternion.setFromAxisAngle(Z, -a * sg);
        z('fingers', 0.45); z('fingers2', 0.55); z('index', 0.35); z('index2', 0.45);
        this.bone('thumb' + S).quaternion.setFromEuler(new THREE.Euler(0.15, 0.25 * sg, 0));
        if (def.marks?.muzzle) { z('fingers', 1.2); z('fingers2', 1.2); z('index', 0.9); z('index2', 0.9); }
      }
      const mz = def.marks?.muzzle;
      if (mz) { const i = def.bi.handR; this.tip = new THREE.Vector3(mz[0] - J[i * 3], mz[1] - J[i * 3 + 1], mz[2] - J[i * 3 + 2]); }
    }
  }
  bone(n) { return this.bones[this.def.bi[n]]; }
  dress(c) { this.u.uDye.value.set(c[1]); this.u.uTrim.value.set(c[2]); this.u.uLampC.value.set(c[3]); }
  ice(legs, all) { this.u.uIce.value.set(legs, all); }
  muzzle(out) { return this.tip ? this.bone('handR').localToWorld(out.copy(this.tip)) : this.bone('handR').getWorldPosition(out); }
  set ghost(v) { this.u.uFx.value.x = v; }
  set flash(v) { this.u.uFx2.value.x = v; }
  set aura(v) { this.u.uFx.value.z = v; }
  set dissolve(v) { this.u.uFx2.value.y = v; }
  set pulse(v) { this.u.uFx2.value.z = v; }
  act(clip) { if (lib.clips[clip]) this.oneShot = { clip, t: 0 }; }
  headPos(out) { const b = this.bone('head') || this.bone('core'); return b.getWorldPosition(out); }

  // s: { speed, pose, talk, mouth, face, look, lookUp, seat, still }
  update(dt, s) {
    this.t += dt; this.u.uFx.value.w = this.t;
    const sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const mv = clamp((sp - 0.1) / 0.5, 0, 1);
    this.move = this.init ? damp(this.move, mv, 12, dt) : mv;
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    this.lookP = damp(this.lookP, clamp(s.lookUp || 0, -0.5, 0.5), 5, dt);
    this.human(dt, s);
    this.init = true;
  }

  human(dt, s) {
    const P = this.tgt, L = this.hip;
    let pose = s.pose || 'idle'; if (this.move > 0.5 && !AIR.has(pose)) pose = 'idle';
    let key = pose, lift = 0;
    if (this.oneShot) { this.oneShot.t += dt; if (this.oneShot.t > clipLength(this.oneShot.clip)) this.oneShot = null; else key = '!' + this.oneShot.clip; }
    if (key !== this.state) { if (this.init) { this.from.copy(this.cur); this.fade = 0; this.fadeT = this.oneShot ? 0.1 : AIR.has(pose) ? 0.25 : 0.35; } else this.fade = 1; this.state = key; this.stateT = 0; }
    this.stateT += dt;
    if (this.oneShot) lib.sample(this.oneShot.clip, this.oneShot.t, P);
    else if (pose === 'idle') {
      lib.sample(this.o.idle || 'idle', this.t, P);
      if (this.talkW > 0.01) P.blend(lib.sample('talk', this.t, TMP), this.talkW * 0.8);
      if (this.move > 0.01) {
        const v = this.sp / (L * this.scale), walk = this.o.walk || 'walk';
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
      lib.sample('sit', this.t, P); if (this.talkW > 0.01) P.blend(lib.sample('sittalk', this.t, TMP), this.talkW * 0.8);
      P.root[2] += 0.3; lift = (s.seat ?? 0.46) / this.scale - 0.59 * L + 0.1 * L;
    } else if (POSES[pose]) {
      P.copy(POSES[pose]);
      const br = Math.sin(this.t * 1.6);
      if (pose !== 'stiff') rot(P, 'chest', 1, 0, 0, br * 0.02);
      if (pose === 'lie') lift = (s.seat || 0) / this.scale;
      if (pose === 'float') { P.root[1] += Math.sin(this.t * 1.2) * 0.06; rot(P, 'upperArmL', 0, 0, 1, br * 0.08); rot(P, 'upperArmR', 0, 0, 1, -br * 0.08); }
      if (pose === 'cheer') { rot(P, 'upperArmL', 0, 0, 1, Math.sin(this.t * 8) * 0.15); rot(P, 'upperArmR', 0, 0, 1, -Math.sin(this.t * 8) * 0.15); }
      if (pose === 'aim') { rot(P, 'thighL', 1, 0, 0, br * 0.08); rot(P, 'thighR', 1, 0, 0, -br * 0.08); rot(P, 'upperArmR', 0, 0, 1, (s.kick || 0) * Math.sin(this.t * 40) * 0.03); }
      if (pose === 'dive') { rot(P, 'thighL', 1, 0, 0, br * 0.06); rot(P, 'thighR', 1, 0, 0, -br * 0.06); }
      if (pose === 'guard') { rot(P, 'chest', 0, 1, 0, Math.sin(this.t * 5) * 0.06); rot(P, 'spine', 1, 0, 0, Math.sin(this.t * 6) * 0.03); }
      if (pose === 'pull') { const k = Math.sin(this.t * 5) * 0.12; rot(P, 'upperArmL', 1, 0, 0, k); rot(P, 'upperArmR', 1, 0, 0, k); rot(P, 'spine', 1, 0, 0, k * 0.4); }
      if (pose === 'brace') rot(P, 'chest', 0, 1, 0, Math.sin(this.t * 9) * 0.03);
      if (pose === 'tend') rot(P, 'foreArmR', 1, 0, 0, Math.sin(this.t * 4) * 0.15);
      if (UPPER_ONLY.has(pose)) { lib.sample('idle', this.t, TMP); TMP.blend(P, 1, UPPER); P.copy(TMP); }
    } else lib.sample(pose, this.t, P);
    if (pose !== 'lie' && pose !== 'stiff' && pose !== 'dive') {
      rot(P, 'neck', 0, 1, 0, this.lookA * 0.4); rot(P, 'head', 0, 1, 0, this.lookA * 0.6);
      rot(P, 'head', 1, 0, 0, -this.lookP + (s.talk ? Math.sin(this.t * 5) * 0.03 * (s.mouth || 0.3) : 0));
    }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1;
    this.cur.copy(P); if (this.fade < 1) this.cur.blend(this.from, 1 - smooth(this.fade));
    this.lift = this.init ? damp(this.lift, lift, 10, dt) : lift;
    const q = this.cur.q, r = this.cur.root;
    for (let i = 0; i < this.map.length; i++) this.map[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    this.bones[0].position.set(r[0] * L, r[1] * L + this.lift, r[2] * L + this.def.J[2]);
    if (this.def.expr) {
      this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
      const want = FACE[s.face], inf = this.mesh.morphTargetInfluences;
      this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
      inf[0] = this.blink < 0 ? 1 : pose === 'lie' && s.asleep ? 1 : 0;
      inf[1] = clamp(this.mouth, 0, 1) * 0.8;
      for (let i = 2; i < 5; i++) inf[i] = this.face[i] = damp(this.face[i], i === want ? 0.8 : 0, 6, dt);
    }
  }

  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
const TMP3 = new Pose(), Z = new THREE.Vector3(0, 0, 1);
