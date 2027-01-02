// The surface shader: silhouette parallax relief with self-shadowing, anti-tiling, weathering,
// edge wear, moss, wetness, snow, subsurface scattering, sheen, bounce, rim and character fill.
import * as THREE from '../vendor/three.module.min.js';
import { U, GLSL_UNIFORMS, GLSL_COMMON } from './shared.js';
import { EDGE_BIAS } from './geometry.js';
import { PROBE_U, PROBE_PARS, probeVert, probeFrag } from './probes.js';
import { LAMP_U, lampPars } from './lampshadow.js';
import { RIG_U, RIG_PARS, RIG_BEGIN, RIG_POST } from './rig.js';

// Ray march through a height field. H(uv) gives height, 1 at the top.
// Returns depth 0..1 reached, or -1 if the ray passed tMax without landing.
export const march = (steps, shade, H) => /* glsl */`
#define S2_STEPS ${steps}
#define S2_SHADE ${shade || 0}
float s2March(vec2 uv, vec2 duv, float tMax, float n, out float hit){
  float tEnd = min(tMax, 1.), dt = tEnd / n, t0 = 0., g0 = 1. - ${H}(uv);
  hit = 1. - g0;
  if (g0 <= .004) return 0.;
  for (int i = 1; i <= S2_STEPS; i++) {
    if (float(i) > n) break;
    float t1 = dt * float(i), g1 = (1. - ${H}(uv + duv * t1)) - t1;
    if (g1 <= 0.) {
      #if S2_STEPS > 12
      for (int k = 0; k < 3; k++) { float tm = .5 * (t0 + t1), gm = (1. - ${H}(uv + duv * tm)) - tm; if (gm > 0.) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; } }
      #endif
      float t = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-5), 0., 1.));
      hit = 1. - t; return t;
    }
    t0 = t1; g0 = g1;
  }
  if (tMax < 1.) return -1.;
  hit = 0.; return 1.;
}
float s2SelfShadow(vec2 uv, float t, vec2 luv){
  #if S2_SHADE > 0
  if (t < .04) return 1.;
  float occ = 0.;
  for (int i = 1; i <= S2_SHADE; i++) {
    float s = float(i) / float(S2_SHADE); s = s * (.4 + .6 * s);
    float up = t * s, over = ${H}(uv + luv * up) - (1. - t + up);
    occ = max(occ, (over - .03) * (1. - s * .55) * 6.);
  }
  return 1. - clamp(occ, 0., 1.);
  #else
  return 1.;
  #endif
}
`;

// Declares the shared uniforms a custom vertex piece uses without declaring them.
const VSHARED = { s2Time: 'float', s2Wind: 'vec4', s2SunDir: 'vec3', s2SunColor: 'vec3', s2Ambient: 'vec3', s2Env: 'vec4', s2Misc: 'vec4', s2Air: 'vec4', s2Noise: 'sampler2D', s2Fog: 'vec4', s2FogP: 'vec4' };
function sharedFor(code, have) {
  if (!code || code.includes('S2_UNIFORMS')) return '';
  return Object.keys(VSHARED).filter(k => !have.includes(k) && new RegExp(`\\b${k}\\b`).test(code) && !new RegExp(`uniform[^;]*\\b${k}\\b`).test(code)).map(k => `uniform ${VSHARED[k]} ${k};`).join(' ');
}
const VERT_PARS = (f) => /* glsl */`
varying vec3 vS2W;
${f.lite ? '' : `varying vec2 vS2Uv; uniform vec4 s2A;`}
${f.form ? 'attribute vec4 s2Edge; attribute vec4 s2EdgeDir; attribute vec4 s2Form; varying vec4 vS2E; varying vec4 vS2D; varying vec4 vS2F;' : ''}
${f.sway ? 'uniform float s2Time; uniform vec4 s2Wind; uniform vec4 s2Sway;' : ''}
${sharedFor((f.vpars || '') + (f.vbegin || '') + (f.vworld || ''), f.sway ? ['s2Time', 's2Wind'] : [])}
${f.vpars || ''}
`;

const SWAY = `{
  mat4 sm = modelMatrix;
  #ifdef USE_INSTANCING
  sm = modelMatrix * instanceMatrix;
  #endif
  vec3 o = sm[3].xyz, w = (sm * vec4(transformed, 1.)).xyz;
  float hgt = clamp(w.y - o.y - s2Sway.y, 0., 14.);
  float ph = dot(o.xz, vec2(.37, .21)) + dot(w.xz, vec2(.11, .07));
  float gust = .6 + .4 * sin(s2Time * .7 + ph) ;
  float amp = s2Sway.x * s2Wind.z * hgt * hgt / (hgt + 2.);
  vec2 d = s2Wind.xy * (gust + .35 * sin(s2Time * 1.9 + ph * 1.7)) * amp;
  vec3 fl = vec3(sin(s2Time * 5.3 + w.x * 3.1 + w.y), sin(s2Time * 4.1 + w.z * 2.7), cos(s2Time * 4.7 + w.y * 3.3)) * s2Sway.z * s2Wind.z * min(hgt, 1.);
  vec3 dw = vec3(d.x, -length(d) * .2, d.y) + fl;
  transformed += inverse(mat3(sm)) * dw;
}`;
const VERT_BEGIN = (f) => /* glsl */`
${f.lite ? '' : `vS2Uv = uv * s2A.x;`}
${f.form ? `vS2E = s2Edge; vS2D = s2EdgeDir; vS2F = s2Form;
{ float sc = length(modelMatrix[0].xyz);
  #ifdef USE_INSTANCING
  sc *= length(instanceMatrix[0].xyz);
  #endif
  vS2F.x = s2Form.x / max(sc, 1e-5); }` : ''}
${f.sway ? SWAY : ''}
${f.vbegin || ''}
`;
const VERT_WORLD = (f) => /* glsl */`
{ vec4 w4 = vec4(transformed, 1.);
  #ifdef USE_BATCHING
  w4 = batchingMatrix * w4;
  #endif
  #ifdef USE_INSTANCING
  w4 = instanceMatrix * w4;
  #endif
  vS2W = (modelMatrix * w4).xyz; }
${f.vworld || ''}
`;

