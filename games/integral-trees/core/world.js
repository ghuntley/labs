// Collision for the places people fly through. Shapes are spheres, capsules and boxes.
// +Y is out from Voy, +X is east.
import { clamp, len, sub, add, madd, norm, dot, cross, qrot, qinv, qlook } from './math.js';

export class World {
  constructor(o = {}) {
    this.solids = []; this.zones = []; this.props = []; this.marks = {};
    this.center = o.center || [0, 0, 0]; this.radius = o.radius || 600;
    this.tide = o.tide || [0, 0, 0]; this.wind = o.wind || [0, 0, 0];
    this.inside = []; // hollow spaces: when present, bodies must stay within their union
    this.up = o.up || [0, 1, 0];
  }
  ball(c, r, o = {}) { const s = { t: 0, c, r, bc: c, br: r, ...o }; this.solids.push(s); return s; }
  cap(a, b, r, o = {}) { const s = { t: 1, a, b, r, r2: o.r2 ?? r, ...o }; s.bc = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; s.br = len(sub(a, b)) / 2 + Math.max(s.r, s.r2); this.solids.push(s); return s; }
  box(c, h, q = [0, 0, 0, 1], o = {}) { const s = { t: 2, c, h, q, qi: qinv(q), r: len(h), bc: c, br: len(h), ...o }; this.solids.push(s); return s; }
  zone(kind, c, r, o = {}) { const z = { kind, c, r, ...o }; this.zones.push(z); return z; }
  hollow(a, b, r) { this.inside.push({ a, b, r }); return this; }
  prop(kind, p, o = {}) { const pr = { kind, p, ...o }; this.props.push(pr); return pr; }
  mark(n, p) { this.marks[n] = p; return p; }

