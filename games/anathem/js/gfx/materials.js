// Physically based surfaces for the kit, built on three's standard material.
// Adds packed normal+roughness maps, silhouette parallax occlusion, triplanar
// rock, micro-bevels, edge wear, weathering and imperfections, settled snow,
// wetness, wind, baked lamp light, bounced and rim light, light scattered under
// the surface, and height fog lit by the sun.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { DEPTH } from '../../core/relief.js';
import { RELIEF } from '../../core/device.js';
import { RELIEF_VERT, RELIEF_VMAIN, RELIEF_FRAG } from './relief.js';

export const G = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFog: { value: new THREE.Vector4(0.002, 0.02, 0, 1) }, // density, height falloff, base, max
  uFogCol: { value: new THREE.Color(0.5, 0.6, 0.7) }, uFogSun: { value: new THREE.Color(1, 0.8, 0.6) },
  uSnow: { value: 0 }, uWet: { value: 0 }, uWind: { value: 1 }, uNoise: { value: null }, uBake: { value: 1 }, uGlow: { value: 1 }, uLit: { value: 1 },
  uAmb: { value: new THREE.Color(0, 0, 0) }, uFill: { value: new THREE.Color(0, 0, 0) },
  uWear: { value: null }, uStreak: { value: null },
  uAge: { value: new THREE.Vector4(1, 1, 1, 0) }, // weathering, moss, floor height, indoors
  uBounce: { value: new THREE.Color(0, 0, 0) }, uBounceDir: { value: new THREE.Vector3(0, -1, 0) }, uRim: { value: new THREE.Color(0, 0, 0) },
  uReliefK: { value: 1 },
  tContact: { value: null }, uContact: { value: new THREE.Vector3() }, // map scale, floor height, strength
};

export const FOG = `
uniform vec4 uFog; uniform vec3 uFogCol; uniform vec3 uFogSun; uniform vec3 uSunDir;
vec3 applyFog(vec3 c, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 v = d / max(L, 1e-4);
  float h = max(cameraPosition.y - uFog.z, 0.); float k = uFog.y;
  float fh = exp(-h * k); float dy = d.y * k;
  float amt = uFog.x * fh * (abs(dy) > 1e-3 ? (1. - exp(-dy)) / dy : 1.) * L;
  float f = min(1. - exp(-max(amt, 0.)), uFog.w);
  float s = pow(max(dot(v, uSunDir), 0.), 6.);
  return mix(c, uFogCol + uFogSun * s, f);
}`;

const SCANNED = new Set(['ashlar', 'block', 'flag', 'cobble', 'marble', 'mosaic', 'grass', 'forest', 'dirt', 'sand', 'snow', 'rock', 'basalt', 'rubble',
  'planks', 'wood', 'slate', 'tiles', 'asphalt', 'brick', 'rust', 'concrete', 'plaster', 'bark', 'cloth', 'gravel', 'panel', 'wall']);
const TRI = new Set(['rock', 'basalt', 'rubble', 'gravel', 'bark']);
const TRISCALE = { rock: 0.22, basalt: 0.4, rubble: 0.35, gravel: 0.3, bark: 0.7 };
// per-material tweaks: roughness scale, normal strength, tint
const TUNE = { marble: [0.7, 0.6], flag: [0.85, 1], cobble: [0.9, 1.2], mosaic: [0.6, 0.8], wood: [0.8, 0.8], ashlar: [1, 1.1], block: [1, 1.2], cloth: [1, 0.6], planks: [0.9, 1] };
// How each family of surfaces ages: [weathering, edge wear, imperfections, moss]
const FAMILY = { stone: [1, 1, 0.5, 1], fine: [0.35, 0.6, 0.6, 0.2], wood: [0.6, 1, 0.9, 0.3], earth: [0.5, 0.3, 0.2, 0.6], built: [1, 0.9, 0.7, 0.4], soft: [0.25, 0, 0.15, 0], metal: [0.7, 1, 1, 0], paint: [0.6, 1, 1, 0.1] };
const OF = { marble: 'fine', mosaic: 'fine', planks: 'wood', wood: 'wood', grass: 'earth', forest: 'earth', dirt: 'earth', sand: 'earth', snow: 'soft', gravel: 'earth', bark: 'earth', rubble: 'earth',
  asphalt: 'built', concrete: 'built', panel: 'built', rust: 'built', plaster: 'built', cloth: 'soft' };
