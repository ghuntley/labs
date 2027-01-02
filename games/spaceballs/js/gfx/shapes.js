// Geometry for the builder's dressing tools: sweeps, lathes, extrusions, rounded boxes and rocks.
import * as THREE from './three.js';
import { rng } from '../core/util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const vec = p => (p.isVector3 ? p.clone() : Array.isArray(p) ? V(p[0], p[1], p[2]) : V(p.x, p.y, p.z));

export function geo(P, N, T, I) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I);
  if (!N) g.computeVertexNormals();
  return g;
}

// A grid surface. f(u, v) -> [x, y, z]. Faces point along du x dv.
export function grid(nu, nv, f, { tile = 1, flip = false, wrapU = false } = {}) {
  const P = [], T = [], I = [], col = new Array(nu + 1).fill(0); let prevRow = null;
  for (let j = 0; j <= nv; j++) {
    const row = []; let acc = 0;
    for (let i = 0; i <= nu; i++) {
      const p = f(i / nu, j / nv); row.push(p); P.push(p[0], p[1], p[2]);
      if (i) acc += Math.hypot(p[0] - row[i - 1][0], p[1] - row[i - 1][1], p[2] - row[i - 1][2]);
      if (prevRow) col[i] += Math.hypot(p[0] - prevRow[i][0], p[1] - prevRow[i][1], p[2] - prevRow[i][2]);
      T.push(acc / tile, col[i] / tile);
    }
    prevRow = row;
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  const g = geo(P, null, T, I);
  if (wrapU) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
  return g;
}

// Round the corners of a polyline.
export function fillet(pts, r, seg = 5) {
  const P = pts.map(vec); if (P.length < 3 || r <= 0) return P;
  const out = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1].clone().sub(P[i]), b = P[i + 1].clone().sub(P[i]), la = a.length(), lb = b.length();
    if (la < 1e-6 || lb < 1e-6) continue;
    a.divideScalar(la); b.divideScalar(lb);
    const k = Math.min(r, la * 0.5, lb * 0.5);
    if (a.dot(b) < -0.999) { out.push(P[i]); continue; }
    const A = P[i].clone().addScaledVector(a, k), B = P[i].clone().addScaledVector(b, k);
    for (let s = 0; s <= seg; s++) { const t = s / seg, u = 1 - t; out.push(V().addScaledVector(A, u * u).addScaledVector(P[i], 2 * u * t).addScaledVector(B, t * t)); }
  }
  out.push(P[P.length - 1]);
  return out;
}

// Frames carried along a path without twisting.
export function frames(P, up) {
  const T = P.map((p, i) => P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize());
  let n = up ? vec(up) : Math.abs(T[0].y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0);
  n.addScaledVector(T[0], -n.dot(T[0])); if (n.lengthSq() < 1e-6) n = V(0, 0, 1).addScaledVector(T[0], -T[0].z); n.normalize();
  const N = [], B = [];
  for (let i = 0; i < P.length; i++) {
    if (up) { n = vec(up); n.addScaledVector(T[i], -n.dot(T[i])); if (n.lengthSq() < 1e-6) n = N[i - 1]?.clone() || V(1, 0, 0); }
    else n = n.clone().addScaledVector(T[i], -n.dot(T[i]));
    n.normalize(); N.push(n); B.push(V().crossVectors(T[i], n));
  }
  return { T, N, B };
}

// A tube along a path. r may be a function of 0..1.
export function tube(path, r, { n = 10, tile = 1, caps = true, ribs = 0 } = {}) {
  const P = path.map(vec), { T, N, B } = frames(P), pos = [], nrm = [], uv = [], idx = [];
  const R = typeof r === 'function' ? r : () => r, circ = Math.max(1, Math.round(Math.PI * 2 * R(0) / tile));
  let len = 0; const L = [0]; for (let i = 1; i < P.length; i++) L.push((len += P[i].distanceTo(P[i - 1])));
  const q = V();
  for (let i = 0; i < P.length; i++) {
    const rad = R(L[i] / (len || 1)) * (ribs ? 1 + (i % 2 ? ribs : 0) : 1);
    for (let k = 0; k <= n; k++) {
      const a = k / n * Math.PI * 2; q.copy(N[i]).multiplyScalar(Math.cos(a)).addScaledVector(B[i], Math.sin(a));
      pos.push(P[i].x + q.x * rad, P[i].y + q.y * rad, P[i].z + q.z * rad); nrm.push(q.x, q.y, q.z); uv.push(k / n * circ, L[i] / tile);
    }
  }
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * (n + 1) + k, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  if (caps) for (const [i, s] of [[0, -1], [P.length - 1, 1]]) {
    const base = pos.length / 3, rad = R(i ? 1 : 0);
    pos.push(P[i].x, P[i].y, P[i].z); nrm.push(T[i].x * s, T[i].y * s, T[i].z * s); uv.push(0, 0);
    for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; q.copy(N[i]).multiplyScalar(Math.cos(a)).addScaledVector(B[i], Math.sin(a)); pos.push(P[i].x + q.x * rad, P[i].y + q.y * rad, P[i].z + q.z * rad); nrm.push(T[i].x * s, T[i].y * s, T[i].z * s); uv.push(Math.cos(a) * rad / tile, Math.sin(a) * rad / tile); }
    for (let k = 0; k < n; k++) if (s > 0) idx.push(base, base + 1 + k, base + 2 + k); else idx.push(base, base + 2 + k, base + 1 + k);
  }
  return geo(pos, nrm, uv, idx);
}

