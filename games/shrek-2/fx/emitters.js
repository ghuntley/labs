// Lasting sources: weather, fires, smoke, ambience, magic and pouring liquids.
import { C, UP, GOLD, WHITE, PARTY, MAGIC, tints, UPRIGHT, FIRE, TONGUE, DUST, MARK, BEAM, WISP, GLITTER, STREAM, BOLT, CONE, T, TAU, clamp, lerp, smooth, outQuad, add, mul, mix, len, dist, norm, up, color, pale, vivid, hue, palette } from './kit.js';
import { dizzy, crown } from './combat.js';
import { fireOf, shell, fly } from './world.js';
import { WATER, MILK } from './liquid.js';
import { even, beam } from './magic.js';

// Size of a local source. Callers that give both size and scale mean one or the other.
const rad = (e, d) => (e.size ? (e.scale > 1 && e.size > 1 ? Math.max(e.size, e.scale) : e.size * e.scale) : e.box ? Math.max(e.box[0], e.box[2]) / 2 * e.scale : d * e.scale);
const rate = (K, e, n, dt, key) => K.rate(e.st, n * e.rate * e.k, dt, key);
const wind = K => { const w = K.fx.wind || [0.5, 0.3], l = Math.hypot(w[0], w[1]); return l > 0.05 ? [w[0] / l, w[1] / l, l] : [0.8, 0.6, 0.5]; };
const flick = (t, s = 0) => 0.5 + 0.25 * Math.sin(t * 11 + s) + 0.15 * Math.sin(t * 17.3 + s * 2) + 0.1 * Math.sin(t * 29 + s * 3);

// Bounds of an ambient field, or null to roam with the camera.
function bounds(K, e, d, o = {}) {
  if (!e.base && !e.actor) return null;
  let [x, y, z] = e.extent(d); const p = e.p;
  if (o.wide && e.size) { x *= o.wide; z *= o.wide; }
  let y0 = p[1] - y / 2, y1 = p[1] + y / 2;
  if (o.tall) { y0 = (e.floor > p[1] - 40 ? Math.min(p[1], e.floor) : p[1] - y / 2) - 0.5; y1 = Math.max(y0 + o.tall, p[1] + y / 2, y0 + y); }
  else if (e.floor > y0 && e.floor < p[1] + 0.5) { const lift = e.floor - y0; y0 = e.floor; if (!e.box || lift > y * 0.3) y1 += lift; }
  return { lo: [p[0] - x / 2, y0, p[2] - z / 2], hi: [p[0] + x / 2, y1, p[2] + z / 2], size: [x, y1 - y0, z] };
}
// A GPU field filling the emitter's bounds. `per` is particles per cubic metre.
function field(K, e, per, o, d = [20, 5, 20]) {
  const b = bounds(K, e, d, o), win = o.window || [24, 12, 24];
  const box = b ? win.map((w, i) => Math.max(0.5, Math.min(w, b.size[i]))) : win, vol = box[0] * box[1] * box[2];
  const n = clamp(per * vol * e.rate, o.min ?? 12, o.max ?? T.maxField);
  const c = e.c;
  return e.field({ ...o, n, window: win, lo: b?.lo, hi: b?.hi, ground: b ? undefined : o.ground, colorA: c ? mul(c, o.gain || 1) : o.colorA, colorB: c ? mul(o.colorB2 ? o.colorB2(c) : pale(c, 0.3), o.gain || 1) : o.colorB, rainbow: c ? 0 : o.rainbow });
}
const ambient = (per, make, d, extra = {}) => ({ global: true, start(K, e) { for (const [k, o] of [].concat(make(K, e)).map(o => [o.k ?? 1, o])) field(K, e, per * k, o, d); }, ...extra });
// A random point in the part of a field near the camera.
function spot(K, e, b, reach = 25) {
  const r = K.r, c = K.cam;
  if (!b) return [c[0] + K.fx.camFwd[0] * reach * 0.5 + r.sym(reach * 0.6), c[1] + r.sym(3), c[2] + K.fx.camFwd[2] * reach * 0.5 + r.sym(reach * 0.6)];
  const pick = i => { let lo = b.lo[i], hi = b.hi[i]; if (i !== 1 && hi - lo > reach * 2) { const m = clamp(c[i], lo + reach, hi - reach); lo = m - reach; hi = m + reach; } return lerp(lo, hi, r()); };
  return [pick(0), pick(1), pick(2)];
}
const floorUnder = (K, p, d) => K.fx.floorAt(p[0], p[1] + 1, p[2]) ?? d;

// ------------------------------------------------------------------ fire and smoke
function flames(K, e, dt, R, o = {}) {
  const r = K.r, st = e.st, F = st.F ||= fireOf(e.c), k = e.k, base = up(e.p, -(o.sink ?? 0.25) * R), H = R * (o.tall || 1.5);
  const lod = e.dist > 40 ? 0.5 : 1, fl = flick(e.t, st.seed ??= r() * 10);
  // standing tongues, animated in the shader
  const n = K.low ? 1 : o.tongues || 5, gain = F.magic ? 3.8 : 2.7, ad = F.magic ? 0.6 : 0.5;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + st.seed, w = i ? R * (o.spread || 0.42) : 0, f = flick(e.t * 0.6, st.seed + i * 3.1);
    const p = [base[0] + Math.cos(a) * w, base[1], base[2] + Math.sin(a) * w], h = H * (i ? 0.5 + 0.1 * (i % 2) : 0.75) * (0.9 + 0.2 * f) * k;
    K.now(C.glow, p, F.magic && i ? F.alt : F.hot, h, (i ? 0.8 : 1) * k, { style: TONGUE, add: ad, gain, upright: 0.95, aspect: o.wide || 0.85, seed: (st.seed * 0.137 + i * 0.29) % 1, k: 0.7, soft: R * 0.3, push: o.push || 0 });
  }
  if (F.magic && !K.low) for (let i = 0; i < 3; i++) K.now(C.glitter, [base[0] + Math.cos(i * 2.1) * R * 0.3, base[1] + H * 0.3, base[2] + Math.sin(i * 2.1) * R * 0.3], pale(F.hot, 0.3), R * 0.45, 0.8 * k, { style: DUST, gain: 3.5, k: 0.5, seed: i * 0.31, rot: e.t * 0.5 + i, push: R * 0.4 });
  K.now(C.glow, up(base, H * 0.4), F.hot, R * 2.8 * (0.9 + 0.2 * fl), 0.35 * k, { gain: 1.3, soft: R });
  K.now(C.glow, up(base, H * 0.2), F.hot, R * 1, 0.35 * k, { gain: 1.6, push: R * 0.3 });
  const v = Math.sqrt(R);
  for (let i = 0, m = rate(K, e, (o.rate || 12) * lod, dt); i < m; i++) {
    const q = add(up(base, H * 0.3), r.disc(R * 0.4));
    const f = K.flame(q, [r.sym(0.3) * v - e.vel[0] * 0.1, H * r.range(1.6, 2.6), r.sym(0.3) * v - e.vel[2] * 0.1], F.hot, R * r.range(0.3, 0.5), r.range(0.4, 0.7), { cell: C.flame0 + r.int(0, 2), to: F.cool, drag: 1, grav: -1.5 * v, from: 1, gain, add: ad, a: 0.7 });
    f.s1 = R * 0.12; f.grow = 1; f.rot = r.sym(0.3); f.spin = r.sym(0.8);
  }
  for (let i = 0, m = rate(K, e, (o.embers ?? 5) * lod * (F.magic ? 3 : 1), dt, 'em'); i < m; i++)
    K.mote(add(up(base, H * 0.4), r.disc(R * 0.4)), [r.sym(0.6) * v, r.range(1.5, 3.5) * v, r.sym(0.6) * v], F.spark, Math.max(0.015, 0.03 * v) * (F.magic ? 1.5 : 1), r.range(0.8, 1.8), { drag: 0.6, grav: -0.5, turb: 0.8 * v, twinkle: 12, to: F.cool, gain: 3, cell: F.magic && r() < 0.3 ? C.glint : C.mote });
  if (o.smoke && !K.low) for (let i = 0, m = rate(K, e, o.smoke * lod, dt, 'sm'); i < m; i++)
    K.puff(add(up(base, H * 1.1), r.disc(R * 0.3)), [0, 1.2 * v, 0], F.smoke, R * 1.1, 2.5, { a: 0.25, drag: 0.4, grav: -0.4, fin: 0.3, wind: 0.6 });
}

function plume(K, e, dt, R, c, o) {
  const r = K.r, v = Math.sqrt(R), d = e.dir ? norm(e.dir) : UP;
  for (let i = 0, m = rate(K, e, o.rate, dt); i < m; i++) {
    const q = add(e.p, r.disc(R * (o.spread ?? 0.3)));
    const s = K.puff(q, mul(r.cone(d, o.cone ?? 0.15), o.speed * v * r.range(0.8, 1.2)), Array.isArray(c[0]) ? r.pick(c) : c, R * o.grow * r.range(0.8, 1.25), o.life * r.range(0.8, 1.2),
      { from: o.from ?? 0.25, a: o.a, drag: o.drag ?? 0.3, grav: (o.grav ?? -0.3) * v, wind: o.wind ?? 1, fin: o.fin ?? 0.12, fout: 0.6, k: o.k ?? 0.5, lit: o.lit ?? 1, spin: 0.4, turb: 0.2 * v, to: o.to, add: o.add, gain: o.gain });
    s.grow = 2;
  }
}

