// The substance of Rorschach: layered carbon, comb and fossil gut, projected in world space and carved by parallax.
import * as THREE from '../three.js';
import { image, cfg } from '../assets.js';
import { patch, U, noiseTexture } from '../materials.js';
import { hub } from '../core/hub.js';
import { GUT } from './tuning.js';

export const LAYERS = 4; // baklava, comb, gut, crust

async function array(file, size, srgb) {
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
  return shared ||= Promise.all([array('alien/rock_a.webp', size, true), array('alien/rock_b.webp', size, false)]).then(([a, b]) => ({ a, b, size })).catch(e => { shared = null; throw e; });
}

// Shared by every surface of the current site.
export const GU = {
  uFrame: { value: new THREE.Matrix3() }, uGlowC: { value: new THREE.Color(1, 0.4, 0.2) }, uRockTint: { value: new THREE.Color(1, 1, 1) },
  uRockK: { value: new THREE.Vector4(1, 1, 0, 1) },   // albedo gain, ember glow, helix site, comfort
  uTorch: { value: new THREE.Vector4() }, uTorchC: { value: new THREE.Color() },
};

const VH = `
attribute vec4 aM; attribute float aTan; varying vec4 vM; varying float vDeep; uniform vec4 uGut; uniform mat3 uFrame; varying vec3 vF; varying vec3 vFN;`;
const VB = `
vM = aM; vDeep = aTan;
vec3 gP = position, gN = normal;
#ifdef USE_INSTANCING
gP = (instanceMatrix*vec4(position,1.)).xyz; gN = mat3(instanceMatrix)*normal;
#endif
gP = (modelMatrix*vec4(gP,1.)).xyz; gN = normalize(mat3(modelMatrix)*gN);
vF = uFrame*gP; vFN = uFrame*gN;
#ifdef GROWTH
{ float w = sin(dot(gP, vec3(.35,.2,.45)) - uTime*1.1); transformed += normal*w*.01*uGut.y; }
#else
{ // slow peristalsis, and a tremor in a surge
  float w = sin(dot(position, vec3(.35,.2,.45)) - uTime*1.1)*.5 + .5;
  transformed += normal*((w*w - .3)*${GUT.breathM.toFixed(3)}*uGut.y*(.4 + aM.g) + sin(uTime*9. + position.x*2.)*uGut.x*.02); }
#endif`;

const FH = `
precision highp sampler2DArray;
uniform sampler2DArray tRA, tRB; uniform mat3 uFrame; uniform vec4 uRelief, uGut, uSonar, uRockK, uTorch, uLay;
uniform vec3 uVein, uGlowC, uRockTint, uTorchC; varying vec4 vM; varying float vDeep; varying vec3 vF; varying vec3 vFN;
const vec4 DEPTH = vec4(.16, .2, .13, .12);   // metres of relief per layer
const vec4 ROUGH = vec4(.52, .62, .5, .45);
const vec4 METAL = vec4(.35, .05, .1, .3);
float gH(vec2 uv, float l, float lod){ return textureLod(tRB, vec3(uv, l), lod).b; }
`;

