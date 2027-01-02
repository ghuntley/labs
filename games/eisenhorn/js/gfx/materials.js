// Physically based materials. Every surface in the world is a MeshStandardMaterial (GGX specular,
// metalness/roughness workflow) lit by image-based light from the scene's sky or interior probe.
// Scanned surfaces and props carry albedo, normal, roughness and metalness maps; Blender models carry
// roughness, metalness and ray-traced occlusion per vertex. Extended with height fog, baked lamp light,
// wetness, snow, triplanar detail and garment dyeing.
import * as THREE from './three.js';
import { tex, touch, layers } from './assets.js';
import { TEX } from './manifest.js';
import { POM_GLSL, reliefDepth, CARVE_MIN } from './pom.js';

const U = v => ({ value: v });
// Uniforms shared by every surface in the scene.
export const G = {
  uTime: U(0), uFogC: U(new THREE.Color()), uFogS: U(new THREE.Color()), uFogP: U(new THREE.Vector4(0.01, 0.1, 0, 0.95)),
  uSunD: U(new THREE.Vector3(0, 1, 0)), uBake: U(new THREE.Color(1, 1, 1)), uFill: U(new THREE.Color(0, 0, 0)), uRimC: U(new THREE.Color(0.2, 0.2, 0.25)),
  uNoise: U(null), uSnow: U(0), uWet: U(0), uAmb: U(new THREE.Color(0, 0, 0)), uGround: U(new THREE.Color(0, 0, 0)),
  uPom: U(new THREE.Vector4(24, 30, 8, 0.8)),
  uAge: U(new THREE.Vector4(0.5, 0, 0, 0)), // weathering, moss, soot, dust of the place
  uKey: U(new THREE.Color(1, 1, 1)), uBounce: U(new THREE.Color(0, 0, 0)),
};

const blank = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
export const FLAT = blank(128, 128, 200), GREY = blank(128, 128, 128), WHITE = blank(255, 255, 255);
G.uNoise.value = GREY;

export const FOG_GLSL = /* glsl */`
uniform vec3 uFogC, uFogS, uSunD; uniform vec4 uFogP;
vec3 applyFog(vec3 c, vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d); vec3 rd = d / max(L, 1e-4);
  float k = uFogP.y; float h0 = cameraPosition.y - uFogP.z;
  float dy = rd.y * k; float base = uFogP.x * exp(-max(h0, -5.) * k);
  float f = abs(dy) > 1e-4 ? base * (1. - exp(-L * dy)) / dy : base * L;
  f = min(1. - exp(-max(f, 0.)), uFogP.w);
  float s = pow(max(dot(rd, uSunD), 0.), 6.);
  return mix(c, uFogC + uFogS * s, f);
}`;

const HEAD_V = `varying vec3 vWP; varying vec3 vWN;\n`;
const HEAD_F = /* glsl */`
varying vec3 vWP; varying vec3 vWN;
uniform float uTime; uniform sampler2D uNoise; uniform vec3 uBake, uFill, uRimC, uAmb, uGround; uniform float uSnow, uWet; uniform vec4 uAge; uniform vec3 uKey, uBounce;
${FOG_GLSL}
vec3 srgb(vec3 c){ return c * (c * (c * .305306011 + .682171111) + .012522878); }
vec3 bumpN(vec3 N, vec3 P, vec2 uv, vec2 n){
  vec3 dp1 = dFdx(P), dp2 = dFdy(P); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 p2 = cross(dp2, N), p1 = cross(N, dp1);
  vec3 t = p2 * du1.x + p1 * du2.x, b = p2 * du1.y + p1 * du2.y;
  float im = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20));
  return normalize(N + (t * n.x - b * n.y) * im);
}
`;

// spec: { key, uniforms, vHead, vMain, fHead, fSurf, fLight, fEnd, sun }
function patch(mat, s) {
  mat.customProgramCacheKey = () => s.key;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G, s.uniforms || {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + HEAD_V + 'uniform float uTime;\n' + (s.vHead || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp4 = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
          wp4 = instanceMatrix * wp4;
          #endif
          vWP = (modelMatrix * wp4).xyz; vWN = inverseTransformDirection(transformedNormal, viewMatrix); }
        ${s.vMain || ''}`);
    if (s.vBegin) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + s.vBegin);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + HEAD_F + (s.fHead || ''))
      .replace('#include <map_fragment>', `float gRough = roughness; float gMetal = metalness; float gAO = 1.; float gSun = 1.; vec3 gN = vec3(0.); vec3 gEm = vec3(0.); vec3 gWN = normalize(vWN) * (gl_FrontFacing ? 1. : -1.);
        ${s.fSurf}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', 'if (dot(gN, gN) > .1) normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;')
      .replace('#include <lights_fragment_begin>', s.sun ? THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSun;') : '#include <lights_fragment_begin>')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        irradiance += mix(uGround, uAmb, gWN.y * .5 + .5);
        // light thrown back up off the ground, strongest low down and on faces turned from the key
        irradiance += uBounce * sat1(.6 - gWN.y * .6) * (.55 + .45 * sat1(.5 - dot(gWN, uSunD))) * mix(1., .45, smoothstep(0., 8., vWP.y));`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= mix(gAO, 1., .3 * (1. - gRough)); reflectedLight.directDiffuse *= mix(1., gAO, .35);
        ${s.fLight || ''}`)
      .replace('#include <fog_fragment>', `${s.fEnd || ''}\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vWP);`);
  };
  return mat;
}

// ------------------------------------------------------------------ architecture and ground
// Vertex data: uv in metres, color = tint, aX = [ao, baked lamp, wet, snow].
const surfCache = new Map();
export const SURF = {
  // overrides: rough scale, metal, normal strength, polish
  marble: { r: .35, n: .4 }, onyx: { r: .4, n: .6 }, parquet: { r: .6 }, panel: { r: .8 }, wood: { r: .7 },
  plate: { m: .7, r: .9 }, tread: { m: .8, r: .8 }, rust: { m: .4 }, corr: { m: .5 }, tiles: { r: .8 }, velvet: { r: 1.2 },
  snow: { r: .9, n: .8 }, xeno: { r: .9, n: .45, calm: .6 }, basalt: { n: 1.3 }, rock: { n: 1.3 }, glass: { glow: 2.2, size: [2, 4] }, books: { size: [2, 2] }, pane: { size: [2, 4] },
};

// How each surface ages: [kind, panel seam spacing in metres].
// kind 0 stone, 1 metal, 2 wood, 3 cloth, 4 ground, 5 glass, 6 polished stone.
const AGE = {
  plate: [1, 1.6], tread: [1, 0], rust: [1, 2.2], corr: [1, 0], wallc: [0, 3], concrete: [0, 4],
  panel: [2], wood: [2], parquet: [2], planks: [2], books: [2], bark: [4],
  velvet: [3], linen: [3], glass: [5], pane: [5],
  // polished stone keeps its sheen
  marble: [6], onyx: [6], mosaic: [6],
  snow: [4], basalt: [4], rock: [4], ash: [4], dirt: [4], grass: [4], mud: [4], sand: [4], xeno: [4], rubble: [4], meadow: [4], scree: [4],
};

// Height field of a surface in the units of vT (metres along the face).
const surfPom = (alt, shaped) => `
uniform sampler2D tH; uniform vec4 uR;
float pLod, pMix, pD, pSeam, pSeamW;
${shaped ? 'varying vec4 vE, vK;' : ''}
${alt ? 'uniform sampler2D tBH;' : ''}
// Distance to the nearest panel seam and the way out of it.
vec3 seamAt(vec2 q){
  vec2 g = q / pSeam; g.x += mod(floor(g.y), 2.) * .5;
  vec2 f = (fract(g) - .5) * pSeam, e = pSeam * .5 - abs(f);
  return e.x < e.y ? vec3(e.x, sign(f.x), 0.) : vec3(e.y, 0., sign(f.y));
}
float pomH(vec2 q){
  float h = textureLod(tH, vec2(q.x, -q.y) * uS.xy, pLod).r;
  ${alt ? `if (pMix > .01) { vec2 b = vec2(q.x * .8 - q.y * .6, q.x * .6 + q.y * .8) * uAlt2.x; b.y = -b.y;
    float hb = textureLod(tBH, b, pLod).r; h = 1. - mix((1. - h) * uR.x, (1. - hb) * uR.y, pMix) / pD; }` : ''}
  if (pSeamW > 0.) h *= mix(.15, 1., smoothstep(pSeamW * .4, pSeamW, seamAt(q).x));
  return h;
}
${POM_GLSL}`;

