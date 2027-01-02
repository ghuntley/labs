// Strips rebuilt every frame: trails, beams, lightning, slashes and pouring liquid.
import * as THREE from '../vendor/three.module.min.js';
import { material } from './glsl.js';

export const BEAM = 0, WISP = 1, BLADE = 2, STREAM = 3, BOLT = 4, CONE = 5, GLITTER = 6;
const STRIDE = 14;

const VERT = `
attribute vec4 rCol, rP; attribute vec3 rUv;
varying vec2 vUv; varying vec4 vCol, vP, vFog; varying float vZ;
void main(){
  vec4 mv = viewMatrix * vec4(position, 1.);
  gl_Position = projectionMatrix * mv;
  vUv = rUv.xy; vP = rP; vZ = -mv.z; vFog = s2FogAt(position);
  vCol = rCol;
  vCol.rgb = rP.x > 2.5 && rP.x < 3.5 ? mix(rCol.rgb * uGain.x * 1.3, rCol.rgb * fxLight(position), rP.w) : rCol.rgb * uGain.x;
}`;
const FRAG = `
varying vec2 vUv; varying vec4 vCol, vP, vFog; varying float vZ;
vec3 fxHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
// One layer of twinkling specks.
float fxSpecks(vec2 p, float keep, float px){
  vec2 i = floor(p), f = fract(p); vec3 h = fxHash(i);
  vec2 d = f - (.25 + .5 * h.xy);
  float tw = .55 + .45 * sin(uTime * (6. + 10. * h.z) + h.x * 40.);
  float r = length(d), w = max(.16, min(px, .3));
  return step(h.z, keep) * (smoothstep(w, 0., r) * 1.4 + exp(-r * r * 18.) * .5) * tw;
}
void main(){
  float x = abs(vUv.y), style = vP.x, u = vUv.x;
  vec3 c = vCol.rgb; float a = 0., px = fwidth(vUv.x) * 9., top = max(max(c.r, c.g), c.b);
  if (style < .5) {
    float core = exp(-x * x * 14.), halo = max(1. - x, 0.); halo *= halo;
    a = halo * .6 + core * .6;
    c = mix(c, vec3(top) * 1.3, core * vP.w);
  } else if (style < 1.5) {
    // silky strands running along the strip
    float n = texture2D(tNoise, vec2(vUv.y * .3 + vP.z, u * .12 - uTime * vP.w * .3)).b;
    float m = texture2D(tNoise, vec2(u * .3 - uTime * vP.w * .5, vUv.y * .3 - vP.z)).r;
    float body = max(1. - x * x, 0.);
    a = body * body * smoothstep(.2, 1., n * .8 + m * .6) * 1.3;
    c = mix(c, vec3(top) * 1.2, smoothstep(.6, 1.2, a) * .35);
  } else if (style < 2.5) {
    // a blade's sweep: bright outer edge, fading inward
    float e = vUv.y * .5 + .5;
    float n = texture2D(tNoise, vec2(u * .5, e * .6 + vP.z)).b;
    a = smoothstep(0., .9, e) * smoothstep(1., .9, e) * (.55 + .7 * n);
    c = mix(c, vec3(top) * 1.2, smoothstep(.7, .95, e) * .7);
  } else if (style < 3.5) {
    float n = texture2D(tNoise, vec2(vUv.y * .35 + vP.z, u * .25 - uTime * 1.4)).b;
    float m = texture2D(tNoise, vec2(vUv.y * .8 - vP.z, u * .6 - uTime * 2.1)).r;
    float edgeK = 1. - x + (n - .5) * .7;
    a = smoothstep(.05, .4, edgeK) * smoothstep(1., .8, x);
    float rnd = sqrt(max(1. - x * x, 0.));
    c *= .55 + .5 * rnd + .35 * (m - .5) + .3 * smoothstep(.55, .8, n);
    c += c * .5 * smoothstep(.75, .95, n * m * 1.6);
  } else if (style < 4.5) {
    float core = smoothstep(.24, .06, x), halo = max(1. - x, 0.);
    a = halo * halo * halo * .9 + core;
    c = mix(c, vec3(top) * 1.8, core * .8);
  } else if (style > 5.5) {
    // a river of glitter over a faint haze
    float n = texture2D(tNoise, vec2(vUv.y * .25 + vP.z, u * .1 - uTime * vP.w * .25)).b;
    float m = texture2D(tNoise, vec2(u * .25 - uTime * vP.w * .4, vUv.y * .25 - vP.z)).r;
    float body = max(1. - x * x, 0.);
    float haze = body * body * smoothstep(.25, 1.1, n * .7 + m * .7);
    vec2 p = vec2(u * 9. - uTime * vP.w * 6., vUv.y * 7. + vP.z * 50.);
    float keep = clamp(haze * 1.3 + body * .12, 0., .85);
    float sp = (fxSpecks(p, keep, px) + fxSpecks(p * 1.7 + 17., keep * .8, px * 1.7) * .7) * (1. - smoothstep(.4, 1., px) * .6);
    a = haze * .4 + sp * body;
    c = mix(c, vec3(top) * 1.3, clamp(sp, 0., 1.) * .55);
  } else {
    float n = texture2D(tNoise, vec2(vUv.y * .5 + vP.z, u * .15 - uTime * .05)).b;
    float body = max(1. - x * x, 0.);
    a = body * body * (.6 + .6 * n);
  }
  a *= vCol.a;
#ifdef FX_SOFT
  a *= clamp((s2SceneDepth() - vZ) / .15, 0., 1.);
#endif
  if (a < .003) discard;
  gl_FragColor = fxOut(c, a, vP.y, vFog);
}`;

