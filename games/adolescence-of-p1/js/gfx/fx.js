// Particles, beams, weather and holograms.
import * as THREE from './three.js';
import { U, NOISE } from './materials.js';

const _c = new THREE.Color();

// One instanced batch of camera-facing quads. A quad with velocity stretches into a streak.
class Batch {
  constructor(max, add) {
    this.max = max; this.n = 0; this.live = [];
    const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.aP = A('aP', 4); this.aV = A('aV', 4); this.aC = A('aC', 4);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide,
      uniforms: { uNoise: U.uNoise, uTime: U.uTime },
      vertexShader: `attribute vec4 aP, aV, aC; varying vec4 vC; varying vec3 vQ;
        void main(){ vC = aC; vQ = vec3(position.xy, aV.w);
          vec4 mv = viewMatrix*vec4(aP.xyz,1.0);
          if (aV.w > 1.5) { // flat on the ground
            vec3 w = aP.xyz + vec3(position.x, 0.0, position.y)*aP.w; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.0); return; }
          vec3 v = (viewMatrix*vec4(aV.xyz,0.0)).xyz; float l = length(v.xy);
          if (l > 1e-4) { vec2 d = v.xy/l; vec2 s = vec2(-d.y,d.x); mv.xy += d*position.x*(l*0.5+aP.w) + s*position.y*aP.w; }
          else mv.xy += position.xy*aP.w;
          gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec4 vC; varying vec3 vQ; ${NOISE}
        void main(){ float r = length(vQ.xy); float a; float aa = min(fwidth(r), 0.1);
          if (vQ.z > 2.5) a = (1.0-smoothstep(0.0,0.12+aa,abs(r-0.85)))*0.12/(0.12+aa)*(1.0-smoothstep(0.97,1.0,r)); // ring
          else if (vQ.z > 1.5) a = (1.0-smoothstep(0.0,1.0,r))*0.8;              // disc
          else if (vQ.z > 0.5) a = (1.0-smoothstep(0.1,1.0,r))*(0.4+0.9*texture2D(uNoise, vQ.xy*0.25+vC.rg*3.0+uTime*0.02).r); // smoke
          else { a = max(1.0-r,0.0); a = a*a; }
          ${add ? 'gl_FragColor = vec4(vC.rgb*a*vC.a,1.0);' : 'gl_FragColor = vec4(vC.rgb, clamp(a*vC.a,0.0,1.0));'} }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 20 : 10;
    g.instanceCount = 0;
  }
  push(x, y, z, s, vx, vy, vz, k, r, g, b, a) {
    if (this.n >= this.max) return; const i = this.n++ * 4, P = this.aP.array, V = this.aV.array, C = this.aC.array;
    P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = s; V[i] = vx; V[i + 1] = vy; V[i + 2] = vz; V[i + 3] = k; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a;
  }
  flush() { this.g.instanceCount = this.n; for (const a of [this.aP, this.aV, this.aC]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } this.n = 0; }
}

export class Fx {
  constructor(scene, scale = 1) {
    this.k = scale; this.add = new Batch(Math.round(3000 * Math.max(0.4, scale)), true); this.soft = new Batch(Math.round(800 * Math.max(0.4, scale)), false);
    this.group = new THREE.Group(); this.group.add(this.soft.mesh, this.add.mesh); scene.add(this.group);
    this.parts = []; this.seed = 1;
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  clear() { this.parts.length = 0; }
  // immediate-mode draws for this frame
  glow(x, y, z, s, c, a = 1, e = 1) { _c.set(c); this.add.push(x, y, z, s, 0, 0, 0, 0, _c.r * e, _c.g * e, _c.b * e, a); }
  beam(ax, ay, az, bx, by, bz, w, c, a = 1, e = 3) { _c.set(c); this.add.push((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, w, bx - ax, by - ay, bz - az, 0, _c.r * e, _c.g * e, _c.b * e, a); }
  ring(x, y, z, s, c, a = 1, e = 2) { _c.set(c); this.add.push(x, y, z, s, 0, 0, 0, 3, _c.r * e, _c.g * e, _c.b * e, a); }
  disc(x, y, z, s, c, a = 1, e = 1) { _c.set(c); this.add.push(x, y, z, s, 0, 0, 0, 2, _c.r * e, _c.g * e, _c.b * e, a); }
  shadow(x, y, z, s, a = 0.5) { this.soft.push(x, y, z, s, 0, 0, 0, 2, 0, 0, 0, a); }
  puff(x, y, z, s, c, a = 0.3) { _c.set(c); this.soft.push(x, y, z, s, 0, 0, 0, 1, _c.r, _c.g, _c.b, a); }

  emit(o) { if (this.parts.length < 1500) this.parts.push({ vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, s: 0.05, s1: 0, g: 0, drag: 0, a: 1, k: 0, soft: false, st: 0, ...o }); }
  burst(x, y, z, c, { n = 14, sp = 4, life = 0.4, s = 0.05, g = -6, e = 4, dir = null, spread = 1, drag = 3, st = 0.04, soft = false, s1 = 0, a = 1 } = {}) {
    _c.set(c); n = Math.max(1, Math.round(n * this.k));
    for (let i = 0; i < n; i++) {
      let vx = this.rnd() * 2 - 1, vy = this.rnd() * 2 - 1, vz = this.rnd() * 2 - 1; const l = Math.hypot(vx, vy, vz) || 1, v = sp * (0.4 + this.rnd() * 0.8);
      vx /= l; vy /= l; vz /= l;
      if (dir) { vx = dir[0] + vx * spread; vy = dir[1] + vy * spread; vz = dir[2] + vz * spread; }
      this.emit({ x, y, z, vx: vx * v, vy: vy * v, vz: vz * v, life: life * (0.6 + this.rnd() * 0.8), s, s1, g, drag, r: _c.r * e, gg: _c.g * e, b: _c.b * e, st: soft ? 0 : st, soft, k: soft ? 1 : 0, a });
    }
  }
  smoke(x, y, z, c = '#808080', o = {}) { this.burst(x, y, z, c, { n: 6, sp: 0.8, life: 1.4, s: 0.3, s1: 1.2, g: 0.4, e: 1, drag: 1.5, soft: true, a: 0.35, ...o }); }
  wave(x, y, z, c, s = 3, life = 0.5) { _c.set(c); this.emit({ x, y, z, s: 0.2, s1: s, life, k: 3, r: _c.r * 3, gg: _c.g * 3, b: _c.b * 3 }); }
  flash(x, y, z, c, s = 1, life = 0.12, e = 5) { _c.set(c); this.emit({ x, y, z, s, s1: s * 0.3, life, r: _c.r * e, gg: _c.g * e, b: _c.b * e }); }
  tracer(ax, ay, az, bx, by, bz, c, w = 0.03, life = 0.1, e = 5) { _c.set(c); this.emit({ x: (ax + bx) / 2, y: (ay + by) / 2, z: (az + bz) / 2, s: w, s1: w * 0.3, life, r: _c.r * e, gg: _c.g * e, b: _c.b * e, fixed: [bx - ax, by - ay, bz - az] }); }

  update(dt) {
    const P = this.parts; let j = 0;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) continue; P[j++] = p;
      const f = p.t / p.life, dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.g * dt; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = p.s + (p.s1 - p.s) * f, a = p.a * (p.soft ? Math.sin(f * Math.PI) : 1 - f);
      const v = p.fixed || [p.vx * p.st, p.vy * p.st, p.vz * p.st];
      (p.soft ? this.soft : this.add).push(p.x, p.y, p.z, s, v[0], v[1], v[2], p.k, p.r, p.gg, p.b, a);
    }
    P.length = j;
    this.add.flush(); this.soft.flush();
  }
  dispose() { this.group.removeFromParent(); for (const b of [this.add, this.soft]) { b.g.dispose(); b.mat.dispose(); } }
}

// GPU weather wrapped around the camera: rain, snow, motes, embers.
export function weather(kind, n = 1500, color = '#a0b0c8', box = 24) {
  const cfg = { rain: [0.012, 0.5, -14, 0.35], snow: [0.03, 0, -1.2, 0.8], motes: [0.015, 0, 0.05, 0.6], embers: [0.02, 0.05, 1.2, 1.5], ash: [0.02, 0, -0.5, 0.5], leaves: [0.05, 0, -0.9, 0.5], data: [0.03, 0.25, 2.5, 1.2] }[kind] || [0.02, 0, 0, 0.5];
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const s = new Float32Array(n * 3); let q = 7; for (let i = 0; i < s.length; i++) { q = (q * 16807) % 2147483647; s[i] = q / 2147483647; }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 3)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(color).multiplyScalar(cfg[3]) }, uK: { value: new THREE.Vector4(cfg[0], cfg[1], cfg[2], box) } },
    vertexShader: `attribute vec3 aS; uniform float uTime; uniform vec4 uK; varying vec3 vQ;
      void main(){ float B = uK.w; vec3 p = aS*B; p.y += uTime*uK.z*(0.7+0.6*aS.x);
        if (uK.y < 0.2) { p.x += sin(uTime*0.5+aS.y*40.0)*0.6; p.z += cos(uTime*0.4+aS.z*40.0)*0.6; } else p.x += uTime*1.0;
        p = mod(p-cameraPosition+B*0.5, B)-B*0.5+cameraPosition;
        vec4 mv = viewMatrix*vec4(p,1.0); float d = -mv.z;
        vQ = vec3(position.xy, (1.0-smoothstep(B*0.3,B*0.5,d))*smoothstep(0.3,1.5,d));
        mv.xy += position.xy*vec2(uK.x, uK.x+uK.y);
        gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; varying vec3 vQ; void main(){ float a = max(1.0-length(vQ.xy),0.0); gl_FragColor = vec4(uC*a*vQ.z,1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.userData.noRefl = true; return mesh;
}

// Additive fresnel shell for holograms.
export function holoMat(color = '#40c0ff', k = 1, o = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, wireframe: !!o.wire,
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k }, uTime: U.uTime, uF: { value: o.freq || 60 }, uFill: { value: o.fill ?? 0.12 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = cameraPosition-w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK, uTime, uF, uFill; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ float f = pow(max(1.0-abs(dot(normalize(vN),normalize(vV))),0.0),2.0); float s = 0.7+0.3*sin(vW.y*uF-uTime*5.0);
        float b = 1.0+0.8*smoothstep(0.95,1.0,sin(vW.y*2.0-uTime*1.5));
        gl_FragColor = vec4(uC*(uFill+f*1.5)*s*b*uK,1.0); }`,
  });
}

// Soft cone of light in haze. Apex at origin, opening downward along -y.
export function shaft(color, r = 1.5, h = 5, k = 0.15, top = 0.1) {
  const g = new THREE.CylinderGeometry(top, r, h, 20, 1, true); g.translate(0, -h / 2, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) }, uH: { value: h }, uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW; uniform float uH; void main(){ vH = -position.y/uH; vec4 w = modelMatrix*vec4(position,1.0); vW=w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = cameraPosition-w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW; ${NOISE}
      void main(){ float f = pow(abs(dot(normalize(vN),normalize(vV))),2.0); float n = 0.6+0.8*texture2D(uNoise, vW.xz*0.1+vW.y*0.05+uTime*0.01).r;
        gl_FragColor = vec4(uC*f*n*pow(clamp(1.0-vH,0.0,1.0),1.5)*smoothstep(0.0,0.05,vH)*smoothstep(0.5,3.0,length(vV)),1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 12; return mesh;
}

// Camera-facing glow sprite (static).
let glowTex;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return glowTex = new THREE.CanvasTexture(c);
}
export function sprite(color, s = 1, k = 1) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  sp.scale.setScalar(s); return sp;
}

// A slab of daylight falling through a window of w x h at the origin, reaching `len` along +z and sinking by `drop` per metre.
export function beam(color, w, h, len = 3, drop = 0.7, k = 0.05) {
  const P = [], Q = [], I = [];
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  // nested shells soften the edges
  for (let s = 0; s < 3; s++) {
    const f = 1 - s * 0.22, b = P.length / 3;
    for (let e = 0; e < 2; e++) for (const [x, y] of c) { const z = e * len; P.push(x * w / 2 * f * (1 + e * 0.15), y * h / 2 * f - z * drop, z); Q.push(e, x, y); }
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; I.push(b + i, b + j, b + 4 + j, b + i, b + 4 + j, b + 4 + i); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(k) }, uTime: U.uTime, uNoise: U.uNoise },
    vertexShader: `attribute vec3 aQ; varying vec3 vQ; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vQ = aQ; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = cameraPosition-w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; varying vec3 vQ; varying vec3 vN; varying vec3 vV; varying vec3 vW; ${NOISE}
      void main(){ float f = pow(abs(dot(normalize(vN),normalize(vV))),1.5);
        float edge = 1.0 - smoothstep(0.3, 1.0, min(abs(vQ.y), abs(vQ.z)) > 0.0 ? max(abs(vQ.y)*(1.0-step(0.999,abs(vQ.y))), abs(vQ.z)*(1.0-step(0.999,abs(vQ.z)))) : 0.0);
        float n = 0.5 + texture2D(uNoise, vW.xz*0.12 + vW.y*0.07 + uTime*0.008).r;
        float slat = 0.75 + 0.25*sin(vQ.z*40.0);
        gl_FragColor = vec4(uC*f*edge*n*slat*(1.0-vQ.x)*(1.0-vQ.x)*smoothstep(0.0,0.08,vQ.x)*smoothstep(0.0,0.4,vW.y)*smoothstep(0.4,2.0,length(vV)),1.0); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 12; mesh.userData.noRefl = true; return mesh;
}