const surfMarch = (alt, shaped, carve) => `
      vec2 q = vT; float hit = 0., pK = 0.; vec3 rimOut = vec3(0.); float rim = 1e3;
      {
        vec3 toP = vWP - cameraPosition; float dist = length(toP); vec3 rd = toP / dist;
        vec3 dp1 = dFdx(vWP), dp2 = dFdy(vWP); vec2 dq1 = dFdx(vT), dq2 = dFdy(vT);
        vec3 gn = normalize(cross(dp1, dp2)); vec3 c1 = cross(dp2, gn), c2 = cross(gn, dp1);
        float inv = 1. / max(dot(dp1, c1), 1e-12);
        vec3 gU = (c1 * dq1.x + c2 * dq2.x) * inv, gV = (c1 * dq1.y + c2 * dq2.y) * inv;
        float foot = max(length(dp1), length(dp2)), footMin = max(min(length(dp1), length(dp2)), 1e-5);
        pD = ${alt ? 'max(uR.x, uR.y)' : 'uR.x'}; pMix = 0.; pSeam = uR.z; pSeamW = uR.z > 0. ? .012 : 0.;
        pLod = max(0., log2(mix(footMin, foot, .35) * uS.x * float(textureSize(tH, 0).x)));
        ${alt ? `{ float far = smoothstep(30., 120., dist);
          float f = texture2D(uNoise, vWP.xz * .021 + .37).g * .7 + mix(texture2D(uNoise, vT * .11).g, .5, far) * .3;
          pMix = smoothstep(.46 - far * .1, .57 + far * .1, f + (uAlt.w - .5) + (1. - gWN.y) * 6. * uAlt2.y); }` : ''}
        float D = pD;
        ${shaped ? `vec4 de1 = dFdx(vE), de2 = dFdy(vE);
        vec4 eA = (de1 * dot(c1, rd) + de2 * dot(c2, rd)) * inv;
        rim = min(min(vE.x, vE.y), min(vE.z, vE.w));
        for (int i = 0; i < 4; i++) if (vE[i] < .05) rimOut -= normalize(c1 * de1[i] + c2 * de2[i] + 1e-9) * (1. - smoothstep(0., .03, vE[i]));
        D = min(D, vK.z);` : ''}
        pK = (1. - smoothstep(uPom.y * .6, uPom.y, dist)) * smoothstep(1., 3., D / footMin) * step(.5, uPom.x);
        if (pK > .01) {
          float Dm = D * pK, c = -dot(rd, gWN), bend = 0.; bool open = false;
          vec3 rt = rd + gWN * c;
          ${carve ? `float su = dot(rt, normalize(gU)), sv = dot(rt, normalize(gV)); bend = .5 * (vK.x * su * su + vK.y * sv * sv);` : ''}
          float cc = bend > 1e-3 ? max(c, .02) : max(c, .16);
          float tEnd = pomSpan(cc, bend, Dm, open);
          ${carve ? `if (vK.w < .5) for (int i = 0; i < 4; i++) if (vE[i] < 500. && eA[i] < -1e-4) { float te = max(vE[i], 0.) / -eA[i]; if (te < tEnd) { tEnd = te; open = true; } }` : ''}
          vec2 duv = vec2(dot(gU, rt), dot(gV, rt));
          float steps = pomSteps(cc, tEnd / foot);
          if (open) steps = max(steps, min(uPom.x, 12.));
          float t = pomMarch(vT, duv, cc, bend, Dm, tEnd, open, steps, hit);
          ${carve ? 'if (t < 0.) discard;' : ''}
          q = vT + duv * max(t, 0.);
          float lc = dot(uSunD, gWN);
          if (lc > 0. && uPom.z > .5) { vec3 lt = uSunD - gWN * lc; gSun = mix(1., pomShadow(q, vec2(dot(gU, lt), dot(gV, lt)), lc, Dm, hit), pK); }
        }
      }
      vec2 uv = q * uS.xy; uv.y = -uv.y;
      vec3 a = mix(textureGrad(tA, uv, gdx, gdy).rgb, uS3.rgb, uS3.w); vec3 nm = textureGrad(tN, uv, gdx, gdy).rgb;`;

// Imperfections, weathering, worn edges and seams over a scanned surface.
const surfAge = (kind, shaped) => `
      {
        float hgt = pK > .01 ? 1. - hit : pomH(q);
        vec3 w1 = texture2D(uNoise, q * .37 + 3.1).rgb, w2 = texture2D(uNoise, q * 1.9 + 7.7).rgb;
        float age = uAge.x * uR.w, wall = 1. - smoothstep(.5, .8, abs(gWN.y));
        // smudges, scuffs and fine scratches break up every finish
        float smudge = smoothstep(.4, .8, w1.g * .8 + w2.r * .2);
        float scr = (1. - smoothstep(0., .05, texture2D(uNoise, vec2(q.x * 2.3 + q.y * .7, q.y * .35 - q.x * .2)).b)) * smoothstep(.55, .7, w1.r);
        gRough = clamp(gRough + (smudge - .3) * ${kind === 6 ? '.05' : kind === 5 ? '.08' : kind === 3 || kind === 4 ? '.06' : '.12'} + scr * ${kind === 4 ? '0.' : kind === 6 ? '.04' : '.1'}, .05, 1.);
        ${kind === 4 ? '' : `a *= 1. + scr * .08 - smudge * .05;`}
        // grime settles in the hollows
        float hollow = (1. - hgt) * (1. - hgt)${kind === 6 ? ' * .3' : ''};
        a *= 1. - hollow * (.08 + .15 * age); gAO *= 1. - hollow * .3; ${kind === 6 ? '' : 'gRough = mix(gRough, max(gRough, .85), hollow * .5 * age);'}
        ${kind === 4 || kind === 5 || kind === 3 ? '' : `
        // rain streaks run down walls; splash and damp climb from the ground
        float streak = texture2D(uNoise, vec2((vWP.x + vWP.z) * .9, vWP.y * .07)).g * texture2D(uNoise, vec2((vWP.x - vWP.z) * .23, vWP.y * .05 + .4)).r;
        float run = smoothstep(.25, .5, streak) * wall * age;
        float damp = (1. - smoothstep(0., 1.3 + w1.r, vWP.y)) * wall * age * step(-.5, vWP.y);
        a *= 1. - run * .2 - damp * .25; gRough = mix(gRough, gRough * .8, damp);
        ${kind === 1 ? `float ox = sat1((hollow * .6 + run * .5 + damp * .5) * smoothstep(.45, .75, w2.g + w1.r * .3) * age * 1.2);
        a = mix(a, vec3(.16, .065, .025) * (.6 + w2.r * .8), ox * .55); gMetal *= 1. - ox * .8; gRough = mix(gRough, .85, ox);` : ''}
        ${kind === 2 ? `a = mix(a, vec3(dot(a, vec3(.33))) * 1.15, sat1(run + damp * .5) * .5);` : ''}
        // moss in the joints, soot above, dust on ledges
        float moss = uAge.y * smoothstep(.5, .8, w1.r * .7 + hollow * .5 + damp * .4 + max(gWN.y, 0.) * .15) * ${kind === 1 ? '.3' : '1.'};
        a = mix(a, vec3(.045, .06, .02) * (.6 + w2.g), moss * .75); gRough = mix(gRough, .95, moss);
        float soot = uAge.z * smoothstep(.3, .8, w1.g + (vWP.y - 2.) * .08 + hollow * .3);
        a *= 1. - soot * .6; gRough = mix(gRough, .95, soot * ${kind === 6 ? '.2' : '.7'});
        float dust = uAge.w * smoothstep(.6, .95, gWN.y) * (.4 + .6 * w1.r) * (.5 + hollow);
        a = mix(a, mix(a, vec3(.2, .17, .13), .6), sat1(dust) * .5); gRough = mix(gRough, .9, sat1(dust)${kind === 6 ? ' * .3' : ''}); gMetal *= 1. - sat1(dust) * .7;`}
        ${kind === 3 ? `a *= 1. - .15 * age * smoothstep(.4, .8, w1.r);` : ''}
        if (pSeamW > 0.) {
          vec3 sm = seamAt(q); float g = 1. - smoothstep(pSeamW * .3, pSeamW, sm.x), lip = 1. - smoothstep(pSeamW, pSeamW * 3., sm.x);
          a *= 1. - g * .7; gAO *= 1. - g * .5; gRough = mix(gRough, .8, g);
          nn += vec2(sm.y, sm.z) * lip * .4;
          ${kind === 1 ? `float chip = lip * (1. - g) * smoothstep(.5, .7, w2.g); a = mix(a, vec3(.42, .41, .4), chip * .6); gMetal = max(gMetal, chip); gRough = mix(gRough, .35, chip);` : ''}
        }
        ${shaped ? `// worn arrises: paint and patina rub away along exposed edges
        float wear = (1. - smoothstep(0., .02 + .07 * w2.r * w1.g * 2., rim)) * smoothstep(.3, .6, w2.g + .15) * (.5 + age * .6);
        wear = sat1(wear);
        ${kind === 1 ? `a = mix(a, vec3(.5, .49, .47), wear * .8); gMetal = mix(gMetal, 1., wear); gRough = mix(gRough, .3, wear);`
          : kind === 2 ? `a = mix(a, a * 1.7 + vec3(.03, .02, .01), wear * .7); gRough = mix(gRough, .45, wear * .6);`
          : kind === 3 || kind === 5 ? '' : kind === 6 ? `a = mix(a, a * 1.2 + .01, wear * .4);` : `a = mix(a, a * 1.3 + .012, wear * .6); gRough = mix(gRough, gRough * .8, wear);`}` : ''}
      }`;

