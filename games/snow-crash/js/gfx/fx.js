// Pooled particles, glows, beams, ground decals and sword trails.
import * as THREE from './three.js';
import { TEX, U } from './mats.js';
import { rng } from '../../core/util.js';
import { NOREFL } from './renderer.js';

const VERT = `
attribute vec3 iPos; attribute vec4 iCol; attribute vec4 iDat; attribute vec3 iVel;
varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vSeed;
void main(){
  vUv = position.xy; vCol = iCol; vKind = iDat.z; vSeed = iDat.w;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  float c = cos(iDat.y), s = sin(iDat.y); vec2 q = position.xy;
  if (dot(iVel, iVel) > 1e-4) {
    vec3 vv = mat3(viewMatrix) * iVel; vec2 d = vv.xy; float l = length(d);
    d = l > 1e-4 ? d / l : vec2(0., 1.); vec2 n = vec2(-d.y, d.x);
    mv.xy += n * q.x * iDat.x + d * q.y * (iDat.x + l);
  } else mv.xy += mat2(c, s, -s, c) * q * iDat.x;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
uniform sampler2D tSmoke; uniform float uAdd; varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vSeed;
void main(){
  float r = length(vUv); vec4 o;
  if (vKind < .5) { float a = max(0., 1. - r); a = a * a * (1. + 2. * a * a); o = vec4(vCol.rgb * a * vCol.a, a * vCol.a); }
  else if (vKind < 1.5) {
    vec2 cell = vec2(mod(floor(vSeed * 4.), 2.), floor(vSeed * 2.));
    vec3 t = texture2D(tSmoke, (clamp(vUv * .5 + .5, .01, .99) + cell) * .5).rgb;
    float a = t.r * vCol.a;
    o = uAdd > .5 ? vec4(vCol.rgb * a * (.5 + t.b), a) : vec4(vCol.rgb * (.45 + t.g * .8), a);
  } else if (vKind < 2.5) { float a = smoothstep(.12, 0., abs(r - .85)); o = vec4(vCol.rgb * a * vCol.a, a * vCol.a); }
  else { vec2 b = abs(vUv); float a = step(max(b.x, b.y), .8); o = uAdd > .5 ? vec4(vCol.rgb * a * vCol.a, a) : vec4(vCol.rgb, a * vCol.a); }
  if (o.a < .003) discard;
  gl_FragColor = uAdd > .5 ? vec4(o.rgb, 1.) : o;
}`;

