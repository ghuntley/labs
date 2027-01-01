// Dust hanging in the lamplight, chips, sparks and rolling clouds of slack.
import * as THREE from 'three';
import { Builder, L } from './build.js';
import { common } from './shaders.js';

const moteVert = /* glsl */ `
uniform float uTime; uniform vec3 uCam; uniform float uPx;
uniform vec4 uLP[4]; uniform vec4 uLC[4]; uniform vec4 uLD[4];
in vec4 seed; out vec3 vC;
void main(){
  const float S = 9.0;
  vec3 p = seed.xyz * S;
  float t = uTime * (0.3 + seed.w * 0.5);
  p += vec3(sin(t * 0.7 + seed.w * 40.0) * 0.4 + uTime * 0.05, sin(t * 0.5 + seed.x * 30.0) * 0.3 - uTime * 0.015, cos(t * 0.6 + seed.y * 50.0) * 0.4 + uTime * 0.08);
  p = uCam + mod(p - uCam + S * 0.5, S) - S * 0.5;
  vec3 c = vec3(0.004);
  for (int i = 0; i < 4; i++) {
    vec3 L = p - uLP[i].xyz; float d = length(L) + 1e-3; L /= d;
    float x = clamp(1.0 - d * d / (uLP[i].w * uLP[i].w + 1e-3), 0.0, 1.0);
    float a = x * x / (0.5 + d * d * 0.6);
    if (uLC[i].w > -1.5) a *= smoothstep(uLC[i].w, uLD[i].w, dot(L, uLD[i].xyz));
    c += uLC[i].rgb * a;
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float tw = 0.6 + 0.4 * sin(uTime * (1.0 + seed.w * 3.0) + seed.x * 100.0);
  float edge = smoothstep(S * 0.5, S * 0.3, length(p - uCam)) * smoothstep(0.25, 0.8, -mv.z);
  vC = c / (1.0 + c * 1.5) * 0.10 * tw * edge;
  gl_PointSize = clamp(uPx * (0.004 + seed.w * 0.005) / -mv.z, 1.0, 3.5);
  gl_Position = projectionMatrix * mv;
}`;
const moteFrag = `in vec3 vC; out vec4 o; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; o = vec4(vC * max(0.0, 1.0 - r * r), 1.0); }`;

const puffVert = common + /* glsl */ `
in vec3 iPos; in vec4 iCol; in vec4 iDat; // size, rot, age, kind
out vec2 vUv; out vec4 vCol; out vec4 vDat; out vec3 vW;
void main(){
  vUv = position.xy; vCol = iCol; vDat = iDat;
  float c = cos(iDat.y), s = sin(iDat.y);
  vec2 q = mat2(c, -s, s, c) * position.xy * iDat.x;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vW = iPos + right * q.x + up * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;
const puffFrag = common + /* glsl */ `
in vec2 vUv; in vec4 vCol; in vec4 vDat; in vec3 vW; out vec4 o;
void main(){
  float r = length(vUv);
  vec3 c = vCol.rgb; float a;
  if (vDat.w < 0.5) { // smoke
    vec2 q = vUv * 0.3 + vDat.y * 3.1;
    float w = texture(uNoise, q * 0.7 + vDat.z * 0.04).b;
    float n = texture(uNoise, q + w * 0.25 + vDat.z * 0.03).r * 0.55 + texture(uNoise, vUv * 0.75 + vDat.y + w * 0.2).g * 0.45;
    float body = smoothstep(1.0, 0.15, r);
    a = body * smoothstep(0.38, 0.85, n + body * 0.28 - min(vDat.z, 4.0) * 0.05) * vCol.a * 1.7;
    a *= smoothstep(0.3, 1.4, length(vW - uCam));
    c *= 0.55 + 0.9 * n * n + 0.15 * vUv.y;
  } else if (vDat.w < 1.5) { // spark / glow
    a = exp(-r * r * 5.0) * vCol.a * step(r, 1.0);
    #ifdef DIRECT
    c = min(c * 0.3, vec3(1.0));
#endif
    o = vec4(c * a, 0.0); return;
  } else { // droplet streak
    a = smoothstep(1.0, 0.3, length(vUv * vec2(5.0, 1.0))) * vCol.a;
  }
  float f = 1.0 - exp(-length(vW - uCam) * uFog.a);
  c = mix(c, uFog.rgb, f);
#ifdef DIRECT
  c *= 1.6; c = pow(clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0), vec3(0.4545));
