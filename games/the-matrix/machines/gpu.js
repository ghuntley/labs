// The steering of flock.js as a WebGPU compute kernel. Results come back a frame or two late;
// the caller carries machines forward along their velocity meanwhile.
import { compute } from '../app/compute.js';
import { STRIDE } from './flock.js';
import { TUNE } from './tuning.js';

export const WGSL = /* wgsl */`
struct U {
  a: vec4f,   // dt, time, count, maxV
  b: vec4f,   // acc, sep, cruise, carry
  c: vec4f,   // formation velocity, gravity
  cam: vec4f, // camera, clear
  bnd: vec4f, // cavern radius, cavern half length, tunnel radius, axis (0 radius = unbounded)
  lim: vec4f, // floor, top, avoid count, 0
  av: array<vec4f, 8>,
};
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> src: array<vec4f>;
@group(0) @binding(2) var<storage, read_write> dst: array<vec4f>;
@group(0) @binding(3) var<storage, read> goal: array<vec4f>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; let n = u32(u.a.z); if (i >= n) { return; }
  let A = src[i * 3u]; let B = src[i * 3u + 1u]; let C = src[i * 3u + 2u];
  var p = A.xyz; var v = vec3f(A.w, B.x, B.y); var h = vec3f(B.z, B.w, C.x); var life = C.z;
  let dt = u.a.x; let t = u.a.y; let g = goal[i];
  if (t >= g.w) {
    life = max(0.0, life - dt * 2.5);
    let dr = exp(-0.8 * dt); v = vec3f(v.x * dr, v.y - u.c.w * dt, v.z * dr); p += v * dt;
    if (p.y < u.lim.x + 0.8) { p.y = u.lim.x + 0.8; v = vec3f(0.0); }
    else { h = normalize(vec3f(h.x, mix(h.y, -0.8, 1.0 - exp(-2.0 * dt)), h.z)); }
  } else {
    let sep = u.b.y; let cs = sep * 1.5;
    var s = vec3f(0.0); var al = vec3f(0.0); var co = vec3f(0.0); var cnt = 0.0;
    for (var j = 0u; j < n; j++) {
      if (j == i) { continue; }
      let Q = src[j * 3u]; let e = p - Q.xyz; let d2 = dot(e, e);
      if (d2 > cs * cs || d2 < 1e-6) { continue; }
      if (d2 < sep * sep) { let d = sqrt(d2); s += e * ((sep - d) / (sep * d)); }
      let Q2 = src[j * 3u + 1u]; al += vec3f(Q.w, Q2.x, Q2.y); co -= e; cnt += 1.0;
    }
    let tv = g.xyz - p; let td = max(length(tv), 1e-3);
    var w = tv / td * min(u.a.w, td * 1.6) + u.c.xyz * u.b.w + s * 18.0;
    if (cnt > 0.0) { w += (al / cnt - v) * 0.35 + co / cnt * 0.3; }
    let fl = 3.0 + u.b.z * 0.12;
    w += vec3f(sin(p.y * 0.11 + t * 0.7 + p.z * 0.05) * fl, sin(p.z * 0.09 + t * 0.6 + p.x * 0.07) * fl * 0.6, sin(p.x * 0.1 + t * 0.5 + p.y * 0.08) * fl);
    var e = p - u.cam.xyz; var d = length(e); let clr = u.cam.w;
    if (d < clr * 1.8 && d > 1e-3) { w += e * ((1.0 - d / (clr * 1.8)) * 60.0 / d); }
    for (var k = 0u; k < u32(u.lim.z); k++) { let o = u.av[k]; let q = p - o.xyz; let r = length(q); if (r < o.w && r > 1e-3) { w += q * ((1.0 - r / o.w) * 80.0 / r); } }
    let wl = length(w); if (wl > u.a.w) { w *= u.a.w / wl; }
    var dv = w - v; let dl = length(dv); let lim = u.b.x * (1.0 + td / 30.0) * dt * 1.5;
    if (dl > lim) { dv *= lim / dl; }
    v += dv; p += v * dt;
    if (u.bnd.x > 0.0) {
      let f = clamp((abs(p.z) - u.bnd.y * 0.7) / (u.bnd.y * 0.5), 0.0, 1.0);
      let R = mix(u.bnd.x, u.bnd.z, f * f * (3.0 - 2.0 * f)) - 1.5;
      var o = vec2f(p.x, p.y - u.bnd.w); let r = length(o); if (r > R) { o *= R / r; }
      p = vec3f(o.x, clamp(u.bnd.w + o.y, u.lim.x + 1.5, u.lim.y), p.z);
    }
    e = p - u.cam.xyz; d = length(e);
    if (d < clr * 0.6 && d > 1e-3) { p = u.cam.xyz + e * (clr * 0.6 / d); }
    let sp = length(v); if (sp > 0.5) { h = normalize(mix(h, v / sp, 1.0 - exp(-4.0 * dt))); }
  }
  dst[i * 3u] = vec4f(p, v.x); dst[i * 3u + 1u] = vec4f(v.y, v.z, h.x, h.y); dst[i * 3u + 2u] = vec4f(h.z, C.y, life, C.w);
}`;

