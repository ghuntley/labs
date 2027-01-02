// Bullet-time projectiles: a modelled round plus the stacked refractive ripples trailing behind it.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { QuadBatch, PREMUL, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL, COMBINE_GLSL } from './grab.js';
import { latheZ, reflective, patch } from './materials.js';
import { DK } from './distort.js';
import { SPR } from './textures.js';
import { vec, unit, sub, len, clamp, smooth, hash1 } from './util.js';

// The wake is drawn on a proxy cylinder. Each fragment intersects its view ray with a train of
// paraboloid wavefronts z = z_k + bend*r^2, which reads as crescents from the side and rings head-on.
const WAKE_VS = /* glsl */`
attribute vec4 iHead; attribute vec4 iDir; attribute vec4 iPar; attribute vec4 iTint;
varying vec3 vW; varying vec4 vHead; varying vec4 vDir; varying vec4 vPar; varying vec4 vTint;
void main() {
  // iHead: head position, radius   iDir: backward axis, length   iPar: strength, phase, spacing, seed
  vec3 ax = iDir.xyz; vec3 t = normalize(abs(ax.y) < 0.95 ? cross(ax, vec3(0.0, 1.0, 0.0)) : cross(ax, vec3(1.0, 0.0, 0.0))); vec3 b = cross(ax, t);
  float R = iHead.w * 1.9;
  vec3 w = iHead.xyz + ax * (position.z * (iDir.w + R) - R * 0.5) + (t * position.x + b * position.y) * R;
  vW = w; vHead = iHead; vDir = iDir; vPar = iPar; vTint = iTint;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`;
