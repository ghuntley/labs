// Assembles one person's geometry from the parts of the kit.
import * as THREE from '../vendor/three.js';

const DEFAULTS = ['4a4640', 'b8b2a4', '2a201a', '1c1814', '3a3434', '5a5048', null, null];
const col = (h) => new THREE.Color('#' + h);
const srgb = (c, out, o) => { const t = c.clone().convertLinearToSRGB(); out[o] = t.r * 255; out[o + 1] = t.g * 255; out[o + 2] = t.b * 255; };

// Build of the body: girth -1..1 thickens or slims trunk and limbs alike, for every layer worn.
export function girthField(kit, fr, g) {
  if (!g) return null;
  const J = kit.frames[fr].joints, B = kit.B, u = kit.frames[fr].h / 1.8;
  // per bone: origin, axis and how much it swells
  const seg = (a, b, k, kz = k) => { const o = J[B[a]], e = J[B[b]]; const d = new THREE.Vector3(e[0] - o[0], e[1] - o[1], e[2] - o[2]).normalize(); return { o, d, k, kz }; };
  const S = new Array(kit.bones.length).fill(null);
  const trunk = { o: [0, 0, J[B.chest][2] + 0.03 * u], d: new THREE.Vector3(0, 1, 0), k: 0.16, kz: 0.2, trunk: true };
  for (const b of ['hips', 'spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR']) S[B[b]] = trunk;
  for (const b of kit.bones) if (/^c\d/.test(b)) S[B[b]] = trunk;
  S[B.neck] = { ...seg('neck', 'head', 0.1) };
  for (const s of 'LR') {
    S[B['upperArm' + s]] = seg('upperArm' + s, 'foreArm' + s, 0.22); S[B['foreArm' + s]] = seg('foreArm' + s, 'hand' + s, 0.14);
    S[B['thigh' + s]] = seg('thigh' + s, 'shin' + s, 0.16); S[B['shin' + s]] = seg('shin' + s, 'foot' + s, 0.1);
  }
  const hip = J[0][1], neck = J[B.neck][1], waist = hip + (neck - hip) * 0.25;
  return (pos, j, w, n) => {
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let dx = 0, dy = 0, dz = 0;
      for (let c = 0; c < 4; c++) {
        const wt = w[i * 4 + c] / 255; if (!wt) continue; const s = S[j[i * 4 + c]]; if (!s) continue;
        let rx = x - s.o[0], ry = y - s.o[1], rz = z - s.o[2]; const t = rx * s.d.x + ry * s.d.y + rz * s.d.z; rx -= s.d.x * t; ry -= s.d.y * t; rz -= s.d.z * t;
        let k = g * wt;
        if (s.trunk) {
          const belly = Math.exp(-(((y - waist) / (0.22 * u)) ** 2)), top = Math.min(1, Math.max(0, (neck - y) / (0.15 * u)));
          const r = Math.hypot(rx, rz), lim = Math.min(1, (0.2 * u) / Math.max(r, 1e-3)); // skirts do not balloon
          k *= (0.45 + 0.55 * belly) * top * lim;
          dz += rz * s.kz * k * (rz > 0 && g > 0 ? 1 + belly * 0.8 : 1);
        } else dz += rz * s.kz * k;
        dx += rx * s.k * k; dy += ry * s.k * k;
      }
      pos[i * 3] += dx; pos[i * 3 + 1] += dy; pos[i * 3 + 2] += dz;
    }
  };
}

function fitter(meta) {
  // carries things made for the frame's skull onto this face
  const [cx, cy, cz, tx, ty, tz, sx, sy, sz] = meta.fit;
  return (p, o) => { p[o] = cx + (p[o] - cx) * sx + tx; p[o + 1] = cy + (p[o + 1] - cy) * sy + ty; p[o + 2] = cz + (p[o + 2] - cz) * sz + tz; };
}

