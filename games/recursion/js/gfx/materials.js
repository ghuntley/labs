// Physically based surfaces. Scanned sets carry normal xy and roughness in one map.
// Static geometry carries baked lamp light (aBake) and per-vertex emission and gloss (aMat).
import * as THREE from './three.js';
import { loadTex } from './assets.js';
import { POM, RELIEF, uPomK, pomPars, pomMarch, pomLights } from './pom.js';
import { SU, SURF_Q, SURF_PARS, loadSurface, sLight, sRim } from './surface.js';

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
  asphalt: D('asphalt', 4, { n: 1, mode: 'wet' }), paving: D('paving', 3, { mode: 'wet' }),
  cfloor: D('cfloor', 4, { n: 1, mode: 'floor' }), polish: D('polish', 4, { n: 1, r: 0.5, mode: 'floor' }),
  marble: D('marble', 3, { r: 0.45, mode: 'floor' }), parquet: D('parquet', 3, { r: 0.9, mode: 'floor' }), floorw: D('floorw', 2.5, { r: 0.75, mode: 'floor' }),
  terrazzo: D('terrazzo', 2.5, { r: 0.5, mode: 'floor' }), lino: D('lino', 2.5, { n: 1, r: 1 }), dtiles: D('dtiles', 2, { n: 1, mode: 'floor' }),
  tiles: D('tiles', 1.6, { r: 0.6 }), carpet: D('carpet', 2.5, { n: 1 }),
  concrete: D('concrete', 3, { n: 1 }), grime: D('grime', 3.5), brick: D('brick', 2.2), mbrick: D('mbrick', 2.2), cinder: D('cinder', 2.4, { n: 1 }),
  plaster: D('plaster', 3, { n: 1, k: 0.4 }), peel: D('peel', 3), stone: D('stone', 3), rstone: D('rstone', 2.5), clay: D('clay', 3, { n: 1 }),
  ceiling: D('ceiling', 2.4, { n: 1, k: 0.5 }), paper: D('paper', 2), roof: D('roof', 3),
  wood: D('wood', 1.5), panels: D('panels', 3), planks: D('planks', 2.5), siding: D('siding', 2.5, { n: 1 }), oak: D('oak', 1.5), walnut: D('walnut', 1.5, { r: 0.7 }),
  metal: D('metal', 2, { n: 1, m: 0.8, r: 0.9, k: 0.6 }), rust: D('rust', 2, { m: 0.3 }), corr: D('corr', 2.5, { n: 1, m: 0.6 }),
  shutter: D('shutter', 2.5, { n: 1, m: 0.5 }), grate: D('grate', 2, { n: 1, m: 0.7 }),
  leather: D('leather', 1, { n: 1, r: 0.8 }), fabric: D('fabric', 1, { n: 1 }), velvet: D('velvet', 1.2, { n: 1 }),
  sand: D('sand', 5, { n: 1 }), desert: D('desert', 5), rock: D('rock', 8, { n: 1, k: 1.3 }), grass: D('grass', 4, { n: 1 }), meadow: D('meadow', 30),
  gravel: D('gravel', 2.5, { n: 1 }), snow: D('snow', 6), leaves: D('leaves', 3), forest: D('forest', 4), burnt: D('burnt', 5),
  rubble: D('rubble', 4), bark: D('bark', 1.5), facade: D('facade', 5, { n: 1 }),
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
  s /= 3.0; uvec3 ex = floatBitsToUint(s) & uvec3(0x7f800000u); return any(equal(ex, uvec3(0x7f800000u))) ? vec3(0.0) : min(s, vec3(12.0));
}`;

// mode-specific surface code, run after roughness and metalness are known
const SURF = {
  '': `roughnessFactor = clamp(dt.b*roughness, 0.05, 1.0);`,
  plain: `roughnessFactor = vMat.y; metalnessFactor = vMat.z;`,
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

// How readily each surface takes dirt and wear.
const AGE = { marble: 0.25, terrazzo: 0.3, polish: 0.4, walnut: 0.3, oak: 0.3, parquet: 0.3, tiles: 0.4, plaster: 0.45, ceiling: 0.3, fabric: 0.3, velvet: 0.2, leather: 0.3, carpet: 0.4, panels: 0.4, wood: 0.5,
  grass: 0, meadow: 0, sand: 0, desert: 0, snow: 0, leaves: 0, forest: 0, burnt: 0, bark: 0.3, rock: 0.4, gravel: 0, rubble: 0.3 };

function patch(mat, def, height = null) {
  const mode = def.mode, pom = !!height, rich = !!def.tex || mode === 'plain', lvl = SURF_Q.level;
  const age = (def.tex ? AGE[def.tex] ?? 1 : 0.6).toFixed(2), plain = mode === 'plain';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, SU);
    const vp = VERT_PARS + (rich ? ' attribute vec4 aEdge; flat varying vec4 vEdge; varying vec2 vF;' : ''), vb = VERT + (rich ? ' vEdge = aEdge; vF = uv;' : '');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vp).replace('#include <project_vertex>', '#include <project_vertex>\n' + vb);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + SURF_PARS + (rich ? 'flat varying vec4 vEdge; varying vec2 vF;\n' : '') + (pom ? pomPars() : ''));
    const hasN = !!mat.normalMap;
    if (pom) {
      Object.assign(sh.uniforms, { uHeight: { value: height }, uDepth: { value: RELIEF[def.tex] || 0.01 }, uPomK });
      f = f.replace('#include <map_fragment>', pomMarch() + '\ndiffuseColor *= textureGrad(map, pUv, pDx, pDy);').replace('#include <lights_fragment_begin>', pomLights())
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= pCav; reflectedLight.indirectSpecular *= pCav; reflectedLight.directDiffuse *= mix(1.0, pCav, 0.5);');
    }
    if (mode === 'leaf') f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight, geometryPosition',
      // light passing through foliage
      'reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.0, 1.05, 0.7) * (0.12 + 0.3 * pow(clamp(dot(-geometryViewDir, directLight.direction), 0.0, 1.0), 3.0));\nRE_Direct( directLight, geometryPosition'));
    const scale = (1 / (def.size || 1)).toFixed(4);
    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      vec3 dt = ${pom ? 'textureGrad(normalMap, pUv, pDx, pDy).rgb' : hasN ? 'texture2D(normalMap, vNormalMapUv).rgb' : 'vec3(0.5,0.5,1.0)'};
      float flat_ = 0.0, refl = 0.0; vec2 bump = vec2(0.0); vec3 wN = normalize(vWN);
      ${def.tex ? `diffuseColor.rgb *= 0.88+0.24*nz(sProj(vW, wN)*0.21+0.37);` : ''}
      ${SURF[mode] ?? SURF['']}
      ${/gravel|sand|desert|grass|meadow|leaves|forest|burnt|rubble|bark|rock|carpet|fabric|asphalt|paving/.test(def.tex || '') && mode !== 'wet' ? 'roughnessFactor = max(roughnessFactor, 0.82);' : ''}
      ${pom && mode === 'wet' ? 'refl = max(refl, uWet * smoothstep(0.55, 0.9, pHit)); roughnessFactor = mix(roughnessFactor, 0.08, uWet * smoothstep(0.6, 0.95, pHit));' : ''}
      ${rich ? `{
        float dist = length(vViewPosition), close = 1.0 - smoothstep(5.0, 18.0, dist), live = 1.0 - step(0.05, vMat.x);
        vec2 q = sProj(vW, wN);
        vec3 dm = texture2D(uDetail, q * 0.8).rgb, sm = texture2D(uScratch, q * 0.6 + 0.37).rgb;
        float gloss = 1.0 - smoothstep(0.15, 0.7, roughnessFactor);
        // smudges, scuffs and hairline scratches break up every highlight
        roughnessFactor = clamp(roughnessFactor + ((dm.b - 0.5) * 0.22 + sm.g * 0.25 + sm.r * 0.3) * (0.35 + gloss) * live, 0.04, 1.0);
        ${plain ? `diffuseColor.rgb *= 0.93 + 0.14 * dm.b; bump = (dm.rg * 2.0 - 1.0) * (0.10 + 0.25 * roughnessFactor) * close * live - sm.r * 0.15 * close;`
        : lvl > 1 ? `bump = (dm.rg * 2.0 - 1.0) * 0.12 * close * (1.0 - flat_);` : ''}
        // distance to the nearest outer edge, in metres
        vec4 ed = vec4(vF - vEdge.xy, vEdge.zw - vF) / ${scale};
        ${plain ? `float code = floor(vMat.w + 0.5); vec4 open = mod(floor(code / vec4(1.0, 2.0, 4.0, 8.0)), 2.0);
          float chamfer = step(15.5, code) * step(code, 16.5);
          vec2 fs = vEdge.zw - vEdge.xy; float fw = length(fwidth(vF));
          // panel seams divide broad manufactured faces
          if (code > 31.5 && max(fs.x, fs.y) > 1.3 && min(fs.x, fs.y) > 0.35 && roughnessFactor > 0.22 && live > 0.5) {
            vec2 cnt = max(floor(fs / vec2(0.9, 1.2) + 0.5), 1.0), cell = fs / cnt, l = (vF - vEdge.xy) / cell;
            vec2 sd = abs(fract(l + 0.5) - 0.5) * cell; sd += step(l, vec2(0.5)) * 9.0 + step(cnt - 0.5, l) * 9.0;
            float s = min(sd.x, sd.y), aa = fw + 0.0015, seam = (1.0 - smoothstep(0.002, 0.004 + aa, s)) * close;
            diffuseColor.rgb *= (1.0 - 0.6 * seam) * (0.97 + 0.06 * h21(floor(l) + vEdge.xy));
            roughnessFactor = mix(roughnessFactor, 0.8, seam);
            bump += (sd.x < sd.y ? vec2(sign(fract(l.x + 0.5) - 0.5), 0.0) : vec2(0.0, -sign(fract(l.y + 0.5) - 0.5))) * (1.0 - smoothstep(0.0, 0.012, s)) * 0.5 * close;
          }
          ed += (1.0 - open) * 99.0; if (chamfer > 0.5) ed = vec4(0.004);` : ''}
        float e = min(min(ed.x, ed.y), min(ed.z, ed.w));
        sAge(vW, wN, ${age} * live, ${pom ? 'pHit * pHit * pDeep()' : '0.0'}, diffuseColor.rgb, roughnessFactor, metalnessFactor);
        // edges rub through first
        if (e < 0.03 && live > 0.5) {
          float n = sm.b * 0.5 + dm.b * 0.5 + sm.g * 0.3;
          float wear = smoothstep(0.6, 0.8, n + (1.0 - smoothstep(0.0, 0.02, e)) * 0.4 - 0.15) * (0.25 + uAge.x * 0.8) * ${plain ? '0.8' : age};
          wear = clamp(wear, 0.0, 1.0);
          ${plain ? `vec3 bare = mix(diffuseColor.rgb * 1.3 + 0.02, vec3(0.5, 0.5, 0.52), step(0.15, vMat.z));
          diffuseColor.rgb = mix(diffuseColor.rgb, bare, wear); roughnessFactor = mix(roughnessFactor, 0.32, wear); metalnessFactor = mix(metalnessFactor, 1.0, wear * step(0.15, vMat.z));`
        : `diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.03, wear * 0.7); roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.7, wear);`}
        }
      }` : ''}`);
    f = f.replace('#include <normal_fragment_maps>', (hasN ? `{ vec3 mapN = vec3(dt.rg*2.0-1.0, 0.0); mapN.z = sqrt(max(1.0-dot(mapN.xy,mapN.xy),0.05)); mapN.xy = mapN.xy*normalScale*(1.0-flat_) + bump; normal = normalize(tbn*mapN); }` : plain ? `normal = normalize((viewMatrix * vec4(sBump(wN, bump), 0.0)).xyz);` : '') +
      (mode === 'water' ? `{ vec2 q = vW.xz*vMat.w*0.06; float dist = length(vViewPosition);
        // three drifting layers of one wave spectrum
        vec3 w1 = texture2D(uWaves, q + uTime*vec2(0.012,0.008)).rgb, w2 = texture2D(uWaves, mat2(0.8,0.6,-0.6,0.8)*q*2.7 - uTime*vec2(0.02,0.011)).rgb, w3 = texture2D(uWaves, mat2(0.28,-0.96,0.96,0.28)*q*0.31 + uTime*vec2(-0.004,0.006)).rgb;
        vec2 o = ((w1.rg-0.5)*1.2 + (w2.rg-0.5)*0.8 + (w3.rg-0.5)*0.9)*vMat.y*1.3; woff = o; crest = w1.b*0.6+w2.b*0.4;
        vec3 wn = normalize(vec3(o.x, 1.0, o.y)); normal = normalize((viewMatrix*vec4(wn,0.0)).xyz);
        roughnessFactor = 0.08 + 0.14*smoothstep(20.0,400.0,dist); }` : ''));
    f = f.replace('void main() {', 'uniform sampler2D uWaves; vec2 woff = vec2(0.0); float crest = 0.0;\nvoid main() {');
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uGlow;`);
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      irradiance += vBake*uBake; ${sLight('wN')}
      ${plain ? 'radiance += vBake*uBake*0.3*metalnessFactor;' : ''}
      ${mode === 'wet' || mode === 'floor' || mode === 'sand' || mode === 'water' || mode === 'mirror' ? `
      if (uReflK.x > 0.0 && refl > 0.01 && abs(vW.y-uReflK.y) < 0.6) {
        vec2 off = (dt.rg-0.5)*0.06*(1.0-flat_*0.8) + woff*0.25;
        vec3 rc = reflAt(off, roughnessFactor);
        radiance = mix(radiance, rc, clamp(refl*uReflK.x,0.0,1.0));
      } else if (refl > 0.01) { radiance += vBake*uBake*0.25*refl; }` : ''}`);
    if (mode === 'prop') f = f.replace('#include <opaque_fragment>', sRim(0.35) + '\n#include <opaque_fragment>');
    if (mode === 'water') f = f.replace('#include <opaque_fragment>', `
      { float fr = 0.02+0.98*pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),5.0);
        outgoingLight = mix(outgoingLight, radiance + min(reflectedLight.directSpecular, vec3(6.0)), clamp(fr*1.2+0.08,0.0,1.0));
        float foam = vMat.z*smoothstep(0.62,0.8,crest+0.1*nz(vW.xz*1.5*vMat.w))*(1.0-smoothstep(150.0,600.0,length(vViewPosition)));
        outgoingLight = mix(outgoingLight, (irradiance+vBake)*0.6+0.25, foam*0.7); }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'rc-' + mode + (mat.normalMap ? 'n' : '') + (def.tex ? 't' : '') + (pom ? `p${POM.steps}` : '') + (def.tex ? def.tex : '') + SURF_Q.level;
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
      { vec3 vTint = diffuseColor.rgb; vec2 cell = floor(vUv2), p = fract(vUv2); float seed = h21(cell+vMat.w*13.1);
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
        diffuseColor.rgb = vec3(0.02,0.025,0.03);
        if (vMat.y <= 0.0) { float fr = step(0.12,p.x)*step(p.x,0.88)*step(0.2,p.y)*step(p.y,0.85); float far_ = smoothstep(0.3,0.8,fwidth(vUv2.x)); fr = mix(fr,0.45,far_); diffuseColor.rgb = mix(vTint, vec3(0.06,0.08,0.11)*(0.6+0.8*seed), fr); metalnessFactor = fr*0.7; roughnessFactor = mix(0.8,0.12,fr); } }`);
  };
  mat.customProgramCacheKey = () => 'rc-win';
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

