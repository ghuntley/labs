// Procedural behaviours shared by recipes and exposed as layer types: bolts, beams, projectiles, trails.
import { RSTYLE } from './batches.js';
import { sprite, billboard, arr, add, sub, mul, len, norm, mix3, plane } from './draw.js';
import { Rand, sat, anchor } from './util.js';
import * as THREE from '../three.js';

// ------------------------------------------------------------------ lightning
// Midpoint displacement between a and b. Returns a flat Float32Array of 2^depth + 1 points.
export function boltPath(R, a, b, depth = 6, jag = 0.18) {
  const n = (1 << depth) + 1, P = new Float32Array(n * 3);
  P.set(a, 0); P.set(b, (n - 1) * 3);
  const d = sub(b, a), L = len(d), [u, v] = plane(norm(d));
  let amp = L * jag;
  for (let step = n - 1; step > 1; step >>= 1) {
    const h = step >> 1;
    for (let i = h; i < n; i += step) {
      const s = (i - h) * 3, e = (i + h) * 3, x = R.sym(amp), y = R.sym(amp);
      for (let c = 0; c < 3; c++) P[i * 3 + c] = (P[s + c] + P[e + c]) / 2 + u[c] * x + v[c] * y;
    }
    amp *= 0.56;
  }
  return P;
}

// A main channel with forks. Each strand: { P, n, w, t0, t1 }.
export function makeBolt(seed, a, b, { depth = 6, jag = 0.16, branches = 6, reach = 0.4 } = {}) {
  const R = Rand(seed), main = boltPath(R, a, b, depth, jag), n = main.length / 3, L = len(sub(b, a)), d = norm(sub(b, a));
  const out = [{ P: main, n, w: 1, t0: 0, t1: 1 }];
  const fork = (src, count, scale, level) => {
    for (let i = 0; i < count; i++) {
      const k = Math.floor(src.n * 0.12) + 1 + R.int(Math.floor(src.n * 0.7)), s = [src.P[k * 3], src.P[k * 3 + 1], src.P[k * 3 + 2]];
      const dir = R.cone(d[0], d[1], d[2], 0.9), l = L * reach * scale * R.range(0.4, 1.2) * (1.1 - k / src.n);
      const P = boltPath(R, s, add(s, dir, l), Math.max(3, depth - 2 - level), jag * 1.3), t0 = src.t0 + (src.t1 - src.t0) * k / (src.n - 1);
      const st = { P, n: P.length / 3, w: src.w * R.range(0.35, 0.6), t0, t1: Math.min(1.2, t0 + l / L) };
      out.push(st);
      if (level === 0) fork(st, R.int(3), 0.4, 1);
    }
  };
  fork(out[0], branches, 1, 0);
  return out;
}

export function drawBolt(fx, strands, { width, color, gain = 3, alpha = 1, grow = 1.3, fork = 1, taper = 0.3, fadeTop = false }) {
  for (let s = 0; s < strands.length; s++) {
    const st = strands[s]; if (grow < st.t0) continue;
    const n = grow >= st.t1 ? st.n : Math.max(2, Math.ceil(st.n * (grow - st.t0) / (st.t1 - st.t0)));
    const w = width * st.w, a = alpha * (s ? fork * (0.5 + st.w) : 1);
    if (a <= 0.01) continue;
    fx.ribbons.strip(st.P, n, { width: (i, t) => w * (1 - (s ? 0.8 : taper) * t), alpha: (i, t) => a * (s ? 1 - t * 0.7 : fadeTop ? Math.min(1, t * 6) : 1), color, gain, style: RSTYLE.bolt, minPx: 6 });
  }
}

