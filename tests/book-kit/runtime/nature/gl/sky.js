// Sky dome and volumetric cloud panorama for the gl backend.
import * as THREE from '../../three.gl.js';

export const SKY_COMMON = /* glsl */`
#define PI 3.14159265
uniform sampler2D uSkyLut;      // two stacked sun-relative tables
uniform vec4 uLutDir[2];        // xz direction, w = row offset
uniform vec3 uLutE[2];
uniform vec4 uLutSize;          // w, h, count
uniform vec3 uNight;
uniform vec4 uGlow;             // dir, strength (martian forward glow)
vec3 lutAt(int i, vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0)) / (PI * 0.5);
  float v = (sign(el) * sqrt(abs(el)) + 1.0) * 0.5;
  vec2 h = d.xz; float lh = length(h);
  float ca = lh > 1e-5 ? clamp(dot(h / lh, uLutDir[i].xy), -1.0, 1.0) : 1.0;
  float u = sqrt(acos(ca) / PI);
  vec2 uv = vec2((u * (uLutSize.x - 1.0) + 0.5) / uLutSize.x, (v * (uLutSize.y - 1.0) + 0.5 + uLutDir[i].w) / (uLutSize.y * 2.0));
  return textureLod(uSkyLut, uv, 0.0).rgb * uLutE[i];
}
vec3 clearSky(vec3 d) {
  vec3 c = vec3(0.0);
  if (uLutSize.z > 0.5) c += lutAt(0, d);
  if (uLutSize.z > 1.5) c += lutAt(1, d);
  if (uGlow.w > 0.0) { float k = max(dot(d, uGlow.xyz), 0.0); c += (pow(k, 24.0) * 0.25 + pow(k, 200.0) * 0.6) * uGlow.w * vec3(0.45, 0.7, 1.0); }
  return c + uNight * (0.6 + 0.8 * exp(-max(d.y, 0.0) * 5.0));
}
// cloud panorama: u azimuth, v = sqrt(elevation)
vec2 panoUv(vec3 d) { float el = asin(clamp(d.y, 0.0, 1.0)) / (PI * 0.5); return vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, sqrt(el)); }
vec3 panoDir(vec2 uv) { float az = (uv.x - 0.5) * 2.0 * PI, el = uv.y * uv.y * PI * 0.5; return vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)); }
`;

const CLOUD = /* glsl */`
uniform sampler2D uWeather;
uniform highp sampler3D uShape;
uniform vec4 uCloud;    // coverage, base km, thickness km, density
uniform vec4 uCloud2;   // shape, scale, cirrus, weather span km
uniform vec4 uWind;     // offset xz km, evolution, planet radius km
uniform vec3 uCSunDir, uCSun, uCAmbTop, uCAmbBot, uCTint;
float remap(float v, float a, float b, float c, float d) { return c + (v - a) / max(b - a, 1e-4) * (d - c); }
float sat(float v) { return clamp(v, 0.0, 1.0); }

vec4 weatherAt(vec2 xz) {
  vec2 p = (xz + uWind.xy) / uCloud2.w;
  vec4 a = textureLod(uWeather, p, 0.0);
  vec4 b = textureLod(uWeather, mat2(0.6, 0.8, -0.8, 0.6) * p * 2.3 + 0.37, 0.0);
  return vec4(a.r * 0.75 + b.r * 0.25, a.g, b.b, a.a);
}
float coverAt(vec4 w) {
  float c = uCloud.x;
  float f = (w.r - 0.5) * 1.5 + 0.5;
  return sat((f - (0.93 - c)) / mix(0.28, 0.5, c) + c * c * c * 0.4);
}
float density(vec3 p, float h, bool cheap) {
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec4 w = weatherAt(p.xz);
  float cov = coverAt(w);
  if (cov <= 0.001) return 0.0;
  float shape = uCloud2.x;
  // cumulus: flat base and a dome that rises with local coverage; stratus: even slab
  float top = mix(0.8, 0.3 + 0.7 * pow(cov, 0.9) * (0.4 + 0.8 * w.g), shape);
  top = min(top, 1.0);
  float hn = h / top;
  if (hn >= 1.15) return 0.0;
  float bot = smoothstep(0.0, mix(0.2, 0.06, shape), h);
  vec3 q = (p + vec3(uWind.x, 0.0, uWind.y)) / (2.6 * uCloud2.y);
  q.xz += h * 0.12; q.y -= uWind.z;
  vec4 n = texture(uShape, q);
  float wf = n.g * 0.625 + n.b * 0.25 + n.a * 0.125;
  float base = n.r * 0.45 + wf * 0.55;
  // dimensional profile: full in the core, falling off to the sides and the top
  float prof = sat(cov * 2.2) * (1.0 - smoothstep(mix(0.5, 0.25, shape), 1.1, hn));
  float c = sat((base - (1.0 - prof) * 0.9 - 0.05) * 2.6) * bot;
  if (cheap || c <= 0.0) return c;
  vec3 dq = q * 3.3 + vec3(0.0, -uWind.z * 2.0, 0.0) + (n.gba - 0.5) * 0.25;
  vec4 dn = texture(uShape, dq);
  float hf = dn.g * 0.55 + dn.b * 0.3 + dn.a * 0.15;
  float hf2 = texture(uShape, dq * 2.9 + 0.31).g;
  hf = hf * 0.75 + hf2 * 0.25;
  // wispy underneath, billowy above
  float er = mix(hf, 1.0 - hf, sat(h * 7.0));
  c = sat(remap(c, er * 0.8, 1.0, 0.0, 1.0) * 1.6);
  return c;
}
`;