// o.alt: [texture, amount, tint] a second ground blended in patches and on slopes.
// o.drift: wind-carved relief for snow and sand. o.rug: [half width, half length, cx, cz] weaves a carpet.
export function surface(name, o = {}) {
  const key = name + JSON.stringify(o);
  if (surfCache.has(key)) { const m = surfCache.get(key); for (const k of ['tA', 'tN', 'tB', 'tBN', 'tH', 'tBH']) touch(m.maps[k]?.value); return m; }
  const d = { r: 1, m: 0, n: 1, ...(SURF[name] || {}), ...o };
  const info = TEX[name]; const size = d.size || (info ? [info[0], info[0]] : [2, 2]);
  const mean = info ? info.slice(1).map(c => c ** 2.2) : [.2, .2, .2];
  const uni = { uS3: U(new THREE.Vector4(...mean, d.calm || 0)), tA: U(GREY), tN: U(FLAT), uS: U(new THREE.Vector4(1 / size[0], 1 / size[1], d.r, d.n)), uS2: U(new THREE.Vector4(d.m, d.glow || 0, d.macro ?? 1, d.puddle ?? 1)) };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: d.double ? THREE.DoubleSide : THREE.FrontSide });
  mat.maps = uni;
  const jobs = [tex(`tex/${name}.webp`, { srgb: true, repeat: true }), tex(`tex/${name}_n.webp`, { repeat: true })];
  const alt = d.alt && !d.lite ? d.alt : null, drift = d.drift && !d.lite ? d.drift : 0, rug = d.rug;
  const [kind, seam = 0] = AGE[name] || [0];
  const depth = d.lite || rug ? 0 : d.depth ?? reliefDepth(name, size[0], info?.[0]);
  const pom = depth > 0, shaped = pom && !!d.shaped, carve = shaped && depth >= CARVE_MIN;
  mat.relief = depth;
  if (pom) {
    Object.assign(uni, { tH: U(WHITE), uR: U(new THREE.Vector4(depth, 0, d.seam ?? seam, d.age ?? 1)) });
    jobs.push(tex(`tex/${name}_h.webp`, { repeat: true }).then(t => { uni.tH.value = t; }));
  }
  if (alt) {
    const ai = TEX[alt[0]], c = Array.isArray(alt[2]) ? { r: alt[2][0], g: alt[2][1], b: alt[2][2] } : new THREE.Color(alt[2] ?? 0xffffff);
    Object.assign(uni, { tB: U(GREY), tBN: U(FLAT), uAlt: U(new THREE.Vector4(c.r, c.g, c.b, alt[1])), uAlt2: U(new THREE.Vector4(1 / (alt[3] || ai[0]), alt[4] ?? 1, (SURF[alt[0]]?.n ?? 1), (SURF[alt[0]]?.r ?? 1))) });
    jobs.push(tex(`tex/${alt[0]}.webp`, { srgb: true, repeat: true }), tex(`tex/${alt[0]}_n.webp`, { repeat: true }));
    if (pom) { uni.tBH = U(WHITE); uni.uR.value.y = reliefDepth(alt[0], alt[3] || ai[0], ai[0]); jobs.push(tex(`tex/${alt[0]}_h.webp`, { repeat: true }).then(t => { uni.tBH.value = t; })); }
  }
  if (rug) uni.uRug = U(new THREE.Vector4(...rug));
  const o2 = pom ? 3 : 2;
  mat.ready = Promise.all(jobs).then(r => { uni.tA.value = r[0]; uni.tN.value = r[1]; if (alt) { uni.tB.value = r[o2]; uni.tBN.value = r[o2 + 1]; } });
  mat.ready.catch(() => {});
  P(mat, {
    sun: pom,
    key: 'surf' + (pom ? 'P' + kind + (shaped ? 'S' : '') + (carve ? 'C' : '') : '') + (d.lite ? 'L' : '') + (alt ? 'A' : '') + (drift ? 'D' + drift + name : '') + (rug ? 'R' : ''), uniforms: uni,
    vHead: 'attribute vec3 aTint; attribute vec4 aX; varying vec3 vTint; varying vec4 vX; varying vec2 vT;' + (shaped ? 'attribute vec4 aE, aK; varying vec4 vE, vK;' : ''),
    vMain: 'vTint = aTint; vX = aX; vT = uv;' + (shaped ? 'vE = aE; vK = aK;' : ''),
    fHead: 'uniform sampler2D tA, tN; uniform vec4 uS, uS2, uS3; varying vec3 vTint; varying vec4 vX; varying vec2 vT;' + (alt ? 'uniform sampler2D tB, tBN; uniform vec4 uAlt, uAlt2;' : '') + (rug ? 'uniform vec4 uRug;' : '') + (drift ? `
      float dune(vec2 q){ vec2 r = vec2(q.x * .8 + q.y * .6, q.y * .8 - q.x * .6);
        float w = texture2D(uNoise, r * vec2(.03, .07)).r; float f = texture2D(uNoise, r * vec2(.09, .2) + w * .25).g;
        float rip = sin(r.y * 4. + w * 22. + f * 6.) * .5 + .5;
        return w + f * .3 + rip * .012 * smoothstep(.5, .7, f); }` : '') + (pom ? surfPom(alt, shaped) : ''),
    fSurf: `
      ${pom ? `vec2 g0 = vec2(vT.x, -vT.y) * uS.xy, gdx = dFdx(g0), gdy = dFdy(g0);` + surfMarch(alt, shaped, carve) : `vec2 q = vT;
      vec2 uv = vT * uS.xy; uv.y = -uv.y;
      vec3 a = mix(texture2D(tA, uv).rgb, uS3.rgb, uS3.w); vec3 nm = texture2D(tN, uv).rgb;`}
      vec2 nn = (nm.xy * 2. - 1.) * uS.w;
      float rgh = nm.b * uS.z; vec3 tint = vTint;
      ${d.lite ? '' : `
      float mac = texture2D(uNoise, vWP.xz * .045 + vWP.y * .03).r;
      float mac2 = texture2D(uNoise, vT * .11).g;`}
      ${alt ? `
      { vec2 ub = vec2(q.x * .8 - q.y * .6, q.x * .6 + q.y * .8) * uAlt2.x; ub.y = -ub.y;
        vec3 b = texture2D(tB, ub).rgb; vec3 bm = texture2D(tBN, ub).rgb;
        float far = smoothstep(30., 120., length(vWP - cameraPosition));
        float f = texture2D(uNoise, vWP.xz * .021 + .37).g * .7 + mix(mac2, .5, far) * .3;
        float slope = (1. - gWN.y) * 6. * uAlt2.y;
        float k = smoothstep(.46 - far * .1, .57 + far * .1, f + (uAlt.w - .5) + slope + clamp(dot(b, vec3(.33)) - dot(a, vec3(.33)), -.3, .3) * .4 * (1. - far));
        ${pom ? 'k = mix(k, smoothstep(.2, .8, k + (textureLod(tBH, ub, pLod).r - textureLod(tH, uv, pLod).r) * .6 * (1. - abs(k * 2. - 1.))), pK);' : ''}
        a = mix(a * tint, b * uAlt.rgb, k); tint = vec3(1.);
        vec2 bn = (bm.xy * 2. - 1.) * uAlt2.z; nn = mix(nn, vec2(bn.x * .8 - bn.y * .6, bn.x * .6 + bn.y * .8), k); rgh = mix(rgh, bm.b * uAlt2.w, k); }` : ''}
      ${d.lite ? '' : `a *= mix(1., .72 + .56 * mac, uS2.z) * mix(1., .88 + .24 * mac2, uS2.z);`}
      a *= tint; gRough = rgh; gMetal = uS2.x; gAO = vX.x;
      ${pom ? surfAge(kind, shaped) : ''}
      ${rug ? `
      { // woven carpet: a bordered field of small lozenges, worn down the middle
        vec2 q = vWP.xz - uRug.zw, e = uRug.xy - abs(q); float ed = min(e.x, e.y);
        float along = e.x < e.y ? q.y : q.x; float bw = clamp(min(uRug.x, uRug.y) * .16, .3, 1.1);
        vec3 base = uS3.rgb * vTint; float weave = clamp(dot(a, vec3(.33)) / max(dot(base, vec3(.33)), 1e-3), .6, 1.5);
        vec3 gold = mix(base, vec3(.3, .2, .08), .6), dark = base * .5, pale = mix(base, vec3(.36, .3, .22), .35);
        float aa = max(fwidth(ed) * 1.5, .01);
        #define BAND(x, c, w) (1. - smoothstep(w - aa, w + aa, abs((x) - (c))))
        vec2 g = vec2(q.x + q.y, q.x - q.y) * 1.6; vec2 cell = fract(g) - .5; float dia = abs(cell.x) + abs(cell.y), ang = atan(cell.y, cell.x), rr = length(cell);
        vec3 c = mix(base * .85, dark, smoothstep(.42, .36, dia) * .6);
        c = mix(c, gold, BAND(dia, .5, .02) * .6);
        c = mix(c, pale, smoothstep(.17, .14, rr + .05 * sin(ang * 6.)) * .7);
        float mr = length(q / vec2(uRug.x * .5, min(uRug.y * .5, uRug.x * .9))); float ma = atan(q.y, q.x);
        float lob = mr + .04 * sin(ma * 16.);
        c = mix(c, dark * 1.2, smoothstep(1., .96, lob) * .8); c = mix(c, gold, BAND(lob, 1., .015) * .8);
        c = mix(c, base, smoothstep(.7, .67, mr + .06 * sin(ma * 12.))); c = mix(c, gold, smoothstep(.22, .19, mr + .08 * sin(ma * 8.)) * .8);
        c = mix(c, pale, BAND(mr, .5, .012) * .7);
        if (ed < bw) { float u = ed / bw; vec2 m2 = vec2(fract(along / (bw * .8)) - .5, u - .5); float dd = abs(m2.x) + abs(m2.y);
          c = dark; c = mix(c, base, smoothstep(.36, .32, dd)); c = mix(c, gold, smoothstep(.12, .09, length(m2)) * .8);
          c = mix(c, gold, (BAND(u, .08, .025) + BAND(u, .94, .025)) * .8); }
        #undef BAND
        a = c * weave;
        ${d.lite ? '' : 'a *= .75 + .45 * mac;'}
      }` : ''}
      gN = bumpN(gWN, vWP, uv, nn);
      ${shaped ? 'gN = normalize(gN + rimOut * .9); // micro-bevel along each rim' : ''}
      ${drift ? `{
        vec2 q = vWP.xz; float e = .3; float h0 = dune(q), hx = dune(q + vec2(e, 0.)), hz = dune(q + vec2(0., e));
        float fade = (1. - smoothstep(20., 70., length(vWP - cameraPosition))) * smoothstep(.8, .97, gWN.y);
        vec3 dn = vec3(h0 - hx, 0., h0 - hz) / e * ${(drift * 1.3).toFixed(2)} * fade;
        gN = normalize(gN + dn);
        float tr = smoothstep(.45, .85, h0); a *= mix(mix(vec3(1.), ${name === 'snow' ? 'vec3(.76, .83, .96)' : 'vec3(.8, .78, .76)'}, .3 + .7 * fade), vec3(1.06), tr);
        gRough = mix(gRough, .45, (1. - tr) * .5);
      }` : ''}
      ${d.lite ? '' : `
      float up = smoothstep(.6, .9, gWN.y);
      float wet = vX.z * uWet;
      if (wet > .01) {
        float pud = smoothstep(.48, .6, mac * .7 + mac2 * .3 + (1. - dot(a, vec3(.33))) * .15${pom ? ' + (hit - .4) * .25 * pK' : ''}) * up * uS2.w;
        float w = sat1(wet * (.55 + pud));
        a *= mix(1., .55, w * .8); gRough = mix(gRough, mix(.28, .04, pud), w);
        gN = normalize(mix(gN, gWN, pud * wet));
      }
      float sn = vX.w * uSnow;
      if (sn > .01) {
        float s = smoothstep(.35, .7, gWN.y * .8 + (mac2 - .5) * .8 + (nm.g - .5)) * sn;
        a = mix(a, vec3(.62, .66, .74), s); gRough = mix(gRough, .75, s); gMetal *= 1. - s; gN = normalize(mix(gN, gWN, s * .6));
      }`}
      diffuseColor.rgb = a;
      gEm = a * uS2.y + a * uBake * vX.y * 4.;
    `,
  });
  surfCache.set(key, mat);
  return mat;
}

