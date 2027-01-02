// Rain, mist and ash that fill the air around the camera. Motion lives on the GPU.
import * as THREE from '../vendor/three.js';
import { GLSL_LIGHT, GLSL_DEPTH } from './env.js';
import { makeRng, clamp, num } from './util.js';

const HEAD = /* glsl */`
attribute vec4 aSeed;
uniform vec4 wP;   // strength, time, ground height, box size
uniform vec3 wWind, wC, wBox;
varying vec2 vQ; varying float vA; varying vec3 vCol; varying float vSeed, vZ;
${GLSL_LIGHT}
vec3 wrapBox(vec3 p) { return mod(p - wC + wBox * 0.5, wBox) - wBox * 0.5 + wC; }
float edgeFade(vec3 p) { vec3 d = abs(p - wC) / (wBox * 0.5); return 1.0 - smoothstep(0.7, 1.0, max(d.x, max(d.y, d.z))); }
`;

const RAIN_VS = HEAD + /* glsl */`
void main() {
  float sp = 10.0 + aSeed.w * 4.0;
  vec3 v = vec3(wWind.x * 2.5, -sp, wWind.z * 2.5);
  vec3 p = wrapBox(aSeed.xyz * wBox + v * wP.y);
  vec3 dir = normalize(v);
  vec3 toC = cameraPosition - p; float dist = length(toC);
  vec3 side = normalize(cross(dir, toC));
  float w = max(0.006, dist * 0.0011), len = 0.35 + aSeed.w * 0.4;
  vec3 q = p + side * position.x * w - dir * position.y * len;
  vQ = position.xy; vSeed = aSeed.w;
  vA = wP.x * edgeFade(p) * step(aSeed.w, wP.x * 1.05 + 0.02) * smoothstep(0.4, 1.5, dist) * step(wP.z, p.y) * (0.006 / w * 0.6 + 0.4);
  vec3 ld; vec3 loc = fxLocal(p, ld);
  // drops show mostly where a lamp stands behind them
  float back = 0.4 + 1.6 * pow(max(dot(normalize(ld + 1e-4), -toC / dist), 0.0), 3.0);
  vCol = fxAmb * 2.2 + fxSunCol * 0.5 + min(loc, vec3(4.0)) * back * 1.5 + 0.015;
  vec4 mvPosition = viewMatrix * vec4(q, 1.0); vZ = -mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;
  /*FOG*/
}`;
const RAIN_FS = /* glsl */`
varying vec2 vQ; varying float vA; varying vec3 vCol;
void main() { float a = (1.0 - abs(vQ.x)) * (1.0 - vQ.y * vQ.y) * vA * 0.4; gl_FragColor = vec4(vCol * a, a * 0.5); /*OUT*/ }`;

const ASH_VS = HEAD + /* glsl */`
void main() {
  float t = wP.y, ph = aSeed.w * 100.0;
  vec3 v = vec3(wWind.x, -0.5 - fract(aSeed.w * 7.0) * 0.6, wWind.z);
  vec3 p = aSeed.xyz * wBox + v * t + vec3(sin(t * 0.9 + ph), sin(t * 1.3 + ph * 2.0) * 0.3, cos(t * 0.7 + ph * 1.3)) * 0.5;
  p = wrapBox(p);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); vZ = -mvPosition.z;
  float s = 0.012 + fract(aSeed.w * 13.0) * 0.022, s2 = max(s, vZ * 0.0015);
  float an = t * (1.0 + fract(ph) * 3.0) + ph; vec2 c = vec2(cos(an), sin(an));
  vec2 o = position.xy * vec2(1.0, 0.3 + 0.7 * abs(sin(t * 2.0 + ph)));
  mvPosition.xy += vec2(o.x * c.x - o.y * c.y, o.x * c.y + o.y * c.x) * s2;
  vQ = position.xy; vSeed = aSeed.w;
  vA = wP.x * edgeFade(p) * step(fract(aSeed.w * 3.7), wP.x) * (s / s2) * step(wP.z, p.y) * smoothstep(0.2, 0.8, vZ);
  vec3 ld; vec3 loc = fxLocal(p, ld);
  float ember = step(0.93, fract(aSeed.w * 31.0));
  vCol = ember > 0.5 ? vec3(4.0, 1.3, 0.3) * fxGlow * (0.5 + 0.5 * sin(t * 6.0 + ph)) : (fxAmb * 1.3 + fxSunCol * 0.6 + min(loc, vec3(4.0))) * (0.25 + 0.4 * fract(ph * 0.37));
  vSeed = ember;
  gl_Position = projectionMatrix * mvPosition;
  /*FOG*/
}`;
const ASH_FS = /* glsl */`
varying vec2 vQ; varying float vA; varying vec3 vCol; varying float vSeed;
void main() { float a = smoothstep(1.0, 0.5, length(vQ)) * vA * 0.85; gl_FragColor = vec4(vCol * a, a * (1.0 - vSeed)); /*OUT*/ }`;

