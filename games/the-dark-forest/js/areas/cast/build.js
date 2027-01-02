// Assembles one person in one costume: body and clothes in a single mesh, head, and hair.
import * as THREE from '../../gfx/three.js';
import { normals, expand, Grid, bindTo, nearest, facePositions, faceNormals, arrayTex } from './kit.js';
import { cloth } from './cloth.js';

export const EYE_R = 0.0146;
const attr = (a, k, n = false) => new THREE.BufferAttribute(a, k, n);
const _c = new THREE.Color(), _o = {};
const srgb = c => { _c.set(c).getRGB(_o, THREE.SRGBColorSpace); return [_o.r * 255, _o.g * 255, _o.b * 255]; };
const DYE = { $dye: 1, $trim: 2, $lamp: 3 };

// All levels of detail in one index buffer.
export function withLods(g, lods) {
  let n = 0; for (const l of lods) n += l.length;
  const all = new (g.attributes.position.count > 65535 ? Uint32Array : Uint16Array)(n), range = []; let o = 0;
  for (const l of lods) { all.set(l, o); range.push([o, l.length]); o += l.length; }
  g.setIndex(attr(all, 1)); g.setDrawRange(0, range[0][1]);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
  return { geo: g, range };
}
export function useLod(part, g, l) { const r = part.range[Math.min(l, part.range.length - 1)]; if (g.drawRange.start !== r[0]) g.setDrawRange(r[0], r[1]); }
// A per-figure view of shared geometry, so that each picks its own level.
export function share(part) {
  const g = new THREE.BufferGeometry();
  for (const k in part.geo.attributes) g.setAttribute(k, part.geo.attributes[k]);
  g.setIndex(part.geo.index); g.setDrawRange(part.range[0][0], part.range[0][1]); g.boundingSphere = part.geo.boundingSphere;
  (part.views ||= []).push(g); if (part.views.length > 3) part.views.shift();
  return g;
}
export function free(part) {
  if (!part) return;
  for (const v of part.views || []) { for (const k in part.geo.attributes) v.setAttribute(k, part.geo.attributes[k]); v.dispose(); }
  part.geo.dispose(); part.views = null;
}

function compact(g, lods, from) {
  if (from > 0) lods = lods.map((t, l) => (l < from ? lods[from] : t));
  const nv = g.attributes.position.count, map = new Int32Array(nv).fill(-1); let n = 0;
  for (const t of lods) for (let i = 0; i < t.length; i++) if (map[t[i]] < 0) map[t[i]] = n++;
  if (n < nv) {
    for (const k in g.attributes) {
      const a = g.attributes[k], s = a.itemSize, src = a.array, out = new src.constructor(n * s);
      for (let i = 0; i < nv; i++) { const d = map[i]; if (d >= 0) for (let c = 0; c < s; c++) out[d * s + c] = src[i * s + c]; }
      g.setAttribute(k, attr(out, s, a.normalized));
    }
    lods = lods.map(t => t.map(i => map[i]));
  }
  return withLods(g, lods);
}

const pick = (P, c) => expand(c, P, 3);
function gridOf(K, ref) {
  K.grids ||= {};
  if (K.grids[ref]) return K.grids[ref];
  return (K.grids[ref] = ref === '#head' ? { cage: new Grid(pick(K.fpos, K.hcage), 0.02), all: new Grid(K.fpos.subarray(0, K.face.nskin * 3), 0.012) }
    : { cage: new Grid(pick(K.forms[ref].pos, K.cage), 0.06), all: new Grid(K.forms[ref].pos, 0.03) });
}
function cageDelta(K, ref, form) {
  K.cd ||= {}; const key = ref + '>' + form.name; if (K.cd[key]) return K.cd[key];
  const A = K.forms[ref].pos, B = form.pos, c = K.cage, D = new Float32Array(c.length * 3);
  for (let i = 0; i < c.length; i++) for (let a = 0; a < 3; a++) D[i * 3 + a] = B[c[i] * 3 + a] - A[c[i] * 3 + a];
  return (K.cd[key] = D);
}
function shift(P, B, D, out) {
  for (let i = 0; i < P.length / 3; i++) for (let j = 0; j < 4; j++) {
    const w = B.bw[i * 4 + j], c = B.bi[i * 4 + j] * 3;
    out[i * 3] += D[c] * w; out[i * 3 + 1] += D[c + 1] * w; out[i * 3 + 2] += D[c + 2] * w;
  }
  return out;
}

