// Garments, hair and accessories: decoding, refitting to a body and a face, and merging into few draw calls.
import * as THREE from '../gfx/three.js';
import { unpack } from './pack.js';
import { attr, computeNormals, expand, coverTris, packUV, compact, unitVectors, freeShared } from './base.js';
import { Grid, bindTo, nearest, expandHair } from './bind.js';
import { material } from './fabrics.js';
import { arrayTexture } from './textures.js';

const _c = new THREE.Color();
const lin = c => { _c.set(c); return [_c.r, _c.g, _c.b]; };
const NEUTRAL = [128, 128, 159, 0];
const ROWS = 1024;

/** Table of surface presets every garment reads. */
class Table {
  constructor() {
    this.data = new Float32Array(ROWS * 16); this.next = 0; this.free = [];
    const t = this.tex = new THREE.DataTexture(this.data, 4, ROWS, THREE.RGBAFormat, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  }
  take(n) {
    const i = this.free.findIndex(f => f[1] >= n);
    if (i >= 0) { const f = this.free[i], at = f[0]; f[0] += n; f[1] -= n; if (!f[1]) this.free.splice(i, 1); return at; }
    if (this.next + n > ROWS) return -1;
    this.next += n; return this.next - n;
  }
  give(at, n) { this.free.push([at, n]); }
  put(i, m, layer) {
    const c = lin(m.c), c2 = lin(m.c2);
    this.data.set([c[0], c[1], c[2], m.r, c2[0], c2[1], c2[2], m.r2 ?? m.r, m.mt || 0, m.sh || 0, m.cc || 0, m.wear, layer, m.layer, m.scale, m.kind + m.imp * 0.9], i * 16);
    this.tex.needsUpdate = true;
  }
}

export const wearList = rec => (rec.wear || []).map(s => (typeof s === 'string' ? { g: s } : s));

export class Wardrobe {
  static async load(buf, K, tex, tier) {
    const w = new Wardrobe(); Object.assign(w, { K, tex, tier, items: {}, cache: new Map(), table: new Table(), grids: {}, deltas: {}, clock: 0 });
    const pk = w.pk = await unpack(buf); w.meta = pk.meta; w.hcage = pk.view(pk.meta.hcage);
    for (const k in pk.meta.items) w.items[k] = { name: k, raw: pk.meta.items[k] };
    return w;
  }
  has(n) { return !!this.items[n]; }

  /** Fetches what a costume needs and builds its geometry ahead of use. */
  async prepare(rec, body, head, FP, k, from) {
    const key = this.key(rec, body, head, k, from);
    if (this.cache.has(key)) return this.cache.get(key);
    this.jobs ||= new Map();
    if (!this.jobs.has(key)) this.jobs.set(key, (async () => {
      const maps = [...new Set(wearList(rec).map(s => this.items[s.g]?.raw.map).filter(Boolean))];
      const big = maps.some(m => Object.values(this.items).some(i => i.raw.map === m && i.raw.big));
      const S = Math.min(this.tier.wear, big ? 1024 : 512);
      const [px] = await Promise.all([Promise.all(maps.map(m => this.tex.pixels(m, S))), ...this.hairs(rec).map(h => this.tex.load(this.items[h]?.raw.tex))]);
      const A = this.assemble(key, rec, body, head, FP, k, from, maps, px, S);
      this.jobs.delete(key); return A;
    })());
    return this.jobs.get(key);
  }
  key(rec, body, head, k, from) { return `${rec.key}|${body.name}|${head.name}|${k.toFixed(3)}|${from}`; }
  hairs(rec) { return [].concat(rec.hair || [], rec.beard || []).map(h => 'h_' + h); }

  item(name) {
    const it = this.items[name];
    if (!it) { if (!(this.warned ||= new Set()).has(name)) { this.warned.add(name); console.warn('cast: missing item', name); } return null; }
    if (it.pos) return it;
    const r = it.raw, pk = this.pk, V = k => (r[k] ? pk.view(r[k]) : null);
    Object.assign(it, r);
    if (r.kind === 'hair') { Object.assign(it, expandHair(pk, r, [])); it.scalp = V('scalp'); return it; }
    it.pos = pk.f32(r.pos, this.meta.qs);
    const dup = V('dup'); it.src = new Uint16Array(r.n + dup.length); for (let i = 0; i < r.n; i++) it.src[i] = i; it.src.set(dup, r.n);
    it.uv = pk.f32(r.uv, 1 / 65532); for (let i = 1; i < it.uv.length; i += 2) it.uv[i] = 1 - it.uv[i];
    it.lods = []; for (const l of r.lods) it.lods.push(l ? pk.view(l) : it.lods[it.lods.length - 1]);
    it.wl = it.lods.map(t => t.map(i => it.src[i]));
    it.nt = coverTris(it.wl[0], it.wl.slice(1), it.n);
    for (const k of ['slot', 'j', 'w', 'ao', 'scuff', 'cw', 'cuv']) it[k] = V(k);
    it.cloth = r.cloth ? { ...r.cloth, P: pk.view(r.cloth.P), j: pk.view(r.cloth.j), w: pk.view(r.cloth.w), free: pk.view(r.cloth.free) } : null;
    return it;
  }

