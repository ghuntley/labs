// Garments, hair and accessories: decoding, refitting to a body and merging into few draw calls.
import * as THREE from '../vendor/three.module.min.js';
import { unpack } from './pack.js';
import { computeNormals, expand, coverTris } from './kit.js';
import { skinGeometry, seamNormals } from './assemble.js';
import { TexArray } from './textures.js';
import { Cloth } from './cloth.js';
import { FABRICS, MATERIALS } from './materials.js';
import { buildGlasses } from './glasses.js';

const attr = (a, k, n = false) => new THREE.BufferAttribute(a, k, n);
const _c = new THREE.Color();
const _o = {};
const lin = c => { _c.set(c).getRGB(_o, THREE.SRGBColorSpace); return [_o.r, _o.g, _o.b]; };

export class Wardrobe {
  static async load(buf, K, tex, detail, q) {
    const w = new Wardrobe(); Object.assign(w, { K, tex, detail, q, items: {}, cache: new Map() });
    if (buf) {
      const pk = w.pk = await unpack(buf); w.meta = pk.meta;
      w.cage = pk.view(pk.meta.cage); w.hcage = pk.view(pk.meta.hcage);
      for (const k in pk.meta.items) w.items[k] = { name: k, raw: pk.meta.items[k] };
    }
    const big = detail >= 3;
    w.maps = new TexArray(tex, big ? 512 : detail >= 1 ? 256 : 64, big ? 40 : detail >= 1 ? 32 : 16, [128, 128, 159, 0]);
    w.fab = new TexArray(tex, detail >= 2 ? 256 : 64, Object.keys(FABRICS).length + 1, [128, 128, 128, 128], { repeat: true, alpha: 128 });
    w.fabLayer = {};
    return w;
  }
  has(n) { return !!this.items[n]; }
  fabric(n) {
    if (!FABRICS[n] || this.detail < 1) return 0;
    if (!this.fabLayer[n]) { const i = this.fab.layer(`fabric/${n}.webp`); this.fab.map.get(`fabric/${n}.webp`).pin = 1; this.fabLayer[n] = i; }
    return this.fabLayer[n];
  }
  item(name) {
    const it = this.items[name]; if (!it) { if (!this.warned?.has(name)) { (this.warned ||= new Set()).add(name); console.warn('cast: missing item', name); } return null; }
    if (it.pos) return it;
    const r = it.raw, pk = this.pk, V = k => (r[k] ? pk.view(r[k]) : null);
    Object.assign(it, r);
    it.pos = pk.f32(r.pos, this.meta.qs);
    const dup = V('dup'); it.src = new Uint16Array(r.n + dup.length); for (let i = 0; i < r.n; i++) it.src[i] = i; it.src.set(dup, r.n);
    it.uv = pk.f32(r.uv, 1 / 65535); it.lods = r.lods.map(l => pk.view(l));
    it.wl = it.lods.map(t => t.map(i => it.src[i]));
    for (const k of ['slot', 'j', 'w', 'ao', 'bi', 'bw', 'cw', 'hide', 'hair', 'tan', 'cuv', 'bv']) it[k] = V(k);
    if (r.cloth) { const c = r.cloth; it.cloth = { ...c, P: pk.view(c.P), j: pk.view(c.j), w: pk.view(c.w), bi: pk.view(c.bi), bw: pk.view(c.bw), free: pk.view(c.free) }; }
    if (r.dyn) it.dyn = r.dyn;
    return it;
  }
  warm(rec) {
    for (const g of rec.wear || []) { const it = this.items[g.g || g]; if (it?.raw.map) this.maps.layer(it.raw.map); for (const m of g.m || []) this.fabric(mat(m).f); }
    if (rec.hair) this.tex.slot('hair/strands.webp', { fill: 'clear' });
  }

  // displacement of cage points from the reference body to this one
  cageDelta(ref, body) {
    const key = ref + '>' + body.name; this._cd ||= {};
    if (this._cd[key]) return this._cd[key];
    const A = this.K.bodies[ref].pos, B = body.pos, c = this.cage, D = new Float32Array(c.length * 3);
    for (let i = 0; i < c.length; i++) for (let k = 0; k < 3; k++) D[i * 3 + k] = B[c[i] * 3 + k] - A[c[i] * 3 + k];
    return (this._cd[key] = D);
  }
  refit(P, bi, bw, D, k, out, o = 0) {
    const n = P.length / 3; out ||= new Float32Array(P.length);
    for (let i = 0; i < n; i++) {
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (D) for (let j = 0; j < 4; j++) { const w = bw[i * 4 + j] / 255; if (!w) continue; const c = bi[i * 4 + j] * 3; x += D[c] * w; y += D[c + 1] * w; z += D[c + 2] * w; }
      out[o + i * 3] = x * k; out[o + i * 3 + 1] = y * k; out[o + i * 3 + 2] = z * k;
    }
    return out;
  }