// Where a person's head sits: placement of template head space, and how this head differs from the template.
export function seating(K, form, head, k) {
  const FP = head ? facePositions(K, form, head) : null;
  let D = null;
  if (head) { D = new Float32Array(K.hcage.length * 3); for (let i = 0; i < K.hcage.length; i++) for (let a = 0; a < 3; a++) { const q = K.hcage[i] * 3 + a; D[i * 3 + a] = FP[q] - (K.fpos[q] * form.s + form.off[a]); } }
  return { K, form, head, FP, D, k, at: p => [0, 1, 2].map(a => (p[a] * form.s + form.off[a]) * k) };
}
function onHead(S, it, hug) {
  const { K, form, k } = S, P = it.pos, out = new Float32Array(P.length), g = gridOf(K, '#head');
  for (let i = 0; i < P.length; i++) out[i] = P[i] * form.s + form.off[i % 3];
  if (S.D && it.eyes) {
    // spectacles keep their shape and sit where this person's eyes are
    const e = S.head.eyes, e0 = K.eyes0, sx = (e[0][0] - e[1][0]) / (e0[0][0] - e0[1][0]);
    const d = [0, (e[0][1] + e[1][1] - e0[0][1] - e0[1][1]) / 2, (e[0][2] + e[1][2] - e0[0][2] - e0[1][2]) / 2];
    for (let i = 0; i < P.length; i += 3) {
      const front = Math.min(1, Math.max(0, (P[i + 2] - 0.03) / 0.07));
      out[i] = (P[i] * (1 + (sx - 1) * 0.6)) * form.s + form.off[0];
      out[i + 1] += d[1] * form.s * (0.4 + 0.6 * front); out[i + 2] += d[2] * form.s * front;
    }
  } else if (S.D && !it.rigid) {
    if (hug) {
      it.hugB ||= bindTo(g.all, P, 0.002, 0.5);
      S.full ||= Float32Array.from(S.head.d, v => v * form.s);
      shift(P, it.hugB, S.full, out);
    } else shift(P, it.B ||= bindTo(g.cage, P, 0.015, 0.7), S.D, out);
  }
  for (let i = 0; i < out.length; i++) out[i] *= k;
  return out;
}

// How far each garment stands off the skin around every body vertex, for keeping layers in order.
function layering(K, form) {
  return form.lay ||= { N: normals(form.pos, K.body.wl[0]), grid: new Grid(form.pos, 0.03) };
}
function clearance(K, form, it, P) {
  const key = form.name; it.lay ||= {};
  if (it.lay[key]) return it.lay[key];
  const { N, grid } = layering(K, form), B = form.pos, n = K.body.n, bv = nearest(grid, P), d = new Float32Array(bv.length), lo = new Float32Array(n).fill(9);
  for (let i = 0; i < bv.length; i++) {
    const b = bv[i] * 3, q = i * 3;
    d[i] = (P[q] - B[b]) * N[b] + (P[q + 1] - B[b + 1]) * N[b + 1] + (P[q + 2] - B[b + 2]) * N[b + 2];
    if (d[i] < lo[bv[i]]) lo[bv[i]] = d[i];
  }
  return (it.lay[key] = { bv, d, lo });
}