// Clear glass: a dielectric whose cover follows the Fresnel term, so panes reflect at grazing angles.
function glassMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#30363c', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      { float fr = 0.04+0.96*pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),5.0);
        float a = clamp(0.06+fr*0.5, 0.0, 0.6);
        vec3 spec = min(reflectedLight.directSpecular+reflectedLight.indirectSpecular, vec3(4.0));
        gl_FragColor = vec4((outgoingLight-reflectedLight.directSpecular-reflectedLight.indirectSpecular)*0.5 + spec*0.5/a, a); }`);
  };
  m.customProgramCacheKey = () => 'rc-glass';
  return m;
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
    const [map, nrm, hgt] = def.tex ? await Promise.all([loadTex(`mat/${def.tex}.webp`, { repeat: true }), LITE.on ? null : loadTex(`mat/${def.tex}_n.webp`, { repeat: true, srgb: false }),
      LITE.on || !POM.steps ? null : loadTex(`mat/${def.tex}_h.webp`, { repeat: true, srgb: false, max: POM.steps < 10 ? 256 : 512 })]) : [null, null, null];
    if (LITE.on && def.mode === 'glass') return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
    if (LITE.on) return liteMat(map, def);
    if (def.mode === 'glass') return glassMat();
    await loadSurface();
    if (def.mode === 'win') return windowMat();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nrm, roughness: def.r, metalness: def.m });
    m.normalScale.set(def.k, -def.k);
    m.userData.height = hgt;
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
  patch(m, { mode: cut ? 'leaf' : 'prop' });
  return m;
}
SURF.prop = `roughnessFactor = clamp(dt.b, 0.08, 1.0); metalnessFactor = vMat.z;`;
SURF.leaf = SURF.prop;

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

// Stains, cracks and contact shadows laid over other surfaces. aMat.w carries opacity.
export function decalMat() {
  if (LITE.on) return new THREE.MeshBasicMaterial({ visible: false });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: SU.decals, roughness: 0.8, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, SU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + SURF_PARS)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\ndiffuseColor.a *= vMat.w; roughnessFactor = vMat.y; if (diffuseColor.a < 0.01) discard;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\nirradiance += vBake*uBake; ${sLight('vWN')}`)
      .replace('#include <opaque_fragment>', 'if (vMat.z > 0.5) outgoingLight = vec3(0.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'rc-decal';
  return m;
}

