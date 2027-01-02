// The substance of Rorschach: layered carbon, comb and fossil gut, projected in world space and carved by parallax.
import * as THREE from '../three.js';
import { image, cfg } from '../assets.js';
import { patch, U, noiseTexture } from '../materials.js';
import { hub } from '../core/hub.js';
import { GUT } from './tuning.js';

export const LAYERS = 4; // baklava, comb, gut, crust

export async function layers(file, size, srgb) {
  const im = await image(file), c = document.createElement('canvas'); c.width = c.height = size * 2;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
  const src = new Uint32Array(x.getImageData(0, 0, c.width, c.height).data.buffer), out = new Uint32Array(size * size * LAYERS);
  for (let l = 0; l < LAYERS; l++) {
    const cx = (l % 2) * size, cy = (l >> 1) * size;
    for (let y = 0; y < size; y++) { const o = (cy + size - 1 - y) * size * 2 + cx; out.set(src.subarray(o, o + size), (l * size + y) * size); }
  }
  const t = new THREE.DataArrayTexture(new Uint8Array(out.buffer), size, size, LAYERS);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(cfg.aniso, 8); t.needsUpdate = true;
  return t;
}
let shared = null, sharedSize = 0;
export function rockTextures() {
  const size = hub.level >= 2 ? 1024 : 512;
  if (shared && sharedSize !== size) { shared.then(s => { s.a.dispose(); s.b.dispose(); }, () => {}); shared = null; }
  sharedSize = size;
  return shared ||= Promise.all([layers('alien/rock_a.webp', size, true), layers('alien/rock_b.webp', size, false)]).then(([a, b]) => ({ a, b, size })).catch(e => { shared = null; throw e; });
}

// Shared by every surface of the current site.
export const GU = {
  uFrame: { value: new THREE.Matrix3() }, uGlowC: { value: new THREE.Color(1, 0.4, 0.2) }, uRockTint: { value: new THREE.Color(1, 1, 1) },
  uRockK: { value: new THREE.Vector4(1, 1, 0, 1) },   // albedo gain, ember glow, helix site, comfort
  uTorch: { value: new THREE.Vector4() }, uTorchC: { value: new THREE.Color() },
};

const VH = `
attribute vec4 aM; attribute float aTan; attribute float aLam; attribute vec3 aGrad; varying vec3 vGrad; varying vec4 vM; varying float vDeep; varying float vLam; uniform vec4 uGut; uniform mat3 uFrame; varying vec3 vF; varying vec3 vFN;`;
const VB = `
vM = aM; vDeep = aTan; vLam = aLam; vGrad = aGrad;
vec3 gP = (modelMatrix*vec4(position,1.)).xyz, gN = normalize(mat3(modelMatrix)*normal);
vF = uFrame*gP; vFN = uFrame*gN;
{ // slow peristalsis, and a tremor in a surge
  float w = sin(aLam*.45 - uTime*1.1)*.5 + .5;
  transformed += normal*((w*w - .3)*${GUT.breathM.toFixed(3)}*uGut.y*(.4 + aM.g) + sin(uTime*9. + position.x*2.)*uGut.x*.015); }`;

const FH = `
precision highp sampler2DArray;
uniform sampler2DArray tRA, tRB; uniform mat3 uFrame; uniform vec4 uRelief, uGut, uSonar, uRockK, uTorch, uLay;
uniform vec3 uVein, uGlowC, uRockTint, uTorchC; varying vec4 vM; varying float vDeep; varying float vLam; varying vec3 vGrad; varying vec3 vF; varying vec3 vFN;
const vec4 DEPTH = vec4(.10, .22, .12, .05);   // metres of relief per layer
const vec4 ROUGH = vec4(.58, .7, .52, .6);
const vec4 METAL = vec4(.25, .0, .08, .2);
float gH(vec2 uv, float l, float lod){ return textureLod(tRB, vec3(uv, l), lod).b; }
`;

