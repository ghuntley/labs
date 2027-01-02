// Skinned people on a shared 26-bone rig. Model space: +y up, facing +z, feet at the origin.
import * as THREE from './three.js';
import { clamp, lerp, damp, smooth, sat } from '../../core/util.js';
import { loadPack, loadTex, texCfg } from './assets.js';
import { U, LITE, NOISE } from './materials.js';
import { G } from './relief.js';

// Light under the skin: red travels furthest, so the shadow line warms and softens,
// and thin parts such as ears glow when lit from behind.
const SCATTER = `
float gSkin = 0.0, gThin = 0.0; vec3 gSoft = vec3(0.0, 0.0, 1.0);
vec3 scatter(float nl, float ns){
  vec3 w = vec3(0.5, 0.22, 0.12);
  vec3 d = vec3(ns, mix(ns, nl, 0.5), nl);
  return clamp((d + w)/(1.0 + w), 0.0, 1.0)*vec3(1.0, 0.97, 0.95);
}
void skinDirect(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight R){
  RE_Direct_Physical(L, P, N, V, CN, M, R);
  if (gSkin > 0.01) {
    float nl = dot(N, L.direction), ns = dot(gSoft, L.direction);
    vec3 extra = max(scatter(nl, ns) - clamp(nl, 0.0, 1.0), 0.0);
    vec3 back = normalize(L.direction + N*0.4);
    float tr = pow(clamp(dot(V, -back), 0.0, 1.0), 4.0)*gThin;
    R.directDiffuse += L.color*M.diffuseColor*RECIPROCAL_PI*(extra + tr*vec3(1.0, 0.3, 0.15))*gSkin;
  }
}
#undef RE_Direct
#define RE_Direct skinDirect
`;
import { T, T as TUNE } from '../../core/tuning.js';

export const LIB = { clips: null, bodies: new Map(), jobs: new Map() };
let NB = 26, PAR = [], B = {}, UPPER, TMP, TMP2;

export function setClips(pk) {
  const { bones, par, clips } = pk.meta;
  NB = bones.length; PAR = par; B = Object.fromEntries(bones.map((b, i) => [b, i]));
  LIB.q = Float32Array.from(pk.i16(pk.meta.q), v => v / 32767); LIB.h = Float32Array.from(pk.i16(pk.meta.h), v => v / 32767 * 4);
  LIB.clips = clips; LIB.B = B; LIB.bones = bones;
  UPPER = Float32Array.from(bones, b => (/^(th|sh|ft|toe|hips)/.test(b) ? 0 : b === 'spine' ? 0.5 : 1));
  TMP = newPose(); TMP2 = newPose();
}
export const loadClips = () => LIB.clipJob ||= loadPack('anim.bin').then(setClips).catch(e => { LIB.clipJob = null; throw e; });