  grid(ref) {
    if (this.grids[ref]) return this.grids[ref];
    if (ref !== '#head') return (this.grids[ref] = new Grid(this.K.bodies[ref].cage, 0.06));
    return (this.grids[ref] = new Grid(expand(this.hcage, this.K.face.pos, 3), 0.02));
  }
  faceGrid() { return (this._hg ||= new Grid(this.K.face.pos.subarray(0, this.K.face.nskin * 3), 0.01)); }
  cageDelta(ref, body) {
    const key = ref + '>' + body.name;
    if (this.deltas[key]) return this.deltas[key];
    const A = this.K.bodies[ref].cage, B = body.cage, D = new Float32Array(A.length);
    for (let i = 0; i < D.length; i++) D[i] = B[i] - A[i];
    return (this.deltas[key] = D);
  }
  headDelta(body, FP) {
    const F = this.K.face, c = this.hcage, D = new Float32Array(c.length * 3);
    for (let i = 0; i < c.length; i++) for (let a = 0; a < 3; a++) D[i * 3 + a] = FP[c[i] * 3 + a] - (F.pos[c[i] * 3 + a] * body.s + body.off[a]);
    return D;
  }
  refit(P, B, D, k) {
    const n = P.length / 3, out = new Float32Array(P.length);
    for (let i = 0; i < n; i++) {
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (D) for (let j = 0; j < 4; j++) { const w = B.bw[i * 4 + j] / 255; if (!w) continue; const c = B.bi[i * 4 + j] * 3; x += D[c] * w; y += D[c + 1] * w; z += D[c + 2] * w; }
      out[i * 3] = x * k; out[i * 3 + 1] = y * k; out[i * 3 + 2] = z * k;
    }
    return out;
  }
  /** Parts that lie on the skin, such as a chin strap or a moustache, follow each face closely. */
  hug(it, Q, FP, body, k, out) {
    const F = this.K.face, [y0, y1] = it.hug || [1e9, 0];
    const { bi, bw } = it.hugB ||= bindTo(this.faceGrid(), it.pos, it.beard ? 0.0015 : 0.004, 0.5);
    for (let i = 0; i < Q.length / 3; i++) {
      const t = Math.min(1, Math.max(0, (y0 - it.pos[i * 3 + 1]) / (y0 - y1))); if (t <= 0) continue;
      for (let a = 0; a < 3; a++) {
        let d = 0;
        for (let j = 0; j < 4; j++) { const c = bi[i * 4 + j] * 3 + a; d += (FP[c] - (F.pos[c] * body.s + body.off[a])) * bw[i * 4 + j] / 255; }
        out[i * 3 + a] += ((Q[i * 3 + a] + d) * k - out[i * 3 + a]) * t;
      }
    }
  }
  place(it, o, body, FP, k, A, spec) {
    const P = o.pos || o.P;
    if (it.space === 'head') {
      A.hd ||= this.headDelta(body, FP);
      o.B ||= bindTo(this.grid('#head'), P, 0.015, 0.7);
      const Q = new Float32Array(P.length); for (let i = 0; i < P.length; i++) Q[i] = P[i] * body.s + body.off[i % 3];
      if (spec?.rigid) {
        // spectacles and pipes keep their shape and move with the feature they rest on
        const d = spec.rigid; for (let i = 0; i < P.length; i++) Q[i] += d[i % 3];
        return this.refit(Q, null, null, k);
      }
      const out = this.refit(Q, o.B, A.hd, k);
      if (it.hug || it.beard) this.hug(it, Q, FP, body, k, out);
      return out;
    }
    if (it.ref === body.name) return this.refit(P, null, null, k);
    o.B ||= bindTo(this.grid(it.ref), P, o === it ? 0.01 : 0.02, 0.5);
    return this.refit(P, o.B, this.cageDelta(it.ref, body), k);
  }

