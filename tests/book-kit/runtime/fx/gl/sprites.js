// Draws the particle buffer written by ../particles.js in one call.
import * as THREE from '../../three.gl.js';
import { PREMUL, SCENE_GLSL, OUT_GLSL, tag } from './common.js';
import { VEC4S, FLOATS } from '../particles.js';
import { RAMP_W, RAMP_NAMES } from '../ramp.js';

const attrs = Array.from({ length: VEC4S }, (_, i) => `attribute vec4 i${i};`).join('\n');

const VS = /* glsl */`
${attrs}
varying float vCover; varying vec4 vUv; varying vec4 vCol; varying vec4 vP; varying vec4 vM; varying vec4 vFog;
varying vec3 vR; varying vec3 vL; varying vec3 vT; varying vec3 vB; varying vec3 vF; varying vec3 vK;
vec3 unpackDir(float p) {
  float a = floor(p / 4096.0), b = p - a * 4096.0; vec2 e = vec2(a, b) / 4095.0 * 2.0 - 1.0;
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  return n;
}
// ambient leans on the sky-facing maps and the one facing the viewer, which keeps the billows readable
#define AX(comp, sgn, face) (i7.rgb * (w.comp * step(0.0, sgn k.comp)) + i9.rgb * (w2.comp * step(0.0, sgn l2.comp)) + amb * (0.16 + 0.75 * max(sgn up.comp, 0.0) + face))
void main() {
  vec2 c = position.xy * 0.5 + 0.5; c.y = 1.0 - c.y;
  vec3 wp = i0.xyz + i1.xyz * position.x + i2.xyz * position.y;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  vUv = vec4(i3.xy + c * i3.zw, i4.xy + c * i4.zw);
  vCol = i5; vFog = i10;
  float layout_ = mod(i7.w, 4.0);
  vP = vec4(i0.w, i2.w, i6.w, i8.w);
  vM = vec4(i7.w, -mv.z, i1.w, i11.z);
  vec3 k = i6.xyz, w = k * k, l2 = unpackDir(i9.w), w2 = l2 * l2;
  vec3 up = layout_ > 2.5 ? vec3(0.0, 1.0, 0.0) : unpackDir(i11.w);
  // ambient: sky-weighted share per axis, summing to about one
  vec3 amb = i8.rgb;
  vR = AX(x, +, 0.0); vL = AX(x, -, 0.0); vT = AX(y, +, 0.0); vB = AX(y, -, 0.0); vF = AX(z, +, 0.45); vK = AX(z, -, 0.0);
  if (layout_ > 2.5) { vR = i7.rgb * 0.6 + i9.rgb * 0.6 + i8.rgb; vL = vec3(i11.x, i11.w, 0.0); }
  vCover = i11.y;
}`;