const MIST_VS = HEAD + /* glsl */`
void main() {
  float t = wP.y;
  vec3 p = aSeed.xyz * wBox + vec3(wWind.x, 0.0, wWind.z) * t * (0.5 + aSeed.w);
  p = wrapBox(p);
  float s = 5.0 + aSeed.w * 6.0;
  p.y = wP.z + 0.6 + aSeed.y * aSeed.y * 4.0 + s * 0.12;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); vZ = -mvPosition.z;
  mvPosition.xy += position.xy * vec2(s, s * 0.42);
  vQ = position.xy; vSeed = aSeed.w;
  vec3 d = abs(p - wC) / (wBox * 0.5);
  vA = wP.x * (1.0 - smoothstep(0.6, 1.0, max(d.x, d.z))) * smoothstep(1.5, 7.0, vZ);
  vec3 ld; vec3 loc = fxLocal(p, ld);
  vCol = (fxAmb * 1.5 + fxSunCol * 0.45 + min(loc, vec3(3.0)) * 0.8) * vec3(0.85, 0.9, 0.92);
  gl_Position = projectionMatrix * mvPosition;
  /*FOG*/
}`;
const MIST_FS = /* glsl */`
uniform vec4 wP; uniform sampler2D fxSmoke;
varying vec2 vQ; varying float vA; varying vec3 vCol; varying float vSeed, vZ;
${GLSL_DEPTH}
void main() {
  vec2 uv = vQ * 0.5 + 0.5;
  float f = 32.0 + floor(vSeed * 31.99);
  if (fract(vSeed * 17.0) > 0.5) uv.x = 1.0 - uv.x;
  float d = texture2D(fxSmoke, vec2((mod(f, 8.0) + uv.x) / 8.0, (7.0 - floor(f / 8.0) + uv.y) / 16.0)).b;
  float n = texture2D(fxNoise, uv * 0.5 + vSeed * 3.0 + vec2(wP.y * 0.01, 0.0)).r;
  float a = d * smoothstep(0.2, 0.8, n + 0.15) * vA * 0.16 * smoothstep(1.0, 0.5, length(vQ));
  if (fxGrab.w > 0.5) a *= clamp((fxSceneZ(gl_FragCoord.xy * fxGrab.xy) - vZ) / 3.0, 0.0, 1.0);
  gl_FragColor = vec4(vCol * a, a);
  /*OUT*/
}`;

const DEFS = {
  rain: { vs: RAIN_VS, fs: RAIN_FS, n: 9000, box: [28, 18, 28] },
  ash: { vs: ASH_VS, fs: ASH_FS, n: 3500, box: [26, 16, 26] },
  mist: { vs: MIST_VS, fs: MIST_FS, n: 70, box: [70, 20, 70] },
};

export class Weather {
  constructor(fx) { this.fx = fx; this.layers = {}; this.kind = null; this.k = 0; }
  get rain() { return this.layers.rain?.k || 0; }