  /** Offset that seats a rigid accessory on this face. */
  seat(it, body, head, FP) {
    const K = this.K, s = body.s;
    if (it.name === 'specs' || it.name === 'wire') {
      // follow the eyes, and keep the bridge on the nose
      const d = [0, 0, 0];
      for (let a = 1; a < 3; a++) d[a] = ((head.eyes[0][a] + head.eyes[1][a]) / 2 - (K.eyes0[0][a] + K.eyes0[1][a]) / 2) * s;
      const b = this.near([0, 0.303, 0.125]) * 3;
      d[2] = Math.max(d[2], FP[b + 2] - (K.face.pos[b + 2] * s + body.off[2]));
      return d;
    }
    if (it.name === 'pipe') {
      const b = this.near([-0.014, 0.232, 0.13]) * 3;
      return [0, 1, 2].map(a => FP[b + a] - (K.face.pos[b + a] * s + body.off[a]));
    }
    return null;
  }
  near(p) { return this.faceGrid().knn(p[0], p[1], p[2], 1).bi[0]; }

  assemble(key, rec, body, head, FP, k, from, maps, px, S) {
    const K = this.K, A = { key, refs: 0, t: ++this.clock, nDyn: 0, cloth: [], from, used: [], hairs: [], tex: [], scalp: null, maps: null, hd: null };
    // garment maps of this costume, one layer each after a neutral one
    const layer = {}, n = S * S * 4;
    if (maps.length && px.some(Boolean)) {
      const data = new Uint8Array(n * (maps.length + 1));
      const fill = new Uint32Array(new Uint8Array(NEUTRAL).buffer)[0]; new Uint32Array(data.buffer, 0, S * S).fill(fill);
      maps.forEach((m, i) => { if (px[i]) { data.set(px[i], n * (i + 1)); layer[m] = i + 1; } });
      A.maps = arrayTexture(data, S, maps.length + 1, false, Math.min(4, this.tex.q.aniso || 1));
    }
    const parts = [];
    for (const s of wearList(rec)) { const it = this.item(s.g); if (it) { parts.push({ s: { ...s, rigid: this.seat(it, body, head, FP) }, it }); A.used.push(it); } }
    if (parts.length) this.mergeWear(A, parts, rec, body, FP, k, layer);
    for (const h of this.hairs(rec)) {
      const it = this.item(h); if (!it) continue;
      A.used.push(it); A.tex.push(it.tex);
      const hr = { ...this.buildHair(A, it, body, FP, k), tex: it.tex, groom: !!it.raw.tiles, beard: !!it.beard };
      if (it.beard) {
        if (!it.fb) { const b = nearest(this.faceGrid(), it.pos); for (let i = 0; i < b.length; i++) b[i] = b[it.root[i]]; it.fb = b; }
        hr.bind = hr.keep ? Uint16Array.from(hr.keep, i => it.fb[i]) : it.fb;
      }
      A.hairs.push(hr);
      if (it.scalp) A.scalp = it.scalp;
    }
    A.hands = this.hands(body, k, from);
    A.hd = null; this.cache.set(key, A);
    return A;
  }

  hands(body, k, from) {
    const K = this.K, H = K.hands, P = body.hands.map(v => v * k), N = computeNormals(P, H.nt, new Float32Array(P.length), H.n);
    const thin = new Uint8Array(H.n * 4); for (let i = 0; i < H.n; i++) thin[i * 4] = H.thin[i];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(expand(H.src, P, 3), 3)); g.setAttribute('normal', attr(expand(H.src, N, 3), 3)); g.setAttribute('uv', packUV(H.uv));
    g.setAttribute('skinIndex', attr(expand(H.src, H.j, 4), 4)); g.setAttribute('skinWeight', attr(expand(H.src, H.w, 4), 4, true));
    g.setAttribute('aThin', attr(expand(H.src, thin, 4), 4, true));
    return compact(g, H.lods, from);
  }