// What the plain fit leaves over, gathered on a grid about the skull, so that hair lies on each face's own scalp.
const NA = 32, NE = 16;
function scalpFollow(face) {
  if (face.follow) return face.follow;
  const h = face.head, f = fitter(face.meta), o = [0, (h.eyes[0][1] + h.eyes[1][1]) / 2, face.meta.fit[2]];
  const k = Math.abs(h.eyes[0][0] - h.eyes[1][0]) / 0.063;
  const acc = new Float32Array(NA * NE * 4), tmp = new Float32Array(3), P = h.ref || h.pos, N = h.nor, Q = face.pos;
  const cell = (x, y, z, r) => [(Math.atan2(x, z) / (2 * Math.PI) + 1) * NA, (Math.asin(Math.max(-1, Math.min(1, y / r))) / Math.PI + 0.5) * NE];
  for (let i = 0; i < h.n; i++) {
    if (h.kind[i] !== 0 && h.kind[i] !== 5) continue;
    const j = i * 3, x = P[j] - o[0], y = P[j + 1] - o[1], z = P[j + 2] - o[2], r = Math.hypot(x, y, z);
    if (r < 0.04 * k || (x * N[j] + y * N[j + 1] + z * N[j + 2]) / r < 0.4) continue;
    tmp[0] = P[j]; tmp[1] = P[j + 1]; tmp[2] = P[j + 2]; f(tmp, 0);
    const [a, e] = cell(x, y, z, r), ia = Math.floor(a), ie = Math.floor(e), fa = a - ia, fe = e - ie;
    for (let c = 0; c < 4; c++) {
      const w = (c & 1 ? fa : 1 - fa) * (c & 2 ? fe : 1 - fe), q = (Math.min(NE - 1, ie + (c >> 1)) * NA + ((ia + (c & 1)) % NA)) * 4;
      for (let d = 0; d < 3; d++) acc[q + d] += (Q[j + d] - tmp[d]) * w;
      acc[q + 3] += w;
    }
  }
  let G = new Float32Array(NA * NE * 3); const has = new Uint8Array(NA * NE);
  for (let i = 0; i < NA * NE; i++) if (acc[i * 4 + 3] > 0.05) { has[i] = 1; for (let d = 0; d < 3; d++) G[i * 3 + d] = acc[i * 4 + d] / acc[i * 4 + 3]; }
  for (let pass = 0; pass < 4; pass++) {   // fill the gaps, then ease it
    const S = new Float32Array(G.length), got = has.slice();
    for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) {
      const i = e * NA + a; let w = 0;
      for (let de = -1; de <= 1; de++) for (let da = -1; da <= 1; da++) {
        const ee = e + de; if (ee < 0 || ee >= NE) continue;
        const j = ee * NA + ((a + da + NA) % NA); if (!has[j]) continue;
        const ww = de || da ? 1 : 4; w += ww; for (let d = 0; d < 3; d++) S[i * 3 + d] += G[j * 3 + d] * ww;
      }
      if (w) { got[i] = 1; for (let d = 0; d < 3; d++) S[i * 3 + d] = has[i] && pass < 3 ? G[i * 3 + d] : S[i * 3 + d] / w; }
    }
    G = S; has.set(got);
  }
  return (face.follow = (p, j) => {
    const x = p[j] - o[0], y = p[j + 1] - o[1], z = p[j + 2] - o[2], r = Math.max(Math.hypot(x, y, z), 1e-4);
    f(p, j);
    // long hair hanging free keeps the plain fit
    const w = Math.min(1, Math.max(0, (0.24 * k - r) / (0.1 * k))); if (!w) return;
    const [a, e0] = cell(x, y, z, r), e = Math.min(e0, NE - 1.001), ia = Math.floor(a), ie = Math.floor(e), fa = a - ia, fe = e - ie;
    for (let c = 0; c < 4; c++) {
      const ww = w * (c & 1 ? fa : 1 - fa) * (c & 2 ? fe : 1 - fe), q = ((ie + (c >> 1)) * NA + ((ia + (c & 1)) % NA)) * 3;
      p[j] += G[q] * ww; p[j + 1] += G[q + 1] * ww; p[j + 2] += G[q + 2] * ww;
    }
  });
}

