// Skinned cast. People are driven by motion capture; animals and beings of other worlds move procedurally.
import * as THREE from './three.js';
import { pack, tex } from './assets.js';
import { lin } from './kit.js';
import { noiseTexture, settings, U } from './materials.js';
import { thinness } from './shape.js';
import { LIGHT_PARS, BOUNCE_PARS, BOUNCE } from './surface.js';
import { Pose, AnimLib, TRACKS, UPPER, makePose } from '../anim.js';
import { qaxis } from '../math.js';
import { clamp, lerp, damp, smooth } from '../util.js';

export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) } };
// roughness, metalness per surface kind
const SURF = [[0.52, 0], [0.85, 0], [0.5, 0], [0.08, 0], [0.3, 0], [0.4, 0], [0.95, 0], [0.3, 1], [0.38, 0.1], [0.6, 0], [0.1, 0.6], [0.95, 0], [0.35, 0], [0.4, 0.2], [0.32, 0]];
const EXPR = ['blink', 'talk', 'smile', 'worry', 'frown'];

let lib = null, POSES = null;
const UPPER_ONLY = new Set(['open', 'hug', 'bounce', 'cheer', 'pull', 'brace', 'tend']);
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
  POSES = { lie, ride, open, hug, cheer, float, bow, bounce, pull, brace, tend };
  return lib;
}
export const clipLength = n => lib?.clips[n]?.dur ?? 1;