/** Resolves to a stepper for this flock, or null when WebGPU is unavailable. */
export async function gpuFlock(F, o = {}) {
  const G = await compute({ capture: !!o.capture }); if (!G) return null;
  let K; try { K = await G.kernel(WGSL); } catch (e) { console.warn('machines: compute', e?.message || e); return null; }
  const n = F.n, packd = new Float32Array(n * 12), uni = new Float32Array(24 + 32), goals = new Float32Array(n * 4);
  const ub = G.uniform(uni), a = G.buffer(packd), b = G.buffer(packd), gb = G.buffer(goals), bind = G.bind(K, [ub, a, b, gb]);
  let busy = false, owed = 0, gen = 0, dead = false;
  const S = {
    ok: true, steps: 0,
    reset() { gen++; owed = 0; },
    get pending() { return S.wait; },
    step(dt) {
      if (dead || G.lost) { S.ok = false; return false; }
      owed += dt;
      // carry on along the last known velocity
      const s = F.s; for (let i = 0; i < n; i++) { const k = i * STRIDE; s[k] += s[k + 3] * dt; s[k + 1] += s[k + 4] * dt; s[k + 2] += s[k + 5] * dt; }
      if (busy) return true;
      const h = Math.min(owed, 0.1); owed = 0; F.time += h; F.goals();
      const P = F.params(), B = F.bounds, av = F.avoid.slice(0, 8);
      uni.set([h, F.time, n, P.maxV, P.acc, P.sep, P.cruise, 1 - F.F.gather, ...F.F.v, TUNE.swarmGravity, ...F.cam, F.clear,
        B ? B.cavern[0] : 0, B ? B.cavern[2] : 1, B ? B.tunnel : 0, B ? B.axis : 0, Number.isFinite(F.floor) ? F.floor : -1e9, B ? B.top : 1e9, av.length, 0]);
      av.forEach((q, i) => uni.set(q.slice(0, 4), 24 + i * 4));
      for (let i = 0; i < n * 4; i++) goals[i] = Number.isFinite(F.goal[i]) ? F.goal[i] : 1e30;
      if (!S.live) { packd.set(s); G.write(a, packd); S.live = true; }
      G.write(ub, uni); G.write(gb, goals);
      busy = true; const my = gen;
      S.wait = G.dispatch([[K, bind, [Math.ceil(n / 64), 1, 1]]], b).then(out => {
        busy = false; if (dead || my !== gen) { S.live = false; return; }
        const r = out.subarray(0, n * 12); G.write(a, r); s.set(r); S.steps++;
        for (let i = 0; i < n; i++) { const k = i * STRIDE; s[k] += s[k + 3] * owed; s[k + 1] += s[k + 4] * owed; s[k + 2] += s[k + 5] * owed; }
      }, e => { console.warn('machines: compute', e?.message || e); busy = false; S.ok = false; });
      return true;
    },
    dispose() { dead = true; for (const x of [ub, a, b, gb]) x.destroy(); },
  };
  const reset = S.reset; S.reset = () => { reset(); S.live = false; };
  return S;
}
