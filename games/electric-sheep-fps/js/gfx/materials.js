// Physically based surfaces. Scanned sets carry normal xy and roughness in one map.
// Static geometry carries baked lamp light (aBake) and per-vertex emission and gloss (aMat).
// Scanned surfaces also carry a displacement map, marched per pixel (parallax occlusion mapping)
// with self-shadowing and silhouettes cut at open corners and around curved forms.
import * as THREE from './three.js';
import { loadTex } from './assets.js';

export const U = {
  uTime: { value: 0 },
  uNoise: { value: null },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflK: { value: new THREE.Vector4(0, 0, 0, 0) },
  uBake: { value: 1 }, uGlow: { value: 1 }, uWet: { value: 0 },
  uRim: { value: new THREE.Vector4(0.5, 0.6, 0.8, 0.3) }, uFill: { value: new THREE.Vector3(0.05, 0.05, 0.05) },
  uWin: { value: 1 }, uTorch: { value: new THREE.Vector4(0, 0, 0, 0) }, uTorchD: { value: new THREE.Vector3(0, 0, -1) }, uDecay: { value: 0 },
  uSunD: { value: new THREE.Vector4(0, 1, 0, 0) }, uSunC: { value: new THREE.Vector3() },
  uAge: { value: new THREE.Vector4(0.5, 1, 1, 1) }, uDustC: { value: new THREE.Vector3(0.32, 0.29, 0.25) },
};

// tex, metres per tile, neutral (tintable), roughness scale, metal, normal strength, mode, relief depth in metres
const D = (tex, size, o = {}) => ({ tex, size, n: 0, r: 1, m: 0, k: 1, mode: '', pom: 0, ...o });
export const MATS = {
  asphalt: D('asphalt', 4, { n: 1, mode: 'wet', pom: 0.012 }), paving: D('paving', 3, { mode: 'wet', pom: 0.025 }), roof: D('roof', 3, { n: 1, mode: 'wet', pom: 0.015 }),
  cfloor: D('cfloor', 4, { n: 1, mode: 'floor', pom: 0.008 }), polish: D('polish', 4, { age: 0.5, n: 1, r: 0.5, mode: 'floor', pom: 0.004 }),
  marble: D('marble', 3, { n: 1, sss: 0.12, age: 0.4, r: 0.45, mode: 'floor', pom: 0.003 }), mtiles: D('mtiles', 7, { n: 1, k: 0.6, age: 0.5, r: 0.5, mode: 'floor', pom: 0.008 }), terrazzo: D('terrazzo', 2.5, { r: 1.6, mode: 'floor', pom: 0.004 }),
  parquet: D('parquet', 3, { age: 0.5, r: 0.7, mode: 'floor', pom: 0.006 }), boards: D('boards', 3, { r: 0.85, mode: 'floor', pom: 0.018 }), lam: D('lam', 2.5, { r: 0.7, mode: 'floor', pom: 0.005 }),
  lino: D('lino', 2, { n: 1, r: 0.8, mode: 'floor', pom: 0.004 }), tiles: D('tiles', 1.6, { r: 0.6, pom: 0.012 }), dtiles: D('dtiles', 2.4, { mode: 'floor', pom: 0.015 }), carpet: D('carpet', 2.5, { age: 0.5, n: 1, pom: 0.006 }),
  concrete: D('concrete', 3, { n: 1, pom: 0.012 }), grime: D('grime', 3.5, { pom: 0.015 }), brick: D('brick', 2.2, { pom: 0.045 }), ybrick: D('ybrick', 2.5, { pom: 0.04 }), block: D('block', 2.5, { n: 1, pom: 0.04 }),
  plaster: D('plaster', 3, { n: 1, k: 0.7, pom: 0.004 }), peel: D('peel', 3, { pom: 0.012 }), paper: D('paper', 2.5, { pom: 0.008 }), damage: D('damage', 3, { pom: 0.025 }), stone: D('stone', 3, { n: 1, pom: 0.05 }), ceil: D('ceil', 3, { n: 1, r: 1.3, pom: 0.012 }),
  wood: D('wood', 1.5, { pom: 0.008 }), walnut: D('walnut', 1.5, { age: 0.5, r: 0.6, pom: 0.004 }), panels: D('panels', 3, { pom: 0.04 }), planks: D('planks', 2.5, { pom: 0.03 }), osb: D('osb', 2, { pom: 0.01 }),
  metal: D('metal', 2, { seam: 1.5, n: 1, m: 0.8, r: 0.9, k: 0.6, pom: 0.008 }), rust: D('rust', 2, { m: 0.3, pom: 0.008 }), corr: D('corr', 2.5, { n: 1, m: 0.6, pom: 0.04 }), rcorr: D('rcorr', 2.5, { m: 0.3, pom: 0.035 }),
  shutter: D('shutter', 2.5, { n: 1, m: 0.5, pom: 0.03 }), grate: D('grate', 2, { n: 1, m: 0.7, pom: 0.02 }),
  leather: D('leather', 1, { n: 1, r: 0.8, pom: 0.006 }), fabric: D('fabric', 1, { sss: 0.25, age: 0.5, n: 1, pom: 0.004 }), velvet: D('velvet', 1.2, { sss: 0.25, age: 0.5, n: 1, pom: 0.006 }), jacquard: D('jacquard', 1.2, { sss: 0.25, age: 0.5, n: 1, pom: 0.006 }),
  dust: D('dust', 5, { age: 0.25, n: 1, mode: 'ground', k: 1.2, pom: 0.06 }), cracked: D('cracked', 4, { age: 0.25, n: 1, mode: 'ground', pom: 0.06 }), rock: D('rock', 4, { age: 0.25, n: 1, k: 1.3, pom: 0.12 }), cliff: D('cliff', 6, { age: 0.25, n: 1, k: 1.3, pom: 0.2 }),
  grass: D('grass', 4, { sss: 0.3, age: 0.3, n: 1, pom: 0.025 }), gravel: D('gravel', 2.5, { age: 0.25, n: 1, pom: 0.05 }), rubble: D('rubble', 4, { age: 0.25, pom: 0.12 }), bark: D('bark', 1.5, { age: 0.25, pom: 0.06 }), straw: D('straw', 1.5, { sss: 0.2, age: 0.3, pom: 0.02 }), burnt: D('burnt', 4, { age: 0.25, mode: 'ground', pom: 0.06 }),
  facade: D('facade', 6, { n: 1, pom: 0.06 }), cladding: D('cladding', 4, { n: 1, pom: 0.06 }),
  // untextured: gloss and metal come per vertex
  plain: D(null, 1, { mode: 'plain' }),
  glow: D(null, 1, { mode: 'glow' }),
  glass: D(null, 1, { mode: 'glass' }),
  win: D(null, 1, { mode: 'win' }),
  water: D(null, 1, { mode: 'water' }),
  mirror: D(null, 1, { mode: 'mirror' }),
};