  assemble(rec, body, head, FP, k) {
    const key = rec.key + '|' + body.name + '|' + head.name + '|' + k.toFixed(3);
    let A = this.cache.get(key);
    if (A) { A.refs++; A.t = performance.now(); return A; }
    const K = this.K; A = { key, refs: 1, t: performance.now(), nDyn: 0, cloth: [], layers: [], geos: [] };
    const { N, seamN } = seamNormals(K, body, FP); A.seamN = seamN;
    const hidden = new Uint8Array(K.body.n); let anyHidden = false;
    const parts = [];
    for (const spec of rec.wear || []) {
      const s = typeof spec === 'string' ? { g: spec } : spec, it = this.item(s.g); if (!it) continue;
      if (it.hide && s.hide !== false) { anyHidden = true; for (let i = 0; i < hidden.length; i++) if (it.hide[i >> 3] & (128 >> (i & 7))) hidden[i] = 1; }
      parts.push({ s, it });
    }
    // garments are listed inside out: drop what an outer garment covers
    const over = new Uint8Array(K.body.n); let anyOver = false;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i], it = p.it;
      if (anyOver && it.bv && !it.cloth && p.s.cull !== false) {
        p.lods = it.lods.map((t, l) => { const w = it.wl[l], o = []; for (let j = 0; j < t.length; j += 3) if (!(over[it.bv[w[j]]] && over[it.bv[w[j + 1]]] && over[it.bv[w[j + 2]]])) o.push(t[j], t[j + 1], t[j + 2]); return Uint16Array.from(o); });
      }
      if (it.hide && p.s.cover !== false) { anyOver = true; for (let j = 0; j < over.length; j++) if (it.hide[j >> 3] & (128 >> (j & 7))) over[j] = 1; }
    }
    A.skin = rec.noSkin ? null : skinGeometry(K, body, k, anyHidden ? hidden : null, N);
    if (A.skin) A.geos.push(A.skin.geo);
    if (parts.length) this.mergeWear(A, parts, body, head, FP, k);
    if (rec.hair) this.buildHair(A, rec, body, head, FP, k);
    this.cache.set(key, A); this.gc();
    return A;
  }

  headDelta(body, FP) { // cage displacement from the template head (placed on this body) to the actual face
    const F = this.K.face, c = this.hcage, D = new Float32Array(c.length * 3);
    for (let i = 0; i < c.length; i++) for (let a = 0; a < 3; a++) D[i * 3 + a] = FP[c[i] * 3 + a] - (F.pos[c[i] * 3 + a] * body.s + body.off[a]);
    return D;
  }
  place(it, P, bi, bw, body, FP, k, A) {
    if (it.space === 'head') {
      A.hd ||= this.headDelta(body, FP);
      const Q = new Float32Array(P.length); for (let i = 0; i < P.length; i++) Q[i] = P[i] * body.s + body.off[i % 3];
      // scale the offsets with the head too
      return this.refit(Q, bi, bw, A.hd, k);
    }
    return this.refit(P, bi, bw, it.ref === body.name ? null : this.cageDelta(it.ref, body), k);
  }

  mergeWear(A, parts, body, head, FP, k) {
    const K = this.K, nb = K.bones.length;
    let nv = 0; const ni = [0, 0, 0];
    for (const p of parts) { nv += p.it.src.length; for (let l = 0; l < 3; l++) ni[l] += (p.lods || p.it.lods)[l].length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const J = new Uint16Array(nv * 4), W = new Uint8Array(nv * 4), col = new Uint8Array(nv * 4), col2 = new Uint8Array(nv * 4), mt = new Uint8Array(nv * 4), tx = new Float32Array(nv * 4);
    const idx = ni.map(n => (nv > 65535 ? new Uint32Array(n) : new Uint16Array(n))), io = [0, 0, 0];
    let o = 0;
    for (const { s, it, lods } of parts) {
      const P = this.place(it, it.pos, it.bi, it.bw, body, FP, k, A);
      if (s.inflate) { const N0 = computeNormals(P, it.wl[0], new Float32Array(P.length), it.n); for (let i = 0; i < P.length; i++) P[i] += N0[i] * s.inflate; }
      it.nt ||= coverTris(it.wl[0], it.wl.slice(1), it.n);
      const N = computeNormals(P, it.nt, new Float32Array(P.length), it.n);
      const mats = (s.m || [s]).map(mat), layer = it.map ? this.maps.layer(it.map) : 0;
      if (layer) { A.layers.push(it.map); this.maps.map.get(it.map).pin++; }
      const M = mats.map(m => ({ ...m, c: lin(m.c), c2: lin(m.c2 || m.c), f: this.fabric(m.f), sc: (it.uvm || 1) / ((FABRICS[m.f] || 0.05) * (m.fs || 1)) }));
      let cl = null;
      if (it.cloth) {
        const c = it.cloth, CP = this.place(it, c.P, c.bi, c.bw, body, FP, k, A);
        cl = { ...c, P: CP, base: nb + A.nDyn, spec: s }; A.nDyn += c.rows * c.cols; A.cloth.push(cl);
      }
      const n = it.src.length;
      if (n > (A.big || 0)) { A.big = n; A.tint = mats[0].c; }
      for (let i = 0; i < n; i++) {
        const v = it.src[i], d = o + i, m = M[Math.min(it.slot ? it.slot[i] : 0, M.length - 1)];
        for (let a = 0; a < 3; a++) { pos[d * 3 + a] = P[v * 3 + a]; nor[d * 3 + a] = N[v * 3 + a]; }
        uv[d * 2] = it.uv[i * 2]; uv[d * 2 + 1] = it.uv[i * 2 + 1];
        for (let a = 0; a < 4; a++) { J[d * 4 + a] = it.j[v * 4 + a]; W[d * 4 + a] = it.w[v * 4 + a]; }
        if (cl && it.cw[v] > 0) clothBind(cl, it.cuv[v * 2] / 65535, it.cuv[v * 2 + 1] / 65535, it.cw[v] / 255, J, W, d * 4);
        const ao = (it.ao ? it.ao[v] / 255 : 1);
        for (let a = 0; a < 3; a++) { col[d * 4 + a] = Math.min(255, m.c[a] * 255 + 0.5); col2[d * 4 + a] = Math.min(255, m.c2[a] * 255 + 0.5); }
        col[d * 4 + 3] = (1 - (1 - ao) * (m.ao ?? 1)) * 255; col2[d * 4 + 3] = (m.r2 ?? 1) * 255;
        mt[d * 4] = m.r * 255; mt[d * 4 + 1] = (m.mt || 0) * 255; mt[d * 4 + 2] = (m.sh || 0) * 255; mt[d * 4 + 3] = (m.cc || 0) * 255;
        tx[d * 4] = layer; tx[d * 4 + 1] = m.f; tx[d * 4 + 2] = m.sc; tx[d * 4 + 3] = m.wear ?? s.wear ?? 0;
      }
      for (let l = 0; l < 3; l++) { const t = (lods || it.lods)[l]; for (let i = 0; i < t.length; i++) idx[l][io[l] + i] = t[i] + o; io[l] += t.length; }
      o += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3)); g.setAttribute('uv', attr(uv, 2));
    g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
    g.setAttribute('aCol', attr(col, 4, true)); g.setAttribute('aCol2', attr(col2, 4, true)); g.setAttribute('aMat', attr(mt, 4, true)); g.setAttribute('aTex', attr(tx, 4));
    A.wear = { geo: g, lods: idx.map(i => attr(i, 1)) }; A.geos.push(g);
  }

  buildHair(A, rec, body, head, FP, k) {
    const list = [].concat(rec.hair).map(h => this.item(h)).filter(Boolean); if (!list.length) return;
    const K = this.K, nb = K.bones.length;
    let nv = 0; const ni = [0, 0, 0]; for (const it of list) { nv += it.src.length; for (let l = 0; l < 3; l++) ni[l] += it.lods[l].length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), hr = new Uint8Array(nv * 4);
    const J = new Uint16Array(nv * 4), W = new Uint8Array(nv * 4), idx = ni.map(n => new Uint32Array(n)), io = [0, 0, 0]; let o = 0;
    for (const it of list) {
      const P = this.place(it, it.pos, it.bi, it.bw, body, FP, k, A);
      let cl = null;
      if (it.cloth) { const c = it.cloth; cl = { ...c, P: this.place(it, c.P, c.bi, c.bw, body, FP, k, A), base: nb + A.nDyn, hair: true }; A.nDyn += c.rows * c.cols; A.cloth.push(cl); }
      for (let i = 0; i < it.src.length; i++) {
        const v = it.src[i], d = o + i;
        for (let a = 0; a < 3; a++) { pos[d * 3 + a] = P[v * 3 + a]; tan[d * 3 + a] = it.tan[v * 6 + a] / 127; nor[d * 3 + a] = it.tan[v * 6 + 3 + a] / 127; }
        uv[d * 2] = it.uv[i * 2]; uv[d * 2 + 1] = it.uv[i * 2 + 1];
        for (let a = 0; a < 4; a++) { hr[d * 4 + a] = it.hair[v * 4 + a]; J[d * 4 + a] = it.j ? it.j[v * 4 + a] : (a ? 0 : K.bi.head); W[d * 4 + a] = it.w ? it.w[v * 4 + a] : (a ? 0 : 255); }
        if (cl && it.cw[v] > 0) clothBind(cl, it.cuv[v * 2] / 65535, it.cuv[v * 2 + 1] / 65535, it.cw[v] / 255, J, W, d * 4);
      }
      for (let l = 0; l < 3; l++) { const t = it.lods[l]; for (let i = 0; i < t.length; i++) idx[l][io[l] + i] = t[i] + o; io[l] += t.length; }
      o += it.src.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3)); g.setAttribute('aTan', attr(tan, 3)); g.setAttribute('uv', attr(uv, 2));
    g.setAttribute('aHair', attr(hr, 4, true)); g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
    A.hair = { geo: g, lods: idx.map(i => attr(i, 1)) }; A.geos.push(g);
  }

  dress(fig, rec) {
    const A = fig.asm;
    if (A.wear) {
      const geo = fig.shareGeo(A.wear.geo, A.wear.lods);
      fig.wearMesh = fig.mesh(geo, fig.mat('wear', { tMaps: this.maps.u, tDetail: this.fab.u }, { tint: A.tint, params: { side: THREE.DoubleSide } }), 'wear');
      fig.lods.push({ geo, idx: A.wear.lods });
    }
    if (A.hair) {
      const geo = fig.shareGeo(A.hair.geo, A.hair.lods), hp = rec.hairP || {};
      const U = { tHair: this.tex.slot('hair/strands.webp', { fill: 'clear' }), uHairC: { value: new THREE.Color(rec.hairColor || '#1a1410') }, uHairC2: { value: new THREE.Color(hp.c2 || rec.hairColor || '#1a1410') },
        uHairP: { value: new THREE.Vector4(hp.rough ?? 0.45, hp.shine ?? 1, hp.c2 ? (hp.mix ?? 1) : 0, 0) } };
      fig.hairMesh = fig.mesh(geo, fig.mat('hair', U, { physical: false, params: { side: THREE.DoubleSide } }), 'hair');
      fig.hairMesh.customDepthMaterial = this.hairDepth();
      fig.lods.push({ geo, idx: A.hair.lods });
      if (this.detail >= 2 && fig.minLod === 0) {
        const m2 = fig.mesh(geo, fig.mat('hair', U, { physical: false, defines: { C_HAIRPASS2: 1 }, params: { side: THREE.DoubleSide, transparent: true, depthWrite: false } }), 'hair2', { shadow: false });
        m2.renderOrder = 1; m2.userData.maxLod = 0; m2.userData.fx = true;
      }
    }
    if (rec.glasses) buildGlasses(fig, rec.glasses, this);
    if (A.cloth.length) fig.cloth = new Cloth(fig, A.cloth, this.q.cloth ?? 1);
  }
  hairDepth() {
    if (this._hd) return this._hd;
    const m = this._hd = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), t = this.tex.slot('hair/strands.webp', { fill: 'clear' });
    m.onBeforeCompile = sh => {
      sh.uniforms.tHair = t;
      sh.vertexShader = 'attribute vec4 aHair; varying vec3 vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = vec3(uv, aHair.w);');
      sh.fragmentShader = 'uniform sampler2D tHair; varying vec3 vH;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(tHair, vH.xy).a * vH.z < 0.4) discard;');
    };
    return m;
  }
  release(A) { if (A) { A.refs--; A.t = performance.now(); } }
  gc() {
    if (this.cache.size <= 24) return;
    const idle = [...this.cache.values()].filter(a => a.refs <= 0).sort((a, b) => a.t - b.t);
    for (const a of idle.slice(0, this.cache.size - 24)) this.drop(a);
  }
  drop(a) { for (const g of a.geos) g.dispose(); for (const l of a.layers) { const e = this.maps.map.get(l); if (e) e.pin--; } this.cache.delete(a.key); }
  dispose() { for (const a of [...this.cache.values()]) this.drop(a); this._hd?.dispose(); }
}

export function mat(m) {
  if (typeof m === 'string') { const [n, c, c2] = m.split(':'); m = { t: n, c, c2 }; }
  const base = MATERIALS[m.t || 'cotton'] || MATERIALS.cotton;
  const o = { ...base }; for (const k in m) if (m[k] !== undefined) o[k] = m[k];
  o.c ||= '#444444'; o.c2 ||= o.c; return o;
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
