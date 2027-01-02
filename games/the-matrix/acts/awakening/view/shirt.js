// A dress shirt pulled open on a man lying on his back. The cloth, collar, cuffs and tie are the cast's own
// outfit, split down the placket and drawn aside over the bare body, so both costumes match across the cut.
import { THREE } from './kit.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fullIdx = (fig, g) => { const i = fig.lods?.find(l => l.geo === g)?.idx?.[0] || g.index; return i.array || i; };
const ARM = /^(ua|fa|elbow|foreArm|upperArm|shoulderHalf|hand|thumb|index|middle|ring|pinky)/;

// Radius of a body about a vertical axis, sampled on a grid of height and angle (0 faces forward).
function profile(y0, y1, zc, ny = 40, na = 48) {
  const R = new Float32Array(ny * na), dy = (y1 - y0) / (ny - 1);
  const ia = a => ((Math.round(a / (Math.PI * 2) * na) % na) + na) % na;
  return {
    add(x, y, z) { const j = Math.round((y - y0) / dy); if (j < 0 || j >= ny) return; const k = j * na + ia(Math.atan2(x, z - zc)); R[k] = Math.max(R[k], Math.hypot(x, z - zc)); },
    // Fill gaps and smooth, never sinking below what was measured.
    done(def = 0.12) {
      const raw = R.slice();
      for (let pass = 0; pass < 24; pass++) {
        let left = 0;
        for (let j = 0; j < ny; j++) for (let i = 0; i < na; i++) {
          const k = j * na + i; if (R[k]) continue;
          let s = 0, n = 0; for (const q of [j * na + (i + 1) % na, j * na + (i + na - 1) % na, k - na, k + na]) if (R[q]) { s += R[q]; n++; }
          if (n) R[k] = s / n; else left++;
        }
        if (!left) break;
      }
      for (let k = 0; k < R.length; k++) if (!R[k]) R[k] = def;
      for (let pass = 0; pass < 3; pass++) {
        const c = R.slice();
        for (let j = 0; j < ny; j++) for (let i = 0; i < na; i++) {
          const k = j * na + i, at = (jj, ii) => c[clamp(jj, 0, ny - 1) * na + (ii + na) % na];
          R[k] = Math.max(raw[k] * 0.97, (c[k] * 4 + at(j, i - 1) + at(j, i + 1) + at(j - 1, i) + at(j + 1, i)) / 8);
        }
      }
      return this;
    },
    at(y, a) {
      const fj = clamp((y - y0) / dy, 0, ny - 1.001), fi = (((a / (Math.PI * 2)) % 1) + 1) % 1 * na, j = fj | 0, i = fi | 0, u = fi - i, v = fj - j, i2 = (i + 1) % na;
      return lerp(lerp(R[j * na + i], R[j * na + i2], u), lerp(R[(j + 1) * na + i], R[(j + 1) * na + i2], u), v);
    },
  };
}

// Growable copy of a skinned geometry with every attribute unpacked to floats.
function unpack(g) {
  const A = {}; for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, d = new Array(a.count * s); for (let i = 0; i < a.count; i++) for (let c = 0; c < s; c++) d[i * s + c] = a.getComponent(i, c); A[k] = { s, d }; }
  const M = { A, n: g.attributes.position.count,
    copy(i) { for (const k in A) { const { s, d } = A[k]; for (let c = 0; c < s; c++) d.push(d[i * s + c]); } return M.n++; },
    mix(i, j, t) {
      for (const k in A) { const { s, d } = A[k], keep = k === 'skinIndex' || k === 'skinWeight' || k === 'aTex'; for (let c = 0; c < s; c++) d.push(keep ? d[(t < 0.5 ? i : j) * s + c] : lerp(d[i * s + c], d[j * s + c], t)); }
      return M.n++;
    } };
  return M;
}

// How far each front is drawn aside, as an angle round the torso, by height on a 1.85 m body.
const gapAt = (y, s) => {
  const w = s > 0 ? 0.9 : 0.8;
  return lerp(lerp(0.7, w, ss(1.02, 1.14, y)), 0.28, ss(1.3, 1.56, y)) + 0.035 * Math.sin(y * 21 + s * 2);
};