// ------------------------------------------------------------------ Blender models
const MODEL_V = 'attribute vec4 aCol; attribute vec4 aAttr; varying vec4 vC; varying vec4 vA; varying vec3 vOP; varying vec3 vON; varying float vK;';
const MODEL_VM = 'vC = aCol; vA = aAttr; vOP = position; vON = normal; vK = floor(aCol.a * 255. + .5);';
const MODEL_F = 'uniform vec3 uTint, uGlowC; uniform vec4 uFx; uniform float uDet; varying vec4 vC; varying vec4 vA; varying vec3 vOP; varying vec3 vON; varying float vK;';
// Lowest tier: the same base colour, roughness, metalness and occlusion without detail layers.
const modelSurf = `
  int k = int(vK + .5); vec3 a = srgb(vC.rgb);
  gRough = vA.x; gMetal = vA.y; gAO = mix(.25, 1., vA.w);
  if (k == 9 || k == 10 || k == 15 || k == 16) a *= uTint;
  if (k == 13) a = uGlowC;
  diffuseColor.rgb = a * (1. - vA.z * .7);
  gEm = a * vA.z * 5. * uFx.w;
`;
// Layers of tex/detail.webp: 0 wool, 1 leather, 2 worn metal, 3 fur, 4 folds, 5 grime, 6 stone, 7 rock, 8 timber, 9 bark, 10 plating, 11 ice,
// then the heights of 6-8 and 9-11.
export const tDetail = U((() => { const d = new Uint8Array(56); for (let i = 0; i < 56; i += 4) d.set(i < 48 ? [128, 128, 128, 255] : [255, 255, 255, 255], i); d[22] = 0; const t = new THREE.DataArrayTexture(d, 1, 1, 14); t.needsUpdate = true; return t; })());
export const loadDetail = () => layers('tex/detail.webp').then(t => { tDetail.value = t; }).catch(() => {});

