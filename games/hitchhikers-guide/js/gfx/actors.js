// Skinned cast. People, robots and aliens are driven by motion capture; swimmers and the dog move procedurally.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { lin } from './kit.js';
import { noiseTexture, settings, U } from './materials.js';
import { Pose, AnimLib, TRACKS, UPPER, makePose } from '../anim.js';
import { qaxis } from '../math.js';
import { clamp, lerp, damp, smooth } from '../util.js';

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) } };
// roughness, metalness per surface kind
const SURF = [[0.52, 0], [0.85, 0], [0.5, 0], [0.08, 0], [0.3, 0], [0.4, 0], [0.95, 0], [0.3, 1], [0.38, 0.1], [0.6, 0], [0.1, 0.6], [0.95, 0], [0.35, 0], [0.4, 0.2], [0.32, 0], [0.45, 0], [0.24, 0.85], [0.4, 0]];
const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown', 'shock'];

let lib = null, POSES = null;
const UPPER_ONLY = new Set(['open', 'hug', 'bounce', 'cheer', 'pull', 'brace', 'tend', 'push', 'drink', 'thumb', 'cover']);
export async function loadClips() {
  if (lib) return lib;
  const pk = await pack('anims.bin');
  if (lib) return lib;
  lib = new AnimLib(pk);
  const lie = makePose({ hips: [-90, 0, 0], root: [0, 0.13, 0], air: true, arms: [[0.3, -1, 0.05], [0.1, -1, 0.25]], legs: [[0.1, -1, 0.02], [0.08, -1, -0.02], 30] });
  const ride = makePose({ spine: [12, 0, 0], root: [0, 0, 0], air: true, arms: [[0.25, -0.7, 0.6], [-0.2, -0.2, 1]], legs: [[0.75, -0.45, 0.5], [0.25, -1, -0.25], 20], fist: 0.6 });
  const open = makePose({ spine: [-4, 0, 0], head: [-8, 0, 0], arms: [[0.8, -0.3, 0.5], [0.6, 0.1, 0.8], [0, 0.3, 1]], fist: 0.05 });
  const hug = makePose({ spine: [10, 0, 0], head: [10, 20, 0], arms: [[0.5, -0.35, 0.8], [-0.8, 0.1, 0.6]], fist: 0.3 });
  const cheer = makePose({ spine: [-6, 0, 0], head: [-12, 0, 0], arms: [[0.6, 0.8, 0.1], [0.3, 1, 0.15]], fist: 0.5 });
  const float = makePose({ root: [0, 1, 0], air: true, spine: [-5, 0, 0], arms: [[0.7, -0.6, 0.1], [0.6, -0.5, 0.4]], legL: [[0.1, -1, 0.15], [0.05, -1, -0.2], 40], legR: [[0.12, -1, -0.05], [0.05, -1, -0.35], 40] });
  const bow = makePose({ spine: [35, 0, 0], head: [15, 0, 0] });
  const bounce = makePose({ spine: [12, 0, 0], head: [15, 0, 0], armR: [[0.2, -0.8, 0.5], [0, -0.3, 1], [0, -1, 0]], fist: 0.1 });
  const pull = makePose({ spine: [-8, 0, 0], head: [8, 0, 0], arms: [[0.15, -0.6, 0.8], [-0.1, 0.15, 1]], fist: 0.9 });
  const brace = makePose({ spine: [8, 0, 0], head: [10, 0, 0], arms: [[0.35, -0.5, 0.8], [-0.5, 0.8, 0.3]], fist: 0.8 });
  const tend = makePose({ spine: [4, 0, 0], head: [6, 0, 0], armR: [[0.2, -0.5, 0.85], [-0.1, 0.4, 0.9]], fist: 0.3 });
  const push = makePose({ spine: [14, 0, 0], head: [-6, 0, 0], arms: [[0.2, -0.2, 1], [0, 0.15, 1], [0, 0, 1]], fist: 0.1 });
  const drink = makePose({ spine: [-4, 0, 0], head: [-18, 0, 0], reachR: [-0.06, 0.6, 0.2], armR: [[0.3, -0.5, 0.8], [-0.5, 0.8, 0.2]], fist: 0.8 });
  const thumb = makePose({ spine: [-4, 0, 0], head: [-20, 0, 0], armR: [[0.4, 0.7, 0.5], [0.2, 1, 0.3]], fist: 0.9 });
  const cover = makePose({ spine: [10, 0, 0], head: [12, 0, 0], reachL: [0.12, 0.62, 0.02], reachR: [-0.12, 0.62, 0.02], arms: [[0.8, 0.2, 0.4], [-0.6, 0.8, 0]], fist: 0.2 });
  const seat = makePose({ spine: [-6, 0, 0], root: [0, 0.12, 0], air: true, arms: [[0.2, -0.7, 0.6], [-0.1, -0.1, 1]], legs: [[0.12, -0.05, 1], [0.05, -1, 0.1], 10], fist: 0.5 });
  const slouch = makePose({ spine: [18, 0, 0], head: [20, 0, 0], root: [0, 0.14, 0], air: true, arms: [[0.25, -0.8, 0.5], [0, -0.3, 1]], legs: [[0.2, 0.35, 1], [0.05, -0.6, 0.8], 10] });
  POSES = { lie, ride, open, hug, cheer, float, bow, bounce, pull, brace, tend, push, drink, thumb, cover, seat, slouch };
  return lib;
}
export const clipLength = n => lib?.clips[n]?.dur ?? 1;

