// Skies. One dome shader covers every sky type; parameters blend smoothly. A photographed sky
// (hdri.js) fitted to the same colours can take the place of the procedural clouds.
import * as THREE from '../vendor/three.module.min.js';
import { HDRI_GLSL, hdriUniforms, bindHdri, BANDS } from './hdri.js';

// Colours are sRGB hex scaled by `gain` into scene radiance. `clouds` is coverage.
export const SKIES = {
  overcast: { zenith: '#8e9c98', horizon: '#c3cec8', ground: '#4c504c', gain: 1.15, clouds: 0.85, cloudDark: 0.55, cloudScale: 1, sunGlow: 0.5, sunDisc: 0, city: 0, stars: 0, storm: 0, speed: 1 },
  haze: { zenith: '#9cc8c4', horizon: '#f0f4dc', ground: '#6c7470', gain: 1.7, clouds: 0.3, cloudDark: 0.85, cloudScale: 0.8, sunGlow: 1.2, sunDisc: 6, city: 0, stars: 0, storm: 0, speed: 0.6 },
  clear: { zenith: '#4a78b0', horizon: '#b8cce0', ground: '#555048', gain: 1.2, clouds: 0.35, cloudDark: 0.7, cloudScale: 1, sunGlow: 0.8, sunDisc: 20, city: 0, stars: 0, storm: 0, speed: 1 },
  dusk: { zenith: '#2c3a48', horizon: '#b08a68', ground: '#201c1a', gain: 0.9, clouds: 0.55, cloudDark: 0.5, cloudScale: 1, sunGlow: 1.5, sunDisc: 8, city: 0.3, stars: 0, storm: 0, speed: 1 },
  night: { zenith: '#060a09', horizon: '#2a3a2c', ground: '#0a0c0a', gain: 0.55, clouds: 0.6, cloudDark: 0.5, cloudScale: 1.2, sunGlow: 0.15, sunDisc: 0.6, city: 1, stars: 0.15, storm: 0, speed: 0.8, glow: '#6a6a40' },
  rain: { zenith: '#070d0c', horizon: '#1e3430', ground: '#080c0b', gain: 0.6, clouds: 0.95, cloudDark: 0.45, cloudScale: 1.3, sunGlow: 0, sunDisc: 0, city: 0.8, stars: 0, storm: 0.3, speed: 2.5, glow: '#3c6a58' },
  storm: { zenith: '#0b1218', horizon: '#34464f', ground: '#0c1012', gain: 0.9, clouds: 1, cloudDark: 0.25, cloudScale: 1.6, sunGlow: 0.5, sunDisc: 0, city: 0, stars: 0, storm: 1, speed: 5, glow: '#5aa8e0' },
  white: { zenith: '#ffffff', horizon: '#ffffff', ground: '#ffffff', gain: 6, clouds: 0, cloudDark: 1, cloudScale: 1, sunGlow: 0, sunDisc: 0, city: 0, stars: 0, storm: 0, speed: 0, flat: 1 },
  black: { zenith: '#000000', horizon: '#000000', ground: '#000000', gain: 0, clouds: 0, cloudDark: 1, cloudScale: 1, sunGlow: 0, sunDisc: 0, city: 0, stars: 0, storm: 0, speed: 0, flat: 1 },
};
SKIES.day = SKIES.overcast; SKIES.cloudy = SKIES.overcast; SKIES.none = { ...SKIES.black, hidden: 1 }; SKIES.void = SKIES.white;