// ------------------------------------------------------------------ body and clothes
// items: [{ spec, it, px }] listed from the inside out. px: decoded map pixels.
export function buildBody(S, items, tone, o) {
  const { K, form, k } = S, B = K.body, from = o.from || 0;
  const hidden = new Uint8Array(B.n), bit = (h, i) => h[i >> 3] & (128 >> (i & 7));
  const parts = items.map(p => ({ ...p }));
  for (const p of parts) if (p.it.hide) for (let i = 0; i < B.n; i++) if (bit(p.it.hide, i)) hidden[i] = 1;
  // the trunk is always dressed
  if (!o.bare) for (let i = 0; i < B.n; i++) {
    const y = form.pos[i * 3 + 1] / form.h, x = Math.abs(form.pos[i * 3]) / form.h;
    if (y > 0.36 && y < 0.76 && x < 0.14) hidden[i] = 1;
  }
  const neck = new Uint8Array(K.nzone.length); let covered = 0;
  for (const p of parts) if (p.it.nhide) for (let i = 0; i < neck.length; i++) if (!neck[i] && bit(p.it.nhide, i)) { neck[i] = 1; covered++; }
  const over = new Uint8Array(B.n); let any = false;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i], it = p.it; p.lods = it.lods;
    if (any && it.ref && !it.keep && !p.spec.keep) {
      it.bv ||= nearest(gridOf(K, it.ref).all, it.pos);
      p.lods = it.lods.map((t, l) => { const w = it.wl[l], r = []; for (let j = 0; j < t.length; j += 3) if (!(over[it.bv[w[j]]] && over[it.bv[w[j + 1]]] && over[it.bv[w[j + 2]]])) r.push(t[j], t[j + 1], t[j + 2]); return r; });
    }
    if (it.hide && !p.spec.under) { any = true; for (let j = 0; j < B.n; j++) if (bit(it.hide, j)) over[j] = 1; }
  }
  const skinL = B.wl.map((w, l) => { const r = []; if (!o.noSkin) for (let j = 0; j < w.length; j += 3) if (!(hidden[w[j]] && hidden[w[j + 1]] && hidden[w[j + 2]])) r.push(B.lods[l][j], B.lods[l][j + 1], B.lods[l][j + 2]); return r; });

  // maps of this outfit, one layer each; layer 0 is blank
  const layers = parts.filter(p => p.px), n = o.mapSize, data = new Uint8Array(n * n * 4 * (layers.length + 1));
  for (let i = 0; i < n * n * 4; i += 4) { data[i] = 128; data[i + 1] = 128; data[i + 2] = 159; }
  layers.forEach((p, i) => { p.layer = i + 1; data.set(p.px, (i + 1) * n * n * 4); });

  let nv = skinL[0].length ? B.src.length : 0; const ni = skinL.map(l => l.length);
  for (const p of parts) { nv += p.it.src.length; for (let l = 0; l < 3; l++) ni[l] += p.lods[l].length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4);
  const col = new Uint8Array(nv * 4), col2 = new Uint8Array(nv * 4), mat = new Uint8Array(nv * 4), tx = new Float32Array(nv * 4), fin = new Uint8Array(nv * 4);
  const idx = ni.map(c => new Uint32Array(c)), io = [0, 0, 0]; let base = 0;
  const put = (src, P, N, UV, j, w, lods, each) => {
    expand(src, P, 3, pos, base); expand(src, N, 3, nor, base); expand(src, j, 4, J, base); expand(src, w, 4, W, base); uv.set(UV, base * 2);
    for (let i = 0; i < src.length; i++) each(i, src[i], (base + i) * 4);
    for (let l = 0; l < 3; l++) { const t = lods[l]; for (let i = 0; i < t.length; i++) idx[l][io[l] + i] = t[i] + base; io[l] += t.length; }
    base += src.length;
  };
  if (nv && skinL[0].length) {
    const P = form.pos.map(v => v * k), N = normals(P, B.wl[0]), T = tone.map(v => v * 255);
    // under the base of the neck the body's skin sinks out of sight
    if (S.FP) {
      const G = new Grid(expand(K.nzone, S.FP, 3), 0.02);
      for (let i = 0; i < B.n; i++) {
        const y = form.pos[i * 3 + 1]; if (y < form.h * 0.7 || Math.abs(form.pos[i * 3]) > 0.2) continue;
        const d = G.knn(form.pos[i * 3], y, form.pos[i * 3 + 2], 1).bd[0], m = 0.012 * k * Math.min(1, Math.max(0, (0.03 - d) / 0.02));
        for (let a = 0; a < 3; a++) P[i * 3 + a] -= N[i * 3 + a] * m;
      }
    }
    put(B.src, P, N, B.uv, B.j, B.w, skinL, (i, v, d) => {
      const a = B.att, red = a[v * 4 + 2] / 255, nail = a[v * 4 + 3] / 255;
      col[d] = Math.min(255, T[0] * (1 + 0.04 * red) + nail * 20); col[d + 1] = Math.min(255, T[1] * (1 - 0.07 * red) + nail * 16); col[d + 2] = Math.min(255, T[2] * (1 - 0.07 * red) + nail * 18); col[d + 3] = a[v * 4];
      mat[d] = (0.55 - 0.2 * nail) * 255; mat[d + 2] = 30; tx[d + 2] = 4; fin[d] = a[v * 4 + 1];
    });
  }
  for (const p of parts) {
    const it = p.it;
    if (it.head) { p.P = onHead(S, it, it.hug); continue; }
    p.P = Float32Array.from(it.pos);
    if (it.ref !== form.name) shift(it.pos, it.B ||= bindTo(gridOf(K, it.ref).cage, it.pos), cageDelta(K, it.ref, form), p.P);
    if (parts.length > 1 && !it.keep && !p.spec.keep) p.lay = clearance(K, form, it, p.P);
  }
  // inner layers give way wherever an outer one lies over them
  const ceil = new Float32Array(B.n).fill(9); let roof = false;
  for (let q = parts.length - 1; q >= 0; q--) {
    const { lay, P, it, spec } = parts[q]; if (!lay) continue;
    const N = form.lay.N;
    if (roof) for (let i = 0; i < lay.bv.length; i++) {
      const b = lay.bv[i], lim = ceil[b] - 0.006, d = lay.d[i];
      if (d > lim && d - lim < 0.05) { const m = Math.min(d - lim, Math.max(0, d + 0.01)); P[i * 3] -= N[b * 3] * m; P[i * 3 + 1] -= N[b * 3 + 1] * m; P[i * 3 + 2] -= N[b * 3 + 2] * m; }
    }
    if (it.hide && !spec.under) {
      roof = true;
      for (let b = 0; b < B.n; b++) if (lay.lo[b] < ceil[b] && bit(it.hide, b)) ceil[b] = lay.lo[b];
    }
  }
  let glass = null;
  for (const p of parts) {
    const { spec, it, lods, layer, P } = p;
    if (!it.head) for (let i = 0; i < P.length; i++) P[i] *= k;
    let N = normals(P, it.wl[0]);
    if (spec.inflate) { for (let i = 0; i < P.length; i++) P[i] += N[i] * spec.inflate; N = normals(P, it.wl[0]); }
    const M = spec.m.map(s => {
      const m = cloth(s); if (m.k === 8) glass = m;
      const f = K.fabric[m.f] || K.fabric.smooth, d1 = DYE[m.c] || 0, d2 = DYE[m.c2] || 0;
      return { ...m, a: d1 ? [255, 255, 255] : srgb(m.c), b: d2 ? [255, 255, 255] : srgb(m.c2), dye: d1 + d2 * 4, layer: f[0], tiles: it.uvm * k / (f[1] * m.sc), wear: Math.min(1, spec.wear ?? Math.max(m.w, (o.aged || 0) * (m.k === 3 ? 0.3 : 1))) };
    });
    put(it.src, P, N, it.uv, it.j, it.w, lods, (i, v, d) => {
      const m = M[Math.min(it.slot ? it.slot[i] : 0, M.length - 1)], a = it.att, q = v * 4;
      col[d] = m.a[0]; col[d + 1] = m.a[1]; col[d + 2] = m.a[2]; col[d + 3] = a[q];
      col2[d] = m.b[0]; col2[d + 1] = m.b[1]; col2[d + 2] = m.b[2]; col2[d + 3] = m.dye;
      mat[d] = m.r * 255; mat[d + 1] = m.m * 255; mat[d + 2] = m.s * 255; mat[d + 3] = m.wear * 255;
      tx[d] = layer || 0; tx[d + 1] = m.layer; tx[d + 2] = m.k; tx[d + 3] = m.tiles;
      fin[d] = a[q + 1]; fin[d + 1] = a[q + 2]; fin[d + 2] = a[q + 3];
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3)); g.setAttribute('uv', attr(uv, 2));
  g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
  g.setAttribute('aCol', attr(col, 4, true)); g.setAttribute('aCol2', attr(col2, 4, true)); g.setAttribute('aMat', attr(mat, 4, true));
  g.setAttribute('aTex', attr(tx, 4)); g.setAttribute('aFin', attr(fin, 4, true));
  // clear glass is drawn apart, after everything solid
  let lens = null;
  if (glass) {
    const L = [];
    for (let l = 0; l < 3; l++) {
      const t = idx[l], keep = []; for (let i = 0; i < t.length; i += 3) { if (tx[t[i] * 4 + 2] === 8) { if (l === from) L.push(t[i], t[i + 1], t[i + 2]); } else keep.push(t[i], t[i + 1], t[i + 2]); }
      idx[l] = Uint32Array.from(keep);
    }
    if (L.length) {
      const map = new Map(), P = [], N = [], j = [], w = [];
      const I = L.map(i => { if (!map.has(i)) { map.set(i, map.size); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); for (let a = 0; a < 4; a++) { j.push(J[i * 4 + a]); w.push(W[i * 4 + a]); } } return map.get(i); });
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', attr(Float32Array.from(P), 3)); lg.setAttribute('normal', attr(Float32Array.from(N), 3));
      lg.setAttribute('skinIndex', attr(Uint8Array.from(j), 4)); lg.setAttribute('skinWeight', attr(Uint8Array.from(w), 4, true));
      lg.setIndex(I); lg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3);
      lens = { geo: lg, color: glass.c, opacity: glass.o };
    }
  }
  const part = compact(g, idx, from);
  part.lens = lens;
  part.maps = arrayTex(data, n, layers.length + 1, false);
  part.neck = covered ? neck : null; part.neckKey = covered ? parts.filter(p => p.it.nhide).map(p => p.it.name).join('+') : '';
  return part;
}