const DETAIL_F = `
uniform highp sampler2DArray tDetail;
// Two strongest projections of a detail layer, in the model's own frame.
vec3 tri(float L, vec3 p, vec3 w, vec3 dx, vec3 dy, vec2 s){
  vec3 r = vec3(0.);
  if (w.x > .02) r += textureGrad(tDetail, vec3(p.zy * s, L), dx.zy * s, dy.zy * s).rgb * w.x;
  if (w.y > .02) r += textureGrad(tDetail, vec3(p.xz * s, L), dx.xz * s, dy.xz * s).rgb * w.y;
  if (w.z > .02) r += textureGrad(tDetail, vec3(p.xy * s, L), dx.xy * s, dy.xy * s).rgb * w.z;
  return r;
}
// The same, with the relief turned into the model's own frame.
vec4 triN(float L, vec3 p, vec3 w, vec3 dx, vec3 dy, float s){
  vec4 r = vec4(0.); vec3 t;
  if (w.x > .02) { t = textureGrad(tDetail, vec3(p.zy * s, L), dx.zy * s, dy.zy * s).rgb; r += vec4(0., -(t.y * 2. - 1.), t.x * 2. - 1., t.z) * w.x; }
  if (w.y > .02) { t = textureGrad(tDetail, vec3(p.xz * s, L), dx.xz * s, dy.xz * s).rgb; r += vec4(t.x * 2. - 1., 0., -(t.y * 2. - 1.), t.z) * w.y; }
  if (w.z > .02) { t = textureGrad(tDetail, vec3(p.xy * s, L), dx.xy * s, dy.xy * s).rgb; r += vec4(t.x * 2. - 1., -(t.y * 2. - 1.), 0., t.z) * w.z; }
  return r;
}
`;
// Relief of the scanned detail layers, marched through the strongest projection.
const MODEL_POM = `
varying vec2 vS;
float pL, pLod; vec3 pCh;
float pomH(vec2 uv){ return dot(textureLod(tDetail, vec3(uv, pL), pLod).rgb, pCh); }
${POM_GLSL}`;
// Set pieces and craft: scanned stone, timber and plating over the vertex colours.
const sceneSurf = (world, hull) => `
  int k = int(vK + .5); vec3 a = srgb(vC.rgb);
  gRough = vA.x; gMetal = vA.y; gAO = mix(.25, 1., vA.w);
  if (k == 9 || k == 10 || k == 15 || k == 16) a *= uTint;
  if (k == 13) a = uGlowC;
  float gIce = 0.;
  vec3 p = vOP * uDet, dx = dFdx(p), dy = dFdy(p);
  float gSss = k == 19 ? 1. : k == 14 ? .5 : k == 7 ? .8 : (k == 4 || k == 15) ? .4 : (k == 0 && gRough > .4 && gRough < .6 && gMetal < .1) ? .6 : 0.;
  if (vA.z < .05 && k != 11) {
    vec3 on = normalize(vON), an = abs(on); vec3 w = pow(an, vec3(5.)); w /= w.x + w.y + w.z;
    bool hard = k == 1 || k == 9 || k == 10 || k == 12 || k == 20, cloth = k == 4 || k == 15, soft = gRough < .4 && k == 2;
    float L = 6., sc = .7, bump = .7, con = 1.;
    if (k == 2) { L = soft ? 11. : 6.; sc = .75; bump = soft ? .15 : .9; con = soft ? .5 : 1.1; }
    else if (k == 17) { L = 7.; sc = .45; bump = 1.5; con = 1.5; }
    else if (k == 3) { L = 8.; sc = 1.; bump = .6; con = 1.3; }
    else if (k == 18) { L = 9.; sc = .9; bump = 1.5; con = 1.4; }
    else if (k == 19) { L = 11.; sc = .35; bump = .8; con = 1.2; gIce = 1.; }
    else if (k == 14) { L = 11.; sc = .4; bump = .5; con = .8; }
    else if (k == 7) { L = 1.; sc = 1.5; bump = .8; con = .8; }
    else if (k == 6) { L = 3.; sc = 1.2; bump = 1.; con = 1.2; }
    else if (k == 5 || k == 16) { L = 1.; sc = 2.; bump = .6; con = .8; }
    else if (cloth) { L = 4.; sc = .9; bump = 1.2; con = .9; }
    else if (hard) { L = ${hull ? '10.' : 'k == 20 ? 10. : 2.'}; sc = ${hull ? '.5' : 'k == 20 ? .5 : 1.'}; bump = .6; con = .8; }
    else { L = 6.; sc = 1.5; bump = .25; con = .4; }
    ${world ? `if (L > 5.5 && uPom.x > .5 && !soft && k != 0) {
      float li = L - 6.; pL = li < 2.5 ? 12. : 13.; li = mod(li, 3.); pCh = vec3(li < .5, li > .5 && li < 1.5, li > 1.5);
      // depth in detail units
      float D = (L < 6.5 ? .022 : L < 7.5 ? .07 : L < 8.5 ? .012 : L < 9.5 ? .04 : L < 10.5 ? .015 : .03) * (k == 14 ? .6 : 1.);
      vec3 toP = vWP - cameraPosition; float dist = length(toP); vec3 rd = toP / dist;
      float foot = max(length(dx), length(dy)), footMin = max(min(length(dx), length(dy)), 1e-5);
      float curv = vS.x / uDet; if (curv > 0.) D = min(D, .12 / curv);
      int ax = w.y > w.x && w.y > w.z ? 1 : w.x > w.z ? 0 : 2;
      float dom = ax == 0 ? w.x : ax == 1 ? w.y : w.z;
      float pK = (1. - smoothstep(uPom.y * .5, uPom.y * .8, dist)) * smoothstep(1., 3., D / footMin) * smoothstep(.4, .75, dom);
      if (pK > .01) {
        pLod = max(0., log2(mix(footMin, foot, .35) * sc * 512.));
        #define PRJ(v) (ax == 0 ? (v).zy : ax == 1 ? (v).xz : (v).xy)
        float c = -dot(rd, gWN); vec3 rt = rd + gWN * c; bool open = false;
        float bend = (L > 6.5 && L < 7.5) || (L > 8.5 && L < 9.5) ? .5 * curv * dot(rt, rt) : 0.;
        float cc = bend > 1e-3 ? max(c, .03) : max(c, .18), Dm = D * pK;
        float tEnd = pomSpan(cc, bend, Dm, open), hit;
        float t = pomMarch(PRJ(p) * sc, PRJ(rt) * sc, cc, bend, Dm, tEnd, open, pomSteps(cc, tEnd / foot) * .75 + 2., hit);
        if (t < 0.) { if (pK > .6) discard; t = tEnd; }
        p += rt * t;
        float lc = dot(uSunD, gWN);
        if (lc > 0. && uPom.z > .5) gSun = mix(1., pomShadow(PRJ(p) * sc, PRJ(uSunD - gWN * lc) * sc, lc, Dm, hit), pK);
        gAO *= 1. - hit * hit * .3 * pK;
        #undef PRJ
      }
    }` : ''}
    vec4 d = triN(L, p, w, dx, dy, sc);
    float sh = d.w - .5;
    vec2 guv = (w.y > w.x && w.y > w.z ? p.xz : w.x > w.z ? p.zy : p.xy);
    vec3 gr = textureGrad(tDetail, vec3(guv * .23, 5.), (w.y > w.x && w.y > w.z ? dx.xz : w.x > w.z ? dx.zy : dx.xy) * .23, (w.y > w.x && w.y > w.z ? dy.xz : w.x > w.z ? dy.zy : dy.xy) * .23).rgb;
    float cav = 1. - vA.w;
    a *= max(.15, 1. + sh * con * 1.3);
    gRough = clamp(gRough + sh * .35 * con + (gr.x - .5) * .2, .06, 1.);
    if (hard) {
      float dirt = sat1(cav * 1.3 + (gr.x - .5) * 1.1);
      a = mix(a, a * vec3(.5, .45, .4), dirt * .55); gRough = mix(gRough, .8, dirt * .45);
      if (k == 9 || k == 12) { float chip = gr.z * smoothstep(.5, .7, gr.x) * (1. - dirt); a = mix(a, vec3(.16, .15, .14), chip * .6); gMetal = mix(gMetal, .8, chip * .6); }
    } else if (gIce > 0.) {
      a = mix(a * vec3(.55, .8, 1.1), a * 1.5 + .08, sat1(.5 + sh * 1.6));
    } else if (k != 0) {
      a *= .82 + .36 * gr.x;
      ${world ? 'if (vWP.y > -.5) a *= mix(.75, 1., smoothstep(0., 1.4, vWP.y + (gr.x - .5)));' : ''}
    }
    ${world ? `{ // weathering and worn edges
      float age = uAge.x, edge = vS.y;
      float wear = sat1(edge * smoothstep(.3, .6, gr.y * .6 + gr.x * .5) * 1.3) * (.6 + age * .4);
      if (hard) {
        if (k == 9 || k == 12) { a = mix(a, vec3(.3, .29, .28), wear * .75); gMetal = mix(gMetal, 1., wear); gRough = mix(gRough, .35, wear); }
        else { a = mix(a, a * 1.4 + .03, wear * .6); gRough = mix(gRough, .28, wear * .6); }
        float ox = sat1((cav * 1.2 + (gr.x - .6)) * age) * (1. - wear) * smoothstep(.4, .7, gr.y);
        a = mix(a, vec3(.14, .06, .025), ox * .5); gMetal *= 1. - ox * .6; gRough = mix(gRough, .85, ox);
      } else if (gIce == 0. && !cloth) {
        if (k != 0) a = mix(a, a * 1.3 + .01, wear * .6);
        float moss = k == 0 ? 0. : uAge.y * smoothstep(.55, .85, gr.x * .8 + cav * .6 + max(gWN.y, 0.) * .25 + (1. - smoothstep(0., 1., vWP.y)) * .2);
        a = mix(a, vec3(.045, .06, .02) * (1. + sh), moss * .7); gRough = mix(gRough, .95, moss);
        a *= 1. - uAge.z * smoothstep(.3, .8, gr.x + cav * .5) * .5;
      }
      float dust = sat1(uAge.w * smoothstep(.6, .95, gWN.y) * (.3 + gr.x) * (.6 + cav));
      a = mix(a, mix(a, vec3(.2, .17, .13), .6), dust * .5); gRough = mix(gRough, .9, dust); gMetal *= 1. - dust * .6;
      gRough = clamp(gRough + (gr.y - .5) * .12, .06, 1.);
    }` : ''}
    vec3 bn = d.xyz * bump;
    ${world ? 'gN = normalize(gN + bn);' : 'gN = bumpN(gWN, vWP, guv, vec2(dot(bn, w.y > w.x && w.y > w.z ? vec3(1., 0., 0.) : w.x > w.z ? vec3(0., 0., 1.) : vec3(1., 0., 0.)), -dot(bn, w.y > w.x && w.y > w.z ? vec3(0., 0., 1.) : vec3(0., 1., 0.))));'}
    float sn = uFx.y * uSnow;
    if (sn > .01 && !cloth) {
      float s = smoothstep(.45, .75, gWN.y + (gr.x - .5) * .7 + sh * .6) * sn;
      a = mix(a, vec3(.62, .66, .74), s); gRough = mix(gRough, .75, s); gMetal *= 1. - s; gN = normalize(mix(gN, gWN, s * .7)); gIce *= 1. - s;
    }
  }
  diffuseColor.rgb = a * (1. - vA.z * .7);
  gEm = a * vA.z * 5. * uFx.w;
`;
// Light carried through thin or translucent matter: wax, leaves, cloth, ice, flesh.
const SSS = (col, k) => `{ vec3 V = normalize(cameraPosition - vWP); float back = pow(sat1(dot(V, -normalize(uSunD + gWN * .4))), 3.);
  float thru = sat1(.35 - dot(gWN, uSunD)) * ${k};
  reflectedLight.indirectDiffuse += ${col} * (uKey * (back * .5 + thru * .25) * ${k} + uAmb * .15 * ${k}); }`;
const SCENE_LIGHT = `if (gSss > 0.) ${SSS('diffuseColor.rgb * vec3(1.1, .9, .75)', 'gSss')}
  if (gIce > 0.) { vec3 V = normalize(cameraPosition - vWP); float fr = 1. - max(dot(gWN, V), 0.);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.5, .8, 1.2) * (uAmb * .6 + uFill * .5) * (.4 + fr) * gIce; }`;