const MARCH = /* glsl */`
${SKY_COMMON}${CLOUD}
varying vec2 vUv;
uniform vec4 uMarch; // steps, light steps, jitter, max km
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * c, 1e-3), 1.5)); }
float phase(float c, float k) { return mix(hg(c, 0.8 * k), hg(c, -0.3 * k), 0.35); }
float shell(vec3 d, float alt) { float R = uWind.w, r0 = R + 0.05, r1 = R + alt; float b = r0 * d.y; return -b + sqrt(max(b * b - r0 * r0 + r1 * r1, 0.0)); }
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  vec3 d = panoDir(vUv); d.y = max(d.y, 0.004); d = normalize(d);
  vec3 sky = clearSky(d);
  float cth = dot(d, uCSunDir);
  vec3 L = vec3(0.0); float T = 1.0, dsum = 0.0, wsum = 0.0;
  float R = uWind.w;
  if (uCloud.x > 0.001) {
    float t0 = shell(d, uCloud.y), t1 = min(shell(d, uCloud.y + uCloud.z), t0 + 16.0);
    if (t0 < uMarch.w) {
      int N = int(uMarch.x);
      float dt = (t1 - t0) / float(N);
      float fine = max(min(dt, 0.045 * 64.0 / float(N)), dt * 0.3);
      float j = hash(gl_FragCoord.xy + uMarch.z);
      float sigma = 70.0 * uCloud.w;
      float t = t0 + dt * j;
      int empty = 4;
      for (int i = 0; i < 220; i++) {
        if (i >= N * 2 || t > t1 || T < 0.01) break;
        vec3 p = d * t; float alt = length(p + vec3(0.0, R + 0.05, 0.0)) - R;
        float h = (alt - uCloud.y) / uCloud.z;
        if (empty > 3) {
          if (density(p, h, true) > 0.0) { t = max(t0, t - dt * (1.0 - j * 0.3)); empty = 0; }
          else t += dt;
          continue;
        }
        float den = density(p, h, false);
        float st_ = max(fine, t * 0.004 * 64.0 / float(N));
        if (den > 0.002) {
          empty = 0;
          float od = 0.0, ls = 0.025, lt = 0.0;
          for (int k = 0; k < 8; k++) {
            if (float(k) >= uMarch.y) break;
            vec3 lp = p + uCSunDir * (lt + ls * 0.5);
            float lh = (length(lp + vec3(0.0, R + 0.05, 0.0)) - R - uCloud.y) / uCloud.z;
            od += density(lp, lh, k > 2) * ls; lt += ls; ls *= 2.1;
          }
          od *= sigma;
          float ms = 0.0, a = 1.0, b = 1.0, c = 1.0;
          for (int o = 0; o < 6; o++) { ms += a * exp(-od * b) * phase(cth, c); a *= 0.62; b *= 0.42; c *= 0.6; }
          float powder = mix(1.0, 0.35 + 0.65 * (1.0 - exp(-den * sigma * 0.12)), 1.0 - sat(cth));
          vec3 S = uCSun * ms * powder * 1.7;
          S += mix(uCAmbBot, uCAmbTop, sat(sqrt(h * 1.6))) * mix(1.0, 0.55, sat(den * 1.5));
          float ext = den * sigma, st = exp(-ext * st_);
          L += T * S * (1.0 - st);
          dsum += T * (1.0 - st) * t; wsum += T * (1.0 - st);
          T *= st;
        } else empty++;
        t += st_;
      }
      if (wsum > 0.0) {
        float dist = dsum / wsum, A = 1.0 - T;
        float ap = 1.0 - exp(-dist / 40.0);
        ap = max(ap, smoothstep(uMarch.w * 0.5, uMarch.w, dist));
        L = L * uCTint * (1.0 - ap) + sky * ap * A;
      }
    }
  }
  // cirrus behind
  if (uCloud2.z > 0.0 && T > 0.01) {
    float t = shell(d, 8.5); vec2 p = d.xz * t + uWind.xy * 1.5;
    vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p / 45.0;
    vec4 w0 = textureLod(uWeather, q * 0.5, 0.0);
    vec2 wq = q + (w0.g - 0.5) * 0.1;
    wq += (textureLod(uWeather, q * 1.7 + 0.2, 0.0).g - 0.5) * 0.05;
    float c = textureLod(uWeather, wq, 0.0).a;
    float fine = texture(uShape, vec3(wq * vec2(2.0, 6.0), 0.3)).r * 0.6 + texture(uShape, vec3(wq * vec2(5.0, 14.0), 0.6)).r * 0.4;
    c = smoothstep(0.0, 1.0, (c * (0.6 + 0.8 * fine) - (0.8 - uCloud2.z)) * 1.6) * 0.3 * (1.0 - smoothstep(40.0, 140.0, t));
    vec3 cl = uCSun * (0.12 + phase(cth, 0.8) * 1.0) + uCAmbTop * 0.8;
    L += T * cl * c * uCTint; T *= 1.0 - c;
  }
  gl_FragColor = vec4(L, T);
}`;

