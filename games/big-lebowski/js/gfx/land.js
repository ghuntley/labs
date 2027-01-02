// Terrain, water and signs.
import * as THREE from './three.js';
import { tex, pixels } from './assets.js';
import { G, SURF, TIERS, patch, extend, DIRECT, LIGHTS_BEGIN, matQuality, avgColor, fogU, colorSize, lampU } from './materials.js';
import { buildGrass, rng } from './flora.js';
import { META } from './meta.js';

const GRASSY = { grass: 1, meadow: 1.2, forest: 0.25, leaves: 0.1, lawn: 1, drygrass: 0.9, chaparral: 0.12 };

export function heightField(meta, data) {
  const { x: x0, z: z0, size, n } = meta, H = Float32Array.from(data, v => v / 100);
  const h = (x, z) => {
    const fx = Math.min(n - 1.001, Math.max(0, (x - x0) / size * (n - 1))), fz = Math.min(n - 1.001, Math.max(0, (z - z0) / size * (n - 1)));
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * n + i;
    return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + n] * (1 - u) + H[o + n + 1] * u) * v;
  };
  return { h, H };
}

const RELIEF = { grass: 0.03, meadow: 0.04, leaves: 0.045, forest: 0.045, mud: 0.05, soil: 0.06, path: 0.04, gravel: 0.035, shingle: 0.06, sand: 0.025, cobble: 0.06, paving: 0.02, asphalt: 0.012, road: 0.012, tarmac: 0.012, sidewalk: 0.012, concrete: 0.008, lawn: 0.025, drygrass: 0.04, chaparral: 0.05 };