const WAKE_FS = /* glsl */`
uniform float uExposure; uniform float uAspect; uniform float uMotion; uniform float uTime; uniform mat4 uView; uniform float uProj;
varying vec3 vW; varying vec4 vHead; varying vec4 vDir; varying vec4 vPar; varying vec4 vTint;
${GRAB_GLSL}
${OUT_GLSL}
${COMBINE_GLSL}
void main() {
  vec3 ro = cameraPosition, rd = normalize(vW - cameraPosition);
  vec3 ax = vDir.xyz; float R = vHead.w, L = vDir.w, S = vPar.z, str = vPar.x;
  vec3 oc = ro - vHead.xyz;
  float oz = dot(oc, ax), dz = dot(rd, ax);
  vec3 orr = oc - ax * oz, drr = rd - ax * dz;
  // clip the ray to the bounding cylinder
  float Rm = R * 1.8;
  float A = dot(drr, drr), B = dot(orr, drr), C = dot(orr, orr) - Rm * Rm;
  float t0 = 0.0, t1 = 1e5;
  if (A > 1e-6) { float disc = B * B - A * C; if (disc < 0.0) discard; disc = sqrt(disc); t0 = max(t0, (-B - disc) / A); t1 = (-B + disc) / A; }
  else if (C > 0.0) discard;
  if (abs(dz) > 1e-5) { float ta = (0.0 - oz) / dz, tb = (L - oz) / dz; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); } else if (oz < 0.0 || oz > L) discard;
  if (uGrab.w > 0.5) { // stop at scene geometry
    vec3 fw = -vec3(uView[0][2], uView[1][2], uView[2][2]);
    t1 = min(t1, fxSceneDepth(fxScreenUv()) / max(dot(rd, fw), 1e-3));
  }
  if (t1 <= t0) discard;

  float bend = 0.55 / R;           // curvature of each wavefront
  // f(t) = oz + dz t - bend*|orr + drr t|^2 - phase ; wavefronts sit where f = k*S
  float qa = -bend * A, qb = dz - 2.0 * bend * B, qc = oz - bend * dot(orr, orr) - vPar.y;
  float tm = A > 1e-6 ? clamp(-B / A, t0, t1) : 0.5 * (t0 + t1);
  vec3 accN = vec3(0.0); float acc = 0.0, rim = 0.0, core = 0.0;

  // Walk outward from the closest approach in both directions, visiting the nearest fronts.
  for (int side = 0; side < 2; side++) {
    float ta = side == 0 ? t0 : tm, tb = side == 0 ? tm : t1;
    if (tb - ta < 1e-5) continue;
    float fa = (qa * ta + qb) * ta + qc, fb = (qa * tb + qb) * tb + qc;
    float fm = side == 0 ? fb : fa, fo = side == 0 ? fa : fb;
    float dirn = fo > fm ? 1.0 : -1.0;
    float k = dirn > 0.0 ? ceil(fm / S) : floor(fm / S);
    for (int i = 0; i < WAKE_N; i++) {
      float F = k * S; k += dirn;
      if ((F - fo) * dirn > 0.0) break;
      float t;
      if (abs(qa) < 1e-5) t = (F - qc) / qb;
      else { float c = qc - F, disc = qb * qb - 4.0 * qa * c; if (disc < 0.0) break; disc = sqrt(disc);
        float r1 = (-qb - disc) / (2.0 * qa), r2 = (-qb + disc) / (2.0 * qa);
        t = (r1 >= ta - 1e-3 && r1 <= tb + 1e-3) ? r1 : r2; }
      float z = oz + dz * t; if (z < 0.0 || z > L) continue;
      vec3 rv = orr + drr * t; float r = length(rv);
      float u = z / L;
      float kk = F / S;
      float jit = fract(sin(kk * 12.9898 + vPar.w) * 43758.5453);
      // fronts open up quickly behind the nose, then widen slowly and dissolve
      float open = smoothstep(0.0, R * 2.5, z);
      float Rk = R * (0.35 + 0.65 * open) * (1.0 + 0.6 * u) * (0.9 + 0.2 * jit);
      if (r > Rk) continue;
      float x = r / Rk;
      vec3 n = normalize(ax - 2.0 * bend * rv);       // gradient of f
      float face = abs(dot(n, rd));
      float edge = smoothstep(1.0, 0.75, x);
      float bx = (x - 0.72) * 5.0, band = exp(-bx * bx);
      float prof = edge * (0.2 + 0.8 * x * x);
      float life = (1.0 - u); life *= life * (0.4 + 0.6 * open);
      float w = prof * life * (0.55 + 0.45 * jit);
      accN += (n - rd * dot(n, rd)) * w * (dot(n, rd) > 0.0 ? 1.0 : -1.0) + rv / max(r, 1e-4) * w * 0.5;
      acc += w;
      rim += life * edge * (0.5 + 0.5 * jit) * (pow(1.0 - face, 3.0) * (0.3 + x) * 0.9 + band * 0.35);
    }
  }
  // the hot core line right behind the round
  { float z = oz + dz * tm; vec3 rv = orr + drr * tm; float u = clamp(z / L, 0.0, 1.0); core = exp(-dot(rv, rv) / (R * R * 0.02)) * (1.0 - u) * (1.0 - u) * step(0.0, z); }
  if (acc + core < 0.002) discard;
  vec3 nv = mat3(uView) * accN;
  float dist = max(tm, 0.2);
  float px = uProj * R / dist;                       // wake radius in screen heights
  vec2 d = nv.xy * min(px, 0.12) * 1.3 * str * uMotion; d.x /= uAspect;
  // up close the wake turns glassy and faint, as in the photographed close-ups
  float close = smoothstep(0.04, 0.2, px);
  float g = (1.0 - exp(-rim * 1.4)) * str * (1.0 - 0.55 * close);
  vec3 glow = vTint.rgb * (g * vTint.a + core * 0.12 * str) * uExposure;
  if (uGrab.z < 0.5) { gl_FragColor = vec4(fxAdd(glow + vTint.rgb * acc * 0.1 * str * uExposure), 0.0); return; }
  vec2 uv = fxScreenUv();
  float k = clamp(max(acc * 1.5, g * 2.0), 0.0, 1.0) * min(1.0, str * 1.5);
  vec3 c = fxDec(vec3(texture2D(uSceneColor, uv + d * 1.1).r, texture2D(uSceneColor, uv + d).g, texture2D(uSceneColor, uv + d * 0.9).b));
  // ripple flanks darken and brighten like the photographed effect; the sheen follows scene brightness
  float lum = dot(c, vec3(0.3, 0.6, 0.1));
  c *= 1.0 + clamp(dot(nv.xy, vec2(0.4, 0.9)) * 2.0, -0.6, 1.0) * str * (1.0 - 0.5 * close);
  c = mix(c, c * (0.6 + vTint.rgb * 0.8), 0.6 * k * (1.0 - 0.5 * close));
  glow *= 0.6 + min(lum / max(uExposure, 1e-3), 1.2);
  gl_FragColor = vec4(fxAddOver(fxEnc(c), glow) * k, k);
}`;

