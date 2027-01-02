// Baked flipbooks of fire and smoke, standing fires, tumbling debris and layered weather.
import * as THREE from './three.js';
import { lib } from './models.js';
import { image } from './assets.js';
import { rng } from '../core/util.js';

const R = rng(77), rnd = (a = 0, b = 1) => a + (b - a) * R();
const U = v => ({ value: v });
export const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** Light and air shared by every effect. uGain keeps emitted light inside a sane range whatever the exposure. */
export const ENV = {
  tFire: U(null), tSmoke: U(null), tNoise: U(null), uNow: lib.time, uGain: U(1), uPixel: U(0.001),
  uSky: U(new THREE.Color()), uSunC: U(new THREE.Color()), uSunV: U(new THREE.Vector3(0, 1, 0)), uFogC: U(new THREE.Color()), uFogD: U(0),
  uLP: U(Array.from({ length: 6 }, () => new THREE.Vector4())), uLC: U(Array.from({ length: 6 }, () => new THREE.Vector3())),
};

let loading = null;
export const sim = { on: false };
export function loadSim() {
  const tex = img => { const t = new THREE.Texture(img); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return loading ||= Promise.all([image('fx/fx_fire'), image('fx/fx_smoke')]).then(([f, s]) => { ENV.tFire.value = tex(f); ENV.tSmoke.value = tex(s); ENV.tNoise.value = lib.noise; sim.on = true; }).catch(e => { console.warn(e); loading = null; });
}

export const ENV_PARS = `
uniform sampler2D tFire, tSmoke, tNoise; uniform float uGain, uFogD, uNow; uniform vec3 uSky, uSunC, uSunV, uFogC; uniform vec4 uLP[6]; uniform vec3 uLC[6];
vec2 cell(float i, float rows, vec2 q){ q = clamp(q, 0.01, 0.99); return (vec2(mod(i, 8.0), floor(i/8.0)) + vec2(q.x, 1.0 - q.y))/vec2(8.0, rows); }
vec3 flip(sampler2D t, float f, float a, float n, float rows, vec2 q, float wrap){
  float i = floor(f), j = wrap > 0.5 ? mod(i + 1.0, n) : min(i + 1.0, n - 1.0);
  return mix(textureLod(t, cell(a + i, rows, q), 0.0).rgb, textureLod(t, cell(a + j, rows, q), 0.0).rgb, f - i); }
// black-body ramp: deep red, orange, then a pale hot heart
vec3 heatRamp(float h){ return vec3(1.0, 0.13, 0.01)*smoothstep(0.03, 0.4, h)*0.8 + vec3(0.9, 0.48, 0.07)*smoothstep(0.35, 0.8, h)*1.3 + vec3(0.6, 0.75, 0.6)*smoothstep(0.75, 1.0, h)*1.2; }
vec3 cap(vec3 c){ float m = max(c.r, max(c.g, c.b)); return c*(1.0/(1.0 + m*0.22)); }
float fogAt(float d){ float f = d*uFogD; return exp(-f*f); }
`;
const LAMP_PARS = `
vec3 lamps(vec3 w){ vec3 s = vec3(0.0); for (int i = 0; i < 6; i++) { vec3 d = uLP[i].xyz - w; float r = uLP[i].w; if (r <= 0.0) continue; float k = max(1.0 - dot(d, d)/(r*r), 0.0); s += uLC[i]*k*k; } return s; }
`;

const VERT = `attribute vec4 iP, iC, iA, iM; varying vec4 vC; varying vec2 vQ; varying vec4 vM; varying float vK; varying vec3 vL; varying vec3 vE; varying float vD;
uniform float uPixel; uniform vec3 uSunV; uniform vec4 uLP[6]; uniform vec3 uLC[6]; ${LAMP_PARS}
void main(){
  vC = iC; vQ = position.xy; vM = iM; vK = iA.w;
  vec4 mv = viewMatrix*vec4(iP.xyz, 1.0); float d = max(-mv.z, 0.05), s = iP.w*0.5;
  float least = d*uPixel*1.2; if (s < least) { vC.a *= s/least; s = least; }
  vec2 o; float c = cos(iM.z), n = sin(iM.z);
  if (dot(iA.xyz, iA.xyz) > 1e-8) {
    vec3 ax = mat3(viewMatrix)*iA.xyz; float L = length(ax.xy); vec2 dir = L > 1e-5 ? ax.xy/L : vec2(0.0, 1.0);
    o = vec2(dir.y, -dir.x)*position.x*s + dir*position.y*(s + L*0.5); c = dir.y; n = -dir.x;
  } else o = vec2(c*position.x - n*position.y, n*position.x + c*position.y)*s;
  // the sun in the sprite's own frame
  vL = vec3(c*uSunV.x + n*uSunV.y, -n*uSunV.x + c*uSunV.y, uSunV.z);
  vE = lamps(iP.xyz);
  mv.xy += o; vD = d;
  // pull large sprites toward the eye so the ground cuts them less
  if (iA.w > 1.5 && abs(iA.w - 4.0) > 0.5 && abs(iA.w - 6.0) > 0.5) { float pull = min(s*0.6, d*0.5); mv.xyz *= 1.0 - pull/d; }
  vC.a *= smoothstep(0.3 + s*0.5, 1.2 + s*2.0, d);
  gl_Position = projectionMatrix*mv;
}`;
const HEAD = `${ENV_PARS} varying vec4 vC; varying vec2 vQ; varying vec4 vM; varying float vK; varying vec3 vL; varying vec3 vE; varying float vD;
float lit(vec3 t){ float up = vL.y >= 0.0 ? t.r : 1.0 - t.r*0.8, sd = vL.x >= 0.0 ? t.g : 1.0 - t.g*0.8;
  vec2 w = abs(vL.xy) + 0.05; float l = (up*w.y + sd*w.x)/(w.x + w.y);
  // light from behind rims thin edges; from the front it flattens
  return mix(l, vL.z > 0.0 ? 0.55 + 0.4*l : (1.0 - t.b)*1.1, abs(vL.z)*0.6); }
`;
const LIGHT_FS = `${HEAD}
void main(){
  vec2 q = vQ; float r = length(q), seed = vM.x, t = vM.y; vec3 c = vC.rgb; float a = 0.0, veil = 0.0; vec3 o;
  float top = max(c.r, max(c.g, c.b));
  if (vK < 0.5) { float f = max(1.0 - r, 0.0); a = f*f*f*0.8 + exp(-r*r*18.0)*0.9; o = mix(c, vec3(top), exp(-r*r*30.0)*0.5)*a; }
  else if (vK < 1.5) { float w = exp(-q.x*q.x*6.0)*smoothstep(1.0, 0.6, abs(q.x)); a = w*smoothstep(-1.0, 0.7, q.y)*smoothstep(1.0, 0.75, q.y); o = c*a; }
  else if (vK < 2.5 || vK > 6.5) {
    vec2 u = q*0.5 + 0.5; if (seed > 0.5) u.x = 1.0 - u.x;
    vec3 f = flip(tFire, clamp(vK > 6.5 ? t*0.8 + 0.08 : t*0.6 + 0.06, 0.0, 0.999)*63.0, 64.0, 64.0, 16.0, u, 0.0);
    bool hot = c.r > c.g*1.8 && c.b < c.r*0.2;
    if (hot) { float h = smoothstep(0.06, 0.95, f.r); veil = f.g*(vK > 6.5 ? mix(0.7, 0.5, h) : 0.4); o = heatRamp(h)*top*0.8 + (uSky*0.6 + uSunC*f.b)*0.1*veil; }
    else { float h = f.r; o = (c*h*0.8 + vec3(top)*smoothstep(0.7, 1.0, h)*0.35); veil = f.g*0.35; }
  }
  else if (vK < 3.5) {
    vec2 u = q*0.5 + 0.5; if (seed > 0.5) u.x = 1.0 - u.x;
    vec3 f = flip(tSmoke, clamp(t*0.7 + fract(seed*7.0)*0.3, 0.0, 0.999)*31.0, 32.0, 32.0, 8.0, u, 0.0);
    float d = smoothstep(0.15 + t*0.4, 0.95, f.b); o = c*d*(0.35 + 0.9*(1.0 - f.r))*1.3; veil = d*0.12;
  }
  else { float ang = atan(q.y, q.x); float rays = pow(abs(cos(ang*3.0 + seed*6.0)), 24.0) + 0.6*pow(abs(cos(ang*5.0 - seed*9.0)), 40.0);
    a = exp(-r*r*22.0)*1.5 + rays*max(1.0 - r, 0.0)*0.7 + pow(max(1.0 - r, 0.0), 3.0)*0.35; o = c*a; }
  gl_FragColor = vec4(cap(o*vC.a)*uGain*mix(0.4, 1.0, fogAt(vD)), veil*vC.a); ${TAIL} }`;
const SMOKE_FS = `${HEAD}
void main(){
  vec2 q = vQ; float seed = vM.x, t = vM.y; vec3 col; float a;
  if (vK > 5.5 && vK < 6.5) { float e = max(abs(q.x)*1.2, abs(q.y + q.x*0.4)); if (e > 0.8) discard; col = vC.rgb*(uSky + uSunC*(0.5 + 0.5*q.y) + vE); a = vC.a; }
  else {
    vec2 u = q*0.5 + 0.5; float first = vK > 6.5 ? 32.0 : 0.0;
    vec3 f = flip(tSmoke, clamp(t*0.75 + fract(seed*7.0)*0.25, 0.0, 0.999)*31.0, first, 32.0, 8.0, u, 0.0);
    float d = smoothstep(t*0.3, 1.0, f.b); float l = lit(f);
    col = vC.rgb*(uSky*(0.45 + 0.7*f.r) + uSunC*l*l*1.5 + vE*(0.2 + 0.6*(1.0 - f.r))); a = d*vC.a;
  }
  gl_FragColor = vec4(mix(uFogC, col, fogAt(vD)), a); ${TAIL} }`;

export const simMaterial = additive => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: ENV, vertexShader: VERT, fragmentShader: additive ? LIGHT_FS : SMOKE_FS, ...(additive ? PREMUL : {}) });

