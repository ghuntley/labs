// Garments, hair and accessories: decoding, refitting to a body and merging into few draw calls.
import * as THREE from '../../gfx/three.js';
import { unpack } from './pack.js';
import { computeNormals, expand, coverTris } from './kit.js';
import { skinGeometry, seamNormals, packNormals, packUV, compact, withLods, freeShared } from './assemble.js';
import { TexArray, marksLayer } from './textures.js';
import { finishLevel, FAB_SLOTS } from './surface.js';
import { Cloth } from './cloth.js';
import { FABRICS, MATERIALS, RELIEF, PATTERNS, finishOf } from './materials.js';
import { buildGlasses } from './glasses.js';
import { Grid, bindTo, nearest, expandHair } from './bind.js';
import { Grooms, buildStrands, dressStrands } from './strands.js';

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
    // [size, most layers] of garment maps per tier
    const [ms, ml] = [[64, 16], [256, 40], [512, 24], [512, 48], [512, 64]][Math.min(4, detail)];
    w.maps = new TexArray(tex, ms, ml, [128, 128, 159, 0], { start: 12, step: 8 });
    w.fab = new TexArray(tex, detail >= 2 ? 256 : 128, detail >= 1 ? Object.keys(FABRICS).length + 1 : 1, [128, 128, 128, 128], { repeat: true, alpha: 128, start: 8, step: 6 });
    w.pat = new TexArray(tex, detail >= 2 ? 256 : 128, Object.keys(PATTERNS).length + 1, [0, 0, 128, 255], { repeat: true, alpha: 255, start: 4, step: 4 });
    w.patLayer = {};
    w.limit = [8, 12, 16, 24, 32][Math.min(4, detail)];
    w.fabLayer = {};
    w.finish = finishLevel(detail, !!q?.handheld);
    w.fabU = { value: new Float32Array(FAB_SLOTS) };
    w.grooms = new Grooms(tex.assets, tex, detail);
    if (detail >= 3 && tex.assets) {
      // close-up skin for the hands of the leads, fetched on desktop only
      try { const h = await unpack(await tex.assets.buffer('assets/cast/skin/hands.hi.bin')); if (h.meta.n === K.body.n) { w.hands = h.view(h.meta.q); tex.get('skin/hand.hi.webp'); tex.get('skin/hand_n.hi.webp'); } }
      catch (e) { console.warn('cast hands', e); }
    }
    return w;
  }
  has(n) { return !!this.items[n]; }
  /** Small garments, and on phones those of extras, share layers four at a time. */
  halfMap(it, rec) { return this.maps.size >= 512 && (it.raw.small || (this.detail === 2 && (!rec.lead || (this.maps.layers >= this.maps.cap - 6 && this.maps.next >= this.maps.cap - 6 && !it.raw.big)))); }
  mapLayer(it, rec) {
    const M = this.maps, path = it.map; if (!path) return 0;
    if (!M.map.has(path) && M.full && [...M.map.values()].every(e => e.pin)) {
      const idle = [...this.cache.values()].filter(a => a.refs <= 0 && a.layers.length).sort((a, b) => a.t - b.t);
      for (const a of idle.slice(0, 4)) this.drop(a);
    }
    return M.layer(path, null, this.halfMap(it, rec));
  }
  fabric(n) {
    if (!FABRICS[n] || this.detail < 1) return 0;
    if (!this.fabLayer[n]) { const i = this.fab.layer(`fabric/${n}.webp`); this.fab.map.get(`fabric/${n}.webp`).pin = 1; this.fabLayer[n] = i; this.fabU.value[i] = RELIEF.has(n) ? 1 : 0; }
    return this.fabLayer[n];
  }
  pattern(n) {
    if (!PATTERNS[n]) return 0;
    if (!this.patLayer[n]) { const p = `pattern/${n}.webp`; this.patLayer[n] = this.pat.layer(p); this.pat.map.get(p).pin = 1; }
    return this.patLayer[n];
  }
  grid(ref) {
    this._g ||= {};
    if (this._g[ref]) return this._g[ref];
    const head = ref === '#head', P = head ? this.K.face.pos : this.K.bodies[ref].pos, c = head ? this.hcage : this.cage, Q = new Float32Array(c.length * 3);
    for (let i = 0; i < c.length; i++) for (let a = 0; a < 3; a++) Q[i * 3 + a] = P[c[i] * 3 + a];
    return (this._g[ref] = { cage: new Grid(Q, head ? 0.02 : 0.06), body: head ? null : new Grid(P, 0.03) });
  }
  binding(it, P, soft) {
    const head = it.space === 'head', g = this.grid(head ? '#head' : it.ref).cage;
    if (!head) return bindTo(g, P, soft || 0.01, 0.5);
    if (it.kind !== 'hair' || it.face) return bindTo(g, P, 0.015, 0.7);
    // hair hanging below the skull moves with the part of the head it falls from
    const Q = Float32Array.from(P); for (let i = 1; i < Q.length; i += 3) Q[i] = Math.max(Q[i], 0.27);
    return bindTo(g, Q, 0.015, 0.7);
  }
  item(name) {
    const it = this.items[name]; if (!it) { if (!this.warned?.has(name)) { (this.warned ||= new Set()).add(name); console.warn('cast: missing item', name); } return null; }
    if (it.pos) return it;
    const r = it.raw, pk = this.pk, V = k => (r[k] ? pk.view(r[k]) : null);
    Object.assign(it, r);
    if (r.kind === 'hair') {
      Object.assign(it, expandHair(pk, r, this.meta.tiles));
      if (r.cloth) { it.cloth = this.cloth(it, r.cloth); hairCloth(it); }
      return it;
    }
    it.pos = pk.f32(r.pos, this.meta.qs);
    const dup = V('dup'); it.src = new Uint16Array(r.n + dup.length); for (let i = 0; i < r.n; i++) it.src[i] = i; it.src.set(dup, r.n);
    it.uv = pk.f32(r.uv, 1 / 65532);
    it.lods = []; for (const l of r.lods) it.lods.push(l ? pk.view(l) : it.lods[it.lods.length - 1]);
    it.wl = it.lods.map(t => t.map(i => it.src[i]));
    for (const k of ['slot', 'j', 'w', 'ao', 'scuff', 'cw', 'hide', 'cuv']) it[k] = V(k);
    if (r.cloth) it.cloth = this.cloth(it, r.cloth);
    return it;
  }
  cloth(it, c) { return { ...c, P: this.pk.view(c.P), j: this.pk.view(c.j), w: this.pk.view(c.w), free: this.pk.view(c.free) }; }
  bound(o, it, soft) { if (!o.bi) Object.assign(o, this.binding(it, o.pos || o.P, soft)); return o; }
  bodyVerts(it) { return (it.bv ||= nearest(this.grid(it.ref).body, it.pos)); }

  warm(rec) {
    for (const g of rec.wear || []) { const it = this.items[g.g || g]; if (it?.raw.map && !this.maps.full) this.maps.layer(it.raw.map, null, this.halfMap(it, rec)); if (it?.raw.cmap && !this.maps.full) this.maps.layer(it.raw.cmap, null, this.halfMap(it, rec)); for (const m of g.m || []) { const q = mat(m); this.fabric(q.f); if (q.pat) this.pattern(q.pat); } }
    if (rec.strands && this.tex.assets) { this.grooms.load(rec.strands); return; }
    for (const h of [].concat(rec.hair || [], rec.beard || [])) { const t = this.items[h]?.raw.tex; if (t) this.tex.get(t, rec.lead); }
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

  /** from: finest LOD the body and clothes will be drawn at; finer ones are left out. */
  assemble(rec, body, head, FP, k, from = 0) {
    const G = rec.strands ? this.grooms.get(rec.strands) : null;
    const key = rec.key + '|' + body.name + '|' + head.name + '|' + k.toFixed(3) + '|' + from + (G ? '|g' : '');
    let A = this.cache.get(key);
    if (A) { A.refs++; A.t = performance.now(); return A; }
    const K = this.K; A = { key, id: rec.id, refs: 1, t: performance.now(), nDyn: 0, cloth: [], layers: [], geos: [], from, used: [], lead: rec.lead, aged: rec.aged || 0 };
    const { N, seamN } = seamNormals(K, body, FP); A.seamN = seamN;
    const hidden = new Uint8Array(K.body.n); let anyHidden = false;
    const parts = [];
    for (const spec of rec.wear || []) {
      const s = typeof spec === 'string' ? { g: spec } : spec, it = this.item(s.g); if (!it) continue;
      if (it.hide && s.hide !== false) { anyHidden = true; for (let i = 0; i < hidden.length; i++) if (it.hide[i >> 3] & (128 >> (i & 7))) hidden[i] = 1; }
      parts.push({ s, it }); A.used.push(it);
    }
    // An open coat may part around the legs only when the body beneath it is dressed.
    for (let i = 0; i < parts.length; i++) {
      const c = parts[i].it.cloth; if (!c || c.closed || c.arc !== undefined || c.cols < 8) continue;
      const hip = body.jt[K.bi.thighL].y, top = hip + 0.3 * body.h / 1.8, low = hip - 0.3 * body.h / 1.8;
      let reach = low; const spans = parts.slice(0, i).filter(p => p.it.ref && !p.it.cloth).map(p => this.span(p.it, body)).sort((a, b) => a[0] - b[0]);
      for (const [lo, hi] of spans) if (lo <= reach + 0.03 && hi > reach) reach = hi;
      parts[i].dressed = reach >= top;
      // close the seam of bare skin where a shirt meets the trousers
      if (parts[i].dressed) { anyHidden = true; const P = body.pos, lim = 0.26 * body.h / 1.8; for (let v = 0; v < hidden.length; v++) { const y = P[v * 3 + 1]; if (y > low && y < hip + 0.22 * body.h / 1.8 && Math.abs(P[v * 3]) < lim) hidden[v] = 1; } }
    }
    // garments are listed inside out: drop what an outer garment covers
    const over = new Uint8Array(K.body.n); let anyOver = false;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i], it = p.it;
      if (anyOver && it.ref && !it.cloth && !it.keep && p.s.cull !== false) {
        this.bodyVerts(it);
        p.lods = it.lods.map((t, l) => { const w = it.wl[l], o = []; for (let j = 0; j < t.length; j += 3) if (!(over[it.bv[w[j]]] && over[it.bv[w[j + 1]]] && over[it.bv[w[j + 2]]])) o.push(t[j], t[j + 1], t[j + 2]); return Uint16Array.from(o); });
      }
      if (it.hide && p.s.cover !== false) { anyOver = true; for (let j = 0; j < over.length; j++) if (it.hide[j >> 3] & (128 >> (j & 7))) over[j] = 1; }
    }
    A.tuck = Math.max(0, ...parts.map(p => p.it.tuck || 0));
    A.skin = rec.noSkin ? null : skinGeometry(K, body, k, anyHidden ? hidden : null, N, from, A.tuck, from === 0 && rec.hero ? this.hands : null);
    if (A.skin) A.geos.push(A.skin.geo);
    if (parts.length) this.mergeWear(A, parts, body, head, FP, k);
    A.hairs = []; A.hat = parts.some(p => p.it.hat);
    if (G) {
      A.groom = rec.strands;
      // close-ups show the finest cards wherever the full face is drawn
      const hf = this.detail >= 1 && !rec.extra ? 0 : from;
      const over = A.wear ? (P, R) => overHair(A.collar ||= collarOf(A.wear.geo.attributes.position.array, body, k), P, 0, R, 0.008) : null;
      for (const p of G.parts) if ((p.kind !== 'hair' || rec.hair) && (p.kind !== 'beard' || rec.beard)) A.hairs.push(buildStrands(this, A, G, p, body, FP, k, hf, { clothBind, hairCloth, restOnBack, over, head: head.name }));
    }
    const byTex = {}; for (const h of G ? [] : [].concat(rec.hair || [], rec.beard || [])) { const it = this.item(h); if (it) { (byTex[it.tex || 'hair/strands.webp'] ||= []).push(it); A.used.push(it); } }
    for (const t in byTex) {
      const h = { ...this.buildHair(A, byTex[t], body, FP, k), tex: t, face: !!byTex[t][0].face, groom: !!byTex[t][0].raw.tiles, beard: !!byTex[t][0].beard };
      if (h.beard) h.bind = this.beardBind(byTex[t][0]);
      else if (h.face) h.bind = nearest(new Grid(FP.subarray(0, K.face.nskin * 3), 0.015), h.geo.attributes.position.array.map(v => v / k));
      A.hairs.push(h);
      for (const it of byTex[t]) if (it.raw.scalp) { const s = this.pk.view(it.raw.scalp); if (!A.scalp) A.scalp = Uint8Array.from(s); else for (let i = 0; i < s.length; i++) A.scalp[i] = Math.max(A.scalp[i], s[i]); }
    }
    A.hd = null; this.cache.set(key, A); this.gc();
    return A;
  }

  /** Height range an inner garment covers over the middle of the body. */
  span(it, body) {
    if (!it.span) { const P = it.pos, ref = this.K.bodies[it.ref], lim = 0.12 * ref.h / 1.8; let lo = 1e9, hi = -1e9; for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i]) < lim) { lo = Math.min(lo, P[i + 1]); hi = Math.max(hi, P[i + 1]); } const f = 1 / ref.h; it.span = [lo * f, hi * f]; }
    return [it.span[0] * body.h, it.span[1] * body.h];
  }
  headDelta(body, FP) { // cage displacement from the template head (placed on this body) to the actual face
    const F = this.K.face, c = this.hcage, D = new Float32Array(c.length * 3);
    for (let i = 0; i < c.length; i++) for (let a = 0; a < 3; a++) D[i * 3 + a] = FP[c[i] * 3 + a] - (F.pos[c[i] * 3 + a] * body.s + body.off[a]);
    return D;
  }
  /** Parts of headwear that lie on the skin, such as a chin strap, follow each face closely. it.hug: [from, to] heights. */
  faceGrid() { return (this._hg ||= new Grid(this.K.face.pos.subarray(0, this.K.face.nskin * 3), 0.01)); }
  hug(it, Q, FP, body, k, out) {
    const F = this.K.face, [y0, y1] = it.hug || [1e9, 0];
    it.hugB ||= bindTo(this.faceGrid(), it.pos, it.beard ? 0.0015 : 0.004, 0.5);
    const { bi, bw } = it.hugB;
    for (let i = 0; i < Q.length; i += 3) {
      const t = Math.min(1, Math.max(0, (y0 - it.pos[i + 1]) / (y0 - y1))); if (t <= 0) continue;
      for (let a = 0; a < 3; a++) {
        let d = 0;
        for (let j = 0; j < 4; j++) { const c = bi[(i / 3) * 4 + j] * 3 + a; d += (FP[c] - (F.pos[c] * body.s + body.off[a])) * bw[(i / 3) * 4 + j] / 255; }
        out[i + a] += ((Q[i + a] + d) * k - out[i + a]) * t;
      }
    }
  }
  /** Each tuft of a groomed beard moves whole with the skin at its root. */
  beardBind(it) {
    if (it.fb) return it.fb;
    const b = nearest(this.faceGrid(), it.pos); for (let i = 0; i < b.length; i++) b[i] = b[it.root[i]];
    return (it.fb = b);
  }
  place(it, o, body, FP, k, A) {
    const P = o.pos || o.P, soft = o === it ? 0 : 0.02;
    if (it.space === 'head') {
      A.hd ||= this.headDelta(body, FP); this.bound(o, it);
      const Q = new Float32Array(P.length); for (let i = 0; i < P.length; i++) Q[i] = P[i] * body.s + body.off[i % 3];
      const out = this.refit(Q, o.bi, o.bw, it.rigid ? null : A.hd, k);
      if ((it.hug || it.beard) && o === it) this.hug(it, Q, FP, body, k, out);
      return out;
    }
    if (it.ref === body.name) return this.refit(P, null, null, null, k);
    this.bound(o, it, soft);
    return this.refit(P, o.bi, o.bw, this.cageDelta(it.ref, body), k);
  }

  mergeWear(A, parts, body, head, FP, k) {
    const K = this.K, nb = K.bones.length;
    let nv = 0; const ni = [0, 0, 0];
    for (const p of parts) { nv += p.it.src.length; for (let l = 0; l < 3; l++) ni[l] += (p.lods || p.it.lods)[l].length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    let bones = nb; for (const p of parts) if (p.it.cloth) bones += p.it.cloth.rows * p.it.cloth.cols;
    const J = new (bones > 256 ? Uint16Array : Uint8Array)(nv * 4), W = new Uint8Array(nv * 4), col = new Uint8Array(nv * 4), col2 = new Uint8Array(nv * 4), mt = new Uint8Array(nv * 4), tx = new Float32Array(nv * 4), fin = new Uint8Array(nv * 4), pat = new Float32Array(nv * 4), col3 = new Uint8Array(nv * 4);
    const idx = ni.map(n => (nv > 65535 ? new Uint32Array(n) : new Uint16Array(n))), io = [0, 0, 0];
    const armW = K.armW ||= armWeights(K);
    const sh = body.jb[K.bi.upperArmL], el = body.jb[K.bi.handL];
    A.arm = new THREE.Vector4(sh.x * k, sh.y * k, -Math.PI / 2 - Math.atan2(el.y - sh.y, el.x - sh.x), 0);
    let o = 0;
    for (const { s, it, lods, dressed } of parts) {
      const P = this.place(it, it, body, FP, k, A);
      if (s.inflate) { const N0 = computeNormals(P, it.wl[0], new Float32Array(P.length), it.n); for (let i = 0; i < P.length; i++) P[i] += N0[i] * s.inflate; }
      it.nt ||= coverTris(it.wl[0], it.wl.slice(1), it.n);
      const N = computeNormals(P, it.nt, new Float32Array(P.length), it.n);
      const mats = (s.m || [s]).map(mat), lay = this.mapLayer(it, A);
      if (lay) { A.layers.push(it.map); this.maps.map.get(it.map).pin++; }
      const clay = it.cmap && s.cmap !== false ? this.mapLayer({ map: it.cmap, raw: it.raw }, A) : 0;
      if (clay) { A.layers.push(it.cmap); this.maps.map.get(it.cmap).pin++; }
      const M = mats.map(m => {
        const F = finishOf(s.wear !== undefined && m.wear === undefined ? { ...m, wear: s.wear } : m, it.name, A.aged);
        return { ...m, c: lin(m.c), c2: lin(m.c2 || m.c), c3: lin(m.c3 || m.c2 || m.c), pl: m.pat ? this.pattern(m.pat) : 0, ps: 1 / ((PATTERNS[m.pat] || 0.1) * (m.ps || 1)), f: this.fabric(m.f) + 32 * F.kind, sc: 1 / ((FABRICS[m.f] || 0.05) * (m.fs || 1)), F };
      });
      let cl = null;
      if (it.cloth) {
        const c = it.cloth, CP = this.place(it, c, body, FP, k, A);
        cl = { ...c, P: CP, base: nb + A.nDyn, spec: s }; if (dressed === false) cl.part = 0; A.nDyn += c.rows * c.cols; A.cloth.push(cl);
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
        tx[d * 4] = lay; tx[d * 4 + 1] = m.f; tx[d * 4 + 2] = m.sc; tx[d * 4 + 3] = m.F.wear;
        pat[d * 4] = m.cmap === false ? 0 : clay; pat[d * 4 + 1] = m.pl; pat[d * 4 + 2] = m.ps; pat[d * 4 + 3] = m.pr || 0;
        for (let a = 0; a < 3; a++) col3[d * 4 + a] = Math.min(255, m.c3[a] * 255 + 0.5);
        col3[d * 4 + 3] = (m.pk ?? 1) * 255;
        const sc = it.scuff ? it.scuff[v] : 0;
        fin[d * 4] = (sc >> 4) * 17; fin[d * 4 + 1] = (sc & 15) * 17; fin[d * 4 + 2] = Math.min(255, m.F.imp * 255);
        let arm = 0; for (let a = 0; a < 4; a++) arm += armW[it.j[v * 4 + a]] * it.w[v * 4 + a];
        fin[d * 4 + 3] = Math.min(255, arm);
      }
      for (let l = 0; l < 3; l++) { const t = (lods || it.lods)[l]; for (let i = 0; i < t.length; i++) idx[l][io[l] + i] = t[i] + o; io[l] += t.length; }
      o += n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', packNormals(nor)); g.setAttribute('uv', packUV(uv));
    g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
    g.setAttribute('aCol', attr(col, 4, true)); g.setAttribute('aCol2', attr(col2, 4, true)); g.setAttribute('aMat', attr(mt, 4, true)); g.setAttribute('aTex', attr(tx, 4)); g.setAttribute('aFin', attr(fin, 4, true));
    g.setAttribute('aPat', attr(pat, 4)); g.setAttribute('aCol3', attr(col3, 4, true));
    A.wear = compact(g, idx, A.from); A.geos.push(g);
  }

  buildHair(A, list, body, FP, k) {
    const K = this.K, nb = K.bones.length;
    let nv = 0; const ni = [0, 0, 0]; for (const it of list) { nv += it.n; for (let l = 0; l < 3; l++) ni[l] += it.lods[l].length; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), hr = new Uint8Array(nv * 4);
    let bones = nb + A.nDyn; for (const it of list) if (it.cloth) bones += it.cloth.rows * it.cloth.cols;
    const J = new (bones > 256 ? Uint16Array : Uint8Array)(nv * 4), W = new Uint8Array(nv * 4), idx = ni.map(n => new (nv > 65535 ? Uint32Array : Uint16Array)(n)), io = [0, 0, 0]; let o = 0;
    for (const it of list) {
      pos.set(this.place(it, it, body, FP, k, A), o * 3);
      const over = it.cloth && it.cloth.cols > 1 && A.wear ? (A.collar ||= collarOf(A.wear.geo.attributes.position.array, body, k)) : null;
      if (over) overHair(over, pos, o * 3, it.pos);
      if (A.hat && !it.face) underHat(pos, o * 3, it.pos, body.s * k); nor.set(it.nor, o * 3); tan.set(it.tan, o * 3); uv.set(it.uv, o * 2); hr.set(it.att, o * 4);
      let cl = null;
      if (it.cloth) { const c = it.cloth; cl = { ...c, ...restOnBack(c, K), P: this.place(it, c, body, FP, k, A), base: nb + A.nDyn, hair: true };
        if (over) overHair(over, cl.P, 0, c.P); A.nDyn += c.rows * c.cols; A.cloth.push(cl); }
      for (let v = 0; v < it.n; v++) {
        const d = (o + v) * 4; J[d] = K.bi.head; W[d] = 255;
        if (cl && it.cw[v] > 0) clothBind(cl, it.cuv[v * 2], it.cuv[v * 2 + 1], it.cw[v], J, W, d);
      }
      for (let l = 0; l < 3; l++) { const t = it.lods[l]; for (let i = 0; i < t.length; i++) idx[l][io[l] + i] = t[i] + o; io[l] += t.length; }
      o += it.n;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', packNormals(nor)); g.setAttribute('aTan', packNormals(tan)); g.setAttribute('uv', packUV(uv));
    g.setAttribute('aHair', attr(hr, 4, true)); g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
    A.geos.push(g); return withLods(g, idx);
  }

  dress(fig, rec) {
    const A = fig.asm;
    if (A.wear) {
      const geo = fig.shareGeo(A.wear);
      fig.wearMesh = fig.mesh(geo, fig.mat('wear', { tMaps: this.maps.u, tDetail: this.fab.u, tPat: this.pat.u, uFab: this.fabU, uArm: { value: A.arm }, ...(this.finish ? { tMarks: marksLayer(this.tex, this.detail) } : {}) }, { tint: A.tint, finish: this.finish, params: { side: THREE.DoubleSide } }), 'wear');
      fig.lods.push({ geo, idx: A.wear.lods, L: A.wear.L });
      if (A.tuck) fig.wearMesh.material.userData.tuck = A.tuck;
    }
    for (const hr of A.hairs) {
      if (hr.strands) { dressStrands(this, fig, rec, hr); continue; }
      const geo = fig.shareGeo(hr), hp = hr.face ? (hr.beard ? { rough: 0.6, shine: 0.5, ...rec.beardP } : {}) : rec.hairP || {};
      const hc = (hr.face && rec.groom?.beardColor) || rec.hairColor || '#1a1410';
      if (hr.face) this.followFace(fig, geo, hr);
      const U = { tHair: this.tex.get(hr.tex, rec.lead), uHairC: { value: new THREE.Color(hc) }, uHairC2: { value: new THREE.Color(hp.c2 || hc) },
        uHairP: { value: new THREE.Vector4(hp.rough ?? 0.45, hp.shine ?? 1, hp.c2 ? (hp.mix ?? 1) : 0, this.detail >= 2 && fig.headMin === 0 ? 0.8 : 0.42) } };
      const defines = hr.groom ? { C_GROOM: 1, ...(hr.beard ? { C_BEARD: 1 } : {}) } : {}, off = hr.groom ? { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } : {};
      const soft = this.detail >= 2 && fig.headMin === 0;
      if (hr.beard && !soft) {
        // without the second pass a beard is blended over the skin in one, since a cut-out edge would look harsh
        U.uHairP.value.w = 1.1;
        const hm = fig.mesh(geo, fig.mat('hair', U, { physical: false, defines: { ...defines, C_HAIRPASS2: 1 }, params: { side: THREE.DoubleSide, ...off, transparent: true, depthWrite: false, forceSinglePass: true } }), 'hair', { shadow: false });
        fig.hairMesh ||= hm; hm.renderOrder = 1; fig.lods.push({ geo, idx: hr.lods, L: hr.L, head: true, cut: null });
        continue;
      }
      const hm = fig.mesh(geo, fig.mat('hair', U, { physical: false, defines, params: { side: THREE.DoubleSide, ...off } }), 'hair'); fig.hairMesh ||= hm;
      hm.customDepthMaterial = this.hairDepth(U.tHair);
      // a beard keeps its blended edge out to middle distance
      const softTo = hr.beard ? 1 : 0;
      fig.lods.push({ geo, idx: hr.lods, L: hr.L, head: true, cut: soft ? U.uHairP.value : null, softTo });
      if (soft) {
        const m2 = fig.mesh(geo, fig.mat('hair', U, { physical: false, defines: { ...defines, C_HAIRPASS2: 1 }, params: { side: THREE.DoubleSide, ...off, transparent: true, depthWrite: false, forceSinglePass: true } }), 'hair2', { shadow: false });
        m2.renderOrder = 1; m2.userData.maxLod = softTo; m2.userData.fx = true;
      }
    }
    if (rec.glasses && rec.glassesOn !== false) { buildGlasses(fig, rec.glasses, this); fig.hasGlasses = true; }
    if (A.cloth.length) fig.cloth = new Cloth(fig, A.cloth, this.q.cloth ?? 1);
  }
  /** Glasses asked for at runtime on a costume that has none showing. */
  glasses(fig) {
    if (fig.hasGlasses) return;
    buildGlasses(fig, fig.rec.glasses || 'wayfarer', this); fig.hasGlasses = true;
  }
  /** Beards ride on the animated face. */
  followFace(fig, geo, hr) {
    const base = hr.geo.attributes.position.array, a = attr(Float32Array.from(base), 3).setUsage(THREE.DynamicDrawUsage), rest = fig.face.base, b = hr.bind;
    fig.own.push({ dispose: () => { for (const k in geo.attributes) if (k !== 'position') geo.deleteAttribute(k); geo.setIndex(null); geo.dispose(); } });
    geo.setAttribute('position', a);
    const prev = fig.onFace;
    fig.onFace = () => {
      prev?.(); const F = fig.face.P, o = a.array;
      for (let i = 0; i < b.length; i++) { const j = b[i] * 3, d = i * 3; o[d] = base[d] + F[j] - rest[j]; o[d + 1] = base[d + 1] + F[j + 1] - rest[j + 1]; o[d + 2] = base[d + 2] + F[j + 2] - rest[j + 2]; }
      a.needsUpdate = true;
    };
  }
  hairDepth(t) {
    this._hd ||= new Map(); if (this._hd.has(t)) return this._hd.get(t);
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); this._hd.set(t, m);
    m.customProgramCacheKey = () => 'cast-hairdepth';
    m.onBeforeCompile = sh => {
      sh.uniforms.tHair = t;
      sh.vertexShader = 'attribute vec4 aHair; varying vec3 vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = vec3(uv, aHair.w);');
      sh.fragmentShader = 'uniform sampler2D tHair; varying vec3 vH;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (texture2D(tHair, vH.xy).a * vH.z < 0.4) discard;');
    };
    return m;
  }
  release(A) { if (A) { A.refs--; A.t = performance.now(); } }
  gc() {
    if (this.cache.size <= this.limit) return;
    const idle = [...this.cache.values()].filter(a => a.refs <= 0).sort((a, b) => a.t - b.t);
    for (const a of idle.slice(0, this.cache.size - this.limit)) this.drop(a);
  }
  drop(a) { for (const p of [a.skin, a.wear, ...a.hairs, ...a.hairs.map(h => h.grow?.own && h.fibres)]) if (p) freeShared(p); for (const g of a.geos) g.dispose(); for (const l of a.layers) { const e = this.maps.map.get(l); if (e) e.pin--; } this.cache.delete(a.key); }
  /** Between chapters: free assemblies nobody wears, and the decoded garments only they used. */
  trim(keep = 0, safe = new Set()) {
    const idle = [...this.cache.values()].filter(a => a.refs <= 0 && !safe.has(a.id)).sort((a, b) => b.t - a.t);
    for (const a of idle.slice(keep)) this.drop(a);
    const live = new Set(); for (const a of this.cache.values()) for (const it of a.used) live.add(it);
    for (const k in this.items) { const it = this.items[k]; if (it.pos && !live.has(it)) this.items[k] = { name: k, raw: it.raw }; }
    this.grooms.trim(new Set([...this.cache.values()].map(a => a.groom)), 2);
    if (!this.cache.size) { this._g = {}; this._cd = {}; this._hg = null; this.maps.trim(); for (const m of [...(this._hd?.values() || []), ...(this._sd?.values() || [])]) m.dispose(); this._hd?.clear(); this._sd?.clear(); }
  }
  dispose() { for (const a of [...this.cache.values()]) this.drop(a); this.grooms.dispose(); for (const m of this._hd?.values() || []) m.dispose(); }
}