// Costumes, weapons and creatures: scanned and painted detail over the vertex colours.
const actorSurf = worn => `
  int k = int(vK + .5); vec3 a = srgb(vC.rgb);
  gRough = vA.x; gMetal = vA.y; gAO = mix(.2, 1., vA.w);
  if (k == 9 || k == 10 || k == 15 || k == 16) a *= uTint;
  if (k == 13) a = uGlowC;
  float gSheen = 0., gRim = 1., gSss = k == 7 ? 1. : (k == 4 || k == 15) ? .25 : k == 14 ? .4 : 0.;
  if (vA.z < .05 && k != 11) {
    vec3 on = normalize(vON), an = abs(on); vec3 w = pow(an, vec3(6.)); w /= w.x + w.y + w.z;
    vec3 p = vOP * uDet, dx = dFdx(p), dy = dFdy(p);
    bool cloth = k == 4 || k == 15, hide = k == 5 || k == 16, fur = k == 6 || k == 21, skin = k == 7, hard = k == 1 || k == 9 || k == 10 || k == 12;
    float L = cloth ? 0. : hide || skin ? 1. : fur ? 3. : 2.;
    float sc = cloth ? 3.2 : hide ? 2.6 : fur ? 3. : skin ? 3. : hard ? 1.8 : 1.5;
    vec3 d = tri(L, p, w, dx, dy, vec2(sc));
    vec2 nn = d.xy * 2. - 1.; float sh = d.z - .5;
    vec3 gr = tri(5., p, w, dx, dy, vec2(1.3));
    float cav = 1. - vA.w;
    float bump = 1.;
    if (cloth || hide) {
      vec3 f = tri(4., p + .37, w, dx, dy, vec2(${worn ? '1.5, 1.1' : '1.2'}));
      float fk = cloth ? 1. : .7;
      nn = nn * .8 + (f.xy * 2. - 1.) * 1.5 * fk; sh = sh * (cloth ? .9 : 1.1) + (f.z - .5) * .9 * fk;
      a *= 1. + sh * .9; a *= .86 + .28 * gr.x;
      gRough = clamp(gRough + sh * .4 + (gr.y - .5) * .15, .2, 1.);
      gSheen = cloth ? 1. : .35;
      if (hide) { float rub = vS.y * smoothstep(.4, .7, gr.y); a = mix(a, a * 1.6 + .02, rub * .5); gRough = mix(gRough, .35, rub * .5); }
      ${worn ? `float hem = smoothstep(.75, .1, vOP.y) * (.4 + gr.x); a = mix(a, a * .7 + vec3(.035, .028, .02), sat1(hem) * .6);` : ''}
    } else if (fur) {
      if (k == 21) {
        float wob = texture2D(uNoise, vOP.zy * .35 + vOP.x * .1).r;
        float leg = smoothstep(1.0, .7, vOP.y);
        float c = mix(vOP.z * 1.5 + vOP.y * .35, vOP.y * 2.2, leg) + wob * 1.3;
        float st = abs(fract(c) - .5) * 2.; float wd = .25 + .3 * texture2D(uNoise, vOP.zy * .9).g;
        float stripe = smoothstep(wd, wd - .12, st) * smoothstep(-.7, -.1, on.y) * smoothstep(.15, .5, vOP.y) * smoothstep(2.3, 1.7, vOP.z);
        a = mix(a, a * vec3(.16, .13, .12), stripe * .9);
      }
      a *= 1. + sh * ${worn ? '1.4' : '.9'}; bump = ${worn ? '1.3' : '.6'}; gSheen = .6; }
    else if (skin) { a *= 1. + sh * .8 + (gr.x - .5) * .5; gRough = clamp(gRough + sh * .5, .15, 1.); bump = .8; }
    else if (hard) {
      float scr = smoothstep(.22, .4, sh);
      a *= 1. + (sh - scr * .3) * .7;
      gRough = clamp(gRough + (gr.x - .5) * .3 + sh * .4, .08, 1.);
      // grime gathers in the creases; paint chips where the plate is exposed
      float dirt = sat1(cav * 1.6 + (gr.x - .55) * 1.2);
      a = mix(a, a * vec3(.45, .4, .36), dirt * .6); gRough = mix(gRough, .8, dirt * .5);
      if (k == 9 || k == 12) {
        float chip = sat1(gr.z * smoothstep(.55, .75, gr.x) * .8 + scr * .5) * (1. - dirt);
        a = mix(a, vec3(.2, .19, .18), chip * .7); gMetal = mix(gMetal, .9, chip * .7); gRough = mix(gRough, .4, chip);
        a = mix(a, vec3(.3, .29, .28), vS.y * smoothstep(.3, .6, gr.y) * .6);
      } else { gRough = max(gRough, .26); float rub = vS.y * smoothstep(.35, .65, gr.y); a = mix(a, a * 1.4 + .05, rub * .5); gRough = mix(gRough, .24, rub * .6); }
      bump = .6;
    } else { a *= 1. + sh * .8 + (gr.x - .5) * .4; }
    vec2 uv = w.y > w.x && w.y > w.z ? p.xz : w.x > w.z ? p.zy : p.xy;
    gN = bumpN(gWN, vWP, uv, nn * bump);
  }
  diffuseColor.rgb = a * (1. - vA.z * .7);
  gEm = a * vA.z * 5. * uFx.w;
`;
// uHit: rgb and strength. Positive strength is a hit flash over the whole body; negative is an aura on the silhouette.
const ACTOR_LIGHT = `
  { vec3 V = normalize(cameraPosition - vWP); vec3 N = inverseTransformDirection(normal, viewMatrix);
    float nv = max(dot(N, V), 0.); float fr = pow(1. - max(dot(gWN, V), 0.), 3.5);
    vec3 rt = normalize(cross(vec3(0., 1., 0.), V) + 1e-4);
    vec3 K = normalize(V * .7 - rt * .6 + vec3(0., .55, 0.));
    float key = sat1(dot(N, K) * .6 + .4);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uFill * (.25 + 1.05 * key * key) * gAO;
    float side = sat1(dot(gWN, normalize(rt * .8 + vec3(0., .6, 0.) - V * .3)) * .8 + .35);
    reflectedLight.indirectSpecular += uRimC * fr * gRim * (.18 + .9 * side) * mix(.5, 1., gAO) * mix(vec3(1.), diffuseColor.rgb * 3. + .35, .5);
    reflectedLight.indirectSpecular += (diffuseColor.rgb * 1.5 + .02) * (uFill + uAmb * .5) * gSheen * pow(1. - nv, 2.5) * .8;
    if (uHit.a > 0.) totalEmissiveRadiance += uHit.rgb * uHit.a * (.25 + fr * 1.5);
    else totalEmissiveRadiance += uHit.rgb * -uHit.a * (.03 + pow(1. - max(dot(gWN, V), 0.), 2.5) * 2.2); }`;
// Pre-integrated skin: red light bleeds past the terminator and glows through thin parts.
const SKIN = k => `{ float nl = dot(gWN, uSunD); vec3 wrapL = max(vec3(0.), (vec3(nl) + vec3(.5, .25, .15)) / vec3(1.5, 1.25, 1.15)) - max(nl, 0.);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uKey * max(wrapL, 0.) * .45 * ${k} * gAO;
  ${SSS('diffuseColor.rgb * vec3(1., .35, .2)', k)} }`;
const DISSOLVE = `if (uFx.x < .999) { float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (d > uFx.x) discard; }`;

const withSat = s => ({ ...s, fHead: '#define sat1(x) clamp(x, 0., 1.)\n' + (s.fHead || '') });
const P = (m, s) => patch(m, withSat(s));

let lite = false;
export const setLite = v => { lite = v; };

