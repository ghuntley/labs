// Instanced small debris: chips, splinters, flakes, brass, glass shards and paper.
// Cheap ballistic bodies that bounce off the collision world, settle and persist within a budget.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { chipGeo, rockGeo, prismGeo, splinterGeo, latheZ, paperGeo, reflective, patch, fixWinding } from './materials.js';

const KINDS = {
  rock: { geo: () => rockGeo(5), rough: 0.9, bounce: 0.3, fric: 0.6, rest: 0.55, share: 0.6 },
  flake: { geo: () => fixWinding(prismGeo([[1, 0.1], [0.3, 0.8], [-0.7, 0.6], [-1, -0.2], [-0.2, -0.8], [0.6, -0.6]], 0.35, 0.8)), rough: 0.85, bounce: 0.25, fric: 0.6, rest: 0.17, flat: true, share: 0.5 },
  // broken masonry: sharp wedges and slabs of cladding
  chip: { geo: () => chipGeo(11, [1, 0.4, 0.7], 6), stone: true, rough: 0.85, bounce: 0.3, fric: 0.6, rest: 0.32, flat: true, share: 0.8 },
  slab: { geo: () => chipGeo(23, [1, 0.22, 0.65], 7, true), stone: true, rough: 0.85, bounce: 0.22, fric: 0.55, rest: 0.2, flat: true, share: 0.6 },
  lump: { geo: () => chipGeo(37, [1, 0.6, 0.8], 11, true), stone: true, rough: 0.9, bounce: 0.2, fric: 0.5, rest: 0.5, share: 0.2 },
  splinter: { geo: () => splinterGeo(), rough: 0.8, bounce: 0.3, fric: 0.6, rest: 0.5, flat: true, share: 0.4 },
  shell: { geo: () => latheZ([[0, -0.5], [0.16, -0.5], [0.16, -0.44], [0.13, -0.42], [0.15, -0.38], [0.15, 0.5], [0.12, 0.5], [0.12, 0.3]], 8), metal: 1, rough: 0.28, bounce: 0.45, fric: 0.75, rest: 0.15, flat: true, budget: 'maxShells', life: 'shellLifeSec' },
  shard: { geo: () => fixWinding(prismGeo([[1, 0], [-0.6, 0.55], [-0.3, -0.1], [-0.8, -0.5]], 0.06)), glass: true, bounce: 0.2, fric: 0.7, rest: 0.04, flat: true, budget: 'maxShards', life: 'shardLifeSec' },
  paper: { geo: paperGeo, rough: 0.9, double: true, bounce: 0, fric: 0.5, rest: 0.03, flat: true, flutter: true, share: 0.35 },
};

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _e = new THREE.Euler();

export function glassMaterial(ctx, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: o.color ?? 0xb8d0cc, metalness: 1, roughness: 0.05, transparent: true, opacity: o.opacity ?? 0.4, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 });
  m.forceSinglePass = true;
  // Fresnel-weighted coverage plus a glint term so tumbling shards sparkle even in flat light.
  patch(m, 'glass', sh => {
    sh.uniforms.uGlint = ctx.uGlint || (ctx.uGlint = { value: new THREE.Vector3(1, 1, 1) });
    sh.fragmentShader = 'uniform vec3 uGlint;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 V = normalize(vViewPosition); float fr = pow(max(1.0 - abs(dot(normal, V)), 0.0), 3.0);
        vec3 R = reflect(-V, normal);
        float gl = pow(max(dot(R, normalize(vec3(0.3, 0.8, 0.5))), 0.0), 60.0) + pow(max(dot(R, normalize(vec3(-0.6, 0.5, -0.4))), 0.0), 80.0);
        outgoingLight = outgoingLight * 0.8 + uGlint * (gl * 5.0 + fr * 0.2 + 0.06);
        diffuseColor.a = clamp(diffuseColor.a * 0.7 + fr * fr * 0.6 + gl, 0.0, 1.0); }
      #include <opaque_fragment>`);
  });
  return reflective(ctx, m, 1.6);
}

class Bit { constructor() { this.x = this.y = this.z = this.vx = this.vy = this.vz = 0; this.q = new THREE.Quaternion(); this.wx = this.wy = this.wz = 0; this.sx = this.sy = this.sz = 1; this.r = this.g = this.b = 1; this.age = 0; this.life = 10; this.rest = false; this.rad = 0.02; this.floor = 0; this.seed = 0; this.hits = 0; this.drag = 0.1; this.gen = 0; this.land = null; } }

