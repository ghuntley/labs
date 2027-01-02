// Skinned people with expressive faces. Bodies, faces and motion come from Microsoft Rocketbox
// by way of tests/project-hail-mary/art/cast. The face and gaze logic is adapted from games/electric-sheep.
import * as THREE from 'three';
import { castPack, tex, cached, evict } from './assets.js';
import { patch, pars } from './atmos.js';
import { smooth, lids, lashes, grip } from './smooth.js';
import { insignia, insigniaFrame, INSIGNIA_PARS, BLANK_INS } from './insignia.js';
import { damp, clamp } from '../util.js';
import { track, mouth, SHAPES, loadLips } from './lips.js';
import { poreTex, SKIN_GLSL, HAIR_GLSL } from './flesh.js';
import { loadGrooms, growHair, Hair } from './cast-hair.js';

const NB = 22;
export const B = { pelvis: 0, spine: 1, spine1: 2, chest: 3, neck: 4, head: 5, lClav: 6, lArm: 7, lFore: 8, lHand: 9, rClav: 10, rArm: 11, rFore: 12, rHand: 13, lThigh: 14, lCalf: 15, lFoot: 16, lToe: 17, rThigh: 18, rCalf: 19, rFoot: 20, rToe: 21 };
export const light = { uRim: { value: new THREE.Color(0.3, 0.35, 0.45) }, uFill: { value: new THREE.Color(0.05, 0.05, 0.05) } };

let CLIPS = null, FAB = null, detail = { smooth: true };
export const setCastDetail = o => { detail = { ...detail, ...o }; };
export async function loadPeople() { [CLIPS, FAB] = await Promise.all([castPack('cast/clips.bin'), tex('fabric.webp', { srgb: false }), loadLips(), detail.smooth ? loadGrooms() : null]); }
export const clipInfo = (sex, name) => CLIPS?.clips[`${sex}_${name}`];

const used = new Map(); let uses = 0;
export function trimCast(keep, most = 7) {
  const old = [...used].filter(([id]) => !keep.includes(id)).sort((a, b) => a[1] - b[1]);
  for (const [id] of old.slice(0, Math.max(0, used.size - most))) { used.delete(id); evict('cast:' + id); evict(`cast/${id}.bin`); evict(`cast/${id}_`); }
}

export function loadCast(id) {
  used.set(id, ++uses);
  return cached('cast:' + id, async () => {
    const m = await castPack(`cast/${id}.bin`);
    const has = k => m.parts.some(p => p[0] === k), H = m.head || id, Bd = m.body || id;
    const t = (n, s, srgb = true) => tex(`cast/${n}_${s}.webp`, { srgb, repeat: false });
    const [h, hn, hm, b, bn, a, c] = await Promise.all([t(H, 'h'), t(H, 'hn', false), t(H, 'hm', false), t(Bd, 'b', !m.suit), t(Bd, 'bn', false), has('hair') ? t(H, 'a') : null, m.suit ? t(Bd, 'c') : null]);
    const nv = m.pos.length / 3, pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    for (let i = 0; i < nv * 3; i++) { const k = i % 3; pos[i] = m.lo[k] + m.pos[i] / 65535 * (m.hi[k] - m.lo[k]); nrm[i] = m.nrm[i] / 127; }
    for (let i = 0; i < nv * 2; i++) uv[i] = m.uv[i] / 65535;
    const restP = m.rest.map(r => new THREE.Vector3(r[0], r[1], r[2]));
    const restInv = m.rest.map(r => new THREE.Quaternion(r[3], r[4], r[5], r[6]).normalize().invert());
    const [x, k, kn, g, gn] = await Promise.all([has('extra') ? t(Bd, 'x') : null, has('chest') ? t(Bd, 'k') : null, has('chest') ? t(Bd, 'kn', false) : null, has('cloth') ? t(Bd, 'g') : null, has('cloth') ? t(Bd, 'gn', false) : null]);
    const d = { id, m, nv, pos, nrm, uv, tex: { h, hn, hm, b, bn, a, c, k, kn, g, gn, x }, restP, restInv, shape: Object.fromEntries(m.shapes.map(([n, s, c]) => [n, [s, c]])) };
    d.lids = lids(d);
    if (detail.smooth) growHair(d, detail.hair ?? 1);
    const out = lashes(detail.smooth ? smooth(d) : d); out.hair = d.hair; return out;
  });
}

// ------------------------------------------------------------------ materials
const VS = 'attribute vec2 aM; varying vec2 vM; varying vec3 vRest;\n';
const FS = 'varying vec2 vM; varying vec3 vRest; uniform vec3 uRim, uFill; uniform sampler2D tFab; uniform vec4 uTint;\nfloat lum3(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }\n';
const RIM = k => `{ float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  float side = 0.5 + 0.9 * saturate(dot(normal, uRimD) * 0.8 + 0.3);
  outgoingLight += (uRim * ${k.toFixed(2)} * pow(fr, 3.0) * side * (0.3 + 0.7 * diffuseColor.rgb) + uFill * diffuseColor.rgb) * gOcc; }\n`;
function common(sh, U, extra, rim) {
  Object.assign(sh.uniforms, light, U, { tFab: { value: FAB } });
  sh.vertexShader = VS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM; vRest = position;');
  pars(sh, FS + extra);
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', RIM(rim) + '#include <opaque_fragment>');
}
const tintU = t => ({ value: new THREE.Vector4(...(t ? [t[0], t[1], t[2], t[3] || 0] : [1, 1, 1, 0])) });