const bodies = new Map(); let weave = null;
export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      const [pk, map] = await Promise.all([pack(`cast/${name}.bin`), tex(`cast/${name}.webp`, { repeat: false, flip: false }), loadClips(), settings.detail && !weave ? tex('tex/knit_n.webp', { srgb: false }).then(t => { weave = t; }) : null]);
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
      for (let i = 0; i < v.tri.length; i += 3) { const k = v.kind[v.tri[i]]; (k === 2 || k === 9 || k === 13 ? cut : solid).push(v.tri[i], v.tri[i + 1], v.tri[i + 2]); }
      g.setIndex(solid.concat(cut)); g.addGroup(0, solid.length, 0); if (cut.length) g.addGroup(solid.length, cut.length, 1);
      const expr = pk.expr.length > 0;
      if (expr) {
        g.morphAttributes.position = EXPR.map(e => { const d = new Float32Array(n * 3), s = v['e.' + e]; if (s) v.emask.forEach((m, i) => d.set(s.subarray(i * 3, i * 3 + 3), m * 3)); return new THREE.BufferAttribute(d, 3); });
        g.morphTargetsRelative = true;
      }
      const bi = Object.fromEntries(pk.bones.map((b, i) => [b, i]));
      const rig = pk.rig || (bi.upperChest !== undefined ? 'human' : 'quad');
      const coat = pk.coat ? coatGeometry(g, v, solid) : null;
      return { name, g, map, coat, fur: pk.coat, J: v.joints, bones: pk.bones, par: pk.parents, bi, rig, expr, cut: cut.length > 0, height: pk.height, eye: pk.eye, marks: pk.marks };
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name);
}

// Fur is a stack of shells over the body, each cut to thinner strands.
let strandTex = null;
function strands() {
  if (strandTex) return strandTex;
  const N = 128, d = new Uint8Array(N * N * 4); let s = 99; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const C = 32, cell = Float32Array.from({ length: C * C * 3 }, r);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x / N * C, fy = y / N * C; let best = 0, tint = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = Math.floor(fx) + i, cy = Math.floor(fy) + j, k = (((cy + C) % C) * C + ((cx + C) % C)) * 3;
      const dist = Math.hypot(fx - cx - cell[k], fy - cy - cell[k + 1]), h = (0.45 + 0.55 * cell[k + 2]) * Math.max(0, 1 - dist * dist * 0.9);
      if (h > best) { best = h; tint = cell[k + 2]; }
    }
    d.set([best * 255, tint * 255, 0, 255], (y * N + x) * 4);
  }
  const t = strandTex = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
