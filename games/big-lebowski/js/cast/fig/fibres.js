// Single hairs for close-ups on desktop. Each guide of a groom (groom/<name>.hi.bin) sprouts a lock of fibres
// when the groom is built; the vertex shader turns every fibre into a ribbon facing the camera.
import * as THREE from '../../gfx/three.js';
import { withLods } from './assemble.js';
import { TUNING as T } from './tuning.js';

const attr = (a, k, n = false) => new THREE.BufferAttribute(a, k, n);
export const FIBRE_W = 0.00001; // metres per step of the stored width

function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Catmull-Rom through the points of one guide.
function spline(P, o, n, u, out, at) {
  const x = Math.min(Math.max(u, 0), 1) * (n - 1), i = Math.min(n - 2, Math.floor(x)), t = x - i, t2 = t * t, t3 = t2 * t;
  const a = (o + Math.max(0, i - 1)) * 3, b = (o + i) * 3, c = (o + i + 1) * 3, d = (o + Math.min(n - 1, i + 2)) * 3;
  for (let k = 0; k < 3; k++) out[at + k] = 0.5 * (2 * P[b + k] + (P[c + k] - P[a + k]) * t + (2 * P[a + k] - 5 * P[b + k] + 4 * P[c + k] - P[d + k]) * t2 + (3 * P[b + k] - P[a + k] - 3 * P[c + k] + P[d + k]) * t3);
}

/**
 * part: guides in the layout of strands.js plus `fib` per guide (count, spread, clump, frizz) and `fibre` settings.
 * share: 0..1 of the fibres to grow.
 */
