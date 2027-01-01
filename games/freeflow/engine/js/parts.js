// Procedural attachments for characters: hair, armour plates, horns, crests,
// tails, sashes and other rigid or dangling pieces.
import { hex, add, sub, scale, madd, cross, norm, dot, mix3, len } from './math.js';
import { spline } from './mesh.js';
import { rng, smooth, clamp, lerp } from './noise.js';

const MAT = { skin: 0, hide: 1, cloth: 2, armor: 3, hair: 4, eye: 5, leather: 6, glow: 7, gem: 8, metal: 9, flat: 10, suit: 11 };
const TAU = Math.PI * 2;

function frames(pts, upHint = [0, 1, 0]) {
  const out = []; let prevN = null;
  for (let i = 0; i < pts.length; i++) {
    const t = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    let n = prevN ?? (Math.abs(dot(t, upHint)) > 0.95 ? [1, 0, 0] : upHint);
    n = norm(madd(n, t, -dot(n, t))); prevN = n;
    out.push({ t, n, b: cross(t, n) });
  }
  return out;
}

/** Swept tube. prof(v) -> radius or [rn, rb]. skin(v) -> {j,w} or {bone}. */
export function tube(B, ctrl, prof, o = {}) {
  const nv = o.seg ?? 10, nu = o.sides ?? 8;
  const pts = Array.from({ length: nv + 1 }, (_, i) => spline(ctrl, i / nv));
  const fr = frames(pts, o.up ?? [0, 1, 0]);
  return B.grid(nu, nv, (u, v) => {
    const i = Math.round(v * nv), F = fr[i]; let r = prof(v); const [rn, rb] = Array.isArray(r) ? r : [r, r];
    const a = u * TAU + (o.twist ?? 0) * v; let ca = Math.cos(a), sa = Math.sin(a);
    if (o.shape) { const k = o.shape(a, v); ca *= k; sa *= k; }
    const p = add(pts[i], add(scale(F.n, ca * rn), scale(F.b, sa * rb)));
    const q = { p, uv: [u, v], ...(o.skin ? o.skin(v, p) : {}) };
    if (o.aoAt) q.ao = o.aoAt(v);
    if (o.colAt) q.col = o.colAt(v, u);
    if (o.auxAt) q.aux = o.auxAt(v);
    return q;
  }, { ...o, wrap: true, flip: false });
}

export function ellipsoid(B, c, r, o = {}) {
  const seg = o.seg ?? 14, ax = o.axes ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, e = o.box ?? 1;
  const sp = x => Math.sign(x) * Math.pow(Math.abs(x), e);
  return B.grid(seg, Math.max(4, seg >> 1), (u, v) => {
    const th = lerp(v0, v1, v) * Math.PI, ph = u * TAU;
    let d = [sp(Math.sin(th) * Math.cos(ph)), sp(Math.cos(th)), sp(Math.sin(th) * Math.sin(ph))];
    if (o.warp) d = o.warp(d, u, v);
    const p = add(c, add(add(scale(ax[0], d[0] * r[0]), scale(ax[1], d[1] * r[1])), scale(ax[2], d[2] * r[2])));
    return { p, ...(o.skin ? o.skin(v, p) : {}), ...(o.colAt ? { col: o.colAt(d) } : {}) };
  }, { ...o, wrap: true });
}

