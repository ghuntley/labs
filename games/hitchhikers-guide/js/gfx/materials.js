// Shared physically based surfaces. Vertex colour carries tint; its alpha carries baked occlusion.
// Relief is ray marched (parallax occlusion mapping) and clipped where a ray leaves the face or
// grazes past a curved silhouette. Every surface also carries imperfections, weathering and worn edges.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { ALBEDO } from './baked.js';

export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 1 }, uPane: { value: new THREE.Color(0.5, 0.6, 0.8) }, uLamp: { value: 1 }, uRain: { value: 0 }, uPulse: { value: 0 }, uPlayer: { value: new THREE.Vector3() },
  uNoise: { value: null }, uGrime: { value: null }, uLeafTint: { value: new THREE.Color(1, 1, 1) }, uSunV: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) },
  uBounce: { value: new THREE.Color(0, 0, 0) }, uRimC: { value: new THREE.Color(0, 0, 0) }, uAge: { value: 1 },
};
// pom: 0 off, 1 light (phones), 2 moderate, 3 full, 4 finest
export const settings = { detail: true, pom: 3 };
const POM = [null, { steps: 8, min: 4, far: 9, shadow: 0 }, { steps: 14, min: 6, far: 16, shadow: 0 }, { steps: 28, min: 10, far: 30, shadow: 10 }, { steps: 40, min: 14, far: 45, shadow: 14 }];

// roughness scale, metalness, normal strength, weathering, relief depth (fraction of a repeat)
const SURF = {
  marble: [0.55, 0, 0.5, 0.3], wood: [0.7, 0, 0.7, 0.3], darkwood: [0.6, 0, 0.8, 0.3, 0.006], floor: [0.65, 0, 0.9, 0.5, 0.008], planks: [0.9, 0, 1, 0.7, 0.02],
  metal: [0.8, 0.6, 0.8, 0.4, 0.006], plaster: [1, 0, 0.6, 0.4], oldplaster: [1, 0, 1, 0.8, 0.012], checker: [0.5, 0, 0.7, 0.3, 0.006],
  linen: [1, 0, 1, 0.2], velvet: [1, 0, 1, 0.2], carpet: [1, 0, 1, 0.3, 0.008], leather: [0.7, 0, 1, 0.3, 0.006], fur: [1, 0, 1.4, 0.4],
  granite: [0.75, 0, 1, 0.6, 0.008], siding: [0.9, 0, 1, 0.5, 0.02], cragrock: [1, 0, 1.0, 0.6, 0.05], blocks: [0.9, 0, 1, 0.6, 0.025],
  stone: [1, 0, 1.1, 0.8, 0.05], fieldstone: [1, 0, 1.1, 0.8, 0.045], brick: [0.95, 0, 1.1, 0.7, 0.018], shingle: [0.9, 0, 1, 0.6, 0.025], rooftile: [0.85, 0, 1.1, 0.6, 0.04],
  bark: [1, 0, 1.2, 0.6, 0.04], rock: [1, 0, 1.1, 0.7, 0.05], concrete: [0.95, 0, 0.9, 0.7, 0.006], asphalt: [0.9, 0, 1, 0.7, 0.008],
  paving: [0.9, 0, 1, 0.7, 0.02], cobble: [0.85, 0, 1.1, 0.7, 0.035], sandstone: [0.95, 0, 1.1, 0.7, 0.03],
  grass: [1, 0, 1, 0.8, 0.02], drygrass: [1, 0, 1, 0.8, 0.02], soil: [1, 0, 1, 0.8, 0.03], mud: [0.6, 0, 1.1, 0.6, 0.03], tracks: [0.65, 0, 1.1, 0.6, 0.035], sand: [1, 0, 1, 0.5, 0.02],
  regolith: [1, 0, 1.1, 0.7, 0.03], regolith2: [1, 0, 1.1, 0.7, 0.035], cracked: [1, 0, 1.1, 0.7, 0.03],
  rust: [0.9, 0.35, 1, 0.8, 0.012], grime: [0.75, 0.4, 1, 0.9, 0.015], plate: [0.7, 0.75, 1, 0.5, 0.012], corrugated: [0.75, 0.55, 1.1, 0.6, 0.025],
  tiles: [0.45, 0, 0.9, 0.3, 0.01], terrazzo: [0.5, 0, 0.6, 0.3, 0.004], mosaic: [0.7, 0, 1, 0.6, 0.015], greytiles: [0.6, 0, 0.9, 0.4, 0.008],
  hull: [0.9, 0.25, 1, 0.25, 0.012], hull2: [0.95, 0.4, 1.1, 0.7, 0.018],
};
export const reliefOf = n => SURF[n]?.[4] || 0;
const DOUBLE = new Set(['linen', 'velvet', 'fur']);
// Light that travels a little way inside the surface.
const SCATTER = { marble: [0.9, 0.7, 0.55], linen: [0.6, 0.6, 0.55], velvet: [0.5, 0.4, 0.4], fur: [0.6, 0.55, 0.5], leather: [0.3, 0.15, 0.1] };
// Manufactured surfaces get seams between panels, in metres.
const SEAMS = { metal: [1.6, 1.2], concrete: [4, 3] };
// What shows through where an edge is worn.
const WORN = { metal: [0.75, 0.75, 0.78], hull: [0.6, 0.6, 0.62], hull2: [0.55, 0.52, 0.5], grime: [0.5, 0.5, 0.48], rust: [0.5, 0.45, 0.4], plate: [0.8, 0.8, 0.8], corrugated: [0.7, 0.7, 0.7] };

