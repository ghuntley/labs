// Bullet-time projectiles: a modelled round plus the stacked refractive ripples trailing behind it.
import * as THREE from '../vendor/three.module.min.js';
import { HASH_GLSL } from './compat.js';
import { TUNE } from './tuning.js';
import { QuadBatch, PREMUL, useGrab, shared } from './batch.js';
import { GRAB_GLSL, OUT_GLSL, COMBINE_GLSL, AIR_GLSL } from './grab.js';
import { SCENE_EXP_GLSL } from './exposure.js';
import { latheZ, patch } from './materials.js';
import { DK } from './distort.js';
import { Coils } from './coils.js';
import { SPR } from './textures.js';
import { vec, unit, sub, len, clamp, smooth, hash1 } from './util.js';

// The wake is drawn on a proxy cylinder. Inside it a train of curved lens shells z = z_k + bend*r^2
// is integrated along the view ray, which reads as crescents from the side and rings head-on.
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
uniform float uExposure; uniform float uAspect; uniform float uMotion; uniform float uTime; uniform mat4 uView; uniform float uProj; uniform float uPx; uniform float uFallback;
${SCENE_EXP_GLSL}
varying vec3 vW; varying vec4 vHead; varying vec4 vDir; varying vec4 vPar; varying vec4 vTint;
${GRAB_GLSL}
${OUT_GLSL}
${COMBINE_GLSL}
${AIR_GLSL}
${HASH_GLSL}
float wh(float n) { return fxHash2(vec2(mod(n, 251.0), vPar.w)); }
float lifeAt(float z, float L, float R) { float u = clamp(z / L, 0.0, 1.0); return (1.0 - smoothstep(0.35, 1.0, u)) * (1.0 - 0.5 * u) * smoothstep(0.0, R * 1.2, z); }
float radAt(float z, float L, float R, float j) { float u = clamp(z / L, 0.0, 1.0); return R * (0.45 + 0.55 * smoothstep(0.0, R * 2.0, z)) * (1.0 + 0.3 * u) * (0.85 + 0.3 * j); }
void main() {
  vec3 ro = cameraPosition, rd = normalize(vW - cameraPosition);
  vec3 ax = vDir.xyz; float R = vHead.w, L = vDir.w, S = vPar.z, str = vPar.x;
  vec3 oc = ro - vHead.xyz;
  float oz = dot(oc, ax), dz = dot(rd, ax);
  vec3 orr = oc - ax * oz, drr = rd - ax * dz;
  float Rm = R * 1.5;
  float A = dot(drr, drr), B = dot(orr, drr), C = dot(orr, orr) - Rm * Rm;
  float t0 = 0.0, t1 = 1e4;
  // closest approach form keeps precision far from the camera
  if (A > 1e-6) { vec3 cp = orr - drr * (B / A); float disc = (Rm * Rm - dot(cp, cp)) * A; if (disc < 0.0) discard; disc = sqrt(disc); t0 = max(t0, (-B - disc) / A); t1 = (-B + disc) / A; }
  else if (C > 0.0) discard;
  if (abs(dz) > 1e-5) { float ta = (0.0 - oz) / dz, tb = (L - oz) / dz; t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); } else if (oz < 0.0 || oz > L) discard;
  if (uGrab.w > 0.5) {
    vec3 fw = -vec3(uView[0][2], uView[1][2], uView[2][2]);
    t1 = min(t1, fxSceneDepth(fxScreenUv()) / max(dot(rd, fw), 1e-3));
  }
  if (t1 <= t0) discard;

  float bend = 0.6 / R;
  float tm = A > 1e-6 ? clamp(-B / A, t0, t1) : 0.5 * (t0 + t1);
  float axial = abs(dz);
  float body = 0.0, shade = 0.0; vec3 off = vec3(0.0);
  vec3 T1 = normalize(abs(ax.y) < 0.95 ? cross(ax, vec3(0.0, 1.0, 0.0)) : cross(ax, vec3(1.0, 0.0, 0.0))), T2 = cross(ax, T1);

  // Each front is a lens-shaped shell. March a short window of the chord around the closest approach
  // and integrate the shells analytically per step, so fronts stay crisp from every angle.
  float sideW = 1.0 - smoothstep(0.7, 0.95, axial);
  float win = min(t1 - t0, R * 4.0);
  float ta = clamp(tm - win * 0.5, t0, max(t0, t1 - win)), tb = ta + win;
  float dt = win / float(WAKE_N);
  float face = smoothstep(0.35, 0.95, axial);
  if (sideW > 0.0) for (int i = 0; i < WAKE_N; i++) {
    float t = ta + (float(i) + 0.5) * dt;
    float z = oz + dz * t; vec3 rv = orr + drr * t; float r = length(rv);
    float f = (z - bend * r * r - vPar.y) / S;
    float k = floor(f), ph = f - k, j = wh(k), j2 = wh(k + 71.0);
    float Rk = radAt(z, L, R, j), x = r / Rk;
    if (x >= 1.0) continue;
    float lens = sqrt(max(1.0 - x * x, 0.0));
    float th = (0.34 + 0.26 * j2) * lens + 0.03;
    vec3 n = ax - 2.0 * bend * rv; float nl = length(n); n /= nl;
    // footprint of this step in phase units
    float fp = abs(dot(n, rd)) * nl * dt / S + uPx * t / S;
    float aa = clamp(fp, 0.05, 0.5);
    float q = clamp(ph / th, 0.0, 1.0);
    float e = smoothstep(0.0, aa, ph + aa * 0.5) * (1.0 - smoothstep(th - aa, th + aa * 0.5, ph));
    e = mix(e, th, smoothstep(0.4, 1.2, fp));
    if (e <= 0.0) continue;
    float swell = 0.72 + 0.28 * sin(k * 0.37 + vPar.w) * sin(k * 0.13 + vPar.w * 2.0) + 0.1;
    vec2 dir2 = vec2(dot(rv, T1), dot(rv, T2)) / max(r, 1e-4);
    float ang = j2 * 6.283, lobe = 0.5 + 0.5 * smoothstep(-0.7, 0.9, dot(dir2, vec2(cos(ang), sin(ang))));
    float rd2 = (x - 0.78) / 0.14, ring = exp(-rd2 * rd2) * lobe;
    float prof = mix(0.3 + 0.8 * exp(-q * 4.0), 0.12 + 1.6 * ring, face);
    float w = e * prof * lifeAt(z, L, R) * swell * (0.65 + 0.35 * j) * dt / R;
    body += w;
    shade += w * mix(exp(-q * 5.0) * 1.2 - smoothstep(0.25, 0.9, q), clamp(-rd2, -1.5, 1.5) * ring * 1.5, face);
    off += (n * (1.0 - q * 1.8) * 1.4 + rv / Rk * (0.7 + 0.8 * j2)) * w;
  }
  float gain = 1.5 * sideW / (1.0 + axial * 1.5); body *= gain; shade *= gain; off *= gain;
  // Obliquely and head-on the same fronts open into rings.
  float ringW = smoothstep(0.7, 0.95, axial);
  if (ringW > 0.0) {
    float qa = -bend * A, qb = dz - 2.0 * bend * B, qc = oz - bend * dot(orr, orr) - vPar.y;
    float fa = (qa * t0 + qb) * t0 + qc, fb = (qa * t1 + qb) * t1 + qc;
    float dirn = fb > fa ? 1.0 : -1.0;
    float k = dirn > 0.0 ? ceil(fa / S) : floor(fa / S);
    vec3 T1 = normalize(abs(ax.y) < 0.95 ? cross(ax, vec3(0.0, 1.0, 0.0)) : cross(ax, vec3(1.0, 0.0, 0.0))), T2 = cross(ax, T1);
    for (int i = 0; i < 8; i++) {
      float F = k * S, kk = k; k += dirn;
      if ((F - fb) * dirn > 0.0) break;
      float t;
      if (abs(qa) < 1e-5) t = (F - qc) / qb;
      else { float c = qc - F, disc = qb * qb - 4.0 * qa * c; if (disc < 0.0) break; disc = sqrt(disc);
        float r1 = (-qb - disc) / (2.0 * qa), r2 = (-qb + disc) / (2.0 * qa);
        t = (r1 >= t0 - 1e-3 && r1 <= t1 + 1e-3) ? r1 : r2; }
      float z = oz + dz * t; if (z < 0.0 || z > L) continue;
      vec3 rv = orr + drr * t; float r = length(rv), j = wh(kk), j2 = wh(kk + 71.0);
      float Rk = radAt(z, L, R, j), x = r / Rk; if (x > 1.1) continue;
      vec2 dir2 = vec2(dot(rv, T1), dot(rv, T2)) / max(r, 1e-4);
      float ang = j2 * 6.283; float lobe = 0.45 + 0.55 * smoothstep(-0.6, 0.9, dot(dir2, vec2(cos(ang), sin(ang))));
      float wd = max(0.1, uPx * t / Rk * 1.5);
      float d = (x - 0.8) / wd;
      float ring = exp(-d * d) * lobe, fill = (1.0 - smoothstep(0.75, 1.0, x)) * (0.1 + 0.3 * x * x);
      float w = lifeAt(z, L, R) * ringW * (0.6 + 0.4 * j) * (1.0 - float(i) / 8.0 * 0.75);
      body += (ring * 0.7 + fill * 0.5) * w;
      shade += clamp(-d, -1.5, 1.5) * ring * w;
      off += rv / max(r, 1e-4) * (ring * clamp(-d, -1.5, 1.5) + fill * 3.0) * w;
    }
  }
  if (body < 0.004) discard;
  body = 1.0 - exp(-body * 1.8);
  shade = clamp(shade, -1.0, 1.0);
  vec3 nv = mat3(uView) * off;
  float px = uProj * R / max(tm, 0.2);
  // Bend the background by a fraction of the wake's own width, never far enough to smear silhouettes.
  vec2 d = nv.xy * min(px, 0.06) * 1.8 * str * uMotion;
  float lim = min(px * 0.45, 0.012) + 1e-5; d *= 1.0 / (1.0 + length(d) / lim); d.x /= uAspect;
  // very close fronts turn faint and glassy
  float close = smoothstep(0.03, 0.15, px);
  float amt = min(str, 1.0) * vTint.a * (1.0 - 0.5 * close);
  if (uGrab.z < 0.5) {
    float a = body * 0.55 * amt;
    gl_FragColor = uFallback > 0.5 ? vec4(fxOut(vec3(0.05, 0.12, 0.13)) * a, a) : vec4(fxAdd(vTint.rgb * a * 0.6 * uExposure), 0.0);
    return;
  }
  vec2 uv = fxScreenUv();
  float E = fxSceneExp();
  // never drag something in front of the wake into it
  if (uGrab.w > 0.5) { vec3 fw = -vec3(uView[0][2], uView[1][2], uView[2][2]); if (fxSceneDepth(uv + d) < tm * dot(rd, fw) - R) d *= 0.0; }
  vec3 c = fxDec(vec3(texture2D(uSceneColor, uv + d * 1.1).r, texture2D(uSceneColor, uv + d).g, texture2D(uSceneColor, uv + d * 0.9).b)) * E;
  // A hard edge dragged in from outside the wake is held back.
  vec3 c0 = fxDec(texture2D(uSceneColor, uv).rgb) * E;
  vec3 pc = airIn(c), p0 = airIn(c0);
  float jump = abs(dot(pc - p0, vec3(0.3, 0.6, 0.1)));
  c = airOut(mix(p0, pc, 1.0 / (1.0 + jump * jump * 14.0)));
  c = airShade(c, shade * 0.4, body * 0.42, vTint.rgb, amt) / E;
  float k = clamp(body * 5.0, 0.0, 1.0) * min(1.0, str * 2.0);
  gl_FragColor = vec4(fxEnc(c) * k, k);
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
    const geo = latheZ([[0, -0.5], [0.15, -0.5], [0.18, -0.46], [0.18, -0.22], [0.17, -0.2], [0.18, -0.18], [0.18, -0.02], [0.172, 0.1], [0.152, 0.22], [0.12, 0.33], [0.08, 0.42], [0.035, 0.48], [0, 0.5]], ctx.detail >= 2 ? 20 : 10);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.25 });
    this.uRim = { value: new THREE.Vector3(0.3, 0.35, 0.35) };
    // Polished metal on a few pixels of screen: a drawn studio of dark ground, bright sky and two
    // hard highlights keeps the round reading as chrome in any room.
    patch(mat, 'bullet', sh => {
      sh.uniforms.uRim = this.uRim;
      sh.vertexShader = 'varying float vBz;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBz = position.z;');
      sh.fragmentShader = 'uniform vec3 uRim; varying float vBz;\n' + sh.fragmentShader
        .replace('#include <opaque_fragment>', `{
          vec3 V = normalize(vViewPosition), N = normalize(normal), Rf = reflect(-V, N);
          vec3 W = inverseTransformDirection(Rf, viewMatrix);
          float sky = smoothstep(0.2, 0.7, W.y) * 0.7 + smoothstep(-0.5, -1.0, W.y) * 0.2;
          float hor = exp(-abs(W.y + 0.05) * 12.0) * 0.5;
          float key = pow(max(dot(Rf, normalize(vec3(-0.45, 0.75, 0.5))), 0.0), 18.0) * 12.0 + pow(max(dot(Rf, normalize(vec3(0.8, 0.15, 0.4))), 0.0), 24.0) * 6.0;
          float fr = pow(max(1.0 - abs(dot(N, V)), 0.0), 4.0);
          float groove = 1.0 - 0.7 * (1.0 - smoothstep(0.01, 0.03, abs(vBz + 0.2)));
          outgoingLight = min(outgoingLight, uRim) * 0.15 + uRim * diffuseColor.rgb * (0.08 + sky + hor + key + fr * 0.6) * groove;
        }
        #include <opaque_fragment>`);
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max * 2); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 6), 3);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'fx:bullets'; this.mesh.userData.fx = true;
    ctx.group.add(this.mesh);

    this.uView = { value: new THREE.Matrix4() }; this.uProj = { value: 1 };
    const wm = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.BackSide, depthTest: false, vertexShader: WAKE_VS, fragmentShader: WAKE_FS, defines: { WAKE_N: ctx.detail >= 3 ? 16 : ctx.detail >= 1 ? 10 : 6 },
      uniforms: { ...shared(ctx), uAspect: ctx.uAspect, uMotion: ctx.uMotion, uView: this.uView, uProj: this.uProj, uPx: ctx.uPx, uFallback: (this.uFallback = { value: 0 }) } });
    this.wake = new QuadBatch(max, { iHead: 4, iDir: 4, iPar: 4, iTint: 4 }, wm, 21, proxyGeo());
    this.wake.mesh.name = 'fx:wakes'; useGrab(ctx, this.wake.mesh, true, true);
    const prev = this.wake.mesh.onBeforeRender;
    this.wake.mesh.onBeforeRender = (r, s, cam, ...rest) => { prev(r, s, cam, ...rest); this.uView.value.copy(cam.matrixWorldInverse); this.uProj.value = cam.projectionMatrix.elements[5] * 0.5; };
    ctx.group.add(this.wake.mesh);
    this.coils = new Coils(ctx, this.uFallback);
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
    const c = this.ctx, at = vec(s.b.stop?.to) || s.p;
    // Only some rounds of a volley carry coils, spread apart, or they would knot up.
    let n = 0, near = false;
    for (const o of this.map.values()) if (o !== s && o.coil && o.isFrozen && o.ft < TUNE.frozenRingSec * 1.5) { n++; if (len(sub(o.coil, at)) < 0.5) near = true; }
    s.coil = n < TUNE.frozenCoilsMax && !near ? [...at] : null;
    if (c.freezeBudget <= 0) return; c.freezeBudget--;
    // a brief pressure pulse in the air where the round is caught
    c.dist.add({ kind: 'ring', pos: s.p, normal: s.d, r0: 0.04, r1: 0.45, life: 0.8, str: 1.4, width: 0.08, param: 2, color: [0.3, 0.8, 1], glow: 0.06, follow: () => s.p });
  }

  caughtNear(p) { for (const b of this.ctx.game?.()?.combat?.bullets || this.list) if (b?.frozen && b.pos) { const q = b.stop?.to || b.pos; if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < 0.6) return true; } return false; }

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
      if (s.isFrozen) { s.ft += Math.max(dt, rdt * 0.5); s.frozen = Math.min(1, s.frozen + rdt * 5); s.hold = s.p; }
      else { s.frozen = Math.max(0, s.frozen - rdt * 2.5); if (s.frozen > 0) s.ft += rdt; if (!s.isFalling) s.spin += dt * 60; }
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
    // The base size is already exaggerated, so extra scale only nudges it.
    const base = TUNE.bulletLengthM * Math.sqrt(clamp(s.b.scale || 1, 0.3, 4)) * (/rifle|minigun/.test(s.b.weapon || '') ? 1.2 : /deagle/.test(s.b.weapon || '') ? 1.1 : 1);
    const c = this.ctx.camPos, d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]);
    const px = d * this.ctx.uPx.value;
    // close to the lens a round shrinks back toward life size
    const near = clamp(d / 2.2, 0.75, 1);
    return Math.max(base * near, Math.min(base * 2.5, px * TUNE.bulletMinPixels * 2.5));
  }

  putRound(n, s, p, d, rot, tiltAxis) {
    if (n >= TUNE.maxBullets * 2) return n;
    const L = this.size(s, p);
    _q.setFromUnitVectors(_z, _d.set(d[0], d[1], d[2]));
    if (rot) { _q2.setFromAxisAngle(_x, rot); _q.multiply(_q2); } else { _q2.setFromAxisAngle(_z, s.spin); _q.multiply(_q2); }
    _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(L, L, L)); _m.toArray(this.mesh.instanceMatrix.array, n * 16);
    const c = this.mesh.instanceColor.array; const h = s.b.hostile !== false;
    c[n * 3] = h ? 0.8 : 1.0; c[n * 3 + 1] = h ? 0.88 : 0.68; c[n * 3 + 2] = h ? 0.92 : 0.38; // silver for incoming fire, as in the film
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
    const cr = this.crowd ?? 1;
    A.iTint.set(h ? [0.45, 0.95, 1.0, cr] : [0.75, 1.0, 0.85, 0.8 * cr], o);
  }

  draw() {
    const ctx = this.ctx; let n = 0; this.wake.n = 0; this.coils.begin();
    const Lt = ctx.light; this.uFallback.value = (Lt.sky[1] + Lt.sun[1] * 0.5) / Math.max(Lt.exposure, 0.1) > 0.6 ? 1 : 0;
    let trails = 0; for (const s of this.map.values()) if (s.trail > 0.1) trails++;
    this.crowd = 1 / Math.sqrt(Math.max(1, trails / 6));
    const sky = Lt.sky, ex = Lt.managed && Lt.sceneExposure > 0 && (Lt.meter?.cpu || Lt.fireExp) ? 1 / (Lt.meter?.cpu || Lt.sceneExposure) : Lt.exposure;
    const sl = Math.max(1e-4, sky[0] * 0.3 + sky[1] * 0.6 + sky[2] * 0.1);
    // follow the light in the room part of the way, so rounds in a dim corridor are not the brightest thing there
    const lvl = Lt.managed && Lt.sceneExposure > 0 ? clamp(Math.sqrt(((sl + (Lt.sun[0] * 0.3 + Lt.sun[1] * 0.6 + Lt.sun[2] * 0.1) * 0.35) / ex) / 0.3), 0.45, 1.5) : 1;
    const tint = v => (0.6 + 0.4 * clamp(v / sl, 0.5, 1.6)) * TUNE.bulletShine * ex * lvl;
    this.uRim.value.set(tint(sky[0]), tint(sky[1]), tint(sky[2]));
    let arcs = 0; this.frozenN = 0; for (const s of this.map.values()) if (s.frozen > 0.01) this.frozenN++;
    const coiled = [];
    if (this.frozenN) for (const s of this.map.values()) if (s.coil && s.frozen > 0.01 && s.ft < TUNE.frozenRingSec * 2) coiled.push(s);
    for (const s of coiled) {
      const q = s.hold || s.p, u = s.ft / TUNE.frozenRingSec;
      // the coils blaze up as the round is caught and die away while it hangs
      const k = s.frozen * (1 - smooth(0.7, 2.0, u)), share = 1 / Math.sqrt(Math.max(1, coiled.length / 4));
      if (!ctx.on('distortion')) break;
      arcs++;
      // Seen from behind, a long coil would wrap around the lens; end it short of the camera.
      let L = clamp(s.travelled, 1.2, TUNE.frozenCoilM);
      const cx = q[0] - ctx.camPos[0], cy = q[1] - ctx.camPos[1], cz = q[2] - ctx.camPos[2], back = cx * s.d[0] + cy * s.d[1] + cz * s.d[2];
      if (back > 0 && cx * cx + cy * cy + cz * cz - back * back < 2.5) L = Math.min(L, Math.max(0.8, back * 0.8));
      this.coils.put(q, s.d, L, TUNE.frozenRingRadiusM * Math.sqrt(clamp(s.b.scale || 1, 0.5, 2)), k * share * TUNE.frozenCoilGain, s.ft, s.seed);
      if (k > 0.02 && arcs <= 6) ctx.dist.put(DK.lens, q[0], q[1], q[2], TUNE.frozenRingRadiusM * 0.9, 0.5 * k);
    }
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
    }
    for (const g of this.ghosts) this.putWake(g.s, g.p, g.d, g.L, g.k * (1 - g.t / TUNE.trailLingerSec));
    for (const f of this.falling) {
      if (f.gone) continue;
      if (f.rest) { const d = unit([f.d[0] + f.tilt - 0.5, 0, f.d[2] + 0.3], [1, 0, 0]); n = this.putRound(n, f.s, f.p, d, 0); }
      else n = this.putRound(n, f.s, f.p, f.d, f.rot);
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; }
    this.wake.flush(); this.coils.flush();
  }
  clear() { this.map.clear(); this.list = []; this.falling.length = 0; this.ghosts.length = 0; this.mesh.count = 0; this.mesh.visible = false; this.wake.n = 0; this.wake.flush(); this.coils.begin(); this.coils.flush(); }
}
