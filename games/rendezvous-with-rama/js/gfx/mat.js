// Physically based materials patched with the shared atmosphere, relief, wear and extra lighting.
import * as THREE from './three.js';
import { E, GLSL } from './env.js';
import { models } from './assets.js';
import { LAYER, pom } from './relief.js';

export const TX = {}; // shared textures, filled at boot
export const quality = { detail: 1, pom: 0, pomShadow: 0, sil: 0, relief: 256 };
// Materials already built follow a drop in quality at once through uPom.
export function setMatQuality(q) { Object.assign(quality, { detail: q.detail, pom: q.pom, pomShadow: q.pomShadow, sil: q.sil, relief: q.relief }); E.uPom.value.set(q.detail ? q.pom : 0, q.pomShadow ? 1 : 0); }

const VHEAD = `varying vec3 vWP; varying vec3 vOP; varying vec3 vON;\n`;
const FHEAD = `varying vec3 vWP; varying vec3 vOP; varying vec3 vON;\n${GLSL}
uniform vec4 uPool, uBounce, uRim, uFog, uFogP, uDust; uniform vec3 uKey, uRimDir; uniform float uBounceY; uniform vec2 uPom; uniform sampler2D tWear;
// per-fragment state shared between the hooks
vec3 gSSS = vec3(0.);   // how far each colour bleeds past the terminator
float gThru = 0.;       // light passing through thin matter
float gShade = 1.;      // shadow cast by relief
float gOcc = 1.;        // occlusion in the hollows of relief
float gRim = 1.;
`;
const VBODY = `{ vec4 wp_ = vec4(transformed, 1.);
#ifdef USE_INSTANCING
wp_ = instanceMatrix * wp_;
#endif
vWP = (modelMatrix * wp_).xyz; vOP = position; vON = objectNormal; }\n`;

// Subsurface scattering: wrapped diffuse per channel, and light carried through thin parts.
const DIRECT = `
void RE_Direct_Rama(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight R){
  RE_Direct_Physical(L, P, N, V, CN, m, R);
  if (gSSS.r + gSSS.g + gThru > 0.){
    float nl = dot(N, L.direction);
    vec3 wrap = sat3((nl + gSSS) / ((1. + gSSS) * (1. + gSSS * .5)));
    vec3 alb = m.diffuseColor * RECIPROCAL_PI;
    R.directDiffuse += max(wrap - sat(nl), 0.) * L.color * alb * 1.6;
    if (gThru > 0.){
      vec3 H = normalize(L.direction + N * .35);
      float tr = pow(sat(dot(V, -H)), 3.) * gThru + sat(-nl) * gThru * .25;
      R.directDiffuse += tr * L.color * alb * (.4 + gSSS);
    }
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Rama
`;
const BEGIN = THREE.ShaderChunk.lights_fragment_begin.replace(/(getDirectionalLightInfo\( directionalLight, directLight \);)/, '$1\ndirectLight.color *= gShade;');

// Light that three.js does not supply: bounce off the ground, rim, and the lights of Rama.
const EXTRA = `
{
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec3 alb = material.diffuseColor;
  reflectedLight.indirectDiffuse *= gOcc; reflectedLight.indirectSpecular *= gOcc * gOcc; reflectedLight.directDiffuse *= mix(1., gOcc, .35);
  if (uBounce.w > 0.){
    float hgt = max(vWP.y - uBounceY, 0.);
    float k = (.55 - .45 * wn.y) * (.35 + .65 * exp(-hgt / uBounce.w));
    reflectedLight.indirectDiffuse += uBounce.rgb * k * alb * gOcc;
    reflectedLight.indirectSpecular += uBounce.rgb * k * material.specularColor * .5 * gOcc;
  }
  if (gThru > 0. && gSSS.g > 0.){ // thin matter glows when the key light stands behind it
    vec3 V = normalize(cameraPosition - vWP);
    float tr = pow(sat(dot(V, -normalize(uSunDir + wn * .4))), 4.);
    reflectedLight.directDiffuse += uKey * alb * gSSS * tr * gThru * .8;
  }
  if (uRim.w > 0. && gRim > 0.){
    vec3 gn = normalize(mix(nonPerturbedNormal, normal, .5));
    float f = pow(1. - sat(dot(gn, geometryViewDir)), uRim.w);
    float side = sat(dot(gn, uRimDir) * .7 + .45);
    reflectedLight.directSpecular += uRim.rgb * f * side * gRim * (.2 + alb * .7 + material.specularColor * .6) * gOcc;
  }
}
`;
// Depth fog hugging the ground, brighter toward the light.
const FOG = `
vec3 depthFog(vec3 c, vec3 wp){
  if (uFog.w <= 0.) return c;
  vec3 d = wp - cameraPosition; float L = length(d); vec3 rd = d / max(L, 1e-4);
  float len = max(L - uFogP.x, 0.);
  float H = uFogP.y, y0 = max(cameraPosition.y - uFogP.z, 0.), dy = rd.y * len / H;
  float integ = abs(dy) > 1e-3 ? (1. - exp(-clamp(dy, -20., 60.))) / dy : 1.;
  float od = uFog.w * len * exp(-y0 / H) * min(integ, 8.);
  float ph = pow(sat(dot(rd, uSunDir)), 6.) * uFogP.w;
  return mix(c, uFog.rgb + uKey * ph * .25, min(1. - exp(-od), .85));
}
`;