function batch(max, stride, names) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(max * stride), stride).setUsage(THREE.DynamicDrawUsage);
  names.forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0;
  return { g, buf };
}

/** Standing fires: layered, upright flipbook flames. */
export class Flames {
  constructor(root, max = 160) {
    this.max = max; this.n = 0; const { g, buf } = batch(max, 8, ['iP', 'iF']); this.g = g; this.buf = buf;
    const m = new THREE.ShaderMaterial({ ...PREMUL, uniforms: ENV,
      vertexShader: `attribute vec4 iP, iF; varying vec2 vU; varying vec4 vF; varying float vD;
        void main(){ vU = position.xy*0.5 + 0.5; vF = iF; vec3 to = cameraPosition - iP.xyz; vec3 rt = normalize(vec3(to.z, 0.0, -to.x) + 1e-5);
          vec3 w = iP.xyz + rt*position.x*iP.w*0.5; w.y += vU.y*iP.w*iF.z; w.x += vU.y*vU.y*iF.w; w.z += vU.y*vU.y*iF.w*0.4;
          vec4 mv = viewMatrix*vec4(w, 1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `${ENV_PARS} varying vec2 vU; varying vec4 vF; varying float vD;
        void main(){ vec2 u = vU; if (fract(vF.x*3.7) > 0.5) u.x = 1.0 - u.x;
          float h = flip(tFire, mod(uNow*26.0 + vF.x*64.0, 64.0), 0.0, 64.0, 16.0, u, 1.0).r;
          h *= smoothstep(0.07, 0.2, vU.y);
          gl_FragColor = vec4(cap(heatRamp(h)*vF.y)*uGain*mix(0.5, 1.0, fogAt(vD)), smoothstep(0.05, 0.7, h)*0.45); ${TAIL} }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false; root.add(this.mesh);
  }
  put(x, y, z, s, seed, k, tall, lean) { if (this.n >= this.max) return; this.buf.array.set([x, y, z, s, seed, k, tall, lean], this.n++ * 8); }
  add(f, layers, wind) {
    const s = f.s, h = (f.x * 0.37 + f.z * 0.71) % 1 + 1, W = 1.8 * s, y = f.y - 0.22 * s;
    this.put(f.x, y, f.z, W, h % 1, 1.0, 1.2, wind * s);
    if (layers > 1) this.put(f.x + 0.16 * s, y + 0.02, f.z - 0.1 * s, W * 0.72, (h * 1.7) % 1, 0.7, 1.2, wind * s);
    if (layers > 2) this.put(f.x - 0.18 * s, y, f.z + 0.12 * s, W * 0.62, (h * 2.3) % 1, 0.65, 1.1, wind * s);
    if (s > 2) for (let i = 0; i < 4; i++) { const a = i * 1.7 + h * 5; this.put(f.x + Math.cos(a) * s * 0.7, y - 0.1, f.z + Math.sin(a) * s * 0.7, W * (0.55 + 0.1 * i), (h + i * 0.23) % 1, 0.85, 1.2, wind * s); }
  }
  flush() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * 8); this.buf.needsUpdate = true; } this.n = 0; }
}