const MAP = `
vec3 gN = normalize(vFN*uFrame);
vec3 Vw = cameraPosition - vW; float dist = length(Vw); Vw /= max(dist, 1e-4);
float sc = 1./uLay.x;
vec3 dWx = dFdx(vW), dWy = dFdy(vW);
float px = max(length(dWx), length(dWy))*sc;
float lod = max(0., log2(max(px*uLay.y, 1e-6)) - .5);
vec3 nz3 = texture2D(uNoise, vW.xz*.07 + vW.y*.05).rgb;
float fine = texture2D(uNoise, (vW.xy + vW.z*.7)*.45).b;

// the direction across the leaves, on the surface
vec3 gradL = vGrad - gN*dot(vGrad, gN);
float gl = length(gradL);
vec3 Bl = gl > 1e-4 ? gradL/gl : normalize(cross(gN, vec3(.31,.52,.8)));
gl = clamp(gl, .3, 4.);
vec3 Tl = normalize(cross(Bl, gN));

// which substance
float pick = (fine - .5)*.25 + (nz3.g - .5)*.4;
float wC = smoothstep(.25, .75, vM.r + pick), wG = smoothstep(.3, .7, vM.g + pick)*(1. - wC);
vec3 fN = normalize(vFN);
vec3 bw = pow(abs(fN), vec3(5.)); bw /= bw.x + bw.y + bw.z;
int ax = bw.x > bw.y && bw.x > bw.z ? 0 : bw.y > bw.z ? 1 : 2;
vec3 P = vF*sc;
vec2 tuv = ax == 0 ? P.zy : ax == 1 ? P.xz : P.xy;
// comb cells change size from patch to patch
float csc = nz3.b > .5 ? .62 : 1.;
// along the leaves: a world coordinate that runs with them
const vec3 Tw = vec3(.62, .55, .56);
float uL = dot(vW, Tw)*sc*.8;
vec2 luv = vec2(uL, vLam*sc);

int li = int(uLay.z);
#ifndef GROWTH
if (wC > .02) { float hc = gH(tuv*csc, 1., lod + 1.); if (wC*1.3 - (1. - hc)*.2 + (hc - .5)*.6 > .62) li = 1; }
if (li == 0 && wG > .02) { float hg = gH(luv, 2., lod + 1.); if (wG + (hg - .5)*.5 > .5) li = 2; }
#endif
bool leafy = li == 0 || li == 2;
#ifndef GROWTH
if (li == 0 && gl < .25 + (fine - .5)*.2) li = 3, leafy = false;   // the broad face of a leaf
#endif
float lay = float(li);
vec3 T, B; vec2 uv0; vec2 mscale;   // uv per metre along T and B
float dom = 1.;
if (leafy) { T = Tl; B = Bl; uv0 = luv; mscale = vec2(sc*.8*dot(Tl, Tw), sc*gl); }
else {
  float k = li == 1 ? csc : 1.;
  uv0 = tuv*k; vec3 t = ax == 0 ? vec3(0,0,1) : vec3(1,0,0), b = ax == 1 ? vec3(0,0,1) : vec3(0,1,0);
  T = normalize(t*uFrame); B = normalize(b*uFrame); mscale = vec2(sc*k); dom = max(bw.x, max(bw.y, bw.z));
}
vec2 gx = dFdx(uv0), gy = dFdy(uv0);
gx = clamp(gx, -.05, .05); gy = clamp(gy, -.05, .05);
float depthM = DEPTH[li]*uLay.w;
if (li == 1) depthM *= .35 + .9*smoothstep(.3, 1., vM.r)*(.5 + nz3.r);

float fade = (1. - smoothstep(${GUT.reliefNearM.toFixed(1)}, ${GUT.reliefFarM.toFixed(1)}, dist))*step(.5, uRelief.x)*smoothstep(.4, .75, dom);
float D = depthM*fade, hgt = .5, shade = 1.;
vec2 uv = uv0;
if (D > 1e-4) {
  float vz = max(dot(Vw, gN), .25);
  vec2 dir = -vec2(dot(Vw, T), dot(Vw, B))/vz*D*mscale;
  float n = clamp(mix(uRelief.x, 6., dot(Vw, gN)), 4., 28.);
  float st = 1./n, z = 0., h = 1. - gH(uv0, lay, lod), pz = 0., ph = h;
  for (int i = 0; i < 28; i++) {
    if (float(i) >= n) break;
    h = 1. - gH(uv0 + dir*z, lay, lod);
    if (z >= h) break;
    pz = z; ph = h; z += st;
  }
  float a = h - z, b = ph - pz; z = mix(z, pz, clamp(a/min(a - b, -1e-4), 0., 1.));
  uv = uv0 + dir*z; hgt = 1. - z;
  if (uRelief.y > .5 && uTorch.w > 0.) {
    vec3 Lw = uTorch.xyz - vW; vec3 L = Lw/max(length(Lw), 1e-3); float lz = dot(L, gN);
    if (lz > .02) {
      vec2 ld = vec2(dot(L, T), dot(L, B))/max(lz, .15)*D*z*mscale; float occ = 0.;
      for (int i = 1; i <= 6; i++) { float t = float(i)/6.; occ = max(occ, (gH(uv + ld*t, lay, lod + .5) - (hgt + z*t))*(1. - t*.5)); }
      shade = 1. - saturate(occ*5.)*.75*fade;
    }
  }
}
vec3 alb = textureGrad(tRA, vec3(uv, lay), gx, gy).rgb, m = textureGrad(tRB, vec3(uv, lay), gx, gy).rgb;
vec2 tn = m.xy*2. - 1.; float H = m.b;
vec3 pert = T*tn.x + B*tn.y;
#ifndef LEAN
if (!leafy && dom < .9) { // blend in the runner-up projection
  int bx = ax == 0 ? (bw.y > bw.z ? 1 : 2) : ax == 1 ? (bw.x > bw.z ? 0 : 2) : (bw.x > bw.y ? 0 : 1);
  float k = (li == 1 ? csc : 1.), w2 = bw[bx]/(bw[bx] + bw[ax]);
  vec2 u2 = (bx == 0 ? P.zy : bx == 1 ? P.xz : P.xy)*k;
  vec3 c2 = textureLod(tRA, vec3(u2, lay), lod).rgb, m2 = textureLod(tRB, vec3(u2, lay), lod).rgb; vec2 t2 = m2.xy*2. - 1.;
  vec3 o2 = (bx == 0 ? vec3(0., t2.y, t2.x) : bx == 1 ? vec3(t2.x, 0., t2.y) : vec3(t2.x, t2.y, 0.))*uFrame;
  alb = mix(alb, c2, w2); pert = mix(pert, o2, w2); H = mix(H, m2.b, w2);
}
{ float near = 1. - smoothstep(1., 5., dist);
  if (near > 0.) { vec3 m3 = textureGrad(tRB, vec3(uv*4.3 + .31, 3.), gx*4.3, gy*4.3).rgb; vec2 t3 = m3.xy*2. - 1.; pert += (T*t3.x + B*t3.y)*.35*near; } }
#endif
pert -= gN*dot(pert, gN);
vec3 wN = normalize(gN + pert*1.1);
`;