class Pool {
  constructor(max, add) {
    this.max = max; this.n = 0; this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.P = A('iPos', 3); this.C = A('iCol', 4); this.D = A('iDat', 4); this.V = A('iVel', 3);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { tSmoke: { value: TEX.smoke }, uAdd: { value: add ? 1 : 0 } },
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 6 : 5; g.instanceCount = 0;
    for (let i = 0; i < max; i++) this.list.push({});
  }
  spawn() { return this.n < this.max ? this.list[this.n++] : null; }
  put(i, x, y, z, r, g, b, a, size, rot, kind, seed, vx = 0, vy = 0, vz = 0) {
    const P = this.P.array, C = this.C.array, D = this.D.array, V = this.V.array;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; C[i * 4] = r; C[i * 4 + 1] = g; C[i * 4 + 2] = b; C[i * 4 + 3] = a;
    D[i * 4] = size; D[i * 4 + 1] = rot; D[i * 4 + 2] = kind; D[i * 4 + 3] = seed; V[i * 3] = vx; V[i * 3 + 1] = vy; V[i * 3 + 2] = vz;
  }
  flush(n) { this.mesh.geometry.instanceCount = n; for (const a of [this.P, this.C, this.D, this.V]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
}

const _c = new THREE.Color();
export class Fx {
  constructor(scene, k = 1) {
    this.k = k; this.R = rng(99);
    this.add = new Pool(Math.round(2500 * Math.max(0.4, k)), true); this.alpha = new Pool(Math.round(1200 * Math.max(0.4, k)), false);
    this.group = new THREE.Group(); this.group.add(this.add.mesh, this.alpha.mesh); scene.add(this.group);
    this.imm = []; this.lights = []; this.decals = []; this.beams = []; this.trails = []; this.smokeTint = new THREE.Color(0.5, 0.5, 0.5);
    this.time = 0;
  }
  clear() { this.add.n = this.alpha.n = 0; this.lights.length = 0; for (const d of this.decals) d.visible = false; for (const b of this.beams) b.visible = false; for (const t of this.trails) t.reset(); this.R = rng(99); }
  n(c) { return Math.max(1, Math.round(c * this.k)); }

  // o: {x,y,z,vx,vy,vz,life,size,grow,col,a,drag,grav,kind,add,stretch}
  emit(o) {
    const pool = o.add === false ? this.alpha : this.add, p = pool.spawn(); if (!p) return;
    const c = o.col?.isColor ? o.col : _c.set(o.col ?? 0xffffff), g = o.gain ?? 1;
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.t = 0; p.life = o.life || 1; p.s0 = o.size || 0.2; p.s1 = (o.size || 0.2) * (o.grow ?? 1);
    p.r = c.r * g; p.g = c.g * g; p.b = c.b * g; p.a = o.a ?? 1; p.drag = o.drag || 0; p.grav = o.grav || 0;
    p.kind = o.kind || 0; p.rot = this.R() * 6.28; p.spin = o.spin ?? (this.R() - 0.5); p.seed = this.R(); p.st = o.stretch || 0; p.floor = o.floor; p.fade = o.fadeIn || 0;
    return p;
  }
  // One-frame sprite.
  sprite(x, y, z, size, col, gain = 1, kind = 0, a = 1) { if (this.imm.length < 600) this.imm.push(x, y, z, size, col, gain, kind, a); }

  sparks(x, y, z, n = 14, col = 0xffb060, sp = 8, dir) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) {
      const s = sp * R.range(0.4, 1.2);
      this.emit({ x, y, z, vx: (R() - 0.5) * 2 * s + (dir?.x || 0) * s, vy: R() * s + (dir?.y || 0) * s, vz: (R() - 0.5) * 2 * s + (dir?.z || 0) * s, life: R.range(0.2, 0.55), size: 0.025, col, gain: 6, grav: 14, drag: 1.5, stretch: 0.035, floor: 0 });
    }
    this.emit({ x, y, z, life: 0.12, size: 0.7, grow: 0.4, col, gain: 4 });
  }
  puff(x, y, z, n = 6, { col, size = 0.6, sp = 1.5, life = 1.2, a = 0.35, up = 0.8, grow = 2.5 } = {}) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) this.emit({ add: false, kind: 1, x: x + R.range(-0.3, 0.3) * size, y, z: z + R.range(-0.3, 0.3) * size, vx: R.range(-sp, sp), vy: up * R.range(0.5, 1.5), vz: R.range(-sp, sp), life: life * R.range(0.7, 1.3), size: size * R.range(0.7, 1.2), grow, col: col ?? this.smokeTint, a, drag: 1.5, fadeIn: 0.1 });
  }
  pixels(x, y, z, n = 30, col = 0x66ccff, sp = 3) {
    const R = this.R;
    for (let i = 0; i < this.n(n); i++) this.emit({ kind: 3, x: x + R.range(-0.3, 0.3), y: y + R.range(-0.8, 0.8), z: z + R.range(-0.3, 0.3), vx: R.range(-sp, sp), vy: R.range(-0.5, sp), vz: R.range(-sp, sp), life: R.range(0.4, 1.1), size: R.range(0.02, 0.06), grow: 0, col, gain: 3, drag: 2.5, spin: 0 });
  }
  ring(x, y, z, r, col = 0xffffff, life = 0.4) { this.emit({ kind: 2, x, y, z, size: r * 0.2, grow: 5, life, col, gain: 2.5 }); }
  explode(x, y, z, s = 1) {
    const R = this.R;
    this.emit({ x, y, z, life: 0.25, size: 6 * s, grow: 1.5, col: 0xffa050, gain: 5 });
    for (let i = 0; i < this.n(14); i++) this.emit({ kind: 1, x: x + R.range(-1, 1) * s, y: y + R.range(0, 1) * s, z: z + R.range(-1, 1) * s, vx: R.range(-5, 5) * s, vy: R.range(1, 7) * s, vz: R.range(-5, 5) * s, life: R.range(0.5, 1.1), size: 1.6 * s, grow: 2.4, col: R() < 0.5 ? 0xff6a20 : 0xffa040, gain: 3, drag: 3 });
    for (let i = 0; i < this.n(12); i++) this.emit({ add: false, kind: 1, x, y: y + s, z, vx: R.range(-3, 3) * s, vy: R.range(2, 6) * s, vz: R.range(-3, 3) * s, life: R.range(1.8, 3.2), size: 2 * s, grow: 3, col: 0x1c1a19, a: 0.6, drag: 1.2, fadeIn: 0.25 });
    this.sparks(x, y, z, 24, 0xffa040, 16 * s);
    this.light(x, y + 2 * s, z, 0xff8030, 40 * s, 400 * s, 0.8);
  }
  splash(x, y, z, s = 1) {
    const R = this.R;
    for (let i = 0; i < this.n(16); i++) this.emit({ add: false, kind: 1, x: x + R.range(-1, 1) * s, y, z: z + R.range(-1, 1) * s, vx: R.range(-3, 3) * s, vy: R.range(5, 16) * s, vz: R.range(-3, 3) * s, life: R.range(0.9, 1.6), size: 1.2 * s, grow: 2.5, col: 0xc8d4dc, a: 0.55, grav: 12, drag: 0.8 });
  }
  fire(x, y, z, s = 1, dt = 0.016) {
    const R = this.R;
    if (R() < dt * 30 * this.k) this.emit({ kind: 1, x: x + R.range(-0.3, 0.3) * s, y, z: z + R.range(-0.3, 0.3) * s, vx: R.range(-0.3, 0.3), vy: R.range(1.5, 3) * s, vz: R.range(-0.3, 0.3), life: R.range(0.4, 0.8), size: 0.5 * s, grow: 0.3, col: R() < 0.5 ? 0xff5a10 : 0xff9a30, gain: 2.5 });
    if (R() < dt * 5 * this.k) this.emit({ add: false, kind: 1, x, y: y + 1.2 * s, z, vx: 0.4, vy: 2 * s, vz: 0.2, life: 3, size: 0.6 * s, grow: 4, col: 0x222222, a: 0.3, fadeIn: 0.2 });
  }
  light(x, y, z, col, r, p, life) { if (this.lights.length > 3) this.lights.shift(); this.lights.push({ x, y, z, c: new THREE.Color(col), r, k: 1, p, p0: p, t: 0, life }); }

  // Flat marker on the ground, requested each frame.
  decal(x, y, z, r, col, { fill = 0, a = 1, kind = 0, len = 0, rot = 0 } = {}) {
    let d = this.decals[this.nd];
    if (!d) {
      d = new THREE.Mesh(DECAL_G, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        uniforms: { uC: { value: new THREE.Color() }, uP: { value: new THREE.Vector4() }, uTime: U.uTime },
        vertexShader: 'varying vec2 vU; void main(){ vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform vec3 uC; uniform vec4 uP; uniform float uTime; varying vec2 vU;
          void main(){ float r = length(vU), a;
            if (uP.z < .5) { a = smoothstep(.06, 0., abs(r - .93)) * 1.5 + step(r, uP.x) * .35 + smoothstep(1., .3, r) * .12 * step(r, 1.); a += step(.5, fract(atan(vU.y, vU.x) * 3.82 + uTime)) * smoothstep(.05, 0., abs(r - .8)) * .6; }
            else if (uP.z < 1.5) { float e = min(1. - abs(vU.x), 1. - abs(vU.y)); a = smoothstep(.12, 0., e) * 1.2 + step(vU.y * .5 + .5, uP.x) * .35 + .1; a *= step(.3, fract(vU.y * 4. - abs(vU.x) - uTime * 2.)) * .5 + .5; }
            else if (uP.z < 2.5) { a = max(0., 1. - r); a *= a; }
            else { float w = (vU.y * .5 + .5); a = smoothstep(1., .2, abs(vU.x) / (1. - w * .6 + .2)) * (1. - w) * smoothstep(0., .1, w); }
            gl_FragColor = vec4(uC * a * uP.y, 1.); }` }));
      d.rotation.order = 'YXZ'; d.renderOrder = 2; d.layers.set(NOREFL); this.group.add(d); this.decals.push(d);
    }
    this.nd++; d.visible = true; d.position.set(x, y + 0.04, z); d.rotation.set(-Math.PI / 2, rot, 0); d.scale.set(r, len || r, 1);
    d.material.uniforms.uC.value.set(col); d.material.uniforms.uP.value.set(fill, a, kind, 0);
  }
  // Glowing shaft or cable between two points.
  beam(ax, ay, az, bx, by, bz, w, col, gain = 2, soft = 1) {
    let b = this.beams[this.nb];
    if (!b) {
      b = new THREE.Mesh(BEAM_G, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uC: { value: new THREE.Color() }, uS: { value: 1 } },
        vertexShader: 'varying float vY; varying float vF; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform vec3 uC; uniform float uS; varying float vY; varying float vF; void main(){ float a = uS > 1.5 ? pow(vF, 2.) * (1. - vY) : uS > .5 ? vF * vF : 1.; gl_FragColor = vec4(uC * a, 1.); }' }));
      b.renderOrder = 4; b.frustumCulled = false; this.group.add(b); this.beams.push(b);
    }
    this.nb++; b.visible = true; b.position.set(ax, ay, az);
    _d.set(bx - ax, by - ay, bz - az); const L = _d.length() || 0.001;
    b.quaternion.setFromUnitVectors(_up, _d.divideScalar(L)); b.scale.set(w, L, w);
    b.material.uniforms.uC.value.set(col).multiplyScalar(gain); b.material.uniforms.uS.value = soft;
  }
  trail(col) { const t = new Trail(col); this.group.add(t.mesh); this.trails.push(t); return t; }

  begin() { this.nd = 0; this.nb = 0; this.imm.length = 0; }
  update(dt) {
    this.time += dt;
    for (let i = this.nd; i < this.decals.length; i++) this.decals[i].visible = false;
    for (let i = this.nb; i < this.beams.length; i++) this.beams[i].visible = false;
    for (const pool of [this.add, this.alpha]) {
      let i = 0;
      while (i < pool.n) {
        const p = pool.list[i]; p.t += dt;
        if (p.t >= p.life) { pool.list[i] = pool.list[--pool.n]; pool.list[pool.n] = p; continue; }
        const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.grav * dt; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
        if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; }
        const u = p.t / p.life, a = p.a * (1 - u * u) * (p.fade ? Math.min(1, u / p.fade) : 1);
        pool.put(i, p.x, p.y, p.z, p.r, p.g, p.b, a, p.s0 + (p.s1 - p.s0) * u, p.kind === 3 ? 0 : p.rot, p.kind, p.seed, p.vx * p.st, p.vy * p.st, p.vz * p.st);
        i++;
      }
      let n = pool.n;
      if (pool === this.add) for (let j = 0; j < this.imm.length && n < pool.max; j += 8) {
        const m = this.imm; _c.set(m[j + 4]); const g = m[j + 5];
        pool.put(n++, m[j], m[j + 1], m[j + 2], _c.r * g, _c.g * g, _c.b * g, m[j + 7], m[j + 3], 0, m[j + 6], 0.3);
      }
      pool.flush(n);
    }
    for (const l of this.lights) { l.t += dt; l.p = l.p0 * Math.max(0, 1 - l.t / l.life) ** 2; }
    this.lights = this.lights.filter(l => l.t < l.life);
    for (const t of this.trails) t.update(dt);
  }
  dispose() { for (const t of this.trails) { t.mesh.removeFromParent(); t.mesh.geometry.dispose(); t.mesh.material.dispose(); } this.trails = []; }
}
const DECAL_G = new THREE.PlaneGeometry(2, 2);
const BEAM_G = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0);
const _d = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

class Trail {
  constructor(col, n = 16) {
    this.n = n; this.pts = []; this.life = 0.16;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 6); this.al = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.al, 1));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(col).multiplyScalar(2.5) } },
      vertexShader: 'attribute float al; varying float vA; void main(){ vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * vA, 1.); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  reset() { this.pts.length = 0; }
  push(a, b) { this.pts.unshift({ a: a.clone(), b: b.clone(), t: 0 }); if (this.pts.length > this.n) this.pts.pop(); }
  update(dt) {
    for (const p of this.pts) p.t += dt;
    while (this.pts.length && this.pts[this.pts.length - 1].t > this.life) this.pts.pop();
    this.mesh.visible = this.pts.length > 1; if (!this.mesh.visible) return;
    for (let i = 0; i < this.n; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)], k = i < this.pts.length ? 1 - p.t / this.life : 0;
      this.pos.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], i * 6); this.al[i * 2] = 0; this.al[i * 2 + 1] = k * k;
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.al.needsUpdate = true;
  }
}
