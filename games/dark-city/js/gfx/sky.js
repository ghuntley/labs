// The sky behind the city, image-based light from HDR panoramas, and reflection probes.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { META } from './meta.js';
import { U } from './shared.js';

const vert = 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }';
const HEAD = `
uniform sampler2D tSky; uniform float uRot, uRange, uI; varying vec3 vDir;
vec3 pano(vec3 d){ float u = atan(d.z, d.x) / 6.2831853 + 0.5 + uRot; float v = 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265;
  vec3 e = textureLod(tSky, vec2(u, clamp(v, 0.002, 0.998)), 0.0).rgb; return e * e * uRange; }`;

const skyFrag = HEAD + `
uniform sampler2D uNoise; uniform float uMode, uTime, uClouds, uStars, uDisc, uFogMix;
uniform vec3 uTop, uHor, uGlow, uSunDir, uSunCol, uFog, uTint;
float h31(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gPx;
vec3 stars(vec3 d, float n, float th){
  vec3 q = d * n; vec3 id = floor(q); float r = h31(id); if (r < th) return vec3(0.0);
  vec3 o = fract(q) - 0.5 - (vec3(h31(id + 1.7), h31(id + 3.1), h31(id + 5.3)) - 0.5) * 0.5;
  o -= d * dot(o, d); // measured across the line of sight
  float m = fract(r * 911.0); float rad = clamp(gPx * n * (0.8 + 0.7 * m), 0.03, 0.24);
  float s = 1.0 - smoothstep(0.0, rad, length(o));
  float fade = min(1.0, 0.24 / max(gPx * n, 1e-3));
  return mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.95, 0.85), fract(r * 77.0)) * s * s * (0.2 + 2.2 * m * m * m) * fade;
}
void main(){
  vec3 d = normalize(vDir); float h = max(d.y, 0.0); vec3 c;
  gPx = length(fwidth(d));
  float sd = max(dot(d, uSunDir), 0.0);
  if (uMode < 0.5) { // overcast night over a city: no moon, cloud lit from below
    c = mix(uHor, uTop, pow(h, 0.4));
    vec3 e = pano(vec3(d.x, max(d.y, 0.02), d.z));
    float cl = dot(e, vec3(0.33));
    vec2 cp = d.xz / (h + 0.12);
    float n = texture2D(uNoise, cp * 0.06 + uTime * 0.002).r * 0.65 + texture2D(uNoise, cp * 0.17 + uTime * 0.003).g * 0.45;
    float cover = smoothstep(0.35, 0.8, n * 0.8 + cl * 0.5) * uClouds;
    float az = 0.6 + 0.4 * sin(atan(d.z, d.x) * 2.0 + 1.0);
    c += uGlow * exp(-h * 7.0) * az;
    c = mix(c, uTop * 1.5 + (uGlow * 1.6 + uHor * 0.6) * exp(-h * 3.0) * (0.5 + cl), cover * 0.75 * smoothstep(0.0, 0.12, h));
    c += uSunCol * pow(sd, 8.0) * 0.02;
    if (uStars > 0.0) c += stars(d, 160.0, 0.996) * uStars * (1.0 - cover) * smoothstep(0.05, 0.3, h);
    c *= uI;
  } else if (uMode < 1.5) {
    c = pano(vec3(d.x, max(d.y, 0.0), d.z)) * uI * uTint;
    c += uSunCol * (pow(sd, 8.0) * 0.05 + pow(sd, 200.0) * 0.3 + smoothstep(0.99985, 0.99995, sd) * 12.0) * uDisc;
  } else if (uMode < 2.5) { // open space
    float bd = dot(d, normalize(vec3(0.5, 0.6, 0.62))) * 3.0; float band = exp(-bd * bd);
    vec2 sp = vec2(atan(d.z, d.x), d.y);
    float neb = texture2D(uNoise, sp * vec2(0.6, 1.2)).r * texture2D(uNoise, sp * vec2(1.7, 3.0) + 0.3).g;
    c = vec3(0.0015, 0.0025, 0.004) + vec3(0.012, 0.022, 0.036) * band * smoothstep(0.1, 0.45, neb) + vec3(0.004, 0.01, 0.014) * smoothstep(0.25, 0.5, neb);
    c += stars(d, 140.0, 0.975) + stars(d, 260.0, 0.95 - band * 0.05) * 0.6 + stars(d, 420.0, 0.94 - band * 0.08) * 0.4;
    c += uSunCol * (pow(sd, 400.0) * 2.0 + pow(sd, 40.0) * 0.03) * uDisc;
    gl_FragColor = vec4(c * uI, 1.0); return;
  } else { gl_FragColor = vec4(mix(uHor, uTop, smoothstep(0.0, 0.6, h)), 1.0); return; }
  c = mix(c, uFog, uFogMix * (1.0 - smoothstep(-0.02, 0.25, d.y)));
  c = mix(c, uFog, smoothstep(0.0, 0.06, -d.y));
  gl_FragColor = vec4(c, 1.0);
}`;

