// Skinned people on a shared 26-bone rig. Model space: +y up, facing +z, feet at the origin.
import * as THREE from './three.js';
import { clamp, lerp, damp, smooth, sat } from '../../core/util.js';
import { loadPack, loadTex, texCfg } from './assets.js';
import { U, LITE, NOISE } from './materials.js';
import { SU } from './surface.js';
import { T, T as TUNE } from '../../core/tuning.js';

export const LIB = { rand: () => Math.random(), clips: null, bodies: new Map(), jobs: new Map() };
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
const FACE_GLSL = `
attribute vec4 aFace; uniform vec4 uFace; uniform vec3 uJaw; varying float vIn;
vec3 faceMove(vec3 p) {
  vIn = aFace.y;
  if (aFace.x + aFace.z + aFace.w == 0.0) return p;
  float k = uJaw.z, a = uFace.x * (aFace.x + aFace.w * 0.45);
  vec2 d = p.yz - uJaw.xy; float c = cos(a), s = sin(a);
  p.yz = uJaw.xy + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  p.x += sign(p.x) * aFace.w * uFace.w * 0.004 * k;
  p.y += aFace.z * uFace.z * 0.005 * k;
  return p;
}`;
const FACE_VS = '#include <begin_vertex>\ntransformed = faceMove(transformed);';
export const SHARED = { barryw: 'barry', helena2: 'helena', helena4: 'helena', helena5: 'helena', slade2: 'slade', slade3: 'slade', julia2: 'julia', megan: 'meg', dad2: 'dad', dorothy2: 'dorothy' };