class Layer {
  constructor(ctx, kind, max) {
    const K = this.K = KINDS[kind]; this.ctx = ctx; this.kind = kind; this.max = max; this.bits = []; this.free = []; this.next = 0; this.dirty = true;
    let m;
    if (K.glass) m = glassMaterial(ctx);
    else { m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: K.rough, metalness: K.metal || 0, side: K.double ? THREE.DoubleSide : THREE.FrontSide, flatShading: !K.metal && !K.double }); if (K.metal) reflective(ctx, m, 1.2);
      if (K.stone) {
        m.vertexColors = true;
        m.userData.finish = false;
        patch(m, 'stone', sh => {
          sh.uniforms.uGrainT = ctx.wreck?.craters?.U.tInC || { value: ctx.tex.noise };
          sh.uniforms.uFill = ctx.stoneFill ||= { value: new THREE.Vector3() };
          sh.vertexShader = 'varying vec3 vGrain;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;');
          sh.fragmentShader = 'uniform sampler2D uGrainT; uniform vec3 uFill; varying vec3 vGrain;\n' + sh.fragmentShader
            .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.4 + 1.2 * texture2D(uGrainT, vGrain.xz * 0.12 + vGrain.y * 0.09).r;')
            // powder-covered chips in flight pick up light scattered by the dust around them
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uFill;');
        });
      } }
    this.mesh = new THREE.InstancedMesh(K.geo(), m, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.name = 'fx:' + kind; this.mesh.visible = false;
    this.mesh.castShadow = false; this.mesh.receiveShadow = !K.glass; this.mesh.userData.fx = true; this.mesh.userData.noAO = true;
    if (K.glass) this.mesh.renderOrder = 5;
    ctx.group.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, size, col) {
    let b;
    if (this.bits.length >= this.max) { b = this.bits[this.next]; this.next = (this.next + 1) % this.max; }
    else { b = this.free.pop() || new Bit(); this.bits.push(b); }
    const r = this.ctx.rng;
    b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.sx = b.sy = b.sz = size; b.rad = size * this.K.rest;
    b.r = col[0]; b.g = col[1]; b.b = col[2]; b.age = 0; b.life = TUNE[this.K.life || 'debrisLifeSec'] * (0.7 + 0.6 * r()); b.rest = false; b.hits = 0; b.gen++; b.land = null; b.seed = r() * 100; b.drag = this.K.flutter ? 3 : 0.15;
    _e.set(r() * 6.28, r() * 6.28, r() * 6.28); b.q.setFromEuler(_e);
    const sp = this.K.flutter ? 6 : 18; b.wx = r.sym(sp); b.wy = r.sym(sp); b.wz = r.sym(sp);
    this.dirty = true; return b;
  }
  update(dt) {
    const C = this.ctx.col, K = this.K, g = TUNE.gravityMps2, w = this.ctx.wind, B = this.bits;
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; b.age += dt;
      if (b.age > b.life) { this.dirty = true; if (b.age > b.life + TUNE.debrisFadeSec) { this.remove(i--); continue; } }
      if (b.rest || b.age < 0) continue;
      this.dirty = true;
      if (K.flutter) {
        const k = Math.exp(-b.drag * dt), s = b.seed + b.age * 4;
        b.vx = w[0] + (b.vx - w[0]) * k + Math.sin(s) * 5 * dt; b.vz = w[2] + (b.vz - w[2]) * k + Math.cos(s * 1.3) * 5 * dt; b.vy = (b.vy - g * 0.45 * dt) * k;
      } else { const k = Math.exp(-b.drag * dt); b.vx *= k; b.vy = b.vy * k - g * dt; b.vz *= k; }
      const sp = Math.hypot(b.vx, b.vy, b.vz), steps = sp * dt > 0.25 ? Math.min(4, Math.ceil(sp * dt / 0.25)) : 1, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
        const c = C.contact(b.x, b.y, b.z, Math.max(b.rad, 0.005));
        if (!c) continue;
        b.x += c.nx * c.d; b.y += c.ny * c.d; b.z += c.nz * c.d;
        const vn = b.vx * c.nx + b.vy * c.ny + b.vz * c.nz;
        if (vn < 0) {
          if (b.hits === 0 && this.onHit && -vn > 1.5) this.onHit(b, -vn);
          if (b.hits === 0 && b.land) { const f = b.land; b.land = null; f(b, -vn); }
          b.hits++;
          const tx = b.vx - vn * c.nx, ty = b.vy - vn * c.ny, tz = b.vz - vn * c.nz, e = -vn > 0.8 ? K.bounce : 0;
          b.vx = tx * K.fric - vn * e * c.nx; b.vy = ty * K.fric - vn * e * c.ny; b.vz = tz * K.fric - vn * e * c.nz;
          b.wx *= 0.6; b.wy *= 0.6; b.wz *= 0.6;
          if (c.ny > 0.6 && Math.hypot(b.vx, b.vy, b.vz) < 0.35) { this.settle(b); break; }
        }
      }
      if (b.y < C.killY) { this.remove(i--); continue; }
      if (!b.rest) {
        const wl = Math.hypot(b.wx, b.wy, b.wz);
        if (wl > 1e-4) { _ax.set(b.wx / wl, b.wy / wl, b.wz / wl); _q.setFromAxisAngle(_ax, wl * dt); b.q.premultiply(_q); }
        if (K.flat && b.hits > 0) this.flatten(b, 1 - Math.exp(-10 * dt));
      }
    }
  }
  flatten(b, k) {
    // rotate the thin axis (Y) toward up, or for shells lay the long axis (Z) horizontal
    if (this.kind === 'shell') { _ax.set(0, 0, 1).applyQuaternion(b.q); _p.set(_ax.x, 0, _ax.z); if (_p.lengthSq() < 1e-4) _p.set(1, 0, 0); _p.normalize(); _q.setFromUnitVectors(_ax, _p); }
    else { _ax.set(0, 1, 0).applyQuaternion(b.q); _q.setFromUnitVectors(_ax, _p.set(0, _ax.y < 0 ? -1 : 1, 0)); }
    _q2.identity().slerp(_q, k); b.q.premultiply(_q2);
  }
  settle(b) { b.rest = true; b.vx = b.vy = b.vz = 0; if (this.K.flat) this.flatten(b, this.K.stone ? 0.85 : 1); }
  remove(i) { const B = this.bits; B[i].gen++; B[i].land = null; this.free.push(B[i]); B[i] = B[B.length - 1]; B.pop(); if (this.next >= B.length) this.next = 0; }
  draw() {
    if (!this.dirty) return; this.dirty = false;
    const B = this.bits, M = this.mesh.instanceMatrix.array, Cc = this.mesh.instanceColor.array, near = this.K.stone ? this.ctx.camPos : null; let n = 0;
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; if (b.age < 0) continue;
      let f = b.age > b.life ? Math.max(0, 1 - (b.age - b.life) / TUNE.debrisFadeSec) : 1;
      // chips flying past the lens would fill the frame
      if (near && !b.rest) { const dc = Math.hypot(b.x - near[0], b.y - near[1], b.z - near[2]); if (dc < 1.6) f *= Math.max(0, (dc - 0.5) / 1.1); }
      _m.compose(_p.set(b.x, b.y, b.z), b.q, _s.set(b.sx * f, b.sy * f, b.sz * f)); _m.toArray(M, n * 16);
      Cc[n * 3] = b.r; Cc[n * 3 + 1] = b.g; Cc[n * 3 + 2] = b.b; n++;
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    for (const [a, s] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * s); a.needsUpdate = true; }
  }
  blast(p, R, F) {
    for (const b of this.bits) {
      const dx = b.x - p[0], dy = b.y - p[1], dz = b.z - p[2], d = Math.hypot(dx, dy, dz); if (d > R) continue;
      const k = F * (1 - d / R) / (d || 1); b.vx += dx * k; b.vy += Math.abs(dy * k) + F * 0.3 * (1 - d / R); b.vz += dz * k; b.rest = false; b.hits = 1; b.wx = dx * 9; b.wz = dz * 9; b.y += 0.02;
    }
  }
  clear() { for (const b of this.bits) { b.gen++; b.land = null; this.free.push(b); } this.bits.length = 0; this.next = 0; this.dirty = true; this.draw(); }
}

