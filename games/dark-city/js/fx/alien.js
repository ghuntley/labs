// The thing that wears a Stranger. Seen briefly and never whole: a ribbed, glassy mantle
// trailing jointed legs and feelers, lit from inside by a cold blue.
import * as THREE from '../vendor/three.js';
import { S, D, tint, vel } from './recipes.js';
import { PALETTE } from './tuning.js';
import { makeRng, clamp, smooth, norm, wob } from './util.js';

function build(detail) {
  const R = makeRng(1913), pos = [], nor = [], lim = [], piv = [], idx = [];
  const tube = (pts, rad, sides, info, pivot, ridge = 0) => {
    const base = pos.length / 3, n = pts.length;
    let T = new THREE.Vector3(), N = new THREE.Vector3(0.3, 1, 0.2).normalize(), B = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], u = i / (n - 1);
      T.subVectors(b, a).normalize();
      B.crossVectors(T, N).normalize(); N.crossVectors(B, T).normalize();
      const r = rad(u);
      for (let j = 0; j <= sides; j++) {
        const an = (j / sides) * Math.PI * 2, c = Math.cos(an), s = Math.sin(an);
        const rr = (typeof r === 'number' ? r : 1) * (1 + ridge * Math.cos(an * 5));
        const rx = Array.isArray(r) ? r[0] : rr, ry = Array.isArray(r) ? r[1] * (1 + ridge * Math.cos(an * 6)) : rr;
        const nx = B.x * c + N.x * s, ny = B.y * c + N.y * s, nz = B.z * c + N.z * s;
        pos.push(pts[i].x + B.x * c * rx + N.x * s * ry, pts[i].y + B.y * c * rx + N.y * s * ry, pts[i].z + B.z * c * rx + N.z * s * ry);
        nor.push(nx, ny, nz); lim.push(u, info[0], info[1], j / sides); piv.push(pivot.x, pivot.y, pivot.z);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const a = base + i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const curve = (f, n) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const seg = detail ? 28 : 10, sides = detail ? 12 : 6;

  // mantle: a hunched, segmented spindle, blunt in front and drawn out behind
  const spine = u => V(0, 0.10 * Math.sin(u * Math.PI) - 0.04 * u, 0.42 - u * 0.95);
  const girth = u => 0.17 * Math.sin(Math.PI * Math.min(1, 0.04 + u ** 0.75 * 0.96)) ** 0.8 * (1 + 0.10 * Math.sin(u * 44)) + 0.004;
  tube(curve(spine, seg), u => [girth(u) * 1.05, girth(u) * 0.85], sides, [0.1, 0], V(0, 0, 0), 0.06);
  // inner organ
  tube(curve(u => spine(0.12 + u * 0.6).add(V(0, -0.01, 0)), seg >> 1), u => 0.075 * Math.sin(Math.PI * u) ** 0.7 * (1 + 0.25 * Math.sin(u * 20)) + 0.003, sides - 2, [0.6, 3], V(0, 0, 0));
  // dorsal spines
  if (detail) for (let i = 0; i < 7; i++) {
    const u = 0.2 + i * 0.09, o = spine(u).add(V(0, girth(u) * 0.7, 0)), L = 0.16 * Math.sin((i / 7) * 3 + 0.4) + 0.05;
    tube(curve(t => o.clone().add(V(0, L * t, -L * 0.9 * t * t)), 5), t => 0.018 * (1 - t) + 0.002, 4, [R(), 2], o);
  }
  // legs: long, jointed, arched like a harvestman's
  const pairs = detail ? 6 : 4;
  for (let i = 0; i < pairs; i++) for (const sd of [-1, 1]) {
    const u = 0.18 + (i / pairs) * 0.5, o = spine(u).add(V(sd * girth(u) * 0.8, -girth(u) * 0.3, 0));
    const sweep = 0.55 - (i / (pairs - 1)) * 1.3 + R.s(0.1), L = R.range(0.6, 0.95) * (i === 0 ? 0.8 : 1), ph = R();
    const dir = V(sd * Math.cos(sweep), 0, Math.sin(sweep));
    const k1 = o.clone().addScaledVector(dir, L * 0.35).add(V(0, L * 0.32, 0));
    const k2 = o.clone().addScaledVector(dir, L * 0.72).add(V(0, L * 0.12, -0.05));
    const k3 = o.clone().addScaledVector(dir, L * 0.9).add(V(0, -L * 0.5, -0.12));
    const path = t => { const f = t * 3, [a, b] = f < 1 ? [o, k1] : f < 2 ? [k1, k2] : [k2, k3]; return a.clone().lerp(b, f >= 3 ? 1 : f % 1); };
    tube(curve(path, detail ? 12 : 6), t => (0.02 * (1 - t * 0.85)) * (1 + 0.6 * Math.exp(-((((t * 3) % 1) - 0.02) ** 2) * 200)) + 0.002, detail ? 5 : 3, [ph, 1], o);
  }
  // feelers trailing from the head and tail
  const nf = detail ? 14 : 6;
  for (let i = 0; i < nf; i++) {
    const front = i < nf * 0.4, an = R() * 6.283, u = front ? R.range(0.03, 0.15) : R.range(0.6, 0.95);
    const o = spine(u).add(V(Math.cos(an) * girth(u) * 0.7, Math.sin(an) * girth(u) * 0.5 - 0.03, 0));
    const L = R.range(0.4, 1.0), out = V(Math.cos(an) * 0.5, -0.5 - R() * 0.4, front ? 0.5 : -0.8), w = R() * 6;
    tube(curve(t => o.clone().addScaledVector(out, L * t).add(V(Math.sin(t * 5 + w) * 0.06 * t, -0.25 * t * t * L, Math.cos(t * 4 + w) * 0.05 * t)), detail ? 14 : 6), t => 0.014 * (1 - t) + 0.002, detail ? 4 : 3, [R(), 2], o);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aLimb', new THREE.Float32BufferAttribute(lim, 4)); g.setAttribute('aPiv', new THREE.Float32BufferAttribute(piv, 3));
  g.setIndex(idx);
  return g;
}

const VS = /* glsl */`
attribute vec4 aLimb; attribute vec3 aPiv;
uniform vec4 uA; // time, writhe, curl, dissolve
varying vec4 vLimb; varying vec3 vN, vV, vP;
void main() {
  float u = aLimb.x, ph = aLimb.y * 6.283, type = aLimb.z, t = uA.x;
  vec3 p = position;
  if (type > 0.5 && type < 2.5) {
    vec3 d = p - aPiv; float k = u * u;
    float sp = type < 1.5 ? 9.0 : 5.0;
    // nervous, twitching strokes
    float tw = sin(t * sp + ph) * 0.6 + sin(t * sp * 2.3 + ph * 3.0) * 0.4;
    vec3 o = vec3(sin(t * sp * 0.7 + ph + u * 4.0), tw, cos(t * sp * 0.9 + ph * 1.7 + u * 5.0)) * (type < 1.5 ? 0.10 : 0.16) * uA.y;
    d += o * (type < 1.5 ? u : k * 1.5 + u * 0.3);
    // dying: limbs draw in and knot
    d = mix(d, d * 0.45 + vec3(0.0, -0.12, 0.0) + 0.08 * vec3(sin(u * 9.0 + ph), cos(u * 7.0 + ph), sin(u * 8.0)), uA.z * (0.4 + 0.6 * u));
    p = aPiv + d;
  } else {
    float br = sin(t * 6.0 - u * 8.0) * 0.5 + 0.5;
    p += normal * br * 0.012 * uA.y;
    p.x += sin(t * 4.0 + u * 5.0) * 0.03 * u * uA.y;
    p.y -= uA.z * 0.1 * sin(u * 3.14);
    p.xy *= 1.0 - uA.z * 0.35;
  }
  vLimb = aLimb; vP = position;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  /*FOG*/
}`;
const FS = /* glsl */`
uniform vec4 uA; uniform vec4 uB; // rgb, visibility
uniform float uSeed;
varying vec4 vLimb; varying vec3 vN, vV, vP;
void main() {
  float u = vLimb.x, type = vLimb.z, t = uA.x;
  float nv = abs(dot(normalize(vN), normalize(vV))), fr = 1.0 - nv;
  vec2 q = vP.xy * 1.3 + vP.z * 0.9 + uSeed;
  float n = texture2D(fxNoise, q + vec2(0.0, t * 0.15)).r, n2 = texture2D(fxNoise, q * 2.7 - t * 0.2).g;
  // only parts surface at a time
  float veil = smoothstep(uA.w, uA.w + 0.3, n * 0.75 + n2 * 0.35 + 0.1);
  float pulse = 0.6 + 0.4 * sin(t * 7.0 - u * 10.0 + vLimb.y * 6.0);
  vec3 c; float a;
  if (type < 0.5) {
    float rib = pow(0.5 + 0.5 * sin(u * 44.0), 3.0);
    float vein = pow(max(1.0 - abs(n2 * 2.0 - 1.0), 0.0), 8.0);
    c = uB.rgb * (pow(fr, 2.0) * 1.5 + rib * 0.35 * (0.3 + fr) + vein * 0.5 * pulse);
    a = 0.35 + fr * 0.4;
  } else if (type > 2.5) {
    c = mix(uB.rgb, vec3(0.8, 0.9, 1.0), 0.25) * (0.5 + 0.8 * nv) * pulse; a = 0.2;
  } else {
    float tip = 1.0 - u * 0.8;
    float bead = pow(0.5 + 0.5 * sin(u * 30.0 - t * 8.0 + vLimb.y * 20.0), 6.0);
    c = uB.rgb * (0.35 + fr * 0.9 + bead * 0.8) * tip; a = 0.3 * tip;
  }
  float k = veil * uB.a;
  gl_FragColor = vec4(c * k * fxGlow, a * k * 0.6);
  /*OUT*/
}`;

export class Aliens {
  constructor(fx) { this.fx = fx; this.list = []; this.free = []; this.geo = null; }
  take() {
    let A = this.free.pop();
    if (!A) {
      if (this.list.length >= 4) { this.release(0); A = this.free.pop(); }
      else {
        this.geo ||= build(this.fx.level > 0);
        const u = { uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uSeed: { value: 0 } };
        const mesh = new THREE.Mesh(this.geo, this.fx.env.material({ vs: VS, fs: FS, u, blend: 'premul', side: THREE.DoubleSide, name: 'fxAlien' }));
        mesh.frustumCulled = false; mesh.renderOrder = 18; mesh.userData.fx = true; mesh.name = 'fxAlien';
        A = { mesh, u };
      }
    }
    this.fx.root.add(A.mesh); this.list.push(A);
    return A;
  }
  start(e, mode) {
    const fx = this.fx, A = this.take(), T = fx.T;
    const toCam = norm([fx.camPos[0] - e.p[0], 0, fx.camPos[2] - e.p[2]], [0, 0, 1]);
    // cross the line of sight rather than come straight on, so the silhouette reads
    const side = fx.rand() < 0.5 ? -1 : 1, across = [toCam[2] * side, 0, -toCam[0] * side];
    let d = e.to ? norm([e.to[0] - e.p[0], e.to[1] - e.p[1], e.to[2] - e.p[2]]) : e.hasDir ? e.d : norm([across[0] + toCam[0] * 0.3, mode ? -0.1 : 0.25, across[2] + toCam[2] * 0.3]);
    const lead = e.hasDir || e.to ? 0 : 0.25 * Math.min(2, e.s); // clear of the head it is aimed at
    Object.assign(A, { mode, t: 0, life: (e.o.dur || (mode ? T.alienDeathS : T.glimpseS)), p: [e.p[0] + toCam[0] * lead, e.p[1], e.p[2] + toCam[2] * lead], d, to: e.to, s: T.alienSizeM * e.s, c: e.c || PALETTE.glimpse, seed: fx.rand() * 10, acc: 0, floor: e.floor, burst: false });
    A.u.uSeed.value = A.seed;
    A.lamp = fx.lamp(e.p, A.c, 4 * e.s);
    this.step(A, 0);
    return A;
  }
  glimpse(e) {
    const A = this.start(e, 0), { K, rand: R } = this.fx;
    K.wave(D.LENS, e.p, A.s * 1.6, A.life, { c: A.c, k: 0.3, bend: 0.05, fin: 0.3 });
    for (let i = 0, n = K.n(6, 2); i < n; i++) { const b = R.ball(), p = K.puff(e.p[0] + b[0] * A.s * 0.5, e.p[1] + b[1] * A.s * 0.5, e.p[2] + b[2] * A.s * 0.5, A.s, A.life * 1.3, [0.05, 0.06, 0.09], 0.5, 1.8); vel(p, A.d[0] * 0.3, 0.1, A.d[2] * 0.3); p.fin = 0.3; }
  }
  death(e) { this.start(e, 1); this.fx.trauma(e.p, 0.15); }

  step(A, dt) {
    const fx = this.fx, { K, rand: R } = fx;
    A.t += dt; const k = clamp(A.t / A.life, 0, 1), s = A.s;
    let x, y, z, vis, writhe, curl = 0, dis, glow = 1;
    if (!A.mode) {
      const tr = A.to ? 1 : s * 1.6;
      const e = k;
      if (A.to) { x = A.p[0] + (A.to[0] - A.p[0]) * e; y = A.p[1] + (A.to[1] - A.p[1]) * e; z = A.p[2] + (A.to[2] - A.p[2]) * e; }
      else { x = A.p[0] + A.d[0] * (e - 0.5) * tr; y = A.p[1] + A.d[1] * (e - 0.5) * tr; z = A.p[2] + A.d[2] * (e - 0.5) * tr; }
      // gutters like a failing lamp, but never strobes hard
      const gut = 0.75 + 0.25 * Math.sin(A.t * 23 + A.seed) * fx.flashSetting();
      vis = Math.sin(Math.PI * k) ** 0.8 * gut; writhe = 1.3; dis = 0.62 - 0.3 * Math.sin(Math.PI * k);
    } else {
      // crawls out, convulses, knots up and goes to vapour
      const out = smooth(k / 0.3), reach = s * 0.9;
      x = A.p[0] + A.d[0] * reach * out; y = A.p[1] + A.d[1] * reach * out + s * 0.25 * Math.sin(Math.PI * Math.min(1, k / 0.5)); z = A.p[2] + A.d[2] * reach * out;
      const fall = smooth((k - 0.45) / 0.3); y = Math.max(Math.min(A.floor + s * 0.15, y), y - fall * Math.min(1.5, Math.max(0, y - A.floor - s * 0.15)) * (y - A.floor < 2.5 ? 1 : 0.2));
      const conv = k > 0.25 && k < 0.65 ? 1 : 0;
      x += wob(A.t * 30, 1) * 0.02 * s * conv * 3; y += wob(A.t * 34, 2) * 0.03 * s * conv;
      vis = smooth(k / 0.12) * (1 - smooth((k - 0.7) / 0.3));
      writhe = 1.2 + conv * 1.5 - fall; curl = smooth((k - 0.4) / 0.35); dis = 0.25 + smooth((k - 0.6) / 0.4) * 0.8; glow = 1.3 - curl * 0.7;
      if (k > 0.62 && !A.burst) {
        A.burst = true;
        for (let i = 0, n = K.n(26, 6); i < n; i++) { const b = R.ball(), m = K.mote(x + b[0] * s * 0.4, y + b[1] * s * 0.3, z + b[2] * s * 0.4, R.range(0.015, 0.04) * s * 2.4, R.range(0.8, 1.8), A.c, 2.5); vel(m, b[0] * 0.4, R.range(0.2, 0.9), b[2] * 0.4); m.turb = 1; m.drag = 1; }
        K.wave(D.RIPPLE, [x, y, z], s * 2.5, 1, { c: A.c, k: 0.4, bend: 0.05 });
      }
    }
    const m = A.mesh; m.position.set(x, y, z); m.scale.setScalar(s * (A.mode ? 0.6 + 0.4 * smooth(k / 0.25) : 1));
    m.lookAt(x + A.d[0], y + A.d[1] - curl * 0.5, z + A.d[2]); m.rotateZ(Math.sin(A.t * 3 + A.seed) * 0.3 + curl * 1.2);
    A.u.uA.value.set(A.t + A.seed, Math.max(0.15, writhe), curl, dis);
    A.u.uB.value.set(A.c[0] * 1.1 * glow, A.c[1] * 1.1 * glow, A.c[2] * 1.1 * glow, vis);
    A.lamp?.set(x, y + 0.1, z, 5 * vis * glow * Math.max(1, s * 1.5), A.c, 3 + s * 5);
    if (dt <= 0) return;
    const h = fx.P.sprite(S.HALO, x, y, z, s * 3); tint(h, A.c, 0.16 * vis * glow);
    A.acc += dt * (A.mode ? 22 : 30) * fx.pk;
    while (A.acc >= 1) {
      A.acc--; const b = R.ball();
      if (A.mode && k > 0.5) { const p = K.puff(x + b[0] * s * 0.4, y + b[1] * s * 0.2, z + b[2] * s * 0.4, s * 0.5, R.range(1.2, 2), [0.25, 0.3, 0.4], 0.3, 2.5); vel(p, b[0] * 0.2, 0.5, b[2] * 0.2); p.drag = 1; p.turb = 0.6; }
      else { const p = K.energy(x + b[0] * s * 0.5 - A.d[0] * s * 0.3, y + b[1] * s * 0.4, z + b[2] * s * 0.5 - A.d[2] * s * 0.3, s * 0.7, R.range(0.4, 0.8), A.c, (s > 1 ? 0.15 : 0.3) * vis + 0.03, s * 1.1); vel(p, -A.d[0] * 0.3 + b[0] * 0.2, 0.15, -A.d[2] * 0.3 + b[2] * 0.2); }
    }
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) { const A = this.list[i]; this.step(A, dt); if (A.t >= A.life) this.release(i); }
  }
  release(i) { const A = this.list[i]; A.lamp?.remove(); A.lamp = null; A.mesh.removeFromParent(); this.list.splice(i, 1); this.free.push(A); }
  clear() { while (this.list.length) this.release(this.list.length - 1); }
  dispose() { this.clear(); this.geo?.dispose(); }
}
