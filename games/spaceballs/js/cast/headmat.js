// Shading of principal heads: skin that scatters light, wet eyes, the inside of the mouth, and hair.
// The light model and the eye are adapted in part from games/the-matrix/cast/shaders.js and skinlight.js.
import * as THREE from '../gfx/three.js';
import { adopt } from '../gfx/seams.js';
import { U, settings, noiseTexture, look } from '../gfx/materials.js';
import { K as T } from './tune.js';
import { SKIN_PARS, SKIN_DIRECT, SKIN_SETUP, SKIN_FINISH } from './skin.js';

const f = v => (+v).toFixed(4);

const COMMON = `
uniform vec4 uFx; uniform vec4 uFx2; uniform vec4 uFx3; uniform vec4 uBody; uniform vec4 uHead;
uniform vec3 uRim; uniform vec3 uFill; uniform vec3 uTint; uniform vec3 uBounce; uniform vec3 uSunV; uniform vec3 uKey; uniform vec3 uKeyD; uniform vec3 uGlowC;
uniform sampler2D uNoise;
`;

// The same effects the body wears (body.js), so that head and body change together.
const FX_PRE = `
float nz = texture2D(uNoise, vBind.xy * 2.3 + vBind.z * 1.3).r, burn = 0.;
if (uFx2.x > 0.) { float e = nz * .55 + (vBind.y / uBody.x) * .45 - (uFx2.x * 1.15 - .08); if (e < 0.) discard; burn = 1. - smoothstep(0., .07, e); }
`;
const FX_SURF = `
diffuseColor.rgb *= uTint;
if (uFx2.w > 0.) { float s = smoothstep(.25, .7, nz * .7 + texture2D(uNoise, vBind.zy * 7.).g * .5) * uFx2.w;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .016, .015), clamp(s * 1.3 + uFx2.w * .35, 0., .93) * (1. - hEye)); roughnessFactor = mix(roughnessFactor, .95, uFx2.w); hSSS *= 1. - uFx2.w * .7; }
if (uFx3.z > 0.) { vec3 hd = (vBind - uHead.xyz) / uHead.w;
  float zone = hHair * .45 + (1. - hHair) * smoothstep(.0, .06, hd.y + (nz - .5) * .08) * .3;
  float s = clamp(zone, 0., 1.) * uFx3.z * (.65 + .5 * nz);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .025, .022) + vec3(.12, .1, .09) * step(.72, texture2D(uNoise, vBind.xy * 30.).b), clamp(s, 0., .95)); hSpec *= 1. - .6 * clamp(s, 0., 1.); }
if (uFx3.x > 0.) { float fr = smoothstep(.35, .65, nz + .25 * normalize(vBN).y);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.45, .65, .85), vec3(.85, .93, 1.), fr), uFx3.x * (.55 + .4 * fr)); roughnessFactor = mix(roughnessFactor, mix(.15, .7, fr), uFx3.x); hSSS *= 1. - uFx3.x; }
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .82, .86), uFx.y); metalnessFactor = mix(metalnessFactor, 1., uFx.y); roughnessFactor = mix(roughnessFactor, .16, uFx.y);
`;
const FX_POST = `{
vec3 V = normalize(vViewPosition); float nv = saturate(dot(normal, V)), t = uFx.w;
outgoingLight += vec3(1., .85, .7) * uFx.x * (.4 + 1.2 * (1. - nv));
if (uFx3.y > 0.) outgoingLight += uGlowC * uFx3.y * (.12 + 1.6 * pow(1. - nv, 2.)) * (.75 + .5 * nz);
float lum = dot(outgoingLight, vec3(.3, .59, .11));
if (uFx.z > 0.) { float scan = .65 + .35 * sin(vBind.y * 260. + t * 6.), roll = smoothstep(.9, 1., sin(vBind.y * 4. - t * 2.));
  outgoingLight = mix(outgoingLight, vec3(.25, .6, 1.) * (.2 + 1.6 * pow(1. - nv, 2.) + lum * 1.6 + roll * .5) * scan * (.9 + .1 * sin(t * 40.)), uFx.z);
  diffuseColor.a = mix(diffuseColor.a, clamp(.35 + .6 * (1. - nv) + lum * .5, 0., .9) * (.7 + .3 * scan) * diffuseColor.a, uFx.z); }
if (uFx2.y > 0.) { outgoingLight = mix(outgoingLight, vec3(.55, .75, .9) * (.15 + lum * 1.2 + 1.2 * pow(1. - nv, 2.)), uFx2.y);
  diffuseColor.a = mix(diffuseColor.a, clamp(.18 + .7 * pow(1. - nv, 1.5) + .15 * nz, 0., .85) * diffuseColor.a, uFx2.y); }
if (uFx2.z > 0.) { float sp = step(.985, fract(sin(dot(floor(vBind * 90.), vec3(12.9, 78.2, 37.7))) * 4375.5 + t * .8));
  outgoingLight = mix(outgoingLight, vec3(1., .68, .25) * (.25 + lum * 2.2 + 2. * pow(1. - nv, 2.)) + vec3(1., .9, .6) * sp * 3., uFx2.z);
  diffuseColor.a = mix(diffuseColor.a, clamp(.6 + .4 * (1. - nv) + lum * .3, 0., 1.) * diffuseColor.a, uFx2.z); }
if (uFx3.x > 0.) outgoingLight += vec3(.3, .5, .8) * uFx3.x * pow(1. - nv, 2.) * .6;
outgoingLight += uGlowC * burn * 6.;
if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = diffuseColor.rgb * uFill;
}
#include <opaque_fragment>`;