// ------------------------------------------------------------------ head: skin, teeth and eyes in one mesh
function eyeball(seg, rings) {
  const E = [], I = [], ang = [];
  for (let i = 1; i <= rings; i++) { const u = i / rings; ang.push(u < 0.6 ? u : 0.6 + ((u - 0.6) / 0.4) * 1.5); }
  E.push(0, 0, 1);
  for (const a of ang) for (let i = 0; i < seg; i++) { const t = (i / seg) * Math.PI * 2; E.push(Math.sin(a) * Math.cos(t), Math.sin(a) * Math.sin(t), Math.cos(a)); }
  for (let i = 0; i < seg; i++) I.push(0, 1 + i, 1 + ((i + 1) % seg));
  for (let q = 0; q < rings - 1; q++) for (let i = 0; i < seg; i++) { const a = 1 + q * seg + i, b = 1 + q * seg + ((i + 1) % seg); I.push(a, a + seg, b + seg, a, b + seg, b); }
  return { E, I };
}

// The fixed half of the head mesh for a finest level.
function headLayout(K, from) {
  K.layouts ||= {}; if (K.layouts[from]) return K.layouts[from];
  const src = [], uv = [], lods = [[], [], []];
  const take = (p, upto) => {
    const map = new Int32Array(p.src.length).fill(-1);
    for (let l = 0; l < 3; l++) {
      const L = Math.max(l, from); if (L > upto) continue;
      for (const i of p.lods[L]) { if (map[i] < 0) { map[i] = src.length; src.push(p.src[i]); uv.push(p.uv[i * 2], p.uv[i * 2 + 1]); } lods[l].push(map[i]); }
    }
  };
  take(K.head, 2); const nh = src.length; take(K.mouth, 1);
  const nf = src.length, eb = eyeball(from ? 12 : 20, from ? 6 : 10), ne = eb.E.length / 3, nv = nf + ne * 2;
  const J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), A = new Uint8Array(nv * 4), R = new Float32Array(nv * 4), UV = new Float32Array(nv * 2);
  UV.set(uv);
  const hb = K.bi.head;
  for (let i = 0; i < nf; i++) {
    const s = src[i];
    R[i * 4] = K.fpos[s * 3]; R[i * 4 + 1] = K.fpos[s * 3 + 1]; R[i * 4 + 2] = K.fpos[s * 3 + 2];
    if (i < nh) for (let a = 0; a < 4; a++) { J[i * 4 + a] = K.head.j[s * 4 + a]; W[i * 4 + a] = K.head.w[s * 4 + a]; A[i * 4 + a] = K.head.att[s * 4 + a]; }
    else { J[i * 4] = hb; W[i * 4] = 255; R[i * 4 + 3] = 1; }
  }
  for (let e = 0; e < 2; e++) {
    const o = nf + e * ne;
    for (let i = 0; i < ne; i++) {
      const d = (o + i) * 4; R[d] = eb.E[i * 3]; R[d + 1] = eb.E[i * 3 + 1]; R[d + 2] = eb.E[i * 3 + 2]; R[d + 3] = 2 + e;
      J[d] = K.bi[e ? 'eyeR' : 'eyeL']; W[d] = 255;
    }
    for (let l = 0; l < 3; l++) for (const i of eb.I) lods[l].push(o + i);
  }
  return (K.layouts[from] = { src: Uint16Array.from(src), nf, nv, ne, E: eb.E, lods, from, fixed: { uv: attr(UV, 2), skinIndex: attr(J, 4), skinWeight: attr(W, 4, true), aAtt: attr(A, 4, true), aRest: attr(R, 4) } });
}

