// Distant Los Angeles in one draw: stucco blocks, towers, hills, sea, the carpet of city lights and cheap palms.
// Lit by its own shader, independently of any room it is seen from. Used by backdrop.js and by moving scenery.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { G, avgColor } from './materials.js';
import { META } from './meta.js';
import { rng } from './flora.js';

export const K = { PLAIN: 0, HOUSE: 1, ROOF: 2, GROUND: 3, HILL: 4, SEA: 5, WALL: 6, TOWER: 7, SHOP: 8, CITY: 9, GLOW: 10, ROAD: 11, LEAF: 12, BRICK: 13, SAND: 14, SIGN: 15 };

// Beyond a kilometre depth is squeezed, so that far scenery is never cut by the camera's far plane.
// Only depth moves, so that varyings across long triangles stay true.
const SQUEEZE = `vec4 squeeze(vec4 mv){ vec4 p = projectionMatrix * mv; float d = -mv.z; if (d > 900.0) { float e = 900.0 + 500.0 * (1.0 - exp(-(d - 900.0) / 1500.0)); vec4 q = projectionMatrix * vec4(0.0, 0.0, -e, 1.0); p.z = q.z / q.w * p.w; } return p; }`;
const VERT = SQUEEZE + `attribute vec3 color; attribute vec3 aU; varying vec3 vW; varying vec3 vC; varying vec3 vN; varying vec3 vU; varying vec3 vL;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vL = position; vC = color; vN = mat3(modelMatrix) * normal; vU = aU; gl_Position = squeeze(viewMatrix * w); }`;

