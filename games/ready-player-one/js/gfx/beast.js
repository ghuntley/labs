// Skinned creatures and machines from tests/ready-player-one/art/beast.py: one draw call each,
// with scales, fur, hide and armour plating drawn in the shader.
import * as THREE from 'three';
import { atmos, shared, FINITE_GLSL } from './atmos.js';
import { lib } from './materials.js';
import { KIT } from './kit.js';
import { env, lit } from './relief.js';

const cache = new Map();
function geometry(d, tint = {}) {
  const key = d.name + JSON.stringify(tint);
  if (cache.has(key)) return cache.get(key);
  const n = d.slot.length, C = new Float32Array(n * 3), K = new Float32Array(n), W = new Float32Array(n * 4);
  const cols = {}; for (const s in tint) cols[s] = new THREE.Color(tint[s]);
  for (let i = 0; i < n; i++) {
    const c = cols[d.slot[i]], x = d.X[i], bl = (x >> 4) / 15, k = d.C[i * 3] * 2;
    K[i] = x & 15;
    if (c) {
      const o = bl > 0 && cols[2] ? cols[2] : c;
      C[i * 3] = (c.r + (o.r - c.r) * bl) * k; C[i * 3 + 1] = (c.g + (o.g - c.g) * bl) * k; C[i * 3 + 2] = (c.b + (o.b - c.b) * bl) * k;
    } else { C[i * 3] = d.C[i * 3]; C[i * 3 + 1] = d.C[i * 3 + 1]; C[i * 3 + 2] = d.C[i * 3 + 2]; }
  }
  for (let i = 0; i < n * 4; i++) W[i] = d.sw[i] / 255;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aPrm', new THREE.BufferAttribute(d.Q, 4)); g.setAttribute('aKind', new THREE.BufferAttribute(K, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(d.sj, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  g.setIndex(new THREE.BufferAttribute(d.I, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(...d.lo), new THREE.Vector3(...d.hi));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius *= 1.3;
  cache.set(key, g); return g;
}

