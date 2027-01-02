// Turns a World into renderable scenery: terrain, water, architecture,
// instanced props, trees and grass.
import * as THREE from './three.js';
import { surface, texture, heightStack } from './assets.js';
import { Solids, SolidBatch, surfaceOf } from './solids.js';
import { SOLID_VPARS, SOLID_WORLD, solidPars, solidMarch, SOLID_SHADE, march } from './relief.js';
import { patch, solidMaterial, plainMaterial, kitMaterial, scatter, setRelief, G, look } from './materials.js';
import { loadProps, propInfo, makeProp } from './props.js';
import { CARDS } from './foliagedata.js';
import { paneMesh, cloudSea } from './vistas.js';
import { PROPS } from '../proptable.js';
import { grimeOf, clutter } from './clutter.js';
import { decalMesh } from './decals.js';
import { sourceOf } from './atmos.js';
import { rng, smooth } from '../util.js';

const U = v => ({ value: v });
const C = (c, k = 1) => new THREE.Color(c ?? 0xffffff).multiplyScalar(k);

// ------------------------------------------------------------------ terrain
function axis(a, b, n, ext) {
  const inner = [], step = (b - a) / n;
  for (let i = 0; i <= n; i++) inner.push(a + i * step);
  const lo = [], hi = []; let s = step, d = 0;
  while (d < ext) { s *= 1.16; d += s; lo.unshift(a - d); hi.push(b + d); }
  return [...lo, ...inner, ...hi];
}

