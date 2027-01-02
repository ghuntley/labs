// A beam of will between two points. `tune` is mostly bent air; `alien` is colder and harsher;
// `clash` is two wills meeting at a point that travels between them.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH } from './env.js';
import { S, M, D, tint, vel } from './recipes.js';
import { PALETTE } from './tuning.js';
import { vec, col, num, clamp, damp, basis, mixc, wob, objOf } from './util.js';

const VS = /* glsl */`
uniform vec3 bA, bB; uniform vec4 bP; // radius, clash, kind, power
uniform float bT, bSeed;
varying vec2 vQ; varying float vLen, vZ, vS; varying vec2 vSide, vAlong;
void main() {
  float u = position.x, v = position.y;
  vec3 ax = bB - bA; float L = max(length(ax), 1e-3); ax /= L;
  vec3 c = mix(bA, bB, u);
  float r = bP.x;
  float ends = smoothstep(0.0, 0.6, u * L) * 0.6 + 0.4;
  ends *= smoothstep(0.0, 0.4, (1.0 - u) * L) * 0.5 + 0.5;
  float prof = ends * (0.8 + 0.4 * u);
  if (bP.z > 1.5) { // clash: both streams swell toward the meeting point
    float d = (u - bP.y) * L;
    prof = (0.45 + 0.55 * smoothstep(0.0, 1.5, min(u, 1.0 - u) * L)) * (0.7 + 1.5 * exp(-d * d / (1.2 * bP.x * bP.x * 4.0)));
  }
  vec3 toC = cameraPosition - c;
  vec3 side = normalize(cross(ax, toC) + vec3(0.0, 1e-5, 0.0));
  float w = r * prof * 1.6;
  vec3 p = c + side * v * w;
  vQ = vec2(u, v); vLen = L;
  vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z;
  vSide = normalize((mat3(viewMatrix) * side).xy + 1e-5); vAlong = (mat3(viewMatrix) * ax).xy;
  vS = w * projectionMatrix[1][1] * 0.5 / max(0.3, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FS = /* glsl */`