/** Procedural surfaces in object space; needs a tNoise sampler. */
export const PATTERN_GLSL = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n)); }
// x: distance to the nearest cell centre, y: distance to the border, z: cell id
vec3 cells(vec2 p){
  vec2 i = floor(p), f = fract(p), mr = vec2(0.0), mg = vec2(0.0); float md = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + 0.15 + 0.7 * h22(i + g) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  float e = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = mg + vec2(float(x), float(y)); vec2 r = g + 0.15 + 0.7 * h22(i + g) - f; if (dot(mr - r, mr - r) > 1e-5) e = min(e, dot(0.5 * (mr + r), normalize(r - mr))); }
  return vec3(sqrt(md), e, h21(i + mg + 7.0));
}
// returns height in x, tint in y, roughness shift in z, wear in w
vec4 pattern(int k, vec2 q){
  if (k == 1) { // overlapping scales
    vec2 s = q * 9.0; float row = floor(s.y); s.x += 0.5 * mod(row, 2.0); vec2 id = floor(s), f = fract(s) - vec2(0.5, 0.15);
    float d = length(f * vec2(1.25, 0.95)); float h = smoothstep(0.85, 0.35, d) * (0.4 + 0.6 * fract(s.y));
    return vec4(h, 0.55 + 0.6 * h + (h21(id) - 0.5) * 0.25, (0.5 - h) * 0.3, 0.0);
  }
  if (k == 2) { // armour plating
    vec2 s = q * vec2(1.6, 2.2); s.x += h21(vec2(floor(s.y), 3.0)) * 3.0; vec2 id = floor(s), f = fract(s);
    float id2 = h21(id); if (id2 > 0.55) { s.x *= 2.0; id = floor(s) + 0.5; f = fract(s); }
    vec2 e = min(f, 1.0 - f); float b = min(e.x, e.y); float seam = smoothstep(0.0, 0.035, b);
    float rivet = id2 < 0.3 ? smoothstep(0.05, 0.03, length(e - 0.09)) : 0.0;
    float wear = smoothstep(0.12, 0.02, b) * seam;
    return vec4(seam + rivet * 0.5, mix(0.35, 0.86 + 0.24 * h21(id + 1.7), seam), (h21(id + 9.1) - 0.5) * 0.16, wear);
  }
  if (k == 3) { // fur
    float a = texture2D(tNoise, q * vec2(9.0, 1.6)).g, b = texture2D(tNoise, q * vec2(22.0, 4.0) + 0.3).r;
    return vec4(a, 0.6 + 0.55 * a + 0.5 * (b - 0.5), 0.0, 0.0);
  }
  if (k == 4) { // pitted shell
    vec3 c = cells(q * 7.0); float pit = smoothstep(0.1, 0.35, c.x);
    return vec4(pit * 0.6 + c.z * 0.4, 0.7 + 0.35 * pit + (c.z - 0.5) * 0.2, (0.5 - pit) * 0.2, 0.0);
  }
  if (k == 5) { // veined membrane
    vec3 c = cells(q * 2.2 + texture2D(tNoise, q * 0.5).rg); float v = smoothstep(0.07, 0.0, c.y);
    float w = texture2D(tNoise, q * vec2(5.0, 1.5)).g;
    return vec4(v * 0.7 + w * 0.4, (0.75 + 0.5 * w) * (1.0 - v * 0.45), 0.0, 0.0);
  }
  if (k == 6) { float w = texture2D(tNoise, q * vec2(6.0, 1.2)).g; return vec4(w, 0.65 + 0.7 * w, 0.0, 0.0); } // cloth
  if (k == 7) { // wrinkled hide
    vec3 c = cells(q * 6.0); float h = smoothstep(0.0, 0.25, c.y); float w = texture2D(tNoise, q * vec2(1.5, 5.0)).g;
    return vec4(h * 0.6 + w * 0.6, 0.62 + 0.4 * h + (w - 0.5) * 0.5, (0.5 - h) * 0.2, 0.0);
  }
  if (k == 8) { float r = 0.5 + 0.5 * sin(q.y * 60.0 + texture2D(tNoise, q * 2.0).r * 8.0); return vec4(r, 0.75 + 0.35 * r, 0.0, 0.0); } // horn
  if (k == 9) { // belly scutes
    float f = fract(q.y * 5.0); float h = smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.85, f);
    return vec4(h, 0.55 + 0.55 * h, (0.5 - h) * 0.25, 0.0);
  }
  return vec4(0.5, 1.0, 0.0, 0.0);
}
`;

const GLSL = `
varying vec4 vPrm; varying vec3 vObj; varying vec3 vON; varying float vKind;
uniform vec3 uRim, uRimDir, uKey; uniform vec4 uFlash, uAura, uPat; uniform float uFade, uGlowK; uniform sampler2D tNoise;
${FINITE_GLSL}
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
${PATTERN_GLSL}`;

function material(U, detail) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, shared, atmos, env, { tNoise: { value: lib.noise }, tWear: { value: lib.wear } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPrm; attribute float aKind; varying vec4 vPrm; varying vec3 vObj; varying vec3 vON; varying float vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPrm = aPrm; vObj = position; vON = normal; vKind = aKind;');
    sh.fragmentShader = lit(sh.fragmentShader).replace('#include <common>', `#include <common>\n${GLSL}\nuniform sampler2D tWear;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (uFade > 0.0 && ign(gl_FragCoord.xy) < uFade) discard;
