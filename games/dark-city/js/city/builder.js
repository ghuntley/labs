// Records the pieces of one building. Coordinates are metres in the building's frame:
// x across the front, z toward the street, y measured from the roof (shaft, top) or the ground (base).
import { PieceList } from './batch.js';
import * as L from './layout.js';
import { S } from './textures.js';
import { KIT } from './kit.js';
import { Mesher } from './mesh.js';

const refs = {};
export function refOf(t) {
  if (!refs[t]) { if (!KIT[t]) throw new Error('city: no template ' + t); const m = new Mesher(); KIT[t].fn(m); refs[t] = m.ref; }
  return refs[t];
}

// Colours are written as sRGB hex and stored as given; the shader squares them.
export const mixc = (a, b, t) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s; return o; };
export const shadec = (a, k) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.max(0, Math.min(255, Math.round(((a >> s) & 255) * k))) << s; return o; };
export const lin = c => [16, 8, 0].map(s => (((c >> s) & 255) / 255) ** 2);
export const sid = s => (typeof s === 'number' ? s : S[s] ?? S.concrete);

// Interns facade descriptors.
export class Facades {
  constructor(table) { this.table = table; this.map = new Map(); }
  get(d) {
    const key = JSON.stringify(d); let i = this.map.get(key); if (i !== undefined) return i;
    i = this.table.take(); this.map.set(key, i);
    const o = this.table.at(i), A = this.table.data;
    const v = [
      d.w ?? 0.45, d.h ?? 0.55, d.sill ?? 0.25, d.depth ?? 0.22,
      d.shape ?? 0, d.px ?? 1, d.py ?? 2, d.type ?? 0,
      ...lin(d.frame ?? 0x2a2620), d.fw ?? 0.06,
      ...lin(d.trimC ?? 0x8a8478), d.trim ?? 0,
      ...lin(d.altC ?? 0x555048), d.alt ?? 0,
      d.lit ?? 1, d.warm ?? 1, d.n ?? 1, d.gap ?? 0.25,
      d.room ?? 4, d.set ?? 0, sid(d.altS ?? 'trim'), sid(d.trimS ?? 'trim'),
      d.dress ?? 0.8, d.bars ?? 0, d.skip ?? 0, d.k ?? 1,
    ];
    A.set(v, o); this.table.dirty = true;
    return i;
  }
}

export const FACES = [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]; // nx, nz, yaw

export class Builder {
  constructor(ctx) {
    this.ctx = ctx; this.list = new PieceList(); this.rec = new Float32Array(L.STRIDE);
    this.vm = L.V_SHAFT; this.flags = 0; this.order = 0; this.key = -1; this.n = 0; this.lod = ctx.lod; this.r = ctx.r;
    this.mat = { s: 'concrete', c: 0x808080, s2: 'trim', c2: 0x909090 };
    this.lights = []; this.anchors = [];
  }
  use(m) { this.mat = { ...this.mat, ...m }; return this; }
  mode(vm, flags = 0) { this.vm = vm; this.flags = flags; this.order = 0; this.key = -1; return this; }

  // Generic piece. o: { s, c, s2, c2, k, m, q, r, f, yaw, tilt, order, key, seed, vm }
  put(t, x, y, z, sx, sy, sz, o = {}) {
    const R = this.rec, M = this.mat;
    let f = (o.vm ?? this.vm) | this.flags | (o.f || 0);
    if (o.nf) f &= ~o.nf;
    const yaw = o.yaw || 0;
    if (o.fit) f |= L.F_SX | L.F_SZ;
    R[0] = x; R[1] = y; R[2] = z; R[3] = yaw;
    R[4] = sx; R[5] = sy; R[6] = sz; R[7] = 0;
    R[8] = f; R[9] = L.packMat(o.k || 0, sid(o.s ?? M.s), sid(o.s2 ?? M.s2), o.m || 0);
    R[10] = o.c ?? M.c; R[11] = o.c2 ?? M.c2;
    const q = o.q, r = o.r;
    for (let i = 0; i < 4; i++) { R[12 + i] = q?.[i] || 0; R[16 + i] = r?.[i] || 0; }
    R[20] = o.seed ?? ((this.n * 0.6180339) % 1) * 97 + 1; R[21] = o.order ?? this.order; R[22] = o.tilt || 0; R[23] = o.key ?? this.key;
    this.n++;
    this.list.add(t, R);
    return this;
  }
  // Compound template at natural size times k.
  prop(t, x, y, z, o = {}) {
    const [a, b, c] = refOf(t), k = o.sc ?? 1, kk = Array.isArray(k) ? k : [k, k, k];
    return this.put(t, x, y, z, a * kk[0], b * kk[1], c * kk[2], { ...o, f: (o.f || 0) | L.F_RIGID });
  }
  box(x, y, z, w, h, d, o) { return this.put(this.lod === 0 && Math.min(w, h, d) > 0.12 ? 'bevel' : 'box', x, y, z, w, h, d, o); }

