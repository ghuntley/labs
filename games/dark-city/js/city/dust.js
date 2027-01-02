// Dust, grit and sparks shed where buildings move. Hands the work to fx when there is one.
import * as THREE from '../vendor/three.js';
import { rng, clamp } from '../core/util.js';
import { TUNE } from './tuning.js';
import { toWorld } from './buildings.js';
import { FACES } from './builder.js';

const VS = `
attribute vec4 aP; attribute vec4 aV; attribute vec4 aS; // pos+birth, vel+life, size0 size1 kind seed
uniform float uT; uniform float uGround;
varying vec2 vQ; varying vec4 vI;
void main(){
  float age = uT - aP.w, t = age / aV.w;
  vQ = position.xy; vI = vec4(t, aS.z, aS.w, 0.0);
  if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = aP.xyz; float sz = mix(aS.x, aS.y, 1.0 - (1.0 - t) * (1.0 - t));
  if (aS.z < 0.5) { float dr = (1.0 - exp(-age * 1.2)) / 1.2; p += aV.xyz * dr + vec3(0.0, age * 0.25, 0.0); p.y = max(p.y, uGround + sz * 0.3); }
  else { p += aV.xyz * age; p.y -= 4.9 * age * age; if (p.y < uGround) { p.y = uGround; vI.x = 1.0; } }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float a = aS.w * 6.283 + age * 0.3 * (aS.w - 0.5);
  vec2 c = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
  if (aS.z > 1.5) { vec3 vv = mat3(modelViewMatrix) * (aV.xyz - vec3(0.0, 9.8 * age, 0.0)); vec2 d = normalize(vv.xy + 1e-4); c = d * position.x * 4.0 + vec2(-d.y, d.x) * position.y; }
  mv.xy += c * sz;
  vI.w = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D tNoise; uniform vec3 uCol; uniform vec3 uWarm; uniform float uFog;
varying vec2 vQ; varying vec4 vI;
void main(){
  float r = length(vQ); if (r > 1.0) discard;
  if (vI.y > 1.5) { gl_FragColor = vec4(vec3(6.0, 2.6, 0.8) * (1.0 - vI.x), 0.0); return; }
  if (vI.y > 0.5) { gl_FragColor = vec4(uCol * 0.25, 1.0); return; }
  float n = texture2D(tNoise, vQ * 0.35 + vI.z * 7.0).r;
  float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9) * smoothstep(0.0, 0.12, vI.x) * (1.0 - smoothstep(0.35, 1.0, vI.x));
  a *= 0.32 * smoothstep(0.5, 4.0, vI.w) * exp(-vI.w * uFog);
  vec3 c = mix(uCol, uWarm, 0.5 - vQ.y * 0.4) * (0.7 + 0.6 * n);
  gl_FragColor = vec4(c * a, a);
}`;

