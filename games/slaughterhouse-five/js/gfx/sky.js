// Photographic skies, procedural heavens and the image-based light derived from them.
import { THREE, tex } from './assets.js';
import { SKIES } from '../texmeta.js';
import { G } from './materials.js';

const VS = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }';
const FS = `precision highp float; varying vec3 vD;
uniform sampler2D tSky, uNoise; uniform float uRot, uGain, uRange, uMode, uTime, uSunK, uStars, uHaze, uSmoke, uGroundK, uEnv, uHdri, uHdriRef;
uniform vec3 uTint, uFog, uSunDir, uSunCol, uZen, uHor, uGround;
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n2(vec2 p){ return texture2D(uNoise, p).r; }
void main(){
  vec3 d = normalize(vD); vec3 c;
  float cs = cos(uRot), sn = sin(uRot); vec3 r = vec3(cs * d.x - sn * d.z, d.y, sn * d.x + cs * d.z);
  if (uMode < 0.5) {
    vec2 uv = vec2(atan(r.z, r.x) / 6.2831853 + 0.5, asin(clamp(max(r.y, 0.01), -1.0, 1.0)) / 3.14159265 + 0.5);
    if (uEnv > 0.5) uv.y = asin(clamp(r.y, -1.0, 1.0)) / 3.14159265 + 0.5;
    c = texture2D(tSky, uv, 0.0).rgb; c = c * c * uRange * uGain * uTint;
  } else if (uMode < 1.5) { // gradient with drifting cloud
    c = mix(uHor, uZen, pow(clamp(d.y, 0.0, 1.0), 0.5));
    if (d.y > 0.0) { vec2 p = d.xz / (d.y + 0.12); float n = n2(p * 0.05 + uTime * 0.002) * 0.65 + texture2D(uNoise, p * 0.13 + uTime * 0.003).g * 0.35;
      c = mix(c, uTint * (0.6 + n * 0.8), smoothstep(0.42, 0.75, n) * uSmoke * smoothstep(0.0, 0.2, d.y)); }
  } else if (uMode < 2.5) { // Tralfamadorian heaven: luminous strands
    c = mix(uHor, uZen, pow(clamp(d.y * 0.5 + 0.5, 0.0, 1.0), 0.8));
    vec2 p = vec2(atan(d.z, d.x), d.y);
    for (int i = 0; i < 5; i++) { float f = float(i);
      float y = 0.15 + f * 0.13 + sin(p.x * (2.0 + f) + f * 1.7 + uTime * 0.03) * 0.12 + sin(p.x * 7.0 + f) * 0.02;
      float s = exp(-abs(p.y - y) * 160.0) + exp(-abs(p.y - y) * 18.0) * 0.12;
      c += mix(vec3(0.4, 1.0, 0.6), vec3(0.8, 0.4, 1.0), fract(f * 0.37)) * s * (0.5 + 0.5 * sin(p.x * 3.0 + f * 2.0)) * 0.8; }
    float neb = n2(p * vec2(0.3, 0.6)) ; c += uTint * smoothstep(0.4, 0.9, neb) * 0.5;
  } else { // void
    float n = n2(d.xy * 0.3 + uTime * 0.01) * n2(d.zy * 0.4 - uTime * 0.013);
    c = mix(uHor, uZen, d.y * 0.5 + 0.5) * (0.6 + n * 1.6);
  }
  if (uHdri > 0.0 && uMode > 0.5) { // photographed light and cloud carried into painted heavens
    vec2 hv = vec2(atan(r.z, r.x) / 6.2831853 + 0.5, asin(clamp(uEnv > 0.5 ? r.y : max(r.y, 0.01), -1.0, 1.0)) / 3.14159265 + 0.5);
    vec3 h = texture2D(tSky, hv, 0.0).rgb; h = h * h * uRange / uHdriRef;
    float hl = dot(h, vec3(0.2126, 0.7152, 0.0722));
    vec3 shape = mix(vec3(hl), h, 0.35);
    c *= uEnv > 0.5 ? mix(vec3(1.0), clamp(shape, 0.4, 3.0), uHdri) : mix(vec3(1.0), clamp(shape, 0.8, 1.25), uHdri * 0.4);
  }
  if (uStars > 0.0 && d.y > -0.1) { vec3 g = floor(d * 260.0); float s = h3(g); if (s > 0.996) { vec3 o = fract(d * 260.0) - 0.5; c += vec3(0.9, 0.95, 1.0) * smoothstep(0.5, 0.0, length(o)) * uStars * (s - 0.996) * 600.0; } }
  float sd = max(dot(d, uSunDir), 0.0);
  c += uSunCol * uSunK * (pow(sd, 8.0) * 0.25 + pow(sd, 90.0) * 0.6 + (uEnv > 0.5 ? 0.0 : smoothstep(0.9993, 0.9997, sd) * 12.0));
  if (uMode < 2.5) c = mix(c, uFog, uHaze * exp(-max(d.y, 0.0) * 7.0));
  if (d.y < 0.0 && uMode < 2.5) c = mix(c, uEnv > 0.5 ? uGround : uFog, uEnv > 0.5 ? uGroundK : smoothstep(0.0, -0.08, d.y));
  if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0 && c.r + c.g + c.b < 1e5)) c = vec3(0.0);
  gl_FragColor = vec4(c, 1.0);
}`;