// ------------------------------------------------------------------ projectiles
// Flies from pos to `to` (or along dir). o: { speed, len, width, color, gain, style, head, onArrive, trail, wobble }
export function flight(e, o) {
  const speed = e.o.speed ?? o.speed ?? 60, from = arr(e.pos);
  const to = e.target ? arr(e.to) : add(from, arr(e.dir), o.range ?? 40);
  const dist = Math.max(0.01, len(sub(to, from)));
  const f = e.state.fly = { from, to, dist, dir: norm(sub(to, from)), T: dist / speed, speed, head: from.slice(), hit: false, path: [] };
  e.dur = Math.max(f.T + (o.after ?? 0.3), 0.05);
  return f;
}
export function flyStep(e, o) {
  const f = e.state.fly; if (!f) return;
  if (e.target && !e.target.fixed && !f.hit) { f.to = arr(e.to); }
  const u = sat(e.age / f.T);
  f.head = mix3(f.from, f.to, u);
  if (o.wobble) { const [a, b] = plane(f.dir), k = Math.sin(u * Math.PI) * o.wobble * e.scale; f.head = add(add(f.head, a, Math.sin(e.age * 14 + e.seed) * k), b, Math.cos(e.age * 11 + e.seed) * k); }
  if (f.light) f.light.pos.set(f.head[0], f.head[1], f.head[2]);
  if (o.emit && !f.hit) {
    f.acc = (f.acc || 0) + (o.emitRate || 60) * (e.age - (f.last ?? 0)) * e.density(o.emit); f.last = e.age;
    const prev = f.prev || f.from; const n = Math.min(30, Math.floor(f.acc)); f.acc -= Math.floor(f.acc);
    for (let i = 0; i < n; i++) { const p = mix3(prev, f.head, (i + 1) / n); e.spawn(o.emit, i, n, 1, { x: p[0], y: p[1], z: p[2], vx: f.dir[0] * f.speed, vy: f.dir[1] * f.speed, vz: f.dir[2] * f.speed }); }
    f.prev = f.head;
  }
  if (u >= 1 && !f.hit) {
    f.hit = true; f.hitAt = e.age;
    if (f.light) { e.fx.light.remove(f.light); f.light = null; }
    const p = new THREE.Vector3(...f.to);
    if (e.o.onHit) e.o.onHit(p, e);
    else if (o.arrive && e.target && e.o.impact !== false) e.child(typeof e.o.impact === 'string' ? e.o.impact : o.arrive, { pos: f.to, normal: e.o.hitNormal || mul(f.dir, -1), scale: e.scale * (o.arriveScale || 1), ...(e.o.color != null ? { color: e.o.color } : {}), ...(e.o.surface ? { surface: e.o.surface } : {}) });
  }
}
export function flyDraw(e, fx, o) {
  const f = e.state.fly; if (!f || f.hit) return;
  const c = e.color || o.color, S = e.scale, g = (o.gain ?? 4) * e.intensity, gone = len(sub(f.head, f.from));
  const L = Math.min(gone, (e.o.length ?? (o.len ?? 1) * S)), w = (o.width ?? 0.05) * S;
  if (L > 1e-3 && w > 0) {
    const tail = add(f.head, f.dir, -L);
    fx.ribbons.seg(tail[0], tail[1], tail[2], f.head[0], f.head[1], f.head[2], { width: w * 4, color: c, gain: g, style: RSTYLE[o.style || 'bolt'], alpha: (i) => (i ? 1 : o.tailA ?? 0.5), minPx: 5 });
  }
  if (o.head) {
    sprite(fx, 'glow', f.head, o.head * S, c, 1, { gain: g * 0.6, hot: 0.8 });
    if (o.orb) billboard(fx, 'orb', f.head, o.head * S * 1.6, mul(c, g * 0.4), 1, e.age, 1, [e.seed % 10, 0.8, 0.3]);
  }
}
export function projectile(o, extra = {}) {
  return {
    dur: 1, stretch: false, color: o.color, size: o.head || 0.2, ...extra,
    start(e) { const f = flight(e, o); if (o.light) { f.light = e.addLight(e.color || o.color, o.light * e.scale, (o.range_ || 6) * e.scale); if (f.light) f.light.k = e.intensity; } },
    update(e) { flyStep(e, o); },
    draw(e, fx) { flyDraw(e, fx, o); },
  };
}

// ------------------------------------------------------------------ beams
export function beamEnds(e, def = 10) { const a = arr(e.pos); return [a, e.target ? arr(e.to) : add(a, arr(e.dir), def * e.scale)]; }

export function helix(a, b, n, radius, turns, phase, out, wob = 0) {
  const d = sub(b, a), [u, v] = plane(norm(d));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), ang = t * turns * 6.2832 + phase, r = radius * Math.sin(Math.min(1, t * 6) * 1.5708) * Math.sin(Math.min(1, (1 - t) * 6) * 1.5708) * (1 + wob * Math.sin(t * 20 + phase * 2));
    const c = Math.cos(ang) * r, s = Math.sin(ang) * r;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = a[k] + d[k] * t + u[k] * c + v[k] * s;
  }
  return out;
}

// ------------------------------------------------------------------ trails
// Records points over time. `sample(e)` returns [x,y,z] or [x,y,z,x2,y2,z2].
export function trailStep(e, sample, life) {
  const T = (e.state.trail ||= []);
  if (!e.stopping) {
    const p = sample(e), last = T[T.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) > 0.005 || e.age - last.t > 0.05) { p.t = e.age; T.push(p); }
  }
  while (T.length && e.age - T[0].t > life) T.shift();
  if (T.length > 200) T.splice(0, T.length - 200);
}
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// Smoothed copy, newest first.
export function trailSmooth(T, off, sub = 3) {
  const n = T.length, m = (n - 1) * sub + 1, P = new Float32Array(m * 3), ts = new Float32Array(m);
  for (let i = 0, k = 0; i < n - 1; i++) {
    const A = T[Math.min(n - 1, n - i)], B = T[n - 1 - i], C = T[n - 2 - i], D = T[Math.max(0, n - 3 - i)];
    for (let j = 0; j < sub; j++, k++) { const t = j / sub; for (let c = 0; c < 3; c++) P[k * 3 + c] = cr(A[off + c], B[off + c], C[off + c], D[off + c], t); ts[k] = B.t + (C.t - B.t) * t; }
  }
  for (let c = 0; c < 3; c++) P[(m - 1) * 3 + c] = T[0][off + c]; ts[m - 1] = T[0].t;
  return { P, ts, n: m };
}
export const pointOf = a => { const f = anchor(a), v = new THREE.Vector3(); return () => arr(f(v)); };