export const NOISE = `
uniform sampler2D uNoise; uniform float uTime;
float nz(vec2 p){ return texture2D(uNoise, p*0.0625).r; }
float nz2(vec2 p){ return texture2D(uNoise, p*0.0625).g; }
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
`;

export function makeNoise() {
  const S = 256, data = new Uint8Array(S * S * 4);
  let s = 1234567; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const layer = (cells, oct) => {
    const out = new Float32Array(S * S); let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const c = cells << o, g = Float32Array.from({ length: c * c }, r);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const fx = x / S * c, fy = y / S * c, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = g[iy * c + ix], b = g[iy * c + (ix + 1) % c], cc = g[((iy + 1) % c) * c + ix], d = g[((iy + 1) % c) * c + (ix + 1) % c];
        out[y * S + x] += amp * ((a + (b - a) * u) * (1 - v) + (cc + (d - cc) * u) * v);
      }
      tot += amp; amp *= 0.5;
    }
    let lo = 9, hi = -9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return out.map(v => (v - lo) / (hi - lo));
  };
  const A = layer(8, 5), B = layer(16, 4), C = layer(4, 3);
  for (let i = 0; i < S * S; i++) { data[i * 4] = A[i] * 255; data[i * 4 + 1] = B[i] * 255; data[i * 4 + 2] = C[i] * 255; data[i * 4 + 3] = r() * 255; }
  const t = new THREE.DataTexture(data, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  U.uNoise.value = t; return t;
}

const VERT_PARS = `attribute vec3 aBake; attribute vec4 aMat; varying vec3 vBake; varying vec4 vMat; varying vec3 vW; varying vec3 vWN;`;
const VERT = `vBake = aBake; vMat = aMat; vW = (modelMatrix*vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);`;
const FRAG_PARS = `varying vec3 vBake; varying vec4 vMat; varying vec3 vW; varying vec3 vWN;
uniform float uBake, uGlow, uWet, uWin, uDecay; uniform vec4 uTorch; uniform vec3 uTorchD; uniform sampler2D uRefl; uniform mat4 uReflM; uniform vec4 uReflK;
${NOISE}
vec3 reflAt(vec2 off, float rough){
  vec4 c = uReflM*vec4(vW,1.0); vec2 uv = c.xy/c.w + off;
  float lod = rough*9.0;
  vec3 s = textureLod(uRefl, uv, lod).rgb;
  float st = 0.004 + rough*0.05;
  s += textureLod(uRefl, uv+vec2(0.0,st), lod).rgb + textureLod(uRefl, uv-vec2(0.0,st), lod).rgb;
  return clamp(s/3.0, vec3(0.0), vec3(6.0));
}`;
// Keeps stray values and pin-point highlights out of the reflections and the bloom.
export const CLEAN = `{ uvec3 ex = floatBitsToUint(outgoingLight) & uvec3(0x7f800000u); outgoingLight = any(equal(ex, uvec3(0x7f800000u))) ? vec3(0.0) : clamp(outgoingLight, vec3(0.0), vec3(48.0)); }`;