// Lighting shared by world and character surfaces. Custom code may set any of these per pixel in `emit`.
const LIGHT_GLOBALS = `float s2Sss = 0., s2Sheen = 0., s2Coat = 0., s2Occ = 1., s2Self = 1., s2Thin = 0., s2Aniso = 0., s2RimK = 1., s2FillK = 1.;
vec3 s2SunFull = vec3(0.);
vec3 s2Scatter = vec3(0.), s2ScatterC = vec3(1.), s2Tan = vec3(0.);
`;
const LIGHT_INIT = 's2Sss = s2L.x; s2Sheen = s2L.y; s2Coat = s2L.z; s2RimK = s2L.w; s2FillK = s2L2.x; s2Thin = s2L2.y; s2Aniso = s2L2.w; s2ScatterC = s2SssC;';
const LIGHT_PARS = (f) => /* glsl */`
uniform vec4 s2L;      // sss, sheen, coat, rim scale
uniform vec4 s2L2;     // fill scale, translucency, bounce scale, anisotropy
uniform vec3 s2SssC;
void s2Direct(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight R){
  RE_Direct_Physical(L, P, N, V, CN, m, R);
  ${f.sss || f.sheen || f.coat || f.aniso || f.direct ? 'float nl = dot(N, L.direction);' : ''}
  ${f.sss ? `if (s2Sss > 0.) {
    // light bleeds past the terminator, reddened by its path under the surface
    vec3 w = s2Sss * (.35 + .65 * s2ScatterC);
    vec3 wrapped = clamp((vec3(nl) + w) / (1. + w), 0., 1.);
    wrapped = wrapped * wrapped * (3. - 2. * wrapped) * .5 + wrapped * .5;
    vec3 extra = max(wrapped - vec3(saturate(nl)), 0.);
    vec3 H = normalize(L.direction + N * .35);
    float tr = pow(saturate(dot(V, -H)), 3.) * s2Thin + saturate(-nl) * .25 * s2Thin;
    s2Scatter += L.color * (extra * .8 + tr * s2ScatterC * s2Sss) * m.diffuseColor * RECIPROCAL_PI;
  }` : ''}
  ${f.sheen ? `if (s2Sheen > 0.) {
    float nv = saturate(dot(N, V));
    float rimv = pow(1. - nv, 3.5);
    vec3 sc = mix(m.diffuseColor, vec3(1.), .35);
    R.directDiffuse += L.color * sc * rimv * s2Sheen * saturate(nl * .6 + .4) * .5;
  }` : ''}
  ${f.coat ? `if (s2Coat > 0.) {
    vec3 H = normalize(L.direction + V); float nh = saturate(dot(N, H));
    float fr = .04 + .96 * pow(1. - saturate(dot(V, H)), 5.);
    R.directSpecular += L.color * min(pow(nh, 400.) * 60., 40.) * fr * s2Coat * saturate(nl);
  }` : ''}
  ${f.aniso ? `if (s2Aniso > 0.) {
    vec3 T = dot(s2Tan, s2Tan) > 0. ? s2Tan : ${f.hair ? 'normalize(vec3(0., 1., .05) - N * dot(N, vec3(0., 1., .05)) + 1e-4)' : 'normalize(cross(N, vec3(0., 1., .01)))'};
    vec3 H = normalize(L.direction + V);
    ${f.hair ? `// two shifted lobes along the strand: a pale one and a broader one in the hair's colour
    float a1 = dot(normalize(T + N * .1), H), a2 = dot(normalize(T - N * .12), H);
    float vis = smoothstep(-.1, .4, nl) * s2Aniso;
    R.directSpecular += L.color * vis * (pow(sqrt(max(1. - a1 * a1, 0.)), 90.) * .12 + m.diffuseColor * pow(sqrt(max(1. - a2 * a2, 0.)), 20.) * .5);` : `float th = dot(T, H);
    R.directSpecular += L.color * mix(m.diffuseColor, vec3(1.), .5) * pow(sqrt(max(1. - th * th, 0.)), 60.) * .25 * s2Aniso * saturate(nl);`}
  }` : ''}
  ${f.direct || ''}
}
#undef RE_Direct
#define RE_Direct s2Direct
`;

const LIGHT_POST = (f, bk) => /* glsl */`
{
  vec3 V = geometryViewDir;
  vec3 wN = inverseTransformDirection(normal, viewMatrix);
  float nv = saturate(dot(normal, V));
  vec3 alb = material.diffuseColor;
  reflectedLight.directDiffuse = reflectedLight.directDiffuse * s2Self + s2Scatter * mix(1., s2Self, .5);
  reflectedLight.directSpecular *= s2Self;
  reflectedLight.indirectDiffuse *= s2Occ;
  reflectedLight.indirectSpecular *= computeSpecularOcclusion(nv, s2Occ, material.roughness);
  // bounce from the ground, strongest near the floor and on faces turned down
  float near = exp(-max(vS2W.y - s2Env.x, 0.) * .12);
  reflectedLight.indirectDiffuse += alb * s2Bounce * saturate(.55 - wN.y * .55) * (.35 + .65 * near) * s2Occ * s2L2.z${f.char ? ' * s2RigK.z' : ''}${bk ? ' * (1. - .6 * s2VolA.w)' : ''};
  ${f.sss ? `reflectedLight.indirectDiffuse += alb * s2ScatterC * s2Ambient * s2Sss * .12 * s2Occ;` : ''}
  ${f.sheen ? `reflectedLight.indirectDiffuse += mix(alb, vec3(1.), .3) * s2Ambient * pow(1. - nv, 3.) * s2Sheen * .45 * s2Occ;` : ''}
  ${f.coat ? `#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  if (s2Coat > 0.) reflectedLight.indirectSpecular += getIBLRadiance(V, nonPerturbedNormal, .08) * (.04 + .96 * pow(1. - nv, 5.)) * s2Coat * s2Occ;
  #endif` : ''}
  ${f.char ? `
${RIG_POST(f.eye)}` : `
  float rim = pow(1. - nv, 4.);
  reflectedLight.indirectDiffuse += s2Rim * rim * (.15 + alb) * .25 * s2RimK * s2Occ * saturate(wN.y * .5 + .6);`}
}
`;

const SUN_HOOK = (f) => (`#define S2_SUN_HOOK s2SunFull = directionalLight.color; if (s2Air.x > 0.) { vec2 dq = vS2W.xz - s2SunDir.xz / max(s2SunDir.y, .2) * vS2W.y; float dp = textureLod(s2Noise, dq * .045, 0.).g * .75 + textureLod(s2Noise, dq * .21 + s2Time * .004, 0.).g * .25; float dk = mix(1., .4 + .8 * smoothstep(.4, .62, dp), s2Air.x); directLight.color *= dk; s2SunVis *= min(dk, 1.); } ${f.sss ? `{
  vec3 sv = directLight.direction; float bk = pow(saturate(dot(geometryViewDir, -normalize(sv + geometryNormal * .4))), 4.);
  s2Scatter += s2SunFull * (1. - s2SunVis) * bk * s2Thin * .35 * s2Sss * s2ScatterC * material.diffuseColor * RECIPROCAL_PI; }` : ''} ${f.sunHook || ''}`).replace(/\n/g, ' ') + '\n';

