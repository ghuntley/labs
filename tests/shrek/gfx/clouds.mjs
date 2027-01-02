// Ray-marches volumetric cumulus into relightable sky panoramas.
//   node tests/shrek/gfx/clouds.mjs [name...] [--w 3072]
// assets/gfx/sky_<name>.webp: upper hemisphere, u = azimuth (sun at u = .5), v = sqrt(elevation / 90°).
// R = sunlight reaching the cloud, G = skylight, B = coverage. gfx/sky.js turns it to face the sun and tints it.
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch } from '../tools/browser.mjs';

const SKIES = {
  fair: { cover: .32, height: 2.6, scale: .85, seed: 3, sun: 42, dens: 1, clear: 3.2 },
  broken: { cover: .5, height: 2.6, scale: .85, seed: 8, sun: 38, dens: 1, clear: 1.8 },
  overcast: { cover: .95, height: 1.4, scale: 1, seed: 5, sun: 40, dens: .7, clear: 0 },
  low: { cover: .5, height: 1.5, scale: 1.1, seed: 4, sun: 9, dens: 1, clear: 2.2 },
  storm: { cover: .78, height: 1.1, scale: 1.6, seed: 21, sun: 25, dens: 1.1, clear: 0 },
};

const FRAG = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D tN; uniform sampler2D tW;
uniform vec4 uP; // cover, thickness km, scale, density
uniform vec3 uSun; uniform vec2 uOff; uniform float uClear; uniform vec4 uTile; uniform vec2 uRes;
out vec4 o;
const float BASE = 1.3, ER = 600.;
float remap(float v, float a, float b, float c, float d){ return c + (v - a) / (b - a) * (d - c); }
float alt(vec3 p){ return length(p + vec3(0., ER, 0.)) - ER; }
float dens(vec3 p, bool fine){
  float h = (alt(p) - BASE) / uP.y; if (h <= 0. || h >= 1.) return 0.;
  vec2 q = p.xz * uP.z * .03 + uOff;
  vec3 w = textureLod(tW, q, 0.).rgb;
  float cov = clamp((w.r - (1. - uP.x)) / max(uP.x * .6, .1), 0., 1.);
  if (uP.x > .9) cov = max(cov, .7 + .3 * w.g);
  else if (uP.x > .65) cov = clamp((w.r - .22) * 2.2 + .1, 0., 1.);
  if (uClear > 0.) cov *= smoothstep(uClear * .5, uClear * 1.3, length(p.xz));
  if (cov <= 0.) return 0.;
  float top = mix(.3, 1., clamp(cov * (.6 + w.g * .8), 0., 1.));
  if (uP.x > .65) top = mix(.5, 1., w.g);
  float prof = smoothstep(0., .08, h) * smoothstep(top, top * .4, h);
  vec3 s = p * .3 * uP.z;
  vec4 n = textureLod(tN, s, 0.);
  float shape = n.r * .65 + n.g * .35;
  float d = clamp(remap(shape * prof, 1. - cov * (uP.x > .65 && uP.x < .9 ? 1.15 : .85), 1., 0., 1.) * 1.3, 0., 1.);
  if (d <= 0.) return 0.;
  if (fine) {
    vec4 e = textureLod(tN, p * 1.1 * uP.z + .3, 0.);
    float er = (1. - e.g) * .7 + e.b * .3;
    d = clamp(remap(d, er * mix(.5, .4, h), 1., 0., 1.), 0., 1.);
    vec4 e2 = textureLod(tN, p * 3.1 * uP.z + .7, 0.);
    d = clamp(remap(d, (1. - e2.g) * .22, 1., 0., 1.), 0., 1.);
  }
  return d * uP.w;
}
float hg(float c, float g){ float g2 = g * g; return (1. - g2) / pow(1. + g2 - 2. * g * c, 1.5) / 12.566; }
float hit(vec3 d, float a){ vec3 ro = vec3(0., ER, 0.); float b = dot(ro, d), c = dot(ro, ro) - (ER + a) * (ER + a); return -b + sqrt(max(b * b - c, 0.)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 fc = gl_FragCoord.xy + uTile.xy;
  vec2 uv = fc / uRes;
  float az = (uv.x - .5) * 6.2831853, el = uv.y * uv.y * 1.5707963;
  vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  float t0 = hit(d, BASE), t1 = min(hit(d, BASE + uP.y), t0 + 14.);
  const int N = 200; float dt = (t1 - t0) / float(N);
  float t = t0 + dt * hash(fc);
  float T = 1., S = 0., A = 0.;
  float mu = dot(d, uSun);
  float ph = mix(hg(mu, .6), hg(mu, -.25), .5) * 12.566;
  for (int i = 0; i < N; i++) {
    vec3 p = d * t; t += dt;
    float c = dens(p, true); if (c <= .002) continue;
    float od = 0., st = .08;
    vec3 q = p;
    for (int k = 0; k < 7; k++) { q += uSun * st; od += dens(q, k < 3) * st; st *= 1.7; }
    float up = 0.; for (int k = 1; k < 5; k++) up += dens(p + vec3(0., float(k) * .25, 0.), false) * .25;
    float K = 30.;
    float ext = c * K;
    float sun = max(exp(-od * K), .7 * exp(-od * K * .16)) * .8 + .3 * exp(-od * K * .04);
    sun *= mix(ph, 1., .6) * (.55 + .45 * (1. - exp(-ext * .3)));
    float h = clamp((alt(p) - BASE) / uP.y, 0., 1.);
    if (uSun.y < .3) {
      // a sun near the horizon lights the undersides
      float dn = 0.; for (int k = 1; k < 4; k++) dn += dens(p - vec3(0., float(k) * .15, 0.), false) * .15;
      sun = max(sun, (.35 + .65 * exp(-dn * 8.)) * (.75 - .4 * h) * (.6 + .4 * max(mu, 0.) + .3));
    }
    float amb = (.35 + .65 * exp(-up * 4.)) * mix(.55, 1., h);
    float tr = exp(-ext * dt);
    S += T * (1. - tr) * sun; A += T * (1. - tr) * amb; T *= tr;
    if (T < .01) { T = 0.; break; }
  }
  float a = 1. - T;
  float fade = smoothstep(45., 14., t0);
  vec2 L = a > .001 ? vec2(S, A) / a : vec2(.6, .7);
  o = vec4(clamp(L.x * .75, 0., 1.), clamp(L.y, 0., 1.), a * fade, 1.);
}`;

function page(FRAG) {
  const cv = document.createElement('canvas'); const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  // tileable 3D value + worley noise
  const N = 96;
  const worley = (k, dim) => {
    const cnt = dim === 3 ? k * k * k : k * k, P = Float32Array.from({ length: cnt * 3 }, rnd);
    return (x, y, z) => {
      const fx = x * k, fy = y * k, fz = z * k, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz); let m = 9;
      for (let c = dim === 3 ? -1 : 0; c <= (dim === 3 ? 1 : 0); c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const X = ix + a, Y = iy + b, Z = iz + c, i = ((((Z % k) + k) % k) * k * (dim === 3 ? 1 : 0) + ((Y % k) + k) % k) * k + ((X % k) + k) % k;
        const dx = X + P[i * 3] - fx, dy = Y + P[i * 3 + 1] - fy, dz = dim === 3 ? Z + P[i * 3 + 2] - fz : 0; m = Math.min(m, dx * dx + dy * dy + dz * dz);
      }
      return 1 - Math.min(1, Math.sqrt(m));
    };
  };
  const value = (k, dim) => {
    const L = Float32Array.from({ length: dim === 3 ? k * k * k : k * k }, rnd), g = (x, y, z) => L[((dim === 3 ? z % k : 0) * k + y % k) * k + x % k], sm = t => t * t * (3 - 2 * t);
    return (x, y, z) => {
      const fx = x * k, fy = y * k, fz = z * k, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), u = sm(fx - ix), v = sm(fy - iy), w = sm(fz - iz);
      const l = (a, b, t) => a + (b - a) * t, f = c => l(l(g(ix, iy, c), g(ix + 1, iy, c), u), l(g(ix, iy + 1, c), g(ix + 1, iy + 1, c), u), v);
      return dim === 3 ? l(f(iz), f(iz + 1), w) : f(0);
    };
  };
  const v4 = value(4, 3), v8 = value(8, 3), v16 = value(16, 3), w4 = worley(4, 3), w8 = worley(8, 3), w16 = worley(16, 3);
  const ch = [0, 1, 2].map(() => new Float32Array(N * N * N));
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
    const a = x / N, b = y / N, c = z / N, pf = v4(a, b, c) * .55 + v8(a, b, c) * .3 + v16(a, b, c) * .15, A = w4(a, b, c), B = w8(a, b, c), C = w16(a, b, c);
    ch[0][i] = pf * .5 + (A * .6 + B * .3 + C * .1) * .5; ch[1][i] = B * .6 + C * .4; ch[2][i] = C * .6 + v16(a, b, c) * .4;
  }
  const pack = (chs, n) => { const out = new Uint8Array(n * 4); chs.forEach((c, k) => { let lo = 1e9, hi = -1e9; for (const v of c) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < n; i++) out[i * 4 + k] = (c[i] - lo) / (hi - lo) * 255; }); for (let i = 0; i < n; i++) out[i * 4 + 3] = 255; return out; };
  const t3 = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t3);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, N, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, pack(ch, N * N * N));
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
  const U = n => gl.getUniformLocation(pr, n);
  gl.uniform1i(U('tN'), 0); gl.uniform1i(U('tW'), 1);

  window.bake = (o, W) => {
    s = o.seed * 977; const M = 256;
    const a = value(6, 2), b = value(12, 2), c = value(24, 2), d = worley(7, 2), e = worley(14, 2), f = value(5, 2), g = value(10, 2);
    const R = new Float32Array(M * M), G = new Float32Array(M * M);
    for (let y = 0, i = 0; y < M; y++) for (let x = 0; x < M; x++, i++) { const u = x / M, v = y / M; R[i] = (a(u, v, 0) * .3 + b(u, v, 0) * .45 + c(u, v, 0) * .25) * .5 + (d(u, v, 0) * .6 + e(u, v, 0) * .4) * .5; G[i] = f(u, v, 0) * .6 + g(u, v, 0) * .4; }
    // equalise so that coverage means the same for every seed
    const idx = Array.from(R.keys()).sort((i, j) => R[i] - R[j]); idx.forEach((i, k) => (R[i] = k / idx.length));
    gl.activeTexture(gl.TEXTURE1); const t2 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, M, M, 0, gl.RGBA, gl.UNSIGNED_BYTE, pack([R, G], M * M));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const H = W / 4, T = 256; cv.width = T; cv.height = T; gl.viewport(0, 0, T, T);
    const el = o.sun * Math.PI / 180;
    gl.uniform4f(U('uP'), o.cover, o.height, o.scale, o.dens); gl.uniform3f(U('uSun'), Math.cos(el), Math.sin(el), 0); gl.uniform2f(U('uOff'), rnd(), rnd()); gl.uniform1f(U('uClear'), o.clear); gl.uniform2f(U('uRes'), W, H);
    const out = document.createElement('canvas'); out.width = W; out.height = H; const ctx = out.getContext('2d'), img = ctx.createImageData(W, H), buf = new Uint8Array(T * T * 4);
    for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
      gl.uniform4f(U('uTile'), tx, ty, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, T, T, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      for (let y = 0; y < T && ty + y < H; y++) img.data.set(buf.subarray(y * T * 4, y * T * 4 + Math.min(T, W - tx) * 4), ((H - 1 - ty - y) * W + tx) * 4);
    }
    ctx.putImageData(img, 0, 0);
    return out.toDataURL('image/webp', .9);
  };
}

const args = process.argv.slice(2); let W = 3072, dir = resolve(import.meta.dirname, '../../../games/shrek/assets/gfx');
const names = [];
for (let i = 0; i < args.length; i++) { if (args[i] === '--w') W = +args[++i]; else if (args[i] === '--out') dir = args[++i]; else names.push(args[i]); }
mkdirSync(dir, { recursive: true });
const browser = await launch(), pg = await browser.newPage();
await pg.evaluate(`(${page})(${JSON.stringify(FRAG)})`);
for (const n of names.length ? names : Object.keys(SKIES)) {
  const t = Date.now(), url = await pg.evaluate(([o, w]) => window.bake(o, w), [SKIES[n], W]);
  const buf = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(`${dir}/sky_${n}.webp`, buf);
  console.log(n, `${Date.now() - t}ms`, `${buf.length >> 10} KiB`);
}
await browser.close();