export function openShirt(fig, cast, id = 'neo:shirt') {
  const body = fig?.bodyMesh; if (!body?.isSkinnedMesh || !cast?.create) return null;
  let donor = null;
  try { donor = cast.create(id, { hero: true, lod: 0 }); } catch { return null; }
  const src = donor?.wearMesh, G = src?.geometry;
  const fail = () => { donor?.dispose?.(); return null; };
  if (!G?.attributes.aCol || !G.attributes.aMat || donor.costume !== id.split(':')[1]) return fail();
  const bones = body.skeleton.bones, nb = bones.length;
  if (src.skeleton.bones.length < nb || src.skeleton.bones[nb - 1].name !== bones[nb - 1].name) return fail();

  const k = (fig.height || 1.85) / 1.85, zc = 0.01 * k;
  const names = bones.map(b => b.name), isArm = names.map(n => ARM.test(n));
  const M = unpack(G), P = M.A.position.d, C = M.A.aCol.d, MT = M.A.aMat.d, J = M.A.skinIndex.d, W = M.A.skinWeight.d;
  const n0 = M.n, idx = fullIdx(donor, G);

  // Sort the outfit into shirt, tie and the rest.
  const same = (i, j) => Math.abs(C[i * 4] - C[j * 4]) + Math.abs(C[i * 4 + 1] - C[j * 4 + 1]) + Math.abs(C[i * 4 + 2] - C[j * 4 + 2]) < 0.02;
  let tie0 = n0; for (let i = n0 - 1; i >= 0 && same(i, n0 - 1) && P[i * 3 + 1] > 0.9 * k; i--) tie0 = i;
  if (tie0 === 0 || C[(n0 - 1) * 4] > 0.5) tie0 = n0;
  const kind = new Uint8Array(n0); let nShirt = 0;
  for (let i = 0; i < n0; i++) {
    if (i >= tie0) kind[i] = 2;
    else if (C[i * 4] > 0.5 && MT[i * 4 + 1] < 0.5 && P[i * 3 + 1] > 0.9 * k) { kind[i] = 1; nShirt++; }
  }
  if (nShirt < 500) return fail();
  const armW = (J, W, i) => { let w = 0; for (let c = 0; c < 4; c++) if (isArm[J[i * 4 + c]]) w += W[i * 4 + c]; return w; };

  // The bare torso, and the trousers below it.
  const BG = body.geometry, BP = BG.attributes.position, BJ = BG.attributes.skinIndex, BW = BG.attributes.skinWeight;
  const bj = [], bw = [], torsoV = [];
  for (let i = 0; i < BP.count; i++) for (let c = 0; c < 4; c++) { bj.push(BJ.getComponent(i, c)); bw.push(BW.getComponent(i, c)); }
  const y0 = 0.98 * k, y1 = 1.62 * k, skin = profile(y0, y1, zc), cloth = profile(y0, y1, zc);
  let waist = 0;
  for (let i = 0; i < n0; i++) if (!kind[i] && P[i * 3 + 1] > y0) { waist = Math.max(waist, P[i * 3 + 1]); skin.add(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
  for (let i = 0; i < BP.count; i++) {
    const x = BP.getX(i), y = BP.getY(i), z = BP.getZ(i); if (y < y0 - 0.05 || armW(bj, bw, i) > 0.5) continue;
    torsoV.push(i); if (y > waist) skin.add(x, y, z);
  }
  const HP = fig.headMesh?.geometry.attributes.position;
  if (HP) for (let i = 0; i < HP.count; i++) { const y = HP.getY(i); if (y < y1 && Math.abs(HP.getX(i)) < 0.16 * k) skin.add(HP.getX(i), y, HP.getZ(i)); }
  const arm = new Float32Array(n0);
  for (let i = 0; i < n0; i++) if (kind[i] === 1) { arm[i] = armW(J, W, i); if (arm[i] < 0.4 && Math.abs(P[i * 3]) < 0.26 * k) cloth.add(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); }
  skin.done(); cloth.done(0.14);

  // Nearest skin vertex, through a coarse hash.
  const cell = 0.04, hash = new Map(), key = (a, b, c) => (a + 64) * 16384 + (b + 64) * 128 + (c + 64);
  for (const i of torsoV) { const h = key(Math.floor(BP.getX(i) / cell), Math.floor(BP.getY(i) / cell), Math.floor(BP.getZ(i) / cell)); let l = hash.get(h); if (!l) hash.set(h, l = []); l.push(i); }
  const nearest = (x, y, z) => {
    const a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell); let best = -1, bd = 1e9;
    for (let r = 1; r <= 4 && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let m = -r; m <= r; m++) {
      if (r > 1 && Math.max(Math.abs(i), Math.abs(j), Math.abs(m)) < r) continue;
      const l = hash.get(key(a + i, b + j, c + m)); if (!l) continue;
      for (const v of l) { const d = (BP.getX(v) - x) ** 2 + (BP.getY(v) - y) ** 2 + (BP.getZ(v) - z) ** 2; if (d < bd) { bd = d; best = v; } }
    }
    return best;
  };
  const acc = new Map();
  const reweigh = (i, v, t) => {
    if (v < 0 || t <= 0) return; acc.clear();
    for (let c = 0; c < 4; c++) {
      const a = J[i * 4 + c], b = bj[v * 4 + c];
      if (W[i * 4 + c] && a < nb) acc.set(a, (acc.get(a) || 0) + W[i * 4 + c] * (1 - t));
      if (bw[v * 4 + c]) acc.set(b, (acc.get(b) || 0) + bw[v * 4 + c] * t);
    }
    const e = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4), s = e.reduce((u, p) => u + p[1], 0) || 1;
    for (let c = 0; c < 4; c++) { J[i * 4 + c] = e[c] ? e[c][0] : 0; W[i * 4 + c] = e[c] ? e[c][1] / s : 0; }
  };

  // Split the front down the middle.
  const front = i => kind[i] === 1 && P[i * 3 + 2] > zc && Math.abs(P[i * 3]) < 0.2 * k;
  const side = new Int8Array(n0 * 2), tris = [], cut = new Map(), twin = new Map();
  const onCut = (i, j, s) => {
    const h = (Math.min(i, j) * 65536 + Math.max(i, j)) * 2 + (s > 0 ? 1 : 0); let v = cut.get(h); if (v !== undefined) return v;
    const t = P[i * 3] / (P[i * 3] - P[j * 3]); v = M.mix(i, j, t); P[v * 3] = 0; side[v] = s; cut.set(h, v); return v;
  };
  for (let i = 0; i < n0; i++) side[i] = P[i * 3] >= 0 ? 1 : -1;
  const twinOf = (i, s) => { if (side[i] === s) return i; let v = twin.get(i); if (v === undefined) { v = M.copy(i); side[v] = s; twin.set(i, v); } return v; };
  for (let t = 0; t < idx.length; t += 3) {
    const T = [idx[t], idx[t + 1], idx[t + 2]];
    if (!front(T[0]) || !front(T[1]) || !front(T[2]) || (side[T[0]] === side[T[1]] && side[T[1]] === side[T[2]])) { tris.push(T[0], T[1], T[2]); continue; }
    for (const s of [1, -1]) {
      const poly = [];
      for (let e = 0; e < 3; e++) {
        const a = T[e], b = T[(e + 1) % 3];
        if (side[a] === s) poly.push(twinOf(a, s));
        if (side[a] !== side[b]) poly.push(onCut(a, b, s));
      }
      for (let e = 1; e < poly.length - 1; e++) tris.push(poly[0], poly[e], poly[e + 1]);
    }
  }

  // Draw each front round the side of the body.
  const N = M.n, moved = new Float32Array(N), orig = Float32Array.from(P);
  const fold = (u, y, s) => Math.sin(u * 15 + Math.sin(y * 8 + s) * 1.8 + s * 3) * 0.6 + Math.sin(u * 29 - y * 13 + s) * 0.25 + Math.sin(y * 34 + u * 7) * 0.15;
  const place = (y, a, off, s, u) => {
    const Y = y / k, low = ss(1.4, 1.28, Y);
    // The edge rests on the skin. Behind it the gathered cloth stands off in folds and, below the armpit,
    // falls away sideways toward the table.
    const rise = ss(0, 0.12, u), f = 0.5 + 0.5 * fold(u, Y, s);
    const bunch = rise * (0.004 + 0.02 * f) * (1 - u * 0.6) * k;
    const r = skin.at(y, a * s) + lerp(0.005 * k, Math.max(off, 0.008 * k), rise) + bunch;
    let x = Math.sin(a) * r, z = zc + Math.cos(a) * r;
    const spill = low * Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 1.5 * (s > 0 ? 1 : 0.75) * (0.7 + 0.5 * f);
    x += spill * 0.065 * k; z -= spill * 0.05 * k;
    return [x * s, y, Math.max(z, -0.1 * k)];
  };
  const REACH = 1.9;
  // Cloth below the armpit stays with the torso when the arms are spread.
  for (let i = 0; i < n0; i++) {
    if (kind[i] !== 1 || !arm[i]) continue;
    const ax = Math.abs(P[i * 3]) / k, Y = P[i * 3 + 1] / k, t = ss(1.44, 1.34, Y) * ss(0.27, 0.2, ax);
    if (t <= 0) continue;
    reweigh(i, nearest(P[i * 3] * 0.8, Math.min(P[i * 3 + 1], 1.36 * k), P[i * 3 + 2]), t); arm[i] *= 1 - t;
  }
  for (let i = 0; i < N; i++) {
    if (i < n0 && kind[i] !== 1) continue;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], s = side[i], aw = i < n0 ? arm[i] : 0;
    const a = Math.abs(Math.atan2(x, z - zc)); if (a >= REACH || aw > 0.95 || Math.abs(x) > 0.26 * k) continue;
    const Y = y / k, u = a / REACH, gap = gapAt(Y, s);
    const a2 = gap + (REACH - gap) * (u * 0.75 + 0.25 * Math.pow(u, 0.8));
    const r = Math.hypot(x, z - zc), off = clamp(r - cloth.at(y, a * s), -0.01, 0.02) + 0.01 * k;
    // The hem comes out of the waistband and lies over it.
    const hem = ss(waist + 0.05 * k, waist - 0.01 * k, y);
    const q = place(y, a2, Math.max(off, 0) + hem * 0.004 * k, s, u);
    const w = (1 - ss(0.25, 0.95, aw)) * (1 - ss(0.72, 1, u));
    P[i * 3] = lerp(x, q[0], w); P[i * 3 + 1] = y - hem * 0.035 * k * w * (1 - u * 0.6); P[i * 3 + 2] = lerp(z, q[2], w);
    moved[i] = w;
    if (Y < 1.5) reweigh(i, nearest(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), w * (1 - ss(1.4, 1.5, Y)));
  }

  // The tie stays knotted and falls along one edge of the opening.
  if (tie0 < n0) {
    let top = 0, bot = 9; for (let i = tie0; i < n0; i++) { top = Math.max(top, P[i * 3 + 1]); bot = Math.min(bot, P[i * 3 + 1]); }
    const knot = top - 0.05 * k, s = -1;
    // Centre line of the blade.
    const rows = 32, mid = new Float32Array(rows), cnt = new Float32Array(rows), row = y => clamp(Math.floor((knot - y) / (knot - bot) * rows), 0, rows - 1);
    for (let i = tie0; i < n0; i++) if (P[i * 3 + 1] < knot) { const r = row(P[i * 3 + 1]); mid[r] += P[i * 3 + 2]; cnt[r]++; }
    for (let r = 0; r < rows; r++) mid[r] = cnt[r] ? mid[r] / cnt[r] : mid[r - 1] || 0.1;
    for (let i = tie0; i < n0; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], v = clamp((knot - y) / (knot - bot), 0, 1);
      if (y < knot) {
        const dz = z - mid[row(y)], yy = knot - v * (knot - bot) * 0.95, Y = yy / k;
        const a = (gapAt(Y, s) + 0.05) * ss(0, 0.3, v) + 0.07 * Math.sin(v * 6);
        const r = skin.at(yy, a * s) + lerp(0.012, 0.02, ss(0.05, 0.35, v)) * k + dz * 0.6;
        const aa = a * s + x / r * 0.75, w = ss(0, 0.08, v);
        P[i * 3] = lerp(x, Math.sin(aa) * r, w); P[i * 3 + 1] = yy; P[i * 3 + 2] = lerp(z, zc + Math.cos(aa) * r, w);
        moved[i] = w;
      }
      let dyn = false; for (let c = 0; c < 4; c++) if (J[i * 4 + c] >= nb) dyn = true;
      if (dyn || v > 0.05) reweigh(i, nearest(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), 1);
    }
  }
  for (let i = 0; i < N; i++) for (let c = 0; c < 4; c++) if (J[i * 4 + c] >= nb) { reweigh(i, nearest(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), 1); break; }

  // Fresh normals where the cloth moved, shared across texture seams.
  const weld = new Int32Array(N), seen = new Map();
  for (let i = 0; i < N; i++) { const h = `${Math.round(orig[i * 3] * 4000)},${Math.round(orig[i * 3 + 1] * 4000)},${Math.round(orig[i * 3 + 2] * 4000)},${side[i]}`; let w = seen.get(h); if (w === undefined) seen.set(h, w = i); weld[i] = w; }
  const acc3 = new Float32Array(N * 3);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3, b = tris[t + 1] * 3, c = tris[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (let e = 0; e < 3; e++) { const w = weld[tris[t + e]] * 3; acc3[w] += nx; acc3[w + 1] += ny; acc3[w + 2] += nz; }
  }
  const NR = M.A.normal, ns = NR.s;
  for (let i = 0; i < N; i++) {
    if (!moved[i]) continue; const w = weld[i] * 3, l = Math.hypot(acc3[w], acc3[w + 1], acc3[w + 2]) || 1, m = Math.min(1, moved[i] * 2);
    for (let c = 0; c < 3; c++) NR.d[i * ns + c] = lerp(NR.d[i * ns + c], acc3[w + c] / l, m);
  }

  // Seen from straight above, a polished buckle glares.
  for (let i = 0; i < n0; i++) if (!kind[i] && MT[i * 4 + 1] > 0.5) { MT[i * 4] = 0.6; for (let c = 0; c < 3; c++) C[i * 4 + c] *= 0.35; }

  const geo = new THREE.BufferGeometry();
  for (const a in M.A) {
    const { s, d } = M.A[a];
    if (a === 'normal') { const o = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const l = Math.hypot(d[i * s], d[i * s + 1], d[i * s + 2]) || 1; for (let c = 0; c < 3; c++) o[i * 3 + c] = d[i * s + c] / l; } geo.setAttribute(a, new THREE.BufferAttribute(o, 3)); }
    else geo.setAttribute(a, new THREE.BufferAttribute(a === 'skinIndex' ? Uint16Array.from(d) : Float32Array.from(d), s));
  }
  geo.setIndex(tris);
  const m = new THREE.SkinnedMesh(geo, src.material); m.name = 'awkGarment';
  m.bind(body.skeleton, body.bindMatrix); m.boundingSphere = body.boundingSphere?.clone() || null; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  // This outfit brings its own trousers and shoes.
  const own = fig.wearMesh; if (own) { own.userData.fxHide = true; own.visible = false; }
  m.userData.drop = () => { m.removeFromParent(); geo.dispose(); donor.dispose(); if (own) { own.userData.fxHide = false; own.visible = true; } };
  fig.root.add(m);
  return m;
}