// ---------------------------------------------------------------- full surface
function fragPars(f) {
  return /* glsl */`
varying vec2 vS2Uv;
uniform vec4 s2A;   // uv scale, relief depth (m), normal strength, texels
uniform vec4 s2B;   // wear, grime, moss, wet
uniform vec4 s2C;   // macro, rough variation, keep hue, accent
uniform vec4 s2D;   // seam spacing (repeats), sparkle, mean height, emission masked by the mask map
uniform vec4 s2E;   // x metal-like wear, y silhouette clipping, z flip normal y, w emission follows albedo
uniform vec3 s2Avg, s2Chip, s2Accent;
uniform sampler2D s2Wear;
${f.lib ? 'uniform sampler2D s2Mask;' : ''}
${f.moss ? 'uniform sampler2D s2Moss;' : ''}
${f.water ? 'uniform sampler2D s2Water;' : ''}
${f.form ? 'varying vec4 vS2E; varying vec4 vS2D; varying vec4 vS2F;' : ''}
vec2 s2Uv, s2Gx, s2Gy, s2Off;
float s2Lod;
${f.pom ? `float s2H(vec2 p){ return clamp(textureLod(normalMap, p + s2Off, s2Lod).b, .02, 1.); }
${march(f.pom, f.pomShadow, 's2H')}` : ''}
${f.fpars || ''}
`;
}

const MAPS = ['Map', 'NormalMap', 'RoughnessMap', 'MetalnessMap', 'AoMap', 'EmissiveMap', 'AlphaMap'];
const MAPDEF = { Map: 'USE_MAP', NormalMap: 'USE_NORMALMAP', RoughnessMap: 'USE_ROUGHNESSMAP', MetalnessMap: 'USE_METALNESSMAP', AoMap: 'USE_AOMAP', EmissiveMap: 'USE_EMISSIVEMAP', AlphaMap: 'USE_ALPHAMAP' };