export class Debris {
  constructor(ctx) { this.ctx = ctx; this.layers = {}; }
  layer(kind) {
    let L = this.layers[kind];
    if (!L) { const K = KINDS[kind], base = K.budget ? TUNE[K.budget] : TUNE.maxDebris * K.share; L = this.layers[kind] = new Layer(this.ctx, kind, Math.max(16, Math.round(base * this.ctx.qd))); }
    return L;
  }
  get count() { let n = 0; for (const k in this.layers) n += this.layers[k].bits.length; return n; }
  add(kind, x, y, z, vx, vy, vz, size, col) {
    if (!this.ctx.on('debris')) return DUMMY;
    const b = this.layer(kind).add(x, y, z, vx, vy, vz, size, col);
    const r = this.ctx.rng;
    if (kind === 'splinter') { b.sx = size * r.range(2, 4); b.sy = size * r.range(0.25, 0.45); b.sz = size * r.range(0.3, 0.7); b.rad = b.sy * 0.5; }
    else if (kind === 'rock') { b.sx *= r.range(0.7, 1.3); b.sy *= r.range(0.6, 1.2); b.sz *= r.range(0.7, 1.3); }
    else if (KINDS[kind].stone) { b.sx *= r.range(0.7, 1.5); b.sy *= r.range(0.7, 1.4); b.sz *= r.range(0.6, 1.2); b.rad *= b.sy / size; }
    else if (kind === 'shard' || kind === 'flake') { b.sx *= r.range(0.6, 1.5); b.sz *= r.range(0.5, 1.2); }
    return b;
  }
  update(dt) { if (dt > 0) for (const k in this.layers) this.layers[k].update(dt); }
  draw() { for (const k in this.layers) this.layers[k].draw(); }
  blast(p, R, F) { for (const k in this.layers) this.layers[k].blast(p, R, F); }
  clear() { for (const k in this.layers) this.layers[k].clear(); }
}
const DUMMY = new Bit();