/** How far each bone belongs to an arm. */
function armWeights(K) {
  const w = new Float32Array(K.bones.length);
  for (let i = 0; i < w.length; i++) {
    const p = K.parents[i], n = K.bones[i];
    w[i] = /^upperArm/.test(n) ? 1 : /^shoulderHalf/.test(n) ? 0.5 : p >= 0 && w[p] === 1 ? 1 : 0;
  }
  return w;
}

export function mat(m) {
  if (typeof m === 'string') { const [n0, c, c2, c3] = m.split(':'), [n, pat] = n0.split('/'); m = { t: n, c, c2, c3, pat }; }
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

// Hair beneath a hat is pressed in toward the skull, so that none of it shows through the crown.
function underHat(P, o, T, k) {
  for (let i = 0; i < T.length; i += 3) {
    const x = T[i], y = T[i + 1] - 0.30, z = T[i + 2] - 0.028;
    const rim = 0.335 + 0.15 * z, t = Math.min(1, Math.max(0, (T[i + 1] - rim + 0.012) / 0.02));
    if (t <= 0) continue;
    // distance outside an ellipsoid a little larger than the skull
    const e = Math.hypot(x / 0.082, y / 0.112, z / 0.104); if (e <= 1) continue;
    const f = (1 - 1 / e) * t * k;
    P[o + i] -= x * f; P[o + i + 1] -= y * f; P[o + i + 2] -= z * f;
  }
}

// How far the clothes stand out around the neck and shoulders, by bearing and height.
const CA = 32, CY = 24, CH = 0.02;
function collarOf(W, body, k) {
  const s = body.s * k, cz = (body.off[2] + 0.01 * body.s) * k, y0 = (body.off[1] - 0.15 * body.s) * k, R = new Float32Array(CA * CY);
  for (let i = 0; i < W.length; i += 3) {
    const x = W[i], z = W[i + 2] - cz, r = Math.hypot(x, z), iy = Math.floor((W[i + 1] - y0) / (CH * k));
    if (iy < 0 || iy >= CY || r > 0.2 * s) continue;
    const ia = Math.floor((Math.atan2(x, z) / (2 * Math.PI) + 1) * CA) % CA, c = iy * CA + ia;
    if (r > R[c]) R[c] = r;
  }
  // fill gaps between vertices and ease the steps
  const O = new Float32Array(R.length);
  for (let y = 0; y < CY; y++) for (let a = 0; a < CA; a++) {
    let m = 0; for (let dy = -1; dy <= 1; dy++) for (let da = -1; da <= 1; da++) { const yy = y + dy; if (yy >= 0 && yy < CY) m = Math.max(m, R[yy * CA + (a + da + CA) % CA]); }
    O[y * CA + a] = m;
  }
  for (let y = 0; y < CY; y++) for (let a = 0; a < CA; a++) {
    let m = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let da = -1; da <= 1; da++) { const yy = y + dy; if (yy >= 0 && yy < CY) { m += O[yy * CA + (a + da + CA) % CA]; n++; } }
    R[y * CA + a] = Math.max(m / n, O[y * CA + a]);
  }
  // hair that has cleared a collar falls on from there, and starts outward a little above it
  for (let a = 0; a < CA; a++) {
    for (let y = CY - 2; y >= 0; y--) R[y * CA + a] = Math.max(R[y * CA + a], R[(y + 1) * CA + a] - 0.006 * s);
    for (let y = 1; y < CY; y++) R[y * CA + a] = Math.max(R[y * CA + a], R[(y - 1) * CA + a] - 0.02 * s);
  }
  return { R, cz, y0, h: CH * k, s };
}
// Hanging hair lies over hoods and collars.
function overHair(C, P, o, T, gap = 0.02) {
  for (let i = 0; i < T.length; i += 3) {
    const t = Math.min(1, Math.max(0, (0.3 - T[i + 1]) / 0.08)); if (t <= 0) continue;
    const x = P[o + i], z = P[o + i + 2] - C.cz, r = Math.hypot(x, z) || 1e-6;
    const fy = Math.min(CY - 1.001, Math.max(0, (P[o + i + 1] - C.y0) / C.h - 0.5)), fa = ((Math.atan2(x, z) / (2 * Math.PI) + 1) * CA - 0.5 + CA) % CA;
    const iy = fy | 0, ia = fa | 0, ib = (ia + 1) % CA, u = fa - ia, v = fy - iy, R = C.R;
    const at = (y) => R[y * CA + ia] * (1 - u) + R[y * CA + ib] * u;
    const need = (at(iy) * (1 - v) + at(iy + 1) * v) + gap * C.s;
    // a soft push that keeps the layers in order
    const soft = 0.02 * C.s, d = r - need; if (d > soft * 3) continue;
    const out = need + soft * Math.log1p(Math.exp(Math.max(-8, d / soft)));
    // over the shoulders hair comes to rest; only behind and in front does it ride far out
    const side = Math.abs(x) / r, most = (0.1 - 0.075 * side ** 4) * C.s;
    const push = Math.min(most, Math.max(0, out - r)) * t;
    // behind the neck it goes straight back, which keeps the fall narrow
    const back = Math.min(1, Math.max(0, (-z / r - 0.2) / 0.5));
    const dx = (x / r) * (1 - 0.8 * back), dz = (z / r) * (1 - back) - back, l = Math.hypot(dx, dz) || 1;
    P[o + i] = x + dx / l * push; P[o + i + 2] = C.cz + z + dz / l * push;
  }
}