/** Chips of stone thrown up by impacts, which bounce and settle. */
export class Debris {
  constructor(root, max = 220) {
    const g = new THREE.IcosahedronGeometry(1, 0), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.7 + 0.5 * Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7)); P.setXYZ(i, x * k, y * k * 0.7, z * k); }
    g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), max);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.visible = false; root.add(this.mesh);
    this.max = max; this.list = []; this.o = new THREE.Object3D(); this.c = new THREE.Color();
  }
  clear() { this.list.length = 0; this.mesh.count = 0; this.mesh.visible = false; }
  add(x, y, z, vx, vy, vz, s, c = 0xa08a74, life = 2.5) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, s, c: this.c.set(c).multiplyScalar(rnd(0.7, 1.2)).getHex(), t: 0, life: life * rnd(0.7, 1.3), rx: rnd(0, 6), ry: rnd(0, 6), w: rnd(-12, 12) });
  }
  update(dt) {
    if (!this.list.length && !this.mesh.visible) return; let n = 0; const o = this.o;
    this.list = this.list.filter(d => (d.t += dt) < d.life);
    for (const d of this.list) {
      d.vy -= 18 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < d.s * 0.5) { d.y = d.s * 0.5; d.vy *= -0.35; d.vx *= 0.55; d.vz *= 0.55; d.w *= 0.5; if (d.vy < 1) d.vy = 0; }
      d.rx += d.w * dt; d.ry += d.w * 0.7 * dt;
      o.position.set(d.x, d.y, d.z); o.rotation.set(d.rx, d.ry, 0); o.scale.setScalar(d.s * Math.min(1, (d.life - d.t) * 3)); o.updateMatrix();
      this.mesh.setMatrixAt(n, o.matrix); this.mesh.setColorAt(n++, this.c.setHex(d.c));
    }
    this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Rain in depth layers, splashes and ripples where it lands, and sheets of driven mist. */