// Wrap a standard material. hooks: { key, uniforms, vhead, vbody, fhead, color, normal, light, emit, out }
export function patch(mat, h = {}) {
  mat.fog = false;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, E, h.uniforms || {});
    sh.vertexShader = VHEAD + (h.vhead || '') + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (h.vbegin || ''))
      .replace('#include <project_vertex>', (h.vpre || '') + '#include <project_vertex>\n' + VBODY + (h.vbody || ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n#undef PI\n' + FHEAD + FOG + (h.fhead || ''))
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + DIRECT)
      .replace('#include <lights_fragment_begin>', BEGIN)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (h.color || ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (h.pbr || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (h.normal || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (h.emit || ''))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (h.phys || ''))
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + EXTRA + (h.light || ''))
      .replace('#include <fog_fragment>', (h.out || '') + '\ngl_FragColor.rgb = atmos(depthFog(gl_FragColor.rgb, vWP), vWP);');
  };
  const qk = `${quality.detail}.${quality.pom}.${quality.pomShadow}.${quality.sil}`;
  mat.customProgramCacheKey = () => 'r:' + (h.key || '') + qk;
  return mat;
}

const TRI = `
vec3 triW(vec3 n){ vec3 w = pow(abs(n) + 1e-3, vec3(4.)); return w / (w.x + w.y + w.z); }
vec4 tri(sampler2D t, vec3 p, vec3 w){ return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }
// One projection, chosen by the dominant axis: cheaper and crisper than blending three.
vec2 dom(vec3 p, vec3 n){ vec3 a = abs(n); return a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy; }
vec3 undom(vec2 q, float s, vec3 n){ vec3 a = abs(n); return a.x > a.y && a.x > a.z ? vec3(s, q.y, q.x) : a.y > a.z ? vec3(q.x, s, q.y) : vec3(q, s); }
float along(vec3 p, vec3 n){ vec3 a = abs(n); return a.x > a.y && a.x > a.z ? p.x : a.y > a.z ? p.y : p.z; }
// Curvature (1/m, positive when convex) from how the normal turns across the pixel.
float curvature(vec3 dpx, vec3 dpy, vec3 dnx, vec3 dny){
  return clamp((dot(dnx, dpx) + dot(dny, dpy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-12), -50., 50.);
}
`;
export const RAMA_FILL = `
if (uInRama > .5){ vec3 rp = (uToRama * vec4(vWP, 1.)).xyz; vec3 rn = normalize(mat3(uToRama) * inverseTransformDirection(normal, viewMatrix));
  vec3 ll = localLightsK(rp, rn, uNearSpot);
  reflectedLight.indirectDiffuse += ll * material.diffuseColor;
  reflectedLight.indirectSpecular += ll * material.specularColor * .6;
  if (uPool.w > 0.){ float pk = mix(.06, 1., smoothstep(uPool.w, uPool.w * .55, length(vWP - uPool.xyz)));
    reflectedLight.directDiffuse *= pk; reflectedLight.directSpecular *= pk; } }
`;

// ---------------------------------------------------------------- models
// How each surface class is dressed: [layer, tile (m), depth (share of tile), normal strength, tone, wear].
const L_ = LAYER;
function classes({ scale, clad, works }) {
  const big = scale > 2;
  return {
    1: clad ? [L_.hull, 3.2, 0.01, 0.8, 0.8, 1] : [L_.brushed, 1.3, 0, 0.25, 0.3, 1],
    2: [L_.brushed, 0.9, 0, 0.5, 0.6, 0.6],
    3: [L_.cloth, 0.6, 0.01, 0.6, 0.6, 0],
    4: [L_.chitin, 0.9, 0.014, 0.8, 0.8, 0.7],
    5: works ? [L_.works, 2.4, 0.02, 0.8, 0.7, 0.6] : [L_.alloy, big ? 2.6 : 1.8, 0.008, 0.7, 0.8, 0.5],
    10: [L_.wood, 1.2, 0.004, 0.8, 1.3, 0.4],
    11: [L_.stone, 1.6, 0.03, 0.8, 0.8, 0.3],
    12: [L_.fur, 0.25, 0.015, 0.8, 0.8, 0],
    13: [L_.cloth, 0.5, 0.01, 0.7, 0.6, 0],
    16: [L_.foil, 1.4, 0.012, 0.8, 1, 0],
    17: [L_.leather, 0.5, 0.01, 0.6, 0.7, 0.5],
    18: [L_.quilt, 1.8, 0.012, 0.6, 0.8, 0],
    19: [L_.deck, 1.6, 0.01, 0.7, 0.8, 0.8],
    20: [L_.marble, 3, 0.004, 1, 1, 0],
    22: [L_.leather, 0.4, 0, 0.4, 0.5, 0],
    23: [L_.panel, 2.4, 0.01, 0.8, 0.8, 0.7],
    24: [L_.leather, 0.5, 0.015, 0.8, 0.8, 0],
  };
}
const glf = v => (Number.isInteger(v) ? v + '.' : String(v));
function classTable(C) {
  let s = 'void dressing(int sf, out vec4 A, out vec2 B){ A = vec4(-1., 1., 0., 0.); B = vec2(0.);\n';
  for (const k in C) { const [l, t, d, n, tone, w] = C[k]; s += `if (sf == ${k}){ A = vec4(${glf(l)}, ${glf(t)}, ${glf(d)}, ${glf(n)}); B = vec2(${glf(tone)}, ${glf(w)}); }\n`; }
  return s + '}\n';
}