// mode-specific surface code, run after roughness and metalness are known
const SURF = {
  '': `roughnessFactor = clamp(dt.b*roughness, 0.05, 1.0);`,
  plain: `roughnessFactor = vMat.y; metalnessFactor = vMat.z; diffuseColor.rgb *= 0.9+0.2*nz(vW.xz*3.0+vW.y*2.0);`,
  wet: `roughnessFactor = clamp(dt.b*roughness, 0.05, 1.0);
    { float p = nz(vW.xz*0.35)*0.7+nz2(vW.xz*1.3)*0.3; float pud = smoothstep(0.62,0.72,p)*min(uWet*2.0,0.8);
      float w = uWet*(0.55+0.45*smoothstep(0.3,0.6,p));
      diffuseColor.rgb *= mix(1.0, 0.55, w); roughnessFactor = mix(roughnessFactor, 0.45, w*0.8); roughnessFactor = mix(roughnessFactor, 0.3, pud);
      flat_ = max(pud*0.6, w*0.3); refl = w*0.4+pud*0.4; }`,
  floor: `roughnessFactor = clamp(dt.b*roughness*(0.8+0.4*nz(vW.xz*0.5)), 0.05, 1.0); refl = (1.0-smoothstep(0.1,0.6,roughnessFactor)); flat_ = refl*0.6;`,
  ground: `roughnessFactor = clamp(dt.b*roughness, 0.05, 1.0);
    { vec3 far_ = texture2D(map, vMapUv*0.173+0.37).rgb; float k = smoothstep(6.0, 40.0, length(vViewPosition));
      diffuseColor.rgb = mix(diffuseColor.rgb, far_*vColor.rgb, k*0.7)*(0.75+0.5*nz(vW.xz*0.05)); }`,
  mirror: `roughnessFactor = 0.05; metalnessFactor = 1.0; refl = 1.0; flat_ = 1.0;`,
  water: `roughnessFactor = 0.06; refl = 1.0; flat_ = 1.0;`,
};

// A hand torch carried at the eye.
export const TORCH = `if (uTorch.w > 0.0) { vec3 tv = vW-uTorch.xyz; float td = length(tv); float tc = dot(tv/td, uTorchD);
  float sp = smoothstep(0.84,0.96,tc)*0.8+smoothstep(0.55,0.95,tc)*0.3;
  float nd = clamp(dot(normal, normalize(vViewPosition))*0.8+0.2,0.0,1.0);
  irradiance += vec3(1.0,0.93,0.82)*uTorch.w*sp*nd*min(4.0, 7.0/(1.0+td*td*0.07))*(1.0-smoothstep(22.0,36.0,td)); }`;

// Relief quality for the current tier: march steps, reach in metres, self-shadow steps.
export const POM = { steps: 16, far: 18, shade: 6, rich: true };
export function setRelief(q) { Object.assign(POM, { steps: q.pom || 0, far: q.pomFar || 0, shade: q.pomShade || 0, rich: q.detail > 1 }); }