const BLUR = /* glsl */`
varying vec2 vUv; uniform sampler2D uSrc; uniform vec2 uDir;
void main() { vec4 c = texture2D(uSrc, vUv) * 0.5; c += (texture2D(uSrc, vUv + uDir) + texture2D(uSrc, vUv - uDir)) * 0.25; gl_FragColor = c; }`;

const SHADOW = /* glsl */`
${SKY_COMMON}${CLOUD}
varying vec2 vUv;
uniform vec4 uShadowArea; // x0 z0 span km, strength
void main() {
  vec2 xz = uShadowArea.xy + vUv * uShadowArea.z;
  float od = 0.0;
  for (int i = 0; i < 6; i++) {
    float h = (float(i) + 0.5) / 6.0, alt = uCloud.y + h * uCloud.z;
    vec3 p = vec3(xz.x, alt, xz.y) + uCSunDir * (alt / max(uCSunDir.y, 0.12));
    p.y = alt;
    od += density(p, h, true);
  }
  float T = exp(-od / 6.0 * uCloud.z * 60.0 * uCloud.w * 0.2);
  gl_FragColor = vec4(T, T, T, 1.0);
}`;

const DOME_VS = /* glsl */`
varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.999999; }`;

const DOME_FS = /* glsl */`
${SKY_COMMON}
varying vec3 vDir;
uniform sampler2D uPano, uPano2;
uniform vec4 uPanoMix;     // blend, enabled, flash, stars
uniform vec4 uSun[2];      // dir, cos radius
uniform vec3 uSunC[2];
uniform vec3 uGround;
uniform vec4 uFogSky;      // rgb, amount
uniform vec4 uBody[2];     // dir, sin radius
uniform vec4 uBodyC[2];    // rgb, kind
uniform vec3 uBodyL;
uniform vec4 uMisc;        // eclipse, glare, space, time
uniform sampler2D uNoise;

vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
vec3 stars(vec3 d) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? 90.0 : 220.0; vec3 p = d * s, id = floor(p), r = h33(id + float(i) * 17.0);
    vec3 o = p - id - 0.5 - (r - 0.5) * 0.6; float m = pow(r.x, 14.0) * (i == 0 ? 6.0 : 1.5);
    float px = length(fwidth(p));
    float k = exp(-dot(o, o) / max(px * px * 0.5, 0.002)) ;
    c += k * m * mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.8, 1.0), r.y);
  }
  return c;
}
vec4 body(int i, vec3 d) {
  float sr = uBody[i].w; if (sr <= 0.0) return vec4(0.0);
  vec3 b = uBody[i].xyz; float c = dot(d, b); if (c < 0.0) return vec4(0.0);
  vec3 t = normalize(cross(b, vec3(0.0, 1.0, 0.0))), u = cross(t, b);
  vec2 q = vec2(dot(d, t), dot(d, u)) / sr; float r2 = dot(q, q);
  float aa = 1.0 - smoothstep(0.96, 1.0, sqrt(r2)); if (aa <= 0.0) return vec4(0.0);
  vec3 n = t * q.x + u * q.y - b * sqrt(max(1.0 - r2, 0.0));
  float tex = uBodyC[i].w > 0.5 ? texture(uNoise, vec2(q.x * 0.1, q.y * 0.6)).r : texture(uNoise, q * 0.35 + 0.3).g;
  float l = max(dot(n, uBodyL), 0.0);
  return vec4(uBodyC[i].rgb * (0.55 + 0.7 * tex) * l, aa);
}

void main() {
  vec3 d = normalize(vDir);
  vec3 up = normalize(vec3(d.x, max(d.y, 0.002), d.z));
  vec3 col = clearSky(uMisc.z > 0.5 ? d : up);
  vec4 cl = vec4(0.0, 0.0, 0.0, 1.0);
  if (uPanoMix.y > 0.5) { vec2 uv = panoUv(up); cl = textureLod(uPano, uv, 0.0); if (uPanoMix.x > 0.0) cl = mix(cl, textureLod(uPano2, uv, 0.0), uPanoMix.x); }
  vec3 back = vec3(0.0);
  if (uPanoMix.w > 0.0) back += stars(d) * uPanoMix.w;
  for (int i = 0; i < 2; i++) { vec4 b = body(i, d); back = back * (1.0 - b.a) + b.rgb; }
  for (int i = 0; i < 2; i++) {
    if (uSun[i].w <= 0.0) continue;
    float c = dot(d, uSun[i].xyz), r = 1.0 - uSun[i].w, x = (1.0 - c) / r;
    float disc = 1.0 - smoothstep(0.8, 1.15, x);
    float limb = 0.55 + 0.45 * sqrt(max(1.0 - x, 0.0));
    float e = uMisc.x;
    if (i == 0 && e > 0.0) { disc *= mix(1.0, smoothstep(0.75, 1.0, x), e); back += uSunC[i] * 0.02 * e * exp(-max(sqrt(x) - 1.0, 0.0) * 1.5) * step(0.9, x); }
    back += uSunC[i] * disc * limb;
    if (uMisc.y > 0.0) back += uSunC[i] * uMisc.y * (0.004 / (1.0 + x * 0.05) + 0.0004 * pow(max(c, 0.0), 40.0));
  }
  col = (col + back) * cl.a + cl.rgb;
  col += cl.rgb * uPanoMix.z * 4.0 + vec3(0.6, 0.7, 1.0) * uPanoMix.z * 0.2 * (1.0 - cl.a);
  col = mix(col, uFogSky.rgb, uFogSky.a * exp(-max(d.y, 0.0) * 6.0));
  if (d.y < 0.0 && uMisc.z < 0.5) col = mix(col, uGround, smoothstep(0.0, 0.2, -d.y));
  gl_FragColor = nOut(col, 1.0);
}`;