// One projection. Returns colour; writes height and the perturbed normal.
const MAP = `
vec3 fN = normalize(vFN);
vec3 Vw = cameraPosition - vW; float dist = length(Vw); Vw /= max(dist, 1e-4);
vec3 fV = uFrame*Vw;
float sc = 1./uLay.x;
vec3 P = vF*sc;
vec3 dPx = dFdx(P), dPy = dFdy(P);
float px = max(length(dPx), length(dPy));
float lod = max(0., log2(max(px*uLay.y, 1e-6)) - .5);
vec3 nz3 = texture2D(uNoise, vW.xz*.07 + vW.y*.05).rgb;
float fine = texture2D(uNoise, (vW.xy + vW.z*.7)*.45).b;

// which substance
float pick = (fine - .5)*.5 + (nz3.g - .5)*.4;
float wC = smoothstep(.4, .6, vM.r + pick), wG = smoothstep(.4, .6, vM.g + pick)*(1. - wC);
float lay = wC > .5 ? 1. : wG > .5 ? 2. : uLay.z;
#ifdef GROWTH
lay = uLay.z;
#endif
int li = int(lay);
float depthM = DEPTH[li]*uLay.w;

vec3 bw = pow(abs(fN), vec3(6.)); bw /= bw.x + bw.y + bw.z;
int ax = bw.x > bw.y && bw.x > bw.z ? 0 : bw.y > bw.z ? 1 : 2;
vec3 sg = vec3(fN.x < 0. ? -1. : 1., fN.y < 0. ? -1. : 1., fN.z < 0. ? -1. : 1.);

// parallax along the dominant projection
vec3 Q = P; float hgt = .5, shade = 1.;
float fade = (1. - smoothstep(${GUT.reliefNearM.toFixed(1)}, ${GUT.reliefFarM.toFixed(1)}, dist))*step(.5, uRelief.x);
vec2 uv0 = ax == 0 ? P.zy : ax == 1 ? P.xz : P.xy;
vec3 Tv = ax == 0 ? vec3(0,0,1) : vec3(1,0,0), Bv = ax == 1 ? vec3(0,0,1) : vec3(0,1,0);
float D = depthM*sc*fade;
vec2 off = vec2(0.);
if (D > 1e-4) {
  float vz = max(dot(fV, fN), .22);
  vec2 dir = -vec2(dot(fV, Tv), dot(fV, Bv))/vz*D;
  float n = clamp(mix(uRelief.x, 6., dot(fV, fN)), 4., 32.);
  float st = 1./n, z = 0., h = 1. - gH(uv0, lay, lod), pz = 0., ph = h;
  float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  z = st*jit*.7;
  for (int i = 0; i < 32; i++) {
    if (float(i) >= n) break;
    h = 1. - gH(uv0 + dir*z, lay, lod);
    if (z >= h) break;
    pz = z; ph = h; z += st;
  }
  float a = h - z, b = ph - pz; float k = clamp(a/min(a - b, -1e-4), 0., 1.);
  z = mix(z, pz, k); off = dir*z; hgt = 1. - z;
  Q += (Tv*off.x + Bv*off.y);
  // the torch throws shadows inside the relief
  if (uRelief.y > .5 && uTorch.w > 0.) {
    vec3 Lw = uTorch.xyz - vW; float ll = length(Lw); vec3 fL = uFrame*(Lw/max(ll, 1e-3));
    float lz = dot(fL, fN);
    if (lz > .02) {
      vec2 ld = vec2(dot(fL, Tv), dot(fL, Bv))/max(lz, .15)*D*z; float occ = 0.;
      for (int i = 1; i <= 8; i++) { float t = float(i)/8.; float hh = gH(uv0 + off + ld*t, lay, lod + .5); occ = max(occ, (hh - (hgt + z*t))*(1. - t*.5)); }
      shade = 1. - saturate(occ*6.)*.8*fade;
    }
  }
}

vec3 alb = vec3(0.), pn = vec3(0.); float H = 0., wsum = 0.;
for (int i = 0; i < 3; i++) {
  float w = bw[i];
  #ifdef LEAN
  if (i != ax) continue; w = 1.;
  #else
  if (w < .03) continue;
  #endif
  vec2 uv = i == 0 ? Q.zy : i == 1 ? Q.xz : Q.xy, gx = i == 0 ? dPx.zy : i == 1 ? dPx.xz : dPx.xy, gy = i == 0 ? dPy.zy : i == 1 ? dPy.xz : dPy.xy;
  vec3 c = textureGrad(tRA, vec3(uv, lay), gx, gy).rgb, m = textureGrad(tRB, vec3(uv, lay), gx, gy).rgb;
  vec2 t = (m.xy*2. - 1.);
  #ifndef LEAN
  // finer grain up close
  float near = 1. - smoothstep(1.5, 6., dist);
  if (near > 0.) { vec3 m2 = textureGrad(tRB, vec3(uv*3.7 + .31, lay == 1. ? 3. : lay), gx*3.7, gy*3.7).rgb; t += (m2.xy*2. - 1.)*.45*near; c *= 1. + (m2.b - .5)*.5*near; }
  #endif
  vec3 o = i == 0 ? vec3(0., t.y, t.x) : i == 1 ? vec3(t.x, 0., t.y) : vec3(t.x, t.y, 0.);
  w *= .3 + m.b;
  alb += c*w; pn += o*w; H += m.b*w; wsum += w;
}
alb /= wsum; pn /= wsum; H /= wsum;
vec3 pN = normalize(fN + pn*1.1);
vec3 wN = normalize(pN*uFrame);
`;