// Vertex-coloured PBR with micro relief, scratches, grime and worn edges.
export function heroMat({ baked = true, tint = '#ffffff', glow = 1, wear = 1, scale = 1 } = {}) {
  const u = { uK: { value: new THREE.Vector4(glow, wear, scale, 0) }, uFlash: { value: new THREE.Vector4() }, uLoc: { value: new THREE.Vector3() } };
  if (LITE.on) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, color: tint });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u, { uAmb: LITE.amb, uBake: U.uBake });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vBk; ${baked ? 'attribute vec3 aBake;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vBk=${baked ? 'aBake' : 'vec3(0.0)'};`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying vec3 vBk; uniform vec3 uAmb, uLoc; uniform float uBake; uniform vec4 uK, uFlash;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uK.x + uFlash.rgb*uFlash.a;')
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += uAmb*3.0+vBk*uBake+uLoc;');
    };
    m.customProgramCacheKey = () => 'rc-herolite' + baked; m.userData.u = u; return m;
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: tint, roughness: 1, metalness: 1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u, SU, { uBake: U.uBake, uGlow: U.uGlow, uNoise: U.uNoise, uTime: U.uTime, uRim: U.uRim });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; varying vec3 vHW; varying vec3 vHN; ${baked ? 'attribute vec3 aBake;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vBk=${baked ? 'aBake' : 'vec3(0.0)'}; vL=position; vLN=normal; vHW=(modelMatrix*vec4(position,1.0)).xyz; vHN=normalize(mat3(modelMatrix)*normal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vMat; varying vec3 vBk; varying vec3 vL; varying vec3 vLN; varying vec3 vHW; varying vec3 vHN; uniform vec3 uLoc; uniform float uBake, uGlow; uniform vec4 uK, uFlash; ${NOISE}${SURF_PARS}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vMat.z; roughnessFactor = vMat.y; vec2 bump = vec2(0.0);
        { vec2 q = sProj(vL, vLN)*uK.z; float close = 1.0-smoothstep(4.0,14.0,length(vViewPosition));
          vec3 dm = texture2D(uDetail, q*1.3).rgb, sm = texture2D(uScratch, q*0.9).rgb;
          float w = uK.y*(1.0-step(0.01,vMat.x)), gloss = 1.0-smoothstep(0.1,0.7,vMat.y);
          diffuseColor.rgb *= mix(1.0, 0.86+0.28*dm.b, w*0.8);
          roughnessFactor = clamp(roughnessFactor + ((dm.b-0.5)*0.25 + sm.g*0.25 + sm.r*0.3)*(0.4+gloss)*w, 0.04, 1.0);
          bump = ((dm.rg*2.0-1.0)*(0.08+0.3*vMat.y) - sm.r*0.12)*w*close;
          // foliage and soft organic forms skip the grime
          float leafy = step(vMat.z, 0.01)*step(0.7, vMat.y)*smoothstep(0.0, 0.05, diffuseColor.g-diffuseColor.r);
          sAge(vHW, normalize(vHN), 0.6*w*(1.0-leafy), 0.0, diffuseColor.rgb, roughnessFactor, metalnessFactor);
          float wear = clamp(smoothstep(0.55, 0.8, vMat.w*0.75 + sm.b*0.35 + dm.b*0.25 - 0.1)*(0.25+uAge.x*0.7)*w*(1.0-leafy), 0.0, 1.0);
          float hard = step(0.15, vMat.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*1.35+0.04, vec3(0.6,0.6,0.62), hard), wear*0.8);
          roughnessFactor = mix(roughnessFactor, 0.3, wear*0.7); metalnessFactor = mix(metalnessFactor, 1.0, wear*hard);
          leafyK = leafy; }`)
      .replace('void main() {', 'float leafyK = 0.0;\nvoid main() {')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + vec3(bump, 0.0));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uK.x*uGlow + uFlash.rgb*uFlash.a;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/(getDirectionalLightInfo[\s\S]*?)RE_Direct\(/, '$1reflectedLight.directDiffuse += leafyK*directLight.color*diffuseColor.rgb*(0.1+0.3*pow(clamp(dot(-geometryViewDir, directLight.direction),0.0,1.0),3.0));\nRE_Direct('))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\nirradiance += vBk*uBake+uLoc; ${sLight('vHN')} radiance += (vBk*uBake+uLoc)*0.3*metalnessFactor;`)
      .replace('#include <opaque_fragment>', sRim(0.5) + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'rc-hero' + baked; m.userData.u = u; return m;
}