async function terrain(W, q, own) {
  const L = W.def.ground; if (!L) return null;
  const layers = [L.a, L.b || L.a, L.c || L.b || L.a, L.d || L.b || L.a].map(l => (typeof l === 'string' ? { m: l } : l));
  const rq = q.detail && look.relief ? look.relief : null, hs = rq && rq[0] > 12 ? 512 : 256;
  const [S, stack] = await Promise.all([Promise.all(layers.map(l => surface(l.m))), rq ? heightStack(layers.map(l => l.m), hs) : null]);
  const [x0, z0, x1, z1] = W.bounds, pad = 14;
  const w = x1 - x0 + pad * 2, d = z1 - z0 + pad * 2, n = q.terrain;
  const nx = Math.max(16, Math.round(n * Math.min(1.6, Math.sqrt(w / d)))), nz = Math.max(16, Math.round(n * Math.min(1.6, Math.sqrt(d / w))));
  const ext = L.ext ?? Math.min(q.far, 1400);
  const X = axis(x0 - pad, x1 + pad, nx, ext), Z = axis(z0 - pad, z1 + pad, nz, ext);
  const N = X.length * Z.length, pos = new Float32Array(N * 3), spl = new Float32Array(N * 4);
  for (let j = 0; j < Z.length; j++) for (let i = 0; i < X.length; i++) {
    const k = (j * X.length + i) * 3; pos[k] = X[i]; pos[k + 1] = W.ground(X[i], Z[j]); pos[k + 2] = Z[j];
  }
  const idx = new Uint32Array((X.length - 1) * (Z.length - 1) * 6); let t = 0;
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) {
    const a = j * X.length + i, b = a + 1, c = a + X.length, e = c + 1;
    idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = e;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const nor = g.attributes.normal.array, nz2 = W.noise, bf = L.bf || 0.03, bt = L.bt ?? 0.52;
  // convex curvature, so relief can break the outline of a crest
  const crests = !!rq && rq[1] > 0 && !W.t.none;
  if (crests) {
    const cv = new Float32Array(N), W1 = X.length;
    for (let j = 1; j < Z.length - 1; j++) for (let i = 1; i < W1 - 1; i++) {
      const k = j * W1 + i, y = pos[k * 3 + 1], dx0 = X[i] - X[i - 1], dx1 = X[i + 1] - X[i], dz0 = Z[j] - Z[j - 1], dz1 = Z[j + 1] - Z[j];
      const kx = ((y - pos[(k - 1) * 3 + 1]) / dx0 + (y - pos[(k + 1) * 3 + 1]) / dx1) / ((dx0 + dx1) / 2), kz = ((y - pos[(k - W1) * 3 + 1]) / dz0 + (y - pos[(k + W1) * 3 + 1]) / dz1) / ((dz0 + dz1) / 2);
      cv[k] = Math.min(1.5, Math.max(0, kx, kz));
    }
    g.setAttribute('crest', new THREE.BufferAttribute(cv, 1));
  }
  for (let i = 0; i < N; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    let b = smooth((nz2.fbm(x * bf + 9, z * bf + 3, 3) - bt) * 6 + 0.5);
    let c = smooth((1 - nor[i * 3 + 1] - (L.slope ?? 0.12)) * 8);
    let dd = W.paths.length ? 1 - smooth((W.pathDist(x, z) + 0.5) / 2.5) : 0;
    for (const zn of W.zones) if (zn.paint !== false && (zn.kind === 'ice' || zn.kind === 'mud' || zn.kind === 'paint' || zn.paint)) {
      const e = zn.box ? Math.max(zn.box[0] - x, x - zn.box[2], zn.box[1] - z, z - zn.box[3]) : Math.hypot(x - zn.x, z - zn.z) - zn.r;
      dd = Math.max(dd, 1 - smooth((e + 1) / 2.5));
    }
    const o = [b, c, dd, 1];
    if (L.fn) L.fn(x, y, z, o, W);
    spl.set(o, i * 4);
  }
  g.setAttribute('splat', new THREE.BufferAttribute(spl, 4));
  const det = !!S[0].nrm, hi = q.terrain >= 128;
  const uni = {};
  layers.forEach((l, i) => {
    uni['tA' + i] = U(S[i].map); uni['tN' + i] = U(S[i].nrm || S[i].map);
    uni['uL' + i] = U(new THREE.Vector4(1 / (l.s || 4), l.r ?? 1, l.b ?? 1, l.g ?? 0));
    uni['uC' + i] = U(C(l.c, l.k ?? 1));
  });
  uni.uGlowC = U(C(L.glow || 0xff5010, L.glowK ?? 3)); uni.uWeb = U(L.web || 0); uni.uWebC = U(C(L.webC || 0x9fc8ff, L.webK ?? 1));
  uni.uShore = U(W.water ?? -1e4); uni.uWebF = U(L.webFar || 1);
  const caus = !!L.caustic, turf = !!L.turf;
  uni.uTurf = U(C(L.turf?.[0] ?? 0xffffff, L.turf?.[1] ?? 1)); uni.uTurfAt = U(q.grass ? 14 : 0);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const pom = !!stack && det;
  // relief depth of each layer; polished ice and glowing ground stay nearly flat
  const depths = layers.map(l => Math.min(0.12, surfaceOf(l.m).d * (l.s || 4)) * Math.min(1, (l.b ?? 1) * 1.2) * ((l.r ?? 1) < 0.3 ? 0.3 : 1));
  if (pom) { uni.tHs = U(stack); uni.uDep = U(new THREE.Vector4(...depths)); }
  const TX = (t, uv, k) => (pom ? `textureGrad(${t}, ${uv}, gDx * ${k}, gDy * ${k})` : `texture2D(${t}, ${uv})`);
  const samp = i => `
    void L${i}(vec2 p, float mixk, out vec3 a, out vec3 n){
      vec2 uv = p * uL${i}.x; a = ${TX('tA' + i, 'uv', `uL${i}.x`)}.rgb; ${det ? `n = ${TX('tN' + i, 'uv', `uL${i}.x`)}.rgb;` : 'n = vec3(0.5, 0.5, 0.85);'}
      ${hi ? `${pom ? 'if (mixk > 0.01) ' : ''}{ vec2 uv2 = mat2(0.8, -0.6, 0.6, 0.8) * uv * 0.37 + 0.31; a = mix(a, ${TX('tA' + i, 'uv2', `uL${i}.x * 0.37`)}.rgb, mixk); ${det ? `n = mix(n, ${TX('tN' + i, 'uv2', `uL${i}.x * 0.37`)}.rgb, mixk * 0.7);` : ''} }` : ''}
      a *= uC${i}; n.xy = (n.xy * 2.0 - 1.0) * uL${i}.z; n.z *= uL${i}.y;
    }`;
  const tsteps = pom ? Math.max(8, Math.round(rq[0] * 0.8)) : 0, tshade = pom ? Math.round(rq[1] * 0.8) : 0, trange = pom ? rq[2] * 0.8 : 0;
  const POM = !pom ? '' : `
      uniform highp sampler2DArray tHs; uniform vec4 uDep; ${crests ? 'varying float vCr;' : ''}
      vec2 gDx, gDy, gP, gSx, gSy; vec4 gW; vec3 gN; float gLod, gD, gT, gK; bool gMiss;
      const float G_RANGE = ${trange.toFixed(1)};
      float gL(float l, float s, vec2 p){ return textureLod(tHs, vec3(p * s, l), max(gLod + log2(s * ${hs}.0), 0.0)).r; }
      float gH(vec2 p){
        if (gW.w > 0.5) return gL(2.0, uL2.x, p);
        float h = 0.0;
        if (gW.x > 0.02) h += gW.x * gL(0.0, uL0.x, p);
        if (gW.y > 0.02) h += gW.y * gL(1.0, uL1.x, p);
        if (gW.z > 0.02) h += gW.z * gL(3.0, uL3.x, p);
        return clamp(h, 0.02, 0.995);
      }
      ${march(tsteps, tshade, 'gH')}
      ${tshade ? `float fwSun(vec3 Lv){
        if (gK <= 0.0) return 1.0;
        vec3 L = inverseTransformDirection(Lv, viewMatrix); float nl = dot(L, gN); if (nl <= 0.0) return 1.0;
        return mix(1.0, pomShade(gP, gT, gProj(L) / max(nl, 0.15) * gD), gK);
      }` : ''}`;
  const POMPRE = `vec3 gAx, gAy; vec2 gProj(vec3 v){ return vec2(dot(v, gAx), dot(v, gAy)); }
`;
  const MARCH = !pom ? '' : `
      gDx = dFdx(p); gDy = dFdy(p); gSx = dFdx(sideP); gSy = dFdy(sideP); gK = 0.0; gT = 0.0; gD = 0.0; gMiss = false; gN = wn; gP = p; gAx = vec3(1, 0, 0); gAy = vec3(0, 0, 1);
      float gRange = max(G_RANGE * uRelief.x, 0.01), gk = 1.0 - smoothstep(gRange * 0.55, gRange, dist);
      mk *= smoothstep(G_RANGE * 0.7, G_RANGE * 1.6, dist);
      if (gk > 0.01) {
        float b1 = clamp(vS.x + jit * (1.0 - abs(vS.x * 2.0 - 1.0)), 0.0, 1.0), b3 = clamp(vS.z + jit * (1.0 - abs(vS.z * 2.0 - 1.0)), 0.0, 1.0), b2 = clamp(vS.y + jit * 0.6 * (1.0 - abs(vS.y * 2.0 - 1.0)), 0.0, 1.0);
        vec3 ray = (vWp - cameraPosition) / dist; float facing = clamp(-dot(ray, wn), 0.0, 1.0);
        vec2 p0 = p; bool sideF = b2 > 0.5;
        if (sideF) {
          bool xs = abs(wn.x) > abs(wn.z); gAx = xs ? vec3(0, 0, 1) : vec3(1, 0, 0); gAy = vec3(0, -1, 0); p0 = gProj(vWp); gW = vec4(0, 0, 0, 1); gD = uDep.z * smoothstep(0.5, 0.9, b2);
        } else {
          gW = vec4((1.0 - b1) * (1.0 - b3), b1 * (1.0 - b3), b3, 0.0); gW.xyz *= step(0.021, gW.xyz); gW.xyz /= max(gW.x + gW.y + gW.z, 1e-3);
          gD = dot(gW.xyz, uDep.xyw) * (1.0 - smoothstep(0.1, 0.5, b2));
        }
        vec2 d0 = sideF ? gSx : gDx, d1 = sideF ? gSy : gDy;
        float foot = sqrt(max(length(d0) * length(d1), 1e-10)); gLod = log2(foot);
        gk *= 1.0 - smoothstep(0.03, 0.08, foot);
        gD *= gk;
        if (gD > 0.002) {
          gK = gk;
          vec2 sl = gProj(ray) / max(facing, 0.1) * gD;
          float n = max(3.0, floor(mix(float(POM_STEPS), max(4.0, float(POM_STEPS) * 0.35), facing) * (0.5 + 0.5 * gk) * uRelief.y + 0.5)), hit;
          ${crests ? `// over a crest the ground falls away beneath a grazing ray
          float cr = vCr * smoothstep(0.35, 0.1, facing);
          if (cr > 0.05 && facing * facing / (2.0 * cr) < gD) {
            float len = 2.0 * facing / cr, t0 = 0.0, g0 = (1.0 - gH(p0)) * gD; bool found = false; vec2 dir = gProj(ray);
            for (int i = 1; i <= POM_STEPS; i++) { if (float(i) > n) break;
              float s1 = len * float(i) / n, z1 = s1 * facing - 0.5 * cr * s1 * s1, g1 = (1.0 - gH(p0 + dir * s1)) * gD - z1;
              if (g1 <= 0.0) { float s = mix(t0, s1, clamp(g0 / max(g0 - g1, 1e-6), 0.0, 1.0)); gP = p0 + dir * s; gT = clamp((s * facing - 0.5 * cr * s * s) / gD, 0.0, 1.0); found = true; break; }
              t0 = s1; g0 = g1; }
            gMiss = !found;
          } else` : ''}
          { gT = pomMarch(p0, sl, 2.0, n, hit); gP = p0 + sl * gT; }
          if (sideF) sideP = gP; else p = gP;
        }
      }`;
  patch(m, {
    key: `terrain${+det}${+hi}${+caus}${+turf}${pom ? tsteps + '_' + tshade + +crests : ''}`, uniforms: uni,
    vpars: 'attribute vec4 splat; varying vec4 vS;\n' + (pom && crests ? 'attribute float crest; varying float vCr;\n' : ''), vert: 'vS = splat;' + (pom && crests ? ' vCr = crest;' : ''),
    sun: tshade ? 'fwSun' : '', out: pom && crests ? 'if (gMiss) discard;' : '',
    late: `varying vec4 vS; uniform sampler2D tA0, tA1, tA2, tA3, tN0, tN1, tN2, tN3; uniform vec4 uL0, uL1, uL2, uL3; uniform vec3 uC0, uC1, uC2, uC3, uGlowC, uWebC; uniform float uWeb, uShore, uWebF, uTurfAt; uniform vec3 uTurf;
      ${pom ? POMPRE + POM : ''}
      ${[0, 1, 2, 3].map(samp).join('')}
      float hb(float w, float h){ return clamp((w * 1.6 - 0.3) + (h - 0.5) * 0.8 * (1.0 - abs(w * 2.0 - 1.0)), 0.0, 1.0); }
      ${caus ? `float cellEdge(vec2 p, float t){ vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), q = mod(i + g, 64.0);
          vec3 h = fract(q.xyx * vec3(0.1031, 0.1030, 0.0973)); h += dot(h, h.yzx + 33.33); vec2 o = fract((h.xx + h.yz) * h.zy);
          o = 0.5 + 0.4 * sin(t + 6.283 * o); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d); }
        return d2 - d1; }` : ''}
      vec3 tNrm; float tRough; float tGlow; float tWeb; float tCaus;\n`,
    color: `{
      vec2 p = vWp.xz; vec3 wn = normalize(vWn);
      vec4 nzA = texture2D(tNoise, p * 0.013), nzB = texture2D(tNoise, p * 0.11);
      float dist = length(vWp - cameraPosition);
      float mk = clamp(smoothstep(0.35, 0.65, nzA.g) * 0.7 + smoothstep(20.0, 90.0, dist) * 0.5, 0.0, 1.0);
      vec3 a, n, a2, n2; float gl = uL0.w;
      float jit = (nzB.r - 0.5) * 0.5;
      vec2 sideP = abs(wn.x) > abs(wn.z) ? vec2(vWp.z, -vWp.y) : vec2(vWp.x, -vWp.y);
      ${MARCH}
      L0(p, mk, a, n);
      float w1 = clamp(vS.x + jit * (1.0 - abs(vS.x * 2.0 - 1.0)), 0.0, 1.0);
      if (w1 > 0.01) { L1(p, mk, a2, n2); float k = hb(w1, n2.z); a = mix(a, a2, k); n = mix(n, n2, k); gl = mix(gl, uL1.w, k); }
      ${turf ? 'a *= mix(vec3(1.0), uTurf, smoothstep(uTurfAt, uTurfAt + 22.0, dist));' : ''}
      float w3 = clamp(vS.z + jit * (1.0 - abs(vS.z * 2.0 - 1.0)), 0.0, 1.0);
      if (w3 > 0.01) { L3(p, mk, a2, n2); float k = hb(w3, n2.z); a = mix(a, a2, k); n = mix(n, n2, k); gl = mix(gl, uL3.w, k); }
      float w2 = clamp(vS.y + jit * 0.6 * (1.0 - abs(vS.y * 2.0 - 1.0)), 0.0, 1.0);
      if (w2 > 0.01) {
        vec2 side = sideP;
        ${pom ? 'vec2 kx = gDx, ky = gDy; gDx = gSx; gDy = gSy;' : ''}
        L2(side, mk, a2, n2);
        ${pom ? 'gDx = kx; gDy = ky;' : ''}
        ${hi ? 'vec3 a3, n3; L2(side * 0.21, 0.0, a3, n3); a2 = mix(a2, a3, smoothstep(30.0, 200.0, dist));' : ''}
        float k = hb(w2, n2.z); a = mix(a, a2, k); n = mix(n, n2, k); gl = mix(gl, uL2.w, k);
      }
      a *= (0.72 + 0.56 * nzA.r) * (0.88 + 0.24 * nzB.g) * vS.w;
      float shore = smoothstep(uShore + 0.9, uShore, vWp.y);
      float wet = max(uWet, shore);
      a *= 1.0 - wet * 0.4;
      float pool = wet * smoothstep(0.25, 0.7, nzB.b + shore);
      ${pom ? 'pool = clamp(pool + wet * (gT - 0.45) * 1.6 * gK, 0.0, 1.0); // water gathers in the hollows' : ''}
      tRough = clamp(mix(n.z, n.z * 0.4, pool), 0.06, 1.0);
      tGlow = gl * smoothstep(0.55, 0.8, nzB.r * 0.6 + (1.0 - n.z) * 0.2 + nzA.b * 0.5) ;
      tWeb = 0.0; tCaus = 0.0;
      ${caus ? `{ // light focused by the swell overhead
        float t = uTime * 0.7; vec2 cq = p + (texture2D(tNoise, p * 0.07 + t * 0.01).rg - 0.5) * 3.0;
        tCaus = exp(-cellEdge(cq * 0.7, t) * 8.0)${hi ? ' + exp(-cellEdge(cq * 1.1 + 3.3, t * 1.3 + 2.0) * 9.0) * 0.6' : ' * 1.3'};
        tCaus *= (1.0 - smoothstep(20.0, 55.0, dist)) * (0.5 + nzA.r); }` : ''}
      if (uWeb > 0.0) { float v1 = abs(texture2D(tNoise, p * 0.05 / uWebF).g - 0.5), v2 = abs(texture2D(tNoise, p * 0.13 / uWebF + 0.5).b - 0.5);
        tWeb = (smoothstep(0.02, 0.0, v1) + smoothstep(0.015, 0.0, v2) * 0.5) * uWeb * smoothstep(0.35, 0.6, nzA.b) * (1.0 - smoothstep(30.0 * uWebF, 100.0 * uWebF, dist)); }
      diffuseColor.rgb = a + tWeb * uWebC * 0.3;
      vec3 T = normalize(cross(wn, vec3(0.0, 0.0, 1.0))); vec3 B = cross(T, wn);
      float fade = 1.0 - smoothstep(60.0, 300.0, dist) * 0.7;
      tNrm = normalize(wn + (T * n.x + B * n.y) * fade);
    }`,
    rough: 'roughnessFactor = tRough;',
    normal: 'normal = normalize((viewMatrix * vec4(tNrm, 0.0)).xyz);',
    emissive: 'totalEmissiveRadiance += uGlowC * tGlow + uWebC * tWeb * 0.5;',
    light: (caus ? 'reflectedLight.directDiffuse *= 0.7 + tCaus * 2.0; reflectedLight.indirectDiffuse *= 0.9 + tCaus * 0.6;' : '')
      + (pom ? '{ float cav = 1.0 - smoothstep(0.25, 1.0, gT) * 0.4 * gK; reflectedLight.indirectDiffuse *= cav; reflectedLight.indirectSpecular *= cav; }' : ''),
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = !!L.shadow;
  own.push(g, m);
  return mesh;
}