// ------------------------------------------------------------------ streaking debris trails
// Ballistic fragments that leave a continuous smoke or light ribbon. Cheaper and cleaner than
// emitting puffs along the path.
// o: { count, from, speed:[a,b], spread, up, life:[a,b], width, grow, linger, color, glow, drag, gravity }
export function streaks(e, o) {
  const R = e.rand, S = e.scale, n = Math.max(1, Math.round((o.count ?? 8) * Math.min(1, e.fx.q.density + 0.25)));
  const list = (e.state.streaks ||= []);
  const d0 = o.dir || arr(e.dir);
  for (let i = 0; i < n; i++) {
    const d = R.cone(d0[0], d0[1], d0[2], o.spread ?? 1.2), sp = R.val(o.speed, 15) * S;
    list.push({ o, p: o.from.slice(), v: mul(d, sp), wob: mul(R.dir(), sp * (o.wobble ?? 0.5)), life: R.val(o.life, 1), age: -(o.delay || 0) - R() * (o.stagger || 0), pts: [], acc: 1, seed: R() * 10, w: (o.width ?? 0.2) * S * R.range(0.7, 1.3), dead: false });
  }
}
export function streaksStep(e, dt) {
  const list = e.state.streaks; if (!list) return;
  for (const s of list) {
    const o = s.o; s.age += dt; if (s.age < 0) continue;
    const linger = o.linger ?? 1.5;
    while (s.pts.length && e.age - s.pts[0][3] > linger) s.pts.shift();
    if (s.dead) continue;
    const k = Math.exp(-(o.drag ?? 0.6) * dt);
    const wb = Math.sin(s.age * 5 + s.seed) * dt;
    s.v = [s.v[0] * k + s.wob[0] * wb, s.v[1] * k - (o.gravity ?? 9.8) * dt + s.wob[1] * wb, s.v[2] * k + s.wob[2] * wb];
    s.p = add(s.p, s.v, dt); s.acc += dt; s.dist = (s.dist || 0) + len(s.v) * dt;
    const g = e.fx.groundFn(s.p[0], s.p[2]);
    if (s.p[1] < g) { s.p[1] = g; s.dead = true; }
    if (s.age > s.life) s.dead = true;
    if (s.acc > 0.05 || s.dead) { s.acc = 0; s.pts.push([...s.p, e.age, s.dist, (s.i = (s.i || 0) + 1)]); }
  }
}
export function streaksDraw(e, fx) {
  const list = e.state.streaks; if (!list) return;
  const L = e.light, w = fx.windV;
  const amb = [0, 1, 2].map(c => (Math.max(0, L.sh[c] + L.sh[6 + c] * 0.3) + L.key[c] * 0.5) / Math.PI);
  for (const s of list) {
    const o = s.o, n = s.pts.length + (s.dead || s.age < 0 ? 0 : 1); if (n < 2) continue;
    const linger = o.linger ?? 1.5, P = new Float32Array(n * 3), U = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const q = i < s.pts.length ? s.pts[i] : [...s.p, e.age], t = e.age - q[3]; U[i] = sat(t / linger);
      const dr = o.glowOnly ? 0 : t * 0.8;
      P[i * 3] = q[0] + w.x * dr; P[i * 3 + 1] = q[1] + (o.glowOnly ? 0 : t * 0.3); P[i * 3 + 2] = q[2] + w.z * dr;
    }
    const grow = o.grow ?? 3, al = (o.opacity ?? 0.6) * e.opacity, taper = i => Math.min(1, 0.35 + (n - 1 - i) * 0.25 + (s.dead ? 1 : 0));
    if (!o.glowOnly) {
      const c = o.color || [0.15, 0.14, 0.13];
      fx.trails.strip(P, n, { width: i => s.w * (1 + grow * Math.sqrt(U[i])) * taper(i) * (0.85 + 0.3 * Math.sin((s.pts[i]?.[5] ?? 0) * 1.3 + s.seed)), alpha: i => al * (1 - U[i]) ** 1.5, color: [c[0] * amb[0], c[1] * amb[1], c[2] * amb[2]], style: RSTYLE.smoke, add: 1, seed: s.seed, u0: s.pts[0][4] * 0.25 / Math.max(s.w, 0.02), uScale: 0.25 / Math.max(s.w, 0.02) });
    }
    if (o.glow) {
      const gl = o.glowLife ?? 0.25, f = i => 1 - sat(U[i] * linger / gl), heat = s.dead ? 0 : 1 - 0.6 * sat(s.age / s.life);
      fx.ribbons.strip(P, n, { width: i => s.w * 0.45 * f(i), alpha: i => f(i) * heat, color: o.glow, gain: (o.gain ?? 4) * e.intensity, style: RSTYLE.glow, minPx: 1.5 });
      if (!s.dead) sprite(fx, 'glow', s.p, s.w * 1.1, o.glow, heat, { gain: (o.gain ?? 4) * e.intensity, hot: 0.6 });
    }
  }
}
export const streaksBusy = e => !!e.state.streaks?.some(s => !s.dead || s.pts.length > 1);