const envFrag = HEAD + `
uniform vec3 uTint, uGround, uAdd; uniform float uSat, uPure;
void main(){
  vec3 d = normalize(vDir); vec3 c = pano(d);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, uSat), 0.0) * uTint * uI + uAdd;
  if (uPure > 0.5) c = mix(c, uGround, smoothstep(0.0, 0.1, -d.y));
  gl_FragColor = vec4(c, 1.0);
}`;

const MODES = { night: 0, photo: 1, space: 2, flat: 3, none: 3 };

export class Sky {
  constructor(r, G, T, track) {
    Object.assign(this, { r, G, T, track });
    const C = () => U(new THREE.Color());
    this.u = { tSky: U(null), uNoise: G.uNoise, uTime: G.uTime, uRot: U(0), uRange: U(4), uI: U(1), uMode: U(0), uClouds: U(0.5), uStars: U(0), uDisc: U(0), uFogMix: U(0.5),
      uTop: C(), uHor: C(), uGlow: C(), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunCol: C(), uFog: C(), uTint: C() };
    this.geo = new THREE.SphereGeometry(50, 32, 16);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000; this.mesh.name = 'sky'; this.mesh.userData.gfx = false;
    this.maps = new Map(); this.cache = new Map();
    if (T.env) {
      this.pm = new THREE.PMREMGenerator(r);
      this.eu = { tSky: U(null), uRot: U(0), uRange: U(4), uI: U(1), uSat: U(1), uPure: U(0), uTint: C(), uGround: C(), uAdd: C() };
      this.envMesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: this.eu, vertexShader: vert, fragmentShader: envFrag, side: THREE.BackSide, depthWrite: false }));
      this.envMesh.frustumCulled = false; this.envScene = new THREE.Scene();
    }
  }
  load(name) {
    if (!META.env[name]) name = 'room';
    if (!this.maps.has(name)) {
      const max = this.T.env >= 256 ? 2048 : 1024;
      const p = assets.texture(`gfx/env/${name}.webp`, { srgb: false, mips: false, max }).then(t => { t.wrapS = THREE.RepeatWrapping; t.userData.info = META.env[name]; p.tex = t; return t; });
      this.maps.set(name, p); this.track(p.catch(() => {}));
    }
    return this.maps.get(name);
  }
  rot(name, dir) { const i = META.env[name]; return i ? i.u - (Math.atan2(dir.z, dir.x) / (Math.PI * 2) + 0.5) : 0; }

  // Filtered light from a panorama. Resolves to { tex, avg }.
  async env(look, dir) {
    if (!this.pm) return null;
    const name = META.env[look.env] ? look.env : 'room', info = META.env[name];
    const rot = info.sky ? this.rot(name, dir) : 0;
    const key = [name, look.envTint, look.envSat, rot.toFixed(2)].join();
    if (this.cache.has(key)) { const e = this.cache.get(key); this.cache.delete(key); this.cache.set(key, e); return e; }
    const t = await this.load(name).catch(() => null); if (!t || this.dead) return null;
    if (this.cache.has(key)) return this.cache.get(key);
    const u = this.eu;
    u.tSky.value = t; u.uRange.value = info.range; u.uRot.value = rot; u.uSat.value = look.envSat; u.uTint.value.setRGB(...look.envTint); u.uPure.value = info.sky;
    const l = info.avg[0] * 0.2126 + info.avg[1] * 0.7152 + info.avg[2] * 0.0722;
    const avg = info.avg.map((c, i) => (l + (c - l) * look.envSat) * look.envTint[i]);
    u.uGround.value.setRGB(avg[0] * 0.3, avg[1] * 0.28, avg[2] * 0.25);
    this.envScene.add(this.envMesh);
    const rt = this.pm.fromScene(this.envScene, 0.02, 0.1, 100);
    this.envScene.remove(this.envMesh);
    const e = { rt, tex: rt.texture, avg };
    this.cache.set(key, e);
    while (this.cache.size > (this.T.env >= 256 ? 6 : 3)) { const k0 = this.cache.keys().next().value; const old = this.cache.get(k0); if (old.tex === this.inUse) { this.cache.delete(k0); this.cache.set(k0, old); continue; } old.rt.dispose(); this.cache.delete(k0); }
    return e;
  }

  set(look, dir) {
    const u = this.u, mode = MODES[look.sky] ?? 0;
    this.mesh.visible = look.sky !== 'none';
    u.uMode.value = mode; u.uI.value = look.skyI; u.uClouds.value = look.clouds; u.uStars.value = look.stars; u.uDisc.value = look.disc;
    u.uTop.value.setRGB(...look.skyTop); u.uHor.value.setRGB(...look.skyHor); u.uGlow.value.setRGB(...look.skyGlow);
    u.uSunDir.value.copy(dir); u.uSunCol.value.setRGB(...look.sunCol).multiplyScalar(look.sunI); u.uFog.value.setRGB(...look.fogCol);
    u.uFogMix.value = Math.min(0.9, 0.3 + look.fog * 30); u.uTint.value.setRGB(...(look.skyTint || [1, 1, 1]));
    const name = look.skyMap;
    if (mode < 2 && META.env[name]) {
      this.want = name;
      const use = t => { if (this.want !== name || this.dead) return; u.tSky.value = t; u.uRange.value = META.env[name].range; u.uRot.value = this.rot(name, dir); };
      const p = this.load(name); if (p.tex) use(p.tex); else { if (mode === 1) u.uMode.value = 3, u.uTop.value.setRGB(...META.env[name].zen), u.uHor.value.setRGB(...look.fogCol); p.then(t => { use(t); if (this.want === name) u.uMode.value = mode; }).catch(() => {}); }
    }
  }

  // Photographs the surroundings from one point.
  probe(scene, at, size, far = 300) {
    if (!this.pm) return null;
    if (!this.cube) {
      this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
      this.cubeCam = new THREE.CubeCamera(0.1, far, this.cube);
      this.wrap = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { tC: U(this.cube.texture) }, vertexShader: vert,
        fragmentShader: 'uniform samplerCube tC; varying vec3 vDir; void main(){ vec3 c = textureCube(tC, vDir).rgb; gl_FragColor = vec4(clamp(c, 0.0, 16.0), 1.0); }' }));
      this.wrap.frustumCulled = false;
    }
    this.cubeCam.position.copy(at); this.cubeCam.updateMatrixWorld(true);
    const keep = this.mesh.position.clone(); this.mesh.position.copy(at);
    this.cubeCam.update(this.r, scene); this.mesh.position.copy(keep);
    this.envScene.add(this.wrap);
    const old = this.room; this.room = this.pm.fromScene(this.envScene, 0, 0.1, 100);
    this.envScene.remove(this.wrap); old?.dispose();
    return this.room.texture;
  }
  dropProbe() { this.room?.dispose(); this.room = null; }
  dispose() {
    this.dead = true;
    for (const e of this.cache.values()) e.rt.dispose();
    for (const p of this.maps.values()) p.then(t => assets.release(t)).catch(() => {});
    this.dropProbe(); this.cube?.dispose(); this.pm?.dispose(); this.geo.dispose(); this.mesh.material.dispose(); this.envMesh?.material.dispose(); this.wrap?.material.dispose();
  }
}