// Model material: colour, roughness, metalness, emission and occlusion per vertex.
// clad: plate painted parts as a hull. works: dense machinery on Raman alloy. age: how weathered.
const cache = {};
export function modelMat({ scale = 1, tint = null, accent = null, key = '', lightmap = null, lmGain = 1, emit = 1, unique = false, clad = scale > 2, works = false, age = lightmap ? 0.45 : 1, rim = 1, ground = true } = {}) {
  const ck = `${scale}|${key}|${emit}|${clad}|${works}|${age}|${rim}|${ground}`;
  if (!unique && !tint && !accent && !lightmap && cache[ck]) return cache[ck];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  const u = { uScale: { value: scale }, tRel: { value: TX.relief }, tRelM: { value: TX.reliefM }, uAge: { value: new THREE.Vector4(age, rim, ground ? 1 : 0, TX.relief?.image.width || 256) },
    uAccent: { value: new THREE.Color(accent ?? 0xd8641e) }, uEmit: { value: emit }, tLM: { value: lightmap }, uLM: { value: lmGain }, uGlow: { value: new THREE.Vector3() } };
  m.userData.u = u;
  if (tint) m.color.set(tint);
  const det = quality.detail && TX.relief, steps = det ? Math.min(quality.pom, 20) : 0, sh = det && !lightmap ? Math.min(quality.pomShadow, 8) : 0;
  patch(m, {
    key: `model${lightmap ? 'lm' : ''}${clad ? 'c' : ''}${works ? 'w' : ''}${scale > 2 ? 'b' : ''}`, uniforms: u,
    vhead: 'attribute vec4 aMat; attribute vec2 aEx; attribute vec4 aEdge; varying vec4 vMat; varying vec4 vEx; varying vec4 vEdge; varying vec3 vAx; varying vec3 vAy;\n',
    vbody: `vMat = aMat; vEx = vec4(aEx, ${lightmap ? 'uv' : 'vec2(0.)'}); vEdge = aEdge * 64.;
{ mat3 mv = mat3(modelViewMatrix);
#ifdef USE_INSTANCING
mv = mv * mat3(instanceMatrix);
#endif
vAx = mv[0]; vAy = mv[1]; }\n`,
    fhead: `varying vec4 vMat; varying vec4 vEx; varying vec4 vEdge; varying vec3 vAx; varying vec3 vAy; uniform float uScale, uEmit, uLM; uniform vec3 uAccent, uGlow; uniform vec4 uAge;
uniform sampler2D tLM;\n${TRI}
${det ? `uniform highp sampler2DArray tRel, tRelM;
float gL, gLod;
float relH(vec2 uv){ return textureLod(tRel, vec3(uv, gL), gLod).b; }
${classTable(classes({ scale, clad, works }))}
${steps ? pom('relH', steps, sh) : ''}` : ''}`,
    color: `
#define vAO vEx.x
int sf = int(vMat.w + .5); float rgh = vMat.x, met = vMat.y;
vec3 op = vOP / uScale; vec3 on = normalize(vON);
if (sf == 13) diffuseColor.rgb = uAccent;
if (sf == 5) { met *= .35; rgh = max(rgh, .5); } else if (sf == 4) { met *= .5; }
gRim = uAge.y;
// matter that light enters
if (sf == 14){ gSSS = vec3(.6, .25, .15); gThru = .5; }
else if (sf == 15){ gSSS = vec3(.5); gThru = 1.; }
else if (sf == 21){ gSSS = vec3(.35, .55, .7); gThru = .8; }
else if (sf == 24){ gSSS = vec3(.6, .3, .2); gThru = .3; }
else if (sf == 3 || sf == 13){ gSSS = vec3(.25); gThru = .25; }
else if (sf == 12){ gSSS = vec3(.4, .3, .25); gThru = .3; }
else if (sf == 20){ gSSS = vec3(.2, .18, .15); }
vec3 relN = ${det ? 'on' : 'vec3(0.)'}; float relShift = 1.;
${det ? `
{
  // object <-> view
  float os = length(vAx); vec3 ax = vAx / os, ay = normalize(vAy - ax * dot(vAy, ax)), az = cross(ax, ay);
  mat3 o2v = mat3(ax, ay, az);
  vec3 dpx = dFdx(op), dpy = dFdy(op), dnx = dFdx(on), dny = dFdy(on);
  float camd = length(vViewPosition);
  vec4 A; vec2 B; dressing(sf, A, B);
  float age = uAge.x * (vMat.z > 0. ? 0. : 1.);
  vec2 wq = dom(op, on), wx = dom(dpx, on), wy = dom(dpy, on);
  #define TAP(t, k, o) textureGrad(t, wq * (k) + (o), wx * (k), wy * (k))
  vec3 grime = TAP(tGrime, .45, 0.).rgb;
  float cav = 1., hgt = 1.;
  // distance to the nearest convex edge, in reaches
  float reach = vEx.y; vec4 ed = reach > 0. ? vEdge : vec4(64.);
  float e0 = min(min(ed.x, ed.y), min(ed.z, ed.w));
  vec4 edx = dFdx(vEdge), edy = dFdy(vEdge);
  if (A.x >= 0.){
    gL = A.x; float tile = A.y; vec2 uv = wq / tile;
    // where a curve turns from one projection to the next, let the relief die away
    vec3 an3 = abs(on); float a1 = max(an3.x, max(an3.y, an3.z)), a2 = an3.x + an3.y + an3.z - a1 - min(an3.x, min(an3.y, an3.z));
    float true_ = smoothstep(.0, .22, a1 - a2);
    vec2 gx = dom(dpx, on) / tile, gy = dom(dpy, on) / tile;
    float foot = max(length(gx), length(gy));
    gLod = max(log2(max(min(length(gx), length(gy)) * 1.5, foot * .35) * uAge.w), 0.);
    ${steps ? `
    float depth = A.z * tile; // in op units
    vec3 V = -(normalize(vViewPosition) * o2v); // into the surface
    float nv = -dot(V, on);
    float px = depth * uScale * os / max(camd, .01) * 900.; // rough size of the relief on screen
    float fade = smoothstep(1.5, 5., px) * step(.02, nv) * true_ * step(1., uPom.x);
    if (depth > 0. && fade > 0.){
      depth *= fade;
      float an = max(abs(along(on, on)), .3), vin = max(-along(V, on) * sign(along(on, on)), .12);
      vec2 trav = dom(V, on) / vin * depth / an; // travel in the projection plane
      trav *= min(1., depth * 6. / max(length(trav), 1e-6));
      float n = min(uPom.x, floor(mix(${glf(steps)}, ${glf(Math.max(4, steps >> 2))}, sat(nv))));
      float curv = curvature(dpx, dpy, dnx, dny);
      float bend = ${quality.sil ? 'clamp(.5 * max(curv, 0.) * dot(trav, trav) / depth, 0., 4.)' : '0.'};
      float t = pomTrace(uv, trav / tile, n, bend, ign(gl_FragCoord.xy));
      ${quality.sil ? `if (t < 0. && fade > .9 && nv < .5) discard;` : ''}
      if (t < 0.) t = .3;
      vec2 off = trav * t; uv += off / tile;
      ${quality.sil ? `if (e0 < 2. && fade > .9){
        vec3 o3 = undom(off, 0., on);
        vec3 r1 = cross(dpy, on), r2 = cross(on, dpx); float dd = dot(dpx, r1);
        if (abs(dd) > 1e-20){ vec4 moved = ed + (edx * dot(r1, o3) + edy * dot(r2, o3)) / dd;
          if (min(min(moved.x, moved.y), min(moved.z, moved.w)) < -.02) discard; ed = moved; }
      }` : ''}
      ${sh ? `vec3 Ld = (mat3(viewMatrix) * uSunDir) * o2v; float lin = along(Ld, on) * sign(along(on, on));
      if (uPom.y > 0. && lin > .05 && dot(Ld, on) > 0. && uKey.g > .01) gShade = mix(1., pomShade(uv, t, dom(Ld, on) / max(lin, .15) * depth / an / tile), .8);` : ''}
    }` : ''}
    vec3 R = textureGrad(tRel, vec3(uv, gL), gx, gy).rgb, Rm = textureGrad(tRelM, vec3(uv, gL), gx, gy).rgb;
    hgt = mix(.8, R.b, true_); cav = mix(1., Rm.b, true_ * (.4 + .6 * A.w));
    vec2 nn = (R.xy * 2. - 1.) * A.w * true_;
    relN = normalize(on + undom(nn, 0., on));
    diffuseColor.rgb *= max(1. + (Rm.r - .5) * 1.6 * B.x * true_, .2);
    rgh = clamp(rgh + (Rm.g - .5) * .7 * true_, .06, 1.);
    gOcc = mix(1., cav, .75);
  }
  if (sf == 4){ vec3 g = TAP(tNoise, 1.7, 0.).rgb;
    diffuseColor.rgb *= 1.1 + .9 * g.r; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.8, 1.05, 1.2), g.b); }
  if (sf == 5){ float g = TAP(tNoise, .08, 0.).r; diffuseColor.rgb *= .86 + .26 * g; rgh = clamp(rgh + (g - .5) * .15, .3, 1.); }
  if (sf == 10) diffuseColor.rgb = vec3(.16, .075, .035) * (diffuseColor.rgb / max(vColor.rgb, vec3(.01)));
  if (sf == 12) diffuseColor.rgb *= .95;
  bool hard = sf == 1 || sf == 2 || sf == 5 || sf == 23 || sf == 19 || sf == 0 || sf == 4 || sf == 11;
  if (age > 0. && sf != 6 && sf != 7 && sf != 14 && sf != 15 && sf != 12){
    vec3 wr = TAP(tWear, .7, .31).rgb;
    float broad = TAP(tNoise, .11, .17).r;
    // imperfections: smudges and fine scratches break up every highlight
    if (hard || sf == 10 || sf == 20){
      rgh = clamp(rgh + ((wr.g - .45) * .3 + (grime.g - .55) * .25) * age, .06, 1.);
      float scr = wr.r * age * (hard ? 1. : .4);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .03, scr * .5); rgh = mix(rgh, .3, scr * .5);
      diffuseColor.rgb *= 1. + (grime.r - .5) * .2 * age;
    }
    // weathering: run-off down the walls, grime in hollows and near the ground, dust on top
    vec3 wn0 = inverseTransformDirection(o2v * on, viewMatrix);
    float wall = 1. - abs(wn0.y);
    float streak = wr.b * wall * age * smoothstep(.3, .7, broad + .15);
    float low = uAge.z * (1. - smoothstep(0., .25 + broad * .3, vOP.y / uScale + (grime.b - .5) * .15)) * step(-.5, vOP.y / uScale);
    float dirt = sat((streak * .3 + (1. - cav) * .6 + (1. - vAO) * .2 + low * .5 * uDust.w) * age * (.4 + grime.b * .8));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.6, .56, .52), dirt * .7);
    rgh = mix(rgh, .85, dirt * .6); met *= 1. - dirt * .6;
    float dust = sat(smoothstep(.5, .95, wn0.y) * uDust.w * age * smoothstep(.35, .75, broad * .6 + grime.b * .5 + (1. - hgt) * .3));
    diffuseColor.rgb = mix(diffuseColor.rgb, uDust.rgb, dust * .5); rgh = mix(rgh, .95, dust * .7); met *= 1. - dust * .7;
    // edge wear: paint and patina rubbed off the exposed corners
    if (reach > 0. && B.y > 0.){
      float chips = TAP(tNoise, 5.3, 0.).g * .6 + grime.r * .5 + wr.r * .5;
      float band = 1. - smoothstep(0., .35 + .5 * grime.b, e0);
      float w = smoothstep(.55, .7, band * (.45 + chips)) * B.y * min(age * 1.3, 1.) * smoothstep(.2, .6, vAO + .2);
      vec3 bare = sf == 1 || sf == 23 || sf == 19 ? vec3(.56, .57, .58) : min(diffuseColor.rgb * 1.7 + .06, vec3(.9));
      float bm = sf == 1 || sf == 23 || sf == 19 ? .9 : max(met, .5);
      if (sf == 10 || sf == 17 || sf == 11){ bare = diffuseColor.rgb * 1.5 + .03; bm = 0.; }
      diffuseColor.rgb = mix(diffuseColor.rgb, bare, w); met = mix(met, bm, w); rgh = mix(rgh, bm > 0. ? .32 : .6, w);
    }
  } else if (sf == 6 || sf == 21){ // handled glass
    float sm = TAP(tWear, 1.3, 0.).g; rgh = clamp(rgh + sm * .12, .05, 1.);
  }
  // micro-bevel: roll the normal over toward each nearby edge
  if (reach > 0. && e0 < .25){
    vec3 r1 = cross(dpy, on), r2 = cross(on, dpx); float dd = dot(dpx, r1);
    if (abs(dd) > 1e-20){
      vec4 bw = 1. - smoothstep(vec4(0.), vec4(.22), ed);
      vec2 g2 = vec2(dot(bw, edx), dot(bw, edy));
      vec3 g = (g2.x * r1 + g2.y * r2) / dd; float gl = length(g);
      if (gl > 1e-6) relN = normalize(relN - g / gl * .7 * max(max(bw.x, bw.y), max(bw.z, bw.w)));
    }
  }
  relN = o2v * (normalize(relN) - on);
  // baked light has no direction, so lend the relief one from overhead