// Sweep a flat profile [[x, y], ...] (counter-clockwise) along a path. Profile x runs sideways, y along `up`.
export function sweep(path, prof, { up = [0, 1, 0], tile = 1, closed = true, caps = true, smooth = false } = {}) {
  const P = path.map(vec), { T, N, B } = frames(P, up), pos = [], nrm = [], uv = [], idx = [];
  // mitre: widen at corners so the section keeps its thickness
  const mit = P.map((p, i) => { if (!i || i === P.length - 1) return 1; const a = p.clone().sub(P[i - 1]).normalize(); return 1 / Math.max(0.5, a.dot(T[i])); });
  const m = prof.length, E = closed ? m : m - 1;
  const area = prof.reduce((s, p, i) => { const q = prof[(i + 1) % m]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area < 0 ? -1 : 1;
  const at = (i, [x, y]) => V().copy(P[i]).addScaledVector(B[i], x * mit[i]).addScaledVector(N[i], y * mit[i]);
  let run = 0;
  for (let e = 0; e < E; e++) {
    const a = prof[e], b = prof[(e + 1) % m], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 1e-7) continue;
    const nx = dy / l * sg, ny = -dx / l * sg, base = pos.length / 3; let len = 0;
    for (let i = 0; i < P.length; i++) {
      if (i) len += P[i].distanceTo(P[i - 1]);
      const n = V().addScaledVector(B[i], nx).addScaledVector(N[i], ny).normalize();
      for (const [p, v] of [[a, run], [b, run + l]]) { const w = at(i, p); pos.push(w.x, w.y, w.z); nrm.push(n.x, n.y, n.z); uv.push(len / tile, v / tile); }
      if (i) { const k = base + i * 2; if (sg > 0) idx.push(k - 2, k - 1, k, k - 1, k + 1, k); else idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    }
    run += l;
  }
  // B x N points against T, so settle the winding from the normals
  fixWinding(pos, nrm, idx);
  if (caps && closed) {
    const tri = THREE.ShapeUtils.triangulateShape(prof.map(p => new THREE.Vector2(p[0], p[1])), []);
    for (const [i, s] of [[0, -1], [P.length - 1, 1]]) {
      const base = pos.length / 3, n = T[i].clone().multiplyScalar(s);
      for (const p of prof) { const w = at(i, p); pos.push(w.x, w.y, w.z); nrm.push(n.x, n.y, n.z); uv.push(p[0] / tile, p[1] / tile); }
      for (const t of tri) idx.push(base + t[0], base + t[1], base + t[2]);
    }
    fixWinding(pos, nrm, idx);
  }
  const g = geo(pos, nrm, uv, idx);
  if (smooth) smoothNormals(g);
  return g;
}
// Turn every triangle to face the way its normals point.
export function fixWinding(pos, nrm, idx) {
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    if ((uy * vz - uz * vy) * nrm[a] + (uz * vx - ux * vz) * nrm[a + 1] + (ux * vy - uy * vx) * nrm[a + 2] < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
}
function smoothNormals(g) {
  const p = g.attributes.position, n = g.attributes.normal, map = new Map(), key = i => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i); const s = map.get(k) || map.set(k, V()).get(k); s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i); }
  for (let i = 0; i < p.count; i++) { const s = map.get(key(i)).clone().normalize(); n.setXYZ(i, s.x, s.y, s.z); }
}