export function buildFibres(W, G, part, body, FP, k, help, share = 1) {
  const K = W.K, { hdr, pos: P, side, nrm, att, anc, fib } = part, s = body.s * k, F = part.fibre;
  const ox = body.off[0] * k, oy = body.off[1] * k, oz = body.off[2] * k;
  const R = rng(part.n * 31 + 7), seg = F.seg, count = new Uint16Array(part.n); let total = 0;
  for (let c = 0; c < part.n; c++) { const want = fib[c * 4] * share; count[c] = Math.floor(want) + (R() < want % 1 ? 1 : 0); total += count[c]; }
  if (!total) return null;
  const nv = total * seg * 2;
  const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), tan = new Int8Array(nv * 4), hr = new Uint8Array(nv * 4), h2 = new Uint8Array(nv * 4);
  const cl = help.cloth, bones = K.bones.length + (cl ? cl.base + cl.rows * cl.cols : 0);
  const J = new (bones > 256 ? Uint16Array : Uint8Array)(nv * 4), Wt = new Uint8Array(nv * 4);
  const idx = new (nv > 65535 ? Uint32Array : Uint16Array)(total * (seg - 1) * 6);
  const slot = anc ? new Float32Array(nv * 2) : null, anchors = [], slotOf = new Map();
  const widen = 1 / Math.sqrt(Math.max(share, 0.2));
  const vary = F.vary ?? 0.2, flat = F.flat ?? 0.5, taper = F.taper ?? 0.6, subs = F.subs || 1, stray = F.stray ?? 0.03, pullAll = F.pull ?? 0.3;
  const freq = F.freq ?? 8, fade = F.fade ?? 0.25, rootIn = F.rootIn ?? 0, sink = F.sink ?? 0.0006, scatter = F.scatter ?? 0.8;
  const prof = fn => Float32Array.from({ length: seg }, (_, j) => fn(j / (seg - 1)));
  const PM = prof(t => smooth(0.05, 0.95, t)), PA = prof(t => smooth(0.2, 1, t)), PR = prof(t => 1 - smooth(0, 0.35, t)), PT = prof(t => 1 - taper * t * t);
  const PF = prof(t => (fade ? 1 - 0.7 * smooth(1 - fade, 1, t) : 1) * (rootIn ? 0.3 + 0.7 * smooth(0, rootIn, t) : 1));
  // one guide, resampled: position, side, normal, width, occlusion, tint, opacity, along, push over the collar
  const M = Math.max(seg * 2, 12), gp = new Float32Array(M * 3), gs = new Float32Array(M * 3), gn = new Float32Array(M * 3), ga = new Float32Array(M * 5), gpush = new Float32Array(M * 3), gtmp = new Float32Array(M * 3);
  const gJ = new J.constructor(M * 4), gW = new Uint8Array(M * 4), line = new Float32Array(seg * 3);
  let p0 = 0, io = 0;
  // fibres are laid down in shuffled order so that drawing the first part of them thins the whole groom evenly.
  // The loose ones and a share of the rest go last, as a fringe that may be blended over the body of the hair.
  const nFr = Math.round(total * (F.fringe ?? 0.3)), nCore = total - nFr;
  const shuffled = (n, o) => { const a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = o + i; for (let i = n - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  const oCore = shuffled(nCore, 0), oFr = shuffled(nFr, nCore); let ic = 0, ifr = 0, fi = 0;
  // where the growth thins out toward its edge, fibres belong in the fringe
  let nEdge = 0; const edgeOf = c => (F.soft && att[c * 4 + 1] < 200 ? 1 : 0);
  if (F.soft) for (let c = 0, q = 0; c < part.n; q += hdr[c * 8], c++) if (edgeOf(q)) nEdge += count[c];
  let edgeLeft = nEdge;
  for (let c = 0; c < part.n; c++, p0 += hdr[(c - 1) * 8]) {
    if (!count[c]) continue;
    const n = hdr[c * 8], spread = fib[c * 4 + 1] / 255 * 2, clump = fib[c * 4 + 2] / 255, frizz = fib[c * 4 + 3] / 255 * (F.frizz ?? 0.002);
    const thick = (hdr[c * 8 + 7] || 128) / 128;
    let dx = 0, dy = 0, dz = 0, sl = 0;
    if (anc) {
      const a = anc[c], r = G.at.get(a); if (r) { dx = FP[a * 3] * k - (r[0] * s + ox); dy = FP[a * 3 + 1] * k - (r[1] * s + oy); dz = FP[a * 3 + 2] * k - (r[2] * s + oz); }
      sl = slotOf.get(a); if (sl === undefined) { sl = anchors.length; anchors.push(a); slotOf.set(a, sl); }
    }
    for (let m = 0; m < M; m++) {
      const u = m / (M - 1); spline(P, p0, n, u, gp, m * 3);
      const x = u * (n - 1), i0 = Math.min(n - 2, Math.floor(x)), f = x - i0, a = (p0 + i0) * 4, b = a + 4;
      const L = (A8, o, bias = 0) => (A8[a + o] + bias) * (1 - f) + (A8[b + o] + bias) * f;
      for (let q = 0; q < 3; q++) { gs[m * 3 + q] = L(side, q) / 127; gn[m * 3 + q] = L(nrm, q) / 127; }
      ga[m * 5] = L(side, 3, 128) * G.ws * spread; ga[m * 5 + 1] = L(nrm, 3, 128); ga[m * 5 + 2] = L(att, 0) / 255; ga[m * 5 + 3] = L(att, 1); ga[m * 5 + 4] = L(att, 2);
      gJ[m * 4] = K.bi.head; gJ[m * 4 + 1] = gJ[m * 4 + 2] = gJ[m * 4 + 3] = 0; gW[m * 4] = 255; gW[m * 4 + 1] = gW[m * 4 + 2] = gW[m * 4 + 3] = 0;
    }
    gpush.fill(0);
    if (cl) {
      // one binding along the guide serves all its fibres
      const it = { pos: gp, n: M, cloth: part.cloth }; help.hairCloth(it);
      for (let m = 0; m < M; m++) if (it.cw[m] > 0) help.clothBind(cl, it.cuv[m * 2], it.cuv[m * 2 + 1], it.cw[m], gJ, gW, m * 4);
      if (help.over) {
        for (let m = 0; m < M * 3; m += 3) { gtmp[m] = gp[m] * s + ox; gtmp[m + 1] = gp[m + 1] * s + oy; gtmp[m + 2] = gp[m + 2] * s + oz; }
        gpush.set(gtmp); help.over(gtmp, gp); for (let m = 0; m < M * 3; m++) gpush[m] = gtmp[m] - gpush[m];
      }
    }
    // the way the guide leaves the skin, laid flat on it, so that roots scatter over the skin
    let rx = gp[3] - gp[0], ry = gp[4] - gp[1], rz = gp[5] - gp[2];
    { const d = rx * gn[0] + ry * gn[1] + rz * gn[2]; rx -= gn[0] * d; ry -= gn[1] * d; rz -= gn[2] * d; const l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l; }
    // sub-locks within the guide
    const sub = [];
    for (let i = 0; i < subs; i++) { const a = R() * 6.2832, r = Math.sqrt(R()) * 0.32; sub.push([Math.cos(a) * r, Math.sin(a) * r, 1 - vary * R(), R(), R() * 6.2832]); }
    const w0g = ga[0];
    // on short hair the offsets are as large as the hair is long; carried the whole way they shift the fibre and do not kink it
    let gl = 0; for (let m = 3; m < M * 3; m += 3) gl += Math.hypot(gp[m] - gp[m - 3], gp[m + 1] - gp[m - 2], gp[m + 2] - gp[m - 1]);
    const keep = smooth(0.25, 0.8, w0g / Math.max(gl, 1e-5)), keepA = keep * 0.85, sinkG = Math.min(sink, gl * 0.08);
    for (let f = 0; f < count[c]; f++) {
      const ang = R() * 6.2832, rad = Math.sqrt(R()) * 0.5, ux = Math.cos(ang) * rad, uy = Math.sin(ang) * rad;
      let S = sub[0], best = 9; for (const q of sub) { const d = (q[0] - ux) ** 2 + (q[1] - uy) ** 2 + R() * 0.05; if (d < best) { best = d; S = q; } }
      const end = Math.max(0.35, S[2] - vary * 0.7 * R() * R()), pull = Math.min(0.97, clump * (0.7 + 0.5 * R()));
      const loose = R() < stray;
      const ph = R() * 6.2832, fr = freq * (0.6 + R() * 0.8), amp = frizz * (loose ? 4 + R() * 3 : 0.3 + R());
      const rnd = R(), tone = R() * 0.65 + S[3] * 0.35, drift = (R() - 0.5) * (loose ? 1.5 : 0.25);
      const w0 = (F.width ?? 0.0003) * thick * (0.7 + 0.6 * R()) * widen * s * (loose ? 0.7 : 1);
      const dep = Math.min(1, Math.max(0, 0.5 + uy * 1.1 + (S[3] - 0.5) * 0.6 + (R() - 0.5) * 0.3));
      fi++;
      const edge = edgeOf(p0), left = nFr - ifr;
      const wantFr = loose || edge || R() < (left - edgeLeft) / Math.max(1, total - fi + 1 - edgeLeft);
      if (edge) edgeLeft--;
      const inFr = ifr < nFr && (wantFr || ic >= nCore);
      const base = (inFr ? oFr[ifr++] : oCore[ic++]) * seg * 2, all = loose ? 0 : pullAll;
      const r8 = rnd * 255, d8 = dep * 255;
      for (let j = 0; j < seg; j++) {
        const t = j / (seg - 1), u = t * end, x = u * (M - 1), i0 = Math.min(M - 2, Math.floor(x)), g = x - i0, i1 = i0 + 1;
        const A3 = i0 * 3, B3 = i1 * 3, A5 = i0 * 5, B5 = i1 * 5;
        const w = ga[A5] + (ga[B5] - ga[A5]) * g;
        const m = (loose ? 0.1 : pull) * PM[j], m2 = 1 - all * PA[j];
        const cx = ((ux + (S[0] - ux) * m) * m2 + drift * t * t) * w, cy = (uy + (S[1] - uy) * m) * m2 * w * flat;
        const e = amp * (0.15 + t), z1 = Math.sin(ph + t * fr) * e + Math.sin(S[4] + t * fr * 0.6) * frizz, z2 = Math.cos(ph * 1.7 + t * fr * 0.8) * e * 0.7;
        // near the root the offset lies in the plane of the skin
        const r0 = PR[j], cs = cx + z1, cn = cy * (1 - r0 * (1 - keep * 0.6)) - sinkG * r0 + z2, ca = uy * w0g * (r0 + (1 - r0) * keepA) * scatter;
        const nx = gn[A3] + (gn[B3] - gn[A3]) * g, ny = gn[A3 + 1] + (gn[B3 + 1] - gn[A3 + 1]) * g, nz = gn[A3 + 2] + (gn[B3 + 2] - gn[A3 + 2]) * g;
        const sx = gs[A3] + (gs[B3] - gs[A3]) * g, sy = gs[A3 + 1] + (gs[B3 + 1] - gs[A3 + 1]) * g, sz = gs[A3 + 2] + (gs[B3 + 2] - gs[A3 + 2]) * g;
        const X = (gp[A3] + (gp[B3] - gp[A3]) * g + sx * cs + nx * cn + rx * ca) * s + ox + dx + gpush[A3] + (gpush[B3] - gpush[A3]) * g;
        const Y = (gp[A3 + 1] + (gp[B3 + 1] - gp[A3 + 1]) * g + sy * cs + ny * cn + ry * ca) * s + oy + dy + gpush[A3 + 1] + (gpush[B3 + 1] - gpush[A3 + 1]) * g;
        const Z = (gp[A3 + 2] + (gp[B3 + 2] - gp[A3 + 2]) * g + sz * cs + nz * cn + rz * ca) * s + oz + dz + gpush[A3 + 2] + (gpush[B3 + 2] - gpush[A3 + 2]) * g;
        const v = base + j * 2, p = v * 3, o = v * 4;
        line[j * 3] = pos[p] = pos[p + 3] = X; line[j * 3 + 1] = pos[p + 1] = pos[p + 4] = Y; line[j * 3 + 2] = pos[p + 2] = pos[p + 5] = Z;
        nor[o] = nor[o + 4] = (nx + sx * ux * 0.4) * 118; nor[o + 1] = nor[o + 5] = (ny + sy * ux * 0.4) * 118; nor[o + 2] = nor[o + 6] = (nz + sz * ux * 0.4) * 118;
        const near = (g < 0.5 ? i0 : i1) * 4, n5 = g < 0.5 ? A5 : B5;
        hr[o] = hr[o + 4] = ga[n5 + 1]; hr[o + 1] = hr[o + 5] = r8; hr[o + 2] = hr[o + 6] = tone < ga[n5 + 2] ? 255 : 0; hr[o + 3] = hr[o + 7] = (F.soft && !inFr ? 255 : ga[n5 + 3]) * PF[j];
        h2[o] = h2[o + 4] = ga[n5 + 4]; h2[o + 1] = 0; h2[o + 5] = 255; h2[o + 2] = h2[o + 6] = Math.max(1, Math.min(255, Math.round(w0 * PT[j] / FIBRE_W))); h2[o + 3] = h2[o + 7] = d8;
        for (let q = 0; q < 4; q++) { J[o + q] = J[o + 4 + q] = gJ[near + q]; Wt[o + q] = Wt[o + 4 + q] = gW[near + q]; }
        if (slot) slot[v * 2] = slot[v * 2 + 2] = sl;
      }
      for (let j = 0; j < seg; j++) {
        const a = Math.max(0, j - 1) * 3, b = Math.min(seg - 1, j + 1) * 3;
        let tx = line[b] - line[a], ty = line[b + 1] - line[a + 1], tz = line[b + 2] - line[a + 2]; const l = 127 / (Math.sqrt(tx * tx + ty * ty + tz * tz) || 1); tx *= l; ty *= l; tz *= l;
        const v = (base + j * 2) * 4; tan[v] = tan[v + 4] = tx; tan[v + 1] = tan[v + 5] = ty; tan[v + 2] = tan[v + 6] = tz;
      }
    }
  }
  for (let f = 0; f < total; f++) for (let j = 0; j < seg - 1; j++) { const v = f * seg * 2 + j * 2; idx[io++] = v; idx[io++] = v + 1; idx[io++] = v + 3; idx[io++] = v; idx[io++] = v + 3; idx[io++] = v + 2; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', attr(pos, 3)); g.setAttribute('normal', attr(nor, 4, true)); g.setAttribute('aTan', attr(tan, 4, true));
  g.setAttribute('aHair', attr(hr, 4, true)); g.setAttribute('aHair2', attr(h2, 4, true));
  if (slot) g.setAttribute('uv', attr(slot, 2));
  g.setAttribute('skinIndex', attr(J, 4)); g.setAttribute('skinWeight', attr(Wt, 4, true));
  return { ...withLods(g, [idx, idx, idx]), fibres: total, core: nCore, per: (seg - 1) * 6, anchors, strands: part.kind };
}

/** Offsets of the anchors on the moving face, read by the vertex shader. */
export function followAnchors(fig, anchors) {
  const n = Math.max(1, anchors.length), w = 256, h = Math.ceil(n / w), D = new Float32Array(w * h * 4);
  const tex = new THREE.DataTexture(D, w, h, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  fig.own.push(tex);
  const rest = fig.face.base, prev = fig.onFace;
  const sync = () => {
    const F = fig.face.P;
    for (let i = 0; i < anchors.length; i++) { const j = anchors[i] * 3; D[i * 4] = F[j] - rest[j]; D[i * 4 + 1] = F[j + 1] - rest[j + 1]; D[i * 4 + 2] = F[j + 2] - rest[j + 2]; }
    tex.needsUpdate = true;
  };
  sync(); fig.onFace = () => { prev?.(); sync(); };
  return { value: tex };
}

export const VIEW = { value: new THREE.Vector4(1080, T.fibreMinPx, 1, 0) }; // height of the target in pixels, least width in pixels
const _vp = new THREE.Vector4();
export function noteView(r) { r.getCurrentViewport(_vp); if (_vp.w > 0) VIEW.value.x = _vp.w; }