  /** Signed distance from p to one solid; writes the outward normal into n. */
  static sd(s, p, n) {
    if (s.t === 0) {
      const x = p[0] - s.c[0], y = p[1] - s.c[1], z = p[2] - s.c[2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6;
      n[0] = x / l; n[1] = y / l; n[2] = z / l; return l - s.r;
    }
    if (s.t === 1) {
      const ax = s.b[0] - s.a[0], ay = s.b[1] - s.a[1], az = s.b[2] - s.a[2];
      const px = p[0] - s.a[0], py = p[1] - s.a[1], pz = p[2] - s.a[2];
      const t = clamp((px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az || 1), 0, 1);
      const x = px - ax * t, y = py - ay * t, z = pz - az * t, l = Math.sqrt(x * x + y * y + z * z) || 1e-6;
      n[0] = x / l; n[1] = y / l; n[2] = z / l; return l - (s.r + (s.r2 - s.r) * t);
    }
    const l = qrot(s.qi, [p[0] - s.c[0], p[1] - s.c[1], p[2] - s.c[2]]);
    const dx = Math.abs(l[0]) - s.h[0], dy = Math.abs(l[1]) - s.h[1], dz = Math.abs(l[2]) - s.h[2];
    let d, m;
    if (dx > 0 || dy > 0 || dz > 0) {
      const ox = Math.max(dx, 0), oy = Math.max(dy, 0), oz = Math.max(dz, 0); d = Math.sqrt(ox * ox + oy * oy + oz * oz);
      m = [ox / d * Math.sign(l[0]), oy / d * Math.sign(l[1]), oz / d * Math.sign(l[2])];
    } else if (dx > dy && dx > dz) { d = dx; m = [Math.sign(l[0]) || 1, 0, 0]; }
    else if (dy > dz) { d = dy; m = [0, Math.sign(l[1]) || 1, 0]; }
    else { d = dz; m = [0, 0, Math.sign(l[2]) || 1]; }
    qrot(s.q, m, n); return d;
  }

  /** Distance to the nearest surface. */
  sd(p, n = [0, 1, 0], list = this.solids) {
    let best = 1e9, hit = null; const m = [0, 0, 0];
    for (const s of list) {
      if (s.off) continue;
      if (best < 1e9) { const x = p[0] - s.bc[0], y = p[1] - s.bc[1], z = p[2] - s.bc[2], R = best + s.br; if (x * x + y * y + z * z > R * R) continue; }
      const d = World.sd(s, p, m);
      if (d < best) { best = d; hit = s; n[0] = m[0]; n[1] = m[1]; n[2] = m[2]; }
    }
    if (this.inside.length) {
      let inner = 1e9; const k = [0, 0, 0];
      for (const h of this.inside) { const d = World.sd({ t: 1, a: h.a, b: h.b, r: h.r, r2: h.r }, p, m); if (d < inner) { inner = d; k[0] = -m[0]; k[1] = -m[1]; k[2] = -m[2]; } }
      if (-inner < best) { best = -inner; hit = WALL; n[0] = k[0]; n[1] = k[1]; n[2] = k[2]; }
    }
    this.hit = hit; return best;
  }

  /** Push a sphere out of everything solid. Returns the deepest contact normal or null. */
  collide(p, r) {
    let out = null; const n = [0, 0, 0];
    for (let it = 0; it < 2; it++) {
      let any = false;
      for (const s of this.solids) {
        if (s.off) continue;
        { const x = p[0] - s.bc[0], y = p[1] - s.bc[1], z = p[2] - s.bc[2], R = r + s.br; if (x * x + y * y + z * z > R * R) continue; }
        const d = World.sd(s, p, n);
        if (d < r) { const k = r - d; p[0] += n[0] * k; p[1] += n[1] * k; p[2] += n[2] * k; out = [n[0], n[1], n[2]]; any = true; }
      }
      if (this.inside.length) {
        let inner = 1e9; const k = [0, 0, 0];
        for (const h of this.inside) { const d = World.sd({ t: 1, a: h.a, b: h.b, r: h.r, r2: h.r }, p, n); if (d < inner) { inner = d; k[0] = n[0]; k[1] = n[1]; k[2] = n[2]; } }
        if (inner > -r) { const q = inner + r; p[0] -= k[0] * q; p[1] -= k[1] * q; p[2] -= k[2] * q; out = [-k[0], -k[1], -k[2]]; any = true; }
      }
      if (!any) break;
    }
    return out;
  }

  /** March a ray. Returns { t, p, n, s } or null. */
  ray(o, d, max, pad = 0) {
    let t = 0; const n = [0, 0, 0], p = [0, 0, 0];
    if (!this.solids.length && !this.inside.length) return null;
    const near = [];
    for (const s of this.solids) {
      if (s.off) continue;
      const x = s.bc[0] - o[0], y = s.bc[1] - o[1], z = s.bc[2] - o[2], R = s.br + pad + 0.1;
      const tc = clamp(x * d[0] + y * d[1] + z * d[2], 0, max), ex = x - d[0] * tc, ey = y - d[1] * tc, ez = z - d[2] * tc;
      if (ex * ex + ey * ey + ez * ez < R * R) near.push(s);
    }
    if (!near.length && !this.inside.length) return null;
    for (let i = 0; i < 96 && t <= max; i++) {
      p[0] = o[0] + d[0] * t; p[1] = o[1] + d[1] * t; p[2] = o[2] + d[2] * t;
      const s = this.sd(p, n, near) - pad;
      if (s < 0.05) return { t, p: [p[0], p[1], p[2]], n: [n[0], n[1], n[2]], s: this.hit };
      t += Math.max(s, 0.2);
    }
    return null;
  }
  clear(a, b) { const d = sub(b, a), l = len(d); return l < 0.01 || !this.ray(a, [d[0] / l, d[1] / l, d[2] / l], l); }
  zoneAt(p) { for (const z of this.zones) { const x = p[0] - z.c[0], y = p[1] - z.c[1], w = p[2] - z.c[2]; if (x * x + y * y + w * w < z.r * z.r) return z; } return null; }
  /** A free point near p. */
  free(p, r = 3) { const q = [p[0], p[1], p[2]]; for (let i = 0; i < 4; i++) if (!this.collide(q, r)) break; return q; }
}
const WALL = { t: 3, wall: true };

// ---------------------------------------------------------------- builders
/** A point on a vertical trunk of radius R around (cx, cz), `off` metres proud of the bark. */
export const onTrunk = (tr, ang, y, off = 0) => [tr.x + Math.cos(ang) * (tr.r + off), y, tr.z + Math.sin(ang) * (tr.r + off)];
export const trunkN = ang => [Math.cos(ang), 0, Math.sin(ang)];

export function trunk(w, x, z, r, y0 = -1500, y1 = 1500, o = {}) {
  w.cap([x, y0, z], [x, y1, z], r, { kind: 'trunk' });
  const tr = { x, z, r, y0, y1, ...o };
  w.prop('trunk', [x, 0, z], tr);
  (w.trunks ||= []).push(tr);
  return tr;
}
/** Something growing out of the bark. */
export function grow(w, tr, kind, ang, y, size, o = {}) {
  const n = trunkN(ang), p = onTrunk(tr, ang, y, o.off ?? 0);
  const pr = w.prop(kind, p, { n, s: size, ...o });
  if (o.solid) w.ball(madd(p, n, size * (o.solidAt ?? 0.5)), size * o.solid, { kind });
  return pr;
}
export function shelf(w, tr, ang, y, size, o = {}) {
  // a ledge of fan fungus or rock
  const n = trunkN(ang), c = onTrunk(tr, ang, y, size * 0.5);
  w.box(c, [size * 0.75, size * 0.1, size * 0.5], qlook(n), { kind: o.kind || 'fan' });
  return w.prop(o.kind || 'fan', onTrunk(tr, ang, y, 0), { n, s: size, ...o });
}
export function rock(w, c, r, o = {}) { w.ball(c, r * 0.85, { kind: 'rock' }); return w.prop('rock', c, { s: r, ...o }); }
export function pond(w, c, r, o = {}) { w.zone('water', c, r); return w.prop('pond', c, { s: r, ...o }); }
export function clump(w, c, r, o = {}) {
  w.ball(c, r * 0.72, { kind: 'foliage' });
  return w.prop('clump', c, { s: r, ...o });
}
export function slab(w, c, h, q, o = {}) { w.box(c, h, q, { kind: o.kind || 'bark' }); return w.prop(o.kind || 'slab', c, { h, q, ...o }); }
export function branch(w, a, b, r, r2 = r * 0.6, o = {}) { w.cap(a, b, r, { r2, kind: 'branch' }); return w.prop('branch', a, { b, r, r2, ...o }); }