// Body skin beneath the neck of a scanned head is drawn in out of sight; the head's own edge lies on the body.
function sinkNeck(P, g, face, skinI) {
  const h = face.head, cell = 0.02, grid = new Map(), key = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
  let low = 9; const R = h.ref, N = h.nor, Q = face.pos;
  for (let i = 0; i < h.n; i++) {
    if (h.kind[i] !== 5 && h.kind[i] !== 0) continue;
    const j = i * 3; if (R[j + 1] > h.eyes[0][1] - 0.04) continue;
    low = Math.min(low, R[j + 1]); const k = key(Math.floor(R[j] / cell), Math.floor(R[j + 1] / cell), Math.floor(R[j + 2] / cell)), c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]);
  }
  const rim = h.rim ||= neckRim(h);
  for (let i = 0; i < g.n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (y < low - cell || g.k[i * 3 + 1] !== skinI) continue;
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell); let best = -1, bd = cell * cell;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
      for (const j of l) { const d = (R[j * 3] - x) ** 2 + (R[j * 3 + 1] - y) ** 2 + (R[j * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = j; } }
    }
    if (best < 0) continue;
    let e = 1; for (const j of rim) e = Math.min(e, (R[j * 3] - x) ** 2 + (R[j * 3 + 1] - y) ** 2 + (R[j * 3 + 2] - z) ** 2);
    const w = Math.min(1, Math.max(0, (Math.sqrt(e) - 0.008) / 0.03)), j = best * 3;
    for (let c = 0; c < 3; c++) P[i * 3 + c] += (Q[j + c] - R[j + c]) * w - N[j + c] * 0.012 * w;
  }
}
// Vertices along the open edge at the foot of the neck.
function neckRim(h) {
  const seen = new Map(), id = (i) => `${Math.round(h.pos[i * 3] * 5000)},${Math.round(h.pos[i * 3 + 1] * 5000)},${Math.round(h.pos[i * 3 + 2] * 5000)}`, E = new Map(), I = h.idx;
  const w = (i) => { const k = id(i); if (!seen.has(k)) seen.set(k, i); return seen.get(k); };
  for (let t = 0; t < I.length; t += 3) { if (h.kind[I[t]] !== 5) continue; for (let e = 0; e < 3; e++) { const a = w(I[t + e]), b = w(I[t + (e + 1) % 3]), k = a < b ? a * 65536 + b : b * 65536 + a; E.set(k, (E.get(k) || 0) + 1); } }
  const out = new Set(); for (const [k, n] of E) if (n === 1) { const a = Math.floor(k / 65536), b = k % 65536; if (h.kind[a] === 5 && h.kind[b] === 5 && h.pos[a * 3 + 1] < h.eyes[0][1] - 0.15 * h.k) { out.add(a); out.add(b); } }
  return [...out];
}

// Bare skin that meets the head follows whatever shape this face gave the neck.
function followNeck(P, g, face, skinI) {
  if (face.head.g) return sinkNeck(P, g, face, skinI);
  const h = face.head, cell = 0.01, grid = new Map(), key = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
  let low = 9;
  for (let i = 0; i < h.n; i++) {
    if (h.kind[i] !== 5) continue;
    const x = h.pos[i * 3], y = h.pos[i * 3 + 1], z = h.pos[i * 3 + 2], k = key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell));
    low = Math.min(low, y); const c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]);
  }
  for (let i = 0; i < g.n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (y < low - cell || g.k[i * 3 + 1] !== skinI) continue;
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell); let best = -1, bd = cell * cell;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const l = grid.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
      for (const j of l) { const d = (h.pos[j * 3] - x) ** 2 + (h.pos[j * 3 + 1] - y) ** 2 + (h.pos[j * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = j; } }
    }
    if (best < 0) continue;
    const w = Math.min(1, 2 - (2 * Math.sqrt(bd)) / cell);
    for (let c = 0; c < 3; c++) P[i * 3 + c] += (face.pos[best * 3 + c] - h.pos[best * 3 + c]) * w;
  }
}