export function loadBody(name) {
  if (!LIB.jobs.has(name)) {
    const job = Promise.all([loadClips(), loadPack(`cast/${SHARED[name] || name}.bin`), loadTex(`cast/${name}.webp`, { max: texCfg.skin }), loadTex(`cast/${name}_n.webp`, { srgb: false })]).then(([, pk, map, nrm]) => {
      const d = decodeBody(pk), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(d.UV, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(d.J, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(d.W, 4)); g.setAttribute('aReg', new THREE.BufferAttribute(d.R, 1)); g.setAttribute('aFace', new THREE.BufferAttribute(d.F, 4, true));
      g.setIndex(new THREE.BufferAttribute(d.idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.6);
      const def = { name, g, map, nrm, J: Float32Array.from(d.m.J), leg: d.m.J[1], female: !!d.m.f, eye: d.m.eye, hd: d.m.hd, jaw: d.m.jaw || [d.m.eye[1] - 0.07, 0] };
      LIB.bodies.set(name, def); return def;
    });
    job.catch(() => LIB.jobs.delete(name));
    LIB.jobs.set(name, job);
  }
  return LIB.jobs.get(name);
}

function skinMat(def, look) {
  const u = { uDye: { value: new THREE.Vector4(1, 1, 1, 0) }, uDye2: { value: new THREE.Vector4(1, 1, 1, 0) }, uFlash: { value: new THREE.Vector4() }, uAlpha: { value: 1 }, uMode: { value: 0 }, uLoc: { value: new THREE.Vector3() }, uKey: { value: new THREE.Vector3() }, uHolo: { value: new THREE.Color(look.holo || '#40c0ff') }, uFace: { value: new THREE.Vector4() }, uJaw: { value: new THREE.Vector3(def.jaw[0], def.jaw[1], def.eye[0] / 0.032) } };
  const dye = (t, c, k) => { if (!c) return; const C = new THREE.Color(c); t.value.set(C.r, C.g, C.b, k ?? 1); };
  dye(u.uDye, look.dye, look.dyeK); dye(u.uDye2, look.dye2 || look.dye, look.dyeK);
  u.uMode.value = look.holo ? 1 : look.camo ? 2 : 0;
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
    m.customProgramCacheKey = () => 'rc-holo'; m.userData.u = u; return m;
  }
  const m = LITE.on ? new THREE.MeshLambertMaterial({ map: def.map, alphaTest: 0.4, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map: def.map, normalMap: def.nrm, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  if (m.normalScale) m.normalScale.set(0.9, -0.9);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, { uRim: U.uRim, uFill: U.uFill, uTime: U.uTime, uNoise: U.uNoise, uAmb: LITE.amb, uBounce: SU.uBounce });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aReg; varying float vReg; varying vec3 vBind;' + FACE_GLSL).replace('#include <begin_vertex>', FACE_VS + '\nvReg = aReg; vBind = position;');
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\nfloat sss; uniform vec3 uBounce; varying float vReg, vIn; varying vec3 vBind; uniform vec4 uDye, uDye2, uFlash, uRim; uniform vec3 uFill, uLoc, uAmb, uKey; uniform float uAlpha, uMode; ${NOISE}`);
    f = f.replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      if (uAlpha < 0.999 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) > uAlpha) discard;
      { vec3 a = diffuseColor.rgb; float l = dot(a, vec3(0.3,0.59,0.11));
        float skin = smoothstep(0.02,0.08,a.r-a.g)*smoothstep(0.0,0.03,a.g-a.b)*step(a.g,a.r*0.8)*step(0.08,l); sss = skin;
        bool cloth = (vReg>0.5 && vReg<2.5) || vReg>4.5;
        vec4 dy = (vReg>1.5 && vReg<2.5) ? uDye2 : uDye;
        if (cloth) diffuseColor.rgb = mix(a, dy.rgb*clamp(0.35+l*5.0,0.3,2.2), dy.a*(1.0-skin));
        if (uMode>1.5 && vReg>0.5 && vReg!=4.0) { float n = nz(vBind.xy*9.0+uTime*0.7)+nz2(vBind.zy*14.0-uTime*0.5);
          vec3 ir = 0.5+0.5*cos(6.283*(n*1.2+vec3(0.0,0.33,0.67))); diffuseColor.rgb = mix(vec3(0.12,0.13,0.16), ir*0.35, 0.45)*clamp(0.6+l*3.0,0.6,1.6); } }`);
    if (!LITE.on) {
      f = f.replace('#include <roughnessmap_fragment>', 'vec3 dt = texture2D(normalMap, vNormalMapUv).rgb; float roughnessFactor = clamp(dt.b, 0.25, 0.95);')
        .replace('#include <normal_fragment_maps>', '{ vec3 mapN = vec3(dt.rg*2.0-1.0,0.0); mapN.z = sqrt(max(1.0-dot(mapN.xy,mapN.xy),0.05)); mapN.xy *= normalScale; normal = normalize(tbn*mapN); }')
        // subsurface scattering: red light wraps furthest past the terminator and glows through thin, backlit skin
        // people carry their own share of each lamp in uLoc, so a lamp close by only adds highlights
        .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );',
          'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color /= 1.0 + max(directLight.color.r, max(directLight.color.g, directLight.color.b)) / 1.6;').replaceAll('RE_Direct( directLight, geometryPosition',
          `{ float nl = dot(nonPerturbedNormal, directLight.direction); vec3 wr = vec3(0.55, 0.22, 0.12);
             vec3 sc = max(clamp((nl + wr) / (1.0 + wr), 0.0, 1.0) - clamp(nl, 0.0, 1.0), 0.0);
             float tr = pow(clamp(dot(geometryViewDir, -normalize(directLight.direction + nonPerturbedNormal * 0.4)), 0.0, 1.0), 4.0);
             reflectedLight.directDiffuse += sss * directLight.color * diffuseColor.rgb * (sc * 0.45 + tr * vec3(0.5, 0.12, 0.05) * 0.35); }
           RE_Direct( directLight, geometryPosition`))
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
 { vec3 kd = (viewMatrix*vec4(uKey,0.0)).xyz; float kl = length(kd); float nd = dot(normal, kd/max(kl,1e-3)); float wrapL = clamp(nd*0.6+0.45, 0.0, 1.0);
   vec3 wr = vec3(0.5, 0.2, 0.1)*sss; vec3 sc = clamp((vec3(nd*0.6+0.45) + wr*0.5) / (1.0 + wr*0.5), 0.0, 1.0);
   vec3 lit = mix(vec3(wrapL*wrapL), sc*sc*vec3(1.0+0.25*sss, 1.0, 1.0-0.05*sss), sss);
   irradiance += uLoc*mix(vec3(1.0), 0.35+1.15*lit+0.1, min(kl,1.0)) + uFill*(0.55+0.45*normal.z);
   irradiance += uBounce*(0.5-0.5*(vec4(normal,0.0)*viewMatrix).y); }`);
    } else f = f.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n irradiance += uAmb*3.0 + uLoc;');
    f = f.replace('#include <opaque_fragment>', `{ float fr = pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),3.0);
        outgoingLight += uRim.rgb*uRim.a*fr*(0.4+0.6*clamp(normal.y*0.5+0.6,0.0,1.0))*(0.3+diffuseColor.rgb*2.0);
        // inside the mouth: lit from the front whatever way the surface faces, fading to a warm dark
        if (vIn > 0.0) { vec3 amb = (uLoc + uFill + uAmb*3.0)*0.32 + 0.04;
          vec3 cav = max(outgoingLight, diffuseColor.rgb*amb)*(0.9-0.6*vIn) + amb*vec3(0.12,0.04,0.03);
          outgoingLight = mix(outgoingLight, cav, min(1.0, vIn*2.5)); }
        if (uMode>1.5) outgoingLight += diffuseColor.rgb*(0.08+fr*1.5);
        outgoingLight += uFlash.rgb*uFlash.a*(0.3+fr*2.0); }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'rc-skin';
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

