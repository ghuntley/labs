// Shading for the cast: living skin, wet eyes, the inside of the mouth and tailored cloth.
// js/chars.js splices these pieces into the body material.
import * as THREE from './three.js';
import { armourUniforms, armUniforms } from './armour.js';

/** Which relief map goes with each skin. */
export const reliefOf = skin => (skin === 'skin_of' ? 'skin_nof' : /^skin_o/.test(skin) ? 'skin_no' : /^skin_(f|c)/.test(skin) ? 'skin_nf' : 'skin_n');

/** Skin albedo from the swatch a look names. Pale skin keeps its blood; nothing is as bright as paper. */
export function skinTint(c, base) {
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const k = 1.16 / (1 + 0.4 * l), s = 1.0;
  return c.setRGB(((l + (c.r - l) * s) * k) / base.r, ((l + (c.g - l) * s) * k) / base.g, ((l + (c.b - l) * s) * k) / base.b);
}

/** Uniforms that differ from person to person. */
export function castUniforms() {
  return { uFace: { value: new THREE.Vector4(0, 0, 0, 1) }, uBody: { value: new THREE.Vector4(1.126, 1.443, 0.2226, 0.488) }, uBody2: { value: new THREE.Vector4(0.76, 0.113, 0.525, 0.97) }, uTrim: { value: new THREE.Color(0.5, 0.4, 0.2) }, ...armourUniforms() };
}
/** Fills them for one look. uFace: x seed, y 1 when fine tailoring is worn, z 1 for people of flesh, w strength of relief. */
export function dressUniforms(u, look, B) {
  if (!look) return;
  armUniforms(u, look);
  const seed = Math.abs((look.face || []).reduce((a, w, i) => a + w * (i * 7.31 + 1.7), 0.37) * 3.1) % 1;
  const fine = look.parts.some(p => p === 'coat' || p === 'gown');
  u.uFace.value.set(seed, fine ? 1 : 0, look.kind || look.lurk ? 0 : 1, look.body === 'c' ? 0.4 : 1);
  const J = B.joints, k = B.height / 1.8;
  u.uBody.value.set(J[1][1] + 0.06 * k, J[7][1], J[7][0], J[8][0]);
  u.uBody2.value.set(J[9][0], J[14][0], J[15][1], J[14][1]);
  u.uTrim.value.set(look.trim || '#c9a24a').multiplyScalar(0.6);
}

export const CAST_PARS = `
uniform vec4 uFace, uBody, uBody2; uniform vec3 uTrim; uniform sampler2D tTailor; varying vec2 vCut;
float gSkin = 0.0, gThin = 0.0, gCav = 1.0, gMouth = 0.0; vec3 gSoft = vec3(0.0, 0.0, 1.0);
`;

export const EYE = `
// An eye drawn in its own frame: e is the direction from the centre of the eyeball, inner points toward the nose.
vec3 eyeColor(vec2 e, vec3 iris, vec3 V, float inner, out float inIris) {
  vec2 q = e - uGaze.xy; float R = 0.4;
  float r0 = length(q) / R;
  // the iris lies behind the cornea
  vec2 qi = q - V.xy / max(V.z, 0.35) * 0.09 * (1.0 - smoothstep(0.5, 1.0, r0));
  float r = length(qi) / R, a = atan(qi.y, qi.x) + uFace.x * 6.0;
  float fib = textureLod(tWear, vec2(a * 0.7, r * 0.08), 0.0).r, fib2 = textureLod(tWear, vec2(a * 1.9 + 0.3, r * 0.2), 0.0).b;
  float spokes = sin(a * 46.0 + fib * 10.0) * 0.5 + 0.5;
  float lum = dot(iris, vec3(0.3, 0.6, 0.1));
  // dark eyes are never black and light eyes never neon
  iris = mix(vec3(lum), iris, 0.62 + 0.38 * uEyeGlow);
  iris = iris / (1.0 + lum * 2.4) * 1.2 + vec3(0.014, 0.008, 0.005);
  vec3 ic = iris * (0.45 + 0.9 * fib * (0.65 + 0.5 * spokes) + 0.3 * (fib2 - 0.5));
  float collar = smoothstep(0.72, 0.42, r + (fib - 0.5) * 0.3);
  ic = mix(ic, ic * vec3(1.35, 1.0, 0.62) + vec3(0.02, 0.01, 0.0), collar * 0.55);
  ic *= 1.0 - 0.72 * smoothstep(0.7, 1.0, r);                                         // limbal ring
  ic *= 0.62 + 0.75 * smoothstep(0.5, -0.8, qi.y / R);                                // light gathers low in the iris
  float pup = 0.33 + 0.06 * uFace.x;
  ic = mix(vec3(0.004), ic, smoothstep(pup - 0.05, pup + 0.05, r));
  // the white warms toward the corners, with faint veins and the caruncle by the nose
  float edge = smoothstep(1.0, 2.3, r0);
  vec3 white = mix(vec3(0.5, 0.46, 0.43), vec3(0.42, 0.27, 0.23), edge * 0.75);
  float vein = smoothstep(0.55, 0.9, textureLod(tWear, e * 1.3 + uFace.x, 0.0).g) * edge;
  white = mix(white, vec3(0.5, 0.2, 0.17), vein * 0.35);
  white *= 0.82 + 0.18 * smoothstep(1.0, 1.5, r0);
  float car = smoothstep(0.5, 0.68, e.x * inner) * smoothstep(0.4, 0.1, abs(e.y + 0.05));
  white = mix(white, vec3(0.42, 0.17, 0.15), car * 0.85);
  float w = max(fwidth(r0), 0.07); inIris = 1.0 - smoothstep(1.0 - w, 1.0 + w, r0);
  return mix(white, ic, inIris);
}`;