  mergeWear(A, parts, rec, body, FP, k, layer) {
    const K = this.K, nb = K.bones.length;
    let nv = 0, bones = nb, rows = 0; const ni = [0, 0, 0];
    for (const p of parts) {
      nv += p.it.src.length; for (let l = 0; l < 3; l++) ni[l] += p.it.lods[l].length;
      if (p.it.cloth) bones += p.it.cloth.rows * p.it.cloth.cols;
      p.mats = (p.s.m || [p.s]).map(m => material(m, p.it.name, p.s.wear ?? rec.aged ?? 0)); rows += p.mats.length;
    }
    let row = this.table.take(rows);
    if (row < 0) { this.trim(0); row = Math.max(0, this.table.take(rows)); }
    A.rows = [row, rows];
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const J = new (bones > 256 ? Uint16Array : Uint8Array)(nv * 4), W = new Uint8Array(nv * 4), aW = new Float32Array(nv * 4), aG = new Float32Array(nv * 4);
    const idx = ni.map(() => []), lens = [];
    const armW = K.armW ||= armWeights(K);
    // the grain runs down the sleeves as it does down the body
    const sh = body.jb[K.bi.upperArmL], el = body.jb[K.bi.handL], turn = -Math.PI / 2 - Math.atan2(el.y - sh.y, el.x - sh.x), tc = Math.cos(turn), ts = Math.sin(turn);
    let o = 0;
    for (const { s, it, mats } of parts) {
      const P = this.place(it, it, body, FP, k, A, s), N = computeNormals(P, it.nt, new Float32Array(P.length), it.n);
      const base = row; mats.forEach(m => this.table.put(row++, m, layer[it.map] || 0));
      if (it.hat) A.hat = it.name;
      let cl = null;
      if (it.cloth) { const c = it.cloth; cl = { ...c, P: this.place(it, c, body, FP, k, A), base: nb + A.nDyn }; A.nDyn += c.rows * c.cols; A.cloth.push(cl); }
      const n = it.src.length, isLens = i => s.lens !== undefined && it.slot && it.slot[i] === s.lens;
      for (let i = 0; i < n; i++) {
        const v = it.src[i], d = o + i, slot = Math.min(it.slot ? it.slot[i] : 0, mats.length - 1), m = mats[slot];
        for (let a = 0; a < 3; a++) { pos[d * 3 + a] = P[v * 3 + a]; nor[d * 3 + a] = N[v * 3 + a]; }
        uv[d * 2] = it.uv[i * 2]; uv[d * 2 + 1] = it.uv[i * 2 + 1];
        for (let a = 0; a < 4; a++) { J[d * 4 + a] = it.j[v * 4 + a]; W[d * 4 + a] = it.w[v * 4 + a]; }
        if (cl && it.cw[v] > 0) clothBind(cl, it.cuv[v * 2] / 65535, it.cuv[v * 2 + 1] / 65535, it.cw[v] / 255, J, W, d * 4);
        const sc = it.scuff ? it.scuff[v] : 0;
        aW[d * 4] = base + slot; aW[d * 4 + 1] = 1 - (1 - (it.ao ? it.ao[v] / 252 : 1)) * (m.ao ?? 1); aW[d * 4 + 1] = Math.min(1, aW[d * 4 + 1]);
        aW[d * 4 + 2] = (sc >> 4) / 15; aW[d * 4 + 3] = (sc & 15) / 15;
        let arm = 0; for (let a = 0; a < 4; a++) arm += armW[it.j[v * 4 + a]] * it.w[v * 4 + a];
        let x = P[v * 3], y = P[v * 3 + 1];
        if (arm > 127) { const sg = x < 0 ? -1 : 1, ax = x * sg - sh.x * k, ay = y - sh.y * k; x = (tc * ax - ts * ay + sh.x * k) * sg; y = ts * ax + tc * ay + sh.y * k; }
        aG[d * 4] = x; aG[d * 4 + 1] = y; aG[d * 4 + 2] = P[v * 3 + 2]; aG[d * 4 + 3] = (m.tint ?? (slot === 0 && it === parts[0].it)) ? 1 : 0;
      }
      for (let l = 0; l < 3; l++) {
        const t = it.lods[l];
        for (let i = 0; i < t.length; i += 3) {
          if (isLens(t[i])) { if (l === 0) lens.push(t[i] + o, t[i + 1] + o, t[i + 2] + o); continue; }
          idx[l].push(t[i] + o, t[i + 1] + o, t[i + 2] + o);
        }
      }
      o += n;
    }
    const I = nv > 65535 ? Uint32Array : Uint16Array;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3)); g.setAttribute('uv', packUV(uv));
    g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
    g.setAttribute('aW', attr(aW, 4)); g.setAttribute('aG', attr(aG, 4));
    if (lens.length) {
      const lg = new THREE.BufferGeometry();
      for (const a of ['position', 'normal', 'skinIndex', 'skinWeight']) lg.setAttribute(a, g.attributes[a]);
      // lenses bulge a little, so that a highlight travels across them
      const ln = Float32Array.from(nor);
      for (const sg of [1, -1]) {
        const c = [0, 0, 0]; let cnt = 0; const ids = [...new Set(lens)].filter(i => pos[i * 3] * sg > 0);
        for (const i of ids) { for (let a = 0; a < 3; a++) c[a] += pos[i * 3 + a]; cnt++; }
        for (const i of ids) { ln[i * 3] = (pos[i * 3] - c[0] / cnt) * 12; ln[i * 3 + 1] = (pos[i * 3 + 1] - c[1] / cnt) * 12; ln[i * 3 + 2] = 1; }
      }
      lg.setAttribute('normal', attr(unitVectors(ln), 3));
      A.lens = compact(lg, [I.from(lens)]);
    }
    A.wear = compact(g, idx.map(t => I.from(t)), A.from);
  }

  buildHair(A, it, body, FP, k) {
    const n = it.n, tan = new Float32Array(n * 4), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { tan[i * 4] = it.tan[i * 3]; tan[i * 4 + 1] = it.tan[i * 3 + 1]; tan[i * 4 + 2] = it.tan[i * 3 + 2]; tan[i * 4 + 3] = 1; J[i * 4] = this.K.bi.head; W[i * 4] = 255; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(this.place(it, it, body, FP, k, A), 3)); g.setAttribute('normal', attr(unitVectors(Float32Array.from(it.nor)), 3));
    g.setAttribute('tangent', attr(tan, 4)); g.setAttribute('uv', packUV(it.uv)); g.setAttribute('aHair', attr(it.att, 4, true));
    g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
   
    return compact(g, it.lods.map(t => (n > 65535 ? t : Uint16Array.from(t))), Math.min(this.tier.head, 2));
  }

  hold(A) { A.refs++; A.t = ++this.clock; return A; }
  release(A) { if (A) { A.refs--; A.t = ++this.clock; } }
  drop(A) {
    for (const p of [A.wear, A.lens, A.hands, ...A.hairs]) if (p) freeShared(p); A.maps?.dispose();
    if (A.rows) this.table.give(...A.rows);
    this.cache.delete(A.key);
  }
  /** Frees costumes nobody wears, keeping the `keep` most recent. */
  trim(keep = 4) {
    const idle = [...this.cache.values()].filter(a => a.refs <= 0).sort((a, b) => b.t - a.t);
    for (const a of idle.slice(keep)) this.drop(a);
    const live = new Set(); for (const a of this.cache.values()) for (const it of a.used) live.add(it);
    for (const k in this.items) { const it = this.items[k]; if (it.pos && !live.has(it)) this.items[k] = { name: k, raw: it.raw }; }
  }
  dispose() { for (const a of [...this.cache.values()]) this.drop(a); this.table.tex.dispose(); }
}