const bodies = new Map(); let weave = null;
export function loadBody(name) {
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
      for (let i = 0; i < v.tri.length; i += 3) { const k = v.kind[v.tri[i]]; (k === 2 || k === 9 || k === 13 ? cut : solid).push(v.tri[i], v.tri[i + 1], v.tri[i + 2]); }
      g.setIndex(solid.concat(cut)); g.addGroup(0, solid.length, 0); if (cut.length) g.addGroup(solid.length, cut.length, 1);
      const expr = pk.expr.length > 0;
      if (expr) {
        g.morphAttributes.position = EXPR.map(e => { const d = new Float32Array(n * 3), s = v['e.' + e]; if (s) v.emask.forEach((m, i) => d.set(s.subarray(i * 3, i * 3 + 3), m * 3)); return new THREE.BufferAttribute(d, 3); });
        g.morphTargetsRelative = true;
      }
      const bi = Object.fromEntries(pk.bones.map((b, i) => [b, i]));
      const rig = bi.upperChest !== undefined ? 'human' : bi.wing0L !== undefined ? 'centaur' : bi.arm0L !== undefined ? 'beast' : bi.core !== undefined ? 'brain' : 'quad';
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
  const lit = settings.lit;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uNoise: { value: noiseTexture() }, uSunV: U.uSunV, uBounce: U.uBounce, uBounce2: U.uBounce2, uGroundC: U.uGroundC, uRimC: U.uRimC });
    if (weave) sh.uniforms.tWeave = { value: weave };
    if (coat) Object.assign(sh.uniforms, { uCoat: { value: new THREE.Vector3(...def.fur) }, tStrand: { value: strands() } });
    const CH = coat ? '\nattribute vec3 shell; uniform vec3 uCoat; varying vec3 vShell; uniform vec4 uFx;' : '';
    const CV = coat ? `vShell = shell;
      float cl = uCoat.x * shell.y * shell.x * (.7 + .6*texture2D(uNoise, position.xy*.9+position.z*.6).g);
      transformed += normal * cl; transformed.y -= cl * shell.x * uCoat.z;
      transformed.x += sin(uFx.w*1.7 + position.y*4.) * cl * shell.x * .12;` : '';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 rm; varying vec4 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform sampler2D uNoise;' + CH)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = vColor.a; vColor.a = 1.;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vRest = position; vRN = normal;' + CV);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${coat ? 'uniform vec3 uCoat; uniform sampler2D tStrand; varying vec3 vShell;' : ''}
      ${weave ? 'uniform sampler2D tWeave;' : ''}
      ${lit ? BOUNCE_PARS + 'uniform vec3 uSunV;' : ''}
      varying vec4 vRM; varying vec3 vRest; varying vec3 vRN; varying float vAO; uniform vec4 uFx; uniform vec4 uFx2; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uAura; uniform sampler2D uNoise;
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
        if (K(12.)) diffuseColor.rgb *= .9+.15*texture2D(uNoise, vRest.zy*.8).r;
        if (!K(0.) && !K(3.)) diffuseColor.rgb *= uTint;
        if (K(0.)) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.85,.9,1.05)+.03, uFx.y*.7);
        if (K(3.)) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.25,.5,1.), uFx.y);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vRM.x;
        ${lit ? `if (K(0.)) { // pores and the uneven sheen of skin
          vec2 pq = (vRest.xy + vRest.z*.7)*38.; float near = 1.-smoothstep(.01, .05, length(fwidth(pq)));
          vec2 pore = texture2D(uNoise, pq).gb-.5; wv += pore*near*.22;
          roughnessFactor += (texture2D(uNoise, vRest.xy*6.+vRest.z*3.).r-.5)*.18;
        } else if (K(4.) || K(7.) || K(8.) || K(12.)) roughnessFactor += (nz-.5)*.16;` : ''}`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(wv, 0.));')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .4);
        ${lit ? `if (K(0.) || K(14.)) { // light that wandered under the skin warms the shade in its creases
          reflectedLight.indirectDiffuse *= mix(vec3(1.25, .95, .9), vec3(1.), vAO);
          reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.10,.035,.02)*reflectedLight.indirectDiffuse;
        }
        if (K(1.) || K(6.) || K(11.)) { float fr = pow(1.-saturate(dot(normal, geometryViewDir)), 3.); reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse+reflectedLight.directDiffuse*.4)*fr*.8; }`
        : `if (K(0.) || K(14.)) reflectedLight.directDiffuse += diffuseColor.rgb*vec3(.10,.035,.02)*(reflectedLight.directDiffuse+.2);`}`)
      .replace('#include <opaque_fragment>', `{
        float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * vAO;
        ${lit ? `{ // a rim from behind and above, leaning toward the key light
          vec3 rn = nonPerturbedNormal; float edge = pow(1.-saturate(dot(rn, geometryViewDir)), 3.5);
          vec3 back = normalize(vec3(uSunV.x*.8 + (uSunV.x < 0. ? -.3 : .3), .55, -.75));
          float lean = .25 + 1.1*saturate(dot(rn, back)*.8+.35);
          outgoingLight += uRim * edge * lean * (.55+.45*vAO) * mix(vec3(1.), diffuseColor.rgb*2.5+.2, .35) * ${coat ? '(.4 + vShell.x*1.4)' : '(K(11.) || K(2.) ? 1.2 : 1.)'}; }`
        : `outgoingLight += uRim * pow(1.-nv, 3.) * (.5 + .5*normal.y) * ${coat ? '(.4 + vShell.x*1.4)' : '(K(11.) ? 1.2 : 1.)'};`}
        if (K(5.)) outgoingLight = diffuseColor.rgb * (2.5 + 2.*uFx2.z);
        if (K(3.)) outgoingLight += vec3(.2,.45,1.2)*uFx.y*1.5;
        if (K(10.)) outgoingLight += vec3(.5,.6,.8)*(.15+.5*pow(1.-nv,2.));
        if (K(13.)) { float nv2 = saturate(abs(dot(normal, normalize(vViewPosition)))); vec3 iri = .5+.5*cos(6.283*(nv2*1.2+vRest.x*.25+uFx.w*.1+vec3(0.,.33,.67)));
          outgoingLight = outgoingLight*.6 + diffuseColor.rgb*(.4+.5*pow(1.-nv2,1.5))*(.85+.15*sin(uFx.w*2.+vRest.x*3.)) + iri*.18*(1.-nv2*.5); }
        if (K(12.)) outgoingLight += vec3(.05,.05,.07)*(.5+pow(1.-nv,2.));
        if (K(14.)) { float vein = smoothstep(.55,.75,texture2D(uNoise, vRest.xz*1.5+vRest.y).b); outgoingLight = outgoingLight*vec3(1.,.8,.85) + vec3(1.,.08,.12)*(uFx2.z*(.25+vein*1.2)+pow(1.-nv,2.)*.5); }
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
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LIGHT_PARS)
      .replace('#include <lights_fragment_begin>', `gScatterN = normal;
        if (K(0.)) { gScatter = vec3(1., .42, .28); gWrap = .45 + vRM.w*.3; gThrough = .1 + vRM.w*1.1; }
        else if (K(14.)) { gScatter = vec3(1., .3, .3); gWrap = .8; gThrough = .6 + vRM.w; }
        else if (K(12.)) { gScatter = vec3(.95, .95, 1.); gWrap = .4; gThrough = .1 + vRM.w*.5; }
        else if (K(13.) || K(9.)) { gScatter = vec3(1.); gWrap = .5; gThrough = 1.2; }
        else if (K(2.)) { gScatter = vec3(1., .8, .65); gWrap = .5; gThrough = .5; }
        else if (K(11.)) { gScatter = vec3(1., .9, .8); gWrap = .6; gThrough = ${coat ? '.3+vShell.x*.8' : '.2'}; }
        else if (K(1.) || K(6.)) { gScatter = vec3(1.); gWrap = .25; }
        #include <lights_fragment_begin>`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + BOUNCE);
  };
  mat.customProgramCacheKey = () => 'cast' + (lit ? '+' : '') + (weave ? 'w' : '') + (cut ? 'c' : coat ? 'f' : def.fur ? 'u' : '');
  return mat;
}