function skinMat(T, U) {
  return patch(new THREE.MeshStandardMaterial({ map: T.h, normalMap: T.hn, normalScale: new THREE.Vector2(1, 1), roughness: 0.6 }), 'pskin', sh => {
    common(sh, { ...U, tPore: { value: poreTex() } }, 'uniform sampler2D tMask, tPore; uniform vec4 uFace; uniform vec3 uEyeAt;\n' + SKIN_GLSL, 0.3);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 mk = texture2D(tMask, vMapUv).rgb; float skin = mk.g;
      vec4 pore = texture2D(tPore, vMapUv * 16.0), mottle = texture2D(tPore, vMapUv * 2.3);
      float nearK = 1.0 - smoothstep(0.8, 4.0, length(vViewPosition));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.66, 0.62), saturate(vM.x * uFace.x * skin) * 0.8);
      float sl = lum3(diffuseColor.rgb);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(sl), 0.06 * skin);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(sl) * vec3(0.95, 1.0, 1.08), uFace.y * skin * 0.5);
      diffuseColor.rgb *= uTint.rgb * mix(vec3(1.0), vec3(1.0 + (mottle.a - 0.5) * 0.08, 1.0 - (mottle.a - 0.5) * 0.06, 1.0 - (mottle.a - 0.5) * 0.06), skin);
      float sao = mix(mix(0.35, 1.0, vM.y), 0.85, mk.b);
      diffuseColor.rgb *= mix(vec3(0.72, 0.58, 0.55), vec3(1.0), sao);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(mix(0.6, mk.r * 0.92, skin), 0.36, uFace.z * skin) + (pore.b - 0.75) * 0.25 * nearK + (mottle.a - 0.5) * 0.08, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #if LOOK_TIER > 0
        normal = normalize(normal + (tbn * vec3(pore.rg - 0.5, 0.0)) * 0.35 * skin * nearK);
        #endif
        gSkin = skin; gG = nonPerturbedNormal; gCav = mix(1.0, 0.5 + 0.6 * pore.b, nearK * skin);
        vec3 rel = vRest - uEyeAt;
        gEar = skin * smoothstep(0.062, 0.075, abs(rel.x)) * smoothstep(0.06, 0.03, abs(rel.y + 0.01)) * step(rel.z, -0.04);
        gEar = max(gEar, skin * 0.5 * smoothstep(0.02, 0.008, abs(rel.x)) * step(0.03, rel.z));
        gCurve = saturate(length(fwidth(nonPerturbedNormal)) / max(length(fwidth(vViewPosition)), 1e-5) / 60.0);
        gOcc = mix(0.55, 1.0, sao);`)
      // teeth and tongue sit in shadow; lift them so an open mouth is not a black hole
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * mk.b * (0.1 + dot(outgoingLight, vec3(0.33)) * 1.2);\n#include <opaque_fragment>');
  }, { custom: true });
}

function clothMat(T, U, suit, kind = '') {
  const mat = new THREE.MeshStandardMaterial({ map: T.b, normalMap: T.bn, roughness: 0.8, side: kind === 'drape' ? THREE.DoubleSide : THREE.FrontSide });
  return patch(mat, suit ? 'psuit' : 'pcloth' + kind, sh => {
    common(sh, U, suit ? 'uniform sampler2D tOrig; uniform vec3 uSuit, uTrim, uSkin; uniform vec4 uSuitK, uSuitX; varying vec3 vRN;\n' + INSIGNIA_PARS : '', 0.5);
    if (suit) sh.vertexShader = 'varying vec3 vRN;\n' + sh.vertexShader.replace('vRest = position;', 'vRest = position; vRN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', suit ? `
      vec4 sm = texture2D(map, vMapUv); vec3 orig = texture2D(tOrig, vMapUv).rgb;
      vec3 fab = texture2D(tFab, vMapUv * 22.0).rgb; float wr = texture2D(tFab, vRest.xy * 1.7 + vRest.z).g;
      vec3 rn = normalize(vRN);
      float shade = 0.15 + 0.85 * sm.r * 1.6;
      vec3 cloth = uSuit * shade;
      cloth = mix(cloth, uTrim * shade, sm.b * uSuitK.x);
      // a stripe down the left leg
      float stripe = uSuitX.x * step(0.0, vRest.x) * step(vRest.y, uSuitX.w) * smoothstep(0.03, 0.026, abs(vRest.z - 0.01)) * smoothstep(0.2, 0.5, rn.x);
      cloth = mix(cloth, vec3(0.6, 0.03, 0.02) * shade, stripe);
      vec4 ins = insignia(vRest, rn);
      cloth = mix(cloth, ins.rgb * 0.85 * mix(1.0, shade, 0.6), ins.a);
      // soot and grime
      cloth = mix(cloth, vec3(0.05, 0.045, 0.04), uSuitX.y * smoothstep(0.35, 0.75, wr + (1.2 - vRest.y) * 0.1) * 0.7);
      // a bandage round the left forearm
      float band = uSuitK.y * smoothstep(-0.1, -0.08, vRest.x - uSuitK.w) * step(0.8, vRest.y);
      cloth = mix(cloth, vec3(0.8, 0.76, 0.68) * (0.8 + 0.2 * smoothstep(-0.6, 0.6, sin(vRest.x * 110.0 + vRest.y * 60.0))) * mix(1.0, shade, 0.4), band);
      float hand = step(0.4, abs(vRest.x));
      vec3 bare = mix(orig, uSkin * (0.35 + lum3(orig) * 1.3), hand);
      bare = mix(bare, uTrim * 0.7 * (0.7 + lum3(orig)), uSuitK.z * hand);
      float clothK = sm.g;
      diffuseColor.rgb = mix(bare, cloth, clothK);` : `#include <map_fragment>
      vec3 fab = texture2D(tFab, vMapUv * 18.0).rgb; float wr = texture2D(tFab, vRest.xy * 1.7 + vRest.z).g;
      float hand = ${kind === 'skin' ? 'smoothstep(0.03, 0.08, diffuseColor.r - diffuseColor.b)' : kind === 'drape' ? '0.0' : 'smoothstep(0.03, 0.08, diffuseColor.r - diffuseColor.b) * step(0.42, abs(vRest.x))'};
      float clothK = 1.0 - hand;
      vec3 cc = diffuseColor.rgb * uTint.rgb; cc = mix(cc, vec3(lum3(cc)), uTint.a);
      diffuseColor.rgb = mix(diffuseColor.rgb, cc, clothK);${kind === 'skin' ? ' diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum3(diffuseColor.rgb)), 0.08 * hand);' : ''}`)
      .replace('#include <color_fragment>', `
      vec3 cn = texture2D(normalMap, vMapUv).xyz;
      float ridge = saturate(length(cn.xy * 2.0 - 1.0) * 2.2) * clothK;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.12 + 0.006, ridge * 0.15 * (0.5 + wr));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.22, 0.19), (1.0 - smoothstep(0.05, 0.5, vRest.y + (wr - 0.5) * 0.4)) * 0.12 * clothK);
      diffuseColor.rgb *= mix(1.0, 0.95 + 0.1 * fab.b, clothK) * mix(0.7, 1.0, vM.y);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(cn.b + (wr - 0.5) * 0.1${suit ? ' - ins.a * 0.2' : ''}, 0.3, 1.0);`)
      .replace('#include <normal_fragment_maps>', `{ vec3 mapN = vec3(cn.xy * 2.0 - 1.0, 0.0); mapN.xy += (fab.rg - 0.5) * 0.3 * clothK; mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05));
        normal = normalize(tbn * mapN); gSSS = mix(vec3(0.5, 0.24, 0.16), vec3(${kind === 'drape' ? '0.3' : '0.15'}), clothK); gThin = ${kind === 'drape' ? '0.4' : kind === 'skin' ? '0.25' : '0.1'}; gOcc = mix(0.5, 1.0, vM.y); }`)
      // the soft sheen cloth shows at grazing angles
      .replace('#include <opaque_fragment>', `{ float sh = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * sh * sh * sh * 0.6 * clothK; }
        #include <opaque_fragment>`);
  }, { sss: true });
}

