// Skinned figures driven by motion capture. Faces speak and act; hems and capes trail with movement.
// Model space: +y up, facing +z.
import * as THREE from './three.js';
import { pack, tex, forget } from './assets.js';
import { undelta, interleave } from '../pack.js';
import { clamp, lerp, damp, smooth } from '../util.js';
import { T as TUNE } from '../tuning.js';
import { SHAPES, visemes } from '../acting.js';
import { U, settings, scatter, BOUNCE, noiseTexture } from './materials.js';

const NB = 26;
export const LIB = { clips: null, B: {}, par: [] };
let UPPER, TMP, TMP2, TMP3;
// key: a soft light beside the camera that keeps faces readable while people talk
export const look = { rim: { value: new THREE.Color(0.1, 0.1, 0.12) }, fill: { value: new THREE.Color(0.05, 0.05, 0.05) }, key: { value: new THREE.Color(0, 0, 0) }, keyDir: { value: new THREE.Vector3(-0.55, 0.45, 0.7).normalize() }, weave: { value: null }, detail: true };

export async function loadClips() {
  if (LIB.clips) return;
  const [pk, weave] = await Promise.all([pack('anim.bin'), tex('tex/weave.webp', { srgb: false })]);
  if (LIB.clips) return;
  const m = pk.meta; look.weave.value = weave;
  LIB.q = Float32Array.from(pk.i16n(m.q), v => v / 32767);
  LIB.h = Float32Array.from(pk.i16n(m.h), v => v / 32767 * 4);
  LIB.par = m.par; LIB.names = m.bones;
  m.bones.forEach((b, i) => { LIB.B[b] = i; });
  UPPER = Float32Array.from(m.bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.6 : 1));
  TMP = newPose(); TMP2 = newPose(); TMP3 = newPose();
  LIB.clips = m.clips;
}

const bodies = new Map(), held = new Map();
let gen = 0;
// Let go of figures that have not been needed for a while. Returns their names.
export function trimBodies(keep, max) {
  gen++; const out = [];
  for (const n of keep) { const h = held.get(n); if (h) h.gen = gen; }
  for (const [n, h] of [...held].sort((a, b) => a[1].gen - b[1].gen)) {
    if (held.size <= max || h.gen === gen) break;
    const d = h.def; d.gone = true; d.g.dispose(); d.face?.tex.dispose();
    forget(`cast/${n}.bin`, `cast/${n}.webp`, `cast/${n}_n.webp`);
    held.delete(n); bodies.delete(n); out.push(n);
  }
  return out;
}