  // A frame on one face of a mass {x, z, w, d}. u runs left to right seen from outside, out leaves the wall.
  face(mass, i) {
    const [nx, nz, yaw] = FACES[i], hw = mass.w / 2, hd = mass.d / 2;
    const width = i % 2 ? mass.d : mass.w, cx = (mass.x || 0) + nx * hw, cz = (mass.z || 0) + nz * hd;
    const tx = Math.cos(yaw), tz = -Math.sin(yaw), B = this;
    const F = {
      i, width, yaw, nx, nz, cx, cz,
      at: (u, out = 0) => [cx + tx * u + nx * out, cz + tz * u + nz * out],
      put(t, u, y, out, sx, sy, sz, o = {}) { const [x, z] = F.at(u, out); return B.put(t, x, y, z, sx, sy, sz, { ...o, yaw: yaw + (o.yaw || 0) }); },
      box(u, y, w, h, d, o = {}) { return F.put(o.t || (B.lod === 0 ? 'wbevel' : 'wbox'), u, y, o.out || 0, w, h, d, o); },
      prop(t, u, y, out, o = {}) { const [x, z] = F.at(u, out); return B.prop(t, x, y, z, { ...o, yaw: yaw + (o.yaw || 0) }); },
    };
    return F;
  }
  fac(d) { return this.ctx.facades.get(d); }
  // Facade mass. For V_SPAN and V_SPANB, h is the top offset from the roof.
  mass(t, x, y, z, w, h, d, fd, o = {}) {
    const cols = o.cols ?? Math.max(1, Math.round((w - 2 * (o.margin ?? 0.6)) / (o.bay || 3)));
    const colz = o.colz ?? Math.max(1, Math.round((d - 2 * (o.margin ?? 0.6)) / (o.bay || 3)));
    return this.put(t, x, y, z, w, h, d, { fit: true, ...o, k: L.K_FACADE, q: [fd, cols, colz, o.id || 0], r: [o.margin ?? 0.6, o.rows || 0, o.top || 0, o.bot || 0] });
  }
  sign(text, o = {}) { return this.ctx.signs.get(text, o); }
  // Lettering on template t.
  text(t, x, y, z, w, h, d, str, o = {}) {
    const g = this.sign(str, { font: o.font || 'cond', vertical: o.vertical, track: o.track });
    if (!g) return null;
    const front = t === 'signbox' || t === 'signwall' || t === 'frontbox';
    this.put(t, x, y, z, w, h, d, { s: 'paint', s2: 'iron', c: 0xffb060, c2: 0x1a1a1a, ...o, k: L.K_SIGN, m: front ? 16 : 0, q: [g.u, g.v, g.w, g.h], r: [o.style ?? 0, o.gain ?? 1, g.aspect, o.flicker || 0] });
    return g;
  }
  glow(t, x, y, z, w, h, d, c, k = 1.5, o = {}) { return this.put(t, x, y, z, w, h, d, { ...o, k: L.K_GLOW, c, q: [k, o.blink || 0, o.rate || 1, o.phase || 0] }); }
  done() { return this.list.freeze(); }
}
