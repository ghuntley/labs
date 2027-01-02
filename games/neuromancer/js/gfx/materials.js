// Physically based surfaces. Scanned sets carry normal xy and roughness in one map.
// Static geometry carries baked lamp light (aBake) and per-vertex emission and gloss (aMat).
import * as THREE from './three.js';
import { loadTex } from './assets.js';

export const U = {
  uTime: { value: 0 },
  uNoise: { value: null },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflK: { value: new THREE.Vector4(0, 0, 0, 0) },
  uBake: { value: 1 }, uGlow: { value: 1 }, uWet: { value: 0 },
  uRim: { value: new THREE.Vector4(0.5, 0.6, 0.8, 0.3) }, uFill: { value: new THREE.Vector3(0.05, 0.05, 0.05) },
  uWin: { value: 1 },
};

// tex, metres per tile, neutral (tintable), roughness scale, metal, normal strength, mode
const D = (tex, size, o = {}) => ({ tex, size, n: 0, r: 1, m: 0, k: 1, mode: '', ...o });
export const MATS = {
  asphalt: D('asphalt', 4, { n: 1, mode: 'wet' }), cobble: D('cobble', 2.2, { mode: 'wet', k: 1.2 }), paving: D('paving', 3, { mode: 'wet' }),
  cfloor: D('cfloor', 4, { n: 1, mode: 'floor' }), polish: D('polish', 4, { n: 1, r: 0.5, mode: 'floor' }),
  marble: D('marble', 3, { r: 0.45, mode: 'floor' }), parquet: D('parquet', 3, { r: 0.7, mode: 'floor' }), pine: D('pine', 2.5, { r: 0.7, mode: 'floor' }),
  tiles: D('tiles', 1.6, { r: 0.6 }), dtiles: D('dtiles', 2.4, { mode: 'floor' }), carpet: D('carpet', 2.5, { n: 1 }),
  concrete: D('concrete', 3, { n: 1 }), grime: D('grime', 3.5), brick: D('brick', 2.2), ybrick: D('ybrick', 2.5),
  plaster: D('plaster', 3, { n: 1, k: 0.7 }), peel: D('peel', 3), stone: D('stone', 3), byz: D('byz', 3),
  wood: D('wood', 1.5), panels: D('panels', 3), planks: D('planks', 2.5), osb: D('osb', 2), tatami: D('tatami', 2),
  metal: D('metal', 2, { n: 1, m: 0.8, r: 0.9, k: 0.6 }), rust: D('rust', 2, { m: 0.3 }), corr: D('corr', 2.5, { n: 1, m: 0.6 }),
  shutter: D('shutter', 2.5, { n: 1, m: 0.5 }), grate: D('grate', 2, { n: 1, m: 0.7 }),
  leather: D('leather', 1, { n: 1, r: 0.8 }), fabric: D('fabric', 1, { n: 1 }), velvet: D('velvet', 1.2, { n: 1 }), jacquard: D('jacquard', 1.2, { n: 1 }),
  sand: D('sand', 5, { n: 1, mode: 'sand' }), rock: D('rock', 4, { n: 1, k: 1.3 }), grass: D('grass', 4, { n: 1 }), gravel: D('gravel', 2.5, { n: 1 }),
  snow: D('snow', 6), rubble: D('rubble', 4), bark: D('bark', 1.5), facade: D('facade', 5, { n: 1 }), cladding: D('cladding', 4, { n: 1 }),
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
uniform float uBake, uGlow, uWet, uWin; uniform sampler2D uRefl; uniform mat4 uReflM; uniform vec4 uReflK;
${NOISE}
vec3 reflAt(vec2 off, float rough){
  vec4 c = uReflM*vec4(vW,1.0); vec2 uv = c.xy/c.w + off;
  float lod = rough*9.0;
  vec3 s = textureLod(uRefl, uv, lod).rgb;
  float st = 0.004 + rough*0.05;
  s += textureLod(uRefl, uv+vec2(0.0,st), lod).rgb + textureLod(uRefl, uv-vec2(0.0,st), lod).rgb;
  return min(s/3.0, vec3(30.0));
}`;

// mode-specific surface code, run after roughness and metalness are known
const SURF = {
  '': `roughnessFactor = clamp(dt.b*roughness, 0.05, 1.0);`,
  plain: `roughnessFactor = vMat.y; metalnessFactor = vMat.z; diffuseColor.rgb *= 0.9+0.2*nz(vW.xz*3.0+vW.y*2.0);`,
  wet: `roughnessFactor = clamp(dt.b*roughness, 0.05, 1.0);
    { float p = nz(vW.xz*0.35)*0.7+nz2(vW.xz*1.3)*0.3; float pud = smoothstep(0.52,0.6,p)*uWet;
      float w = uWet*(0.55+0.45*smoothstep(0.3,0.6,p));
      diffuseColor.rgb *= mix(1.0, 0.45, w); roughnessFactor = mix(roughnessFactor, 0.32, w*0.8); roughnessFactor = mix(roughnessFactor, 0.04, pud);
      flat_ = max(pud, w*0.5); refl = w*(0.5+0.5*pud); }`,
  floor: `roughnessFactor = clamp(dt.b*roughness*(0.8+0.4*nz(vW.xz*0.5)), 0.05, 1.0); refl = (1.0-smoothstep(0.1,0.6,roughnessFactor)); flat_ = refl*0.6;`,
  sand: `roughnessFactor = clamp(dt.b*roughness, 0.05, 1.0);
    { float w = (1.0-smoothstep(0.0,0.35,vW.y + (nz(vW.xz*0.2)-0.5)*0.3)); diffuseColor.rgb *= mix(1.0,0.55,w)*(0.85+0.3*nz(vW.xz*0.08));
      roughnessFactor = mix(roughnessFactor, 0.18, w); refl = w*0.8; flat_ = w*0.7; }`,
  mirror: `roughnessFactor = 0.05; metalnessFactor = 1.0; refl = 1.0; flat_ = 1.0;`,
  water: `roughnessFactor = 0.06; refl = 1.0; flat_ = 1.0;`,
};

function patch(mat, def) {
  const mode = def.mode;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS);
    const hasN = !!mat.normalMap;
    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      vec3 dt = ${hasN ? 'texture2D(normalMap, vNormalMapUv).rgb' : 'vec3(0.5,0.5,1.0)'};
      float flat_ = 0.0, refl = 0.0;
      ${def.tex ? `diffuseColor.rgb *= 0.82+0.36*nz(vW.xz*0.21+vW.y*0.17);` : ''}
      ${SURF[mode] ?? SURF['']}`);
    f = f.replace('#include <normal_fragment_maps>', (hasN ? `{ vec3 mapN = vec3(dt.rg*2.0-1.0, 0.0); mapN.z = sqrt(max(1.0-dot(mapN.xy,mapN.xy),0.05)); mapN.xy *= normalScale*(1.0-flat_); normal = normalize(tbn*mapN); }` : '') +
      (mode === 'water' ? `{ vec2 q = vW.xz; float k = vMat.w;
        vec2 a = texture2D(uNoise, q*0.09*k+uTime*vec2(0.011,0.017)).rg-0.5, b = texture2D(uNoise, q*0.23*k-uTime*vec2(0.02,0.013)).gr-0.5;
        vec2 o = (a+b*0.6)*vMat.y; woff = o;
        vec3 wn = normalize(vec3(o.x, 1.0, o.y)); normal = normalize((viewMatrix*vec4(wn,0.0)).xyz);
        roughnessFactor = 0.05 + 0.1*smoothstep(20.0,200.0,length(vViewPosition)); }` : ''));
    f = f.replace('void main() {', 'vec2 woff = vec2(0.0);\nvoid main() {');
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uGlow;`);
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      irradiance += vBake*uBake;
      ${mode === 'wet' || mode === 'floor' || mode === 'sand' || mode === 'water' || mode === 'mirror' ? `
      if (uReflK.x > 0.0 && refl > 0.01 && abs(vW.y-uReflK.y) < 0.6) {
        vec2 off = (dt.rg-0.5)*0.06*(1.0-flat_*0.8) + woff*0.25;
        vec3 rc = reflAt(off, roughnessFactor);
        radiance = mix(radiance, rc, clamp(refl*uReflK.x,0.0,1.0));
      } else if (refl > 0.01) { radiance += vBake*uBake*0.25*refl; }` : ''}`);
    if (mode === 'water') f = f.replace('#include <opaque_fragment>', `
      { float fr = 0.02+0.98*pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),5.0);
        outgoingLight = mix(outgoingLight, radiance + reflectedLight.directSpecular, clamp(fr*1.4+0.15,0.0,1.0));
        float foam = vMat.z*smoothstep(0.55,0.75,nz(vW.xz*1.5+uTime*0.2)+0.25*sin(vW.x*0.8-uTime*1.2));
        outgoingLight = mix(outgoingLight, (irradiance+vBake)*0.6+0.25, foam*0.7); }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'nm-' + mode + (mat.normalMap ? 'n' : '') + (def.tex ? 't' : '');
  return mat;
}

// Lit windows with a shallow room behind each pane.
function windowMat() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.6 });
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
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: map }, uBake: U.uBake, uGlow: U.uGlow, uAmb: LITE.amb, uSun: LITE.sun, uSunD: LITE.sunD },
    fog: true, vertexColors: true, defines: map ? { HASMAP: 1 } : {},
    vertexShader: `attribute vec3 aBake; attribute vec4 aMat; uniform vec3 uAmb, uSun, uSunD; uniform float uBake, uGlow; varying vec3 vC; varying vec2 vU;
      #include <fog_pars_vertex>
      void main(){ vU = uv; vec3 n = normalize(mat3(modelMatrix)*normal);
        vC = color*(uAmb*(0.7+0.3*n.y)+uSun*max(dot(n,uSunD),0.0)*0.3+aBake*uBake*0.5+aMat.x*uGlow*${def.mode === 'win' ? '(0.05+aMat.y*0.3)' : '1.0'});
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
    const [map, nrm] = def.tex ? await Promise.all([loadTex(`mat/${def.tex}.webp`, { repeat: true }), LITE.on ? null : loadTex(`mat/${def.tex}_n.webp`, { repeat: true, srgb: false })]) : [null, null];
    if (LITE.on) return liteMat(map, def);
    if (def.mode === 'win') return windowMat();
    if (def.mode === 'glass') return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.28, depthWrite: false });
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nrm, roughness: def.r, metalness: def.m });
    m.normalScale.set(def.k, -def.k);
    return patch(m, def);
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
  patch(m, { mode: 'prop' });
  return m;
}
SURF.prop = `roughnessFactor = clamp(dt.b, 0.08, 1.0); metalnessFactor = vMat.z;`;

// Textured signage and decals.
export function signMat(map, { lit = 1, cut = false, add = false, opacity = 1 } = {}) {
  if (add) return new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity, fog: false });
  if (LITE.on) { const m = liteMat(map, { mode: '' }); if (cut) { m.side = THREE.DoubleSide; m.fragmentShader = m.fragmentShader.replace('c *= texture2D(map, vU).rgb;', 'vec4 tx = texture2D(map, vU); if (tx.a<0.45) discard; c *= tx.rgb;'); } return m; }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.6, metalness: 0 });
  if (cut) { m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
  patch(m, { mode: 'sign' });
  return m;
}
SURF.sign = `roughnessFactor = vMat.y; metalnessFactor = vMat.z;`;