${lightmap ? 'relShift = clamp(1. + 1.1 * dot(relN, mat3(viewMatrix) * normalize(vec3(.35, 1., .45))), .55, 1.5);' : ''}
}` : ''}
`,
    pbr: 'roughnessFactor = rgh; metalnessFactor = met;',
    normal: det ? 'normal = normalize(normal + relN);' : '',
    emit: `
vec3 em = vColor.rgb * vMat.z * uEmit;
if (sf == 7){ vec2 sp = (abs(vON.x) > abs(vON.z) ? vOP.zy : vOP.xy); if (abs(vON.y) > .8) sp = vOP.xz;
  vec2 cell = floor(sp * vec2(6., 14.)); float hsh = hash12(cell);
  float rows = step(.35, fract(sp.y * 60.)) * step(.3, hash12(floor(sp * vec2(40., 60.)) + floor(uTime * .5 * hsh)));
  float graph = smoothstep(.02, 0., abs(fract(sp.y * 3.) - .5 - .3 * sin(sp.x * 20. + uTime)));
  em *= hsh > .6 ? .15 + graph * 1.5 : .12 + rows * .9 * step(.2, hsh); em += vColor.rgb * .08; }
totalEmissiveRadiance += em + uGlow;`,
    light: lightmap ? `
{ vec3 lm = texture2D(tLM, vEx.zw).rgb; lm = lm * lm * 4. * uLM * relShift;
  reflectedLight.indirectDiffuse = lm * (material.diffuseColor + material.specularColor * .5) * gOcc;
  reflectedLight.indirectSpecular *= clamp(luma(lm) * 1.5, .05, 1.5); }` : `
reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= mix(vAO, 1., .2); reflectedLight.directDiffuse *= mix(1., vAO, .5); reflectedLight.directSpecular *= mix(1., vAO, .5);
${RAMA_FILL}`,
  });
  if (!unique && !tint && !accent && !lightmap) cache[ck] = m;
  return m;
}
export function clearMatCache() { for (const k in cache) { cache[k].dispose(); delete cache[k]; } filmM?.dispose(); filmM = null; }

