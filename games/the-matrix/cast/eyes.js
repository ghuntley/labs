// Eyes: a refracting cornea over a dished iris, a wet white shaded by the lids, and a surface that mirrors
// the surroundings and the lamps. cast/shaders.js assembles these pieces.
import { TUNING as T } from './tuning.js';

const f = v => (+v).toFixed(3);

export const EYE_VPARS = `attribute vec3 aEye; attribute float aSide; varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH; varying vec3 vEyeAx; uniform mat3 uEyeRotL; uniform mat3 uEyeRotR; uniform vec4 uEyeP; uniform vec4 uEyeQ;`;
export const EYE_VMAIN = `vEye = aEye;
// behind closed lids the eyeball draws back so it cannot show through
transformed -= normalize(aEye) * (0.0018 * smoothstep(0.5, 1.0, aSide > 0.0 ? uEyeP.y : uEyeQ.x));`;
export const EYE_VPOST = `{
  mat3 er = aSide > 0.0 ? uEyeRotL : uEyeRotR;
  mat3 sm = mat3(modelMatrix) * mat3(skinMatrix);
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vEyeV = normalize((cameraPosition - wp) * sm);
  vEyeH = vec4(er * aEye, aSide);
  vEyeAx = mat3(modelViewMatrix) * mat3(skinMatrix) * vec3(0.0, uEyeP.w, 1.0); // the axis of the eye in view space
}`;

// uEyeP: pupil, closure, brightness of the white, drop of the iris. uLids: inner x, outer x, top, bottom of the opening.
// uEyeQ: closure of the right eye, warmth of the white, strength of the limbal ring, size of the iris.
export const EYE_PARS = `varying vec3 vEye; varying vec3 vEyeV; varying vec4 vEyeH; varying vec3 vEyeAx; uniform sampler2D tEye; uniform vec3 uIris; uniform vec4 uEyeP; uniform vec4 uLids; uniform vec4 uLidsR; uniform vec4 uEyeQ;
vec3 cEyeN = vec3(0.0, 0.0, 1.0); vec3 cEyeRad = vec3(0.0); vec2 cIrisQ = vec2(0.0); vec3 cCaust = vec3(0.0); float cEyeOpen = 1.0; vec3 cEyeUp = vec3(0.0, 1.0, 0.0); vec3 cEyeRt = vec3(1.0, 0.0, 0.0);
// Stand-in surroundings for the cornea to mirror: a lit ceiling or sky, a darker floor and a few uprights.
float cEyeRoom(vec3 r, float soft){
  float s = 0.03 + soft, a = atan(r.x, r.z);
  float up = smoothstep(-s, s, r.y - 0.02);
  float cell = a * 2.5, id = floor(cell), u = fract(cell), hsh = fract(sin(id * 12.9898) * 437.585);
  float pane = smoothstep(0.2 - soft, 0.3, u) * (1.0 - smoothstep(0.7, 0.8 + soft, u)) * smoothstep(0.15 - soft, 0.22, r.y) * (1.0 - smoothstep(0.5, 0.58 + soft, r.y)) * step(0.45, hsh);
  float sky = mix(1.3, 0.8, smoothstep(0.1, 0.9, r.y)) * mix(0.6, 1.1, hsh);
  return mix(0.25, sky + pane * 2.2, up);
}`;