// Skin of the neck that clothes cover is drawn in under them, and what lies well inside is dropped.
function tuckNeck(K, P, N, neck, k) {
  const gone = new Uint8Array(K.face.nskin), T = K.head.wl[0], cov = new Uint8Array(K.face.nskin);
  for (let i = 0; i < neck.length; i++) if (neck[i]) cov[K.nzone[i]] = 1;
  // rings in from the edge of the cover
  let depth = Float32Array.from(cov);
  for (let r = 0; r < 4; r++) {
    const nx = Float32Array.from(depth);
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i], b = T[i + 1], c = T[i + 2], m = Math.min(depth[a], depth[b], depth[c]) + 0.25;
      if (cov[a] && nx[a] > m) nx[a] = m; if (cov[b] && nx[b] > m) nx[b] = m; if (cov[c] && nx[c] > m) nx[c] = m;
    }
    depth = nx;
  }
  for (const i of K.nzone) {
    if (!cov[i]) continue;
    const d = (0.002 + 0.014 * depth[i]) * k; for (let a = 0; a < 3; a++) P[i * 3 + a] -= N[i * 3 + a] * d;
    if (depth[i] >= 1) gone[i] = 1;
  }
  return gone;
}

export function buildHead(S, from, neck = null) {
  const { K, form, k } = S, L = headLayout(K, from), P = S.FP.map(v => v * k), N = faceNormals(K, P, new Float32Array(P.length), from);
  let lods = L.lods;
  if (neck) {
    const gone = tuckNeck(K, P, N, neck, k), off = i => i < L.nf && gone[L.src[i]] === 1;
    lods = L.lods.map(t => { const r = []; for (let j = 0; j < t.length; j += 3) if (!(off(t[j]) && off(t[j + 1]) && off(t[j + 2]))) r.push(t[j], t[j + 1], t[j + 2]); return r; });
  }
  const pos = new Float32Array(L.nv * 3), nor = new Float32Array(L.nv * 3);
  expand(L.src, P, 3, pos); expand(L.src, N, 3, nor);
  const r = EYE_R * form.s * k;
  for (let e = 0; e < 2; e++) {
    const c = S.at(S.head.eyes[e]);
    for (let i = 0; i < L.ne; i++) {
      const x = L.E[i * 3], y = L.E[i * 3 + 1], z = L.E[i * 3 + 2], rr = Math.hypot(x, y), b = r * (1 + (z > 0 ? 0.05 * Math.max(0, 1 - (rr / 0.45) ** 2) : 0)), d = (L.nf + e * L.ne + i) * 3;
      pos[d] = c[0] + x * b; pos[d + 1] = c[1] + y * b; pos[d + 2] = c[2] + z * b; nor[d] = x; nor[d + 1] = y; nor[d + 2] = z;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3));
  for (const a in L.fixed) g.setAttribute(a, L.fixed[a]);
  return { ...withLods(g, lods), L, P, N, scale: form.s * k };
}

