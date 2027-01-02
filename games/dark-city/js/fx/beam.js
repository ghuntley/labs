// Will bearing from one point on another. `tune` is a current of stirred air, seen by what it bends;
// `alien` is colder and carries some vapour; `clash` is two pressures meeting in a buckled front
// that travels between them.
import * as THREE from '../vendor/three.js';
import { GLSL_DEPTH, GLSL_FORCE } from './env.js';
import { S, O, M, D, tint, vel } from './recipes.js';
import { PALETTE } from './tuning.js';
import { vec, col, num, clamp, damp, basis, mixc, wob, objOf, norm } from './util.js';
import { pxAt } from './will.js';

// Drawn over a box laid along the axis. Each pixel finds where its ray passes the axis, so the current holds its shape from every side.
const VS = /* glsl */`
uniform vec3 bA, bX, bY, bZ; uniform vec4 bBox; // half width, start, end, 0
varying vec3 vW;
void main() {
  float s = mix(bBox.y, bBox.z, position.z * 0.5 + 0.5);
  vW = bA + bZ * s + (bX * position.x + bY * position.y) * bBox.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}`;

const FS = /* glsl */`
uniform vec3 bA, bX, bY, bZ, bC0, bC1;
uniform vec4 bBox, bP, bQ, bM; // bP: radius, length, meeting, kind. bQ: time, seed, strength, power. bM: bend, gain, bow, spread
varying vec3 vW;
${GLSL_DEPTH}
${GLSL_FORCE}
#define TL(t, p) textureLod(t, p, 0.0)

// One current of stirred air about the axis. Returns density; fills slope and vapour.
// 's0' is where along the flow this sample lies, 'flow' its advected coordinate.
float current(vec3 p, float rad, float flow, float sc, float seed, float across, out vec2 slope, out float n, out float cr) {
  vec2 q = p.xy;
  float rho = length(q);
  vec2 c1 = mix(vec2(flow * 0.6, (q.x + q.y * 0.6) * sc * 0.55), q * sc * 0.7 + vec2(flow * 0.3, p.z * sc), across) + seed;
  vec2 c2 = mix(vec2(flow * 1.1 + 0.31, (q.y - q.x * 0.5) * sc * 0.9), q.yx * sc * 1.1 - vec2(flow * 0.4, p.z), across) - seed;
  vec3 a = textureLod(fxFlow, c1, 1.5).rgb, b = textureLod(fxFlow, c2, 1.0).rgb;
  n = a.b * 0.6 + b.b * 0.4;
  slope = (a.rg * 2.0 - 1.0) * 1.3 + (b.gr * 2.0 - 1.0) * 0.6;
  cr = TL(fxForce, mix(vec2(flow * 0.7, (q.x - q.y) * sc * 0.8), q * sc + flow * 0.2, across) + seed * 2.0).g;
  float e = rho / rad + (n - 0.5) * 1.2;
  return smoothstep(1.15, 0.0, e);
}

void main() {
  float R = bP.x, L = bP.y, meet = bP.z, kind = bP.w, T = bQ.x, seed = bQ.y, I = bQ.z, pw = bQ.w;
  vec3 ro = cameraPosition - bA, rd = normalize(vW - cameraPosition);
  vec3 o = vec3(dot(ro, bX), dot(ro, bY), dot(ro, bZ)), d = vec3(dot(rd, bX), dot(rd, bY), dot(rd, bZ));
  vec2 uv = gl_FragCoord.xy * fxGrab.xy;
  float tmax = 1e6, fz = 1.0;
  if (fxGrab.w > 0.5) {
    vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    fz = max(dot(rd, fwd), 0.05);
    tmax = fxSceneZ(uv) / fz;
  }
  bool clash = kind > 1.5;
  float harsh = kind > 0.5 ? 1.0 : 0.0;
  float sp = mix(1.0, 1.8, harsh) * (0.6 + 0.4 * pw);
  float sc = 1.0 / (R * 6.0);
  float sEnd = bBox.z;

  // closest approach of the ray to the axis
  float dd = max(dot(d.xy, d.xy), 1e-5);
  float tc = -dot(o.xy, d.xy) / dd;
  float endOn = 1.0 - smoothstep(0.05, 0.45, sqrt(dd));

  vec3 acc = vec3(0.0); vec2 bendA = vec2(0.0); float dens = 0.0, shade = 0.0, tHit = tc;

  // Seen from the side one slice through the axis is enough. Seen end on, several slices across it.
  for (int i = 0; i < SLICES; i++) {
    float fi = (float(i) + 0.5) / float(SLICES);
    float wgt, t;
    if (i == 0) { t = tc; wgt = 1.0 - endOn; }
    else {
      // slices spread over the stretch of axis this ray runs beside
      float sAt = mix(0.0, sEnd, fi);
      t = abs(d.z) > 1e-3 ? (sAt - o.z) / d.z : -1.0;
      wgt = endOn * (clash ? 1.2 : 2.6) / float(SLICES - 1);
    }
    if (wgt < 0.01 || t < 0.2) continue;
    vec3 p = o + d * t;
    float soft = clamp((tmax - t) / (R * 1.5) + 0.3, 0.0, 1.0) * smoothstep(0.3, 1.5 + R, t);
    if (soft <= 0.0) continue;
    float s = p.z;
    if (s < -R || s > sEnd + R) continue;
    float f = clamp(s / L, 0.0, 1.0);
    vec2 slope; float n, cr;
    if (!clash) {
      vec2 wan = vec2(sin(s * sc * 4.0 - T * 1.3 + seed * 9.0), cos(s * sc * 3.3 - T * 1.1 + seed * 5.0)) * R * 0.4 * f;
      p.xy -= wan;
      float rad = R * (0.5 + 1.4 * pow(f, 0.8));
      if (dot(p.xy, p.xy) > rad * rad * 2.6) continue;
      float flow = s * sc * 0.8 - T * sp * 0.45;
      float den = current(p, rad, flow, sc, seed, i == 0 ? 0.0 : 1.0, slope, n, cr);
      float surge = TL(fxForce, vec2(s * sc * 0.45 - T * sp * 0.3, seed * 3.0)).b;
      den *= smoothstep(0.0, min(0.3, 0.5 / L + 0.05), f) * (1.0 - smoothstep(sEnd - R * 1.5, sEnd + R * 0.5, s));
      den *= (0.5 + surge) * soft * wgt;
      dens += den; bendA += slope * den; shade += (n - 0.5) * den;
      float g = mix(cr * cr * 1.3 * smoothstep(0.25, 0.7, surge) + smoothstep(0.45, 0.85, n) * 0.45,
                    smoothstep(0.35, 0.8, n) * 1.0 + cr * cr * 0.8, harsh);
      acc += bC0 * g * den * (0.5 + 0.7 * f);
    } else {
      float dc = s - meet, ad = abs(dc), side = step(0.0, dc);
      float from = side > 0.5 ? L - s : s, reach = max(side > 0.5 ? L - meet : meet, 0.1);
      float g0 = clamp(from / reach, 0.0, 1.0);
      float splay = exp(-ad / (R * 1.6));
      float rad = R * (0.5 + 0.9 * g0) + bM.w * 0.5 * splay * splay;
      if (dot(p.xy, p.xy) > rad * rad * 2.6) continue;
      float flow = -ad * sc - T * sp * 0.7;
      float den = current(p, rad, flow, sc, seed + side * 0.37, i == 0 ? 0.0 : 1.0, slope, n, cr);
      float surge = TL(fxForce, vec2(-ad * sc * 0.5 - T * sp * 0.4, side * 0.5 + seed)).b;
      den *= smoothstep(0.0, 0.2, g0) * (0.5 + surge) * soft * wgt;
      dens += den; bendA += slope * den; shade += (n - 0.5) * den;
      vec3 C = mix(bC0, bC1, side);
      float g = (smoothstep(0.35, 0.85, n) * 0.8 + cr * cr * 0.8) * (0.3 + 1.0 * g0 * g0);
      acc += C * g * den;
    }
    if (i > 0 && dens > 0.05 && tHit == tc) tHit = t;
  }

  if (clash) {
    // The front where they meet. Two bow waves pressed together, matter jetting out between them.
    float spread = bM.w;
    float edgeOn = 1.0 - smoothstep(0.15, 0.6, abs(d.z));
    vec3 M0 = vec3(0.0, 0.0, meet);
    float tm = dot(M0 - o, d);
    // --- seen across: drawn in the plane through the axis that faces the eye
    if (edgeOn > 0.01 && tc > 0.0) {
      vec3 p = o + d * tc;
      float soft = clamp((tmax - tc) / (R * 2.0) + 0.4, 0.0, 1.0);
      vec2 lat = normalize(vec2(-d.y, d.x) + 1e-6);
      float y = dot(p.xy, lat) / spread, x = (p.z - meet) / spread;
      if (abs(y) < 1.5 && abs(x) < 1.5 && soft > 0.0) {
        float ay = abs(y);
        float bk = TL(fxForce, vec2(y * 0.35 + T * 0.05, seed + T * 0.03)).b - 0.5;
        float bk2 = TL(fxFlow, vec2(y * 0.8 - T * 0.2, seed * 3.0)).b - 0.5;
        float xf = x - bM.z * ay * ay * 0.45 - bk * 0.45 * (0.3 + ay) - bk2 * 0.12;
        float side = step(0.0, xf), ax = abs(xf);
        // flow: inward along the axis, then outward along the front
        vec2 fq = vec2(ay * 0.55 - T * 0.55, xf * 0.9 + side * 0.3 + sign(y) * 0.21) + seed;
        vec3 n1 = TL(fxFlow, fq).rgb;
        vec3 n2 = TL(fxFlow, fq * vec2(1.7, 1.5) + (n1.rg - 0.5) * 0.25 + 0.5).rgb;
        float n = n1.b * 0.6 + n2.b * 0.4;
        float caus = TL(fxForce, fq * 1.2 + (n1.rg - 0.5) * 0.1).r;
        float width = (0.16 + 0.3 * ay) * (0.55 + 0.9 * n);
        float outer = smoothstep(1.15, 0.45, ay + bk * 0.6 + (n - 0.5) * 0.7);
        float body = exp(-ax * ax / (width * width)) * outer;
        // compressed shells standing off either side of the seam
        float shells = 0.0;
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          float ph = fract(T * 0.9 + fk / 3.0 + side * 0.17);
          float off = (1.0 - ph) * 0.75 + 0.04;
          float curve = off + ay * ay * (0.5 + off);
          float e = (ax - curve + (n - 0.5) * 0.25) / (0.03 + 0.04 * ph);
          shells += exp(-e * e) * sin(ph * 3.14159) * smoothstep(0.95 - off * 0.5, 0.2, ay) * smoothstep(0.3, 0.65, n2.b + 0.1 * fk);
        }
        float seam = exp(-ax * ax / 0.003) * outer * smoothstep(0.4, 0.8, n2.b + 0.25 - ay * 0.4);
        float core = exp(-(ay * ay * 7.0 + ax * ax * 16.0)) * (0.4 + n);
        vec3 C = mix(bC0, bC1, smoothstep(-0.08, 0.08, xf));
        vec3 Wt = mix(C, vec3(max(C.r, max(C.g, C.b))), 0.65);
        float w = edgeOn * soft * smoothstep(1.5, 1.1, max(ay, abs(x)));
        float fold = smoothstep(0.35, 0.8, n);
        acc += (C * (body * (0.15 + fold * 1.1 + caus * 0.9) + shells * 0.6) + Wt * (seam * 0.7 + core * 1.1)) * w;
        float dn = (body + shells * 0.5) * w;
        dens += dn; bendA += (n1.rg * 2.0 - 1.0) * dn * 1.6; shade += ((n - 0.55) * 1.5 - (1.0 - fold) * 0.4) * body * w;
      }
    }
    // --- seen along: a buckled disc with the flow running outward
    float faceOn = 1.0 - edgeOn;
    if (faceOn > 0.01) {
      float tp = (meet - o.z) / d.z;
      for (int k = 0; k < 2; k++) {
        vec3 p = o + d * tp; float rn = min(length(p.xy) / spread, 1.3);
        tp = (meet + bM.z * rn * rn * spread * 0.45 - o.z) / d.z;
      }
      vec3 p = o + d * tp;
      float rho = length(p.xy), rn = rho / spread;
      float soft = clamp((tmax - tp) / (R * 2.0) + 0.4, 0.0, 1.0) * smoothstep(0.3, 1.5 + R, tp);
      if (tp > 0.0 && rn < 1.5 && soft > 0.0) {
        vec2 rd2 = p.xy / max(rho, 1e-4), q = p.xy / spread;
        float bk = TL(fxForce, q * 0.3 + vec2(T * 0.05, seed)).b - 0.5;
        float ph = fract(T * 0.7), ph2 = fract(T * 0.7 + 0.5), mw = abs(ph * 2.0 - 1.0);
        vec2 bq = q * 0.45 + seed;
        vec3 n2 = mix(TL(fxFlow, bq - rd2 * ph * 0.4).rgb, TL(fxFlow, bq - rd2 * ph2 * 0.4 + 0.43).rgb, mw);
        vec2 f2 = mix(TL(fxForce, bq * 1.2 - rd2 * ph * 0.5).rg, TL(fxForce, bq * 1.2 - rd2 * ph2 * 0.5 + 0.43).rg, mw);
        float e = rn + bk * 1.0 + (n2.b - 0.5) * 0.8;
        float disc = smoothstep(1.1, 0.4, e);
        float rim = exp(-pow(abs(e - 0.75) * 5.0, 2.0)) * smoothstep(0.45, 0.7, f2.g + bk);
        float core = smoothstep(0.55, 0.0, rn + (n2.b - 0.5) * 0.7 + bk * 0.4);
        vec3 C = mix(bC0, bC1, smoothstep(0.2, 0.9, rn + (n2.b - 0.5)));
        vec3 Wt = mix(C, vec3(max(C.r, max(C.g, C.b))), 0.6);
        float w = faceOn * soft;
        float fold = smoothstep(0.35, 0.8, n2.b);
        acc += (C * (disc * (fold * 0.55 + f2.r * 0.8 + f2.g * f2.g * 0.4) + rim * fold * 0.8) + Wt * core * core * (0.2 + f2.r + n2.b * 0.8) * 0.9) * w;
        float dn = disc * w;
        dens += dn; bendA += (n2.rg * 2.0 - 1.0) * dn * 1.6; shade += (n2.b - 0.55) * dn * 1.5;
      }
    }
    if (tm > 0.0) tHit = tm;
  }

  if (dens < 0.003) discard;
  float k = I;
  vec3 glow = acc * bM.y * k * fxGlow;
  float lim = 2.2 * max(fxGlow, 0.05);
  glow = glow / (1.0 + max(glow.r, max(glow.g, glow.b)) / lim);
  float cover = 1.0 - exp(-dens * 2.0);
  if (fxGrab.z < 0.5) {
    vec3 C = clash ? mix(bC0, bC1, 0.5) : bC0;
    gl_FragColor = vec4(glow + C * cover * max(0.0, 0.06 + shade * 0.3) * k * fxGlow, 0.0);
    return;
  }
  vec2 off = bendA / max(dens, 0.25) * cover * bM.x * fxBendK * k * (1.0 + fxDay * 0.6);
  vec3 c = fxBehind(uv, off, max(tHit, 0.0) * fz - R * 2.0, 0.35);
  // by day light adds little, so the current shows by the contrast it presses into the air
  float dayK = 1.0 + fxDay * 1.5;
  c *= max(0.4, 1.0 + clamp((shade * 0.8 + bendA.y * 0.7) * dayK, -0.5, 0.7) * k);
  c *= 1.0 - cover * fxDay * k * clamp(0.25 - shade * 1.5, 0.0, 0.4);
  float a = clamp(cover * 1.5, 0.0, 1.0) * min(1.0, k * 1.5);
  gl_FragColor = vec4(c * a + fxOut(glow + min(c, vec3(2.0)) * glow * 0.6), a);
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

const KIND = { tune: 0, alien: 1, clash: 2 };
const U = value => ({ value });

export class Beams {
  constructor(fx) { this.fx = fx; this.list = []; this.free = []; this.geo = null; }

  make() {
    const fx = this.fx; this.geo ||= new THREE.BoxGeometry(2, 2, 2);
    const V3 = () => U(new THREE.Vector3()), V4 = () => U(new THREE.Vector4());
    const u = { bA: V3(), bX: V3(), bY: V3(), bZ: V3(), bC0: V3(), bC1: V3(), bBox: V4(), bP: V4(), bQ: V4(), bM: V4() };
    const m = fx.env.refractor({ vs: VS, fs: FS, u, side: THREE.BackSide, depthTest: false, defines: { SLICES: [3, 4, 5, 7, 8][fx.level] ?? 5 }, name: 'fxBeam' });
    const mesh = new THREE.Mesh(this.geo, m); mesh.frustumCulled = false; mesh.renderOrder = 11; mesh.userData.fx = true; mesh.name = 'fxBeam'; mesh.raycast = () => {};
    return { mesh, u, a: [0, 0, 0], b: [0, 0, 0], end: [0, 0, 0], mid: [0, 0, 0] };
  }

  add(o = {}) {
    const fx = this.fx, B = this.free.pop() || this.make();
    Object.assign(B, { on: true, t: 0, k: 0, power: 1, pw: num(o.power, 1), clash: num(o.clash, 0.5), cl: num(o.clash, 0.5), kind: 'tune', src: null, dst: null, acc: 0, acc2: 0, acc3: 0, arcT: 0, seed: fx.rand(), scale: 1, color: null, color2: null, dead: false, arcs: undefined, probeT: 0, off: null, wall: null, calm: -1,
      held: null, cracks: [], bow: 0, lastCl: num(o.clash, 0.5), floor: -1e9, body: false, liftT: 0, ended: false, o });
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
    const fx = this.fx, { T, K, W, rand: R } = fx;
    if (B.src) track(B.src, B.a); if (B.dst) track(B.dst, B.b, 'chest');
    B.t += dt;
    B.k = clamp(B.k + (B.on ? dt / T.beamInS : -dt / T.beamOutS), 0, 1);
    B.pw = damp(B.pw, B.power, 10, dt);
    B.cl = damp(B.cl, B.clash, T.clashFollowPerS, dt);
    const kind = KIND[B.kind], clash = kind === 2;
    const c0 = B.color || (kind === 1 ? PALETTE.alien : clash ? PALETTE.will : PALETTE.tune);
    const c1 = B.color2 || PALETTE.alien;
    // a target inside a building is met on the wall that faces the source
    if ((B.probeT -= dt) <= 0) {
      B.probeT = 0.25;
      const o = fx.unbury(B.b, B.a, 1.0), w = fx.waterAt(B.b[0], B.b[2]);
      B.off = o ? [o.p[0] - B.b[0], 0, o.p[2] - B.b[2]] : null; B.wall = o ? o.n : null;
      if (w && B.b[1] < w.y - 0.5 && B.a[1] > w.y) B.off = [B.off ? B.off[0] : 0, w.y + 0.8 - B.b[1], B.off ? B.off[2] : 0];
      B.body = !!fx.actorAt?.(B.b);
      B.mass = !!o || !!fx.ctx?.game?.tuner?.held?.b;
    }
    const E = B.end; for (let i = 0; i < 3; i++) E[i] = B.b[i] + (B.off ? B.off[i] : 0);
    const [ax, ay, az] = B.a, dx = E[0] - ax, dy = E[1] - ay, dz = E[2] - az, L = Math.hypot(dx, dy, dz) || 1e-3, d = [dx / L, dy / L, dz / L];
    const motion = fx.motionK();
    const cl = clamp(B.cl + wob(B.t * 5, B.seed) * T.clashTremble * 2 * motion, 0.02, 0.98);
    const at = clash ? cl : 1;
    for (let i = 0; i < 3; i++) B.mid[i] = B.a[i] + (E[i] - B.a[i]) * at;
    // long reaches thicken so they still read across a street; short ones stay fine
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
    const reach = B.on && !clash ? Math.min(1, B.t / T.beamInS) : 1;
    const [mx, my, mz] = B.mid, [t1, t2] = basis(d);
    const I = B.k * B.pw, I1 = Math.min(1.5, I);
    const cm = clash ? mixc(c0, c1, 0.5) : c0;
    const spread = clash ? Math.min(rad * T.clashSpread, Math.max(rad * 1.5, L * 0.45)) : 0;

    // the front bows away from whichever side is gaining
    if (clash && dt > 0) { const v = (B.cl - B.lastCl) / dt; B.lastCl = B.cl; B.bow = damp(B.bow, clamp(-(B.cl - 0.5) * 1.6 - v * 3, -1, 1), 4, dt); }

    const u = B.u, sh = T.on.shimmer ? 1 : 0, fk = (0.4 + 0.6 * fx.flashSetting()) * calm;
    u.bA.value.set(ax, ay, az); u.bX.value.set(...t1); u.bY.value.set(...t2); u.bZ.value.set(...d);
    const half = clash ? spread * 1.5 : rad * 3.4;
    u.bBox.value.set(half, 0, Math.max(0.01, L * reach + (clash ? 0 : rad)), 0);
    u.bP.value.set(rad, L, cl * L, kind);
    u.bQ.value.set(B.t, B.seed, B.k * (B.pw > 0.01 ? 1 : 0), B.pw);
    const gain = (clash ? T.clashGlow * (0.55 + 0.45 * fk) : kind ? T.alienGlow : T.beamGlow) * (0.4 + 0.6 * Math.min(1.5, B.pw));
    u.bM.value.set((clash ? 0.04 : 0.035) * T.beamBend * (0.6 + 0.4 * Math.min(1.5, B.pw)), gain, B.bow, spread);
    u.bC0.value.set(c0[0] * sh, c0[1] * sh, c0[2] * sh); u.bC1.value.set(c1[0] * sh, c1[1] * sh, c1[2] * sh);
    B.mesh.visible = B.k > 0.001 && L > 0.01;

    const fl = 0.85 + 0.15 * wob(B.t * 14, B.seed);
    const back = clash ? 0 : Math.min(L * 0.4, 1.0 * sc);
    let lampK = I * (clash ? 10 * sc : kind ? 4 : 1.2) * fl * (clash ? 0.4 + 0.6 * fx.flashSetting() : 1), lx = mx - d[0] * back, lz = mz - d[2] * back;
    if (clash) {
      lampK *= calm;
      if (B.wall) { // held off the masonry, which a light at its face would burn white
        const gap = Math.max(0, Math.min(T.clashWallOffM * sc, L * 0.5) - (1 - at) * L);
        lx += B.wall[0] * gap; lz += B.wall[2] * gap; lampK *= T.clashWallLampK;
      }
    }
    B.lamp?.set(lx, my - d[1] * back, lz, lampK, cm, clash ? Math.min(30, 12 * sc) : 6 * sc);

    if (!B.on && !B.ended) this.finish(B);
    if (I < 0.01) return;
    const A1 = Math.min(1, I);
    const g = B.floor = fx.groundAt(mx, mz, my);
    const low = my - g < (clash ? 5 : 3) * sc + rad * 2;
    const px = pxAt(fx, B.mid, 1.6), G = W.ground;

    // ---- what is drawn afresh each frame
    if (clash) {
      if (T.on.distortion) fx.Dz.sprite(D.LENS, B.mid, spread * 1.5, { c: cm, k: 0.25 * calm, a: A1, bend: 0.07 * size, age: B.t * 1.6, seed: B.seed, pull: 0.3 });
      W.strain(B.mid, Math.max(spread * 2.2, low ? (my - g) * 1.7 : 0), cm, 0.8 * fk, A1, B.t, B.seed, 0.05);
      if (sh) { const s = fx.P.sprite(S.HALO, mx, my, mz, spread * 3.2); tint(s, cm, 0.03 * I1 * fk); }
    } else {
      const sr = Math.min(clamp(rad * (B.mass ? 6 : 3.5), 0.5, 10), Math.max(0.5, L * 0.6));
      if (T.on.distortion) fx.Dz.sprite(D.LENS, B.mid, rad * 3.2, { c: c0, k: kind ? 0.7 : 0.5, a: A1, bend: 0.06, age: B.t, seed: B.seed, pull: 0.4 });
      W.strain(B.mid, sr, c0, kind ? 0.7 : 0.6, A1 * (B.body ? 0.5 : 1), B.t, B.seed, B.body ? 0.025 : 0.05);
      // Seen from behind, where a current foreshortens, loose knots of pressure travelling down it carry the eye to the mark.
      const cx = ax - fx.camPos[0], cy = ay - fx.camPos[1], cz = az - fx.camPos[2], c0l = Math.hypot(cx, cy, cz) || 1;
      const along = clamp(((cx * d[0] + cy * d[1] + cz * d[2]) / c0l - 0.6) * 2.5, 0, 1);
      if (along > 0.02 && L > 1.2 && T.beamRings > 0) {
        const N = fx.level >= 2 ? 3 : 2, sp = (kind ? 1.3 : 0.9) / Math.sqrt(Math.max(1, L / 6));
        for (let j = 0; j < N; j++) {
          const ph = B.t * sp + (j + 0.35 * Math.sin(j * 12.9 + B.seed * 9)) / N, cyc = Math.floor(ph), f = ph - cyc, at2 = 0.2 + 0.75 * f;
          if (at2 > reach) continue;
          const sd = ((cyc * 0.618 + j * 0.31) % 1 + 1) % 1, o1 = Math.sin(sd * 40) * rad * f, o2 = Math.cos(sd * 70) * rad * f;
          fx.Dz.sprite(D.SWELL, [ax + dx * at2 + t1[0] * o1 + t2[0] * o2, ay + dy * at2 + t1[1] * o1 + t2[1] * o2, az + dz * at2 + t1[2] * o1 + t2[2] * o2], rad * (1.2 + 1.6 * f),
            { c: c0, k: T.beamRings * 2.2, a: Math.sin(f * Math.PI) * A1 * along, bend: 0.08, phase: f, age: B.t, seed: sd, aspect: 0.8 + sd * 0.5 });
        }
      }
    }
    if (dt <= 0) return;

    if (clash) this.grind(B, dt, { d, t1, t2, L, rad, sc, spread, size, calm, fk, I1, c0, c1, cm, g, low, px, E });
    else {
      // dust caught in the current and carried toward the mark
      B.acc += dt * Math.min(60, 16 + L * 3) * fx.pk * I1 * (1 + fx.env.day);
      while (B.acc >= 1) {
        B.acc--;
        if (G.empty) break;
        const f = R.range(0.15, 0.85), an = R() * 6.283, rr = rad * (0.5 + 1.6 * f) * Math.sqrt(R()), ca = Math.cos(an) * rr, sa = Math.sin(an) * rr;
        const q = [ax + dx * f + t1[0] * ca + t2[0] * sa, ay + dy * f + t1[1] * ca + t2[1] * sa, az + dz * f + t1[2] * ca + t2[2] * sa];
        const sp = R.range(1.5, 4) * Math.sqrt(sc) * (kind ? 1.6 : 1), life = Math.min(R.range(0.4, 0.9), ((1 - f) * L) / sp + 0.1);
        const day = fx.env.day;
        if (day > 0.3 && R() < 0.12) { W.drift(q[0], q[1], q[2], d[0] * sp, d[1] * sp, d[2] * sp, rad * (1 + f * 1.5), life * 1.2, 0.22 * day); continue; }
        if (day > 0.3 && R() < 0.5) { // against a bright sky it is the matter itself that shows
          const p = R() < 0.5 ? W.thread(q[0], q[1], q[2], d[0] * sp, d[1] * sp, d[2] * sp, Math.max(0.08 * sc, px * 5), 0.35, life, G.dust.map(v => v * 0.7), 0.5 * day)
            : K.chip(q[0], q[1], q[2], Math.max(0.03 * sc, px * 2.5), life, G.chip.map(v => v * 0.6));
          vel(p, d[0] * sp, d[1] * sp, d[2] * sp); p.grav = 0; p.turb = 1.5;
        } else if (R() < 0.3) { const p = W.thread(q[0], q[1], q[2], d[0] * sp, d[1] * sp, d[2] * sp, Math.max(0.03 * sc, px * 1.5), 0.18, life, mixc(G.dust, c0, 0.5), 0.3); if (sh) p.emit = kind ? 0.6 : 0.4; }
        else { const p = W.mote(q[0], q[1], q[2], Math.max(R.range(0.012, 0.025) * sc, px), life, c0, kind ? 0.9 : 0.6); vel(p, d[0] * sp, d[1] * sp, d[2] * sp); p.turb = 2 * sc; }
      }
      B.acc2 -= dt;
      if (B.acc2 <= 0) {
        B.acc2 = R.range(0.35, 0.8);
        if (fx.F.canBend) W.wave(B.mid, Math.min(clamp(rad * (B.mass ? 8 : 5), 0.8, 12), Math.max(0.8, L * 0.8)), 1.0, c0, 0.4, { a: A1 * 0.8, bend: 0.05 });
        else K.wave(D.RIPPLE, B.mid, rad * 4.5, 0.9, { c: c0, k: 0.4, bend: 0.06, a: A1 });
        fx.auraHit?.(B.mid, 0.3);
        const gs = Math.max(0.02 * sc, px * 1.2);
        if (low && !B.body) {
          W.stir(mx, g, mz, rad * 4 + 0.3, 7, { rise: 0.4 * sc + 0.3, hang: 1.1, size: gs, c: c0, k: 0.2 });
          if (R() < 0.5) { const an = R() * 6.283; W.creep(mx + Math.cos(an) * rad * 2, g, mz + Math.sin(an) * rad * 2, Math.cos(an), Math.sin(an), 0.3 + rad * 1.5, 0.8 * sc, 0.1); }
        }
        if (B.wall || (B.mass && !B.body)) { // masonry under strain sheds dust and grit where the will bears on it
          const n = B.wall || norm([-d[0], 0, -d[2]]), k = Math.max(1, sc);
          W.stir(mx, my, mz, rad * 4, 8, { rise: 0.5 * k, hang: 0.8, size: Math.max(0.04 * k, gs), n, c: c0 });
          for (let j = 0, m = K.n(2, 1); j < m; j++) {
            const o = R.s(rad * 4), p = K.puff(mx - n[2] * o + n[0] * 0.3, my + R.s(rad * 3), mz + n[0] * o + n[2] * 0.3, rad * 2, R.range(1.6, 2.6), G.dust, 0.13, 2.6);
            vel(p, n[0] * 0.8 * k, R.range(-0.3, 0.6), n[2] * 0.8 * k); p.frame = 4 + R.int(4); p.erode = 0.25; p.fin = 0.25;
          }
          const p = W.thread(mx - n[2] * R.s(rad * 3) + n[0] * 0.2, my, mz + n[0] * R.s(rad * 3) + n[2] * 0.2, 0, -2 * k, 0, 0.12 * k, 0.5, 1.2, G.dust, 0.18); p.grav = 3;
        } else if (!B.body && !G.empty && R() < 0.6) { // shaken off the thing itself
          W.stir(mx, my, mz, rad * 1.5, 3, { rise: 0.15, hang: 0.7, size: gs, n: [-d[0], -d[1], -d[2]], c: c0 });
        }
      }
    }

    // discharges belong to machines: only when asked for, or when a Stranger's will is driven hard
    const arcRate = !T.on.arcs ? 0 : (B.arcs ?? (kind === 1 && B.pw > 1.2)) ? T.arcsPerS * (clash ? 0.5 : 0.4) * I : 0;
    if (arcRate > 0) {
      B.arcT -= dt * arcRate * (0.3 + 0.7 * fx.flashSetting());
      while (B.arcT < 0) {
        B.arcT += R.range(0.4, 1.6);
        const ak = (0.3 + 0.7 * fx.flashSetting()) * (0.4 + 0.6 * calm), w = 0.04 * Math.max(1, rad * 2.5);
        const f0 = R() * 0.7, f1 = Math.min(1, f0 + R.range(0.15, 0.4));
        fx.Rb.arc(R, [ax + dx * f0, ay + dy * f0, az + dz * f0], [ax + dx * f1, ay + dy * f1, az + dz * f1], { c: clash ? PALETTE.arc : c0, k: 2.5 * ak, w: w * 0.8, life: T.arcLifeS * R.range(0.7, 1.5), jag: 0.12, forks: R() < 0.4 ? 1 : 0 });
      }
    }
  }

  // Everything two wills do to the world between them.
  grind(B, dt, { d, t1, t2, L, rad, sc, spread, size, calm, fk, I1, c0, c1, cm, g, low, px, E }) {
    const fx = this.fx, { T, K, W, rand: R } = fx, [mx, my, mz] = B.mid, G = W.ground;
    const gs = Math.max(0.025 * sc, px * 1.3);
    // horizontal frame across the line of the contest
    const hd = norm([d[0], 0, d[2]], [0, 0, 1]), hx = [-hd[2], 0, hd[0]];

    B.acc += dt * 46 * fx.pk * I1 * size;
    while (B.acc >= 1) {
      B.acc--;
      const an = R() * 6.283, ca = Math.cos(an), sa = Math.sin(an), lean = R.s(0.35);
      const ox = t1[0] * ca + t2[0] * sa + d[0] * lean, oy = t1[1] * ca + t2[1] * sa + d[1] * lean, oz = t1[2] * ca + t2[2] * sa + d[2] * lean;
      const cc = lean < 0 ? c0 : c1, r = R();
      if (r < 0.12) { // vapour squeezed out sideways
        const sp = spread * R.range(0.8, 1.8), o = spread * 0.3;
        const p = W.vapour(mx + ox * o, my + oy * o, mz + oz * o, spread * R.range(0.4, 0.7), R.range(0.5, 1.0), cc, 0.22 * fk, spread * 1.1);
        vel(p, ox * sp, oy * sp, oz * sp); p.drag = 2.2;
      } else if (r < 0.5) { // grit flung out of the front
        if (G.empty) continue;
        const sp = R.range(3, 8) * Math.sqrt(sc) * size * (sc > 1.5 ? 1.5 : 1);
        const p = W.thread(mx + ox * rad, my + oy * rad, mz + oz * rad, ox * sp, oy * sp, oz * sp, Math.max(0.02 * sc, px), 0.07, R.range(0.3, 0.7), mixc(G.dust, cc, 0.5), 0.5);
        p.emit = T.on.shimmer ? 0.45 * fk : 0; p.drag = 2.5; p.grav = 1; p.fin = 0.05;
      } else if (r < 0.56) {
        const p = K.puff(mx + ox * spread * 0.5, my + oy * spread * 0.5, mz + oz * spread * 0.5, spread * 0.6, R.range(1.4, 2.4), G.dust, 0.12 * calm, 2.6);
        vel(p, ox * spread * 1.5, oy * spread * 1.5, oz * spread * 1.5); p.frame = 4 + R.int(4); p.erode = 0.25; p.fin = 0.25; p.drag = 1.8;
      } else { // matter streaming in from either side
        const fromA = R() < 0.5, f = R.range(0.1, 0.7), st = fromA ? B.a : E, rr = rad * R.range(0.5, 2.2);
        const q = [0, 1, 2].map(i => st[i] + (B.mid[i] - st[i]) * f + (t1[i] * ca + t2[i] * sa) * rr);
        const p = W.mote(q[0], q[1], q[2], gs * R.range(0.6, 1.2), R.range(0.35, 0.7), fromA ? c0 : c1, 0.5 * fk);
        if (R() < 0.5) { p.shape = S.STREAK; p.mode = O.STRETCH; p.aspect = 0.06; p.a = 0.5; }
        p.motion = M.HOME; [p.m0, p.m1, p.m2] = q; p.cx = mx + ox * spread * 0.6; p.cy = my + oy * spread * 0.6; p.cz = mz + oz * spread * 0.6; p.m3 = rad; p.ax = ox; p.ay = oy; p.az = oz;
      }
    }

    // pieces of the world hang in the air on either side of the front
    if (!B.held && B.on && fx.level > 0) B.held = W.hold(T.clashDebris, (low ? 0.16 : 0.3) * sc * (low ? 1 : 1.3));
    if (B.held && B.on) {
      const H = B.held, span = spread * 1.5;
      B.liftT -= dt;
      if (B.liftT <= 0 && H.list.length < H.n) {
        B.liftT = 0.06;
        const sideK = R() < 0.5 ? -1 : 1, along = sideK * R.range(0.15, 1) * Math.min(L * 0.3, span * 1.6), across = R.s(span * 1.3);
        const up = low ? (g - my) + R.range(0.25, 1) * (my - g + span * 0.6) : R.s(span);
        const off = [across, up, along];
        const wx = mx + hx[0] * across + hd[0] * along, wz = mz + hx[2] * across + hd[2] * along;
        H.add(low ? [wx, g + 0.05, wz] : [wx, my + up - span * 2.5, wz], off);
      }
      H.step(B.mid, dt, B.t, 1 + (1 - calm), o => [hx[0] * o[0] + hd[0] * o[2], o[1], hx[2] * o[0] + hd[2] * o[2]], low ? g : -1e9);
    }

    // the ground splits beneath the front, and splits again wherever the front is driven
    if (low && B.on && B.t > 0.25) {
      let c = B.cracks[B.cracks.length - 1];
      const cr = clamp(spread * 1.9, 1.2, 9);
      if ((!c || Math.hypot(c.x - mx, c.z - mz) > cr * 0.7) && B.cracks.length < 5) {
        if (c) fx.F.release(c, T.crackLingerS);
        c = W.crack([mx, g, mz], cr, { c: cm, hot: 0, held: true, along: hx, aspect: 1.35 });
        if (c) {
          B.cracks.push(c); fx.trauma(B.mid, 0.25);
          for (let i = 0, n = K.n(10, 3); i < n; i++) { const o = R.s(cr), s2 = R() < 0.5 ? -1 : 1; W.creep(mx + hx[0] * o, g, mz + hx[2] * o, hd[0] * s2, hd[2] * s2, 0.5 * sc + 0.2, 2.5 * sc, 0.2, 2); }
          W.stir(mx, g, mz, cr * 0.7, 20, { rise: 1.2 * sc, hang: 0.6, size: gs * 1.3, c: cm });
        } else B.cracks.push({ x: mx, z: mz, none: true });
      }
      if (c && !c.none) { c.phase = Math.min(1, c.phase + dt / T.crackOpenS * (1.3 - c.phase)); c.q1 = damp(c.q1, T.on.shimmer ? 0.5 * fk * I1 : 0, 3, dt); }
    }
    if (B.wall && B.on && !B.wallCrack && B.t > 0.4 && L * (1 - B.cl) < 6 * sc) {
      B.wallCrack = W.crack([E[0] - B.wall[0] * 0.35, E[1], E[2] - B.wall[2] * 0.35], clamp(spread * 2.2, 1.5, 8), { c: cm, hot: 0.35 * fk, n: B.wall, open: 1.5, life: T.crackLingerS + 6 }) || true;
    }

    B.acc2 -= dt;
    if (B.acc2 <= 0) {
      B.acc2 = R.range(0.3, 0.6);
      if (R() < 0.6) K.wave(D.PULSE, B.mid, spread * 2.4, 0.7, { c: cm, k: 0.15 * calm, bend: 0.05 });
      if (low) {
        W.stir(mx, g, mz, spread * 1.6, 8, { rise: 1.1 * sc, hang: 1.0, size: gs * 1.2, c: cm, k: 0.3 });
        for (let i = 0; i < 2; i++) { // dust driven out both ways from under the front
          const s2 = i ? 1 : -1, o = R.s(spread * 1.2);
          W.creep(mx + hx[0] * o, g, mz + hx[2] * o, hd[0] * s2 + hx[0] * R.s(0.5), hd[2] * s2 + hx[2] * R.s(0.5), 0.45 * sc + 0.2, 2.2 * sc, 0.13 * (0.5 + calm * 0.5), 2.2);
        }
      }
      fx.trauma(B.mid, 0.07 * I1);
    }
  }

  finish(B) {
    B.ended = true;
    const fx = this.fx;
    if (B.held) { B.held.drop(B.mid, B.kind === 'clash' ? 2.5 : 0); B.held = null; }
    for (const c of B.cracks) if (!c.none) fx.F.release(c, fx.T.crackLingerS);
    B.cracks = []; B.wallCrack = null;
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const B = this.list[i]; this.step(B, dt);
      if (!B.on && B.k <= 0) this.release(i);
    }
  }
  release(i) { const B = this.list[i]; if (!B.ended) this.finish(B); B.dead = true; B.h = null; B.src = B.dst = null; B.o = null; B.lamp?.remove(); B.lamp = null; B.mesh.removeFromParent(); this.list.splice(i, 1); this.free.push(B); }
  get count() { return this.list.length; }
  clear() { while (this.list.length) this.release(this.list.length - 1); }
  dispose() { this.clear(); for (const B of this.free) { B.mesh.material.dispose(); this.fx.env.mats.delete(B.mesh.material); } this.free.length = 0; this.geo?.dispose(); }
}