export function outfit(kit, parts, def, face, textured) {
  const n = parts.reduce((a, p) => a + p.g.n, 0), ni = parts.reduce((a, p) => a + p.g.idx.length, 0), nl = parts.reduce((a, p) => a + (p.g.lo || p.g.idx).length, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4);
  const C = new Uint8Array(n * 3), T1 = new Uint8Array(n * 3), T2 = new Uint8Array(n * 3), K = new Uint8Array(n * 4), M = new Float32Array(n * 2), Rc = new Float32Array(n * 4);
  const IT = n > 65535 ? Uint32Array : Uint16Array, I = new IT(ni), L = new IT(nl);
  const skin = col(face.meta.skin), skinI = kit.mats.indexOf('skin');
  const fr = face.meta.fr, warp = girthField(kit, fr, def.girth || 0);
  const eyeShift = face.meta.wear || [0, 1, 2].map((i) => (face.meta.eyes[0][i] + face.meta.eyes[1][i]) / 2 - (face.head.eyes[0][i] + face.head.eyes[1][i]) / 2);
  let o = 0, oi = 0, ol = 0, hem = null;
  for (const { g, cols, slot } of parts) {
    const info = g.meta || {};
    const pal = DEFAULTS.map((d, i) => (cols[i] && cols[i] !== '-' ? col(cols[i]) : d ? col(d) : null));
    if (info.skin) { pal[5] = skin; pal[6] = skin.clone().multiply(new THREE.Color(1.0, 0.72, 0.68)); }
    if (!pal[0] || (!cols[0] && info.skin)) pal[0] = skin;
    pal[6] ||= pal[0].clone().lerp(new THREE.Color(0.8, 0.75, 0.65), 0.35); pal[7] ||= pal[0].clone().multiplyScalar(0.45);
    const bytes = pal.map((c) => { const b = [0, 0, 0]; srgb(c, b, 0); return b; }), sk = [0, 0, 0], sk2 = [0, 0, 0]; srgb(skin, sk, 0); srgb(skin.clone().multiply(new THREE.Color(1.0, 0.72, 0.68)), sk2, 0);
    pos.set(g.pos, o * 3); nor.set(g.nor, o * 3); J.set(g.j, o * 4); W.set(g.w, o * 4); M.set(g.m, o * 2);
    const P = pos.subarray(o * 3, (o + g.n) * 3);
    if (info.on === 'head') { const f = fitter(face.meta); for (let i = 0; i < g.n; i++) f(P, i * 3); }
    else if (info.on === 'own') { /* made for this face */ }
    else if (info.on === 'face') for (let i = 0; i < g.n * 3; i++) P[i] += eyeShift[i % 3];
    else { if (info.neck) followNeck(P, g, face, skinI); if (warp) warp(P, g.j, g.w, g.n); }
    if (info.hem != null) hem = Math.min(hem ?? 9, info.hem);
    for (let i = 0; i < g.n; i++) {
      const v = o + i, z = g.k[i * 3], m = g.k[i * 3 + 1], ao = g.k[i * 3 + 2];
      let c = bytes[z] || bytes[0]; const bareSkin = m === skinI && !info.skin && (!cols[z] || cols[z] === '-'); if (bareSkin) c = sk;
      const dim = textured && slot ? 1 : 0.45 + 0.55 * (ao / 255);
      C[v * 3] = c[0] * dim; C[v * 3 + 1] = c[1] * dim; C[v * 3 + 2] = c[2] * dim;
      T1.set(bareSkin ? sk2 : bytes[6], v * 3); T2.set(bareSkin ? sk : bytes[7], v * 3);
      K[v * 4] = m; K[v * 4 + 1] = ao;
      if (slot) { uv[v * 2] = slot.u + g.uv[i * 2] * slot.s; uv[v * 2 + 1] = slot.v + g.uv[i * 2 + 1] * slot.s; Rc[v * 4] = slot.u; Rc[v * 4 + 1] = slot.v; Rc[v * 4 + 2] = slot.s; }
    }
    for (let i = 0; i < g.idx.length; i++) I[oi++] = g.idx[i] + o;
    const lo = g.lo || g.idx; for (let i = 0; i < lo.length; i++) L[ol++] = lo[i] + o;
    o += g.n;
  }
  const lin = (a) => { const f = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) f[i] = LIN[a[i]]; return new THREE.BufferAttribute(f, 3, true); };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
  geo.setAttribute('color', lin(C));
  if (textured) {
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('aK', new THREE.BufferAttribute(K, 4, true));
    geo.setAttribute('aM', new THREE.BufferAttribute(M, 2)); geo.setAttribute('aT1', lin(T1)); geo.setAttribute('aT2', lin(T2)); geo.setAttribute('aRect', new THREE.BufferAttribute(Rc, 4));
  }
  return { geo: withLods(geo, I, L), hem };
}
const LIN = Uint16Array.from({ length: 256 }, (_, i) => { const c = i / 255; return Math.round((c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * 65535); });

// Both levels of detail share one index buffer; setDrawRange picks between them.
function withLods(geo, hi, lo) {
  const all = new hi.constructor(hi.length + (lo ? lo.length : 0)); all.set(hi); if (lo) all.set(lo, hi.length);
  geo.setIndex(new THREE.BufferAttribute(all, 1)); geo.setDrawRange(0, hi.length);
  geo.userData.lod = [hi.length, lo ? lo.length : 0];
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.2); geo.boundingBox = new THREE.Box3(new THREE.Vector3(-2, -1, -2), new THREE.Vector3(2, 3.5, 2));
  return geo;
}
export function setLod(geo, l) { const [a, b] = geo.userData.lod; if (l && b) geo.setDrawRange(a, b); else geo.setDrawRange(0, a); }