// ------------------------------------------------------------------ hair, beard and lashes
// aHair: along, random, source (0 shell, 0.5 beard shell, 1 cards), coverage. aMore: sway, beard, lash.
export function buildHair(S, list, o) {
  const { K, k } = S, from = o.from || 0, lash = o.lash && S.head;
  let nv = lash ? K.face.nlash : 0; const ni = [lash ? K.lash.tri.length : 0, 0, 0];
  for (const it of list) { nv += it.n; for (let l = 0; l < 3; l++) ni[l] += it.lods[l].length; }
  if (!nv) return null;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), tan = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const H = new Uint8Array(nv * 4), M = new Uint8Array(nv * 4), J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), follow = new Int32Array(nv).fill(-1);
  const idx = ni.map(c => new Uint32Array(c)), io = [0, 0, 0]; let b = 0;
  const hb = K.bi.head, cb = K.bi.upperChest;
  for (const it of list) {
    const P = onHead(S, it, it.beard);
    pos.set(P, b * 3); nor.set(it.nor, b * 3); tan.set(it.tan, b * 3); uv.set(it.uv, b * 2);
    if (it.beard) { it.fb ||= nearest(gridOf(K, '#head').all, it.pos); }
    const [y0, y1] = it.hang || [0, 0], sway = it.sway ?? 0.25;
    for (let i = 0; i < it.n; i++) {
      const d = (b + i) * 4, card = it.att[i * 4 + 2] > 0;
      H[d] = it.att[i * 4]; H[d + 1] = it.att[i * 4 + 1]; H[d + 2] = card ? 255 : it.beard ? 128 : 0; H[d + 3] = it.att[i * 4 + 3];
      let hang = 0;
      if (it.hang) hang = Math.min(1, Math.max(0, (y0 - it.pos[i * 3 + 1]) / (y0 - y1)));
      const sw = it.beard ? 0 : it.hang ? hang * (it.sway ?? 1) : (card ? Math.max(0, it.att[i * 4] / 255 - 0.6) * 2.5 * sway : 0);
      M[d] = Math.min(255, sw * 255); M[d + 1] = it.beard ? 255 : 0;
      // hair lying on the shoulders stays with them when the head turns
      const c = it.hang ? Math.round(Math.min(1, Math.max(0, (0.2 - it.pos[i * 3 + 1]) / 0.12)) * (it.chest ?? 0.7) * 255) : 0;
      J[d] = hb; W[d] = 255 - c; J[d + 1] = c ? cb : 0; W[d + 1] = c;
      if (it.beard) follow[b + i] = it.fb[it.root[i]];
    }
    for (let l = 0; l < 3; l++) { const t = it.lods[l]; for (let i = 0; i < t.length; i++) idx[l][io[l] + i] = t[i] + b; io[l] += t.length; }
    b += it.n;
  }
  if (lash) {
    const off = K.face.nskin + K.face.nmouth;
    for (let i = 0; i < K.face.nlash; i++) {
      const e = b + i, s = (off + i) * 3;
      for (let a = 0; a < 3; a++) pos[e * 3 + a] = S.FP[s + a] * k;
      nor.set([0, 0.3, 0.95], e * 3); tan.set([0, -1, 0], e * 3);
      uv[e * 2] = K.lash.uv[i * 2]; uv[e * 2 + 1] = (1 - (1 - K.lash.uv[i * 2 + 1]) / 0.75) / 3;
      H.set([255, 128, 255, K.lash.kind[i] ? 110 : 255], e * 4); M[e * 4 + 2] = 255; J[e * 4] = hb; W[e * 4] = 255; follow[e] = off + i;
    }
    for (const i of K.lash.tri) idx[0][io[0]++] = i + b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 3)); g.setAttribute('aTan', attr(tan, 3)); g.setAttribute('uv', attr(uv, 2));
  g.setAttribute('aHair', attr(H, 4, true)); g.setAttribute('aMore', attr(M, 4, true)); g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(W, 4, true));
  const part = withLods(g, idx.map((t, l) => (l < from ? idx[from] : t)));
  const moved = []; for (let i = 0; i < nv; i++) if (follow[i] >= 0) moved.push(i);
  part.follow = moved.length ? { at: Uint32Array.from(moved), of: Uint32Array.from(moved, i => follow[i]) } : null;
  return part;
}
