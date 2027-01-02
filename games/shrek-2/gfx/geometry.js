// Reads the shape of a mesh so the surface shader knows where its outer edges and curves are.
//   s2Edge    distance in UV units to up to four convex outer edges of the flat face (+EDGE_BIAS; 0 = none)
//   s2EdgeDir direction (radians, UV space) pointing inward from each of those edges
//   s2Form    x curvature (1/object unit, + convex), y edge wear 0..1, z crevice 0..1, w half-width of the face in UV units
import * as THREE from '../vendor/three.module.min.js';

export const EDGE_BIAS = 1000;

function read(attr, n) {
  const out = new Float32Array(attr.count * n);
  if (!attr.isInterleavedBufferAttribute && !attr.normalized && attr.array instanceof Float32Array && attr.itemSize === n) { out.set(attr.array.subarray(0, out.length)); return out; }
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = attr.getComponent(i, k);
  return out;
}

// scale: metres per object unit (quantised glTF stores positions in a unit box).
export function analyze(geo, scale = 1) {
  if (geo.userData.s2Form !== undefined) return geo.userData.s2Form;
  geo.userData.s2Form = false;
  const P = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.uv;
  if (!P || !N || !T || geo.attributes.skinIndex || geo.morphAttributes.position) return false;
  const nv = P.count, idx = geo.index ? geo.index.array : Uint32Array.from({ length: nv }, (_, i) => i), nt = (idx.length / 3) | 0;
  if (nt < 1 || nt > 250000) return false;
  const pos = read(P, 3), nrm = read(N, 3), uv = read(T, 2);
  const r = analyzeArrays(pos, nrm, uv, idx, scale);
  geo.setAttribute('s2Edge', new THREE.BufferAttribute(r.edge, 4));
  geo.setAttribute('s2EdgeDir', new THREE.BufferAttribute(r.dir, 4));
  geo.setAttribute('s2Form', new THREE.BufferAttribute(r.form, 4));
  geo.userData.s2Form = true;
  return true;
}