export function loadBody(name) {
  if (!bodies.has(name)) {
    const job = (async () => {
      await loadClips();
      const pk = await pack(`cast/${name}.bin`), m = pk.meta;
      const [map, nmap] = m.bare ? [null, null] : await Promise.all([tex(`cast/${name}.webp`, { repeat: false }), tex(`cast/${name}_n.webp`, { srgb: false, repeat: false })]);
      const g = new THREE.BufferGeometry();
      const p = undelta(pk.i16(m.p), 3), pos = new Float32Array(p.length);
      for (let i = 0; i < p.length; i++) pos[i] = p[i] / 32767 * m.sc;
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(interleave(pk.i8(m.nr), 3), 3, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(interleave(pk.u8(m.j), 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(interleave(pk.u8(m.w), 4), 4, true));
      let face = null, sways = false;
      if (m.bare) g.setAttribute('rm', new THREE.BufferAttribute(interleave(pk.u8(m.rm), 2), 2, true));
      else {
        g.setAttribute('uv', new THREE.BufferAttribute(undelta(pk.i16(m.uv), 2, Uint16Array).map(v => v * 8), 2, true));
        const mt = interleave(pk.u8(m.mt), 4); // roughness, surface class, sway, occlusion
        g.setAttribute('mt', new THREE.BufferAttribute(mt, 4, false));
        for (let i = 2; i < mt.length; i += 4) if (mt[i]) { sways = true; break; }
        if (m.shapes) face = faceShapes(pk, m, g);
      }
      const idx = undelta(pk.i16(m.i), 1, Uint16Array);
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.addGroup(0, m.op, 0);
      if (idx.length > m.op) g.addGroup(m.op, idx.length - m.op, 1);
      const def = { name, g, map, nmap, face, sways, dyed: !!m.dyed, extra: m.extra || [], J: Float32Array.from(m.J), leg: m.J[1], female: !!m.f, eye: m.eye, s: m.s || 1, bare: !!m.bare, hair: idx.length > m.op, makeMaterial: m.bare ? chromeMaterial : null };
      held.set(name, { def, gen });
      return def;
    })();
    job.catch(() => bodies.delete(name));
    bodies.set(name, job);
  }
  return bodies.get(name).then(def => { const h = held.get(name); if (h) h.gen = gen; return def; });
}

// Facial shapes live in a small table: one row per moving vertex, one texel per shape.
function faceShapes(pk, m, g) {
  const si = undelta(pk.i16(m.si), 1, Uint16Array), sd = pk.i8(m.sd), n = si.length, K = m.shapes.length;
  const data = new Uint8Array(n * K * 4), row = new Float32Array(m.n);
  for (let i = 0; i < n; i++) {
    row[si[i]] = i + 1;
    for (let k = 0; k < K; k++) for (let c = 0; c < 3; c++) data[(i * K + k) * 4 + c] = sd[(k * 3 + c) * n + i] + 128;
  }
  const t = new THREE.DataTexture(data, K, n); t.needsUpdate = true;
  g.setAttribute('frow', new THREE.BufferAttribute(row, 1));
  return { tex: t, K, at: Object.fromEntries(m.shapes.map((s, i) => [s, i])) };
}

const is = (c, k) => `(1. - step(.5, abs(${c} - ${k}.)))`;
function skinMaterial(def, u, hair) {
  const rich = settings.maps, fine = settings.detail && !hair; noiseTexture();
  const mat = new THREE.MeshStandardMaterial({ map: def.map, normalMap: rich && !hair ? def.nmap : null, roughness: 1, metalness: 1 });
  if (hair) { mat.alphaTest = 0.4; mat.side = THREE.DoubleSide; mat.alphaToCoverage = !!settings.msaa; }
  const K = def.face?.K || 0, sway = def.sways && !hair;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: look.rim, uFill: look.fill, uKey: look.key, uKeyD: look.keyDir, uBounce: U.uBounce, uSunV: U.uSunV, uNoise: U.uNoise, tWeave: look.weave, tAux: { value: def.nmap } });
    if (K) sh.uniforms.tFace = { value: def.face.tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 mt; varying vec4 vM; varying vec3 vBind; varying vec3 vBN;
      ${K ? `attribute float frow; uniform sampler2D tFace; uniform float uFace[${K}];` : ''}
      ${sway ? 'uniform vec4 uSway;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vM = vec4(mt.x / 255., mt.y, mt.z / 255., mt.w / 255.); vBind = position; vBN = normal;
      ${K ? `if (frow > .5) { int r = int(frow) - 1; for (int k = 0; k < ${K}; k++) if (uFace[k] != 0.) transformed += (texelFetch(tFace, ivec2(k, r), 0).xyz * 255. - 128.) * (uFace[k] * ${(0.04 / 127).toFixed(7)}); }` : ''}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
      ${sway ? `if (vM.z > 0.) { // loose cloth trails behind and stirs in the air
        float ph = uSway.w * 2.3 + position.x * 9. + position.z * 7.;
        vec3 air = vec3(sin(ph), 0., cos(ph * 1.3 + position.y * 5.)) * (.012 + length(uSway.xz) * .25);
        transformed += (uSway.xyz + air) * vM.z;
      }` : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vM; varying vec3 vBind; varying vec3 vBN;
      uniform vec4 uDye; uniform vec4 uFx; uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uBounce; uniform vec3 uSunV; uniform vec3 uKey; uniform vec3 uKeyD;
      uniform sampler2D uNoise; uniform sampler2D tWeave; uniform sampler2D tAux;
      ${fine ? '#define FINE' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 aux = texture2D(tAux, vMapUv).xyz;
        float cls = floor(vM.y + .5);
        // at the neck, cloth covers skin by a mask per texel
        float isDyed = ${is('cls', 11)}, neck = isDyed + ${is('cls', 12)}, cover = neck * smoothstep(.04, .96, aux.b);
        float rough0 = mix(vM.x, mix(.52, .88, cover), neck);
        float isSkin = ${is('cls', 6)} + neck - cover, isHair = ${is('cls', 7)}, isEye = ${is('cls', 8)} + ${is('cls', 10)}, isMetal = ${is('cls', 4)};
        float isLeath = ${is('cls', 2)}, isFur = ${is('cls', 3)}, isSilk = ${is('cls', 5)}, isCord = ${is('cls', 9)};
        float isWool = ${is('cls', 1)} + cover, isCloth = isWool + isCord + isFur;
        float onHead = step(vMapUv.x, .5) * step(.3334, vMapUv.y);
        float dyeM = ${def.dyed ? '(1. - onHead)' : '0.'};
        float gloss = mix(mix(aux.b, .4, dyeM), mix(vM.x, .3, cover), neck);
        float chrome = uFx.y, flesh = isSkin * (1. - chrome) * (1. - uFx.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uDye.rgb, max(aux.b * dyeM, isDyed * cover) * uDye.a) * uTint;
        float wv = .5, nearK = 1. - smoothstep(2.5, 9., length(vViewPosition));
        #ifdef FINE
        vec3 bw = pow(abs(normalize(vBN)), vec3(4.)); bw /= bw.x + bw.y + bw.z;
        float wsc = mix(mix(14., 8., isLeath), 6., isCord);
        vec3 w3 = texture2D(tWeave, vBind.zy * wsc).rgb * bw.x + texture2D(tWeave, vBind.xz * wsc).rgb * bw.y + texture2D(tWeave, vBind.xy * wsc).rgb * bw.z;
        wv = mix(mix(w3.r, w3.g, isLeath + isMetal + isFur), w3.b, isCord);
        float woven = (isWool * .6 + isCord * .8 + isLeath * .6 + isFur) * nearK;
        diffuseColor.rgb *= 1. + (wv - .5) * woven * .45;
        // dust gathers toward the feet
        float dust = (1. - smoothstep(.05, .5, vBind.y)) * (isCloth + isLeath) * smoothstep(.3, .7, texture2D(uNoise, vBind.xy * 3. + vBind.z).r);
        diffuseColor.rgb = mix(diffuseColor.rgb, min(vec3(.2, .17, .13), diffuseColor.rgb * 2.5 + .02), dust * .3);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.82,.86), chrome);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(rough0 + (.45 - gloss) * mix(.3, .4, isSkin) + (wv - .5) * .25 * (isLeath + isMetal), .16, chrome), .06, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(isMetal * .95, 1., chrome);')
      .replace('#include <normal_fragment_begin>', hair ? '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>' + (sway ? `
      { // cloth pulled taut between the legs is lit as it now lies, not as it hung
        vec3 gn = cross(dFdx(vViewPosition), dFdy(vViewPosition)); float gl2 = dot(gn, gn);
        if (vM.z > 0. && gl2 > 0.) { gn *= inversesqrt(gl2); if (dot(gn, vViewPosition) < 0.) gn = -gn;
          normal = normalize(mix(normal, gn, smoothstep(.85, .5, dot(normal, gn)) * smoothstep(0., .1, vM.z))); nonPerturbedNormal = normal; }
      }` : ''))
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP
        vec3 mapN = vec3(aux.xy*2.-1., 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif
        #ifdef FINE
        { // relief of the weave, from its slope across the screen
          vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
          float hx = dFdx(wv), hy = dFdy(wv);
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
          vec3 grad = sign(det) * (hx * r1 + hy * r2);
          normal = normalize(abs(det) * normal - grad * woven * .0006);
        }
        #endif
        ${rich ? 'sssMask = flesh + isHair * .5;' : ''}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        { // cloth and hair throw back little sharp light
          float sp = mix(1. - isCloth * .6 - isHair * .65 - isSkin * .25, 1., chrome);
          material.specularColor *= sp; material.specularF90 *= mix(1. - isHair * .8 - isCloth * .7, 1., chrome);
        }`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + (rich ? (hair ? scatter('1.,.8,.6', 0.5, 0.5) : scatter('1.,.32,.18', 0.55, 0.35)) : ''))
      .replace('#include <aomap_fragment>', `${rich ? BOUNCE : ''}
        { float occ = vM.w;
          reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ * occ;
          reflectedLight.directDiffuse *= mix(1., occ, .5); reflectedLight.directSpecular *= mix(1., occ, .6);
          float sv = 1. - saturate(dot(normalize(normal + nonPerturbedNormal), normalize(vViewPosition)));
          vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          // the soft sheen of fibres at grazing angles, fainter on dark cloth
          vec3 fibre = mix(vec3(1.), min(material.diffuseColor * 3. + .25, vec3(1.)), isWool);
          reflectedLight.indirectDiffuse += (lit * 1.4 + uFill * .5 * fibre) * sv * sv * sv * (isCloth * .6 + isFur * .6 + isSilk * .8 + isHair * .5) * (1. - chrome);
        }`)
      .replace('#include <opaque_fragment>', `{
        vec3 V = normalize(vViewPosition);
        float nv = saturate(dot(normal, V)), occ = vM.w;
        outgoingLight += diffuseColor.rgb * uFill * (.4 + .6*nv) * (1.-metalnessFactor) * occ;
        float kl = saturate(dot(normal, uKeyD) * .65 + .35);
        outgoingLight += diffuseColor.rgb * uKey * kl * kl * (1. - metalnessFactor * .6) * occ * mix(vec3(1.), vec3(1.06, .98, .94), isSkin);
        outgoingLight += uKey * isEye * 6. * pow(saturate(dot(reflect(-uKeyD, normal), V)), 60.);
        float edgeL = pow(1. - saturate(dot(nonPerturbedNormal, V)), 3.) * (1. - isHair * .6) * occ;
        outgoingLight += uRim * edgeL * (.5 + .5*normal.y) * .8;
        ${rich ? 'outgoingLight += uRim * edgeL * saturate(dot(normal, uSunV) + .3) * (.3 + diffuseColor.rgb);' : ''}
        outgoingLight += vec3(1.,.85,.7) * uFx.x * (.4 + 1.2 * (1. - nv));
        if (uFx.z > 0.) { // hologram
          float scan = .65 + .35*sin(gl_FragCoord.y*1.3 + uFx.w*6.);
          vec3 h = vec3(.25,.6,1.) * (.25 + 1.6*pow(1.-nv,2.) + dot(diffuseColor.rgb, vec3(.33))*1.5) * scan;
          outgoingLight = mix(outgoingLight, h, uFx.z);
        }
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `skin${hair ? 'h' : ''}${rich ? 'r' : ''}${fine ? 'f' : ''}${K}${sway ? 's' : ''}${def.dyed ? 'd' : ''}`;
  return mat;
}

function chromeMaterial(u) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xd8dce4, roughness: 1, metalness: 1, envMapIntensity: 1.8 });
  mat.onBeforeCompile = sh => {
    noiseTexture();
    Object.assign(sh.uniforms, u, { uRim: look.rim, uNoise: U.uNoise });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRM; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm; vO = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; varying vec3 vO; uniform vec4 uFx; uniform vec3 uRim; uniform sampler2D uNoise;')
      .replace('#include <roughnessmap_fragment>', 'float smudge = texture2D(uNoise, vO.xy * 1.7 + vO.z).r; float roughnessFactor = max(vRM.x + (smudge - .4) * .14, .08); if (vRM.x > .4) diffuseColor.rgb *= .12;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <opaque_fragment>', `{ float nv = saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += (uRim*2. + .04) * pow(1.-nv, 3.) + vec3(1.) * uFx.x;
        if (vRM.y < .1) outgoingLight = vec3(5., .12, .04) * (.8 + .2*sin(uFx.w*3.)); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'shrike';
  return mat;
}

// ------------------------------------------------------------------ poses
const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : clamp(t / c.d, 0, 1);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3;
  for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
  return out;
}
function blend(d, s, w, mask) {
  if (w <= 0.001) return d;
  const a = d.q, b = s.q;
  for (let i = 0; i < NB; i++) {
    const k = mask ? w * mask[i] : w; if (k <= 0.001) continue;
    const o = i * 4, sg = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -1 : 1;
    const x = a[o] + (b[o] * sg - a[o]) * k, y = a[o + 1] + (b[o + 1] * sg - a[o + 1]) * k, z = a[o + 2] + (b[o + 2] * sg - a[o + 2]) * k, ww = a[o + 3] + (b[o + 3] * sg - a[o + 3]) * k;
    const l = 1 / (Math.hypot(x, y, z, ww) || 1); a[o] = x * l; a[o + 1] = y * l; a[o + 2] = z * l; a[o + 3] = ww * l;
  }
  if (!mask) for (let k = 0; k < 3; k++) d.h[k] += (s.h[k] - d.h[k]) * w;
  return d;
}
// Post-multiply a rotation about a local axis.
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = LIB.B[bone] * 4;
  const bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx;
  q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);
export const clipLength = n => LIB.clips?.[n]?.d ?? 1;
const EU = new THREE.Euler(), QQ = new THREE.Quaternion();
function set(P, bone, x, y = 0, z = 0, order = 'YXZ') { QQ.setFromEuler(EU.set(x, y, z, order)); QQ.toArray(P.q, LIB.B[bone] * 4); }
// An arm set outright: `down` lowers it from the T, `fwd` swings it forward, `bend` folds the elbow.
function arm(P, s, down, fwd, bend, twist = 0, curl = 0.5) {
  const g = s === 'L' ? 1 : -1;
  set(P, 'clav' + s, 0); set(P, 'ua' + s, twist, -g * fwd, -g * down, 'YZX'); set(P, 'fa' + s, 0, -g * bend, 0); set(P, 'hand' + s, 0, 0, -g * 0.2);
  set(P, 'fing' + s, 0, 0, -g * curl); set(P, 'fing2' + s, 0, 0, -g * curl);
}
// The Shrike at rest: hunched, arms held out and ready, claws flexing, head turning in sudden jerks.
function loom(P, t, k) {
  const br = Math.sin(t * 1.3), jerk = Math.floor(t / 2.3), snap = smooth(clamp((t / 2.3 - jerk) * 8, 0, 1));
  const h = i => Math.sin(i * 12.9898) * 0.5;
  rx(P, 'spine', 0.14); rx(P, 'chest', 0.14 + br * 0.025); rx(P, 'neck', -0.16); rx(P, 'head', -0.08);
  ry(P, 'head', lerp(h(jerk), h(jerk + 1), snap) * 0.7); rz(P, 'head', lerp(h(jerk + 7), h(jerk + 8), snap) * 0.5);
  for (const [s, o] of [['L', 0], ['R', 1.7]]) {
    const w = Math.sin(t * 0.9 + o), f = 0.35 + 0.3 * Math.sin(t * 2.1 + o);
    arm(P, s, 1.05 - k * 0.4 + w * 0.05, 0.45 + k * 0.4 + w * 0.06, 0.95 + k * 0.3 + br * 0.08, 0.6, f);
  }
}

const LIPS = ['aa', 'oo', 'ee', 'ff'];

// ------------------------------------------------------------------ figure
export class Figure {
  // o: { dye, tint, scale, chrome, holo, idle, carry, prop, width }
  constructor(def, o = {}) {
    this.def = def; this.o = o;
    this.u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uFx: { value: new THREE.Vector4(0, o.chrome ? 1 : 0, o.holo ? 1 : 0, 0) }, uTint: { value: new THREE.Color(o.tint ?? 0xffffff) }, uSway: { value: new THREE.Vector4() } };
    if (o.dye !== undefined) { const c = new THREE.Color(o.dye).multiplyScalar(3.2); this.u.uDye.value.set(c.r, c.g, c.b, 1); }
    const J = def.J;
    this.bones = LIB.names.map((n, i) => {
      const b = new THREE.Bone(); b.name = n; const p = LIB.par[i];
      b.position.set(J[i * 3] - (p < 0 ? 0 : J[p * 3]), J[i * 3 + 1] - (p < 0 ? 0 : J[p * 3 + 1]), J[i * 3 + 2] - (p < 0 ? 0 : J[p * 3 + 2]));
      return b;
    });
    this.bones.forEach((b, i) => { if (LIB.par[i] >= 0) this.bones[LIB.par[i]].add(b); });
    this.extra = {};
    const at = i => (i < NB ? [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]] : def.extra[i - NB].slice(2));
    for (const [n, p, x, y, z] of def.extra) { const b = new THREE.Bone(), q = at(p); b.position.set(x - q[0], y - q[1], z - q[2]); this.bones[p].add(b); this.bones.push(b); this.extra[n] = b; }
    if (def.face) {
      this.u.uFace = { value: new Float32Array(def.face.K) };
      this.open = 0; this.stress = 0; this.blinkT = 1 + Math.random() * TUNE.blinkEveryS;
      this.feel = {}; this.lips = {}; this.tone = [0, 0, 0]; this.gaze = 0; this.gazeTo = 0; this.gazeT = 0;
    }
    this.mats = def.makeMaterial ? [def.makeMaterial(this.u)] : [skinMaterial(def, this.u, false)];
    if (def.hair) this.mats.push(skinMaterial(def, this.u, true));
    const mesh = this.mesh = new THREE.SkinnedMesh(def.g, def.hair ? this.mats : this.mats[0]);
    mesh.add(this.bones[0]);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = !o.holo; mesh.receiveShadow = false;
    this.root = new THREE.Group(); this.root.add(mesh);
    this.scale = def.s * (o.scale || 1);
    const w = o.width || 1;
    mesh.scale.set(this.scale * w, this.scale, this.scale * w);
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.t = Math.random() * 5; this.phase = Math.random(); this.sp = 0; this.move = 0; this.guard = 0; this.talkW = 0; this.aimW = 0;
    this.state = ''; this.fade = 1; this.fadeT = 0.15; this.init = false; this.lookA = 0; this.lookP = 0; this.flash = 0; this.flinch = 0; this.lean = 0;
    this.idle = o.idle ? this.clipFor(o.idle) : def.female ? 'idleF' : 'idle';
    this.alt = Math.random() < 0.5; this.gesture = this.clipFor(this.alt ? 'say2' : 'say'); this.was = null; this.swap = 1;
    this.hear = null; this.hearW = 0; this.loomW = 0; this.drift = new THREE.Vector3(); this.last = null; this.lastYaw = 0;
    this.height = (def.eye[1] + 0.12) * this.scale;
  }
  clipFor(n) { return this.def.female && LIB.clips[n + 'F'] ? n + 'F' : LIB.clips[n] ? n : 'talk'; }
  bone(n) { return this.bones[LIB.B[n]]; }
  hit(k = 1) { this.flash = k; this.flinch = 1; }
  attach(n, obj, x = 0, y = 0, z = 0) { obj.position.set(x, y, z); this.bone(n).add(obj); return obj; }
  worldOf(n, out) { return this.bone(n).getWorldPosition(out); }

  loco(P, dt, s) {
    const C = LIB.clips, F = this.def.female, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.def.leg * this.scale);
    const walk = C[this.o.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = walk, k;
    if (v > run.v) { a = run; b = C.sprint; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.6); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else { b = jog; k = clamp((v - walk.v * 1.3) / (jog.v * 0.9 - walk.v * 1.3), 0, 1); }
    this.phase += (s.back ? -1 : 1) * dt * Math.min(v, 11) / lerp(a.v * a.d, b.v * b.d, k);
    sample(C[this.idle], this.t, P);
    // listening, then speaking, each in the manner of the moment
    const mood = s.mood;
    if (s.hear) { const c = this.clipFor(mood?.hear || 'listen'); if (!this.hear || this.hearW < 0.05 || c !== this.hear) { if (this.hear && c !== this.hear && this.hearW > 0.3) this.crossfade(0.5); this.hear = c; } }
    this.hearW = damp(this.hearW, s.hear && !s.talk ? 1 : 0, 3, dt);
    if (this.hearW > 0.01 && this.hear) blend(P, sample(C[this.hear], this.t, TMP), this.hearW * 0.85);
    if (s.talk) {
      const g = this.clipFor(!mood || mood.say === 'say' ? (this.alt ? 'say2' : 'say') : mood.say);
      if (g !== this.gesture) { this.was = this.talkW > 0.05 ? this.gesture : null; this.swap = this.was ? 0 : 1; this.gesture = g; }
    }
    this.talkW = damp(this.talkW, s.talk ? 1 : 0, 4, dt);
    if (this.talkW > 0.01) {
      sample(C[this.gesture], this.t, TMP);
      if (this.swap < 1) { this.swap = Math.min(1, this.swap + dt * 2.5); blend(TMP, sample(C[this.was], this.t, TMP3), 1 - smooth(this.swap)); }
      blend(P, TMP, this.talkW * (s.still ? 0.3 : 0.9));
    }
    this.guard = damp(this.guard, s.combat ? 1 : 0, 8, dt);
    if (this.guard > 0.01) blend(P, sample(C[this.o.guard || 'guard'], this.t, TMP), this.guard);
    this.move = this.init ? damp(this.move, clamp((sp - 0.1) / 0.6, 0, 1), 14, dt) : clamp((sp - 0.1) / 0.6, 0, 1);
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP);
      if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
    }
    if (s.crouch) { blend(P, sample(C.crouch, this.t, TMP), 1 - this.move * 0.55); }
    this.aimW = damp(this.aimW, s.aim ? 1 : 0, 14, dt);
    if (this.o.gun) blend(P, sample(C.gun, this.t, TMP), 0.85, UPPER);
    if (this.aimW > 0.01) blend(P, sample(C.aim, 0, TMP), this.aimW, UPPER);
    if (this.def.bare) { TMP.q.set(P.q); TMP.h.set(P.h); loom(TMP, this.t, s.menace || 0); blend(P, TMP, 1 - this.move * 0.6); }
  }
  crossfade(t) { if (this.init) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = 0; this.fadeT = t; } }

  // Lips follow the recording; without one they move to a made-up rhythm. The face wears the feeling of the line.
  face(dt, s) {
    let want = s.mouth; const tone = this.tone;
    if (want === undefined) {
      want = s.talk ? Math.max(0, Math.sin(this.t * 13) * 0.5 + Math.sin(this.t * 7.3) * 0.4) * (Math.sin(this.t * 1.7) > -0.5 ? 0.8 : 0) : 0;
      tone[0] = Math.max(0, Math.sin(this.t * 5.1)); tone[1] = Math.max(0, Math.sin(this.t * 3.7 + 2)); tone[2] = 0;
    } else for (let i = 0; i < 3; i++) tone[i] = damp(tone[i], s.tone ? s.tone[i] : 0, 25, dt);
    const down = s.act === 'down';
    if (down) want = 0;
    const mood = down ? null : s.mood;
    want *= mood ? mood.open : 1;
    this.open = damp(this.open, want, want > this.open ? 36 : 26, dt);
    this.stress = damp(this.stress, want, 5, dt);
    this.blinkT -= dt;
    if (this.blinkT < -TUNE.blinkS) this.blinkT = TUNE.blinkEveryS * (0.5 + Math.random());
    const shut = down ? 1 : this.blinkT < 0 ? Math.sin(-this.blinkT / TUNE.blinkS * Math.PI) : 0;
    const W = this.u.uFace.value, S = this.def.face.at, k = (mood ? mood.k : 0) * (s.feelK ?? 1) * TUNE.feelK;
    const hurt = s.act === 'hurt' ? 1 : s.combat ? 0.45 : 0;
    for (const n of SHAPES) {
      let v = (mood?.face[n] || 0) * k;
      if (n === 'frown') v = Math.max(v, hurt); if (n === 'sneer' && s.act === 'hurt') v = 0.6;
      this.feel[n] = damp(this.feel[n] || 0, Math.min(1.1, v), n === 'frown' && hurt === 1 ? 20 : TUNE.feelPerS, dt);
      W[S[n]] = this.feel[n] < 0.01 ? 0 : this.feel[n];
    }
    W[S.blink] = Math.max(shut, this.feel.blink);
    // a stressed syllable lifts the brows
    W[S.wide] = Math.min(1.2, W[S.wide] + Math.max(0, this.open - this.stress) * 0.5 * (1 - this.feel.frown));
    const L = visemes(this.open * TUNE.mouthK, tone, this.lips);
    for (const n of LIPS) W[S[n]] = L[n] < 0.01 ? 0 : L[n];
    // eyes dart a little, and lead the head when it turns
    this.gazeT -= dt; if (this.gazeT < 0) { this.gazeT = 0.6 + Math.random() * 2.2; this.gazeTo = (Math.random() - 0.5) * 0.5; }
    this.gaze = damp(this.gaze, down ? 0 : clamp(this.gazeTo + ((s.look || 0) - this.lookA) * 3, -1, 1), 18, dt);
    W[S.gaze] = this.gaze;
  }

  // s: { speed, act, actT, lead, clip, clipT, wind, combat, talk, hear, mood, aim, look, crouch, key, mouth, tone, far }
  update(dt, s) {
    const C = LIB.clips, P = this.tgt;
    this.t += dt;
    let key = 'loco', fadeT = 0.16;
    const T = s.actT || 0;
    if (s.clip) { key = 'c:' + s.clip; fadeT = s.fade ?? 0.2; sample(C[s.clip], s.clipT ?? this.t, P); }
    else if (s.act === 'strike') {
      const c = C[s.move] || C.cross, h = c.h ?? c.d * 0.4, lead = s.lead ?? 0.08, t0 = Math.max(0, h - 0.2);
      key = 's' + (s.key ?? 0); fadeT = 0.05;
      sample(c, T < lead ? lerp(t0, h, T / lead) : h + (T - lead) * (s.rate || 1.3), P);
    } else if (s.act === 'wind') {
      const c = C[s.move] || C.cross, h = c.h ?? c.d * 0.4, p = clamp(T / (s.wind || 0.5), 0, 1), hold = Math.max(0.02, h - Math.min(0.16, h * 0.6));
      key = 'w' + (s.key ?? 0); fadeT = 0.12;
      sample(c, p < 0.85 ? lerp(0, hold, smooth(p / 0.6)) : lerp(hold, h, (p - 0.85) / 0.15), P);
    } else if (s.act === 'follow') {
      const c = C[s.move] || C.cross; key = 'f' + (s.key ?? 0); fadeT = 0.04; sample(c, (c.h ?? c.d * 0.4) + T, P);
    } else if (s.act === 'roll') { key = 'roll'; fadeT = 0.05; sample(C.roll, 0.12 + T * 2.4, P); }
    else if (s.act === 'hurt') { key = 'h' + (s.key ?? 0); fadeT = 0.05; sample((s.key || 0) % 2 ? C.hit : C.hit2, T * 1.1, P); }
    else if (s.act === 'down') { key = 'down'; fadeT = 0.08; sample(s.slow ? C.die : C.knock, s.slow ? 0.2 + T * 1.2 : 0.05 + T * 1.1, P); }
    else if (s.act === 'shoot') { key = 'shoot'; fadeT = 0.04; this.loco(P, dt, s); blend(P, sample(C.shoot, T * 1.5, TMP), 0.8, UPPER); }
    else if (s.act === 'use') { key = 'use'; fadeT = 0.15; sample(C.reach, 0.2 + T, P); }
    else if (s.act === 'stun') { key = 'stun'; fadeT = 0.1; sample(C.stun, this.t * 1.4, P); rx(P, 'spine', 0.2); }
    else if (s.act === 'air') { key = 'air'; fadeT = 0.1; sample(C.jump, 0.15 + T, P); }
    else this.loco(P, dt, s);

    if (this.flinch > 0.01) { rx(P, 'chest', -0.18 * this.flinch); rx(P, 'head', -0.2 * this.flinch); this.flinch = damp(this.flinch, 0, 10, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(((s.speed || 0) - this.sp) * 0.04, -0.1, 0.14) + (s.lean || 0) : 0, 8, dt);
    rx(P, 'spine', this.lean);
    this.lookA = damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 5, dt);
    if (Math.abs(this.lookA) > 0.01) { ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); }
    const pitch = (s.mood && key === 'loco' ? s.mood.pitch * s.mood.k * (s.feelK ?? 1) : 0) + (s.pitch || 0);
    this.lookP = damp(this.lookP, pitch, 3, dt);
    if (Math.abs(this.lookP) > 0.005) rx(P, 'head', this.lookP);
    if (this.feel) {
      if (!s.far) this.face(dt, s);
      if (this.stress > 0.01 && key === 'loco') { rx(P, 'head', (this.open - this.stress) * TUNE.nodRad); rz(P, 'head', Math.sin(this.t * 1.3) * this.stress * TUNE.nodRad); }
    }
    if (s.over) s.over(P, { rx, ry, rz });

    if (key !== this.state) { if (this.init) { this.from.q.set(this.cur.q); this.from.h.set(this.cur.h); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    this.fade = this.init ? Math.min(1, this.fade + dt / this.fadeT) : 1; this.init = true;
    this.cur.q.set(P.q); this.cur.h.set(P.h);
    if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade));
    const q = this.cur.q, h = this.cur.h, L = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[0].position.set(h[0] * L, h[1] * L, h[2] * L + this.def.J[2]);
    if (this.extra.loL) this.lowerArms(dt, s);
    if (this.def.sways && dt > 0) this.trail(dt);
    this.flash = Math.max(0, this.flash - dt * 8);
    this.u.uFx.value.x = this.flash * 0.16; this.u.uFx.value.w = this.t;
  }
  // The Shrike's second pair of arms moves against the first.
  lowerArms(dt, s) {
    const X = this.extra, t = this.t, hit = s.act === 'strike' || s.act === 'follow' ? Math.sin(clamp((s.actT || 0) / 0.5, 0, 1) * Math.PI) : 0;
    this.loomW = damp(this.loomW, Math.max(hit, (s.menace || 0) * 0.6), 10, dt);
    for (const [n, g, o] of [['L', 1, 0], ['R', -1, 2.1]]) {
      const w = Math.sin(t * 1.1 + o), k = this.loomW;
      X['lo' + n].rotation.set(-0.15 - k * 0.7 + w * 0.08, 0, g * (0.1 + k * 0.5 + w * 0.06));
      X['lf' + n].rotation.set(-0.2 - k * 0.3 + Math.sin(t * 1.7 + o) * 0.12, g * (0.25 - k * 0.4), 0);
    }
  }
  // Loose cloth lags behind the body's motion and turning.
  trail(dt) {
    const p = this.root.position, yaw = this.root.rotation.y;
    if (!this.last) { this.last = p.clone(); this.lastYaw = yaw; }
    const vx = (p.x - this.last.x) / dt, vy = (p.y - this.last.y) / dt, vz = (p.z - this.last.z) / dt;
    let spin = yaw - this.lastYaw; spin = Math.atan2(Math.sin(spin), Math.cos(spin)) / dt;
    this.last.copy(p); this.lastYaw = yaw;
    const c = Math.cos(yaw), sn = Math.sin(yaw), far = Math.hypot(vx, vz) > 20;
    const lx = far ? 0 : vx * c - vz * sn, lz = far ? 0 : vx * sn + vz * c, K = TUNE.clothTrail;
    const d = this.drift;
    d.x = damp(d.x, clamp(-lx * K - spin * 0.01, -0.15, 0.15), 5, dt); d.z = damp(d.z, clamp(-lz * K, -0.22, 0.12), 5, dt);
    d.y = damp(d.y, clamp(Math.abs(lz) * K * 0.25 - (far ? 0 : vy) * K, -0.05, 0.1), 5, dt);
    this.u.uSway.value.set(d.x, d.y, d.z, this.t);
  }
  dispose() { this.root.removeFromParent(); this.mats.forEach(m => m.dispose()); this.mesh.skeleton.dispose(); }
}

// Two-bone reach: place a hand at a point in the figure's own space.
const A_ = new THREE.Vector3(), B_ = new THREE.Vector3(), C_ = new THREE.Vector3(), T_ = new THREE.Vector3(), E_ = new THREE.Vector3(), D_ = new THREE.Vector3(), N_ = new THREE.Vector3();
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion();
function aimBone(bone, from, to) {
  Q1.setFromUnitVectors(from.normalize(), to.normalize());
  bone.getWorldQuaternion(Q2); bone.parent.getWorldQuaternion(Q3);
  bone.quaternion.copy(Q3.invert().multiply(Q1.multiply(Q2)));
  bone.updateMatrixWorld(true);
}
Figure.prototype.reach = function (side, x, y, z, px = 0, py = -1, pz = -0.3) {
  const ua = this.bone('ua' + side), fa = this.bone('fa' + side), hd = this.bone('hand' + side);
  this.root.updateMatrixWorld(true);
  ua.getWorldPosition(A_); fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  const l1 = A_.distanceTo(B_), l2 = B_.distanceTo(C_);
  this.root.localToWorld(T_.set(x, y, z));
  D_.subVectors(T_, A_); const d = clamp(D_.length(), 0.05, (l1 + l2) * 0.995); D_.normalize();
  // elbow bends toward the pole
  this.root.localToWorld(N_.set(px, py, pz)).sub(this.root.getWorldPosition(E_)).normalize();
  N_.addScaledVector(D_, -N_.dot(D_)).normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  E_.copy(A_).addScaledVector(D_, a).addScaledVector(N_, h);
  aimBone(ua, B_.sub(A_), N_.subVectors(E_, A_));
  fa.getWorldPosition(B_); hd.getWorldPosition(C_);
  aimBone(fa, C_.sub(B_), T_.copy(A_).addScaledVector(D_, d).sub(B_));
};