export function noiseTexture() {
  if (U.uNoise.value) return U.uNoise.value;
  const N = 256, d = new Uint8Array(N * N * 4);
  let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = (cells) => { const g = Float32Array.from({ length: cells * cells }, r); return (x, y) => {
    const fx = x / N * cells, fy = y / N * cells, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const at = (a, b) => g[((b % cells) * cells) + (a % cells)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; }; };
  const chans = [0, 1, 2].map(c => [4, 8, 16, 32, 64].map(n => layer(c === 2 ? n * 2 : n)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    for (let c = 0; c < 3; c++) { let t = 0, a = 0.5, n = 0; for (const l of chans[c]) { t += l(x, y) * a; n += a; a *= 0.55; } d[(y * N + x) * 4 + c] = Math.max(0, Math.min(255, ((t / n - 0.5) * 1.8 + 0.5) * 255)); }
    d[(y * N + x) * 4 + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (U.uNoise.value = t);
}

// Smudges (r), fine scratches (g), specks and chips (b), drips (a).
export function grimeTexture() {
  if (U.uGrime.value) return U.uGrime.value;
  const N = 512; let s = 4242; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = draw => {
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'lighter';
    const wrap = f => { for (const x of [-N, 0, N]) for (const y of [-N, 0, N]) { g.setTransform(1, 0, 0, 1, x, y); f(g); } };
    draw(g, wrap); return g.getImageData(0, 0, N, N).data;
  };
  const blobs = Array.from({ length: 46 }, () => [r() * N, r() * N, 20 + r() * 70, 0.08 + r() * 0.22]);
  const smudge = layer((g, wrap) => wrap(g => { for (const [x, y, R, a] of blobs) { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); } }));
  const lines = Array.from({ length: 90 }, () => [r() * N, r() * N, r() * 6.28, 10 + r() * 70, 0.15 + r() * 0.5, (r() - 0.5) * 20]);
  const scratch = layer((g, wrap) => wrap(g => { g.lineWidth = 1; for (const [x, y, a, l, o, b] of lines) { g.strokeStyle = `rgba(255,255,255,${o})`; g.beginPath(); g.moveTo(x, y); const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; g.quadraticCurveTo((x + ex) / 2 + b, (y + ey) / 2 - b, ex, ey); g.stroke(); } }));
  const drips = Array.from({ length: 60 }, () => [r() * N, r() * N, 1 + r() * 6, 60 + r() * 220, 0.1 + r() * 0.35]);
  const drip = layer((g, wrap) => wrap(g => { for (const [x, y, w, l, a] of drips) { const q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x, y, w, l); } }));
  const nz = noiseTexture().image.data, d = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, j = ((y >> 1) * 256 + (x >> 1)) * 4, k = (((y * 3) & 255) * 256 + ((x * 3) & 255)) * 4;
    d[i] = Math.min(255, smudge[i] * 1.6 + nz[j] * 0.35); d[i + 1] = scratch[i];
    d[i + 2] = Math.min(255, nz[k + 2] * 0.8 + (r() < 0.004 ? 120 : r() * 40)); d[i + 3] = Math.max(8, Math.min(255, drip[i] * 1.8 + 8));
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return (U.uGrime.value = t);
}

const VHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWind; uniform vec3 uPlayer;';
const FHEAD = '#include <common>\nvarying vec3 vW; varying float vAO; uniform float uTime; uniform float uWet; uniform sampler2D uNoise; uniform vec3 uSunV; uniform vec3 uSunC; uniform vec3 uBounce; uniform vec3 uRimC; uniform float uAge;';

// Light bounced off the ground and a soft rim, shared by every lit surface.
const FILL = `{ vec3 wn = inverseTransformDirection(normal, viewMatrix);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (.55 - .45*wn.y) * (1.-metalnessFactor) * vAO;
  float nvF = saturate(dot(normal, normalize(vViewPosition)));
  reflectedLight.indirectSpecular += uRimC * pow(1.-nvF, 4.) * (.4+.6*saturate(wn.y*.5+.5)) * vAO * (1.-roughnessFactor*.6); }`;

// Patch a standard material with world position, baked occlusion, packed normals and optional extras.
export function patch(mat, key, o = {}) {
  noiseTexture();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VHEAD + (o.vhead || ''))
      .replace('#include <color_vertex>', '#include <color_vertex>\nvAO = 1.;\n#ifdef USE_COLOR_ALPHA\nvAO = vColor.a; vColor.a = 1.;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vbegin || ''))
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp4 = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
        wp4 = instanceMatrix * wp4;
        #endif
        vW = (modelMatrix * wp4).xyz;`);
    let f = sh.fragmentShader.replace('#include <common>', FHEAD + (o.fhead || ''))
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', `vec3 nT = vec3(.5,.5,1.);
        ${o.nt || `#ifdef USE_NORMALMAP
        nT = texture2D(normalMap, vNormalMapUv).xyz;
        #endif`}
        float roughnessFactor = roughness * nT.b;
        ${o.rough || ''}
        roughnessFactor = clamp(mix(roughnessFactor, .12, uWet * .7 * smoothstep(.6, .95, inverseTransformDirection(normalize(vNormal), viewMatrix).y)), .04, 1.);`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.metal || ''))
      .replace('#include <normal_fragment_maps>', o.normal || `#ifdef USE_NORMALMAP
        vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
        normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.indirectSpecular *= vAO; reflectedLight.directDiffuse *= mix(1., vAO, .35);
        ${o.fill === false ? '' : FILL}
        ${o.light || ''}`)
      .replace('#include <opaque_fragment>', (o.out || '') + '\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const cache = new Map();
export const isTex = n => n in ALBEDO;
// Does this surface carry edge distances for wear, bevels and clipped silhouettes?
const BARE = new Set(['glow', 'lamp', 'pane', 'screen', 'clear', 'glass', 'mirror', 'globe', 'quilt', 'wallpaper', 'curtain', 'rug', 'chalk', 'panel', 'windows', 'leaf', 'cloth2', 'petal']);
export const hasEdges = n => !BARE.has(n) && !n.startsWith('scan');

export function material(name) {
  if (!cache.has(name)) cache.set(name, make(name).catch(e => { cache.delete(name); throw e; }));
  return cache.get(name);
}
export const gainFor = n => { const a = ALBEDO[n]; if (!a) return 1; const l = a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1; return Math.min(1.8, Math.max(0.9, Math.sqrt(0.3 / l))); };

// ---------------------------------------------------------------- the full surface
// aEdge: distance in uv units to the -u, -v, +u, +v borders of a flat face. Values above 500 mean the
// face is joined to its neighbours there and its silhouette must not be cut.
const SURF_V = 'attribute vec4 aEdge; varying vec4 vEdge; varying vec2 vSuv;';
const surfHead = (tier, mapped) => `
uniform sampler2D uGrime, tH; uniform vec4 uS; uniform vec4 uS2; uniform vec3 uWorn, uSSS; uniform vec2 uSeam;
varying vec4 vEdge; varying vec2 vSuv;
${tier ? `#define POM_STEPS ${tier.steps}\n#define POM_MIN ${tier.min}.\n#define POM_FAR ${tier.far}.\n#define POM_SHADOW ${tier.shadow}` : ''}
${mapped ? '#define MAPPED' : ''}
float H(vec2 p, float l){ return textureLod(tH, p, l).r; }
`;
const SURF_MAP = `
  vec3 gP = -vViewPosition; float gDist = length(gP); vec3 gV = -gP / gDist;
  vec3 gN = normalize(vNormal);
  #ifdef DOUBLE_SIDED
  gN *= gl_FrontFacing ? 1. : -1.;
  #endif
  vec3 dpx = dFdx(gP), dpy = dFdy(gP); vec2 dux = dFdx(vSuv), duy = dFdy(vSuv);
  vec3 c1 = cross(dpy, gN), c2 = cross(gN, dpx); float det = dot(dpx, c1);
  det = abs(det) < 1e-12 ? 1e-12 : det;
  vec3 gU = (c1*dux.x + c2*duy.x) / det, gVv = (c1*dux.y + c2*duy.y) / det; // uv per metre
  float uvPerM = max(length(gU), 1e-4); vec3 tU = gU / uvPerM, tV = gVv / max(length(gVv), 1e-4);
  bool canCut = vEdge.x < 500.; vec4 edge = (canCut ? vEdge : vEdge - 1000.) / uvPerM; // metres to each border
  float eMin = min(min(edge.x, edge.z), min(edge.y, edge.w));
  vec2 eSize = vec2(edge.x + edge.z, edge.y + edge.w);
  vec2 suv = vSuv; float cav = 1., selfSh = 1., pomK = 0.;
  #ifdef POM_STEPS
  vec3 dnx = dFdx(gN), dny = dFdy(gN);
  {
    float depth = uS.x / uvPerM; // metres of relief
    depth = min(depth, min(eSize.x, eSize.y) * .12);
    float foot = max(length(dux), length(duy)) * 512.;
    pomK = (1. - smoothstep(POM_FAR*.6, POM_FAR, gDist)) * (1. - smoothstep(6., 14., foot));
    depth *= pomK;
    if (depth > 1e-4) {
      float lod = max(0., log2(foot) - .5);
      float cs = max(dot(gN, gV), .08);
      vec3 lat = -(gV - gN*cs); float ll = length(lat); lat /= max(ll, 1e-4);
      float slope = cs / max(ll, 1e-3); // descent per metre travelled sideways
      vec2 dir = vec2(dot(lat, gU), dot(lat, gVv));
      // curvature along the ray, from how the normal turns across the pixel
      float curv = max(0., (dot(dnx, dpx) + dot(dny, dpy)) / max(dot(dpx,dpx) + dot(dpy,dpy), 1e-10));
      curv = curv * depth > .004 ? curv : 0.;
      float reach = depth / max(slope, .12);
      bool grazes = false;
      if (curv > 0.) { float apex = slope / curv; if (.5*slope*apex < depth) { reach = 2.*apex; grazes = true; } else reach = min(reach, apex); }
      float n = mix(float(POM_STEPS), POM_MIN, cs);
      float ds = reach / n, s = 0., prevGap = 1., gap = 0., d = 0.; bool hit = false;
      for (int i = 0; i <= POM_STEPS; i++) {
        if (float(i) > n) break;
        s = ds * float(i);
        d = (s*slope - .5*curv*s*s) / depth;
        gap = (1. - H(vSuv + dir*s, lod)) - d;
        if (gap <= 0.) { hit = true; break; }
        prevGap = gap;
      }
      if (hit && s > 0.) { float w = prevGap / max(prevGap - gap, 1e-4); s -= ds*(1.-w); d = (s*slope - .5*curv*s*s) / depth; }
      if (!hit && grazes) discard;
      vec2 off = dir*s; vec2 offM = off / uvPerM;
      if (canCut && (offM.x < -edge.x || offM.x > edge.z || offM.y < -edge.y || offM.y > edge.w)) discard;
      suv = vSuv + off;
      float h = H(suv, lod);
      cav = mix(1., .62 + .38*smoothstep(0., .8, h), pomK);
      #if POM_SHADOW > 0
      float lc = dot(gN, uSunV);
      if (lc > .02 && d > .03) {
        vec3 ll2 = uSunV - gN*lc; float l2 = max(length(ll2), 1e-3);
        vec2 ldir = vec2(dot(ll2/l2, gU), dot(ll2/l2, gVv)) * (depth / max(lc/l2, .15));
        float occ = 0.;
        for (int i = 1; i <= POM_SHADOW; i++) {
          float t = float(i) / float(POM_SHADOW) * d;
          occ = max(occ, (H(suv + ldir*t, lod+1.) - (1. - d + t)) * (1. - t/d*.6) * 6.);
        }
        selfSh = 1. - saturate(occ) * .75 * pomK;
      }
      #endif
    }
  }
  #endif
  #ifdef MAPPED
  diffuseColor *= textureGrad(map, suv, dux, duy);
  #endif
  // imperfections, projected from the dominant axis
  vec3 wN = inverseTransformDirection(gN, viewMatrix); vec3 aN = abs(wN);
  vec2 gq = aN.y > .7 ? vW.xz : aN.x > aN.z ? vW.zy : vW.xy;
  vec4 grime = texture2D(uGrime, gq*.45);
  vec4 grime2 = texture2D(uGrime, gq*1.7 + .37);
  float age = uS.y * uAge;
`;
const SURF_COLOR = `{
  float w1 = texture2D(uNoise, vW.xz*.043 + vW.y*.031).r, w2 = texture2D(uNoise, vec2(vW.x+vW.z, vW.y*.25)*.21).g;
  diffuseColor.rgb *= mix(1., (.78 + .44*w1) * (.9 + .2*w2), min(age, 1.2));
  // rain streaks down walls, dust settles on ledges, dirt gathers at the foot
  float wall = 1. - smoothstep(.5, .8, aN.y);
  diffuseColor.rgb *= 1. - grime.a * wall * .28 * age;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*.8 + vec3(.05,.045,.04), saturate(wN.y) * grime.r * .35 * age);
  diffuseColor.rgb *= 1. - .25*age*(1.-smoothstep(0., .5, vW.y + grime2.b*.3))*wall*step(-.5, vW.y);
  diffuseColor.rgb *= .94 + .12*grime2.b;
  diffuseColor.rgb *= 1. - uWet*.35;
}
// worn edges
float wearW = min(.035, min(eSize.x, eSize.y)*.18);
float worn = (1. - smoothstep(0., wearW, eMin + (grime2.b-.45)*wearW*1.6 + (grime.r-.3)*wearW)) * uS.z;
worn = saturate(worn*1.6) * step(.0001, wearW);
diffuseColor.rgb = mix(diffuseColor.rgb, uWorn.r < 0. ? diffuseColor.rgb*1.35 + .03 : uWorn, worn*.7);
// seams between panels
vec2 seamN = vec2(0.); float seam = 0.;
if (uSeam.x > 0. && min(eSize.x, eSize.y) > 1.2) {
  vec2 sp = gq / uSeam; sp.x += .5*mod(floor(sp.y), 2.);
  vec2 sf = (fract(sp) - .5) * uSeam, sd = uSeam*.5 - abs(sf);
  float sw = max(.006, gDist*.0015), fadeS = 1. - smoothstep(15., 40., gDist);
  vec2 g2 = (1. - smoothstep(vec2(0.), vec2(sw*2.), sd)) * fadeS;
  seam = max(g2.x, g2.y); seamN = sign(sf) * g2 * .5;
  float tone = fract(sin(dot(floor(sp), vec2(12.9898, 78.233)))*43758.5453);
  diffuseColor.rgb *= (1. - seam*.6) * mix(1., .95 + .1*tone, fadeS);
}`;
const SURF_ROUGH = `
  roughnessFactor += (grime.r - .3) * .22 * uS.w + grime2.g * .25 * uS.w + (grime2.b - .5) * .08;
  roughnessFactor = mix(roughnessFactor, uWorn.r < 0. ? roughnessFactor*.8 : .3, worn*.7) + seam*.2;`;
const SURF_NORMAL = `
  #ifdef USE_NORMALMAP
  vec3 mapN = vec3((nT.xy*2.-1.)*normalScale, 0.); mapN.z = sqrt(max(1.-dot(mapN.xy,mapN.xy), .05));
  normal = normalize(tbn * mapN);
  #endif
  { // micro-bevel: the normal rolls over toward each border
    float bw = max(min(.012, min(eSize.x, eSize.y)*.1), 1e-4);
    vec4 b = 1. - smoothstep(vec4(0.), vec4(bw), edge);
    normal = normalize(normal + (tU*(b.z-b.x) + tV*(b.w-b.y)) * .9);
    if (seam > 0.) { vec3 ax = aN.y > .7 ? vec3(1,0,0) : aN.x > aN.z ? vec3(0,0,1) : vec3(1,0,0), ay = aN.y > .7 ? vec3(0,0,1) : vec3(0,1,0);
      normal = normalize(normal + mat3(viewMatrix) * (ax*seamN.x + ay*seamN.y)); }
    normal = normalize(normal + (tU + tV) * grime2.g * .08 * uS.w);
  }`;
const SURF_LIGHT = `
  reflectedLight.directDiffuse *= selfSh; reflectedLight.directSpecular *= selfSh;
  reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= mix(1., cav, .7); reflectedLight.directDiffuse *= mix(1., cav, .5);
  if (uS2.x > 0.) { // subsurface scattering: wrapped light and light passing through
    float nl = dot(normal, uSunV); float wrapL = saturate((nl + .5)/1.5) - saturate(nl);
    float thru = pow(saturate(dot(gV, -normalize(uSunV + normal*.4))), 4.);
    reflectedLight.directDiffuse += diffuseColor.rgb * uSSS * uSunC * (max(wrapL, 0.)*.35 + thru*.3) * uS2.x;
  }`;

// o: { map, nmap, hmap, rough, metal, nscale, wear, depth, edge, imp, worn, sss, seam, side }
function surface(o) {
  const tier = o.hmap ? POM[settings.pom] : null;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: o.map || null, normalMap: o.nmap || null, roughness: o.rough, metalness: o.metal || 0, normalScale: new THREE.Vector2(o.nscale ?? 1, o.nscale ?? 1), side: o.side || THREE.FrontSide, envMapIntensity: o.env ?? 1 });
  const key = `surf${tier ? settings.pom : 0}${o.map ? 'm' : ''}${o.color || ''}`;
  return patch(mat, key, {
    uniforms: { tH: { value: o.hmap || null }, uS: { value: new THREE.Vector4(o.depth || 0, o.wear ?? 0.5, o.edge ?? 0.6, o.imp ?? 0.6) }, uS2: { value: new THREE.Vector4(o.sss ? 1 : 0, 0, 0, 0) },
      uWorn: { value: new THREE.Vector3(...(o.worn || [-1, 0, 0])) }, uSSS: { value: new THREE.Vector3(...(o.sss || [0, 0, 0])) }, uSeam: { value: new THREE.Vector2(...(o.seam || [0, 0])) } },
    vhead: SURF_V, vbegin: 'vEdge = aEdge; vSuv = uv;', fhead: surfHead(tier, !!o.map),
    map: SURF_MAP, color: (o.color || '') + SURF_COLOR,
    nt: '#ifdef USE_NORMALMAP\nnT = textureGrad(normalMap, suv, dux, duy).xyz;\n#endif',
    rough: SURF_ROUGH, metal: 'if (uWorn.r >= 0.) metalnessFactor = mix(metalnessFactor, .9, worn*.7);',
    normal: SURF_NORMAL, light: SURF_LIGHT,
  });
}

function chalkTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#1f2e28'; g.fillRect(0, 0, 1024, 512);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.025)'; g.beginPath(); g.ellipse(r() * 1024, r() * 512, 60 + r() * 120, 20 + r() * 40, r(), 0, 7); g.fill(); }
  g.strokeStyle = g.fillStyle = 'rgba(235,240,230,0.8)'; g.lineWidth = 3; g.font = 'italic 40px Georgia, serif';
  ['p = 2^-∞', 'φ → ∞', 'B(v) = -1/n ∑', 'Tea + Brownian motion', '2^267709 : 1', '⇒ ∞ improbability?'].forEach((t, i) => g.fillText(t, 50 + (i % 2) * 480 + r() * 20, 100 + Math.floor(i / 2) * 140 + r() * 20));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}


function unlit(key, frag, uniforms, extra = {}) {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, ...extra });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec2 vQ;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.)).xyz; vQ = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow, uLamp, uTime, uRain; uniform vec3 uPane; uniform sampler2D uNoise; varying vec3 vW; varying vec2 vQ;').replace('#include <color_fragment>', frag);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

async function make(name) {
  const base = { vertexColors: true };
  noiseTexture(); grimeTexture();
  if (isTex(name)) {
    const [r, m, n, wear = 1, depth = 0] = SURF[name] || [1, 0, 1, 1];
    // phones march only the surfaces whose relief reads most
    const march = depth > 0 && (settings.pom > 1 || (settings.pom === 1 && depth >= 0.018));
    const det = settings.detail || settings.pom > 0;
    const [map, nmap, hmap] = await Promise.all([tex(`tex/${name}.webp`), det ? tex(`tex/${name}_n.webp`, { srgb: false }) : null, march ? tex(`tex/${name}_h.webp`, { srgb: false }) : null]);
    const mat = surface({ map, nmap, hmap, rough: nmap ? r : Math.min(1, 0.35 + r * 0.6), metal: m, nscale: n, wear, depth, edge: DOUBLE.has(name) ? 0 : 0.6, imp: r < 0.8 ? 0.8 : 0.4,
      worn: WORN[name], sss: SCATTER[name], seam: SEAMS[name], side: DOUBLE.has(name) ? THREE.DoubleSide : THREE.FrontSide });
    mat.color.setScalar(gainFor(name));
    return mat;
  }
  if (name.startsWith('scan')) { // scanned objects sharing an atlas
    const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`, { repeat: false }), settings.detail || settings.pom ? tex(`tex/${name}_n.webp`, { srgb: false, repeat: false }) : null]);
    const mat = new THREE.MeshStandardMaterial({ ...base, map, normalMap: nmap, roughness: nmap ? 1 : 0.75, metalness: 0, side: THREE.DoubleSide });
    mat.color.setScalar(1.15);
    return patch(mat, 'scan', { fhead: 'uniform sampler2D uGrime;', color: 'diffuseColor.rgb *= 1. - uWet*.35;', rough: 'roughnessFactor += (texture2D(uGrime, vW.xy*.8+vW.z*.5).r-.3)*.2;' });
  }
  switch (name) {
    case 'glow': return unlit('glow', 'diffuseColor.rgb *= vColor.rgb * 3. * uGlow;');
    case 'lamp': return unlit('lamp', 'diffuseColor.rgb *= vColor.rgb * (.3 + 1.5*uLamp) * (.9 + .1*sin((vW.x+vW.z)*400.));');
    case 'pane': return unlit('pane', `{ vec2 q = vQ; vec2 w = vec2(vW.x+vW.z, vW.y);
      float n = texture2D(uNoise, w*.35).r, n2 = texture2D(uNoise, w*1.7).g, n3 = texture2D(uNoise, vec2(w.x*.9, 3.1)).b;
      float hills = (1.-smoothstep(-.02,.02,q.y - (.3 + (n3-.5)*.5)));
      float trees = smoothstep(.52, .6, n*.7 + n2*.35 + (.55-q.y)*.6);
      float cl = texture2D(uNoise, vec2(w.x*.2 + uTime*(.01+uRain*.08), w.y*.5)).g;
      vec3 c = uPane * mix(1.25 - q.y*.5, .55, hills) * (.8+.4*cl);
      c = mix(c, uPane*.16*(.7+.6*n2), trees);
      if (uRain > 0.) { // rain running down the glass
        vec2 g = vec2(w.x*40., w.y*3.); float col = floor(g.x); float h = fract(sin(col*91.7)*4375.5);
        float run = fract(g.y*.5 + uTime*(.6+h) + h*7.); float drop = (1.-smoothstep(0.,.08,abs(fract(g.x)-.5)*.3)) * smoothstep(.0, .05, run) * (1.-smoothstep(.05,.4,run)) * step(.5, h);
        c += uPane*drop*.8 + uPane*.1*step(.93, fract(sin(dot(floor(w*60.), vec2(12.9,78.2)))*43758.5));
      }
      diffuseColor.rgb = c; }`);
    case 'screen': return unlit('screen', `{ vec2 q = vQ; float row = floor(q.y*18.); float h = fract(sin(row*91.7 + floor(uTime*.7)*.37)*4375.5);
      float bar = step(.3, fract(q.y*18.)) * step(q.x, .15 + h*.7) * step(.08, q.x) * step(.12, q.y) * step(q.y, .88);
      float wave = 1.-smoothstep(0., .03, abs(q.y - .5 - .2*sin(q.x*12. + uTime*3.)*sin(q.x*3.+uTime)));
      float scan = .8 + .2*sin(q.y*240.); float roll = .9 + .1*sin(q.y*4. - uTime*2.);
      diffuseColor.rgb = vColor.rgb * (.12 + bar*.55*step(.5, h) + wave*.9 + .1*(1.-length(q-.5))) * scan * roll * 1.8; }`);
    case 'clear': { // see-through glass: reflections strengthen toward grazing angles
      const mat = new THREE.MeshStandardMaterial({ ...base, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide });
      return patch(mat, 'clear', { fhead: 'uniform sampler2D uGrime;', fill: false, rough: 'roughnessFactor += texture2D(uGrime, vW.xy*1.3+vW.z).r*.12;',
        out: `{ float f = pow(1.-saturate(abs(dot(normal, normalize(vViewPosition)))), 4.); diffuseColor.a = clamp(.1 + f*.7 + dot(reflectedLight.directSpecular, vec3(.3))*.5, 0., .9); outgoingLight = outgoingLight*.6 + diffuseColor.rgb*.08; }` });
    }
    case 'glass': return patch(new THREE.MeshStandardMaterial({ ...base, roughness: 0.08, metalness: 0.8, envMapIntensity: 1.5 }), 'glass', { fhead: 'uniform sampler2D uGrime;', rough: 'vec4 g = texture2D(uGrime, vW.xy*.9+vW.zy*.4); roughnessFactor += g.r*.18 + g.g*.2;' });
    case 'mirror': return new THREE.MeshStandardMaterial({ ...base, roughness: 0.04, metalness: 1, envMapIntensity: 1.4 });
    case 'gloss': return surface({ rough: 0.28, metal: 0.05, wear: 0.15, edge: 0.35, imp: 0.9, sss: [0.25, 0.22, 0.2] });
    case 'paint': return surface({ rough: 0.45, metal: 0.1, wear: 0.35, edge: 0.7, imp: 0.7, worn: [0.5, 0.5, 0.52], seam: [2, 1.5] });
    case 'steel': return surface({ rough: 0.32, metal: 1, wear: 0.3, edge: 0.5, imp: 1, color: 'diffuseColor.rgb *= .9 + .2*texture2D(uNoise, vec2(gq.x*.5, gq.y*20.)).b;' });
    case 'gold': return surface({ rough: 0.22, metal: 1, wear: 0.1, edge: 0.3, imp: 0.6, env: 1.3 });
    case 'globe': { const map = await tex('tex/earth.webp', { clampV: true }); return patch(new THREE.MeshStandardMaterial({ ...base, map, roughness: 0.4 }), 'globe', { color: 'diffuseColor.rgb = diffuseColor.rgb*2.2;' }); }
    case 'quilt': case 'wallpaper': case 'curtain': case 'rug': {
      const [map, nmap] = await Promise.all([tex(`tex/${name}.webp`, { repeat: name !== 'rug' }), settings.detail ? tex(`tex/${name === 'wallpaper' ? 'plaster' : 'linen'}_n.webp`, { srgb: false }) : null]);
      const o = { ...base, map, normalMap: nmap, roughness: nmap ? 1 : 0.92, normalScale: new THREE.Vector2(0.6, 0.6) };
      if (name === 'curtain') o.side = THREE.DoubleSide;
      if (name === 'rug') Object.assign(o, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      return patch(new THREE.MeshStandardMaterial(o), 'flat' + name, name === 'curtain' ? { light: 'reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * .12 * pow(saturate(dot(-normalize(vViewPosition), uSunV)), 2.);' } : {});
    }
    case 'chalk': return patch(new THREE.MeshStandardMaterial({ ...base, map: chalkTexture(), roughness: 0.9 }), 'chalk');
    case 'panel': case 'windows': {
      const [map, em] = await Promise.all([tex(`tex/${name}.webp`), tex(`tex/${name}_e.webp`)]);
      const mat = new THREE.MeshStandardMaterial({ ...base, map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: name === 'panel' ? 2.2 : 1.2, roughness: 0.5, metalness: 0.25 });
      return patch(mat, name, name === 'panel' ? { light: 'totalEmissiveRadiance *= .55 + .6*step(.45, texture2D(uNoise, floor(vW.xy*6.)*.013 + floor(uTime*3.)*.071).r);' } : { uniforms: {}, light: 'totalEmissiveRadiance *= uGlow;' , fhead: 'uniform float uGlow;' });
    }
    case 'leaf': {
      const map = await tex('tex/foliage.webp', { repeat: false });
      const mat = new THREE.MeshStandardMaterial({ ...base, map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 });
      mat.shadowSide = THREE.DoubleSide; mat.color.setScalar(1.25);
      return patch(mat, 'leaf', {
        vbegin: `{ vec3 ip = vec3(0.);
          #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
          #endif
          float ph = ip.x*.3 + ip.z*.2 + position.x*.7;
          float k = uWind * clamp(position.y*.1, 0., 1.2);
          transformed.x += sin(uTime*1.3+ph)*.12*k + sin(uTime*4.1+ph*3.+position.z)*.025*k;
          transformed.z += cos(uTime*1.1+ph)*.08*k; }`,
        fhead: 'uniform vec3 uLeafTint;',
        map: `{ vec4 tx = texture2D(map, vMapUv);
          vec2 dx = dFdx(vMapUv*2048.), dy = dFdy(vMapUv*2048.); float lod = max(0., .5*log2(max(dot(dx,dx), dot(dy,dy))));
          tx.a *= 1. + lod*.22; // keep distant crowns full
          diffuseColor *= tx; }`,
        color: 'diffuseColor.rgb *= uLeafTint * (.85 + .3*texture2D(uNoise, vW.xz*.05+vW.y*.03).r);',
        normal: 'normal = normalize(vNormal);',
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 3.);
          float wrapL = saturate(dot(normal, uSunV)*.5+.5);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * vec3(1.,1.05,.8) * (back*.22 + .05*wrapL); }`,
      });
    }
    case 'petal': // thin petals and leaves, lit through from behind
      return patch(new THREE.MeshStandardMaterial({ ...base, side: THREE.DoubleSide, roughness: 0.55 }), 'petal', {
        light: `{ float back = pow(saturate(dot(-normalize(vViewPosition), uSunV)), 2.);
          reflectedLight.directDiffuse += diffuseColor.rgb * uSunC * (.04 + .22*back) * vAO; }` });
    case 'cloth2': {
      const map = await tex('tex/linen.webp');
      return patch(new THREE.MeshStandardMaterial({ ...base, map, side: THREE.DoubleSide, roughness: 0.95 }), 'cloth2', {
        vbegin: 'transformed += normal * sin(uTime*1.7 + position.x*3. + position.y*2. + position.z*2.) * .025;' });
    }
    default: return surface({ rough: 0.68, wear: 0.4, edge: 0.5, imp: 0.5, color: 'diffuseColor.rgb *= .9 + .2*texture2D(uNoise, vW.xz*.7+vW.y*.6).r;' });
  }
}
