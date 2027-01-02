// The shared rig of the new heads (assets/cast/look/rig.bin, built by tests/trainspotting/art/look/build.py),
// and the blending of a face's movements on the processor. Nothing here touches the graphics card.
import { CHANNELS, CORE, expand } from '../channels.js';
import { LOOK } from './tuning.js';

export function positions(a, o, q) {
  const n = a.length / 3, out = new Float32Array(a.length);
  for (let k = 0; k < 3; k++) { let s = 0; for (let i = 0; i < n; i++) { s += a[k * n + i]; out[i * 3 + k] = s / q + o[k]; } }
  return out;
}
export const floats = (a, k) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * k; return o; };

// Sparse displacements: { name: { i, d, n } }.
export function shapes(table, v, key, k = 1) {
  const out = {}; if (!table?.length) return out;
  const I = v[key + '.i'], D = v[key + '.d'], N = v[key + '.n'], tot = I.length; let at = 0;
  for (const [name, c, sc] of table) {
    const i = new Uint16Array(c), d = new Float32Array(c * 3), n = new Int8Array(c * 3); let p = 0;
    for (let j = 0; j < c; j++) {
      p += I[at + j]; i[j] = p;
      for (let a = 0; a < 3; a++) { d[j * 3 + a] = D[a * tot + at + j] * sc * k; n[j * 3 + a] = N[a * tot + at + j]; }
    }
    out[name] = { i, d, n }; at += c;
  }
  return out;
}

export function readRig(d) {
  const v = d.v, part = name => ({ src: v[name + '.src'], uv: floats(v[name + '.uv'], 1 / 65535), count: d[name], lods: [0, 1, 2].map(i => v[`${name}.i${i}`]) });
  const skin = part('skin'), mouth = part('mouth');
  // how many points each level of detail needs
  const need = [0, 1, 2].map(l => { let m = 0; for (const p of [skin, mouth]) for (let i = 0; i < p.count[l]; i++) m = Math.max(m, p.src[i] + 1); return m; });
  return { d, n: d.n, q: d.q, head: d.head, tmpl: positions(v.tmpl, d.o, d.q), reg: v.reg, skin, mouth, need, shapes: shapes(d.shapes, v, 's'), combos: d.combos, give: d.give, tiles: d.tiles,
    lash: { src: v['lash.src'], uv: floats(v['lash.uv'], 1 / 65535), i: v['lash.i'], k: v['lash.k'] } };
}

// One person's head on one body. `fit` holds the views of the body's pack, which may move the foot of the neck.
export function readHead(rig, d, fit = {}) {
  const v = d.v, P = positions(v.p, d.o, rig.q), N = floats(v.n, 1 / 127), J = v['b.j'].slice(), W = v['b.w'].slice();
  const ni = fit['neck.i'];
  if (ni) for (let j = 0; j < ni.length; j++) {
    const i = ni[j];
    for (let a = 0; a < 3; a++) { P[i * 3 + a] += fit['neck.d'][j * 3 + a] / 20000; N[i * 3 + a] += fit['neck.n'][j * 3 + a] / 127; }
    for (let a = 0; a < 4; a++) { J[i * 4 + a] = fit['neck.j'][j * 4 + a]; W[i * 4 + a] = fit['neck.w'][j * 4 + a]; }
  }
  const S = { ...(rig.k === d.k ? rig.scaled : (rig.k = d.k, rig.scaled = d.k === 1 ? rig.shapes : shapes(rig.d.shapes, rig.d.v, 's', d.k))), ...shapes(d.shapes, v, 's') };
  if (!d.lead) for (const n of CHANNELS) if (!CORE.includes(n)) delete S[n];
  const names = Object.keys(S), index = Object.fromEntries(names.map((n, i) => [n, i]));
  const combos = rig.combos.filter(([n, a, b]) => n in index && a in index && b in index).map(([n, a, b]) => [index[n], index[a], index[b]]);
  const give = ['L', 'R'].map(s => rig.give.map(n => index[n + s]).filter(i => i !== undefined));
  return { d, rig, P, N, J, W, names, index, list: names.map(n => S[n]), combos, give, has: Object.fromEntries(CHANNELS.filter(n => n in index).map(n => [n, true])),
    lash: { P: positions(v['lash.p'], d.o, rig.q), D: floats(v['lash.d'], 1 / 40000) } };
}

// The bare surface of a head, for measuring bodies where nothing is drawn: { P, J, W, I }.
export function plainHead(H, lod = 1) {
  const { src, count, lods } = H.rig.skin, n = count[lod];
  const pick = (A, k, C) => { const o = new C(n * k); for (let i = 0; i < n * k; i++) o[i] = A[src[(i / k) | 0] * k + (i % k)]; return o; };
  return { P: pick(H.P, 3, Float32Array), J: pick(H.J, 4, Uint8Array), W: pick(H.W, 4, Uint8Array), I: lods[lod] };
}