int kd = int(vKind + 0.5); float glowM = step(0.01, vPrm.z);
vec3 o = vObj * uPat.x; vec3 bw = abs(normalize(vON + 1e-5)); bw = pow(bw, vec3(6.0)); bw /= bw.x + bw.y + bw.z;
vec2 q = bw.x > bw.y && bw.x > bw.z ? o.zy : bw.y > bw.z ? o.xz : o.xy;
if (kd == 9 || kd == 8) q = vec2(o.x, o.z + o.y * 0.8);
vec4 nz = texture2D(tNoise, q * 0.35) * 0.6 + texture2D(tNoise, (o.xy + o.zz * 0.7) * 1.3) * 0.4;
vec4 pt = vec4(0.5, 1.0, 0.0, 0.0);
float fw = length(fwidth(o));
${detail ? `if (kd > 0 && glowM < 0.5) { pt = mix(pattern(kd, q), vec4(0.5, 0.9, 0.0, 0.0), smoothstep(0.02, 0.07, fw * (kd == 2 || kd == 5 ? 0.3 : 1.0))); }` : ''}
vec3 alb = diffuseColor.rgb * mix((0.78 + 0.44 * nz.r) * pt.y, 1.0, glowM);
float wear = 0.0;
if (kd == 2) { wear = clamp(pt.w * smoothstep(0.45, 0.7, nz.g + nz.b * 0.3) + smoothstep(0.72, 0.8, nz.g * 0.6 + nz.b * 0.5), 0.0, 1.0) * uPat.z; alb = mix(alb, vec3(0.32, 0.31, 0.3), wear * 0.7); alb *= mix(0.6, 1.0, smoothstep(0.3, 0.6, nz.r + 0.15)); }
if (kd == 2 || vPrm.y > 0.5) { vec3 wt = texture2D(tWear, q * 0.8).rgb; alb *= 0.9 + 0.2 * wt.r; alb = mix(alb, alb * 1.5 + 0.04, wt.g * 0.5 * (1.0 - smoothstep(0.01, 0.04, fw))); }
else if (glowM < 0.5) { // light passes into living tissue, most of all through membranes
  gSSS = kd == 5 ? 2.2 : kd == 7 ? 0.9 : kd == 1 || kd == 9 ? 0.5 : kd == 3 ? 0.6 : kd == 8 ? 0.5 : kd == 4 ? 0.2 : kd == 6 ? 0.6 : 0.6;
  gSSSCol = kd == 5 ? vec3(1.3, 0.6, 0.4) : vec3(1.0, 0.5, 0.35);
}
diffuseColor.rgb = alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vPrm.x * (0.8 + nz.g * 0.4) + pt.z, 0.35, wear), 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(vPrm.y, 0.9, wear);')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = gl_FrontFacing ? 1.0 : -1.0; vec3 normal = dot(vNormal, vNormal) > 1e-10 ? normalize(vNormal) : vec3(0.0, 0.0, 1.0); vec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', detail ? `{ vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition); float h = pt.x * uPat.y, hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx); float det = dot(dpdx, r1) * faceDirection;
  vec3 gr = sign(det) * (hx * r1 + hy * r2); vec3 pn = abs(det) * normal - gr; if (kd > 0 && dot(pn, pn) > 1e-30) normal = normalize(pn); }` : '')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * vPrm.z * 6.0 * uGlowK;')
      .replace('#include <aomap_fragment>', `{ float ao = vPrm.w; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= mix(ao, 1.0, 0.25); reflectedLight.directDiffuse *= mix(1.0, ao, 0.5); reflectedLight.directSpecular *= mix(1.0, ao, 0.6);
  float fr = 1.0 - saturate(dot(nonPerturbedNormal, geometryViewDir));
  vec3 wn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  float side = saturate(dot(wn, uRimDir) * 0.6 + 0.5);
  vec3 body = diffuseColor.rgb;
  reflectedLight.indirectDiffuse += uRim * (fr * fr * fr) * side * (0.25 + body * 1.4) * ao;
  reflectedLight.indirectDiffuse += uKey * (body * (1.0 - metalnessFactor * 0.6) + 0.01) * (saturate(dot(geometryNormal, normalize(vec3(-0.5, 0.6, 0.65))) * 0.7 + 0.3)) * ao;
  reflectedLight.directDiffuse += uFlash.rgb * uFlash.a * (0.05 + fr * fr * 1.1);
  reflectedLight.directDiffuse += uAura.rgb * uAura.a * (fr * fr * fr * 0.9); }`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = finite3(gl_FragColor.rgb, diffuseColor.rgb * 0.3);');
  };
  m.customProgramCacheKey = () => 'rpo-beast' + (detail ? 1 : 0);
  return m;
}

/** Build one creature. Returns { mesh, B: bones by name, U, rest }. */
export function beast(name, tint, scale = 1) {
  const d = KIT[name];
  const pat = d.pat || 1;
  const U = { uFlash: { value: new THREE.Vector4(1, 1, 1, 0) }, uAura: { value: new THREE.Vector4() }, uFade: { value: 0 }, uGlowK: { value: 1 },
    uPat: { value: new THREE.Vector4(pat, 0.012 / pat * scale, d.wear ?? 0.6, 0) } };
  const mesh = new THREE.SkinnedMesh(geometry(d, tint), material(U, !!lib.q.detail));
  mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = mesh.geometry.boundingSphere.clone();
  const bones = d.bones.map(b => { const o = new THREE.Bone(); o.name = b[0]; return o; }), B = {}, rest = {};
  d.bones.forEach(([n, p, x, y, z], i) => {
    const o = bones[i], q = p < 0 ? [0, 0, 0, 0, 0] : d.bones[p];
    o.position.set(x - q[2], y - q[3], z - q[4]); (p < 0 ? mesh : bones[p]).add(o); B[n] = o; rest[n] = o.position.clone();
  });
  mesh.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones); mesh.bind(skel, new THREE.Matrix4());
  return { mesh, B, U, rest, def: d, dispose() { mesh.removeFromParent(); mesh.material.dispose(); skel.dispose(); } };
}