function hairMat(T, U, soft) {
  const m = new THREE.MeshStandardMaterial({ map: T.a, roughness: 0.55, side: THREE.DoubleSide, alphaTest: soft ? 0.04 : 0.45, transparent: soft, depthWrite: !soft });
  return patch(m, soft ? 'phair2' : 'phair', sh => {
    common(sh, { ...U, tPore: { value: poreTex() } }, 'uniform vec3 uSkull; uniform sampler2D tPore;\n' + HAIR_GLSL, 0.35);
    sh.vertexShader = 'uniform vec3 uSkull; varying vec3 vO; varying vec3 vDown;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      mat3 sk = mat3(modelViewMatrix) * mat3(skinMatrix);
      vO = normalize(sk * normalize(vec3(position.x, max(position.y - uSkull.y, -0.03) + 0.02, position.z - uSkull.z)));
      vDown = normalize(sk * vec3(0.0, -1.0, -0.35));`);
    sh.fragmentShader = 'varying vec3 vO, vDown;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      ${soft ? 'if (diffuseColor.a >= 0.45) discard; diffuseColor.a *= 1.8;' : ''}
      diffuseColor.rgb *= uTint.rgb;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal = normalize(mix(normal, normalize(vO), 0.8));
        gT = normalize(vDown - normal * dot(vDown, normal) + 1e-4);
        gJ = (texture2D(tPore, vMapUv * vec2(6.0, 1.5)).a - 0.5) * 0.3 + (lum3(diffuseColor.rgb) - 0.2) * 0.3;`);
  }, { custom: true });
}

let lashTex;
function lashMat() {
  if (!lashTex) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 26, 128, 6); g.strokeStyle = '#fff'; g.lineWidth = 1.3;
    for (let i = 0; i < 60; i++) { const x = 6 + i * 2; g.beginPath(); g.moveTo(x, 30); g.lineTo(x + (i - 30) * 0.3, 4 + ((i * 37) % 14)); g.stroke(); }
    lashTex = new THREE.CanvasTexture(c);
  }
  return new THREE.MeshBasicMaterial({ color: 0x0a0705, map: lashTex, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
}

function eyeMat(iris, L) {
  const U = { uIris: { value: iris }, uUp: { value: new THREE.Vector3(...L.up) }, uDn: { value: new THREE.Vector3(...L.dn) }, uSpan: { value: new THREE.Vector2(L.x0, L.x1) }, uHead: { value: new THREE.Matrix3() }, tPore: { value: poreTex() } };
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0 }), 'peye', sh => {
    Object.assign(sh.uniforms, U, light);
    sh.vertexShader = 'varying vec3 vL; varying vec3 vEyeV;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position; vEyeV = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - position;');
    pars(sh, 'varying vec3 vL, vEyeV; uniform vec3 uIris, uUp, uDn, uFill; uniform vec2 uSpan; uniform mat3 uHead; uniform sampler2D tPore;\n');
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
      vec3 ed = normalize(vL), ev = normalize(vEyeV); float front = step(0.0, ed.z);
      // the iris lies behind the cornea and shifts with the view
      vec2 q0 = ed.xy; float r0 = length(q0) / 0.45;
      vec2 q = q0 - ev.xy / max(ev.z, 0.3) * 0.07 * saturate(1.0 - r0 * r0); float r = length(q) / 0.45;
      float inI = (1.0 - smoothstep(0.93, 1.03, r0)) * front; float ang = atan(q.y, q.x);
      float fib = texture2D(tPore, vec2(ang * 1.9, r * 0.15)).a * 0.6 + (0.5 + 0.5 * sin(ang * 41.0 + sin(ang * 13.0) * 3.0) * sin(ang * 23.0 + r * 5.0)) * 0.4;
      vec3 iris = uIris * (0.45 + 1.1 * fib); iris = mix(iris, uIris * vec3(1.3, 1.1, 0.8), (1.0 - smoothstep(0.35, 0.65, r)) * 0.4);
      iris *= mix(1.0, 0.2, smoothstep(0.72, 1.0, r0)); iris *= smoothstep(0.3, 0.38, r); iris += 0.003;
      // light gathers on the far side of the iris
      iris *= 0.8 + 0.6 * saturate(-q.y / 0.42 + 0.2);
      vec3 h = normalize(uHead * ed); float corner = saturate(abs((h.x - (uSpan.x + uSpan.y) * 0.5) / ((uSpan.y - uSpan.x) * 0.5)));
      vec3 scl = mix(vec3(0.5, 0.46, 0.43), vec3(0.48, 0.27, 0.23), smoothstep(0.4, 1.05, corner) * 0.8);
      scl *= 0.94 + 0.1 * texture2D(tPore, ed.xy * 1.5).b;
      vec3 q3 = vec3(1.0, h.x, h.x * h.x);
      float occ = mix(0.3, 1.0, smoothstep(-0.02, 0.24, dot(uUp, q3) - h.y)) * mix(0.7, 1.0, smoothstep(-0.02, 0.08, h.y - dot(uDn, q3))) * mix(1.0, 0.55, smoothstep(0.5, 1.0, corner));
      diffuseColor.rgb = mix(scl, iris, inI) * occ;`)
      .replace('#include <opaque_fragment>', `{ vec3 v = normalize(vViewPosition);
        // a soft window of light caught in the wet surface, scaled by how bright the place is
        vec3 rf = reflect(-v, normal); vec2 w = rf.xy - vec2(-0.35, 0.3);
        float win = smoothstep(0.16, 0.08, max(abs(w.x), abs(w.y) * 1.3));
        float amb = dot(reflectedLight.indirectDiffuse + reflectedLight.directDiffuse, vec3(0.33)) / max(dot(diffuseColor.rgb, vec3(0.33)), 0.02);
        outgoingLight = outgoingLight * mix(0.6, 1.0, occ) + reflectedLight.indirectSpecular * 0.8 * occ + uFill * diffuseColor.rgb + vec3(win) * min(amb, 2.0) * 0.9 * occ; }
        #include <opaque_fragment>`);
  });
  m.userData.U = U; return m;
}