// ---------------------------------------------------------------- surfaces
// Relief depth of each ground surface as a share of its tile, and how light moves inside it.
export const GROUND = {
  plain: { d: 0.006 }, worn: { d: 0.008 }, rock: { d: 0.03 }, soil: { d: 0.025 }, sand: { d: 0.015 }, regolith: { d: 0.03 }, plate: { d: 0.01 },
  tread: { d: 0.008 }, ice: { d: 0.01, sss: [0.3, 0.5, 0.7], thru: 0.3 }, hex: { d: 0.012 }, weave: { d: 0.02 }, sponge: { d: 0.04, sss: [0.3, 0.25, 0.15] },
  furrow: { d: 0.035 }, slab: { d: 0.008 },
};

// Textured surface using triplanar projection, with parallax occlusion mapping.
//   depth   multiplies the relief depth
//   clip    outline beyond which rays escape: { rect: [x0, x1, z0, z1] } | { hole: [x, z, r] }
//   joints  [spacing, width, depth] of cut seams, in metres
//   boxed   geometry from Batch carries edge distances
//   local   project in object space, for things that move
export function surfMat(name, { scale = 4, color = 0xffffff, rough = 1, metal = 0, bump = 1, macro = 0.25, extra = null, key = '', side, depth = 1, clip = null, joints = null, boxed = false, local = false, age = 1, sss = null } = {}) {
  const G = GROUND[name] || GROUND.plain, T = TX[name + 'R'];
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side: side ?? THREE.FrontSide });
  const D = G.d * scale * depth;
  const u = { tA: { value: TX[name] }, tR: { value: T }, uS: { value: new THREE.Vector4(1 / scale, bump, macro, rough) }, uRel: { value: new THREE.Vector4(D, T?.userData.size || 512, age, 0) },
    uClip: { value: new THREE.Vector4(...(clip ? [...(clip.rect || clip.hole), 0].slice(0, 4) : [0, 0, 0, 0])) }, uJoint: { value: new THREE.Vector3(...(joints || [1, 0, 0])) }, ...(extra?.uniforms || {}) };
  m.userData.u = u;
  const det = quality.detail, steps = det && D > 0 ? quality.pom : 0, sh = steps ? quality.pomShadow : 0;
  const S3 = sss || (G.sss && [...G.sss, G.thru || 0]);
  const clipK = !clip || !quality.sil ? '' : clip.rect ? 'rect' : 'hole';
  const ck = `${key}|${clipK}|${joints ? 'j' : ''}|${boxed ? 'b' : ''}|${local ? 'l' : ''}|${S3 ? S3.join() : ''}|${steps ? 'p' : ''}`;
  patch(m, {
    key: 'surf' + ck, uniforms: u,
    vhead: `varying vec3 vWN; varying vec3 vTP;${boxed ? ' attribute vec4 aEdge; varying vec4 vEdge;' : ''}\n` + (extra?.vhead || ''),
    vbody: `vWN = normalize(mat3(modelMatrix) * objectNormal); vTP = ${local ? 'position' : 'vWP'};${boxed ? ' vEdge = aEdge;' : ''}\n` + (extra?.vbody || ''),
    vpre: extra?.vpre,
    fhead: `varying vec3 vWN; varying vec3 vTP;${boxed ? ' varying vec4 vEdge;' : ''}
uniform sampler2D tA, tR; uniform vec4 uS, uRel, uClip; uniform vec3 uJoint;\n${TRI}
float gLod, gJK;
float jointAt(vec2 q){ ${joints ? 'vec2 e = abs(fract(q / uJoint.x - .5) - .5) * uJoint.x; float e1 = min(e.x, e.y); return mix(smoothstep(uJoint.y * .5, uJoint.y * 1.5 + gJK, e1), 1., sat(gJK / (uJoint.y * 6.)));' : 'return 1.;'} }
float relH(vec2 uv){ float h = textureLod(tR, uv, gLod).b; ${joints ? 'h = h * (1. - uJoint.z) + uJoint.z; h *= jointAt(uv / uS.x);' : ''} return h; }
${steps ? pom('relH', steps, sh) : ''}
${extra?.fhead || ''}`,
    color: `
vec3 N0 = normalize(vWN) * (gl_FrontFacing ? 1. : -1.);
${side === THREE.BackSide ? 'N0 = -normalize(vWN);' : ''}
vec3 sw = triW(N0); vec3 tp = vTP; vec3 sp = tp * uS.x;
vec3 dpx = dFdx(vWP), dpy = dFdy(vWP), dnx = dFdx(N0), dny = dFdy(N0);
vec2 gx = dom(dpx, N0) * uS.x, gy = dom(dpy, N0) * uS.x;
float foot = max(length(gx), length(gy));
gLod = max(log2(max(min(length(gx), length(gy)) * 1.5, foot * .35) * uRel.y), 0.);
gJK = foot / uS.x;
gRim = 0.;
${S3 ? `gSSS = vec3(${S3.slice(0, 3).map(glf).join(', ')}); gThru = ${glf(S3[3])};` : ''}
vec3 toEye = cameraPosition - vWP; float eyeD = length(toEye); toEye /= max(eyeD, 1e-4);
${boxed ? 'vec4 ed = vEdge; vec4 edx = dFdx(vEdge), edy = dFdy(vEdge); float e0 = min(min(ed.x, ed.y), min(ed.z, ed.w));' : ''}
${steps ? `{
  float nv = dot(N0, toEye), px = uRel.x / eyeD * 900.;
  float fade = smoothstep(1., 4., px) * step(.01, nv) * step(1., uPom.x);
  if (fade > 0.){
    float dep = uRel.x * fade, sg = sign(along(N0, N0));
    vec3 V = -toEye; float vin = max(-along(V, N0) * sg, .06);
    vec2 trav = dom(V, N0) / vin * dep;
    trav *= min(1., dep * 10. / max(length(trav), 1e-6));
    float n = min(uPom.x, floor(mix(${glf(steps)}, ${glf(Math.max(4, steps >> 2))}, sat(nv * 1.5))));
    float bend = ${quality.sil && !boxed && !clipK ? 'clamp(.5 * max(curvature(dpx, dpy, dnx, dny), 0.) * dot(trav, trav) / dep, 0., 4.)' : '0.'};
    vec2 uv0 = dom(sp, N0);
    float t = pomTrace(uv0, trav * uS.x, n, bend, ign(gl_FragCoord.xy));
    ${quality.sil ? 'if (t < 0. && fade > .9 && nv < .5) discard;' : ''}
    if (t < 0.) t = .3;
    vec3 o3 = undom(trav * t, -sg * dep * t, N0);
    ${clipK === 'rect' ? 'vec2 cq = vWP.xz + o3.xz; if (cq.x < uClip.x || cq.x > uClip.y || cq.y < uClip.z || cq.y > uClip.w) discard;' : ''}
    ${clipK === 'hole' ? 'if (length(vWP.xz + o3.xz - uClip.xy) < uClip.z) discard;' : ''}
    ${boxed && quality.sil ? `if (e0 < dep * 12.){ vec3 r1 = cross(dpy, N0), r2 = cross(N0, dpx); float dd = dot(dpx, r1);
      if (abs(dd) > 1e-20){ vec3 ot = undom(trav * t, 0., N0); ed += (edx * dot(r1, ot) + edy * dot(r2, ot)) / dd;
        if (min(min(ed.x, ed.y), min(ed.z, ed.w)) < 0.) discard; } }` : ''}
    ${sh ? `float lin = along(uSunDir, N0) * sg;
    if (uPom.y > 0. && lin > .04 && uKey.g > .01){ vec2 lt = dom(uSunDir, N0) / max(lin, .12) * dep; lt *= min(1., dep * 10. / max(length(lt), 1e-6));
      gShade = mix(1., pomShade(uv0 + trav * t * uS.x, t, lt * uS.x), .85 * fade); }` : ''}
    tp += o3; sp = tp * uS.x;
  }
}` : ''}
vec3 gP = vWP + (tp - vTP);
vec3 alb; vec4 rt;
if (max(sw.x, max(sw.y, sw.z)) > .97){ vec2 q = dom(sp, N0); alb = textureGrad(tA, q, gx, gy).rgb; rt = textureGrad(tR, q, gx, gy); }
else { alb = tri(tA, sp, sw).rgb; rt = tri(tR, sp, sw); }
float mac = texture2D(tNoise, gP.xz * .0021 + gP.y * .001).r * .6 + texture2D(tNoise, gP.xz * .013 + gP.zy * .004).g * .4;
diffuseColor.rgb *= alb * (1. + (mac - .5) * uS.z * 2.);
float sRough = rt.a * uS.w, sH = rt.b;
${joints ? 'float jt = jointAt(dom(tp, N0)); sH *= jt; diffuseColor.rgb *= mix(.6, 1., jt); sRough = mix(1., sRough, jt);' : ''}
${det ? `{ // hollows hold shadow; crests are rubbed smooth
  vec2 q = dom(sp, N0); float hb = textureLod(tR, q, max(gLod + 3., 4.)).b;
  gOcc = clamp(1. - max(hb - rt.b, 0.) * 1.5, .55, 1.) ${joints ? '* mix(.5, 1., jt)' : ''};
  float crestK = sat((rt.b - hb) * 4.);
  vec2 wq = dom(tp, N0);
  vec3 wr = textureGrad(tWear, wq * .23, gx / uS.x * .23, gy / uS.x * .23).rgb;
  float age = uRel.z;
  sRough = clamp(sRough + ((wr.g - .45) * .25 - crestK * .12) * age, .05, 1.);
  diffuseColor.rgb *= 1. + crestK * .08 * age;
  float wall = 1. - abs(N0.y);
  float stain = (wr.b * wall * .35 + smoothstep(.6, .95, wr.g) * .2 * (1. - wall)) * age;
  diffuseColor.rgb *= 1. - stain * .45; sRough = mix(sRough, sRough * .8, stain);
  ${boxed ? `{ float chips = textureGrad(tNoise, wq * 1.7, gx / uS.x * 1.7, gy / uS.x * 1.7).g;
    float w = smoothstep(.5, .75, (1. - smoothstep(0., .05, e0)) * (.5 + chips + wr.r * .5));
    diffuseColor.rgb *= 1. + .35 * w; sRough = mix(sRough, sRough * .7, w); }` : ''}
}` : ''}
${extra?.color || ''}`,
    pbr: `roughnessFactor = sRough;${extra?.pbr || ''}`,
    normal: `{
  vec3 pn;
  if (max(sw.x, max(sw.y, sw.z)) > .97) pn = N0 + undom((rt.xy * 2. - 1.) * uS.y, 0., N0);
  else {
    vec2 a = (texture2D(tR, sp.zy).xy * 2. - 1.) * uS.y, b = (texture2D(tR, sp.xz).xy * 2. - 1.) * uS.y, c = (texture2D(tR, sp.xy).xy * 2. - 1.) * uS.y;
    pn = N0 + vec3(0., a.y, a.x) * sw.x + vec3(b.x, 0., b.y) * sw.y + vec3(c.x, c.y, 0.) * sw.z;
  }
  ${boxed ? `if (e0 < .03){ vec3 r1 = cross(dpy, N0), r2 = cross(N0, dpx); float dd = dot(dpx, r1);
    if (abs(dd) > 1e-20){ vec4 bw = 1. - smoothstep(vec4(0.), vec4(.025), ed); vec3 g = (dot(bw, edx) * r1 + dot(bw, edy) * r2) / dd; float gl = length(g);
      if (gl > 1e-6) pn -= g / gl * .8 * max(max(bw.x, bw.y), max(bw.z, bw.w)); } }` : ''}
  normal = normalize((viewMatrix * vec4(normalize(pn), 0.)).xyz); }
${extra?.normal || ''}`,
    emit: extra?.emit, light: RAMA_FILL + (extra?.light || ''), out: extra?.out,
  });
  return m;
}