const POM_PARS = () => `uniform sampler2D uHeight; uniform float uDepth;
#define POM_N ${POM.steps}
#define POM_S ${Math.max(1, POM.shade)}
float pomH(vec2 uv, vec2 gx, vec2 gy){ return textureGrad(uHeight, uv, gx, gy).r; }
// March the view ray down through the height field. Returns the hit uv; z is the depth reached (0..1), w < 0 when the ray escaped past an edge.
vec4 pomMarch(vec2 uv, vec2 gx, vec2 gy, vec2 dir, float n, float bend, vec4 edge){
  float st = 1.0/n, d = 0.0, prev = 0.0, gap = 1.0-pomH(uv,gx,gy), pg = gap;
  for (int i=0;i<POM_N;i++){
    if (gap <= 0.0 || float(i) >= n) break;
    prev = d; pg = gap; d += st;
    float t = d; vec2 o = dir*t;
    if (o.x < -edge.x || o.x > edge.y || o.y < -edge.z || o.y > edge.w) return vec4(uv+o, d, -1.0);
    float z = t - bend*t*t;   // a curved surface falls away beneath the ray
    if (z < 0.0) return vec4(uv+o, d, -1.0);
    gap = 1.0-z-pomH(uv+o,gx,gy);
  }
  if (d > 0.0) { float a = pg/max(pg-gap,1e-4); d = mix(prev,d,clamp(a,0.0,1.0));
    // one refinement between the bracketing samples
    float zm = d-bend*d*d, gm = 1.0-zm-pomH(uv+dir*d,gx,gy);
    d = gm > 0.0 ? mix(d, prev+st, gm/max(gm-gap,1e-4)) : mix(prev, d, pg/max(pg-gm,1e-4)); }
  return vec4(uv+dir*d, d-bend*d*d, 1.0);
}
float pomShade(vec2 uv, vec2 gx, vec2 gy, float z, vec2 dir){
  if (z < 0.02) return 1.0; float occ = 0.0;
  for (int i=1;i<=POM_S;i++){ float t = z*float(i)/float(POM_S); float h = pomH(uv+dir*t,gx,gy)-(1.0-z+t); occ = max(occ, h*(1.0-float(i)/float(POM_S+1))*8.0); }
  return 1.0-clamp(occ,0.0,1.0);
}`;
// uv gradients per metre in world space, exact for any mapping
const POM_MAIN = () => `
  vec2 pUv = vMapUv, gX = dFdx(vMapUv), gY = dFdy(vMapUv); float pOcc = 1.0, pLit = 1.0, pK = 0.0;
  { vec3 dpx = dFdx(vW), dpy = dFdy(vW), toEye = cameraPosition-vW; float dist = length(toEye);
    pK = 1.0-smoothstep(${(POM.far * 0.6).toFixed(1)}, ${POM.far.toFixed(1)}, dist);
    float depth = (vMat.z > 0.0 ? min(uDepth, vMat.z) : uDepth)*pK;
    if (depth > 0.0005) {
      vec3 N = normalize(vWN), V = toEye/dist, c1 = cross(dpy,N), c2 = cross(N,dpx); float det = dot(dpx,c1);
      if (abs(det) > 1e-12) {
        vec3 gU = (c1*gX.x+c2*gY.x)/det, gV = (c1*gX.y+c2*gY.y)/det;
        float nv = max(dot(N,V), 0.12); vec3 run = -(V-N*dot(N,V))/nv*depth;
        float rl = length(run); if (rl > depth*5.0) run *= depth*5.0/rl;
        vec2 dir = vec2(dot(gU,run), dot(gV,run));
        float n = floor(mix(float(POM_N), float(POM_N)*0.35, nv)*(0.5+0.5*pK)+0.5);
        float bend = vMat.w*dot(run,run)*0.5/depth;
        vec4 hit = pomMarch(vMapUv, gX, gY, dir, max(n,3.0), bend, vEdge);
        if (hit.w < 0.0) discard;
        pUv = hit.xy;
        float around = pomH(pUv, gX*6.0+gY*2.0, gY*6.0-gX*2.0), deep = pK*clamp(uDepth/0.03, 0.15, 1.0);
        pOcc = mix(1.0, clamp(1.0-(around-(1.0-hit.z))*1.4-hit.z*0.15, 0.55, 1.0), deep);
        ${POM.shade ? `vec3 L = uSunD.xyz; float nl = dot(N,L);
        if (nl > 0.05 && uSunD.w != 0.0) { vec3 lr = (L-N*nl)/max(nl,0.2)*depth; float ll = length(lr); if (ll > depth*4.0) lr *= depth*4.0/ll;
          pLit = mix(1.0, pomShade(pUv, gX, gY, hit.z, vec2(dot(gU,lr), dot(gV,lr))), abs(uSunD.w)*deep); }` : ''}
      }
    } }
  diffuseColor *= textureGrad(map, pUv, gX, gY);`;

// Shared ageing for every surface. uAge: x weathering, y imperfections, z edge wear, w detail (0 on the cheapest tiers).
export const AGE = `uniform vec4 uAge, uSunD; uniform vec3 uDustC, uSunC;
vec2 proj(vec3 p, vec3 n){ vec3 a = abs(n); return a.x>a.y&&a.x>a.z ? p.zy : a.y>a.z ? p.xz : p.xy; }
// Bend a normal by the screen derivatives of a height value.
vec3 bumpN(vec3 pos, vec3 n, float h, float k){ vec3 dx = dFdx(pos), dy = dFdy(pos); vec3 r1 = cross(dy,n), r2 = cross(n,dx); float det = dot(dx,r1);
  vec3 g = sign(det)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(det)*n-k*g+n*1e-12); }
// Light carried through thin matter: leaves, cloth, fur, skin.
vec3 through(vec3 n, vec3 v, vec3 l, vec3 c){ float b = pow(clamp(dot(v,-normalize(l+n*0.4)),0.0,1.0),4.0); return c*(b+0.25*clamp(0.4-dot(n,l),0.0,1.0)); }
`;