function surfaceBegin(f) {
  const base = f.lib ? 'vS2Uv' : (f.nmap ? 'vNormalMapUv' : f.cmap ? 'vMapUv' : 'vS2Uv');
  return /* glsl */`
vec3 s2P = -vViewPosition; float s2Dist = length(s2P); vec3 s2V = -s2P / max(s2Dist, 1e-5);
#ifdef FLAT_SHADED
vec3 s2N = normalize(cross(dFdx(s2P), dFdy(s2P)));
#else
vec3 s2N = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
#endif
vec3 s2WN = inverseTransformDirection(s2N, viewMatrix);
vec2 s2Uv0 = ${base};
s2Uv = s2Uv0; s2Gx = dFdx(s2Uv0); s2Gy = dFdy(s2Uv0); s2Off = vec2(0.); s2Lod = 0.;
// frame of the texture on the surface, and repeats per metre
vec3 s2q0 = dFdx(s2P), s2q1 = dFdy(s2P);
vec3 s2c1 = cross(s2q1, s2N), s2c0 = cross(s2N, s2q0);
vec3 s2T = s2c1 * s2Gx.x + s2c0 * s2Gy.x, s2Bt = s2c1 * s2Gx.y + s2c0 * s2Gy.y;
float s2det = dot(s2q0, s2c1);
float s2tl = length(s2T), s2bl = length(s2Bt);
bool s2ok = s2tl > 1e-20 && s2bl > 1e-20 && abs(s2det) > 1e-20;
vec2 s2PerM = s2ok ? vec2(s2tl, s2bl) / abs(s2det) : vec2(1.);
s2T = s2ok ? s2T / s2tl * sign(s2det) : vec3(1., 0., 0.); s2Bt = s2ok ? s2Bt / s2bl * sign(s2det) : vec3(0., 1., 0.);

// broad noise in world space, projected along the dominant axis
vec3 s2an = abs(s2WN);
vec2 s2wp = s2an.y > .7 ? vS2W.xz : (s2an.x > s2an.z ? vS2W.zy : vS2W.xy);
vec4 s2n1 = texture2D(s2Noise, (vS2W.xz + vS2W.y * vec2(.61, .83)) * .031);
${f.detail > 0 ? 'vec4 s2n2 = texture2D(s2Noise, s2wp * .23 + .37);' : 'vec4 s2n2 = s2n1.gbra;'}

${f.tile ? `
// break up repetition: each patch of ground shows the texture shifted
float s2ti = texture2D(s2Noise, s2Uv0 * .071).r * 7.;
float s2tf = fract(s2ti); s2ti = floor(s2ti);
vec2 s2oA = sin(vec2(3., 7.) * s2ti) * 3.1, s2oB = sin(vec2(3., 7.) * (s2ti + 1.)) * 3.1;
float s2tw = smoothstep(.3, .7, s2tf);
s2Off = s2tw < .5 ? s2oA : s2oB;` : ''}
${f.lava ? 's2Off += vec2(.013, .021) * s2Time;' : ''}

float s2Hit = s2D.z, s2K = 0., s2T0 = 0., s2Depth = 0.;
vec2 s2Shift = vec2(0.);
${f.form ? `
vec4 s2Ed = mix(vec4(1e4), (vS2E - ${EDGE_BIAS}.) * ${f.lib ? 's2A.x' : '1.'}, step(vec4(${EDGE_BIAS / 2}.), vS2E));
vec4 s2Ex = cos(vS2D), s2Ey = sin(vS2D);
float s2Half = vS2F.w * ${f.lib ? 's2A.x' : '1.'};` : ''}
${f.pom ? `
if (s2ok && s2A.y > 0.) {
  float foot = sqrt(max(length(s2Gx) * length(s2Gy), 1e-14)) * s2A.w;
  s2Lod = max(0., log2(max(foot, 1e-4)) - .5);
  float range = ${f.pomRange.toFixed(1)} * s2Misc.z * clamp(s2A.y / .03, .35, 1.5);
  s2K = (1. - smoothstep(range * .55, range, s2Dist)) * (1. - smoothstep(3., 5., s2Lod));
  if (s2K > .01) {
    float D = s2A.y * s2K;
    ${f.form ? 'if (s2Half > 0.) D = min(D, s2Half / s2PerM.x * .35); if (vS2F.x > .01) D = min(D, .25 / vS2F.x);' : ''}
    s2Depth = D;
    vec3 vt = vec3(dot(s2V, s2T), dot(s2V, s2Bt), dot(s2V, s2N));
    float facing = clamp(vt.z, 0., 1.);
    float n = max(4., floor(mix(float(S2_STEPS), max(4., float(S2_STEPS) * .3), facing) * (.5 + .5 * s2K) * s2Misc.w));
    vec2 duv = -vt.xy / max(facing, .2) * D * s2PerM;
    float tMax = 2.;
    ${f.clip && f.form ? `if (s2E.y > 0.) {
      vec4 rate = -(s2Ex * duv.x + s2Ey * duv.y);
      vec4 lim = mix(vec4(2.), s2Ed / max(rate, vec4(1e-6)), step(vec4(1e-6), rate));
      tMax = max(min(min(lim.x, lim.y), min(lim.z, lim.w)), 0.);
    }
    float cr = vS2F.x;
    if (s2E.y > 0. && cr > .2 && cr < 12. && facing < .6 && facing * facing / (2. * cr) < D) {
      // follow the chord through a rounded shell; a ray that comes out the far side is cut away
      float len = min(2. * facing / cr, D * 10.), t0 = 0., g0 = (1. - s2H(s2Uv0)) * D; bool found = g0 <= D * .004; float sHit = 0.;
      vec2 st = -vt.xy * s2PerM;
      if (!found) for (int i = 1; i <= S2_STEPS; i++) {
        if (float(i) > n) break;
        float s1 = len * float(i) / n, z1 = s1 * facing - .5 * cr * s1 * s1, g1 = (1. - s2H(s2Uv0 + st * s1)) * D - z1;
        if (g1 <= 0.) { sHit = mix(t0, s1, clamp(g0 / max(g0 - g1, 1e-6), 0., 1.)); found = true; break; }
        t0 = s1; g0 = g1;
      }
      if (!found) discard;
      s2Shift = st * sHit; s2T0 = clamp((sHit * facing - .5 * cr * sHit * sHit) / D, 0., 1.); s2Hit = 1. - s2T0;
    } else` : ''}
    {
      float h; float t = s2March(s2Uv0, duv, tMax, n, h);
      ${f.clip && f.form ? 'if (t < 0.) discard;' : ''}
      s2T0 = max(t, 0.); s2Shift = duv * s2T0; s2Hit = mix(s2D.z, h, s2K);
    }
    s2Uv = s2Uv0 + s2Shift;
    ${f.pomShadow ? `{
      vec3 sv = (viewMatrix * vec4(s2SunDir, 0.)).xyz; float nl = dot(sv, s2N);
      if (nl > .02) s2Self = mix(1., s2SelfShadow(s2Uv, s2T0, vec2(dot(sv, s2T), dot(sv, s2Bt)) / max(nl, .15) * D * s2PerM), s2K * .7);
    }` : ''}
  } else s2K = 0.;
}` : ''}
${f.lib ? '' : (f.pom ? MAPS.map(m => `#ifdef ${MAPDEF[m]}\nvec2 s2v${m} = v${m}Uv + s2Shift;\n#define v${m}Uv s2v${m}\n#endif`).join('\n') : '')}
`;
}

function surfaceColor(f) {
  if (!f.lib) return '';
  return /* glsl */`
vec2 s2S = s2Uv + s2Off;
vec3 s2Tex = textureGrad(map, s2S, s2Gx, s2Gy).rgb;
${f.maps ? `vec3 s2NT = textureGrad(normalMap, s2S, s2Gx, s2Gy).xyz; vec3 s2MT = textureGrad(s2Mask, s2S, s2Gx, s2Gy).xyz;` : 'vec3 s2NT = vec3(.5, .5, s2D.z); vec3 s2MT = vec3(1., .5, 1.);'}
${f.tile ? `if (s2tw > 0. && s2tw < 1.) {
  vec2 o2 = s2Uv + (s2tw < .5 ? s2oB : s2oA); float w2 = s2tw < .5 ? s2tw : 1. - s2tw;
  vec3 t2 = textureGrad(map, o2, s2Gx, s2Gy).rgb;
  ${f.maps ? `vec3 n2 = textureGrad(normalMap, o2, s2Gx, s2Gy).xyz;
  w2 = clamp(w2 + (n2.b - s2NT.b) * .8 * (1. - abs(w2 * 2. - 1.)), 0., 1.);
  s2NT = mix(s2NT, n2, w2); s2MT = mix(s2MT, textureGrad(s2Mask, o2, s2Gx, s2Gy).xyz, w2);` : ''}
  s2Tex = mix(s2Tex, t2, w2);
}` : ''}
{
  // recolour: the material colour is the mean, the texture supplies the variation
  vec3 rel = s2Tex / max(s2Avg, vec3(.004));
  float l = s2Luma(s2Tex) / max(s2Luma(s2Avg), .004);
  vec3 det = mix(vec3(l), min(rel, vec3(6.)), s2C.z);
  diffuseColor.rgb *= det;
  if (s2C.w > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, s2Accent * l, s2MT.b * s2C.w);
}
${f.maps ? 's2Hit = mix(s2NT.b, s2Hit, s2K);' : ''}
`;
}

function weather(f) {
  return /* glsl */`
float s2Cav = ${f.lib ? '1. - s2MT.r' : (f.pom ? '(1. - s2Hit) * .6' : '0.')};
${f.lib ? '' : `#ifdef USE_AOMAP
s2Cav = max(s2Cav, 1. - texture2D(aoMap, vAoMapUv).r);
#endif`}
float s2WearK = 0., s2GrimeK = 0., s2MossK = 0., s2WetK = 0., s2SnowK = 0., s2Seam = 0., s2Imp = 0., s2Scr = 0.;
vec2 s2Bend = vec2(0.); float s2Pool = 0.;
{
  float age = s2Env.w;
  float nearK = 1. - smoothstep(12., 40., s2Dist);
  // macro variation in value and hue
  float mac = s2C.x;
  diffuseColor.rgb *= 1. + ((s2n1.r - .5) * .45 + (s2n2.g - .5) * .22) * mac;
  diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.08, 1., .88), vec3(.93, 1., 1.07), s2n1.g), mac * .8);
  float wall = 1. - smoothstep(.55, .85, s2an.y);
  ${f.detail > 1 ? `vec3 s2wr = texture2D(s2Wear, s2wp * .9 + .11).rgb;
  float fine = texture2D(s2Noise, s2wp * 1.7).b;` : 'vec3 s2wr = vec3(0., s2n2.g, s2n2.b); float fine = s2n2.b;'}
  s2Imp = smoothstep(.45, .9, s2wr.g); s2Scr = s2wr.r * nearK;

  ${f.form ? `
  // distance in metres to the nearest outer edge
  vec4 ed = (s2Ed + s2Ex * s2Shift.x + s2Ey * s2Shift.y) / max(s2PerM.x, 1e-4);
  float eMin = min(min(ed.x, ed.y), min(ed.z, ed.w));
  float halfM = s2Half > 0. ? s2Half / max(s2PerM.x, 1e-4) : 1.;
  float bw = clamp(halfM * .3, .004, .025);
  vec4 bev = 1. - smoothstep(vec4(0.), vec4(bw), ed);
  s2Bend = -(vec2(dot(bev, s2Ex), dot(bev, s2Ey))) * .6 * nearK;
  float ww = clamp(halfM * .5, .01, .09) * (.4 + s2B.x);
  s2WearK = max(1. - smoothstep(0., ww, eMin + (s2wr.b - .5) * ww * 1.6 + (fine - .5) * ww * .5), vS2F.y * smoothstep(.25, .6, s2wr.b + vS2F.y * .3));
  s2Cav = max(s2Cav, vS2F.z * .6);` : ''}
  // raised parts of the relief wear too
  s2WearK = max(s2WearK, smoothstep(.75, 1., s2Hit) * smoothstep(.55, .8, s2wr.b) * .5 * ${f.lib ? '1.' : '.5'});
  s2WearK = saturate(s2WearK * s2B.x * 1.4 * age) * (1. - smoothstep(25., 60., s2Dist));

  ${f.seam ? `{
    vec2 g = s2Uv / s2D.x;
    vec2 fw = max(fwidth(g), vec2(1e-4)), cell = fract(g), dd = min(cell, 1. - cell);
    vec2 ln = 1. - smoothstep(vec2(.002), vec2(.004) + fw, dd);
    s2Seam = max(ln.x, ln.y) * (1. - smoothstep(.05, .2, max(fw.x, fw.y)));
    diffuseColor.rgb *= (.95 + .1 * s2Hash(floor(g))) * (1. - s2Seam * .5);
    s2Bend += (dd.x < dd.y ? vec2(sign(cell.x - .5), 0.) : vec2(0., sign(cell.y - .5))) * s2Seam * .6;
  }` : ''}

  // grime: low on walls, in streaks below ledges, in crevices
  if (s2B.y > 0.) {
    float low = (1. - smoothstep(0., 1.4, vS2W.y - s2Env.x + (s2n2.r - .5) * 1.4)) * wall;
    ${f.detail > 0 ? 'float streak = smoothstep(.55, .9, texture2D(s2Wear, vec2(s2wp.x * .35, s2wp.y * .05)).g) * wall;' : 'float streak = 0.;'}
    float blot = smoothstep(.55, .85, s2n2.r * .6 + s2n1.b * .5);
    s2GrimeK = saturate((low * .6 + streak * .4 + s2Cav * .5 + blot * .35) * s2B.y * age);
    diffuseColor.rgb *= mix(vec3(1.), vec3(.6, .53, .44), s2GrimeK * .7);
  }
  if (s2WearK > 0.) {
    vec3 worn = s2E.x > .5 ? mix(diffuseColor.rgb, vec3(.8, .78, .75), .45) + .04 : (s2Chip.r >= 0. ? s2Chip * (.8 + .4 * fine) : diffuseColor.rgb * 1.3 + .025);
    diffuseColor.rgb = mix(diffuseColor.rgb, worn, s2Chip.r >= 0. ? smoothstep(.3, .45, s2WearK) : s2WearK * .7);
  }
  diffuseColor.rgb *= 1. - s2Imp * .06 * age;
  diffuseColor.rgb += s2Scr * .05 * s2E.x;

  ${f.moss ? `if (s2B.z > 0.) {
    float up = s2WN.y * .5 + .5;
    float low = 1. - smoothstep(0., 2.5, vS2W.y - s2Env.x);
    float m = s2n2.r * .55 + s2n1.g * .35 + fine * .2 + up * .35 + s2Cav * .5 + low * .25 - .55;
    s2MossK = smoothstep(1.05 - s2B.z * .8, 1.3 - s2B.z * .8, m);
    vec3 mc = texture2D(s2Moss, s2wp * .6).rgb * (.75 + .5 * s2n1.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, mc, s2MossK);
  }` : ''}

  // snow settles on whatever faces up
  if (s2Env.z > 0.) {
    s2SnowK = smoothstep(0., .2, s2WN.y - (1.05 - s2Env.z * .8) + (s2n2.g - .5) * .5 + (s2Hit - .5) * .3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .92), s2SnowK);
  }
  // water: darkens porous surfaces, pools in hollows
  float wet = max(s2B.w, s2Env.y * (.35 + .65 * saturate(s2WN.y)));
  if (wet > 0.) {
    float pool = smoothstep(.62, .7, s2n2.r * .7 + s2n1.r * .4 + (1. - s2Hit) * .12 + (wet - .7) * .5) * smoothstep(.9, .98, s2WN.y) * step(.3, wet);
    s2WetK = saturate(wet * (.6 + .6 * (1. - s2Hit)) );
    diffuseColor.rgb *= mix(1., mix(.55, 1., s2E.x), s2WetK * (1. - s2SnowK));
    s2WetK = max(s2WetK * .85, pool);
    s2Pool = pool;
  }
}
`;
}

function roughMetal(f) {
  return /* glsl */`