export function stdMat(o = {}, h = {}) { return patch(new THREE.MeshStandardMaterial(o), { key: 'std' + (h.key || ''), light: RAMA_FILL, ...h }); }

// Plain painted or bare matter for generated parts, with the same imperfections and wear as the models.
export function wornMat(o = {}, { boxed = false, age = 1 } = {}) {
  const det = quality.detail;
  return patch(new THREE.MeshStandardMaterial(o), {
    key: `worn${boxed ? 'b' : ''}`, uniforms: { uAge1: { value: age } },
    vhead: boxed ? 'attribute vec4 aEdge; varying vec4 vEdge;\n' : '', vbody: boxed ? 'vEdge = aEdge;\n' : '',
    fhead: `uniform float uAge1;${boxed ? ' varying vec4 vEdge;' : ''}\n${TRI}`,
    color: det ? `
vec3 wn0 = inverseTransformDirection(normalize(vNormal), viewMatrix);
vec2 wq = dom(vWP, wn0);
vec3 wr = texture2D(tWear, wq * .8).rgb, gr = texture2D(tGrime, wq * .6).rgb;
float wWear = 0.;
${boxed ? `vec4 ed = vEdge; vec4 edx = dFdx(vEdge), edy = dFdy(vEdge); vec3 dpx = dFdx(vWP), dpy = dFdy(vWP);
float e0 = min(min(ed.x, ed.y), min(ed.z, ed.w));
wWear = smoothstep(.5, .7, (1. - smoothstep(0., .02, e0)) * (.5 + texture2D(tNoise, wq * 6.).g + wr.r * .5)) * uAge1;` : ''}
diffuseColor.rgb *= 1. + ((gr.r - .5) * .25 - wr.b * (1. - abs(wn0.y)) * .25) * uAge1;
diffuseColor.rgb = mix(diffuseColor.rgb, metalness > .5 ? diffuseColor.rgb * 1.3 : vec3(.5), wWear * .8);` : '',
    pbr: det ? `roughnessFactor = clamp(roughnessFactor + ((wr.g - .45) * .35 + (gr.g - .55) * .2 - wr.r * .15) * uAge1, .06, 1.);
metalnessFactor = mix(metalnessFactor, .9, wWear * .8); roughnessFactor = mix(roughnessFactor, .3, wWear);` : '',
    normal: det && boxed ? `if (e0 < .012){ vec3 r1 = cross(dpy, wn0), r2 = cross(wn0, dpx); float dd = dot(dpx, r1);
  if (abs(dd) > 1e-20){ vec4 bw = 1. - smoothstep(vec4(0.), vec4(.012), ed); vec3 g = (dot(bw, edx) * r1 + dot(bw, edy) * r2) / dd; float gl = length(g);
    if (gl > 1e-6) normal = normalize(normal - mat3(viewMatrix) * (g / gl) * .8); } }` : '',
    light: RAMA_FILL,
  });
}