export const EYE_SURF = `
vec3 e = normalize(vEye); vec3 v = normalize(vEyeV);
float IR = 0.415 * (uEyeQ.w > 0.0 ? uEyeQ.w : 1.0); // iris radius / eyeball radius
vec4 lids = vEyeH.w > 0.0 ? uLids : uLidsR;
vec2 ec = e.xy - vec2(0.0, uEyeP.w);
float r0 = length(ec);
float aa = max(fwidth(r0), 0.003);
float front = step(0.0, e.z);
// the cornea is a smaller sphere set into the eyeball
const float CR = 0.56;
float cz = sqrt(max(CR * CR - r0 * r0, 0.02));
vec3 cn = normalize(vec3(ec, cz));
float cornea = (1.0 - smoothstep(IR * 0.9, IR * 1.12, r0)) * front;
// refract through it and meet the dished iris behind
vec3 rd = refract(-v, normalize(mix(e, cn, 0.85)), 1.0 / 1.376);
float zl = sqrt(1.0 - IR * IR);
float depth = 0.17 * (1.0 - 0.55 * smoothstep(0.0, IR, r0));
float tt = (zl - depth - e.z) / min(rd.z, -0.15);
vec2 ip = ec + rd.xy * clamp(tt, 0.0, 0.6);
float soft = max(0.035, aa);
float irisM = (1.0 - smoothstep(IR - soft, IR + soft * 0.7, r0)) * front;
vec2 q = ip / IR; float r = length(q);
float pupil = uEyeP.x;
// remap so the pupil can dilate: texture pupil at 0.34 of iris radius
float rr = r < pupil ? r / pupil * 0.34 : 0.34 + (r - pupil) / (1.0 - pupil) * 0.66;
vec2 qd = q / max(r, 1e-4); qd.x *= vEyeH.w;
vec3 it = texture2D(tEye, 0.5 + qd * min(rr, 1.0) * 0.25).rgb;
float il = cLum(uIris);
vec3 inner = mix(uIris, uIris * vec3(1.2, 1.05, 0.85) + vec3(0.006, 0.004, 0.002), 0.5);
vec3 iris = mix(uIris, inner, it.g) * (it.r * 2.0);
// the limbal ring, where iris meets white
float limbK = uEyeQ.z > 0.0 ? uEyeQ.z : 1.0;
float limb = smoothstep(0.78, 1.02, max(r, r0 / IR * 0.97));
iris *= 1.0 - 0.55 * limbK * limb;
// the ruff around the pupil
float pw = max(pupil * 0.1, aa / IR);
iris *= mix(0.55, 1.0, smoothstep(pupil, pupil * 1.35, r));
float inIris = smoothstep(pupil - pw, pupil + pw, r);
iris = mix(vec3(0.004), iris, inIris);
// the lid shades the upper iris
iris *= 0.8 + 0.3 * smoothstep(0.6, -0.7, q.y);

// the opening, fixed in head space
vec3 h = normalize(vEyeH.xyz); float hx = h.x * vEyeH.w;
float u = clamp((hx - lids.x) / (lids.y - lids.x), 0.0, 1.0);
float uc = clamp(-lids.x / (lids.y - lids.x), 0.1, 0.9);
float arc = u < uc ? sin(1.5708 * u / uc) : sin(1.5708 * (1.0 - u) / (1.0 - uc));
arc = pow(max(arc, 0.0), 0.75);
float mid = mix(lids.w, lids.z, 0.3);
float top = mix(mid, lids.z, arc), bot = mix(mid, lids.w, arc);
float dTop = top - h.y, dBot = h.y - bot;
float edge = min(u, 1.0 - u);
// the upper lid and its lashes shade the eye; the corners sit deep
float occ = mix(0.25, 1.0, smoothstep(-0.03, 0.34, dTop)) * mix(0.72, 1.0, smoothstep(-0.02, 0.10, dBot));
occ *= mix(0.45, 1.0, smoothstep(0.0, 0.33, edge));

vec3 st = texture2D(tEye, 0.5 + vec2(e.x * vEyeH.w, e.y) * 0.5).rgb;
vec3 scl = vec3(0.47, 0.425, 0.395) * uEyeP.z;
scl = mix(scl, scl * vec3(1.0, 0.91, 0.80), uEyeQ.y);
scl = mix(scl * vec3(0.86, 0.88, 0.93), scl, smoothstep(IR, IR * 1.3, r0));
scl *= 1.0 - 0.22 * smoothstep(IR * 1.2, 0.95, r0);
float corner = 1.0 - smoothstep(0.0, 0.35, edge);
scl = mix(scl, vec3(0.46, 0.27, 0.24) * uEyeP.z, clamp(corner * 0.4 + st.b * 0.3 + smoothstep(0.65, 0.95, r0) * 0.2, 0.0, 0.65));
scl = mix(scl, vec3(0.36, 0.16, 0.14) * uEyeP.z, (1.0 - smoothstep(0.02, 0.12, u)) * 0.8); // caruncle
vec3 col = mix(scl, iris, irisM);
diffuseColor.rgb = max(col * (occ + (1.0 - occ) * vec3(0.14, 0.07, 0.06)), vec3(0.004));
cAO = 1.0; cOcc = occ; cIris = irisM * inIris * (1.0 - limb);
cIrisQ = q;
// the meniscus of tears along the lower lid
float tw = max(0.03, fwidth(dBot) * 1.5);
cTear = (1.0 - smoothstep(0.0, tw, abs(dBot - 0.025))) * (0.03 / tw) * smoothstep(0.08, 0.3, edge) * (0.6 + 0.4 * sin(u * 23.0 + vEyeH.w * 2.0) * sin(u * 9.0));
// the wet surface in view space: the cornea bulges over the iris
vec3 N0 = cSafe(vNormal, vec3(0.0, 0.0, 1.0)), ax = cSafe(vEyeAx, N0);
vec3 off = N0 - ax * dot(N0, ax);
cEyeN = cSafe(mix(N0, cSafe(off / CR + ax * sqrt(max(1.0 - dot(off, off) / (CR * CR), 0.05)), N0), cornea), N0);
cEyeRt = cSafe(cross(vec3(0.0, 1.0, 0.0), ax), vec3(1.0, 0.0, 0.0)); cEyeUp = cross(ax, cEyeRt);
cEyeOpen = cornea;
roughnessFactor = 0.5; cSpec = 0.0; cSSS = 0.5;
`;