export class Sky {
  constructor(renderer) {
    this.r = renderer; this.pm = new THREE.PMREMGenerator(renderer);
    const C = () => ({ value: new THREE.Color() });
    this.u = { tSky: { value: null }, uNoise: G.uNoise, uTime: G.uTime, uRot: { value: 0 }, uGain: { value: 1 }, uRange: { value: 8 }, uMode: { value: 0 }, uSunK: { value: 0 }, uStars: { value: 0 }, uHaze: { value: 0.5 },
      uSmoke: { value: 0 }, uGroundK: { value: 1 }, uEnv: { value: 0 }, uHdri: { value: 0 }, uHdriRef: { value: 1 }, uTint: C(), uFog: C(), uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: C(), uZen: C(), uHor: C(), uGround: C() };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, side: THREE.BackSide, depthWrite: false, fog: false });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.envScene = new THREE.Scene(); this.envMesh = new THREE.Mesh(this.mesh.geometry, this.mat); this.envMesh.frustumCulled = false; this.envScene.add(this.envMesh);
  }
  apply(o, sunDir) {
    const u = this.u, mode = o.mode || 'photo';
    u.uMode.value = { photo: 0, grad: 1, alien: 2, void: 3 }[mode];
    const meta = SKIES[o.sky || o.hdri];
    u.uHdri.value = o.mode && o.hdri ? (o.hdriK ?? 0.7) : 0; u.uHdriRef.value = meta ? Math.max(0.05, (meta.hor[1] + meta.zen[1]) * 0.5) : 1;
    let rot = 0;
    if (meta && sunDir && !o.indoor) rot = Math.atan2(meta.sun[2], meta.sun[0]) - Math.atan2(sunDir.z, sunDir.x);
    u.uRange.value = meta?.rng || 8; u.uRot.value = rot; u.uGain.value = o.gain ?? 1; u.uTint.value.set(o.tint || '#ffffff');
    if (o.tintK) u.uTint.value.multiplyScalar(o.tintK);
    u.uFog.value.copy(o.fog || new THREE.Color()); u.uHaze.value = o.indoor ? 0 : o.haze ?? 0.6;
    u.uSunDir.value.copy(sunDir || new THREE.Vector3(0, 1, 0)); u.uSunCol.value.set(o.sunCol || '#ffffff'); u.uSunK.value = o.sunK ?? 0;
    u.uStars.value = o.stars || 0; u.uSmoke.value = o.smoke || 0;
    u.uZen.value.set(o.zen || '#203050').multiplyScalar(o.k ?? 1); u.uHor.value.set(o.hor || '#8090a0').multiplyScalar(o.k ?? 1);
    u.uGround.value.set(o.ground || '#404040').multiplyScalar(o.groundK ?? 0.5); u.uGroundK.value = o.indoor ? 0 : 1;
  }
  /** env: lighting description; bg: visible background (defaults to env). */
  async set(env, bg, sunDir, token) {
    const se = env.sky || env.hdri, sb = bg && (bg.sky || bg.hdri);
    const [te, tb] = await Promise.all([se ? tex('s_' + se, { srgb: false }) : null, sb ? tex('s_' + sb, { srgb: false }) : null]);
    if (token && !token()) return null;
    for (const t of [te, tb]) if (t && t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; }
    this.apply(env, sunDir); this.u.tSky.value = te; this.u.uEnv.value = 1;
    const old = this.target; this.target = this.pm.fromScene(this.envScene, 0.02, 0.1, 200); old?.dispose();
    this.apply(bg || env, sunDir); this.u.tSky.value = bg ? tb : te; this.u.uEnv.value = 0;
    return this.target.texture;
  }
}