// ------------------------------------------------------------------ expressions
export const EXPR = {
  neutral: {}, calm: { smile: 0.12 }, warm: { smile: 0.55, cheek: 0.35, squint: 0.15 }, grin: { smile: 1, cheek: 0.7, squint: 0.3, jaw: 0.15 },
  smug: { smirk: 0.8, browOne: 0.6, squint: 0.25 }, cold: { press: 0.35, squint: 0.3, browDown: 0.2 }, wary: { squint: 0.45, browDown: 0.35, press: 0.3 },
  stern: { browDown: 0.6, press: 0.5, frown: 0.3 }, angry: { browDown: 1, sneer: 0.5, frown: 0.4, squint: 0.4, stretch: 0.2 },
  sad: { browUp: 1, frown: 0.7, press: 0.2 }, grief: { browUp: 1, frown: 1, squint: 0.6, cheek: 0.4, stretch: 0.3 },
  fear: { wide: 1, browUp: 0.9, browOut: 0.5, stretch: 0.6, jaw: 0.2 }, shock: { wide: 1, browOut: 1, browUp: 0.6, jaw: 0.55 },
  disgust: { sneer: 0.9, browDown: 0.6, squint: 0.6, frown: 0.6, cheek: 0.4 }, doubt: { browOne: 1, browDown: 0.25, press: 0.4, squint: 0.2 },
  tired: { squint: 0.35, blink: 0.3, frown: 0.3, browUp: 0.3 }, pain: { squint: 1, browDown: 0.8, sneer: 0.6, stretch: 0.7, cheek: 0.6 },
  awe: { wide: 0.7, browOut: 0.7, browUp: 0.4, jaw: 0.25, smile: 0.2 }, nervous: { browUp: 0.7, stretch: 0.35, wide: 0.3, press: 0.2 },
};
// Timing of the small movements that keep a face alive.
const ACT = { awayChance: 0.45, awayS: 0.9, nodS: 0.9, nodRad: 0.11, shakeRad: 0.16, accentRad: 0.05, glanceS: 2.5 };

// Hand-made poses: directions each limb points in, in body space (x to the figure's left, y up, z forward).
// Limbs are given for the left side and mirrored unless a right side is given.
const POSES = {
  // the neutral posture a body takes in weightlessness: hips and knees bent, arms drifting forward
  float: { base: 'idle', lift: 0, lean: 0.12, arm: [[0.45, -0.75, 0.4], [0.1, -0.35, 0.95]], rarm: [[0.5, -0.7, 0.3], [0.05, -0.2, 0.95]], leg: [[0.16, -0.8, 0.6], [0.04, -0.95, -0.35]], rleg: [[0.12, -0.92, 0.35], [0.06, -0.9, -0.5]], sway: 1, talk: 0.75, head: 0.1 },
  lie: { base: 'idle', lie: 1, arm: [[0.22, -1, -0.02], [-0.25, -1, 0.3]], rarm: [[0.2, -1, 0.0], [0.02, -1, 0.12]], leg: [[0.1, -1, 0.06], [0.04, -1, -0.06]], rleg: [[0.14, -1, 0.14], [-0.02, -1, -0.14]], splay: 0.5 },
  sitground: { base: 'idle', drop: 0.13, lean: 0.25, arm: [[0.2, -0.75, 0.6], [-0.1, -0.1, 1]], leg: [[0.25, 0.45, 0.85], [0.05, -0.95, 0.3]] },
  kneel: { base: 'idle', drop: 0.5, lean: 0.3, arm: [[0.15, -0.9, 0.35], [0, -0.7, 0.7]], leg: [[0.12, -0.85, 0.5], [0.02, -0.05, -1]] },
  grief: { base: 'sit', lean: 0.45, arm: [[0.25, -0.6, 0.75], [-0.45, 0.85, 0.25]], head: -0.4 },
  climb: { base: 'idle', lean: 0.1, arm: [[0.35, 0.6, 0.7], [0.1, 0.8, 0.6]], rarm: [[0.4, -0.2, 0.9], [0.1, 0.5, 0.85]], leg: [[0.15, -0.8, 0.55], [0.05, -0.95, -0.2]], rleg: [[0.12, -1, 0.05], [0.05, -0.95, -0.3]], sway: 0.6 },
};
// Gestures laid over whatever the body is doing: [upper arm, forearm] for the right arm (and left if both).
const GEST = {
  reach: { r: [[0.15, -0.15, 1], [0.0, 0.1, 1]], hold: 2.6 },
  fist: { r: [[0.2, -0.35, 0.9], [-0.1, 0.15, 1]], hold: 1.4, fist: 1 },
  thumbs: { r: [[0.25, -0.7, 0.65], [-0.1, 0.6, 0.8]], hold: 1.4, fist: 1 },
  wave: { r: [[0.8, 0.1, 0.3], [0.1, 1, 0.15]], hold: 1.8, wave: 1 },
  point: { r: [[0.2, 0.0, 1], [0.05, 0.1, 1]], hold: 1.6 },
  weep: { r: [[0.2, -0.5, 0.85], [-0.5, 0.85, 0.1]], both: 1, hold: 2.4 },
  cheer: { r: [[0.6, 0.75, 0.2], [0.3, 1, 0.1]], both: 1, hold: 1.4, fist: 1 },
  work: { r: [[0.2, -0.75, 0.6], [-0.15, 0.05, 1]], both: 1, hold: 2, wave: 0.3 },
  hold: { r: [[0.2, -0.85, 0.45], [-0.2, 0.1, 1]], both: 1, hold: 1e9 },
  cane: { r: [[0.25, -0.95, 0.2], [0.05, -0.8, 0.6]], hold: 1e9, fist: 1 },
  shrug: { r: [[0.35, -0.9, 0.2], [0.6, 0.3, 0.75]], both: 1, hold: 1.2 },
};

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
let eyeGeo;

