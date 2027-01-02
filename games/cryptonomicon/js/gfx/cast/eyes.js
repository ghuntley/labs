// Eyes: an iris seen through a refracting cornea, a pupil that answers the light, a veined
// sclera shaded by the lids, and the wet glint and tear line on top.
import * as THREE from '../three.js';
import { EYES } from './eyedata.js';
import { T } from '../../../core/tuning.js';
import { clamp, damp } from '../../../core/util.js';
import { STAGE } from './light.js';

const FALLBACK = [0.017, -0.01, 0.014, 0.003, -0.0055, 0.001, -0.0018, 0.38, 0.28, 0.2];

export function eyeUniforms(f, look) {
  const e = EYES[f.head.name?.slice(2)] || FALLBACK, J = f.J;
  const iris = look.eyes != null ? new THREE.Color(look.eyes) : new THREE.Color().setRGB(e[7], e[8], e[9], THREE.SRGBColorSpace);
  // the iris sits a touch below the middle of the opening, its top under the upper lid
  const drop = (e[3] + e[4]) / 2 + 0.0008;
  iris.lerp(new THREE.Color(0.1, 0.09, 0.08), 0.35).multiplyScalar(0.75);
  return {
    uEyeC: { value: new THREE.Vector4(J[78], J[79], J[80], e[0]) },
    uLids: { value: new THREE.Vector4(e[1], e[2], e[3], e[4]) },
    uLids2: { value: new THREE.Vector4(e[5], e[6], drop, T.irisM) }, uToe: { value: clamp((e[1] + e[2]) / 2 - 0.0004, -0.002, 0.0035) },
    uIris: { value: iris },
    uGaze: { value: new THREE.Vector4(0, 0, 0.34, 0) }, // yaw, pitch, pupil, lids closed
  };
}

// Keep the shader in step with where the eyes look and how open they are.
export function driveEyes(a, F, dt) {
  const g = a.u.uGaze.value;
  const light = STAGE.on ? (STAGE.amb.r + STAGE.amb.g + STAGE.amb.b) / 3 * STAGE.exposure + (STAGE.indoor ? 0 : 0.3) : 0.4;
  const mood = F.mood === 'fear' || F.mood === 'surprise' || F.mood === 'tender' || F.mood === 'excited' ? 0.08 * F.k : F.mood === 'angry' || F.mood === 'cold' ? -0.04 * F.k : 0;
  const want = clamp(0.46 - light * 0.3 + mood + Math.sin(a.t * 0.7) * 0.012, 0.26, 0.55);
  g.set(F.gx, F.gy, dt ? damp(g.z, want, 2.5, dt) : want, clamp(Math.max(F.shut || 0, F.w.blink || 0) + (F.w.squint || 0) * 0.25 - (F.w.wide || 0) * 0.3, -0.3, 1));
}

export const EYE_VPARS = `uniform vec4 uEyeC, uGaze; varying vec3 vEye; varying vec3 vEyeV; varying vec3 vEyeH;
vec3 gazeRot(vec3 p) { float cx = cos(uGaze.y), sx = sin(uGaze.y), cy = cos(uGaze.x), sy = sin(uGaze.x);
  p = vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx); return vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy); }
`;
// after skinning: where on the eyeball, and the way to the camera in the eyeball's own frame
export const EYE_VERT = `vEye = vec3(0.0, 0.0, 1.0); vEyeV = vEye; vEyeH = vEye;
if (aInfo.y > 0.5 && aInfo.y < 1.5) {
  float sd = position.x < 0.0 ? -1.0 : 1.0; vec3 ctr = vec3(uEyeC.x * sd, uEyeC.yz);
  vEye = (position - ctr) / uEyeC.w; vEyeH = gazeRot(vEye) * vec3(sd, 1.0, 1.0);
  mat3 sm = mat3(modelMatrix) * mat3(skinMatrix);
  vEyeV = normalize((cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz) * sm);
}`;

export const EYE_PARS = `uniform sampler2D tEye; uniform vec4 uEyeC, uGaze, uLids, uLids2; uniform vec3 uIris; uniform float uToe; varying vec3 vEye; varying vec3 vEyeV; varying vec3 vEyeH;`;