export function analyzeArrays(pos, nrm, uv, idx, scale = 1) {
  const nv = pos.length / 3, nt = (idx.length / 3) | 0;
  const edge = new Float32Array(nv * 4), dir = new Float32Array(nv * 4), form = new Float32Array(nv * 4);
  const unit = 1 / (scale || 1); // object units per metre

  // weld
  const weld = new Int32Array(nv), seen = new Map(), Q = Int32Array.from(pos, v => Math.round(v * 2000 * scale));
  for (let i = 0; i < nv; i++) {
    const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2];
    let k = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791), w;
    while ((w = seen.get(k)) !== undefined && (Q[w * 3] !== x || Q[w * 3 + 1] !== y || Q[w * 3 + 2] !== z)) k = (k + 1) | 0;
    if (w === undefined) seen.set(k, w = i);
    weld[i] = w;
  }
  // faces
  const fn = new Float32Array(nt * 3), area = new Float32Array(nt), adj = new Map();
  const ek = (a, b) => (a < b ? a * 67108864 + b : b * 67108864 + a);
  for (let t = 0; t < nt; t++) {
    const a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, c = idx[t * 3 + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    area[t] = l / 2; if (l > 0) { fn[t * 3] = x / l; fn[t * 3 + 1] = y / l; fn[t * 3 + 2] = z / l; }
    for (let e = 0; e < 3; e++) {
      const k = ek(weld[idx[t * 3 + e]], weld[idx[t * 3 + ((e + 1) % 3)]]), o = adj.get(k);
      if (o === undefined) adj.set(k, t); else if (typeof o === 'number') adj.set(k, [o, t]); else if (o.length < 6) o.push(t);
    }
  }
  const across = (t, e) => {
    const o = adj.get(ek(weld[idx[t * 3 + e]], weld[idx[t * 3 + ((e + 1) % 3)]]));
    if (o === undefined || typeof o === 'number') return -1;
    for (const s of o) if (s !== t) return s;
    return -1;
  };
  const fdot = (s, t) => fn[s * 3] * fn[t * 3] + fn[s * 3 + 1] * fn[t * 3 + 1] + fn[s * 3 + 2] * fn[t * 3 + 2];
  // height of the far corner of triangle s above the plane of t
  const side = (t, s, a) => {
    let far = 0;
    for (let k = 0; k < 3; k++) { const v = idx[s * 3 + k] * 3, h = (pos[v] - pos[a * 3]) * fn[t * 3] + (pos[v + 1] - pos[a * 3 + 1]) * fn[t * 3 + 1] + (pos[v + 2] - pos[a * 3 + 2]) * fn[t * 3 + 2]; if (Math.abs(h) > Math.abs(far)) far = h; }
    return far;
  };
  const smoothTri = t => {
    for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k] * 3; if (nrm[v] * fn[t * 3] + nrm[v + 1] * fn[t * 3 + 1] + nrm[v + 2] * fn[t * 3 + 2] < 0.995) return true; }
    return false;
  };

  // flat islands: coplanar triangles joined through shared (unsplit) vertices or coincident uvs
  const isl = new Int32Array(nt).fill(-1), islands = [];
  const sameUv = (t, s) => {
    let m = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const a = idx[t * 3 + i], b = idx[s * 3 + j]; if (weld[a] === weld[b] && Math.abs(uv[a * 2] - uv[b * 2]) + Math.abs(uv[a * 2 + 1] - uv[b * 2 + 1]) < 1e-4) m++; }
    return m >= 2;
  };
  const flatTri = new Uint8Array(nt);
  for (let t = 0; t < nt; t++) flatTri[t] = area[t] > 0 && !smoothTri(t) ? 1 : 0;
  for (let t = 0; t < nt; t++) {
    if (!flatTri[t] || isl[t] >= 0) continue;
    const id = islands.length, list = [t]; isl[t] = id; let A = 0;
    for (let i = 0; i < list.length; i++) {
      const c = list[i]; A += area[c];
      for (let e = 0; e < 3; e++) { const s = across(c, e); if (s >= 0 && isl[s] < 0 && flatTri[s] && fdot(t, s) > 0.9995 && sameUv(c, s)) { isl[s] = id; list.push(s); } }
    }
    islands.push({ list, area: A });
  }

  // What lies beyond a boundary edge, crossing narrow bevel strips. 1 convex, -1 concave, 0 neither.
  const bevel = 0.08 * unit, strip = new Uint8Array(nt);
  const beyond = (t, e) => {
    let s = across(t, e); if (s < 0) return 0;
    const a = idx[t * 3 + e], b = idx[t * 3 + ((e + 1) % 3)];
    const ex = pos[b * 3] - pos[a * 3], ey = pos[b * 3 + 1] - pos[a * 3 + 1], ez = pos[b * 3 + 2] - pos[a * 3 + 2], el = Math.hypot(ex, ey, ez) || 1;
    const path = []; let prev = t, pe = [weld[a], weld[b]];
    for (let step = 0; step < 10; step++) {
      const d = fdot(t, s);
      if (d > 0.9995 && step === 0) return 0;
      if (d < 0.7) {
        const h = side(t, s, a);
        if (h < -1e-5 * unit) { for (const p of path) strip[p] = 1; return 1; }
        return h > 1e-5 * unit ? -1 : 0;
      }
      // step onward across the edge most parallel to the start
      let best = -1, bs = -1, reach = 0;
      for (let k = 0; k < 3; k++) {
        const v = idx[s * 3 + k], w = idx[s * 3 + ((k + 1) % 3)];
        const rx = pos[v * 3] - pos[a * 3], ry = pos[v * 3 + 1] - pos[a * 3 + 1], rz = pos[v * 3 + 2] - pos[a * 3 + 2], al = (rx * ex + ry * ey + rz * ez) / el;
        reach = Math.max(reach, Math.sqrt(Math.max(0, rx * rx + ry * ry + rz * rz - al * al)));
        if (ek(weld[v], weld[w]) === ek(pe[0], pe[1])) continue;
        const n2 = across(s, k); if (n2 < 0 || n2 === prev || (isl[t] >= 0 && isl[n2] === isl[t])) continue;
        const fx = pos[w * 3] - pos[v * 3], fy = pos[w * 3 + 1] - pos[v * 3 + 1], fz = pos[w * 3 + 2] - pos[v * 3 + 2];
        let sc = Math.abs(fx * ex + fy * ey + fz * ez) / ((Math.hypot(fx, fy, fz) || 1) * el);
        if (weld[v] !== pe[0] && weld[v] !== pe[1] && weld[w] !== pe[0] && weld[w] !== pe[1]) sc += 1;
        if (sc > bs) { bs = sc; best = k; }
      }
      if (reach > bevel || best < 0) return 0;
      path.push(s); pe = [weld[idx[s * 3 + best]], weld[idx[s * 3 + ((best + 1) % 3)]]]; prev = s; s = across(s, best);
    }
    return 0;
  };

  const owner = new Int32Array(nv).fill(-1);
  islands.forEach((I, id) => {
    const segs = []; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    for (const t of I.list) for (let e = 0; e < 3; e++) {
      const a = idx[t * 3 + e], b = idx[t * 3 + ((e + 1) % 3)], c = idx[t * 3 + ((e + 2) % 3)];
      const au = uv[a * 2], av = uv[a * 2 + 1];
      u0 = Math.min(u0, au); u1 = Math.max(u1, au); v0 = Math.min(v0, av); v1 = Math.max(v1, av);
      const s = across(t, e); if (s >= 0 && isl[s] === id) continue;
      if (beyond(t, e) <= 0) continue;
      let du = uv[b * 2] - au, dv = uv[b * 2 + 1] - av; const L = Math.hypot(du, dv); if (L < 1e-6) continue;
      du /= L; dv /= L; let nu = -dv, nw = du;
      if ((uv[c * 2] - au) * nu + (uv[c * 2 + 1] - av) * nw < 0) { nu = -nu; nw = -nw; }
      segs.push({ nu, nw, c: nu * au + nw * av, L });
    }
    I.segs = segs; I.half = Math.min(u1 - u0, v1 - v0) / 2;
  });
  islands.forEach((I, id) => {
    const lines = [];
    for (const s of I.segs) {
      const l = lines.find(l => l.nu * s.nu + l.nw * s.nw > 0.995 && Math.abs(l.c - s.c) < 0.01 + I.half * 0.01);
      if (l) l.L += s.L; else lines.push({ ...s });
    }
    lines.sort((p, q) => q.L - p.L);
    const verts = new Set(); for (const t of I.list) for (let k = 0; k < 3; k++) verts.add(idx[t * 3 + k]);
    // keep only lines that bound the whole face, so nothing inside is cut away
    const keep = [];
    for (const l of lines) {
      if (keep.length === 4) break;
      let ok = true; for (const v of verts) if (l.nu * uv[v * 2] + l.nw * uv[v * 2 + 1] - l.c < -(0.005 + I.half * 0.02)) { ok = false; break; }
      if (ok) keep.push(l);
    }
    const onStrip = I.list.some(t => strip[t]);
    for (const v of verts) {
      if (owner[v] >= 0 && owner[v] !== id) { edge.fill(0, v * 4, v * 4 + 4); continue; }
      owner[v] = id;
      form[v * 4 + 3] = I.half;
      if (onStrip) { form[v * 4 + 1] = 1; continue; }
      keep.forEach((l, k) => { edge[v * 4 + k] = EDGE_BIAS + Math.max(0, l.nu * uv[v * 2] + l.nw * uv[v * 2 + 1] - l.c); dir[v * 4 + k] = Math.atan2(l.nw, l.nu); });
    }
  });
  for (let t = 0; t < nt; t++) if (strip[t]) for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k]; form[v * 4 + 1] = 1; edge.fill(0, v * 4, v * 4 + 4); }

  // curvature of smooth surfaces
  const cs = new Float32Array(nv), cw = new Float32Array(nv), bad = new Uint8Array(nv);
  for (let t = 0; t < nt; t++) {
    if (flatTri[t] || strip[t]) continue;
    // coarsely faceted shapes with smoothed normals are not really round
    let coarse = false;
    for (let k = 0; k < 3; k++) { const v = idx[t * 3 + k] * 3; if (nrm[v] * fn[t * 3] + nrm[v + 1] * fn[t * 3 + 1] + nrm[v + 2] * fn[t * 3 + 2] < 0.94) coarse = true; }
    if (coarse) for (let k = 0; k < 3; k++) bad[weld[idx[t * 3 + k]]] = 1;
    for (let e = 0; e < 3; e++) {
      const a = idx[t * 3 + e], b = idx[t * 3 + ((e + 1) % 3)];
      const dx = pos[b * 3] - pos[a * 3], dy = pos[b * 3 + 1] - pos[a * 3 + 1], dz = pos[b * 3 + 2] - pos[a * 3 + 2], d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 1e-14) continue;
      const k = ((nrm[b * 3] - nrm[a * 3]) * dx + (nrm[b * 3 + 1] - nrm[a * 3 + 1]) * dy + (nrm[b * 3 + 2] - nrm[a * 3 + 2]) * dz) / d2;
      // weight toward the direction of greatest bend, so cylinders keep their true radius
      const wgt = 0.15 + Math.min(1, Math.abs(k) * Math.sqrt(d2) * 8);
      cs[a] += k * wgt; cw[a] += wgt; cs[b] += k * wgt; cw[b] += wgt;
    }
  }
  for (let i = 0; i < nv; i++) if (cw[i] && !form[i * 4 + 1]) {
    const k = cs[i] / cw[i], km = k * unit; // per metre
    form[i * 4] = bad[weld[i]] ? 0 : k;
    // tight convex rounding on dense meshes reads as a worn edge; hollows gather dirt
    form[i * 4 + 1] = Math.min(1, Math.max(0, (km - 12) / 30));
    form[i * 4 + 2] = Math.min(1, Math.max(0, (-km - 3) / 15));
  }
  return { edge, dir, form };
}