#endif
  o = vec4(c * a, a);
}`;

export class Fx {
  constructor(engine) {
    this.e = engine;
    this.rand = () => Math.random();
    const n = engine.q.dust;
    const g = new THREE.BufferGeometry(), seed = new Float32Array(n * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const v4 = () => ({ value: [0, 1, 2, 3].map(() => new THREE.Vector4()) });
    this.mu = { uTime: engine.shared.uTime, uCam: engine.shared.uCam, uPx: { value: 800 }, uLP: v4(), uLC: v4(), uLD: v4() };
    this.motes = new THREE.Points(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: moteVert, fragmentShader: moteFrag, uniforms: this.mu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes.frustumCulled = false; this.motes.renderOrder = 8;
    engine.scene.add(this.motes);

    // billboards
    this.max = engine.q.cheap ? 80 : 360;
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.iPos = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.iCol = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.iDat = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    q.setAttribute('iPos', this.iPos); q.setAttribute('iCol', this.iCol); q.setAttribute('iDat', this.iDat);
    this.pq = q;
    const { uTime, uCam, uFog, uAmb, uNoise } = engine.shared;
    this.puffs = new THREE.Mesh(q, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: puffVert, fragmentShader: puffFrag, defines: engine.q.post ? {} : { DIRECT: 1 },
      uniforms: { uTime, uCam, uFog, uAmb, uNoise }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 7;
    engine.scene.add(this.puffs);
    this.ps = [];

    // chips
    this.maxC = engine.q.cheap ? 40 : 220;
    const b = new Builder(); b.mat(L.coal, [1.3, 1.3, 1.3], 0.5); b.rock(1, 0, 0, 0, { n: 5, m: 3, seed: 3, sy: 0.7, ry: 0 });
    const holder = new THREE.Group();
    this.cdyn = engine.addDynamic(holder, { r: 6 });
    this.chips = new THREE.InstancedMesh(b.geometry(), this.cdyn.mat(), this.maxC);
    this.chips.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.chips.frustumCulled = false; this.chips.count = 0;
    this.chips.setColorAt(0, new THREE.Color(1, 1, 1));
    holder.add(this.chips);
    this.cs = [];
    this.m4 = new THREE.Matrix4(); this.qt = new THREE.Quaternion(); this.eu = new THREE.Euler(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.col = new THREE.Color();
    this.density = 1;
    this.lights = [];
  }
  clear() { this.ps = []; this.cs = []; }
  r(a = 1) { return (this.rand() - 0.5) * 2 * a; }

  // irradiance reaching a point, for tinting smoke
  lightAt(x, y, z, out = [0, 0, 0]) {
    this.e.rig.bounce(x, z, out);
    const amb = this.e.shared.uAmb.value;
    out[0] = out[0] * 2 + amb.x; out[1] = out[1] * 2 + amb.y; out[2] = out[2] * 2 + amb.z;
    for (const l of this.lights) {
      let dx = x - l.x, dy = y - l.y, dz = z - l.z; const d = Math.hypot(dx, dy, dz) + 1e-3;
      if (d > l.range) continue;
      let a = (1 - (d * d) / (l.range * l.range)) ** 2 / (1 + d * d * 0.55);
      if (l.outer > -1.5) { const c = (dx * l.dx + dy * l.dy + dz * l.dz) / d; a *= Math.min(1, Math.max(0, (c - l.outer) / (l.inner - l.outer))); }
      a *= l.on * l.k;
      out[0] += l.base[0] * a; out[1] += l.base[1] * a; out[2] += l.base[2] * a;
    }
    return out;
  }
  puff(x, y, z, o = {}) {
    if (this.ps.length >= this.max) this.ps.shift();
    const kind = o.kind || 0;
    let c = o.col || [0.3, 0.28, 0.26];
    if (kind !== 1) { const l = this.lightAt(x, y, z), m = 1 / (1 + (l[0] + l[1] + l[2]) * 0.6); c = [c[0] * l[0] * m, c[1] * l[1] * m, c[2] * l[2] * m]; }
    this.ps.push({ x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, s0: o.s0 ?? 0.1, s1: o.s1 ?? 0.6, life: o.life || 2, t: 0, c, a: o.a ?? 0.3, rot: kind === 2 ? 0 : this.rand() * 6.28, vr: kind ? 0 : this.r(0.4), drag: o.drag ?? 1.5, g: o.g || 0, kind, floor: o.floor ?? -1e9 });
  }
  chip(x, y, z, vx, vy, vz, size, floor, col) {
    if (this.cs.length >= this.maxC) this.cs.shift();
    this.cs.push({ x, y, z, vx, vy, vz, size, floor, t: 0, life: 2.5 + this.rand() * 2, rx: this.rand() * 6, ry: this.rand() * 6, w: this.r(14), rest: false, col: col || 1 });
  }
  // A pick striking home.
  impact(p, n, power = 1, floor = p.y - 1.2, o = {}) {
    const R = this.rand, k = this.density;
    const nc = Math.round((3 + power * 6) * k);
    for (let i = 0; i < nc; i++) {
      const s = 1 + R() * 2.6 * (0.6 + power * 0.5);
      this.chip(p.x, p.y, p.z, n.x * s + this.r(1.5), n.y * s + this.r(1.2) + 1.0, n.z * s + this.r(1.5), 0.006 + R() ** 3 * 0.022 * (0.7 + power * 0.3), floor, o.rock ? 5 : 1);
    }
    const np = Math.round((2 + power * 4) * k);
    for (let i = 0; i < np; i++) {
      const s = 0.3 + R() * 1.1;
      this.puff(p.x + n.x * 0.08, p.y + n.y * 0.08, p.z + n.z * 0.08, { vx: n.x * s + this.r(0.5), vy: this.r(0.4) + 0.1, vz: n.z * s + this.r(0.5), s0: 0.06, s1: 0.35 + R() * 0.45 * (0.6 + power * 0.5), life: 1.6 + R() * 2.2, a: 0.12 + 0.06 * power, col: o.rock ? [0.36, 0.33, 0.3] : [0.17, 0.16, 0.155], drag: 2.2, g: -0.03 });
    }
    if (o.sparks) this.sparks(p, n, o.sparks);
  }
  sparks(p, n, count = 10, col = [9, 4.5, 1.4]) {
    for (let i = 0; i < count * this.density; i++) {
      const s = 1.5 + this.rand() * 3;
      this.puff(p.x, p.y, p.z, { kind: 1, vx: n.x * s + this.r(2.2), vy: n.y * s + this.r(2) + 0.8, vz: n.z * s + this.r(2.2), s0: 0.018, s1: 0.006, life: 0.25 + this.rand() * 0.4, a: 1, col, drag: 1, g: 7 });
    }
    this.puff(p.x + n.x * 0.05, p.y, p.z + n.z * 0.05, { kind: 1, s0: 0.14, s1: 0.2, life: 0.07, a: 0.3 * (this.flash ?? 1), col: [col[0] * 0.4, col[1] * 0.4, col[2] * 0.4] });
  }
  cloud(x, y, z, size = 1, count = 10, col) {
    for (let i = 0; i < count * this.density; i++) {
      const a = this.rand() * 6.28, s = (0.4 + this.rand()) * size;
      this.puff(x + this.r(0.35) * size, y + this.rand() * 0.3, z + this.r(0.35) * size, { vx: Math.cos(a) * s, vy: 0.1 + this.rand() * 0.4 * size, vz: Math.sin(a) * s, s0: 0.2 * size, s1: (0.7 + this.rand() * 0.7) * size, life: 2.0 + this.rand() * 2.2, a: 0.1, col: col || [0.2, 0.185, 0.17], drag: 1.6, g: -0.02 });
    }
  }
  splash(x, y, z, k = 1, col = [0.5, 0.5, 0.5]) {
    for (let i = 0; i < 7 * k * this.density; i++) this.puff(x, y + 0.03, z, { kind: 2, vx: this.r(0.9), vy: 1 + this.rand() * 1.4 * k, vz: this.r(0.9), s0: 0.035, s1: 0.03, life: 0.5, a: 0.7, col, drag: 0.5, g: 9, floor: y });
  }
  trickle(x, y, z, floor, n = 6) {
    for (let i = 0; i < n * this.density; i++) this.chip(x + this.r(0.3), y, z + this.r(0.3), this.r(0.1), -this.rand(), this.r(0.1), 0.006 + this.rand() * 0.012, floor, 4);
    this.puff(x, y - 0.3, z, { vy: -0.5, s0: 0.15, s1: 0.6, life: 3, a: 0.16, col: [0.4, 0.37, 0.34], drag: 0.6 });
  }

  update(dt, lights) {
    this.lights = lights;
    for (let i = 0; i < 4; i++) {
      const l = lights[i], u = this.mu;
      if (!l) { u.uLC.value[i].set(0, 0, 0, -2); u.uLP.value[i].set(0, -999, 0, 1); continue; }
      const k = l.on * l.k;
      u.uLP.value[i].set(l.x, l.y, l.z, l.range); u.uLC.value[i].set(l.base[0] * k, l.base[1] * k, l.base[2] * k, l.outer); u.uLD.value[i].set(l.dx, l.dy, l.dz, l.inner);
    }
    this.mu.uPx.value = this.e.H / (2 * Math.tan((this.e.camera.fov * Math.PI) / 360));
    // puffs, far to near
    const cam = this.e.camera.position;
    let n = 0;
    const ps = this.ps;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.t += dt;
      if (p.t >= p.life || p.y < p.floor) continue;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr - p.g * dt; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
      ps[n++] = p;
    }
    ps.length = n;
    ps.sort((a, b) => b.d - a.d);
    for (let i = 0; i < n; i++) {
      const p = ps[i], u = p.t / p.life;
      const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) ** 3);
      const a = p.kind === 0 ? p.a * Math.min(1, u * 8) * (1 - u) ** 1.5 : p.a * (1 - u);
      this.iPos.setXYZ(i, p.x, p.y, p.z); this.iCol.setXYZW(i, p.c[0], p.c[1], p.c[2], a); this.iDat.setXYZW(i, s, p.rot, p.t, p.kind);
    }
    this.pq.instanceCount = n;
    this.iPos.needsUpdate = this.iCol.needsUpdate = this.iDat.needsUpdate = true;
    // chips
    n = 0;
    const cs = this.cs;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      c.t += dt;
      if (c.t > c.life) continue;
      if (!c.rest) {
        c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.w * dt; c.ry += c.w * 0.7 * dt;
        if (c.y < c.floor + c.size * 0.5) {
          c.y = c.floor + c.size * 0.5;
          if (Math.abs(c.vy) < 1.2) c.rest = true;
          c.vy *= -0.3; c.vx *= 0.5; c.vz *= 0.5; c.w *= 0.5;
        }
      }
      cs[n] = c;
      const s = c.size * Math.min(1, (c.life - c.t) * 2);
      this.m4.compose(this.v.set(c.x - cam.x, c.y - cam.y, c.z - cam.z), this.qt.setFromEuler(this.eu.set(c.rx, c.ry, 0)), this.sc.set(s, s, s));
      this.chips.setMatrixAt(n, this.m4);
      this.chips.setColorAt(n, this.col.setScalar(c.col));
      n++;
    }
    cs.length = n;
    this.cdyn.obj.position.copy(cam); this.cdyn.obj.position.y -= 1;
    this.chips.position.y = 1;
    this.chips.count = n;
    this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }
}