export const EYE_SURF = `float eOcc = 1.0, eIris = 0.0, eTear = 0.0; vec2 eQ = vec2(0.0); float eWin = 0.0;
if (eye > 0.5) {
  float R = uEyeC.w, IR = uLids2.w / R;
  vec3 e = normalize(vEye), v = normalize(vEyeV);
  vec2 ec = e.xy - vec2(uToe * (vBind.x < 0.0 ? -1.0 : 1.0), uLids2.z) / R;
  float r0 = length(ec), aa = max(fwidth(r0), 0.003);
  // bend the view ray at the cornea and follow it down to the iris
  vec3 rd = refract(-v, e, 1.0 / 1.376);
  float zp = sqrt(1.0 - IR * IR) - IR * 0.12;
  vec2 ip = ec + rd.xy * clamp((zp - e.z) / min(rd.z, -0.15), 0.0, 0.4);
  float soft = max(IR * 0.14, aa);
  eIris = (1.0 - smoothstep(IR - soft, IR + soft, r0)) * step(0.0, e.z);
  vec2 q = ip / IR; float r = length(q), pu = uGaze.z; eQ = q;
  float rr = r < pu ? r / pu * 0.34 : 0.34 + (r - pu) / (1.0 - pu) * 0.66;
  vec2 qd = q / max(r, 1e-4); qd.x *= vBind.x < 0.0 ? -1.0 : 1.0;
  vec3 it = texture2D(tEye, 0.5 + qd * min(rr, 1.0) * 0.25).rgb;
  vec3 inner = uIris * vec3(1.3, 1.05, 0.75) + vec3(0.01, 0.006, 0.002);
  vec3 iris = mix(uIris, inner, it.g * 0.6) * mix(1.0, it.r * 2.0, 1.0) * (1.0 - 0.65 * smoothstep(0.7, 1.0, r)) * (0.7 + 0.5 * smoothstep(0.5, -0.8, q.y));
  float pw = max(pu * 0.12, aa / IR);
  iris = mix(vec3(0.004), iris, smoothstep(pu - pw, pu + pw, r));
  // the opening between the lids, fixed to the head
  vec2 h = normalize(vEyeH).xy * R;
  float u = clamp((h.x - uLids.x) / (uLids.y - uLids.x), 0.0, 1.0), uc = clamp((uLids2.x - uLids.x) / (uLids.y - uLids.x), 0.3, 0.7);
  float arc = pow(max(sin(1.5708 * (u < uc ? u / uc : (1.0 - u) / (1.0 - uc))), 0.0), 0.6);
  float top = mix(uLids2.y, mix(uLids.z + 0.0006, uLids.w, clamp(uGaze.w, -0.3, 1.0)), arc), bot = mix(uLids2.y, uLids.w - 0.0004, arc);
  float dTop = top - h.y, dBot = h.y - bot, edge = min(u, 1.0 - u);
  eOcc = mix(0.22, 1.0, smoothstep(0.0, 0.0055, dTop)) * mix(0.6, 1.0, smoothstep(-0.0003, 0.002, dBot)) * mix(0.4, 1.0, smoothstep(0.0, 0.35, edge));
  eTear = (1.0 - smoothstep(0.0002, 0.0009, abs(dBot - 0.0005))) * smoothstep(0.1, 0.3, edge);
  vec3 st = texture2D(tEye, 0.5 + clamp(e.xy * (0.25 / IR), -0.5, 0.5)).rgb;
  vec3 scl = vec3(0.4, 0.355, 0.33);
  scl = mix(scl * vec3(0.85, 0.88, 0.95), scl, smoothstep(IR, IR * 1.5, r0));
  float corner = 1.0 - smoothstep(0.0, 0.4, edge);
  scl = mix(scl, vec3(0.36, 0.2, 0.17), clamp(corner * 0.6 + st.b * 0.4, 0.0, 0.8));
  scl = mix(scl, vec3(0.34, 0.15, 0.13), (1.0 - smoothstep(0.03, 0.14, u)) * 0.8);
  c = mix(scl, iris, eIris) * (eOcc + (1.0 - eOcc) * vec3(0.12, 0.07, 0.06));
  // a soft window of light always sits somewhere above and beside whoever is looking
  vec3 up = normalize(vec3(0.0, 1.0, 0.0) - v * v.y), rt = cross(up, v);
  vec2 gd = (ec - (up.xy * 0.3 + rt.xy * 0.32) * IR - v.xy * 0.12) * R;
  float gw = length(gd * vec2(1.0, 0.8)), gf = max(aa * R, 0.00015), gr = 0.0007, g2 = max(gr, gf);
  eWin = (1.0 - smoothstep(g2 - gf, g2 + gf, gw)) * (gr * gr) / (g2 * g2) + exp(-gw * gw / 6e-6) * 0.04;
  rough = 0.5; mn = vec2(0.0); ao = 1.0;
}`;

export const EYE_LIGHT = `float cOcc = 1.0, cIris = 0.0; vec2 cQ = vec2(0.0); vec3 cGlint = vec3(0.0), cNc = vec3(0.0, 0.0, 1.0);`;
export const EYE_DIRECT = `if (cEye > 0.5) {
  float d0 = saturate(nl); vec3 lam = m.diffuseContribution * RECIPROCAL_PI;
  // the cornea gathers light onto the far side of the iris
  float caus = 1.0 + cIris * 0.9 * saturate(dot(normalize(cQ + 1e-4), -normalize(l.direction.xy + 1e-4))) * smoothstep(0.2, 0.8, length(cQ));
  o.directDiffuse += l.color * lam * (saturate(nl * 0.55 + 0.45) * 0.75 * caus - d0);
  float nh = saturate(dot(cNc, normalize(l.direction + V)));
  cGlint += l.color * (pow(nh, 700.0) * 5.0 + pow(nh, 90.0) * 0.06) * step(-0.1, nl);
}`;
export const eyeFinal = k => `if (eye > 0.5) {
  vec3 V = geometryViewDir, Rf = reflect(-V, cNc);
  float here = cLum(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) / max(cLum(material.diffuseContribution), 0.02);
  float fr = 0.025 + 0.5 * pow(1.0 - saturate(dot(geometryNormal, V)), 5.0);
  float sky = smoothstep(-0.2, 0.7, (vec4(Rf, 0.0) * viewMatrix).y);
  float vis = smoothstep(0.15, 0.45, cOcc);
  vec3 gl = cGlint / (1.0 + cLum(cGlint) / max(here * 3.0, 0.05));
  reflectedLight.directSpecular = (gl * vis + here * (vis * (eWin * ${k} * (0.5 + 0.5 * cIris) + fr * sky * 1.5) + eTear * 0.35)) ;
  reflectedLight.indirectSpecular = vec3(0.0);
}`;