function coatGeometry(g, v, solid) {
  const shells = settings.detail ? 12 : 5, map = new Map(), tri = [];
  for (let i = 0; i < solid.length; i += 3) {
    const a = solid[i], b = solid[i + 1], c = solid[i + 2];
    if (v.kind[a] !== 11 || Math.max(v.uv[a * 2], v.uv[b * 2], v.uv[c * 2]) < 3000) continue;
    for (const k of [a, b, c]) { let j = map.get(k); if (j === undefined) map.set(k, j = map.size); tri.push(j); }
  }
  const n = map.size, out = new THREE.BufferGeometry(), src = [...map.keys()];
  for (const [name, at] of Object.entries(g.attributes)) {
    if (name === 'uv') continue;
    const w = at.itemSize, arr = new at.array.constructor(n * w * shells);
    src.forEach((k, j) => arr.set(at.array.subarray(k * w, k * w + w), j * w));
    for (let l = 1; l < shells; l++) arr.copyWithin(l * n * w, 0, n * w);
    out.setAttribute(name, new THREE.BufferAttribute(arr, w, at.normalized));
  }
  const sh = new Float32Array(n * shells * 3), idx = new Uint32Array(tri.length * shells);
  for (let l = 0; l < shells; l++) {
    src.forEach((k, j) => { sh[(l * n + j) * 3] = (l + 1) / shells; sh[(l * n + j) * 3 + 1] = v.uv[k * 2] / 65535; sh[(l * n + j) * 3 + 2] = 1 / shells; });
    for (let i = 0; i < tri.length; i++) idx[l * tri.length + i] = tri[i] + l * n;
  }
  out.setAttribute('shell', new THREE.BufferAttribute(sh, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

function skin(def, u, cut, coat) {
  const mat = new THREE.MeshStandardMaterial({ map: coat ? null : def.map, vertexColors: true, roughness: 1, metalness: 1 });
  if (cut) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; }
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uNoise: { value: noiseTexture() }, uSunV: U.uSunV, uSunC: U.uSunC, uBounce: U.uBounce });
    if (weave) sh.uniforms.tWeave = { value: weave };
    if (coat) Object.assign(sh.uniforms, { uCoat: { value: new THREE.Vector3(...def.fur) }, tStrand: { value: strands() } });
    const CH = coat ? '\nattribute vec3 shell; uniform vec3 uCoat; varying vec3 vShell; uniform vec4 uFx;' : '';
    const CV = coat ? `vShell = shell;
      float cl = uCoat.x * shell.y * shell.x * (.7 + .6*texture2D(uNoise, position.xy*.9+position.z*.6).g);
      transformed += normal * cl; transformed.y -= cl * shell.x * uCoat.z;
      transformed.x += sin(uFx.w*1.7 + position.y*4.) * cl * shell.x * .12;` : '';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rm; varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform sampler2D uNoise;' + CH)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = vColor.a; vColor.a = 1.;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vRest = position; vRN = normal;' + CV);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${coat ? 'uniform vec3 uCoat; uniform sampler2D tStrand; varying vec3 vShell;' : ''}
      ${weave ? 'uniform sampler2D tWeave;' : ''}
      varying vec3 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uAura; uniform sampler2D uNoise; uniform vec3 uSunV, uSunC, uBounce;
      bool K(float k){ return abs(mod(vRM.z, 32.)-k)<.5; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float nz = texture2D(uNoise, vRest.xy*1.3+vRest.z*.7).r;
        if (uFx2.y > 0. && nz < uFx2.y*1.1-.05) discard; // dissolving
        ${coat ? `{ vec3 an = abs(vRN); vec2 q = (an.x > an.z && an.x > an.y ? vRest.zy : an.y > an.z ? vRest.xz : vRest.xy) * uCoat.y / 32.;
          vec2 st = texture2D(tStrand, q).rg; float clump = texture2D(uNoise, q*.21).g;
          float px = length(fwidth(q))*32.; // far away, keep an even coat
          float hgt = mix(st.r*(.55+.9*clump), .75, smoothstep(1.5, 5., px)*.7);
          if (hgt < vShell.x*.95 || vShell.y < .08) discard;
          diffuseColor.rgb *= mix(.6, 1.2, vShell.x) * (.8+.4*st.g) * (.8+.4*clump); }` : `if (K(11.)) diffuseColor.rgb *= ${def.fur ? '.6' : '.7'}+.3*texture2D(uNoise, vec2(vRest.x*9.+vRest.z*7., vRest.y*2.5)).g;`}
        vec2 wv = vec2(0.);
        if (vRM.z > 31.) { // plain cloth: folds and a fine weave
          vec3 an = abs(vRN); vec2 q = an.x > an.z ? vRest.zy : vRest.xy;
          float fold = texture2D(uNoise, vec2(q.x*2.2, q.y*.35)).r*.6 + texture2D(uNoise, vec2(q.x*5.+q.y*1.5, q.y*1.2)).g*.4;
          diffuseColor.rgb *= .72 + .56*fold; wv = vec2(fold-.5, 0.)*.5;
          ${weave ? `vec2 wq = q*(K(6.) ? 7. : 11.); float near = 1.-smoothstep(.02, .08, length(fwidth(wq)));
          vec2 w2 = (texture2D(tWeave, wq).xy*2.-1.)*near*(K(6.) ? 1.6 : .8); wv += w2; diffuseColor.rgb *= 1.+w2.x*.5;` : ''}
        }
        float pore = texture2D(uNoise, vRest.xy*6.+vRest.z*4.).b;
        if (K(15.)) { // wrinkled hide
          vec3 an = abs(vRN); vec2 q = (an.x > an.z ? vRest.zy : vRest.xy) * ${def.rig === 'swim' ? '.35' : '2.5'};
          float w1 = texture2D(uNoise, q*vec2(1.,2.5)).g, w2 = texture2D(uNoise, q*4.).b;
          diffuseColor.rgb *= .8 + .3*w1 + .15*w2; wv = vec2(w1-.5, w2-.5)*.7; }
        if (K(0.)) wv = vec2(pore-.5, nz-.5)*.06;
        if (!K(0.) && !K(3.)) diffuseColor.rgb *= uTint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vRM.x + (nz-.5)*.18 + (pore-.5)*.12, .05, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(wv, 0.));')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .4);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (.5 - .5*inverseTransformDirection(normal, viewMatrix).y) * (1.-metalnessFactor);
        if (K(0.) || K(14.) || K(15.)) { // subsurface scattering: red light wraps past the terminator and glows through thin edges
          float nl = dot(normal, uSunV); vec3 wrapS = max(saturate((vec3(nl)+vec3(.6,.35,.25))/vec3(1.6,1.35,1.25)) - saturate(nl), 0.);
          float thru = pow(saturate(dot(normalize(vViewPosition), -normalize(uSunV+normal*.5))), 5.);
          reflectedLight.directDiffuse += diffuseColor.rgb * (uSunC*(wrapS*.22 + thru*vec3(1.,.3,.2)*.25) + vec3(.10,.035,.02)*(reflectedLight.directDiffuse+.2)) * (K(15.) ? .6 : 1.); }`)
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * vAO;
        outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y) * ${coat ? '(.4 + vShell.x*1.4)' : '(K(11.) ? 1.2 : 1.)'};
        if (K(5.)) outgoingLight = diffuseColor.rgb * (2.5 + 2.*uFx2.z);
        if (K(10.)) outgoingLight += vec3(.5,.6,.8)*(.15+.5*pow(1.-nv,2.));
        if (K(17.)) outgoingLight = diffuseColor.rgb * (1.6 + 4.*uFx2.z);
        if (K(16.)) outgoingLight += diffuseColor.rgb * uFill * .8 * vAO;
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
  mat.customProgramCacheKey = () => 'cast' + (weave ? 'w' : '') + (cut ? 'c' : coat ? 'f' : def.fur ? 'u' : '') + (def.rig === 'swim' ? 's' : '');
  return mat;
}

const TMP = new Pose(), TMP2 = new Pose(), Q = [0, 0, 0, 1];
const rot = (P, b, x, y, z, a) => { if (a) P.post(b, qaxis(x, y, z, a, Q)); };
const GAIT = { walk: 1.45, march: 1.4, jog: 3.6, run: 6.2 }; // hip heights per second
const FACE = { smile: 2, worry: 3, frown: 4, shock: 5 };

export class Figure {
  // o: { scale, width, tint, ghost, aura, idle, walk }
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
    if (def.coat) {
      const cm = skin(def, this.u, false, true); this.mats.push(cm);
      const c = this.coat = new THREE.SkinnedMesh(def.coat, cm); c.bind(mesh.skeleton, mesh.bindMatrix); c.frustumCulled = false; mesh.add(c);
    }
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = o.scale || 1; const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.height = def.height * this.scale; this.eyeH = def.eye[1] * this.scale; this.hip = J[1];
    this.t = o.seed ?? Math.random() * 10; this.phase = this.t % 1; this.sp = 0; this.move = 0; this.talkW = 0; this.lookA = 0; this.lookP = 0;
    this.state = ''; this.stateT = 0; this.fade = 1; this.fadeT = 0.3; this.init = false; this.blink = 2; this.face = [0, 0, 0, 0, 0, 0]; this.mouth = 0; this.oneShot = null;
    if (def.rig === 'human') {
      this.cur = new Pose(); this.from = new Pose(); this.tgt = new Pose();
      this.map = TRACKS.map(n => this.bones[def.bi[n]]);
      for (const [S, sg] of [['L', 1], ['R', -1]]) {
        const z = (n, a) => this.bone(n + S).quaternion.setFromAxisAngle(Z, -a * sg);
        z('fingers', 0.45); z('fingers2', 0.55); z('index', 0.35); z('index2', 0.45);
        this.bone('thumb' + S).quaternion.setFromEuler(new THREE.Euler(0.15, 0.25 * sg, 0));
      }
    }
  }
  bone(n) { return this.bones[this.def.bi[n]]; }
  set ghost(v) { this.u.uFx.value.x = v; }
  set aura(v) { this.u.uFx.value.z = v; }
  set dissolve(v) { this.u.uFx2.value.y = v; }
  set pulse(v) { this.u.uFx2.value.z = v; }
  act(clip) { if (lib.clips[clip]) this.oneShot = { clip, t: 0 }; }
  headPos(out) { const b = this.bone('head'); return b.getWorldPosition(out); }

  // s: { speed, pose, talk, mouth, face, look, lookUp, fly, bank }
  update(dt, s) {
    this.t += dt; this.u.uFx.value.w = this.t;
    const sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const mv = clamp((sp - 0.1) / 0.5, 0, 1);
    this.move = this.init ? damp(this.move, mv, 12, dt) : mv;
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    this.lookP = damp(this.lookP, clamp(s.lookUp || 0, -0.5, 0.5), 5, dt);
    this[this.def.rig](dt, s);
    this.init = true;
  }

  human(dt, s) {
    const P = this.tgt, L = this.hip, o = this.o, gest = o.still ? 0.15 : 0.8;
    let pose = s.pose || 'idle';
    if (pose === 'sit' && s.seat !== undefined && s.seat < 0.2) pose = 'slouch'; if (this.move > 0.5 && pose !== 'ride' && pose !== 'float') pose = 'idle';
    let key = pose, lift = 0;
    if (this.oneShot) { this.oneShot.t += dt; if (this.oneShot.t > clipLength(this.oneShot.clip)) this.oneShot = null; else key = '!' + this.oneShot.clip; }
    if (key !== this.state) { if (this.init) { this.from.copy(this.cur); this.fade = 0; this.fadeT = this.oneShot ? 0.1 : 0.35; } else this.fade = 1; this.state = key; this.stateT = 0; }
    this.stateT += dt;
    if (this.oneShot) lib.sample(this.oneShot.clip, this.oneShot.t, P);
    else if (pose === 'idle') {
      lib.sample(o.idle || 'idle', this.t, P);
      if (this.talkW > 0.01) P.blend(lib.sample('talk', this.t, TMP), this.talkW * gest);
      if (this.move > 0.01) {
        const v = this.sp / (Math.max(L, 0.5) * this.scale), walk = o.walk || 'walk';
        const k = o.walk ? 0 : clamp((v - 2.0) / 1.4, 0, 1), k2 = o.walk ? 0 : clamp((v - 4.2) / 1.8, 0, 1);
        const a = lib.clips[walk], b = lib.clips[k2 > 0 ? 'run' : 'jog'];
        const stride = lerp(GAIT.walk * a.dur, lerp(GAIT.jog * lib.clips.jog.dur, GAIT.run * lib.clips.run.dur, k2), k);
        this.phase += dt * clamp(v, 0.8, 8) / stride;
        lib.sample(walk, this.phase * a.dur, TMP);
        if (k > 0.01) { lib.sample('jog', this.phase * lib.clips.jog.dur, TMP2); if (k2 > 0.01) TMP2.blend(lib.sample('run', this.phase * b.dur, TMP3), k2); TMP.blend(TMP2, k); }
        P.blend(TMP, this.move);
        rot(P, 'spine', 1, 0, 0, clamp((s.speed - this.sp) * 0.05, -0.08, 0.12));
      }
    } else if (pose === 'sit') {
      lib.sample('sit', this.t, P); if (this.talkW > 0.01) P.blend(lib.sample('sittalk', this.t, TMP), this.talkW * gest);
      P.root[2] += 0.3; lift = (s.seat ?? 0.46) / this.scale - 0.59 * L + 0.1 * L;
    } else if (POSES[pose]) {
      P.copy(POSES[pose]);
      const br = Math.sin(this.t * 1.6);
      rot(P, 'chest', 1, 0, 0, br * 0.02);
      if (pose === 'lie' || pose === 'seat') lift = (s.seat || 0) / this.scale;
      if (pose === 'push') rot(P, 'spine', 1, 0, 0, Math.sin(this.t * 7) * 0.04);
      if (pose === 'drink') rot(P, 'head', 1, 0, 0, -(s.beat || 0) * 0.2);
      if (pose === 'thumb') rot(P, 'upperArmR', 0, 0, 1, Math.sin(this.t * 3) * 0.08);
      if (pose === 'float') { P.root[1] += Math.sin(this.t * 1.2) * 0.06; rot(P, 'upperArmL', 0, 0, 1, br * 0.08); rot(P, 'upperArmR', 0, 0, 1, -br * 0.08); }
      if (pose === 'cheer') { rot(P, 'upperArmL', 0, 0, 1, Math.sin(this.t * 8) * 0.15); rot(P, 'upperArmR', 0, 0, 1, -Math.sin(this.t * 8) * 0.15); }
      if (pose === 'bounce') rot(P, 'foreArmR', 0, 0, 1, (s.beat || 0) * 0.7);
      if (pose === 'pull') { const k = Math.sin(this.t * 5) * 0.12; rot(P, 'upperArmL', 1, 0, 0, k); rot(P, 'upperArmR', 1, 0, 0, k); rot(P, 'spine', 1, 0, 0, k * 0.4); }
      if (pose === 'brace') rot(P, 'chest', 0, 1, 0, Math.sin(this.t * 9) * 0.03);
      if (pose === 'tend') rot(P, 'foreArmR', 1, 0, 0, Math.sin(this.t * 4) * 0.15);
      if (UPPER_ONLY.has(pose)) { lib.sample('idle', this.t, TMP); TMP.blend(P, 1, UPPER); P.copy(TMP); }
    } else lib.sample(pose, this.t, P);
    if (o.spread && pose !== 'lie') { P.pre('upperArmL', qaxis(0, 0, 1, o.spread, Q)); P.pre('upperArmR', qaxis(0, 0, 1, -o.spread, Q)); }
    if (o.droop && pose !== 'lie') { rot(P, 'chest', 1, 0, 0, o.droop * 0.5); rot(P, 'head', 1, 0, 0, o.droop); }
    if (pose !== 'lie') {
      rot(P, 'neck', 0, 1, 0, this.lookA * 0.4); rot(P, 'head', 0, 1, 0, this.lookA * 0.6);
      rot(P, 'head', 1, 0, 0, -this.lookP + (s.talk ? Math.sin(this.t * 5) * 0.03 * (s.mouth || 0.3) : 0));
    }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1;
    this.cur.copy(P); if (this.fade < 1) this.cur.blend(this.from, 1 - smooth(this.fade));
    this.lift = this.init ? damp(this.lift, lift, 10, dt) : lift;
    const q = this.cur.q, r = this.cur.root;
    for (let i = 0; i < this.map.length; i++) this.map[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
    this.bones[0].position.set(r[0] * L, r[1] * L + this.lift, r[2] * L + this.def.J[2]);
    this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
    const m = clamp(this.mouth, 0, 1), t = this.t, bi = this.def.bi;
    if (this.def.expr) {
      this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
      const want = FACE[s.face] || FACE[o.face], inf = this.mesh.morphTargetInfluences;
      inf[0] = this.blink < 0 ? 1 : pose === 'lie' && s.asleep ? 1 : 0;
      inf[1] = m * 0.8;
      for (let i = 2; i < 6; i++) inf[i] = this.face[i] = damp(this.face[i], i === want ? (s.face ? 0.8 : 0.4) : 0, 6, dt);
    } else {
      this.R('jaw', m * 0.28);
      this.pulse = s.asleep ? 0 : m;
      if (bi.tail0 !== undefined) for (let i = 0; i < 3; i++) this.R('tail' + i, 0, Math.sin(t * 2.2 - i * 0.9) * 0.3);
    }
    if (bi.head2 !== undefined) { // a second head with opinions of its own, and a third arm
      this.bone('neck2').quaternion.copy(this.bone('neck').quaternion);
      const h2 = this.bone('head2'); h2.quaternion.copy(this.bone('head').quaternion);
      h2.rotateY(Math.sin(t * 0.7) * 0.35 - 0.15); h2.rotateX(Math.sin(t * 1.3) * 0.08 + this.talkW * Math.sin(t * 6) * 0.08);
      const a3 = this.bone('arm3'); a3.quaternion.copy(this.bone('upperArmR').quaternion); a3.quaternion.premultiply(QA.setFromAxisAngle(X, -0.45 - Math.sin(t * 1.7) * 0.15 - this.talkW * 0.4));
      this.bone('fore3').quaternion.copy(this.bone('foreArmR').quaternion); this.bone('fore3').rotateY(-0.5 - this.talkW * 0.4 * (0.5 + 0.5 * Math.sin(t * 4)));
      this.bone('hand3').quaternion.copy(this.bone('handR').quaternion);
    }
  }

  R(n, x = 0, y = 0, z = 0) { const b = this.bone(n); if (b) b.rotation.set(x, y, z); }
  gait(dt, amp, rate) {
    this.phase += dt * this.sp * rate; const m = this.move, p = this.phase * 6.283;
    for (const [l, o, f] of [['FL', 0, 1], ['BR', 0.3, 0], ['FR', 3.14, 1], ['BL', 3.44, 0]]) {
      const a = Math.sin(p + o), up = Math.max(0, Math.cos(p + o));
      this.R(l + '0', -a * amp * m); this.R(l + '1', (f ? -0.2 : 0.5) * up * m * amp * 2); this.R(l + '2', (f ? 1.2 : -0.6) * up * m * amp * 2);
    }
    return Math.abs(Math.sin(p)) * m;
  }
  quad(dt, s) {
    const H = this.hip, bob = this.gait(dt, 0.45, 0.55 / H), t = this.t;
    const sit = this.sitW = damp(this.sitW || 0, s.pose === 'sit' || s.pose === 'lie' ? 1 : 0, 5, dt);
    this.bones[0].position.y = H + bob * H * 0.05 - sit * H * 0.55;
    this.R('hips', -sit * 0.55); this.R('chest', Math.sin(t * 2.5) * 0.015);
    if (sit > 0.01) for (const S of 'LR') { this.R('F' + S + '0', sit * 0.55); this.R('B' + S + '0', -sit * 0.9); this.R('B' + S + '1', sit * 1.6); this.R('B' + S + '2', -sit * 0.6); }
    this.R('neck', sit * 0.3, this.lookA * 0.5); this.R('head', sit * 0.2 - this.lookP, this.lookA * 0.5, Math.sin(t * 0.7) * 0.08);
    const wag = Math.sin(t * 11) * 0.4;
    for (let i = 0; i < 3; i++) this.R('tail' + i, i ? 0 : -0.3, wag);
    this.R('jaw', s.talk ? 0.3 * Math.abs(Math.sin(t * 14)) : 0.05);
  }
  swim(dt, s) {
    this.phase += dt * (s.rate || 1.2); const ph = this.phase * 6.283, amp = s.amp ?? 0.12, bank = s.bank || 0;
    this.R('body', Math.sin(ph + 1) * amp * 0.3, -bank * 0.1);
    this.R('head', Math.sin(ph + 2) * amp * 0.3, -bank * 0.15);
    for (let i = 0; i < 4; i++) this.R('tail' + i, Math.sin(ph - i * 0.9) * amp * (0.5 + i * 0.35), bank * 0.12);
    this.R('finL', 0, 0, Math.sin(ph * 0.8) * 0.25 + bank * 0.3); this.R('finR', 0, 0, -Math.sin(ph * 0.8) * 0.25 + bank * 0.3);
    this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? 0.5 + 0.5 * Math.sin(this.t * 9)) : 0, 15, dt);
    this.R('jaw', 0.04 + this.mouth * 0.25);
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
const TMP3 = new Pose(), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0), QA = new THREE.Quaternion();