${f.lib ? `float roughnessFactor = roughness + (s2MT.g - .5) * 2. * s2C.y;
float metalnessFactor = metalness;` : `#include <roughnessmap_fragment>
#include <metalnessmap_fragment>`}
roughnessFactor += (s2Imp - .3) * .12 + s2Scr * .15 * (.3 + metalnessFactor) + s2GrimeK * .15 + s2Seam * .3;
roughnessFactor = mix(roughnessFactor, metalnessFactor > .5 ? roughnessFactor * .55 : roughnessFactor * .85, s2WearK);
${f.lib ? 'if (s2Chip.r >= 0.) roughnessFactor = mix(roughnessFactor, .8, smoothstep(.3, .45, s2WearK));' : ''}
metalnessFactor *= 1. - s2GrimeK * .5;
roughnessFactor = mix(roughnessFactor, .95, s2MossK); metalnessFactor *= 1. - s2MossK;
roughnessFactor = mix(roughnessFactor, .7, s2SnowK); metalnessFactor *= 1. - s2SnowK;
roughnessFactor = mix(roughnessFactor, mix(.28, .04, s2Pool), s2WetK * (1. - s2SnowK));
roughnessFactor = clamp(roughnessFactor, .03, 1.);
`;
}

function normalsChunk(f) {
  return /* glsl */`
{
  vec3 mapN = vec3(0., 0., 1.);
  ${f.lib ? 'mapN.xy = (s2NT.xy * 2. - 1.) * s2A.z;' : `#if defined( USE_NORMALMAP_TANGENTSPACE )
  mapN.xy = (textureGrad(normalMap, vNormalMapUv, s2Gx, s2Gy).xy * 2. - 1.) * normalScale * s2A.z;
  #ifdef USE_TANGENT
  mapN.xy *= s2E.z > .5 ? vec2(1., -1.) : vec2(1.);
  #endif
  #endif`}
  mapN.xy = mapN.xy * (1. - s2MossK * .6) * (1. - s2SnowK * .7) * (1. - s2Pool) + s2Bend;
  ${f.water ? `{
    vec2 w = vS2W.xz;
    vec2 a = texture2D(s2Water, w * .21 + s2Time * vec2(.021, .013)).xy * 2. - 1., b = texture2D(s2Water, w * .53 - s2Time * vec2(.017, .029)).xy * 2. - 1.;
    vec3 wn = normalize(vec3(a.x + b.x * .6, 2.5, -(a.y + b.y * .6)));
    normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);
  }` : `
  float l2 = dot(mapN.xy, mapN.xy); if (l2 > .95) mapN.xy *= sqrt(.95 / l2);
  mapN.z = sqrt(1. - dot(mapN.xy, mapN.xy));
  if (s2ok) normal = normalize(mat3(s2T, s2Bt, s2N) * mapN);`}
}
`;
}

function emissive(f) {
  return /* glsl */`