// ---------------------------------------------------------------- UVs in metres for three.js primitives
const PRIM = /^(Box|Plane|Cylinder|Cone|Sphere|Circle|Ring|Torus|TorusKnot|Capsule|Lathe|Icosahedron|Dodecahedron|Octahedron|Tetrahedron|Polyhedron|Shape|Tube)Geometry$/;
const fixed = new WeakMap();

export function needsMetricUv(geo) {
  if (!geo || geo.userData.s2Metric || geo.userData.keepUv) return false;
  if (!geo.attributes.uv) return !!geo.attributes.position;
  return PRIM.test(geo.type);
}

// Returns a copy of `geo` whose UVs are in metres for an object scaled by s.
export function metricUv(geo, s = new THREE.Vector3(1, 1, 1)) {
  const key = `${s.x.toFixed(3)},${s.y.toFixed(3)},${s.z.toFixed(3)}`;
  let m = fixed.get(geo); if (!m) fixed.set(geo, m = new Map());
  if (m.has(key)) return m.get(key);
  let g = geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = geo.parameters || {}, uv = g.attributes.uv, pos = g.attributes.position, nor = g.attributes.normal;
  const type = geo.type, sxz = (Math.abs(s.x) + Math.abs(s.z)) / 2, sy = Math.abs(s.y);
  if (uv && /^(Cylinder|Cone)Geometry$/.test(type)) {
    const r = ((p.radiusTop ?? 0) + (p.radiusBottom ?? p.radius)) / (type === 'ConeGeometry' ? 1 : 2), circ = 2 * Math.PI * r * sxz * ((p.thetaLength ?? Math.PI * 2) / (Math.PI * 2));
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(nor.getY(i)) > 0.99) uv.setXY(i, pos.getX(i) * s.x, -pos.getZ(i) * s.z * Math.sign(nor.getY(i)));
      else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * p.height * sy);
    }
  } else if (uv && type === 'SphereGeometry') {
    const r = p.radius;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (p.phiLength ?? Math.PI * 2) * r * sxz, uv.getY(i) * (p.thetaLength ?? Math.PI) * r * sy);
  } else if (uv && (type === 'TorusGeometry' || type === 'TorusKnotGeometry' || type === 'TubeGeometry')) {
    const r = p.radius || 1, tube = p.tube || p.radius * 0.3 || 0.4, len = type === 'TorusGeometry' ? r * (p.arc || Math.PI * 2) : type === 'TubeGeometry' ? p.path.getLength() : r * 12;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * sxz, uv.getY(i) * Math.PI * 2 * tube * sxz);
  } else if (uv && (type === 'CapsuleGeometry' || type === 'LatheGeometry')) {
    g.computeBoundingBox(); const b = g.boundingBox, r = Math.max(b.max.x, b.max.z);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r * sxz, (pos.getY(i) - b.min.y) * sy + (type === 'LatheGeometry' ? uv.getY(i) * 0.001 : 0));
  } else {
    g = boxUv(g, s);
  }
  g.userData.s2Metric = true; delete g.userData.s2Form;
  for (const a of ['s2Edge', 's2EdgeDir', 's2Form']) g.deleteAttribute(a);
  m.set(key, g);
  return g;
}

// Box projection in metres. Splits shared vertices whose faces disagree.
export function boxUv(geo, s = new THREE.Vector3(1, 1, 1), offset = null) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position, n = pos.count, out = new Float32Array(n * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3(), e = new THREE.Vector3();
  const o = offset || new THREE.Vector3();
  for (let i = 0; i + 2 < n; i += 3) {
    a.fromBufferAttribute(pos, i).multiply(s).add(o); b.fromBufferAttribute(pos, i + 1).multiply(s).add(o); c.fromBufferAttribute(pos, i + 2).multiply(s).add(o);
    f.subVectors(c, b); e.subVectors(a, b); f.cross(e);
    const ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    [a, b, c].forEach((v, k) => {
      let U, V;
      if (ay >= ax && ay >= az) { U = v.x; V = f.y > 0 ? -v.z : v.z; }
      else if (ax >= az) { U = f.x > 0 ? -v.z : v.z; V = v.y; }
      else { U = f.z > 0 ? v.x : -v.x; V = v.y; }
      out[(i + k) * 2] = U; out[(i + k) * 2 + 1] = V;
    });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  g.userData = { ...geo.userData, s2Metric: true };
  return g;
}