// The heights of the four layers in the four channels of one texture, which keeps the terrain
// within the sixteen samplers every WebGL 2 device offers.
async function reliefOf(layers, S) {
  const imgs = await Promise.all(layers.map(l => pixels(`tex/${SURF[l].tex}_h.webp`, { srgb: false, max: S })));
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
  const out = new Uint8Array(S * S * 4);
  imgs.forEach((t, k) => {
    g.drawImage(t.image, 0, 0, S, S); const px = g.getImageData(0, 0, S, S).data, flip = t.flipY;
    for (let y = 0; y < S; y++) { const row = (flip ? S - 1 - y : y) * S; for (let x = 0; x < S; x++) out[(y * S + x) * 4 + k] = px[(row + x) * 4]; }
    t.done();
  });
  const t = new THREE.DataTexture(out, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}

async function terrainMaterial(layers, splat, meta, o) {
  const lv = matQuality.level, simple = lv === 0, T = TIERS[lv], full = lv >= 1;
  const L = [0, 1, 2, 3].map(i => layers[i] || layers[0]);
  const get = (k, opt) => Promise.all(L.map(l => tex(`tex/${SURF[l].tex}${k}.webp`, { repeat: true, ...opt })));
  const [maps, nors, hs] = await Promise.all([Promise.all(L.map(l => tex(`tex/${SURF[l].tex}.webp`, { repeat: true, max: colorSize(SURF[l]) }))), full ? get('_n', { srgb: false, max: T.nmax }) : [], full ? reliefOf(L, lv >= 3 ? 512 : 256) : null]);
  const steps = [0, 5, 8, 20][lv], reach = [0, 5, 9, 18][lv];
  const U = { tSplat: { value: splat }, uHF: { value: new THREE.Vector3(meta.x, meta.z, meta.size) }, uTile: { value: new THREE.Vector4(...L.map(l => 1 / SURF[l].tile)) },
    uRel: { value: new THREE.Vector4(...L.map(l => RELIEF[l] ?? 0.03)) }, uHard: { value: new THREE.Vector4(...L.map(l => (/asphalt|road|paving|cobble|tarmac|sidewalk|concrete/.test(l) ? 1 : 0))) },
    uFrost: { value: o.frost || 0 }, uGTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) }, uFar: { value: new THREE.Color(...(L[2] === 'leaves' ? [0.62, 0.85, 1.1] : [1, 1, 1])) }, uT1: { value: new THREE.Color(...(L[1] === 'gravel' ? [0.42, 0.38, 0.33] : L[1] === 'path' || L[1] === 'mud' ? [1.5, 1.6, 1.8] : L[1] === 'sand' ? [0.8, 0.8, 0.85] : [1, 1, 1])) } };
  maps.forEach((m, i) => { U['tL' + i] = { value: m }; if (full) U['tN' + i] = { value: nors[i] }; });
  if (full) U.tRelief = { value: hs };
  const m = simple ? new THREE.MeshLambertMaterial() : new THREE.MeshStandardMaterial({ roughness: 0.9 });
  if (hs) m.addEventListener('dispose', () => hs.dispose());
  patch(m, { key: 'terrain', uniforms: U, bake: false,
    fhead: `uniform sampler2D tSplat, tL0, tL1, tL2, tL3; ${full ? 'uniform sampler2D tN0, tN1, tN2, tN3, tRelief, tWeather;' : ''} uniform vec3 uHF, uGTint, uFar, uT1; uniform vec4 uTile, uRel, uHard; uniform float uFrost;
      vec2 gdx, gdy;
      vec3 lay(sampler2D t, vec2 p, float k, float far){ vec3 a = textureGrad(t, p * k, gdx * k, gdy * k).rgb; ${lv < 2 ? 'return a;' : 'mat2 R = mat2(0.8, -0.6, 0.6, 0.8); vec3 b = textureGrad(t, R * p * k * 0.23, R * gdx * k * 0.23, R * gdy * k * 0.23).rgb; return mix(a, b, 0.25 + far * 0.6);'} }
      ${full ? `vec4 gSel; float gK;
      float hAt(vec2 p){ return dot(textureGrad(tRelief, p * gK, gdx * gK, gdy * gK), gSel); } // the leading layer carries the relief
      float hOf(vec2 p, int i){ float k = uTile[i]; return textureGrad(tRelief, p * k, gdx * k, gdy * k)[i]; }
      vec3 sum4(sampler2D a, sampler2D b, sampler2D c, sampler2D d, vec2 p, vec4 w){ vec3 s = vec3(0.0);
        if (w.x > 0.01) s += textureGrad(a, p * uTile.x, gdx * uTile.x, gdy * uTile.x).rgb * w.x;
        if (w.y > 0.01) s += textureGrad(b, p * uTile.y, gdx * uTile.y, gdy * uTile.y).rgb * w.y;
        if (w.z > 0.01) s += textureGrad(c, p * uTile.z, gdx * uTile.z, gdy * uTile.z).rgb * w.z;
        if (w.w > 0.01) s += textureGrad(d, p * uTile.w, gdx * uTile.w, gdy * uTile.w).rgb * w.w; return s; }` : ''}`,
    frag: `vec2 tp = vWPos.xz; vec2 suv = (tp - uHF.xy) / uHF.z; gdx = dFdx(tp) * gfxT.w; gdy = dFdy(tp) * gfxT.w;
      vec4 sp = texture2D(tSplat, suv); float inside = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0); sp = mix(vec4(0., 0., 0., 1.), sp, inside);
      vec3 nz = texture2D(uNoise, tp * 0.021).rgb, nz2 = texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * tp * 0.19).rgb;
      vec3 toEye = cameraPosition - vWPos; float tDist = length(toEye); toEye /= tDist;
      float far = smoothstep(8.0, 60.0, tDist);
      vec4 w = vec4(max(0.0, 1.0 - sp.r - sp.g - sp.b), sp.rgb);
      float tD = 0.0, tHit = 0.0; vec3 tHm = vec3(0.5, 1.0, 0.5);
      ${full ? `{ float top = max(max(w.x, w.y), max(w.z, w.w)); gSel = step(top, w); gSel /= max(dot(gSel, vec4(1.0)), 1.0); gK = dot(gSel, uTile);
        // fade the relief out where two layers meet, so that no seam opens
        tD = dot(gSel, uRel) * (1.0 - smoothstep(${(reach * 0.5).toFixed(1)}, ${reach.toFixed(1)}, tDist)) * smoothstep(0.5, 0.8, top);
        if (tD > 0.002) {
          vec2 slope = -toEye.xz / max(toEye.y, 0.2); float n = mix(${steps.toFixed(1)}, ${(steps * 0.4).toFixed(1)}, toEye.y); float st = tD / n;
          float d = st * 0.5 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), prev = 0.0, gap = 1.0;
          for (int i = 0; i < ${steps + 1}; i++) { float h = (1.0 - hAt(tp + slope * d)) * tD;
            if (d >= h) { d = mix(prev, d, i == 0 ? 1.0 : gap / max(gap + d - h, 1e-6)); break; } gap = h - d; prev = d; d += st; }
          tHit = min(d, tD); tp += slope * tHit; } }` : ''}
      vec3 c0 = vec3(0.0), c1 = c0, c2 = c0, c3 = c0; // only the layers present here are read
      if (w.x > 0.01) c0 = lay(tL0, tp, uTile.x, far) * uGTint; if (w.y > 0.01) c1 = lay(tL1, tp, uTile.y, far) * uT1;
      if (w.z > 0.01) c2 = lay(tL2, tp, uTile.z, far) * uFar; if (w.w > 0.01) c3 = lay(tL3, tp, uTile.w, far);
      // height-aware blend keeps edges crisp
      ${full ? 'vec4 h4 = vec4(0.5); if (w.x > 0.01) h4.x = hOf(tp, 0); if (w.y > 0.01) h4.y = hOf(tp, 1); if (w.z > 0.01) h4.z = hOf(tp, 2); if (w.w > 0.01) h4.w = hOf(tp, 3);' : ''}
      vec4 hh = ${full ? 'h4 * 0.6' : 'vec4(dot(c0, vec3(.33)), dot(c1, vec3(.33)), dot(c2, vec3(.33)), dot(c3, vec3(.33))) * 3.0'} + (nz2.r - 0.5) * 0.6;
      vec4 bw = w + hh * step(0.01, w) * 0.4; float mx = max(max(bw.x, bw.y), max(bw.z, bw.w)) - 0.45;
      bw = max(bw - mx, 0.0) * step(0.01, w); bw /= max(dot(bw, vec4(1.0)), 1e-3);
      vec3 tc = c0 * bw.x + c1 * bw.y + c2 * bw.z + c3 * bw.w;
      tc *= 0.7 + 0.6 * nz.r; tc = mix(tc, tc * vec3(1.15, 1.05, 0.8), nz.g * 0.5);
      float hard = dot(bw, uHard); float stain = 0.0;
      ${full ? `tHm.r = dot(h4, bw); tHm.g = 0.55 + 0.45 * smoothstep(0.0, 0.6, tHm.r);
      { vec3 we = textureGrad(tWeather, tp * 0.13, gdx * 0.13, gdy * 0.13).rgb;
        stain = smoothstep(0.55, 0.8, we.g + (1.0 - sp.a) * 0.6) * hard * (0.4 + uWear.x * 0.6);
        tc *= 1.0 - stain * 0.35; tc *= mix(1.0, 0.75 + 0.25 * tHm.g, 1.0 - far); }` : ''}
      if (uFrost > 0.0) { // rime gathers in broad drifts and catches on the raised blades
        float drift = nz.b * 0.55 + nz2.g * 0.45 + (dot(tc, vec3(0.33)) - 0.08) * 1.5 + (tHm.r - 0.5) * 0.2;
        float rime = smoothstep(0.55 - uFrost, 1.05 - uFrost, drift) * (1.0 - bw.y * 0.7);
        tc = mix(tc, vec3(0.42, 0.47, 0.52) * (0.75 + 0.5 * nz2.b), rime * 0.5); }
      diffuseColor.rgb = tc;`,
    pre: 'gAO = sp.a * mix(1.0, tHm.g, 0.7);',
  });
  if (full) extend(m, s => {
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${DIRECT}`)
      .replace('#include <roughnessmap_fragment>', `
      vec3 pk = sum4(tN0, tN1, tN2, tN3, tp, bw);
      float roughnessFactor = clamp(pk.b - stain * 0.15, 0.3, 1.0); float puddle = smoothstep(0.5, 0.62, nz.g * 0.5 + texture2D(uNoise, tp * 0.09).g * 0.6 + (0.5 - tHm.r) * 0.12) * uWet;
      diffuseColor.rgb *= 1.0 - 0.4 * uWet; roughnessFactor = mix(roughnessFactor, 0.35, uWet * 0.6); roughnessFactor = mix(roughnessFactor, 0.05, puddle);`)
      .replace('#include <normal_fragment_maps>', `{ vec2 mn = (pk.xy * 2.0 - 1.0) * (1.0 - far * 0.8) * (1.0 - puddle);
        vec3 wn = inverseTransformDirection(normal, viewMatrix); wn = normalize(wn + vec3(mn.x, 0.0, -mn.y) * 1.1); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularF90 = mix(0.7, 1.0, max(hard, uWet));
        ${T.shadow ? `if (tD > 0.006 && uSunDir.y > 0.05) { vec2 sl = uSunDir.xz / max(uSunDir.y, 0.2); float occ = 0.0; float st = tHit / ${lv > 2 ? 6 : 3}.0;
          for (int i = 1; i <= ${lv > 2 ? 6 : 3}; i++) { float r = st * float(i); occ = max(occ, ((tHit - r) - (1.0 - hAt(tp + sl * r)) * tD) / tD * (1.0 - float(i) / ${lv > 2 ? 8 : 5}.0)); }
          gShadow = 1.0 - saturate(occ * 5.0) * 0.8; }` : ''}`)
      .replace('#include <lights_fragment_begin>', LIGHTS_BEGIN());
  });
  return m;
}

function gridGeo(n, f) {
  const pos = new Float32Array(n * n * 3), idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = f(i, j); pos.set(p, (j * n + i) * 3); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export async function waterMaterial(view, w, hfTex, meta) {
  const nor = await tex('tex/water_n.webp', { srgb: false, repeat: true });
  const L = view.look, info = META.sky[L.sky];
  const hor = L.night ? [0.03, 0.04, 0.065] : info.hor.map(c => c * L.skyI), zen = L.night ? [0.006, 0.01, 0.02] : info.zen.map(c => c * L.skyI);
  const deep = new THREE.Color(w.c || '#1c2a26').multiplyScalar(L.night ? 0.08 : 0.4 + L.sunI * 0.15);
  const sky = view.sky.u;
  return new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false,
    uniforms: { tSky: sky.tSky, uRot: sky.uRot, uRange: sky.uRange, uSkyI: sky.uI, uNight: sky.uNight, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...fogU, uTime: G.uTime, uNoise: G.uNoise, uSunDir: G.uSunDir, uSunCol: G.uSunCol, tN: { value: nor }, tH: { value: hfTex },
      uHF: { value: new THREE.Vector3(meta.x, meta.z, meta.size) }, uHor: { value: new THREE.Color(...hor) }, uZen: { value: new THREE.Color(...zen) }, uDeep: { value: deep },
      uFlow: { value: new THREE.Vector2(...(w.flow || [0.3, 0.1])) }, uWave: { value: w.wave ?? 0.12 }, uSea: { value: w.sea ? 1 : 0 }, uAmb: { value: L.night ? 0.05 : 0.6 + L.sunI * 0.3 } },
    vertexShader: `#include <common>
#include <fog_pars_vertex>
varying vec3 vW; uniform float uTime, uSea;
void main(){ vec4 wp = modelMatrix * vec4(position, 1.0);
  if (uSea > 0.5) wp.y += (sin(wp.z * 0.45 - uTime * 1.2 + sin(wp.x * 0.08) * 2.0) * 0.12 + sin(wp.x * 0.21 + wp.z * 0.5 - uTime * 1.7) * 0.05) * (1.0 - smoothstep(80.0, 200.0, length(wp.xz)));
  vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `#include <common>
#include <fog_pars_fragment>
varying vec3 vW; uniform float uTime, uWave, uSea, uAmb, uRot, uRange, uSkyI, uNight; uniform sampler2D tN, tH, uNoise, tSky; uniform vec3 uHF, uHor, uZen, uDeep, uSunDir, uSunCol; uniform vec2 uFlow;
void main(){
  vec2 p = vW.xz; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
  vec2 a = texture2D(tN, p * 0.11 + uFlow * uTime * 0.05).xy - 0.5, b = texture2D(tN, p * 0.27 - uFlow.yx * uTime * 0.07 + 0.3).xy - 0.5, c = texture2D(tN, p * 0.023 + uTime * 0.01).xy - 0.5;
  vec2 nn = (uSea > 0.5 ? (a * 0.8 + b * 0.9 + c * 0.5) * 0.6 : a + b * 0.7 + c) * uWave * (1.0 - smoothstep(30.0, 300.0, dist) * 0.7);
  vec3 N = normalize(vec3(nn.x, 1.0, nn.y));
  vec2 suv = (p - uHF.xy) / uHF.z; float inside = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
  float depth = mix(5.0, vW.y - texture2D(tH, suv).r, inside);
  float fr = 0.02 + 0.98 * pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 5.0);
  if (uSea > 0.5) fr *= 0.75; // a broken surface mirrors less
  vec3 R = reflect(-V, N); R.y = abs(R.y);
  vec3 sky = mix(uHor, uZen, pow(R.y, 0.5));
  if (uNight < 0.5) { // the photographed sky
    vec3 e = texture2D(tSky, vec2(atan(R.z, R.x) / 6.2831853 + 0.5 + uRot, clamp((1.0 - asin(clamp(R.y, 0.0, 1.0)) / 1.5707963) * (64.0 / 65.0), 0.002, 0.998))).rgb;
    sky = mix(sky, e * e * uRange * uSkyI, 0.75); }
  sky *= uSea > 0.5 ? 0.9 : mix(0.25, 0.8, smoothstep(0.1, 0.6, R.y));
  // GGX lobe for the sun on water, widening with distance
  vec3 Hh = normalize(uSunDir + V); float al = mix(0.06, 0.16, smoothstep(10.0, 200.0, dist)); al *= al;
  float nh = max(dot(N, Hh), 0.0), nl = max(dot(N, uSunDir), 0.0), dd = nh * nh * (al * al - 1.0) + 1.0;
  float ggx = al * al / (3.14159 * dd * dd); float F = 0.02 + 0.98 * pow(1.0 - max(dot(Hh, V), 0.0), 5.0);
  vec3 spec = uSunCol * min(ggx * F * nl / max(4.0 * max(dot(N, V), 0.1) * max(nl, 0.1), 0.05), 30.0);
  vec3 col = uDeep * (0.8 + 0.4 * (a.x + 0.5)) * (1.0 - fr) + sky * fr + spec;
  float alpha = clamp(depth * (uSea > 0.5 ? 3.2 : 1.6), 0.0, 0.94); alpha = max(alpha, fr * step(0.0, depth));
  float fn = texture2D(uNoise, p * 0.15 + uTime * 0.03).r;
  float foam;
  if (uSea > 0.5) {
    // broken crests rolling in, a lace of spent foam behind them, and the wash at the edge
    float fine = texture2D(uNoise, p * vec2(0.9, 1.3) + uFlow * uTime * 0.08).g, lace = texture2D(uNoise, p * 2.7 - uTime * 0.05).b;
    float ph = p.y * 0.45 - uTime * 1.2 + sin(p.x * 0.08) * 2.0 + (fn - 0.5) * 3.0;
    float crest = smoothstep(0.8, 1.0, sin(ph)), trail = smoothstep(0.0, 1.0, sin(ph + 0.5));
    float zone = 1.0 - smoothstep(0.2, 1.3, depth);
    float web = smoothstep(0.45, 0.75, fine * 0.6 + lace * 0.4);
    foam = zone * (crest * (0.3 + 0.7 * web) * smoothstep(0.35, 0.65, fn + 0.05) + trail * web * 0.22);
    foam += (1.0 - smoothstep(0.0, 0.14, depth)) * (0.4 + 0.6 * web);
    foam += smoothstep(0.78, 0.92, fn) * 0.18 * web * smoothstep(0.1, 0.3, a.y + c.y);
    foam = clamp(foam, 0.0, 1.0) * 0.7 * (1.0 - smoothstep(60.0, 200.0, dist) * 0.6);
  } else foam = (1.0 - smoothstep(0.0, 0.12, depth)) * smoothstep(0.35, 0.6, fn) * 0.25;
  col = mix(col, vec3(0.62, 0.63, 0.62) * uAmb, foam); alpha = max(alpha, foam) * smoothstep(-0.02, 0.05, depth);
  gl_FragColor = vec4(col, alpha);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}`,
  });
}

export async function buildLand(view, d, opts) {
  const meta = d.hf, { h, H } = heightField(meta, d.v.hf), n = meta.n, sp = d.v.splat;
  const season = opts.season || d.season || 'summer', frost = GRASSY[meta.layers[0]] ? (opts.frost ?? view.look.frost ?? 0) : 0;
  const splat = new THREE.DataTexture(new Uint8Array(sp), n, n); splat.magFilter = splat.minFilter = THREE.LinearFilter; splat.needsUpdate = true;
  const tint = d.gtint || (meta.layers[0] === 'leaves' ? [0.62, 0.85, 1.1] : meta.layers[0] === 'shingle' ? [0.8, 0.8, 0.8] : GRASSY[meta.layers[0]] >= 1 ? (season === 'autumn' ? [1.25, 0.95, 0.7] : season === 'winter' ? [1.15, 0.92, 1.0] : [1, 1.05, 1]) : [1, 1, 1]);
  const mat = await terrainMaterial(meta.layers, splat, meta, { frost, tint });
  const step = view.q.mat <= 1 && n > 129 ? 2 : 1, gn = (n - 1) / step + 1;
  // a coarser ground is let down a little beneath tarmac, so that it cannot break through
  const sink = step > 1 && d.roadw ? 0.25 : 0;
  const geo = gridGeo(gn, (i, j) => { const o = j * step * n + i * step; return [meta.x + i / (gn - 1) * meta.size, H[o] - sink * sp[o * 4] / 255, meta.z + j / (gn - 1) * meta.size]; });
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.userData.own = mesh.userData.ownMat = true; view.world.add(mesh);
  geo.addEventListener('dispose', () => splat.dispose());

  // distant hills ringing the playable ground
  if (d.skirt !== 0 && !(d.view && d.skirt === undefined)) {
    const cx = meta.x + meta.size / 2, cz = meta.z + meta.size / 2, half = meta.size / 2, amp = (d.hills ?? 30) * 0.8, R = rng(5), ph = R() * 10;
    const rings = 14, segs = 96, pos = [], idx = [];
    for (let r = 0; r <= rings; r++) for (let s = 0; s <= segs; s++) {
      const a = s / segs * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), sq = 1 / Math.max(Math.abs(dx), Math.abs(dz));
      const t = r / rings, rad = half * sq * 0.995 + (t * t) * 900;
      const x = cx + dx * rad, z = cz + dz * rad, e = h(x, z);
      const hill = (Math.sin(a * 3 + ph) * 0.5 + Math.sin(a * 7 + ph * 2) * 0.3 + Math.sin(a * 13) * 0.1 + 0.7) * amp * Math.min(1, t * 1.6);
      const sea = d.seaDir && (dx * d.seaDir[0] + dz * d.seaDir[1]) > 0.2;
      pos.push(x, r === 0 ? e - 0.05 : sea ? e - 5 : e + hill - 0.3, z);
    }
    for (let r = 0; r < rings; r++) for (let s = 0; s < segs; s++) { const a = r * (segs + 1) + s, b = a + segs + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const sk = new THREE.Mesh(g, mat); sk.userData.own = true; view.world.add(sk);
  }

  const waters = [];
  if (d.water?.length) {
    const half = new Uint16Array(n * n); for (let i = 0; i < n * n; i++) half[i] = THREE.DataUtils.toHalfFloat(H[i]);
    const ht = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType); ht.magFilter = ht.minFilter = THREE.LinearFilter; ht.needsUpdate = true;
    geo.addEventListener('dispose', () => ht.dispose());
    for (const w of d.water) {
      const [x0, z0, x1, z1] = w.r; const seg = w.sea ? (view.q.mat > 1 ? 96 : 48) : 1;
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, seg, seg); g.rotateX(-Math.PI / 2);
      if (w.sea) { // crowd the vertices around the shore, where the swell shows
        const P = g.attributes.position, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const warp = (u, lo, hi) => { const t = u * 2 - 1, k = Math.sign(t) * (0.12 * Math.abs(t) + 0.88 * Math.abs(t) ** 3); return k < 0 ? -k * lo : k * hi; };
        for (let i = 0; i < P.count; i++) P.setXYZ(i, warp((P.getX(i) + cx - x0) / (x1 - x0), x0, x1) - cx, 0, warp((P.getZ(i) + cz - z0) / (z1 - z0), z0, z1) - cz);
      }
      const m = new THREE.Mesh(g, await waterMaterial(view, w, ht, meta)); m.position.set((x0 + x1) / 2, w.y, (z0 + z1) / 2); m.userData.own = m.userData.ownMat = true; m.renderOrder = 2;
      view.world.add(m); waters.push(w);
    }
  }
  for (const sg of d.signs || []) view.world.add(signMesh(...sg));
  const gw = [0, 1, 2, 3].map(i => GRASSY[meta.layers[i]] || 0);
  const land = { h, mesh, waters, grassH: d.grassH || 1,
    grassAt(x, z) {
      const fx = (x - meta.x) / meta.size * (n - 1), fz = (z - meta.z) / meta.size * (n - 1);
      if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return 0;
      const o = (Math.round(fz) * n + Math.round(fx)) * 4, a = sp[o] / 255, b = sp[o + 1] / 255, c = sp[o + 2] / 255;
      const k = Math.max(0, 1 - a - b - c) * gw[0] + a * gw[1] + b * gw[2] + c * gw[3];
      if (k < 0.35) return 0;
      for (const w of waters) if (x > w.r[0] && x < w.r[2] && z > w.r[1] && z < w.r[3] && h(x, z) < w.y + 0.1) return 0;
      for (const q of d.nograss || []) if (x > q[0] && x < q[2] && z > q[1] && z < q[3]) return 0;
      return k * Math.min(1, sp[o + 3] / 200);
    }, update() {} };
  const grass = await buildGrass(view, land, d.grass ?? 1, season, frost, (d.grassCol || avgColor(meta.layers.find(l => GRASSY[l] >= 0.9) || 'grass').map((c, i) => c * (season === 'autumn' ? [1.2, 0.95, 0.8][i] : season === 'winter' ? [1.2, 0.95, 1.0][i] : 1) * 1.1)));
  if (grass) land.update = () => grass.update();
  return land;
}