// Guide locks of groomed hair, fitted to this head. Under a hat only the stretch of each below the brim is kept.
export function fitGroom(G, face, hat) {
  const pos = G.pos.slice(), follow = scalpFollow(face), n = G.n * G.k;
  for (let i = 0; i < n; i++) follow(pos, i * 3);
  let keep = null;
  if (hat) {
    const h = underHat(pos, n, face, hat); keep = new Uint8Array(G.n * 2);
    for (let i = 0; i < G.n; i++) {
      let a = 0; while (a < G.k && h[i * G.k + a] >= 0) a++;
      let b = a; while (b < G.k - 1 && h[i * G.k + b + 1] < 0) b++;
      if (a < G.k) { keep[i * 2] = a; keep[i * 2 + 1] = b; }
    }
  }
  return { pos, keep };
}

export function hairGeometry(g, face, hat) {
  const n = g.n, pos = g.pos.slice(), follow = scalpFollow(face);
  for (let i = 0; i < n; i++) follow(pos, i * 3);
  let idx = g.idx, lo = g.lo, cap = g.groom?.cap || 0;
  if (hat) {
    const h = underHat(pos, n, face, hat);
    const below = (src) => { const k = []; for (let i = 0; i < src.length; i += 3) if (Math.min(h[src[i]], h[src[i + 1]], h[src[i + 2]]) < 0.004) k.push(src[i], src[i + 1], src[i + 2]); return Uint16Array.from(k); };
    cap = below(idx.subarray(0, cap)).length; idx = below(idx); if (lo) lo = below(lo);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(g.j, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(g.w, 4, true));
  geo.setAttribute('aAO', new THREE.BufferAttribute(g.ao, 1, true)); geo.setAttribute('aOp', new THREE.BufferAttribute(g.op || new Uint8Array(n).fill(255), 1, true)); geo.setAttribute('aTan', new THREE.BufferAttribute(g.tan, 3));
  withLods(geo, idx, lo); if (g.groom) geo.userData.cap = cap;
  return geo;
}

// Under a hat, hair is pressed to the skull. Returns how far each point stands above the brim.
function underHat(pos, n, face, hat) {
  const f = fitter(face.meta);
  const tmp = Float32Array.from(hat.slice(0, 3)); f(tmp, 0);
  const up = new THREE.Vector3(hat[3], hat[4], hat[5]), ax = new THREE.Vector3(hat[6], hat[7], hat[8]), az = new THREE.Vector3().crossVectors(ax, up);
  const RX = hat[9] * face.meta.fit[6] * 0.93, RZ = hat[10] * face.meta.fit[8] * 0.93;
  const h = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] - tmp[0], y = pos[i * 3 + 1] - tmp[1], z = pos[i * 3 + 2] - tmp[2], d = x * up.x + y * up.y + z * up.z; h[i] = d;
    const k = Math.min(1, Math.max(0, (d + 0.06) / 0.055)); if (k <= 0) continue;
    const a = x * ax.x + y * ax.y + z * ax.z, b = x * az.x + y * az.y + z * az.z;
    const e = Math.hypot(a / RX, b / RZ), lim = 1 + 0.6 * (1 - k) * (1 - k);
    if (e > lim) { const s = lim / e - 1; pos[i * 3] += (ax.x * a + az.x * b) * s; pos[i * 3 + 1] += (ax.y * a + az.y * b) * s; pos[i * 3 + 2] += (ax.z * a + az.z * b) * s; }
  }
  return h;
}