const VERT = /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;
const FRAG = /* glsl */`
uniform vec3 zenith, horizon, ground, sunDir, sunCol, glowCol, fogCol, boltDir, boltCol;
uniform vec4 cl;    // coverage, darkness, scale, time
uniform vec4 sk;    // sun glow, sun disc, city glow, stars
uniform vec4 ex;    // storm, bolt, fog mix, flat
uniform sampler2D noiseTex;
varying vec3 vDir;
#if SKY_Q > 0
${HDRI_GLSL}
float hdriLod;
// The sky being left, while two looks blend.
uniform sampler2D prevTex; uniform vec4 prevP, prevK; uniform vec4 prevB[${BANDS}]; uniform vec2 prevM; // contrast, share
vec3 prevAt(vec3 d){
  float u = fract(0.5 - atan(d.x, d.z + 1e-7) / 6.2831853 + prevP.x);
  float v = clamp((asin(clamp(d.y, -1.0, 1.0)) / 3.14159265) * 2.0, 0.004, 0.998);
  vec3 c = prevP.y * (exp2(textureLod(prevTex, vec2(u, v), hdriLod).rgb * prevP.z) - 1.0);
  float f = clamp(sqrt(clamp(d.y, 0.0, 1.0)) * ${BANDS}.0 - 0.5, 0.0, ${BANDS - 1}.0);
  int i = min(int(f), ${BANDS - 2});
  vec4 b = mix(prevB[i], prevB[i + 1], f - float(i));
  return c * b.rgb * pow(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4) / b.a, prevM.x - 1.0) * prevK.rgb;
}
// Photographed sky with the look's sun, city glow and lightning laid over it.
vec3 photo(vec3 d, float sd, vec3 city){
  vec3 c = hdriAt(d, hdriLod);
  float rel = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = (hdriP.w > 0.5 ? hdriFit(c, d.y) : c) * hdriK.rgb;
  if (prevM.y > 0.0) c = mix(c, prevAt(d), prevM.y);
  float body = clamp(rel, 0.3, 2.5);
  // the fitted level already holds the broad glow; only the tight halo is added
  c += sunCol * sk.x * (pow(sd, 64.0) * 0.15 + pow(sd, 400.0) * 0.6) * (0.6 + 0.4 * body);
  c += city * 0.2 * body;
  c += sunCol * smoothstep(0.99985, 0.99995, sd) * sk.y * (1.0 - cl.x * 0.6);
  if (ex.y > 0.0) {
    float bd = max(dot(d, boltDir), 0.0);
    c += boltCol * ex.y * (pow(bd, 8.0) * 2.2 + pow(bd, 60.0) * 6.0 + 0.12) * (0.3 + body * 0.8);
  }
  return c;
}
#endif
float h1(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float fbm(vec2 p){
  float a = texture2D(noiseTex, p).r * 0.55;
  a += texture2D(noiseTex, p * 2.7 + 0.31).g * 0.30;
  #if SKY_Q > 0
  a += texture2D(noiseTex, p * 7.3 + 0.77).g * 0.15;
  #else
  a += 0.075;
  #endif
  return a;
}
float dens(vec2 p){
  float t = cl.w;
  vec2 w = vec2(t * 0.004, t * 0.0015);
  if (ex.x > 0.01) {
    vec2 q = vec2(texture2D(noiseTex, p * 0.7 + w * 1.7).r, texture2D(noiseTex, p * 0.7 - w * 1.3 + 0.5).r) - 0.5;
    p += q * 0.35 * ex.x;
  }
  float n = fbm(p + w);
  if (ex.x > 0.01) n = mix(n, n * 0.6 + (1.0 - abs(texture2D(noiseTex, p * 1.9 - w * 2.0).b * 2.0 - 1.0)) * 0.45, ex.x);
  return smoothstep(1.0 - cl.x - 0.15, 1.0 - cl.x + 0.35, n + cl.x * 0.25);
}
#if SKY_Q == 0
void main(){
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 col = mix(horizon, zenith, sqrt(up));
  col = mix(col, mix(horizon, zenith, 0.5) * mix(1.0, cl.y, 0.4), cl.x * 0.5 * smoothstep(0.0, 0.3, up));
  col += glowCol * sk.z * 0.5 * (1.0 - smoothstep(0.0, 0.3, up)) + boltCol * ex.y * 0.3;
  col = mix(col, ground, smoothstep(0.0, 0.08, -d.y));
  col = mix(col, fogCol, ex.z * (1.0 - smoothstep(0.0, 0.25, up)));
  gl_FragColor = vec4(ex.w > 0.5 ? horizon : col, 1.0);
}
#else
void main(){
  vec3 d = normalize(vDir);
  float fw = length(fwidth(d));
  hdriLod = hdriK.w > 0.0 ? max(log2(max(fw, 1e-6) * float(textureSize(hdriTex, 0).x) / 6.2831853) - 0.3, 0.0) : 0.0;
  if (ex.w > 0.5) { gl_FragColor = hdriK.w > 0.0 ? vec4(mix(horizon, hdriAt(d, hdriLod) * hdriK.rgb, hdriK.w), 1.0) : vec4(horizon, 1.0); return; }
  float y = d.y, up = max(y, 0.0);
  vec3 col = mix(horizon, zenith, pow(up, 0.45));
  float sd = max(dot(d, sunDir), 0.0);
  col += sunCol * sk.x * (pow(sd, 6.0) * 0.25 + pow(sd, 48.0) * 0.5 + pow(sd, 400.0) * 1.0);
  // city glow hugging the horizon
  float az = atan(d.z, d.x + 1e-6);
  float cityN = 0.6 + 0.4 * sin(az * 3.0 + 1.0) * sin(az * 5.0 + 2.0);
  vec3 city = glowCol * sk.z * cityN * exp(-up * 7.0);
  if (hdriK.w < 0.999) {
  col += city;
  if (sk.w > 0.0 && y > 0.0) { vec2 sc = floor(d.xz / (y + 0.3) * 300.0); col += vec3(step(0.9985, h1(sc))) * sk.w * smoothstep(0.1, 0.5, y); }
  float disc = smoothstep(0.99985, 0.99995, sd) * sk.y;
  col += sunCol * disc;
  if (cl.x > 0.01 && y > -0.02) {
    vec2 p = d.xz / (up + 0.12) * 0.22 * cl.z;
    float c = dens(p);
    float c2 = c;
    #if SKY_Q > 0
    c2 = dens(p + sunDir.xz * 0.03 + 0.01);
    #endif
    float lit = clamp(0.55 + (c - c2) * 2.5, 0.0, 1.0);
    float thick = smoothstep(0.2, 1.0, c);
    vec3 base = mix(horizon, zenith, 0.5);
    vec3 cc = base * mix(1.25, cl.y, thick * (1.0 - lit * 0.6));
    cc = mix(cc, vec3(dot(cc, vec3(0.3333))), 0.3);
    cc += sunCol * sk.x * pow(sd, 5.0) * (1.0 - thick * 0.7) * 0.6;
    cc += glowCol * sk.z * (0.25 + 0.75 * exp(-up * 3.0)) * (0.4 + thick) * 0.8 * cityN;
    if (ex.x > 0.01) {
      // roiling storm deck: deep bellies, cold rims, light breaking through gaps
      float rim = (1.0 - thick) ;
      vec3 sc = mix(zenith * 0.35, horizon * 1.3, lit * (1.0 - thick * 0.6));
      sc += sunCol * sk.x * rim * (0.3 + pow(sd, 4.0) * 2.0);
      float bd = max(dot(d, boltDir), 0.0);
      sc += boltCol * ex.y * (pow(bd, 8.0) * 3.0 + pow(bd, 60.0) * 8.0 + 0.15) * (0.35 + (1.0 - thick) * 1.2 + lit * 0.5);
      cc = mix(cc, sc, ex.x);
      col += boltCol * ex.y * pow(bd, 6.0) * 1.5;
    }
    float fade = smoothstep(-0.02, 0.18, y);
    col = mix(col, cc, c * fade);
  }
  }
  if (hdriK.w > 0.0) col = hdriK.w < 0.999 ? mix(col, photo(d, sd, city), hdriK.w) : photo(d, sd, city);
  col += boltCol * ex.y * 0.08 * exp(-up * 4.0);
  if (y < 0.0) col = mix(col, ground, smoothstep(0.0, 0.08, -y) * (hdriP.w > 0.5 ? 1.0 : 1.0 - hdriK.w));
  // meet the fog at the horizon
  col = mix(col, fogCol, ex.z * exp(-up * 9.0));
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
#endif`;