// ---------------------------------------------------------------- special surfaces
let filmM, holoM;
// The soap-bubble skin of Dragonfly's wings: a thin dielectric film with interference colours,
// lit by the same lights and environment as every other surface.
export function filmMat() {
  if (filmM) return filmM;
  const m = new THREE.MeshPhysicalMaterial({ color: 0x8899aa, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide,
    iridescence: quality.detail ? 1 : 0, iridescenceIOR: 1.33, iridescenceThicknessRange: [180, 520], envMapIntensity: 1.5 });
  filmM = patch(m, {
    key: 'film',
    color: `float th = texture2D(tNoise, vOP.xz * .08 + uTime * .005).r;
float fc = abs(dot(normalize(vNormal), normalize(vViewPosition)));
float fr = .04 + .96 * pow(1. - sat(fc), 5.);
vec3 irid = .5 + .5 * cos(6.283 * (fc * .8 + th * 1.2 + vec3(0., .33, .67)));
diffuseColor.rgb = mix(vec3(.5, .55, .62), irid * .6, .4);
diffuseColor.a = clamp(.2 + .12 * th + fr * .6, 0., .85);
gSSS = vec3(.5); gThru = .6; gRim = 0.;`,
    pbr: 'roughnessFactor = .08 + .15 * th;',
    phys: quality.detail ? '#ifdef USE_IRIDESCENCE\nmaterial.iridescenceThickness = 200. + 350. * th;\n#endif' : '',
    emit: 'totalEmissiveRadiance += mix(vec3(.8, .85, .95), irid, .45) * (.5 + fr * .9 + .25 * th) * (uSunCol * .25 + uAmb + .08);',
    light: RAMA_FILL,
  });
  return filmM;
}
export function holoMat(color = 0x7fd0ff) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: E.uTime, tNoise: E.tNoise, uCol: { value: new THREE.Color(color) }, uA: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vWP; varying vec3 vN; varying vec3 vO; void main(){ vO = position; vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uA; uniform vec3 uCol; uniform sampler2D tNoise; varying vec3 vWP; varying vec3 vN; varying vec3 vO;
void main(){ vec3 V = normalize(cameraPosition - vWP); float f = 1. - abs(dot(normalize(vN), V));
  float scan = .75 + .25 * sin(vWP.y * 180. - uTime * 4.); float band = smoothstep(.9, 1., fract(vWP.y * .7 - uTime * .3));
  float l = .35 + .65 * max(dot(normalize(vN), normalize(vec3(.4, .8, .3))), 0.);
  gl_FragColor = vec4(uCol * (l * .5 + f * 1.4 + band * .6) * scan * uA, 1.); }`,
  });
}

// Instantiate a model as a hierarchy of named parts.
export function spawn(name, o = {}) {
  const M = models[name]; if (!M) throw new Error('no model ' + name);
  const root = new THREE.Group(); root.userData.parts = {}; root.userData.marks = M.marks; root.name = name;
  const mat = o.mat || modelMat(o);
  for (const p of M.parts) {
    const g = new THREE.Group(); g.name = p.name; g.position.fromArray(p.pivot);
    for (const k in p.geos) {
      const mesh = new THREE.Mesh(p.geos[k], k === 'film' ? filmMat() : k === 'holo' ? (o.holo || (holoM ||= holoMat())) : mat);
      if (k === 'solid') { mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true; }
      else mesh.renderOrder = 5;
      g.add(mesh);
    }
    root.userData.parts[p.name] = g; root.add(g);
  }
  return root;
}
export const part = (o, n) => o.userData.parts[n];
export const mark = (o, n, v = new THREE.Vector3()) => o.localToWorld(v.fromArray(o.userData.marks[n] || [0, 0, 0]));

// Every part of a model baked into one geometry, for drawing crowds.
const flat = {};
export function flatten(name) {
  if (flat[name]) return flat[name];
  const parts = models[name].parts, n = parts.reduce((s, p) => s + p.raw.pos.length / 3, 0), ni = parts.reduce((s, p) => s + p.raw.idx.length, 0);
  const A = { position: [new Float32Array(n * 3), 3, 'pos'], normal: [new Float32Array(n * 3), 3, 'nor'], color: [new Float32Array(n * 3), 3, 'col'], aMat: [new Float32Array(n * 4), 4, 'mat'], aEx: [new Float32Array(n * 2), 2, 'ex'] };
  const idx = new Uint32Array(ni), edge = new Uint16Array(n * 4).fill(65535); let o = 0, oi = 0;
  for (const p of parts) {
    for (const k in A) { const [a, w, r] = A[k]; a.set(p.raw[r], o * w); }
    const c = p.raw.pos.length / 3; if (p.raw.edge) edge.set(p.raw.edge, o * 4);
    for (let i = 0; i < c * 3; i++) A.position[0][o * 3 + i] += p.pivot[i % 3];
    for (let i = 0; i < p.raw.idx.length; i++) idx[oi + i] = p.raw.idx[i] + o;
    o += c; oi += p.raw.idx.length;
  }
  const g = new THREE.BufferGeometry();
  for (const k in A) g.setAttribute(k, new THREE.BufferAttribute(A[k][0], A[k][1]));
  g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  return (flat[name] = g);
}

// Many copies of a static model. list: [{x,y,z,ry,s,sy,c}] or matrices.
export function instances(name, list, o = {}) {
  const M = models[name]; const geo = M.parts[0].geos.solid;
  const im = new THREE.InstancedMesh(geo, o.mat || modelMat(o), list.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  list.forEach((it, i) => {
    if (it.isMatrix4) m4.copy(it);
    else { q.setFromAxisAngle(up, it.ry || 0); const k = it.s || 1; m4.compose(p.set(it.x, it.y || 0, it.z), q, s.set(k * (it.sx || 1), k * (it.sy || 1), k * (it.sz || 1))); }
    im.setMatrixAt(i, m4);
    if (it.c) im.setColorAt(i, new THREE.Color(it.c));
  });
  im.castShadow = o.shadow !== false; im.receiveShadow = true; im.computeBoundingSphere();
  return im;
}
