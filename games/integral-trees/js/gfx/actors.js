// Skinned people and creatures, all moved procedurally.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { lin } from './kit.js';
import { noiseTexture, U } from './materials.js';
import { Pose, TRACKS, makePose } from '../anim.js';
import { qaxis, clamp, damp, smooth } from '../../core/math.js';

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) } };
// roughness, metalness per surface kind
const SURF = [[0.52, 0], [0.85, 0], [0.5, 0], [0.08, 0], [0.3, 0], [0.4, 0], [0.95, 0], [0.32, 1], [0.45, 0.05], [0.6, 0], [0.1, 0.6], [0.95, 0], [0.35, 0], [0.4, 0.2], [0.45, 0], [0.55, 0], [0.3, 0.1], [0.5, 0]];
const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown'];
const CUT = new Set([2, 8, 9, 17]);

const bodies = new Map(); let detail = null;
export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      const [pk] = await Promise.all([pack(`cast/${name}.bin`),
        !detail ? Promise.all([tex('tex/hide_n.webp', { srgb: false }), tex('tex/chitin_n.webp', { srgb: false }), tex('tex/knit_n.webp', { srgb: false })]).then(d => { detail = d; }) : null]);
      const map = pk.bones.includes('upperChest') ? await tex(`cast/${name}.webp`, { repeat: false, flip: false }) : null;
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
      for (let i = 0; i < v.tri.length; i += 3) (CUT.has(v.kind[v.tri[i]]) ? cut : solid).push(v.tri[i], v.tri[i + 1], v.tri[i + 2]);
      g.setIndex(solid.concat(cut)); g.addGroup(0, solid.length, 0); if (cut.length) g.addGroup(solid.length, cut.length, 1);
      g.computeBoundingSphere();
      const expr = pk.expr.length > 0;
      if (expr) {
        g.morphAttributes.position = EXPR.map(e => { const d = new Float32Array(n * 3), s = v['e.' + e]; if (s) v.emask.forEach((m, i) => d.set(s.subarray(i * 3, i * 3 + 3), m * 3)); return new THREE.BufferAttribute(d, 3); });
        g.morphTargetsRelative = true;
      }
      const bi = Object.fromEntries(pk.bones.map((b, i) => [b, i]));
      return { name, g, map, J: v.joints, bones: pk.bones, par: pk.parents, bi, human: bi.upperChest !== undefined, expr, cut: cut.length > 0, height: pk.height, eye: pk.eye, marks: pk.marks, radius: g.boundingSphere.radius };
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name);
}

