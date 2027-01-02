// Fur for the animals: a painted undercoat, shells of strands above it and tufts that break up the outline.
// aFur: x along the strand, y per-tuft variation, z length / 0.1 m, w kind (0 undercoat, 0.5 shell, 1 tuft).
// uFur: x strands per metre, y sheen, z how far the undercoat swells when no shells cover it, w reach of the shells.
// uSway: xyz lag of the tips in model space, w wetness.

export const FUR_VPARS = `attribute vec4 aCol; attribute vec4 aFur; attribute vec3 aTan; uniform vec4 uFur; uniform vec4 uSway;
varying vec4 vCol; varying vec4 vFur; varying vec3 vTan;`;

export const FUR_VMAIN = `vCol = aCol; vFur = aFur;
{
  float L = aFur.z * 0.1, h = aFur.x, wet = uSway.w;
  vec3 fl = aTan - normal * dot(aTan, normal);
  if (aFur.w < 0.25) transformed += normal * L * uFur.z * (1.0 - 0.6 * wet);
  else if (aFur.w < 0.75) {
    float r = L * uFur.w * (1.0 - 0.45 * wet);
    transformed += normal * r * h * (1.0 - 0.3 * h) + fl * r * h * h * (0.7 + wet) + uSway.xyz * h * h * L * 20.0;
  } else {
    transformed -= normal * L * h * 0.35 * wet;
    transformed += uSway.xyz * h * h * L * 25.0 * (0.7 + 0.6 * aFur.y);
  }
}`;

export const FUR_VPOST = `vTan = cSafe((modelViewMatrix * vec4(mat3(skinMatrix) * aTan, 0.0)).xyz, vec3(0.0, 1.0, 0.0));`;

export const FUR_PARS = `varying vec4 vCol; varying vec4 vFur; varying vec3 vTan; uniform sampler2D tFur; uniform sampler2D tTuft; uniform vec4 uFur; uniform vec4 uSway;
vec4 cFur(vec3 p, vec3 n){
  vec3 w = abs(n) + 0.001; w *= w; w *= w; w *= w; w /= (w.x + w.y + w.z);
  return texture2D(tFur, p.zy) * w.x + texture2D(tFur, p.xz + 0.37) * w.y + texture2D(tFur, p.xy + 0.71) * w.z;
}`;

export const FUR_SURF = /* glsl */`
vec3 col = vCol.rgb * vCol.rgb * (vCol.rgb * 0.3 + 0.7); // close to sRGB decoding
float h = vFur.x, L = vFur.z * 0.1, wet = uSway.w, hi, along;
float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
// strands drawn out along the lie of the coat, down and back
vec3 fp = mat3(0.8, 0.36, -0.48, -0.6, 0.48, -0.64, 0.0, 0.8, 0.6) * (vRest * vec3(1.0, 0.7, 0.7)) * uFur.x;
float far = smoothstep(0.04, 0.25, length(fwidth(fp)));
vec2 d = fwidth(vCUv * vec2(512.0, 256.0));
vec4 tuft = texture2D(tTuft, vCUv);
#ifdef C_SOFT
const float CUT = 0.7;
#else
const float CUT = 0.4;
#endif
if (vFur.w > 0.75) {
  float a = min(1.0, tuft.a * (1.0 + 0.15 * max(0.0, log2(max(max(d.x, d.y), 1e-4)))));
#ifdef C_HAIRPASS2
  if (a >= CUT || a < 0.04) discard;
  diffuseColor.a = a / CUT * 0.85;
#elif defined(C_SOFT)
  if (a < CUT) discard;
#else
  if (a < CUT + (dith - 0.5) * 0.3) discard;
#endif
  hi = tuft.r + (vFur.y - 0.5) * 0.15; along = h;
} else {
  vec4 t = cFur(fp, vRestN);
  vec4 t2 = cFur(fp * 0.29 + 0.5, vRestN);
  float hgt = mix(t.r * (0.8 + 0.4 * t2.b), 0.55, far * 0.8);
  hgt *= mix(1.0, 0.4 + 1.2 * t2.b, wet);
  if (vFur.w > 0.25) {
    if (L < 0.0015 || hgt < h * 0.92 + (dith - 0.5) * 0.06) discard;
    along = 0.35 + 0.65 * h;
  } else along = mix(0.6, 0.35 + 0.6 * uFur.z, smoothstep(0.002, 0.01, L));
  hi = mix(t.g, 0.5, far) + (t2.g - 0.5) * 0.3;
}
float coat = smoothstep(0.001, 0.006, L);
vec3 c = col * mix(1.0, (0.72 + 0.56 * hi) * mix(0.68, 1.08, along), coat);
c += vec3(0.008, 0.007, 0.006) * coat;
c *= mix(1.0, 0.55, wet);
diffuseColor.rgb = c;
cAO = vCol.a * mix(1.0, mix(0.7, 1.0, along), coat);
roughnessFactor = mix(0.55, 0.25, wet);
cSpecMax = mix(0.25, 0.8, wet);
cAniso = uFur.y * (0.6 + 0.8 * hi) * (1.0 + 2.0 * wet);
cTan = cSafe(vTan, vec3(0.0, 1.0, 0.0)); cShift = (hi - 0.5) * 0.3;
cSpec = 0.0;
`;