const FRAG = `uniform sampler2D tWall, tRoof, tGround, uNoise; uniform vec3 uHaze, uAvgW, uAvgR, uAvgG, uSun, uSunC, uAmbC, uZen; uniform float uNight, uTime, uFogD, uGlow, uLit; uniform vec4 uBeam; uniform vec3 uPool;
varying vec3 vW; varying vec3 vC; varying vec3 vN; varying vec3 vU; varying vec3 vL;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float det(sampler2D t, vec2 uv, vec3 avg){ vec3 w = vec3(0.3, 0.6, 0.1); return clamp(dot(texture2D(t, uv).rgb, w) / max(dot(avg, w), 0.01), 0.4, 1.8); }
float boxf(vec2 f, vec2 a, vec2 b, vec2 aa){ vec2 s = smoothstep(a - aa, a + aa, f) * (1.0 - smoothstep(b - aa, b + aa, f)); return s.x * s.y; }
vec3 lampc(float r){ return r < 0.55 ? vec3(1.0, 0.62, 0.3) : r < 0.8 ? vec3(1.0, 0.8, 0.55) : r < 0.93 ? vec3(0.75, 0.88, 1.0) : vec3(0.5, 0.6, 1.0); }
void main(){
  float kind = floor(vU.z + 0.5); vec2 uv = vU.xy; vec3 c = vC; vec3 N = normalize(vN);
  vec3 toE = cameraPosition - vW; float dist = length(toE); vec3 V = toE / dist;
  if (dot(N, V) < 0.0 && kind != 4.0) N = -N;
  vec2 aa = max(fwidth(uv), vec2(1e-4));
  float n1 = texture2D(uNoise, vL.xz * 0.011 + vL.y * 0.02).r, n2 = texture2D(uNoise, uv * 0.09 + vL.zx * 0.05).g;
  vec3 glow = vec3(0.0); float spec = 0.0; float fogK = 1.0; float wrap = 0.0;
  if (kind == 1.0 || kind == 6.0 || kind == 8.0 || kind == 13.0) {
    c *= mix(1.0, det(tWall, uv / 2.5, uAvgW), 0.7) * (0.88 + 0.24 * n2);
    c *= 0.72 + 0.28 * smoothstep(0.0, 2.5, uv.y);
    if (kind == 13.0) c *= 0.85 + 0.3 * h21(floor(uv / vec2(0.5, 0.2)) ) * (1.0 - smoothstep(0.1, 0.4, aa.y)) + 0.15 * smoothstep(0.1, 0.4, aa.y);
    if (kind != 6.0) {
      vec2 cell = kind == 1.0 ? vec2(3.4, 3.0) : kind == 13.0 ? vec2(4.0, 4.0) : vec2(4.0, 4.5);
      vec2 q = uv / cell, id = floor(q), f = fract(q), e = aa / cell;
      float far = smoothstep(0.12, 0.5, max(e.x, e.y));
      float r = h21(id + floor(vL.xz * 0.07) * 7.0), r2 = h21(id * 1.7 + 3.1);
      vec2 a = kind == 1.0 ? vec2(0.24, 0.32) : kind == 13.0 ? vec2(0.15, 0.3) : vec2(0.06, 0.1), b = kind == 1.0 ? vec2(0.76, 0.78) : kind == 13.0 ? vec2(0.85, 0.85) : vec2(0.94, 0.62);
      if (kind == 1.0 && r2 < 0.25) { a.x = 2.0; }
      float win = boxf(f, a, b, e), cover = (b.x - min(a.x, b.x)) * (b.y - a.y);
      float mull = kind == 1.0 ? step(abs(f.x - 0.5), 0.012) : step(fract(f.x * 4.0), 0.06) + step(fract(f.y * 4.0), kind == 13.0 ? 0.06 : 0.0);
      win *= 1.0 - clamp(mull, 0.0, 1.0) * 0.8;
      float frame = boxf(f, a - 0.025, b + 0.025, e) - boxf(f, a, b, e);
      c = mix(c, c * 1.15 + 0.03, frame * (1.0 - far));
      vec3 glass = mix(vec3(0.025, 0.03, 0.035), vec3(0.16, 0.14, 0.11), step(0.6, r2) * 0.6);
      float on = step(r, kind == 8.0 ? 0.75 : uLit * (kind == 13.0 ? 0.6 : 1.0));
      vec2 wq = (f - a) / max(b - a, vec2(0.01));
      // curtains at the sides, a blind part way down, the pool of a lamp inside
      float dress = kind == 8.0 ? 0.55 + 0.45 * h21(floor(uv * vec2(2.5, 1.6)) + id) : (0.35 + 0.65 * smoothstep(0.1, 0.3, min(wq.x, 1.0 - wq.x) + fract(r2 * 9.0) * 0.3)) * mix(1.0, 0.45, step(1.0 - fract(r * 31.0) * 0.6, wq.y));
      dress *= 0.55 + 0.6 * exp(-3.0 * length(wq - vec2(0.3 + 0.4 * fract(r2 * 5.0), 0.55)));
      vec3 lc = lampc(fract(r * 7.31)) * (0.25 + 0.75 * fract(r2 * 3.7)) * dress;
      if (kind == 8.0) {
        float band = boxf(f, vec2(0.1, 0.7), vec2(0.9, 0.9), e); float pick = h21(id + 11.0);
        vec3 sc = pick < 0.3 ? vec3(0.7, 0.12, 0.08) : pick < 0.55 ? vec3(0.1, 0.3, 0.6) : pick < 0.8 ? vec3(0.85, 0.6, 0.1) : vec3(0.1, 0.5, 0.35);
        float letters = step(0.45, h21(floor(vec2(f.x * 22.0, f.y * 30.0)) + id)) * boxf(f, vec2(0.18, 0.75), vec2(0.82, 0.85), e);
        vec3 sg = mix(vec3(0.8, 0.78, 0.72), sc, mix(letters, 0.4, far));
        c = mix(c, sg, band); glow += sg * band * on * 0.9;
        glass = mix(glass, vec3(0.2, 0.18, 0.15) * (0.5 + h21(floor(uv * vec2(3.0, 2.0)))), 0.6);
      }
      float w2 = mix(win, cover, far);
      c = mix(c, glass, w2); spec = w2 * 0.8;
      glow += mix(lc * win * on, lampc(0.3) * cover * uLit * 0.5, far) * 1.1;
    }
  } else if (kind == 7.0) { // curtain wall
    vec2 cell = vec2(1.8, 3.8), q = uv / cell, id = floor(q), f = fract(q), e = aa / cell;
    float far = smoothstep(0.25, 0.9, max(e.x, e.y));
    float win = mix(boxf(f, vec2(0.08, 0.25), vec2(0.92, 0.95), e), 0.6, far);
    float fl = h21(vec2(id.y, floor(vL.x * 0.02 + vL.z * 0.03)));
    float r = h21(vec2(floor(id.x / 3.0), id.y) + floor(vL.xz * 0.03));
    float on = step(r, 0.08 + 0.45 * step(0.6, fl)) * (0.4 + 0.6 * h21(id + 3.0));
    glow += mix(vec3(1.0, 0.85, 0.6), vec3(0.8, 0.9, 1.0), step(0.5, fract(fl * 5.0))) * mix(win * on, 0.6 * 0.16, far) * 0.8;
    c = mix(c, c * (0.3 + 0.2 * h21(id)), win); spec = win * 1.3;
  } else if (kind == 2.0) c *= mix(1.0, det(tRoof, uv / 3.0, uAvgR), 0.8) * (0.85 + 0.3 * n2);
  else if (kind == 3.0) c *= mix(1.0, det(tGround, vL.xz / 4.0, uAvgG), 0.6) * (0.75 + 0.5 * n1);
  else if (kind == 14.0) c *= mix(1.0, det(tGround, vL.xz / 5.0, uAvgG), 0.5) * (0.9 + 0.2 * n1);
  else if (kind == 4.0) { // dry hills mottled with chaparral
    vec2 p = vL.xz + vL.y * 0.7;
    float m = texture2D(uNoise, p * 0.004).r, m2 = texture2D(uNoise, p * 0.021).g, m3 = texture2D(uNoise, p * 0.09).b;
    float scrub = smoothstep(0.42, 0.62, m * 0.55 + m2 * 0.45 + (1.0 - N.y) * 0.25);
    c = mix(c, c * vec3(0.42, 0.5, 0.36), scrub * 0.85) * (0.8 + 0.4 * m3);
    // gully shading
    c *= 0.8 + 0.35 * texture2D(uNoise, vec2(atan(vL.z, vL.x) * 6.0, vL.y * 0.004)).r;
    vec2 g = floor(vL.xz / 9.0); float r = h21(g);
    float dots = step(0.93, r) * (1.0 - smoothstep(0.1, 0.35, length(fract(vL.xz / 9.0) - 0.5))) * step(0.5, m) * (1.0 - smoothstep(20.0, 90.0, uv.y));
    glow += lampc(fract(r * 91.0)) * dots * 2.5 * uLit * 2.0;
    fogK = 0.75;
  } else if (kind == 9.0) { // the basin seen from afar: blocks, boulevards and, at night, their lights
    vec2 p = mat2(0.94, 0.34, -0.34, 0.94) * vL.xz; vec2 fw = max(fwidth(p), vec2(1e-3));
    vec2 blk = vec2(110.0, 190.0); vec2 gq = abs(fract(p / blk) - 0.5) * blk; vec2 st = 1.0 - smoothstep(vec2(5.0), vec2(5.0) + fw, (0.5 * blk - gq));
    float street = max(st.x, st.y);
    vec2 lot = floor(p / 16.0); float r = h21(lot); float lod = smoothstep(4.0, 16.0, max(fw.x, fw.y));
    vec3 roofs = mix(vec3(0.32, 0.27, 0.22), vec3(0.42, 0.2, 0.12), step(0.7, r)); roofs = mix(roofs, vec3(0.1, 0.13, 0.06), step(r, 0.35));
    c = mix(mix(roofs, vec3(0.24, 0.22, 0.18), lod), vec3(0.16), street * (1.0 - lod)) * (0.8 + 0.4 * n1) * vC;
    // lights
    vec2 lp = p / 12.0; vec2 li = floor(lp); float lr = h21(li + 7.0); vec2 lf = fract(lp) - 0.5 - (vec2(h21(li + 1.0), h21(li + 2.0)) - 0.5) * 0.5;
    float px = max(fw.x, fw.y) / 12.0; float rad = max(0.12, px * 0.7);
    float d1 = (1.0 - smoothstep(rad * 0.3, rad, length(lf))) * min(1.0, 0.05 / (rad * rad) + 0.3);
    vec2 near = (0.5 * blk - gq); float onSt = 1.0 - step(9.0, min(near.x, near.y));
    float major = 1.0 - step(14.0, min(abs(fract(p.x / 880.0) - 0.5), abs(fract(p.y / 760.0) - 0.5)) * 800.0);
    float tw = 0.75 + 0.25 * sin(uTime * (1.0 + lr * 3.0) + lr * 100.0);
    vec3 lc = onSt > 0.5 ? vec3(1.0, 0.55, 0.18) : lampc(fract(lr * 13.0));
    float dens = 0.55 + 0.45 * texture2D(uNoise, p * 0.0007).r;
    vec3 L = lc * d1 * step(lr, (0.22 + 0.6 * onSt) * dens) * tw * 5.0;
    vec3 avgL = vec3(1.0, 0.6, 0.28) * (0.22 + 0.6 * major) * dens * (0.5 + 1.0 * h21(floor(p / max(40.0, exp2(floor(log2(max(fw.x, 1.0) * 3.0)))))));
    glow += mix(L + vec3(1.0, 0.6, 0.25) * major * 0.25, avgL, smoothstep(0.6, 2.5, px));
    fogK = 0.6;
  } else if (kind == 11.0) { // roadway, uv.x across in metres from the centre, uv.y along
    c *= mix(1.0, det(tGround, vL.xz / 4.0, uAvgG), 0.6) * (0.85 + 0.3 * n1);
    float e = min(aa.x, 0.5), keep = 1.0 - smoothstep(0.1, 0.5, aa.x); float mid = (1.0 - smoothstep(0.06, 0.06 + e, abs(abs(uv.x) - 0.14))) * keep;
    float dash = (1.0 - smoothstep(0.07, 0.07 + e, abs(abs(uv.x) - 3.7))) * step(fract(uv.y / 12.0), 0.3) * keep;
    c = mix(c, vec3(0.6, 0.4, 0.06), mid * 0.8); c = mix(c, vec3(0.6), dash * 0.7);
  } else if (kind == 12.0) { // foliage mass
    float m = texture2D(uNoise, vL.xy * 0.35 + vL.z * 0.21).g, m2 = texture2D(uNoise, vL.zy * 1.3 + vL.x).b;
    c *= 0.55 + 0.9 * m * (0.6 + 0.8 * m2); wrap = 0.4;
  } else if (kind == 15.0) { // backlit sign or shop glow
    glow += c * 1.6;
  }
  vec3 o;
  if (kind == 5.0) {
    vec2 p = vL.xz; float t = uTime;
    float w1 = texture2D(uNoise, p * vec2(0.02, 0.07) + vec2(0.0, t * 0.012)).r, w2 = texture2D(uNoise, p * vec2(0.09, 0.25) - vec2(t * 0.01, t * 0.02)).g;
    vec3 n = normalize(vec3((w2 - 0.5) * 0.25, 1.0, (w1 - 0.5) * 0.5 + (w2 - 0.5) * 0.3));
    float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);
    vec3 R = reflect(-V, n); R.y = abs(R.y);
    vec3 refl = mix(uHaze, uZen, pow(R.y, 0.5));
    float sd = max(dot(R, uSun), 0.0);
    o = c * (uAmbC + uSunC * 0.3) * (1.0 - fr) + refl * fr + uSunC * (pow(sd, 180.0) * 3.0 + pow(sd, 16.0) * 0.08);
    float shore = uv.y; // metres out from the waterline
    float surf = (1.0 - smoothstep(0.0, 26.0, shore)) * smoothstep(0.55, 0.9, sin(shore * 0.55 + t * 1.1 + w1 * 6.0) * 0.5 + 0.5 + (w2 - 0.5));
    surf = max(surf, 1.0 - smoothstep(0.0, 3.0 + w1 * 3.0, shore));
    o = mix(o, (uAmbC + uSunC * 0.5) * 0.8, surf * 0.75);
  } else if (kind == 10.0) {
    o = c * mix(0.25, 6.0, uNight) * uGlow + c * uAmbC * 0.3;
    fogK = 0.5;
  } else {
    float nl = max((dot(N, uSun) + wrap) / (1.0 + wrap), 0.0);
    vec3 amb = uAmbC * (0.65 + 0.35 * N.y) + uSunC * vec3(0.05, 0.04, 0.03) * (0.5 - 0.5 * N.y);
    o = c * (amb + uSunC * nl);
    if (spec > 0.0) { vec3 R = reflect(-V, N); float fr = 0.08 + 0.6 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
      o += mix(uHaze, uZen, clamp(R.y * 2.0 + 0.2, 0.0, 1.0)) * fr * spec * (kind == 7.0 ? 1.6 : 1.0) + uSunC * pow(max(dot(R, uSun), 0.0), 60.0) * spec * 2.0; }
    o += glow * uNight * uGlow;
    if (uBeam.w > 0.0) { // headlamps of the car this scenery streams past, and pools under its street lamps
      vec3 q = vW - uBeam.xyz; float ahead = -q.z;
      float cone = smoothstep(1.0, 6.0, ahead) * (1.0 - smoothstep(0.18, 0.5, abs(q.x) / max(ahead, 1.0))) * (1.0 - smoothstep(0.5, 3.0, q.y));
      o += c * vec3(1.0, 0.9, 0.72) * cone * uBeam.w * 60.0 / (30.0 + ahead * ahead * 0.12);
      if (uPool.y > 0.0) { float dz = mod(vL.z - uPool.z + uPool.y * 0.5, uPool.y) - uPool.y * 0.5; float dx = abs(vL.x - uPool.x);
        o += c * vec3(1.0, 0.55, 0.22) * uNight * 0.9 * exp(-(dz * dz + dx * dx * 0.25) / 60.0) * (1.0 - smoothstep(4.0, 9.0, vL.y)); }
    }
  }
  float f = 1.0 - exp(-dist / uFogD * fogK);
  float sd2 = pow(max(dot(-V, uSun), 0.0), 6.0);
  o = mix(o, uHaze + uSunC * sd2 * 0.08, min(kind == 10.0 || kind == 9.0 ? 0.8 : 0.93, f));
  gl_FragColor = vec4(o, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

// Light for scenery under a given look.
export function sceneryLight(L, sunDir, name) {
  const info = META.sky[L.sky] || META.sky.day, night = !!L.night, dusk = !night && !!L.lamps;
  const C = a => new THREE.Color(a[0], a[1], a[2]);
  if (night) {
    const warm = name === 'sodium' ? 1 : 0;
    return { sun: sunDir.clone(), sunC: C(L.sunCol).multiplyScalar(0.05 * L.sunI + 0.01), amb: new THREE.Color(0.022 + warm * 0.02, 0.026 + warm * 0.008, 0.04), haze: C(L.fogCol).multiplyScalar(0.75), zen: new THREE.Color(0.006, 0.009, 0.02), night: 1, fogD: 900 };
  }
  const haze = C(L.fogCol || info.hor), zen = C(info.zen).multiplyScalar(L.skyI);
  const k = L.far ?? 1;
  return { sun: sunDir.clone(), sunC: C(L.sunCol).multiplyScalar(L.sunI * 0.5 * k), amb: C(info.avg).lerp(new THREE.Color(0.55, 0.55, 0.55), 0.4).multiplyScalar(0.5 * L.env * (dusk ? 0.8 : 1) * k), haze, zen, night: L.farNight ?? (dusk ? 0.55 : 0), fogD: Math.min(1400, Math.max(260, 2.6 / Math.max(L.fog, 0.0015))) };
}

export async function sceneryMaterial(light, o = {}) {
  const gt = o.ground || 'tarmac';
  const [tW, tR, tG] = await Promise.all(['stucco', 'claytile', gt].map(t => tex(`tex/${t}.webp`, { repeat: true, max: 256 })));
  const avg = t => ({ value: new THREE.Color(...avgColor(t)) });
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: false, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { tWall: { value: tW }, tRoof: { value: tR }, tGround: { value: tG }, uNoise: G.uNoise, uTime: G.uTime, uAvgW: avg('stucco'), uAvgR: avg('claytile'), uAvgG: avg(gt),
      uHaze: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uAmbC: { value: new THREE.Color() },
      uNight: { value: 0 }, uFogD: { value: 800 }, uGlow: { value: o.glow ?? 1 }, uLit: { value: o.lit ?? 0.35 }, uBeam: { value: new THREE.Vector4() }, uPool: { value: new THREE.Vector3() } } });
  m.userData.light = l => setLight(m, l, o); setLight(m, light, o);
  return m;
}
function setLight(m, l, o) {
  const u = m.uniforms, k = o.gain ?? 1;
  u.uHaze.value.copy(l.haze).multiplyScalar(k); u.uZen.value.copy(l.zen).multiplyScalar(k); u.uSun.value.copy(l.sun); u.uSunC.value.copy(l.sunC).multiplyScalar(k); u.uAmbC.value.copy(l.amb).multiplyScalar(k);
  u.uNight.value = l.night; u.uFogD.value = l.fogD * (o.fog ?? 1);
}

// Soft points of light that keep a visible size at any distance.
export function sparkMaterial(light, scale = 400) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uNight: { value: light.night }, uTime: G.uTime, uScale: { value: scale }, uK: { value: 1 } },
    vertexShader: SQUEEZE + `attribute vec3 color; attribute float aS; uniform float uScale, uTime, uNight; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(-mv.z, 1.0); float s = aS * uScale / d;
        float tw = 0.85 + 0.15 * sin(uTime * 2.0 + position.x * 3.1 + position.z * 1.7);
        vC = color * uNight * tw * clamp(s / 2.5, 0.25, 1.0) * (1.0 - smoothstep(1500.0, 4000.0, d) * 0.6);
        gl_PointSize = clamp(s, 2.0, 48.0); gl_Position = squeeze(mv); }`,
    fragmentShader: `uniform float uK; varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = max(1.0 - r, 0.0); gl_FragColor = vec4(vC * (a * a * 0.6 + smoothstep(0.35, 0.0, r) * 2.5) * uK, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  m.userData.reactive = false; // points of light ride with the scenery they belong to
  return m;
}