// Panel joints cut into broad, plain surfaces.
const SEAMED = { concrete: '2.4, 1.6', marble: '1.5, 1.0', rust: '1.2, 2.4' };
// Light that travels under the surface: tint and reach.
const SCATTER = { marble: [1, 0.75, 0.55, 0.5], snow: [0.55, 0.75, 1, 0.7], cloth: [1, 0.8, 0.7, 0.35], ice: [0.4, 0.75, 1, 0.9], grass: [0.8, 1, 0.4, 0.25], sand: [1, 0.8, 0.6, 0.15] };
// Mean colour of ground surfaces, for the light they throw back.
export const ALBEDO = { grass: 0x5a6a30, forest: 0x5a5030, dirt: 0x806048, sand: 0xb09870, snow: 0xd0d8e0, cobble: 0x807868, flag: 0x707070, rubble: 0x707070, gravel: 0x707070, planks: 0x6a4a30, marble: 0xa09888, mosaic: 0x806050, concrete: 0x707070, panel: 0x606870 };

let quality = { detail: 1, relief: 3 };
const mats = new Map();
export function resetMaterials(q) { quality = q; for (const m of mats.values()) m.then?.(x => x.dispose()); mats.clear(); }
export const shaped = name => !!quality.detail && (SCANNED.has(name) || ['metal', 'iron', 'brass', 'plain', 'ice'].includes(name));

const AGE = `
uniform sampler2D uWear, uStreak; uniform vec4 uAge, uFam, uSss;
// One projection serves for masks that have no fixed direction.
vec2 maskUv(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > .7 ? p.xz : vec2(a.x > a.z ? p.z : p.x, p.y); }
`;