// The lower ends of long hair lie on the shoulders and go with the chest as much as with the head.
function restOnBack(c, K) {
  const n = c.rows * c.cols, j = new Uint8Array(n * 4), w = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const t = c.cols > 1 ? Math.min(1, Math.max(0, (0.25 - c.P[i * 3 + 1]) / 0.14)) * 0.6 : 0, b = Math.round(t * 255);
    j[i * 4] = K.bi.head; w[i * 4] = 255 - b; j[i * 4 + 1] = K.bi.upperChest; w[i * 4 + 1] = b;
  }
  return { j, w };
}

// Tie hair vertices to the nearest point of their cloth grid. c.y0: height where hair starts to swing.
function hairCloth(it) {
  const c = it.cloth, P = c.P, R = c.rows, C = c.cols, n = it.n, y0 = c.y0 ?? P[1], y1 = c.y1 ?? y0 - 0.08;
  it.cw = new Float32Array(n); it.cuv = new Float32Array(n * 2);
  const colA = []; for (let j = 0; j < C; j++) { const i = (Math.min(1, R - 1) * C + j) * 3; colA.push(Math.atan2(P[i], P[i + 2])); }
  for (let v = 0; v < n; v++) {
    const x = it.pos[v * 3], y = it.pos[v * 3 + 1], z = it.pos[v * 3 + 2];
    const w = Math.min(1, Math.max(0, (y0 - y) / (y0 - y1))); if (w <= 0) continue;
    let u = 0;
    if (C > 1) {
      const a = Math.atan2(x, z); let best = 9, bj = 0;
      for (let j = 0; j < C; j++) { let d = Math.abs(a - colA[j]); if (d > Math.PI) d = 2 * Math.PI - d; if (d < best) { best = d; bj = j; } }
      let d = a - colA[bj]; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      let step = colA[1] - colA[0]; if (step > Math.PI) step -= 2 * Math.PI; if (step < -Math.PI) step += 2 * Math.PI;
      const f = bj + Math.max(-1, Math.min(1, d / step));
      u = c.closed ? (((f / C) % 1) + 1) % 1 : Math.max(0, Math.min(1, f / (C - 1)));
    }
    const j = Math.min(C - 1, Math.round(c.closed ? u * C : u * (C - 1)) % C);
    let r = 0; while (r < R - 2 && P[((r + 1) * C + j) * 3 + 1] > y) r++;
    const ya = P[(r * C + j) * 3 + 1], yb = P[((r + 1) * C + j) * 3 + 1];
    it.cuv[v * 2] = u; it.cuv[v * 2 + 1] = (r + Math.max(0, Math.min(1, (ya - y) / Math.max(1e-4, ya - yb)))) / (R - 1); it.cw[v] = w;
  }
}
