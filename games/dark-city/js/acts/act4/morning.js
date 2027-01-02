// Sky and sea around the pier: deep blue overhead, cloud edged with rose, and teal water full of glints.
// Both are painted by hand so that the first morning keeps the colours of the film on every tier.
import * as assets from '../../core/assets.js';
import { rng } from '../../core/util.js';
import { THREE, own } from './build.js';
import { noiseTex, shader } from './shaders.js';

// Colours are linear light before exposure. `turn` slides the cloud map round the horizon.
export const MORNING = {
  top: [0.06, 0.24, 1.35], mid: [0.14, 0.5, 1.5], hor: [0.32, 0.58, 0.95], glow: [0.22, 0.14, 0.07],
  shade: [0.26, 0.32, 0.42], edge: [1.05, 0.42, 0.3], core: [1.1, 0.7, 0.52],
  near: [0.035, 0.18, 0.155], far: [0.055, 0.16, 0.21], shoal: [0.1, 0.36, 0.29], glint: [1.0, 0.76, 0.46], foam: [0.85, 0.85, 0.82],
  k: [0.36, 1.0, 1.0, 0.0], // mirror, glints, spread of glints, sun disc
  turn: -0.04,
};
export const EVENING = {
  top: [0.07, 0.11, 0.17], mid: [0.2, 0.22, 0.25], hor: [0.42, 0.3, 0.22], glow: [0.9, 0.42, 0.14],
  shade: [0.13, 0.12, 0.14], edge: [0.75, 0.26, 0.11], core: [1.15, 0.58, 0.26],
  near: [0.02, 0.04, 0.045], far: [0.04, 0.055, 0.065], shoal: [0.05, 0.07, 0.06], glint: [1.0, 0.62, 0.28], foam: [0.3, 0.26, 0.24],
  k: [0.4, 0.9, 0.1, 1.0],
  turn: 0.55,
};

const U = v => ({ value: v });
const V3 = a => new THREE.Vector3(...a);
export const sunDir = ([el, az]) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]; };

const SKY = `
uniform sampler2D tCloud; uniform vec3 uTop, uMid, uHor, uGlow, uShade, uEdge, uCore, uSun; uniform vec4 uK; uniform float uTurn, uGain;
vec3 clearSky(vec3 d){
  float h = max(d.y, 0.0);
  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.12, h));
  c = mix(c, uTop, smoothstep(0.1, 0.6, h));
  float s = max(dot(d, uSun), 0.0);
  float az = max(dot(normalize(d.xz + 1e-5), normalize(uSun.xz + 1e-5)), 0.0);
  return c + uGlow * (pow(s, 8.0) * 0.6 + pow(s, 60.0) * 1.0 + az * az * exp(-h * 10.0) * 0.35);
}
vec3 skyAt(vec3 d){
  vec3 c = clearSky(d);
  float el = asin(clamp(d.y, 0.0, 1.0)) / 1.5707963;
  // the map's lowest few degrees hold no cloud, so it is drawn down to the horizon
  vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5 + uTurn, 0.06 + el * 0.93);
  vec3 t = textureLod(tCloud, uv, 0.0).rgb;
  float s = max(dot(d, uSun), 0.0);
  float k = clamp(t.g * 0.8 + t.b * 0.45 - 0.12, 0.0, 1.0);
  vec3 cl = mix(uShade * (0.8 + 0.5 * t.g), uEdge, smoothstep(0.3, 0.72, k));
  cl = mix(cl, uCore, smoothstep(0.68, 1.0, k) * 0.75);
  cl += uGlow * (pow(s, 8.0) * (0.3 + t.b) * 0.6);
  cl = mix(cl, c, (1.0 - smoothstep(0.0, 0.1, d.y)) * 0.4);
  return mix(c, cl, t.r * 0.93 * smoothstep(0.004, 0.03, d.y));
}`;