function proxyGeo() {
  const g = new THREE.CylinderGeometry(1.08, 1.08, 1, 10, 1, false); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _d = new THREE.Vector3(), _x = new THREE.Vector3(1, 0, 0);

export class Bullets {
  constructor(ctx) {
    this.ctx = ctx; this.map = new Map(); this.list = []; this.falling = []; this.ghosts = []; this.seq = 0;
    const max = TUNE.maxBullets;
    // jacketed round, unit length along +Z, centred
    const geo = latheZ([[0, -0.5], [0.17, -0.5], [0.2, -0.46], [0.2, -0.2], [0.19, -0.18], [0.2, -0.16], [0.2, 0.02], [0.185, 0.16], [0.15, 0.29], [0.1, 0.4], [0.05, 0.47], [0, 0.5]], ctx.detail >= 2 ? 16 : 8);
    const mat = reflective(ctx, new THREE.MeshStandardMaterial({ color: 0xc8a070, metalness: 1, roughness: 0.22 }), 1.8);
    this.uRim = { value: new THREE.Vector3(0.3, 0.35, 0.35) };
    patch(mat, 'bullet', sh => {
      sh.uniforms.uRim = this.uRim;
      sh.vertexShader = 'varying float vBz;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBz = position.z;');
      sh.fragmentShader = 'uniform vec3 uRim; varying float vBz;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.75 + 0.25 * sin(vBz * 90.0) * 0.3 + 0.2;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float fr = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.5); totalEmissiveRadiance += uRim * (0.15 + fr * 1.5); }');
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max * 2); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 6), 3);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'fx:bullets'; this.mesh.userData.fx = true;
    ctx.group.add(this.mesh);

    this.uView = { value: new THREE.Matrix4() }; this.uProj = { value: 1 };
    const wm = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.BackSide, depthTest: false, vertexShader: WAKE_VS, fragmentShader: WAKE_FS, defines: { WAKE_N: ctx.detail >= 3 ? 10 : ctx.detail >= 1 ? 6 : 3 },
      uniforms: { ...shared(ctx), uAspect: ctx.uAspect, uMotion: ctx.uMotion, uView: this.uView, uProj: this.uProj } });
    this.wake = new QuadBatch(max, { iHead: 4, iDir: 4, iPar: 4, iTint: 4 }, wm, 21, proxyGeo());
    this.wake.mesh.name = 'fx:wakes'; useGrab(ctx, this.wake.mesh, true, true);
    const prev = this.wake.mesh.onBeforeRender;
    this.wake.mesh.onBeforeRender = (r, s, cam, ...rest) => { prev(r, s, cam, ...rest); this.uView.value.copy(cam.matrixWorldInverse); this.uProj.value = cam.projectionMatrix.elements[5] * 0.5; };
    ctx.group.add(this.wake.mesh);
  }

  sync(list) {
    this.list = list || [];
    const seen = ++this.seq;
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i]; if (!b || !b.pos || b.alive === false && !b.frozen) continue;
      const key = b.id ?? b; let s = this.map.get(key);
      const p = vec(b.pos), v = vec(b.vel) || [0, 0, 0], sp = len(v);
      if (!s) {
        const from = vec(b.from) || vec(b.origin) || vec(b.start) || p;
        let d = b.dir ? unit(b.dir) : sp > 1e-3 ? unit(v) : unit(sub(p, from), [0, 0, 1]);
        s = { key, b, p, d, from: [...from], sp, trail: 0, frozen: 0, ft: 0, wasFrozen: false, seed: hash1(this.seq * 31 + i * 7 + 1) * 100, age: 0, spin: 0, travelled: len(sub(p, from)), last: p };
        this.map.set(key, s);
        if (b.frozen) s.ft = 0.3;
      }
      s.seen = seen; s.b = b;
      const moved = len(sub(p, s.p)); s.moved = moved;
      s.p = p; s.v = v;
      const falling = !!(b.falling || b.dropped || b.drop || b.state === 'falling' || b.state === 'drop' || b.state === 'dropped');
      const frozen = !falling && !!(b.frozen || b.stopped || b.state === 'frozen' || b.state === 'stopped');
      if (frozen && !s.isFrozen) { s.ft = s.age === 0 && s.ft ? s.ft : 0; s.wasFrozen = true; this.onFreeze(s); }
      if (falling && !s.isFalling) { s.rot = 0.001; s.wasFrozen = true; }
      s.isFrozen = frozen; s.isFalling = falling;
      if (!frozen && !falling && sp > 1e-3) { s.d = unit(v); s.sp = sp; }
      if (falling && sp > 1e-3) s.sp = sp;
    }
    for (const [k, s] of this.map) if (s.seen !== seen) { this.map.delete(k); this.release(s); }
  }

  onFreeze(s) {
    const c = this.ctx; if (c.freezeBudget <= 0) return; c.freezeBudget--;
    c.dist.add({ kind: 'ring', pos: s.p, normal: s.d, r0: 0.05, r1: 0.5, life: 0.7, str: 1.2, width: 0.04, color: [0.2, 0.7, 1], glow: 0.35 });
  }

  release(s) {
    if (s.b.silent || s.b.noDrop || s.b.rest) return;
    if (s.wasFrozen || s.isFalling) {
      // Stopped rounds that leave the simulation drop to the floor on their own.
      const i = this.falling.length;
      this.falling.push({ p: [...s.p], v: s.isFalling ? [...s.v] : [0, 0, 0], d: s.d, delay: s.isFalling ? 0 : hash1(i * 13 + 5) * TUNE.dropDelaySec, rot: s.rot || 0, spin: 4 + hash1(i + 77) * 8, rest: false, age: 0, s, tilt: hash1(i * 3 + 1) });
      if (this.falling.length > TUNE.maxBullets) this.falling.shift();
    }
    if (s.trail > 0.05 && !s.wasFrozen) this.ghosts.push({ p: s.p, d: s.d, L: s.L, k: s.trail, t: 0, s });
  }

  // How strongly the slow-motion look applies to this round.
  slowness(s) {
    const b = s.b; if (b.trail === false) return 0; if (typeof b.trail === 'number') return b.trail; if (b.trail === true || b.staged || b.slowmo || b.bulletTime) return 1;
    const ts = this.ctx.timeScale, real = s.sp * ts * (b.rate || 1);
    return Math.max(smooth(TUNE.trailSlowBelow, TUNE.trailSlowBelow * 0.5, ts), smooth(TUNE.trailSlowSpeedMps * 1.6, TUNE.trailSlowSpeedMps, real));
  }

  update(dt, rdt) {
    const ctx = this.ctx;
    for (const s of this.map.values()) {
      s.age += rdt;
      const want = s.isFrozen || s.isFalling ? 0 : this.slowness(s);
      s.trail += (want - s.trail) * (1 - Math.exp(-(want > s.trail ? 14 : s.isFrozen ? 5 : 8) * rdt));
      if (s.age <= rdt && want > 0) s.trail = want;
      if (s.isFrozen) { s.ft += Math.max(dt, rdt * 0.5); s.frozen = Math.min(1, s.frozen + rdt * 4); }
      else { s.frozen = Math.max(0, s.frozen - rdt * 3); if (!s.isFalling) s.spin += dt * 60; }
      if (s.isFalling && !s.b.rest) s.rot = (s.rot || 0) + dt * 7;
      s.travelled = Math.max(0, (s.p[0] - s.from[0]) * s.d[0] + (s.p[1] - s.from[1]) * s.d[1] + (s.p[2] - s.from[2]) * s.d[2]);
      s.L = Math.min(s.b.trailLength || TUNE.trailLengthM, s.travelled);
    }
    for (const g of this.ghosts) g.t += Math.max(dt, rdt * 0.3);
    this.ghosts = this.ghosts.filter(g => g.t < TUNE.trailLingerSec);
    for (const f of this.falling) {
      f.age += dt; if (f.rest) continue;
      if (f.delay > 0) { f.delay -= dt; continue; }
      f.v[1] -= TUNE.gravityMps2 * dt; for (let i = 0; i < 3; i++) f.p[i] += f.v[i] * dt; f.rot += f.spin * dt;
      const gy = ctx.col.ground(f.p[0], f.p[1] + 0.3, f.p[2], 0.05), r = TUNE.bulletLengthM * 0.2;
      if (f.p[1] - r <= gy) {
        f.p[1] = gy + r;
        if (f.v[1] < -1.5) { if (!f.hit) { f.hit = true; ctx.tink?.(f.p); } f.v = [(f.tilt - 0.5) * 0.8 + f.d[0] * 0.3, -f.v[1] * 0.3, (hash1(f.spin * 100 | 0) - 0.5) * 0.8 + f.d[2] * 0.3]; }
        else { f.rest = true; f.v = [0, 0, 0]; }
      } else if (f.p[1] < ctx.col.killY) f.rest = f.gone = true;
    }
  }

  size(s, p) {
    const base = TUNE.bulletLengthM * (s.b.scale || 1) * (/rifle|minigun/.test(s.b.weapon || '') ? 1.3 : /deagle/.test(s.b.weapon || '') ? 1.25 : 1);
    const c = this.ctx.camPos, d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
    return Math.max(base, Math.min(base * 3, d * this.ctx.uPx.value * TUNE.bulletMinPixels * 2.5));
  }

  putRound(n, s, p, d, rot, tiltAxis) {
    if (n >= TUNE.maxBullets * 2) return n;
    const L = this.size(s, p);
    _q.setFromUnitVectors(_z, _d.set(d[0], d[1], d[2]));
    if (rot) { _q2.setFromAxisAngle(_x, rot); _q.multiply(_q2); } else { _q2.setFromAxisAngle(_z, s.spin); _q.multiply(_q2); }
    _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(L, L, L)); _m.toArray(this.mesh.instanceMatrix.array, n * 16);
    const c = this.mesh.instanceColor.array; const h = s.b.hostile !== false;
    c[n * 3] = h ? 0.85 : 1.1; c[n * 3 + 1] = h ? 0.95 : 0.85; c[n * 3 + 2] = h ? 1.25 : 0.7; // silver for incoming fire, as in the film
    return n + 1;
  }
  putWake(s, p, d, L, k) {
    const W = this.wake; if (W.n >= W.max || L < 0.05 || k < 0.01) return; const o = W.n++ * 4, A = W.a, sc = s.b.scale || 1;
    A.iHead.set([p[0], p[1], p[2], TUNE.trailRadiusM * sc * (s.b.trailRadius ? s.b.trailRadius / TUNE.trailRadiusM : 1)], o);
    A.iDir.set([-d[0], -d[1], -d[2], L], o);
    // fronts stay mostly anchored in the air, sliding slowly backward
    const S = TUNE.trailSpacingM * sc;
    A.iPar.set([k * TUNE.trailRefract, -((s.travelled * 0.85) % (S * 64)), S, s.seed], o);
    const h = s.b.hostile !== false;
    A.iTint.set(h ? [0.3, 0.85, 0.95, 0.6] : [0.7, 0.9, 0.75, 0.5], o);
  }

  draw() {
    const ctx = this.ctx; let n = 0; this.wake.n = 0;
    const sky = ctx.light.sky, e = ctx.light.exposure; this.uRim.value.set((0.12 + sky[0]) * e, (0.14 + sky[1]) * e, (0.15 + sky[2]) * e);
    let arcs = 0; this.frozenN = 0; for (const s of this.map.values()) if (s.frozen > 0.01) this.frozenN++;
    for (const s of this.map.values()) {
      if (s.b.hidden) continue;
      let p = s.p;
      if (s.isFrozen && !s.b.stop) { const w = 0.004 * s.frozen; p = [p[0], p[1] + Math.sin(s.ft * 2.2 + s.seed) * w, p[2]]; }
      const showRound = s.trail > 0.05 || s.wasFrozen || s.isFalling || s.b.mesh;
      if (showRound) {
        if (s.isFalling && s.b.rest) n = this.putRound(n, s, p, unit([s.d[0] + Math.sin(s.seed) * 0.6, 0, s.d[2] + 0.3], [1, 0, 0]), 0);
        else n = this.putRound(n, s, p, s.d, s.isFalling ? s.rot : 0);
      }
      if (s.trail > 0.01 && ctx.on('distortion')) this.putWake(s, s.p, s.d, s.L, s.trail);
      const fast = 1 - s.trail;
      if (fast > 0.05 && !s.wasFrozen && !s.isFalling) {
        const L = Math.min(s.travelled, TUNE.tracerLengthM), h = s.b.hostile !== false;
        if (L > 0.05) ctx.spr.put(SPR.streak, p[0] - s.d[0] * L / 2, p[1] - s.d[1] * L / 2, p[2] - s.d[2] * L / 2, TUNE.tracerWidthM, h ? 6 : 5, h ? 2.2 : 3.4, h ? 0.9 : 1.6, fast, 1, 1, s.d[0], s.d[1], s.d[2], L / 2);
      }
      if (s.frozen > 0.01 && arcs < 24) {
        arcs++;
        const u = clamp(s.ft / TUNE.frozenRingSec), R = TUNE.frozenRingRadiusM * (0.4 + 0.6 * (1 - (1 - u) ** 3));
        const k = s.frozen * (1 - 0.75 * smooth(0.5, 1.6, s.ft / TUNE.frozenRingSec));
        const share = 1 / Math.sqrt(Math.max(1, this.frozenN / 4));
        ctx.dist.put(DK.arcs, p[0], p[1], p[2], R, 1.3 * k, s.ft * 0.35, 0, 1, s.d[0], s.d[1], s.d[2], 1, 0.1, 0.15, 0.65, 1.0, 1.6 * k * share, s.seed);
        if (arcs % 3 === 1) ctx.dist.put(DK.arcs, p[0], p[1], p[2], R * 1.5, 0.8 * k, s.ft * 0.25 + 0.5, 0, 0, 0, 1, 0, 1, 0.1, 0.15, 0.65, 1.0, 0.9 * k * share, s.seed + 3);
      }
    }
    for (const g of this.ghosts) this.putWake(g.s, g.p, g.d, g.L, g.k * (1 - g.t / TUNE.trailLingerSec));
    for (const f of this.falling) {
      if (f.gone) continue;
      if (f.rest) { const d = unit([f.d[0] + f.tilt - 0.5, 0, f.d[2] + 0.3], [1, 0, 0]); n = this.putRound(n, f.s, f.p, d, 0); }
      else n = this.putRound(n, f.s, f.p, f.d, f.rot);
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
    this.wake.flush();
  }
  clear() { this.map.clear(); this.list = []; this.falling.length = 0; this.ghosts.length = 0; this.mesh.count = 0; this.mesh.visible = false; this.wake.n = 0; this.wake.flush(); }
}
