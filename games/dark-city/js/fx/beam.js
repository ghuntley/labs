// A beam of will between two points. `tune` is mostly bent air; `alien` is colder and harsher;
// `clash` is two wills meeting at a point that travels between them.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH } from './env.js';
import { S, O, M, D, tint, vel, DUST } from './recipes.js';
import { PALETTE } from './tuning.js';
import { vec, col, num, clamp, damp, basis, mixc, wob, objOf } from './util.js';

const VS = /* glsl */`
uniform vec3 bA, bB; uniform vec4 bP; // radius, clash, kind, power
uniform float bT, bSeed, bK;
varying vec2 vQ; varying float vLen, vZ, vS; varying vec2 vSide, vAlong;
void main() {
  float u = position.x, v = position.y;
  vec3 ax = bB - bA; float L = max(length(ax), 1e-3); ax /= L;
  vec3 c = mix(bA, bB, u);
  float r = bP.x;
  float ends = smoothstep(0.0, 0.8 * bK, u * L) * 0.7 + 0.3;
  ends *= smoothstep(0.0, 0.4 * bK, (1.0 - u) * L) * 0.5 + 0.5;
  float prof = ends * (0.75 + 0.7 * u * u + 0.15 * u);
  if (bP.z > 1.5) { // clash: both streams swell toward the meeting point
    float d = (u - bP.y) * L;
    prof = (0.3 + 0.7 * smoothstep(0.0, 1.8 * bK, min(u, 1.0 - u) * L)) * (0.7 + 1.3 * exp(-d * d / (1.2 * bP.x * bP.x * 4.0)));
  }
  vec3 toC = cameraPosition - c;
  vec3 side = normalize(cross(ax, toC) + vec3(0.0, 1e-5, 0.0));
  float w = r * prof * 1.6;
  vec3 p = c + side * v * w;
  vQ = vec2(u, v); vLen = L / bK;
  vec4 mv = viewMatrix * vec4(p, 1.0); vZ = -mv.z;
  vSide = normalize((mat3(viewMatrix) * side).xy + 1e-5); vAlong = (mat3(viewMatrix) * ax).xy;
  vS = w * projectionMatrix[1][1] * 0.5 / max(0.3, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FS = /* glsl */`