// The head keeps its own copy of positions, into which expressions are blended on the CPU.
export function headGeometry(face, shared, bareNeck = false) {
  const h = face.head, geo = new THREE.BufferGeometry();
  if (h.g) {
    bareNeck = false;
    if (!shared.attrs) shared.attrs = { uv: new THREE.BufferAttribute(h.uv, 2), skinIndex: new THREE.BufferAttribute(h.j, 4), skinWeight: new THREE.BufferAttribute(h.w, 4, true), aKind: new THREE.BufferAttribute(Float32Array.from(h.kind, (k) => (k === 5 ? 0 : k)), 1),
      aX: new THREE.BufferAttribute(h.x, 4, true), aCr: new THREE.BufferAttribute(h.cr, 4, true) };
  }
  if (!shared.attrs) shared.attrs = { uv: new THREE.BufferAttribute(h.uv, 2), skinIndex: new THREE.BufferAttribute(h.j, 4), skinWeight: new THREE.BufferAttribute(h.w, 4, true), aKind: new THREE.BufferAttribute(Float32Array.from(h.kind, (k) => (k === 5 ? 0 : k)), 1) };
  for (const k in shared.attrs) geo.setAttribute(k, shared.attrs[k]);
  const p = new THREE.BufferAttribute(face.pos.slice(), 3), n = new THREE.BufferAttribute(face.nor.slice(), 3);
  p.setUsage(THREE.DynamicDrawUsage); n.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', p); geo.setAttribute('normal', n);
  // kind 5 is the neck, left off when the body worn beneath supplies its own
  const pick = (src) => { const k = []; for (let i = 0; i < src.length; i += 3) { const c = h.kind[src[i]]; if (bareNeck && c === 5 || !face.map && c !== 0 && c !== 5) continue; k.push(src[i], src[i + 1], src[i + 2]); } return Uint16Array.from(k); };
  const cut = bareNeck || !face.map;
  return withLods(geo, cut ? pick(h.idx) : h.idx, h.lo && bareNeck ? pick(h.lo) : h.lo);
}

// Takes the lashes, which close the index of a scanned head, out of `geo` into a geometry of their own that shares its buffers.
export function lashGeometry(geo, face) {
  const h = face.head;
  if (h.lashAt == null) { let i = h.idx.length; while (i >= 3 && h.kind[h.idx[i - 3]] === 4) i -= 3; h.lashAt = i; }
  const n = h.idx.length - h.lashAt; if (!n) return null;
  geo.userData.lod = [h.lashAt, geo.userData.lod[1]]; geo.setDrawRange(0, h.lashAt);
  const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(geo.index); g.setDrawRange(h.lashAt, n); g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox;
  return g;
}

export function morph(geo, face, w, normals = true) {
  const h = face.head, P = geo.attributes.position, N = geo.attributes.normal, p = P.array, n = N.array;
  p.set(face.pos); if (normals) n.set(face.nor);
  if (h.expr) w = h.expr.resolve(w);
  for (let s = 0; s < w.length; s++) {
    const k = w[s]; if (k < 0.004 && k > -0.004) continue;
    const S = (face.shapes || h.shapes)[s]; if (!S) continue; const I = S.idx, D = S.d;
    for (let i = 0; i < I.length; i++) { const o = I[i] * 3, d = i * 3; p[o] += D[d] * k; p[o + 1] += D[d + 1] * k; p[o + 2] += D[d + 2] * k; }
    const Q = normals && h.nshapes[s];
    if (Q) for (let i = 0; i < Q.idx.length; i++) { const o = Q.idx[i] * 3, d = i * 3; n[o] += Q.d[d] * k; n[o + 1] += Q.d[d + 1] * k; n[o + 2] += Q.d[d + 2] * k; }
  }
  P.needsUpdate = true; if (normals) N.needsUpdate = true;
}