export class Dust {
  constructor(R, root, T, fx, ground = 0) {
    this.R = R; this.fx = fx; this.r = rng(99); this.ground = ground; this.t = 0; this.tokens = TUNE.dustMaxPerS; this.emitters = new Map();
    // the placeholder fx draws wire balls; anything that bare is better replaced
    this.useFx = !!fx && typeof fx.burst === 'function' && !/wireframe/.test(String(fx.burst));
    const n = this.n = this.useFx ? 0 : Math.round(TUNE.ownDust * (R.q?.particles ?? 1) * 1.5);
    if (!n) return;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = ['aP', 'aV', 'aS'].map(k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; });
    for (let i = 0; i < n; i++) { this.A[0].array[i * 4 + 3] = -100; this.A[1].array[i * 4 + 3] = 1; }
    g.instanceCount = n; this.i = 0; this.until = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 }, uGround: { value: ground }, tNoise: T.uniforms.tNoise, uCol: { value: new THREE.Color(0.10, 0.105, 0.10) }, uWarm: { value: new THREE.Color(0.20, 0.15, 0.10) }, uFog: { value: 0.004 } } });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.visible = false; this.mesh.name = 'city:dust';
    root.add(this.mesh);
  }
  puff(p, v, life, s0, s1, kind = 0) {
    if (!this.n) return;
    const i = (this.i = (this.i + 1) % this.n) * 4;
    this.A[0].array.set([p[0], p[1], p[2], this.t], i); this.A[1].array.set([v[0], v[1], v[2], life], i); this.A[2].array.set([s0, s1, kind, this.r()], i);
    this.dirty = true; this.until = Math.max(this.until, this.t + life);
  }
  // kind: 'dust' | 'rise' | 'grit' | 'sparks' | 'crumble'
  burst(kind, pos, dir = [0, 1, 0], scale = 1) {
    const r = this.r;
    if (this.useFx) {
      // fx sizes its bursts for hand-held events; buildings need them several times larger and far fewer loose bodies
      const K = TUNE.fxDustK * scale;
      try {
        if (kind === 'rise') this.fx.burst('riseDust', { pos, size: [3 * scale, 1, 1.5 * scale], scale: 1 });
        else if (kind === 'impact') this.fx.burst('riseDust', { pos, size: [5 * scale, 1, 2 * scale], scale: 1.4 });
        else if (kind === 'sparks') this.fx.burst('sparks', { pos, dir, normal: dir, scale: 2.5 * scale });
        else if (kind === 'crumble') this.fx.burst('crumble', { pos, normal: dir, scale: 2 * scale, kind: 'brick' });
        else if (kind === 'grit') {
          if (this.fx.burst('grit', { pos, normal: dir, scale: 2 * scale }) === false) this.fx.burst('dust', { pos, dir, normal: dir, scale: K * 0.5 });
          else this.fx.burst('dust', { pos, dir: [dir[0], -0.6, dir[2]], normal: dir, scale: K * 0.45 });
          if (r() < 0.12) this.fx.debris?.({ pos, count: 2, kind: 'brick', size: 0.16, vel: [dir[0] * 1.2, 0, dir[2] * 1.2], spread: 0.8 });
        } else this.fx.burst('dust', { pos, dir, normal: dir, scale: K });
      } catch (e) { console.warn('city: fx.burst failed', e); this.useFx = false; }
      return;
    }
    const j = (k = 1) => (r() - 0.5) * 2 * k;
    if (kind === 'sparks') { for (let i = 0; i < 8; i++) this.puff(pos, [dir[0] * 4 + j(4), 2 + r() * 4, dir[2] * 4 + j(4)], 0.5 + r() * 0.6, 0.035, 0.02, 2); return; }
    if (kind === 'grit' || kind === 'crumble') for (let i = 0; i < 6 * scale; i++) this.puff([pos[0] + j(), pos[1] + j(), pos[2] + j()], [dir[0] * 1.5 + j(), r() * 1.5, dir[2] * 1.5 + j()], 1.6, 0.05 + r() * 0.06, 0.05, 1);
    const n = kind === 'grit' ? 1 : kind === 'impact' ? 6 : 3;
    for (let i = 0; i < n; i++) { const s = (kind === 'impact' ? 5 : 2.5) * (0.5 + r());
      this.puff([pos[0] + j(1.5 * scale), pos[1] + j(0.5), pos[2] + j(1.5 * scale)], [dir[0] * s + j(), dir[1] * s * 0.6 + r() * 0.8, dir[2] * s + j()], 2.2 + r() * 2.2, 0.8 * scale, (2.6 + r() * 2) * scale, 0); }
  }
  // A random point on the outside of a building at height y above its base.
  onWall(it, y, out = 0.3) {
    const r = this.r; let f = r.int(0, 3); for (let i = 0; i < 4 && !it.exposed[f]; i++) f = (f + 1) % 4;
    return this.onFace(it, f, r() - 0.5, y, out);
  }
  onFace(it, f, u, y, out = 0.3) {
    const b = it.b, [nx, nz] = FACES[f];
    const lx = nx ? nx * (b.w / 2 + out) : u * b.w, lz = nz ? nz * (b.d / 2 + out) : u * b.d;
    const [x, z] = toWorld(b, lx, lz), [dx, dz] = toWorld({ x: 0, z: 0, yaw: b.yaw }, nx, nz);
    return { pos: [x, (b.y || 0) + y, z], dir: [dx, 0.2, dz] };
  }
  spend(k = 1) { if (this.tokens < k) return false; this.tokens -= k; return true; }

  update(dt, bld, day = 0) {
    this.t += dt; this.tokens = Math.min(TUNE.dustMaxPerS, this.tokens + dt * TUNE.dustMaxPerS);
    const range = TUNE.dustRangeM * (this.R.q?.city ?? 1);
    for (const e of bld.events) {
      const it = e.it, b = it.b;
      if (e.type === 'gone') { this.quiet(it); continue; }
      if (!TUNE.on.dust || it.dist > range) continue;
      if (e.type === 'start' && this.useFx && this.emitters.size < 6 && !this.emitters.has(it) && b.h > 4) {
        // sift from the eave of the face nearest the eye
        const c = bld.camPos || { x: 0, z: 0 }; let best = null;
        for (let f = 0; f < 4; f++) { if (!it.exposed[f]) continue; const w = this.onFace(it, f, 0, Math.min(b.h, 24), 0.6), d = Math.hypot(w.pos[0] - c.x, w.pos[2] - c.z); if (!best || d < best.d) best = { ...w, d, f }; }
        if (best) try {
          const along = Math.abs(best.dir[0]) > Math.abs(best.dir[2]), len = Math.min(14, FACES[best.f][0] ? b.d : b.w);
          const h = this.fx.emit('dustFall', { pos: best.pos, size: along ? [0.8, 1, len] : [len, 1, 0.8], rate: 1.5, warm: false }); if (h) { h.face = best.f; this.emitters.set(it, h); }
        } catch {}
      }
      if (e.type === 'stop') {
        this.quiet(it);
        if (Math.abs(it.m.travel) > 2) for (let i = 0; i < (this.useFx ? 2 : 4); i++) if (this.spend()) { const w = this.onWall(it, 0.3); this.burst(it.m.travel < -2 ? 'impact' : 'dust', w.pos, w.dir, 1.3); }
      }
    }
    bld.events.length = 0;
    if (TUNE.on.dust && dt > 0) for (const it of bld.list) {
      const m = it.m, b = it.b; if (!(m.active || it.auto) || it.dist > range || b.h < 0.5) continue;
      const e = this.emitters.get(it); if (e) e.set?.({ pos: this.onFace(it, e.face, 0, Math.min(b.h, 24), 0.6).pos });
      const k = Math.max(m.energy, it.auto ? 0.5 : 0);
      it.dust -= dt * (0.4 + k);
      if (it.dust <= 0 && k > 0.08) {
        it.dust = TUNE.dustEveryS * (this.useFx ? 1.6 : 1) * (0.6 + this.r() * 0.8) * (1 + it.dist / 60);
        if (this.spend()) {
          const sc = clamp((b.w + b.d) / 30, 0.7, 1.8), pick = this.r();
          if (Math.abs(b.morph || 0) > 0.01 && b.morph < 0.99 || it.auto) { const w = this.onWall(it, this.r() * b.h); this.burst(pick < 0.5 ? 'grit' : 'dust', w.pos, w.dir, sc); }
          else if (pick < 0.6) { const w = this.onWall(it, 0.4); this.burst(m.rise > 0.5 ? 'rise' : 'dust', w.pos, w.dir, sc); }
          else if (pick < 0.85) { const w = this.onWall(it, it.A.C.G + 0.5); this.burst('grit', w.pos, w.dir, sc); }
          else { const w = this.onWall(it, b.h * (0.5 + this.r() * 0.5)); this.burst('grit', w.pos, w.dir, sc); }
        }
      }
      if (it.contact) {
        it.gt = (it.gt || 0) - dt;
        if (it.gt <= 0 && this.spend()) {
          it.gt = TUNE.grindEveryS * (this.useFx ? 2.5 : 1); const c = it.contact, y = c.lo + (c.hi - c.lo) * this.r() * (this.r() < 0.5 ? 0.3 : 1), l = Math.hypot(c.nx, c.nz) || 1;
          const pos = [c.x, y, c.z], dir = [-c.nz / l, 0.3, c.nx / l];
          const q = this.r(); this.burst(q < 0.45 ? 'sparks' : q < (this.useFx ? 0.6 : 0.8) ? 'crumble' : 'dust', pos, dir, 1.2);
          if (this.useFx && q > 0.9) try { this.fx.debris?.({ pos, count: 4, kind: 'brick', size: 0.25, vel: [dir[0] * 2, 1, dir[2] * 2], spread: 1.5 }); } catch {}
        }
      }
    }
    // grit shaken loose from a building in the player's grip
    if (TUNE.on.dust && dt > 0) for (const it of bld.list) if (it.m.strain > 0.4 && !it.m.active && this.r() < dt * 3 * it.m.strain && this.spend()) { const w = this.onWall(it, (0.2 + this.r() * 0.8) * it.b.h); this.burst('grit', w.pos, w.dir, 0.6); }
    if (this.mesh) {
      this.mat.uniforms.uT.value = this.t; this.mesh.visible = this.t < this.until;
      this.mat.uniforms.uCol.value.setRGB(0.10 + day * 0.5, 0.105 + day * 0.47, 0.10 + day * 0.42); this.mat.uniforms.uWarm.value.setRGB(0.20 + day * 0.5, 0.15 + day * 0.5, 0.10 + day * 0.45);
      if (this.dirty) { for (const a of this.A) a.needsUpdate = true; this.dirty = false; }
    }
  }
  quiet(it) { const e = this.emitters.get(it); if (e) { try { e.stop(); } catch {} this.emitters.delete(it); } }
  dispose() { for (const it of [...this.emitters.keys()]) this.quiet(it); if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); } }
}