// ------------------------------------------------------------------ water
function water(W, R, own) {
  const o = W.def.sea || {}, y = W.water;
  const m = new THREE.MeshStandardMaterial({ color: o.c ?? 0x0b2a33, roughness: o.r ?? 0.08, metalness: 0, transparent: !!o.alpha, opacity: o.alpha ?? 1 });
  patch(m, {
    key: 'water', uniforms: { uWave: U(new THREE.Vector3(o.s ?? 0.05, o.amp ?? 0.25, o.speed ?? 1)), uShallow: U(C(o.c2 ?? 0x2a6a6a)) },
    fpars: 'uniform vec3 uWave; uniform vec3 uShallow;\n',
    normal: `{ vec2 p = vWp.xz * uWave.x; float t = uTime * uWave.z * 0.02;
      vec2 a = texture2D(tNoise, p + vec2(t, t * 0.6)).rg - 0.5, b = texture2D(tNoise, p * 2.7 - vec2(t * 1.3, -t)).gb - 0.5, c = texture2D(tNoise, p * 7.1 + vec2(-t * 2.0, t * 1.7)).br - 0.5;
      float fade = 1.0 / (1.0 + length(vWp - cameraPosition) * 0.01);
      vec2 s = (a + b * 0.7 + c * 0.5 * fade) * uWave.y * 4.0 * (0.3 + 0.7 * fade);
      normal = normalize((viewMatrix * vec4(normalize(vec3(s.x, 1.0, s.y)), 0.0)).xyz); }`,
    color: 'diffuseColor.rgb = mix(diffuseColor.rgb, uShallow, texture2D(tNoise, vWp.xz * 0.004).r * 0.5);',
  });
  if (o.e) { m.emissive.set(o.e); m.emissiveIntensity = o.ei ?? 1; }
  const [w, d] = o.size || [3000, 3000];
  const g = o.round ? new THREE.CircleGeometry(o.round, 48) : new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.set(o.x || 0, y, o.z || 0); mesh.receiveShadow = true;
  own.push(g, m); return mesh;
}

// ------------------------------------------------------------------ architecture
class Batch {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.e = []; }
  add(geo, M, col, uvS, extra) {
    const P = geo.attributes.position, N = geo.attributes.normal, base = this.p.length / 3;
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(col.r, col.g, col.b);
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      if (ay > ax && ay > az) this.u.push(v.x / uvS, v.z / uvS); else if (ax > az) this.u.push(v.z / uvS, -v.y / uvS); else this.u.push(v.x / uvS, -v.y / uvS);
      if (extra) this.e.push(...extra);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.i.push(base + geo.index.array[i]);
    else for (let i = 0; i < P.count; i++) this.i.push(base + i);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.e.length) g.setAttribute('bld', new THREE.Float32BufferAttribute(this.e, 4));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