const _o = [0, 0, 0];
export function createSky(R) {
  const U = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, glowCol: { value: new THREE.Color() }, fogCol: { value: new THREE.Color() },
    boltDir: { value: new THREE.Vector3(0, 0.4, 1).normalize() }, boltCol: { value: new THREE.Color(0.6, 0.8, 1) },
    cl: { value: new THREE.Vector4() }, sk: { value: new THREE.Vector4() }, ex: { value: new THREE.Vector4() }, noiseTex: { value: null },
    ...hdriUniforms(),
    prevTex: { value: null }, prevP: { value: new THREE.Vector4() }, prevK: { value: new THREE.Vector4() }, prevB: { value: Array.from({ length: BANDS }, () => new THREE.Vector4(1, 1, 1, 1)) }, prevM: { value: new THREE.Vector2(1, 0) },
  };
  const prevU = { hdriTex: U.prevTex, hdriP: U.prevP, hdriK: U.prevK, hdriB: U.prevB, hdriCon: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, defines: { SKY_Q: 1 } });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1e6; mesh.name = 'mx:sky'; mesh.userData.noGI = true; mesh.userData.noAO = true; mesh.matrixAutoUpdate = false;
  const sky = {
    mesh, U, params: null, type: '',
    resolve(type, over = {}) {
      let base = SKIES[type];
      if (!base && (typeof type === 'number' || /^#|^rgb/.test(String(type)))) base = { ...SKIES.white, zenith: type, horizon: type, ground: type, gain: 1 };
      base = base || SKIES.overcast;
      const p = { glow: '#000000', flat: 0, hidden: 0, ...base, ...over };
      const g = p.gain, c = v => new THREE.Color(v).multiplyScalar(g);
      return { ...p, zenith: c(p.zenith), horizon: c(p.horizon), ground: c(p.ground), glow: new THREE.Color(p.glow).multiplyScalar(p.glowGain ?? 0.12) };
    },
    apply(p, sunDir, sunCol, fogCol, fogMix) {
      sky.params = p;
      U.zenith.value.copy(p.zenith); U.horizon.value.copy(p.horizon); U.ground.value.copy(p.ground); U.glowCol.value.copy(p.glow);
      U.sunDir.value.copy(sunDir); U.sunCol.value.copy(sunCol); U.fogCol.value.copy(fogCol);
      U.cl.value.set(p.clouds, p.cloudDark, p.cloudScale, sky.t);
      U.sk.value.set(p.sunGlow, p.sunDisc, p.city, p.stars);
      U.ex.value.set(p.storm, sky.bolt, p.flat ? 0 : fogMix, p.flat ? 1 : 0);
      mesh.visible = !p.hidden;
      sky.speed = p.speed;
    },
    // fit: from fitSky, or {id, rot, tint} for a whole panorama. null returns to the procedural sky.
    photo: null,
    setPhoto(fit, tex, weight = 1) {
      sky.photo = fit || null; U.prevM.value.y = 0; U.prevTex.value = null;
      if (!fit || !bindHdri(U, fit.id, tex, fit.rot, fit.tint || [1, 1, 1], weight, fit)) { U.hdriK.value.w = 0; U.hdriTex.value = null; }
    },
    // Lay `share` of another fitted sky over the current one.
    blendFrom(fit, tex, share) {
      if (!fit?.gains || !bindHdri(prevU, fit.id, tex, fit.rot, fit.tint || [1, 1, 1], 1, fit)) return;
      U.prevM.value.set(prevU.hdriCon.value, share);
    },
    t: 0, bolt: 0, speed: 1,
    dispose() { mesh.geometry.dispose(); mat.dispose(); },
    update(dt) { sky.t += dt * sky.speed; U.cl.value.w = sky.t; U.ex.value.y = sky.bolt; },
    setQuality(q) { const v = q.detail > 0 ? 1 : 0; if (mat.defines.SKY_Q !== v) { mat.defines.SKY_Q = v; mat.needsUpdate = true; } },
    // CPU estimate of incoming radiance, for GI and fx.
    radiance(x, y, z, out = [0, 0, 0]) {
      const f = sky.photo, p = sky.params;
      if (!f?.at || !p || p.flat) return sky.plain(x, y, z, out);
      f.at(x, y, z, out);
      if (y < 0) { const gk = Math.min(1, -y / 0.08); out[0] += (p.ground.r - out[0]) * gk; out[1] += (p.ground.g - out[1]) * gk; out[2] += (p.ground.b - out[2]) * gk; }
      return out;
    },
    // Closer to what the procedural dome draws, for fitting a photograph to it.
    drawn(x, y, z, out = [0, 0, 0]) {
      const p = sky.params; if (!p || p.flat) return sky.plain(x, y, z, out);
      const up = Math.max(y, 0), k = Math.pow(up, 0.45), ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const sd = Math.max(0, x * U.sunDir.value.x + y * U.sunDir.value.y + z * U.sunDir.value.z);
      const glow = p.sunGlow * (Math.pow(sd, 6) * 0.25 + Math.pow(sd, 48) * 0.5);
      const city = p.city * 0.6 * Math.exp(-up * 7), cityC = p.city * 0.6 * (0.25 + 0.75 * Math.exp(-up * 3)) * 0.8;
      let c = 0, thick = 0;
      for (let i = 0; i < 9; i++) { const n = 0.3 + i * 0.05, d = ss(1 - p.clouds - 0.15, 1 - p.clouds + 0.35, n + p.clouds * 0.25); c += d / 9; thick += ss(0.2, 1, d) / 9; }
      const cover = p.clouds > 0.01 ? c * ss(-0.02, 0.18, y) : 0, th = c > 0 ? thick / c * 0.8 : 0;
      const ch = ['r', 'g', 'b'], base = ch.map(q => (p.horizon[q] + p.zenith[q]) * 0.5), avg = (base[0] + base[1] + base[2]) / 3;
      ch.forEach((q, i) => {
        const sc = U.sunCol.value[q], v = p.horizon[q] + (p.zenith[q] - p.horizon[q]) * k + sc * glow + p.glow[q] * city;
        let cc = (base[i] + (avg - base[i]) * 0.3) * (1.25 + (p.cloudDark - 1.25) * Math.min(1, th * 1.15) * 0.8) + sc * p.sunGlow * Math.pow(sd, 5) * (1 - th * 0.7) * 0.6 + p.glow[q] * cityC * (0.4 + th);
        if (p.storm > 0.01) cc += (sky.plain(x, y, z, _o)[i] - cc) * p.storm;
        out[i] = v + (cc - v) * cover;
      });
      return out;
    },
    // The same for the procedural sky alone.
    plain(x, y, z, out = [0, 0, 0]) {
      const p = sky.params; if (!p) { out[0] = out[1] = out[2] = 0; return out; }
      if (p.flat) { out[0] = p.horizon.r; out[1] = p.horizon.g; out[2] = p.horizon.b; return out; }
      const up = Math.max(y, 0), k = Math.pow(up, 0.45), gk = y < 0 ? Math.min(1, -y / 0.08) : 0;
      const sd = Math.max(0, x * U.sunDir.value.x + y * U.sunDir.value.y + z * U.sunDir.value.z), s = p.sunGlow * Math.pow(sd, 6) * 0.25;
      const city = p.city * 0.6 * Math.exp(-up * 5), ck = 1 - p.clouds * (1 - p.cloudDark) * 0.35;
      ['r', 'g', 'b'].forEach((ch, i) => { let v = (p.horizon[ch] + (p.zenith[ch] - p.horizon[ch]) * k) * ck + U.sunCol.value[ch] * s + p.glow[ch] * city; out[i] = v + (p.ground[ch] - v) * gk; });
      return out;
    },
  };
  return sky;
}