// Leaning back in the memory chair, legs out in front.
function recline(P, def) {
  P.h[1] = 0.66 / def.leg; rx(P, 'hips', -0.75); rx(P, 'neck', 0.18); rx(P, 'head', 0.12);
  const down = [0, -1, 0];
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    aimLimb(P, 'th' + s, down, 0.06 * k, 0.12, 1); aimLimb(P, 'sh' + s, down, 0.04 * k, -0.45, 1); aimLimb(P, 'ft' + s, [0, 0, 1], 0.1 * k, 0.8, 0.6);
  }
}

// Position and orientation of a bone in model space.
function place(P, def, i, pos, q) {
  const J = def.J, p = PAR[i];
  if (p < 0) { pos.set(P.h[0] * def.leg, P.h[1] * def.leg, P.h[2] * def.leg + J[2]); return q.fromArray(P.q, i * 4).normalize(); }
  place(P, def, p, pos, q);
  pos.add(_a.set(J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]).applyQuaternion(q));
  return q.multiply(_q.fromArray(P.q, i * 4).normalize());
}
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const basis = (x, y, out) => { _x.copy(x).normalize(); _z.crossVectors(_x, y).normalize(); _y.crossVectors(_z, _x); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };
// Rotation taking the bind frame (bx, by) onto the posed frame (x, y).
const _b0 = new THREE.Quaternion();
const turnTo = (bx, by, x, y, out) => basis(x, y, out).multiply(basis(bx, by, _b0).invert());

// Where a telephone receiver sits against the right ear, in the head's bind space.
function receiverAt(def) {
  const [, ey, ez] = def.eye, w = clamp(def.hd?.[0] || 0.09, 0.075, 0.095);
  const ear = new THREE.Vector3(-w - 0.012, ey - 0.012, ez - 0.085), mouth = new THREE.Vector3(-w + 0.012, ey - 0.115, ez + 0.035);
  const up = ear.clone().sub(mouth).normalize(), face = new THREE.Vector3(1, 0, -0.25);
  const side = new THREE.Vector3().crossVectors(face, up).normalize(); face.crossVectors(up, side);
  // local frame: +x toward the face, +y toward the ear
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(face, up, side));
  return { at: ear.add(mouth).multiplyScalar(0.5), q };
}
const IK = { s: new THREE.Vector3(), h: new THREE.Vector3(), t: new THREE.Vector3(), e: new THREE.Vector3(), d: new THREE.Vector3(), n: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3(),
  qc: new THREE.Quaternion(), qh: new THREE.Quaternion(), qt: new THREE.Quaternion(), qu: new THREE.Quaternion(), qf: new THREE.Quaternion() };