const COLOR = `
// broad drift of value and warmth, soot in the hollows, a paler bloom on what faces up
float macro = nz3.r;
alb *= uRockTint*uRockK.x*(.65 + .7*macro);
alb *= mix(vec3(1.08, .97, .92), vec3(.92, 1., 1.08), nz3.b);
float cav = saturate(1. - vM.b);
alb *= mix(vec3(1.), vec3(.8, .62, .55), cav*.6);
float wet = smoothstep(.55, .75, texture2D(uNoise, vW.xz*.11 + vW.y*.03 + 3.1).g)*(.4 + .6*wG)*(1. - H*.5);
diffuseColor.rgb = alb*(1. - wet*.35);`;
const ROUGH = `float roughnessFactor = clamp(ROUGH[li] + (H - .5)*-.25 + (fine - .5)*.25 - wet*.3, .12, 1.);`;
const METAL = `float metalnessFactor = METAL[li]*smoothstep(.3, .8, H)*(.5 + macro);`;
const NORMAL = `normal = normalize((viewMatrix*vec4(wN, 0.)).xyz);`;
const PRE = `
float aoT = mix(.35, 1., smoothstep(0., .7, H));
gMicro = mix(1., aoT, .5);
#if NUM_SPOT_LIGHTS > 0
{ IncidentLight pl; getSpotLightInfo(spotLights[0], -vViewPosition, pl); gShA = vec4(pl.direction, shade); }
#endif
gScatter = vec3(1., .4, .3); gWrap = .3*wG; gThrough = 0.; gScatterN = nonPerturbedNormal;`;
const LIGHT = `
{ float o = aoT*mix(.45, 1., vM.b)*mix(.6, 1., vM.a);
  reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o*o;
  // light the torch throws back off the walls around it
  if (uTorch.w > 0.) { vec3 tl = uTorch.xyz - vW; float d2 = dot(tl, tl);
    reflectedLight.indirectDiffuse += material.diffuseContribution*uTorchC*(.5 + .5*dot(wN, tl*inversesqrt(d2 + 1e-4)))/(6. + d2)*o; } }
{
  float flow = .5 + .5*sin(dot(vW, vec3(.35,.2,.45)) - uTime*(1.1 + uGut.x*3.));
  float seam = smoothstep(.32, .05, H);
  // embers smoulder in the deepest seams, in patches
  float patchy = smoothstep(.55, .8, nz3.g*.6 + texture2D(uNoise, vW.zy*.05 + vW.x*.04).r*.6);
  float deep = smoothstep(.15, .8, vDeep);
  totalEmissiveRadiance += uGlowC*seam*(patchy*.5 + deep*1.2)*uRockK.y*(.4 + .6*flow)*(.3 + cav);
  // a surge runs through every seam
  if (uGut.x > .001) {
    float vein = 1. - smoothstep(0., .03, abs(texture2D(uNoise, vW.xz*.11 + vW.y*.07).r - .5));
    totalEmissiveRadiance += uVein*(seam*.8 + vein*.8)*uGut.x*(.3 + 1.6*flow*flow)*uRockK.w;
  }
  if (uSonar.w > 0.) {
    float sd = length(vW - uSonar.xyz) - uSonar.w, ring = exp(-sd*sd*1.5), wake = sd < 0. ? exp(sd*.12) : 0.;
    float grid = 1. - smoothstep(0., .06, abs(fract(vW.y*2.) - .5) - .44);
    float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.);
    totalEmissiveRadiance += vec3(.2,.8,1.)*(ring*.7 + wake*(.02 + grid*.14 + rim*.25*(.4 + H)))*uGut.w;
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