function patch(mat, def, height = null) {
  const mode = def.mode, pom = !!height && POM.steps > 0, edged = !!def.tex || mode === 'plain', rich = POM.rich;
  const aged = !!def.tex || mode === 'plain' || mode === 'prop';
  const sss = def.sss || 0;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + (edged ? 'attribute vec4 aEdge; varying vec4 vEdge;' : '')).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT + (edged ? 'vEdge = aEdge;' : ''));
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + AGE + 'uniform vec2 uSurf;' + (edged ? 'varying vec4 vEdge;' : '') + (pom ? POM_PARS().replace('varying vec4 vEdge;', '') : ''));
    const hasN = !!mat.normalMap;
    if (pom) { sh.uniforms.uHeight = { value: height }; sh.uniforms.uDepth = { value: def.pom }; f = f.replace('#include <map_fragment>', POM_MAIN()); }
    const surf = pom ? (SURF[mode] ?? SURF['']).replace('texture2D(map, vMapUv*0.173+0.37)', 'textureGrad(map, pUv*0.173+0.37, gX*0.173, gY*0.173)') : (SURF[mode] ?? SURF['']);
    sh.uniforms.uSurf = { value: new THREE.Vector2(def.tex ? def.size : 1, def.age ?? 1) };
    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      vec3 dt = ${hasN ? (pom ? 'textureGrad(normalMap, pUv, gX, gY).rgb' : 'texture2D(normalMap, vNormalMapUv).rgb') : 'vec3(0.5,0.5,1.0)'};
      float flat_ = 0.0, refl = 0.0, bump = 0.0;
      ${def.tex ? `diffuseColor.rgb *= 0.82+0.36*nz(vW.xz*0.21+vW.y*0.17);` : ''}
      ${surf}
      ${aged ? `{ vec3 an = normalize(vWN); vec2 q = proj(vW, an); float age = uAge.x*uSurf.y*(1.0-step(0.01,vMat.x));
        float broad = texture2D(uNoise, q*0.11).r, fine = texture2D(uNoise, q*0.83+0.4).g;
        // smudges and scuffs break up the gloss
        roughnessFactor = clamp(roughnessFactor+(broad-0.5)*0.3*uAge.y+(fine-0.5)*0.16*uAge.y, 0.04, 1.0);
        ${rich && mode !== 'ground' && (def.age ?? 1) >= 0.5 ? `vec2 sq = vec2(q.x*0.8+q.y*0.6, q.y*0.8-q.x*0.6); float scr = smoothstep(0.72,0.8,texture2D(uNoise, sq*vec2(0.15,5.0)).g)*smoothstep(0.45,0.7,broad)*uAge.y;
        roughnessFactor = clamp(roughnessFactor+scr*0.15,0.04,1.0); diffuseColor.rgb *= 1.0+scr*0.06;` : ''}
        // dust settles on what faces up; grime runs down walls
        float up = smoothstep(0.55,0.95,an.y), side = 1.0-smoothstep(0.3,0.6,abs(an.y));
        float dust = up*smoothstep(0.35,0.75,broad*0.7+fine*0.3)*age*0.4;
        float streak = side*smoothstep(0.5,0.8,texture2D(uNoise, vec2(q.x*0.9, q.y*0.07)).r)*smoothstep(0.3,0.6,broad)*age;
        diffuseColor.rgb = mix(diffuseColor.rgb, uDustC*(0.8+0.4*fine), dust*(1.0-flat_));
        diffuseColor.rgb *= 1.0-streak*0.3*vec3(0.9,1.0,1.15);
        roughnessFactor = mix(roughnessFactor, 0.95, dust); metalnessFactor *= 1.0-dust;
        ${edged ? `float ed = min(min(vEdge.x,vEdge.y),min(vEdge.z,vEdge.w))*uSurf.x;
        if (ed < 0.2) { float chip = smoothstep(0.42,0.62,texture2D(uNoise,q*2.7).g*0.7+fine*0.3+0.12);
          float worn = (ed < -0.5 ? 0.8 : 1.0-smoothstep(0.0,0.012+0.05*chip,ed))*(0.35+0.65*chip)*uAge.z*(1.0-step(0.01,vMat.x));
          ${def.tex ? `diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.35+0.03, worn*0.6); roughnessFactor = mix(roughnessFactor, roughnessFactor*0.8, worn);`
            : `vec3 bare = metalnessFactor > 0.2 ? vec3(0.55,0.55,0.56) : diffuseColor.rgb*1.4+0.04; diffuseColor.rgb = mix(diffuseColor.rgb, bare, worn*0.7);
          if (metalnessFactor > 0.2) { metalnessFactor = mix(metalnessFactor,1.0,worn); roughnessFactor = mix(roughnessFactor,0.3,worn); }`} }` : ''}
        ${mode === 'plain' || def.seam ? `// panel seams across broad faces
        { float sw = (vEdge.x+vEdge.y)*uSurf.x, sh_ = (vEdge.z+vEdge.w)*uSurf.x;
          if (sw > 1.6 && sh_ > 0.9 && sw < 100.0 && vEdge.x >= 0.0) { vec2 cell = vec2(sw,sh_)/max(vec2(1.0),floor(vec2(sw,sh_)/${(def.seam || 1.2).toFixed(2)}+0.5)); vec2 g = abs(fract(vEdge.xz*uSurf.x/cell+0.5)-0.5)*cell;
            float seam = 1.0-smoothstep(0.004,0.012,min(g.x,g.y)); diffuseColor.rgb *= 1.0-seam*0.6; bump -= seam; roughnessFactor = mix(roughnessFactor,0.9,seam); } }` : ''}
        ${mode === 'plain' && rich ? 'bump += (fine-0.5)*0.25*uAge.y;' : ''}
      }` : ''}
      if (uDecay > 0.0) { float dn = nz(vW.xy*0.9+vW.z*0.7)*0.6+nz2(vW.zy*2.3)*0.4; float cr = 1.0-smoothstep(0.0,0.03,abs(dn-0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.55,0.45,0.36)*(0.6+0.8*dn), uDecay*smoothstep(0.3,0.6,dn+uDecay*0.3)); diffuseColor.rgb *= 1.0-cr*uDecay*0.8; }`);
    if (def.card) f = f.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '(gl_FrontFacing || vMat.w > 0.5) ? 1.0 : - 1.0')); // grass cards keep facing the sky
    f = f.replace('#include <normal_fragment_maps>', (hasN ? `{ vec3 mapN = vec3(dt.rg*2.0-1.0, 0.0); mapN.z = sqrt(max(1.0-dot(mapN.xy,mapN.xy),0.05)); mapN.xy *= normalScale*(1.0-flat_); normal = normalize(tbn*mapN); }` : '') +
      (mode === 'plain' || def.seam ? 'normal = bumpN(-vViewPosition, normal, bump, 0.004);' : '') +
      (mode === 'water' ? `{ vec2 q = vW.xz; float k = vMat.w;
        vec2 a = texture2D(uNoise, q*0.09*k+uTime*vec2(0.011,0.017)).rg-0.5, b = texture2D(uNoise, q*0.23*k-uTime*vec2(0.02,0.013)).gr-0.5;
        vec2 o = (a+b*0.6)*vMat.y; woff = o;
        vec3 wn = normalize(vec3(o.x, 1.0, o.y)); normal = normalize((viewMatrix*vec4(wn,0.0)).xyz);
        roughnessFactor = 0.05 + 0.1*smoothstep(20.0,200.0,length(vViewPosition)); }` : ''));
    f = f.replace('void main() {', 'vec2 woff = vec2(0.0);\nvoid main() {');
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uGlow;`);
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      ${hasN ? `{ // baked light still catches the relief of the normal map
        vec3 gN = normalize(vNormal)*faceDirection, upV = normalize((viewMatrix*vec4(0.36,0.84,0.4,0.0)).xyz);
        irradiance += vBake*uBake*clamp(1.0+(dot(normal,upV)-dot(gN,upV))*1.1, 0.6, 1.4); }` : 'irradiance += vBake*uBake;'}
      ${TORCH}
      ${mode === 'wet' || mode === 'floor' || mode === 'water' || mode === 'mirror' ? `
      if (uReflK.x > 0.0 && refl > 0.01 && abs(vW.y-uReflK.y) < 0.6) {
        vec2 off = (dt.rg-0.5)*0.06*(1.0-flat_*0.8) + woff*0.25;
        vec3 rc = reflAt(off, roughnessFactor);
        radiance = mix(radiance, rc, clamp(refl*uReflK.x,0.0,1.0));
      } else if (refl > 0.01) { radiance += vBake*uBake*0.05*refl; }` : ''}`);
    if (pom) f = f.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float oc = mix(pOcc, 1.0, flat_*0.7), li = mix(pLit, 1.0, flat_*0.7);
        reflectedLight.directDiffuse *= li; reflectedLight.directSpecular *= li; reflectedLight.indirectDiffuse *= oc*(uSunD.w < 0.0 ? li : 1.0); reflectedLight.indirectSpecular *= oc; }`);
    if (sss) f = f.replace('#include <opaque_fragment>', `
      { vec3 L = (viewMatrix*vec4(uSunD.xyz,0.0)).xyz, V = normalize(vViewPosition);
        vec3 src = uSunD.w > 0.0 ? uSunC : vBake*uBake*0.5+0.05;
        outgoingLight += through(normal, V, L, diffuseColor.rgb*vec3(1.1,1.0,0.8))*src*${sss.toFixed(2)}; }
      #include <opaque_fragment>`);
    if (mode === 'water') f = f.replace('#include <opaque_fragment>', `
      { float fr = 0.02+0.98*pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),5.0);
        outgoingLight = mix(outgoingLight, radiance + reflectedLight.directSpecular, clamp(fr*1.4+0.15,0.0,1.0));
        float foam = vMat.z*smoothstep(0.55,0.75,nz(vW.xz*1.5+uTime*0.2)+0.25*sin(vW.x*0.8-uTime*1.2));
        outgoingLight = mix(outgoingLight, (irradiance+vBake)*0.6+0.25, foam*0.7); }
      #include <opaque_fragment>`);
    sh.fragmentShader = f.replace('#include <opaque_fragment>', CLEAN + '\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'es-' + mode + (mat.normalMap ? 'n' : '') + (def.tex ? `t${def.seam || 0}${(def.age ?? 1) >= 0.5 ? 's' : ''}` : '') + `.${sss}` + (pom ? `p${POM.steps}.${POM.far}.${POM.shade}` : '') + (rich ? 'r' : '');
  return mat;
}