// Direct light on skin, eyes and mouth.
const DIRECT = `
${SKIN_DIRECT}
void RE_Direct_Head(const in IncidentLight L_, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial m, inout ReflectedLight R) {
  if (uFx.y > .5 || hJewel > .5) { RE_Direct_Physical(L_, P, N, V, Nc, m, R); return; }
  vec3 L = L_.direction, C = L_.color; float nl = dot(N, L), ng = dot(hNg, L);
  vec3 alb = m.diffuseContribution * RECIPROCAL_PI;
  if (hEye > .5) {
    R.directDiffuse += C * saturate(ng * .55 + .45) * .75 * alb;
    vec3 H = hSafe(L + V, N); float nh = saturate(dot(N, H));
    hGlint += C * (pow(nh, 700.) * 5. + pow(nh, 100.) * .06) * step(0., ng);
    return;
  }
  hSkin(L, C, N, V, m, R);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Head
`;

// Light on hair: a white glint off the cuticle, a coloured one from inside the fibre, light passing through,
// and the broad glow of light bouncing among many fibres, which matters most in fair hair.
const HAIR_DIRECT = `
float hKK(vec3 T, vec3 H, float e) { float d = dot(T, H); return pow(sqrt(max(0., 1. - d * d)), e); }
void RE_Direct_Hair(const in IncidentLight L_, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial m, inout ReflectedLight R) {
  if (uFx.y > .5) { RE_Direct_Physical(L_, P, N, V, Nc, m, R); return; }
  vec3 L = L_.direction, C = L_.color, alb = m.diffuseContribution; float nl = dot(N, L);
  vec3 T = hSafe(hTan, vec3(0., 1., 0.)), H = hSafe(L + V, N);
  float fair = saturate(hLum(alb) * 5.);
  // fibres scatter sideways; the mass as a whole still turns from the light
  float tl = dot(T, L), fib = sqrt(max(0., 1. - tl * tl));
  float wrap = mix(.3, .5, fair), mass = saturate((nl + wrap) / (1. + wrap));
  float deep = mix(hAO * hAO, 1., .25 + .35 * fair);
  vec3 glow = mix(alb, alb * alb / max(max(alb.r, alb.g), max(alb.b, 1e-3)), .35 * (1. - mass));
  R.directDiffuse += C * glow * RECIPROCAL_PI * mass * mix(.75, 1.15, fib) * deep * 1.2;
  // through the fibres at the outline
  float tt = pow(saturate(dot(V, -L)), 5.) * (.4 + .6 * (1. - saturate(dot(N, V))));
  R.directDiffuse += C * tt * (alb * 1.6 + .01) * RECIPROCAL_PI * 2.5 * hAO * ${f(T.hairScatter)};
  vec3 T1 = hSafe(T + N * (hShift - .1), T), T2 = hSafe(T + N * (hShift + .14), T);
  float vis = smoothstep(-.25, .35, nl) * hAO * hAO;
  float r1 = hKK(T1, H, mix(160., 40., m.roughness)), r2 = hKK(T2, H, mix(50., 14., m.roughness));
  float fr = .25 + .75 * pow(1. - saturate(dot(L, H)), 3.) + .5;
  R.directSpecular += hLimit(C * vis * hSpec * ${f(T.hairShine)} * (r1 * .035 * fr + r2 * .5 * (alb + .012)), .6);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair
`;