// Revolve a profile [[r, y], ...] (bottom to top) about Y. Sharp corners stay sharp.
export function lathe(prof, { n = 24, tile = 1, a0 = 0, arc = Math.PI * 2, crease = 0.6 } = {}) {
  const pos = [], nrm = [], uv = [], idx = [], rmax = Math.max(...prof.map(p => p[0])), circ = Math.max(1, Math.round(arc * rmax / tile));
  const sn = []; for (let i = 0; i < prof.length - 1; i++) { const dx = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dx, dy) || 1; sn.push([dy / l, -dx / l, l]); }
  const blend = (a, b) => { if (!b || a[0] * b[0] + a[1] * b[1] < crease) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  let run = 0;
  for (let i = 0; i < sn.length; i++) {
    const s = sn[i]; if (s[2] < 1e-6) continue;
    const base = pos.length / 3;
    [[prof[i], blend(s, sn[i - 1]), run], [prof[i + 1], blend(s, sn[i + 1]), run + s[2]]].forEach(([[r, y], [nr, ny], v]) => {
      for (let k = 0; k <= n; k++) { const a = a0 + k / n * arc, c = Math.sin(a), d = Math.cos(a); pos.push(c * r, y, d * r); nrm.push(c * nr, ny, d * nr); uv.push(k / n * circ, v / tile); }
    });
    for (let k = 0; k < n; k++) { const a = base + k, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    run += s[2];
  }
  fixWinding(pos, nrm, idx);
  return geo(pos, nrm, uv, idx);
}

// Extrude an outline [[x, y], ...] along Z, centred, with an optional bevel.
export function extrude(outline, depth, { bevel = 0.01, holes = [] } = {}) {
  const s = new THREE.Shape(outline.map(p => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  const b = Math.min(bevel, depth * 0.3);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, depth - b * 2), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 8 });
  g.translate(0, 0, -(depth - b * 2) / 2); g.deleteAttribute('uv'); g.clearGroups();
  return g;
}

// A box with truly round edges: cushions, casings, soft furniture. Centred.
export function roundBox(w, h, d, r = 0.05, seg = 3, tile = 1) {
  const H = [w / 2, h / 2, d / 2]; r = Math.min(r, ...H);
  const pos = [], nrm = [], uv = [], idx = [];
  const stops = k => { const o = []; for (let i = 0; i <= seg; i++) o.push(-H[k] + r * (1 - Math.cos(i / seg * Math.PI / 2))); for (let i = seg; i >= 0; i--) o.push(H[k] - r * (1 - Math.cos(i / seg * Math.PI / 2))); return o; };
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const i = (k + 1) % 3, j = (k + 2) % 3, A = stops(i), B = stops(j), base = pos.length / 3;
    for (const b of B) for (const a of A) {
      const p = [0, 0, 0]; p[k] = s * H[k]; p[i] = a; p[j] = b;
      const c = p.map((v, m) => Math.max(-H[m] + r, Math.min(H[m] - r, v))), n = V(p[0] - c[0], p[1] - c[1], p[2] - c[2]).normalize();
      pos.push(c[0] + n.x * r, c[1] + n.y * r, c[2] + n.z * r); nrm.push(n.x, n.y, n.z);
      const [u, v] = k === 1 ? [p[0], p[2]] : k === 0 ? [p[2], p[1]] : [p[0], p[1]]; uv.push(u / tile, v / tile);
    }
    const W = A.length;
    for (let y = 0; y < B.length - 1; y++) for (let x = 0; x < W - 1; x++) { const q = base + y * W + x; idx.push(q, q + 1, q + W, q + 1, q + W + 1, q + W); }
  }
  fixWinding(pos, nrm, idx);
  return geo(pos, nrm, uv, idx);
}