// o: { tint, glow, actor, worn, det, double, world, hull, snow }
export function modelMat(o = {}) {
  const uni = { uTint: U(new THREE.Color(o.tint ?? 0xffffff)), uGlowC: U(new THREE.Color(o.glow ?? 0x66bbff)), uFx: U(new THREE.Vector4(1, o.snow || 0, 0, o.emit ?? 1)), uDet: U(o.det ?? 1.5), uHit: o.hit || U(new THREE.Vector4()) };
  const mat = new THREE.MeshStandardMaterial({ side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  mat.u = uni;
  const rich = !lite;
  if (rich) uni.tDetail = tDetail;
  const shape = rich && (o.actor || o.world);
  return P(mat, {
    sun: rich && !!o.world,
    key: 'model' + (o.actor ? 'A' : '') + (o.worn ? 'W' : '') + (o.world ? 'S' : '') + (o.hull ? 'H' : '') + (lite ? 'L' : ''), uniforms: uni,
    vHead: MODEL_V + (shape ? 'attribute vec2 aS; varying vec2 vS;' : ''), vMain: MODEL_VM + (shape ? 'vS = aS;' : ''),
    fHead: MODEL_F + 'uniform vec4 uHit;' + (rich ? DETAIL_F : '') + (shape ? (o.world ? MODEL_POM : 'varying vec2 vS;') : ''),
    fSurf: (o.actor ? DISSOLVE : '') + (rich ? (o.actor ? actorSurf(o.worn) : sceneSurf(o.world, o.hull)) : 'float gSheen = 0., gRim = 1.;' + modelSurf),
    fLight: o.actor ? ACTOR_LIGHT + (rich ? `if (gSss > 0.) ${SKIN('gSss')}` : '') : rich ? SCENE_LIGHT : '',
  });
}

// ------------------------------------------------------------------ scanned props
export function propMat(kit, o = {}) {
  const mat = new THREE.MeshStandardMaterial({ side: o.cut ? THREE.DoubleSide : THREE.FrontSide });
  const rel = !!o.relief;
  return P(mat, {
    key: 'prop' + (o.cut ? 'C' : '') + (rel ? 'R' : ''), sun: rel, uniforms: { tA: U(kit.map), tN: U(kit.nrm), tM: U(kit.metal) },
    vHead: 'attribute vec3 aTint; attribute vec4 aX; varying vec3 vTint; varying vec4 vX; varying vec2 vT;' + (rel ? 'attribute vec2 aS; varying vec2 vS;' : ''),
    vMain: 'vTint = aTint; vX = aX; vT = uv;' + (rel ? 'vS = aS;' : ''),
    fHead: 'uniform sampler2D tA, tN, tM; varying vec3 vTint; varying vec4 vX; varying vec2 vT;' + (rel ? `
      varying vec2 vS; float pLod; float pomH(vec2 uv){ return textureLod(tM, uv, pLod).g; } ${POM_GLSL}` : ''),
    fSurf: `vec2 uv = vT; vec2 gdx = dFdx(vT), gdy = dFdy(vT);
      ${rel ? `{
        vec3 toP = vWP - cameraPosition; float dist = length(toP); vec3 rd = toP / dist;
        vec3 dp1 = dFdx(vWP), dp2 = dFdy(vWP); vec3 gn = normalize(cross(dp1, dp2)); vec3 c1 = cross(dp2, gn), c2 = cross(gn, dp1);
        float inv = 1. / max(dot(dp1, c1), 1e-12);
        vec3 gU = (c1 * gdx.x + c2 * gdy.x) * inv, gV = (c1 * gdx.y + c2 * gdy.y) * inv;
        float foot = max(length(dp1), length(dp2)), footMin = max(min(length(dp1), length(dp2)), 1e-5);
        float D = vS.x > 0. ? min(vS.y, .1 / vS.x) : vS.y;
        // stay inside this prop's cell of the atlas
        D = min(D, .004 / max(max(length(gU), length(gV)), 1e-4));
        float pK = (1. - smoothstep(uPom.y * .5, uPom.y * .8, dist)) * smoothstep(1., 3., D / footMin) * step(.5, uPom.x);
        if (pK > .01) {
          pLod = max(0., log2(max(length(gdx), length(gdy)) * .6 * float(textureSize(tM, 0).x)));
          float c = -dot(rd, gWN); vec3 rt = rd + gWN * c; bool open = false; float bend = .5 * vS.x * dot(rt, rt);
          float cc = bend > 1e-3 ? max(c, .03) : max(c, .18), Dm = D * pK, tEnd = pomSpan(cc, bend, Dm, open), hit;
          vec2 duv = vec2(dot(gU, rt), dot(gV, rt));
          float t = pomMarch(vT, duv, cc, bend, Dm, tEnd, open, pomSteps(cc, tEnd / foot) * .75 + 2., hit);
          if (t < 0.) { if (pK > .6) discard; t = tEnd; }
          uv = vT + duv * t;
          float lc = dot(uSunD, gWN);
          if (lc > 0. && uPom.z > .5) gSun = mix(1., pomShadow(uv, vec2(dot(gU, uSunD - gWN * lc), dot(gV, uSunD - gWN * lc)), lc, Dm, hit), pK);
        }
      }` : ''}
      vec4 t = textureGrad(tA, uv, gdx, gdy); ${o.cut ? 'if (t.a < .45) discard;' : ''}
      vec3 nm = textureGrad(tN, uv, gdx, gdy).rgb; vec3 a = t.rgb * vTint; gRough = nm.b; gAO = vX.x; gMetal = max(vX.z, textureGrad(tM, uv, gdx, gdy).r * .85);
      gN = bumpN(gWN, vWP, uv, (nm.xy * 2. - 1.) * .9);
      ${o.cut ? '' : `{ // weathering
        vec3 w1 = texture2D(uNoise, vWP.xz * .4 + vWP.y * .3).rgb; float l = dot(t.rgb, vec3(.33));
        gRough = clamp(gRough + (w1.g - .5) * .14, .05, 1.);
        float moss = uAge.y * smoothstep(.55, .85, w1.r * .8 + max(gWN.y, 0.) * .25 + (.2 - l)) * (1. - gMetal);
        a = mix(a, vec3(.045, .06, .02) * (.5 + l * 3.), moss * .65); gRough = mix(gRough, .95, moss);
        a *= 1. - uAge.z * smoothstep(.3, .8, w1.g) * .5;
        float dust = sat1(uAge.w * smoothstep(.6, .95, gWN.y) * (.3 + w1.r));
        a = mix(a, mix(a, vec3(.2, .17, .13), .6), dust * .5); gRough = mix(gRough, .9, dust); gMetal *= 1. - dust * .6;
      }`}
      float s = smoothstep(.45, .8, gWN.y + (nm.g - .5) * .8 + (.2 - dot(t.rgb, vec3(.33))) * .6) * vX.w * uSnow; a = mix(a, vec3(.62, .66, .74), s); gRough = mix(gRough, .75, s); gMetal *= 1. - s;
      diffuseColor.rgb = a; gEm = a * uBake * vX.y * 4.;`,
    fLight: o.cut ? SSS('diffuseColor.rgb * vec3(1.1, 1.2, .6)', '.5') : '',
  });
}

// ------------------------------------------------------------------ bodies
// dyes: array of 8 [r,g,b,amount] in linear space.
// form: 'host' gives a daemonhost's glossy hide with light moving under it; 'gild' turns the head to gold.
export function bodyMat(b, o = {}) {
  const dyes = Array.from({ length: 8 }, (_, i) => new THREE.Vector4(...(o.dyes?.[i] || [1, 1, 1, 0])));
  const form = { host: 1, gild: 2, stone: 3 }[o.form] || 0, k = b.female ? 0.85 : 1;
  const uni = {
    tA: U(b.map), tN: U(b.nrmMap), tM: U(b.mask), uDye: U(dyes), uMean: U(b.mean.map(m => Math.max(.01, m ** 2.2))),
    uFx: U(new THREE.Vector4(1, o.metal || 0, b.calm ? .5 : 1, o.eyeGlow || 0)), uHit: o.hit || U(new THREE.Vector4()), uSkin: U(new THREE.Color(o.skin ?? 0xffffff)),
    uJaw: U(new THREE.Vector4(0, b.eye[1] - 0.03 * k, b.eye[2] - 0.08 * k, form)), uGlowC: U(new THREE.Color(o.glow ?? 0xffc060)),
  };
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  mat.u = uni;
  return P(mat, {
    key: 'body' + form + (lite ? 'L' : ''), uniforms: uni,
    vHead: 'attribute float aJaw; uniform vec4 uJaw; varying vec2 vT; varying vec3 vOP;', vMain: 'vT = uv; vOP = position;',
    vBegin: `if (uJaw.x > 0. && aJaw > 0.) { float an = uJaw.x * aJaw, c = cos(an), s = sin(an); vec2 d = transformed.yz - uJaw.yz;
      transformed.yz = uJaw.yz + vec2(d.x * c - d.y * s, d.x * s + d.y * c); }`,
    fHead: 'uniform sampler2D tA, tN, tM; uniform vec4 uDye[8]; uniform float uMean[8]; uniform vec4 uFx, uHit, uJaw; uniform vec3 uSkin, uGlowC; varying vec2 vT; varying vec3 vOP;',
    fSurf: `${DISSOLVE}
      vec4 t = texture2D(tA, vT); if (t.a < .4) discard;
      ivec2 ms = textureSize(tM, 0); int r = int(texelFetch(tM, clamp(ivec2(vT * vec2(ms)), ivec2(0), ms - 1), 0).r * 255. / 32. + .5);
      float hairK = r == 0 || r == 5 ? texture2D(tM, vT).g : 0.; if (r == 5) r = 0;
      vec3 a = t.rgb; float l = dot(a, vec3(.3, .59, .11)); float gSheen = r == 1 || r == 2 || r == 7 ? .5 : 0.; float gRim = 1. - hairK * .7;
      vec4 dye = uDye[r]; float skin = r == 0 ? 1. - hairK : 0.;
      ${lite ? 'gRough = r == 6 ? .15 : r == 0 ? mix(.5, .72, hairK) : r == 3 ? .45 : .8;' : `vec3 nm = texture2D(tN, vT).rgb; gRough = clamp(nm.b, .3, .95); gN = bumpN(gWN, vWP, vT, (nm.xy * 2. - 1.) * .9);`}
      if (r == 0) { vec4 hd = uDye[5]; float det = clamp(1. + (l / uMean[5] - 1.) * .6, .5, 1.7); a = mix(a * uSkin, mix(a, hd.rgb * det, hd.a), hairK); gRough = mix(gRough, .72, hairK); }
      else if (r == 6) { a = mix(a, dye.rgb, dye.a); gEm = dye.rgb * uFx.w * 6.; }
      else { float det = clamp(1. + (l / uMean[r] - 1.) * .8 * uFx.z, .35, 1.9); a = mix(a, dye.rgb * det, dye.a); }
      if (r == 4 && dye.a > 0.) gRough = .45;
      if (r == 3) gRough = min(gRough, .5);
      if (uFx.y > 0.) { gMetal = uFx.y; gRough = mix(gRough, .3, uFx.y); }
      ${form === 1 ? `
      if (r != 6) { vec3 hairC = a;
        float det = r == 0 || r == 4 ? clamp(l / max(uMean[0], .05), .45, 1.35) : clamp(1. + (l / uMean[r] - 1.) * .25, .8, 1.2);
        a = uSkin * det; gRough = .34; skin = 1.; gSheen = 0.;
        ${lite ? '' : `if (r != 0 && r != 4) {
          // lean musculature drawn over the borrowed frame
          vec2 q = vec2(abs(vOP.x), vOP.y); float fr = smoothstep(.0, .08, vOP.z) * step(q.x, .2);
          float pec = smoothstep(.0, .02, q.y - (1.29 + q.x * .25)) * smoothstep(.2, .1, q.x) * smoothstep(1.46, 1.36, q.y);
          float gq = (q.y - (1.285 + q.x * .25)) * 60.; float groove = exp(-gq * gq) * smoothstep(.17, .1, q.x) + exp(-q.x * 90.) * .7;
          vec2 ab = vec2(q.x - .04, mod(q.y - 1.1, .06) - .03);
          float abs6 = step(q.y, 1.28) * step(1.1, q.y) * exp(-dot(ab * vec2(30., 45.), ab * vec2(30., 45.)));
          float rib = smoothstep(.09, .13, q.x) * step(q.y, 1.3) * (.5 + .5 * sin((q.y + q.x * .6) * 160.)) * .5;
          float h = (pec * .6 + abs6 * .7 - groove - rib * .5) * fr;
          a *= 1. + h * .22; gAO = 1. - sat1(groove * fr) * .4;
          vec3 dpx = dFdx(vWP), dpy = dFdy(vWP); vec3 r1 = cross(dpy, gWN), r2 = cross(gWN, dpx); float dd = dot(dpx, r1);
          gN = normalize(abs(dd) * normalize(mix(gWN, gN, .25)) - sign(dd) * (dFdx(h) * r1 + dFdy(h) * r2) * .012);
        }
        vec2 q = vec2(vOP.x + vOP.z * .6, vOP.y - vOP.z * .4);
        vec3 n1 = texture2D(uNoise, q * 1.7).rgb; float n2 = texture2D(uNoise, q * 2.9 + n1.r * .3).b;
        float vein = (1. - smoothstep(0., .1, n2)) * smoothstep(.4, .65, n1.g);
        float limb = r == 0 ? .25 : 1.;
        gEm += uGlowC * vein * limb * (1.2 + .8 * sin(uTime * 2. - vOP.y * 9. - abs(vOP.x) * 8.));`}
        gEm = gEm * (1. - hairK) + uGlowC * uSkin * .08 * (1. - hairK); a = mix(a, hairC, hairK); gRough = mix(gRough, .6, hairK); skin *= 1. - hairK;
      }` : form === 2 ? `
      if (r != 6) {
        float det = clamp(l / max(mix(uMean[0], uMean[5], hairK), .03), .35, 1.5);
        a = uSkin * (.55 + .45 * det); gMetal = 1.; gRough = mix(.3 + (1. - min(det, 1.)) * .3, .42, hairK); skin = 0.; gSheen = 0.; gRim = 1.; gAO = clamp(.4 + det * .6, 0., 1.);
      }` : form === 3 ? `
      if (r == 0 || r == 4) { float det = clamp(l / max(uMean[0], .05), .3, 1.6); a = mix(uSkin * det * det, a, hairK); gRough = .75; skin = .3; }` : ''}
      diffuseColor.rgb = a;`,
    fLight: `${ACTOR_LIGHT}
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.10, .035, .02) * skin * (uFill + uAmb + .2);
      ${lite ? '' : `if (skin > .01) ${SKIN('skin')}`}
      reflectedLight.directSpecular *= 1. - hairK * .6; reflectedLight.indirectSpecular *= 1. - hairK * .5;`,
  });
}

// ------------------------------------------------------------------ foliage cards
export function leafMat(map, o = {}) {
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 });
  return P(mat, {
    key: 'leaf', uniforms: { tA: U(map), tN: U(map.nrm || FLAT) },
    vHead: 'attribute vec3 aTint; attribute vec4 aX; varying vec3 vTint; varying vec4 vX; varying vec2 vT;',
    vBegin: 'float sw = aX.z; transformed.x += sin(uTime * 1.3 + position.x * .3 + position.z * .2) * sw * .12; transformed.z += cos(uTime * 1.1 + position.z * .4) * sw * .08;',
    vMain: 'vTint = aTint; vX = aX; vT = uv;',
    fHead: 'uniform sampler2D tA, tN; varying vec3 vTint; varying vec4 vX; varying vec2 vT;',
    fSurf: `vec4 t = texture2D(tA, vT); if (t.a < .4) discard; gWN = normalize(vWN);
      vec3 nm = texture2D(tN, vT).rgb; gN = bumpN(gWN, vWP, vT, (nm.xy * 2. - 1.) * .5);
      vec3 a = t.rgb * vTint; a = mix(a, vec3(.8, .84, .9), vX.w * uSnow * smoothstep(.1, .4, dot(t.rgb, vec3(.33)) + gWN.y * .3));
      diffuseColor.rgb = a; gAO = vX.x; gRough = nm.b; gEm = a * uBake * vX.y * 4.;`,
    fLight: SSS('diffuseColor.rgb * vec3(1.1, 1.2, .6)', '.35'),
  });
}

