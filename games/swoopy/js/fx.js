// Particles, wingtip trails, speed streaks and ground decals.
import { THREE, V3 } from './kit.js';
import { lin } from './parts.js';
import { U } from './light.js';

// shape: 0 soft puff, 1 spark, 2 feather, 3 star, 4 ring, 5 petal, 6 streak
export class Particles {
  constructor(scene, cap, additive) {
    this.cap = cap; this.list = []; this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.aP = mk('iP', 4); this.aC = mk('iC', 4); this.aR = mk('iR', 4);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uSkyAmb: U.uSkyAmb, uSunCol: U.uSunCol }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, defines: additive ? { ADD: 1 } : {},
      vertexShader: `attribute vec4 iP, iC, iR; varying vec2 vU; varying vec4 vC; varying float vS;
        void main(){ vU = position.xy; vC = iC; vS = iR.y;
          float c = cos(iR.x), s = sin(iR.x), asp = iR.z;
          if (iR.w > 0.5) { // velocity-aligned: project the world direction into view space
            vec3 dv = mat3(viewMatrix) * vec3(c, s, 0.0); float l = length(dv.xy);
            asp = max(1.0, asp * l); if (l > 1e-3) { c = dv.x / l; s = dv.y / l; }
          }
          vec2 q = position.xy * vec2(asp, 1.0) * iP.w; q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); mv.xy += q; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uSkyAmb, uSunCol; varying vec2 vU; varying vec4 vC; varying float vS;
        float fall(float hi, float lo, float x) { return 1.0 - smoothstep(lo, hi, x); }
        void main(){
          float r = length(vU), a = 0.0; vec3 c = vC.rgb;
          if (vS < 0.5) { a = fall(1.0, 0.0, r); a *= a; }
          else if (vS < 1.5) { a = fall(1.0, 0.1, r); c *= 1.0 + max(1.0 - r, 0.0) * 2.0; }
          else if (vS < 2.5) { vec2 q = vU; q.y -= 0.25 * q.x * q.x; float w = 0.9 * sqrt(max(0.0, 1.0 - q.x * q.x)); a = fall(w, w - 0.25, abs(q.y)); c = mix(c, c * 0.08 + 0.01, step(0.25, q.x) * step(0.5, vC.r)); c *= 0.85 + 0.15 * step(0.08, abs(q.y)); }
          else if (vS < 3.5) { float an = atan(vU.y, vU.x); float k = 0.45 + 0.55 * pow(abs(cos(an * 2.5)), 6.0); a = fall(k, k - 0.15, r); }
          else if (vS < 4.5) { a = fall(0.09, 0.0, abs(r - 0.86)); }
          else if (vS < 5.5) { a = fall(1.0, 0.7, length(vU * vec2(1.0, 1.5))); }
          else { a = fall(1.0, 0.0, abs(vU.y)) * fall(1.0, 0.2, abs(vU.x)); }
          a *= vC.a; if (a < 0.004) discard;
          #ifdef ADD
            gl_FragColor = vec4(c * a, 1.0);
          #else
            gl_FragColor = vec4(c * (uSkyAmb * 0.7 + uSunCol * 0.32), a);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 7 : 6;
    scene.add(this.mesh);
  }
  add(o) {
    if (this.list.length >= this.cap) this.list.shift();
    const c = typeof o.c === 'number' ? lin(o.c) : o.c || [1, 1, 1], k = o.k ?? 1;
    this.list.push({ x: o.x, y: o.y, z: o.z ?? 0, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: 0, max: o.life ?? 1, s0: o.s ?? 0.2, s1: o.s1 ?? o.s ?? 0.2,
      r: c[0] * k, g: c[1] * k, b: c[2] * k, a: o.a ?? 1, rot: o.rot || 0, vr: o.vr || 0, shape: o.shape || 0, asp: o.asp || 1, drag: o.drag || 0, grav: o.grav || 0, flut: o.flut || 0, seed: Math.random() * 10, align: o.align, floor: o.floor });
  }
  clear() { this.list.length = 0; }
  update(dt) {
    const P = this.aP.array, C = this.aC.array, R = this.aR.array;
    let n = 0;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      p.life += dt; if (p.life >= p.max) continue;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy = p.vy * d - p.grav * dt; p.vz *= d;
      if (p.flut) { p.vx += Math.sin(p.life * 5 + p.seed) * p.flut * dt; p.rot += Math.cos(p.life * 4 + p.seed) * dt * 3; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vx = p.vy = p.vz = p.vr = p.flut = 0; }
      if (p.align) p.rot = Math.atan2(p.vy, p.vx);
      this.list[n] = p;
      const u = p.life / p.max, j = n * 4;
      P[j] = p.x; P[j + 1] = p.y; P[j + 2] = p.z; P[j + 3] = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u));
      C[j] = p.r; C[j + 1] = p.g; C[j + 2] = p.b; C[j + 3] = p.a * Math.min(1, u * 12) * (1 - u * u);
      R[j] = p.rot; R[j + 1] = p.shape; R[j + 2] = p.asp; R[j + 3] = p.align ? 1 : 0;
      n++;
    }
    this.list.length = n;
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    if (n) for (const a of [this.aP, this.aC, this.aR]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}

export class Trail {
  constructor(scene, color, n = 36, width = 0.08, life = 0.45) {
    this.n = n; this.width = width; this.life = life; this.pts = [];
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 6); this.al = new Float32Array(n * 4);
    const idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('al', new THREE.BufferAttribute(this.al, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 al; varying vec2 vA; void main(){ vA = al; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 c; varying vec2 vA; void main(){ float e = max(1.0 - abs(vA.y), 0.0); gl_FragColor = vec4(c * vA.x * e * e, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh);
    this.t = V3(); this.v = V3(); this.sd = V3();
  }
  color(c, k = 1) { this.mat.uniforms.c.value.set(c).multiplyScalar(k); }
  reset() { this.pts.length = 0; this.mesh.visible = false; }
  update(p, strength, dt, cam) {
    for (const q of this.pts) q.age += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].age > this.life) this.pts.pop();
    if (dt > 0 && (strength > 0.01 || this.pts.length)) {
      const h = this.pts[0];
      if (h && h.age < (this.gap ?? 1 / 70) && this.pts.length > 1) { h.p.copy(p); h.s = strength; }
      else { this.pts.unshift({ p: p.clone(), age: 0, s: strength }); if (this.pts.length > this.n) this.pts.pop(); }
    }
    const m = this.pts.length;
    this.mesh.visible = m > 1;
    if (m < 2) return;
    for (let i = 0; i < this.n; i++) {
      const q = this.pts[Math.min(i, m - 1)], a = this.pts[Math.max(0, Math.min(i, m - 1) - 1)].p, b = this.pts[Math.min(i + 1, m - 1)].p;
      this.t.subVectors(a, b); this.v.subVectors(cam.position, q.p); this.sd.crossVectors(this.t, this.v).normalize();
      const u = Math.max(0, 1 - q.age / this.life), w = this.width * (0.3 + 0.7 * u);
      this.pos.set([q.p.x + this.sd.x * w, q.p.y + this.sd.y * w, q.p.z + this.sd.z * w, q.p.x - this.sd.x * w, q.p.y - this.sd.y * w, q.p.z - this.sd.z * w], i * 6);
      const al = i < m ? u * u * q.s : 0;
      this.al.set([al, -1, al, 1], i * 4);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.al.needsUpdate = true;
  }
}

// Flat decals on the ground: contact shadows, splats, target markers, danger rings.
export class Decals {
  constructor(scene, cap = 96) {
    this.cap = cap;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    const mk = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.aP = mk('iP', 4); this.aC = mk('iC', 4); this.aS = mk('iS', 2);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `attribute vec4 iP, iC; attribute vec2 iS; varying vec2 vU; varying vec4 vC; varying float vS;
        void main(){ vU = position.xz; vC = iC; vS = iS.x; vec3 p = iP.xyz + vec3(position.x * iP.w, 0.0, position.z * iP.w * iS.y); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vU; varying vec4 vC; varying float vS;
        float fall(float hi, float lo, float x) { return 1.0 - smoothstep(lo, hi, x); }
        void main(){ float r = length(vU), a;
          if (vS < 0.5) a = fall(1.0, 0.1, r);
          else if (vS < 1.5) { float an = atan(vU.y, vU.x); float k = 0.55 + 0.2 * sin(an * 7.0) + 0.12 * sin(an * 13.0 + 1.0); a = fall(k, k - 0.08, r); }
          else if (vS < 2.5) { float an = atan(vU.y, vU.x) + uTime * 3.0; a = fall(0.12, 0.04, abs(r - 0.8)) * step(0.0, sin(an * 6.0)) + fall(0.9, 0.0, r) * 0.25; }
          else { float an = atan(vU.y, vU.x); a = fall(0.14, 0.06, abs(r - 0.82)) + (step(0.5, fract(an * 2.5 + r * 2.0 - uTime)) * 0.35) * step(r, 0.8); }
          a *= vC.a; if (a < 0.004) discard;
          gl_FragColor = vec4(vC.rgb, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh);
    this.n = 0;
  }
  begin() { this.n = 0; }
  add(x, y, z, r, c, a, shape = 0, asp = 1, k = 1) {
    if (this.n >= this.cap) return;
    const i = this.n++, cc = lin(c);
    this.aP.array.set([x, y + 0.015, z, r], i * 4); this.aC.array.set([cc[0] * k, cc[1] * k, cc[2] * k, a], i * 4); this.aS.array.set([shape, asp], i * 2);
  }
  end() {
    this.mesh.geometry.instanceCount = this.n;
    for (const a of [this.aP, this.aC, this.aS]) a.needsUpdate = true;
  }
}