const undelta = (a, n, k, T) => { const o = new T(n * k); for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 0xffff; o[i * k + c] = v; } } return o; };
const planar = (a, n, k, T, f = 1) => { const o = new T(n * k); for (let c = 0; c < k; c++) for (let i = 0; i < n; i++) o[i * k + c] = a[c * n + i] * f; return o; };
export function decodeBody(pk) {
  const m = pk.meta, n = m.n;
  return { m, P: Float32Array.from(undelta(pk.i16(m.p), n, 3, Int16Array), v => v / 32767 * 2), N: planar(pk.i8(m.nr), n, 3, Float32Array, 1 / 127),
    UV: Float32Array.from(undelta(pk.u16(m.t), n, 2, Uint16Array), v => v / 65535), J: planar(pk.u8(m.j), n, 4, Uint16Array), W: planar(pk.u8(m.w), n, 4, Float32Array, 1 / 255),
    R: Float32Array.from(pk.u8(m.g)), idx: undelta(pk.u16(m.i), m.i[1], 1, Uint16Array), F: faceWeights(pk) };
}
// Per vertex: how far it follows the jaw, how deep inside the mouth it lies, and how far it follows brows and mouth corners.
function faceWeights(pk) {
  const m = pk.meta, F = new Uint8Array(m.n * 4); if (!m.fi) return F;
  const at = pk.u16(m.fi), w = pk.u8(m.fw), n = at.length; let v = 0;
  for (let i = 0; i < n; i++) { v = (v + at[i]) & 0xffff; for (let c = 0; c < 4; c++) F[v * 4 + c] = w[c * n + i]; }
  return F;
}
// Eight facial shapes per moving vertex, kept in a float texture: aa, oo, ee, blink, smile, frown, sad, wide.
function faceShapes(pk) {
  const m = pk.meta; if (!m.si) return null;
  const at = pk.u16(m.si), d = pk.i8(m.sd), n = at.length, idx = new Float32Array(m.n).fill(-1), W = 1024, H = Math.ceil(n * 8 / W), data = new Float32Array(W * H * 4);
  let v = 0;
  for (let i = 0; i < n; i++) {
    v = (v + at[i]) & 0xffff; idx[v] = i;
    for (let s = 0; s < 8; s++) for (let c = 0; c < 3; c++) data[(i * 8 + s) * 4 + c] = d[(s * 3 + c) * n + i] / 127 * m.ss;
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true;
  return { idx, t };
}
const FACE_GLSL = `
attribute vec4 aFace; uniform vec4 uFace; uniform vec3 uJaw; varying float vIn;
#ifdef SHAPES
attribute float aShape; uniform highp sampler2D tShape; uniform vec4 uShapeA, uShapeB;
vec3 shapeAt(int i) { return texelFetch(tShape, ivec2(i % 1024, i / 1024), 0).xyz; }
#endif
vec3 faceMove(vec3 p) {
  vIn = aFace.y;
#ifdef SHAPES
  if (aShape < 0.0) return p;
  int b = int(aShape + 0.5) * 8;
  return p + shapeAt(b) * uShapeA.x + shapeAt(b + 1) * uShapeA.y + shapeAt(b + 2) * uShapeA.z + shapeAt(b + 3) * uShapeA.w
    + shapeAt(b + 4) * uShapeB.x + shapeAt(b + 5) * uShapeB.y + shapeAt(b + 6) * uShapeB.z + shapeAt(b + 7) * uShapeB.w;
#else
  if (aFace.x + aFace.z + aFace.w == 0.0) return p;
  float k = uJaw.z, a = uFace.x * (aFace.x + aFace.w * 0.45);
  vec2 d = p.yz - uJaw.xy; float c = cos(a), s = sin(a);
  p.yz = uJaw.xy + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  p.x += sign(p.x) * aFace.w * uFace.w * 0.004 * k;
  p.y += aFace.z * uFace.z * 0.005 * k;
  return p;
#endif
}`;
const FACE_VS = '#include <begin_vertex>\ntransformed = faceMove(transformed);';
const SHARED = { greg2: 'greg', linda: 'linda1', linda3: 'linda1', linda4: 'linda1' };

export function loadBody(name) {
  if (!LIB.jobs.has(name)) {
    const job = Promise.all([loadClips(), loadPack(`cast/${SHARED[name] || name}.bin`), loadTex(`cast/${name}.webp`, { max: texCfg.skin }), loadTex(`cast/${name}_n.webp`, { srgb: false })]).then(([, pk, map, nrm]) => {
      const d = decodeBody(pk), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(d.UV, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(d.J, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(d.W, 4)); g.setAttribute('aReg', new THREE.BufferAttribute(d.R, 1)); g.setAttribute('aFace', new THREE.BufferAttribute(d.F, 4, true));
      const sh = faceShapes(pk); if (sh) g.setAttribute('aShape', new THREE.BufferAttribute(sh.idx, 1));
      g.setIndex(new THREE.BufferAttribute(d.idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
      const def = { name, g, map, nrm, shapes: sh?.t || null, J: Float32Array.from(d.m.J), leg: d.m.J[1], female: !!d.m.f, eye: d.m.eye, hd: d.m.hd, jaw: d.m.jaw || [d.m.eye[1] - 0.07, 0] };
      LIB.bodies.set(name, def); return def;
    });
    job.catch(() => LIB.jobs.delete(name));
    LIB.jobs.set(name, job);
  }
  return LIB.jobs.get(name);
}

function skinMat(def, look) {
  const u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uDye2: { value: new THREE.Vector4(1, 1, 1, 0) }, uFlash: { value: new THREE.Vector4() }, uAlpha: { value: 1 }, uMode: { value: 0 }, uLoc: { value: new THREE.Vector3() }, uKey: { value: new THREE.Vector3() }, uHolo: { value: new THREE.Color(look.holo || '#40c0ff') }, uFace: { value: new THREE.Vector4() }, tShape: { value: def.shapes }, uShapeA: { value: new THREE.Vector4() }, uShapeB: { value: new THREE.Vector4() }, uJaw: { value: new THREE.Vector3(def.jaw[0], def.jaw[1], def.eye[0] / 0.032) }, uEye: { value: new THREE.Vector3(...def.eye) } };
  const dye = (t, c, k) => { if (!c) return; const C = new THREE.Color(c); t.value.set(C.r, C.g, C.b, k ?? 1); };
  dye(u.uDye, look.dye, look.dyeK); dye(u.uDye2, look.dye2 || look.dye, look.dyeK);
  const defs = def.shapes ? { SHAPES: 1 } : {};
  if (look.holo) {
    const m = new THREE.MeshBasicMaterial({ map: def.map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u, { uTime: U.uTime });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec3 vV2; varying float vY;' + FACE_GLSL).replace('#include <begin_vertex>', FACE_VS).replace('#include <project_vertex>', '#include <project_vertex>\nvN2 = normalize(normalMatrix*objectNormal); vV2 = -mvPosition.xyz; vY = (modelMatrix*vec4(transformed,1.0)).y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vN2; varying vec3 vV2; varying float vY; uniform vec3 uHolo; uniform float uTime, uAlpha; uniform vec4 uFlash;')
        .replace('#include <opaque_fragment>', `float f = pow(max(1.0-abs(dot(normalize(vN2),normalize(vV2))),0.0),2.0); float l = dot(diffuseColor.rgb,vec3(0.33));
          float s = 0.65+0.35*sin(vY*160.0-uTime*6.0); float band = 0.8+0.4*smoothstep(0.9,1.0,sin(vY*3.0-uTime*2.0));
          gl_FragColor = vec4((uHolo*(0.25+l*2.5+f*1.6)+uFlash.rgb*uFlash.a)*s*band*uAlpha, 1.0);`);
    };
    m.defines = defs; m.customProgramCacheKey = () => 'p1-holo'; m.userData.u = u; return m;
  }
  const m = LITE.on ? new THREE.MeshLambertMaterial({ map: def.map, alphaTest: 0.4, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: def.map, normalMap: def.nrm, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  if (m.normalScale) m.normalScale.set(0.9, -0.9);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: U.uRim, uFill: U.uFill, uTime: U.uTime, uNoise: U.uNoise, uAmb: LITE.amb, uBounce: G.uBounce, uGrain: G.uGrain });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aReg; varying float vReg; varying vec3 vBind;' + FACE_GLSL).replace('#include <begin_vertex>', FACE_VS + '\nvReg = aReg; vBind = position;');
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vReg, vIn; varying vec3 vBind; uniform vec4 uDye, uDye2, uFlash, uRim; uniform vec3 uFill, uLoc, uAmb, uKey; uniform float uAlpha, uMode; uniform vec3 uEye, uBounce, uJaw; uniform sampler2D uGrain; float skinM = 0.0, clothM = 0.0; ${NOISE}`);
    f = f.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      if (uAlpha < 0.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) > uAlpha) discard;
      { vec3 a = diffuseColor.rgb; float l = dot(a, vec3(0.3,0.59,0.11));
        float skin = smoothstep(0.02,0.08,a.r-a.g)*smoothstep(0.0,0.03,a.g-a.b)*step(a.g,a.r*0.8)*step(0.08,l);
        bool cloth = (vReg>0.5 && vReg<2.5) || vReg>4.5;
        vec4 dy = (vReg>1.5 && vReg<2.5) ? uDye2 : uDye;
        if (cloth) diffuseColor.rgb = mix(a, dy.rgb*clamp(0.35+l*5.0,0.3,2.2), dy.a*(1.0-skin));
        float warm = smoothstep(0.0, 0.05, a.r - a.b)*smoothstep(0.01, 0.05, l);
        skinM = vReg < 0.5 ? warm*step(a.g, a.r) : (vReg > 3.5 && vReg < 4.5) ? max(warm, 0.5)*step(a.g, a.r*1.02) : vReg > 4.5 ? skin : 0.0;
        clothM = cloth ? 1.0 - skinM : 0.0;
 }`);
    if (!LITE.on) {
      f = f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SCATTER)
        .replace('#include <roughnessmap_fragment>', `vec3 dt = texture2D(normalMap, vNormalMapUv).rgb; float roughnessFactor = clamp(dt.b, 0.25, 0.95);
        float weave = texture2D(uGrain, vMapUv*14.0).g;
        roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor*0.85 + (texture2D(uNoise, vMapUv*9.0).g - 0.5)*0.15, 0.3, 0.7), skinM);
        diffuseColor.rgb *= 1.0 + (weave - 0.5)*0.18*clothM;`)
        .replace('#include <normal_fragment_maps>', `{ vec3 mapN = vec3(dt.rg*2.0-1.0,0.0); mapN.z = sqrt(max(1.0-dot(mapN.xy,mapN.xy),0.05)); mapN.xy *= normalScale; normal = normalize(tbn*mapN);
          gSkin = skinM; gSoft = normalize(mix(nonPerturbedNormal, normal, 0.35));
          vec3 rel = (vec3(abs(vBind.x), vBind.yz) - uEye)/uJaw.z;
          gThin = (1.0 - step(0.5, vReg))*max(smoothstep(0.03, 0.05, rel.x)*(1.0 - smoothstep(0.03, 0.06, abs(rel.y + 0.01))), (1.0 - smoothstep(0.0, 0.03, length(rel - vec3(-0.03, -0.035, 0.03))))*0.6)
            + step(3.5, vReg)*step(vReg, 4.5)*0.4; }`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        { vec3 kd = (viewMatrix*vec4(uKey,0.0)).xyz; float kl = length(kd); kd /= max(kl,1e-3); float nl = dot(normal, kd);
          float wrapL = clamp(nl*0.6+0.45, 0.0, 1.0); vec3 lit = vec3(0.35+1.15*wrapL*wrapL+0.1);
          vec3 sc = scatter(nl*0.9, dot(gSoft, kd)*0.9); vec3 under = 0.4 + 1.25*sc*sc + 0.1;
          under += vec3(0.5, 0.12, 0.06)*gThin*clamp(-dot(geometryViewDir, kd), 0.0, 1.0);
          irradiance += uLoc*mix(vec3(1.0), mix(lit, under, skinM), min(kl,1.0)) + uFill*(0.55+0.45*normal.z);
          irradiance += uBounce*(0.6 - 0.4*dot(normal, (viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz)); }`);
    } else f = f.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance += uAmb*3.0 + uLoc;');
    f = f.replace('#include <opaque_fragment>', `{ float fr = pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),3.0);
        // rim light from behind and to one side, stronger on the side the key light comes from
        vec3 rk = (viewMatrix*vec4(uKey,0.0)).xyz; vec3 rd = normalize(vec3(rk.x*0.8 + 0.35, 0.45 + rk.y*0.3, -0.6));
        float side = clamp(dot(normal, rd)*0.8 + 0.45, 0.0, 1.0);
        outgoingLight += (uRim.rgb*uRim.a + uLoc*0.08)*fr*(0.35 + 0.9*side)*(0.3+diffuseColor.rgb*2.0);
        outgoingLight += diffuseColor.rgb*(uLoc + uFill)*fr*0.25*clothM;
        outgoingLight *= 1.0-0.8*vIn;
        outgoingLight += uFlash.rgb*uFlash.a*(0.3+fr*2.0); }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  m.defines = defs; m.customProgramCacheKey = () => 'p1-skin';
  m.userData.u = u; return m;
}

// ------------------------------------------------------------------ pose maths
const newPose = () => ({ q: new Float32Array(NB * 4), h: new Float32Array(3) });
const copyPose = (d, s) => { d.q.set(s.q); d.h.set(s.h); };
function sample(c, t, out) {
  const u = c.l ? ((t / c.d) % 1 + 1) % 1 : sat(t / c.d);
  const x = u * (c.n - 1), i = Math.min(c.n - 2, x | 0), f = x - i;
  const Q = LIB.q, H = LIB.h, a = (c.o + i) * NB * 4, b = a + NB * 4, o = out.q;
  for (let k = 0; k < NB * 4; k++) o[k] = Q[a + k] + (Q[b + k] - Q[a + k]) * f;
  const ha = (c.o + i) * 3; for (let k = 0; k < 3; k++) out.h[k] = H[ha + k] + (H[ha + 3 + k] - H[ha + k]) * f;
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
function rot(P, bone, ax, ay, az, ang) {
  if (!ang) return;
  const s = Math.sin(ang / 2), q = P.q, o = B[bone] * 4, bx = ax * s, by = ay * s, bz = az * s, bw = Math.cos(ang / 2), x = q[o], y = q[o + 1], z = q[o + 2], w = q[o + 3];
  q[o] = w * bx + x * bw + y * bz - z * by; q[o + 1] = w * by - x * bz + y * bw + z * bx; q[o + 2] = w * bz + x * by - y * bx + z * bw; q[o + 3] = w * bw - x * bx - y * by - z * bz;
}
const rx = (P, b, a) => rot(P, b, 1, 0, 0, a), ry = (P, b, a) => rot(P, b, 0, 1, 0, a), rz = (P, b, a) => rot(P, b, 0, 0, 1, a);

const _q = new THREE.Quaternion(), _w = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const worldQ = (P, i, out) => { out.fromArray(P.q, i * 4).normalize(); for (let k = PAR[i]; k >= 0; k = PAR[k]) out.premultiply(_q.fromArray(P.q, k * 4).normalize()); return out; };
// Point a limb (bind direction `bind`) along a direction in model space.
function aimLimb(P, bone, bind, x, y, z) {
  const i = B[bone]; worldQ(P, PAR[i], _w).invert();
  _w.multiply(_q.setFromUnitVectors(_a.set(...bind), _b.set(x, y, z).normalize())).toArray(P.q, i * 4);
}
// Sitting on the floor or a mattress: one knee drawn up, the other leg folded in front.
function floorSit(P) {
  P.h[1] = 0.14; rx(P, 'spine', 0.12); rx(P, 'chest', 0.06);
  const down = [0, -1, 0];
  aimLimb(P, 'thL', down, 0.22, 0.62, 0.75); aimLimb(P, 'shL', down, 0.02, -0.93, 0.36); aimLimb(P, 'ftL', [0, 0, 1], 0.1, 0, 1);
  aimLimb(P, 'thR', down, -0.45, 0.02, 0.89); aimLimb(P, 'shR', down, 0.6, -0.08, 0.8); aimLimb(P, 'ftR', [0, 0, 1], 0.6, 0.1, 0.8);
}

// Static poses layered over clips.
const POSES = {
  lie: { clip: 'knock', t: 9 }, sit: { clip: 'seated', f: 'seatedF', sit: 1 }, table: { clip: 'table', f: 'tableF', sit: 1 }, lounge: { clip: 'lounge', f: 'loungeF', sit: 1 },
  crouch: { clip: 'hunker' }, work: { clip: 'bench' }, fix: { clip: 'toil' }, write: { clip: 'write' }, read: { clip: 'read' }, aim: { clip: 'aim', t: 0 }, guard: { clip: 'guard' },
  gun: { clip: 'gun' }, dance: { clip: 'dance' }, cheer: { clip: 'cheer' }, clap: { clip: 'clap' }, phone: { clip: 'phone', f: 'phoneF' }, door: { clip: 'door' },
  angry: { clip: 'seethe', f: 'standF', free: 1 }, nervous: { clip: 'fret', f: 'fretF', free: 1 }, mourn: { clip: 'mourn', free: 1 }, think: { clip: 'think', free: 1 }, listen: { clip: 'listen', f: 'standF', free: 1 },
};
// How each mood is carried: gesture, then smile, frown, sorrow, surprise.
const MOODS = {};
const mood = (names, clip, ...face) => { for (const n of names.split(' ')) MOODS[n] = { clip, face }; };
mood('warm tender hope calm', 'sayCalm', 0.35, 0, 0, 0);
mood('joy joke greed', 'laugh', 0.9, 0, 0, 0.1);
mood('tease wry sly smug', 'sayCalm', 0.55, 0.1, 0, 0);
mood('proud grand brave', 'sayProud', 0.3, 0.1, 0, 0.1);
mood('wonder surprise', 'sayExcited', 0.15, 0, 0, 0.8);
mood('curious think confused tell', 'say', 0, 0.1, 0, 0.25);
mood('firm brisk', 'say', 0, 0.35, 0, 0);
mood('urgent', 'sayExcited', 0, 0.4, 0, 0.4);
mood('angry', 'sayAngry', 0, 1, 0, 0);
mood('cross scorn menace cold', 'sayAngry', 0, 0.6, 0, 0);
mood('fear nervous tense', 'sayNervous', 0, 0, 0.4, 0.5);
mood('panic horror', 'sayNervous', 0, 0, 0.4, 1);
mood('dread eerie', 'sayNervous', 0, 0.2, 0.3, 0.4);
mood('sad grief plead weary shy solemn', 'saySad', 0, 0, 0.8, 0);
mood('deadpan whisper', 'sayCalm', 0, 0.1, 0, 0);

export class Figure {
  constructor(def, look = {}) {
    this.def = def; this.look = look;
    this.cur = newPose(); this.from = newPose(); this.tgt = newPose();
    this.mat = skinMat(def, look); this.u = this.mat.userData.u;
    this.bones = []; const inv = [];
    for (let i = 0; i < NB; i++) {
      const b = new THREE.Bone(), p = PAR[i], J = def.J;
      if (p < 0) b.position.set(J[0], J[1], J[2]); else { b.position.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); this.bones[p].add(b); }
      inv.push(new THREE.Matrix4().makeTranslation(-J[i * 3], -J[i * 3 + 1], -J[i * 3 + 2]));
      this.bones.push(b);
    }
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.root.add(this.pivot);
    this.mesh = new THREE.SkinnedMesh(def.g, this.mat);
    this.mesh.add(this.bones[0]); this.mesh.bind(new THREE.Skeleton(this.bones, inv), new THREE.Matrix4());
    this.mesh.castShadow = !look.holo; this.mesh.receiveShadow = !look.holo; this.mesh.frustumCulled = false;
    this.pivot.add(this.mesh);
    this.root.scale.setScalar(look.h || 1);
    this.t = Math.random() * 5; this.phase = Math.random(); this.state = ''; this.fade = 1; this.fadeT = 0.2; this.init = false;
    this.sp = 0; this.move = 0; this.lookA = 0; this.lookP = 0; this.talkW = 0; this.guardW = 0; this.lean = 0; this.flinch = 0;
    this.jaw = 0; this.lips = 0; this.brow = 0; this.energy = 0; this.expr = [0, 0, 0, 0]; this.blinkAt = 1 + Math.random() * 3; this.gesture = 'say';
  }
  bone(n) { return this.bones[B[n]]; }
  // attach an object modelled in bind space to a bone
  attach(n, obj) { const i = B[n], J = this.def.J; obj.position.set(obj.position.x - J[i * 3], obj.position.y - J[i * 3 + 1], obj.position.z - J[i * 3 + 2]); this.bones[i].add(obj); return obj; }
  // hold a prop (pointing +z, +y up, grip at origin) in the right hand
  hold(obj, left = false) {
    const g = new THREE.Group(); g.add(obj);
    if (left) { g.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); g.position.set(0.085, -0.03, 0); this.bone('handL').add(g); }
    else { g.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(0, 0, -1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1)); g.position.set(-0.085, -0.03, 0); this.bone('handR').add(g); }
    return g;
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.mesh.skeleton.dispose(); }

  clipFor(n) { const C = LIB.clips; return (this.def.female && C[n + 'F']) || C[n] || C.talk; }
  speak(P, dt, s, w, seated) {
    this.talkW = damp(this.talkW, s.talk ? w : 0, 4, dt);
    if (s.talk) this.gesture = seated ? (s.mood === 'nervous' || s.mood === 'fear' ? 'tableFret' : 'sayCalm') : (MOODS[s.mood]?.clip || 'say');
    if (this.talkW > 0.01) blend(P, sample(this.clipFor(this.gesture), this.t, TMP), this.talkW, UPPER);
  }
  loco(P, dt, s, idle) {
    const C = LIB.clips, F = this.def.female, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.def.leg * (this.look.h || 1));
    const walk = C[s.walk || this.look.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k;
    if (v > jog.v) { a = jog; b = run; k = sat((v - jog.v) / (run.v - jog.v)); }
    else k = sat((v - walk.v * 1.2) / (jog.v * 0.85 - walk.v * 1.2));
    this.phase += dt * Math.min(v, 11) / lerp(a.v * a.d, b.v * b.d, k);
    sample(C[idle || this.look.idle || (F ? 'standF' : 'stand')], this.t, P);
    this.speak(P, dt, s, 0.9);
    this.guardW = this.init ? damp(this.guardW, s.combat ? 1 : 0, 8, dt) : +!!s.combat;
    if (this.guardW > 0.01) blend(P, sample(C.guard, this.t, TMP), this.guardW);
    const mv = sat((sp - 0.12) / 0.6); this.move = this.init ? damp(this.move, mv, 14, dt) : mv;
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP); if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
    }
  }

  // Lips follow the voice; the face holds the mood a while after.
  face(dt, s) {
    let o = 0;
    if (s.talk && s.mouth != null) o = s.mouth;
    else if (s.talk) { const t = this.t; o = sat(0.45 + 0.5 * Math.sin(t * 13) * Math.sin(t * 5.3 + 1) + 0.2 * Math.sin(t * 21)) * (Math.sin(t * 1.7) > -0.6 ? 1 : 0.1); }
    this.jaw = damp(this.jaw, o, o > this.jaw ? 32 : 20, dt);
    this.energy = damp(this.energy, o, 3, dt);
    const want = MOODS[s.mood]?.face, hold = s.talk ? 1 : 0.6;
    for (let i = 0; i < 4; i++) this.expr[i] = damp(this.expr[i], want ? want[i] * hold : 0, 5, dt);
    if (this.def.shapes) {
      this.blinkAt -= dt; if (this.blinkAt < -0.16) this.blinkAt = 2 + Math.random() * 3.5;
      const blink = this.blinkAt < 0 ? Math.sin(-this.blinkAt / 0.16 * Math.PI) : 0;
      const j = this.jaw * T.mouthOpen, v = Math.sin(this.t * 6.1) * 0.5 + 0.5, w = Math.sin(this.t * 4.3 + 2) * 0.5 + 0.5;
      this.u.uShapeA.value.set(j * (0.55 + 0.45 * v), j * 0.6 * (1 - v), j * 0.5 * w, blink);
      this.u.uShapeB.value.set(this.expr[0], this.expr[1], this.expr[2], this.expr[3] + sat((o - this.energy) * 1.5) * 0.3);
    } else this.u.uFace.value.set(this.jaw * T.jawOpenRad, 0, this.energy * 0.5, 0);
  }

  // s: {x,y,z,yaw,speed,st,stT,act,clip,pose,talk,mouth,mood,combat,look,lookP,wind,type}
  update(dt, s) {
    const C = LIB.clips, P = this.tgt, T = s.stT || 0, st = s.st || 'move';
    this.t += dt;
    let key = 'loco', fadeT = 0.25;
    const play = (n, t) => sample(C[n] || C.idle, t, P);
    const blow = (n, t, lead = 0.07, rate = 1.5) => { const c = C[n], h = c.h ?? c.d * 0.4, t0 = Math.max(0, h - 0.16); play(n, t < lead ? lerp(t0, h, t / lead) : h + Math.max(0, t - lead - 0.04) * rate); };
    const moves = this.look.moves || ['jab', 'cross', 'kick'];
    const p = POSES[s.pose];
    if (st === 'strike') { key = 'strike' + s.act; fadeT = 0.05; blow(moves[(s.act || 0) % moves.length], T); }
    else if (st === 'dash') { key = 'dash'; fadeT = 0.05; play('dash', T * 1.4); }
    else if (st === 'hurt') {
      key = 'hurt' + (s.hits || 0); fadeT = 0.03;
      const k = 1 - smooth(sat((T - 0.06) / (TUNE.recoilSec - 0.06))), side = (s.hits || 0) % 2 ? 1 : -1, amp = TUNE.recoilRad * k;
      this.loco(P, dt, { ...s, speed: 0 });
      blend(P, sample(C.shieldBreak, 0.08 + T * 0.8, TMP), 0.5 * k);
      rx(P, 'spine', -amp * 0.45); rx(P, 'chest', -amp * 0.55); rx(P, 'head', -amp * 0.6); ry(P, 'chest', amp * 0.7 * side); rz(P, 'spine', amp * 0.25 * side);
    }
    else if (st === 'down') { key = 'down'; fadeT = 0.06; play('knock', 0.05 + T * 1.1); }
    else if (st === 'wind') { key = 'wind'; fadeT = 0.1; const q = sat(T / (s.wind || 0.6)), c = C[moves[(s.act || 0) % moves.length]], hold = Math.max(0.02, c.h - 0.12); sample(c, q < 0.8 ? lerp(0, hold, smooth(q / 0.6)) : lerp(hold, c.h, (q - 0.8) / 0.2), P); ry(P, 'chest', -0.35 * smooth(q / 0.6)); }
    else if (st === 'act') { key = 'act'; fadeT = 0.04; const c = C[moves[(s.act || 0) % moves.length]]; sample(c, c.h + T * 1.1, P); }
    else if (st === 'use') { key = 'use'; fadeT = 0.15; play('work', this.t * 1.3); }
    else if (s.clip) { key = 'c' + s.clip; play(s.clip, s.clipT ?? this.t); }
    else if (p && !p.free && !(s.speed > 0.3)) {
      key = s.pose; fadeT = 0.35; play((this.def.female && p.f) || p.clip, p.t ?? this.t);
      if (p.sit) {
        if (s.floor) floorSit(P);
        if (s.type) { const k = Math.sin(this.t * 19) * 0.05, k2 = Math.sin(this.t * 23 + 1) * 0.05; rx(P, 'faL', k); rx(P, 'faR', k2); rx(P, 'handL', k * 2); rx(P, 'handR', k2 * 2); }
        else this.speak(P, dt, s, s.pose === 'table' ? 0.25 : 0.45, true);
      }
    }
    else { if (p) key = s.pose; this.loco(P, dt, s, p && ((this.def.female && p.f) || p.clip)); }

    if (this.flinch > 0.01) { if (st !== 'hurt' && st !== 'down') { rx(P, 'chest', -0.2 * this.flinch); rx(P, 'head', -0.2 * this.flinch); } this.flinch = damp(this.flinch, 0, 12, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(((s.speed || 0) - this.sp) * 0.05, -0.12, 0.15) : 0, 10, dt);
    rx(P, 'spine', this.lean + (this.look.hunch || 0));
    if (key !== 'down' && s.pose !== 'lie') {
      this.lookA = this.init ? damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 6, dt) : clamp(s.look || 0, -1.1, 1.1);
      this.lookP = damp(this.lookP, clamp(s.lookP || 0, -0.4, 0.4), 6, dt);
      ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); rx(P, 'head', this.lookP);
      if (s.talk) { const e = s.mouth ? 0.4 + this.energy * 1.6 : 1; rx(P, 'head', (Math.sin(this.t * 7) * 0.025 + Math.sin(this.t * 3.1) * 0.03) * e); }
    }
    this.face(dt, s);
    if (key !== this.state) { if (this.init) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    if (!this.init) { copyPose(this.cur, P); this.fade = 1; this.init = true; }
    else { this.fade = Math.min(1, this.fade + dt / this.fadeT); copyPose(this.cur, P); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade)); }

    const q = this.cur.q, h = this.cur.h, leg = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[0].position.set(h[0] * leg, h[1] * leg, h[2] * leg + this.def.J[2]);
    this.root.position.set(s.x, s.y || 0, s.z); this.root.rotation.y = s.yaw || 0;
  }
}