// A tile of short wind waves: slope in rg, height in b, and in a a finer field of facets for glints.
function waveTex(c, N) {
  const r = rng(12), M = N * N, H = new Float32Array(M), X = new Float32Array(M), Z = new Float32Array(M), S = new Float32Array(M);
  const cs = new Float32Array(1024); for (let i = 0; i < 1024; i++) cs[i] = Math.sin(i / 1024 * Math.PI * 2);
  const st = 1024 / N;
  const wave = (f, a, amp, fine) => {
    const kx = Math.round(Math.cos(a) * f), kz = Math.round(Math.sin(a) * f), ph = ((r() * 1024) | 0) + 1048576;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const p = (kx * x + kz * y) * st + ph, s = cs[p & 1023];
      if (fine) { S[i] += s * amp; continue; }
      const q = 0.5 + 0.5 * s, g = cs[(p + 256) & 1023] * q * amp; // peaked crests
      H[i] += q * q * amp; X[i] += g * kx; Z[i] += g * kz;
    }
  };
  for (let w = 0; w < 32; w++) { const f = 3 + (w / 32) ** 1.4 * 26; wave(f, (r() - 0.5) * 2.8 + (w % 6 === 5 ? 1.6 : 0), 1 / f ** 1.1); }
  for (let w = 0; w < 14; w++) wave(10 + r() * 14, r() * 6.283, 0.6 + r() * 0.6, true);
  const stat = A => { let m = 0, v = 0; for (let i = 0; i < M; i++) m += A[i]; m /= M; for (let i = 0; i < M; i++) v += (A[i] - m) ** 2; return [m, Math.sqrt(v / M)]; };
  const [hm, hs] = stat(H), [sm, ssd] = stat(S), k = 0.2 / Math.sqrt((stat(X)[1] ** 2 + stat(Z)[1] ** 2) / 2);
  const d = new Uint8Array(M * 4), b = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let i = 0; i < M; i++) { d[i * 4] = b(0.5 + X[i] * k); d[i * 4 + 1] = b(0.5 + Z[i] * k); d[i * 4 + 2] = b(0.5 + (H[i] - hm) / hs * 0.2); d[i * 4 + 3] = b(0.5 + (S[i] - sm) / ssd * 0.2); }
  const t = own(c, new THREE.DataTexture(d, N, N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function disc(rings, segs, far) {
  const P = [0, 0, 0], I = [];
  for (let i = 1; i <= rings; i++) {
    const t = i / rings, R = 2 + 60 * t * t + (far - 62) * t ** 6;
    for (let j = 0; j < segs; j++) { const a = j / segs * Math.PI * 2; P.push(Math.cos(a) * R, 0, Math.sin(a) * R); }
  }
  for (let j = 0; j < segs; j++) I.push(0, 1 + (j + 1) % segs, 1 + j);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < segs; j++) { const a = 1 + i * segs + j, b = 1 + i * segs + (j + 1) % segs; I.push(a, b, a + segs, b, b + segs, a + segs); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g;
}

// Swell rolling in toward the wall: [dir x, dir z, wavenumber, amplitude].
const SWELL = `
vec3 swell(vec2 p){ // height, slope x, slope z
  vec3 o = vec3(0.0);
  vec4 W[4]; W[0] = vec4(0.28, 0.96, 0.21, 0.16); W[1] = vec4(-0.45, 0.89, 0.37, 0.1); W[2] = vec4(0.8, 0.6, 0.61, 0.06); W[3] = vec4(-0.1, 0.995, 1.05, 0.035);
  for (int i = 0; i < 4; i++) { float k = W[i].z, th = dot(W[i].xy, p) * k - uT * sqrt(9.81 * k) * 0.8 + float(i) * 1.7; o.x += sin(th) * W[i].w; o.yz += W[i].xy * cos(th) * k * W[i].w; }
  return o;
}`;

// o.level: height of the sea. o.shore: z of the waterline at x = 0, bowing back by x*x/o.bow. o.deck: GLSL body of float deck(vec2 p), cover overhead.
export async function morning(c, o = {}) {
  const level = c.R.q?.level ?? 2, lo = level < 2;
  let cloud;
  try { cloud = await assets.texture('act4/clouds.webp', { srgb: false, mips: false, max: lo ? 1024 : 2048 }); own(c, { dispose: () => assets.release(cloud) }); }
  catch (e) { console.warn('act4', e.message); cloud = own(c, new THREE.DataTexture(new Uint8Array([0, 128, 128, 255]), 1, 1)); cloud.needsUpdate = true; }
  cloud.wrapS = THREE.RepeatWrapping; cloud.wrapT = THREE.ClampToEdgeWrapping;

  const u = { tCloud: U(cloud), uSun: U(V3(sunDir(o.sun || [18, 140]))), uK: U(new THREE.Vector4()), uTurn: U(0), uGain: U(c.R.post ? 1 : 0.8), uT: U(0), tWave: U(waveTex(c, lo ? 128 : 256)), tN: U(noiseTex(c)) };
  const names = ['top', 'mid', 'hor', 'glow', 'shade', 'edge', 'core', 'near', 'far', 'shoal', 'glint', 'foam'], key = n => 'u' + n[0].toUpperCase() + n.slice(1);
  for (const n of names) u[key(n)] = U(new THREE.Vector3());
  const set = (P, sun) => { for (const n of names) u[key(n)].value.set(...P[n]); u.uK.value.set(...P.k); u.uTurn.value = P.turn; if (sun) u.uSun.value.set(...sunDir(sun)); };
  set(MORNING);

  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), shader(c, { uniforms: u, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${SKY} uniform vec3 uFar; varying vec3 vD;
    void main(){
      vec3 d = normalize(vD); vec3 c = skyAt(d);
      float s = max(dot(d, uSun), 0.0);
      c += uGlow * (smoothstep(0.9993, 0.9997, s) * 14.0 + pow(s, 300.0) * 2.0) * uK.w;
      c = mix(c, uFar * 1.5, smoothstep(0.0, 0.03, -d.y));
      gl_FragColor = vec4(c * uGain, 1.0);
    }` }));
  sky.renderOrder = 1001;

  const Y = o.level ?? -3, f = v => v.toFixed(3);
  const OFF = `float off(vec2 p){ return ${f(o.shore ?? 0)} + p.x * p.x / ${f(o.bow ?? 1400)} - p.y; }`;
  const sea = new THREE.Mesh(disc(level === 0 ? 6 : lo ? 28 : 56, level === 0 ? 32 : lo ? 64 : 112, 2800), shader(c, { uniforms: u, defines: level === 0 ? { MIN: 1 } : lo ? { LO: 1 } : {},
    vertexShader: `uniform float uT; varying vec3 vW; ${SWELL} ${OFF}
    void main(){
      vec2 p = position.xz + floor(cameraPosition.xz); float r = length(position.xz);
      float a = (1.0 - smoothstep(60.0, 220.0, r)) * smoothstep(0.0, 25.0, off(p));
      vW = vec3(p.x, ${f(Y)} ${level === 0 ? '' : '+ swell(p).x * a'}, p.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    }`,
    fragmentShader: `${SKY}
    uniform sampler2D tWave, tN; uniform vec3 uNear, uFar, uShoal, uGlint, uFoam; uniform float uT; varying vec3 vW;
    ${SWELL} ${OFF}
    float deck(vec2 p){ ${o.deck || 'return 0.0;'} }
    // Chop and facets at one scale: slope xy, height, facet. Values are in deviations about zero.
    vec4 chop(vec2 p, float s, vec2 dx, vec2 dy){
      vec2 q = p / s; dx /= s; dy /= s;
      vec4 a = textureGrad(tWave, q + vec2(0.011, -0.023) * uT, dx, dy) - 0.5;
      vec4 b = textureGrad(tWave, vec2(q.y, -q.x) * 1.31 + vec2(-0.019, 0.014) * uT + 0.37, vec2(dx.y, -dx.x) * 1.31, vec2(dy.y, -dy.x) * 1.31) - 0.5;
      return vec4(a.x - b.y, a.y + b.x, a.z + b.z, a.w + b.w) * 3.5;
    }
    void main(){
      vec2 p = vW.xz; vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
      vec2 dx = dFdx(p), dy = dFdy(p);
      float shore = off(p);
      float far = 1.0 - exp(-dist / 220.0);
      vec3 sw = swell(p);
      vec3 a = texture2D(tWave, p * 0.05 + vec2(0.004, -0.014) * uT).rgb - 0.5;
      vec3 b = texture2D(tWave, vec2(p.y, -p.x) * 0.14 + vec2(0.02, 0.013) * uT).rgb - 0.5;
      vec2 sl = a.xy * 1.2 + vec2(-b.y, b.x);
      float crest = (a.z + b.z) * 3.5;
      #ifndef MIN
      vec3 e = texture2D(tWave, p * 0.014 + vec2(-0.002, -0.006) * uT).rgb - 0.5;
      sl += e.xy; crest = crest * 0.8 + e.z * 3.0;
      #endif
      float gust = texture2D(tN, p * 0.003 + uT * 0.002).r;

      // finer chop keeps pace with distance, so the water stays crisp out to the horizon
      float fp = max(sqrt(length(dx) * length(dy)), 1e-3);
      float lod = max(log2(fp * 60.0 / 4.0), 0.0), l0 = floor(lod), lf = lod - l0, s0 = 4.0 * exp2(l0);
      vec4 ch = chop(p, s0, dx, dy);
      #ifndef MIN
      ch = mix(ch, chop(p, s0 * 2.0, dx, dy), lf) / sqrt(lf * lf + (1.0 - lf) * (1.0 - lf));
      #endif
      sl = (sl * (0.8 + 0.4 * gust) + sw.yz * 2.5) * 0.6 + ch.xy * 0.09;
      sl *= mix(0.6, 1.0, uK.z);
      vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y));

      // shade under the deck
      vec2 up = p + uSun.xz / max(uSun.y, 0.1) * ${f(-Y)} + sl * 2.0;
      float lit = 1.0 - deck(up) * 0.65, open = 1.0 - deck(p) * 0.4;

      // body of the water
      vec3 body = mix(uNear, uFar, smoothstep(0.0, 0.8, far));
      body = mix(body, uShoal, 1.0 - smoothstep(2.0, 40.0, shore));
      float face = dot(sl, normalize(uSun.xz));
      float relief = clamp(1.0 + crest * 0.16 + ch.z * 0.14 - face * 1.1, 0.5, 1.7);
      body *= relief * (0.9 + 0.2 * gust) * (0.6 + 0.4 * lit) * open;
      float thru = pow(max(dot(-V, normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0), 3.0);
      body += uShoal * (0.2 + thru) * smoothstep(0.6, 2.2, crest + sw.x * 4.0) * 0.3 * lit;

      // sky in the water
      vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.03; R = normalize(R);
      float nv = max(dot(N, V), 0.0), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
      vec3 refl = clearSky(normalize(vec3(R.x, R.y + 0.08, R.z)));
      refl = mix(refl, refl * vec3(0.75, 1.05, 0.75), uK.z);
      vec3 c = mix(body, refl * open, min(F, 0.75) * uK.x + 0.02);

      // glints gather on the crests, thickest toward the sun
      vec3 R0 = reflect(-V, vec3(0.0, 1.0, 0.0));
      vec3 G = normalize(vec3(uSun.x, mix(uSun.y, R0.y, 0.7), uSun.z));
      float lobe = pow(max(dot(R0, G), 0.0), mix(80.0, 3.0, uK.z));
      float dens = clamp(lobe + uK.z * 0.2 * (0.4 + gust), 0.0, 1.0);
      float th = mix(3.0, 1.5, sqrt(dens)) - crest * 0.45 - sw.x * 1.5;
      float g = smoothstep(th, th + 0.5, ch.w) * smoothstep(0.0, 0.08, dens);
      g *= 1.0 - smoothstep(800.0, 2000.0, dist);
      float sd = max(dot(R, uSun), 0.0);
      float sheen = pow(sd, 200.0) * 2.0 + pow(sd, 30.0) * 0.12 * (1.5 - uK.z);
      c += uGlint * (g * (3.0 + 4.0 * dens) + sheen) * uK.y * lit * lit;

      // surf along the beach
      float n = texture2D(tN, p * vec2(0.03, 0.06) + uT * 0.006).g, n2 = texture2D(tN, p * 0.21 - uT * 0.01).b;
      if (shore < 24.0) {
        float band = sin(shore * 0.6 - uT * 1.1 + n * 5.0 + p.x * 0.05);
        float foam = smoothstep(0.6, 1.0, band) * (1.0 - smoothstep(3.0, 20.0, shore)) * smoothstep(0.3, 0.6, n) + (1.0 - smoothstep(-1.0, 2.5 + n * 2.5, shore));
        foam = smoothstep(0.3, 0.9, foam * (0.4 + n2 * 0.9 + ch.z * 0.1)) * (1.0 - smoothstep(150.0, 500.0, dist));
        c = mix(c, uFoam * (0.5 + 0.5 * lit), foam * 0.75);
      }

      c = mix(c, clearSky(normalize(vec3(-V.x, 0.01, -V.z))), smoothstep(700.0, 2600.0, dist) * 0.45);
      gl_FragColor = vec4(c * uGain, 1.0);
    }` }));
  for (const m of [sky, sea]) { m.frustumCulled = false; m.userData.own = true; m.userData.noBake = true; m.userData.gfx = false; c.root.add(m); }
  sea.name = 'sea'; sky.name = 'morning';
  return { u, set, sky, sea, update(t) { u.uT.value = t; } };
}