const COLOR = `
float macro = nz3.r;
alb *= uRockTint*uRockK.x*(.75 + .5*macro);
// packets of leaves differ in tone, in a repeating order
if (li == 0) { float pk = floor(vLam/3.); float hsh = fract(sin(pk*12.9898)*43758.5453); alb *= mix(vec3(.88,.9,.95), vec3(1.1,1.03,.97), hsh); }
float cav = saturate(1. - vM.b);
alb *= mix(vec3(1.), vec3(.85, .7, .65), cav*.5);
float wet = smoothstep(.55, .75, texture2D(uNoise, vW.xz*.11 + vW.y*.03 + 3.1).g)*(li == 2 ? .8 : .2)*(1. - H*.5);
diffuseColor.rgb = alb*(1. - wet*.3);`;
const ROUGH = `float roughnessFactor = clamp(ROUGH[li] - (H - .5)*.25 + (fine - .5)*.2 - wet*.25, .15, 1.);`;
const METAL = `float metalnessFactor = METAL[li]*smoothstep(.3, .8, H);`;
const NORMAL = `normal = normalize((viewMatrix*vec4(wN, 0.)).xyz);`;
const PRE = `
float aoT = mix(li == 1 ? .15 : .35, 1., smoothstep(0., .75, H));
gMicro = mix(1., aoT, li == 1 ? .75 : .5);
#if NUM_SPOT_LIGHTS > 0
{ IncidentLight pl; getSpotLightInfo(spotLights[0], -vViewPosition, pl); gShA = vec4(pl.direction, shade); }
#endif
gScatter = vec3(1., .4, .3); gWrap = li == 2 ? .3 : 0.; gThrough = 0.; gScatterN = nonPerturbedNormal;`;
const LIGHT = `
// live lamps other than the torch (laser strikes, shocks) are held back so the dark keeps its contrast
#if NUM_POINT_LIGHTS > 0
{ float hot = 0.;
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) { IncidentLight pl; getPointLightInfo(pointLights[i], -vViewPosition, pl); hot += max(pl.color.r - pl.color.g*1.8, 0.); }
  float k = 1./(1. + hot*${GUT.flashRolloff.toFixed(2)});
  reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k; reflectedLight.indirectDiffuse *= mix(1., k, .8); }
#endif
{ float o = aoT*mix(.45, 1., vM.b)*mix(.6, 1., vM.a);
  reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o*o;
  if (uTorch.w > 0.) { vec3 tl = uTorch.xyz - vW; float d2 = dot(tl, tl);
    reflectedLight.indirectDiffuse += material.diffuseContribution*uTorchC*(.5 + .5*dot(wN, tl*inversesqrt(d2 + 1e-4)))/(6. + d2)*o; } }
{
  float flow = .5 + .5*sin(vLam*.45 - uTime*(1.1 + uGut.x*3.));
  float seam = smoothstep(.25, .03, H);
  float patchy = smoothstep(.6, .85, nz3.g*.6 + texture2D(uNoise, vW.zy*.05 + vW.x*.04).r*.6);
  float deep = smoothstep(.2, .8, vDeep);
  totalEmissiveRadiance += uGlowC*seam*(patchy*.4 + deep)*uRockK.y*(.4 + .6*flow)*(.3 + cav);
  if (uGut.x > .001) { // a surge races along chosen seams
    float pickS = step(.6, fract(sin(floor(vLam*2.5)*78.233)*43758.5453));
    totalEmissiveRadiance += uVein*seam*(.25 + pickS)*uGut.x*(.1 + 1.6*flow*flow*flow)*uRockK.w;
  }
  if (uSonar.w > 0.) {
    float sd = length(vW - uSonar.xyz) - uSonar.w, ring = exp(-sd*sd*1.5), wake = sd < 0. ? exp(sd*.12) : 0.;
    float grid = 1. - smoothstep(0., .06, abs(fract(vLam*1.5) - .5) - .44);
    float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.);
    totalEmissiveRadiance += vec3(.2,.8,1.)*(ring*.5 + wake*(.006 + grid*.09 + rim*.08*(.4 + H)))*uGut.w;
  }
}`;