// ------------------------------------------------------------------ rocks
function noise3(seed) {
  const r = rng(seed), t = Float32Array.from({ length: 4096 }, r), at = (x, y, z) => t[((x & 15) * 16 + (y & 15)) * 16 + (z & 15)];
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const l = (a, b, s) => a + (b - a) * s;
    return l(l(l(at(i, j, k), at(i + 1, j, k), u), l(at(i, j + 1, k), at(i + 1, j + 1, k), u), v), l(l(at(i, j, k + 1), at(i + 1, j, k + 1), u), l(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), u), v), w);
  };
}
// A weathered boulder of radius about 1, sitting on y=0. kind: boulder | slab | spire | shard | asteroid.
export function rock(seed = 1, { kind = 'boulder', detail = 3, tile = 0.5 } = {}) {
  const r = rng(seed * 977 + 13), N = noise3(seed * 31 + 7);
  const src = new THREE.IcosahedronGeometry(1, detail), sp = src.attributes.position;
  const map = new Map(), P = [], I = [];
  for (let i = 0; i < sp.count; i++) {
    const k = `${Math.round(sp.getX(i) * 1e4)},${Math.round(sp.getY(i) * 1e4)},${Math.round(sp.getZ(i) * 1e4)}`;
    let id = map.get(k); if (id === undefined) { map.set(k, (id = P.length)); P.push(V(sp.getX(i), sp.getY(i), sp.getZ(i)).normalize()); } I.push(id);
  }
  src.dispose();
  const cuts = Array.from({ length: kind === 'shard' ? 9 : kind === 'asteroid' ? 5 : 7 }, () => ({ n: V(r() - 0.5, r() - 0.3, r() - 0.5).normalize(), d: kind === 'shard' ? 0.55 + r() * 0.25 : 0.7 + r() * 0.25 }));
  const S = { boulder: [1, 0.75, 0.9], slab: [1.3, 0.4, 1], spire: [0.55, 1.8, 0.55], shard: [0.7, 1.1, 0.6], asteroid: [1.2, 0.85, 1] }[kind] || [1, 0.8, 1];
  const sx = S[0] * (0.85 + r() * 0.3), sy = S[1] * (0.85 + r() * 0.3), sz = S[2] * (0.85 + r() * 0.3);
  const pos = [], uv = [], shade = [];
  for (const d of P) {
    let rad = 1;
    for (const c of cuts) { const q = d.dot(c.n); if (q > 0.01) rad = Math.min(rad, c.d / q); }
    const f = N(d.x * 1.7 + 5, d.y * 1.7 + 5, d.z * 1.7 + 5) - 0.5, g = N(d.x * 4.3 + 9, d.y * 4.3, d.z * 4.3 + 3) - 0.5;
    rad *= 1 + f * 0.35 + g * 0.12;
    let x = d.x * rad * sx, y = d.y * rad * sy, z = d.z * rad * sz;
    if (kind === 'spire') { // a butte: sheer flanks, stepped strata, a skirt of talus
      const h = Math.hypot(d.x, d.z) || 1e-3, yy = d.y, lvl = Math.floor((yy + 1) * 5), step = 1 - lvl * 0.035 + (N(lvl, 3, 7) - 0.5) * 0.12;
      const t = (yy < -0.3 ? 1 + (-0.3 - yy) * 1.1 : 1) * step * (0.85 + f * 0.5 + g * 0.2) * (yy > 0.8 ? 1 - (yy - 0.8) * 3 : 1);
      x = d.x / h * sx * t * (yy > 0.8 ? h / 0.6 : 1); z = d.z / h * sz * t * (yy > 0.8 ? h / 0.6 : 1); y = Math.min(yy, 0.85) * sy + g * 0.1;
    }
    if (kind === 'slab') y += 0.03 * Math.sin(y * 30);
    if (kind !== 'asteroid') { y += sy * 0.55; if (y < 0) y *= 0.3; }
    pos.push(x, y, z); shade.push(kind === 'asteroid' ? 0.8 + g : Math.min(1, 0.55 + 0.6 * Math.max(0, y) / (sy * 1.2) + g * 0.3));
    uv.push(0, 0);
  }
  // Unwrap around the vertical, splitting only the seam, so no triangle shows its own patch.
  const g = geo(pos, null, uv, I), n = g.attributes.normal, circ = Math.max(1, Math.round(2 * Math.PI * (sx + sz) / 2 / tile));
  const P2 = [], N2 = [], T2 = [], I2 = [], O2 = [], seen = new Map(), cy = kind === 'asteroid' ? 0 : sy * 0.4;
  for (let i = 0; i < I.length; i += 3) {
    const us = [0, 1, 2].map(k => { const q = I[i + k] * 3; return Math.atan2(pos[q + 2], pos[q]) / (Math.PI * 2) + 0.5; });
    const wrap = Math.max(...us) - Math.min(...us) > 0.5;
    for (let k = 0; k < 3; k++) {
      const id = I[i + k], sh = wrap && us[k] < 0.5 ? 1 : 0, key = id * 2 + sh; let o = seen.get(key);
      if (o === undefined) {
        seen.set(key, (o = P2.length / 3)); const x = pos[id * 3], y = pos[id * 3 + 1], z = pos[id * 3 + 2];
        P2.push(x, y, z); N2.push(n.getX(id), n.getY(id), n.getZ(id)); O2.push(shade[id]);
        // climb over the top as well as up the side
        const rr = Math.hypot(x, z), el = Math.atan2(y - cy, rr);
        T2.push((us[k] + sh) * circ, (kind === 'spire' ? y - (y > sy ? rr * 0.5 : 0) : el * (sx + sy + sz) / 3) / tile);
      }
      I2.push(o);
    }
  }
  g.dispose();
  const out = geo(P2, N2, T2, I2); out.userData.occ = Float32Array.from(O2);
  return out;
}