// ---------------- hair ----------------
// Two ways to describe a style:
//  locks: [azimuth, elevation, length, width, lift, sweep, droop]. Angles in degrees on the scalp;
//         azimuth 0 = front, 90 = character left. lift bends toward +Y, sweep sideways, droop curls the tip down.
//  spikes: [azimuth, elevation, tipX, tipY, tipZ, width, bend]. The tip is placed in skull radii from the
//         skull centre (+x left, +y up, +z forward); bend arcs the lock upward.
const HAIR = {
  // Broad, asymmetric fan of heavy spikes with a few bangs.
  wild: { spikes: [
    [80, 20, 3.0, 0.55, -0.3, 0.062, 0.5], [100, 45, 2.5, 1.9, -0.5, 0.064, 0.4], [60, 65, 1.3, 2.7, -0.4, 0.06, 0.3],
    [120, 5, 2.6, -0.35, -1.0, 0.055, 0.4],
    [-85, 20, -2.7, 0.2, -0.4, 0.06, 0.6], [-100, 48, -2.3, 1.5, -0.5, 0.062, 0.5], [-50, 70, -0.9, 2.5, -0.5, 0.06, 0.4],
    [-120, 5, -2.3, -0.6, -1.0, 0.052, 0.4],
    [180, 75, 0.2, 2.8, -1.2, 0.064, 0.2], [150, 45, 1.4, 1.7, -2.4, 0.064, 0.4], [-150, 45, -1.3, 1.5, -2.4, 0.064, 0.4],
    [175, 25, 0.1, 0.7, -2.9, 0.066, 0.4], [140, 10, 1.5, -0.2, -2.4, 0.058, 0.4], [-140, 10, -1.5, -0.3, -2.4, 0.058, 0.4],
    [180, -5, 0, -1.0, -2.0, 0.058, 0.3], [150, -15, 0.9, -1.2, -1.6, 0.05, 0.2], [-150, -15, -0.9, -1.2, -1.6, 0.05, 0.2],
    [20, 60, 0.5, 2.3, 0.5, 0.055, 0.2], [-30, 58, -1.0, 2.0, 0.6, 0.052, 0.2], [55, 45, 1.9, 1.4, 0.6, 0.05, 0.3], [-58, 42, -1.8, 1.1, 0.5, 0.05, 0.3],
  ], bangs: [[-22, 42, -0.6, 0.12, 1.25, 0.026], [-4, 45, 0.08, 0.0, 1.3, 0.03], [16, 43, 0.55, 0.15, 1.25, 0.026], [34, 38, 1.0, 0.2, 0.95, 0.022]] },
  // Everything stands up and sweeps back.
  risen: { spikes: [
    [0, 50, 0.1, 3.0, 0.3, 0.06, 0.3], [30, 48, 1.2, 2.9, 0.1, 0.062, 0.3], [-30, 48, -1.2, 2.9, 0.1, 0.062, 0.3],
    [65, 40, 2.1, 2.4, -0.3, 0.064, 0.2], [-65, 40, -2.1, 2.4, -0.3, 0.064, 0.2], [95, 28, 2.5, 1.6, -0.7, 0.062, 0.1], [-95, 28, -2.5, 1.6, -0.7, 0.062, 0.1],
    [115, 8, 2.2, 0.6, -1.3, 0.055, 0.0], [-115, 8, -2.2, 0.6, -1.3, 0.055, 0.0],
    [130, 40, 1.6, 2.3, -1.8, 0.064, 0.2], [-130, 40, -1.6, 2.3, -1.8, 0.064, 0.2], [180, 50, 0, 2.6, -2.0, 0.066, 0.2],
    [160, 15, 0.9, 1.2, -2.6, 0.06, 0.1], [-160, 15, -0.9, 1.2, -2.6, 0.06, 0.1], [180, -5, 0, 0.2, -2.4, 0.058, 0.0],
    [90, 75, 0.7, 3.2, -0.9, 0.06, 0.2], [-90, 75, -0.7, 3.1, -0.9, 0.06, 0.2], [140, -8, 1.5, 0.0, -1.9, 0.05, 0], [-140, -8, -1.5, 0.0, -1.9, 0.05, 0],
  ], bangs: [[10, 46, 0.35, 0.05, 1.3, 0.026]], spread: 1.3 },
  // A tall flame from a widow's peak.
  flame: { spikes: [
    [0, 42, 0, 3.1, 0.1, 0.05, 0.0], [28, 55, 0.6, 3.0, 0.0, 0.055, 0], [-28, 55, -0.6, 3.0, 0.0, 0.055, 0],
    [60, 45, 1.25, 2.7, -0.2, 0.06, -0.2], [-60, 45, -1.25, 2.7, -0.2, 0.06, -0.2], [90, 30, 1.7, 2.2, -0.4, 0.062, -0.3], [-90, 30, -1.7, 2.2, -0.4, 0.062, -0.3],
    [105, 12, 1.75, 1.3, -0.7, 0.055, -0.3], [-105, 12, -1.75, 1.3, -0.7, 0.055, -0.3],
    [130, 35, 1.3, 2.4, -1.3, 0.062, -0.2], [-130, 35, -1.3, 2.4, -1.3, 0.062, -0.2], [170, 40, 0.3, 2.7, -1.5, 0.064, -0.2], [-170, 45, -0.3, 2.8, -1.3, 0.064, -0.2],
    [150, 5, 1.1, 1.2, -1.9, 0.058, -0.2], [-150, 5, -1.1, 1.2, -1.9, 0.058, -0.2], [180, -5, 0, 0.8, -2.0, 0.06, -0.2],
    [90, 75, 0.35, 3.3, -0.6, 0.06, 0], [-90, 75, -0.35, 3.2, -0.6, 0.06, 0],
  ], bangs: [], widow: true, spread: 1.25 },
  // Long mane.
  mane: { locks: [], bangs: [[-25, 42, -0.9, 0.25, 1.0, 0.035], [25, 42, 0.9, 0.25, 1.0, 0.035], [0, 46, 0.3, 0.45, 1.2, 0.035]], mane: 0.32 },
  crop: { locks: Array.from({ length: 18 }, (_, i) => [(i * 137) % 360 - 180, 35 + (i * 23) % 50, 0.07, 0.045, 0.8, 0, 0.1]).filter(l => Math.abs(l[0]) > 30 || l[1] > 45), bangs: [] },
  short: { locks: Array.from({ length: 22 }, (_, i) => { const a = (i * 137.5) % 360 - 180; return [a, Math.abs(a) < 50 ? 50 + (i % 3) * 10 : 10 + (i * 29) % 65, 0.06, 0.04, 0.1, 0, 0.9]; }), bangs: [[-15, 46, -0.4, 0.3, 1.2, 0.03], [15, 46, 0.45, 0.3, 1.2, 0.03]] },
  mohawk: { locks: Array.from({ length: 8 }, (_, i) => [i < 4 ? 0 : 180, i < 4 ? 45 + i * 12 : 80 - (i - 4) * 18, 0.13, 0.035, 0.6, 0, 0]), bangs: [], nocap: true },
  tail: { locks: [], bangs: [[-20, 44, -0.6, 0.15, 1.15, 0.03], [20, 44, 0.6, 0.15, 1.15, 0.03]], pony: 0.3 },
};
export const HAIR_STYLES = Object.keys(HAIR);

