// How light behaves on skin. Principal heads and the bodies that wear them share it, so that no line shows at the neck.
import { K as T } from './tune.js';

const f = v => (+v).toFixed(4);

export const SKIN_PARS = `
vec3 hSafe(vec3 v, vec3 alt) { float l = dot(v, v); return l > 1e-12 ? v * inversesqrt(l) : alt; }
float hLum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 hLimit(vec3 s, float k) { float l = max(max(s.r, s.g), s.b); return l > 1e-6 ? s * (k * (1. - exp(-l / k)) / l) : s; }
vec3 hSkinAO(float a) { vec3 c = vec3(.9, .5, .4); return max(vec3(a), ((a * (2.0404 * c - .3324) + (-4.7951 * c + .6417)) * a + (2.7552 * c + .6903)) * a); }
float hJoin = 0., hAO = 1., hSSS = 0., hThin = 0., hSpec = 1., hEye = 0., hHair = 0., hIn = 0., hIris = 0., hOcc = 1., hJewel = 0., hLobe = 0., hCav = 1.;
vec3 hNg = vec3(0., 0., 1.), hThru = vec3(0.), hGlint = vec3(0.);
vec3 hTan = vec3(0., 1., 0.); float hShift = 0.;
`;

// Goes after lights_physical_pars_fragment.
export const SKIN_DIRECT = `
PhysicalMaterial hMat2;
void hSkin(const in vec3 L, const in vec3 C, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight R) {
  float nl = dot(N, L), ng = dot(hNg, L);
  // red light travels furthest under the skin and ignores the finest relief
  vec3 w = vec3(.40, .17, .11) * (.6 + .8 * hSSS) * ${f(T.skinScatter)};
  vec3 nn = vec3(mix(nl, ng, .7), mix(nl, ng, .35), nl);
  vec3 sc = saturate((nn + w) / (1. + w)); sc = sc * sc * (3. - 2. * sc) * .4 + sc * .6;
  float b = (ng - .02) / .22;
  vec3 d = mix(vec3(saturate(nl)), sc / (1. + w * .5) + vec3(1., .32, .18) * exp(-b * b) * ${f(T.skinBleed)} * hSSS, step(.01, hSSS));
  R.directDiffuse += C * d * m.diffuseContribution * RECIPROCAL_PI;
  if (hThin > .01) { // light through ears and the wings of the nose
    vec3 H = normalize(L + hNg * .4);
    float tr = (pow(saturate(dot(V, -H)), 2.) * 1.1 + saturate(-ng * .9 + .1) * .3) * hThin;
    hThru += C * .3183 * tr * mix(vec3(1., .16, .07), vec3(1., .36, .2), hThin * hThin);
  }
  // a broad sheen and a tighter one from the oil on the surface
  float sv = saturate(nl) * hSpec;
  if (sv > 0.) R.directSpecular += hLimit(C * sv * hCav * (.75 * BRDF_GGX(L, V, N, m) + .25 * hLobe * BRDF_GGX(L, V, N, hMat2)), ${f(T.skinSpecMax)});
}
`;

// After lights_physical_fragment.
export const SKIN_SETUP = `
{ float sp = hSpec * .8; material.specularColor *= sp; material.specularColorBlended *= sp; material.specularF90 *= mix(.3, 1., sp); }
hMat2 = material; hMat2.roughness = max(.2, material.roughness * .62);
`;

// In place of aomap_fragment. Needs uBounce, uFill, uKey, uKeyD, uRim, uSunV.
export const SKIN_FINISH = `{
  vec3 bN = inverseTransformDirection(normal, viewMatrix), alb = material.diffuseContribution;
  float nv0 = saturate(dot(normal, geometryViewDir));
  reflectedLight.indirectDiffuse += alb * uBounce * (.5 - .5 * bN.y);
  // The hand-made fill and lens key of the first renderer. The renderer turns these down where it lights faces itself.
  float kl = saturate(dot(normal, uKeyD) * .65 + .35), kg = dot(hNg, uKeyD);
  vec3 keyD = mix(vec3(kl * kl), saturate((vec3(mix(dot(normal, uKeyD), kg, .7), dot(normal, uKeyD), dot(normal, uKeyD)) + vec3(.55, .42, .38)) / vec3(1.55, 1.42, 1.38)) * vec3(1.04, .97, .94) * .78, hSSS);
  reflectedLight.indirectDiffuse += alb * (uFill * (.4 + .6 * nv0) + uKey * keyD);
  vec3 ao = hSkinAO(hAO);
  reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(vec3(1.), ao, .45);
  reflectedLight.directDiffuse += hLimit(hThru, 1.5) * ${f(T.skinThrough)} * mix(alb, vec3(hLum(alb)) * vec3(1.5, .9, .7), .5) * mix(.6, 1., hAO);
  reflectedLight.directSpecular *= mix(1., hAO, .6);
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv0, hAO, material.roughness);
  // a soft sheen from the lens key
  float nh = saturate(dot(normal, normalize(uKeyD + geometryViewDir)));
  reflectedLight.directSpecular += uKey * pow(nh, mix(60., 10., material.roughness)) * mix(.4, .12, material.roughness) * hSpec * hAO;
  // fine down at grazing angles, and the rim
  float edgeL = pow(1. - saturate(dot(hNg, geometryViewDir)), 3.) * hAO;
  reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * edgeL * .25 * hSSS;
  reflectedLight.indirectDiffuse += uRim * edgeL * (.5 + .5 * normal.y) * .8 * mix(vec3(1.), vec3(1., .85, .8), hSSS) + uRim * edgeL * saturate(dot(normal, uSunV) + .3) * (.3 + diffuseColor.rgb);
}`;