// A clump of dry desert brush, about 1 m across, sitting on y=0. Vertex shade in userData.occ.
export function scrub(seed = 1, { twigs = 26, kind = 'bush' } = {}) {
  const r = rng(seed * 131 + 3), P = [], N = [], T = [], I = [], O = [];
  const blade = (a, b, w, s0, s1) => {
    const d = b.clone().sub(a), side = V(-d.z, 0.3, d.x).normalize().multiplyScalar(w), side2 = V().crossVectors(d, side).normalize().multiplyScalar(w);
    const n = V(b.x, b.y + 0.6, b.z).normalize();
    for (const s of [side, side2]) {
      const k = P.length / 3;
      P.push(a.x - s.x, a.y - s.y, a.z - s.z, a.x + s.x, a.y + s.y, a.z + s.z, b.x, b.y, b.z);
      for (let i = 0; i < 3; i++) N.push(n.x, n.y, n.z);
      T.push(0, 0, 1, 0, 0.5, 1); O.push(s0, s0, s1); I.push(k, k + 1, k + 2);
    }
  };
  const leaf = (c, s, sh) => {
    const a = r() * 6.28, u = V(Math.cos(a), r() - 0.3, Math.sin(a)).normalize().multiplyScalar(s), v = V().crossVectors(u, V(r() - 0.5, 1, r() - 0.5)).normalize().multiplyScalar(s * 0.6), k = P.length / 3, n = V(c.x, c.y + 0.4, c.z).normalize();
    for (const [i, j] of [[-1, 0], [0, -1], [1, 0], [0, 1]]) { P.push(c.x + u.x * i + v.x * j, c.y + u.y * i + v.y * j, c.z + u.z * i + v.z * j); N.push(n.x, n.y, n.z); T.push(i, j); O.push(sh); }
    I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  for (let i = 0; i < twigs; i++) {
    const a = r() * 6.28, el = kind === 'tuft' ? 0.9 + r() * 0.6 : 0.25 + r() * 1.1, L = 0.3 + r() * 0.3;
    const d = V(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), o = V((r() - 0.5) * 0.1, -0.02, (r() - 0.5) * 0.1);
    if (kind === 'tuft') { const m = o.clone().addScaledVector(d, L * 0.6), e = m.clone().add(V(d.x * L * 0.7, d.y * L * 0.2, d.z * L * 0.7)); blade(o, m.clone().addScaledVector(d, 0.05), 0.024, 0.4, 0.8); blade(m, e, 0.016, 0.8, 1); continue; }
    const m = o.clone().addScaledVector(d, L * 0.55), e = m.clone().add(d.clone().add(V(r() - 0.5, r() * 0.5, r() - 0.5)).normalize().multiplyScalar(L * 0.5));
    blade(o, m.clone().addScaledVector(d, 0.04), 0.016, 0.35, 0.7); blade(m, e, 0.01, 0.7, 1);
    const f = m.clone().add(d.clone().add(V(r() - 0.5, r() - 0.2, r() - 0.5)).normalize().multiplyScalar(L * 0.4)); blade(m, f, 0.008, 0.7, 1);
    if (kind === 'bush') for (let k = 0; k < 7; k++) leaf(m.clone().lerp(k % 2 ? e : f, 0.2 + r() * 0.9).add(V((r() - 0.5) * 0.12, (r() - 0.5) * 0.1, (r() - 0.5) * 0.12)), 0.05 + r() * 0.04, 0.6 + r() * 0.5);
  }
  const g = geo(P, N, T, I); g.userData.occ = Float32Array.from(O); return g;
}

// Points of a sagging line between a and b.
export function sag(a, b, drop, n = 16) {
  a = vec(a); b = vec(b); const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= drop * 4 * t * (1 - t); out.push(p); }
  return out;
}
export function curve(pts, n) { const c = new THREE.CatmullRomCurve3(pts.map(vec), false, 'centripetal'); return c.getPoints(n || Math.max(8, pts.length * 8)); }