export class Person {
  /** look: { suit, trim, bandage, gloves, skin, tint, iris, scale, seed } */
  constructor(data, look = {}) {
    this.d = data; this.look = look; this.id = data.id;
    const { m } = data, T = data.tex;
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.pos = data.pos.slice(); this.nrm = data.nrm.slice();
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(m.bi, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(m.bw, 4, true));
    g.setAttribute('aM', new THREE.BufferAttribute(m.mask, 2, true));
    g.setIndex(new THREE.BufferAttribute(m.idx, 1));
    this.bones = Array.from({ length: NB }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; this.body.add(b); return b; });
    const mk = () => Array.from({ length: NB }, () => new THREE.Quaternion());
    this.wq = mk(); this.pq = mk(); this.wp = Array.from({ length: NB }, () => new THREE.Vector3()); this.pp = new THREE.Vector3();
    const col = c => ({ value: new THREE.Color(c) });
    this.u = { uFace: { value: new THREE.Vector4() } };
    const mats = [];
    for (const [k, s, c] of m.parts) {
      let mat;
      if (k === 'head') mat = skinMat(T, { ...this.u, tMask: { value: T.hm }, uTint: tintU(look.skinTint), uEyeAt: { value: new THREE.Vector3(0, m.eyes[0][1], m.eyes[0][2]) } });
      else if (k === 'body') mat = clothMat(T, m.suit ? { uTint: tintU(), tOrig: { value: T.c }, uSuit: col(look.suit || '#7fa6d0'), uTrim: col(look.trim || '#2c3e5a'), uSkin: col(look.skin || '#c4927a'), uSuitK: { value: new THREE.Vector4(look.trim ? 1 : 0, look.bandage || 0, look.gloves || 0, data.restP[B.lFore].x) }, uSuitX: { value: new THREE.Vector4(look.stripe || 0, look.grime || 0, 0, data.restP[B.pelvis].y + 0.08) },
        ...insigniaFrame(data.restP), uIns: { value: look.tag ? 1 : 0 }, tIns: { value: look.tag ? insignia(look.tag) : BLANK_INS } } : { uTint: tintU(T.g ? null : look.tint) }, !!m.suit, T.k ? 'skin' : '');
      else if (k === 'chest') mat = clothMat({ b: T.k, bn: T.kn }, { uTint: tintU() }, false, 'skin');
      else if (k === 'cloth') mat = clothMat({ b: T.g, bn: T.gn }, { uTint: tintU(look.tint) }, false, 'drape');
      else if (k === 'lash') mat = lashMat();
      else if (k === 'extra') mat = patch(new THREE.MeshStandardMaterial({ map: T.x, roughness: 0.55, metalness: 0.15 }), 'pgear', sh => common(sh, {}, '', 0.4));
      else {
        if (look.noHair) continue;
        const U = { uTint: tintU(look.hair), uSkull: { value: new THREE.Vector3(0, m.eyes[0][1], m.eyes[0][2] - 0.08) } };
        mat = hairMat(T, U, false);
        if (detail.smooth) { g.addGroup(s, c, mats.length); mats.push(mat); mat = hairMat(T, U, true); }
      }
      g.addGroup(s, c, mats.length); mats.push(mat);
    }
    this.mesh = new THREE.SkinnedMesh(g, mats); this.mesh.frustumCulled = false; this.mesh.castShadow = look.shadow !== false; this.mesh.receiveShadow = true;
    this.body.add(this.mesh);
    this.mesh.bind(new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());

    eyeGeo ||= new THREE.SphereGeometry(1, 24, 16);
    const iris = new THREE.Color(look.iris || '#5a3a22'), hsl = iris.getHSL({}); iris.setHSL(hsl.h, hsl.s * 0.55, hsl.l * 0.8);
    this.eyes = m.eyes.map((e, i) => { const mesh = new THREE.Mesh(eyeGeo, eyeMat(iris, data.lids[i])); mesh.scale.setScalar(e[3]); mesh.userData.c = new THREE.Vector3(e[0], e[1], e[2]); mesh.receiveShadow = true; this.body.add(mesh); return mesh; });
    this.mounts = {};
    if (data.hair && !look.noHair && !look.far) this.hair = new Hair(data.hair, this, this.mount(B.head), data.restP[B.head]);