// The grip on the receiver, in the receiver's frame: wrist position and hand orientation.
export function grip(def) {
  if (def.grip) return def.grip;
  const R = receiverAt(def);
  // bind hand: fingers along -x, palm toward -y, thumb toward +z. Here the palm faces the head and the fingers run up and back.
  const fingers = new THREE.Vector3(0, 0.9, -0.45).normalize(), palm = new THREE.Vector3(1, 0, 0);
  const q = turnTo(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0), fingers, palm, new THREE.Quaternion());
  const wrist = fingers.clone().multiplyScalar(-0.08).addScaledVector(palm, -0.042); wrist.y -= 0.02;
  return def.grip = { R, q, wrist };
}
function toEar(P, def, w) {
  const J = def.J, G = grip(def), { s, h, t, e, d, n, u, f, qc, qh, qt, qu, qf } = IK;
  copyPose(TMP, P);
  place(P, def, B.head, h, qh);
  qt.copy(qh).multiply(G.R.q);
  t.copy(G.wrist).applyQuaternion(qt).add(u.copy(G.R.at).sub(f.set(J[B.head * 3], J[B.head * 3 + 1], J[B.head * 3 + 2])).applyQuaternion(qh)).add(h);
  qt.multiply(G.q);
  place(P, def, B.clavR, s, qc);
  const off = (i, o) => o.set(J[i * 3] - J[PAR[i] * 3], J[i * 3 + 1] - J[PAR[i] * 3 + 1], J[i * 3 + 2] - J[PAR[i] * 3 + 2]);
  s.add(off(B.uaR, u).applyQuaternion(qc));
  const L1 = off(B.faR, u).length(), L2 = off(B.handR, f).length();
  d.subVectors(t, s); const len = clamp(d.length(), 0.1, (L1 + L2) * 0.995); d.normalize();
  n.set(-0.15, -1, 0.5).applyQuaternion(qc); n.addScaledVector(d, -n.dot(d)).normalize();
  const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len);
  e.copy(s).addScaledVector(d, a).addScaledVector(n, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
  t.copy(s).addScaledVector(d, len);
  // in the bind pose the elbow bends toward +z
  const hinge = new THREE.Vector3().crossVectors(d, n).negate(), bindHinge = new THREE.Vector3(0, 1, 0);
  const bu = off(B.faR, new THREE.Vector3()), bf = off(B.handR, new THREE.Vector3());
  turnTo(bu, bindHinge, u.subVectors(e, s), hinge, qu);
  turnTo(bf, bindHinge, f.subVectors(t, e), hinge, qf);
  const set = (b, parent, world) => _q.copy(parent).invert().multiply(world).toArray(P.q, B[b] * 4);
  set('uaR', qc, qu); set('faR', qu, qf); set('handR', qf, qt);
  for (const [b, c] of [['fingR', 1.05], ['fing2R', 1.1]]) _q.setFromAxisAngle(_a.set(0, 0, 1), c).toArray(P.q, B[b] * 4);
  for (const b of ['uaR', 'faR', 'handR', 'fingR', 'fing2R']) {
    const o = B[b] * 4; _q.fromArray(TMP.q, o).slerp(_w.fromArray(P.q, o), w).toArray(P.q, o);
  }
}