function armWeights(K) {
  const w = new Float32Array(K.bones.length);
  for (let i = 0; i < w.length; i++) { const p = K.parents[i], n = K.bones[i]; w[i] = /^upperArm/.test(n) ? 1 : /^shoulderHalf/.test(n) ? 0.5 : p >= 0 && w[p] === 1 ? 1 : 0; }
  return w;
}

// Bind a vertex to the four surrounding cloth particles, blended with its body weights.
const _acc = new Map();
function clothBind(cl, u, v, w, J, W, o) {
  const R = cl.rows, C = cl.cols, fx = cl.closed ? u * C : u * (C - 1), fy = v * (R - 1);
  let x0 = Math.min(Math.floor(fx), cl.closed ? C - 1 : C - 2), y0 = Math.min(Math.floor(fy), R - 2); if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
  const x1 = C === 1 ? 0 : (x0 + 1) % C, y1 = Math.min(y0 + 1, R - 1), tx = C === 1 ? 0 : fx - x0, ty = fy - y0;
  _acc.clear(); const add = (j, a) => { if (a > 1e-4) _acc.set(j, (_acc.get(j) || 0) + a); };
  add(cl.base + y0 * C + x0, w * (1 - tx) * (1 - ty)); add(cl.base + y0 * C + x1, w * tx * (1 - ty)); add(cl.base + y1 * C + x0, w * (1 - tx) * ty); add(cl.base + y1 * C + x1, w * tx * ty);
  if (w < 1) for (let a = 0; a < 4; a++) add(J[o + a], (W[o + a] / 255) * (1 - w));
  const e = [..._acc].sort((p, q) => q[1] - p[1]).slice(0, 4); let s = 0; for (const p of e) s += p[1];
  let tot = 0; for (let a = 0; a < 4; a++) { J[o + a] = e[a] ? e[a][0] : 0; W[o + a] = e[a] ? Math.round((e[a][1] / s) * 255) : 0; tot += W[o + a]; }
  W[o] = Math.max(0, Math.min(255, W[o] + 255 - tot));
}