// City blocks. On square blocks the masonry carries relief that cuts the
// corners, windows sit back in their reveals and rooms show behind the glass.
const masonryTile = m => ({ stone: 4, ashlar: 3.2, brick: 5, concrete: 6 })[m] || 8;
function buildingMaterial(s, W, square) {
  const st = W.def.city || {}, q = square && s.h && s.nrm ? look.relief : null, height = !!q, mode = { height, cut: height }, nrm = !!s.nrm;
  const m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.nrm, roughness: 0.8, vertexColors: true });
  m.defines = { ...m.defines, USE_UV: '' };
  const P = surfaceOf(s.name), fine = look.fine && !!G.tGrime.value;
  const uni = { uTile: U(square ? masonryTile(s.name) : 8), uLit: U(st.lit ?? 0.3), uLitK: U(st.litK ?? 2), uWinA: U(C(st.wa ?? 0xffc890)), uWinB: U(C(st.wb ?? 0xffe8c8)), uGlass: U(C(st.glass ?? 0x1a2430)) };
  if (square) Object.assign(uni, { uSurf: U(new THREE.Vector4(0.5, 1, 0.2, Math.max(0.5, P.chip))), uSurf2: U(new THREE.Vector4(0, 0, s.h?.image?.width || 256, 1)) });
  if (height) uni.tH = U(s.h);
  const uv = square ? 'sUv' : 'vUv', wall = square ? 'vUv * uTile' : 'vUv * 8.0';
  return patch(m, {
    key: `bldg${+square}${+nrm}${+fine}${q ? q.join('_') : ''}`, uniforms: uni,
    vpars: 'attribute vec4 bld; varying vec4 vBld;\n' + (square ? SOLID_VPARS : ''), vert: 'vBld = bld;', world: square ? SOLID_WORLD : '',
    late: 'varying vec4 vBld; uniform float uLit, uLitK, uTile; float bGlassK; uniform vec3 uWinA, uWinB, uGlass; float bWin; vec3 bEm; vec3 bNm; vec2 bTilt; float bRev;\nfloat bh(vec2 p){ vec3 q = fract(floor(p + 0.5).xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n'
      + (square ? solidPars(q, mode) + (q?.[1] ? SOLID_SHADE.replace('if (sK <= 0.0) return 1.0;', 'if (sK <= 0.0 || bWin > 0.5) return 1.0;') : '') : '') + '\n',
    pre: (square ? solidMarch(mode) : '') + `vec2 bDx = dFdx(vUv), bDy = dFdy(vUv); bNm = ${nrm ? `textureGrad(normalMap, ${uv}, bDx, bDy).rgb` : 'vec3(0.5, 0.5, 0.85)'}; bTilt = vec2(0.0); bRev = 0.0; bGlassK = 1.0;`,
    map: `diffuseColor *= textureGrad(map, ${uv}, bDx, bDy);`,
    sun: q?.[1] ? 'fwSun' : '',
    color: `{ bWin = 0.0; bEm = vec3(0.0);
      vec2 q = ${wall}; // metres
      vec2 fwq = fwidth(vUv * uTile);
      if (abs(vWn.y) < 0.5) {
        float style = vBld.y, seed = floor(vBld.x * 255.0 + 0.5); vec2 cell = vec2(mix(2.6, 4.2, bh(vec2(seed, 7.0))), vBld.z);
        ${square ? 'float span = vE.x + vE.y; cell.x = span / max(1.0, floor(span / cell.x + 0.5)); // whole bays between the corners' : ''}
        vec2 g = q / cell, id = floor(g), f = fract(g);
        vec2 fw = fwq / cell; float far = smoothstep(0.25, 0.8, max(fw.x, fw.y));
        bool crag = style > 1.5;
        vec2 lo = crag ? vec2(0.25, 0.3) : style > 0.66 ? vec2(0.04, 0.12) : style > 0.33 ? vec2(0.0, 0.3) : vec2(0.22, 0.28), hi = crag ? vec2(0.75, 0.75) : style > 0.66 ? vec2(0.96, 0.94) : style > 0.33 ? vec2(1.0, 0.82) : vec2(0.78, 0.84);
        vec2 aa = max(fw, vec2(0.002));
        vec2 in2 = smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f));
        float win = in2.x * in2.y * step(vBld.w, q.y);
        float cov = (hi.x - lo.x) * (hi.y - lo.y);
        if (crag) { // windows cut here and there into living rock
          float patchy = smoothstep(0.5, 0.62, texture2D(tNoise, vWp.xz * 0.004 + vWp.y * 0.006).g);
          win *= step(0.45, bh(id + seed * 3.0)) * step(0.5, patchy); cov *= 0.3 * patchy;
          float strata = texture2D(tNoise, vec2((vWp.x + vWp.z) * 0.01, vWp.y * 0.03)).r, moss = smoothstep(0.6, 0.75, texture2D(tNoise, vWp.zy * 0.006 + vWp.x * 0.004).b);
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.6 + 0.8 * strata), vec3(0.07, 0.11, 0.04), moss * 0.7);
        }
        vec2 sid = id + vec2(seed * 37.0, seed * 11.0);
        float h = bh(sid), h2 = bh(floor(id / vec2(3.0, 1.0)) + vec2(seed * 5.0, 400.0));
        float on = step(h * 0.6 + h2 * 0.4, uLit) * step(0.001, uLit);
        vec3 wc = mix(uWinA, uWinB, step(0.6, bh(sid + 211.0))) * (0.2 + 0.8 * bh(sid + 97.0)) * (0.5 + 0.6 * f.y) * (0.75 + 0.25 * step(0.5, fract(f.x * 3.0)));
        vec3 wallc = diffuseColor.rgb * (0.75 + 0.35 * texture2D(tNoise, q * 0.02).r);
        ${fine ? `if (!crag) { // rain streaks under the sills and soot toward the street
          float under = step(f.y, lo.y) * smoothstep(lo.x - 0.05, lo.x + 0.1, f.x) * smoothstep(hi.x + 0.05, hi.x - 0.1, f.x);
          vec3 gr = texture2D(tGrime, vec2(q.x * 0.21, q.y * 0.07)).rgb;
          wallc *= 1.0 - (gr.b * (0.25 + 0.35 * under) + smoothstep(0.5, 0.9, texture2D(tGrime, q * 0.03).r) * 0.2) * (1.0 - far * 0.6);
        }` : ''}
        vec3 glass = uGlass * (0.7 + 0.6 * h);
        ${square && fine ? `if (win > 0.01 && far < 0.9) {
          float facing = max(-dot(sRay, sN), 0.08); vec2 sl = vec2(dot(sRay, sT), dot(sRay, sB)) / facing;
          // the reveal: follow the ray back to the glass
          float rec = style > 0.66 ? 0.12 : 0.28; vec2 f2 = f + sl * rec / cell;
          vec2 lo2 = lo.x <= 0.0 ? vec2(-9.0, lo.y) : lo, hi2 = hi.x >= 1.0 ? vec2(9.0, hi.y) : hi;
          vec2 in3 = smoothstep(lo2 - aa, lo2 + aa, f2) * (1.0 - smoothstep(hi2 - aa, hi2 + aa, f2));
          bRev = win * (1.0 - in3.x * in3.y) * (1.0 - far);
          bTilt = in3.x < in3.y ? vec2(-sign(sl.x), 0.0) : vec2(0.0, -sign(sl.y));
          // a room behind the pane
          vec3 ro = vec3((fract(f2) - 0.5) * vec2(cell.x, cell.y), 0.0), rd = vec3(sl, 1.0);
          vec3 ext = vec3(cell * 0.5, 4.0);
          vec3 tt = vec3(((rd.x > 0.0 ? ext.x : -ext.x) - ro.x) / (abs(rd.x) < 1e-4 ? 1e-4 : rd.x), ((rd.y > 0.0 ? ext.y : -ext.y) - ro.y) / (abs(rd.y) < 1e-4 ? 1e-4 : rd.y), ext.z);
          tt = abs(tt); float tm = min(min(tt.x, tt.y), tt.z); vec3 hp = ro + rd * tm;
          float shade = tm == tt.z ? 0.8 : tm == tt.x ? 0.55 : rd.y > 0.0 ? 1.3 : 0.35;
          shade *= 1.0 - 0.45 * tm / 4.0;
          if (tm == tt.z) { // a doorway and low furniture against the back wall
            float fx = hp.x / ext.x, fy = hp.y / ext.y;
            shade *= 1.0 - 0.45 * step(abs(fx - (bh(sid + 17.0) - 0.5)), 0.22) * step(fy, 0.25);
            shade *= 1.0 - 0.4 * step(fy, -0.45 + 0.25 * bh(vec2(floor(fx * 3.0), sid.x)));
          }
          vec2 wf = (f2 - lo) / (hi - lo);
          float pick = bh(sid + 71.0), blind = step(1.0 - bh(sid + 53.0) * 0.8, wf.y) * step(0.55, pick);
          float drape = step(pick, 0.3) * step(style, 0.33) * smoothstep(0.3 - 0.15 * bh(sid + 29.0), 0.2 - 0.15 * bh(sid + 29.0), min(wf.x, 1.0 - wf.x));
          float cloth = max(blind, drape);
          shade = mix(shade, blind > 0.5 ? 0.7 + 0.15 * step(0.5, fract(f2.y * cell.y * 8.0)) : 0.55 + 0.2 * sin(wf.x * 60.0), cloth);
          vec2 mull = abs(fract(wf * vec2(style > 0.33 ? 3.0 : 2.0, style > 0.33 ? 1.0 : 2.0)) - 0.5);
          float bar = smoothstep(0.46, 0.48, max(mull.x, mull.y));
          vec3 tint = mix(uWinA, uWinB, step(0.6, bh(sid + 211.0))) * (0.25 + 0.8 * bh(sid + 97.0));
          wc = mix(tint * shade * 1.25 * (1.0 - bar * 0.85), wc, far);
          vec3 room = mix(uGlass, vec3(0.05, 0.045, 0.04), 0.5) * (0.25 + shade * 0.9);
          room = mix(room, mix(vec3(0.11, 0.105, 0.095), vec3(0.1, 0.06, 0.045), drape * step(0.15, pick)) * shade, cloth);
          glass = mix(room, glass, far);
          glass = mix(glass, vec3(0.03), bar * (1.0 - far));
          bGlassK = 1.0 - bar * 0.8 * (1.0 - far);
          win *= 1.0 - bRev;
        }` : ''}
        bWin = mix(win, cov, far);
        bEm = mix(wc * on * win, mix(uWinA, uWinB, 0.4) * uLit * 0.5 * cov, far) * uLitK;
        diffuseColor.rgb = mix(wallc * (1.0 - bRev * 0.35), glass, bWin);
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 14.0, vWp.y));
      } else diffuseColor.rgb = vBld.y > 1.5 ? vec3(0.08, 0.12, 0.05) : diffuseColor.rgb * 0.6; }`,
    rough: 'roughnessFactor = mix(clamp(bNm.b, 0.5, 1.0), 0.1, bWin); metalnessFactor = 0.0;',
    normal: !nrm ? '' : square ? `{ vec2 mn = (bNm.xy * 2.0 - 1.0) * vec2(1.0, -1.0) * (1.0 - bWin); mn = mix(mn, bTilt * 1.2, bRev);
      normal = normalize((viewMatrix * vec4(normalize(sN + sT * mn.x + sB * mn.y), 0.0)).xyz); }`
      : `{ vec3 mapN; mapN.xy = (bNm.xy * 2.0 - 1.0) * vec2(1.0, -1.0) * (1.0 - bWin); mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`,
    emissive: 'totalEmissiveRadiance += bEm;',
    light: (height ? 'reflectedLight.indirectDiffuse *= mix(1.0, 0.6 + 0.4 * sHit, sK * (1.0 - bWin));' : '') + `
      if (bWin > 0.0) { // low panes mirror the street opposite; only higher ones see open sky
        vec3 gv = normalize(vWp - cameraPosition), gr = reflect(gv, normalize(vWn));
        float az = atan(gr.z, gr.x), line = mix(0.42, 0.02, smoothstep(0.0, 60.0, vWp.y)) + (texture2D(tNoise, vec2(az * 0.6, 0.3)).r - 0.5) * 0.3;
        float open = smoothstep(line - 0.04, line + 0.04, gr.y);
        float k = mix(0.12, 0.6, open) * bGlassK * (1.0 - smoothstep(0.0, 0.5, dot(bEm, vec3(0.33))) * 0.7);
        reflectedLight.indirectSpecular *= mix(1.0, k, bWin);
        reflectedLight.directSpecular *= mix(1.0, 0.5 * bGlassK, bWin);
      }`,
    out: height ? 'if (sMiss) discard;' : '',
  });
}

function glowMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0, vertexColors: true }), { key: 'glow', emissive: 'totalEmissiveRadiance += vColor.rgb; diffuseColor.rgb = vec3(0.0);' });
}

function solidGeometry(b) {
  const g = new THREE.BufferGeometry(), at = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
  at('position', b.p, 3); at('normal', b.n, 3); at('uv', b.u, 2); at('color', b.c, 3);
  at('fA', b.a, 4); at('fB', b.b, 4); at('fE', b.e, 4); at('fF', b.f, 4);
  if (b.x.length) at('bld', b.x, 4);
  g.setIndex(b.i); g.computeBoundingSphere(); return g;
}
// How deep the relief of a surface runs at a given tile size, in metres.
const reliefDepth = (mat, tile) => (look.relief ? Math.min(0.09, surfaceOf(mat).d * tile) : 0);
const SHAPES = new Set(['box', 'cyl', 'ball', 'roof', 'ring', 'lathe', 'disc', 'bldg', 'turned']);
const SOFT = new Set(['glow', 'glass']);