// Brings one hand to a point in model space, the elbow hanging down and out.
function reachTo(P, def, side, tx, ty, tz, curl = 1) {
  const J = def.J, k = side === 'L' ? 1 : -1, { s, t, e, d, n, u, f, qc, qu, qf } = IK;
  const off = (i, o) => o.set(J[i * 3] - J[PAR[i] * 3], J[i * 3 + 1] - J[PAR[i] * 3 + 1], J[i * 3 + 2] - J[PAR[i] * 3 + 2]);
  const ua = B['ua' + side], fa = B['fa' + side], ha = B['hand' + side];
  place(P, def, B['clav' + side], s, qc); s.add(off(ua, u).applyQuaternion(qc));
  const bu = off(fa, new THREE.Vector3()), bf = off(ha, new THREE.Vector3()), L1 = bu.length(), L2 = bf.length();
  d.subVectors(t.set(tx, ty, tz), s); const len = clamp(d.length(), 0.1, (L1 + L2) * 0.99); d.normalize();
  n.set(0.6 * k, -1, -0.2); n.addScaledVector(d, -n.dot(d)).normalize();
  const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len);
  e.copy(s).addScaledVector(d, a).addScaledVector(n, Math.sqrt(Math.max(0, L1 * L1 - a * a))); t.copy(s).addScaledVector(d, len);
  const hinge = new THREE.Vector3().crossVectors(d, n).multiplyScalar(k), bindHinge = new THREE.Vector3(0, -k, 0);
  turnTo(bu, bindHinge, u.subVectors(e, s), hinge, qu); turnTo(bf, bindHinge, f.subVectors(t, e), hinge, qf);
  _q.copy(qc).invert().multiply(qu).toArray(P.q, ua * 4); _q.copy(qu).invert().multiply(qf).toArray(P.q, fa * 4);
  // palm turned inward, fingers carrying on from the forearm
  turnTo(new THREE.Vector3(k, 0, 0), new THREE.Vector3(0, -1, 0), f.clone().add(new THREE.Vector3(-0.3 * k, 0.3, 0.3)), new THREE.Vector3(-k, -0.3, 0), IK.qt);
  _q.copy(qf).invert().multiply(IK.qt).toArray(P.q, ha * 4);
  for (const b of ['fing', 'fing2']) _q.setFromAxisAngle(_a.set(0, 0, 1), -k * curl).toArray(P.q, B[b + side] * 4);
}

