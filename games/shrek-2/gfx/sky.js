// Sky dome with sun, moon, stars and ray-marched clouds, and the lighting environment built from it and an HDRI.
import * as THREE from '../vendor/three.module.min.js';
import { U, GLSL_COMMON, GLSL_FOG, FSQ_VERT } from './shared.js';
import { HDRI } from './hdridata.js';
import { rng } from '../core/math.js';
import { luma } from './look.js';

const u = value => ({ value });
const c3 = () => u(new THREE.Color());

export function fullscreen() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g); mesh.frustumCulled = false;
  const cam = new THREE.Camera();
  return (r, mat, target) => { mesh.material = mat; r.setRenderTarget(target); r.render(mesh, cam); };
}

// Tileable 3D noise: R billowy base shape, G finer billows, B smooth variation.
function noise3D(N = 64) {
  const R = rng(11), data = new Uint8Array(N * N * N * 4), M = N ** 3;
  // Each feature point stamps its distance into the voxels around it.
  const worley = cells => {
    const pts = Float32Array.from({ length: cells ** 3 * 3 }, () => 0.1 + R() * 0.8), out = new Float32Array(M).fill(1), per = N / cells, mask = N - 1;
    const dxs = new Float32Array(2 * per + 1);
    for (let c = 0; c < cells ** 3; c++) {
      const px = (c % cells + pts[c * 3]) * per, py = (((c / cells) | 0) % cells + pts[c * 3 + 1]) * per, pz = (((c / (cells * cells)) | 0) + pts[c * 3 + 2]) * per;
      const x0 = Math.ceil(px - per), x1 = Math.floor(px + per), y0 = Math.ceil(py - per), y1 = Math.floor(py + per), z0 = Math.ceil(pz - per), z1 = Math.floor(pz + per), inv = 1 / (per * per);
      for (let x = x0; x <= x1; x++) dxs[x - x0] = (x - px) * (x - px) * inv;
      for (let z = z0; z <= z1; z++) {
        const dz = (z - pz) * (z - pz) * inv, oz = (z & mask) * N;
        for (let y = y0; y <= y1; y++) {
          const dyz = dz + (y - py) * (y - py) * inv; if (dyz >= 1) continue;
          const o = (oz + (y & mask)) * N;
          for (let x = x0; x <= x1; x++) { const d = dyz + dxs[x - x0], i = o + (x & mask); if (d < out[i]) out[i] = d; }
        }
      }
    }
    for (let i = 0; i < M; i++) out[i] = 1 - Math.sqrt(out[i]);
    return out;
  };
  const value = cells => {
    const g = Float32Array.from({ length: cells ** 3 }, () => R()), out = new Float32Array(M), per = N / cells;
    const w = Float32Array.from({ length: per }, (_, i) => { const t = i / per; return t * t * (3 - 2 * t); });
    const at = (x, y, z) => g[((z % cells) * cells + (y % cells)) * cells + (x % cells)];
    for (let c = 0; c < cells; c++) for (let b = 0; b < cells; b++) for (let a = 0; a < cells; a++) {
      const p000 = at(a, b, c), p100 = at(a + 1, b, c), p010 = at(a, b + 1, c), p110 = at(a + 1, b + 1, c), p001 = at(a, b, c + 1), p101 = at(a + 1, b, c + 1), p011 = at(a, b + 1, c + 1), p111 = at(a + 1, b + 1, c + 1);
      for (let z = 0; z < per; z++) {
        const tz = w[z], q00 = p000 + (p001 - p000) * tz, q10 = p100 + (p101 - p100) * tz, q01 = p010 + (p011 - p010) * tz, q11 = p110 + (p111 - p110) * tz;
        for (let y = 0; y < per; y++) {
          const ty = w[y], l = q00 + (q01 - q00) * ty, r = q10 + (q11 - q10) * ty - l, o = ((c * per + z) * N + b * per + y) * N + a * per;
          for (let x = 0; x < per; x++) out[o + x] = l + r * w[x];
        }
      }
    }
    return out;
  };
  const w1 = worley(4), w2 = worley(8), w3 = worley(16), v1 = value(4), v2 = value(8), v3 = value(16);
  const a = new Float32Array(M), b = new Float32Array(M), c = new Float32Array(M);
  for (let i = 0; i < M; i++) { a[i] = w1[i] * 0.55 + w2[i] * 0.3 + w3[i] * 0.15 + (v1[i] - 0.5) * 0.35; b[i] = w2[i] * 0.55 + w3[i] * 0.45; c[i] = v1[i] * 0.5 + v2[i] * 0.3 + v3[i] * 0.2; }
  [a, b, c].forEach((f, k) => {
    let mean = 0, sq = 0; for (let i = 0; i < M; i++) mean += f[i]; mean /= M; for (let i = 0; i < M; i++) sq += (f[i] - mean) * (f[i] - mean);
    const g = 0.16 / Math.sqrt(sq / M);
    for (let i = 0; i < M; i++) data[i * 4 + k] = Math.min(255, Math.max(0, ((f[i] - mean) * g + 0.5) * 255));
  });
  for (let i = 0; i < M; i++) data[i * 4 + 3] = 255;
  const t = new THREE.Data3DTexture(data, N, N, N);
  t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// Where clouds gather. R, G: two sets of scattered heaps of puffs; the second joins as cover rises.
// B: rolling noise for overcast decks and for how tall heaps grow.
function weatherMap(N = 256) {
  const R = rng(5), M = N * N, sets = [new Float32Array(M), new Float32Array(M)], c = new Float32Array(M);
  const value = (cells, out, k) => {
    const g = Float32Array.from({ length: cells * cells }, () => R()), s = t => t * t * (3 - 2 * t);
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const fx = x / N * cells, fy = y / N * cells, p = fx | 0, q = fy | 0, tx = s(fx - p), ty = s(fy - q), p1 = (p + 1) % cells, q1 = (q + 1) % cells;
      const u = g[q * cells + p] + (g[q * cells + p1] - g[q * cells + p]) * tx, v = g[q1 * cells + p] + (g[q1 * cells + p1] - g[q1 * cells + p]) * tx;
      out[i] += (u + (v - u) * ty) * k;
    }
  };
  value(5, c, 0.4); value(10, c, 0.3); value(20, c, 0.2); value(40, c, 0.1);
  const puff = (a, cx, cy, r, k) => {
    const rx = r * 1.5, ry = r;
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry, d = 1 - dx * dx - dy * dy; if (d <= 0) continue;
      const i = ((y % N + N) % N) * N + ((x % N + N) % N), v = d * (2 - d) * k, o = a[i];
      a[i] = Math.min(1, Math.max(o, v) + Math.min(o, v) * 0.35 * (1 - Math.max(o, v)));
    }
  };
  const COUNT = 72;
  for (let i = 0; i < COUNT; i++) {
    const a = sets[i % 3 === 0 ? 0 : 1], cx = ((i * 0.7548777 + R() * 0.08) % 1) * N, cy = ((i * 0.5698403 + R() * 0.08) % 1) * N;
    const big = R() ** 1.6, s = 5 + big * 10, n = 3 + (R() * 4 | 0), k = 0.55 + 0.45 * R();
    puff(a, cx, cy, s * 1.1, k);
    for (let j = 0; j < n; j++) puff(a, cx + (R() - 0.5) * s * 3.2, cy + (R() - 0.5) * s * 1.6, s * (0.55 + R() * 0.5), k * 0.85);
    for (let j = 0; j < 2; j++) if (R() < 0.6) puff(a, cx + (R() - 0.5) * s * 7, cy + (R() - 0.5) * s * 4, 3 + R() * 2.5, k * 0.7);
  }
  const data = new Uint8Array(M * 4), q8 = v => Math.min(255, Math.max(0, v * 255));
  for (let i = 0; i < M; i++) { data[i * 4] = q8(sets[0][i]); data[i * 4 + 1] = q8(sets[1][i]); data[i * 4 + 2] = q8((c[i] - 0.5) * 2.6 + 0.5); data[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const SKY_PARS = /* glsl */`
uniform vec3 uTop, uMid, uHor, uGround, uGlowC, uDiscD, uDiscC, uMoonD, uCloudC, uCloudS;
uniform vec4 uP;   // disc, disc radius, glow, glow size
uniform vec4 uQ;   // stars, moon, moon radius, cover
uniform vec4 uC;   // cloud scale, cirrus, drift x, drift z
uniform vec4 uFog, uFogP; uniform vec3 uFogSun, uFogD;
uniform float uTime, uFlash;
uniform sampler2D tNoise;
${GLSL_COMMON}
${GLSL_FOG}
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.);
  vec3 c = mix(uHor, uMid, 1. - exp(-h * 9.));
  c = mix(c, uTop, smoothstep(.08, .7, h));
  vec3 L = uQ.y > 0. && uP.x <= 0. ? uMoonD : uDiscD;
  float s = max(dot(d, L), 0.), k = uP.w;
  // broad glow that hugs the horizon, and a tighter halo
  float band = exp(-h * 5. / k) * pow(max(dot(normalize(vec3(d.x, 0., d.z) + 1e-5), normalize(vec3(L.x, 0., L.z) + 1e-5)) * .5 + .5, 0.), 3.) * (1. - smoothstep(.1, .6, L.y));
  float low = 1. - smoothstep(.25, .7, L.y);
  float broad = s2Sat(uP.z * (pow(s, 6. / k) * mix(.12, .3, low) + band * .45));
  c = mix(c, max(uGlowC, c * .6) * 1.05, broad * .8);
  c += uGlowC * uP.z * pow(s, 60. / k) * .3;
  return c;
}
vec3 skyFog(vec3 c, vec3 d){
  if (uFog.a <= 0.) return c;
  vec3 ro = vec3(0., uFogP.x + 2., 0.);
  float a = s2FogAmount(ro, d, 2500., uFog, uFogP) * exp(-max(d.y, 0.) * 9.);
  return mix(c, s2FogColor(d, uFog.rgb, uFogSun, uFogD), a);
}
// clouds live in an azimuth / elevation map with more texels near the horizon
vec2 domeUv(vec3 d){ return vec2(atan(d.z, d.x) / 6.2831853 + .5, sqrt(clamp(asin(clamp(d.y, 0., 1.)) / 1.5707963, 0., 1.))); }
vec3 domeDir(vec2 uv){ float a = (uv.x - .5) * 6.2831853, e = uv.y * uv.y * 1.5707963; return vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)); }
`;

const CLOUDS = steps => /* glsl */`
precision highp sampler3D;
varying vec2 vUv;
${SKY_PARS}
uniform sampler3D tN3; uniform sampler2D tWeather;
// kilometres, over a small planet that brings the far clouds down to the horizon
const float R0 = 60., B0 = 1.6, TH = 1.1;
float gDeck;
vec3 cover(vec2 p){
  vec3 w = textureLod(tWeather, p / (30. * uC.x) + uC.zw, 0.).rgb;
  // fewer heaps straight overhead, where they would loom
  float k = uQ.w - .15 * (1. - smoothstep(1., 5., length(p))) * (1. - gDeck);
  float a = s2Sat((w.r - mix(.75, .1, s2Sat(k * 3.))) * 1.6), b = s2Sat((w.g - mix(1., .1, s2Sat((k - .18) * 1.8))) * 1.6);
  float c = max(a, b);
  c = max(c, gDeck * s2Sat(.55 + .7 * (w.b - .4) + max(w.r, w.g) * .3));
  return vec3(c * smoothstep(0., .06, uQ.w), s2Sat(w.b * .7 + max(w.r, w.g) * .4), w.b);
}
float hgt(vec3 p){ return (length(p) - R0 - B0) / TH; }
// fine: 0 coarse, 1 with billows
float dens(vec3 p, float h, float fine){
  if (h < 0. || h > 1.) return 0.;
  vec3 cv = cover(p.xz);
  if (cv.x <= .001) return 0.;
  // each column is a dome: flat beneath, rounded above. A deck hangs in lumps instead.
  float top = min((.4 + .6 * cv.y) * (.15 + .95 * cv.x), .95);
  float y = h / top;
  vec3 q = p * .5 / uC.x + vec3(uC.z * 7., .3, uC.w * 7.);
  float prof = smoothstep(0., .07, h) * (1. - smoothstep(.1, 1.15, y));
  float body = prof * mix(.3, 1.05, cv.x);
  if (body <= .01 && gDeck <= 0.) return 0.;
  vec3 n = textureLod(tN3, q, 0.).rgb;
  float d = s2Sat((body - (1. - n.r) * .8 - .05) * 3.);
  if (gDeck > 0.) {
    float low = .02 + .4 * cv.z + .25 * (1. - n.r);
    float deck = smoothstep(low, low + .25, h) * (1. - smoothstep(.7, 1., h)) * (.3 + .7 * cv.x);
    d = mix(d, deck, gDeck);
  }
  if (fine > 0. && d > 0. && d < 1.) {
    float e = 1. - textureLod(tN3, q * 2.7 + .5, 0.).g;
    e = mix(1. - e, e, smoothstep(.05, .25, h)) * .4 * fine * (1. - gDeck * .7);
    d = s2Sat((d - e) / (1. - e));
  }
  return d;
}
float shell(vec3 ro, vec3 rd, float r){ float b = dot(ro, rd), c = dot(ro, ro) - r * r; return -b + sqrt(max(b * b - c, 0.)); }
float hg(float mu, float g){ return (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5); }
void main(){
  gDeck = smoothstep(.6, .9, uQ.w);
  vec3 d = domeDir(vUv);
  vec3 S = uQ.y > 0. && uP.x <= 0. ? uMoonD : uDiscD;
  // a low sun still lights the tops of clouds from a little above
  vec3 L = normalize(vec3(S.x, max(S.y, .28), S.z));
  vec3 ro = vec3(0., R0, 0.);
  float t0 = shell(ro, d, R0 + B0), t1 = min(shell(ro, d, R0 + B0 + TH), t0 + 7.);
  float span = t1 - t0, st = max(span / ${steps}., .03);
  float j = s2Ign(gl_FragCoord.xy);
  float T = 1., tHit = 0., wHit = 0.; vec3 acc = vec3(0.);
  float mu = dot(d, S);
  float phase = mix(hg(mu, .6), hg(mu, -.25), .35);
  float fine = ${steps > 16 ? '1.' : '0.'} * (1. - smoothstep(8., 16., t0));
  float t = t0 + st * j;
  for (int i = 0; i < ${steps}; i++) {
    vec3 p = ro + d * t; float h = hgt(p);
    float dn = dens(p, h, fine);
    if (dn > .01) {
      float od = dn * .03, s = .04;
      for (int k = 0; k < ${steps > 20 ? 6 : 3}; k++) { vec3 q = p + L * s; od += dens(q, hgt(q), 0.) * s * ${steps > 20 ? '.8' : '1.5'}; s *= ${steps > 20 ? '1.9' : '2.8'}; }
      od *= 14.;
      // light that gets straight through, and light that has bounced about inside
      float direct = exp(-od), multi = exp(-od * .25) * .5;
      float powder = mix(1. - exp(-dn * 2.5 - .3), 1., .45);
      float lit = (direct * (.8 + .2 * min(phase, 3.)) + multi) * powder;
      float amb = s2Sat(h * 1.8 + .1);
      vec3 shade = uCloudS * (.72 + .45 * amb);
      float kk = s2Sat(lit * (.45 + .7 * amb) - .08);
      if (gDeck > 0.) { vec3 cv = cover(p.xz); float n = textureLod(tN3, p * vec3(.2, .3, .2) / uC.x, 0.).b; kk = mix(kk, s2Sat((cv.z - .5) * 1.3 + (n - .5) * 1.2 + .45 + (h - .3) * .8), gDeck); }
      vec3 c = mix(shade, uCloudC * 1.08, kk);
      // silver lining where thin cloud stands before the sun
      c += uGlowC * uP.z * min(hg(mu, .75), 10.) * .03 * exp(-od * .5);
      float a = 1. - exp(-dn * st * mix(18., 6., gDeck));
      acc += T * a * c; tHit += T * a * t; wHit += T * a; T *= 1. - a;
      if (T < .02) break;
    }
    t += st;
  }
  float a = 1. - T;
  float dist = wHit > 0. ? tHit / wHit : t0;
  float haze = 1. - exp(-max(dist - 3., 0.) * .07);
  acc = mix(acc, skyBase(d) * a, haze * .8);
  gl_FragColor = vec4(acc, a) * smoothstep(.0, .06, d.y);
}`;

const DOME_VERT = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }';
const DOME = /* glsl */`
varying vec3 vDir;
${SKY_PARS}
uniform sampler2D tClouds;
vec3 stars(vec3 d){
  vec3 acc = vec3(0.);
  for (int i = 0; i < 2; i++) {
    float sc = i == 0 ? 90. : 190.;
    vec3 p = d * sc, id = floor(p), f = fract(p) - .5;
    vec3 h = s2Hash33(id + float(i) * 17.);
    if (h.x > (i == 0 ? .93 : .9)) {
      vec3 o = (s2Hash33(id + 5.1) - .5) * .6;
      float r = length(f - o);
      float tw = .7 + .3 * sin(uTime * (1. + h.y * 3.) + h.z * 40.);
      acc += mix(vec3(.7, .8, 1.), vec3(1., .9, .75), h.y) * smoothstep(.16, 0., r) * tw * (i == 0 ? 2.2 : .8) * (.3 + h.z);
    }
  }
  return acc;
}
void main(){
  vec3 d = normalize(vDir);
  vec3 c = skyBase(d);
  if (d.y > -.05) {
    float up = smoothstep(0., .2, d.y);
    if (uQ.x > 0.) {
      c += stars(d) * uQ.x * up;
      float mw = exp(-pow(abs(dot(d, normalize(vec3(.6, .3, .7)))) * 5., 2.)) * texture2D(tNoise, d.xz * .8 + d.y).r;
      c += vec3(.02, .025, .05) * mw * uQ.x * up;
    }
    if (uC.y > 0. && d.y > 0.) {
      vec2 p = mat2(.8, .6, -.6, .8) * (d.xz / (d.y + .6));
      float n = texture2D(tNoise, p * vec2(.3, .6) + uC.zw).r * .6 + texture2D(tNoise, p * vec2(.5, 1.4)).g * .4;
      c = mix(c, uCloudC, smoothstep(.5, 1., n) * uC.y * .35 * smoothstep(.1, .45, d.y));
    }
    // sun
    if (uP.x > 0.) {
      float a = acos(clamp(dot(d, uDiscD), -1., 1.)), r = uP.y;
      float disc = 1. - smoothstep(r * .92, r, a);
      float limb = 1. - .3 * smoothstep(0., r, a);
      float big = smoothstep(.04, .1, r);
      c += uDiscC * uP.x * exp(-max(a - r, 0.) / (r * .8 + .01)) * mix(.8, .5, big);
      float faint = 1. - smoothstep(.3, .7, uP.x);
      c = mix(c, mix(uDiscC, vec3(1.2, 1.1, .8), .6 * big) * mix(mix(16., 4., big), 2.5, faint) * limb * max(uP.x, .5), disc * smoothstep(-.02, .01, d.y) * (1. - faint * .4));
    }
    // moon
    if (uQ.y > 0.) {
      float cs = dot(d, uMoonD), r = uQ.z;
      vec3 X = normalize(cross(vec3(0., 1., 0.), uMoonD) + 1e-5), Y = cross(uMoonD, X);
      vec2 m = vec2(dot(d, X), dot(d, Y)) / sin(r);
      float l = length(m);
      if (cs > 0.) {
        c += vec3(.35, .45, .8) * uQ.y * (exp(-max(l - 1., 0.) * 1.6) * .25 + exp(-max(l - 1., 0.) * .35) * .06);
        if (l < 1.05) {
          float z = sqrt(max(1. - l * l, 0.));
          vec2 q = m / (z + .6);
          float mare = smoothstep(.42, .62, texture2D(tNoise, q * .35 + .2).r);
          float cr = texture2D(tNoise, q * 1.3).g, fine = texture2D(tNoise, q * 2.1).b;
          float v = mix(1., .55, mare) * (.85 + .3 * cr) * (.92 + .16 * fine) * (.75 + .25 * z);
          vec3 mc = vec3(.72, .84, 1.1) * v * 1.25;
          c = mix(c, mc, (1. - smoothstep(.97, 1., l)) * uQ.y * smoothstep(-.02, .03, d.y));
        }
      }
    }
    #ifdef CLOUDS
    if (uQ.w > 0. && d.y > 0.) { vec4 cl = textureLod(tClouds, domeUv(d), 0.);
      // a storybook sun or moon is never hidden
      float hero = uQ.y > 0. ? uQ.z * step(.5, uQ.y) : uP.y * step(.5, uP.x);
      if (hero > .05) { float o = acos(clamp(dot(d, uQ.y > 0. ? uMoonD : uDiscD), -1., 1.)); cl *= mix(.15, 1., smoothstep(hero * .8, hero * 2.2, o)); }
      c = c * (1. - cl.a) + cl.rgb; }
    #else
    if (uQ.w > 0. && d.y > 0.) {
      vec2 p = d.xz / (d.y + .1) * .08 / uC.x + uC.zw;
      float n = texture2D(tNoise, p).r * .7 + texture2D(tNoise, p * 3.).g * .3;
      float a = smoothstep(1. - uQ.w * .8 - .1, 1.25 - uQ.w * .8, n + .1) * smoothstep(0., .15, d.y);
      c = mix(c, mix(uCloudS, uCloudC, .65), a * .9);
    }
    #endif
  }
  c = skyFog(c, d);
  c = mix(c, mix(uGround, c, .35), smoothstep(-.01, -.25, d.y));
  c += uFlash * vec3(.6, .7, 1.);
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The light that surrounds the scene, as an equirectangular map.
const ENV = /* glsl */`
varying vec2 vUv;
${SKY_PARS}
uniform sampler2D tHdri, tClouds;
uniform vec3 uAmb, uHdriK, uGroundL, uSkyK, uKey;
uniform vec4 uE; // rotation, hdri mix, interior, has hdri
void main(){
  float a = (vUv.x - .5) * 6.2831853, e = (vUv.y - .5) * 3.14159265;
  vec3 d = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
  vec3 sky = skyBase(d);
  #ifdef CLOUDS
  if (uQ.w > 0. && d.y > 0.) { vec4 cl = textureLod(tClouds, domeUv(d), 0.); sky = sky * (1. - cl.a) + cl.rgb; }
  #endif
  sky = mix(sky * uSkyK, uGroundL, smoothstep(.02, -.15, d.y));
  vec3 c = sky;
  if (uE.w > 0.) {
    vec3 h = pow(texture2D(tHdri, vec2(vUv.x + uE.x, vUv.y)).rgb, vec3(2.2));
    h = min(h / max(1. - h, .04), vec3(16.));
    // keep the photograph's structure, in the colours of this light
    vec3 tinted = mix(h * uHdriK, s2Luma(h) * uAmb * 2., .7);
    c = mix(sky, tinted, uE.y);
    c = mix(c, mix(c, uGroundL, .6), smoothstep(0., -.3, d.y) * (1. - uE.z));
  }
  // a soft bright patch where the key comes from gives metals and eyes something to catch
  float s = max(dot(d, uFogD), 0.);
  c += uKey * (pow(s, 24.) * .5 + pow(s, 4.) * .08);
  gl_FragColor = vec4(c, 1.);
}`;

export class Sky {
  constructor(renderer, T, q, hdr) {
    this.r = renderer; this.T = T; this.hdr = hdr; this.draw = fullscreen();
    this.u = {
      uTop: c3(), uMid: c3(), uHor: c3(), uGround: c3(), uGlowC: c3(), uDiscD: u(new THREE.Vector3(0, 1, 0)), uDiscC: c3(), uMoonD: u(new THREE.Vector3(0, 1, 0)), uCloudC: c3(), uCloudS: c3(),
      uP: u(new THREE.Vector4()), uQ: u(new THREE.Vector4()), uC: u(new THREE.Vector4(1, 0, 0.13, 0.37)),
      uFog: u(new THREE.Vector4()), uFogP: u(new THREE.Vector4()), uFogSun: U.s2FogSun, uFogD: U.s2SunDir, uTime: U.s2Time, uFlash: u(0), tNoise: U.s2Noise, tClouds: u(null), tN3: u(null), tWeather: u(null),
    };
    this.e = { ...this.u, tHdri: u(null), uAmb: c3(), uHdriK: c3(), uGroundL: c3(), uSkyK: c3(), uKey: c3(), uE: u(new THREE.Vector4()) };
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial());
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10000; this.mesh.name = 'gfx:sky'; this.mesh.matrixAutoUpdate = false;
    this.probes = new Map();
    if (hdr) { this.pmrem = new THREE.PMREMGenerator(renderer); this.envSrc = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); this.envSrc.texture.mapping = THREE.EquirectangularReflectionMapping; }
    this.setTier(q);
  }

  setTier(q) {
    this.q = q;
    const steps = this.hdr ? q.clouds : 0, defines = steps ? { CLOUDS: 1 } : {};
    this.mesh.material.dispose(); this.cloudMat?.dispose(); this.envMat?.dispose(); this.cloudRT?.dispose(); this.cloudRT = null; this.cloudMat = null;
    this.mesh.material = new THREE.ShaderMaterial({ uniforms: this.u, defines, vertexShader: DOME_VERT, fragmentShader: DOME, side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, fog: false });
    if (steps) {
      this.n3 ||= noise3D(); this.u.tN3.value = this.n3; this.u.tWeather.value ||= weatherMap();
      const w = Math.round(q.sky * 2.5 / 64) * 64;
      this.cloudRT = new THREE.WebGLRenderTarget(w, w / 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, wrapS: THREE.RepeatWrapping });
      this.cloudMat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: FSQ_VERT, fragmentShader: CLOUDS(steps * 2), depthTest: false, depthWrite: false });
      this.u.tClouds.value = this.cloudRT.texture;
    }
    this.envMat = new THREE.ShaderMaterial({ uniforms: this.e, defines, vertexShader: FSQ_VERT, fragmentShader: ENV, depthTest: false, depthWrite: false });
    this.dirty = true;
  }

  probe(name) {
    if (!this.hdr || !HDRI[name]) return Promise.resolve(null);
    let p = this.probes.get(name);
    if (!p) {
      p = { tex: null };
      p.ready = this.T.load(`hdri/${name}.webp`, { max: 512 }).then(t => { t.wrapT = THREE.ClampToEdgeWrapping; p.tex = t; this.dirty = true; return t; }, () => null);
      this.probes.set(name, p);
    }
    this.T.touch(`hdri/${name}.webp`);
    return p.ready;
  }

  set(L) {
    const U_ = this.u, set = (k, v) => U_[k].value.setRGB(v[0], v[1], v[2]);
    this.L = L;
    set('uTop', L.top); set('uMid', L.mid); set('uHor', L.hor); set('uGround', L.ground); set('uGlowC', L.glowC); set('uDiscC', L.discC); set('uCloudC', L.cloudC); set('uCloudS', L.cloudS);
    U_.uDiscD.value.fromArray(L.discDir); U_.uMoonD.value.fromArray(L.moonDir);
    U_.uP.value.set(L.disc, L.discSize, L.glow, L.glowSize);
    U_.uQ.value.set(L.stars, L.moon, L.moonSize, L.clouds);
    U_.uC.value.x = L.cloudScale; U_.uC.value.y = L.cirrus;
    this.mesh.visible = !L.skyOff;
    // room haze stays in the room
    const out = 1 - (L.indoors || 0);
    U_.uFog.value.set(L.farC[0], L.farC[1], L.farC[2], L.fogD * out + Math.min(L.fogD, 0.002) * (1 - out));
    U_.uFogP.value.copy(U.s2FogP.value);
    this.probe(L.hdri);
    this.dirty = true;
  }

  // Repaints clouds and the lighting environment.
  bake() {
    const L = this.L; if (!L) return;
    this.dirty = false;
    const prev = this.r.getRenderTarget();
    if (this.cloudRT && L.clouds > 0) { this.draw(this.r, this.cloudMat, this.cloudRT); }
    if (this.pmrem) {
      const e = this.e, p = this.probes.get(L.hdri), info = HDRI[L.hdri];
      e.tHdri.value = p?.tex || null;
      e.uAmb.value.setRGB(...L.amb);
      e.uHdriK.value.setRGB(L.amb[0] / info.avg[0], L.amb[1] / info.avg[1], L.amb[2] / info.avg[2]);
      const skyAvg = [0, 1, 2].map(i => (L.top[i] + L.mid[i] * 2 + L.hor[i]) / 4 * (1 - L.clouds * 0.5) + (L.cloudC[i] + L.cloudS[i]) / 2 * L.clouds * 0.5);
      const k = luma(L.amb) * 1.25 / Math.max(luma(skyAvg), 1e-4);
      // pull the sky's own hue halfway to the chosen ambient colour
      e.uSkyK.value.setRGB(...[0, 1, 2].map(i => k * 0.5 + 0.5 * L.amb[i] * 1.25 / Math.max(skyAvg[i], 1e-4)));
      if (L.interior) e.uSkyK.value.setRGB(...[0, 1, 2].map(i => L.amb[i] / Math.max(skyAvg[i], 1e-4)));
      e.uGroundL.value.setRGB(...L.groundLit.map((v, i) => Math.min(v, L.amb[i] * 1.5 + 0.02)));
      e.uKey.value.setRGB(...L.sun.map(v => v * (L.interior ? 0.5 : 0.25)));
      const az = Math.atan2(L.dir[2], L.dir[0]) / (Math.PI * 2);
      e.uE.value.set(-az, L.hdriMix, L.interior ? 1 : 0, p?.tex ? 1 : 0);
      this.draw(this.r, this.envMat, this.envSrc);
      this.envRT = this.pmrem.fromEquirectangular(this.envSrc.texture, this.envRT || null);
    }
    this.r.setRenderTarget(prev);
  }

  get env() { return this.envRT?.texture || null; }
  reset() { this.envRT?.dispose(); this.envRT = null; this.pmrem?.dispose(); if (this.hdr) this.pmrem = new THREE.PMREMGenerator(this.r); this.dirty = true; }
}
