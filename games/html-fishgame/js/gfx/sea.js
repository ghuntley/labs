// Terrain mesh and the sea around it.
import * as THREE from 'three';
import * as I from '../island.js';
import { G, FOG_GLSL } from './mat.js';
import { SKY_GLSL } from './sky.js';
import { col, mixc } from './kit.js';
import { fbm, noise, sstep, clamp, smooth } from '../util.js';
import { ZONES } from '../content.js';

export const MAP = 320; // metres covered by the seabed map

// R: coarse depth, G: fishing depth, B: shore distance, A: fine depth
export function seabedMap(N = 256) {
  const d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N - 0.5) * MAP, z = ((j + 0.5) / N - 0.5) * MAP, k = j * N + i;
    const r = Math.hypot(x, z), h = r > 150 ? -30 : I.height(x, z);
    d[k * 4] = clamp((-h + 2) / 32, 0, 1) * 255; // depth below surface, offset by 2
    d[k * 4 + 1] = clamp(I.depthAt(x, z) / 100, 0, 1) * 255;
    d[k * 4 + 2] = clamp((I.offshore(x, z) + 20) / 120, 0, 1) * 255;
    d[k * 4 + 3] = clamp((-h + 1) / 4, 0, 1) * 255; // fine depth near the shore
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// Paths worn into the grass.
const PATHS = [[[0.5, 20], [0, 12], [-3, 4], [-6, -3], [-11, -7], [-10, -10]], [[0, 15], [-6, 14]], [[1, 15], [8, 17]], [[1, 13], [8, 10], [13, 8.5]], [[3, 9], [5, 1]], [[14, 6], [19, 0], [20, -3]]];
function pathD(x, z) {
  let best = 1e9;
  for (const P of PATHS) for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
export function grassAt(x, z, h = I.height(x, z)) {
  const inl = -I.offshore(x, z), n = fbm(x * 0.15, z * 0.15, 3);
  let g = sstep(10.5, 14, inl + (n - 0.5) * 7);
  g = Math.max(g, sstep(2.6, 3.6, h + (n - 0.5)));
  g *= sstep(0.9, 2.0, pathD(x, z) + (n - 0.5) * 1.5);
  g *= sstep(4, 7, Math.hypot(x - I.SHOP.x, z - I.SHOP.z)) * sstep(3.5, 6, Math.hypot(x - I.CAMP.x, z - I.CAMP.z));
  return g;
}

export function terrain(q = 1) {
  // radial-ish grid, dense on the island and coarse offshore
  const N = Math.round(150 * q), ext = 110;
  const warp = t => { const s = Math.sign(t), u = Math.abs(t); return s * (u < 0.7 ? (u / 0.7) * 46 : 46 + ((u - 0.7) / 0.3) ** 1.5 * (ext - 46)); };
  const cnt = (N + 1) * (N + 1), P = new Float32Array(cnt * 3), C = new Float32Array(cnt * 3), Wt = new Float32Array(cnt * 3), Nn = new Float32Array(cnt * 3);
  const sand = col('#ecd09a'), sand2 = col('#dcb67c'), wet = col('#a88a60'), deepS = col('#b8c0a0'), g1 = col('#6fae3c'), g2 = col('#3f8a3a'), g3 = col('#a5b84a'), rock = col('#8d8078'), rock2 = col('#6e6460'), dirt = col('#c9a878');
  const occ = I.COLLIDERS.filter(c => c.r > 0.3);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = warp((i / N) * 2 - 1), z = warp((j / N) * 2 - 1), k = j * (N + 1) + i;
    const h = Math.hypot(x, z) > 130 ? -30 : I.height(x, z);
    P[k * 3] = x; P[k * 3 + 1] = h; P[k * 3 + 2] = z;
  }
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i, x = P[k * 3], h = P[k * 3 + 1], z = P[k * 3 + 2];
    const l = k - (i > 0 ? 1 : 0), r = k + (i < N ? 1 : 0), u = k - (j > 0 ? N + 1 : 0), d = k + (j < N ? N + 1 : 0);
    const dx = (P[r * 3 + 1] - P[l * 3 + 1]) / (P[r * 3] - P[l * 3]), dz = (P[d * 3 + 1] - P[u * 3 + 1]) / (P[d * 3 + 2] - P[u * 3 + 2]);
    const nl = Math.hypot(dx, 1, dz); Nn[k * 3] = -dx / nl; Nn[k * 3 + 1] = 1 / nl; Nn[k * 3 + 2] = -dz / nl;
    const slope = Math.hypot(dx, dz), n = fbm(x * 0.1 + 9, z * 0.1, 3), n2 = noise(x * 0.5, z * 0.5);
    let c = mixc(sand, sand2, sstep(0.35, 0.65, n));
    let g = h > 0.3 ? grassAt(x, z, h) : 0;
    const rk = sstep(0.75, 1.15, slope + (n - 0.5) * 0.5) * sstep(0.5, 2, h);
    if (h > 0.3 && g < 1) c = mixc(c, dirt, sstep(9, 14, -I.offshore(x, z)) * 0.6);
    c = mixc(c, wet, sstep(0.45, 0.05, h + (n2 - 0.5) * 0.1));
    if (h < 0) c = mixc(mixc(wet, deepS, sstep(0, -1.5, h)), col('#7fa890'), sstep(0.55, 0.7, n) * 0.6);
    const gc = mixc(mixc(g1, g2, sstep(0.4, 0.62, fbm(x * 0.08, z * 0.08 + 4, 3))), g3, sstep(0.55, 0.8, n2 * 0.4 + n * 0.6) * 0.7);
    c = mixc(c, gc, smooth(g));
    c = mixc(c, mixc(rock, rock2, n2), rk);
    g *= 1 - rk;
    let ao = 1;
    if (h > -1) for (const o of occ) { const dd = Math.hypot(x - o.x, z - o.z) - o.r * 0.8; if (dd < 2.5) ao = Math.min(ao, 0.62 + 0.38 * sstep(-0.5, o.tag === 'palm' ? 1.2 : 2.5, dd)); }
    C[k * 3] = c[0] * ao; C[k * 3 + 1] = c[1] * ao; C[k * 3 + 2] = c[2] * ao;
    Wt[k * 3] = g; Wt[k * 3 + 1] = rk; Wt[k * 3 + 2] = sstep(0.5, 0.0, h);
  }
  const idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 2, d = a + N + 1; idx.push(a, d, c, a, c, b); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setAttribute('splat', new THREE.BufferAttribute(Wt, 3));
  geo.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  m.customProgramCacheKey = () => 'terrain' + (q < 0.7 ? 'l' : '');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, G);
    sh.vertexShader = 'attribute vec3 splat; varying vec3 vSplat; varying vec3 vWp; varying vec3 vWn;\n' + sh.vertexShader.replace('#include <fog_vertex>', 'vSplat = splat; vWp = position; vWn = normal;');
    sh.fragmentShader = (q < 0.7 ? '#define LITE\n' : '') + `precision highp sampler2DArray; uniform sampler2DArray uTex; uniform sampler2D uNoise; uniform float uTime, uCaustic;
      varying vec3 vSplat; varying vec3 vWp; varying vec3 vWn;\n${FOG_GLSL}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 wuv = vWp.xz;
        float macro = texture2D(uNoise, wuv * 0.045).r, micro = texture2D(uNoise, wuv * 0.6).a;
        vec4 ts = texture(uTex, vec3(wuv * 0.22 + macro * 0.3, 4.0)); ts = mix(vec4(0.5), ts, 0.45 + 0.55 * smoothstep(0.3, 0.7, texture2D(uNoise, wuv * 0.11 + 0.5).g));
        vec4 tg = texture(uTex, vec3(wuv * 0.33, 5.0));
        float gw = smoothstep(0.35, 0.65, vSplat.x + (micro - 0.5) * 0.5 + (tg.a - 0.5) * 0.3);
        vec4 tt = mix(ts, tg, gw);
        #ifndef LITE
        if (vSplat.y > 0.02) { vec3 an = abs(vWn); vec2 ruv = an.x > an.z ? vWp.zy : vWp.xy; tt = mix(tt, texture(uTex, vec3(ruv * 0.18 + wuv * 0.05, 3.0)), vSplat.y); }
        #endif
        float dist = length(vWp - cameraPosition), near = 1.0 - smoothstep(15.0, 60.0, dist);
        diffuseColor.rgb *= (1.0 + (tt.r - 0.5) * mix(0.9, 1.5, gw) * (0.35 + 0.65 * near)) * (0.86 + macro * 0.28);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.35, vSplat.z * (1.0 - gw));')
      .replace('#include <normal_fragment_maps>', `#ifndef LITE
        { vec2 t = (tt.gb - 0.5) * 2.0 * near * (mix(0.35, 0.8, max(gw, vSplat.y)) - vSplat.z * 0.25); vec3 wn = normalize(vWn + vec3(t.x, 0.0, t.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }
        #endif`)
      .replace('#include <aomap_fragment>', `
        if (vWp.y < 0.05) {
          vec2 cu = vWp.xz * 0.22;
          float c1 = texture2D(uNoise, cu + vec2(uTime * 0.021, uTime * 0.013)).b, c2 = texture2D(uNoise, cu * 1.37 - vec2(uTime * 0.017, -uTime * 0.01)).b;
          float cs = ((c1 * c2) * 1.6 + c1 * 0.12) * (0.4 + 0.8 * macro);
          reflectedLight.directDiffuse *= 1.0 + cs * uCaustic * smoothstep(0.0, -0.5, vWp.y) * smoothstep(-10.0, -3.0, vWp.y);
        }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vWp);');
  };
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.castShadow = false;
  return mesh;
}

export const MAX_RIPPLES = 12;
export function ocean(sky, map, q = 1) {
  // concentric grid following the camera in coarse steps; dense near the middle
  const rings = Math.round(70 * q) + 20, segs = Math.round(128 * q);
  const P = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const r = 900 * Math.pow(j / rings, 2.6) + j * 0.25;
    for (let i = 0; i < segs; i++) { const a = (i / segs) * Math.PI * 2; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * segs + i, b = j * segs + ((i + 1) % segs), c = b + segs, d = a + segs; idx.push(a, b, c, a, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(idx);
  const rip = Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0));
  const U = {
    ...sky.U, ...G, uMap: { value: map }, uDeep: { value: new THREE.Color() }, uShallow: { value: new THREE.Color() },
    uRip: { value: rip }, uHot: { value: new THREE.Vector4(0, 0, 5, 0) }, uCenter: { value: new THREE.Vector2() }, uChop: { value: 1 },
    uBands: { value: new THREE.Vector4(ZONES[1].from, ZONES[2].from, ZONES[3].from, ZONES[4].from) }, uShowBands: { value: 0 },
    uSunI: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    defines: q < 0.7 ? { LITE: 1 } : {},
    vertexShader: `uniform float uTime, uChop; uniform vec2 uCenter; uniform sampler2D uMap; varying vec3 vWp; varying float vWave;
      void main(){
        vec3 p = position; p.xz += uCenter;
        vec2 muv = p.xz / ${MAP}.0 + 0.5; float dep = texture2D(uMap, muv).r * 32.0 - 2.0;
        float amp = smoothstep(0.0, 6.0, dep) * uChop * (1.0 - smoothstep(150.0, 400.0, length(position.xz)));
        float w = sin(p.x * 0.21 + p.z * 0.13 + uTime * 1.1) * 0.16 + sin(p.x * -0.17 + p.z * 0.29 + uTime * 1.4) * 0.11 + sin(p.x * 0.5 + p.z * 0.41 + uTime * 2.1) * 0.04;
        p.y = w * amp; vWave = w; vWp = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: SKY_GLSL + FOG_GLSL + `
      uniform sampler2D uMap; uniform vec3 uDeep, uShallow; uniform vec4 uRip[${MAX_RIPPLES}]; uniform vec4 uHot, uBands; uniform float uTime, uChop, uShowBands, uSunI;
      varying vec3 vWp; varying float vWave;
      vec2 wav(vec2 p, float t){
        vec2 a = texture2D(uN, p * 0.045 + vec2(t * 0.012, t * 0.008)).rg - 0.5;
        vec2 b = texture2D(uN, p * 0.11 + vec2(-t * 0.017, t * 0.013)).gr - 0.5;
        vec2 c = texture2D(uN, p * 0.31 + vec2(t * 0.03, -t * 0.022)).ra - 0.5;
        return a * 1.0 + b * 0.8 + c * 0.45;
      }
      void main(){
        vec2 p = vWp.xz; vec3 V = cameraPosition - vWp; float dist = length(V); V /= dist;
        vec2 muv = p / ${MAP}.0 + 0.5; vec4 M = texture2D(uMap, muv);
        bool inside = all(greaterThan(muv, vec2(0.0))) && all(lessThan(muv, vec2(1.0)));
        float dep = inside ? (M.a < 0.99 ? M.a * 4.0 - 1.0 : max(3.0, M.r * 32.0 - 2.0)) : 30.0, fd = inside ? M.g * 100.0 : 100.0, off = inside ? M.b * 120.0 - 20.0 : 100.0;
        if (dep < -0.6) discard;
        float nearK = 1.0 - smoothstep(20.0, 220.0, dist);
        vec2 w = wav(p, uTime) * (0.35 + 0.65 * nearK) * (0.6 + 0.4 * uChop);
        float foamAdd = 0.0;
        #ifndef LITE
        for (int i = 0; i < ${MAX_RIPPLES}; i++) {
          vec4 r = uRip[i]; float age = uTime - r.z; if (age > 3.0 || age < 0.0) continue;
          vec2 dv = p - r.xy; float d = length(dv); float rad = age * (1.6 + r.w * 1.5);
          float rq = (d - rad) * 2.2; float ring = exp(-rq * rq) * (1.0 - age / 3.0);
          float osc = sin((d - rad) * 9.0) * ring;
          w += dv / max(d, 0.01) * osc * 1.6 * min(r.w, 2.0);
          foamAdd += ring * 0.5 * r.w * max(0.0, 1.0 - age) + (1.0 - smoothstep(0.0, 0.6 + r.w, d)) * max(0.0, 1.0 - age * 1.5) * r.w;
        }
        #endif
        vec3 N = normalize(vec3(w.x * 0.55, 1.0, w.y * 0.55));
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02; R = normalize(R);
        vec3 refl = skyBase(R);
        #ifndef LITE
        { vec2 cp = R.xz / (R.y + 0.22) * 0.2 + vec2(uT * 0.004, uT * 0.0015); float n = texture2D(uN, cp).r; float th = 1.0 - uCover * 0.95; refl = mix(refl, mix(uCloudD, uCloud, 0.6), smoothstep(th, th + 0.3, n + 0.1) * 0.6); }
        #endif
        // body colour by depth, stepping through the fishing bands
        float band = smoothstep(uBands.x - 2.0, uBands.x + 3.0, fd) * 0.3 + smoothstep(uBands.y - 2.0, uBands.y + 4.0, fd) * 0.3 + smoothstep(uBands.z - 2.0, uBands.z + 5.0, fd) * 0.22 + smoothstep(uBands.w - 2.0, uBands.w + 6.0, fd) * 0.18;
        float dk = clamp(max(band, smoothstep(0.0, 14.0, dep) * 0.55), 0.0, 1.0);
        vec3 mid = mix(uShallow, uDeep, 0.55) * vec3(0.8, 1.05, 1.15);
        vec3 body = dk < 0.5 ? mix(uShallow, mid, dk * 2.0) : mix(mid, uDeep * 0.75, dk * 2.0 - 1.0);
        body = mix(body, uDeep * vec3(0.55, 0.4, 0.75), smoothstep(uBands.w - 3.0, uBands.w + 8.0, fd) * 0.7);
        float lightK = 0.35 + 0.65 * uSunI;
        body *= lightK * (0.85 + 0.3 * (w.x + w.y) + vWave * 0.8);
        body += uShallow * 0.12 * max(vWave * 4.0, 0.0) * lightK;
        float alpha = mix(0.5, 0.97, smoothstep(0.0, 2.6, dep));
        alpha = max(alpha, smoothstep(0.3, 0.7, dk));
        fres *= 0.6; vec3 c = mix(body, refl, clamp(fres, 0.0, 0.55));
        alpha = max(alpha, fres * 0.8);
        // sun glitter
        float sd = max(dot(R, uSunD), 0.0);
        vec3 gl = uSunC * (pow(sd, 350.0) * 14.0 + pow(sd, 60.0) * 0.5) * uSunI;
        c += gl; alpha = max(alpha, min(1.0, gl.r));
        // foam
        float fn = texture2D(uN, p * 0.35 + w * 0.05).a, fn2 = texture2D(uN, p * 0.12 - uTime * 0.01).g;
        float sd2 = off + (fn2 - 0.5) * 1.6;
        float shore = 1.0 - smoothstep(0.0, 3.6, sd2);
        float lap = fract(sd2 * 0.45 + uTime * 0.22);
        float crestL = smoothstep(0.55, 0.95, lap) * (1.0 - smoothstep(0.95, 1.0, lap));
        float lace = texture2D(uN, p * 0.45 + w * 0.08).b;
        float foam = shore * smoothstep(0.35, 0.7, crestL * 0.75 + lace * 0.35 + (fn - 0.5) * 0.5) * 0.8;
        foam *= step(0.0, dep + 0.05) * (1.0 - smoothstep(0.6, 1.2, dep));
        foam = max(foam, (1.0 - smoothstep(0.03, 0.1 + fn * 0.06, dep)) * 0.95);
        float crest = smoothstep(0.2, 0.3, vWave * uChop + (fn - 0.5) * 0.25) * smoothstep(4.0, 10.0, dep) * 0.5;
        foam = clamp(max(foam, crest * nearK) + smoothstep(0.3, 0.8, foamAdd + (fn - 0.5) * 0.5) * step(0.01, foamAdd), 0.0, 1.0);
        // hot spot shimmer
        vec2 hv = p - uHot.xy; float hd = length(hv) / uHot.z;
        if (uHot.w > 0.0 && hd < 1.6) {
          float sw = texture2D(uN, vec2(atan(hv.y, hv.x) * 0.318 + uTime * 0.08 + hd * 0.3, hd * 0.5 - uTime * 0.1)).r;
          float hm = (1.0 - smoothstep(0.5, 1.1, hd)) * uHot.w;
          float eq = (hd - 1.0) * 9.0; float edge = exp(-eq * eq) * uHot.w;
          float dashH = step(0.35, fract(atan(hv.y, hv.x) * 1.909 + uTime * 0.3));
          c += vec3(1.0, 0.72, 0.2) * (hm * smoothstep(0.5, 0.85, sw) * 0.55 + edge * dashH * 0.9);
          alpha = max(alpha, max(hm * 0.5, edge * dashH * 0.8));
        }
        // reach line while aiming a cast
        if (uShowBands > 0.0 && inside) {
          float e = 0.0; vec4 dd = abs(vec4(fd) - uBands);
          float md = min(min(dd.x, dd.y), min(dd.z, dd.w));
          float dash = step(0.5, fract(atan(p.x, p.y) * 60.0));
          e = (1.0 - smoothstep(0.08, 0.3 + dist * 0.004, md)) * dash * uShowBands;
          c = mix(c, vec3(1.0), e * 0.55); alpha = max(alpha, e * 0.6);
        }
        vec3 fc = vec3(1.0) * (0.45 + 0.6 * uSunI) * mix(vec3(1.0), uSunC, 0.3);
        c = mix(c, fc, foam * 0.9); alpha = max(alpha, foam * 0.92);
        alpha *= smoothstep(-0.05, 0.06, dep + 0.03);
        c = applyFog(c, vWp);
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 2;
  let ri = 0;
  return {
    mesh, U,
    ripple(x, z, s = 1) { rip[ri].set(x, z, G.uTime.value, s); ri = (ri + 1) % MAX_RIPPLES; },
    clear() { for (const r of rip) r.z = -99; },
    update(cam, m) {
      U.uCenter.value.set(Math.round(cam.position.x / 4) * 4, Math.round(cam.position.z / 4) * 4);
      U.uDeep.value.copy(m.deep); U.uShallow.value.copy(m.shallow); U.uSunI.value = clamp(m.sunI / 3.6, 0.3, 1.1);
    },
  };
}