const TBN = `mat3 hTBN(vec3 p, vec3 N, vec2 uv) { vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = det == 0. ? 0. : inversesqrt(det); return mat3(T * sc, B * sc, N); }
// tilt a normal by the slope of a height across the screen
vec3 hBump(vec3 N, float h, float k) { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec3 r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) / max(abs(det), 1e-10) * k; return hSafe(N - g / max(1., length(g) * 2.), N); }
`;

function shared(u) {
  noiseTexture();
  return { uFx: u.uFx, uFx2: u.uFx2, uFx3: u.uFx3, uBody: u.uBody, uHead: u.uHead, uTint: u.uTint, uGlowC: u.uGlowC,
    uRim: look.rim, uFill: look.fill, uKey: look.key, uKeyD: look.keyDir, uBounce: U.uBounce, uSunV: U.uSunV, uNoise: U.uNoise };
}

// u: the body's uniforms. h: this head's own.
export function headMaterial(u, h) {
  const fine = !!settings.detail;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared(u), h);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aAux; attribute vec3 aK; uniform mat3 uGaze; uniform vec3 uEyeC[2]; uniform vec4 uEyeP;
      varying vec4 vAux; varying vec3 vK; varying vec3 vBind; varying vec3 vBN; varying vec3 vEV; varying vec2 vHUv;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      bool isEye = abs(aK.x - 1.) < .5; if (isEye) objectNormal = uGaze * objectNormal;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vAux = aAux; vK = aK; vBind = position; vBN = normal; vHUv = uv; vEV = vec3(0., 0., 1.);
      if (isEye) { vec3 c = aAux.w > 0. ? uEyeC[0] : uEyeC[1]; vec3 r = uGaze * (position - c);
        transformed = c + r * (1. - .12 * smoothstep(.5, 1., uEyeP.y)); }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      if (isEye) { vec3 wp = (modelMatrix * vec4(transformed, 1.)).xyz; vEV = normalize((cameraPosition - wp) * (mat3(modelMatrix) * mat3(skinMatrix) * uGaze)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${COMMON}${SKIN_PARS}${TBN}
      ${fine ? '#define FINE' : ''}
      uniform sampler2D tAlb, tNrm, tPore, tWr, tEye, tMouth; uniform mat3 uGaze; uniform vec3 uIris, uNeck; uniform vec4 uEyeP, uLids, uWr, uSkinP;
      varying vec4 vAux; varying vec3 vK; varying vec3 vBind; varying vec3 vBN; varying vec3 vEV; varying vec2 vHUv;`)
      .replace('#include <map_fragment>', `${FX_PRE}
      float rough = .5, metal = 0., wrk = 0.; vec3 tn = vec3(0., 0., 1.);
      int kind = int(vK.x + .5);
      if (kind == 0) {
        vec3 alb = texture2D(tAlb, vHUv).rgb, nm = texture2D(tNrm, vHUv).rgb;
        float thin = vAux.x, ins = vAux.y, pore = vAux.z, lip = vAux.w, join = vK.z;
        hAO = vK.y; hIn = ins; hJoin = join; hThin = thin * (1. - ins);
        rough = mix(max(nm.b + uSkinP.x, mix(.42, .2, max(lip, 1. - step(.3, nm.b)))), ${f(T.neckRough)}, join);
        vec2 nn = (nm.xy * 2. - 1.) * uSkinP.y;
        #ifdef FINE
        vec3 pr = texture2D(tPore, vHUv * 34.).rgb, pr2 = texture2D(tPore, vHUv * 13. + .37).rgb;
        nn += ((pr.xy * 2. - 1.) + (pr2.xy * 2. - 1.) * .5) * pore * uSkinP.z;
        rough += (pr2.b - .5) * .05 * pore; alb *= 1. + (pr2.b - .5) * .03 * pore;
        hCav = mix(1., clamp(1.05 - length(pr.xy * 2. - 1.) * 1.5 + (pr2.b - .5), .5, 1.2), pore);
        vec3 wr = texture2D(tWr, vHUv).rgb; wrk = clamp(dot(wr, uWr.xyz), 0., 1.);
        alb *= 1. - vec3(.10, .15, .15) * wrk;
        #endif
        alb = mix(alb, alb * vec3(1.08, .86, .85), uWr.w * pore * (1. - join));
        alb = mix(alb, uNeck, join);
        nn *= 1. - join;
        tn = normalize(vec3(nn, 1.));
        diffuseColor.rgb = alb;
        hSSS = mix((1. - ins) * (1. - smoothstep(.7, .85, nm.b) * .8), 1., join);
        hSpec = mix((1. - ins) * (1. - smoothstep(.65, .85, nm.b) * .7), 1., join) * smoothstep(.3, .8, hAO) * uSkinP.w;
        hLobe = 1. + lip;
      } else if (kind == 1) {
        hEye = 1.;
        vec3 e = normalize(vAux.xyz), v = normalize(vEV);
        const float IR = .415;
        vec2 ec = e.xy - vec2(0., uEyeP.w); float r0 = length(ec), aa = max(fwidth(r0), .004);
        vec3 rd = refract(-v, e, 1. / 1.336);
        float zp = sqrt(1. - IR * IR) - .06, tt = (zp - e.z) / min(rd.z, -.1);
        vec2 ip = ec + rd.xy * clamp(tt, 0., .5);
        float soft = max(.05, aa), irisM = (1. - smoothstep(IR - soft, IR + soft * .8, r0)) * step(0., e.z);
        vec2 q = ip / IR; float r = length(q), pupil = uEyeP.x;
        float rr = r < pupil ? r / pupil * .34 : .34 + (r - pupil) / (1. - pupil) * .66;
        vec2 qd = q / max(r, 1e-4); qd.x *= vAux.w;
        vec3 it = texture2D(tEye, .5 + qd * min(rr, 1.) * .25).rgb;
        vec3 inner = mix(uIris, uIris * vec3(1.35, 1.1, .8) + vec3(.012, .008, .003), .5);
        vec3 iris = mix(uIris, inner, it.g) * mix(1., it.r * 2., .8);
        iris *= 1. - .5 * smoothstep(.72, 1.02, r);
        float pw = max(pupil * .14, aa / IR); iris *= smoothstep(pupil - pw, pupil + pw, r);
        iris *= .78 + .35 * smoothstep(.4, -.8, q.y);
        vec3 hh = normalize(uGaze * e); float hx = hh.x * vAux.w;
        float uu = clamp((hx - uLids.x) / (uLids.y - uLids.x), 0., 1.), uc = clamp(-uLids.x / (uLids.y - uLids.x), .1, .9);
        float arc = pow(max(uu < uc ? sin(1.5708 * uu / uc) : sin(1.5708 * (1. - uu) / (1. - uc)), 0.), .7);
        float mid = mix(uLids.w, uLids.z, .25), top = mix(mid, uLids.z, arc), bot = mix(mid, uLids.w, arc);
        float edge = min(uu, 1. - uu);
        float occ = mix(.3, 1., smoothstep(-.02, .34, top - hh.y)) * mix(.72, 1., smoothstep(-.02, .12, hh.y - bot)) * mix(.5, 1., smoothstep(0., .32, edge));
        vec3 st = texture2D(tEye, .5 + e.xy * .5).rgb;
        vec3 scl = vec3(.5, .45, .42) * uEyeP.z;
        scl = mix(scl * vec3(.86, .88, .95), scl, smoothstep(IR, IR * 1.4, r0)) * (1. - .25 * smoothstep(IR * 1.2, .95, r0));
        scl = mix(scl, vec3(.42, .26, .23) * uEyeP.z, clamp((1. - smoothstep(0., .38, edge)) * .5 + st.b * .3 + smoothstep(.6, .95, r0) * .25, 0., .7));
        scl = mix(scl, vec3(.32, .16, .14) * uEyeP.z, (1. - smoothstep(.02, .12, uu)) * .75);
        // the wet line along the lower lid
        float tear = (1. - smoothstep(0., .05, abs(hh.y - bot - .03))) * smoothstep(.1, .3, edge);
        diffuseColor.rgb = max(mix(scl, iris, irisM) * (occ + (1. - occ) * vec3(.10, .06, .05)), vec3(.006)) + tear * .03;
        hOcc = occ; hIris = irisM; rough = .5; hSpec = 0.;
      } else if (kind == 5) {
        // the neck carried on down into the clothes
        float on = smoothstep(0., .25, vK.z);
        vec2 q = vec2(vBind.x + vBind.z * .6, vBind.y - vBind.z * .4);
        vec3 pr = texture2D(tPore, q * 60.).rgb, mo = texture2D(tPore, q * 9. + .2).rgb;
        float mott = (texture2D(uNoise, q * 5.).g - .5) * .12 + (mo.b - .5) * .08, blush = texture2D(uNoise, q * 2.3 + .4).r - .5;
        diffuseColor.rgb = uNeck * (1. + mott * on * vec3(.8, 1.1, 1.1)) * mix(vec3(1.), vec3(1.03, .93, .93), clamp(blush * 2. + .3, 0., 1.) * on);
        hAO = vK.y; rough = ${f(T.neckRough)} + (mo.b - .5) * .06 * on; hSSS = 1.; hLobe = 1.; hJoin = 1.;
        hSpec = smoothstep(.3, .8, hAO) * uSkinP.w; wrk = (pr.b + mo.b) * .5 * on;
      } else if (kind == 2) {
        diffuseColor.rgb = texture2D(tMouth, vHUv).rgb; rough = .4; hIn = 1.; hSpec = .25; hAO = .8;
      } else {
        diffuseColor.rgb = vAux.rgb; hJewel = 1.; metal = vAux.b < .6 ? 1. : 0.; rough = .22;
      }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .08, 1.);')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = metal; ${FX_SURF}`)
      .replace('#include <normal_fragment_maps>', `hNg = normal;
      if (kind == 0) { normal = hSafe(hTBN(-vViewPosition, normal, vHUv) * tn, hNg);
        #ifdef FINE
        normal = hBump(normal, -wrk, .0003);
        #endif
      } else if (kind == 5) {
        #ifdef FINE
        normal = hBump(normal, wrk, .00025);
        #endif
      }`)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      if (uFx.y < .5 && hJewel < .5) { ${SKIN_SETUP} }`)
      .replace('#include <aomap_fragment>', `{
        vec3 alb = material.diffuseContribution;
        vec3 legacy = uFill * .8 + uKey * .5;
        // what reaches this point, for light that should follow it
        vec3 irr = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(alb, vec3(.02)) + legacy;
        if (hEye > .5) {
          vec3 N = hNg, V = geometryViewDir;
          vec3 Nc = normalize(N + (N - V * dot(N, V)) * .6 * hIris), R = reflect(-V, Nc);
          vec3 W = normalize(vec3(clamp(uKeyD.x, -.6, .6) * .8, .42, .85));
          float d = length(R - W), foot = length(fwidth(R)), rad = .06, rr = max(rad, foot * .9);
          float win = (1. - smoothstep(rr * .55, rr * 1.15, d)) * (rad * rad) / (rr * rr);
          float fr = .025 + .4 * pow(1. - saturate(dot(N, V)), 5.), env = smoothstep(-.3, .8, R.y), vis = smoothstep(.2, .7, hOcc);
          float here = min(hLum(irr), 3.);
          reflectedLight.directSpecular = hLimit(hGlint, .8) * vis * (1. - smoothstep(.1, .4, foot)) + here * vis * (win * ${f(T.eyeGlint)} * (.3 + .7 * hIris) + exp(-d * d * 6.) * .06 + fr * env * 1.2);
          reflectedLight.indirectSpecular = vec3(0.);
        } else if (hIn > .5) {
          // inside the mouth light is soft and held back by the lips
          vec3 tot = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + alb * legacy;
          reflectedLight.indirectDiffuse = tot * ${f(T.mouthLight)}; reflectedLight.directDiffuse = vec3(0.);
          reflectedLight.directSpecular *= .2; reflectedLight.indirectSpecular *= .1;
        } else if (hJewel > .5) {
          vec3 rv = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
          reflectedLight.indirectSpecular += mix(vec3(.06), diffuseColor.rgb, metalnessFactor) * (.3 + 1.2 * smoothstep(.2, .8, rv.y) + .5 * step(.6, sin(atan(rv.x, rv.z) * 3.))) * clamp(hLum(uFill + uRim + uKey) * 2. + .4, .4, 1.5);
        } else {
          ${SKIN_FINISH}
        }
      }`)
      .replace('#include <opaque_fragment>', FX_POST);
  };
  mat.customProgramCacheKey = () => 'head' + (fine ? 'f' : '');
  return adopt(mat, 'body');
}

// Lashes: soft dark strands.
export function lashMaterial(u, h) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  mat.userData.keepBlend = true;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared(u), h);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBind; varying vec2 vHUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position; vHUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}${SKIN_PARS}\nuniform sampler2D tLash; uniform vec4 uLash; varying vec3 vBind; varying vec2 vHUv;`)
      .replace('#include <map_fragment>', `${FX_PRE}
      float a = texture2D(tLash, vHUv).r * uLash.a; if (a < .03) discard;
      diffuseColor = vec4(uLash.rgb, clamp(a, 0., 1.));`)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * .4 + diffuseColor.rgb * (uFill + uKey * .5); reflectedLight.directDiffuse *= .4; reflectedLight.directSpecular = vec3(0.); reflectedLight.indirectSpecular = vec3(0.);')
      .replace('#include <opaque_fragment>', FX_POST);
  };
  mat.customProgramCacheKey = () => 'lash';
  return adopt(mat, 'body');
}