const FS = /* glsl */`
uniform sampler2D uA; uniform sampler2D uB; uniform sampler2D uFlow; uniform sampler2D uRamp; uniform float uAspect;
varying float vCover; varying vec4 vUv; varying vec4 vCol; varying vec4 vP; varying vec4 vM; varying vec4 vFog;
varying vec3 vR; varying vec3 vL; varying vec3 vT; varying vec3 vB; varying vec3 vF; varying vec3 vK;
${SCENE_GLSL}
${OUT_GLSL}
vec3 ramp(float t, float r) {
  if (r > 6.5) { // tinted: deep colour at the fringe, white at the core
    vec3 c = vCol.rgb; float m = max(max(c.r, c.g), max(c.b, 1e-3)); c /= m;
    return c * c * (t * t * 2.2) + c * t * 0.25 + mix(c, vec3(1.0), 0.7) * pow(t, 5.0) * 5.0;
  }
  return textureLod(uRamp, vec2((clamp(t, 0.0, 1.0) * ${(RAMP_W - 1).toFixed(1)} + 0.5) / ${RAMP_W.toFixed(1)}, (r + 0.5) / ${RAMP_NAMES.length.toFixed(1)}), 0.0).rgb;
}
void main() {
  float mode = floor(vM.x + 0.5), lay = mod(mode, 4.0), rp = floor(mode / 4.0);
  vec2 gx = dFdx(vUv.xy), gy = dFdy(vUv.xy);
  float k = vCol.a * fxSoft(vM.y, vM.z);
  if (k <= 0.002) discard;
  float fogK = vFog.a, fogG = 1.0 - fogK * 0.75;
  if (lay > 2.5) {
    vec3 s = textureGrad(uA, vUv.xy, gx, gy).rgb;
    float m = s.r; if (m * k < 0.003) discard;
    float add = vL.x;
    if (vP.y > 0.0) { // lit card
      vec3 body = mix(vCol.rgb * vR * (0.55 + 0.9 * s.b), vFog.rgb, fogK);
      gl_FragColor = fxOut(body, m * k, vec3(0.0)); return;
    }
    // hot core runs toward white
    vec3 c = vCol.rgb * vM.w;
    float pk = max(c.r, max(c.g, c.b));
    vec3 g = mix(c, vec3(pk), s.g * s.g * vL.y) * m * k * fogG;
    gl_FragColor = fxOut(vec3(0.0), m * k * (1.0 - add), g);
    return;
  }
  vec2 ua = vUv.xy, ub = vUv.zw; float t = vP.x;
  #if BLEND == 2
  if (vP.w > 0.0) { vec2 fl = (textureLod(uFlow, ua, 0.0).rg - 0.5) * 2.0 * vP.w * vec2(1.0, uAspect); ua -= fl * t; ub += fl * (1.0 - t); }
  #endif
  vec4 A = textureGrad(uA, ua, gx, gy);
  #if BLEND > 0
  if (t > 0.01) A = mix(A, textureGrad(uA, ub, gx, gy), t);
  #endif
  vec3 glow = vec3(0.0); float cover = 0.0;
  if (lay > 0.5) {
    float e = -log(1.0 - min(A.g, 0.99)) * 1.6;
    float h = vP.y;
    e = max(e * h - max(1.0 - h, 0.0) * 0.35, 0.0); // cooling eats the fringe first
    float tt = 1.0 - exp(-e);
    cover = smoothstep(0.03, 0.4, tt) * vCover;
    glow = ramp(tt * mix(0.55, 1.0, k), rp) * vM.w * k * fogG;
    if (lay < 1.5) {
      if (tt * k < 0.004) discard;
      gl_FragColor = fxOut(vec3(0.0), cover * k, glow); return;
    }
  }
  float er = vP.z;
  float d = clamp((A.r - er) / max(1.0 - er, 0.05), 0.0, 1.0);
  float a = d * k;
  if (a < 0.003 && glow.r + glow.g + glow.b < 0.002) discard;
  vec4 Bm = textureGrad(uB, ua, gx, gy);
  #if BLEND > 0
  if (t > 0.01) Bm = mix(Bm, textureGrad(uB, ub, gx, gy), t);
  #endif
  Bm = Bm * (0.55 + 0.75 * Bm); vec2 tf = A.ba * (0.55 + 0.75 * A.ba); // deepen the creases
  vec3 L = vR * Bm.r + vL * Bm.g + vB * Bm.b + vK * Bm.a + vT * tf.x + vF * tf.y;
  vec3 body = mix((rp > 6.5 ? vec3(0.12) : vCol.rgb) * L, vFog.rgb, fogK);
  if (lay < 0.5 && vP.y > 0.0) { // light from inside the cloud
    float fold = clamp((Bm.b * 1.6 + (0.5 - A.b)) * 1.4, 0.0, 1.5); fold *= fold;
    glow = (rp > 6.5 ? vCol.rgb : ramp(0.2 + 0.35 * vP.y * fold, rp)) * vP.y * vM.w * a * fold * 1.5 * fogG;
    if (rp > 6.5) body = vCol.rgb * L * 0.5;
  }
  float alpha = a + (1.0 - a) * cover * k;
  gl_FragColor = fxOut(body * (a / max(alpha, 1e-3)) * (1.0 - cover), alpha, glow);
}`;

export class SpriteBatch {
  constructor(shared, parts, q) {
    this.mat = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: VS, fragmentShader: FS, uniforms: shared, defines: { BLEND: q.blend } });
    this.mat.name = 'fx-sprites';
    this.geo = new THREE.InstancedBufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.bind(parts);
    this.mesh = tag(new THREE.Mesh(this.geo, this.mat), 20); this.mesh.name = 'fx:sprites'; this.mesh.visible = false;
  }
  bind(parts) {
    this.ib = new THREE.InstancedInterleavedBuffer(parts.buf, FLOATS, 1); this.ib.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < VEC4S; i++) this.geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(this.ib, 4, i * 4));
    this.geo.instanceCount = 0;
  }
  setTier(q, parts) {
    if (this.mat.defines.BLEND !== q.blend) { this.mat.defines.BLEND = q.blend; this.mat.needsUpdate = true; }
    if (this.ib.array !== parts.buf) { this.geo.dispose(); this.bind(parts); }
  }
  flush(n) {
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (n) { this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, n * FLOATS); this.ib.needsUpdate = true; }
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