// ------------------------------------------------------------------ pouring
function stream(K, pts, w, c, a, o = {}) {
  const wf = typeof w === 'function' ? w : () => w;
  K.B.strip(pts, (q, i) => wf(q, i), q => a * smooth(0, 0.04, q) * (o.tail ? 1 - smooth(0.85, 1, q) : 1), { color: c, gain: o.gain ?? 1, style: STREAM, add: o.add ?? 0, k: o.lit ?? 0.85, tile: o.tile ?? 0.5, seed: o.seed || 0 });
}
// Path of liquid leaving `a` and landing at `b`.
function arcPath(a, b, n, lift = 0) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t * t) + lift * 4 * t * (1 - t), lerp(a[2], b[2], t)]); }
  return pts;
}
const along = (pts, t) => { const x = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)); return mix(pts[i], pts[i + 1], x - i); };
const cut = (pts, t0, t1) => { const out = [along(pts, t0)], n = pts.length - 1; for (let i = Math.ceil(t0 * n + 1e-6); i < t1 * n; i++) out.push(pts[i]); out.push(along(pts, t1)); return out; };

// Shared by milk and potion: a falling stream that grows in and drains away.
function pour(K, e, dt, o) {
  const st = e.st, r = K.r;
  if (!st.path || e.moved || e.actor) { const [a, b, lift] = o.ends(); st.path = o.straight ? Array.from({ length: 9 }, (_, i) => mix(a, b, i / 8)) : arcPath(a, b, K.B.segs(16), lift); st.len = dist(a, b); }
  const fall = clamp(Math.sqrt(st.len / 12), 0.25, 0.9);
  st.head = Math.min(1, (st.head || 0) + dt / fall); if (!e.on) st.tail = Math.min(1, (st.tail || 0) + dt / fall);
  const t0 = st.tail || 0, t1 = st.head; if (t1 - t0 < 0.01) return null;
  const pts = cut(st.path, t0, t1), w = o.w * (e.on ? 1 : 0.5 + 0.5 * e.k);
  const prof = q => { const g = lerp(t0, t1, q); return w * (0.8 + 0.35 * g) * (1 + 0.06 * Math.sin(g * 20 - e.t * 15)); };
  if (o.body !== 0) {
    stream(K, pts, prof, o.c, (o.body ?? 0.95), o);
    if (!K.low) for (let j = 0; j < (o.strands ?? 2); j++) {
      const side = K.view(pts[0]).r, off = (j % 2 ? 1 : -1) * w * (0.7 + 0.2 * j);
      stream(K, pts.map((p, i) => add(p, side, off * (0.6 + i / pts.length))), q => prof(q) * 0.35, o.c, 0.7 * (o.body ?? 1), { ...o, seed: j * 0.37 + 0.2 });
    }
  }
  return { pts, end: st.path[st.path.length - 1], landed: t1 >= 1, w, at: t => along(st.path, lerp(t0, t1, t)) };
}

// ------------------------------------------------------------------ the table
const SHOW = palette(['#ff50b0', '#50a0ff', '#b060ff', '#ffc040', '#50ffb0', '#ff7040']);
const ownLights = K => /^(bal-court|arr-show)$/.test(K.fx.stageId);