// ------------------------------------------------------------------ decals
// Stains, cracks and markings laid over floors and walls. aX: ao, baked lamp, opacity.
export function decalMat(map) {
  const mat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return P(mat, {
    key: 'decal', uniforms: { tA: U(map), tN: U(map.nrm || FLAT) },
    vHead: 'attribute vec3 aTint; attribute vec4 aX; varying vec3 vTint; varying vec4 vX; varying vec2 vT;', vMain: 'vTint = aTint; vX = aX; vT = uv;',
    fHead: 'uniform sampler2D tA, tN; varying vec3 vTint; varying vec4 vX; varying vec2 vT;',
    fSurf: `vec4 t = texture2D(tA, vT); vec3 nm = texture2D(tN, vT).rgb;
      diffuseColor = vec4(t.rgb * vTint, t.a * vX.z); gRough = mix(nm.b, .2, uWet * .6); gAO = vX.x;
      gN = bumpN(gWN, vWP, vT, nm.xy * 2. - 1.); gEm = diffuseColor.rgb * uBake * vX.y * 4.;`,
  });
}

// ------------------------------------------------------------------ water, lava, ice
export function liquidMat(o = {}) {
  const mat = new THREE.MeshStandardMaterial({ roughness: .08, metalness: 0, transparent: !!o.alpha, opacity: o.alpha || 1 });
  const uni = { uC1: U(new THREE.Color(o.c1 ?? 0x0a1a20)), uC2: U(new THREE.Color(o.c2 ?? 0x000000)), uL: U(new THREE.Vector4(o.scale ?? .08, o.speed ?? 1, o.wave ?? 1, o.emit ?? 0)) };
  return P(mat, {
    key: 'liquid' + (o.emit ? 'E' : ''), uniforms: uni, fHead: 'uniform vec3 uC1, uC2; uniform vec4 uL;',
    fSurf: `vec2 p = vWP.xz * uL.x; float t = uTime * uL.y * .02;
      vec3 a = texture2D(uNoise, p + vec2(t, t * .6)).rgb, b = texture2D(uNoise, p * 2.3 - vec2(t * 1.3, -t)).rgb;
      ${o.emit ? `float c = smoothstep(.0, .5, a.b * .6 + b.r * .6); diffuseColor.rgb = vec3(.02); gRough = .8;
        gEm = mix(uC2 * uL.w, uC1 * uL.w * .15, c) * (.8 + .4 * b.g);`
      : `gN = normalize(vec3((a.r - .5 + (b.g - .5) * .6) * .25 * uL.z, 1., (a.g - .5 + (b.r - .5) * .6) * .25 * uL.z));
        diffuseColor.rgb = mix(uC1, uC2, a.r); gRough = .06 + (b.g - .5) * .04; gMetal = 0.;`}`,
  });
}

// Glowing or solid-coloured merged geometry, with a little wear in colour and roughness.
export function plainMat() {
  if (surfCache.has('__plain')) return surfCache.get('__plain');
  const mat = P(new THREE.MeshStandardMaterial(), {
    key: 'plain', vHead: 'attribute vec3 aTint; attribute vec4 aX; varying vec3 vTint; varying vec4 vX;', vMain: 'vTint = aTint; vX = aX;',
    fHead: 'varying vec3 vTint; varying vec4 vX;',
    // aX: ao, glow*8, metal, rough
    fSurf: `vec3 an = abs(gWN); vec2 q = an.y > an.x && an.y > an.z ? vWP.xz : an.x > an.z ? vWP.zy : vWP.xy;
      vec3 w = texture2D(uNoise, q * .7).rgb; float solid = 1. - step(.01, vX.y);
      diffuseColor.rgb = vTint * mix(1., .85 + .3 * w.r, solid); gAO = vX.x; gEm = vTint * vX.y * 8.; gMetal = vX.z;
      gRough = vX.w + ((w.r - .5) * .2 + (w.g - .5) * .15) * solid;
      gN = bumpN(gWN, vWP, q, (w.rg - .5) * .08 * solid);`,
  });
  surfCache.set('__plain', mat); return mat;
}
export const surfacesReady = () => Promise.all([...surfCache.values()].map(m => m.ready));