uniform vec4 bP; uniform float bT, bSeed, bA1, fxLdr, bBend; uniform vec3 bC0, bC1;
varying vec2 vQ; varying float vLen, vZ, vS; varying vec2 vSide, vAlong;
${GLSL_DEPTH}
void main() {
  float u = vQ.x, v = vQ.y, kind = bP.z, pw = bP.w;
  float x = u * vLen;                       // metres from the source
  float clash = step(1.5, kind);
  float dc = x - bP.y * vLen;
  float sideB = clash * step(0.0, dc);
  float flow = clash > 0.5 ? -abs(dc) : x;  // coordinate increasing with the flow
  float harsh = kind > 0.5 ? 1.0 : 0.0;
  float sp = mix(3.0, 7.0, harsh) * (0.6 + 0.4 * pw);
  vec3 C = mix(bC0, bC1, sideB);

  float n = texture2D(fxNoise, vec2(flow * 0.18 - bT * sp * 0.12, v * 0.25 + bSeed + sideB * 0.5)).r;
  float n2 = texture2D(fxNoise, vec2(flow * 0.5 - bT * sp * 0.3, v * 0.5 - bSeed)).g;
  float vv = v + (n - 0.5) * mix(0.25, 0.6, harsh);
  float body = exp(-vv * vv * 5.0);
  float edge = smoothstep(1.0, 0.6, abs(v)) * smoothstep(0.0, 0.25, x) * smoothstep(0.0, 0.25, vLen - x);

  // rings of pressure running down the beam, seen as nested arcs
  float ph = flow * mix(5.0, 8.0, harsh) - bT * sp * 2.2 + vv * vv * 3.0;
  float ring = sin(ph);
  float crest = pow(max(ring, 0.0), 10.0) * body;

  // two strands winding about the axis
  float tw = flow * 2.4 - bT * sp * 1.3;
  float s1 = sin(tw) * 0.32, s2 = sin(tw + 3.14159) * 0.32;
  float z1 = 0.55 + 0.45 * cos(tw);
  float e1 = (vv - s1) * 16.0, e2 = (vv - s2) * 16.0;
  float f1 = exp(-e1 * e1) * z1, f2 = exp(-e2 * e2) * (1.1 - z1);
  float strands = (f1 + f2) * smoothstep(0.25, 0.7, n2 + 0.2);

  float core = exp(-vv * vv * 60.0) * (0.5 + n2);
  float turb = smoothstep(0.45, 0.9, n * 0.6 + n2 * 0.7) * body;

  float g = crest * 0.35 + strands * 0.5 + core * mix(0.12, 0.5, harsh) + turb * mix(0.12, 0.9, harsh) + body * 0.05;
  if (clash > 0.5) {
    float m = exp(-dc * dc * 1.5);
    g = g * (0.8 + 0.6 * exp(-abs(dc) * 0.4)) + m * body * (0.6 + turb * 2.0) * 1.6;
    C = mix(C, vec3(0.85, 0.95, 1.0), m * 0.6);
  }
  g *= edge * bA1 * (0.35 + 0.65 * pw);
  vec3 glow = C * g * mix(0.55, 1.5, harsh) * fxGlow;
  glow += vec3(1.0) * max(g - 0.9, 0.0) * fxGlow * harsh;

  if (fxGrab.z < 0.5) { gl_FragColor = vec4(glow * 1.5 + C * body * edge * bA1 * 0.06 * (0.5 + 0.5 * ring), 0.0); return; }
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  float k = edge * bA1 * bBend * (0.5 + 0.5 * pw);
  vec2 off = (vSide * (-vv * body * 0.8 + (n2 - 0.5) * body) + vAlong * ring * body * 0.7) * 0.22 * k * min(vS, 0.3);
  off.x /= fxAspect;
  vec2 uv2 = clamp(uv + off, vec2(0.001), vec2(0.999));
  float a = clamp(body * 1.5, 0.0, 1.0) * edge * min(1.0, bA1 * 2.0);
  if (fxGrab.w > 0.5) { if (fxSceneZ(uv2) < vZ - 0.3) uv2 = uv; float sf = clamp((fxSceneZ(uv) - vZ) / 0.3, 0.0, 1.0); a *= sf; glow *= sf; }
  vec3 c = texture2D(fxScene, uv2).rgb * (1.0 + ring * body * 0.08 * k);
  if (fxLdr > 0.5) glow = 1.0 - exp(-glow);
  gl_FragColor = vec4(c * a + glow, a);
}`;

// Resolves a point that may be an array, a Vector3, an object, a figure or a function.
export function track(src, out, bone = 'handR') {
  if (!src) return out;
  if (typeof src === 'function') { const r = src(_tv); return vec(r || _tv, out, out); }
  if (src.bone && typeof src.bone === 'function') { const r = src.bone(bone, _tv); return vec(r || _tv, out, out); }
  if (src.fig && src.fig.bone) { const r = src.fig.bone(src.bone || bone, _tv); return vec(r || _tv, out, out); }
  return vec(src, out, out);
}
const _tv = new THREE.Vector3();
const live = s => typeof s === 'function' || !!objOf(s) || !!s?.isVector3 || !!s?.fig;

function stripGeo() {
  const n = 48, pos = [], idx = [];
  for (let i = 0; i <= n; i++) { pos.push(i / n, -1, 0, i / n, 1, 0); if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

const KIND = { tune: 0, alien: 1, clash: 2 };

export class Beams {
  constructor(fx) { this.fx = fx; this.list = []; this.free = []; this.geo = null; }

  make() {
    const fx = this.fx; this.geo ||= stripGeo();
    const u = { bA: { value: new THREE.Vector3() }, bB: { value: new THREE.Vector3() }, bP: { value: new THREE.Vector4() }, bT: { value: 0 }, bSeed: { value: 0 }, bA1: { value: 0 }, bBend: { value: 1 },
      bC0: { value: new THREE.Vector3() }, bC1: { value: new THREE.Vector3() } };
    const m = fx.env.material({ vs: VS, fs: FS, u, blend: 'premul', fog: false, side: THREE.DoubleSide, name: 'fxBeam' });
    m.fragmentShader = m.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
    const mesh = new THREE.Mesh(this.geo, m); mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.userData.fx = true; mesh.name = 'fxBeam';
    return { mesh, u, a: [0, 0, 0], b: [0, 0, 0], mid: [0, 0, 0] };
  }

  add(o = {}) {
    const fx = this.fx, B = this.free.pop() || this.make();
    Object.assign(B, { on: true, t: 0, k: 0, power: 1, pw: num(o.power, 1), clash: num(o.clash, 0.5), cl: num(o.clash, 0.5), kind: 'tune', src: null, dst: null, acc: 0, acc2: 0, arcT: 0, seed: fx.rand(), scale: 1, color: null, color2: null, dead: false, arcs: undefined });
    const set = p => {
      if (!p || B.dead) return h;
      if (p.from) { B.src = live(p.from) ? p.from : null; track(p.from, B.a); }
      if (p.to) { B.dst = live(p.to) ? p.to : null; track(p.to, B.b, 'chest'); }
      if (p.kind && p.kind in KIND) B.kind = p.kind;
      if (p.power !== undefined) B.power = clamp(num(p.power, 1), 0, 3);
      if (p.clash !== undefined) B.clash = clamp(num(p.clash, 0.5), 0, 1);
      if (p.scale !== undefined || p.width !== undefined) B.scale = num(p.scale ?? p.width, 1);
      if ('color' in p) B.color = col(p.color);
      if ('color2' in p) B.color2 = col(p.color2);
      if ('arcs' in p) B.arcs = p.arcs;
      return h;
    };
    const h = { obj: B.mesh, get alive() { return B.on && !B.dead && B.h === h; }, get point() { return B.mid; }, set: p => (B.h === h ? set(p) : h),
      stop() { if (B.h === h) B.on = false; }, remove() { if (B.h === h) { B.on = false; B.k = 0; } } };
    B.h = h; set(o);
    if (o.clash !== undefined && !o.kind) B.kind = 'clash';
    B.lamp = fx.lamp(B.a, PALETTE.tune, 8);
    fx.root.add(B.mesh); this.list.push(B);
    this.step(B, 0);
    return h;
  }

  step(B, dt) {
    const fx = this.fx, { T, K, rand: R } = fx;
    if (B.src) track(B.src, B.a); if (B.dst) track(B.dst, B.b, 'chest');
    B.t += dt;
    B.k = clamp(B.k + (B.on ? dt / T.beamInS : -dt / T.beamOutS), 0, 1);
    B.pw = damp(B.pw, B.power, 10, dt);
    B.cl = damp(B.cl, B.clash, T.clashFollowPerS, dt);
    const kind = KIND[B.kind], clash = kind === 2;
    const c0 = B.color || (kind === 1 ? PALETTE.alien : clash ? mixc(PALETTE.tune, PALETTE.clash, 0.55) : PALETTE.tune);
    const c1 = B.color2 || PALETTE.alien;
    const [ax, ay, az] = B.a, dx = B.b[0] - ax, dy = B.b[1] - ay, dz = B.b[2] - az, L = Math.hypot(dx, dy, dz) || 1e-3, d = [dx / L, dy / L, dz / L];
    const motion = fx.motionK();
    const cl = clamp(B.cl + wob(B.t * 7, B.seed) * T.clashTremble * 2 * motion, 0.02, 0.98);
    const at = clash ? cl : 1;
    for (let i = 0; i < 3; i++) B.mid[i] = B.a[i] + (B.b[i] - B.a[i]) * at;
    // long beams thicken so they still read across a street
    const rad = (clash ? T.clashRadiusM : T.beamRadiusM * (kind === 1 ? 1.3 : 1)) * B.scale * (0.7 + 0.3 * B.pw) * clamp(0.6 + L / 12, 0.8, 3);
    // the beam shoots out from its source as it opens
    const reach = B.on && !clash ? Math.min(1, B.t / T.beamInS) : 1;
    const u = B.u;
    u.bA.value.set(ax, ay, az); u.bB.value.set(ax + dx * reach, ay + dy * reach, az + dz * reach);
    u.bP.value.set(rad, cl, kind, B.pw); u.bT.value = B.t; u.bSeed.value = B.seed; u.bA1.value = B.k * (B.pw > 0.01 ? 1 : 0);
    u.bBend.value = T.on.distortion ? motion : 0;
    const sh = T.on.shimmer ? 1 : 0;
    u.bC0.value.set(c0[0] * sh, c0[1] * sh, c0[2] * sh); u.bC1.value.set(c1[0] * sh, c1[1] * sh, c1[2] * sh);
    B.mesh.visible = B.k > 0.001 && L > 0.01;
    const I = B.k * B.pw, [mx, my, mz] = B.mid;
    const cm = clash ? mixc(c0, c1, 0.5) : c0;
    const fl = 0.85 + 0.15 * wob(B.t * 20, B.seed);
    B.lamp?.set(clash ? mx : mx - d[0] * 0.4, clash ? my : my - d[1] * 0.4, clash ? mz : mz - d[2] * 0.4, I * (clash ? 70 : kind ? 14 : 6) * fl * (clash ? 0.4 + 0.6 * fx.flashSetting() : 1), cm, clash ? 16 * B.scale : 7);
    if (dt <= 0 || I < 0.01) return;

    const P = fx.P, [t1, t2] = basis(d);
    // glow at the source
    let s = P.sprite(S.GLOW, ax, ay, az, rad * (clash ? 2.2 : 1.6)); tint(s, c0, (clash ? 1.2 : 0.5) * I); s.erode = s.erode1 = 0.6;
    if (clash) {
      s = P.sprite(S.GLOW, ...B.b, rad * 2.2); tint(s, c1, 1.2 * I); s.erode = s.erode1 = 0.6;
      const fk = 0.35 + 0.65 * fx.flashSetting();
      s = P.sprite(S.GLOW, mx, my, mz, rad * 4 * fl); tint(s, mixc(cm, [1, 1, 1], 0.5), 2.2 * I * fk); s.erode = s.erode1 = 1;
      s = P.sprite(S.HALO, mx, my, mz, rad * 12); tint(s, cm, 0.35 * I * fk);
      fx.Dz.sprite(D.LENS, B.mid, rad * 4, { c: cm, k: 0.6, a: I, bend: 0.08, age: B.t * 2, seed: B.seed });
      fx.Dz.sprite(D.MEMBRANE, B.mid, rad * 3.2, { n: d, c: cm, k: 0.8, a: Math.min(1, I), bend: 0.08, phase: (B.t * 1.7) % 1, age: B.t, seed: B.seed });
      // the blossom where they meet: petals of force thrown out sideways
      B.acc += dt * 55 * fx.pk * Math.min(1.5, I);
      while (B.acc >= 1) {
        B.acc--;
        const an = R() * 6.283, ca = Math.cos(an), sa = Math.sin(an), lean = R.s(0.5);
        const ox = t1[0] * ca + t2[0] * sa + d[0] * lean, oy = t1[1] * ca + t2[1] * sa + d[1] * lean, oz = t1[2] * ca + t2[2] * sa + d[2] * lean;
        const cc = lean < 0 ? c0 : c1, r = R();
        if (r < 0.4) { const sp = rad * R.range(2, 5); const p = K.energy(mx + ox * rad * 0.3, my + oy * rad * 0.3, mz + oz * rad * 0.3, rad * R.range(1.2, 2.2), R.range(0.3, 0.6), mixc(cc, PALETTE.clash, 0.5), 0.9 * fk, rad * 3); vel(p, ox * sp, oy * sp, oz * sp); p.drag = 3; }
        else if (r < 0.85) { const sp = R.range(4, 11) * Math.sqrt(B.scale); const p = K.spark(mx, my, mz, ox * sp, oy * sp, oz * sp, R.range(0.2, 0.6), mixc(cc, [1, 1, 1], 0.3), 0.022 * B.scale, 4); tint(p, mixc(cc, [1, 1, 1], 0.4), 4 * fk, cc, 1); p.grav = 3; p.drag = 2; p.aspect = 0.05; }
        else if (r < 0.93) { const p = K.puff(mx, my, mz, rad * 1.5, R.range(1, 1.8), [0.6, 0.65, 0.7], 0.16, 3); vel(p, ox * 2.5, oy * 2.5, oz * 2.5); }
        else { // matter streaming in along either side
          const fromA = R() < 0.5, f = R.range(0.1, 0.8), st = fromA ? B.a : B.b, q = [0, 1, 2].map(i => st[i] + (B.mid[i] - st[i]) * f * 0.5 + (t1[i] * ca + t2[i] * sa) * rad);
          const p = K.spark(q[0], q[1], q[2], 0, 0, 0, 0.35, fromA ? c0 : c1, 0.02, 3); p.motion = M.HOME; [p.m0, p.m1, p.m2] = q; [p.cx, p.cy, p.cz] = B.mid; p.m3 = rad; p.ax = ox; p.ay = oy; p.az = oz; p.grav = 0;
        }
      }
      B.acc2 += dt;
      if (B.acc2 > 0.35) {
        B.acc2 = 0;
        K.wave(D.PULSE, B.mid, rad * 6, 0.6, { c: cm, k: 0.35, bend: 0.06 });
        const g = fx.groundAt(mx, mz, my);
        if (my - g < 4 * B.scale) { K.grit(mx, g, mz, 2 * B.scale, 6, { rise: 1.2, hang: 0.8 }); if (R() < 0.5) K.dustRing(mx, g, mz, 0.5, 5, { size: 0.6 * B.scale, speed: 3, a: 0.15 }); }
        fx.trauma(B.mid, 0.08 * I);
      }
    } else {
      s = P.sprite(S.GLOW, mx, my, mz, rad * 3); tint(s, c0, (kind ? 0.9 : 0.45) * I); s.erode = s.erode1 = 0.5;
      fx.Dz.sprite(D.LENS, B.mid, rad * 4, { c: c0, k: 0.4, a: Math.min(1, I), bend: 0.05, age: B.t, seed: B.seed });
      B.acc += dt * (10 + L * 2) * fx.pk * Math.min(1.5, I) * (kind ? 1.5 : 1);
      while (B.acc >= 1) {
        B.acc--;
        const f = R() * 0.7, an = R() * 6.283, ca = Math.cos(an) * rad, sa = Math.sin(an) * rad;
        const q = [ax + dx * f + t1[0] * ca + t2[0] * sa, ay + dy * f + t1[1] * ca + t2[1] * sa, az + dz * f + t1[2] * ca + t2[2] * sa];
        const f2 = Math.min(1, f + R.range(0.2, 0.5));
        const p = K.mote(q[0], q[1], q[2], R.range(0.015, 0.035) * B.scale * (kind ? 1.4 : 1), R.range(0.3, 0.6), c0, kind ? 2.5 : 1.5);
        p.motion = M.HOME; [p.m0, p.m1, p.m2] = q; p.cx = ax + dx * f2 - (t1[0] * ca + t2[0] * sa) * 0.5; p.cy = ay + dy * f2 - (t1[1] * ca + t2[1] * sa) * 0.5; p.cz = az + dz * f2 - (t1[2] * ca + t2[2] * sa) * 0.5;
        p.m3 = rad * 1.2; p.ax = -t1[0] * sa / rad + t2[0] * ca / rad; p.ay = -t1[1] * sa / rad + t2[1] * ca / rad; p.az = -t1[2] * sa / rad + t2[2] * ca / rad;
      }
      B.acc2 += dt;
      if (B.acc2 > 0.5) { B.acc2 = R() * 0.15; K.wave(D.RIPPLE, B.mid, rad * 5, 0.9, { c: c0, k: 0.3, bend: 0.04, a: Math.min(1, I) }); fx.auraHit?.(B.mid, 0.3); }
    }

    // discharges: always in a clash, in the others only when driven hard
    const arcRate = !T.on.arcs ? 0 : clash ? T.arcsPerS * I : (B.arcs ?? (B.pw > 1.2 || (kind === 1 && B.pw > 0.9))) ? T.arcsPerS * 0.4 * I : 0;
    if (arcRate > 0) {
      B.arcT -= dt * arcRate * (0.3 + 0.7 * fx.flashSetting());
      while (B.arcT < 0) {
        B.arcT += R.range(0.4, 1.6);
        const fk = 0.3 + 0.7 * fx.flashSetting(), w = 0.05 * Math.max(1, rad * 2.5);
        if (clash && R() < 0.6) {
          const b = R.ball(), l = rad * R.range(2, 5);
          let e = [mx + b[0] * l, my + b[1] * l, mz + b[2] * l];
          const g = fx.groundAt(e[0], e[2], my); if (e[1] < g || (my - g < l * 1.5 && R() < 0.3)) e[1] = g;
          fx.Rb.arc(R, B.mid, e, { c: PALETTE.arc, k: 3.5 * fk, w, life: T.arcLifeS * R.range(0.7, 1.6), jag: 0.22, forks: 1 });
        } else {
          const f0 = R() * 0.7, f1 = Math.min(1, f0 + R.range(0.15, 0.4));
          const A = [ax + dx * f0, ay + dy * f0, az + dz * f0], E = [ax + dx * f1, ay + dy * f1, az + dz * f1];
          fx.Rb.arc(R, A, E, { c: clash ? PALETTE.arc : c0, k: 3 * fk, w: w * 0.8, life: T.arcLifeS * R.range(0.7, 1.5), jag: 0.12, forks: R() < 0.4 ? 1 : 0 });
        }
      }
    }
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const B = this.list[i]; this.step(B, dt);
      if (!B.on && B.k <= 0) this.release(i);
    }
  }
  release(i) { const B = this.list[i]; B.dead = true; B.h = null; B.src = B.dst = null; B.lamp?.remove(); B.lamp = null; B.mesh.removeFromParent(); this.list.splice(i, 1); this.free.push(B); }
  get count() { return this.list.length; }
  clear() { while (this.list.length) this.release(this.list.length - 1); }
  dispose() { this.clear(); for (const B of this.free) { B.mesh.material.dispose(); this.fx.env.mats.delete(B.mesh.material); } this.free.length = 0; this.geo?.dispose(); }
}