uniform vec4 bP; uniform float bT, bSeed, bA1, bGain, fxLdr, bBend; uniform vec3 bC0, bC1;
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
  float edge = smoothstep(1.0, 0.6, abs(v)) * smoothstep(0.0, 0.5, x) * smoothstep(0.0, 0.3, vLen - x) * smoothstep(0.3, 1.5, vZ);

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

  float g = crest * 0.4 + strands * mix(0.45, 0.5, harsh) + core * mix(0.12, 0.35, harsh) + turb * mix(0.12, 0.7, harsh) + body * 0.05;
  if (clash > 0.5) {
    float m = exp(-dc * dc * 2.0);
    g = g * (0.55 + 0.6 * exp(-abs(dc) * 0.5)) + m * body * (0.3 + turb * 1.6);
    C = mix(C, vec3(0.85, 0.95, 1.0), m * 0.5);
  }
  g *= edge * bA1 * bGain * (0.35 + 0.65 * pw);
  vec3 glow = C * g * mix(0.9, 0.85, harsh) * fxGlow;
  glow += vec3(1.0) * max(g - 1.0, 0.0) * 0.6 * fxGlow * harsh;

  if (fxGrab.z < 0.5) { gl_FragColor = vec4(glow * 1.5 + C * body * edge * bA1 * 0.06 * (0.5 + 0.5 * ring), 0.0); return; }
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  float k = edge * bA1 * bBend * (0.5 + 0.5 * pw);
  vec2 off = (vSide * (-vv * body * 0.8 + (n2 - 0.5) * body) + vAlong * ring * body * 0.7) * 0.45 * k * clamp(vS, 0.04, 0.3);
  off.x /= fxAspect;
  vec2 uv2 = clamp(uv + off, vec2(0.001), vec2(0.999));
  float a = clamp(body * 1.5, 0.0, 1.0) * edge * min(1.0, bA1 * 2.0);
  if (fxGrab.w > 0.5) { if (fxSceneZ(uv2) < vZ - 0.3) uv2 = uv; float sf = clamp((fxSceneZ(uv) - vZ) / 0.3, 0.0, 1.0); a *= sf; glow *= sf; }
  vec3 c = texture2D(fxScene, uv2).rgb * (1.0 + ring * body * 0.2 * k);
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
    const u = { bA: { value: new THREE.Vector3() }, bB: { value: new THREE.Vector3() }, bP: { value: new THREE.Vector4() }, bT: { value: 0 }, bSeed: { value: 0 }, bA1: { value: 0 }, bGain: { value: 1 }, bBend: { value: 1 }, bK: { value: 1 },
      bC0: { value: new THREE.Vector3() }, bC1: { value: new THREE.Vector3() } };
    const m = fx.env.material({ vs: VS, fs: FS, u, blend: 'premul', fog: false, side: THREE.DoubleSide, name: 'fxBeam' });
    m.fragmentShader = m.fragmentShader.replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', '');
    const mesh = new THREE.Mesh(this.geo, m); mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.userData.fx = true; mesh.name = 'fxBeam';
    return { mesh, u, a: [0, 0, 0], b: [0, 0, 0], end: [0, 0, 0], mid: [0, 0, 0] };
  }

  add(o = {}) {
    const fx = this.fx, B = this.free.pop() || this.make();
    Object.assign(B, { on: true, t: 0, k: 0, power: 1, pw: num(o.power, 1), clash: num(o.clash, 0.5), cl: num(o.clash, 0.5), kind: 'tune', src: null, dst: null, acc: 0, acc2: 0, arcT: 0, seed: fx.rand(), scale: 1, color: null, color2: null, dead: false, arcs: undefined, probeT: 0, off: null, wall: null, calm: -1 });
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
    // a target inside a building is met on the wall that faces the source
    if ((B.probeT -= dt) <= 0) {
      B.probeT = 0.25;
      const o = fx.unbury(B.b, B.a, 1.0), w = fx.waterAt(B.b[0], B.b[2]);
      B.off = o ? [o.p[0] - B.b[0], 0, o.p[2] - B.b[2]] : null; B.wall = o ? o.n : null;
      if (w && B.b[1] < w.y - 0.5 && B.a[1] > w.y) B.off = [B.off ? B.off[0] : 0, w.y + 0.8 - B.b[1], B.off ? B.off[2] : 0];
    }
    const E = B.end; for (let i = 0; i < 3; i++) E[i] = B.b[i] + (B.off ? B.off[i] : 0);
    const [ax, ay, az] = B.a, dx = E[0] - ax, dy = E[1] - ay, dz = E[2] - az, L = Math.hypot(dx, dy, dz) || 1e-3, d = [dx / L, dy / L, dz / L];
    const motion = fx.motionK();
    const cl = clamp(B.cl + wob(B.t * 7, B.seed) * T.clashTremble * 2 * motion, 0.02, 0.98);
    const at = clash ? cl : 1;
    for (let i = 0; i < 3; i++) B.mid[i] = B.a[i] + (E[i] - B.a[i]) * at;
    // long beams thicken so they still read across a street; short ones stay fine
    const grow = L < 3 ? clamp(0.35 + L / 5, 0.4, 0.85) : clamp(0.6 + L / 12, 0.85, 4.5);
    // `calm` is the share of its full fury a clash is allowed here
    let calm = 1;
    if (clash) {
      const open = clamp((L - T.clashNearM) / (T.clashFullM - T.clashNearM), 0, 1), low = B.wall ? T.clashWallK : T.clashNearK;
      const want = low + (1 - low) * open * open * (3 - 2 * open);
      calm = B.calm = B.calm < 0 ? want : damp(B.calm, want, 6, dt);
    }
    const size = 0.45 + 0.55 * calm;
    const rad = (clash ? T.clashRadiusM : T.beamRadiusM * (kind === 1 ? 1.2 : 1)) * B.scale * (0.7 + 0.3 * Math.min(1.5, B.pw)) * grow * size;
    const sc = Math.max(1, rad / (clash ? T.clashRadiusM : T.beamRadiusM));
    // the beam shoots out from its source as it opens
    const reach = B.on && !clash ? Math.min(1, B.t / T.beamInS) : 1;
    const u = B.u;
    u.bA.value.set(ax, ay, az); u.bB.value.set(ax + dx * reach, ay + dy * reach, az + dz * reach);
    u.bK.value = Math.max(0.6, sc); u.bP.value.set(rad, cl, kind, B.pw); u.bT.value = B.t; u.bSeed.value = B.seed; u.bA1.value = B.k * (B.pw > 0.01 ? 1 : 0); u.bGain.value = 0.3 + 0.7 * calm;
    u.bBend.value = T.on.distortion ? motion : 0;
    const sh = T.on.shimmer ? 1 : 0;
    u.bC0.value.set(c0[0] * sh, c0[1] * sh, c0[2] * sh); u.bC1.value.set(c1[0] * sh, c1[1] * sh, c1[2] * sh);
    B.mesh.visible = B.k > 0.001 && L > 0.01;
    const I = B.k * B.pw, [mx, my, mz] = B.mid;
    const cm = clash ? mixc(c0, c1, 0.5) : c0;
    const fl = 0.85 + 0.15 * wob(B.t * 20, B.seed);
    const back = clash ? 0 : Math.min(L * 0.4, 1.0 * sc);
    let lampK = I * (clash ? 18 * sc : kind ? 5 : 2.5) * fl * (clash ? 0.4 + 0.6 * fx.flashSetting() : 1), lx = mx - d[0] * back, lz = mz - d[2] * back;
    if (clash) {
      lampK *= calm;
      if (B.wall) { // held off the masonry, which a light at its face would burn white
        const gap = Math.max(0, Math.min(T.clashWallOffM * sc, L * 0.5) - (1 - at) * L);
        lx += B.wall[0] * gap; lz += B.wall[2] * gap; lampK *= T.clashWallLampK;
      }
    }
    B.lamp?.set(lx, my - d[1] * back, lz, lampK, cm, clash ? Math.min(30, 12 * sc) : 7 * sc);
    if (dt <= 0 || I < 0.01) return;

    const P = fx.P, [t1, t2] = basis(d);
    // glow at the source
    const tip = Math.min(rad, 0.45 * B.scale);
    let s = P.sprite(S.GLOW, ax + d[0] * 0.1, ay + d[1] * 0.1, az + d[2] * 0.1, tip * (clash ? 1.4 : 1.0)); tint(s, c0, (clash ? 0.6 * calm : 0.25) * I); s.erode = s.erode1 = 0.6;
    if (clash) {
      s = P.sprite(S.GLOW, ...E, rad * 1.6); tint(s, c1, 0.6 * I * calm); s.erode = s.erode1 = 0.6;
      const fk = (0.35 + 0.65 * fx.flashSetting()) * calm;
      s = P.sprite(S.GLOW, mx, my, mz, rad * 2.6 * fl); tint(s, mixc(cm, [1, 1, 1], 0.3), 1.0 * I * fk); s.erode = s.erode1 = 1;
      s = P.sprite(S.HALO, mx, my, mz, rad * 10 * size); tint(s, cm, 0.12 * I * fk * calm);
      for (let j = 0; j < 2; j++) { // petals of force, renewed out of step
        const ph = B.t * 2.2 + j * 0.5, cyc = Math.floor(ph), u1 = ph - cyc;
        s = P.sprite(S.RAYS, mx, my, mz, rad * (5 + u1 * 4) * size); s.seed = ((cyc * 0.618 + j * 0.31) % 1); s.rot = cyc * 2.4 + j; s.t = u1; s.a = Math.sin(u1 * Math.PI);
        tint(s, mixc(cm, PALETTE.clash, 0.5), 0.9 * Math.min(1.5, I) * fk);
      }
      fx.Dz.sprite(D.LENS, B.mid, rad * 5, { c: cm, k: 0.8 * calm, a: Math.min(1, I), bend: 0.1 * size, age: B.t * 2, seed: B.seed });
      fx.Dz.sprite(D.MEMBRANE, B.mid, rad * 3.2, { n: d, c: cm, k: 1.2 * calm, a: Math.min(1, I), bend: 0.08, phase: (B.t * 1.7) % 1, age: B.t, seed: B.seed });
      // the blossom where they meet: petals of force thrown out sideways
      B.acc += dt * 60 * fx.pk * Math.min(1.5, I) * size;
      while (B.acc >= 1) {
        B.acc--;
        const an = R() * 6.283, ca = Math.cos(an), sa = Math.sin(an), lean = R.s(0.5);
        const ox = t1[0] * ca + t2[0] * sa + d[0] * lean, oy = t1[1] * ca + t2[1] * sa + d[1] * lean, oz = t1[2] * ca + t2[2] * sa + d[2] * lean;
        const cc = lean < 0 ? c0 : c1, r = R();
        if (r < 0.4) { const sp = rad * R.range(2, 5); const p = K.energy(mx + ox * rad * 0.3, my + oy * rad * 0.3, mz + oz * rad * 0.3, rad * R.range(1.2, 2.2), R.range(0.3, 0.6), mixc(cc, PALETTE.clash, 0.5), (fx.pk < 0.5 ? 0.8 : 0.5) * fk, rad * 3.4); vel(p, ox * sp, oy * sp, oz * sp); p.drag = 3; }
        else if (r < 0.85) { const sp = R.range(4, 11) * Math.sqrt(sc) * (sc > 1 ? 1.3 : 1) * size; const p = K.spark(mx, my, mz, ox * sp, oy * sp, oz * sp, R.range(0.2, 0.6), mixc(cc, [1, 1, 1], 0.3), 0.022 * sc, 4); tint(p, mixc(cc, [1, 1, 1], 0.4), 4 * fk, cc, 1); p.grav = 3; p.drag = 2; p.aspect = 0.05; }
        else if (r < 0.93) { const p = K.puff(mx, my, mz, rad * 1.5, R.range(1, 1.8), [0.6, 0.65, 0.7], 0.16 * calm, 3); vel(p, ox * 2.5 * sc, oy * 2.5 * sc, oz * 2.5 * sc); }
        else { // matter streaming in along either side
          const fromA = R() < 0.5, f = R.range(0.1, 0.8), st = fromA ? B.a : E, q = [0, 1, 2].map(i => st[i] + (B.mid[i] - st[i]) * f * 0.5 + (t1[i] * ca + t2[i] * sa) * rad);
          const p = K.spark(q[0], q[1], q[2], 0, 0, 0, 0.35, fromA ? c0 : c1, 0.02 * sc, 3); p.motion = M.HOME; [p.m0, p.m1, p.m2] = q; [p.cx, p.cy, p.cz] = B.mid; p.m3 = rad; p.ax = ox; p.ay = oy; p.az = oz; p.grav = 0;
        }
      }
      B.acc2 += dt;
      if (B.acc2 > 0.35) {
        B.acc2 = 0;
        K.wave(D.PULSE, B.mid, rad * 6, 0.6, { c: cm, k: 0.35 * calm, bend: 0.06 });
        const g = fx.groundAt(mx, mz, my);
        if (my - g < 4 * sc) { K.grit(mx, g, mz, 2 * sc, 6, { rise: 1.2 * sc, hang: 0.8, size: 0.03 * sc }); if (R() < 0.5) K.dustRing(mx, g, mz, 0.5 * sc, 5, { size: 0.6 * sc, speed: 3 * sc, a: 0.15 }); }
        fx.trauma(B.mid, 0.08 * I);
      }
    } else {
      s = P.sprite(S.GLOW, mx, my, mz, rad * 2.6); tint(s, c0, (kind ? 0.6 : 0.3) * I); s.erode = s.erode1 = 0.3;
      // Rings of pressure travelling down the beam. Seen from behind the source, where the strip
      // foreshortens to nothing, these carry it.
      const cx = ax - fx.camPos[0], cy = ay - fx.camPos[1], cz = az - fx.camPos[2], cl0 = Math.hypot(cx, cy, cz) || 1;
      const along = clamp(((cx * d[0] + cy * d[1] + cz * d[2]) / cl0 - 0.5) * 2.2, 0, 1);
      if (sh && L > 0.8 && T.beamRings > 0) {
        const N = fx.level ? clamp(Math.round(3 + L / 6), 3, 5) : 3, sp = (kind ? 1.6 : 1.0) / Math.sqrt(Math.max(1, L / 6));
        for (let j = 0; j < N; j++) {
          const ph = B.t * sp + (j + 0.3 * Math.sin(j * 12.9)) / N, f = ph - Math.floor(ph), at = 0.12 + 0.86 * f;
          if (at > reach) continue;
          const rr = rad * (0.7 + 1.1 * f) * (1 + along * 0.5);
          s = P.sprite(S.RING, ax + dx * at, ay + dy * at, az + dz * at, rr * 2.5);
          s.mode = O.PLANE; s.ax = d[0]; s.ay = d[1]; s.az = d[2]; s.emit = 1; s.erode = s.erode1 = 0.3; s.seed = ((Math.floor(ph) * 7 + j) * 0.618) % 1; s.rot = s.seed * 6.283;
          s.a = Math.sin(f * Math.PI) * Math.min(1.2, I);
          tint(s, c0, T.beamRings * (0.35 + 0.65 * along) * (kind ? 1.4 : 1));
          if (j % 2 === 0 && along > 0.2 && T.on.distortion) fx.Dz.sprite(D.PULSE, [s.x, s.y, s.z], rr * 1.5, { n: d, c: c0, k: 0.3, a: s.a * along, bend: 0.04, phase: 0.35, seed: s.seed });
        }
      }
      fx.Dz.sprite(D.LENS, B.mid, rad * 3.5, { c: c0, k: 0.8, a: Math.min(1, I), bend: 0.07, age: B.t, seed: B.seed });
      B.acc += dt * Math.min(60, 10 + L * 2) * fx.pk * Math.min(1.5, I) * (kind ? 1.5 : 1);
      while (B.acc >= 1) {
        B.acc--;
        const f = R() * 0.7, an = R() * 6.283, ca = Math.cos(an) * rad, sa = Math.sin(an) * rad;
        const q = [ax + dx * f + t1[0] * ca + t2[0] * sa, ay + dy * f + t1[1] * ca + t2[1] * sa, az + dz * f + t1[2] * ca + t2[2] * sa];
        const f2 = Math.min(1, f + R.range(0.2, 0.5));
        const p = K.mote(q[0], q[1], q[2], R.range(0.025, 0.05) * sc * (kind ? 1.4 : 1), R.range(0.3, 0.6), c0, kind ? 2.5 : 2);
        p.motion = M.HOME; [p.m0, p.m1, p.m2] = q; p.cx = ax + dx * f2 - (t1[0] * ca + t2[0] * sa) * 0.5; p.cy = ay + dy * f2 - (t1[1] * ca + t2[1] * sa) * 0.5; p.cz = az + dz * f2 - (t1[2] * ca + t2[2] * sa) * 0.5;
        p.m3 = rad * 1.2; p.ax = -t1[0] * sa / rad + t2[0] * ca / rad; p.ay = -t1[1] * sa / rad + t2[1] * ca / rad; p.az = -t1[2] * sa / rad + t2[2] * ca / rad;
      }
      B.acc2 += dt;
      if (B.acc2 > 0.5) { B.acc2 = R() * 0.15; K.wave(D.RIPPLE, B.mid, rad * 4.5, 0.9, { c: c0, k: 0.5, bend: 0.06, a: Math.min(1, I) }); fx.auraHit?.(B.mid, 0.3); if (!kind && R() < 0.6) { const g = fx.groundAt(mx, mz, my); if (my - g < 3 + rad * 4) K.grit(mx, g, mz, rad * 4, 5, { rise: 0.5 * sc + 0.2, hang: 1, size: 0.025 * sc }); }
        if (B.wall) { // masonry under strain sheds dust and grit where the will bears on it
          const n = B.wall, k = Math.max(1, sc);
          K.grit(mx, my, mz, rad * 3, 6, { rise: 0.5 * k, hang: 0.8, size: 0.04 * k, n });
          for (let j = 0, m = K.n(2, 1); j < m; j++) {
            const o = R.s(rad * 3), p = K.puff(mx - n[2] * o + n[0] * 0.3, my + R.s(rad * 2), mz + n[0] * o + n[2] * 0.3, rad * 1.6, R.range(1.4, 2.2), DUST, 0.16, 2.4);
            vel(p, n[0] * 0.8 * k, R.range(-0.3, 0.6), n[2] * 0.8 * k); p.frame = 3 + R.int(5); p.erode = 0.2; p.fin = 0.2;
          }
        }
      }
    }

    // discharges: always in a clash, in the others only when driven hard
    const arcRate = !T.on.arcs ? 0 : clash ? T.arcsPerS * I * size : (B.arcs ?? (B.pw > 1.2 || (kind === 1 && B.pw > 0.9))) ? T.arcsPerS * 0.4 * I : 0;
    if (arcRate > 0) {
      B.arcT -= dt * arcRate * (0.3 + 0.7 * fx.flashSetting());
      while (B.arcT < 0) {
        B.arcT += R.range(0.4, 1.6);
        const fk = (0.3 + 0.7 * fx.flashSetting()) * (0.4 + 0.6 * calm), w = 0.05 * Math.max(1, rad * 2.5);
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