// Older mixed expressions, turned into movements of this rig. Its lids already rest where they belong.
export function fromLegacy(W, out, rest = 0.12) {
  for (const n of CHANNELS) out[n] = 0;
  expand(W, out);
  const b = Math.max(0, ((W.blink || 0) - rest) / (1 - rest));
  out.eyeBlinkL = Math.min(1, out.eyeBlinkL - (W.blink || 0) + b); out.eyeBlinkR = Math.min(1, out.eyeBlinkR - (W.blink || 0) + b);
  out.jawOpen *= LOOK.legacyJaw;
  return out;
}

// Resolves the weights asked for into the weight of every shape: lids give way to blinks, lips seal only on an open jaw,
// lids follow the gaze, and corrections come in where two movements meet.
export function resolve(H, W, gaze, out, follow = true) {
  const { names, index } = H;
  for (let i = 0; i < names.length; i++) { const w = W[names[i]] || 0; out[i] = w < 0 ? 0 : w > 1.2 ? 1.2 : w; }
  const get = n => (index[n] === undefined ? 0 : out[index[n]]), set = (n, w) => { if (index[n] !== undefined) out[index[n]] = w; };
  const seal = Math.min(1, get('mouthClose'));
  set('mouthClose', seal * get('jawOpen'));
  set('part', Math.min(1, get('jawOpen') / LOOK.partAt) * (1 - seal) * (1 - 0.7 * Math.min(1, get('mouthPucker') + get('mouthRollLower') + get('mouthFunnel') * 0.6)));
  if (follow && gaze) {
    const up = Math.min(1, Math.max(0, -gaze[1] / LOOK.lookRad)), dn = Math.min(1, Math.max(0, gaze[1] / LOOK.lookRad));
    for (const s of 'LR') { set('eyeLookUp' + s, Math.max(get('eyeLookUp' + s), up)); set('eyeLookDown' + s, Math.max(get('eyeLookDown' + s), dn)); }
  }
  ['L', 'R'].forEach((s, k) => {
    // these lids already rest where they belong, so the droop every performer holds at rest is taken back out
    const b = Math.min(1, Math.max(0, (get('eyeBlink' + s) - LOOK.lidRest) / (1 - LOOK.lidRest))); set('eyeBlink' + s, b);
    if (b > 0) for (const i of H.give[k]) out[i] *= 1 - b;
  });
  for (const [i, a, b] of H.combos) out[i] = out[a] * out[b];
  return out;
}

// Sums the displacements of the first `upto` points. D and E (normals) are filled.
export function blend(H, w, D, E, upto = H.rig.n) {
  D.fill(0); if (E) E.fill(0);
  for (let s = 0; s < H.list.length; s++) {
    const k = w[s]; if (k < 1e-3) continue;
    const { i, d, n } = H.list[s], kn = k / 127;
    for (let j = 0; j < i.length; j++) {
      const p = i[j]; if (p >= upto) break;
      const o = p * 3, q = j * 3;
      D[o] += d[q] * k; D[o + 1] += d[q + 1] * k; D[o + 2] += d[q + 2] * k;
      if (E) { E[o] += n[q] * kn; E[o + 1] += n[q + 1] * kn; E[o + 2] += n[q + 2] * kn; }
    }
  }
}