export class Ribbons {
  constructor(R, U, tier, cap = 12000) {
    this.cap = cap; this.n = 0; this.ni = 0; this.detail = tier.ribbons;
    this.data = new Float32Array(cap * STRIDE); this.index = new Uint16Array(cap * 3);
    const g = this.geo = new THREE.BufferGeometry();
    this.buf = new THREE.InterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0));
    g.setAttribute('rUv', new THREE.InterleavedBufferAttribute(this.buf, 3, 3));
    g.setAttribute('rCol', new THREE.InterleavedBufferAttribute(this.buf, 4, 6));
    g.setAttribute('rP', new THREE.InterleavedBufferAttribute(this.buf, 4, 10));
    this.ibuf = new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage);
    g.setIndex(this.ibuf); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material(R, U, tier, { vert: VERT, frag: FRAG }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 21; this.mesh.name = 'fx:ribbons'; this.mesh.userData.gfx = true;
    this.cam = [0, 0, 0];
  }
  begin(cam) { this.n = this.ni = 0; this.cam[0] = cam.x; this.cam[1] = cam.y; this.cam[2] = cam.z; }
  segs(n) { return Math.max(3, Math.round(n * this.detail)); }

  v(x, y, z, u, w, c, k, a, o) {
    const D = this.data, i = this.n++ * STRIDE;
    D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + 3] = u; D[i + 4] = w; D[i + 5] = 0;
    D[i + 6] = c[0] * k; D[i + 7] = c[1] * k; D[i + 8] = c[2] * k; D[i + 9] = a;
    D[i + 10] = o.style || 0; D[i + 11] = o.add ?? 1; D[i + 12] = o.seed || 0; D[i + 13] = o.k ?? 0.6;
  }
  quad() { const b = this.n - 4, I = this.index; let i = this.ni; I[i++] = b; I[i++] = b + 1; I[i++] = b + 2; I[i++] = b + 1; I[i++] = b + 3; I[i++] = b + 2; this.ni = i; }

  // pts: [[x,y,z], ...]. width, alpha: number or fn(t). o: { color, gain, style, add, seed, k, side (fixed across vector), colorAt, tile }
  strip(pts, width, alpha, o) {
    const N = pts.length; if (N < 2 || this.n + N * 2 > this.cap) return;
    const cam = this.cam, k = o.gain ?? 1, wf = typeof width === 'function', af = typeof alpha === 'function';
    let run = 0, px = 0, py = 0, pz = 0;
    for (let i = 0; i < N; i++) {
      const p = pts[i], a = pts[i > 0 ? i - 1 : 0], b = pts[i < N - 1 ? i + 1 : N - 1], t = i / (N - 1);
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      if (i > 0) run += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
      let sx, sy, sz;
      if (o.side) [sx, sy, sz] = typeof o.side === 'function' ? o.side(t, i) : o.side;
      else {
        const cx = cam[0] - p[0], cy = cam[1] - p[1], cz = cam[2] - p[2];
        sx = ty * cz - tz * cy; sy = tz * cx - tx * cz; sz = tx * cy - ty * cx;
        const l = Math.hypot(sx, sy, sz);
        if (l < 1e-8) { sx = px || 1; sy = py; sz = pz; } else { sx /= l; sy /= l; sz /= l; }
        if (i > 0 && sx * px + sy * py + sz * pz < 0) { sx = -sx; sy = -sy; sz = -sz; }
        px = sx; py = sy; pz = sz;
      }
      const w = wf ? width(t, i) : width, al = af ? alpha(t, i) : alpha, c = o.colorAt ? o.colorAt(t, i) : o.color;
      const u = o.tile ? run * o.tile : t;
      this.v(p[0] - sx * w, p[1] - sy * w, p[2] - sz * w, u, -1, c, k, al, o);
      this.v(p[0] + sx * w, p[1] + sy * w, p[2] + sz * w, u, 1, c, k, al, o);
      if (i > 0) this.quad();
    }
  }
  // Between two edges.
  band(inner, outer, alpha, o) {
    const N = inner.length; if (N < 2 || this.n + N * 2 > this.cap) return;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), al = typeof alpha === 'function' ? alpha(t) : alpha, A = inner[i], B = outer[i];
      this.v(A[0], A[1], A[2], t, -1, o.color, o.gain ?? 1, al, o); this.v(B[0], B[1], B[2], t, 1, o.color, o.gain ?? 1, al, o);
      if (i > 0) this.quad();
    }
  }
  flush() {
    this.geo.setDrawRange(0, this.ni); this.mesh.visible = this.ni > 0;
    if (!this.ni) return;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true;
    this.ibuf.clearUpdateRanges(); this.ibuf.addUpdateRange(0, this.ni); this.ibuf.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mesh.material.dispose(); }
}