function shapeGeo(g) {
  let geo;
  if (g.k === 'box') { geo = new THREE.BoxGeometry(g.w, g.h, g.d); geo.translate(0, g.h / 2, 0); }
  else if (g.k === 'cyl') { geo = new THREE.CylinderGeometry(g.top ?? g.rad, g.rad, g.h, g.seg || 20, 1, !!g.open); geo.translate(0, g.h / 2, 0); }
  else if (g.k === 'ball') { geo = new THREE.SphereGeometry(g.rad, 24, 16, 0, Math.PI * 2, 0, g.half ? Math.PI / 2 : Math.PI); if (g.sy) geo.scale(1, g.sy, 1); }
  else if (g.k === 'roof') { // gable prism along z
    const s = new THREE.Shape([new THREE.Vector2(-g.w / 2, 0), new THREE.Vector2(g.w / 2, 0), new THREE.Vector2(0, g.h)]);
    geo = new THREE.ExtrudeGeometry(s, { depth: g.d, bevelEnabled: false }); geo.translate(0, 0, -g.d / 2);
  } else if (g.k === 'ring') { geo = new THREE.TorusGeometry(g.rad, g.t || 0.2, 8, g.rad > 20 ? 96 : g.arc && g.rad > 1 && g.arc < 4 ? 16 : 48, g.arc || Math.PI * 2); if (!g.arc) geo.rotateX(Math.PI / 2); }
  else if (g.k === 'lathe') geo = new THREE.LatheGeometry(g.pts.map(([r, y]) => new THREE.Vector2(r, y)), g.seg || 32);
  else if (g.k === 'disc') { // a round slab with a hole through the middle
    const s = new THREE.Shape(); s.absarc(0, 0, g.rad, 0, Math.PI * 2, false); const hole = new THREE.Path(); hole.absarc(0, 0, g.hole, 0, Math.PI * 2, true); s.holes.push(hole);
    geo = new THREE.ExtrudeGeometry(s, { depth: g.h, bevelEnabled: false, curveSegments: 48 }); geo.rotateX(-Math.PI / 2);
  }
  return geo;
}

// `more` adds render-only shapes (clutter and trim) to those of the world.
async function architecture(W, q, own, root, more = [], hide = null) {
  const batches = new Map(), blds = new SolidBatch(), round = new Batch();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  const get = (mat, o) => { const k = `${mat}|${o.rough ?? 1}|${o.metal ?? ''}|${o.noshadow ? 1 : 0}`; if (!batches.has(k)) batches.set(k, { mat, o, b: SOFT.has(mat) ? new Batch() : new SolidBatch() }); return batches.get(k).b; };
  const extras = [], all = more.length ? [...(hide?.size ? W.geo.filter(g => !hide.has(g)) : W.geo), ...more] : W.geo;
  const groundAt = g => (g.abs || W.indoor ? 0 : W.ground(g.x, g.z));
  const frame = g => M.compose(V.set(g.x, groundAt(g) + g.y, g.z), Q.setFromEuler(E.set(g.rx || 0, g.r || 0, g.rz || 0, 'YXZ')), ONE);
  const solids = new Solids(W.indoor || !W.def.ground ? null : (x, z) => W.ground(x, z)), self = new Map();
  const fine = !!q.detail;
  if (fine) for (const g of all) {
    if (SOFT.has(g.mat) || g.clutter) continue;
    if (g.k === 'box' || (g.k === 'bldg' && !g.round)) self.set(g, solids.box(frame(g).elements, g.w, g.h, g.d));
    else if ((g.k === 'cyl' && !g.open) || g.k === 'bldg') self.set(g, solids.cyl(frame(g).elements, g.k === 'cyl' ? g.rad : g.w / 2, g.h, g.top ?? (g.k === 'cyl' ? g.rad : g.w / 2)));
  }
  const put = (mat, g, o, col, tile) => {
    const b = get(mat, o), P = surfaceOf(mat), depth = reliefDepth(mat, tile), base = W.indoor ? 0 : groundAt(g), m = M.elements;
    const common = { tile, depth, base, solids: self.has(g) ? solids : null, self: self.get(g), open: fine };
    if (!fine) { const geo = shapeGeo(g); b.loose(geo.attributes.position.array, geo.attributes.normal.array, geo.index?.array, m, col.toArray(), { tile, base }); geo.dispose(); return; }
    if (g.k === 'box') b.box(m, g.w, g.h, g.d, col.toArray(), { ...common, bevel: depth > 0.02 || g.sharp || (g.clutter && q.scatter < 0.7) ? 0 : Math.min(0.025, Math.max(0.006, Math.min(g.w, g.h, g.d) * 0.06)) * (P.d > 0.02 ? 0 : 1) });
    else if (g.k === 'turned') { const k = g.lump; b.turned(m, g.pts, col.toArray(), { tile, base, seg: g.seg, lump: k === undefined ? null : (a, t) => 1 + (0.1 * Math.sin(a * 3 + k + t * 5) + 0.06 * Math.sin(a * 5 - k * 2 + t * 9)) * (1 - t * 0.6) }); }
    else if (g.k === 'cyl' && g.clutter) b.cyl(m, g.rad, g.h, g.top ?? g.rad, col.toArray(), { ...common, depth: 0, seg: g.seg, caps: !g.open });
    else if (g.k === 'cyl' && (g.seg || 20) > 6) b.cyl(m, g.rad, g.h, g.top ?? g.rad, col.toArray(), { ...common, seg: depth > 0 ? Math.max(g.seg || 20, g.rad > 0.5 ? 28 : 16) : g.seg || 20, caps: !g.open });
    else { const geo = shapeGeo(g); b.loose(geo.attributes.position.array, geo.attributes.normal.array, geo.index?.array, m, col.toArray(), { tile, base, depth: g.k === 'ring' ? Math.min(depth, (g.t || 0.2) * 0.2) : depth * 0.7 }); geo.dispose(); }
  };
  for (const g of all) {
    if (!SHAPES.has(g.k)) { extras.push(g); continue; }
    frame(g);
    if (g.k === 'bldg') {
      const info = [g.seed, g.style ?? (g.seed * 13.7) % 1, g.fl || 3.4, g.base ?? 0.5], col = C(g.c ?? 0x9a948c, g.k2 ?? 1);
      if (!g.round) blds.box(M.elements, g.w, g.h, g.d, col.toArray(), { tile: masonryTile(W.def.city?.m || 'concrete'), local: true, extra: info, depth: look.relief ? Math.min(0.08, surfaceOf(W.def.city?.m || 'concrete').d * masonryTile(W.def.city?.m || 'concrete')) : 0, solids: self.has(g) ? solids : null, self: self.get(g), open: fine });
      else {
        let geo = new THREE.CylinderGeometry(g.top ?? g.w / 2, g.w / 2, g.h, g.seg || 32, 1, !g.seg); geo.translate(0, g.h / 2, 0);
        if (g.seg) { const f = geo.toNonIndexed(); geo.dispose(); geo = f; geo.computeVertexNormals(); }
        const start = round.u.length / 2;
        round.add(geo, M, col, 8, info);
        const P = geo.attributes.position;
        for (let i = 0; i < P.count; i++) { round.u[(start + i) * 2] = geo.attributes.uv.getX(i) * g.w * Math.PI / 8; round.u[(start + i) * 2 + 1] = P.getY(i) / 8; }
        geo.dispose();
      }
      if (g.round && g.cap === false) { /* bare */ } else if (g.round) { const r = g.top ?? g.w / 2; M.elements[13] += g.h - 0.4; put('concrete', { k: 'cyl', x: g.x, z: g.z, rad: r + 0.4, h: 0.8, seg: 32 }, {}, C(g.c ?? 0xcccccc), 4); }
      else if (g.cap !== false && g.h > 8) {
        M.elements[13] += g.h - 0.4; put('concrete', { k: 'box', x: g.x, z: g.z, w: g.w + 0.6, h: 0.8, d: g.d + 0.6 }, {}, C(0x777777), 4);
        if (g.h > 30) { const hh = g.h * 0.06 + 2; M.multiply(new THREE.Matrix4().makeTranslation(g.w * 0.1, 0.4 + g.h * 0.03 + 1 - hh / 2, 0)); put('concrete', { k: 'box', x: g.x, z: g.z, w: g.w * 0.4, h: hh, d: g.d * 0.4 }, {}, C(0x666666), 4); }
      }
      continue;
    }
    if (g.mat === 'glow' || g.mat === 'glass') {
      const geo = shapeGeo(g);
      if (g.mat === 'glow') get('glow', { noshadow: true }).add(geo, M, C(g.c, g.k2 ?? 3), 1);
      else get('glass', { noshadow: true, c: g.c }).add(geo, M, C(g.c ?? 0x88aabb), 1);
      geo.dispose();
    } else put(g.mat, g, g, C(g.c, g.k2 ?? 1), g.mat === 'tread' ? Math.min(g.uv || 3, 2.4) : g.uv || 3);
  }
  const rd = W.roomDef, room = rd ? new THREE.Vector4(rd.w / 2, rd.h, rd.d / 2, rd.ao ?? 0.8) : null, grime = grimeOf(W);
  await Promise.all([...batches.values()].map(async ({ mat, o, b }) => {
    let m, g;
    if (SOFT.has(mat)) { m = mat === 'glow' ? glowMaterial() : plainMaterial(0xffffff, { rough: 0.05, metal: 0.3, extra: { vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false } }); g = b.build(); }
    else {
      const s = mat === 'plain' ? null : await surface(mat);
      m = solidMaterial(s, { cut: b.cut, rough: o.rough, metal: o.metal, weather: !W.indoor, bounce: W.indoor && s ? 0.12 : 0, room: s ? room : null, grime });
      g = solidGeometry(b);
    }
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = !o.noshadow; mesh.receiveShadow = mat !== 'glow';
    if (b.cut) mesh.renderOrder = 1; // after the solid scenery, since cutting outlines defeats early depth rejection
    root.add(mesh); own.push(g, m);
  }));
  if (blds.p.length || round.p.length) {
    const s = await surface(W.def.city?.m || 'concrete');
    if (blds.p.length) { const m = buildingMaterial(s, W, true), g = solidGeometry(blds), mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1; root.add(mesh); own.push(g, m); }
    if (round.p.length) { const m = buildingMaterial(s, W, false), g = round.build(), mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); own.push(g, m); }
  }
  const panes = extras.filter(g => g.k === 'pane');
  if (panes.length) root.add(paneMesh(panes, own));
  for (const g of extras) {
    let mesh;
    if (g.k === 'dome') mesh = domeMesh(g, own);
    else if (g.k === 'clouds') mesh = cloudSea(g, own);
    else if (g.k === 'sign') mesh = signMesh(g, own);
    else if (g.k === 'holo') mesh = holoMesh(g, own);
    if (mesh) { mesh.position.set(g.x, (g.abs || W.indoor ? 0 : W.ground(g.x, g.z)) + g.y, g.z); mesh.rotation.y = g.r || 0; if (g.tag) { mesh.userData.tag = g; mesh.visible = !g.hide; } root.add(mesh); }
  }
}