    this.w = {}; this.target = {}; this.pulse = {}; this.pc = {}; this.vis = Object.fromEntries(SHAPES.map(s => [s, 0])); this.visT = {}; this.away = 0; this.awayX = 0; this.awayY = 0; this.beat = null; this.energy = 0; this.accent = 0;
    this.rng = ((look.seed ?? 0.37) * 1e6) | 1;
    this.clip = 'idle'; this.prev = null; this.blend = 1; this.t = this.rand() * 10; this.pt = 0; this.fade = 0.4;
    this.blinkT = 1 + this.rand() * 3; this.blink = 0; this.sacT = 0; this.sac = new THREE.Vector2(); this.sacC = new THREE.Vector2();
    this.gaze = null; this.headYaw = 0; this.headPitch = 0; this.eyeYaw = 0; this.eyePitch = 0; this.follow = 0.7;
    this.tilt = { yaw: 0, pitch: 0, roll: 0, lean: 0 }; this.tiltC = { ...this.tilt };
    this.speech = null; this.time = this.rand() * 10; this.expr = 'neutral'; this.rate = 1;
    this.pose = null; this.poseK = 0; this.lastPose = null; this.gest = null; this.gestK = 0; this.gestT = 0; this.fist = 0;
    this.k = data.restP[0].y / (m.sex === 'f' ? 0.92 : 0.9); this.height = m.hi[1];
    this.scale = look.scale || 1; this.root.scale.setScalar(this.scale);
  }
  rand() { this.rng = (this.rng * 16807) % 2147483647; return this.rng / 2147483647; }
  info(name) { return CLIPS.clips[`${this.d.m.sex}_${name}`] || CLIPS.clips[`${this.d.m.sex}_idle`]; }
  /** A group riding on a bone, in body axes at rest. */
  mount(b) {
    if (!this.mounts[b]) { const g = new THREE.Group(); g.matrixAutoUpdate = false; this.body.add(g); this.mounts[b] = g; }
    return this.mounts[b];
  }

  play(clip, fade = 0.45) {
    if (clip === this.clip) return;
    this.prev = this.clip; this.pt = this.t; this.clip = clip; this.blend = fade > 0 ? 0 : 1; this.fade = fade || 1; this.t = this.info(clip).once ? 0 : this.rand() * 4;
  }
  /** Hold a hand-made pose, or none. */
  setPose(name, snap = false) {
    const p = POSES[name] || null;
    if (p) { this.lastPose = p; this.play(p.base, snap ? 0 : 0.4); }
    this.pose = p; this.poseName = p ? name : null;
    if (snap) this.poseK = p ? 1 : 0;
  }
  gesture(name, hold) { const g = GEST[name]; if (!g) { this.gestT = 0; return; } if (this.gest !== g && this.gestK > 0.3) this.gestK = 0.3; this.gest = g; this.gestName = name; this.gestT = hold ?? g.hold; }
  emote(name, k = 1) { this.expr = name; const e = EXPR[name] || {}; this.target = {}; for (const s in e) this.target[s] = e[s] * k; }
  react(name, k = 1) { const e = EXPR[name] || {}; for (const s in e) this.pulse[s] = Math.max(this.pulse[s] || 0, e[s] * k); }
  /** voice: { dur, time(), level(), done() } */
  say(text, dur, voice) {
    if (!text) { this.speech = null; return; }
    dur = dur || voice?.dur || Math.min(6, 0.4 + text.length * 0.05);
    this.speech = { text, t: 0, dur, voice, tr: track(text, dur, voice) };
    // speakers often glance aside as they begin
    if (this.rand() < ACT.awayChance && dur > 1.5) this.glance(ACT.awayS * (0.6 + this.rand() * 0.8));
    if (this.rand() < 0.5) this.blinkT = Math.min(this.blinkT, 0.1);
  }
  glance(s, down = 0) { this.away = s; this.awayX = (this.rand() < 0.5 ? -1 : 1) * (0.2 + this.rand() * 0.2); this.awayY = down || (this.rand() - 0.4) * 0.2; }
  /** A nod or a shake of the head. */
  nod(kind = 'nod', k = 1) { this.beat = { kind, k, t: 0 }; }

  sample(name, t, w) {
    const c = this.info(name), Q = CLIPS.q, P = CLIPS.p;
    let f, i0, i1;
    if (c.once) { f = clamp(t / c.dur, 0, 1) * (c.n - 1); i0 = Math.min(c.n - 1, Math.floor(f)); i1 = Math.min(c.n - 1, i0 + 1); }
    else { f = ((t / c.dur) % 1 + 1) % 1 * c.n; i0 = Math.floor(f) % c.n; i1 = (i0 + 1) % c.n; }
    const a = f - Math.floor(f), o0 = c.off + i0, o1 = c.off + i1;
    for (let b = 0; b < NB; b++) {
      let j = (o0 * NB + b) * 4; _q.set(Q[j], Q[j + 1], Q[j + 2], Q[j + 3]).normalize();
      j = (o1 * NB + b) * 4; _q2.set(Q[j], Q[j + 1], Q[j + 2], Q[j + 3]).normalize();
      _q.slerp(_q2, a);
      if (w >= 1) this.pq[b].copy(_q); else this.pq[b].slerp(_q, w);
    }
    _v.fromArray(P, o0 * 3).lerp(_v2.fromArray(P, o1 * 3), a);
    if (w >= 1) this.pp.copy(_v); else this.pp.lerp(_v, w);
  }

  update(dt) {
    this.time += dt; this.t += dt * this.rate; this.pt += dt * this.rate;
    if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.fade); this.sample(this.prev, this.pt, 1); const s = this.blend * this.blend * (3 - 2 * this.blend); this.sample(this.clip, this.t, Math.max(s, 1e-4)); }
    else this.sample(this.clip, this.t, 1);
    const { restP, restInv, m } = this.d;
    this.pp.multiplyScalar(this.k);
    this.poseK = damp(this.poseK, this.pose ? 1 : 0, 6, dt);
    const P = this.poseK > 0.002 ? this.lastPose : null, pk = this.poseK;
    if (P) {
      if (P.drop) this.pp.y += (P.drop * this.k - this.pp.y) * pk;
      this.body.rotation.x = P.lie ? -Math.PI / 2 * pk : 0; this.body.position.set(0, P.lie ? 0.1 * pk : 0, P.lie ? 0.9 * this.k * pk : 0);
      if (P.sway) { this.body.position.y += Math.sin(this.time * 0.8) * 0.04 * pk * P.sway; this.body.rotation.z = Math.sin(this.time * 0.5) * 0.05 * pk * P.sway; if (P.talk) this.body.rotation.x = (0.06 + Math.sin(this.time * 0.37) * 0.04) * pk; } else this.body.rotation.z = 0;
    } else { this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); }
    this.gesturing = damp(this.gesturing || 0, this.speech && this.clip !== 'idle' && this.clip !== this.restClip ? 1 : 0, 3, dt);
    this.gestT -= dt; this.gestK = damp(this.gestK, this.gest && this.gestT > 0 ? 1 : 0, 7, dt);
    const G = this.gestK > 0.002 ? this.gest : null, gk = this.gestK;
    this.root.updateMatrixWorld();

    let yaw = 0, pitch = 0;
    const headAt = _v2.copy(this.wp[B.head]); if (headAt.y === 0) headAt.copy(restP[B.head]);
    if (this.gaze) {
      _v.copy(this.gaze); this.body.worldToLocal(_v); _v.sub(headAt); _v.y -= 0.09;
      yaw = clamp(Math.atan2(_v.x, _v.z), -1.3, 1.3); pitch = clamp(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.6, 0.6);
    }
    for (const s in this.tilt) this.tiltC[s] = damp(this.tiltC[s], this.tilt[s], 5, dt);
    this.away -= dt;
    if (this.speech && this.away < -ACT.glanceS && this.rand() < dt * 0.4) this.glance(ACT.awayS * (0.5 + this.rand() * 0.7), this.expr === 'sad' || this.expr === 'tired' ? -0.2 : 0);
    if (this.away > 0) { yaw += this.awayX; pitch += this.awayY; }
    let by = 0, bp = 0;
    if (this.beat) {
      const b = this.beat, u = (b.t += dt) / ACT.nodS, e = Math.sin(Math.min(1, u) * Math.PI) * b.k;
      if (b.kind === 'shake') by = Math.sin(u * Math.PI * 5) * ACT.shakeRad * e; else bp = -Math.abs(Math.sin(u * Math.PI * 2)) * ACT.nodRad * e;
      if (u >= 1) this.beat = null;
    }
    const tc = this.tiltC, nod = this.speech ? -this.accent * ACT.accentRad + Math.sin(this.time * 3.1) * 0.012 : 0;
    const low = this.expr === 'sad' || this.expr === 'grief' || this.expr === 'tired' ? -0.08 : 0;
    this.headYaw = damp(this.headYaw, clamp(yaw * this.follow, -0.9, 0.9) + tc.yaw + Math.sin(this.time * 0.7) * 0.02 + (this.speech ? Math.sin(this.time * 1.9) * 0.03 * this.energy : 0), 4, dt);
    this.headPitch = damp(this.headPitch, pitch * this.follow + tc.pitch + nod + low + (P?.head || 0) * pk + Math.sin(this.time * 0.53) * 0.012, 5, dt);
    this.by = by; this.bp = bp;
    const lean = tc.lean + Math.sin(this.time * 1.5) * 0.008 + (P?.lean || 0) * pk;

    for (let b = 0; b < NB; b++) {
      const p = m.parent[b];
      _q.copy(this.pq[b]).multiply(restInv[b]);
      if (b >= 2 && b <= 13) {
        const share = b === 2 ? 0.4 : 1, hs = b === 4 ? 0.4 : b === 5 ? 1 : b === 3 || b > 5 ? 0.12 : 0;
        _q.premultiply(_q2.setFromEuler(_e.set(lean * share - (this.headPitch + bp) * hs, (this.headYaw + by) * hs, tc.roll * hs, 'YXZ')));
      }
      if (b === 5 && this.gaze && this.follow > 0) _q.slerp(_q2.setFromEuler(_e.set(lean - this.headPitch - bp, this.headYaw + by, tc.roll, 'YXZ')), 0.7 * Math.min(1, this.follow * 1.4));
      const left = (b >= 6 && b <= 9) || (b >= 14 && b <= 17), side = left ? 1 : -1;
      const limb = b === 7 || b === 11 ? 0 : b === 8 || b === 12 ? 1 : b === 14 || b === 18 ? 2 : b === 15 || b === 19 ? 3 : -1;
      const end = b === 9 || b === 13 || b === 16 || b === 20 || b === 17 || b === 21;
      let over = 0;
      if (P && limb >= 0) {
        const set = limb < 2 ? (!left && P.rarm) || P.arm : (!left && P.rleg) || P.leg;
        const kk = limb < 2 && P.talk ? pk * (1 - P.talk * this.gesturing) : pk;
        if (set) { this.point(b, set[limb & 1], side, kk, P.sway ? Math.sin(this.time * 0.9 + b) * 0.08 * P.sway : 0, limb & 1); over = kk; }
      }
      if (G && limb >= 0 && limb < 2 && (!left || G.both)) { this.point(b, G.r[limb], side, gk, limb === 1 && G.wave ? Math.sin(this.time * 9) * 0.35 * G.wave : 0, limb); over = Math.max(over, gk); }
      if (end) { this.over ||= new Float32Array(NB); over = this.over[p]; if (over > 0.002) { _q.slerp(this.wq[p], over * (b === 16 || b === 20 ? 0.6 : 1)); if (P?.splay && (b === 16 || b === 20 || b === 17 || b === 21)) _q.premultiply(_q2.setFromAxisAngle(_d.set(0, 1, 0), P.splay * side * over)); } }
      if (limb >= 0 || end) (this.over ||= new Float32Array(NB))[b] = over;
      this.wq[b].copy(_q);
      if (p < 0) this.wp[b].copy(this.pp); else this.wp[b].subVectors(restP[b], restP[p]).applyQuaternion(this.wq[p]).add(this.wp[p]);
      _v.copy(restP[b]).applyQuaternion(_q).negate().add(this.wp[b]);
      this.bones[b].matrix.compose(_v, _q, ONE); this.bones[b].matrixWorldNeedsUpdate = true;
    }
    for (const b in this.mounts) { this.mounts[b].matrix.compose(this.wp[b], this.wq[b], ONE); this.mounts[b].matrixWorldNeedsUpdate = true; }
    if (this.hair) this.hair.update(dt, this.wp[B.head], this.wq[B.head]);
    if (G?.fist) this.d.grip ||= grip(this.d, B.rHand);
    this.fist = G?.fist ? Math.round(clamp(gk * 2, 0, 1) * 6) / 6 : 0;
    this.updateFace(dt, yaw, pitch);
  }
  /** Turn bone b so that it points along dir in body space, keeping its twist. */
  point(b, dir, side, k, wob, lower) {
    const { restP } = this.d;
    _d.set(dir[0] * side + wob, dir[1], dir[2]).normalize();
    _q3.copy(lower ? this.wq[b - 1] : _q);
    _v.subVectors(restP[b + 1], restP[b]).normalize().applyQuaternion(_q3);
    _q3.premultiply(_q2.setFromUnitVectors(_v, _d));
    _q.slerp(_q3, k);
  }

  updateFace(dt, yaw, pitch) {
    this.sacT -= dt;
    if (this.sacT <= 0) { this.sac.set((this.rand() - 0.5) * 0.07, (this.rand() - 0.5) * 0.035); this.sacT = 0.6 + this.rand() * 2.2; }
    this.sacC.x = damp(this.sacC.x, this.sac.x, 40, dt); this.sacC.y = damp(this.sacC.y, this.sac.y, 40, dt);
    this.blinkT -= dt;
    if (this.blinkT <= 0 && this.blink <= 0) { this.blink = 1e-3; this.blinkT = this.rand() < 0.12 ? 0.35 : 2 + this.rand() * 4; }
    let bl = 0;
    if (this.blink > 0) { this.blink += dt / 0.16; bl = this.blink < 0.4 ? this.blink / 0.4 : Math.max(0, 1 - (this.blink - 0.4) / 0.6); if (this.blink >= 1) this.blink = 0; }
    if (this.closed) bl = 1;
    _e.setFromQuaternion(this.wq[B.head], 'YXZ');
    this.eyeYaw = damp(this.eyeYaw, clamp(yaw - _e.y + this.sacC.x, -0.5, 0.5), 30, dt); this.eyePitch = damp(this.eyePitch, clamp(pitch + _e.x + this.sacC.y, -0.35, 0.35), 30, dt);

    let amp = 0, live = false;
    if (this.speech) {
      const s = this.speech; if (s.voice) { s.t = s.voice.time(); s.dur = s.voice.dur || 1; } else s.t += dt;
      if (s.voice ? s.voice.done() : s.t >= s.dur) this.speech = null;
      else {
        if (s.voice && !s.tr.aligned && !s.fitted && s.voice.env?.()) { s.fitted = true; s.tr = track(s.text, s.voice.env().length / 30, s.voice); }
        const lv = s.voice ? s.voice.level() : 0.6 + 0.3 * Math.sin(s.t * 13);
        if (!s.voice || s.t > 0) { amp = mouth(s.tr, s.t, lv, this.visT); live = true; }
      }
    }
    for (const n of SHAPES) { const g = live ? this.visT[n] : 0; this.vis[n] = damp(this.vis[n], g, g > this.vis[n] ? 30 : 20, dt); }
    this.energy = damp(this.energy, amp, 3, dt); this.accent = damp(this.accent, clamp((amp - this.energy) * 2.5, 0, 1), 8, dt);
    this.stress = damp(this.stress || 0, amp, 5, dt);
    if (this.far) return;
    const W = this.w, out = {};
    for (const s in this.target) W[s] ??= 0; for (const s in this.pulse) W[s] ??= 0;
    for (const s in W) {
      W[s] = damp(W[s], this.target[s] || 0, 7, dt);
      let p = this.pulse[s] || 0; if (p) this.pulse[s] = p < 0.01 ? 0 : damp(p, 0, 2.2, dt);
      this.pc[s] = damp(this.pc[s] || 0, p, 25, dt);
      out[s] = Math.min(1.2, W[s] + this.pc[s]);
    }
    for (const n of SHAPES) if (this.vis[n] > 0.01) out[n] = (out[n] || 0) + this.vis[n] * (n === 'aa' ? 0.85 : 1);
    if (this.energy > 0.02) {
      // speech loosens a held mouth and lifts the brows and cheeks on stressed words
      const e = Math.min(1, this.energy * 2.5), cross = this.expr === 'angry' || this.expr === 'stern';
      if (out.press) out.press *= 1 - e * 0.8; if (out.frown) out.frown *= 1 - e * 0.4; if (out.smile) out.smile *= 1 - e * 0.25; if (out.stretch) out.stretch *= 1 - e * 0.3;
      if (cross) out.browDown = (out.browDown || 0) + this.accent * 0.3; else out.browOut = (out.browOut || 0) + this.accent * 0.45 + this.stress * 0.08;
      out.cheek = (out.cheek || 0) + this.stress * 0.15;
      if (this.speech?.tr.hint === 'laugh') out.smile = (out.smile || 0) + 0.4;
    }
    out.blink = Math.max(out.blink || 0, bl);
    if (bl > 0) { out.wide = (out.wide || 0) * (1 - bl); out.squint = (out.squint || 0) * (1 - bl); }
    out.lookDown = Math.max(0, -this.eyePitch) * 2.2 * (1 - bl); out.lookUp = Math.max(0, this.eyePitch) * 2 * (1 - bl);
    this.applyShapes(out);
    _q2.setFromEuler(_e.set(-this.eyePitch, this.eyeYaw, 0, 'YXZ'));
    for (const e of this.eyes) {
      e.position.copy(e.userData.c).applyMatrix4(this.bones[B.head].matrix);
      e.quaternion.copy(this.wq[B.head]).multiply(_q2);
      e.material.userData.U.uHead.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q2));
    }
  }
  applyShapes(out) {
    const { m, pos, nrm, shape } = this.d;
    let sig = this.fist * 7.77, i = 1;
    for (const s in out) sig += out[s] * (i++ * 1.37);
    if (Math.abs(sig - (this.sig ?? -1)) < 0.003) return;
    this.sig = sig; this.pos.set(pos); this.nrm.set(nrm);
    const { mi, md, mn } = m;
    for (const s in out) {
      const w = out[s]; if (w < 0.005 || !shape[s]) continue;
      const [st, c] = shape[s], kd = w / 400000, kn = w / 127;
      for (let j = st; j < st + c; j++) { const v = mi[j] * 3, o = j * 3; for (let q = 0; q < 3; q++) { this.pos[v + q] += md[o + q] * kd; this.nrm[v + q] += mn[o + q] * kn; } }
    }
    if (this.fist > 0) { const { idx, dp, dn } = this.d.grip; for (let j = 0; j < idx.length; j++) for (let q = 0; q < 3; q++) { const v = idx[j] * 3 + q; this.pos[v] += dp[j * 3 + q] * this.fist; this.nrm[v] += dn[j * 3 + q] * this.fist; } }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true;
    this.hair?.follow();
  }
  faceWorld(out = new THREE.Vector3()) { this.root.updateMatrixWorld(); return this.eyes[0].getWorldPosition(out).lerp(this.eyes[1].getWorldPosition(_v2), 0.5); }
  boneWorld(b, out = new THREE.Vector3()) { return this.body.localToWorld(out.copy(this.wp[b])); }
  snap() { for (let i = 0; i < 12; i++) this.update(0.15); }
  dispose() { this.root.removeFromParent(); this.geo.dispose(); this.mesh.skeleton.dispose(); for (const m of this.mesh.material) m.dispose(); for (const e of this.eyes) e.material.dispose(); this.hair?.dispose(); }
}
const _m = new THREE.Matrix4();
