// One lighting model for the whole scene: dim sky, a shadowed key light
// (flare, lightning or dawn), a handful of local lights, wet highlights and
// height fog that picks up the colour of whatever burns inside it.
import * as THREE from 'three';

export const MAXL = 8;

export function makeNoiseTexture(size = 256) {
  // Tileable value-noise fbm in four channels.
  const data = new Uint8Array(size * size * 4);
  let s = 12345;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const lattice = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const sample = (a, n, x, y) => {
    const fx = x * n, fy = y * n, xi = Math.floor(fx), yi = Math.floor(fy);
    let u = fx - xi, v = fy - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const x0 = xi % n, x1 = (xi + 1) % n, y0 = (yi % n) * n, y1 = ((yi + 1) % n) * n;
    return (a[x0 + y0] * (1 - u) + a[x1 + y0] * u) * (1 - v) + (a[x0 + y1] * (1 - u) + a[x1 + y1] * u) * v;
  };
  for (let ch = 0; ch < 4; ch++) {
    const base = [4, 8, 16, 32][ch];
    const octs = [0, 1, 2, 3].map(o => { const n = Math.min(size / 2, base << o); return [lattice(n), n]; });
    const out = new Float32Array(size * size);
    let lo = 9, hi = -9;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let v = 0, a = 0.5;
      for (const [l, n] of octs) { v += a * sample(l, n, x / size, y / size); a *= 0.5; }
      out[x + y * size] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
    for (let i = 0; i < out.length; i++) data[i * 4 + ch] = Math.round((out[i] - lo) / (hi - lo) * 255);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// Churned mud: clods heaped over broad swells. R height, GB slope, A cavity.
export function makeMudTexture(size = 512) {
  let s = 777;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const H = new Float32Array(size * size);
  // Tileable value noise.
  const octave = (n, amp, ridge = false) => {
    const L = new Float32Array(n * n); for (let i = 0; i < L.length; i++) L[i] = rnd();
    for (let y = 0; y < size; y++) {
      const fy = y / size * n, yi = Math.floor(fy); let v = fy - yi; v = v * v * (3 - 2 * v);
      const r0 = yi * n, r1 = ((yi + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = x / size * n, xi = Math.floor(fx); let u = fx - xi; u = u * u * (3 - 2 * u);
        const x1 = (xi + 1) % n;
        let h = (L[r0 + xi] * (1 - u) + L[r0 + x1] * u) * (1 - v) + (L[r1 + xi] * (1 - u) + L[r1 + x1] * u) * v;
        if (ridge) h = 1 - Math.abs(h * 2 - 1);
        H[x + y * size] += h * amp;
      }
    }
  };
  octave(4, 0.5); octave(8, 0.3); octave(16, 0.16, true); octave(32, 0.09); octave(64, 0.05); octave(128, 0.025);
  // Clods and boot-churned hollows.
  const stamp = (count, rmin, rmax, amp) => {
    for (let i = 0; i < count; i++) {
      const cx = rnd() * size, cy = rnd() * size, r = (rmin + rnd() * rnd() * (rmax - rmin)) * size / 512, a = amp * (0.5 + rnd() * 0.7);
      const st = 0.6 + rnd() * 0.8, R = Math.ceil(r * 1.5);
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx * st, dy / st) / r; if (d >= 1) continue;
        const k = 1 - d * d;
        H[((Math.floor(cx) + dx + size) % size) + ((Math.floor(cy) + dy + size) % size) * size] += a * k * k;
      }
    }
  };
  stamp(160, 10, 34, 0.16); stamp(90, 8, 26, -0.14); stamp(900, 3, 10, 0.07); stamp(1500, 1.5, 4, 0.035);
  let lo = 9, hi = -9; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  for (let i = 0; i < H.length; i++) H[i] = (H[i] - lo) / (hi - lo);
  // Cavity from a blurred copy.
  const blur = (src, rad) => {
    const tmp = new Float32Array(src.length), out = new Float32Array(src.length), m = size - 1, k = 1 / (rad * 2 + 1);
    for (let y = 0; y < size; y++) { let acc = 0; for (let i = -rad; i <= rad; i++) acc += src[y * size + (i & m)]; for (let x = 0; x < size; x++) { tmp[y * size + x] = acc * k; acc += src[y * size + ((x + rad + 1) & m)] - src[y * size + ((x - rad) & m)]; } }
    for (let x = 0; x < size; x++) { let acc = 0; for (let i = -rad; i <= rad; i++) acc += tmp[(i & m) * size + x]; for (let y = 0; y < size; y++) { out[y * size + x] = acc * k; acc += tmp[((y + rad + 1) & m) * size + x] - tmp[((y - rad) & m) * size + x]; } }
    return out;
  };
  const B = blur(H, Math.round(size / 48));
  const data = new Uint8Array(size * size * 4), m = size - 1, g = size / 40;
  const q = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = x + y * size;
    const dx = (H[((x + 1) & m) + y * size] - H[((x - 1) & m) + y * size]) * g, dy = (H[x + ((y + 1) & m) * size] - H[x + ((y - 1) & m) * size]) * g;
    data[i * 4] = q(H[i]); data[i * 4 + 1] = q(0.5 - dx * 0.5); data[i * 4 + 2] = q(0.5 - dy * 0.5); data[i * 4 + 3] = q(0.5 + (H[i] - B[i]) * 7);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

export function makeUniforms() {
  return {
    uTime: { value: 0 },
    uNoise: { value: makeNoiseTexture() },
    uMud: { value: makeMudTexture() },
    uSky: { value: new THREE.Color(0.05, 0.07, 0.1) },
    uGround: { value: new THREE.Color(0.02, 0.018, 0.015) },
    uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
    uKeyCol: { value: new THREE.Color(0, 0, 0) },
    uKeyPos: { value: new THREE.Vector4(0, 30, -30, 0) }, // w: 0 directional .. 1 positional falloff
    uShadow: { value: null },
    uShadowMat: { value: new THREE.Matrix4() },
    uShadowOn: { value: 0 },
    uLPos: { value: Array.from({ length: MAXL }, () => new THREE.Vector4(0, -100, 0, 1)) },
    uLCol: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) },
    uFogCol: { value: new THREE.Color(0.03, 0.04, 0.05) },
    uFog: { value: new THREE.Vector4(0.02, 0.12, 0, 0) }, // density, height falloff, base, unused
    uGlowDir: { value: new THREE.Vector3(0, 0.1, -1) },
    uGlowCol: { value: new THREE.Color(0, 0, 0) },
    uWet: { value: 1 },
    uLN: { value: MAXL },
    uGas: { value: new THREE.Vector4(0, 0, 0, 0) }, // amount, front z, drift, unused
    uWaterY: { value: -1.6 },
  };
}