export const EMITTER_FX = {
  // weather
  rain: {
    global: true,
    start(K, e) {
      const [wx, wz, ws] = wind(K), sl = 1 + ws;
      e.st.b = bounds(K, e, [20, 16, 20], { tall: 16 });
      field(K, e, 0.6, { tall: 16, window: [18, 12, 18], above: 1.5, vel: [wx * sl, -17, wz * sl], size: 0.013, stretch: 0.36, mode: 1, cell: C.streak, thick: 1.6, colorA: [0.62, 0.7, 0.82], colorB: [0.85, 0.9, 1], alpha: 0.5, lit: 0.5, add: 0.3, wobble: 0, max: 2400, core: 0.3, lift: 2 }, [20, 16, 20]);
      if (!K.low) field(K, e, 0.04, { tall: 16, window: [44, 24, 44], above: 3, vel: [wx * sl, -18, wz * sl], size: 0.035, stretch: 0.9, mode: 1, cell: C.streak, thick: 1.5, colorA: [0.6, 0.68, 0.8], alpha: 0.35, lit: 0.5, add: 0.3, wobble: 0, max: 1400 }, [20, 16, 20]);
    },
    tick(K, e, dt) {
      if (K.low) return;
      for (let i = 0, n = rate(K, e, 40, dt); i < n; i++) {
        const p = spot(K, e, e.st.b, 12), g = K.fx.floorAt(p[0], K.cam[1] + 2, p[2]); if (g === null) continue;
        K.ring([p[0], g + 0.03, p[2]], [0.8, 0.88, 1], 0.03, 0.22, 0.35, { n: UP, a: 0.35, lit: 0.7, add: 0.4, gain: 1 });
      }
    },
  },
  snow: ambient(0.4, K => { const [wx, wz] = wind(K); return { tall: 14, window: [20, 12, 20], above: 1.5, thick: 1.3, vel: [wx * 0.6, -1.3, wz * 0.6], size: 0.045, cell: C.dot, colorA: [1, 1, 1], colorB: [0.85, 0.92, 1], alpha: 0.9, lit: 0.6, add: 0.1, wobble: 0.5, max: 2000 }; }, [20, 14, 20]),
  blizzard: {
    global: true,
    start(K, e) {
      const [wx, wz] = wind(K), o = { tall: 14, window: [20, 12, 20], above: 1.5, thick: 1.3, colorA: [0.95, 0.97, 1], colorB: [0.8, 0.88, 1], lit: 0.6, add: 0.1 };
      field(K, e, 1.2, { ...o, window: [16, 10, 16], vel: [wx * 11, -3.5, wz * 11], size: 0.05, cell: C.dot, alpha: 1, wobble: 0.7, max: 2400 }, [20, 14, 20]);
      field(K, e, 0.5, { ...o, window: [16, 10, 16], vel: [wx * 14, -3, wz * 14], size: 0.02, stretch: 0.3, mode: 1, cell: C.streak, thick: 1.6, alpha: 0.6, wobble: 0.3, max: 1000 }, [20, 14, 20]);
      if (!K.low) field(K, e, 0.006, { ...o, window: [36, 12, 36], vel: [wx * 8, -1, wz * 8], size: 4, cell: C.mist, alpha: 0.3, wobble: 1, soft: 3, min: 8, max: 60, edge: 0.5, ground: -2 }, [20, 14, 20]);
    },
  },
  ash: ambient(0.05, () => [
    { window: [26, 14, 26], vel: [0.4, -0.6, 0.2], size: 0.05, cell: C.chip, mode: 2, spin: 2, colorA: [0.3, 0.28, 0.3], colorB: [0.6, 0.56, 0.55], alpha: 0.8, lit: 0.7, add: 0, wobble: 0.6, shaded: 1, max: 500 },
    { k: 0.15, window: [26, 14, 26], vel: [0.4, 0.3, 0.2], size: 0.07, cell: C.mote, colorA: [3, 1, 0.2], colorB: [3, 0.5, 0.1], twinkle: 0.8, wobble: 0.8, cycle: 0.2, max: 100 },
  ]),
  sand_blow: ambient(0.25, K => { const [wx, wz] = wind(K); const o = { window: [30, 3, 30], ground: -0.2, colorA: color('#d8b080'), colorB: color('#b88c60'), lit: 0.8, add: 0 }; return [
    { ...o, window: [22, 3, 22], vel: [wx * 9, 0.1, wz * 9], size: 0.03, stretch: 0.5, mode: 1, cell: C.streak, thick: 1.8, alpha: 0.7, wobble: 0.2, max: 800 },
    { ...o, k: 0.12, vel: [wx * 6, 0, wz * 6], size: 2, cell: C.mist, alpha: 0.3, wobble: 0.3, soft: 1.2, max: 50, min: 6, edge: 0.5 },
  ]; }, [30, 2, 30]),

  // ambience
  dust_motes: ambient(0.5, () => ({ window: [14, 8, 14], vel: [0.05, -0.02, 0.03], size: 0.022, cell: C.mote, colorA: [1.2, 1.1, 0.95], colorB: [1.2, 1.2, 1.2], alpha: 0.8, wobble: 0.35, twinkle: 0.5, sun: 1, max: 500, min: 30, ground: 0 }), [10, 4, 10]),
  pollen: ambient(0.07, K => { const [wx, wz] = wind(K); return { window: [24, 6, 24], vel: [wx * 0.5, 0.05, wz * 0.5], size: 0.04, cell: C.mote, colorA: [1.5, 1.4, 0.9], colorB: [1.4, 1.4, 1.3], alpha: 0.7, wobble: 0.6, twinkle: 0.4, sun: 0.7, max: 300, ground: 0 }; }, [24, 4, 24]),
  fireflies: ambient(0.06, () => ({ window: [28, 5, 28], vel: [0.1, 0.03, 0.05], size: 0.11, cell: C.mote, thick: 1.4, colorA: [2.6, 3.6, 0.6], colorB: [3.6, 2.8, 0.5], gain: 3.5, alpha: 1, wobble: 1, twinkle: 0.8, cycle: 0.12, core: 1.5, max: 220, min: 20, ground: 0.2 }), [20, 3, 20]),
  leaves_fall: ambient(0.06, K => { const [wx, wz] = wind(K); return { tall: 10, window: [22, 10, 22], above: 1, vel: [wx * 0.8, -1.1, wz * 0.8], size: 0.12, cell: C.leaf, cells: 2, mode: 2, spin: 2, colorA: color('#6a9a30'), colorB: color('#d08a28'), colorB2: c => mul(c, 0.6), lit: 0.8, add: 0, shaded: 1, core: 0.2, wobble: 0.9, max: 220, min: 24 }; }, [24, 10, 24]),
  petals_fall: ambient(0.15, K => { const [wx, wz] = wind(K); return { tall: 10, window: [18, 10, 18], above: 1, vel: [wx * 0.8, -0.9, wz * 0.8], size: 0.07, cell: C.petal, mode: 2, spin: 2, colorA: color('#ff9ac0'), colorB: color('#fff0f4'), lit: 0.6, add: 0, shaded: 1, core: 0.2, wobble: 0.9, max: 400, min: 40 }; }, [20, 10, 20]),
  // a number given for confetti is the reach of the shower
  confetti_rain: ambient(2.6, () => ({ tall: 12, wide: 2, window: [12, 7, 12], above: 0.8, ahead: 0.4, vel: [0.3, -1.8, 0.1], size: 0.05, cell: C.confetti, mode: 2, spin: 4, colorA: [1, 1, 1], rainbow: 1, lit: 0.3, add: 0, shaded: 0.5, core: 0.5, wobble: 0.5, max: 2200, min: 80, edge: 0.3 }), [20, 14, 20]),

  fog: {
    global: true, warm: 6,
    start(K, e) { e.st.b = bounds(K, e, [30, 2, 30]); },
    tick(K, e, dt) {
      // low, thin banks that keep clear of the lens
      const r = K.r, b = e.st.b, h = b ? Math.min(b.size[1], e.size && !e.box ? 2 : 99) : 2, sz = clamp(h * 0.7, 0.8, 5), c = e.c || [0.8, 0.84, 0.9];
      const area = b ? Math.min(b.size[0], 60) * Math.min(b.size[2], 60) : 2500, [wx, wz] = wind(K);
      for (let i = 0, n = rate(K, e, clamp(area / (sz * sz * 12) / 6, 0.5, 4), dt); i < n; i++) {
        const p = spot(K, e, b, 30), g = floorUnder(K, [p[0], b ? b.hi[1] : K.cam[1], p[2]], b ? b.lo[1] : K.cam[1] - 2);
        const near = smooth(sz * 2, sz * 6 + 4, Math.hypot(p[0] - K.cam[0], p[2] - K.cam[2])); if (near < 0.05) continue;
        const y = (b && Math.abs(g - b.lo[1]) > h + 4 ? b.lo[1] : g) + sz * r.range(0.2, 0.5);
        const s = K.puff([p[0], y, p[2]], [wx * 0.4, 0, wz * 0.4], c, sz * r.range(0.8, 1.3), r.range(6, 9), { cell: C.mist, a: 0.13 * near, from: 0.8, drag: 0, grav: 0, fin: 0.35, fout: 0.4, k: 0.1, soft: sz, wind: 0.1, spin: 0 });
        s.aspect = 2.6; s.rot = 0; s.spin = 0;
      }
    },
  },

  // fire
  fire: {
    warm: 1, set(K, e) { e.st.F = null; },
    tick(K, e, dt) {
      const R = rad(e, 0.8);
      // carried on a burning thing, the flames wrap around it
      if (e.moved) flames(K, e, dt, R, { smoke: 2.5, sink: 0.7, spread: 0.55, push: R * 0.5, tongues: 7, tall: 1.7 });
      else flames(K, e, dt, R, { smoke: K.fx.indoors && !e.c ? 0 : 2.5, sink: 0.25 });
    },
  },
  torch: { warm: 0.6, set(K, e) { e.st.F = null; }, tick(K, e, dt) { flames(K, e, dt, rad(e, 0.24), { tall: 1.8, tongues: 2, rate: 8, embers: 2, sink: 0.5, smoke: 1, wide: 0.75 }); } },
  candle: {
    tick(K, e) {
      const s = rad(e, 1), c = e.c ? vivid(e.c) : [1, 0.65, 0.25], f = flick(e.t * 0.7, e.st.seed ??= K.r() * 9), h = 0.045 * s * (0.9 + 0.2 * f) * e.k;
      K.now(C.candle, e.p, c, h, e.k, { style: FIRE, add: 0.8, gain: 3, upright: 0.7, t: 0.05 });
      K.now(C.glow, up(e.p, h * 0.6), c, 0.22 * s, 0.4 * e.k * (0.8 + 0.3 * f), { gain: 1.4 });
    },
  },
  embers: {
    warm: 1.5, reach: e => rad(e, 1),
    start(K, e) {
      if (e.box || e.size > 3 || (!e.base && !e.actor)) {
        e.st.field = true;
        field(K, e, e.o.fixed ? 0.03 : 2, { window: [36, 20, 36], vel: [0.4, 1.8, 0.2], size: e.box ? 0.07 : 0.07, cell: C.mote, colorA: [4, 1.3, 0.25], colorB: [4, 2.2, 0.5], gain: 4, wobble: 1, twinkle: 0.7, cycle: 0.25, max: 500, core: 1 }, [16, 10, 16]);
      }
    },
    tick(K, e, dt) {
      if (e.st.field) return;
      const r = K.r, R = rad(e, 0.6), F = e.st.F ||= fireOf(e.c);
      K.now(C.glow, up(e.p, 0.1), F.hot, R * 1.3, (0.3 + 0.2 * flick(e.t * 0.3)) * e.k, { gain: 1.5 });
      for (let i = 0, n = rate(K, e, 10, dt); i < n; i++) K.mote(add(e.p, r.disc(R * 0.6)), [r.sym(0.3), r.range(0.8, 2), r.sym(0.3)], F.spark, r.range(0.015, 0.03), r.range(1, 2.2), { drag: 0.4, grav: -0.3, turb: 0.6, twinkle: 10, to: F.cool, gain: 3 });
    },
  },
  sparks: {
    tick(K, e, dt) {
      const r = K.r, s = rad(e, 1), c = e.c || color('#ffb050'), on = Math.sin(e.t * 5) + Math.sin(e.t * 13.7) > -0.3;
      if (!on) return;
      K.now(C.glow, e.p, c, 0.25 * s, 0.8 * e.k, { gain: 3 }); K.now(C.glint, e.p, pale(c, 0.5), 0.2 * s, e.k, { gain: 3, rot: e.t * 20 });
      for (let i = 0, n = rate(K, e, 45, dt); i < n; i++) K.spark(e.p, mul(r.cone(e.dir ? norm(e.dir) : UP, 1.2), r.range(2, 5) * s), pale(c, 0.3), 0.015 * s, r.range(0.3, 0.8), { grav: 9, drag: 1, floor: e.floor, to: color('#ff4010'), str: 0.03 });
    },
  },
  lava_bubbles: {
    warm: 1, reach: e => rad(e, 5),
    start(K, e) { e.st.b = bounds(K, e, [10, 1, 10]); },
    tick(K, e, dt) {
      const r = K.r, F = e.st.F ||= fireOf(e.c), b = e.st.b, area = b ? b.size[0] * b.size[2] : 400, k = clamp(Math.sqrt(area) / 12, 0.5, 2.5);
      for (let i = 0, n = rate(K, e, clamp(area / 80, 1.5, 10), dt); i < n; i++) {
        const q = spot(K, e, b, 40), p = [q[0], e.p[1] + 0.05, q[2]], sz = r.range(0.3, 0.9) * k, life = r.range(0.6, 1.2);
        const d = K.glow(p, F.hot, sz * 0.2, life, { cell: C.dot, to: sz, grow: 1, gain: 2.5, fin: 0.3, fout: 0.05, add: 0.6, push: 0 }); d.mode = UPRIGHT; d.str = 0.2; d.aspect = 1.3;
        d.onEnd = () => {
          K.ring(up(p, 0.05), F.hot, sz * 0.6, sz * 3, 0.8, { n: UP, gain: 2.5, a: 0.8 });
          for (let j = 0; j < 5; j++) K.spark(up(p, sz * 0.3), mul(r.cone(UP, 0.6), r.range(3, 7) * k), F.spark, 0.06 * k, r.range(0.6, 1.1), { grav: 9, drag: 0.5, to: F.cool, str: 0.04, gain: 3 });
          K.glow(up(p, sz * 0.5), F.hot, sz * 2.5, 0.5, { a: 0.5, gain: 2 });
          if (r() < 0.3) K.puff(up(p, sz), [0, 2, 0], mix(F.smoke, F.cool, 0.4), sz * 3, 3, { a: 0.3, to: F.smoke, grav: -0.5, drag: 0.5 });
        };
      }
    },
  },
  heat_haze: {
    warm: 1,
    tick(K, e, dt) {
      const r = K.r, R = rad(e, 1), c = e.c || [1, 0.8, 0.6];
      for (let i = 0, n = rate(K, e, 8, dt); i < n; i++) { const s = K.puff(add(e.p, r.disc(R * 0.6)), [0, 1.5, 0], c, R * 0.5, 1.4, { cell: C.wisp, a: 0.1, lit: 0, add: 1, gain: 1.5, drag: 0.2, grav: -0.5, fin: 0.4, turb: 0.4 }); s.aspect = 0.6; }
    },
  },

  // smoke and steam
  smoke: { warm: 4, reach: e => rad(e, 1) * 4, tick(K, e, dt) { const R = rad(e, 0.8), c = e.c || color('#5a5654'); plume(K, e, dt, R, [c, mul(c, 0.8)], { rate: 6, speed: 1.6, grow: 1.8, life: 5, a: 0.55, spread: 0.5, lit: e.c ? 0.7 : 1 }); } },
  chimney: { warm: 6, reach: () => 8, tick(K, e, dt) { const R = rad(e, 0.7), c = e.c || color('#b8b4b0'); plume(K, e, dt, R, e.c ? [e.c, pale(e.c, 0.3), hue(e.c, 0.06)] : [c, mul(c, 0.85)], { rate: 4, speed: 1.5, grow: 2.6, life: 7, a: e.c ? 0.6 : 0.45, from: 0.2, spread: 0.15, wind: 1.6, drag: 0.25, grav: -0.25, lit: e.c ? 0.6 : 1, to: e.c ? pale(e.c, 0.5) : undefined }); } },
  steam: {
    warm: 2.5, fade: 0.15, reach: e => rad(e, 1) * 3,
    tick(K, e, dt) {
      const R = rad(e, 1), c = e.c || [0.95, 0.96, 1];
      // a source switched on by the scene is a hard jet; a fixture idles
      if (e.o.fixed) plume(K, e, dt, R * 0.7, c, { rate: 5, speed: 2.2, grow: 1.8, life: 3.2, a: 0.35, drag: 0.6, grav: -0.6, wind: 0.6, lit: 0.9 });
      else {
        plume(K, e, dt, Math.min(R, 3) * 0.45, c, { rate: 40, speed: 9, grow: 1.3, life: 0.9, a: 0.6, drag: 2.2, grav: -1, cone: 0.12, from: 0.15, spread: 0.3, wind: 0.2, fin: 0.05, lit: 0.85 });
      }
    },
  },
  stink_cloud: {
    warm: 2, anchor: b => b.mid(),
    tick(K, e, dt) {
      const r = K.r, R = e.actor ? e.body.h * 0.4 * e.scale : rad(e, 1), c = e.c || color('#9ab83a');
      for (let i = 0, n = rate(K, e, 5, dt); i < n; i++) K.puff(add(e.p, r.dir(), R * 0.6 * r()), [0, 0.3 * R, 0], r() < 0.5 ? c : mul(c, 0.75), R * 0.8, 2.5, { a: 0.3, drag: 0.5, grav: -0.1, fin: 0.3, lit: 0.8 });
      if (rate(K, e, 2.5, dt, 'w')) { const q = K.shape(C.stink, add(e.p, r.disc(R * 0.6)), [0, 0.6 * R, 0], pale(c, 0.15), 0.4 * R, 1.6, { lit: 0.5, a: 0.6, fin: 0.3, fout: 0.5 }); q.mode = UPRIGHT; q.str = 0.8; }
      for (let i = 0; i < 4; i++) fly(K, up(e.p, R * 0.4), R * 0.6, 0.04, e.t, i * 2.7, e.k);
    },
  },

  // water
  drip: {
    start(K, e) { const R = rad(e, 1); e.st.pts = Array.from({ length: clamp(Math.round(R * 1.5), 1, 6) }, () => { const q = add(e.p, K.r.disc(R)); return { p: q, g: floorUnder(K, q, q[1] - 4), next: K.r() * 1.5, gap: K.r.range(0.8, 2.2) }; }); },
    tick(K, e, dt) {
      for (const d of e.st.pts) {
        if ((d.next -= dt * e.rate) > 0) continue; d.next = d.gap * K.r.range(0.7, 1.3);
        const c = e.c || pale(WATER, 0.3), s = K.drop(d.p, [0, -0.5, 0], c, 0.035, 4, { floor: d.g, drag: 0, lit: 0.5, gain: 1.3, str: 0.02 });
        s.onEnd = () => { const g = [d.p[0], d.g + 0.03, d.p[2]]; K.ring(g, c, 0.03, 0.35, 0.7, { n: UP, cell: C.ripple, a: 0.5, lit: 0.6, add: 0.4, gain: 1 }); for (let i = 0; i < 3; i++) K.drop(g, mul(K.r.cone(UP, 0.8), 1.5), c, 0.012, 0.4, { floor: d.g }); };
      }
    },
  },
  waterfall: {
    warm: 3, reach: e => (e.box ? Math.max(...e.box) : 10),
    start(K, e) {
      const [w, h, d] = e.box ? e.extent() : [rad(e, 3) * 2, Math.max(4, e.p[1] - e.floor), 1];
      // a fixture marks falls the set already draws: add only spray. Its sheet faces along the box's long side.
      const own = !!e.o.fixed && !!e.box, foot = e.box ? up(e.p, -h / 2) : [e.p[0], e.p[1] - h, e.p[2]];
      let face = e.dir ? norm([e.dir[0], 0, e.dir[2]]) : own ? [1, 0, 0] : K.view(e.p).f;
      if (own) { const g = K.fx.floorAt(foot[0] + 8, e.p[1], foot[2]); if (g !== null && g < foot[1] + 10) foot[1] = Math.min(foot[1], g); }
      Object.assign(e.st, { w, h, own, foot, face, side: [face[2], 0, -face[0]] });
    },
    tick(K, e, dt) {
      const r = K.r, { w, h, own, foot, face, side } = e.st, c = e.c || [0.85, 0.93, 1], k = clamp(w / 6, 0.5, 6);
      if (!own) for (let i = 0; i < 3; i++) {
        const o = add(e.p, side, (i - 1) * w * 0.3), pts = arcPath(o, add(add(foot, side, (i - 1) * w * 0.3), face, h * 0.12), 10);
        stream(K, pts, w * 0.3, c, 0.6 * e.k, { seed: i * 0.3, tile: 0.3, lit: 0.8, tail: true });
      }
      const out = own ? h * 0.1 : h * 0.12;
      for (let i = 0, n = rate(K, e, 7, dt); i < n; i++) {
        const p = add(add(up(foot, k), side, r.sym(w * 0.6)), face, out + r() * k * 2);
        K.puff(p, add(mul(face, r.range(1, 3) * Math.sqrt(k)), [0, r.range(1, 3) * Math.sqrt(k), 0]), c, r.range(1.5, 3) * k, r.range(3, 5), { cell: i % 2 ? C.mist : C.smoke1, a: 0.3, drag: 0.4, grav: -0.2, fin: 0.25, k: 0.3, from: 0.4 });
      }
      if (!own || e.dist < 80) for (let i = 0, n = rate(K, e, 20, dt, 'd'); i < n; i++) K.drop(add(add(foot, side, r.sym(w / 2)), face, out), add(mul(r.cone(UP, 0.7), r.range(3, 7) * Math.sqrt(k)), face, 2), c, 0.05 * k, 1.5, { floor: foot[1] });
    },
  },
  sea_spray: {
    warm: 2, reach: e => rad(e, 10),
    start(K, e) { e.st.b = bounds(K, e, [30, 2, 4]); },
    tick(K, e, dt) {
      const r = K.r, b = e.st.b, c = e.c || [0.9, 0.96, 1], surge = 0.5 + 0.5 * Math.sin(e.t * 0.9);
      for (let i = 0, n = rate(K, e, 3 + 8 * surge, dt); i < n; i++) {
        const p = spot(K, e, b, 30); p[1] = floorUnder(K, [p[0], e.p[1] + 2, p[2]], e.p[1]) + 0.2;
        K.puff(p, [r.sym(0.5), r.range(0.6, 1.4), r.sym(0.5)], c, r.range(0.8, 1.6), r.range(1.5, 2.5), { cell: C.mist, a: 0.22, drag: 1, grav: 0, fin: 0.3, k: 0.3, wind: 1 });
        if (surge > 0.6) for (let j = 0; j < 4; j++) K.drop(p, mul(r.cone(UP, 0.6), r.range(1.5, 3.5)), c, r.range(0.015, 0.03), 1, { floor: p[1] - 0.2, a: 0.8 });
      }
    },
  },

  // potions and milk
  cauldron: {
    warm: 2.5, set(K, e) { e.st.tn = null; },
    tick(K, e, dt) {
      const r = K.r, R = rad(e, 0.8), c = vivid(e.c || color('#70ff60')), tn = e.st.tn ||= tints(c), k = Math.sqrt(R), inner = R * 0.7;
      const top = [e.p[0], Math.max(e.p[1], e.floor < e.p[1] + 0.6 ? e.floor : e.p[1]) + 0.05, e.p[2]];
      K.now(C.glow, up(top, 0.1), c, R * 1.25, 0.4 * e.k * (0.85 + 0.15 * Math.sin(e.t * 2)), { n: UP, gain: 1.5 });
      K.now(C.glow, up(top, 0.5 * k), c, R * 1.5, 0.18 * e.k, { gain: 1.3, soft: R * 0.5 });
      for (let i = 0, n = rate(K, e, 3 + R * 1.5, dt); i < n; i++)
        K.puff(add(up(top, 0.2 * k), r.disc(inner)), [r.sym(0.2), r.range(0.7, 1.3) * k, r.sym(0.2)], mix(r.pick(tn), WHITE, 0.15), R * r.range(0.45, 0.7), r.range(2.2, 3.4), { a: 0.3, lit: 0.3, add: 0.45, gain: 1.4, to: mul(tn[1], 0.6), drag: 0.3, grav: -0.2, fin: 0.25, from: 0.4, turb: 0.3, wind: 0.2 }).around(top, 0.8);
      for (let i = 0, n = rate(K, e, 4 + R * 3, dt, 'b'); i < n; i++) {
        const p = add(top, r.disc(inner)), sz = r.range(0.05, 0.14) * k;
        const b = K.shape(C.dot, p, [0, 0, 0], pale(c, 0.3), sz * 0.3, r.range(0.3, 0.7), { to: sz, lit: 0, gain: 1.8, add: 0.5, k: 1, fout: 0.05, fin: 0.2 });
        b.onEnd = () => { K.ring(up(p, 0.02), pale(c, 0.4), sz, sz * 3, 0.4, { n: UP, gain: 1.8, a: 0.7 }); if (r() < 0.5) K.drop(p, mul(r.cone(UP, 0.5), 2 * k), pale(c, 0.3), sz * 0.3, 0.6, { lit: 0, gain: 1.8, add: 0.4, floor: p[1] - 0.05 }); };
      }
      for (let i = 0, n = rate(K, e, 6 + R * 3, dt, 'm'); i < n; i++) { const star = r() < 0.2; K.mote(add(top, r.disc(inner)), [0, r.range(0.6, 1.6) * k, 0], r.pick(tn), (star ? 0.09 : 0.035) * k, r.range(1, 2), { cell: star ? C.glint : C.mote, drag: 0.3, twinkle: 10, turb: 0.3 }); }
    },
  },
  potion_flow: {
    linger: true, fade: 0.8, reach: () => 10,
    start(K, e) {
      const st = e.st, R = rad(e, 1.5); st.R = R; st.c = vivid(e.c || color('#c040ff')); st.tn = tints(st.c);
      // spill toward a pool the scene is spreading, or away from the vessel it leaves
      const pool = K.fx.near(e.p, 15, t => /flood|pool|spill|puddle/.test(t.kind || ''));
      const pot = K.fx.near(e.p, 12, t => /cauldron|vat|pot|tank|barrel/.test(t.kind || ''));
      let d = e.dir ? norm([e.dir[0], 0, e.dir[2]]) : pool ? norm([pool.pos[0] - e.p[0], 0, pool.pos[2] - e.p[2]]) : pot ? norm([e.p[0] - pot.pos[0], 0, e.p[2] - pot.pos[2]]) : K.view(e.p).f;
      let to = e.to;
      if (!to) {
        const reachOut = pool ? clamp(Math.hypot(pool.pos[0] - e.p[0], pool.pos[2] - e.p[2]), 1, 8) : 1 + R * 0.6;
        const q = add(e.p, d, reachOut), g = pool ? pool.pos[1] : floorUnder(K, q, e.floor);
        to = [q[0], Math.min(g, e.p[1]), q[2]];
      }
      // a vessel that models its own pour: dress that one instead of drawing another
      const own = !e.to && K.fx.partPoints(pot, 'pour');
      if (own) {
        const avg = l => mul(l.reduce((s, p) => add(s, p), [0, 0, 0]), 1 / l.length), q = Math.max(1, own.length >> 3);
        st.own = own; st.from = avg(own.slice(0, q)); to = avg(own.slice(-q)); to[1] = Math.max(to[1], pool ? pool.pos[1] : 0);
        d = norm([to[0] - st.from[0], 0, to[2] - st.from[2]]);
      }
      Object.assign(st, { to, d, pool, side: [d[2], 0, -d[0]] });
    },
    tick(K, e, dt) {
      const r = K.r, st = e.st, { c, tn, R } = st, w = R * 0.35;
      const P = pour(K, e, dt, { ends: () => [st.from || e.p, st.to, 0.4], w, c, lit: 0.25, gain: 1.3, add: 0.2, tile: 0.4, strands: 3, body: st.own ? 0 : 0.95 });
      if (!P) return;
      if (st.own) P.at = () => r.pick(st.own);
      else K.B.strip(P.pts, w * 1.8, 0.3, { color: c, gain: 1.3, style: WISP, k: -3, tile: 0.3 });
      for (let i = 0, n = K.rate(st, 50, dt, 'n_g'); i < n; i++) K.mote(add(P.at(r()), r.dir(), w), mul(r.dir(), 1), r.pick(tn), r.range(0.04, 0.1), 0.8, { twinkle: 12, grav: 1 });
      for (let i = 0, n = K.rate(st, st.own ? 24 : 40, dt, 'n_d'); i < n; i++) K.drop(add(P.at(r() * 0.6), st.side, r.sym(w * 0.6)), add(mul(st.d, r.range(0.5, 2.5)), [r.sym(1.2), -r.range(1, 4), r.sym(1.2)]), r.pick(tn), r.range(0.05, 0.11), 1.5, { lit: 0.1, gain: 1.6, add: 0.3, floor: st.to[1], str: 0.012 });
      if (K.rate(st, 6, dt, 'n_w')) K.puff(P.at(r()), [r.sym(0.5), 1, r.sym(0.5)], r.pick(tn), w, 1.4, { a: 0.25, lit: 0.2, add: 0.6, gain: 1.4, drag: 1, grav: -0.5, cell: C.mist });
      if (!P.landed) return;
      const g = up(P.end, 0.1);
      K.now(C.glow, up(g, 0.5), c, R * 1.5, 0.5 * e.k, { gain: 1.5 });
      for (let i = 0, n = K.rate(st, 60, dt, 'n_s'); i < n; i++) K.drop(add(g, r.disc(w)), mul(r.cone(norm(add(st.d, UP, 1.2)), 1), r.range(3, 8)), r.pick(tn), r.range(0.06, 0.14), 1.3, { lit: 0.1, gain: 1.6, add: 0.3, floor: st.to[1], str: 0.015 });
      for (let i = 0, n = K.rate(st, 10, dt, 'n_v'); i < n; i++) K.puff(add(up(g, 0.3), r.disc(R * 0.6)), add(mul(st.d, 2), [r.sym(2), 1, r.sym(2)]), r.pick(tn), R * 0.5, 2, { a: 0.35, lit: 0.3, add: 0.5, gain: 1.5, drag: 1, grav: -0.4 });
      if (K.rate(st, 3, dt, 'n_r')) K.ring(g, c, w, R * 1.3, 0.9, { n: UP, cell: C.shock, gain: 2, a: 0.8 });
      // the spill creeping over the floor
      st.spread = Math.min(1, (st.spread || 0) + dt / 3);
      const ctr = st.pool ? st.pool.pos : add(g, st.d, R * st.spread), ext = st.pool ? Math.max(1, (st.pool.scale || 1) * (st.pool.size3?.[0] || 1)) : R * (0.5 + 1.5 * st.spread);
      if (!st.pool) K.now(C.puddle, [ctr[0], st.to[1] + 0.05, ctr[2]], c, ext, 0.85 * e.k, { n: UP, style: MARK, add: 0.3, lit: 0.2, gain: 1.4 });
      for (let i = 0, n = K.rate(st, 14, dt, 'n_f'); i < n; i++) {
        const a = r() * TAU, o = [Math.cos(a), 0, Math.sin(a)], q = [ctr[0] + o[0] * ext * 0.9, st.to[1] + 0.3, ctr[2] + o[2] * ext * 0.9];
        K.puff(q, [o[0] * 2, 0.6, o[2] * 2], r.pick(tn), Math.min(1.2, R * 0.5), 1.6, { a: 0.3, lit: 0.3, add: 0.5, gain: 1.5, drag: 1 });
        K.bubble(q, [o[0], 1, o[2]], c, r.range(0.06, 0.16) * Math.min(1.3, R * 0.5), 1, { gain: 1.5 });
      }
    },
  },
  milk_pour: {
    linger: true, fade: 0.6, reach: () => 10,
    start(K, e) {
      const st = e.st; st.R = rad(e, 1); st.c = e.c || MILK;
      // keep company with a column the scene draws itself
      const twin = K.fx.near(e.p, 20, t => /milkfall/.test(t.kind || ''));
      let a = e.p, b = e.to, lift = 0;
      if (twin) {
        const h = twin.size3?.[1] || 10, rx = twin.rot?.[0] || 0, yaw = twin.rot?.[1] || 0, ax = [Math.sin(rx) * Math.sin(yaw), Math.cos(rx), Math.sin(rx) * Math.cos(yaw)];
        b = [...twin.pos]; a = add(b, ax, h * 0.95); st.twin = true; lift = 0.8;
      } else if (!b) {
        // pour clear of the lip it leaves
        const big = st.R >= 3, out = e.dir ? norm([e.dir[0], 0, e.dir[2]]) : [0, 0, 1], g0 = floorUnder(K, add(a, out, 0.5), a[1] - 20), drop = Math.max(1, a[1] - g0);
        // smaller spills run down whatever slope they were tipped onto
        const q = add(a, out, big ? st.R * 0.9 : Math.min(drop * 0.2, 5)), g = floorUnder(K, q, g0);
        b = [q[0], Math.min(g, a[1] - 1), q[2]]; lift = big ? 1 : 0.2; st.slide = !big;
      } else lift = dist(a, b) * 0.15;
      Object.assign(st, { a, b, lift });
    },
    tick(K, e, dt) {
      const r = K.r, st = e.st, c = st.c, R = st.R, w = R * (st.twin ? 0.3 : 0.38), k = Math.sqrt(R);
      const P = pour(K, e, dt, { ends: () => [e.moved ? e.p : st.a, e.to && !st.twin ? e.to : st.b, st.lift], w, c, lit: 0.7, gain: 1.25, tile: 0.6 / k, strands: 3, body: st.twin ? 0.55 : 0.97, straight: st.slide });
      if (!P) return;
      for (let i = 0, n = K.rate(st, 30 * Math.min(k, 2), dt, 'n_d'); i < n; i++) K.drop(add(P.at(r()), r.dir(), w * 1.1), [r.sym(2) * k, -r.range(2, 8) * k, r.sym(2) * k], c, r.range(0.04, 0.1) * R, 1, { lit: 0.75, gain: 1.2, k: 0.5 });
      for (let i = 0, n = K.rate(st, 8, dt, 'n_v'); i < n; i++) K.puff(add(P.at(r()), r.dir(), w), [r.sym(1), 1.5 * k, r.sym(1)], c, R * 0.6, 1.5, { a: 0.3, grav: -1, drag: 1, lit: 0.8 });
      if (!P.landed) return;
      const g = P.end;
      for (let i = 0, n = K.rate(st, 60, dt, 'n_s'); i < n; i++) K.drop(add(g, r.disc(w)), mul(r.cone(UP, 1.2), r.range(3, 8) * k), c, r.range(0.04, 0.1) * R, 1.2, { lit: 0.75, gain: 1.2, k: 0.5, floor: g[1] - (st.twin ? 15 : 0) });
      for (let i = 0, n = K.rate(st, 16, dt, 'n_f'); i < n; i++) K.shape(C.foam, add(g, r.disc(w)), mul(r.cone(UP, 1.4), r.range(1.5, 4) * k), c, r.range(0.15, 0.3) * R, r.range(0.7, 1.3), { lit: 0.8, gain: 1.15, drag: 2, grav: 3, pop: 0.15, rot: r() * 6, spin: r.sym(2) });
      for (let i = 0, n = K.rate(st, 10, dt, 'n_m'); i < n; i++) K.puff(add(up(g, w * 0.5), r.disc(w)), [r.sym(3) * k, r.range(1, 3) * k, r.sym(3) * k], c, R * 0.8, 1.8, { a: 0.45, drag: 1.2, grav: -0.8, lit: 0.8 });
    },
  },

  // magic
  sparkles: {
    anchor: b => b.mid(), reach: e => rad(e, 1),
    start(K, e) {
      if (!e.actor && (e.box || e.size >= 4)) {
        e.st.field = true; const c = vivid(e.c || color('#ffb0f0'));
        field(K, e, 0.25, { window: [20, 10, 20], vel: [0.05, 0.15, 0.03], size: 0.09, cell: C.mote, colorA: mul(c, 2.5), colorB: mul(pale(c, 0.5), 2.5), gain: 2.5, twinkle: 1, cycle: 0.4, wobble: 0.4, max: 400 }, [8, 4, 8]);
        field(K, e, 0.08, { window: [20, 10, 20], vel: [0, 0.1, 0], size: 0.22, cell: C.glint, colorA: mul(pale(c, 0.4), 2.5), gain: 2.5, twinkle: 1, cycle: 0.6, wobble: 0.2, spin: 1, max: 120, core: 1 }, [8, 4, 8]);
      }
    },
    tick(K, e, dt) {
      if (e.st.field) return;
      const r = K.r, tn = e.st.tn ||= tints(e.c || color('#ffd890')), R = e.actor ? e.body.r * 1.3 : rad(e, 0.6), k = clamp(R / 0.6, 0.5, 2.5);
      const at = () => (e.actor ? e.body.any(r, 1.3) : add(e.p, r.dir(), R * Math.cbrt(r())));
      for (let i = 0, n = rate(K, e, 7, dt); i < n; i++) K.glint(at(), r.pick(tn), r.range(0.12, 0.24) * k, r.range(0.4, 0.8), { push: 0.05 });
      for (let i = 0, n = rate(K, e, 14, dt, 'm'); i < n; i++) K.mote(at(), [0, r.range(0.1, 0.5) * k, 0], r.pick(tn), 0.03 * k, r.range(0.8, 1.5), { twinkle: 12, drag: 0.5 });
      if (!e.actor) K.now(C.glow, e.p, tn[0], R * 1.3, 0.25 * e.k, { gain: 1.2 });
    },
  },
  magic_aura: {
    anchor: b => b.feet(), fade: 0.5, reach: e => rad(e, 1) * 2, set(K, e) { e.st.tn = null; },
    start(K, e) {
      if (e.actor || e.size) return;
      // hung on a mirror or other furnishing, it only shimmers
      e.st.gentle = !!K.fx.near(e.p, 2.5, t => t.visible !== false && /mirror|orb|crystal|lamp/.test(t.kind || t.model || ''));
      // left where a bolt just struck, it holds that bolt in the air
      const L = K.fx.lastBeam;
      if (!e.st.gentle && L && K.fx.time - L.t < 12 && dist(L.to, e.p) < 3 && L.wand?.shown) e.st.wand = L.wand;
      else if (!e.st.gentle && !e.o.fixed) {
        // or an airborne caster nearby is pouring power into it
        const w = K.fx.near(e.p, 16, t => t.visible !== false && t.held && Object.values(t.held).some(h => /wand/.test(h)) && t.pos[1] - floorUnder(K, t.pos, t.pos[1]) > 1.5, 'actors');
        if (w) e.st.wand = K.fx.body(w);
      }
      if (!e.st.gentle) e.k = Math.max(e.k, 0.6);
    },
    tick(K, e, dt) {
      const r = K.r, b = e.body && e.actor ? e.body : null, tn = e.st.tn ||= tints(e.c || MAGIC).map((c, i) => (i < 3 ? even(c) : c)), k = e.k;
      let base, H, W, mid;
      if (b) { base = e.p; H = b.h; W = (b.quad ? b.length * 0.6 : Math.max(b.girth * 1.5, H * 0.26)) * Math.sqrt(e.scale); mid = b.mid(); }
      else { const R = rad(e, 0.8); W = R; H = Math.max(R * 1.6, 1); mid = e.p; base = e.p[1] - e.floor < R * 1.5 + 0.5 ? [e.p[0], e.floor, e.p[2]] : up(e.p, -H / 2); if (e.size >= 3) H = R * 1.2; }
      const s = clamp(Math.max(W / 0.6, 0.4), 0.4, 8), z = Math.sqrt(s), pulse = 0.85 + 0.15 * Math.sin(e.t * 3);
      const live = e.st.live ||= [...base]; live[0] = base[0]; live[1] = base[1]; live[2] = base[2];
      const grounded = b ? base[1] - floorUnder(K, base, -1e9) < 0.4 : base[1] - e.floor < 0.3;
      if (e.st.gentle) {
        K.now(C.glow, mid, tn[0], W * 2.4, 0.3 * k * pulse, { gain: 1.2, push: -0.3 });
        for (let i = 0, n = rate(K, e, 14, dt); i < n; i++) { const star = r() < 0.2; K.mote(add(mid, r.dir(), W * r.range(1, 1.8)), [0, r.range(0.1, 0.4), 0], r.pick(tn), star ? 0.08 : 0.03, r.range(0.8, 1.6), { cell: star ? C.glint : C.mote, drag: 0.5, twinkle: 10 }); }
        return;
      }
      if (b) {
        const far = K.legible(mid, b.k, 2.2), fierce = e.scale >= 1.5, room = clamp(K.room(mid) / (H * 0.8), 0.4, 1);
        K.now(C.glow, mid, tn[0], Math.max(W * 2, H * 0.9) * (fierce ? 1.3 : 1), (fierce ? 0.55 : 0.35) * k * pulse, { gain: 1.4, push: -W * 0.4, k: 0.1 });
        // glitter clinging to the body and lifting off it
        for (let i = 0, n = rate(K, e, 120, dt, 'bd'); i < n; i++) {
          const star = r() < 0.08;
          K.mote(b.skin(r, H * 0.03), [r.sym(0.15) * z, r.range(0.2, 0.8) * z, r.sym(0.15) * z], r() < 0.5 ? tn[3] : r.pick(tn), (star ? 0.1 : 0.04) * z * far * r.range(0.6, 1.5), r.range(0.5, 1.2), { drag: 0.5, twinkle: 14, gain: 3.2, cell: star ? C.glint : C.mote }).around([0, 0, 0], 1.2, 0, live);
        }
        for (let i = 0, n = rate(K, e, 16, dt, 'cl'); i < n; i++) K.dust(b.skin(r, H * 0.06), [0, 0.4 * z, 0], r() < 0.6 ? tn[0] : tn[3], 0.32 * z * Math.sqrt(far), 1, { drag: 0.5, grav: 0, gain: 3.6, fine: 0.1 }).around([0, 0, 0], 1.5, 0, live);
        for (let i = 0, n = rate(K, e, fierce ? 10 : 5, dt, 'mi'); i < n; i++) K.puff(b.skin(r, H * 0.05), [0, 0.7 * z, 0], tn[0], 0.4 * z * (fierce ? 1.4 : 1), 0.9, { cell: C.mist, lit: 0, add: 1, gain: 1.2, a: (fierce ? 0.45 : 0.3) * room, drag: 0.5, grav: 0, fin: 0.3, wind: 0, k: 0.3 }).around([0, 0, 0], 2, 0, live);
        K.helix(up(base, grounded ? 0 : -H * 0.3), W * 0.95, H * (grounded ? 1.3 : 1.6), e.t, { tints: tn, arms: K.low ? 2 : 3, width: 0.3 * z, a: 0.8 * k, style: GLITTER, k: 1.5, gain: 2.4, speed: 0.4, spin: 2.2, turns: 1.1, span: 0.7, tile: 1.3 / z, profile: q => (grounded ? 0.8 + 0.4 * q : 0.4 + 0.8 * Math.sin(Math.PI * q)) });
        if (fierce && !K.low) {
          // power crackling off an angry caster
          const sd = Math.floor(e.t * 8);
          for (let i = 0; i < 2; i++) { const a = sd * 2.4 + i * 3, o = [Math.cos(a), Math.sin(a * 1.7) * 0.8, Math.sin(a)]; K.B.strip(K.jag(add(mid, o, W * 0.5), add(mid, o, W * 1.7), 6, 0.2, sd + i), q => 0.05 * z * (1 - q), 0.7 * k, { color: tn[0], gain: 2.4, style: BOLT }); }
        }
      } else {
        K.now(C.glow, mid, tn[0], Math.max(W * 1.8, H * 0.8), 0.45 * k * pulse, { gain: 1.3 });
        if (!e.size) {
          // a hovering knot of power
          const w = e.st.wand;
          if (w?.shown) beam(K, w.tip(), mid, tn, 0.12 * (0.6 + 0.4 * k), e.t * 0.5, 0.85 * k, { strands: 1 });
          K.now(C.halo, mid, tn[3], W * 0.8 * pulse, 0.9 * k, { gain: 2.5 });
          K.now(C.swirl, mid, tn[1], W * 1.3, 0.7 * k, { gain: 1.8, rot: e.t * 4 });
          K.now(C.glint6, mid, tn[3], W * 1.4, 0.8 * k, { gain: 2.5, rot: -e.t });
          if (!K.low) { const sd = Math.floor(e.t * 10); for (let i = 0; i < 2; i++) { const a = sd * 2.4 + i * 3; K.B.strip(K.jag(mid, add(mid, [Math.cos(a), Math.sin(a * 1.7) * 0.7, Math.sin(a)], W * 1.3), 6, 0.2, sd + i), q => 0.06 * s * (1 - q), k, { color: tn[0], gain: 2.5, style: BOLT }); } }
        } else {
          K.helix(base, W * 1.05, H * 1.15, e.t, { tints: tn, arms: 2, width: 0.025 * z * Math.sqrt(z), a: 0.5 * k, gain: 2.2, speed: 0.5, spin: 2.5, turns: 1, span: 0.5, profile: q => 1 - 0.3 * q });
          K.helix(base, W, H * 1.1, e.t * 0.7, { tints: tn, arms: K.low ? 2 : 4, width: 0.35 * z * Math.sqrt(z), a: 0.9 * k, style: GLITTER, k: 1.5, gain: 2.4, speed: 0.35, spin: -1.5, turns: 0.8, tile: 1.2 / z });
        }
      }
      if (grounded) {
        const q = (e.size >= 3 ? 0.5 : 1) * (b ? 0.7 : 1);
        K.now(C.swirl, up(base, 0.05), tn[0], W * 1.9, 0.5 * k * pulse * q, { n: UP, rot: e.t * 1.5, gain: 1.6 });
        K.now(C.glow, up(base, 0.04), tn[0], W * 2.2, 0.3 * k * q, { n: UP, gain: 1.2 });
      }
      for (let i = 0, n = rate(K, e, (b ? 16 : 40) * Math.min(z, 2.5), dt); i < n; i++) {
        const a = r() * TAU, w = W * r.range(0.5, 1.3), star = r() < 0.15;
        K.mote([base[0] + Math.cos(a) * w, base[1] + r() * H * 0.8, base[2] + Math.sin(a) * w], [0, r.range(0.5, 1.5) * z, 0], r.pick(tn), (star ? 0.11 : 0.04) * z, r.range(0.8, 1.6), { cell: star ? C.glint : C.mote, drag: 0.5, twinkle: 12 }).around([0, 0, 0], 2.5, 0, live);
      }
    },
  },
  magic_trail: {
    linger: true, fade: 0.8, global: true,
    anchor: (b, e) => (b.a.mount ? up(b.feet(), 0.3) : b.mid()),
    start(K, e) {
      const st = e.st; st.hist = []; st.tn = tints(e.c || MAGIC);
      // handed a vehicle's position once and never moved: ride along with it
      if (!e.actor && !e.moved && e.base) {
        const t = K.fx.near(e.base, 0.6, t => t.visible !== false);
        if (t) { const lift = (t.size3?.[1] || 1) * 0.4; st.ride = t; st.lift = lift; e.carrier = () => t.pos; }
      }
      const m = e.actor?.mount?.on || st.ride;
      st.s = e.scale * (m && e.o.scale === undefined ? clamp((m.size3?.[1] || m.height || 2) / 1.5, 1, 3) : e.actor ? e.body.k : 1);
      st.fire = !!K.fx.near(e.p, 1, t => /fire/.test(t.kind || ''));
    },
    tick(K, e, dt) {
      const r = K.r, st = e.st, { tn, s, hist } = st, life = 0.9;
      const p = st.ride && e.carrier ? up(e.p, st.lift) : e.p;
      if (e.on) {
        const last = hist[hist.length - 1];
        if (last && dist(last.p, p) > 30 * s) hist.length = 0;
        if (!hist.length || dist(hist[hist.length - 1].p, p) > 0.08 * s) hist.push({ p: [...p], t: e.t }); else hist[hist.length - 1].t = Math.max(hist[hist.length - 1].t, e.t - life * 0.5);
      }
      while (hist.length && (e.t - hist[0].t > life || hist.length > 60)) hist.shift();
      const speed = len(e.vel), moving = clamp(speed / (2 * s));
      if (hist.length > 2) {
        const pts = hist.map(h => h.p); if (e.on) pts.push(p);
        const age = i => (i < hist.length ? 1 - (e.t - hist[i].t) / life : 1), w = (st.fire ? 0.22 : 0.12) * s;
        K.B.strip(pts, (q, i) => w * age(i), (q, i) => age(i) * 0.9, { color: tn[0], gain: 2.2, style: BEAM });
        K.B.strip(pts, (q, i) => w * (st.fire ? 2.5 : 3) * (0.4 + 0.6 * age(i)), (q, i) => age(i) * 0.8 * Math.min(1, (1 - q) * 8 + 0.3), { color: st.fire ? tn[0] : tn[1], gain: 2.4, style: st.fire ? WISP : GLITTER, k: 2, tile: 1 / s });
        if (!K.low && !st.fire) for (let j = 0; j < 2; j++) {
          const sp = pts.map((q, i) => { const a = (hist[i]?.t ?? e.t) * 12 + j * Math.PI, o = 0.25 * s * age(i); return [q[0] + Math.cos(a) * o, q[1] + Math.sin(a) * o, q[2] + Math.sin(a + 1) * o]; });
          K.B.strip(sp, (q, i) => w * 0.4 * age(i), (q, i) => age(i) * 0.8, { color: tn[1 + j], gain: 2.2, style: BEAM });
        }
      }
      if (!e.on) return;
      if (!st.fire) K.now(C.glow, p, tn[0], 0.7 * s, 0.4 * e.k, { gain: 1.5 });
      const from = st.last || p; st.last = [...p];
      for (let i = 0, n = rate(K, e, 20 + 90 * moving, dt); i < n; i++) {
        const star = r() < 0.2, q = add(mix(from, p, r()), r.dir(), 0.2 * s * r());
        K.mote(q, mul(r.dir(), 0.6 * s), r.pick(tn), (star ? 0.14 : 0.055) * s * r.range(0.6, 1.3), r.range(0.6, 1.4), { cell: star ? C.glint : C.mote, grav: 0.7 * s, drag: 1.5, twinkle: 14 });
      }
      for (let i = 0, n = rate(K, e, 4 + 10 * moving, dt, 'cl'); i < n; i++) K.dust(mix(from, p, r()), mul(r.dir(), 0.3 * s), r.pick(tn), 0.4 * s, 1, { grav: 0.5 * s });
      if (st.fire) for (let i = 0, n = rate(K, e, 60 * moving, dt, 'f'); i < n; i++) { const F = st.F ||= fireOf(e.c); const f = K.flame(mix(from, p, r()), mul(r.dir(), 0.5 * s), i % 2 ? F.alt || F.hot : F.hot, 0.4 * s, 0.5, { from: 1, to: F.cool, grav: -1, gain: 3.2, add: 0.7 }); f.s1 = 0.1 * s; }
    },
  },
  bubbles: {
    warm: 2, anchor: b => b.mid(),
    tick(K, e, dt) {
      const r = K.r, c = e.c || color('#c8d8ff'), b = e.actor ? e.body : null;
      const ext = e.box ? e.extent() : [rad(e, 1) * 2, rad(e, 1), rad(e, 1) * 2], wet = !b && K.fx.surfaceAt(e.p) === 'water' && Math.abs(e.p[1] - e.floor) < 1;
      const k = b ? b.k * Math.sqrt(e.scale) : clamp(Math.sqrt(ext[0] / 3), 0.6, 2);
      // dissolving: more and more as the body goes
      const amt = b ? 0.5 + 1.8 * (e.actor.fx?.bubbles ?? 0.5) : 1;
      if (b) for (let i = 0, n = rate(K, e, 130 * amt, dt); i < n; i++) {
        const p = b.skin(r, 0.02 * k), sz = r.range(0.018, 0.05) * k * (r() < 0.08 ? 1.6 : 1);
        K.bubble(p, [r.sym(0.3) * k, r.range(0.1, 0.6) * k, r.sym(0.3) * k], c, sz, r.range(0.8, 1.8), { drag: 0.8, grav: -0.15 * k, turb: 0.2 * k, gain: 1.5, pops: 0.12 });
      }
      else for (let i = 0, n = rate(K, e, clamp(ext[0] * ext[2] * 0.6, 5, 20), dt); i < n; i++) {
        const p = e.box ? [e.p[0] + r.sym(ext[0] / 2), Math.max(e.floor, e.p[1] - ext[1] / 2) + r() * ext[1] * 0.5, e.p[2] + r.sym(ext[2] / 2)] : add(wet ? [e.p[0], e.floor, e.p[2]] : e.p, r.disc(ext[0] / 2));
        const sz = r.range(0.05, 0.16) * k * (r() < 0.1 ? 1.6 : 1);
        if (wet) {
          const q = K.bubble(up(p, sz * 0.3), [0, 0.05, 0], c, sz * 1.3, r.range(0.5, 1.4), { grav: 0, turb: 0, pop: false });
          q.onEnd = o => { K.ring([o.x, e.floor + 0.04, o.z], WHITE, sz, sz * 5, 0.8, { n: UP, cell: C.ripple, a: 0.5, lit: 0.6, add: 0.4, gain: 1 }); };
        } else K.bubble(p, [r.sym(0.3) * k, r.range(0.4, 1.1) * k, r.sym(0.3) * k], c, sz, r.range(1.5, 3.5), { drag: 0.5, grav: -0.15 * k, turb: 0.3 * k });
      }
      if (b) for (let i = 0, n = rate(K, e, 30 * amt, dt, 'm'); i < n; i++) K.mote(b.skin(r, 0.03 * k), [0, 0.6, 0], r.pick([c, color('#ffb0f0'), WHITE]), 0.04 * k, 1.2, { twinkle: 12 });
    },
  },
  fairies: {
    reach: e => rad(e, 4),
    start(K, e) { const r = K.r, ext = e.extent([8, 3, 8]); e.st.ext = ext; e.st.f = Array.from({ length: clamp(Math.round(ext[0] * ext[2] / 8), 3, K.low ? 4 : 10) }, (_, i) => ({ ph: r() * 20, sp: r.range(0.3, 0.6), c: e.c ? vivid(e.c) : vivid(r.pick(PARTY)), h: [] })); },
    tick(K, e, dt) {
      const { f, ext } = e.st, y0 = Math.max(e.p[1], e.floor + ext[1] / 2);
      for (const q of f) {
        const t = e.t * q.sp + q.ph, p = [e.p[0] + Math.sin(t) * ext[0] * 0.4 + Math.sin(t * 2.3) * 0.5, y0 + Math.sin(t * 1.7) * ext[1] * 0.35, e.p[2] + Math.cos(t * 0.8) * ext[2] * 0.4];
        K.now(C.glow, p, q.c, 0.35, 0.7 * e.k, { gain: 2 }); K.now(C.mote, p, WHITE, 0.08, e.k, { gain: 3 });
        K.now(C.wings, p, pale(q.c, 0.5), 0.13, 0.7 * e.k, { gain: 1.5, aspect: 0.4 + 0.6 * Math.abs(Math.sin(e.t * 40 + q.ph)) });
        if (dt > 0) { q.h.push(p); if (q.h.length > 14) q.h.shift(); }
        if (q.h.length > 2) K.B.strip(q.h, u => 0.04 * u, u => u * 0.6 * e.k, { color: q.c, gain: 2, style: BEAM });
        if (K.r() < dt * 8 * K.fx.density) K.mote(p, [0, -0.2, 0], q.c, 0.03, 1, { twinkle: 12, grav: 0.3 });
      }
    },
  },
  flies: { anchor: b => up(b.top(), 0.2), tick(K, e) { const R = e.actor ? 0.35 * e.body.k + 0.1 : rad(e, 0.6); for (let i = 0; i < (K.low ? 4 : 8); i++) fly(K, e.p, R, 0.05, e.t, i * 1.9 + 0.3, e.k); } },
  dizzy_stars: {
    anchor: b => b.top(), fade: 0.2,
    tick(K, e) {
      if (e.actor) { const q = crown(e.body); dizzy(K, q.at, q.R * e.scale, q.size * e.scale, e.t, e.k, e.c || GOLD); }
      else dizzy(K, e.p, 0.35 * e.scale, 0.1 * e.scale, e.t, e.k, e.c || GOLD);
    },
  },

  // lights
  fireworks: {
    global: true,
    tick(K, e, dt) {
      const st = e.st, r = K.r; st.next = (st.next ?? 0.2) - dt * e.rate;
      if (st.next > 0) return; st.next = r.range(0.5, 1.6);
      const ext = e.extent([60, 20, 20]), c = e.base ? e.p : add(K.cam, norm([K.fx.camFwd[0], 0, K.fx.camFwd[2]]), 80).map((v, i) => (i === 1 ? K.cam[1] + 40 : v));
      const p = [c[0] + r.sym(ext[0] / 2), c[1] + r.sym(ext[1] / 2), c[2] + r.sym(ext[2] / 2)], R = clamp(ext[0] / 6, 5, 16), from = up(p, -ext[1] - 15), col = e.c || r.pick(PARTY);
      K.run(0.8, (t, dt2, u, s2) => { const q = mix(from, p, outQuad(u)); K.now(C.glow, q, GOLD, 1.2, 1, { gain: 3 }); for (let i = 0, n = K.rate(s2, 50, dt2); i < n; i++) K.spark(q, [r.sym(1.5), -3, r.sym(1.5)], GOLD, 0.15, 0.5, { grav: 4 }); }, { end: () => shell(K, p, col, R * r.range(0.7, 1.2)) });
    },
  },
  alarm_light: {
    reach: e => rad(e, 5),
    tick(K, e) {
      const R = rad(e, 5), c = vivid(e.c || color('#ff2010')), calm = 0.4 + 0.6 * K.fx.calm, a = e.t * 3.2 * (0.5 + 0.5 * K.fx.motion), pulse = 0.6 + 0.4 * Math.sin(e.t * 5) * calm;
      K.now(C.glow, e.p, c, R * 0.35, 0.7 * e.k * pulse * calm + 0.2, { gain: 2 }); K.now(C.halo, e.p, pale(c, 0.4), R * 0.1, e.k, { gain: 3 });
      for (let i = 0; i < 2; i++) {
        const an = a + i * Math.PI, d = norm([Math.cos(an), -0.45, Math.sin(an)]), L = R * 1.6;
        K.B.strip([e.p, add(e.p, d, L * 0.5), add(e.p, d, L)], q => R * (0.04 + 0.3 * q), q => 0.35 * (1 - q) * e.k * calm, { color: c, gain: 1.6, style: CONE });
      }
    },
  },
  spotlight: {
    anchor: b => b.feet(), reach: () => 10,
    tick(K, e, dt) {
      const R = rad(e, 1.5), c = e.c || color('#fff0d8'), own = ownLights(K), k = e.k * (own ? 0.3 : 1);
      const g = [e.p[0], (e.actor ? floorUnder(K, e.p, e.p[1]) : e.p[1]) + 0.05, e.p[2]], top = e.to || (own ? [g[0] * 0.5, 16, g[2] + 9] : add(g, [R * 0.8, Math.max(8, R * 5), R * 1.5]));
      if (!own) {
        K.B.strip([top, mix(top, g, 0.5), g], q => lerp(R * 0.12, R, q), q => (0.3 - 0.15 * q) * k, { color: c, gain: 1.2, style: CONE });
        K.now(C.glow, top, c, R * 0.6, 0.8 * k, { gain: 2.5 });
      }
      K.now(C.disc, g, c, R * 1.15, 0.3 * k, { n: UP, gain: 1.2 });
      for (let i = 0, n = rate(K, e, 10, dt); i < n; i++) K.mote(add(mix(top, g, K.r.range(0.5, 1)), K.r.disc(R * 0.7)), mul(K.r.dir(), 0.15), c, 0.025, 2.5, { fin: 0.4, gain: 1.5, drag: 0 });
    },
  },
  stage_lights: {
    global: true, fade: 0.8,
    tick(K, e, dt) {
      const ext = e.extent([16, 10, 16]), own = ownLights(K), k = e.k * (own ? 0.22 : 1), n = K.low ? 3 : own ? 4 : 6, t = e.t * (0.3 + 0.7 * K.fx.motion);
      const g = floorUnder(K, e.p, e.p[1] - ext[1]);
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1) - 0.5, c = e.c ? vivid(e.c) : SHOW[(i + Math.floor(e.t / 4)) % SHOW.length];
        const src = [e.p[0] + u * ext[0], e.p[1] + ext[1] * 0.3, e.p[2] + (own ? ext[2] * 0.3 : -ext[2] * 0.4)];
        const dst = [e.p[0] - u * ext[0] * 0.5 + Math.sin(t * 0.8 + i * 1.7) * ext[0] * 0.25, g, e.p[2] + Math.cos(t * 0.6 + i * 2.3) * ext[2] * 0.5 - (own ? ext[2] : 0)];
        const w = clamp(ext[0] / 12, 0.8, 2.5);
        K.B.strip([src, mix(src, dst, 0.5), dst], q => lerp(0.15, w, q), q => (0.4 - 0.25 * q) * k, { color: c, gain: 1.4, style: CONE, seed: i * 0.2 });
        K.now(C.glow, src, c, 1.2, 0.8 * k, { gain: 2.5 });
        K.now(C.glow, up(dst, 0.08), c, w * 1.6, 0.4 * k, { n: UP, gain: 1.4 });
      }
    },
  },
  god_rays: {
    reach: e => rad(e, 3) * 2,
    start(K, e) {
      const r = K.r, R = rad(e, 3), sd = K.fx.U.s2SunDir.value; let d = e.dir ? norm(e.dir) : norm([-sd.x, -Math.max(sd.y, 0.5), -sd.z]);
      e.st.d = d; e.st.R = R; e.st.rays = Array.from({ length: K.low ? 3 : 6 }, () => ({ o: [r.sym(R), r.sym(R * 0.3), r.sym(R)], w: r.range(0.08, 0.25) * R, ph: r() * 6 }));
    },
    tick(K, e, dt) {
      const { d, R, rays } = e.st, sc = K.fx.U.s2SunColor.value, c = e.c || vivid([sc.r + 0.01, sc.g + 0.01, sc.b + 0.01], 0.8), L = Math.max(4, (e.p[1] - e.floor) / Math.max(0.3, -d[1]));
      for (const q of rays) {
        const m = add(e.p, q.o), a = add(m, d, -L * 0.6), b = add(m, d, L), k = (0.6 + 0.4 * Math.sin(e.t * 0.5 + q.ph)) * e.k;
        K.B.strip([a, mix(a, b, 0.3), mix(a, b, 0.7), b], u => q.w * (0.7 + 0.6 * u), u => 0.2 * k * Math.sin(Math.PI * u), { color: c, gain: 1.6, style: CONE, seed: q.ph });
      }
      for (let i = 0, n = rate(K, e, 8, dt); i < n; i++) K.mote(add(add(e.p, K.r.pick(rays).o), d, K.r.range(-0.3, 0.8) * L), mul(K.r.dir(), 0.1), c, 0.02, 3, { fin: 0.4, gain: 1.5, drag: 0 });
    },
  },
};