export const STUCCO = ['#d8c8a8', '#cbb49a', '#b4c0b4', '#d4b4a0', '#b8c4c8', '#e2d6bc', '#c4b49a', '#dcc0a0'];
const CARS = ['#8a2a24', '#d8d4c8', '#2a3a5a', '#6a6e70', '#b0a080', '#3a5a48', '#1e1e22', '#7a6a50'];

export class Scenery {
  constructor(seed = 1) { this.p = []; this.c = []; this.n = []; this.u = []; this.R = rng(seed); this.C = new THREE.Color(); this.sp = []; this.sc = []; this.ss = []; this.T = null; }
  pick(a) { return a[(this.R() * a.length) | 0]; }
  rnd(a = 0, b = 1) { return a + (b - a) * this.R(); }
  // Run fn in a frame moved to (x, y, z) and turned by ry.
  at(x, y, z, ry, fn) { const o = this.T; const c = Math.cos(ry), s = Math.sin(ry); this.T = o ? (a, b, d) => o(x + a * c + d * s, y + b, z - a * s + d * c) : (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c]; fn(); this.T = o; }
  vert(p, n, u, v, k) { this.p.push(p[0], p[1], p[2]); this.c.push(this.C.r, this.C.g, this.C.b); this.n.push(n[0], n[1], n[2]); this.u.push(u, v, k); }
  quad(a, b, c, d, color, k = 0, uv = null) {
    if (this.T) { a = this.T(...a); b = this.T(...b); c = this.T(...c); d = this.T(...d); }
    if (color) this.C.set(color);
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    if (Math.abs(vx) + Math.abs(vy) + Math.abs(vz) < 1e-6 || Math.abs(ux) + Math.abs(uy) + Math.abs(uz) < 1e-6) { ux = c[0] - a[0]; uy = c[1] - a[1]; uz = c[2] - a[2]; if (Math.hypot(vx, vy, vz) < 1e-6) { vx = c[0] - b[0]; vy = c[1] - b[1]; vz = c[2] - b[2]; ux = b[0] - a[0]; uy = b[1] - a[1]; uz = b[2] - a[2]; } }
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; const n = [nx / l, ny / l, nz / l];
    const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const t = uv || [0, 0, w, 0, w, h, 0, h];
    this.vert(a, n, t[0], t[1], k); this.vert(b, n, t[2], t[3], k); this.vert(c, n, t[4], t[5], k);
    this.vert(a, n, t[0], t[1], k); this.vert(c, n, t[4], t[5], k); this.vert(d, n, t[6], t[7], k);
  }
  flat(x0, z0, x1, z1, y, color, k = K.GROUND) {
    const nx = Math.max(1, Math.min(12, Math.ceil((x1 - x0) / 400))), nz = Math.max(1, Math.min(12, Math.ceil((z1 - z0) / 400))), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + i * w, b = z0 + j * d; this.quad([a, y, b + d], [a + w, y, b + d], [a + w, y, b], [a, y, b], color, k); }
  }
  box(x, y, z, w, h, d, color, k = K.WALL, top = '#6e6a64', cell = null) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    const cw = cell || (k === K.HOUSE ? [3.4, 3] : k === K.SHOP ? [4, 4.5] : k === K.BRICK ? [4, 4] : null), u = cw ? Math.floor(this.R() * 20) * cw[0] : 0;
    const W = cw ? Math.max(1, Math.round(w / cw[0])) * cw[0] : w, D = cw ? Math.max(1, Math.round(d / cw[0])) * cw[0] : d, H = cw ? Math.max(1, Math.round(h / cw[1])) * cw[1] : h;
    const f = (a, b, L, o) => this.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], color, k, [u + o, 0, u + o + L, 0, u + o + L, H, u + o, H]);
    f([x0, z1], [x1, z1], W, 0); f([x1, z0], [x0, z0], W, W); f([x1, z1], [x1, z0], D, W * 2); f([x0, z0], [x0, z1], D, W * 2 + D);
    if (top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top, K.PLAIN);
  }
  hip(x, y, z, w, h, d, color) {
    const o = 0.4, x0 = x - w / 2 - o, x1 = x + w / 2 + o, z0 = z - d / 2 - o, z1 = z + d / 2 + o, r = Math.max(0, (w - d) / 2), s = Math.hypot(h, d / 2), y1 = y + h;
    const A = [x - r, y1, z], B = [x + r, y1, z], uv = [0, 0, w, 0, w / 2 + r, s, w / 2 - r, s], uv2 = [0, 0, d, 0, d / 2, s, d / 2, s];
    this.quad([x0, y, z1], [x1, y, z1], B, A, color, K.ROOF, uv); this.quad([x1, y, z0], [x0, y, z0], A, B, color, K.ROOF, uv);
    this.quad([x1, y, z1], [x1, y, z0], B, B, color, K.ROOF, uv2); this.quad([x0, y, z0], [x0, y, z1], A, A, color, K.ROOF, uv2);
  }
  cyl(x, y, z, r0, r1, h, color, k = K.WALL, seg = 8, cap = true) {
    for (let i = 0; i < seg; i++) {
      const a = -i / seg * 6.2832, b = -(i + 1) / seg * 6.2832, P = (t, r, yy) => [x + Math.cos(t) * r, yy, z + Math.sin(t) * r], s = 6.2832 * r0 / seg;
      this.quad(P(a, r0, y), P(b, r0, y), P(b, r1, y + h), P(a, r1, y + h), color, k, [i * s, 0, i * s + s, 0, i * s + s, h, i * s, h]);
      if (cap && r1 > 0.01) this.quad(P(a, r1, y + h), P(b, r1, y + h), [x, y + h, z], [x, y + h, z], '#5a5854', K.PLAIN);
    }
  }
  blob(x, y, z, rx, ry, color, seg = 6) {
    const ring = (j, i) => { const el = -1.2 + j / 3 * 2.77, a = i / seg * 6.2832 + j, q = 0.85 + 0.3 * (((i % seg) * 7 + j * 3 + ((x * 13) | 0)) % 5) / 5; return [x + Math.cos(a) * Math.cos(el) * rx * q, y + Math.sin(el) * ry, z + Math.sin(a) * Math.cos(el) * rx * q]; };
    this.C.set(color);
    for (let j = 0; j < 3; j++) for (let i = 0; i < seg; i++) {
      const P = [ring(j, i + 1), ring(j, i), ring(j + 1, i), ring(j + 1, i + 1)];
      for (const q of [0, 1, 2, 0, 2, 3]) { const p = P[q]; let n = [(p[0] - x) / rx, (p[1] - y) / ry + 0.3, (p[2] - z) / rx]; const l = Math.hypot(...n); this.vert(this.T ? this.T(...p) : p, n.map(v => v / l), 0, 0, K.LEAF); }
    }
  }
  spark(x, y, z, color = '#ffa850', s = 3, k = 1) { const p = this.T ? this.T(x, y, z) : [x, y, z]; this.C.set(color); this.sp.push(...p); this.sc.push(this.C.r * k, this.C.g * k, this.C.b * k); this.ss.push(s); }

  // ---- pieces
  house(x, y, z, ry = 0, w = 11, d = 9) {
    this.at(x, y, z, ry, () => {
      const wall = this.pick(STUCCO), two = this.R() < 0.2, h = two ? 6 : 3;
      this.box(0, 0, 0, w, h, d, wall, K.HOUSE, null);
      this.hip(0, h, 0, w, d * 0.2, d, this.R() < 0.5 ? this.pick(['#a85a3c', '#9a5038', '#b06a48']) : this.pick(['#6a625a', '#7a6a5a', '#5a5654']));
      if (this.R() < 0.5) this.spark(w * 0.2, 2.2, d / 2 + 0.3, '#ffc080', 1.6, 0.8);
    });
  }
  shop(x, y, z, ry, w, d = 14, h = 4.5) {
    this.at(x, y, z, ry, () => {
      const wall = this.pick(STUCCO); this.box(0, 0, 0, w, h, d, wall, K.WALL, '#77736c');
      const n = Math.max(1, Math.round(w / 4)) * 4, u = Math.floor(this.R() * 30) * 4;
      this.quad([-w / 2, 0, d / 2 + 0.05], [w / 2, 0, d / 2 + 0.05], [w / 2, 4.5, d / 2 + 0.05], [-w / 2, 4.5, d / 2 + 0.05], wall, K.SHOP, [u, 0, u + n, 0, u + n, 4.5, u, 4.5]);
      if (h > 6) this.quad([-w / 2, 4.5, d / 2 + 0.05], [w / 2, 4.5, d / 2 + 0.05], [w / 2, h, d / 2 + 0.05], [-w / 2, h, d / 2 + 0.05], wall, K.HOUSE, [u, 0, u + n, 0, u + n, h - 4.5, u, h - 4.5]);
      this.box(0, 3, d / 2 + 0.7, w, 0.25, 1.4, this.pick(['#8a4a3a', '#c8c0b0', '#4a6a7a']), K.PLAIN, '#8a847a');
      this.box(this.rnd(-w / 3, w / 3), h, 0, 1.6, 1, 1.2, '#9a9a98', K.PLAIN);
    });
  }
  flats(x, y, z, ry, w = 18, d = 14, floors = 3) {
    this.at(x, y, z, ry, () => { const wall = this.pick(STUCCO); this.box(0, 0, 0, w, floors * 3, d, wall, K.HOUSE);
      this.box(0, floors * 3, 0, w + 0.6, 0.4, d + 0.6, '#cfc8b8', K.PLAIN, '#77736c');
      for (let f = 1; f < floors; f++) for (let i = -1; i <= 1; i += 2) this.box(i * w / 4, f * 3, d / 2 + 0.6, 3, 1, 1.2, wall, K.PLAIN, '#555'); });
  }
  works(x, y, z, ry, w = 26, d = 22, h = 10) {
    this.at(x, y, z, ry, () => { const brick = this.R() < 0.6; this.box(0, 0, 0, w, h, d, brick ? this.pick(['#8a5a48', '#7a5040', '#9a6a50']) : '#a8a49a', K.BRICK, '#5e5a56');
      if (this.R() < 0.3) { this.cyl(w / 4, h + 3, 0, 2.4, 2.4, 4, '#6a5440', K.WALL, 8, false); this.cyl(w / 4, h + 7, 0, 2.6, 0, 1.6, '#444444', K.PLAIN, 8); for (const [a, b] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) this.box(w / 4 + a, h, b, 0.2, 3, 0.2, '#222', K.PLAIN, null); } });
  }
  tower(x, y, z, w, h, ry = 0) {
    this.at(x, y, z, ry, () => {
      const c = this.pick(['#5a6470', '#7a7468', '#3e4650', '#8a8478', '#4e5a60', '#6a5e54']), t = this.R();
      if (t < 0.25) { this.cyl(0, 0, 0, w / 2, w / 2, h, c, K.TOWER, 14); this.cyl(0, h, 0, w / 2, w * 0.3, h * 0.06, c, K.WALL, 14); this.cyl(0, h * 1.0, 0, w * 0.51, w * 0.5, 1.5, '#ffe8c0', K.SIGN, 14, false); }
      else if (t < 0.6) { this.box(0, 0, 0, w, h * 0.65, w, c, K.TOWER); this.box(0, h * 0.65, 0, w * 0.75, h * 0.22, w * 0.75, c, K.TOWER); this.box(0, h * 0.87, 0, w * 0.5, h * 0.13, w * 0.5, c, K.TOWER); this.cyl(0, h, 0, w * 0.3, 0, w * 0.5, c, K.WALL, 4); }
      else { this.box(0, 0, 0, w, h, w * 0.7, c, K.TOWER); this.box(0, h, 0, w * 0.4, 5, w * 0.3, c, K.WALL); }
      if (h > 70) this.spark(0, h + 8, 0, '#ff2010', 5, 1.5);
    });
  }
  skyline(x, y, z, n = 16, spread = 150, hmax = 220) {
    for (let i = 0; i < n; i++) { const a = this.R() * 6.283, d = spread * Math.sqrt(this.R()); this.tower(x + Math.cos(a) * d, y, z + Math.sin(a) * d, this.rnd(26, 42), hmax * (0.3 + 0.7 * (1 - d / spread) * this.rnd(0.6, 1)), 0.6); }
  }
  palm(x, y, z, h = 18) {
    const lx = this.rnd(-0.8, 0.8), lz = this.rnd(-0.8, 0.8), tx = x + lx, tz = z + lz, ty = y + h;
    for (let i = 0; i < 3; i++) { const a = i * 2.094, b = a + 2.094, r = 0.24; this.quad([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], [tx + Math.cos(b) * r * 0.7, ty, tz + Math.sin(b) * r * 0.7], [tx + Math.cos(a) * r * 0.7, ty, tz + Math.sin(a) * r * 0.7], '#6e6254', K.PLAIN); }
    this.cyl(tx, ty - 1.6, tz, 0.3, 0.75, 1.6, '#5e4c36', K.LEAF, 5, false);
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, el = 1.0 - (i / n) * 1.7, dx = Math.cos(a), dz = Math.sin(a), L = 2.5, ce = Math.cos(el), se = Math.sin(el);
      const m = [tx + dx * ce * L * 0.55, ty + se * L * 0.55 + 0.3, tz + dz * ce * L * 0.55], e = [tx + dx * (ce * L + 0.3), ty + se * L - 0.5, tz + dz * (ce * L + 0.3)];
      const s = 0.75; this.C.set(i % 2 ? '#4a5e2a' : '#56682e');
      const P = [[tx, ty, tz], [m[0] - dz * s, m[1], m[2] + dx * s], e, [m[0] + dz * s, m[1], m[2] - dx * s]], nn = [dx * 0.6, 0.8, dz * 0.6];
      for (const q of [0, 1, 2, 0, 2, 3]) this.vert(this.T ? this.T(...P[q]) : P[q], nn, 0, 0, K.LEAF);
    }
  }
  tree(x, y, z, s = 1, color) {
    const c = color || this.pick(['#3a4a24', '#44522a', '#34441f', '#4c5a30']);
    this.box(x, y, z, 0.4 * s, 3 * s, 0.4 * s, '#4a4034', K.PLAIN, null);
    this.blob(x, y + 4.6 * s, z, 3.4 * s, 2.8 * s, c); this.blob(x + 1.6 * s, y + 3.8 * s, z + 0.8 * s, 2.3 * s, 2 * s, c, 5);
  }
  pole(x, y, z, ry = 0, h = 11) { this.at(x, y, z, ry, () => { this.box(0, 0, 0, 0.28, h, 0.28, '#4e4034', K.PLAIN, null); this.box(0, h - 0.8, 0, 2.6, 0.14, 0.14, '#4e4034', K.PLAIN); this.box(0, h - 1.9, 0, 2.2, 0.14, 0.14, '#4e4034', K.PLAIN); }); }
  wire(a, b, sag = 0.8, n = 6) {
    for (let i = 0; i < n; i++) { const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t], p = P(i / n), q = P((i + 1) / n);
      this.quad(p, q, [q[0], q[1] + 0.05, q[2]], [p[0], p[1] + 0.05, p[2]], '#151515', K.PLAIN); }
  }
  lamp(x, y, z, ry = 0, h = 8, color = '#ffa850') {
    this.at(x, y, z, ry, () => { this.box(0, 0, 0, 0.2, h, 0.2, '#7a7c7c', K.PLAIN, null); this.box(0, h - 0.1, 1.1, 0.12, 0.12, 2.2, '#7a7c7c', K.PLAIN); this.box(0, h - 0.25, 2.3, 0.4, 0.2, 0.8, color, K.GLOW, '#777'); this.spark(0, h - 0.4, 2.3, color, 5, 1); });
  }
  car(x, y, z, ry = 0, color, lights = false) {
    const c = color || this.pick(CARS);
    this.at(x, y, z, ry, () => {
      this.box(0, 0.25, 0, 1.85, 0.65, 4.7, c, K.PLAIN, c); this.box(0, 0, 1.4, 1.7, 0.5, 0.7, '#151515', K.PLAIN, null); this.box(0, 0, -1.4, 1.7, 0.5, 0.7, '#151515', K.PLAIN, null);
      const g = '#1c2228', y0 = 0.9, y1 = 1.4;
      this.quad([-0.8, y0, 0.9], [0.8, y0, 0.9], [0.68, y1, 0.3], [-0.68, y1, 0.3], g); this.quad([0.8, y0, -1.5], [-0.8, y0, -1.5], [-0.68, y1, -1.0], [0.68, y1, -1.0], g);
      this.quad([0.8, y0, 0.9], [0.8, y0, -1.5], [0.68, y1, -1.0], [0.68, y1, 0.3], g); this.quad([-0.8, y0, -1.5], [-0.8, y0, 0.9], [-0.68, y1, 0.3], [-0.68, y1, -1.0], g);
      this.flat(-0.68, -1.0, 0.68, 0.3, y1, c, K.PLAIN);
      if (lights) for (const s of [-0.65, 0.65]) { this.box(s, 0.6, -2.36, 0.4, 0.15, 0.04, '#ff1808', K.GLOW, null); this.box(s, 0.6, 2.36, 0.35, 0.15, 0.04, '#fff0d0', K.GLOW, null); this.spark(s, 0.68, -2.45, '#ff2010', 1.3, 0.8); this.spark(s, 0.68, 2.45, '#fff0d0', 2.2, 1); }
    });
  }
  billboard(x, y, z, ry) {
    this.at(x, y, z, ry, () => { this.box(0, 0, 0, 0.7, 9, 0.7, '#444a48', K.PLAIN, null); this.box(0, 8, 0, 13, 4.2, 0.5, '#3a3e3c', K.PLAIN);
      const c = this.pick(['#c8402e', '#e8c040', '#3a7a9a', '#e8e0d0', '#d86a8a']); this.quad([-6.3, 8.2, 0.3], [6.3, 8.2, 0.3], [6.3, 12, 0.3], [-6.3, 12, 0.3], new THREE.Color(c).multiplyScalar(0.45), K.SIGN);
      this.quad([-4.5, 9.6, 0.35], [3, 9.6, 0.35], [3, 10.8, 0.35], [-4.5, 10.8, 0.35], '#f0f0f0', K.WALL); });
  }
  // A ring of ridged hills. mask(angle) scales their height around the compass.
  hills(cx, y, cz, r0, r1, amp, color, mask = () => 1, seg = 128, rows = 7, seed = 0) {
    const nz = (a, f, s) => Math.sin(a * f + s + seed) * 0.5 + 0.5;
    const H = (a, t) => { const ridge = 1 - Math.abs(Math.sin(a * 5 + seed + t * 1.5) ), ridge2 = 1 - Math.abs(Math.sin(a * 13 + 2 + t * 3 + seed)), ridge3 = Math.sin(a * 31 + t * 7) * 0.5 + 0.5;
      const prof = Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) * (1 - Math.max(0, t - 0.8) * 1.5);
      return amp * mask(a) * prof * (0.35 + 0.45 * nz(a, 3, 1) + 0.35 * ridge * nz(a, 2, 4) + 0.22 * ridge2 + 0.07 * ridge3); };
    const P = (i, j) => { const a = (i % seg) / seg * Math.PI * 2, t = j / rows, r = r0 + (r1 - r0) * t; return [cx + Math.cos(a) * r, y + (j ? H(a, t) : -4), cz + Math.sin(a) * r]; };
    const G2 = []; for (let j = 0; j <= rows; j++) { G2.push([]); for (let i = 0; i < seg; i++) G2[j].push(P(i, j)); }
    const nrm = (i, j) => { const a = G2[j][(i + 1) % seg], b = G2[j][(i + seg - 1) % seg], c = G2[Math.min(rows, j + 1)][i], d = G2[Math.max(0, j - 1)][i];
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]]; let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (n[1] < 0) n = n.map(q => -q); const l = Math.hypot(...n) || 1; return n.map(q => q / l); };
    this.C.set(color);
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
      const i1 = (i + 1) % seg; if (mask(i / seg * 6.2832) <= 0.001 && mask((i + 1) / seg * 6.2832) <= 0.001) continue;
      for (const [a, b] of [[i, j], [i1, j], [i1, j + 1], [i, j], [i1, j + 1], [i, j + 1]]) { const p = G2[b][a]; this.vert(p, nrm(a, b), a, p[1] - y, K.HILL); }
    }
    return (a, t) => y + H(a, t);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 3)); g.computeBoundingSphere(); return g;
  }
  sparks(mat) {
    if (!this.sp.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.sp, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.sc, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.ss, 1));
    const p = new THREE.Points(g, mat); p.frustumCulled = false; p.renderOrder = 3; p.userData.own = true; return p;
  }
  mesh(mat) { const m = new THREE.Mesh(this.geometry(), mat); m.userData.own = true; return m; }
}