// Lit windows with a shallow room behind each pane.
function windowMat() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.5 });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + 'varying vec2 vUv2;').replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT + 'vUv2 = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + 'varying vec2 vUv2;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec2 cell = floor(vUv2), p = fract(vUv2); float seed = h21(cell+vMat.w*13.1);
        vec3 N = normalize(vWN), T = normalize(cross(vec3(0,1,0),N)+1e-4), V = normalize(vW-cameraPosition);
        vec3 rd = vec3(dot(V,T), V.y, -abs(dot(V,N))-0.05);
        vec3 ro = vec3(p*2.0-1.0, 0.0); vec3 ext = vec3(1.3,1.2,2.5);
        vec3 inv = 1.0/(rd+1e-4); vec3 tb = (sign(rd)*ext-ro)*inv; tb.z = (-ext.z)*inv.z;
        float t = min(min(tb.x,tb.y),tb.z); vec3 h = ro+rd*t;
        float sh = t==tb.y ? (rd.y>0.0?1.3:0.35) : t==tb.z ? 0.8 : 0.55;
        if (t==tb.z) sh *= mix(1.0,0.4,step(h.y,-0.3+0.5*h21(vec2(floor(h.x*2.5),seed))));
        float t2 = -1.0*inv.z; vec3 h2 = ro+rd*t2;
        if (t2<t && h2.y < -1.2+0.9*h21(vec2(floor(h2.x*2.0),seed+2.0))) sh = 0.25;
        vec3 lp = vec3((seed-0.5)*1.5, 0.9, -1.2); sh *= 1.6/(1.0+dot(h-lp,h-lp)*0.6);
        float blind = step(1.0-fract(seed*7.3)*0.7*step(0.5,fract(seed*3.1)), p.y);
        float on = step(fract(seed*5.7), vMat.y);
        vec3 tint = mix(diffuseColor.rgb, vec3(0.75,0.85,1.0), step(0.8,fract(seed*11.3))*0.7);
        float flick = vMat.z > 0.0 ? 0.75+0.25*sin(uTime*(3.0+seed*9.0)+seed*40.0)*vMat.z : 1.0;
        totalEmissiveRadiance += tint*mix(sh, 0.5, blind)*on*vMat.x*(0.4+0.8*fract(seed*17.1))*flick*uWin;
        diffuseColor.rgb = vec3(0.02,0.025,0.03); }`);
  };
  mat.customProgramCacheKey = () => 'nm-win';
  return mat;
}

function glowMat() {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uGlow: U.uGlow, uTime: U.uTime },
    fog: true, vertexColors: true,
    vertexShader: `attribute vec4 aMat; varying vec3 vC; varying float vF;
      #include <fog_pars_vertex>
      void main(){ vC = color*aMat.x; vF = aMat.y; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uGlow, uTime; varying vec3 vC; varying float vF;
      #include <fog_pars_fragment>
      void main(){ float f = 1.0; if (vF > 0.0) { float s = sin(uTime*13.0+vF*91.0)*sin(uTime*7.3+vF*17.0); f = 1.0-0.6*step(0.82,s); }
      gl_FragColor = vec4(vC*uGlow*f, 1.0);
      #include <fog_fragment>
      }`,
  });
}

// Cheap path for software rendering: baked light plus a fixed sky term.
function liteMat(map, def) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, uBake: U.uBake, uGlow: U.uGlow, uAmb: LITE.amb, uSun: LITE.sun, uSunD: LITE.sunD, uTorch: U.uTorch, uTorchD: U.uTorchD },
    fog: true, vertexColors: true, defines: map ? { HASMAP: 1 } : {},
    vertexShader: `attribute vec3 aBake; attribute vec4 aMat; uniform vec3 uAmb, uSun, uSunD, uTorchD; uniform vec4 uTorch; uniform float uBake, uGlow; varying vec3 vC; varying vec2 vU;
      #include <fog_pars_vertex>
      void main(){ vU = uv; vec3 n = normalize(mat3(modelMatrix)*normal);
        vC = color*(uAmb*(0.7+0.3*n.y)+uSun*max(dot(n,uSunD),0.0)*0.3+aBake*uBake*0.5+aMat.x*uGlow*${def.mode === 'win' ? '(0.05+aMat.y*0.3)' : '1.0'});
        if (uTorch.w > 0.0) { vec3 tv = (modelMatrix*vec4(position,1.0)).xyz-uTorch.xyz; float td = length(tv)+1e-3; vC += color*uTorch.w*(0.15+0.6*smoothstep(0.7,0.97,dot(tv/td,uTorchD)))*3.0/(1.0+td*td*0.12); }
        vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; varying vec3 vC; varying vec2 vU;
      #include <fog_pars_fragment>
      void main(){ vec3 c = vC;
      #ifdef HASMAP
      c *= texture2D(map, vU).rgb;
      #endif
      gl_FragColor = vec4(c,1.0);
      #include <fog_fragment>
      }`,
  });
}
export const LITE = { on: false, amb: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, sun: { value: new THREE.Vector3() }, sunD: { value: new THREE.Vector3(0, 1, 0) } };

const cache = new Map();
export function clearMats() { for (const p of cache.values()) p.then(m => m.dispose()).catch(() => {}); cache.clear(); }
export function getMat(key) {
  if (cache.has(key)) return cache.get(key);
  const def = MATS[key] || MATS.plain;
  const job = (async () => {
    if (def.mode === 'glow') return glowMat();
    const [map, nrm, hgt] = def.tex ? await Promise.all([loadTex(`mat/${def.tex}.webp`, { repeat: true }), LITE.on ? null : loadTex(`mat/${def.tex}_n.webp`, { repeat: true, srgb: false }),
      def.pom && POM.steps && !LITE.on ? loadTex(`mat/${def.tex}_h.webp`, { repeat: true, srgb: false, max: POM.steps < 12 ? 256 : 512 }) : null]) : [null, null, null];
    if (LITE.on) return liteMat(map, def);
    if (def.mode === 'win') return windowMat();
    if (def.mode === 'glass') {
      const g = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.28, depthWrite: false });
      g.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uNoise: U.uNoise, uTime: U.uTime });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <project_vertex>', '#include <project_vertex>\nvG = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vG; ${NOISE}`).replace('#include <roughnessmap_fragment>',
          'float sm = smoothstep(0.45,0.8,nz(vG.xy*1.7+vG.zx*1.3)*0.7+nz2(vec2(vG.x+vG.z, vG.y*0.2)*3.0)*0.3); float roughnessFactor = roughness+sm*0.3; diffuseColor.a += sm*0.1;'); };
      g.customProgramCacheKey = () => 'es-glass'; return g;
    }
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nrm, roughness: def.r, metalness: def.m });
    m.normalScale.set(def.k, -def.k);
    return patch(m, def, hgt);
  })();
  cache.set(key, job);
  return job;
}