${f.lib ? `
totalEmissiveRadiance *= mix(vec3(1.), clamp(s2Tex / max(s2Avg, vec3(.004)), 0., 3.), s2E.w);
if (s2D.w > 0.) totalEmissiveRadiance *= mix(1., s2MT.b, s2D.w);
` : '#include <emissivemap_fragment>'}
${f.stained ? 'totalEmissiveRadiance = emissive * s2Tex * s2Tex * 1.6 * s2MT.b * (.4 + s2Luma(s2Ambient) + s2Luma(s2SunColor) * .15); diffuseColor.rgb *= .5;' : ''}
${f.lava ? `{
  float fl = texture2D(s2Noise, s2Uv * .35 + s2Time * vec2(-.01, .015)).r;
  float pulse = .75 + .5 * sin(s2Time * 1.3 + fl * 12.) * .5 + fl * .5;
  float heat = saturate(s2MT.b * 1.3 + (fl - .5) * .8);
  totalEmissiveRadiance = emissive * mix(vec3(.6, .05, .0), vec3(1., .45, .08), heat * heat) * heat * pulse;
  diffuseColor.rgb *= .35;
}` : ''}
totalEmissiveRadiance *= s2Misc.y;
${LIGHT_INIT}
s2Sss *= 1. - s2MossK * .5; s2Coat *= 1. - s2GrimeK;
${f.lib ? 's2Occ = mix(1., s2MT.r, .6) * mix(1., .85 + .15 * s2Hit, s2K);' : 's2Occ = mix(1., .65 + .35 * s2Hit, s2K);'}
s2Occ *= 1. - s2Seam * .4;
`;
}

function afterLight(f) {
  return /* glsl */`
${f.sparkle ? `{
  vec3 cell = floor(vS2W * 90.); float h = s2Hash3(cell);
  float tw = step(.985, fract(h * 13.7 + dot(s2V, vec3(2.3, 3.1, 1.7))));
  reflectedLight.directSpecular += s2SunFull * tw * s2D.y * 1.5 * (1. - smoothstep(3., 18., s2Dist)) * step(.02, s2Luma(reflectedLight.directDiffuse));
}` : ''}
`;
}

function output(f) {
  return /* glsl */`