function skin(def, u, cut) {
  const mat = new THREE.MeshStandardMaterial({ map: def.human ? def.map : null, vertexColors: true, roughness: 1, metalness: 1 });
  if (cut) { mat.alphaTest = def.human ? 0.4 : 0; mat.side = THREE.DoubleSide; }
  const beast = !def.human, ds = beast ? (1 / Math.max(0.6, def.radius * 0.25)).toFixed(3) : '9.';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uSunV: U.uSunV, uSunC: U.uSunC, uBounce: U.uBounce, uRim: look.rim, uFill: look.fill, uNoise: { value: noiseTexture() }, tDet: { value: beast ? detail[0] : detail[2] }, tDet2: { value: detail[1] } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rm; varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = vColor.a; vColor.a = 1.;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vRest = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform vec4 uFx; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uAura; uniform sampler2D uNoise, tDet, tDet2; uniform vec3 uSunV, uSunC, uBounce;
      bool K(float k){ return abs(mod(vRM.z, 32.)-k)<.5; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 an = abs(vRN); vec2 q = an.x > an.z && an.x > an.y ? vRest.zy : an.y > an.z ? vRest.xz : vRest.xy;
        float nz = texture2D(uNoise, q*${beast ? ds + '*.3' : '1.3'}).r;
        vec2 wv = vec2(0.); float rr = vRM.x;
        ${beast ? `if (K(15.) || K(16.) || K(14.)) {
          vec3 t = K(16.) ? texture2D(tDet2, q*${ds}).xyz : texture2D(tDet, q*${ds}).xyz;
          wv = (t.xy*2.-1.)*(K(14.) ? .5 : 1.1); rr *= .6+.8*t.z;
          diffuseColor.rgb *= (.75+.5*nz)*(.85+.3*t.z);
        } else if (K(17.) || K(8.)) diffuseColor.rgb *= .8+.4*nz;
        else if (K(11.)) diffuseColor.rgb *= .6+.6*texture2D(uNoise, q*${ds}*3.).g;` : `if (vRM.z > 31.) {
          float fold = texture2D(uNoise, vec2(q.x*2.2, q.y*.35)).r*.6 + texture2D(uNoise, vec2(q.x*5.+q.y*1.5, q.y*1.2)).g*.4;
          diffuseColor.rgb *= .72 + .56*fold; wv = vec2(fold-.5, 0.)*.5;
          vec2 wq = q*9.; float near = 1.-smoothstep(.02, .08, length(fwidth(wq)));
          vec2 w2 = (texture2D(tDet, wq).xy*2.-1.)*near*.8; wv += w2; diffuseColor.rgb *= 1.+w2.x*.5;
        }`}
        if (!K(0.) && !K(3.)) diffuseColor.rgb *= uTint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rr, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(wv, 0.));')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .4);
        { // subsurface scattering through skin, flesh and membrane
          float sss = K(0.) ? 1. : K(14.) ? 1. : K(17.) ? 1.6 : K(15.) ? .6 : K(16.) ? .2 : 0.;
          float nl = dot(normal, uSunV); vec3 Vd = normalize(vViewPosition);
          float wrapS = saturate((nl + .6)/1.6) - saturate(nl);
          float thru = pow(saturate(dot(Vd, -normalize(uSunV + normal*.35))), 4.);
          reflectedLight.directDiffuse += diffuseColor.rgb*uSunC*vec3(1., .42, .28)*(wrapS*.35 + thru*.5)*sss*.35*vAO;
          reflectedLight.indirectDiffuse += diffuseColor.rgb*uBounce*saturate(.5-.5*nl)*vAO;
        }
        if (K(17.)) reflectedLight.directDiffuse += diffuseColor.rgb*.25;`)
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(abs(dot(normal, normalize(vViewPosition))));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * vAO;
        outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y);
        if (K(5.)) outgoingLight = diffuseColor.rgb * 3.;
        if (K(10.)) outgoingLight += vec3(.6,.4,.1)*(.2+.6*pow(1.-nv,2.));
        outgoingLight += uAura * uFx.z * (.15 + 2.*pow(1.-nv, 2.));
        if (uFx.x > 0.) { // projected image
          float sh = .6+.4*sin(vRest.y*160.-uFx.w*5.+nz*8.);
          outgoingLight = mix(outgoingLight, uAura*(.1+1.8*pow(1.-nv,2.)+dot(diffuseColor.rgb,vec3(.33))*2.5)*sh*smoothstep(1.3, 1.55, vRest.y), uFx.x);
        }
        outgoingLight += vec3(1.,.85,.7)*uFx.y;
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'cast' + (beast ? ds : 'h') + (cut ? 'c' : '');
  return mat;
}

// ---------------------------------------------------------------- poses
let P = null;
const A = (d) => makePose({ air: true, root: [0, 0, 0], ...d });
function poses() {
  if (P) return P;
  const legs = { legL: [[0.15, -1, 0.35], [0.05, -1, -0.35], 40], legR: [[0.12, -1, 0.1], [0.05, -1, -0.4], 45] };
  P = {
    float: A({ spine: [6, 0, 0], head: [-4, 0, 0], arms: [[0.55, -0.7, 0.35], [0.3, -0.3, 0.9]], ...legs }),
    float2: A({ spine: [2, 0, 0], head: [0, 0, 0], arms: [[0.65, -0.6, 0.25], [0.4, -0.1, 0.9]], legL: [[0.12, -1, 0.15], [0.05, -1, -0.4], 40], legR: [[0.15, -1, 0.4], [0.05, -1, -0.3], 45] }),
    talk: A({ spine: [0, 8, 0], head: [-5, -5, 0], armR: [[0.4, -0.6, 0.6], [0.1, 0.4, 0.9], [0, 1, 0.2]], armL: [[0.5, -0.75, 0.3], [0.3, -0.4, 0.8]], ...legs, fist: 0.1 }),
    talk2: A({ spine: [4, -8, 0], head: [4, 5, 0], armL: [[0.45, -0.6, 0.6], [0.2, 0.3, 0.9], [0, 1, 0.2]], armR: [[0.4, -0.7, 0.5], [-0.1, 0.1, 1]], ...legs, fist: 0.2 }),
    fly: A({ hips: [70, 0, 0], spine: [-12, 0, 0], head: [-55, 0, 0], armR: [[0.2, 0.9, 0.4], [0, 1, 0.2]], armL: [[0.3, -0.9, 0.1], [0.2, -1, 0.2]], legL: [[0.08, -1, 0], [0.05, -1, -0.1], 60], legR: [[0.1, -1, 0.1], [0.05, -1, -0.25], 60], fist: 0.6 }),
    fly2: A({ hips: [64, 0, 8], spine: [-6, 10, 0], head: [-52, -6, 0], armR: [[0.4, 0.8, 0.45], [0.15, 1, 0.3]], armL: [[0.6, -0.75, 0.3], [0.45, -0.8, 0.5]], legL: [[0.12, -1, 0.35], [0.05, -1, -0.55], 60], legR: [[0.14, -1, -0.15], [0.05, -1, -0.15], 60], fist: 0.5 }),
    thrown: A({ spine: [18, 20, 0], head: [-12, -20, 0], armR: [[0.1, 0.1, 1], [-0.1, -0.1, 1]], armL: [[0.5, -0.7, -0.3], [0.3, -0.8, 0.2]], legL: [[0.15, -1, -0.1], [0.05, -1, -0.4], 40], legR: [[0.14, -1, 0.45], [0.05, -1, -0.3], 45], fist: 0.5 }),
    aim2: A({ hips: [8, 0, 5], spine: [10, -16, -4], head: [-14, 16, 0], armL: [[-0.3, 0.03, 1], [-0.3, 0.08, 1]], armR: [[0.5, -0.1, 0.5], [-0.9, 0.12, 0.5]], legL: [[0.18, -1, 0.05], [0.05, -1, -0.5], 40], legR: [[0.14, -1, 0.5], [0.05, -1, -0.25], 45], fist: 0.9 }),
    ride2: A({ hips: [48, 0, 5], spine: [-12, 5, 0], head: [-36, -8, 0], arms: [[0.3, -0.55, 0.8], [-0.2, -0.15, 1]], legs: [[0.5, -0.65, 0.55], [0.2, -0.8, -0.6], 40], fist: 0.9 }),
    aim: A({ spine: [8, -20, 0], head: [-5, 20, 0], armL: [[-0.3, 0, 1], [-0.3, 0.05, 1]], armR: [[0.5, -0.1, 0.5], [-0.9, 0.1, 0.5]], ...legs, fist: 0.9 }),
    throw: A({ spine: [-8, -25, 0], head: [0, 25, 0], armR: [[0.7, 0.3, -0.4], [0.1, 0.6, 0.8]], armL: [[0.1, 0.1, 1], [0, 0.1, 1]], ...legs, fist: 0.9 }),
    ride: A({ hips: [55, 0, 0], spine: [-15, 0, 0], head: [-40, 0, 0], arms: [[0.3, -0.5, 0.8], [-0.2, -0.1, 1]], legs: [[0.5, -0.6, 0.6], [0.2, -0.8, -0.6], 40], fist: 0.9 }),
    rideAim: A({ hips: [45, 0, 0], spine: [-20, -10, 0], head: [-25, 10, 0], armL: [[-0.2, 0.6, 0.8], [-0.2, 0.65, 0.75]], armR: [[0.5, 0.2, 0.7], [-0.7, 0.6, 0.5]], legs: [[0.5, -0.6, 0.6], [0.2, -0.8, -0.6], 40], fist: 0.9 }),
    flail: A({ spine: [-10, 10, 0], head: [-15, 0, 0], armL: [[0.8, 0.6, 0.2], [0.5, 0.9, 0.3]], armR: [[0.9, -0.2, 0.3], [0.8, 0.4, 0.4]], legL: [[0.4, -1, 0.5], [0.2, -1, -0.3]], legR: [[0.4, -1, -0.2], [0.3, -1, -0.4]], fist: 0 }),
    flail2: A({ spine: [10, -10, 0], head: [5, 0, 0], armR: [[0.8, 0.6, 0.2], [0.5, 0.9, 0.3]], armL: [[0.9, -0.2, 0.3], [0.8, 0.4, 0.4]], legR: [[0.4, -1, 0.5], [0.2, -1, -0.3]], legL: [[0.4, -1, -0.2], [0.3, -1, -0.4]], fist: 0 }),
    limp: A({ hips: [-60, 0, 10], spine: [15, 0, 0], head: [20, 20, 0], arms: [[0.7, -0.5, 0.3], [0.6, -0.4, 0.5]], legL: [[0.2, -1, 0.3], [0.1, -1, -0.2]], legR: [[0.25, -1, 0.1], [0.2, -1, 0]] }),
    sit: A({ spine: [5, 0, 0], arms: [[0.3, -0.8, 0.5], [0, -0.1, 1]], legs: [[0.15, -0.1, 1], [0.1, -1, 0.2], 10] }),
    pedal: A({ spine: [25, 0, 0], head: [-20, 0, 0], arms: [[0.2, -0.6, 0.8], [0, -0.2, 1]], legL: [[0.1, -0.3, 1], [0.05, -1, 0], 10], legR: [[0.1, -1, 0.4], [0.05, -1, -0.1], 10], fist: 0.9 }),
    pedal2: A({ spine: [25, 0, 0], head: [-20, 0, 0], arms: [[0.2, -0.6, 0.8], [0, -0.2, 1]], legR: [[0.1, -0.3, 1], [0.05, -1, 0], 10], legL: [[0.1, -1, 0.4], [0.05, -1, -0.1], 10], fist: 0.9 }),
    stand: A({ arms: [[0.2, -1, 0], [0.1, -1, 0.2]], legs: [[0.08, -1, 0], [0.05, -1, 0], 0] }),
  };
  return P;
}
const CYCLE = { fly: ['fly2', 3.2], aim: ['aim2', 1.6], ride: ['ride2', 2.2], float: ['float2', 0.7], talk: ['talk2', 2.2], flail: ['flail2', 7], pedal: ['pedal2', 6] };
const TMP = new Pose(), Q = [0, 0, 0, 1], Z = new THREE.Vector3(0, 0, 1);
const rot = (p, b, x, y, z, a) => { if (a) p.post(b, qaxis(x, y, z, a, Q)); };
const FACE = { smile: 2, worry: 3, frown: 4 };

export class Figure {
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uFx: { value: new THREE.Vector4(o.ghost || 0, 0, 0, 0) }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uAura: { value: new THREE.Color(o.aura ?? 0xff4020) } };
    const J = def.J;
    this.bones = def.bones.map((n, i) => {
      const b = new THREE.Bone(), p = def.par[i]; b.name = n;
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (def.par[i] >= 0) this.bones[def.par[i]].add(b); });
    this.mats = [skin(def, this.u, false)]; if (def.cut) this.mats.push(skin(def, this.u, true));
    if (o.ghost) for (const m of this.mats) { m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; }
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.cut ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
    mesh.boundingSphere = new THREE.Sphere(def.g.boundingSphere.center.clone(), def.g.boundingSphere.radius * 1.4);
    if (def.human) mesh.boundingSphere.center.set(0, 0, 0);
    mesh.castShadow = !o.ghost && o.shadow !== false; mesh.receiveShadow = false;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = o.scale || 1; mesh.scale.setScalar(this.scale);
    this.t = o.seed ?? Math.random() * 10; this.ph = this.t; this.talkW = 0; this.fade = 1; this.state = ''; this.blink = 2; this.face = [0, 0, 0, 0, 0]; this.mouth = 0; this.open = 0;
    if (def.human) {
      poses();
      this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose();
      this.map = TRACKS.map(n => this.bones[def.bi[n]]);
      for (const [S, sg] of [['L', 1], ['R', -1]]) {
        const z = (n, a) => this.bone(n + S).quaternion.setFromAxisAngle(Z, -a * sg);
        z('fingers', 0.6); z('fingers2', 0.7); z('index', 0.45); z('index2', 0.55);
        this.bone('thumb' + S).quaternion.setFromEuler(new THREE.Euler(0.15, 0.25 * sg, 0));
      }
      this.hip = J[1];
    } else {
      this.parts = def.bones.map((n, i) => {
        let m; const b = this.bones[i];
        if ((m = /^t(\d+)$/.exec(n))) return { b, k: 't', i: +m[1] };
        if ((m = /^w(\d+)([ab])$/.exec(n))) return { b, k: 'w', i: +m[1], o: m[2] === 'b' ? 1 : 0, ax: new THREE.Vector3(...(def.marks['w' + m[1]] || [0, 0, 1])) };
        if ((m = /^j(\d+)$/.exec(n))) return { b, k: 'j', i: +m[1], ax: new THREE.Vector3(...def.marks['j' + m[1]]) };
        if ((m = /^a(\d+)_(\d+)$/.exec(n))) return { b, k: 'a', i: +m[1], o: +m[2] };
        return { b, k: n };
      });
    }
  }
  bone(n) { return this.bones[this.def.bi[n]]; }
  set flash(v) { this.u.uFx.value.y = v; }
  set aura(v) { this.u.uFx.value.z = v; }

  // s: { pose, talk, mouth, face, speed, attack }
  update(dt, s) {
    this.t += dt; this.u.uFx.value.w = this.t;
    if (this.def.human) this.human(dt, s); else this.beast(dt, s);
  }
  human(dt, s) {
    let pose = s.pose || 'float';
    if (s.talk && pose === 'float') pose = 'talk';
    if (!P[pose]) pose = 'float';
    if (pose !== this.state) { if (this.state) { this.from.copy(this.cur); this.fade = 0; } this.state = pose; }
    const T = this.tgt.copy(P[pose]), c = CYCLE[pose];
    if (c) T.blend(P[c[0]], 0.5 + 0.5 * Math.sin(this.t * c[1]));
    const br = Math.sin(this.t * 1.6);
    rot(T, 'chest', 1, 0, 0, br * 0.025);
    if (pose === 'fly') { const k = Math.sin(this.t * 6); rot(T, 'thighL', 1, 0, 0, k * 0.22); rot(T, 'thighR', 1, 0, 0, -k * 0.22); rot(T, 'shinL', 1, 0, 0, Math.max(0, Math.sin(this.t * 6 + 1)) * 0.35); rot(T, 'shinR', 1, 0, 0, Math.max(0, -Math.sin(this.t * 6 + 1)) * 0.35); }
    if (s.talk) rot(T, 'head', 1, 0, 0, Math.sin(this.t * 5) * 0.05 * (s.mouth || 0.4));
    if (s.kick) { if (pose === 'throw') T.blend(P.thrown, Math.min(1, s.kick * 1.6)); else rot(T, 'chest', 1, 0, 0, -s.kick * 0.15); }
    this.fade = Math.min(1, this.fade + dt / 0.3);
    this.cur.copy(T); if (this.fade < 1) this.cur.blend(this.from, 1 - smooth(this.fade));
    const q = this.cur.q;
    for (let i = 0; i < this.map.length; i++) this.map[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    this.bones[0].position.set(0, -0.15 * this.hip, 0);
    if (this.def.expr) {
      this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
      const want = FACE[s.face], inf = this.mesh.morphTargetInfluences;
      this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
      inf[0] = this.blink < 0 ? 1 : 0; inf[1] = clamp(this.mouth, 0, 1) * 0.9;
      for (let i = 2; i < 5; i++) inf[i] = this.face[i] = damp(this.face[i], i === want ? 0.8 : 0, 6, dt);
    }
  }
  beast(dt, s) {
    const R = this.def.radius, rate = (this.o.rate || clamp(9 / Math.sqrt(R + 0.5), 1.2, 14)) * (0.7 + 0.6 * clamp((s.speed || 0) / 30, 0, 1.5));
    this.ph += dt * rate;
    this.open = damp(this.open, s.attack || 0, 8, dt);
    const t = this.ph, amp = this.o.amp ?? 1;
    for (const p of this.parts) {
      switch (p.k) {
        case 't': p.b.rotation.set(Math.sin(t * 0.5 - p.i * 0.8) * 0.06 * amp, Math.sin(t * 0.7 - p.i * 0.9) * 0.13 * amp, 0); break;
        case 'w': p.b.quaternion.setFromAxisAngle(p.ax, Math.sin(t - p.o * 0.9 - (p.i > 2 ? 1.5 : 0)) * (p.i > 2 ? 0.2 : 0.5) * amp * (p.o ? 0.8 : 1)); break;
        case 'j': p.b.quaternion.setFromAxisAngle(p.ax, 0.05 + 0.08 * Math.sin(t * 0.8) + this.open * 0.45); break;
        case 'a': p.b.rotation.set(Math.sin(t * 0.6 + p.i * 1.7 - p.o) * 0.18 + this.open * 0.15, Math.cos(t * 0.45 + p.i * 2.3 - p.o) * 0.18, this.def.name === 'mite' ? t * (0.5 + p.i * 0.1) : 0); break;
        case 'p': { const k = 1 + Math.sin(t) * 0.06; p.b.scale.set(k, k, 2 - k); break; }
      }
    }
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