  layer(kind) {
    if (this.layers[kind]) return this.layers[kind];
    const D = DEFS[kind], fx = this.fx, n = Math.max(kind === 'mist' ? 10 : 200, Math.round(D.n * fx.pk * (kind === 'mist' && fx.level < 2 ? 0.7 : 1)));
    const R = makeRng(kind.length * 31), seed = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) seed[i] = R();
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
    const u = { wP: { value: new THREE.Vector4() }, wWind: { value: new THREE.Vector3() }, wC: { value: new THREE.Vector3() }, wBox: { value: new THREE.Vector3(...D.box) } };
    const mesh = new THREE.Mesh(g, fx.env.material({ vs: D.vs, fs: D.fs, u, blend: 'premul', side: THREE.DoubleSide, name: 'fxWeather:' + kind }));
    mesh.frustumCulled = false; mesh.renderOrder = kind === 'mist' ? 19 : 21; mesh.userData.fx = true; mesh.name = 'fxWeather:' + kind;
    return (this.layers[kind] = { kind, mesh, u, k: 0, to: 0, t: 0, D });
  }
  // weather(kind|null, k). Several kinds may run together when `add` is passed through fx.weather(kind, k, { add: true }).
  set(kind, k = 1, o = {}) {
    if (kind === 'fog') kind = 'mist'; if (kind === 'snow') kind = 'ash';
    k = clamp(num(k, 1), 0, 1);
    if (!o.add) for (const n in this.layers) if (n !== kind) { this.layers[n].to = 0; if (o.instant) this.layers[n].k = 0; }
    this.kind = kind && DEFS[kind] ? kind : null; this.k = this.kind ? k : 0;
    if (kind && !DEFS[kind]) this.fx.unknown('weather', kind);
    if (!this.kind) return;
    const L = this.layer(kind); L.to = k; if (o.instant || this.fx.fresh) L.k = k;
    this.fx.root.add(L.mesh);
  }
  update(dt) {
    const fx = this.fx, c = fx.camPos, f = fx.camDir;
    for (const n in this.layers) {
      const L = this.layers[n], st = dt / Math.max(0.01, fx.T.weatherFadeS);
      L.k = L.k < L.to ? Math.min(L.to, L.k + st) : Math.max(L.to, L.k - st);
      L.mesh.visible = L.k > 0.001;
      if (!L.mesh.visible) continue;
      L.t += dt;
      let g = fx.groundAt(c[0], c[2], c[1]); if (!(g > -1e6) || c[1] - g > 60) g = n === 'mist' ? c[1] - 3 : -1e4;
      const w = fx.waterAt(c[0], c[2]); if (w && w.y > g && w.y < c[1]) g = w.y;
      const ahead = L.D.box[0] * 0.3;
      L.u.wC.value.set(c[0] + f[0] * ahead, c[1] + 2, c[2] + f[2] * ahead);
      L.u.wP.value.set(L.k, L.t, n === 'mist' ? g : w && w.y < c[1] ? w.y : -1e4, 0);
      L.u.wWind.value.set(fx.wind[0], 0, fx.wind[2]);
      if (n === 'rain' && dt > 0) { // splashes near the eye
        L.acc = (L.acc || 0) + dt * 90 * L.k * fx.pk;
        while (L.acc >= 1) {
          L.acc--; const a = fx.rand() * 6.283, r = 1 + fx.rand() * 11, x = c[0] + f[0] * 6 + Math.cos(a) * r, z = c[2] + f[2] * 6 + Math.sin(a) * r;
          const y = fx.groundAt(x, z, c[1] + 1); if (y > -1e6 && Math.abs(y - c[1]) < 20) fx.rainSplash(x, y, z);
        }
      }
    }
  }
  get active() { for (const n in this.layers) if (this.layers[n].k > 0) return true; return false; }
  clear() { for (const n in this.layers) { const L = this.layers[n]; L.k = L.to = 0; L.t = 0; L.acc = 0; L.mesh.visible = false; } this.kind = null; this.k = 0; }
  dispose() { for (const n in this.layers) { this.layers[n].mesh.removeFromParent(); this.layers[n].mesh.geometry.dispose(); } this.layers = {}; }
}
