// Ground built from a height function, shaded with the shared surface layers.
import * as THREE from '../gfx/three.js';
import { adopt } from '../gfx/seams.js';
import { tier, SU } from '../fleet/surf.js';
import { setPack } from './stage.js';

const warp = (t, inn, size, k = 0.7, e = 2.4) => { const s = Math.sign(t), u = Math.abs(t); return s * (u < k ? (u / k) * inn : inn + ((u - k) / (1 - k)) ** e * (size - inn)); };

// A grid dense over [cx±inner, cz±innerZ] and sparse to the horizon. Returns { geo, at(x, z) }.
export function heightGrid(height, { cx = 0, cz = 0, inner = 120, innerZ = inner, size = 1600, n = 220, hole, share = 0.7, spread = 2.4 } = {}) {
  const N = tier().detail ? n : Math.round(n * 0.55);
  const X = Float64Array.from({ length: N + 1 }, (_, i) => cx + warp(i / N * 2 - 1, inner, size, share, spread)), Z = Float64Array.from({ length: N + 1 }, (_, i) => cz + warp(i / N * 2 - 1, innerZ, size, share, spread));
  const P = new Float32Array((N + 1) * (N + 1) * 3), I = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = (j * (N + 1) + i) * 3; P[k] = X[i]; P[k + 1] = height(X[i], Z[j]); P[k + 2] = Z[j]; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (hole && hole((X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2)) continue;
    const a = j * (N + 1) + i; I.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals();
  const cell = (A, v) => { let a = 0, b = N - 1; while (a < b) { const m = (a + b + 1) >> 1; if (A[m] <= v) a = m; else b = m - 1; } return a; };
  const H = (i, j) => P[(j * (N + 1) + i) * 3 + 1];
  const at = (x, z) => {
    const i = cell(X, x), j = cell(Z, z), u = (x - X[i]) / (X[i + 1] - X[i]), v = (z - Z[j]) / (Z[j + 1] - Z[j]);
    return u + v <= 1 ? H(i, j) * (1 - u - v) + H(i, j + 1) * v + H(i + 1, j) * u : H(i + 1, j + 1) * (u + v - 1) + H(i + 1, j) * (1 - v) + H(i, j + 1) * (1 - u);
  };
  return { geo, at, N };
}

const NOISE = `
float gH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float gN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1, 0)), f.x), mix(gH(i + vec2(0, 1)), gH(i + vec2(1, 1)), f.x), f.y); }
float gF(vec2 p){ return gN(p) * .5 + gN(p * 2.1 + 3.1) * .3 + gN(p * 4.3 + 7.7) * .2; }
`;

// o: { kind: 'sand' | 'grass', a, b, rock, extra: GLSL that may edit `col`, `tRough`, `bump` using tP, tNw, tD }
export async function groundMaterial(o = {}) {
  const pk = await setPack(), T = tier(), sand = (o.kind || 'sand') === 'sand';
  const L = n => pk.id[n] ?? 0, gain = n => pk.meta.layers[n]?.[1] || 1;
  const la = o.layerA || (sand ? 'sand' : 'leaves'), lb = o.layerB || (sand ? 'sand' : 'concrete'), lr = o.layerR || 'rock';
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  const u = {
    ...SU, tA: pk.u.tA, tN: pk.u.tN, tR: pk.u.tR,
    uCA: { value: new THREE.Color(o.a ?? 0xc89a68) }, uCB: { value: new THREE.Color(o.b ?? 0xb08058) }, uCR: { value: new THREE.Color(o.rock ?? 0x8a6a50) },
    uLay: { value: new THREE.Vector3(L(la), L(lb), L(lr)) }, uGain: { value: new THREE.Vector3(gain(la), gain(lb), gain(lr)) },
    uTK: { value: new THREE.Vector4(o.tile ?? 3, o.tileB ?? 4, o.bump ?? 1, o.wind ?? 1) }, uFire: { value: new THREE.Vector4(0, 0, 0, 0) },
    ...(o.uniforms || {}),
  };
  mat.userData.u = u; mat.userData.relief = !!T.pom;
  const defs = `${T.maps ? '#define TMAPS' : ''}\n${T.detail ? '#define TFULL' : ''}\n${sand ? '#define TSAND' : ''}\n`;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP, vTN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = (modelMatrix * vec4(position, 1.)).xyz; vTN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
${defs}precision highp sampler2DArray;
uniform sampler2DArray tA, tN, tR; uniform vec3 uCA, uCB, uCR, uLay, uGain, sSunV, sSunC, sBounce; uniform vec4 uTK, uFire; uniform float sTime;
varying vec3 vTP, vTN; ${NOISE} ${o.head || ''}`)
      .replace('#include <map_fragment>', `
vec3 tP = vTP, tNw = normalize(vTN); float tD = length(tP - cameraPosition);
float near = 1. - smoothstep(15., 70., tD), mid = 1. - smoothstep(60., 400., tD);
float n1 = gF(tP.xz * .02), n2 = gF(tP.xz * .15 + 5.);
vec2 uvA = tP.xz / uTK.x, uvB = tP.xz / uTK.y;
vec3 col = mix(uCA, uCB, smoothstep(.35, .65, n1));
vec3 bump = vec3(0.); float tRough = .95, sparkle = 0.;
#ifdef TSAND
  // wind ripples, strongest on gentle windward slopes
  vec2 wd = normalize(vec2(.8, -.6));
  float wph = dot(tP.xz, wd) * 16. + gN(tP.xz * .35) * 14. + gN(tP.xz * 1.7) * 2.5;
  float rf = fract(wph / 6.2832); float slope = rf < .7 ? .6 : -1.4;
  float rk = near * smoothstep(.86, .97, tNw.y) * smoothstep(.25, .6, n2) * uTK.z;
  float aa = 1. - smoothstep(.8, 2.5, fwidth(wph));
  bump.xz += wd * slope * .16 * rk * aa;
  col *= 1. + (sin(wph) * .035) * rk * aa;
  #ifdef TMAPS
  float g1 = gN(tP.xz * 40.), g2 = gN(tP.xz * 9.);
  col *= .94 + .08 * g2 + .06 * g1 * near;
  bump.xz += (vec2(gN(tP.xz * 1.3), gN(tP.xz * 1.3 + 9.)) - .5) * .12 * mid;
  #endif
  #ifdef TFULL
  vec2 sc = floor(tP.xz * 90.); sparkle = step(.996, gH(sc)) * (1. - smoothstep(3., 14., tD)) * (.5 + .5 * sin(dot(cameraPosition, vec3(7., 5., 3.)) + gH(sc + 1.) * 50.));
  // sand streaming over the crests
  float drift = gF(vec2(dot(tP.xz, wd) * .08 - sTime * .6, dot(tP.xz, vec2(-wd.y, wd.x)) * .5));
  col = mix(col, uCA * 1.12, smoothstep(.55, .8, drift) * .25 * uTK.w * mid);
  #endif
  float steep = smoothstep(.8, .6, tNw.y + (n2 - .5) * .2) * smoothstep(150., 300., length(tP.xz));
#else
  float mk = smoothstep(.4, .6, n1 + (n2 - .5) * .4);
  vec3 ta = texture(tA, vec3(uvA, uLay.x)).rgb * uGain.x, tb = texture(tA, vec3(uvB, uLay.y)).rgb * uGain.y;
  #ifdef TFULL
  ta = mix(ta, texture(tA, vec3(uvA * .23 + .3, uLay.x)).rgb * uGain.x, .4);
  #endif
  col = mix(uCA * mix(vec3(1.), ta, .55 * (.4 + .6 * mid)), uCB * mix(vec3(1.), tb, .5), mk * .7) * (.85 + .3 * n2);
  #ifdef TMAPS
  vec2 nn = texture(tN, vec3(uvA, uLay.x)).xy * 2. - 1.; bump.xz += nn * .5 * near * uTK.z;
  #endif
  float steep = smoothstep(.82, .65, tNw.y + (n2 - .5) * .2);
#endif
if (steep > .01) { vec2 ruv = (abs(tNw.x) > abs(tNw.z) ? tP.zy : tP.xy) / 12.; col = mix(col, uCR * texture(tA, vec3(ruv, uLay.z)).rgb * uGain.z, steep); }
${o.extra || ''}
diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(tNw + bump), 0.)).xyz);')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
reflectedLight.directSpecular += sSunC * sparkle * 1.5 * step(.01, reflectedLight.directDiffuse.r);
reflectedLight.directSpecular *= .5;
if (uFire.w > 0.) { vec3 fd = uFire.xyz - tP; float dd = dot(fd, fd); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .5, .18) * uFire.w * max(dot(normalize(tNw + bump), normalize(fd)), 0.) * 6. / (1. + dd * .5) * smoothstep(200., 20., dd); }`);
  };
  mat.customProgramCacheKey = () => `wground${defs}${o.key || ''}`;
  adopt(mat, 'ground');
  return mat;
}

export async function terrain(B, height, o = {}) {
  const { geo, at } = heightGrid(height, o);
  const mat = await groundMaterial(o);
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.userData.own = mesh.userData.ownMat = true;
  B.root.add(mesh); B.surf = at; B.land = true;
  return mesh;
}
