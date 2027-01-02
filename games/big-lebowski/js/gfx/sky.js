// Photographic skies, a procedural night sky and image-based light.
import * as THREE from './three.js';
import { tex, forget, cached, once } from './assets.js';
import { META } from './meta.js';
import { G } from './materials.js';

const vert = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const frag = `
uniform sampler2D tSky; uniform sampler2D uNoise; uniform float uRot, uI, uNight, uFull, uTime, uEnv, uFogMix, uDisc, uRange;
uniform vec3 uSunDir, uSunCol, uFog, uGround, uTint, uCity, uSmogC; uniform vec4 uSmog; // x amount, y height, z desaturation, w stars
varying vec3 vDir;
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float az = atan(d.z, d.x); float el = asin(clamp(d.y, -1.0, 1.0));
  vec3 c;
  if (uNight > 0.5) {
    float h = max(d.y, 0.0);
    c = mix(vec3(0.030, 0.040, 0.065), vec3(0.004, 0.007, 0.016), pow(h, 0.45)) * uTint;
    // the glow a city throws up into its own haze
    vec3 city = uCity * (exp(-h * 7.0) * 0.8 + exp(-h * 2.2) * 0.25) * (0.8 + 0.4 * texture2D(uNoise, vec2(az * 0.6, 0.3)).r);
    c += city;
    float md = max(dot(d, uSunDir), 0.0);
    c += (vec3(0.10, 0.13, 0.2) * pow(md, 12.0) * 0.6 + vec3(0.2, 0.25, 0.35) * pow(md, 300.0)) * uDisc;
    if (uEnv < 0.5) {
      vec3 q = d * 220.0; vec3 id = floor(q); float r = h31(id);
      vec3 o = fract(q) - 0.5; float st = step(0.9965, r) * (1.0 - smoothstep(0.0, 0.35, length(o)));
      c += vec3(0.8, 0.9, 1.0) * st * (0.4 + 2.5 * fract(r * 911.0)) * smoothstep(0.02, 0.3, h) * uSmog.w;
      float bd = dot(d, normalize(vec3(0.6, 0.3, 0.74))) * 4.0; float band = exp(-bd * bd);
      c += vec3(0.012, 0.014, 0.02) * band * texture2D(uNoise, d.xz * 1.5).r * 2.0 * smoothstep(0.0, 0.4, h) * uSmog.w;
      vec3 mx = normalize(cross(uSunDir, vec3(0, 1, 0))); vec3 my = cross(mx, uSunDir);
      vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.028;
      float disc = (1.0 - smoothstep(0.94, 1.0, length(mp))) * step(0.0, dot(d, uSunDir));
      float lit = smoothstep(-0.2, 0.2, mp.x + 0.15);
      c += disc * lit * vec3(2.4, 2.4, 2.2) * (0.7 + 0.5 * texture2D(uNoise, mp * 0.3).g) * step(0.5, uDisc);
      vec2 cp = d.xz / (h + 0.08);
      float cl = smoothstep(0.5, 0.8, texture2D(uNoise, cp * 0.08 + uTime * 0.004).r * 0.7 + texture2D(uNoise, cp * 0.23 + uTime * 0.006).g * 0.4);
      c = mix(c, vec3(0.02, 0.026, 0.04) * uTint + city * 1.6 + uCity * 0.12 + vec3(0.08, 0.1, 0.14) * pow(md, 6.0) * uDisc, cl * 0.7 * smoothstep(0.0, 0.15, h));
      vec3 e = texture2D(tSky, vec2(az / 6.2831853 + 0.5 + uRot, (1.0 - max(el, 0.0) / 1.5707963) * (64.0 / 65.0))).rgb;
      c += e * e * uRange * vec3(0.012, 0.016, 0.026) * uTint * smoothstep(0.0, 0.2, h);
    } else { // moonlit cloud from the photographed night sky
      vec3 e = texture2D(tSky, vec2(az / 6.2831853 + 0.5 + uRot, clamp((1.0 - max(el, 0.0) / 1.5707963) * (64.0 / 65.0), 0.002, 0.998))).rgb;
      c = mix(c * 6.0, e * e * uRange * vec3(0.16, 0.2, 0.3) * uTint + uCity * 2.0, 0.6); }
    c *= uI;
  } else {
    float u = az / 6.2831853 + 0.5 + uRot;
    float v = uFull > 0.5 ? 0.5 - el / 3.14159265 : (1.0 - max(el, 0.0) / 1.5707963) * (64.0 / 65.0);
    vec3 e = texture2D(tSky, vec2(u, clamp(v, 0.002, 0.998))).rgb;
    c = e * e * uRange * uI;
    if (uFull < 0.5) {
      float sd = max(dot(d, uSunDir), 0.0);
      c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), uSmog.z) * uTint;
      // a band of smog lying on the horizon, brightest toward the sun
      float band = exp(-max(d.y, 0.0) / max(uSmog.y, 0.01)) * uSmog.x;
      vec2 hz = normalize(d.xz + 1e-5), hs = normalize(uSunDir.xz + 1e-5); float tow = max(dot(hz, hs), 0.0);
      c = mix(c, uSmogC * (0.85 + 0.6 * tow * tow * tow) + uSunCol * pow(sd, 5.0) * 0.12, clamp(band, 0.0, 1.0));
      c += uSunCol * (pow(sd, 8.0) * 0.06 + pow(sd, 200.0) * 0.3) * uDisc;
      if (uEnv < 0.5) c += uSunCol * smoothstep(0.99985, 0.99995, sd) * 12.0 * uDisc;
    }
  }
  if (uFull < 0.5) {
    c = mix(c, uFog, uFogMix * (1.0 - smoothstep(-0.02, 0.22, d.y)));
    c = mix(c, uEnv > 0.5 ? uGround : uFog, smoothstep(0.0, 0.08, -d.y));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export class Sky {
  constructor(renderer, hd = false) {
    this.r = renderer; this.hd = hd; this.pm = new THREE.PMREMGenerator(renderer);
    this.u = { tSky: { value: null }, uNoise: G.uNoise, uTime: G.uTime, uRot: { value: 0 }, uI: { value: 1 }, uNight: { value: 0 }, uFull: { value: 0 }, uEnv: { value: 0 },
      uFogMix: { value: 0.5 }, uDisc: { value: 1 }, uRange: { value: 8 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uFog: { value: new THREE.Color() },
      uGround: { value: new THREE.Color(0.1, 0.1, 0.08) }, uTint: { value: new THREE.Color(1, 1, 1) },
      uCity: { value: new THREE.Color(0, 0, 0) }, uSmogC: { value: new THREE.Color() }, uSmog: { value: new THREE.Vector4(0, 0.1, 0, 1) } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, fog: false });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.envScene = new THREE.Scene(); this.cache = new Map();
  }
  async load(name) {
    const f = `sky/${name}${this.hd && name !== 'room' && name !== 'chapel' ? '_hd' : ''}.webp`;
    const a = await tex(f, { srgb: false, flip: false, mips: false });
    a.wrapS = THREE.RepeatWrapping; a.userData.range = META.sky[name].range;
    // the sharper skies are large, so only the latest few stay in memory
    if (f.endsWith('_hd.webp')) {
      this.recent = [f, ...(this.recent || []).filter(k => k !== f)];
      for (const k of this.recent.splice(3)) { const key = 't:' + k; if (cached(key).length) { once(key).then(o => { o.dispose(); o.image?.close?.(); }); forget(key); } }
    }
    return a;
  }
  async apply(look, sunDir, key, indoorEnv, wanted) {
    const name = look.sky, info = META.sky[name];
    const t = await this.load(name), u = this.u, env = indoorEnv && await this.load(indoorEnv);
    if (wanted && !wanted()) return null; // overtaken by a later change of light
    const az = Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) + 0.5;
    u.tSky.value = t; u.uRange.value = info.range; u.uRot.value = info.u - az; u.uI.value = look.skyI; u.uNight.value = look.night ? 1 : 0; u.uFull.value = 0;
    u.uSunDir.value.copy(sunDir); u.uSunCol.value.setRGB(...look.sunCol).multiplyScalar(look.sunI);
    u.uFog.value.setRGB(...look.fogCol); u.uFogMix.value = look.fogMix ?? Math.min(0.9, 0.25 + look.fog * 30); u.uDisc.value = look.night ? (look.moon ?? 1) : (look.disc ?? Math.min(1, look.sunI / 2.5));
    u.uTint.value.setRGB(...(look.skyTint || [1, 1, 1])); u.uCity.value.setRGB(...(look.city || [0, 0, 0]));
    u.uSmogC.value.setRGB(...(look.smogCol || look.fogCol)); u.uSmog.value.set(look.smog || 0, look.smogH || 0.12, look.desat || 0, look.stars ?? 1);
    const ck = key + (indoorEnv || '') + JSON.stringify([look.sky, look.skyTint, look.city, look.smog, look.smogCol, look.skyI, look.sunI]);
    if (!this.cache.has(ck)) {
      const saved = { t: u.tSky.value, n: u.uNight.value, i: u.uI.value };
      if (indoorEnv) { u.tSky.value = env; u.uRange.value = env.userData.range; u.uFull.value = 1; u.uNight.value = 0; u.uI.value = 1; }
      u.uEnv.value = 1; u.uGround.value.setRGB(...look.fogCol).multiplyScalar(look.night ? 4 : 0.35);
      if (!look.night) u.uGround.value.lerp(new THREE.Color(0.16, 0.14, 0.1).multiplyScalar(0.5 + look.sunI * 0.25), 0.4);
      const m = new THREE.Mesh(this.mesh.geometry, this.mat); m.frustumCulled = false; this.envScene.add(m);
      const rt = this.pm.fromScene(this.envScene, 0.02, 0.1, 200); this.envScene.remove(m);
      u.uEnv.value = 0; u.uFull.value = 0; u.tSky.value = saved.t; u.uRange.value = info.range; u.uNight.value = saved.n; u.uI.value = saved.i;
      if (this.cache.size > (this.hd ? 6 : 2)) { const k0 = this.cache.keys().next().value; this.cache.get(k0).dispose(); this.cache.delete(k0); }
      this.cache.set(ck, rt);
    }
    return this.cache.get(ck).texture;
  }
  // A probe of the room itself, so that polished things mirror the walls around them.
  probe(scene, at, size) {
    if (!this.cube || this.cube.width !== size) { this.cube?.dispose(); this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cubeCam = new THREE.CubeCamera(0.1, 400, this.cube); }
    this.cubeCam.position.copy(at); this.cubeCam.updateMatrixWorld(true);
    const keep = this.mesh.position.clone(); this.mesh.position.copy(at);
    this.cubeCam.update(this.r, scene); this.mesh.position.copy(keep);
    // filtered through the same path as the skies, so that no shader has to be rebuilt
    if (!this.wrap) { this.wrap = new THREE.Mesh(this.mesh.geometry, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tC: { value: null } }, vertexShader: vert,
      fragmentShader: 'uniform samplerCube tC; varying vec3 vDir; void main(){ gl_FragColor = vec4(min(textureCube(tC, vDir).rgb, vec3(24.0)), 1.0); }' })); this.wrap.frustumCulled = false; }
    this.wrap.material.uniforms.tC.value = this.cube.texture; this.envScene.add(this.wrap);
    this.room?.dispose(); this.room = this.pm.fromScene(this.envScene, 0, 0.1, 200); this.envScene.remove(this.wrap);
    return this.room.texture;
  }
}