// Atlas material for scanned props: colour, and normal xy + roughness.
export function propMat(map, nrm, cut = false) {
  if (LITE.on) {
    const m = liteMat(map, { mode: '' });
    if (cut) { m.side = THREE.DoubleSide; m.fragmentShader = m.fragmentShader.replace('c *= texture2D(map, vU).rgb;', 'vec4 tx = texture2D(map, vU); if (tx.a<0.45) discard; c *= tx.rgb;'); }
    return m;
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nrm, roughness: 1, metalness: 0 });
  m.normalScale.set(1, -1);
  if (cut) { m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
  patch(m, { mode: 'prop', age: cut ? 0.2 : 0.6, sss: cut ? 0.6 : 0, card: cut });
  return m;
}
SURF.prop = `roughnessFactor = clamp(dt.b, 0.08, 1.0); metalnessFactor = vMat.z;`;

// Textured signage and decals.
export function signMat(map, { lit = 1, cut = false, add = false, soft = false, opacity = 1 } = {}) {
  if (soft) { // blended decals: grime, cracks, contact shade
    const m = LITE.on ? new THREE.MeshBasicMaterial({ map, vertexColors: true }) : patch(new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1 }), { mode: 'sign' });
    Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }); return m;
  }
  if (add) return new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity, fog: false });
  if (LITE.on) { const m = liteMat(map, { mode: '' }); if (cut) { m.side = THREE.DoubleSide; m.fragmentShader = m.fragmentShader.replace('c *= texture2D(map, vU).rgb;', 'vec4 tx = texture2D(map, vU); if (tx.a<0.45) discard; c *= tx.rgb;'); } return m; }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.6, metalness: 0 });
  if (cut) { m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
  patch(m, { mode: 'sign' });
  return m;
}
SURF.sign = `roughnessFactor = vMat.y; metalnessFactor = vMat.z;`;

// Subsurface scattering for skin: red light wraps further past the terminator than blue.
// Only the diffuse term wraps; feeding wrapped light to the specular term past the terminator makes sparks.
export const skinScatter = k => 'float flesh = 0.0;\n' + THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
  `{ float nl = dot( geometryNormal, directLight.direction ); vec3 wr = vec3(0.5,0.22,0.12);
    vec3 wrapped = clamp((vec3(nl)+wr)/(1.0+wr),0.0,1.0); wrapped *= wrapped*(3.0-2.0*wrapped)*0.6+wrapped*0.4;
    reflectedLight.directDiffuse += mix(vec3(dotNL), max(wrapped, vec3(dotNL)*0.92), ${k}) * directLight.color * BRDF_Lambert( material.diffuseColor ); }`);