export const COMMON = /* glsl */`
uniform float uTime;
uniform sampler2D uNoise, uMud;
uniform vec3 uSky, uGround, uKeyDir, uKeyCol, uFogCol, uGlowDir, uGlowCol;
uniform vec4 uKeyPos, uFog, uGas;
uniform vec4 uLPos[${MAXL}];
uniform vec3 uLCol[${MAXL}];
uniform float uWet, uWaterY, uShadowOn;
uniform int uLN;
uniform sampler2D uShadow;
uniform mat4 uShadowMat;

float shadowAt(vec3 p, vec3 n) {
  if (uShadowOn < 0.5) return 1.0;
  vec4 sc = uShadowMat * vec4(p + n * 0.06, 1.0);
  vec3 c = sc.xyz / sc.w * 0.5 + 0.5;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  float s = 0.0;
  vec2 tx = vec2(1.0 / 2048.0) * 1.5;
  float z = c.z - 0.0015;
  s += step(z, texture2D(uShadow, c.xy + tx * vec2(-0.7, -0.4)).r);
  s += step(z, texture2D(uShadow, c.xy + tx * vec2(0.6, -0.8)).r);
  s += step(z, texture2D(uShadow, c.xy + tx * vec2(0.8, 0.5)).r);
  s += step(z, texture2D(uShadow, c.xy + tx * vec2(-0.4, 0.9)).r);
  vec2 e = smoothstep(vec2(0.0), vec2(0.08), c.xy) * (1.0 - smoothstep(vec2(0.92), vec2(1.0), c.xy));
  return mix(1.0, s * 0.25, e.x * e.y);
}

vec3 keyAt(vec3 p, out vec3 l) {
  vec3 d = uKeyPos.xyz - p;
  float r2 = dot(d, d);
  l = normalize(mix(uKeyDir, d * inversesqrt(r2), uKeyPos.w));
  float att = mix(1.0, 900.0 / (300.0 + r2), uKeyPos.w);
  return uKeyCol * att;
}

float fogAmount(vec3 ro, vec3 rd, float t) {
  float k = uFog.y;
  float h0 = ro.y - uFog.z;
  float a = uFog.x * exp(-k * h0);
  float dy = rd.y * k;
  float integ = abs(dy) > 1e-4 ? a * (1.0 - exp(-dy * t)) / dy : a * t;
  return 1.0 - exp(-max(integ, 0.0) - t * uFog.w);
}

vec3 fogColor(vec3 ro, vec3 rd, float t) {
  vec3 c = uFogCol;
  float g = max(dot(rd, uGlowDir), 0.0);
  c += uGlowCol * (g * g * g * 0.5 + pow(g, 12.0) * 0.6);
  // In-scattering from the key light and local fires.
  vec3 d = uKeyPos.xyz - ro;
  float tk = clamp(dot(d, rd), 0.0, t);
  float dk = length(d - rd * tk);
  c += uKeyCol * uKeyPos.w * (0.035 * exp(-dk * 0.07) + 0.12 * exp(-dk * 0.3));
  c += uKeyCol * (1.0 - uKeyPos.w) * 0.025;
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    vec3 dl = uLPos[i].xyz - ro;
    float tl = clamp(dot(dl, rd), 0.0, t);
    vec3 q = dl - rd * tl;
    float r = uLPos[i].w;
    float f = max(0.0, 1.0 - dot(q, q) / (r * r));
    c += uLCol[i] * f * f * f * 0.02;
  }
  return c;
}

vec3 applyFog(vec3 col, vec3 p) {
  vec3 rd = p - cameraPosition;
  float t = length(rd);
  rd /= t;
  float f = fogAmount(cameraPosition, rd, t);
  col = mix(col, fogColor(cameraPosition, rd, t), f);
  if (uGas.x > 0.001) {
    // Gas lies low and creeps in from the field.
    vec2 uv = p.xz * 0.035 + vec2(uTime * 0.01 * uGas.z, -uTime * 0.012);
    float n = texture2D(uNoise, uv).r * 0.65 + texture2D(uNoise, uv * 2.7 + 0.3).g * 0.35;
    float front = 1.0 - smoothstep(uGas.y - 10.0, uGas.y + 4.0, p.z + (n - 0.5) * 16.0);
    float low = exp(-max(p.y - max(0.0, -p.z - 10.0) * 0.055, 0.0) * 0.45);
    float g = clamp(uGas.x * front * low * (0.45 + n * 0.9), 0.0, 0.9) * smoothstep(1.5, 16.0, t);
    vec3 l; vec3 kc = keyAt(p, l);
    vec3 gc = vec3(0.62, 0.6, 0.26) * (uSky * 1.6 + uFogCol * 1.3 + min(kc, vec3(1.5)) * 0.16);
    col = mix(col, gc, g);
  }
  return col;
}

vec3 lightSurface(vec3 p, vec3 n, vec3 v, vec3 alb, float gloss, float ao, float wrap) {
  vec3 col = alb * mix(uGround, uSky, n.y * 0.5 + 0.5) * ao;
  float shin = mix(8.0, 180.0, gloss * gloss);
  float specK = gloss * gloss * 0.9 + 0.01;
  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  // Sky sheen on wet things.
  vec3 r = reflect(-v, n);
  col += (uSky * 0.8 + uFogCol * 0.5) * fres * gloss * gloss * ao * smoothstep(-0.2, 0.5, r.y);
  float g = max(dot(r, uGlowDir), 0.0);
  col += uGlowCol * pow(g, 8.0) * (fres + 0.05) * gloss * ao;

  vec3 l; vec3 kc = keyAt(p, l);
  float ndl = dot(n, l);
  float dif = max((ndl + wrap) / (1.0 + wrap), 0.0);
  if (dif > 0.0 && kc.r + kc.g + kc.b > 0.0005) {
    float sh = shadowAt(p, n);
    vec3 h = normalize(l + v);
    float sp = pow(max(dot(n, h), 0.0), shin) * specK * (shin + 8.0) / 25.0;
    col += kc * sh * (alb * dif + min(sp * (0.12 + fres), 1.5) * smoothstep(0.0, 0.2, ndl));
  }
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uLN) break;
    vec3 d = uLPos[i].xyz - p;
    float r2 = dot(d, d), R = uLPos[i].w;
    if (r2 > R * R) continue;
    float dist = sqrt(r2);
    vec3 ld = d / dist;
    float att = 1.0 - dist / R; att = att * att / (1.0 + r2 * 0.15);
    float nl = dot(n, ld);
    float df = max((nl + wrap) / (1.0 + wrap), 0.0);
    vec3 h = normalize(ld + v);
    float sp = pow(max(dot(n, h), 0.0), shin) * specK * (shin + 8.0) / 25.0 * step(0.0, nl);
    col += uLCol[i] * att * (alb * df + min(sp * (0.15 + fres), 1.5)) * mix(0.5, 1.0, ao);
  }
  return col;
}
`;