const TMP = new Pose(), TMP2 = new Pose(), Q = [0, 0, 0, 1];
const rot = (P, b, x, y, z, a) => { if (a) P.post(b, qaxis(x, y, z, a, Q)); };
const GAIT = { walk: 1.45, march: 1.4, jog: 3.6, run: 6.2 }; // hip heights per second
const FACE = { smile: 2, worry: 3, frown: 4 };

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
    this.state = ''; this.stateT = 0; this.fade = 1; this.fadeT = 0.3; this.init = false; this.blink = 2; this.face = [0, 0, 0, 0, 0]; this.mouth = 0; this.oneShot = null;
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
  set taken(v) { this.u.uFx.value.y = v; }
  set aura(v) { this.u.uFx.value.z = v; }
  set dissolve(v) { this.u.uFx2.value.y = v; }
  set pulse(v) { this.u.uFx2.value.z = v; }
  act(clip) { if (lib.clips[clip]) this.oneShot = { clip, t: 0 }; }
  headPos(out) { const b = this.bone('head') || this.bone('core'); return b.getWorldPosition(out); }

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
    const P = this.tgt, L = this.hip, taken = this.u.uFx.value.y > 0.5;
    let pose = s.pose || 'idle'; if (this.move > 0.5 && pose !== 'ride' && pose !== 'float') pose = 'idle';
    let key = pose, lift = 0;
    if (this.oneShot) { this.oneShot.t += dt; if (this.oneShot.t > clipLength(this.oneShot.clip)) this.oneShot = null; else key = '!' + this.oneShot.clip; }
    if (key !== this.state) { if (this.init) { this.from.copy(this.cur); this.fade = 0; this.fadeT = this.oneShot ? 0.1 : 0.35; } else this.fade = 1; this.state = key; this.stateT = 0; }
    this.stateT += dt;
    if (this.oneShot) lib.sample(this.oneShot.clip, this.oneShot.t, P);
    else if (pose === 'idle') {
      lib.sample(taken ? 'idle' : this.o.idle || 'idle', this.t, P);
      if (this.talkW > 0.01 && !taken) P.blend(lib.sample('talk', this.t, TMP), this.talkW * 0.8);
      if (this.move > 0.01) {
        const v = this.sp / (L * this.scale), walk = taken ? 'march' : this.o.walk || 'walk';
        const k = clamp((v - 2.0) / 1.4, 0, 1), k2 = clamp((v - 4.2) / 1.8, 0, 1);
        const a = lib.clips[walk], b = lib.clips[k2 > 0 ? 'run' : 'jog'];
        const stride = lerp(GAIT.walk * a.dur, lerp(GAIT.jog * lib.clips.jog.dur, GAIT.run * lib.clips.run.dur, k2), k);
        this.phase += dt * clamp(v, 0.8, 8) / stride;
        lib.sample(walk, this.phase * a.dur, TMP);
        if (k > 0.01) { lib.sample('jog', this.phase * lib.clips.jog.dur, TMP2); if (k2 > 0.01) TMP2.blend(lib.sample('run', this.phase * b.dur, TMP3), k2); TMP.blend(TMP2, k); }
        P.blend(TMP, this.move);
        rot(P, 'spine', 1, 0, 0, clamp((s.speed - this.sp) * 0.05, -0.08, 0.12));
      }
      if (taken) { rot(P, 'head', 0, 0, 1, 0.12 + Math.sin(this.t * 1.3) * 0.05); rot(P, 'head', 1, 0, 0, Math.sin(this.t * 7.5) * 0.02); }
    } else if (pose === 'sit') {
      lib.sample('sit', this.t, P); if (this.talkW > 0.01 && !taken) P.blend(lib.sample('sittalk', this.t, TMP), this.talkW * 0.8);
      P.root[2] += 0.3; lift = (s.seat ?? 0.46) / this.scale - 0.59 * L + 0.1 * L;
    } else if (POSES[pose]) {
      P.copy(POSES[pose]);
      const br = Math.sin(this.t * 1.6);
      rot(P, 'chest', 1, 0, 0, br * 0.02);
      if (pose === 'lie') lift = (s.seat || 0) / this.scale;
      if (pose === 'float') { P.root[1] += Math.sin(this.t * 1.2) * 0.06; rot(P, 'upperArmL', 0, 0, 1, br * 0.08); rot(P, 'upperArmR', 0, 0, 1, -br * 0.08); }
      if (pose === 'cheer') { rot(P, 'upperArmL', 0, 0, 1, Math.sin(this.t * 8) * 0.15); rot(P, 'upperArmR', 0, 0, 1, -Math.sin(this.t * 8) * 0.15); }
      if (pose === 'bounce') rot(P, 'foreArmR', 0, 0, 1, (s.beat || 0) * 0.7);
      if (pose === 'pull') { const k = Math.sin(this.t * 5) * 0.12; rot(P, 'upperArmL', 1, 0, 0, k); rot(P, 'upperArmR', 1, 0, 0, k); rot(P, 'spine', 1, 0, 0, k * 0.4); }
      if (pose === 'brace') rot(P, 'chest', 0, 1, 0, Math.sin(this.t * 9) * 0.03);
      if (pose === 'tend') rot(P, 'foreArmR', 1, 0, 0, Math.sin(this.t * 4) * 0.15);
      if (UPPER_ONLY.has(pose)) { lib.sample('idle', this.t, TMP); TMP.blend(P, 1, UPPER); P.copy(TMP); }
    } else lib.sample(pose, this.t, P);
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
    if (this.def.expr) {
      this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 3.5;
      const want = FACE[s.face], inf = this.mesh.morphTargetInfluences;
      this.mouth = damp(this.mouth, s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(this.t * 17) * Math.sin(this.t * 7.3))) : 0, 25, dt);
      inf[0] = taken ? 0 : this.blink < 0 ? 1 : pose === 'lie' && s.asleep ? 1 : 0;
      inf[1] = clamp(this.mouth, 0, 1) * 0.8;
      for (let i = 2; i < 5; i++) inf[i] = this.face[i] = damp(this.face[i], i === want ? 0.8 : 0, 6, dt);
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
    const wag = Math.sin(t * (this.def.name === 'cat' ? 2 : 11)) * 0.4;
    for (let i = 0; i < 3; i++) this.R('tail' + i, i ? 0 : -0.3, wag);
    this.R('jaw', s.talk ? 0.3 * Math.abs(Math.sin(t * 14)) : 0.05);
  }
  centaur(dt, s) {
    const t = this.t, fly = this.flyW = this.init ? damp(this.flyW, s.fly ? 1 : 0, 3, dt) : s.fly ? 1 : 0;
    const bob = this.gait(dt, 0.35 * (1 - fly), 0.45);
    const fl = t * (s.flap || 4.2), beat = Math.sin(fl);
    this.bones[0].position.y = this.hip + bob * 0.04 - beat * 0.08 * fly;
    if (fly > 0.01) for (const S of 'LR') { this.R('F' + S + '0', -0.9 * fly); this.R('F' + S + '1', 0.3 * fly); this.R('F' + S + '2', 1.9 * fly); this.R('B' + S + '0', 0.7 * fly); this.R('B' + S + '1', 0.2 * fly); this.R('B' + S + '2', 0.3 * fly); }
    for (let i = 0; i < 3; i++) this.R('tail' + i, (i ? 0.1 : 0.9) * fly, Math.sin(t * 2 - i) * 0.15);
    this.R('tspine', 0.25 * fly + Math.sin(t * 1.5) * 0.02); this.R('tchest', -0.1 * fly);
    this.R('neck', -0.1 * fly, this.lookA * 0.5); this.R('head', -this.lookP + this.talkW * Math.sin(t * 4) * 0.05, this.lookA * 0.5);
    for (const [S, g] of [['L', 1], ['R', -1]]) {
      const gest = this.talkW * (0.5 + 0.3 * Math.sin(t * 2 + g));
      this.R('upperArm' + S, -gest * 0.5 - fly * 0.3, 0, g * (0.1 + gest * 0.4 + fly * 0.2)); this.R('foreArm' + S, -0.3 - gest * 0.8 - fly * 0.6);
      // folded back along the flanks on the ground, beating in flight
      const fold = 1 - fly, a0 = lerp(0.5, beat * 0.55 + 0.1, fly), a1 = lerp(-0.5, Math.sin(fl - 0.7) * 0.4, fly), a2 = lerp(-0.6, Math.sin(fl - 1.4) * 0.35, fly);
      this.R('wing0' + S, 0, g * fold * 1.15, g * a0); this.R('wing1' + S, 0, g * fold * 0.3, g * a1); this.R('wing2' + S, 0, g * fold * 0.2, g * a2);
    }
  }
  beast(dt, s) {
    const t = this.t, m = this.move; this.phase += dt * this.sp * 0.6; const p = this.phase * 6.283;
    const low = this.lowW = damp(this.lowW || 0, s.pose === 'kneel' || s.pose === 'sit' ? 1 : 0, 4, dt);
    this.bones[0].position.y = this.hip + Math.abs(Math.cos(p)) * 0.06 * m - low * 0.4;
    this.R('hips', 0, 0, Math.sin(p) * 0.05 * m);
    this.R('spine', 0.05 + low * 0.15 + Math.sin(t * 1.2) * 0.02); this.R('chest', Math.sin(t * 1.2 + 1) * 0.02 + this.talkW * 0.05);
    this.R('neck', 0.1, this.lookA * 0.5); this.R('head', -this.lookP + Math.sin(t * 3) * 0.04 * this.talkW, this.lookA * 0.5, Math.sin(t * 0.8) * 0.06);
    for (const [S, g] of [['L', 1], ['R', -1]]) {
      const a = Math.sin(p + (g > 0 ? 0 : 3.14));
      this.R('thigh' + S, -a * 0.4 * m - low * 0.9); this.R('shin' + S, Math.max(0, Math.cos(p + (g > 0 ? 0 : 3.14))) * 0.5 * m + low * 1.3); this.R('foot' + S, -low * 0.4);
      for (let i = 0; i < 2; i++) {
        const w = t * 1.3 + i * 2 + g, k = 0.3 + this.talkW;
        this.R(`arm${i}${S}`, a * 0.2 * m - Math.sin(w) * 0.15 * k - this.talkW * 0.2, 0, g * (0.05 + Math.sin(w * 0.7) * 0.1 * k));
        this.R(`fore${i}${S}`, -0.1 - Math.sin(w + 1) * 0.2 * k);
        this.R(`hand${i}${S}`, Math.sin(w * 2) * 0.15, Math.sin(w * 1.5) * 0.15);
        this.R(`fing${i}${S}`, Math.sin(t * 3 + i + g) * 0.25, Math.cos(t * 2.3 + i) * 0.2);
      }
    }
    for (let i = 0; i < 4; i++) this.R('crown' + i, Math.sin(t * 1.7 + i * 1.6) * 0.12, 0, Math.cos(t * 1.3 + i) * 0.12);
  }
  brain(dt, s) {
    const p = s.pulse ?? Math.pow(Math.max(0, Math.sin(this.t * 3.8)), 4);
    this.pulse = p; const c = this.bone('core'); c.scale.set(1 + p * 0.05, 1 + p * 0.07, 1 + p * 0.04);
    this.bones[0].position.y = Math.sin(this.t * 0.8) * 0.05;
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}
const TMP3 = new Pose(), Z = new THREE.Vector3(0, 0, 1);