// Static poses layered over clips.
const POSES = {
  lie: { clip: 'knock', t: 9 }, sit: { clip: 'sit' }, recline: { clip: 'sit' }, crouch: { clip: 'crouch' }, float: { clip: 'float' },
  work: { clip: 'work' }, talk: { clip: 'talk' }, stun: { clip: 'stun' }, idle2: { clip: 'idle2' }, idle3: { clip: 'idle3' }, reach: { clip: 'reach', t: 0.4 },
  shield: { clip: 'shield' }, fall: { clip: 'fall' },
};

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
    this.t = LIB.rand() * 5; this.phase = LIB.rand(); this.state = ''; this.fade = 1; this.fadeT = 0.2; this.init = false;
    this.sp = 0; this.move = 0; this.lookA = 0; this.lookP = 0; this.talkW = 0; this.guardW = 0; this.lean = 0; this.flinch = 0;
    this.jaw = 0; this.lips = 0; this.brow = 0; this.energy = 0;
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

  loco(P, dt, s) {
    const C = LIB.clips, F = this.def.female, sp = s.speed || 0;
    this.sp = this.init ? damp(this.sp, sp, 12, dt) : sp;
    const v = this.sp / (this.def.leg * (this.look.h || 1));
    const walk = C[this.look.walk || (F ? 'walkF' : 'walk')], jog = C[F ? 'jogF' : 'jog'], run = C[F ? 'runF' : 'run'];
    let a = walk, b = jog, k;
    if (v > run.v) { a = run; b = C.sprint; k = clamp((v - run.v) / (C.sprint.v - run.v), 0, 0.6); }
    else if (v > jog.v) { a = jog; b = run; k = (v - jog.v) / (run.v - jog.v); }
    else k = sat((v - walk.v * 1.2) / (jog.v * 0.85 - walk.v * 1.2));
    this.phase += dt * Math.min(v, 11) / lerp(a.v * a.d, b.v * b.d, k);
    sample(C[this.look.idle || (F ? 'idleF' : 'idle')], this.t, P);
    this.talkW = damp(this.talkW, s.talk && !s.phone ? 0.8 : 0, 5, dt);
    if (this.talkW > 0.01) blend(P, sample(C.talk, this.t, TMP), this.talkW, UPPER);
    this.guardW = this.init ? damp(this.guardW, s.sneak ? 1 : 0, 8, dt) : +!!s.sneak;
    if (this.guardW > 0.01) blend(P, sample(C.crouch, this.t, TMP), this.guardW * (sp > 0.3 ? 0.45 : 1));
    const mv = sat((sp - 0.12) / 0.6); this.move = this.init ? damp(this.move, mv, 14, dt) : mv;
    if (this.move > 0.01) {
      sample(a, this.phase * a.d, TMP); if (k > 0.01) blend(TMP, sample(b, this.phase * b.d, TMP2), k);
      blend(P, TMP, this.move);
      if (s.limp) { rz(P, 'spine', Math.sin(this.phase * 6.283) * 0.12); rx(P, 'chest', 0.12); }
    }
  }

  // relaxed weightless drift
  drift(P, s) {
    const C = LIB.clips; sample(C[this.def.female ? 'idleF' : 'idle'], this.t * 0.6, P);
    blend(P, sample(C.float, this.t * 0.5, TMP), 0.3);
    rx(P, 'thL', -0.35); rx(P, 'shL', 0.6); rx(P, 'thR', -0.1); rx(P, 'shR', 0.35);
    this.talkW = damp(this.talkW, s.talk ? 0.7 : 0, 5, s.dt ?? 0.016);
    if (this.talkW > 0.01) blend(P, sample(C.talk, this.t, TMP), this.talkW, UPPER);
  }

  // Lips follow the voice.
  face(dt, s) {
    let o = 0, w = 0;
    if (s.talk && s.mouth) { o = s.mouth.open; w = s.mouth.wide; }
    else if (s.talk) { const t = this.t; o = sat(0.45 + 0.5 * Math.sin(t * 13) * Math.sin(t * 5.3 + 1) + 0.2 * Math.sin(t * 21)) * (Math.sin(t * 1.7) > -0.6 ? 1 : 0.1); w = 0.3; }
    if (!o && this.jaw < 0.002 && this.energy < 0.002) return;
    this.jaw = damp(this.jaw, o, o > this.jaw ? 32 : 20, dt); this.lips = damp(this.lips, o > 0.05 ? w * 2 - 0.5 : 0, 14, dt);
    this.energy = damp(this.energy, o, 3, dt); this.brow = damp(this.brow, sat((o - this.energy) * 2.5) * 0.8 + this.energy * 0.3, 6, dt);
    this.u.uFace.value.set(this.jaw * T.jawOpenRad, 0, this.brow, this.lips);
  }

  // s: {x,y,z,yaw,speed,st,stT,act,clip,pose,talk,mouth,combat,look,lookP,wind}
  update(dt, s) {
    const C = LIB.clips, P = this.tgt, T = s.stT || 0, st = s.st || 'move';
    this.t += dt; s.dt = dt;
    let key = 'loco', fadeT = 0.18, pitch = 0, lift = 0;
    const play = (n, t) => sample(C[n] || C.idle, t, P);
    if (st === 'hurt') { key = 'hurt'; fadeT = 0.06; play('hit', T); }
    else if (st === 'fall') { key = 'lie'; fadeT = 0.1; play('knock', T * 0.8); }
    else if (st === 'stun') { key = 'stun'; fadeT = 0.1; play('stun', this.t * 1.5); rx(P, 'spine', 0.25); }
    else if (st === 'use') { key = 'use'; fadeT = 0.15; play('work', this.t * 1.3); }
    else if (s.clip) { key = 'c' + s.clip; play(s.clip, s.clipT ?? this.t); }
    else if (s.pose && POSES[s.pose] && !(s.speed > 0.3 && !['float'].includes(s.pose))) {
      const p = POSES[s.pose]; key = s.pose; fadeT = 0.3; play(p.clip, p.t ?? this.t);
      if (s.pose === 'sit') {
        if (s.floor) floorSit(P);
        this.talkW = damp(this.talkW, s.talk && !s.hands ? 0.5 : 0, 5, dt);
        if (this.talkW > 0.01) blend(P, sample(C.talk, this.t, TMP), this.talkW, UPPER);
        if (s.hands) { reachTo(P, this.def, 'L', ...s.hands[0]); reachTo(P, this.def, 'R', ...s.hands[1]); }
      }
      if (s.pose === 'recline') recline(P, this.def);
      if (s.pose === 'float') { this.drift(P, s); pitch = Math.sin(this.t * 0.7) * 0.12 - 0.08 + clamp((s.speed || 0) * 0.2, 0, 0.8); lift = Math.sin(this.t * 0.9) * 0.06; }
    } else if (s.zeroG) { key = 'float'; fadeT = 0.3; this.drift(P, s); pitch = clamp((s.speed || 0) * 0.2, 0, 0.8); lift = Math.sin(this.t * 0.9) * 0.06; }
    else this.loco(P, dt, s);

    if (this.flinch > 0.01) { if (st !== 'hurt') { rx(P, 'chest', -0.2 * this.flinch); rx(P, 'head', -0.2 * this.flinch); } this.flinch = damp(this.flinch, 0, 12, dt); }
    this.lean = damp(this.lean, key === 'loco' ? clamp(((s.speed || 0) - this.sp) * 0.05, -0.12, 0.15) : 0, 10, dt);
    rx(P, 'spine', this.lean + (this.look.hunch || 0));
    if (s.pose !== 'lie') {
      this.lookA = this.init ? damp(this.lookA, clamp(s.look || 0, -1.1, 1.1), 6, dt) : clamp(s.look || 0, -1.1, 1.1);
      this.lookP = damp(this.lookP, clamp(s.lookP || 0, -0.4, 0.4), 6, dt);
      ry(P, 'neck', this.lookA * 0.4); ry(P, 'head', this.lookA * 0.6); rx(P, 'head', this.lookP);
      if (s.talk) { const e = s.mouth ? 0.4 + this.energy * 1.6 : 1; rx(P, 'head', (Math.sin(this.t * 7) * 0.025 + Math.sin(this.t * 3.1) * 0.03) * e); }
    }
    this.earW = this.init ? clamp((this.earW || 0) + (s.phone ? dt : -dt) / TUNE.phoneLiftSec, 0, 1) : +!!s.phone;
    if (this.earW > 0) toEar(P, this.def, smooth(this.earW));
    if (this.receiver) this.receiver.visible = this.earW > 0.35;
    this.face(dt, s);
    if (key !== this.state) { if (this.init) { copyPose(this.from, this.cur); this.fade = 0; this.fadeT = fadeT; } this.state = key; }
    if (!this.init) { copyPose(this.cur, P); this.fade = 1; this.init = true; }
    else { this.fade = Math.min(1, this.fade + dt / this.fadeT); copyPose(this.cur, P); if (this.fade < 1) blend(this.cur, this.from, 1 - smooth(this.fade)); }

    const q = this.cur.q, h = this.cur.h, leg = this.def.leg;
    for (let i = 0; i < NB; i++) this.bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    this.bones[0].position.set(h[0] * leg, h[1] * leg, h[2] * leg + this.def.J[2]);
    this.pitch = damp(this.pitch || 0, pitch, 4, dt);
    this.pivot.rotation.x = this.pitch; this.pivot.position.set(0, 0.9 - Math.cos(this.pitch) * 0.9 + lift + (s.lift || 0), -Math.sin(this.pitch) * 0.9);
    this.root.position.set(s.x, s.y || 0, s.z); this.root.rotation.y = s.yaw || 0;
  }
}