// Per lamp. The iris is lit from the front and gathers a crescent of light opposite the lamp.
export const EYE_DIRECT = `
  float ng = dot(cNg, L);
  reflectedLight.directDiffuse += Lc * saturate(ng * 0.55 + 0.45) * 0.85 * BRDF_Lambert(material.diffuseColor);
  vec2 lq = vec2(dot(L, cEyeRt), dot(L, cEyeUp));
  float side = length(lq);
  float cr = saturate(dot(cIrisQ, -lq / max(side, 1e-3)) * 1.3) * saturate(side * 2.0) * saturate(dot(L, cSafe(vEyeAx, N)) + 0.2);
  cCaust += Lc * cr * cr * 0.3183;
  vec3 H = cSafe(L + V, cEyeN); float nh = saturate(dot(cEyeN, H));
  cGlint += Lc * (pow(nh, 1400.0) * 14.0 + pow(nh, 160.0) * 0.12) * specK * step(-0.1, ng);`;

export const EYE_WET = `
{
  // The wet surface of the eye: highlights from the lamps, a soft window of light that is always there,
  // and a mirror of the surroundings. All scale with the light on the face.
  vec3 N = cEyeN, V = geometryViewDir;
  float here = cHere;
  vec3 R = reflect(-V, N);
  vec3 W = normalize(vec3(clamp(cKeyV.x, -0.6, 0.6) * 0.6 - 0.1, 0.36, 0.9));
  // a rounded window; widened and dimmed together when it is smaller than a pixel
  float foot = length(fwidth(R));
  vec3 wr = cSafe(cross(vec3(0.0, 1.0, 0.0), W), vec3(1.0, 0.0, 0.0)), wu = cross(W, wr);
  vec2 d = vec2(dot(R, wr), dot(R, wu));
  const vec2 rad = vec2(0.09, 0.075);
  vec2 rr = max(rad, vec2(foot * 0.8));
  float box = length(max(abs(d) - rr * 0.45, 0.0)) / (rr.x * 0.6);
  float win = (1.0 - smoothstep(0.6, 1.2, box)) * step(0.0, dot(R, W)) * (rad.x * rad.y) / (rr.x * rr.y);
  float glow = exp(-dot(d, d) * 10.0) * step(0.0, dot(R, W));
  float nv = saturate(dot(N, V));
  float fr = 0.028 + 0.6 * pow(1.0 - nv, 5.0);
  float vis = smoothstep(0.25, 0.65, cOcc);
  vec3 gl = cLimit(cGlint, 1.2) * cGain * (1.0 - smoothstep(0.15, 0.5, foot));
  vec3 tint = mix(vec3(1.0), uEyeG.rgb, uSkinG.z);
  vec3 W2 = normalize(vec3(-W.x * 0.9 + 0.15, -0.05, 0.9)); float d2 = length(R - W2);
  float r2 = max(0.04, foot * 0.8);
  float win2 = (1.0 - smoothstep(r2 * 0.4, r2 * 1.3, d2)) * (0.0016) / (r2 * r2);
  // surroundings, held in proportion to the light here
  vec3 Rw = inverseTransformDirection(R, viewMatrix);
  float room = cEyeRoom(Rw, clamp(foot * 1.5, 0.0, 0.3));
  float el = cLum(cEyeRad), lvl = max(here / max(cGain, 1e-3), 1e-5);
  vec3 env = vec3(room);
  if (el > 1e-6) { float rel = el / lvl; rel = rel / (1.0 + rel * 0.3) * 1.3; env = mix(cEyeRad / el, vec3(1.0), 0.4) * rel * mix(1.0, room, 0.5); }
  // the lids hide the upper and lower reaches of what the eye mirrors
  float open = mix(0.35, 1.0, cEyeOpen);
  vec3 wet = here * (env * fr * ${f(T.eyeMirror)} * open + (win * ${f(T.eyeGlint)} + win2 * 0.3 * ${f(T.eyeGlint)}) * (0.25 + 0.75 * cEyeOpen) + glow * 0.04 * cEyeOpen);
  reflectedLight.directSpecular = tint * ((gl * (0.3 + 0.7 * cEyeOpen) + wet) * vis + here * cTear * 0.32 * smoothstep(0.1, 0.5, cOcc));
  reflectedLight.indirectSpecular = vec3(0.0);
  // light gathered by the cornea
  reflectedLight.directDiffuse += (cLimit(cCaust, 1.0) * cGain * 0.9 + here * 0.5 * saturate(-cIrisQ.y * 1.4 + cIrisQ.x * W.x)) * cAlb * cIris * ${f(T.eyeCaustic)};
}`;