// o: { growth, layer, tile, relief }
export function rockMaterial(tx, o = {}) {
  noiseTexture();
  const lean = hub.level < 2 || !!o.lean, m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const defs = '\n' + (lean ? '#define LEAN\n' : '') + (o.growth ? '#define GROWTH\n' : '');
  // the prefix tells the render checks that this surface carves relief
  patch(m, `richsrc|alienrock${lean ? 'l' : ''}${o.growth ? 'g' : ''}`, {
    alpha: true, rim: false, scatter: true,
    uniforms: { ...GU, tRA: { value: tx.a }, tRB: { value: tx.b }, uLay: { value: new THREE.Vector4(o.tile || GUT.tileM, tx.size, o.layer || 0, o.relief ?? 1) } },
    vhead: defs + VH, vbegin: VB, fhead: defs + FH, map: MAP, color: COLOR, roughAll: ROUGH, metal: METAL, normal: NORMAL, pre: PRE, light: LIGHT,
    out: 'if (!(outgoingLight.r >= 0. && outgoingLight.g >= 0. && outgoingLight.b >= 0.)) outgoingLight = vec3(0.);',
  });
  return m;
}

export function setFrame(tilt) {
  const y = new THREE.Vector3(...tilt).normalize(), x = new THREE.Vector3(1, 0, 0.3).cross(y).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  GU.uFrame.value.set(x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z);
}
export { U };