// Lettering for the city's signs. Returns a canvas.
const FACES = { shop: ['800', '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif'], script: ['italic 700', '"Brush Script MT", "Segoe Script", Georgia, serif'], road: ['600', '"Helvetica Neue", Helvetica, Arial, sans-serif'],
  street: ['600', 'Helvetica, Arial, sans-serif'], stop: ['800', 'Helvetica, Arial, sans-serif'], board: ['900', 'Impact, "Arial Black", Arial, sans-serif'], plain: ['700', 'Georgia, serif'], neon: ['italic 600', '"Trebuchet MS", Verdana, sans-serif'], hand: ['700', '"Comic Sans MS", "Marker Felt", cursive'] };
function citySign(text, w, h, bg, fg, style) {
  const c = document.createElement('canvas'), big = Math.max(w, h) > 6 ? 768 : Math.max(w, h) < 1.5 ? 256 : 512;
  if (w >= h) { c.width = big; c.height = Math.max(32, Math.round(big * h / w)); } else { c.height = big; c.width = Math.max(32, Math.round(big * w / h)); }
  const g = c.getContext('2d'), W = c.width, H = c.height, u = Math.min(W, H), R = rng(text.length * 31 + w * 7);
  const [wt, face] = FACES[style] || FACES.shop;
  if (style === 'stop') {
    const oct = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); } g.closePath(); };
    oct(W * 0.52); g.fillStyle = fg; g.fill(); oct(W * 0.48); g.fillStyle = bg; g.fill();
  } else { g.fillStyle = style === 'neon' ? '#120c10' : bg; g.fillRect(0, 0, W, H); }
  if (style === 'road' || style === 'street') { g.strokeStyle = fg; g.lineWidth = Math.max(2, u * 0.035); const i = u * 0.06; g.beginPath(); g.roundRect ? g.roundRect(i, i, W - 2 * i, H - 2 * i, u * 0.1) : g.rect(i, i, W - 2 * i, H - 2 * i); g.stroke(); }
  if (style === 'shop') { g.fillStyle = fg; g.fillRect(0, 0, W, H * 0.07); g.fillRect(0, H * 0.93, W, H * 0.07); }
  if (style === 'board') { // a sun, stripes or a disc behind the words
    g.globalAlpha = 0.22; g.fillStyle = fg; const k = (R() * 3) | 0;
    if (k === 0) { g.beginPath(); g.arc(W * 0.85, H * 0.5, H * 0.45, 0, 7); g.fill(); }
    else if (k === 1) for (let i = 0; i < 4; i++) g.fillRect(0, H * (0.78 + i * 0.055), W, H * 0.025);
    else { g.beginPath(); g.moveTo(0, H); g.lineTo(W * 0.3, 0); g.lineTo(W * 0.42, 0); g.lineTo(W * 0.12, H); g.fill(); }
    g.globalAlpha = 1;
  }
  const lines = String(text).split('\n'), room = style === 'stop' ? 0.78 : 0.86;
  const sizes = lines.map((l, i) => { let fs = (H * (style === 'stop' ? 0.4 : 0.74)) / (lines.length * 1.12) * (style === 'board' && i ? 0.62 : style === 'board' && lines.length > 1 ? 1.3 : 1);
    g.font = `${wt} ${fs}px ${face}`; const mw = g.measureText(l).width; return mw > W * room ? fs * W * room / mw : fs; });
  if (style === 'road' || style === 'plain') sizes.fill(Math.min(...sizes));
  const tot = sizes.reduce((a, b) => a + b * 1.15, 0); let y = (H - tot) / 2;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
  lines.forEach((l, i) => {
    const fs = sizes[i]; g.font = `${wt} ${fs}px ${face}`; const cy = y + fs * 0.6; y += fs * 1.15;
    if (style === 'neon') { g.shadowColor = fg; g.shadowBlur = fs * 0.4; g.strokeStyle = fg; g.lineWidth = fs * 0.08; g.strokeText(l, W / 2, cy); g.strokeText(l, W / 2, cy); g.shadowBlur = 0; g.fillStyle = '#fff6f0'; g.globalAlpha = 0.6; g.fillText(l, W / 2, cy); g.globalAlpha = 1; return; }
    if (style === 'shop' || style === 'board') { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillText(l, W / 2 + fs * 0.05, cy + fs * 0.05); g.fillStyle = fg; }
    g.fillText(l, W / 2, cy);
  });
  if (style !== 'stop' && style !== 'neon') { // sun fade and grime
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(60,45,30,${0.02 + R() * 0.05})`; g.fillRect(R() * W, 0, 1 + R() * 6, H * (0.2 + R() * 0.8)); }
    const vg = g.createLinearGradient(0, 0, 0, H); vg.addColorStop(0, 'rgba(255,250,235,0.10)'); vg.addColorStop(1, 'rgba(50,35,20,0.18)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }
  return c;
}

export function signMesh(text, x, y, z, ry, w, h, bg, fg, style, lit) {
  if (style) {
    const t = new THREE.CanvasTexture(citySign(text, w, h, bg, fg, style)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const P = { map: t, alphaTest: style === 'stop' ? 0.5 : 0 };
    const mat = matQuality.level === 0 ? new THREE.MeshLambertMaterial(P) : new THREE.MeshStandardMaterial({ ...P, roughness: style === 'road' ? 0.4 : 0.5 });
    const glow = style === 'neon' ? 'max(uE, 0.6) * 3.0' : lit ? `uE * ${style === 'board' ? '(0.35 + 0.6 * (1.0 - vMapUv.y))' : '1.1'}` : style === 'road' || style === 'stop' ? 'uE * 0.12' : '';
    patch(mat, { key: 'csign' + glow, bake: false, vol: true, uniforms: { uE: lampU.uLamp }, fhead: 'uniform float uE;', light: glow ? `reflectedLight.indirectDiffuse += diffuseColor.rgb * ${glow};` : '' });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.receiveShadow = true;
    m.position.set(x, y, z); m.rotation.y = ry; m.userData.own = m.userData.ownMat = true; m.geometry.addEventListener('dispose', () => t.dispose());
    return m;
  }
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.max(32, Math.round(512 * h / w));
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(8, 8, c.width - 16, c.height - 16);
  const lines = text.split('\n'); let fs = Math.min(c.height / (lines.length + 0.8), 90);
  g.font = `600 ${fs}px Georgia, serif`; const mw = Math.max(...lines.map(l => g.measureText(l).width)); if (mw > 460) fs *= 460 / mw;
  g.font = `600 ${fs}px Georgia, serif`; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, 256, c.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.2));
  // weathering over the paint, and a matching relief: raised lettering on a grained board
  const R = rng(text.length * 31 + 7), rc = document.createElement('canvas'); rc.width = c.width; rc.height = c.height;
  const q = rc.getContext('2d'); q.drawImage(c, 0, 0);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '30,24,18' : '220,210,190'},${0.03 + R() * 0.06})`; const sx = R() * c.width, sy = R() * c.height; g.fillRect(sx, sy, 2 + R() * 40, 1 + R() * 3); }
  const vg = g.createLinearGradient(0, 0, 0, c.height); vg.addColorStop(0, 'rgba(40,30,20,0.18)'); vg.addColorStop(0.3, 'rgba(40,30,20,0)'); vg.addColorStop(1, 'rgba(40,30,20,0.25)'); g.fillStyle = vg; g.fillRect(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  let mat, nt = null;
  if (matQuality.level === 0) mat = new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide });
  else {
    const W = c.width, H = c.height, src = q.getImageData(0, 0, W, H), out = q.createImageData(W, H), b0 = src.data[0] + src.data[1] + src.data[2];
    const hgt = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) { const y = (i / W) | 0, x = i % W; hgt[i] = Math.min(1, Math.abs(src.data[i * 4] + src.data[i * 4 + 1] + src.data[i * 4 + 2] - b0) / 200) + 0.15 * Math.sin(y * 0.9 + Math.sin(x * 0.02) * 3); }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, dx = hgt[y * W + Math.min(W - 1, x + 1)] - hgt[y * W + Math.max(0, x - 1)], dy = hgt[Math.min(H - 1, y + 1) * W + x] - hgt[Math.max(0, y - 1) * W + x];
      out.data[i * 4] = 128 - dx * 90; out.data[i * 4 + 1] = 128 + dy * 90; out.data[i * 4 + 2] = 255; out.data[i * 4 + 3] = 255;
    }
    q.putImageData(out, 0, 0); nt = new THREE.CanvasTexture(rc);
    mat = patch(new THREE.MeshStandardMaterial({ map: t, normalMap: nt, roughness: 0.55, side: THREE.DoubleSide }), { key: 'sign', bake: false, vol: true });
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.receiveShadow = true;
  m.position.set(x, y, z); m.rotation.y = ry; m.userData.own = m.userData.ownMat = true; m.geometry.addEventListener('dispose', () => { t.dispose(); nt?.dispose(); });
  return m;
}