const castLight = EYE_DIRECT => `
void RE_Direct_Cast(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight out_) {
  if (gSkin > 0.5) {
    float nl = dot(N, L.direction), ns = dot(gSoft, L.direction);
    // red light travels furthest under the skin and ignores its finest relief
    vec3 n3 = vec3(mix(ns, nl, 0.35), mix(ns, nl, 0.75), nl), wr = gScatter;
    vec3 d = clamp((n3 + wr) / (1.0 + wr), 0.0, 1.0);
    d = d * d * (3.0 - 2.0 * d) * 0.6 + d * 0.4;
    d *= (1.0 + wr * 0.35);
    vec3 c = L.color * RECIPROCAL_PI;
    // light through ears, nostrils and lids
    float back = pow(clamp(dot(V, -normalize(L.direction + gSoft * 0.3)), 0.0, 1.0), 3.0) + 0.35 * clamp(-ns, 0.0, 1.0);
    out_.directDiffuse += c * m.diffuseContribution * (d * mix(vec3(1.0), vec3(gCav), vec3(0.5, 0.8, 0.9)) + back * gThin * vec3(0.5, 0.12, 0.05));
    // two lobes: a broad sheen and the sharper glint of oil
    float ndl = clamp(nl, 0.0, 1.0);
    if (ndl > 0.0) {
      PhysicalMaterial s = m; s.roughness = clamp(m.roughness * 1.25, 0.1, 1.0);
      vec3 sp = BRDF_GGX(L.direction, V, N, s) * 0.75;
      s.roughness = clamp(m.roughness * 0.72, 0.1, 1.0);
      sp += BRDF_GGX(L.direction, V, N, s) * 0.25;
      out_.directSpecular += L.color * ndl * sp * gCav * gCav;
    }
    return;
  }
  if (gArm > 0.5) {
    RE_Direct(L, P, N, V, CN, m, out_);
    // a clear coat over enamel and chitin
    float ndl = clamp(dot(N, L.direction), 0.0, 1.0);
    if (gCoat > 0.0 && ndl > 0.0) { PhysicalMaterial s = m; s.roughness = 0.22; s.specularColor = vec3(0.04); s.specularColorBlended = vec3(0.04); s.specularF90 = 1.0; out_.directSpecular += L.color * ndl * BRDF_GGX(L.direction, V, N, s) * gCoat; }
    return;
  }
  ${EYE_DIRECT}  if (gMouth > 0.5) { IncidentLight l = L; l.color *= 0.85; RE_Direct(l, P, N, V, CN, m, out_); return; }
  RE_Direct(L, P, N, V, CN, m, out_);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;
/** Wraps whatever direct light the shared lighting set up. */
export const CAST_LIGHT = castLight('');
/** The same, with eyes that take soft light and keep a glint of their own. */
export const CAST_LIGHT2 = castLight(`if (gEye > 0.5) {
    float ng = dot(N, L.direction); out_.directDiffuse += L.color * RECIPROCAL_PI * m.diffuseContribution * clamp(ng * 0.6 + 0.4, 0.0, 1.0) * 0.75;
    float nh = clamp(dot(N, normalize(L.direction + V)), 0.0, 1.0); gGlint += L.color * (pow(nh, 900.0) * 2.0 + pow(nh, 120.0) * 0.03) * step(0.0, ng); return;
  }
  `);

/** Reads the tailoring atlas (tests/stormlight/art/weave.py) at a point of the body. */
export const TAILOR_PARS = `
float seg(float x, float a, float b, float c, float d) { return c + (x - a) / (b - a) * (d - c); }
// x fold height, y fitted seams, z plain seams; gq is the point in metres on the unrolled cloth
vec3 tailor(vec3 p, vec3 n, float kind, float px, out vec2 gq) {
  float ax = abs(p.x), k = uBody.y / 1.443; vec2 t, o;
  if (kind == 5.0 || kind == 6.0 || (p.y < uBody2.w - 0.08 * k && ax < 0.4 * k)) {
    float y = p.y < uBody2.z ? seg(p.y, 0.0, uBody2.z, 0.0, 0.525) : seg(p.y, uBody2.z, uBody2.w, 0.525, 0.97);
    float a = atan(ax - uBody2.x, p.z + 0.01) / 6.2832;
    gq = vec2(a * 0.5, y); t = vec2(a + 0.5, (y - 0.1) / 0.95); o = vec2(0.5, 0.5);
  } else if (ax > uBody.z + 0.01 * k && p.y > uBody.x) {
    float x = ax < uBody.w ? seg(ax, uBody.z, uBody.w, 0.2226, 0.488) : seg(ax, uBody.w, uBody2.x, 0.488, 0.76);
    float a = atan(p.y - uBody.y, p.z - 0.015 * k) / 6.2832;
    gq = vec2(x, a * 0.36); t = vec2((x - 0.18) / 0.62, a + 0.5); o = vec2(0.0, 0.5);
  } else {
    float y = seg(p.y, uBody.x, uBody.y, 1.126, 1.443), x = p.x / uBody.z * 0.2226;
    gq = vec2(x, y); t = vec2((x + 0.3) / 0.6, (y - 0.95) / 0.65); o = vec2(n.z < -0.05 || (p.z < -0.02 && n.z < 0.3) ? 0.5 : 0.0, 0.0);
  }
  t = clamp(t, 0.004, 0.996);
  return textureLod(tTailor, o + vec2(t.x, 1.0 - t.y) * 0.5, clamp(log2(max(px * 900.0, 1.0)), 0.0, 4.0)).rgb;
}
// A running scroll of embroidery, one repeat per unit of x, across y in -1..1.
float scroll(vec2 q, float aa) {
  vec2 c = vec2(fract(q.x) * 2.0 - 1.0, q.y); float s = mod(floor(q.x), 2.0) * 2.0 - 1.0; c.y *= s;
  float stem = abs(c.y - 0.45 * cos(c.x * 3.1416));
  vec2 d = c - vec2(0.0, -0.25); float r = length(d), a = atan(d.y, d.x);
  float curl = abs(r - 0.32 - 0.06 * a);
  float w = 0.1 + aa;
  return max(1.0 - smoothstep(w * 0.6, w * 1.4, min(stem, curl)), 1.0 - smoothstep(w * 0.5, w, abs(abs(q.y) - 0.92)));
}
`;

export const TAILOR = `
float kind = floor(vCut.x + 0.5), relief = 0.0, gilt = 0.0, px = length(fwidth(vRest));
if (kind > 0.5 && (isCloth || isHide)) {
  float hang = vMapUv.x, hem = vMapUv.y; bool fine = kind < 2.5 || (kind == 5.0 && uFace.y > 0.5);
  if (kind == 9.0) {
    // braid: a twisted cord of metal thread
    float tw = sin((vRest.x + vRest.y + vRest.z) * 900.0) * 0.5 + 0.5, fade = 1.0 - smoothstep(1.5, 4.0, vViewPosition.z);
    base *= 0.85 + 0.3 * mix(0.5, tw, fade); relief = tw * 0.0004 * fade; gilt = 0.45; rgh = 0.55;
  } else if (hang > 0.0) {
    float e = (1.0 - hem) * 0.2, around = atan(vRest.x, vRest.z) * 0.22;
    if (kind == 2.0 || kind == 4.0) {
      // an embroidered border above the hem
      float y = (e - 0.11) / 0.025;
      if (abs(y) < 1.0 && hem > 0.0) { float m = scroll(vec2(around / 0.05, y), px / 0.025); gilt = m * (kind == 2.0 ? 0.6 : 0.0); base = mix(base, kind == 2.0 ? uTrim : base * 1.5 + 0.02, m * 0.7); relief = m * 0.0012; }
    }
    if (kind == 1.0 || kind == 2.0 || kind == 4.0 || kind == 8.0) {
      // gores: the seams between the panels of a skirt
      float g = abs(fract(atan(vRest.x, vRest.z) / 6.2832 * 8.0 + 0.5) - 0.5) * 0.785 * length(vRest.xz), w = max(px, 0.001);
      float sm = 1.0 - smoothstep(0.001, 0.001 + w * 1.5, g); base *= 1.0 - 0.3 * sm; relief -= sm * 0.001;
    }
  } else {
    vec2 gq; vec3 tl = tailor(vRest, vRestN, kind, px, gq);
    float fh = tl.r - 0.5, amt = kind == 1.0 ? 1.0 : kind == 2.0 ? 0.8 : kind == 6.0 ? 0.5 : kind == 7.0 ? 0.3 : kind == 4.0 ? 0.8 : 1.1;
    amt *= 1.0 - smoothstep(0.75, 0.95, abs(vRestN.y)) * step(abs(vRest.x), uBody.z);
    relief = fh * 0.016 * amt; base *= 1.0 + fh * 0.7 * amt;
    float sm = fine ? tl.g : tl.b;
    if (kind < 5.5) { base *= 1.0 - (fine ? 0.5 : 0.4) * sm; relief -= sm * 0.002; }
    if (kind == 2.0) { gilt = smoothstep(0.3, 0.8, tl.g) * 0.4; base = mix(base, uTrim, gilt * 0.5); }
    if (kind == 7.0 || kind == 10.0) {
      // quilting
      vec2 d = vec2(gq.x + gq.y, gq.x - gq.y) / (kind == 7.0 ? 0.07 : 0.045); vec2 c = abs(fract(d) - 0.5) * 2.0; float puff = 1.0 - max(c.x, c.y);
      float line = smoothstep(0.0, 0.2, puff); base *= 0.75 + 0.28 * line; relief += sqrt(puff) * 0.004;
    }
  }
}
`;

/** Bends the normal by the slope of `relief`, a height in metres. */
export const RELIEF = `
vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec2 dh = clamp(vec2(dFdx(relief), dFdy(relief)), -0.004, 0.004);
if (kind > 0.5) {
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
  vec3 g = sign(det) * (dh.x * r1 + dh.y * r2); normal = normalize(abs(det) * normal - g);
}`;

/** A closer eye, drawn from the donor's iris and veins (assets/hero/eye.webp).
 *  e: direction from the centre of the eyeball, gaze removed. V: toward the viewer in the head's frame.
 *  lid: x from the inner corner (0) to the outer (1), y from the lower lid (0) to the upper (1). */
export const EYE2 = `
uniform sampler2D tEye; float gEye = 0.0, gTear = 0.0, gOcc = 1.0, gIris = 0.0; vec3 gGlint = vec3(0.0);
vec3 eyeColor2(vec2 e, vec3 iris, vec3 V, float side, vec2 lid, float aa) {
  const float IR = 0.41;
  float r0 = length(e), ez = sqrt(max(1.0 - r0 * r0, 0.05));
  // refract through the cornea onto the iris behind it
  vec3 cn = normalize(vec3(e, sqrt(max(0.62 * 0.62 - r0 * r0, 0.04))));
  vec3 rd = refract(-V, normalize(mix(vec3(e, ez), cn, 0.7)), 0.727);
  float tt = clamp((0.81 - ez) / min(rd.z, -0.1), 0.0, 0.5);
  vec2 q = (e + rd.xy * tt) / IR; float r = length(q);
  float soft = max(0.04, aa);
  float inI = 1.0 - smoothstep(IR - soft, IR + soft * 0.8, r0);
  float lum = dot(iris, vec3(0.3, 0.6, 0.1));
  iris = mix(vec3(lum), iris, 0.65 + 0.35 * uEyeGlow);
  iris = iris / (1.0 + lum * 2.2) * 1.2 + vec3(0.016, 0.009, 0.005);
  float pup = 0.34, rr = r < pup ? r / pup * 0.34 : 0.34 + (r - pup) / (1.0 - pup) * 0.66;
  vec2 qd = q / max(r, 1e-4); qd.x *= side;
  vec3 it = textureLod(tEye, 0.5 + qd * min(rr, 1.0) * 0.25, clamp(log2(aa * 300.0), 0.0, 6.0)).rgb;
  vec3 ic = mix(iris, iris * vec3(1.3, 1.05, 0.75) + vec3(0.012, 0.007, 0.002), it.g * 0.7) * mix(1.0, it.r * 2.0, 0.85);
  float limb = smoothstep(0.72, 1.0, max(r, r0 / IR * 0.98));
  ic *= 1.0 - 0.65 * limb;
  float pw = max(pup * 0.12, aa / IR); ic = mix(vec3(0.004), ic, smoothstep(pup - pw, pup + pw, r));
  ic *= 0.72 + 0.5 * smoothstep(0.5, -0.8, q.y) * (1.0 - limb);
  float edge = min(lid.x, 1.0 - lid.x);
  float occ = mix(0.3, 1.0, smoothstep(-0.05, 0.6, 1.0 - lid.y)) * mix(0.7, 1.0, smoothstep(-0.05, 0.22, lid.y)) * mix(0.5, 1.0, smoothstep(0.0, 0.3, edge));
  float vein = textureLod(tEye, 0.5 + vec2(e.x * side, e.y) * 0.5, 1.0).b;
  vec3 scl = vec3(0.56, 0.51, 0.47);
  scl = mix(scl * vec3(0.86, 0.88, 0.93), scl, smoothstep(IR, IR * 1.35, r0));
  float corner = 1.0 - smoothstep(0.0, 0.35, edge);
  scl = mix(scl, vec3(0.48, 0.30, 0.26), clamp(corner * 0.45 + vein * 0.3 + smoothstep(0.6, 0.95, r0) * 0.25, 0.0, 0.7));
  scl = mix(scl, vec3(0.40, 0.19, 0.16), (1.0 - smoothstep(0.02, 0.12, lid.x)) * 0.75);
  gEye = 1.0; gOcc = occ; gIris = inI;
  float tw = max(0.05, aa * 2.0);
  gTear = (1.0 - smoothstep(0.0, tw, abs(lid.y - 0.05))) * (0.05 / tw) * smoothstep(0.08, 0.3, edge) * (0.6 + 0.4 * sin(lid.x * 23.0 + side * 2.0) * sin(lid.x * 9.0));
  return max(mix(scl, ic, inI) * (occ + (1.0 - occ) * vec3(0.12, 0.06, 0.05)), vec3(0.005));
}
// The wet surface of the eye, scaled by the light falling on it.
vec3 eyeSheen(vec3 N, vec3 V, vec3 here, vec3 glint, float foot) {
  vec3 Nc = normalize(N + (N - V * dot(N, V)) * 0.6 * gIris), R = reflect(-V, Nc);
  vec3 W = normalize(vec3(-0.42, 0.42, 0.85));
  float d = length(R - W), rr = max(0.07, foot * 0.9), k = 0.0049 / (rr * rr);
  float win = (1.0 - smoothstep(rr * 0.55, rr * 1.15, d)) * k;
  float d2 = length(R - normalize(vec3(0.5, 0.1, 0.9))), win2 = (1.0 - smoothstep(rr * 0.4, rr * 1.3, d2)) * k;
  float fr = 0.025 + 0.4 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0), env = smoothstep(-0.3, 0.8, R.y), vis = smoothstep(0.2, 0.7, gOcc);
  return min(glint, vec3(0.8)) * vis + here * vis * ((win + win2 * 0.25) * 2.2 * (0.3 + 0.7 * gIris) + exp(-d * d * 6.0) * 0.05 + fr * env + smoothstep(0.1, 0.5, R.y) * 0.05 * gIris)
    + here * gTear * 0.3 * smoothstep(0.1, 0.5, gOcc);
}`;