// Shared patch. opts: {packed, tri, leaf, ground, glow, lit, snow}
export function patch(mat, key, o = {}) {
  const tier = quality.detail ? RELIEF[quality.relief || 0] : null, pom = o.pom && tier, shp = o.shaped && quality.detail, age = o.age && quality.detail;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, o.uniforms || {});
    const defs = Object.entries({ PACKED: o.packed, TRI: o.tri, LEAF: o.leaf, GROUND: o.ground, BAKED: o.baked, GLOWM: o.glow, LITM: o.lit, SNOWY: o.snow, MACRO: o.macro, DETAIL: quality.detail,
      PLATE: o.plate, SHAPED: shp, POM: pom, CLIP: pom && shp && tier.clip, AGE: age, RICH: age && quality.relief > 1, METAL: o.metal, PAINT: o.paint, SEAMS: o.seams && shp })
      .filter(([, v]) => v).map(([k]) => `#define ${k}\n`).join('') + (o.defs || '') +
      (pom || shp ? `#define MAXSTEPS ${tier?.steps || 1}\n#define REFINE ${tier?.refine || 0}\n#define SHADESTEPS ${tier?.shade || 0}\n#define BEVEL .018\n` : '');
    sh.vertexShader = defs + `varying vec3 vW; varying vec3 vWN; uniform float uTime; uniform float uWind;
      #ifdef BAKED
      attribute vec3 bake; varying vec3 vBake;
      #endif
      #ifdef SHAPED
      ${RELIEF_VERT}
      #endif
      ${o.vhead || ''}\n` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      ${o.vbegin || ''}
      #ifdef BAKED
      vBake = bake;
      #endif
      #ifdef SHAPED
      ${RELIEF_VMAIN}
      #endif
      #ifdef LEAF
      { vec4 w0 = modelMatrix * vec4(transformed, 1.); float ph = w0.x * .31 + w0.z * .23;
        float a = (.04 + .02 * clamp(w0.y, 0., 8.)) * uWind * ${o.sway ?? '1.0'};
        transformed.x += sin(uTime * 1.7 + ph) * a + sin(uTime * 4.1 + w0.y * 3. + ph) * a * .25;
        transformed.z += cos(uTime * 1.3 + ph * 1.3) * a * .7; }
      #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 wp = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz;
        #ifdef USE_SKINNING
        vWN = normalize(mat3(modelMatrix) * objectNormal);
        #else
        vWN = normalize(mat3(modelMatrix) * normal);
        #endif
      }`);
    const lookup = o.ground ? `uniform sampler2D tH, tHb; float gMixH; vec2 gRatio;
      float groundH(vec2 uv, float l) { float a = textureLod(tH, uv, l).r; if (gMixH < .02) return a; float b = textureLod(tHb, uv * gRatio, l).r; return mix(a, b, gMixH); }
      #define RELIEF_AT(uv, l) groundH(uv, l)` : pom ? `uniform sampler2D tH;\n#define RELIEF_AT(uv, l) textureLod(tH, uv, l).r` : `#define RELIEF_AT(uv, l) 1.`;
    sh.fragmentShader = defs + `varying vec3 vW; varying vec3 vWN; uniform float uTime; uniform float uSnow; uniform float uWet; uniform sampler2D uNoise;
      uniform float uBake; uniform float uGlow; uniform float uLit; uniform vec3 uSunCol; uniform vec3 uAmb; uniform float uTri;
      uniform vec3 uBounce, uBounceDir, uRim;
      uniform sampler2D tContact; uniform vec3 uContact;
      #ifdef BAKED
      varying vec3 vBake;
      #endif
      #ifdef GROUND
      uniform sampler2D tB; uniform sampler2D tBn; uniform vec4 uGround; uniform vec3 uTintB; varying float vMix;
      #endif
      ${FOG}
      ${o.fhead || ''}
      vec3 gN; float gR = 1.; float gAO = 1.; float gMetal = -1.; vec4 gSss = vec4(0.);
      #if defined(POM) || defined(SHAPED)
      ${lookup}
      ${RELIEF_FRAG}
      #else
      float gEdge = 60.; vec3 gBevel = vec3(0.); float gShade = 1.; float gCav = 1.; float gH = 1.;
      #endif
      #ifdef AGE
      ${AGE}
      #endif
      \n` + sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      void RE_Direct_Scatter(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight out_) {
        RE_Direct_Physical(L, P, N, V, CN, M, out_);
        #ifdef DETAIL
        if (gSss.a > 0.) { // light entering beside the terminator and leaving through thin parts
          float nl = dot(N, L.direction), w = gSss.a;
          float wrap = max(0., (nl + w) / (1. + w) - max(nl, 0.));
          float thru = ${quality.relief > 1 ? 'pow(saturate(dot(V, -normalize(L.direction + N * .4))), 4.) * w' : '0.'};
          out_.directDiffuse += L.color * M.diffuseColor * gSss.rgb * (wrap + thru * .6) * RECIPROCAL_PI;
        }
        #endif
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Scatter`)
      .replace('#include <map_fragment>', `
      vec3 wn = normalize(vWN);
      vec3 toP = vW - cameraPosition; float camD = length(toP); vec3 vdir = toP / max(camD, 1e-4);
      #if defined(POM) || defined(SHAPED)
      frame(dFdx(vW), dFdy(vW));
      float facing = -dot(vdir, wn);
      #endif
      #ifdef SHAPED
      shape(wn, vdir + wn * facing);
      #endif
      #ifdef POM
      float rD = uRelief.x * uReliefK, rK = (1. - smoothstep(uRelief.y * .55, uRelief.y, camD));
      #ifdef SHAPED
      rD = min(rD, vSurf.x);
      #endif
      rD *= rK;
      if (gLump > .5) { float cb = clamp(-dot(vdir, gBroad), 0., 1.); if (facing > .4 || (1. - sqrt(1. - cb * cb)) > rD * gBend) gBend = 0.; } // only the broad outline of a lumpy body is cut
      float rSteps = floor(mix(float(MAXSTEPS), max(4., float(MAXSTEPS) * .3), clamp(facing, 0., 1.)) * mix(.5, 1., rK) + .5);
      // keep grazing rays from smearing where nothing can be cut away
      vec3 rV = vdir;
      if (gExit > 1e8 && gBend < .05 && facing < .2) { vec3 tv = vdir + wn * facing; rV = normalize(normalize(tv + 1e-6) * .98 - wn * .2); }
      float rT = 0.; bool rGone = false;
      #endif
      #if defined(TRI)
        vec3 bw = pow(abs(wn), vec3(4.)); bw /= dot(bw, vec3(1.));
        vec3 tp = vW * uTri;
        #ifdef POM
        float tlod = max(0., log2(max(length(fwidth(tp)) * 512., 1.)) - .5);
        if (rD > .002) {
          mat2x3 J = bw.x > bw.y && bw.x > bw.z ? mat2x3(vec3(0, 0, uTri), vec3(0, uTri, 0)) : bw.y > bw.z ? mat2x3(vec3(uTri, 0, 0), vec3(0, 0, uTri)) : mat2x3(vec3(uTri, 0, 0), vec3(0, uTri, 0));
          vec2 u0 = (tp / uTri) * J; float lod = tlod;
          vec2 u1 = march(u0, J, rV, wn, rD, lod, rSteps, rT, gH, rGone);
          if (rGone) discard;
          tp = (vW + rV * rT) * uTri;
          gShade = mix(1., selfShadow(u1, gH, J, uSunDir, wn, rD, lod + 1.), uRelief.z * rK);
          gCav = mix(1., .45 + .55 * smoothstep(.1, .8, gH), uRelief.w * rK);
        }
        #endif
        vec4 tc = texture2D(map, tp.zy) * bw.x + texture2D(map, tp.xz) * bw.y + texture2D(map, tp.xy) * bw.z;
        float farK = smoothstep(25., 160., camD);
        if (farK > 0.) { vec3 tq = tp * .07; vec4 tf = texture2D(map, tq.zy) * bw.x + texture2D(map, tq.xz) * bw.y + texture2D(map, tq.xy) * bw.z;
          float strata = texture2D(uNoise, vec2(vW.x * .004 + vW.z * .004, vW.y * .02)).g; tc.rgb = mix(tc.rgb, tf.rgb * (.6 + .8 * strata), farK); tp = mix(tp, tq, step(.5, farK)); }
        diffuseColor *= tc;
        #ifdef DETAIL
        vec3 nx = texture2D(normalMap, tp.zy).xyz, ny = texture2D(normalMap, tp.xz).xyz, nz = texture2D(normalMap, tp.xy).xyz;
        gR = dot(vec3(nx.z, ny.z, nz.z), bw);
        vec3 pert = vec3(0., nx.y - .5, nx.x - .5) * bw.x + vec3(ny.x - .5, 0., ny.y - .5) * bw.y + vec3(nz.x - .5, nz.y - .5, 0.) * bw.z;
        gN = normalize(wn + pert * 2.2);
        #else
        gN = wn; gR = .9;
        #endif
      #elif defined(GROUND)
        vec2 guv = vW.xz * uGround.x, buv = vW.xz * uGround.y;
        vec2 gdx = dFdx(guv), gdy = dFdy(guv);
        float nz1 = texture2D(uNoise, vW.xz * .013).r, nz2 = texture2D(uNoise, vW.xz * .071).g;
        float gm0 = vMix + (nz2 - .5) * .7;
        #ifdef POM
        gMixH = smoothstep(.3, .7, gm0); gRatio = vec2(uGround.y / uGround.x);
        rD *= mix(1., uGround.z, gMixH);
        if (rD > .002) {
          mat2x3 J = mat2x3(vec3(uGround.x, 0, 0), vec3(0, 0, uGround.x));
          float lod = max(0., log2(max(max(length(gdx), length(gdy)) * 384., 1.)) - 1.);
          vec2 u1 = march(guv, J, rV, wn, rD, lod, rSteps, rT, gH, rGone);
          gShade = mix(1., selfShadow(u1, gH, J, uSunDir, wn, rD, lod + 1.), uRelief.z * rK);
          gCav = mix(1., .5 + .5 * smoothstep(.1, .8, gH), uRelief.w * rK);
          guv = u1; buv = u1 * gRatio;
          if (gMixH > .02 && gMixH < .98) gm0 += (textureLod(tHb, buv, lod).r - textureLod(tH, guv, lod).r) * .5 * rK;
        }
        #endif
        vec3 ca = textureGrad(map, guv, gdx, gdy).rgb;
        #ifdef DETAIL
        vec3 ca2 = textureGrad(map, guv * .23 + .37, gdx * .23, gdy * .23).rgb; ca = mix(ca, ca2, .12 + .63 * smoothstep(8., 60., camD));
        #endif
        vec2 rk = vec2(uGround.y / uGround.x);
        vec3 cb = textureGrad(tB, buv, gdx * rk, gdy * rk).rgb * uTintB;
        float gm = smoothstep(.35, .65, gm0 + (ca.g - cb.g) * .6);
        diffuseColor.rgb = mix(ca * diffuse, cb, gm) * (.72 + .56 * nz1);
        #ifdef DETAIL
        vec3 na = textureGrad(normalMap, guv, gdx, gdy).xyz, nb = textureGrad(tBn, buv, gdx * rk, gdy * rk).xyz; vec3 nn = mix(na, nb, gm);
        gR = nn.z; gN = normalize(wn + vec3(nn.x - .5, 0., .5 - nn.y) * 1.8);
        #else
        gN = wn; gR = .9;
        #endif
      #elif (defined(PACKED) || defined(PLATE)) && defined(DETAIL)
        #ifdef PLATE
        // plates are laid out in world space, so that smooth and flat parts share one scale
        vec3 pa = abs(wn); vec2 suv = (pa.y > max(pa.x, pa.z) ? vW.xz : pa.x > pa.z ? vW.zy : vW.xy) * .5;
        #else
        vec2 suv = vMapUv;
        #endif
        vec2 sdx = dFdx(suv), sdy = dFdy(suv);
        #ifdef POM
        if (rD > .002) {
          mat2x3 J = mat2x3(fR1 * sdx.x + fR2 * sdy.x, fR1 * sdx.y + fR2 * sdy.y);
          float lod = max(0., log2(max(max(length(sdx), length(sdy)) * 512., 1.)) - 1.);
          suv = march(suv, J, rV, wn, rD, lod, rSteps, rT, gH, rGone);
          if (rGone) discard;
          gShade = mix(1., selfShadow(suv, gH, J, uSunDir, wn, rD, lod + 1.), uRelief.z * rK);
          gCav = mix(1., .45 + .55 * smoothstep(.1, .8, gH), uRelief.w * rK);
        }
        #endif
        vec3 nn = textureGrad(normalMap, suv, sdx, sdy).xyz; gR = nn.z; gN = vec3((nn.xy - .5) * 2. * normalScale, 0.); gN.z = sqrt(max(0., 1. - dot(gN.xy, gN.xy)));
        #ifdef PLATE
        { vec3 a = abs(wn); vec3 pw = a.y > max(a.x, a.z) ? vec3(gN.x, 0., gN.y) : a.x > a.z ? vec3(0., gN.y, gN.x) : vec3(gN.x, gN.y, 0.);
          gN = normalize(wn + pw); float seam = smoothstep(.25, .75, gH); diffuseColor.rgb *= mix(.35, 1., seam); gCav *= mix(.5, 1., seam); }
        #else
        diffuseColor *= textureGrad(map, suv, sdx, sdy);
        #endif
      #else
        #include <map_fragment>
      #endif
      #if defined(MACRO) && defined(DETAIL)
        float mac = texture2D(uNoise, vW.xz * .05 + vW.y * .037).r; diffuseColor.rgb *= .82 + .36 * mac;
      #endif
      ${o.fmap || ''}`)
      .replace('#include <color_fragment>', `#if defined(USE_COLOR_ALPHA)
        diffuseColor.rgb *= vColor.rgb; gAO = vColor.a;
        #elif defined(USE_COLOR)
        diffuseColor.rgb *= vColor.rgb;
        #endif
        ${o.fcolor || ''}
        #ifdef AGE
        gSss = uSss;
        {
          vec2 mu = maskUv(vW, wn); float near = 1. - smoothstep(15., 45., camD);
          vec3 wr = texture2D(uWear, mu * .43).rgb; vec3 st = texture2D(uStreak, mu * vec2(.21, .13)).rgb; float blot = texture2D(uNoise, mu * .37 + .5).g;
          float ageK = uAge.x * uFam.x, side = 1. - smoothstep(.5, .85, abs(wn.y)), up = smoothstep(.6, .95, wn.y);
          float low = 1. - smoothstep(0., 1.3 + st.b * .5 + wr.r * .6, vW.y - uAge.z);
          float hollow = 1. - gAO;
          // weathering: rising damp, rain streaks, grime in hollows, sun bleaching on top
          float grime = clamp((low * side * .5 + st.r * side * .35 * (1. - uAge.w * .6) + hollow * .7 + (1. - gCav) * .4) * ageK, 0., 1.);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.62, .58, .52), grime);
          gR = mix(gR, min(1.2, gR * 1.25 + .08), grime * .7);
          #ifdef METAL
          gMetal = metalness * (1. - grime * .6);
          #endif
          float moss = st.g * uAge.y * uFam.w * clamp(low * side * 1.1 + up * .2 + hollow + (1. - gCav), 0., 1.) * (1. - uSnow);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.07, .1, .025) * (.6 + .8 * st.b), clamp(moss, 0., .85)); gR = mix(gR, 1., moss);
          // imperfections: smudges, fine scratches, pitting
          float imp = uFam.z * near;
          gR *= 1. + (wr.r - .35) * .45 * imp;
          gR += wr.g * .25 * imp;
          diffuseColor.rgb *= 1. + (wr.g * .1 - wr.r * .08 + (blot - .5) * .08) * imp;
          #ifdef RICH
          { vec3 fine = texture2D(uWear, mu * 1.9 + .31).rgb; gR += (fine.g * .15 + fine.b * .06) * imp; diffuseColor.rgb *= 1. - fine.b * .04 * imp; }
          #endif
          // edge wear: chipped and rubbed along exposed edges
          #ifdef SHAPED
          float worn = (1. - smoothstep(0., .02 + .05 * wr.b + .03 * blot, gEdge)) * uFam.y * (.4 + .6 * smoothstep(.2, .8, wr.b * .6 + blot * .6));
          worn = clamp(worn * (.5 + .5 * uAge.x), 0., 1.) * near;
          #if defined(METAL)
          gMetal = mix(gMetal, 1., worn); gR = mix(gR, .22, worn); diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.5 + .08, vec3(1.)), worn);
          #elif defined(PAINT)
          gMetal = worn * .8; gR = mix(gR, .35, worn); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .55, .56), worn * .8);
          #else
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .03, worn * .8); gR = mix(gR, gR * .7, worn);
          #endif
          #endif
          #ifdef SEAMS
          if (vSurf.z < .5 && vSurf.x > .12) { // joints between cast panels
            vec2 sz = vec2(${o.seams || '2.4, 1.6'}), cell = abs(fract(mu / sz + .25) - .5) * sz; vec2 e = sz * .5 - cell;
            float s = (1. - smoothstep(.004, .012 + camD * .001, min(e.x, e.y))) * near;
            diffuseColor.rgb *= 1. - .4 * s; gCav *= 1. - .4 * s;
          }
          #endif
        }
        #endif
        #ifdef SNOWY
        if (uSnow > 0.) { float sn = smoothstep(.55, .8, wn.y + (texture2D(uNoise, vW.xz * .21).g - .5) * .5) * uSnow;
          #ifdef LEAF
          sn = smoothstep(.45, .75, texture2D(uNoise, vMapUv * 9.).g * .6 + diffuseColor.g * 4.) * .55 * uSnow;
          #endif
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .86, .92), sn); gR = mix(gR, .8, sn); gSss = mix(gSss, vec4(.55, .75, 1., .6), sn); }
        if (uWet > 0.) { float wt = uWet * smoothstep(.3, .9, wn.y); float pool = smoothstep(.55, .3, gH) * wt;
          diffuseColor.rgb *= 1. - .4 * wt; gR = mix(gR, .18, wt * (.5 + .5 * texture2D(uNoise, vW.xz * .08).r)); gR = mix(gR, .05, pool); }
        #endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(roughness * gR, .04, 1.); ${o.frough || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nif (gMetal >= 0.) metalnessFactor = gMetal;\n${o.fmetal || ''}`)
      .replace('#include <normal_fragment_maps>', `
        #if defined(TRI) || defined(GROUND) || (defined(PLATE) && defined(DETAIL))
        normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);
        #elif defined(PACKED) && defined(DETAIL)
        normal = normalize(tbn * gN);
        #elif defined(LEAF)
        normal = normalize(vNormal);
        #else
        ${o.fnormal || '#include <normal_fragment_maps>'}
        #endif
        #ifdef SHAPED
        normal = normalize(normal + (viewMatrix * vec4(gBevel, 0.)).xyz * .9); // micro-bevel
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef GLOWM
        totalEmissiveRadiance = diffuseColor.rgb * uGlow * 4.; diffuseColor.rgb = vec3(0.);
        #endif
        #ifdef LITM
        totalEmissiveRadiance = diffuseColor.rgb * uLit * 2.2; diffuseColor.rgb *= .15;
        #endif
        ${o.femis || ''}`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gShade;')
        .replace('( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap', quality.relief > 1 ? '( ( directLight.visible || gSss.a > 0. ) && receiveShadow ) ? getShadow( directionalShadowMap' : '$&'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.indirectDiffuse += uAmb * material.diffuseColor;
        #if !defined(GLOWM)
        { vec3 wN = inverseTransformDirection(normal, viewMatrix);
          // sunlight thrown back up off the ground
          float bk = saturate(dot(wN, uBounceDir) * .6 + .4) * (1. - .6 * smoothstep(0., 14., vW.y));
          reflectedLight.indirectDiffuse += uBounce * bk * material.diffuseColor;
          // rim of sky light around silhouettes
          float rim = pow(1. - saturate(dot(nonPerturbedNormal, geometryViewDir)), 4.);
          reflectedLight.indirectDiffuse += uRim * rim * (.35 + .65 * saturate(wN.y * .5 + .5)) * (material.diffuseColor + .04) * ${o.rim ?? '1.'}; }
        #endif
        #ifdef BAKED
        reflectedLight.indirectDiffuse += vBake * uBake * material.diffuseColor;
        #endif
        #ifdef LEAF
        { vec3 vd = normalize(vW - cameraPosition); float tr = pow(max(dot(vd, uSunDir), 0.), 4.);
          reflectedLight.directDiffuse += uSunCol * material.diffuseColor * (tr * .5 + .06); }
        #endif
        ${o.flight || ''}`)
      .replace('#include <aomap_fragment>', `
        gAO *= gCav;
        #if defined(BAKED) && defined(DETAIL) && !defined(GLOWM) && !defined(LITM) && !defined(LEAF)
        if (uContact.z > 0.) { // shade gathered where things meet the floor
          vec2 cuv = vW.xz * uContact.x + .5; float ch = vW.y - uContact.y;
          float ck = uContact.z * (1. - smoothstep(.0, .7, ch)) * smoothstep(-1., -.4, ch) * mix(.35, 1., smoothstep(.3, .9, wn.y)) * (1. - smoothstep(.42, .5, max(abs(cuv.x - .5), abs(cuv.y - .5))));
          gAO *= mix(1., texture2D(tContact, cuv).r, ck);
        }
        #endif
        reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO * gAO;
        reflectedLight.directDiffuse *= mix(1., gAO, .35); reflectedLight.directSpecular *= mix(1., gAO, .5);`)
      .replace('#include <fog_fragment>', `${o.fend || ''}\ngl_FragColor.rgb = applyFog(gl_FragColor.rgb, vW);`);
    if (o.ground) sh.vertexShader = 'attribute float gmix; varying float vMix;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = gmix;');
  };
  mat.customProgramCacheKey = () => key + (quality.detail ? 'D' + (quality.relief || 0) : 'L');
  if (o.uniforms) mat.userData.u = o.uniforms;
  return mat;
}

export function material(name) {
  if (!mats.has(name)) mats.set(name, make(name));
  return mats.get(name);
}

const U = v => ({ value: v });
const lin = n => tex(n, { srgb: false });
function surface(name, fam = OF[name] || 'stone', extra = {}) {
  const tier = RELIEF[quality.relief || 0], d = DEPTH[name] || 0;
  return { uTri: U(TRISCALE[name] || 0.3), uFam: U(new THREE.Vector4(...FAMILY[fam])), uSss: U(new THREE.Vector4(...(SCATTER[name] || [0, 0, 0, 0]))),
    uRelief: U(new THREE.Vector4(d, (tier?.reach || 1) * (d > 0.1 ? 1.4 : d < 0.015 ? 0.6 : 1), 0.85, 0.8)), ...extra };
}

async function make(name) {
  const std = (p = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...p });
  const base = { baked: true, uniforms: { uTri: U(TRISCALE[name] || 0.3) } }, det = quality.detail;
  if (SCANNED.has(name)) {
    const [map, nm, h] = await Promise.all([tex(name), det ? lin(name + '_n') : null, det && quality.relief ? lin(name + '_h') : null]);
    const [r, n] = TUNE[name] || [1, 1];
    const m = std({ map, normalMap: nm, roughness: r, normalScale: new THREE.Vector2(n, n) });
    const tri = TRI.has(name), seams = SEAMED[name];
    return patch(m, (tri ? 'tri' : 'packed') + (seams ? 'S' + name : ''), { baked: true, uniforms: surface(name, undefined, { tH: U(h) }), packed: !tri, tri, snow: true, macro: true, pom: !!h, shaped: true, age: true, seams });
  }
  const metal = 'gR = .7 + .8 * texture2D(uNoise, vW.xy * .7 + vW.z * .3).g;';
  switch (name) {
    case 'metal': {
      if (!det) return patch(std({ color: 0xb8bcc0, metalness: 1, roughness: 0.38 }), 'metal', { ...base, macro: true, fmap: metal });
      const [nm, h] = await Promise.all([lin('plate_n'), lin('plate_h')]);
      return patch(std({ color: 0xb8bcc0, metalness: 1, roughness: 0.75, normalMap: nm }), 'plate', { baked: true, uniforms: surface('metal', 'metal', { tH: U(h) }), plate: true, metal: true, macro: true, pom: true, shaped: true, age: true });
    }
    case 'iron': return patch(std({ color: 0xb8bcc0, metalness: 1, roughness: 0.38 }), 'iron', { baked: true, uniforms: surface('iron', 'metal'), macro: true, fmap: metal, metal: true, shaped: true, age: true });
    case 'brass': return patch(std({ color: 0xd9a85a, metalness: 1, roughness: 0.32 }), 'brass', { baked: true, uniforms: surface('brass', 'metal'), macro: true, fmap: metal, metal: true, shaped: true, age: true });
    case 'plain': return patch(std({ roughness: 0.55 }), 'plain', { baked: true, uniforms: surface('plain', 'paint'), snow: true, paint: true, shaped: true, age: true, seams: '1.2, .8' });
    case 'dark': return patch(std({ color: 0x0c0b0a, roughness: 0.9 }), 'dark', { ...base, snow: true });
    case 'glass': return patch(std({ color: 0x1a2026, metalness: 0.9, roughness: 0.08, side: THREE.DoubleSide }), 'glass', base);
    case 'ice': return patch(std({ color: 0x7fb0d8, roughness: 0.22, metalness: 0.0 }), 'ice', { baked: true, uniforms: surface('ice', 'soft'), shaped: true, age: true, rim: '2.', fmap: 'float ic = texture2D(uNoise, vW.xy * .15 + vW.z * .1).r; diffuseColor.rgb *= .6 + .7 * ic; gR = .5 + ic * 2.;', femis: 'totalEmissiveRadiance += vec3(.01,.04,.08) * ic;' });
    case 'glow': return patch(std({ side: THREE.DoubleSide }), 'glow', { ...base, glow: true });
    case 'water': return patch(std({ color: 0x1c3a44, metalness: 0.6, roughness: 0.06 }), 'glass', base);
    case 'leaf': {
      const map = await tex('leaf', { clamp: true });
      return patch(std({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75 }), 'leaf', { ...base, leaf: true, snow: true, sway: '1.0', fmap: 'gSss = vec4(.9, 1., .5, .6);' });
    }
    case 'books': return det ? patch(std({ map: await tex('books'), normalMap: await lin('books_n'), roughness: 1 }), 'books', { baked: true, uniforms: surface('books'), packed: true }) : patch(std({ map: await tex('books'), roughness: 0.7 }), 'flat', base);
    case 'decal': return patch(std({ map: await tex('decal', { clamp: true }), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), 'flat', base);
    case 'lit': return patch(std({ map: await tex('decal', { clamp: true }), side: THREE.DoubleSide }), 'lit', { ...base, lit: true });
    case 'props': return det ? patch(std({ map: await tex('props', { clamp: true }), normalMap: await tex('props_n', { srgb: false, clamp: true }), roughness: 1 }), 'props', { baked: true, uniforms: surface('props', 'wood'), packed: true, snow: true, macro: true, age: true })
      : patch(std({ map: await tex('props', { clamp: true }), roughness: 0.6 }), 'props', base);
    case 'grime': return patch(std({ map: await tex('grime', { clamp: true }), roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'grime',
      { ...base, rim: '0.', fcolor: 'diffuseColor.a = min(1., pow(diffuseColor.a, .7) * gAO * 1.15); gAO = 1.;', flight: 'reflectedLight.indirectSpecular *= .4; reflectedLight.directSpecular *= .5;' });
  }
  throw new Error('material ' + name);
}

export async function groundMaterial(a, b, { sa = 0.3, sb = 0.3, ta = 0xffffff, tb = 0xffffff } = {}) {
  const d = quality.detail, pom = d && quality.relief;
  const [map, nm, tB, tBn, h, hb] = await Promise.all([tex(a), d ? lin(a + '_n') : null, tex(b), d ? lin(b + '_n') : null, pom ? lin(a + '_h') : null, pom ? lin(b + '_h') : null]);
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nm, color: ta, roughness: 1, vertexColors: true });
  const u = surface(a, undefined, { tB: U(tB), tBn: U(tBn || tB), tH: U(h), tHb: U(hb), uGround: U(new THREE.Vector4(sa, sb, (DEPTH[b] || 0.03) / (DEPTH[a] || 0.03), 0)), uTintB: U(new THREE.Color(tb)) });
  u.uFam.value.set(0.3, 0, 0.3, 0);
  return patch(m, 'ground', { ground: true, baked: true, snow: true, pom: !!pom, age: true, rim: '0.', uniforms: u });
}
