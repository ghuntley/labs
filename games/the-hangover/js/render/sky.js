// Sky dome and image-based light, both drawn from the same HDRI.
import * as THREE from '../../vendor/three.js';
import { META } from './meta.js';
import { color } from './materials.js';

const VS = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;
const FS = `
varying vec3 vDir;
uniform sampler2D tSky; uniform vec4 uA; // range, turn, full, loaded
uniform float uK, uSat, uEnv, uDisc; uniform vec3 uTint, uGround, uFogC, uSunDir, uSunC, uGlow, uZen, uHor; uniform float uFogK; uniform vec3 uLow, uHigh; uniform vec2 uGrad; // x gradient mix, y depth
vec3 dec(vec4 t, float r){ return (exp2(t.rgb * log2(1.0 + 24.0 * r)) - 1.0) / 24.0; }
vec3 look(sampler2D t, vec4 P, vec3 d){
  if (P.w < 0.5) return mix(uHor, uZen, pow(clamp(d.y, 0.0, 1.0), 0.45));
  float u = atan(d.z, d.x) / 6.2831853 + 0.5 + P.y;
  float v = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265 + 0.5;
  if (P.z < 0.5) v = clamp((v - 0.5) / 0.515625 + 0.0303, 0.004, 0.998);
  return dec(textureLod(t, vec2(u, v), 0.0), P.x);
}
void main(){
  vec3 d = normalize(vDir);
  vec3 c = look(tSky, uA, d);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, uSat), 0.0) * uTint * uK;
  if (uGrad.x > 0.0 || uGrad.y > 0.0) {
    float h = clamp(d.y, 0.0, 1.0), hz = max(dot(uHor, vec3(0.2126, 0.7152, 0.0722)), 1e-3);
    // keep the clouds of the photograph as variation over the gradient
    vec3 g = mix(uLow, uHigh, pow(h, 0.55));
    float ref = mix(hz, max(dot(uZen, vec3(0.2126, 0.7152, 0.0722)), 1e-3), pow(h, 0.45));
    c = mix(c, g * clamp(l / ref, 0.6, 1.8), uGrad.x);
    c *= 1.0 - uGrad.y * smoothstep(0.02, 0.6, h);
  }
  float s = max(dot(d, uSunDir), 0.0);
  if (uA.z < 0.5) {
    c += uGlow * exp(-max(d.y, 0.0) * 7.0);
    float s6 = pow(s, 6.0);
    c = mix(c, uFogC + uSunC * s6 * 0.15, uFogK * exp(-max(d.y, 0.0) * 9.0));
    c += uSunC * (pow(s, 48.0) * 0.25 + pow(s, 600.0) * 1.5) * step(-0.02, d.y);
    if (uEnv < 0.5) c += uSunC * smoothstep(0.99985, 0.99995, s) * 40.0 * uDisc;
    float below = 1.0 - smoothstep(uEnv > 0.5 ? -0.08 : -0.03, 0.0, d.y);
    c = mix(c, mix(uGround, uFogC, uEnv > 0.5 ? 0.15 : 0.6 * exp(d.y * 6.0)), below);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(renderer, tex) {
    this.r = renderer; this.tex = tex;
    const U = v => ({ value: v }), V3 = () => U(new THREE.Vector3());
    this.u = { tSky: U(null), uA: U(new THREE.Vector4(1, 0, 0, 0)), uK: U(1), uSat: U(1), uEnv: U(0), uDisc: U(1),
      uTint: V3(), uGround: V3(), uFogC: V3(), uSunDir: U(new THREE.Vector3(0, 1, 0)), uSunC: V3(), uGlow: V3(), uZen: U(new THREE.Vector3(0.15, 0.25, 0.45)), uHor: U(new THREE.Vector3(0.7, 0.8, 0.9)), uFogK: U(0.5), uLow: V3(), uHigh: V3(), uGrad: U(new THREE.Vector2()) };
    this.geo = new THREE.SphereGeometry(10, 32, 16);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false });
    this.dome = new THREE.Mesh(this.geo, this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -1000; this.dome.name = 'sky';
    this.dome.userData.hgIgnore = true;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envU = THREE.UniformsUtils.clone(this.u);
    this.envScene = new THREE.Scene();
    const em = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.envU, side: THREE.BackSide, depthWrite: false, depthTest: false }));
    em.frustumCulled = false; this.envScene.add(em);
    this.cache = new Map(); this.name = null; this.maps = new Map();
  }

  has(name) { return !!META.sky?.[name]; }
  info(name) { return META.sky?.[name] || META.sky?.clear || { u: 0.5, el: 0.7, avg: [0.4, 0.5, 0.7], hor: [0.7, 0.8, 0.9], zen: [0.15, 0.25, 0.45], range: 4 }; }

  load(name, q) {
    if (!name) return Promise.resolve(null);
    const custom = name.includes('/');
    if (!custom && (!this.has(name) || !q.tex)) return Promise.resolve(null);
    if (this.maps.has(name)) return this.maps.get(name);
    const p = custom ? this.tex.assets.hdr(name) : this.tex.load(`assets/render/sky/${name}.webp`, { srgb: false, max: q.detail < 2 ? 1024 : 0, mips: false }).then(t => { t.wrapT = THREE.ClampToEdgeWrapping; return t; });
    const r = p.catch(e => { console.warn('render: sky', e.message); return null; });
    this.maps.set(name, r); this.tex.track(r); return r;
  }

  // Rotation that puts the HDRI's sun at the azimuth of `dir`.
  turn(name, dir, extra = 0) {
    const I = this.info(name);
    if (I.full || !dir) return extra / 360;
    const u = Math.atan2(dir[2], dir[0]) / (Math.PI * 2) + 0.5;
    return I.u - u + extra / 360;
  }

  params(u, name, look, s) {
    const I = this.info(name);
    u.uA.value.set(I.range, this.turn(name, s.dir, look.skyTurn), I.full ? 1 : 0, u.uA.value.w);
    u.uZen.value.fromArray(I.zen); u.uHor.value.fromArray(I.hor);
    u.uSunDir.value.fromArray(s.dir);
  }

  set(name, look, s, q) {
    this.params(this.u, name, look, s);
    this.u.uGrad.value.set(look.skyGrad || 0, look.skyDepth || 0); if (look.skyLow) { this.u.uLow.value.fromArray(look.skyLow); this.u.uHigh.value.fromArray(look.skyHigh); }
    this.u.uK.value = look.skyK; this.u.uSat.value = look.skySat; this.u.uTint.value.fromArray(look.skyTint);
    this.u.uGround.value.copy(s.ground); this.u.uFogC.value.copy(s.fog); this.u.uSunC.value.copy(s.sun).multiplyScalar(0.5);
    const g = color(look.skyGlowColor); this.u.uGlow.value.set(g.r, g.g, g.b).multiplyScalar(look.skyGlow * 4);
    this.u.uFogK.value = Math.min(0.85, 0.25 + (look.fog.density || 0) * 150);
    this.dome.visible = !!name;
    if (name !== this.name) {
      this.name = name; this.u.uA.value.w = 0;
      if (name && !name.includes('/')) this.load(name, q).then(t => { if (t && this.name === name) { this.u.tSky.value = t; this.u.uA.value.w = 1; } });
    }
  }

  // Prefiltered light from an HDRI. Resolves to { texture, avg } where avg is its mean radiance.
  async env(name, look, s, q) {
    const I = this.info(name), custom = name?.includes('/');
    const outdoor = !I.full && !custom;
    const key = outdoor ? `${name}|${this.turn(name, s.dir, look.skyTurn).toFixed(2)}|${look.skyTint}|${look.skySat}|${s.ground.toArray().map(v => v.toFixed(2))}|${q.probe}` : `${name}|${q.probe}`;
    if (this.cache.has(key)) { const e = this.cache.get(key); this.cache.delete(key); this.cache.set(key, e); return e; }
    const t = await this.load(name, q);
    if (this.cache.has(key)) return this.cache.get(key);
    let rt, avg;
    if (custom && t) { rt = this.pmrem.fromEquirectangular(t); avg = [0.5, 0.5, 0.5]; }
    else {
      const u = this.envU; this.params(u, name, look, s);
      u.tSky.value = t; u.uA.value.w = t ? 1 : 0; u.uEnv.value = 1; u.uK.value = 1;
      if (outdoor) { u.uTint.value.fromArray(look.skyTint); u.uSat.value = look.skySat; } else { u.uTint.value.set(1, 1, 1); u.uSat.value = 1; }
      u.uGround.value.copy(s.ground); u.uFogC.value.copy(s.fog); u.uFogK.value = 0.2; u.uSunC.value.set(0, 0, 0); u.uGlow.value.set(0, 0, 0);
      rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 100, { size: q.probe >= 256 ? 256 : q.probe ? 128 : 64 });
      avg = outdoor ? I.avg.map((v, i) => v * look.skyTint[i]) : I.avg;
    }
    const e = { rt, texture: rt.texture, avg, outdoor };
    this.cache.set(key, e);
    while (this.cache.size > 6) { const [k, old] = this.cache.entries().next().value; if (old === this.current) break; old.rt.dispose(); this.cache.delete(k); }
    return e;
  }

  dispose() { for (const e of this.cache.values()) e.rt.dispose(); this.cache.clear(); this.pmrem.dispose(); this.geo.dispose(); this.mat.dispose(); }
}