${f.glass ? `{
  // clear head-on, mirror-like at grazing angles; reflections keep their strength
  float fr = .04 + .96 * pow(1. - saturate(dot(normal, geometryViewDir)), 5.);
  float a = clamp(diffuseColor.a + fr * (1. - diffuseColor.a) + s2Imp * .05, 0., 1.);
  outgoingLight = (totalDiffuse * diffuseColor.a + totalSpecular + totalEmissiveRadiance) / max(a, .02);
  diffuseColor.a = a;
}` : ''}
${f.out || ''}
`;
}

// Under temporal accumulation, cut-out edges are dithered from frame to frame and resolve smoothly.
const ALPHA = `uniform vec4 s2Frame;
#ifdef USE_ALPHATEST
#define S2_ALPHA_HOOK if (s2Frame.y > 0.) { float s2aw = clamp(fwidth(diffuseColor.a), 0., .5); diffuseColor.a += (fract(s2Ign(gl_FragCoord.xy) + s2Frame.x * .618034) - .5) * s2aw; }
#endif
`;

// Replaces a chunk. If an earlier patch already expanded the chunk, the code goes around its text.
const swap0 = (src, inc, code, prev) => {
  const tag = `#include <${inc}>`;
  if (src.includes(tag)) return src.replace(tag, () => code);
  const body = prev && THREE.ShaderChunk[inc];
  if (body && src.includes(body)) return src.replace(body, () => code.replace(tag, () => body));
  return src;
};
function hashKey(s) { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

// Installs the surface shader on a standard material. `f` selects features; `uni` holds its own uniforms.
// An onBeforeCompile the material already had runs first.
// `hook` lets a later change reach callers who wrapped onBeforeCompile in the meantime.
let rigTaps = 0;
export const setRigTaps = n => { rigTaps = n; };
let bakeMode = 0; // 0 off, 1 per vertex, 2 per pixel
export const setBakeMode = n => { bakeMode = n; };
let lampMode = null; // { n, taps, body, room }
export const setLampMode = m => { lampMode = m && m.n ? m : null; };
const OWN = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap'];
// Rough count of the samplers a surface brings itself.
function samplers(mat, uni, f) {
  let n = 1 + OWN.filter(k => mat[k]).length + (f.lite ? 0 : 1) + (f.char ? 1 : 0);
  for (const k in uni) if (!U[k] && !LAMP_U[k] && !RIG_U[k] && !PROBE_U[k] && (uni[k]?.value?.isTexture || (uni[k]?.value === null && /^s2C\d/.test(k)))) n++;
  return n;
}
export function install(mat, f, uni, hook) {
  const prev = hook ? hook.prev : mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ? mat.onBeforeCompile : null;
  const prevKey = hook ? hook.prevKey : prev ? mat.customProgramCacheKey() : '';
  const key = 's2|' + hashKey(Object.keys(f).sort().map(k => `${k}=${f[k]}`).join(',')) + '|' + prevKey;
  if (!hook) {
    hook = { prev, prevKey };
    const h = hook;
    mat.onBeforeCompile = h.outer = function (sh, r) { h.run.call(this, sh, r); };
    mat.customProgramCacheKey = () => h.key + (mat.s2?.f.char ? '|r' + rigTaps : '') + '|b' + bakeMode + (lampMode ? '|l' + lampMode.n + lampMode.taps : '');
  }
  const state = { f, base: f, uni, prev, prevKey, hook, ext: null };
  const swap = (src, inc, code) => swap0(src, inc, code, prev);
  hook.key = key;
  hook.run = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    Object.assign(sh.uniforms, U, uni);
    if (f.char) Object.assign(sh.uniforms, RIG_U);
    let v = sh.vertexShader, s = sh.fragmentShader;
    // baked light: per pixel, or per vertex where samplers or fill are short
    const kind = mat.userData.gfx, lit = bakeMode && kind !== 'water' && (s.includes('#include <lights_fragment_maps>'));
    const many = lit && f.lite && !f.char && ((s + (f.fpars || '')).match(/sampler2D/g) || []).length > 6;
    const perV = lit && (bakeMode === 1 || kind === 'terrain' || kind === 'scatter' || many);
    // always bound: returning to an earlier tier reuses a program with the uniforms of the last compile
    Object.assign(sh.uniforms, PROBE_U, LAMP_U);
    v = swap(v, 'common', '#include <common>\n' + VERT_PARS(f) + (perV ? PROBE_PARS + 'varying vec4 vS2Vol;\n' : ''));
    v = swap(v, 'begin_vertex', '#include <begin_vertex>\n' + VERT_BEGIN(f));
    v = swap(v, 'project_vertex', '#include <project_vertex>\n' + VERT_WORLD(f) + (perV ? probeVert(kind === 'scatter') : ''));
    const pars = (f.lite ? f.fpars || '' : fragPars(f)).replace(GLSL_UNIFORMS, '');
    s = swap(s, 'common', `#include <common>\n${GLSL_UNIFORMS}\n${GLSL_COMMON}\nvarying vec3 vS2W;\n${LIGHT_GLOBALS}${ALPHA}`);
    s = swap(s, 'clipping_planes_pars_fragment', '#include <clipping_planes_pars_fragment>\n' + pars);
    // a shader that brings its own lighting model keeps it
    const own = prev && /RE_Direct|lights_fragment_begin/.test(s.replace('#include <lights_fragment_begin>', ''));
    let rig = '';
    if (f.char) {
      // without the hooks in place the rig stays out and the loose fill remains
      const hooked = s.includes('#include <lights_fragment_begin>') || s.includes('S2_RIG_HOOK');
      const cast = /\bcRaw\b/.test(s) && /\bcShadow\b/.test(s), eye = !!f.eye || !!mat.userData.eye;
      rig = RIG_PARS(hooked ? rigTaps : 0, eye, cast) + (hooked ? RIG_BEGIN(eye) : '');
    }
    // lamp shadows, unless the surface already fills its samplers
    const lamps = lampMode && kind !== 'water' && !f.eye && !mat.userData.eye && (s.includes('#include <lights_fragment_begin>') || s.includes('S2_LAMP_VIS')) && samplers(mat, sh.uniforms, f) + (lit && !perV ? 1 : 0) <= lampMode.room;
    if (lamps) rig = lampPars(lampMode.n, lampMode.taps, lampMode.body, f.char) + rig;
    if (lit) rig = probeFrag(perV, f.char, !/s2Mirror/.test(f.maps2 || '')) + rig;
    s = swap(s, 'lights_physical_pars_fragment', '#include <lights_physical_pars_fragment>\n' + rig + (own ? LIGHT_PARS({}).replace(/#undef RE_Direct\n#define RE_Direct s2Direct/, '') + SUN_HOOK({ sunHook: f.sunHook }) : LIGHT_PARS(f) + SUN_HOOK(f)));
    if (f.lite) {
      if (f.map) s = swap(s, 'map_fragment', f.map);
      if (f.color) s = swap(s, 'color_fragment', '#include <color_fragment>\n' + f.color);
      if (f.rough) s = swap(s, 'roughnessmap_fragment', '#include <roughnessmap_fragment>\n' + f.rough);
      if (f.metal) s = swap(s, 'metalnessmap_fragment', '#include <metalnessmap_fragment>\n' + f.metal);
      if (f.normal || f.keepN) s = swap(s, 'normal_fragment_maps', (f.keepN ? '#ifndef FLAT_SHADED\nnormal = normalize(vNormal);\n#endif\n' : '') + '#include <normal_fragment_maps>\n' + (f.normal || ''));
      s = swap(s, 'emissivemap_fragment', `#include <emissivemap_fragment>\n${LIGHT_INIT}\n${f.weather ? `if (s2Env.y + s2Env.z > 0.) { float up = inverseTransformDirection(normal, viewMatrix).y;
  diffuseColor.rgb = mix(diffuseColor.rgb * (1. - s2Env.y * .3), vec3(.8, .85, .92), s2Env.z * smoothstep(.3, .8, up) * .8); roughnessFactor = mix(roughnessFactor, min(roughnessFactor, .35), s2Env.y); }` : ''}\n${f.emit || ''}`);
      if (f.out) s = swap(s, 'opaque_fragment', f.out + '\n#include <opaque_fragment>');
    } else {
      s = swap(s, 'map_fragment', surfaceBegin(f) + (f.lib ? surfaceColor(f) : '#include <map_fragment>'));
      if (f.color) s = swap(s, 'color_fragment', '#include <color_fragment>\n' + f.color);
      s = swap(s, 'alphamap_fragment', '#include <alphamap_fragment>\n' + weather(f));
      s = swap(s, 'metalnessmap_fragment', '');
      s = swap(s, 'roughnessmap_fragment', roughMetal(f) + (f.rough || '') + '\n' + (f.metal || ''));
      s = swap(s, 'normal_fragment_maps', (f.keepNormal ? '#include <normal_fragment_maps>' : normalsChunk(f)) + (f.normal || ''));
      s = swap(s, 'emissivemap_fragment', emissive(f) + (f.emit || ''));
      s = swap(s, 'opaque_fragment', output(f) + '\n#include <opaque_fragment>');
    }
    if (f.maps2) s = swap(s, 'lights_fragment_maps', '#include <lights_fragment_maps>\n' + f.maps2);
    s = swap(s, 'aomap_fragment', '#include <aomap_fragment>\n' + (f.pre || '') + LIGHT_POST(f, lit) + (f.lite ? '' : afterLight(f)) + (f.light || '') + (lamps ? '\n#ifdef S2_LAMP_BODY\nS2_LAMP_BODY\n#endif\n' : ''));
    sh.vertexShader = v; sh.fragmentShader = s;
  };
  Object.defineProperty(mat, 's2', { value: state, configurable: true, writable: true, enumerable: false });
  mat.needsUpdate = true;
  return mat;
}

export function uninstall(mat) {
  const st = mat.s2; if (!st) return;
  st.hook.run = function (sh, r) { st.prev?.call(this, sh, r); }; st.hook.key = st.prevKey;
  if (mat.onBeforeCompile === st.hook.outer) {
    if (st.prev) { mat.onBeforeCompile = st.prev; mat.customProgramCacheKey = () => st.prevKey; }
    else { delete mat.onBeforeCompile; delete mat.customProgramCacheKey; }
  }
  delete mat.s2;
}

// Installs again with other features, keeping whatever `extend` added.
export function reinstall(mat, f, uni) {
  const st = mat.s2;
  install(mat, f, uni, st?.hook);
  if (st?.ext) return extend(mat, st.ext.code, st.ext.uni);
  if (st && mat.onBeforeCompile !== st.hook.outer) mat.dispose();
  return mat;
}

// Adds shader pieces to a material that already carries the surface shader.
export function extend(mat, extra, uni = {}) {
  const st = mat.s2; if (!st) return mat;
  const f = { ...st.f }, code = { ...st.ext?.code };
  for (const k in extra) {
    const v = extra[k]; if (v === undefined || v === null || v === '') continue;
    const join = o => (typeof v === 'string' && o[k] ? o[k] + '\n' + v : v);
    f[k] = join(f); code[k] = join(code);
  }
  // per-pixel controls switch on the lighting they drive
  const all = [f.emit, f.color, f.normal, f.rough, f.pre, f.map].join('\n');
  for (const [v, k] of [['s2Sss', 'sss'], ['s2Thin', 'sss'], ['s2Sheen', 'sheen'], ['s2Coat', 'coat'], ['s2Aniso', 'aniso']]) if (new RegExp(`\\b${v}\\s*[*+-]?=`).test(all)) f[k] = 1;
  if (/\bs2Tan\s*=/.test(all)) f.hair = f.aniso = 1;
  install(mat, f, { ...st.uni, ...uni }, st.hook);
  mat.s2.base = st.base; mat.s2.ext = { code, uni: { ...st.ext?.uni, ...uni } };
  if (mat.onBeforeCompile !== st.hook.outer) mat.dispose(); // a wrapper may hold a stale cache key
  return mat;
}

// Shadow caster that sways with its material.
const depths = new WeakMap();
export function swayDepth(mat) {
  if (!mat.s2?.f.sway) return null;
  let d = depths.get(mat);
  if (!d) {
    d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mat.map, alphaMap: mat.alphaMap, alphaTest: mat.alphaTest });
    d.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { s2Time: U.s2Time, s2Wind: U.s2Wind, s2Sway: mat.s2.uni.s2Sway });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float s2Time; uniform vec4 s2Wind; uniform vec4 s2Sway;').replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY);
    };
    d.customProgramCacheKey = () => 's2sway';
    depths.set(mat, d);
  }
  return d;
}