// Hair. vD: along the strand, light reaching it, per-lock variation, coverage. aW: half width of a loose strand.
const HAIR_VERT = (sh, depth) => sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec3 aTan; attribute vec4 aD; attribute float aW; uniform vec3 uSwing; uniform vec4 uFx; uniform vec4 uHead;
      varying vec4 vD; varying vec3 vTan; varying vec3 vBind; varying vec3 vBN; varying vec2 vHUv;`)
  .replace('#include <begin_vertex>', `#include <begin_vertex>
      vD = aD; vBind = position; vBN = normal; vHUv = uv;
      float sw = aD.x * aD.x;
      float ph = uFx.w * 2.1 + position.x * 20. + position.z * 15. + aD.z * 6.;
      transformed += (uSwing + vec3(sin(ph), 0., cos(ph * 1.3)) * .0015) * sw;`)
  .replace('#include <project_vertex>', `#include <project_vertex>
      vTan = (modelViewMatrix * vec4(${depth ? '' : 'mat3(skinMatrix) * '}aTan, 0.)).xyz;
      if (aW != 0.) { // a loose strand turns to the eye and never thins below a pixel
        vec3 sd = cross(vTan, normalize(-mvPosition.xyz)); float sl = length(sd); sd = sl > 1e-4 ? sd / sl : vec3(1., 0., 0.);
        float px = -mvPosition.z / projectionMatrix[1][1] * .0012, w = max(abs(aW), px);
        vD.w *= clamp(abs(aW) / w * 1.6, .25, 1.);
        mvPosition.xyz += sd * sign(aW) * w; gl_Position = projectionMatrix * mvPosition; }`);

const HAIR_COVER = `
      float cov = texture2D(tHair, vHUv).r;
      vec2 tsz = vec2(textureSize(tHair, 0)), ddx = dFdx(vHUv * tsz), ddy = dFdy(vHUv * tsz);
      float mip = max(0., .5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-8)));
      float a = min(1., cov * (1. + mip * .22)) * vD.w;`;

// The shadow hair casts keeps its gaps.
export function hairDepth(u, h) {
  const mat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  mat.userData.keepBlend = true;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uFx: u.uFx, uHead: u.uHead }, h);
    sh.vertexShader = HAIR_VERT(sh, true);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tHair; varying vec4 vD; varying vec2 vHUv;')
      .replace('#include <alphatest_fragment>', `${HAIR_COVER} if (a < .4) discard;`);
  };
  mat.customProgramCacheKey = () => 'hairdepth';
  return mat;
}

export function hairMaterial(u, h, soft = false) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
  if (soft) { mat.transparent = true; mat.depthWrite = false; mat.userData.keepBlend = true; }
  else { mat.alphaTest = 0.5; mat.alphaToCoverage = !!settings.msaa; mat.userData.dither = false; }
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared(u), h);
    sh.vertexShader = HAIR_VERT(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${COMMON}${SKIN_PARS}${TBN}
      #ifndef SB_LIGHT
      bool sbCover(float a, float cut) { return a >= cut; }
      #endif
      uniform sampler2D tHair; uniform vec3 uHairC, uHairC2; uniform vec4 uHairP;
      varying vec4 vD; varying vec3 vTan; varying vec3 vBind; varying vec3 vBN; varying vec2 vHUv;`)
      .replace('#include <map_fragment>', `${FX_PRE}
      hHair = 1.;${HAIR_COVER}
      ${soft ? 'if (a < .04 || a > .62) discard; diffuseColor.a = a / .62 * .8;' : settings.msaa ? 'diffuseColor.a = a;' : 'if (!sbCover(smoothstep(.12, .8, a), .5)) discard; diffuseColor.a = 1.;'}
      float along = vD.x, hi = texture2D(tHair, vHUv - vec2(0., .5)).r, id = fract(hi * 7.13 + vD.z * 3.7);
      vec3 hc = mix(uHairC, uHairC2, clamp(vD.z * uHairP.z + along * uHairP.w, 0., 1.));
      hc = max(hc, vec3(.012, .010, .009));
      diffuseColor.rgb = hc * (.35 + 1.3 * hi) * mix(.7, 1.1, along) * (.85 + .3 * fract(vD.z * 7.31));
      hAO = vD.y;
      hSpec = uHairP.y * (.4 + 1.2 * hi) * smoothstep(.15, .8, a); hTan = hSafe(vTan, vec3(0., 1., 0.)); hShift = (hi - .5) * .35 + (id - .5) * .08 + (vD.z - .5) * .1;`)
      .replace('#include <alphatest_fragment>', settings.msaa ? '#include <alphatest_fragment>' : '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = uHairP.x;')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = 0.; ${FX_SURF}`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = hSafe(vNormal, vec3(0., 0., 1.)); nonPerturbedNormal = normal; hNg = normal;')
      .replace('#include <normal_fragment_maps>', '')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + HAIR_DIRECT)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      if (uFx.y < .5) { material.specularColor *= .25; material.specularColorBlended *= .25; material.specularF90 *= .25; }`)
      .replace('#include <aomap_fragment>', `{
        vec3 bN = inverseTransformDirection(normal, viewMatrix), alb = material.diffuseContribution, V = geometryViewDir;
        reflectedLight.indirectDiffuse += alb * uBounce * (.5 - .5 * bN.y);
        float nv0 = saturate(dot(normal, V)), kl = saturate(dot(normal, uKeyD) * .65 + .35);
        reflectedLight.indirectDiffuse += alb * (uFill * (.3 + .5 * nv0) + uKey * kl * kl * .85);
        float fair = saturate(hLum(alb) * 5.);
        reflectedLight.indirectDiffuse *= mix(hAO, 1., .15 + .3 * fair) * (.8 + .25 * bN.y);
        reflectedLight.indirectSpecular *= hAO * hAO;
        vec3 T = hSafe(hTan, vec3(0., 1., 0.)), H = normalize(uKeyD + V);
        reflectedLight.directSpecular += uKey * kl * hAO * hSpec * (hKK(hSafe(T + normal * (hShift - .1), T), H, 60.) * .05 + hKK(hSafe(T + normal * (hShift + .14), T), H, 20.) * .8 * (alb + .015));
        float edgeL = pow(1. - saturate(dot(hNg, V)), 3.) * hAO;
        reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse) * edgeL * .4;
        reflectedLight.indirectDiffuse += uRim * edgeL * (.5 + .5 * normal.y) * .3 + uRim * edgeL * saturate(dot(normal, uSunV) + .3) * (.15 + alb);
      }`)
      .replace('#include <opaque_fragment>', FX_POST);
  };
  mat.customProgramCacheKey = () => 'hair' + (soft ? 's' : '') + (settings.msaa ? 'm' : '');
  return adopt(mat, 'body');
}