// Domes: a faint energy shell, a geodesic glass hall (`geo`) or the grey
// stasis field (`field`), which thins out as the camera nears it.
export function domeMesh(g, own = []) {
  const mode = g.solid ? 1 : g.field ? 2 : g.geo ? 3 : 0;
  const geo = mode === 3 ? new THREE.IcosahedronGeometry(g.rad, 8) : new THREE.SphereGeometry(g.rad, 64, 32, 0, Math.PI * 2, 0, g.full ? Math.PI : Math.PI / 2);
  if (mode === 3) {
    const n = geo.attributes.position.count, b = new Float32Array(n * 3); for (let i = 0; i < n; i++) b[i * 3 + (i % 3)] = 1;
    geo.setAttribute('bary', new THREE.BufferAttribute(b, 3));
  }
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: mode >= 2 ? THREE.FrontSide : THREE.DoubleSide, blending: mode ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uTime: G.uTime, tNoise: G.tNoise, uFogSun: G.uFogSun, uC: U(C(g.c ?? 0x88bbff, g.k2 ?? 1)), uA: U(g.a ?? 0.5), uCells: U(Math.round(Math.min(160, Math.max(24, g.rad * 3)))), uRad: U(g.rad) },
    defines: { MODE: mode },
    vertexShader: `varying vec3 vN, vW, vO, vC; ${mode === 3 ? 'attribute vec3 bary; varying vec3 vBld;' : ''}
      void main(){ vO = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = modelMatrix[3].xyz; ${mode === 3 ? 'vBld = bary;' : ''}
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uA, uCells, uRad; uniform vec3 uC, uFogSun; uniform sampler2D tNoise; varying vec3 vN, vW, vO, vC;
      #if MODE == 3
      varying vec3 vBld;
      #endif
      void main(){ vec3 V = normalize(cameraPosition - vW); vec3 o = normalize(vO); vec3 N = normalize(vN); float f = pow(1.0 - abs(dot(N, V)), 4.0);
        float n = texture2D(tNoise, o.xz * 0.8 + o.y * 0.5 + vec2(uTime * 0.01, -uTime * 0.02)).r;
        #if MODE == 1
          gl_FragColor = vec4(uC * (0.55 + 0.5 * n + 0.3 * o.y), uA);
        #elif MODE == 2
          float n2 = texture2D(tNoise, o.zx * 2.3 - o.y * 1.1 - vec2(uTime * 0.015, uTime * 0.01)).g;
          float lit = 0.45 + 0.6 * max(dot(N, normalize(uFogSun)), 0.0) + 0.25 * o.y;
          float near = smoothstep(uRad + 2.0, uRad + 26.0, distance(cameraPosition, vC));
          float rim = pow(1.0 - abs(dot(N, V)), 2.0);
          gl_FragColor = vec4(uC * (lit + (n - 0.5) * 0.2 + (n2 - 0.5) * 0.12 + rim * 0.4), mix(0.3, uA, near) * (0.9 + 0.1 * rim));
        #elif MODE == 3
          if (o.y < 0.0) discard;
          vec3 bw = fwidth(vBld) * 1.2; vec3 e3 = smoothstep(vec3(0.012), vec3(0.012) + bw, vBld);
          float strut = 1.0 - min(min(e3.x, e3.y), e3.z);
          vec3 R = reflect(-V, N); float gl = pow(max(dot(R, normalize(uFogSun)), 0.0), 60.0);
          float fr = 0.12 + 0.7 * pow(1.0 - abs(dot(N, V)), 3.0);
          vec3 sky = uC * (0.35 + 0.9 * clamp(R.y, 0.0, 1.0)) + gl * 4.0;
          vec3 frame = uC * (0.5 + 0.8 * max(dot(o, normalize(uFogSun)), 0.0));
          gl_FragColor = vec4(mix(sky, frame, strut), max(clamp(fr + gl, 0.0, 0.9) * uA, strut * 0.8));
        #else
          // a faint lattice of cells, showing mostly where a slow wave passes
          vec2 uv = vec2(atan(o.z, o.x) / 6.2832 + 0.5, asin(clamp(o.y, -1.0, 1.0)) / 6.2832);
          vec2 p = uv * uCells, r = vec2(1.0, 1.732), h = r * 0.5;
          vec2 a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 g = dot(a, a) < dot(b, b) ? a : b; g = abs(g);
          float e = 0.5 - max(dot(g, normalize(r)), g.x); float w = fwidth(p.y);
          float cell = (1.0 - smoothstep(0.02, 0.06 + w, e)) * (1.0 - smoothstep(0.15, 0.5, w)) * smoothstep(0.98, 0.8, o.y);
          float wd = (o.y - fract(uTime * 0.08) * 1.4 + 0.2) * 6.0, wave = exp(-wd * wd);
          float base = exp(-max(o.y, 0.0) * 30.0);
          gl_FragColor = vec4(uC * (f * 0.7 + cell * (0.05 + 0.25 * wave + 0.3 * f) + base * 0.6 + 0.015 * n) * uA, 1.0);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  own.push(geo, m); const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 5; return mesh;
}

function signMesh(g, own) {
  const cv = document.createElement('canvas'), w = g.w || 4, h = g.h || 1; cv.width = 512; cv.height = Math.max(32, Math.round(512 * h / w));
  const x = cv.getContext('2d'); x.fillStyle = g.bg || '#101418'; x.fillRect(0, 0, cv.width, cv.height);
  x.fillStyle = g.fg || '#ffd890'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const lines = String(g.text).split('\n'); let fs = cv.height / (lines.length + 0.6);
  x.font = `600 ${fs}px "Helvetica Neue", Arial, sans-serif`;
  const mw = Math.max(...lines.map(l => x.measureText(l).width)); if (mw > 470) { fs *= 470 / mw; x.font = `600 ${fs}px "Helvetica Neue", Arial, sans-serif`; }
  lines.forEach((l, i) => x.fillText(l, 256, cv.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  // a backlit panel behind smudged glass
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: (g.k2 ?? 1.5) * 0.9, color: 0x404040, roughness: 0.3, side: THREE.DoubleSide });
  patch(m, { key: 'sign', rough: 'roughnessFactor = 0.18 + 0.4 * texture2D(tNoise, vMapUv * vec2(1.5, 0.5)).r;', emissive: '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 0.85 + 0.25 * texture2D(tNoise, vMapUv * 0.8).g;' });
  const geo = new THREE.PlaneGeometry(w, h); own.push(t, m, geo); return new THREE.Mesh(geo, m);
}

function holoMesh(g, own) {
  const grp = new THREE.Group(), R = rng(5), col = C(g.c ?? 0x60c8ff, 2.5);
  const m = new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
  const geo = new THREE.IcosahedronGeometry(g.rad || 0.6, 2); own.push(m, geo);
  grp.add(new THREE.Mesh(geo, m));
  const pts = new Float32Array(240 * 3); for (let i = 0; i < 240; i++) { const a = R() * 6.28, r = (g.rad || 0.6) * (1.2 + R()); pts.set([Math.cos(a) * r, (R() - 0.5) * 0.5, Math.sin(a) * r], i * 3); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const pm = new THREE.PointsMaterial({ color: col, size: 0.03, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); own.push(pg, pm);
  grp.add(new THREE.Points(pg, pm));
  grp.userData.spin = 0.3; return grp;
}

// ------------------------------------------------------------------ foliage
function foliageMaterial(map, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, color: C(o.c, o.k ?? 1) });
  const grass = !!o.grass;
  if (o.hue) m.color.setScalar(o.k ?? 1);
  return patch(m, {
    key: 'fol' + +grass + +look.fine, uniforms: { uFade: U(o.fade || 40), uSway: U(o.sway ?? 1), uTrans: U(o.trans ?? 0.35), uHue: U(o.hue ? new THREE.Vector4(...C(o.c).toArray(), o.hue) : new THREE.Vector4(1, 1, 1, 0)) },
    vpars: 'attribute float sway; uniform float uFade, uSway;\n',
    world: `{ float ph = vWp.x * 0.35 + vWp.z * 0.27; float s = sway * uSway;
      vec2 w = uWind * (sin(uTime * 1.7 + ph) * 0.6 + sin(uTime * 3.9 + ph * 2.3) * 0.25 + 0.5) * s * ${grass ? '0.12' : '0.08'};
      vWp.xz += w; vWp.y += sin(uTime * 5.0 + ph * 5.0) * 0.015 * s;
      ${grass ? `vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float k = 1.0 - smoothstep(uFade * 0.65, uFade, distance(ip.xz, cameraPosition.xz)); vWp = mix(ip, vWp, k);` : ''}
      mvPosition = viewMatrix * vec4(vWp, 1.0); gl_Position = projectionMatrix * mvPosition; }`,
    fpars: 'uniform float uTrans; uniform vec4 uHue;\n',
    color: '{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb, l * uHue.rgb * 2.2, uHue.a); float sn = uSnow * 0.25 * smoothstep(0.4, 0.9, vWn.y); diffuseColor.rgb = mix(diffuseColor.rgb, uSnowCol, sn); }',
    normal: 'normal = normalize(vNormal);',
    rough: `{ float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); roughnessFactor = mix(0.92, ${grass ? '0.82' : '0.72'}, smoothstep(0.03, 0.2, l)) - uWet * 0.2; }`,
    phys: 'material.specularColor *= 0.7; material.specularF90 *= 0.6;',
    // leaves pass light through, so crowns glow when the sun is behind them
    direct: look.fine ? scatter(`uTrans * ${grass ? '1.4' : '2.0'}`, 'vec3(1.05, 1.1, 0.6)', 0.6) : '',
    light: look.fine ? '' : '{ float back = pow(saturate(dot(normalize(vWp - cameraPosition), uFogSun)), 4.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * (uFogSunCol * 2.0 + 0.25) * back * uTrans; }',
  });
}

class Cards {
  constructor() { this.p = []; this.n = []; this.u = []; this.s = []; this.i = []; }
  // quad with base centre c, half-width vector r, up vector u
  quad(card, c, r, u, nrm, s0 = 0, s1 = 1) {
    const [x, y, w, h] = CARDS[card], b = this.p.length / 3;
    const pts = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
    for (const [a, t] of pts) {
      const P = [c[0] + r[0] * a + u[0] * t, c[1] + r[1] * a + u[1] * t, c[2] + r[2] * a + u[2] * t];
      this.p.push(...P); this.n.push(...nrm(P)); this.u.push(x + (a * 0.5 + 0.5) * w, y + (1 - t) * h); this.s.push(s0 + (s1 - s0) * t);
    }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(a => a / l); };
const aspect = c => CARDS[c][2] / CARDS[c][3];

function trunkGeo(segs) {
  const b = new SolidBatch(), depth = reliefDepth('bark', 1.5);
  for (const [a, e, r0, r1] of segs) {
    const thick = r0 > 0.15;
    b.tube(a, e, r0, r1, [1, 1, 1], { tile: 1.5, depth: thick ? depth : 0, seg: thick ? (depth ? 12 : 8) : 5, caps: false, v0: a[1] + a[0] });
  }
  return solidGeometry(b);
}

// Returns { wood, leaf } geometry for one variant.
function treeGeo(kind, v, q) {
  const R = rng(100 + v * 17 + kind.length), segs = [], cd = new Cards(), dens = q.scatter < 0.5 ? 0.6 : 1;
  const cross = (card, h, y = 0) => { const w = h * aspect(card) / 2; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + v; cd.quad(card, [0, y, 0], [Math.cos(a) * w, 0, Math.sin(a) * w], [0, h, 0], P => norm([P[0] * 0.5, h * 0.6, P[2] * 0.5]), 0, 1.5); } };
  const puff = (card, c, ctr, size) => {
    const a = R() * 6.28, t = R.range(-0.8, 0.8), r = [Math.cos(a) * size / 2, R.range(-0.3, 0.3) * size / 2, Math.sin(a) * size / 2], u = [-Math.sin(a) * t * size, size * 0.9, Math.cos(a) * t * size];
    cd.quad(card, [c[0] - u[0] / 2, c[1] - u[1] / 2, c[2] - u[2] / 2], r, u, P => norm([P[0] - ctr[0], (P[1] - ctr[1]) * 1.2 + 1.2, P[2] - ctr[2]]), 0.6, 1.2);
  };
  if (kind === 'far' || kind === 'farpine') { cross(kind === 'far' ? ['tree1', 'tree2', 'tree3'][v % 3] : v % 2 ? 'pine1' : 'pine2', kind === 'far' ? 11 : 15, -0.3); return { leaf: cd.build() }; }
  if (kind === 'tree' || kind === 'bare') {
    const H = R.range(3, 4.2), tips = [];
    const br = (a, d, L, r, k) => {
      const e = [a[0] + d[0] * L, a[1] + d[1] * L, a[2] + d[2] * L]; segs.push([a, e, r, r * 0.65]);
      if (k === 0) { tips.push(e); return; }
      if (k === 1) tips.push(e);
      for (let i = 0; i < 3; i++) { const an = i * 2.1 + R() * 1.5, sp = R.range(0.5, 1.0); br(e, norm([d[0] + Math.cos(an) * sp, d[1] + R.range(-0.1, 0.4), d[2] + Math.sin(an) * sp]), L * 0.72, r * 0.62, k - 1); }
    };
    br([0, -0.5, 0], norm([R.range(-0.1, 0.1), 1, R.range(-0.1, 0.1)]), H, 0.32, 3);
    if (kind === 'tree') {
      const ctr = [0, H + 3, 0];
      for (const t of tips) for (let i = 0; i < Math.round(3 * dens + 0.4); i++) puff(v % 2 ? 'leaves2' : 'leaves', [t[0] + R.range(-1, 1), t[1] + R.range(-0.6, 1.1), t[2] + R.range(-1, 1)], ctr, R.range(2.4, 3.6) / Math.sqrt(dens));
    }
  } else if (kind === 'pine') {
    const H = R.range(12, 16); segs.push([[0, -0.5, 0], [0, H, 0], 0.3, 0.03]);
    const n = Math.round(16 * dens);
    for (let i = 0; i < n; i++) {
      const t = i / n, y = 2.5 + t * (H - 2.5), L = (1 - t) * 3.4 + 0.9, k = 6;
      for (let j = 0; j < k; j++) {
        const a = j / k * 6.28 + i * 1.3 + R() * 0.4, dx = Math.cos(a), dz = Math.sin(a), w = L * 0.5;
        cd.quad('bough', [0, y + 0.3, 0], [-dz * w, w * 0.35 * (j % 2 ? 1 : -1), dx * w], [dx * L, -L * 0.35 + t * L * 0.5, dz * L], P => norm([P[0], 1.6, P[2]]), 0, 1);
      }
    }
  } else if (kind === 'palm') {
    let a = [0, -0.3, 0]; const lean = R.range(0.1, 0.3);
    for (let i = 0; i < 6; i++) { const e = [a[0] + lean * i * 0.35, a[1] + 1.4, 0]; segs.push([a, e, 0.24 - i * 0.02, 0.22 - i * 0.02]); a = e; }
    for (let i = 0; i < 12; i++) {
      const an = i * 2.4, dx = Math.cos(an), dz = Math.sin(an), L = R.range(3, 4.2), lift = R.range(-0.5, 0.6);
      cd.quad('frond', a, [-dz * L * 0.4, 0.2, dx * L * 0.4], [dx * L, lift * L * 0.6, dz * L], P => norm([P[0] - a[0], 2.5, P[2]]), 0, 1.6);
    }
  } else if (kind === 'bush') {
    for (let i = 0; i < 9; i++) { const an = R() * 6.28, r = R() * 0.7; puff(v % 2 ? 'broad' : 'leaves2', [Math.cos(an) * r, R.range(0.4, 1.2), Math.sin(an) * r], [0, 0.2, 0], R.range(1.1, 1.6)); }
  }
  return { wood: segs.length ? trunkGeo(segs) : null, leaf: cd.p.length ? cd.build() : null };
}

// Grass lives in a window of tiles that follows the camera.
function grassField(W, q, map, own) {
  const o = W.def.grass; if (!o || !q.grass) return null;
  const fade = (o.fade || 34) * (0.7 + 0.3 * Math.min(1.2, q.grass)), [x0, z0, x1, z1] = W.bounds;
  const cards = o.cards || ['grass', 'grass2'], grp = new THREE.Group();
  const mat = foliageMaterial(map, { grass: true, fade, c: o.c, k: o.k, hue: o.hue, sway: o.sway ?? 1 }); own.push(mat);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const cd = new Cards(); for (let i = 0; i < 3; i++) { const c = cards[i % cards.length], w = aspect(c) * 0.75, a = i * 1.047; cd.quad(c, [Math.cos(i * 2) * 0.2, -0.05, Math.sin(i * 2) * 0.2], [Math.cos(a) * w, 0, Math.sin(a) * w], [Math.sin(a) * 0.15, 1 - i * 0.12, -Math.cos(a) * 0.15], () => [0, 1, 0]); }
  const geos = [cd.build()]; own.push(geos[0]);
  const CH = 12, per = Math.round(CH * CH * (o.d || 0.8) * 3.2 * q.grass), cap = per;
  const live = new Map(), pool = [];
  const bare = W.keep.filter(k => k.bare);
  const make = () => geos.map(g => { const im = new THREE.InstancedMesh(g, mat, cap); im.receiveShadow = true; im.setColorAt(0, col.setScalar(1)); grp.add(im); return im; });
  const fill = (cx, cz) => {
    const set = pool.pop() || make(), R = rng((cx * 73856093) ^ (cz * 19349663) ^ W.seed), n = set.map(() => 0);
    for (let i = 0; i < per; i++) {
      const x = (cx + R()) * CH, z = (cz + R()) * CH, ci = 0, k = R(), r = R() * 6.28;
      if (n[ci] >= cap || x < x0 - 15 || x > x1 + 15 || z < z0 - 15 || z > z1 + 15) continue;
      const nzv = W.noise.fbm(x * 0.05, z * 0.05, 2);
      if (nzv < (o.th ?? 0.25) + k * 0.1) continue;
      if (W.paths.length && W.pathDist(x, z) < k * 1.2 + (o.creep ? (W.noise.fbm(x * 0.15, z * 0.15, 2) - 0.5) * o.creep * 4 - o.creep * 0.5 : 0)) continue;
      if (W.zones.length && W.zoneAt(x, z)) continue;
      if (bare.some(b => Math.hypot(x - b.x, z - b.z) < b.r)) continue;
      const y = W.ground(x, z); if (W.water !== null && y < W.water + 0.2) continue;
      if (W.decks.length && W.height(x, z) > y + 0.05) continue;
      if (o.ok && !o.ok(x, y, z, (r * 7.31) % 1)) continue;
      const s = (0.65 + k * 0.7) * (o.h || 0.7) * (0.6 + nzv * 0.8), im = set[ci], j = n[ci]++;
      im.setMatrixAt(j, M.compose(P.set(x, y, z), Q.setFromAxisAngle(up, r), S.set(s, s, s))); im.setColorAt(j, col.setRGB(0.7 + k * 0.45, 0.75 + k * 0.4, 0.7 + k * 0.3));
    }
    set.forEach((im, i) => { im.count = n[i]; im.visible = n[i] > 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.boundingSphere = new THREE.Sphere(new THREE.Vector3((cx + 0.5) * CH, W.ground((cx + 0.5) * CH, (cz + 0.5) * CH), (cz + 0.5) * CH), CH * 1.2); });
    return set;
  };
  let lx = 1e9, lz = 1e9;
  grp.userData.cull = cam => {
    const first = !live.size || Math.hypot(cam.x - lx, cam.z - lz) > 8, want = new Set(); let budget = first ? 999 : 2; // a camera cut fills the whole field at once
    lx = cam.x; lz = cam.z;
    const r = Math.ceil(fade / CH), cx = Math.floor(cam.x / CH), cz = Math.floor(cam.z / CH);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const X = cx + i, Z = cz + j; if (Math.hypot((X + 0.5) * CH - cam.x, (Z + 0.5) * CH - cam.z) > fade + CH * 0.7) continue;
      const key = X + ',' + Z; want.add(key);
      if (!live.has(key) && budget-- > 0) live.set(key, fill(X, Z));
    }
    for (const [key, set] of live) if (!want.has(key)) { set.forEach(im => { im.visible = false; }); pool.push(set); live.delete(key); }
  };
  return grp;
}

// ------------------------------------------------------------------ assembly
export async function buildScene(W, R) {
  const q = R.q, root = new THREE.Group(), own = [], tagged = new Map(), spinners = [], culls = [];
  setRelief(look.relief, true);
  if (q.detail) G.tGrime.value = await texture('grime.webp', { srgb: false, repeat: true });
  const extra = clutter(W, q.detail ? q.scatter : 0), props = extra.props.length ? [...W.props, ...extra.props] : W.props;
  const needTrees = props.some(p => !PROPS[p.m]) || (W.def.grass && q.grass);
  const [terr, , fol, bark, decals] = await Promise.all([terrain(W, q, own), loadProps([...props.map(p => p.m), ...(W.def.need || [])]), needTrees ? texture('foliage.webp') : null, needTrees ? surface('bark') : null, decalMesh(extra.decals, W, own)]);
  if (decals) root.add(decals);
  if (terr) root.add(terr);
  if (W.water !== null) root.add(water(W, R, own));
  for (const pool of W.def.pools || []) { const fake = { water: pool.y ?? W.ground(pool.x, pool.z) + 0.05, def: { sea: pool } }; root.add(water(fake, R, own)); }
  await architecture(W, q, own, root, extra.geo, extra.hide);
  root.traverse(o => { if (o.userData.spin) spinners.push(o); const g = o.userData.tag; if (g) { if (!tagged.has(g.tag)) tagged.set(g.tag, []); tagged.get(g.tag).push({ o, p: g }); } });

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), P = new THREE.Vector3();
  const place = p => { const y = (p.abs ? 0 : W.ground(p.x, p.z)) + (p.y || 0); return M.compose(P.set(p.x, y, p.z), Q.setFromEuler(E.set(p.rx || 0, p.r, p.rz || 0, 'YXZ')), S.set(p.s, p.s * (p.sy || 1), p.s)); };
  const groups = new Map();
  let di = 0;
  for (const p of props) {
    if (p.deco && !p.c && (di++ * 0.618) % 1 > q.scatter) continue;
    if (p.tag && PROPS[p.m]) {
      const o = makeProp(p.m, { color: p.tint }); place(p).decompose(o.position, o.quaternion, o.scale); o.visible = !p.hide; root.add(o);
      if (!tagged.has(p.tag)) tagged.set(p.tag, []); tagged.get(p.tag).push({ o, p });
      if (p.hide && p.c) p.c.off = true;
      continue;
    }
    const far = p.x < W.bounds[0] - 20 || p.x > W.bounds[2] + 20 || p.z < W.bounds[1] - 20 || p.z > W.bounds[3] + 20;
    const key = PROPS[p.m] ? `${p.m}|${p.tint || ''}|${far || p.small || q.name === 'min' ? 1 : 0}` : `${p.m}|${(p.v || 0) % 3}|${p.tint || ''}`;
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p);
  }
  const F = W.def.foliage || {};
  let leafMat, woodMat; const tinted = new Map();
  for (const [key, list] of groups) {
    const m = list[0].m, inst = (geo, mat, shadow = true) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, i) => im.setMatrixAt(i, place(p)));
      im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im); return im;
    };
    if (PROPS[m]) {
      const I = propInfo(m), [, tint, lo] = key.split('|');
      let mat = I.mat;
      const tc = tint ? +tint : (PROPS[m][0] === 'rocks' && W.def.rockTint);
      if (tc) { const k2 = I.o.kit.name + tc; if (!tinted.has(k2)) { const mm = kitMaterial(I.o.kit, { own: true, color: tc }); tinted.set(k2, mm); own.push(mm); } mat = tinted.get(k2); }
      inst(lo === '1' ? I.lo : I.hi, mat, I.size * list[0].s > 0.4);
    } else {
      const g = treeGeo(m, +key.split('|')[1], q);
      if (!leafMat) { leafMat = foliageMaterial(fol, { c: F.c, k: F.k, hue: F.hue }); woodMat = solidMaterial(bark, { color: F.bark ?? 0xffffff, cut: true, vc: false, grime: 0.4 }); own.push(leafMat, woodMat); }
      let lm = leafMat;
      if (list[0].tint) { lm = foliageMaterial(fol, { c: list[0].tint, k: F.k, hue: 0.8 }); own.push(lm); }
      const sh = !m.startsWith('far');
      if (g.wood) { own.push(g.wood); inst(g.wood, woodMat, sh); }
      if (g.leaf) { own.push(g.leaf); const im = inst(g.leaf, lm, sh); const c = new THREE.Color(), r = rng(list.length); list.forEach((_, i) => im.setColorAt(i, c.setScalar(r.range(0.75, 1.15)))); }
    }
  }
  if (fol) { const g = grassField(W, q, fol, own); if (g) { root.add(g); culls.push(g.userData.cull); } }

  const gy = (x, z) => (W.indoor ? 0 : W.ground(x, z));
  const lights = W.lights.map(l => {
    const s = sourceOf(W, l);
    return { p: new THREE.Vector3(l.x, gy(l.x, l.z) + l.y, l.z), c: l.c, i: l.i, r: l.r, src: s && { p: new THREE.Vector3(s.x, gy(s.x, s.z) + s.y, s.z), k: s.k } };
  });
  // light falls in soft shafts beneath the ceiling fittings of a room
  const shafts = W.indoor ? W.geo.filter(g => g.fixture && !g.r).map(g => ({ p: new THREE.Vector3(g.x, g.y, g.z), c: g.c ?? 0xffffff, w: (g.w ?? g.rad * 1.4) / 2, d: (g.d ?? g.rad * 1.4) / 2, k: Math.min(1.5, (g.k2 ?? 3) / 3) * (g.k === 'cyl' ? 1.6 : 1) })) : [];
  return {
    root, lights, shafts, W,
    show(tag, on = true) { for (const { o, p } of tagged.get(tag) || []) { o.visible = on; if (p.c) p.c.off = !on; } },
    get(tag) { return tagged.get(tag)?.[0]?.o; },
    update(dt, cam) { for (const s of spinners) s.rotation.y += s.userData.spin * dt; for (const c of culls) c(cam); },
    dispose() { root.removeFromParent(); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); for (const o of own) o.dispose(); },
  };
}