export class Weather {
  constructor(root) {
    this.u = { ...ENV, uWind: U(new THREE.Vector2()), uStorm: U(0), uGround: U(new THREE.Vector4(0, 0, 30, 30)), uFlash: U(0) };
    const R2 = rng(5), seeds = n => { const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = R2(); return a; };
    const make = (n, vs, fs, order) => {
      const { g } = batch(1, 4, []); g.setAttribute('iS', new THREE.InstancedBufferAttribute(seeds(n), 4)); g.instanceCount = n;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: this.u, vertexShader: vs, fragmentShader: `${ENV_PARS} uniform float uStorm, uFlash; ${fs}` }));
      m.frustumCulled = false; m.renderOrder = order; m.visible = false; m.userData.max = n; root.add(m); return m;
    };
    const VH = `attribute vec4 iS; uniform float uNow, uPixel, uStorm; uniform vec2 uWind; uniform vec4 uGround; uniform vec4 uLP[6]; uniform vec3 uLC[6]; ${LAMP_PARS} varying vec2 vQ; varying float vA; varying vec3 vE; varying vec2 vS;`;
    // drops: most fall close to the eye, the rest fill the middle distance
    this.drops = make(5000, `${VH}
      void main(){ vQ = position.xy; float far = step(0.55, iS.w); vec3 B = mix(vec3(14.0, 12.0, 14.0), vec3(44.0, 28.0, 44.0), far);
        float sp = 0.8 + 0.4*fract(iS.w*17.0); vec3 v = vec3(uWind.x, -mix(13.0, 20.0, uStorm), uWind.y)*sp; v.xz += (fract(iS.zw*31.0) - 0.5)*mix(0.8, 4.0, uStorm);
        vec3 p = mod(iS.xyz*B + v*uNow - cameraPosition, B) - B*0.5 + cameraPosition;
        vec4 mv = viewMatrix*vec4(p, 1.0); float d = max(-mv.z, 0.1);
        vec3 ax = mat3(viewMatrix)*v*mix(0.028, 0.03, uStorm)*(0.6 + 0.8*fract(iS.y*53.0)); float L = length(ax.xy); vec2 dir = ax.xy/max(L, 1e-4);
        float w = 0.005 + far*0.008, least = d*uPixel*0.8, k = mix(0.35, 1.0, min(1.0, w/least)); w = max(w, least);
        mv.xy += vec2(dir.y, -dir.x)*position.x*w + dir*position.y*L*0.5;
        vec3 e = abs(p - cameraPosition)/(B*0.5);
        vA = k*smoothstep(0.6, 2.5, d)*(1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z))))*step(uGround.x - 0.2, p.y)*(0.25 + 0.75*fract(iS.x*91.0));
        vE = lamps(p); vS = iS.xy; gl_Position = projectionMatrix*mv; }`,
      `varying vec2 vQ; varying float vA; varying vec3 vE; varying vec2 vS;
      void main(){ float a = (1.0 - abs(vQ.x))*smoothstep(-1.0, 0.6, vQ.y)*smoothstep(1.0, 0.7, vQ.y)*vA;
        vec3 c = uFogC*1.2 + uSky*0.8 + uSunC*0.3 + vE*2.0 + uFlash*0.8; gl_FragColor = vec4(c*a*0.5, a*0.1); ${TAIL} }`, 7);
    // splashes: a crown thrown up and a ring spreading on the ground, alternating
    this.splash = make(900, `${VH}
      void main(){ vQ = position.xy; float per = 0.35 + iS.w*0.3, ph = uNow/per + iS.z*10.0, t = fract(ph), cyc = floor(ph);
        vec2 h = fract(sin(vec2(cyc*12.9898 + iS.x*78.233, cyc*39.346 + iS.y*11.135))*43758.5453);
        vec2 fw = -vec2(viewMatrix[0][2], viewMatrix[2][2]); vec2 c = cameraPosition.xz + fw*7.0;
        vec2 xz = c + (h - 0.5)*22.0; float ring = step(0.7, fract(iS.w*7.3));
        vec3 p = vec3(xz.x, uGround.x + 0.03, xz.y); vec4 mv;
        if (ring > 0.5) { p.xz += position.xy*(0.05 + t*0.13); mv = viewMatrix*vec4(p, 1.0); }
        else { mv = viewMatrix*vec4(p, 1.0); mv.xy += vec2(position.x*0.11, (position.y*0.5 + 0.5)*0.14); }
        float inside = step(abs(xz.x), uGround.z)*step(abs(xz.y), uGround.w);
        vA = inside*(1.0 - t)*smoothstep(1.0, 3.0, -mv.z); vS = vec2(t, ring); vE = lamps(p); gl_Position = projectionMatrix*mv; }`,
      `varying vec2 vQ; varying float vA; varying vec3 vE; varying vec2 vS;
      void main(){ float a;
        if (vS.y > 0.5) { float r = length(vQ); a = smoothstep(0.14, 0.0, abs(r - 0.8))*0.3; }
        else { vec2 q = vec2(vQ.x, vQ.y*0.5 + 0.5); float t = vS.x; a = 0.0;
          for (int i = 0; i < 4; i++) { float s = float(i)/1.5 - 1.0; vec2 d = vec2(s*t*0.8, (1.0 - abs(s)*0.4)*3.2*t*(1.0 - t)); a += smoothstep(0.16, 0.0, length(q - d)); }
          a += smoothstep(0.5, 0.0, length(q*vec2(1.0, 3.0)))*(1.0 - t)*0.6; a = min(a, 1.0); }
        a *= vA; gl_FragColor = vec4((uFogC*1.2 + uSky*0.8 + uSunC*0.4 + vE*2.0 + uFlash)*a*0.6, 0.0); ${TAIL} }`, 4);
    // curtains of mist and driven rain rolling across the ground
    this.mist = make(48, `${VH}
      void main(){ vQ = position.xy; vec2 B = vec2(90.0); float sp = mix(3.0, 16.0, uStorm)*(0.7 + 0.6*iS.w); vec2 dir = normalize(uWind + 1e-3);
        vec2 xz = mod(iS.xy*B + dir*sp*uNow - cameraPosition.xz, B) - B*0.5 + cameraPosition.xz;
        float s = 8.0 + iS.z*9.0; vec3 p = vec3(xz.x, uGround.x + 1.5 + iS.w*mix(1.5, 5.0, uStorm), xz.y);
        vec4 mv = viewMatrix*vec4(p, 1.0); mv.xy += position.xy*vec2(s, s*0.45);
        vec2 e = abs(xz - cameraPosition.xz)/45.0;
        vA = smoothstep(5.0, 14.0, -mv.z)*(1.0 - smoothstep(0.6, 1.0, max(e.x, e.y))); vS = iS.xy; vE = lamps(p); gl_Position = projectionMatrix*mv; }`,
      `varying vec2 vQ; varying float vA; varying vec3 vE; varying vec2 vS;
      void main(){ vec2 u = vQ*0.5 + 0.5; vec3 f = texture2D(tSmoke, cell(32.0 + floor(vS.x*31.0), 8.0, u)).rgb;
        float n = texture2D(tNoise, vQ*vec2(0.25, 0.6) + vS*7.0 - vec2(uNow*0.15, 0.0)).r;
        float a = smoothstep(0.05, 0.8, f.b)*smoothstep(0.25, 0.7, n + 0.1)*vA*mix(0.16, 0.45, uStorm);
        vec3 c = uFogC*(0.8 + 0.9*f.r) + uSunC*f.r*0.15 + vE*0.5 + uFlash*0.5; gl_FragColor = vec4(c*a, a); ${TAIL} }`, 5);
  }
  set(W, M, k) {
    const on = !!M.rain && sim.on && k >= 0.5, st = M.storm ? 1 : 0;
    this.drops.visible = this.mist.visible = on; this.splash.visible = on && W.L.env !== 'sky';
    if (!on) return;
    const u = this.u; u.uStorm.value = st; u.uWind.value.set(st ? 20 : 1.8, st ? 6 : 0.6);
    this.drops.geometry.instanceCount = Math.min(5000, Math.round(3600 * M.rain * k));
    this.splash.geometry.instanceCount = Math.min(900, Math.round(700 * M.rain * k));
    this.mist.geometry.instanceCount = Math.round((st ? 40 : 18) * k);
    const L = W.L, lim = ['plains', 'ship', 'chasm'].includes(L.env) ? 0.85 : 3; u.uGround.value.set(0, 0, (L.hx || 30) * lim, (L.hz || 30) * lim);
  }
}