function scalp(H, az, el, k = 1) {
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  const d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
  // The skull runs further down at the back.
  const ry = d[1] < 0 ? H.r[1] * 1.3 : H.r[1];
  return { p: [H.c[0] + d[0] * H.r[0] * k, H.c[1] + d[1] * ry * k, H.c[2] + d[2] * H.r[2] * k], d: norm(d) };
}

export function addHair(ctx, h) {
  const { B, head: H, lod } = ctx, st = h.spikes || h.locks ? { spikes: h.spikes, locks: h.locks, bangs: h.bangs ?? [], ...h } : HAIR[h.style] ?? HAIR.short;
  const col = hex(h.color ?? '#15110f'), tip = h.tip ? hex(h.tip) : col, bone = ctx.bi.head, s = H.s * (h.scale ?? 1), L = h.length ?? 1;
  const r = rng(h.seed ?? 7), glow = h.glow ?? 0;
  const o = { mat: MAT.hair, col, rough: h.rough ?? 0.5, bone, aux: glow };
  const sides = lod ? 5 : 8, seg = lod ? 5 : 8;
  const colAt = v => mix3(col, tip, smooth(0.3, 1, v));
  const aoAt = v => 0.4 + 0.6 * smooth(0, 0.6, v);
  const U = H.r[0] * (h.scale ?? 1), K = st.spread ?? 1.4;
  const at = (x, y, z) => [H.c[0] + x * U, H.c[1] + y * U, H.c[2] + z * U];

  if (!st.nocap) { // scalp shell
    B.grid(lod ? 12 : 20, lod ? 6 : 10, (u, v) => {
      const az = u * 360 - 180, aa = Math.abs(az);
      let lo = lerp(st.widow ? 55 : 46, -38, smooth(35, 120, aa));
      if (st.widow) lo -= 14 * (1 - smooth(0, 22, aa)); else lo -= 22 * smooth(60, 80, aa) * (1 - smooth(85, 100, aa)) * 0.6;
      const el = lerp(90, lo, v), q = scalp(H, az, el, 0.99 + 0.12 * (1 - v * v));
      return { p: q.p, uv: [u * 4, v], ao: 0.55 };
    }, { ...o, wrap: true, flip: true });
  }
  const strand = (pts, width, flat = 0.62, up = [0, 1, 0], fine = false) => {
    const ph = r() * 6;
    tube(B, pts, v => { const w = width * s * (v < 0.15 ? 0.85 + v : Math.pow(1 - (v - 0.15) / 0.85, 1.05)) + 0.0004; return [w * flat, w]; },
      { ...o, seg: fine ? 5 : seg, sides: fine ? 5 : sides, up, colAt, aoAt, shape: lod || fine ? null : (a) => 1 + 0.07 * Math.sin(a * 3 + ph) });
  };
  const lock = (root, dir, length, width, bend, flat, up) => {
    const pts = [madd(root, dir, -0.02 * s)]; let p = root, d = dir;
    for (let i = 1; i <= 4; i++) { d = norm(add(d, scale(bend, 0.25))); p = madd(p, d, length / 4); pts.push(p); }
    strand(pts, width, flat, up);
  };
  const arc = (root, n, end, bend, out = 0.12) => {
    const d = sub(end, root), l = len(d);
    return [madd(root, n, -0.025 * s), add(mix3(root, end, 0.33), add(scale(n, l * out), [0, bend * l * 0.3, 0])), add(mix3(root, end, 0.68), [0, bend * l * 0.25, 0]), end];
  };
  for (const [az, el, x, y, z, w, bend] of st.spikes ?? []) {
    const q = scalp(H, az, el, 0.92);
    let end = at(x, y, z); end = add(q.p, scale(sub(end, q.p), L * K));
    const d = norm(sub(end, q.p));
    // Keep the broad face of each lock turned toward the front so the silhouette reads.
    const up = Math.abs(d[2]) > 0.75 ? [0, 1, 0] : [0, 0, 1];
    strand(arc(q.p, q.d, end, bend), w * 1.05, 0.7, up);
    if (!lod && h.detail !== 0) { // a slimmer companion lock breaks up the outline
      const side = norm(cross(d, up)), k = r() < 0.5 ? 1 : -1, l = len(sub(end, q.p));
      const e2 = add(mix3(q.p, end, r.range(0.62, 0.85)), add(scale(side, k * l * 0.28), scale(up, r.range(-0.2, 0.2) * l)));
      strand(arc(add(q.p, scale(side, k * w * 0.5 * s)), q.d, e2, bend), w * 0.55, 0.65, up, true);
    }
  }
  for (const [az, el, l, w, lift, sweep, droop] of st.locks ?? []) {
    const q = scalp(H, az + r.range(-4, 4), el, 0.93), back = st.back ?? 0.25;
    const dir = norm(add(q.d, [sweep * 0.6, lift * 0.7, -back]));
    lock(q.p, dir, l * s * L * r.range(0.92, 1.08), w, [sweep * 0.3, lift * 0.25 - droop * 1.6, -back * 0.5], 0.7, Math.abs(dir[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]);
  }
  for (const [az, el, x, y, z, w] of st.bangs ?? []) {
    const q = scalp(H, az, el, 0.95), end = at(x, y, z * H.r[2] / H.r[0] * 0.92);
    const mid = add(mix3(q.p, end, 0.45), [0, 0.015 * s, 0.025 * s]);
    strand([madd(q.p, q.d, -0.02 * s), mid, add(mix3(q.p, end, 0.8), [0, 0, 0.012 * s]), end], w, 0.5, [0, 0, 1]);
  }
  if (st.mane) {
    const n = lod ? 10 : 20;
    const chain = makeChain(ctx, 'hair', 'head', [scalp(H, 180, 0).p, add(scalp(H, 180, 0).p, [0, -st.mane * 0.5 * s, -0.1]), add(scalp(H, 180, 0).p, [0, -st.mane * s, -0.14])], 0.3);
    for (let i = 0; i < n; i++) {
      const az = lerp(62, 298, i / (n - 1)), el = 5 + (i % 3) * 22, q = scalp(H, az > 180 ? az - 360 : az, el, 0.95);
      const out = norm([q.d[0], 0, q.d[2] - 0.3]), l = st.mane * s * L * r.range(0.8, 1.1), front = Math.max(0, q.d[2] + 0.3);
      const pts = [q.p, add(q.p, add(scale(out, 0.06 * s), [0, 0.02, 0])), add(q.p, add(scale(out, 0.11 * s), [0, -l * 0.4, -0.05 - front * 0.05])), add(q.p, add(scale(out, 0.15 * s), [0, -l, -0.1 - front * 0.08]))];
      tube(B, pts, v => { const w = 0.065 * s * (0.7 + 0.5 * Math.sin(Math.min(1, v * 1.6) * 1.57)) * (1 - v * v * 0.95) + 0.001; return [w * 0.6, w]; }, { ...o, seg: seg + 2, sides, up: out, colAt, aoAt, skin: v => chain.skin(v * 0.9) });
    }
  }
  if (st.pony) {
    const q = scalp(H, 180, 25).p, pts = [q, add(q, [0, 0.02, -0.08 * s]), add(q, [0, -st.pony * 0.5, -0.13 * s]), add(q, [0, -st.pony, -0.1 * s])];
    const chain = makeChain(ctx, 'hair', 'head', pts, 0.2);
    tube(B, pts, v => 0.035 * s * Math.sin(Math.PI * (0.15 + v * 0.85)) + 0.002, { ...o, seg: 10, sides, colAt, aoAt, skin: v => chain.skin(v) });
  }
}

/** A chain of simulated bones through points. */
export function makeChain(ctx, name, parent, pts, stiff = 0.15, grav = 1) {
  const ids = []; let par = ctx.bi[parent];
  const k = (ctx.chains ??= []).length;
  for (let i = 0; i < pts.length - 1; i++) { const id = ctx.addBone(`${name}${k}_${i}`, par, pts[i]); ids.push(id); par = id; }
  ctx.chains.push({ bones: ids, tip: pts[pts.length - 1], stiff, grav, parent: ctx.bi[parent] });
  const root = ctx.bi[parent];
  return { ids, skin(v) {
    const f = clamp(v, 0, 0.999) * ids.length - 0.5;
    if (f < 0) return { j: [root, ids[0], 0, 0], w: [0.5 - f, 0.5 + f, 0, 0] };
    const i = Math.floor(f), t = f - i;
    return i + 1 < ids.length ? { j: [ids[i], ids[i + 1], 0, 0], w: [1 - t, t, 0, 0] } : { j: [ids[i], 0, 0, 0], w: [1, 0, 0, 0] };
  } };
}

// ---------------- parts ----------------
const PARTS = {
  /** Shoulder guards of battle armour. */
  pads(ctx, p, o) {
    for (const sg of [1, -1]) {
      const S = sg > 0 ? 'L' : 'R', sh = ctx.jp('upperArm' + S), size = p.size ?? 1;
      const top = ctx.surf.at(sg * 0.27, 1.52, 0.0).p;
      const c = [sh[0] - sg * 0.02, Math.max(top[1], sh[1] + 0.06) - 0.012, sh[2]];
      const skin = () => ({ j: [ctx.bi['shoulder' + S], ctx.bi['upperArm' + S], ctx.bi.upperChest, 0], w: [0.4, 0.12, 0.48, 0] });
      const span = (p.span ?? 0.2) * size, wid = (p.width ?? 0.12) * size, droop = p.droop ?? 0.06, ribs = p.ribs ?? 0;
      const col2 = p.color2 ? hex(p.color2) : o.col;
      // A curved slab: top and underside.
      const nu = ctx.lod ? 6 : 14, nv = ctx.lod ? 4 : 10;
      const pt = (u, v, under) => {
        const a = (v - 0.5) * 2, w = wid * (0.55 + 0.45 * Math.sin(Math.min(1, u * 1.3 + 0.25) * Math.PI * 0.5)) * (u > 0.8 ? Math.sqrt(Math.max(0.05, 1 - ((u - 0.8) / 0.2) ** 2 * 0.9)) : 1);
        const x = lerp(-0.07, span, u), y = 0.03 * Math.sin(u * Math.PI) - droop * u * u - a * a * 0.05 * (1 - u * 0.5) + (p.rise ?? 0) * u;
        const rib = ribs ? 0.004 * Math.cos(u * ribs * TAU) : 0;
        const th = under ? -0.012 : 0.012 * (1 - a * a * 0.7) + rib;
        return [c[0] + sg * x, c[1] + y + th, c[2] + a * w];
      };
      const colAt = u => (ribs && Math.cos(u * ribs * TAU) < -0.3 ? col2 : o.col);
      for (const under of [0, 1]) ctx.B.grid(nu, nv, (u, v) => ({ p: pt(u, v, under), col: under ? scale(o.col, 0.6) : colAt(u), ao: under ? 0.5 : 1, ...skin() }), { ...o, flip: (sg > 0) !== !!under });
      for (const v of [0, 1]) ctx.B.grid(nu, 1, (u, w) => ({ p: pt(u, v, w), ...skin() }), { ...o, flip: (sg > 0) === (v === 1) });
    }
  },
  /** Hanging tassets / skirt plates around the hips. */
  tassets(ctx, p, o) {
    const ring = ctx.surf.ring(p.at ?? 1.04, (q, i) => Math.abs(q[0]) < 0.3);
    const n = p.count ?? 4, l = p.length ?? 0.2;
    for (let k = 0; k < n; k++) {
      const a0 = (p.angles ? p.angles[k] * Math.PI / 180 : (k + 0.5) / n * TAU), half = (p.arc ?? 50) * Math.PI / 360;
      for (const under of [0, 1]) ctx.B.grid(6, 5, (u, v) => {
        const a = a0 + (u - 0.5) * 2 * half * (1 - v * (p.taper ?? 0.3));
        const r = ring.r(a) + 0.03 + v * (p.flare ?? 0.07) - under * 0.01 + Math.sin(u * Math.PI) * 0.008;
        const legW = 0.55 * v * Math.min(1, Math.abs(Math.sin(a)) * 1.5 + 0.3);
        return { p: [ring.c[0] + Math.sin(a) * r, ring.c[1] - v * l, ring.c[2] + Math.cos(a) * r], j: [ctx.bi.hips, ctx.bi[Math.sin(a) >= 0 ? 'thighL' : 'thighR'], 0, 0], w: [1 - legW, legW, 0, 0], ao: under ? 0.5 : 1 };
      }, { ...o, flip: !under });
    }
  },
  belt(ctx, p, o) {
    const ring = ctx.surf.ring(p.at ?? 1.06, q => Math.abs(q[0]) < 0.3), h = (p.width ?? 0.07) / 2, t = p.thick ?? 0.03;
    ctx.B.grid(ctx.lod ? 16 : 32, 6, (u, v) => {
      const a = u * TAU, bulge = Math.sin(v * Math.PI), r = ring.r(a) + t * (0.55 + 0.45 * bulge);
      return { p: [ring.c[0] + Math.sin(a) * r, ring.c[1] + (v - 0.5) * 2 * h, ring.c[2] + Math.cos(a) * r], j: [ctx.bi.hips, ctx.bi.spine, 0, 0], w: [0.5, 0.5, 0, 0], ao: 0.6 + 0.4 * bulge };
    }, { ...o, wrap: true });
    if (p.tails) {
      const a = (p.knotAt ?? 20) * Math.PI / 180, r = ring.r(a) + t, k = [ring.c[0] + Math.sin(a) * r, ring.c[1], ring.c[2] + Math.cos(a) * r];
      ellipsoid(ctx.B, k, [0.035, 0.03, 0.025], { ...o, bone: ctx.bi.spine, seg: 10 });
      for (const d of [-1, 1]) {
        const l = p.tails * (d > 0 ? 1 : 0.8), out = [Math.sin(a), 0, Math.cos(a)];
        const pts = [k, add(k, [d * 0.03 + out[0] * 0.03, -l * 0.35, out[2] * 0.04]), add(k, [d * 0.05 + out[0] * 0.04, -l * 0.7, out[2] * 0.06]), add(k, [d * 0.06 + out[0] * 0.05, -l, out[2] * 0.07])];
        const ch = makeChain(ctx, 'sash', 'hips', pts, 0.12);
        tube(ctx.B, pts, v => [0.006, 0.022 + v * 0.014], { ...o, seg: 8, sides: 6, up: out, skin: v => ch.skin(v) });
      }
    }
  },
  tail(ctx, p, o) {
    const base = ctx.surf.at(0, 0.98, -0.2).p, l = p.length ?? 1.3, r0 = p.radius ?? 0.065, n = 8;
    const b0 = add(base, [0, -0.02, 0.06]);
    const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push(add(b0, [Math.sin(t * 2.6) * 0.3 * t * l * 0.6, -Math.sin(Math.min(1, t * 1.3) * 1.57) * 0.42 * l + Math.max(0, t - 0.6) * 0.9 * l * 0.6, -Math.sin(t * 2.2) * l * 0.5])); }
    const ch = makeChain(ctx, 'tail', 'hips', pts, p.stiff ?? 0.1, 0.3);
    ctx.chains[ctx.chains.length - 1].sway = 1;
    const tipc = p.color2 ? hex(p.color2) : o.col;
    tube(ctx.B, pts, v => r0 * (1.15 - v * 0.95) * (v > 0.93 ? Math.sqrt(Math.max(0.02, (1 - v) / 0.07)) : 1) + 0.004, { ...o, seg: ctx.lod ? 14 : 32, sides: ctx.lod ? 6 : 12, skin: v => ch.skin(v), colAt: v => mix3(o.col, tipc, smooth(0.6, 1, v)) });
  },
  horns(ctx, p, o) {
    const H = ctx.head;
    for (const sg of [1, -1]) {
      const q = scalp(H, sg * (p.az ?? 70), p.el ?? 40, 0.9), l = (p.length ?? 0.1) * H.s, r = (p.radius ?? 0.025) * H.s;
      const d1 = norm(add(q.d, [0, p.up ?? 0.3, p.fwd ?? 0])), d2 = norm(add(d1, [sg * (p.out ?? 0), (p.curl ?? 0.8), (p.fwd ?? 0) + (p.curlFwd ?? 0)]));
      const a = q.p, b = madd(a, d1, l * 0.5), c = madd(b, d2, l * 0.55);
      tube(ctx.B, [madd(a, q.d, -0.02), a, b, c], v => r * (1 - v) + 0.001, { ...o, bone: ctx.bi.head, seg: 8, sides: ctx.lod ? 6 : 10 });
    }
  },
  /** Crown of two swept blades rising from the skull. */
  crest(ctx, p, o) {
    const H = ctx.head, s = H.s * (p.size ?? 1), col2 = p.color2 ? hex(p.color2) : o.col, hgt = p.height ?? 0.2;
    for (const sg of [1, -1]) {
      const root = add(H.c, [sg * 0.025 * s, 0.0, -0.01]);
      const pts = [add(root, [-sg * 0.01 * s, -0.04 * s, 0.0]), add(root, [sg * 0.02 * s, 0.05 * s, 0.0]), add(root, [sg * 0.06 * s, hgt * 0.65 * s, -0.02 * s]), add(root, [sg * 0.1 * s, hgt * s, -0.05 * s])];
      tube(ctx.B, pts, v => { const w = (0.085 * (1 - v) ** 0.75 + 0.002) * s; return [w * 0.55 + 0.003, w]; }, { ...o, bone: ctx.bi.head, seg: 10, sides: ctx.lod ? 6 : 12, up: norm([sg, 0, 0.6]), colAt: (v, u) => (Math.cos(u * TAU) < -0.55 ? col2 : o.col) });
    }
  },
  wings(ctx, p, o) {
    const b = ctx.surf.at(0.08, 1.36, -0.3).p;
    for (const sg of [1, -1]) {
      const root = [sg * Math.abs(b[0]) * 0.8, b[1], b[2] + 0.01], l = p.length ?? 0.5;
      const pts = [root, add(root, [sg * 0.08, -l * 0.2, -0.1]), add(root, [sg * 0.14, -l * 0.6, -0.14]), add(root, [sg * 0.16, -l, -0.12])];
      tube(ctx.B, pts, v => [0.012 * (1 - v) + 0.003, 0.07 * Math.sin(Math.PI * (0.12 + 0.88 * v)) + 0.002], { ...o, bone: ctx.bi.upperChest, seg: 8, sides: 8, up: [0, 0, 1] });
    }
  },
  scouter(ctx, p, o) {
    const H = ctx.head, e = H.eye, sg = p.right ? -1 : 1, x = sg * (H.r[0] + 0.012);
    ellipsoid(ctx.B, [x, e[1] - 0.005, H.c[2] - 0.005], [0.014, 0.026, 0.03], { ...o, mat: MAT.armor, col: hex(p.color ?? '#d8d8d0'), bone: ctx.bi.head, seg: 10, box: 0.6 });
    tube(ctx.B, [[x, e[1], H.c[2]], [x, e[1] + 0.004, e[2] + 0.01], [sg * (e[0] + 0.03), e[1] + 0.004, e[2] + 0.035]], () => 0.005, { ...o, mat: MAT.armor, col: hex(p.color ?? '#d8d8d0'), bone: ctx.bi.head, seg: 5, sides: 5 });
    ellipsoid(ctx.B, [sg * (e[0] + 0.004), e[1] + 0.002, e[2] + 0.04], [0.026, 0.017, 0.004], { mat: MAT.glow, col: hex(p.lens ?? '#30ff70'), bone: ctx.bi.head, seg: 10, box: 0.5, aux: 0.6, rough: 0.1 });
  },
  /** Extra eyes on the skull (Guldo). */
  eyes(ctx, p, o) {
    for (const [az, el, r] of p.at ?? [[55, 15, 0.02], [-55, 15, 0.02]]) {
      const q = scalp(ctx.head, az, el, 0.97), f = q.d, x = norm(cross([0, 1, 0], f)), y = cross(f, x);
      ctx.B.grid(12, 6, (u, v) => { const th = v * Math.PI, ph = u * TAU, d = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
        const w = add(add(scale(x, d[0]), scale(y, d[1])), scale(f, d[2])); return { p: madd(q.p, w, r * ctx.head.s), n: w, c: d }; },
      { wrap: true, flip: true, mat: MAT.eye, bone: ctx.bi.head, col: hex(p.color ?? '#401010'), rough: 0.08 });
    }
  },
  /** Generic ellipsoid or spike fixed to a bone near a canonical surface point. */
  stud(ctx, p, o) {
    for (const sg of p.mirror === false ? [1] : [1, -1]) {
      const s = ctx.surf.at(sg * p.at[0], p.at[1], p.at[2]), [j, w] = ctx.jw(s.i);
      const n = p.dir ? norm([sg * p.dir[0], p.dir[1], p.dir[2]]) : s.n, c = madd(s.p, n, p.lift ?? 0);
      const skin = () => (p.bone ? { bone: ctx.bi[p.bone] } : { j, w });
      if (p.spike) { const l = p.spike, bend = p.bend ? [sg * p.bend[0], p.bend[1], p.bend[2]] : [0, 0, 0];
        tube(ctx.B, [madd(c, n, -0.01), c, madd(c, n, l * 0.5), add(madd(c, n, l), bend)], v => (p.radius ?? 0.02) * (1 - v) + 0.001, { ...o, seg: 6, sides: 8, skin }); }
      else { const x = norm(cross(Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], n)), y = cross(n, x);
        ellipsoid(ctx.B, c, p.size ?? [0.04, 0.04, 0.02], { ...o, axes: [x, y, n], skin, seg: ctx.lod ? 8 : 14, box: p.box ?? 1 }); }
    }
  },
  /** Ring around a limb: cuffs, bracers, collars. */
  cuff(ctx, p, o) {
    const arm = (p.on ?? 'arm') === 'arm';
    for (const sg of p.on === 'neck' ? [1] : [1, -1]) {
      let a, b, bone;
      if (p.on === 'neck') { a = ctx.jp('neck'); b = ctx.jp('head'); bone = ctx.bi.neck; }
      else { const S = sg > 0 ? 'L' : 'R'; const [n0, n1] = arm ? (p.upper ? ['upperArm', 'foreArm'] : ['foreArm', 'hand']) : (p.upper ? ['thigh', 'shin'] : ['shin', 'foot']); a = ctx.jp(n0 + S); b = ctx.jp(n1 + S); bone = ctx.bi[n0 + S]; }
      const t0 = p.from ?? 0.6, t1 = p.to ?? 0.95, A = mix3(a, b, t0), Bp = mix3(a, b, t1);
      // measure limb radius
      let rad = 0, cnt = 0; const mid = mix3(A, Bp, 0.5), ax = norm(sub(b, a));
      for (let i = 0; i < ctx.kit.n; i += 2) { if (ctx.kit.joints[i * 4] !== bone) continue; const q = sub([ctx.pos[i * 3], ctx.pos[i * 3 + 1], ctx.pos[i * 3 + 2]], mid), al = dot(q, ax); if (Math.abs(al) > 0.03) continue; rad += len(madd(q, ax, -al)); cnt++; }
      rad = (cnt ? rad / cnt : 0.04) * (p.fit ?? 1.12) + (p.thick ?? 0.008);
      const cen = [0, 0, 0]; let c2 = 0;
      for (let i = 0; i < ctx.kit.n; i += 2) { if (ctx.kit.joints[i * 4] !== bone) continue; const q = [ctx.pos[i * 3], ctx.pos[i * 3 + 1], ctx.pos[i * 3 + 2]], al = dot(sub(q, mid), ax); if (Math.abs(al) > 0.03) continue; cen[0] += q[0]; cen[1] += q[1]; cen[2] += q[2]; c2++; }
      const shift = c2 ? madd(sub(scale(cen, 1 / c2), mid), ax, -dot(sub(scale(cen, 1 / c2), mid), ax)) : [0, 0, 0];
      const fl = p.flare ?? 0;
      tube(ctx.B, [add(A, shift), add(mid, shift), add(Bp, shift)], v => rad * (0.86 + 0.14 * Math.sin(Math.PI * clamp(v, 0, 1)) ** 0.5) * (1 + fl * (1 - v)) , { ...o, bone, seg: 6, sides: ctx.lod ? 8 : 14 });
    }
  },
  cape(ctx, p, o) {
    const l = p.length ?? 1.1, w = p.width ?? 0.75, nk = ctx.jp('neck'), back = ctx.surf.at(0, 1.4, -0.3).p, sh = Math.abs(ctx.jp('upperArmL')[0]);
    const top = [0, nk[1] - 0.03, back[2] + 0.01];
    const half = v => lerp(sh * 0.95, Math.max(w * 0.6, sh), v);
    const cols = [-1, 0, 1].map(k => makeChain(ctx, 'cape', 'upperChest', [0, 1, 2, 3, 4].map(i => add(top, [k * half(i / 4) * 0.7, -l * i / 4, -0.04 - i * 0.05])), 0.1));
    for (const under of [0, 1]) ctx.B.grid(12, 12, (u, v) => {
      const x = (u - 0.5) * 2, i = v * 4;
      const a = cols[1].skin(v), b = cols[x < 0 ? 0 : 2].skin(v), m = clamp(Math.abs(x) / 0.7, 0, 1);
      const skin = { j: [a.j[0], a.j[1], b.j[0], b.j[1]], w: [a.w[0] * (1 - m), a.w[1] * (1 - m), b.w[0] * m, b.w[1] * m] };
      return { p: add(top, [x * half(v), -l * v - x * x * 0.03 * (1 - v), -0.04 - i * 0.05 + x * x * 0.12 * (1 - v * 0.6) + Math.sin(u * 18) * 0.015 * v + under * 0.006]), ...skin, col: under ? hex(p.color2 ?? p.color ?? '#802020') : o.col };
    }, { ...o, flip: !!under });
  },
  /** Round emblem printed onto the outermost garment on chest or back. */
  emblem(ctx, p, o) {
    const [cx, cy, cz] = p.at ?? [0.1, 1.36, 0.3], r = p.radius ?? 0.04, sg = cz < 0 ? -1 : 1, C = ctx.C, outer = ctx.outer ?? ctx.pos;
    const near = [];
    for (let i = 0; i < ctx.kit.n; i++) { const x = C[i * 3] - cx, y = C[i * 3 + 1] - cy, z = C[i * 3 + 2]; if (Math.abs(x) < r + 0.05 && Math.abs(y) < r + 0.05 && z * sg > -0.02) near.push(i); }
    if (!near.length) return;
    // work in shaped space around the nearest vertex
    let c0 = near[0], bd = 9; for (const i of near) { const d = Math.hypot(C[i * 3] - cx, C[i * 3 + 1] - cy) - C[i * 3 + 2] * sg * 0.2; if (d < bd) { bd = d; c0 = i; } }
    const X = outer[c0 * 3], Y = outer[c0 * 3 + 1];
    const depth = (x, y) => { let best = -9, bi = c0, acc = 0, ws = 0;
      for (const i of near) { const d = Math.hypot(outer[i * 3] - x, outer[i * 3 + 1] - y), z = outer[i * 3 + 2] * sg; if (d < 0.04) { const w = 1 / (d * d + 1e-4); acc += z * w; ws += w; if (-d < best) { best = -d; bi = i; } } }
      return [(ws ? acc / ws : outer[c0 * 3 + 2] * sg) * sg, bi]; };
    ctx.B.grid(ctx.lod ? 12 : 20, 5, (u, v) => { const a = u * TAU, dx = Math.cos(a) * r * v, dy = Math.sin(a) * r * v, [z, bi] = depth(X + dx, Y + dy), [j, w] = ctx.jw(bi);
      return { p: [X + dx, Y + dy, z + sg * (p.lift ?? 0.006)], n: norm([dx * 3, dy * 3, sg]), uv: [0.5 + Math.cos(a) * v * 0.5 * sg, 0.5 + Math.sin(a) * v * 0.5], j, w }; },
      { ...o, mat: MAT.flat, aux: 2 + (p.glyph ?? 0), wrap: true, flip: sg > 0 });
  },
};
export const PART_TYPES = Object.keys(PARTS);

export function addParts(ctx, parts) {
  for (const p of parts) {
    const f = PARTS[p.type]; if (!f) throw new Error(`Unknown part "${p.type}"`);
    const m = p.mat ?? { pads: 'armor', tassets: 'armor', belt: 'cloth', tail: 'hide', horns: 'armor', crest: 'armor', wings: 'gem', cape: 'cloth', cuff: 'cloth', stud: 'gem' }[p.type] ?? 'armor';
    f(ctx, p, { mat: MAT[m] ?? 3, col: hex(p.color ?? '#cccccc'), rough: p.rough ?? { cloth: 0.85, armor: 0.32, gem: 0.18, hide: 0.42, metal: 0.3, leather: 0.45 }[m] ?? 0.5, aux: p.pattern ?? (m === 'glow' ? 1 : 0) });
  }
}