// Under a wooded sky (dapple) the canopy lets pools of sunlight through to the ground.
// Wraps the shadow caster of leaf materials, keeping any sway it already has.
const opened = new WeakSet();
export function canopyDepth(mesh, mat) {
  let d = mesh.customDepthMaterial;
  if (!d) {
    d = depths.get(mat);
    if (!d) { d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depths.set(mat, d); }
    mesh.customDepthMaterial = d;
  }
  if (opened.has(d) || !d.isMeshDepthMaterial) return;
  opened.add(d);
  const prev = d.onBeforeCompile, key = d.customProgramCacheKey();
  d.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, { s2GapA: U.s2Air, s2GapS: U.s2SunDir, s2GapN: U.s2Noise, s2GapE: U.s2Env });
    sh.vertexShader = 'varying vec3 vS2Gap;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 gw = vec4(transformed, 1.);
#ifdef USE_INSTANCING
gw = instanceMatrix * gw;
#endif
vS2Gap = (modelMatrix * gw).xyz; }`);
    sh.fragmentShader = 'varying vec3 vS2Gap; uniform vec4 s2GapA, s2GapE; uniform vec3 s2GapS; uniform sampler2D s2GapN;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (s2GapA.z > 0. && vS2Gap.y - s2GapE.x > 3.5) {
  vec2 q = vS2Gap.xz - s2GapS.xz / max(s2GapS.y, .2) * vS2Gap.y;
  float n = textureLod(s2GapN, q * .045, 0.).g * .7 + textureLod(s2GapN, q * .16, 0.).g * .3;
  if (n > .78 - s2GapA.z * .4) discard;
}`);
  };
  d.customProgramCacheKey = () => key + '|s2gap';
  d.needsUpdate = true;
}