export function createSkyView(engine, bridge, noise) {
  const r = engine.renderer;
  const V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4();
  const U = {
    uSkyLut: { value: null }, uLutDir: { value: [V4(), V4()] }, uLutE: { value: [V3(), V3()] }, uLutSize: { value: new THREE.Vector4(2, 2, 0, 0) },
    uNight: { value: V3() }, uGlow: { value: V4() },
    uWeather: { value: null }, uShape: { value: null }, uCloud: { value: V4() }, uCloud2: { value: V4() }, uWind: { value: new THREE.Vector4(0, 0, 0, 6360) },
    uCSunDir: { value: V3() }, uCSun: { value: V3() }, uCAmbTop: { value: V3() }, uCAmbBot: { value: V3() }, uCTint: { value: V3() },
    uMarch: { value: new THREE.Vector4(32, 4, 0, 60) }, uShadowArea: { value: V4() },
    uPano: { value: null }, uPano2: { value: null }, uPanoMix: { value: V4() },
    uSun: { value: [V4(), V4()] }, uSunC: { value: [V3(), V3()] }, uGround: { value: V3() }, uFogSky: { value: V4() },
    uBody: { value: [V4(), V4()] }, uBodyC: { value: [V4(), V4()] }, uBodyL: { value: V3() }, uMisc: { value: V4() }, uNoise: { value: noise.macroNoise() },
  };
  const mat = bridge.unlit({ vertexShader: DOME_VS, fragmentShader: DOME_FS, uniforms: U, side: THREE.BackSide, depthWrite: false, depthTest: true });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat);
  dome.frustumCulled = false; dome.renderOrder = 1e6; dome.matrixAutoUpdate = false; dome.name = 'nature-sky';
  dome.userData.kit = { noShadow: true, noReflect: false, noGI: true, backdrop: true };

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.Camera();
  const QV = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const march = new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: MARCH, uniforms: U, depthTest: false, depthWrite: false });
  const shadow = new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: SHADOW, uniforms: U, depthTest: false, depthWrite: false });
  let panos = [], shadowRT = null, lut = null, tmp = null;
  const blur = new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: BLUR, uniforms: { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });

  const mk = (w, h) => { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: false }); return t; };
  function draw(m, t, slice, slices) {
    const prev = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; quad.material = m;
    if (slices > 1) { const w = Math.ceil(t.width / slices); t.scissor.set(slice * w, 0, w, t.height); t.scissorTest = true; } else t.scissorTest = false;
    r.setRenderTarget(t); r.render(qs, qc); r.setRenderTarget(prev); r.autoClear = ac;
  }

  return {
    dome, U,
    setLut(lights) {
      const L = lights.filter(l => l.tab).slice(0, 2);
      U.uLutSize.value.z = L.length;
      if (!L.length) { if (!lut) { lut = new THREE.DataTexture(new Uint16Array(8), 1, 2, THREE.RGBAFormat, THREE.HalfFloatType); lut.needsUpdate = true; U.uSkyLut.value = lut; } return; }
      const { w, h } = L[0].tab;
      if (!lut || lut.image.width !== w || lut.image.height !== h * 2) { lut?.dispose(); lut = new THREE.DataTexture(new Uint16Array(w * h * 8), w, h * 2, THREE.RGBAFormat, THREE.HalfFloatType); lut.minFilter = lut.magFilter = THREE.LinearFilter; U.uSkyLut.value = lut; }
      const a = lut.image.data, hf = THREE.DataUtils.toHalfFloat;
      L.forEach((l, i) => {
        // store scaled so half floats keep precision
        let mx = 1e-9; for (const v of l.tab.data) if (v > mx) mx = v;
        const k = 100 / mx;
        for (let j = 0; j < w * h; j++) { const o = (i * w * h + j) * 4; a[o] = hf(l.tab.data[j * 3] * k); a[o + 1] = hf(l.tab.data[j * 3 + 1] * k); a[o + 2] = hf(l.tab.data[j * 3 + 2] * k); a[o + 3] = 15360; }
        const lh = Math.hypot(l.dir[0], l.dir[2]) || 1;
        U.uLutDir.value[i].set(l.dir[0] / lh, l.dir[2] / lh, 0, i * h); U.uLutE.value[i].fromArray(l.E).multiplyScalar(1 / k);
      });
      lut.needsUpdate = true; U.uLutSize.value.set(w, h, L.length, 0);
    },
    setupClouds(q, weather) {
      U.uWeather.value = weather.tex; U.uShape.value = noise.cloudNoise(q.cloudSteps > 24 ? 64 : 32);
      const w = q.cloudW, h = Math.round(w / 4);
      if (!panos.length || panos[0].width !== w) { panos.forEach(p => p.dispose()); panos = [mk(w, h), mk(w, h)]; tmp?.dispose(); tmp = mk(w, h); }
      if (!shadowRT) shadowRT = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false });
      U.uMarch.value.set(Math.max(8, q.cloudSteps), Math.max(2, q.cloudLight), 0, 70);
      U.uPano.value = panos[0].texture; U.uPano2.value = panos[1].texture;
    },
    get ready() { return !!r && panos.length > 0; },
    bake(i, slice = 0, slices = 1) {
      if (!r) return;
      draw(march, panos[i], slice, slices);
      if (slice === slices - 1) {
        const t = panos[i], b = blur.uniforms;
        b.uSrc.value = t.texture; b.uDir.value.set(1 / t.width, 0); draw(blur, tmp);
        b.uSrc.value = tmp.texture; b.uDir.value.set(0, 1 / t.height); draw(blur, t);
      }
    },
    show(i, j, k) { U.uPano.value = panos[i].texture; U.uPano2.value = panos[j].texture; U.uPanoMix.value.x = k; },
    bakeShadow(x0, z0, span) { U.uShadowArea.value.set(x0, z0, span, 1); if (r) draw(shadow, shadowRT); return shadowRT.texture; },
    dispose() { panos.forEach(p => p.dispose()); tmp?.dispose(); blur.dispose(); shadowRT?.dispose(); lut?.dispose(); march.dispose(); shadow.dispose(); mat.dispose(); dome.geometry.dispose(); quad.geometry.dispose(); },
  };
}
