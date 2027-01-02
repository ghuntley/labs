// Physically based surfaces. Scanned sets carry normal xy and roughness in one map and height in another.
// Static geometry carries baked lamp light (aBake), its direction (aKey), per-vertex emission and gloss (aMat),
// and the distances to outer edges (aEdge) and curvature (aForm) that shape silhouettes and wear.
import * as THREE from './three.js';
import { loadTex } from './assets.js';
import { MATS, AGE, carved } from './surfaces.js';
import { G, BUDGET, COMMON, POM_PARS, shadowLights } from './relief.js';
export { MATS };

export const U = {
  uTime: { value: 0 },
  uNoise: { value: null },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflK: { value: new THREE.Vector4(0, 0, 0, 0) },
  uBake: { value: 1 }, uGlow: { value: 1 }, uWet: { value: 0 },
  uRim: { value: new THREE.Vector4(0.5, 0.6, 0.8, 0.3) }, uFill: { value: new THREE.Vector3(0.05, 0.05, 0.05) },
  uWin: { value: 1 }, uLamps: { value: new THREE.Vector4(1, 1, 0, 0) },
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

const f3 = v => `vec3(${v.map(x => x.toFixed(3)).join(',')})`;
const SHAPE_V = `attribute vec4 aEdge; attribute vec4 aForm; attribute vec3 aKey; varying vec4 vEdge; varying vec4 vForm; varying vec3 vKey; varying vec2 vUv0;`;
const SHAPE_F = `varying vec4 vEdge; varying vec4 vForm; varying vec3 vKey; varying vec2 vUv0;`;
const LIGHTS = shadowLights(THREE.ShaderChunk.lights_fragment_begin);

// Shared tail: baked light shaped by relief, contact shade, light through thin things, and a rim.
export const LIT_MAPS = `
  irradiance += vBake*uBake*keyed(normal, nonPerturbedNormal, keyV, keyL)*mix(1.0, selfSh, 0.75);
  irradiance += uBounce*(0.5 - 0.5*dot(normal, (viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz));`;
export const LIT_END = `
  reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ;
  reflectedLight.directDiffuse *= mix(1.0, occ, 0.5); reflectedLight.directSpecular *= mix(1.0, occ, 0.5);`;
export const RIM = `
  { float fr = pow(1.0 - clamp(dot(normal, geometryViewDir), 0.0, 1.0), 4.0);
    vec3 through = uSunCol*pow(clamp(dot(-geometryViewDir, sunV), 0.0, 1.0), 3.0) + vBake*uBake*0.25*clamp(-dot(nonPerturbedNormal, keyV)*0.5+0.5, 0.0, 1.0);
    outgoingLight += diffuseColor.rgb*through*sss;
    outgoingLight += uEdgeRim.rgb*uEdgeRim.a*fr*rimK*(0.25 + diffuseColor.rgb)*(0.4 + 0.6*clamp(normal.y*0.5+0.5, 0.0, 1.0)); }`;
export const KEY = `
  vec3 sunV = (viewMatrix*vec4(uSunDir, 0.0)).xyz;
  float keyL = min(length(vKey), 1.0); vec3 keyV = keyL > 0.01 ? (viewMatrix*vec4(vKey/max(length(vKey),1e-3), 0.0)).xyz : nonPerturbedNormal;`;

function patch(mat, def, height = null) {
  const mode = def.mode, shape = !!def.tex || mode === 'plain';
  const pom = shape && !!height && BUDGET.pom[1] > 0 && (def.d >= 0.006 || def.seam) && (BUDGET.rich || def.d >= 0.01);
  const cut = pom && carved(def.tex);
  const age = AGE[def.w] || AGE.stone, tinted = age.col[0] >= 1;
  const own = { uHeight: { value: height }, uRelief: { value: new THREE.Vector4(Math.max(def.d || 0, def.seam ? 0.006 : 0), def.size || 1, height?.image?.width || 512, Math.min(0.012, (def.d || 0) * 0.6)) },
    uSeam: { value: new THREE.Vector4(def.seam?.[0] || 0, def.seam?.[1] || 1, 0.008, 0) }, uAgeM: { value: new THREE.Vector4(age.imp, age.grime, age.wear, age.rough) } };
  mat.userData.height = height;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, G, own);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS + (shape ? SHAPE_V : 'attribute vec3 aKey; varying vec3 vKey;'))
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT + 'vKey = aKey;' + (shape ? 'vEdge = aEdge; vForm = aForm; vUv0 = uv;' : ''));
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS + COMMON + (shape ? SHAPE_F + 'uniform vec4 uAgeM;' : 'varying vec3 vKey;') + (pom ? POM_PARS() : ''));
    const hasN = !!mat.normalMap;
    f = f.replace('void main() {', 'vec2 woff = vec2(0.0);\nvoid main() {');

    if (shape) f = f.replace('#include <map_fragment>', `
      vec3 N0 = normalize(vWN); vec3 toEye = cameraPosition - vW; float eyeD = length(toEye); vec3 V0 = toEye/eyeD;
      // metres per unit of uv, from how both change across the pixel
      vec3 dpx = dFdx(vW), dpy = dFdy(vW); vec2 dux = dFdx(vUv0), duy = dFdy(vUv0);
      float det = dux.x*duy.y - duy.x*dux.y; det = abs(det) < 1e-14 ? 1e-14 : det;
      vec3 Tm = (dpx*duy.y - dpy*dux.y)/det, Bm = (dpy*dux.x - dpx*duy.x)/det;
      vec2 mpu = clamp(vec2(length(Tm), length(Bm)), vec2(0.05), vec2(50.0));
      vec3 Tw = normalize(Tm - N0*dot(N0, Tm) + 1e-6), Bw = normalize(Bm - N0*dot(N0, Bm) + 1e-6);
      vec2 sUv = vUv0, sOff = vec2(0.0); float sDepth = 0.0, selfSh = 1.0, cav = 1.0, pomK = 0.0;
      float eLeft = vForm.w > 0.0 ? vForm.w - length(vEdge.xy) : min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
      ${pom ? `{
        gUv = vUv0; gScale = 1.0/mpu; gO = vW; gT = Tw; gB = Bw; gN = N0; gEdge = vEdge; gK = vForm.xy; gDisc = vForm.w;
        float foot = max(length(dpx), length(dpy));
        gD = uRelief.x*vForm.z; gBev = uRelief.w*vForm.z;
        ${cut ? '' : 'gEdge = vec4(1000.0); gK = vec2(0.0); gDisc = 0.0;'}
        vec3 rv = vec3(-dot(V0, Tw), -dot(V0, Bw), max(dot(V0, N0), 0.08));
        float span = gD*length(rv.xy)/rv.z/max(min(length(dpx), length(dpy)), 1e-5); // pixels crossed
        pomK = uPomOn*(1.0 - smoothstep(${(BUDGET.reach * 0.6).toFixed(1)}, ${BUDGET.reach.toFixed(1)}, eyeD))*smoothstep(0.6, 2.0, span);
        gLod = max(0.0, log2(foot*gScale.x*uRelief.z) - 0.5);
        float jit = ign(gl_FragCoord.xy);
        if (pomK > 0.01) {
          gD *= pomK; gBev *= pomK;
          float steps = clamp(floor(mix(${BUDGET.pom[0]}.0, ${BUDGET.pom[1]}.0, clamp(span/40.0, 0.0, 1.0))), 2.0, ${BUDGET.pom[1]}.0);
          vec4 hit = march(rv, steps, jit);
          ${cut ? 'if (hit.w < 0.5) { if (pomK > 0.5) discard; hit = vec4(0.0, 0.0, 0.0, 1.0); }' : ''}
          sOff = hit.xy; sDepth = max(hit.z - 0.5*dot(gK*sOff, sOff), 0.0); sUv = vUv0 + sOff*gScale;
          cav = mix(1.0, 0.65, clamp(sDepth/max(gD, 1e-5), 0.0, 1.0)*pomK);
          vec3 Lw = dot(uSunCol, vec3(0.33)) > 0.3 ? uSunDir : vKey; float lk = dot(uSunCol, vec3(0.33)) > 0.3 ? 1.0 : min(length(vKey)*1.3, 1.0);
          if (lk > 0.05) { Lw = normalize(Lw); selfSh = mix(1.0, selfShadow(sOff, sDepth, vec3(dot(Lw, Tw), dot(Lw, Bw), dot(Lw, N0)), jit), lk*pomK*0.85); }
          eLeft = ${cut ? 'edgeLeft(sOff)' : 'eLeft'};
        } else { cav = mix(0.8, 1.0, textureGrad(uHeight, sUv, dux, duy).r); }
      }` : ''}
      ${def.tex ? 'vec4 sampledDiffuseColor = textureGrad(map, sUv, dux, duy); diffuseColor *= sampledDiffuseColor;' : ''}`);

    const wear = !shape ? '' : `
      vec3 P = vW + Tw*sOff.x + Bw*sOff.y; vec2 pm = planar(P, N0);
      vec3 wr = texture2D(uWear, pm*0.61).rgb; vec3 wr2 = texture2D(uWear2, pm*1.37).rgb;
      float wall = 1.0 - smoothstep(0.3, 0.7, abs(N0.y));
      float imp = ${mode === 'plain' ? '(1.0 - smoothstep(0.5, 0.9, roughnessFactor))*0.9 + 0.2' : 'uAgeM.x'};
      // fingerprints, smudges and fine scratches break up every highlight
      roughnessFactor = clamp(roughnessFactor + ((wr.r - 0.5)*${mode === 'floor' || mode === 'wet' ? '0.1' : '0.22'} + wr.g*0.15)*imp, 0.05, 1.0);
      diffuseColor.rgb *= 1.0 + (wr.r - 0.5)*0.08*imp;
      // weathering: grime climbs from the floor, rain streaks down walls, dust settles on top
      float grime = uAge.x*${mode === 'plain' ? '0.6' : 'uAgeM.y'};
      float macro = texture2D(uNoise, pm*0.043).b;
      float low = (1.0 - smoothstep(0.0, 0.5 + macro*0.9, P.y + (wr.b - 0.5)*0.3))*step(-0.3, P.y)*wall;
      float streak = ${BUDGET.rich ? 'smoothstep(0.5, 0.85, texture2D(uWear2, vec2(pm.x*0.23, pm.y*0.11)).b)' : 'smoothstep(0.5, 0.85, wr2.b)'}*wall*smoothstep(0.3, 0.7, macro)*(0.35 + 0.65*uAge.z);
      float blot = smoothstep(0.55, 0.85, macro*0.7 + wr.b*0.4)*(1.0 - wall);
      float dirt = clamp((low*0.6 + streak*0.5 + blot*0.3 + (1.0 - cav)*0.8)*grime, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.55, 0.5, 0.44), dirt);
      roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.85), dirt*${mode === 'floor' ? '0.3' : '0.7'}); metalnessFactor *= 1.0 - dirt*0.6;
      float dust = uAge.w*smoothstep(0.6, 0.95, N0.y)*smoothstep(0.3, 0.6, P.y)*(0.4 + 0.6*wr.r);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.37), dust*0.35); roughnessFactor = mix(roughnessFactor, 0.95, dust*0.5);
      // edge wear
      float worn = 0.0;
      if (eLeft < 0.2) {
        float chip = texture2D(uWear, pm*2.3).b;
        float reach = (0.006 + 0.03*smoothstep(0.3, 0.9, wr.r))*uAge.y*${mode === 'plain' ? '0.8' : 'uAgeM.z'};
        worn = smoothstep(0.6, 0.75, (1.0 - eLeft/max(reach, 1e-3))*0.8 + chip*0.6)*step(0.001, reach);
        ${mode === 'plain' ? `float bare = step(0.15, vMat.z);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb*1.3 + 0.03, vec3(0.5, 0.5, 0.52), bare), worn*0.7);
        metalnessFactor = mix(metalnessFactor, 1.0, worn*bare); roughnessFactor = mix(roughnessFactor, mix(0.7, 0.32, bare), worn);` :
        `diffuseColor.rgb = mix(diffuseColor.rgb, ${tinted ? `diffuseColor.rgb*${f3(age.col)} + 0.02` : f3(age.col)}, worn*0.6);
        roughnessFactor = mix(roughnessFactor, uAgeM.w, worn); metalnessFactor = mix(metalnessFactor, ${age.metal.toFixed(1)}, worn*0.8);`}
      }
      ${def.seam && pom ? `{ float sm = seamAt(vUv0/gScale + sOff)*(1.0 - smoothstep(0.004, 0.02, length(dpx))); diffuseColor.rgb *= 1.0 - sm*0.55; cav *= 1.0 - sm*0.4; }` : ''}
      ${mode === 'plain' ? `// joints between panels on broad painted faces
      { vec2 ext = vec2(vEdge.x + vEdge.y, vEdge.z + vEdge.w);
        if (ext.x < 60.0 && ext.y < 60.0 && min(ext.x, ext.y) > 0.5 && max(ext.x, ext.y) > 1.4) {
          vec2 n = max(floor(ext/1.2 + 0.5), 1.0), cell = ext/n, q = abs(fract(vEdge.xz/cell + 0.5) - 0.5)*cell;
          float aa = length(dpx), sm = (1.0 - smoothstep(0.003, 0.006 + aa, min(q.x, q.y)))*step(0.05, eLeft)*(1.0 - smoothstep(0.01, 0.04, aa));
          diffuseColor.rgb *= 1.0 - sm*0.6; cav *= 1.0 - sm*0.4; } }` : ''}`;

    f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      vec3 dt = ${hasN ? (shape ? 'textureGrad(normalMap, sUv, dux, duy).rgb' : 'texture2D(normalMap, vNormalMapUv).rgb') : 'vec3(0.5,0.5,1.0)'};
      float flat_ = 0.0, refl = 0.0;
      ${shape ? '' : 'float selfSh = 1.0, cav = 1.0;'}
      ${def.tex ? `diffuseColor.rgb *= 0.82+0.36*nz(vW.xz*0.21+vW.y*0.17);` : ''}
      ${SURF[mode] ?? SURF['']}
      ${wear}
      ${mode === 'wet' || mode === 'floor' ? 'refl *= 1.0 - dirt*0.4;' : ''}`);

    const bend = !shape ? '' : `{
        vec3 bendW = vec3(0.0);
        // a micro-bevel rolled over each outer edge
        if (eLeft < 0.03 && vForm.w <= 0.0) { vec4 b = 1.0 - smoothstep(0.0, max(0.012, length(dpx)*1.5), vEdge + vec4(sOff.x, -sOff.x, sOff.y, -sOff.y)); bendW += (Tw*(b.y - b.x) + Bw*(b.w - b.z))*0.8; }
        vec2 dn = (wr2.rg - 0.5)*${mode === 'plain' ? '0.3' : mode === 'floor' || mode === 'wet' ? '0.06' : '0.2*uAgeM.x'}*(1.0 - flat_);
        bendW += Tw*dn.x - Bw*dn.y;
        normal = normalize(normal + (viewMatrix*vec4(bendW, 0.0)).xyz); }`;
    f = f.replace('#include <normal_fragment_maps>', (hasN ? `{ vec3 mapN = vec3(dt.rg*2.0-1.0, 0.0); mapN.z = sqrt(max(1.0-dot(mapN.xy,mapN.xy),0.05)); mapN.xy *= normalScale*(1.0-flat_); normal = normalize(tbn*mapN); }` : '') + bend +
      (mode === 'water' ? `{ vec2 q = vW.xz; float k = vMat.w;
        vec2 a = texture2D(uNoise, q*0.09*k+uTime*vec2(0.011,0.017)).rg-0.5, b = texture2D(uNoise, q*0.23*k-uTime*vec2(0.02,0.013)).gr-0.5;
        vec2 o = (a+b*0.6)*vMat.y; woff = o;
        vec3 wn = normalize(vec3(o.x, 1.0, o.y)); normal = normalize((viewMatrix*vec4(wn,0.0)).xyz);
        roughnessFactor = 0.05 + 0.1*smoothstep(20.0,200.0,length(vViewPosition)); }` : ''));
    f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb*vMat.x*uGlow;`);
    f = f.replace('#include <lights_fragment_begin>', `${KEY}
      selfSh = mix(selfSh, 1.0, flat_);
      ${LIGHTS}`);
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      ${LIT_MAPS}
      ${mode === 'wet' || mode === 'floor' || mode === 'sand' || mode === 'water' || mode === 'mirror' ? `
      if (uReflK.x > 0.0 && refl > 0.01 && abs(vW.y-uReflK.y) < 0.6) {
        vec2 off = (dt.rg-0.5)*0.06*(1.0-flat_*0.8) + woff*0.25;
        vec3 rc = reflAt(off, roughnessFactor);
        radiance = mix(radiance, rc, clamp(refl*uReflK.x,0.0,1.0));
      } else if (refl > 0.01) { radiance += vBake*uBake*0.25*refl; }` : ''}`);
    f = f.replace('#include <aomap_fragment>', `{ float occ = cav*${mode === 'water' || mode === 'mirror' ? '1.0' : 'contact(vW, normalize(vWN))'}; ${LIT_END} }`);
    if (mode === 'water') f = f.replace('#include <opaque_fragment>', `
      { float fr = 0.02+0.98*pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0),5.0);
        if (vMat.w > 1.5) { // a lit pool: caustics wander over the floor seen through the water
          vec3 vd = normalize(vW - cameraPosition); vec2 fl = vW.xz + vd.xz/max(-vd.y, 0.25)*1.2 + woff;
          float c1 = texture2D(uNoise, fl*0.35 + uTime*vec2(0.02, 0.013)).g, c2 = texture2D(uNoise, fl*0.41 - uTime*vec2(0.017, 0.021)).r;
          float ca = pow(1.0 - abs(c1 - c2)*2.0, 6.0);
          vec2 tl = abs(fract(fl*4.0) - 0.5); float grout = smoothstep(0.44, 0.5, max(tl.x, tl.y));
          vec3 body = diffuseColor.rgb*(0.9 + 0.5*max(uSunDir.y, 0.0))*(1.0 - grout*0.25) + vec3(0.5, 0.9, 1.0)*max(ca, 0.0)*0.5;
          outgoingLight = mix(body, radiance + reflectedLight.directSpecular, clamp(fr*1.1 + 0.06, 0.0, 1.0));
        } else
        outgoingLight = mix(outgoingLight, radiance + reflectedLight.directSpecular, clamp(fr*1.4+0.15,0.0,1.0));
        float foam = vMat.z*smoothstep(0.55,0.75,nz(vW.xz*1.5+uTime*0.2)+0.25*sin(vW.x*0.8-uTime*1.2));
        outgoingLight = mix(outgoingLight, (irradiance+vBake)*0.6+0.25, foam*0.7); }
      #include <opaque_fragment>`);
    else if (mode !== 'mirror') f = f.replace('#include <opaque_fragment>', `{ float sss = ${(def.sss || 0).toFixed(2)}, rimK = ${mode === 'prop' || mode === 'leaf' ? '1.0' : '0.35'}; ${RIM} }
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => ['p1', mode, mat.normalMap ? 'n' : '', def.tex ? 't' : '', pom ? 'p' + BUDGET.pom.join('/') + BUDGET.shadow + BUDGET.reach : '', cut ? 'c' : '', shape ? def.w + (def.seam ? 's' : '') + def.sss : def.sss || 0, BUDGET.rich].join('-');
  return mat;
}

// The shared wear maps every lit surface reads.
export async function loadWear() {
  if (LITE.on || G.uWear.value) return;
  const o = { repeat: true, srgb: false, max: 512 };
  [G.uWear.value, G.uWear2.value, G.uGrain.value] = await Promise.all(['wear', 'wear2', 'grain'].map(k => loadTex(`mat/${k}.webp`, o)));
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

// Banks of indicator lamps. uv counts lamps; aMat = brightness, rate, share lit, seed.
function lampsMat() {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uGlow: U.uGlow, uTime: U.uTime, uLamps: U.uLamps },
    fog: true, vertexColors: true,
    vertexShader: `attribute vec4 aMat; varying vec3 vC; varying vec4 vM; varying vec2 vU;
      #include <fog_pars_vertex>
      void main(){ vC = color; vM = aMat; vU = uv; vec4 mvPosition = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uGlow, uTime; uniform vec4 uLamps; varying vec3 vC; varying vec4 vM; varying vec2 vU;
      #include <fog_pars_fragment>
      float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
      void main(){
        vec2 cell = floor(vU), f = fract(vU)-0.5; float seed = h21(cell+vM.w*7.31);
        float t = floor(uTime*vM.y*uLamps.y*(0.4+seed*1.4)+seed*50.0);
        float on = step(h21(cell*1.7+t*0.37+vM.w), vM.z*uLamps.x);
        float row = h21(vec2(cell.y, vM.w));
        vec3 c = row > 0.82 ? vec3(1.0,0.12,0.06) : row > 0.6 ? vec3(1.0,0.62,0.15) : vC;
        c = mix(c, vec3(1.0,0.1,0.05), uLamps.z);
        float d = max(abs(f.x), abs(f.y)*1.15); float aa = fwidth(vU.x);
        float dot_ = 1.0-smoothstep(0.26-aa, 0.34+aa, d);
        float far_ = smoothstep(0.25, 0.8, aa);
        float lit = mix(dot_*on, 0.36*vM.z*uLamps.x, far_);
        vec3 o = vec3(0.012,0.012,0.014) + c*0.03*dot_ + c*lit*vM.x*uGlow;
        gl_FragColor = vec4(o, 1.0);
        #include <fog_fragment>
      }`,
  });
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
    if (def.mode === 'lamps') return lampsMat();
    const deep = def.tex && !LITE.on && BUDGET.pom[1] > 0 && (def.d >= 0.006 || def.seam) && (BUDGET.rich || def.d >= 0.01);
    const [map, nrm, hgt] = def.tex ? await Promise.all([loadTex(`mat/${def.tex}.webp`, { repeat: true }), LITE.on ? null : loadTex(`mat/${def.tex}_n.webp`, { repeat: true, srgb: false }),
      deep ? loadTex(`mat/${def.tex}_h.webp`, { repeat: true, srgb: false, max: BUDGET.rich ? 1024 : 256 }) : null, loadWear()]) : [null, null, null, await loadWear()];
    if (LITE.on) return liteMat(map, def);
    if (def.mode === 'win') return windowMat();
    if (def.mode === 'glass') return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.28, depthWrite: false });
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
  patch(m, cut ? { mode: 'leaf', sss: 0.7 } : { mode: 'prop' });
  return m;
}
SURF.prop = `roughnessFactor = clamp(dt.b + (texture2D(uWear, vW.xz*0.7 + vW.y*0.4).r - 0.5)*0.2, 0.08, 1.0); metalnessFactor = vMat.z;
  diffuseColor.rgb *= mix(1.0, 0.7, uAge.x*(1.0 - smoothstep(0.0, 0.35, vW.y))*step(-0.2, vW.y));`;
SURF.leaf = `roughnessFactor = clamp(dt.b, 0.3, 1.0);`;

// Stains, cracks and labels laid over other surfaces.
export function decalMat(map) {
  if (LITE.on) return new THREE.MeshBasicMaterial({ visible: false });
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  return patch(m, { mode: 'decal' });
}
SURF.decal = `roughnessFactor = vMat.y; diffuseColor.a *= vMat.w;`;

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