// ------------------------------------------------------------------ cards of hair
// Gathers the cards stored under `key`, keeping `share` of them. Returns flat arrays ready to draw.
export const STRIP = Array.from({ length: 8 }, (_, k) => [k / 8 + 0.004, 0.196, (k + 1) / 8 - 0.004, 0.004]);
export function cards(H, key, share = 1, widen = 1, tiles = H.rig.tiles) {
  const { d, rig } = H, v = d.v, groups = d[key] || [];
  let nv = 0, nt = 0; const pick = [];
  for (const [K, c] of groups) {
    const ids = []; let acc = 0.5;
    for (let i = 0; i < c; i++) { acc += share; if (acc >= 1) { acc -= 1; ids.push(i); } }
    pick.push([K, ids]); nv += ids.length * K * 2; nt += ids.length * (K - 1) * 6;
  }
  const o = { P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), T: new Float32Array(nv * 3), uv: new Float32Array(nv * 2), A: new Uint8Array(nv * 4),
    I: nv > 65535 ? new Uint32Array(nt) : new Uint16Array(nt), src: new Uint16Array(nv), kind: new Uint8Array(nv), n: nv };
  let b = 0, t = 0;
  for (const [K, ids] of pick) {
    const k = key + K, P = positions(v[k + '.p'], d.o, rig.q), N = v[k + '.n'], A = v[k + '.a'], S = v[k + '.s'];
    for (const c of ids) {
      const a = c * 9, w = A[a] / 255 * 0.05 * widen, depth = A[a + 1], taper = A[a + 2] / 255, tw = (A[a + 3] / 255 - 0.5) * 3, alpha = A[a + 4], r = A[a + 5], tile = tiles[A[a + 7]], a0 = A[a + 6] / 255, kind = A[a + 8];
      const cs = Math.cos(tw), sn = Math.sin(tw), flip = r & 1;
      for (let j = 0; j < K; j++) {
        const p = (c * K + j) * 3, p0 = j ? p - 3 : p, p1 = j < K - 1 ? p + 3 : p, s = j / (K - 1);
        let tx = P[p1] - P[p0], ty = P[p1 + 1] - P[p0 + 1], tz = P[p1 + 2] - P[p0 + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        const q = c * 6; let nx = (N[q] + (N[q + 3] - N[q]) * s) / 127, ny = (N[q + 1] + (N[q + 4] - N[q + 1]) * s) / 127, nz = (N[q + 2] + (N[q + 5] - N[q + 2]) * s) / 127;
        l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        let bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx; l = Math.hypot(bx, by, bz);
        if (l < 1e-4) { bx = 1; by = 0; bz = 0; l = 1; } bx /= l; by /= l; bz /= l;
        const ux = by * tz - bz * ty, uy = bz * tx - bx * tz, uz = bx * ty - by * tx;
        const hw = w * 0.5 * (1 - taper * s * s) * (a0 > 0 ? 0.75 + 0.25 * Math.min(1, s / 0.3) : 1);
        const ox = (bx * cs + ux * sn) * hw, oy = (by * cs + uy * sn) * hw, oz = (bz * cs + uz * sn) * hw;
        for (let e = 0; e < 2; e++) {
          const i = b + j * 2 + e, g = e ? 1 : -1;
          o.P[i * 3] = P[p] + ox * g; o.P[i * 3 + 1] = P[p + 1] + oy * g; o.P[i * 3 + 2] = P[p + 2] + oz * g;
          o.N[i * 3] = nx; o.N[i * 3 + 1] = ny; o.N[i * 3 + 2] = nz; o.T[i * 3] = tx; o.T[i * 3 + 1] = ty; o.T[i * 3 + 2] = tz;
          o.uv[i * 2] = (e ^ flip) ? tile[2] : tile[0]; o.uv[i * 2 + 1] = tile[1] + (tile[3] - tile[1]) * s;
          o.A[i * 4] = (a0 + (1 - a0) * s) * 255; o.A[i * 4 + 1] = depth; o.A[i * 4 + 2] = r; o.A[i * 4 + 3] = alpha;
          o.kind[i] = kind; if (S) o.src[i] = S[c * K + j];
        }
        if (j < K - 1) { const i = b + j * 2; o.I[t++] = i; o.I[t++] = i + 1; o.I[t++] = i + 3; o.I[t++] = i; o.I[t++] = i + 3; o.I[t++] = i + 2; }
      }
      b += K * 2;
    }
  }
  return o;
}

// The shell of groomed hair joined with a share of its cards.
export function groomed(H, share = 1, coarse = false) {
  const { d, rig } = H, v = d.v, P = positions(v['shell.p'], d.o, rig.q), n0 = P.length / 3, I0 = v[coarse ? 'shell.i1' : 'shell.i'];
  const c = cards(H, 'hair', share, 1 / Math.sqrt(Math.max(share, 0.25)), STRIP), n = n0 + c.n;
  const o = { P: new Float32Array(n * 3), N: new Float32Array(n * 3), T: new Float32Array(n * 3), uv: new Float32Array(n * 2), A: new Uint8Array(n * 4), I: new (n > 65535 ? Uint32Array : Uint16Array)(I0.length + c.I.length), n };
  o.P.set(P); o.N.set(floats(v['shell.n'], 1 / 127)); o.T.set(floats(v['shell.f'], 1 / 127)); o.uv.set(floats(v['shell.uv'], 1 / 65535));
  for (let i = 0; i < n0; i++) o.A.set([v['shell.a'][i], 215, 128, 255], i * 4);
  o.P.set(c.P, n0 * 3); o.N.set(c.N, n0 * 3); o.T.set(c.T, n0 * 3); o.uv.set(c.uv, n0 * 2); o.A.set(c.A, n0 * 4);
  o.I.set(I0); for (let i = 0; i < c.I.length; i++) o.I[I0.length + i] = c.I[i] + n0;
  return o;
}