const VERT = /* glsl */`
attribute vec3 color;
attribute vec2 surf;
varying vec3 vW, vN, vC, vL;
varying vec2 vS;
flat varying float vM;
#ifdef USE_SKINNING
#include <common>
#include <skinning_pars_vertex>
#endif
#ifdef INSTANCED
attribute vec4 iData;
varying vec4 vI;
#endif
void main() {
  vec3 transformed = position;
  vec3 objectNormal = normal;
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  #endif
  vec4 w = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  w = instanceMatrix * w;
  objectNormal = mat3(instanceMatrix) * objectNormal;
  #endif
  #ifdef INSTANCED
  vI = iData;
  #endif
  w = modelMatrix * w;
  vW = w.xyz; vL = position;
  vN = normalize(mat3(modelMatrix) * objectNormal);
  vC = color; vS = surf; vM = surf.x;
  gl_Position = projectionMatrix * viewMatrix * w;
  #ifdef VIEWMODEL
  gl_Position.z = gl_Position.z * 0.1 - 0.9 * gl_Position.w; // keep held things out of the walls
  #endif
}
`;

// surf.x selects a surface family: 0 cloth, 1 skin, 2 metal, 3 wood, 4 sacking,
// 5 mud, 6 earth wall, 7 emissive, 8 corrugated iron, 9 leather.
const FRAG = /* glsl */`
${COMMON}
uniform vec3 uTint;
uniform vec4 uExtra; // x: mud line (local y), y: flash, z: fade/visibility, w: rim
varying vec3 vW, vN, vC, vL;
varying vec2 vS;
flat varying float vM;
#ifdef INSTANCED
varying vec4 vI;
#endif
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(cameraPosition - vW);
  vec3 alb = vC * uTint;
  float m = floor(vM + 0.5), ao = vS.y;
  float gloss = 0.25, wrap = 0.15;
  vec2 tuv = abs(n.y) > 0.6 ? vW.xz : vec2(vW.x + vW.z, vW.y);
  #ifdef CHARACTER
  tuv = vL.xy + vL.z * 0.7;
  #endif
  vec4 nz = texture2D(uNoise, tuv * 0.9);
  vec4 nf = texture2D(uNoise, tuv * 3.1);
  if (m == 7.0) { gl_FragColor = vec4(applyFog(alb * 4.0, vW), 1.0); return; }
  if (m == 0.0) { // wool
    #ifdef CHARACTER
    vec4 wv = texture2D(uNoise, tuv * 9.0);
    alb *= 0.86 + 0.16 * nz.g + 0.14 * wv.a;
    gloss = 0.16; wrap = 0.4;
    n = normalize(n + (wv.gba - 0.5) * 0.18);
    #ifdef TUNIC
    {
      // Drag folds across the cloth.
      vec4 cr = texture2D(uNoise, vec2(tuv.x * 0.7, tuv.y * 2.6) + 0.4);
      alb *= 0.8 + 0.4 * cr.r;
      n = normalize(n + vec3(cr.g - 0.5, cr.r - 0.5, cr.b - 0.5) * 0.5);
      if (vL.z < -0.02 && abs(vL.x) < 0.2 && vL.y > 1.0) {
        vec2 f = vec2(abs(vL.x), vL.y);
        // Open collar, shirt and loosened tie.
        float vw = (f.y - 1.36) * 0.45;
        float shirt = (1.0 - smoothstep(vw - 0.003, vw + 0.003, f.x)) * step(1.36, f.y);
        float lapel = (1.0 - smoothstep(vw + 0.03, vw + 0.036, f.x)) * step(1.36, f.y) * (1.0 - shirt);
        alb *= 1.0 + lapel * 0.18 - 0.5 * (1.0 - smoothstep(0.0, 0.006, abs(f.x - vw - 0.034))) * step(1.36, f.y);
        vec3 sh = vec3(0.17, 0.15, 0.11) * (0.8 + 0.3 * cr.r);
        float tie = 1.0 - smoothstep(0.012, 0.016, abs(vL.x + 0.006 + (1.45 - f.y) * 0.08) - (1.47 - f.y) * 0.06);
        alb = mix(alb, mix(sh, vec3(0.05, 0.045, 0.03), tie), shirt);
        alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.005, abs(f.x - vw))) * step(1.36, f.y);
        // Button edge and brass.
        if (f.y < 1.36) {
          alb *= 1.0 - 0.5 * (1.0 - smoothstep(0.001, 0.004, abs(vL.x - 0.012)));
          float by = mod(f.y - 1.12, 0.09) - 0.045;
          float bt = length(vec2(vL.x, by));
          alb = mix(alb, vec3(0.32, 0.22, 0.08) * (0.6 + by * 40.0), 1.0 - smoothstep(0.008, 0.011, bt));
        }
        // Breast pockets with flaps.
        vec2 pk = f - vec2(0.1, 1.31);
        float box = max(abs(pk.x) - 0.042, abs(pk.y) - 0.055);
        alb *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.005, abs(box)));
        alb *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.004, abs(pk.x))) * step(box, 0.0);
        float flap = pk.y - 0.025 + 0.01 * (1.0 - abs(pk.x) / 0.042);
        alb *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.007, abs(flap))) * step(abs(pk.x), 0.044);
        alb = mix(alb, vec3(0.3, 0.2, 0.08), 1.0 - smoothstep(0.005, 0.008, length(pk - vec2(0.0, 0.028))));
      }
      // Soaked through at the left side.
      vec3 wq = vL - vec3(-0.07, 1.18, -0.11);
      float run = texture2D(uNoise, vec2(vL.x * 3.0, vL.y * 0.5)).g;
      float wd = length(wq * vec3(1.0, wq.y < 0.0 ? 0.55 : 1.0, 0.8)) + (nz.g - 0.5) * 0.09 + (run - 0.5) * 0.06 + (nf.g - 0.5) * 0.02;
      float wk = (1.0 - smoothstep(0.07, 0.12, wd)) * step(abs(vL.x), 0.21);
      alb = mix(alb, mix(vec3(0.07, 0.02, 0.014), vec3(0.035, 0.006, 0.005), 1.0 - smoothstep(0.0, 0.08, wd)), wk * 0.92);
      gloss = mix(gloss, 0.55, wk);
    }
    #endif
    #else
    alb *= 0.75 + 0.5 * nf.b;
    gloss = 0.22; wrap = 0.35;
    n = normalize(n + (nf.gba - 0.5) * 0.35);
    #endif
  } else if (m == 1.0) { alb *= 0.94 + 0.12 * nf.g; gloss = 0.25; wrap = 0.5;
    #ifdef FACE
    if (vL.z < -0.05) {
      vec2 f = vec2(abs(vL.x), vL.y);
      // Eyes, half lidded.
      // Weathered skin and tired hollows.
      alb *= 0.9 + 0.2 * texture2D(uNoise, vL.xy * 14.0).b;
      vec2 so = (f - vec2(0.032, 1.667)) / vec2(0.022, 0.015);
      alb *= 1.0 - 0.3 * exp(-dot(so, so));
      vec2 e = (f - vec2(0.031, 1.669)) / vec2(0.0125, 0.003);
      float lid = length(vec2(e.x, e.y * (1.0 + e.x * e.x)));
      float eye = 1.0 - smoothstep(0.6, 1.2, lid);
      vec3 ec = mix(alb * vec3(0.62, 0.66, 0.7), vec3(0.025, 0.02, 0.017), 1.0 - smoothstep(0.3, 0.5, length(vec2(e.x, e.y * 0.24))));
      alb = mix(alb, ec, eye * 0.85);
      alb *= 1.0 - 0.45 * (1.0 - smoothstep(0.8, 2.0, lid)) * (1.0 - eye) * smoothstep(-0.5, 0.5, e.y);
      // Brows.
      float by = 1.687 + 0.003 * sin(clamp((f.x - 0.012) / 0.04, 0.0, 1.0) * 3.14) - (f.x - 0.03) * 0.12;
      float brow = (1.0 - smoothstep(0.0015, 0.0055, abs(f.y - by))) * smoothstep(0.01, 0.016, f.x) * (1.0 - smoothstep(0.042, 0.052, f.x));
      alb = mix(alb, vec3(0.04, 0.03, 0.024), brow * (0.35 + 0.3 * texture2D(uNoise, vL.xy * 30.0).a));
      #ifdef TACHE
      float ty = f.y - (1.6215 - f.x * f.x * 7.0);
      float tw = 0.0055 - f.x * 0.1;
      float tache = (1.0 - smoothstep(tw * 0.5, tw * 1.3, abs(ty))) * (1.0 - smoothstep(0.02, 0.029, f.x));
      alb = mix(alb, vec3(0.045, 0.033, 0.025), tache * (0.6 + 0.35 * texture2D(uNoise, vec2(vL.x * 60.0, vL.y * 15.0)).a));
      #endif
      // Mouth and nostrils.
      float my = 1.609 - f.x * f.x * 6.0;
      float mouth = (1.0 - smoothstep(0.0008, 0.0028, abs(f.y - my))) * (1.0 - smoothstep(0.016, 0.024, f.x));
      alb = mix(alb, alb * vec3(0.85, 0.72, 0.72), (1.0 - smoothstep(0.003, 0.008, abs(f.y - my))) * (1.0 - smoothstep(0.014, 0.024, f.x)));
      alb *= 1.0 - 0.45 * mouth;
      alb *= 1.0 - 0.4 * (1.0 - smoothstep(0.002, 0.005, length(f - vec2(0.008, 1.634))));
    }
    #endif
  }
  else if (m == 2.0) { alb *= 0.7 + 0.5 * nz.g; gloss = 0.45; }
  else if (m == 3.0) { // timber, grain along local axis stored by orientation
    vec2 g = vec2(tuv.x * 0.25, tuv.y * 4.0);
    #ifdef GRAIN_Y
    g = g.yx;
    #endif
    float gr = texture2D(uNoise, vM > 3.2 ? vec2(tuv.x * 5.0, tuv.y * 0.3) : g).g;
    alb *= 0.55 + 0.8 * gr; gloss = 0.28 + 0.2 * nz.r;
    #ifndef VIEWMODEL
    alb = mix(alb, vec3(0.07, 0.056, 0.042), smoothstep(0.4, 0.8, nz.r) * 0.6 + (1.0 - smoothstep(-1.7, -1.0, vW.y)) * 0.35);
    #endif
    n = normalize(n + (nf.rgb - 0.5) * 0.3);
  } else if (m == 4.0) { // hessian
    float cd = length(cameraPosition - vW);
    float weave = sin(tuv.x * 700.0) * sin(tuv.y * 700.0) * (1.0 - smoothstep(0.5, 1.4, cd));
    vec4 md = texture2D(uMud, tuv * 0.9);
    alb *= 0.75 + 0.45 * nz.g + 0.06 * weave;
    float dirt = smoothstep(0.36, 0.6, nz.r * 0.7 + nf.g * 0.3 + (0.5 - md.a) * 0.5 + (0.2 - n.y) * 0.2);
    alb = mix(alb, vec3(0.07, 0.055, 0.04), dirt * 0.7);
    gloss = 0.18 + 0.2 * dirt; wrap = 0.3;
    n = normalize(n + (nf.gba - 0.5) * 0.3 + vec3(md.g - 0.5, 0.0, md.b - 0.5) * 0.5 * dirt);
  } else if (m == 6.0 || m == 5.0) { // cut earth, heaped mud
    vec4 md = texture2D(uMud, tuv * 0.45), mf = texture2D(uMud, tuv * 1.3 + 0.37);
    float cav = md.a * 0.6 + mf.a * 0.4;
    alb *= (0.7 + 0.6 * nz.g) * (0.45 + 1.1 * cav);
    float streak = texture2D(uNoise, vec2(tuv.x * 1.5, tuv.y * 0.12 - uTime * 0.02)).b;
    gloss = (m == 5.0 ? 0.3 : 0.16) + 0.25 * smoothstep(0.5, 0.9, streak) + 0.15 * (0.5 - cav);
    alb *= 1.0 - 0.2 * streak;
    ao *= 0.6 + 0.8 * cav;
    vec2 sl = (md.gb - 0.5) * 1.1 + (mf.gb - 0.5) * 0.7;
    vec3 T1 = abs(n.y) > 0.6 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(n.z, 0.0, -n.x));
    vec3 T2 = cross(n, T1);
    n = normalize(n + T1 * sl.x + T2 * sl.y);
  } else if (m == 8.0) {
    float rust = smoothstep(0.35, 0.75, nz.r * 0.7 + nf.g * 0.4);
    alb = mix(alb, vec3(0.09, 0.05, 0.03), rust * 0.75); gloss = 0.4 - rust * 0.25;
    alb = mix(alb, vec3(0.07, 0.055, 0.04), (1.0 - smoothstep(-1.6, -0.6, vW.y + nz.g * 0.6)) * 0.8);
  } else if (m == 9.0) { gloss = 0.4; alb *= 0.8 + 0.4 * nf.g; }
  else if (m == 10.0) { // heavy wool of a blanket or greatcoat
    vec4 wv = texture2D(uNoise, tuv * 11.0);
    alb *= 0.82 + 0.2 * nz.g + 0.16 * wv.a; gloss = 0.12; wrap = 0.4;
    n = normalize(n + (wv.gba - 0.5) * 0.12);
  }

  #ifdef CHARACTER
  float mud = 1.0 - smoothstep(uExtra.x - 0.2, uExtra.x + 0.25, vL.y + (nz.g - 0.5) * 0.5);
  mud = max(mud, smoothstep(0.6, 0.85, nz.r * 0.6 + nf.g * 0.5) * 0.45 * step(m, 0.5));
  alb = mix(alb, vec3(0.075, 0.058, 0.04), mud * 0.85);
  gloss = mix(gloss, 0.36, mud);
  #endif
  #ifdef INSTANCED
  alb *= vI.rgb;
  #endif
  gloss *= mix(0.5, 1.0, uWet);
  vec3 col = lightSurface(vW, n, v, alb, gloss, ao, wrap);
  #ifdef VIEWMODEL
  col *= 0.5; col += alb * (uSky * 0.5 + vec3(0.02));
  col = col / (1.0 + col * 0.8);
  #endif
  #ifdef CHARACTER
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += (uSky * 0.8 + uGlowCol * 0.3) * rim * rim * uExtra.w * ao * smoothstep(-0.2, 0.8, n.y + 0.3);
  col += vec3(0.5, 0.08, 0.04) * uExtra.y * rim;
  #endif
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}
`;

export function litMaterial(U, { defines = {}, side = THREE.FrontSide, extra } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...U, uTint: { value: new THREE.Color(1, 1, 1) }, uExtra: { value: extra ?? new THREE.Vector4(0.6, 0, 1, 0.5) } },
    vertexShader: VERT, fragmentShader: FRAG, defines, side,
  });
}

const DEPTH_V = /* glsl */`
#ifdef USE_SKINNING
#include <common>
#include <skinning_pars_vertex>
#endif
void main() {
  vec3 transformed = position;
  #ifdef USE_SKINNING
  #include <skinbase_vertex>
  #include <skinning_vertex>
  #endif
  vec4 w = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  w = instanceMatrix * w;
  #endif
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * w;
}`;
export const depthMaterial = () => new THREE.ShaderMaterial({ vertexShader: DEPTH_V, fragmentShader: 'void main(){gl_FragColor=vec4(1.0);}', side: THREE.DoubleSide });
