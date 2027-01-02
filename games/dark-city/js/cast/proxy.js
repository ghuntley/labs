// A coarse stand-in for the dressed body, measured from its meshes, so that hands, seats and other bodies can meet it.
// Each part is a capsule with an elliptical section, carried by one bone. Loose skirts, coat tails, hair and hats are left out.
import * as THREE from '../vendor/three.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const GROUPS = { torso: ['chest', 'belly', 'pelvis'], armL: ['upperArmL', 'foreArmL', 'handL'], armR: ['upperArmR', 'foreArmR', 'handR'], legL: ['thighL', 'shinL', 'footL'], legR: ['thighR', 'shinR', 'footR'] };
GROUPS.arms = [...GROUPS.armL, ...GROUPS.armR]; GROUPS.legs = [...GROUPS.legL, ...GROUPS.legR]; GROUPS.body = ['head', 'neck', ...GROUPS.torso];

const pct = (a, q) => { if (!a.length) return 0; a.sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.max(0, Math.round(q * (a.length - 1))))]; };

// Measures the parts of one outfit. Shared by everyone who wears it.
export function measure(fig) {
  const { kit, asset, skeleton, rest } = fig, B = kit.B, u = rest[0].y / 0.98;
  const inv = skeleton.boneInverses, owner = new Int16Array(kit.bones.length).fill(-1);
  const parts = [];
  const add = (name, bone, from, bones, r0) => { const i = parts.length; parts.push({ name, bone, b: B[bone], from, pts: [], r0 }); for (const n of bones) owner[B[n]] = i; return i; };
  const torso = add('torso', 'hips', null, ['hips', 'spine', 'chest', 'upperChest', 'shoulderL', 'shoulderR']);
  add('neck', 'neck', 'head', ['neck'], 0.055); add('head', 'head', null, ['head'], 0.09);
  for (const s of 'LR') {
    add('upperArm' + s, 'upperArm' + s, 'foreArm' + s, ['upperArm' + s], 0.05);
    add('foreArm' + s, 'foreArm' + s, 'hand' + s, ['foreArm' + s], 0.04);
    add('hand' + s, 'hand' + s, 'fingers' + s, ['hand', 'thumb', 'thumb2', 'index', 'index2', 'fingers', 'fingers2'].map((n) => n + s), 0.03);
    add('thigh' + s, 'thigh' + s, 'shin' + s, ['thigh' + s], 0.085);
    add('shin' + s, 'shin' + s, 'foot' + s, ['shin' + s], 0.06);
    add('foot' + s, 'foot' + s, 'toe' + s, ['foot' + s, 'toe' + s], 0.045);
  }
  const cloth0 = B.c0, v = V(), head = parts[2];
  const take = (P, J, W, n, keep, isHead) => {
    for (let i = 0; i < n; i++) {
      if (keep && !keep[i]) continue;
      let best = 0, bw = -1, loose = 0;
      for (let c = 0; c < 4; c++) { const w = W[i * 4 + c], j = J[i * 4 + c]; if (j >= cloth0) loose += w; if (w > bw) { bw = w; best = j; } }
      if (loose > 60) continue;
      const o = owner[best]; if (o < 0) continue;
      if (o === 2 && !isHead) continue; // hats and spectacles
      v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      if (o === torso) parts[o].pts.push(v.x, v.y, v.z); else { v.applyMatrix4(inv[parts[o].b]); parts[o].pts.push(v.x, v.y, v.z); }
    }
  };
  const g = asset.geo, A = g.attributes, n = A.position.count, keep = new Uint8Array(n), I = g.index.array;
  for (let i = 0; i < g.userData.lod[0]; i++) keep[I[i]] = 1;
  take(A.position.array, A.skinIndex.array, A.skinWeight.array, n, keep, false);
  const h = asset.face.head, hk = new Uint8Array(h.n); for (let i = 0; i < h.n; i++) hk[i] = h.kind[i] === 0 || h.kind[i] === 5 ? 1 : 0;
  take(asset.face.pos, h.j, h.w, h.n, hk, true);

  const out = [];
  const cap = (name, bone, a, b, rx, rz, rx2 = rx, rz2 = rz) => out.push({ name, bone, b: B[bone], a, b2: b, rx, rz, rx2, rz2, r: (rx + rz + rx2 + rz2) / 4 });
  // torso: three bands up the trunk, each fitted to its own section
  const T = parts[torso].pts, y0 = rest[B.thighL].y - 0.1 * u, y1 = rest[B.spine].y + 0.02 * u, y2 = rest[B.upperChest].y - 0.06 * u, y3 = rest[B.upperArmL].y + 0.02 * u;
  const band = (name, bone, lo, hi, dx, dz, under, over) => {
    const xs = [], zs = [];
    for (let i = 0; i < T.length; i += 3) if (T[i + 1] > lo && T[i + 1] < hi && Math.abs(T[i]) < 0.3 * u) { xs.push(Math.abs(T[i])); zs.push(T[i + 2]); }
    const rx = xs.length > 20 ? pct(xs, 0.97) : dx * u, zf = zs.length > 20 ? pct(zs, 0.97) : dz * u, zb = zs.length > 20 ? pct(zs, 0.03) : -dz * u;
    const rz = (zf - zb) / 2, cz = (zf + zb) / 2, o = rest[B[bone]], e = Math.min(rz, rx) * 0.75;
    // bands run into one another, so that the trunk is solid through its joins
    let a = lo + e - under * e, b = hi - e + over * e; if (b < a) a = b = (a + b) / 2;
    cap(name, bone, V(-o.x, a - o.y, cz - o.z), V(-o.x, b + 1e-3 - o.y, cz - o.z), rx, rz);
    out[out.length - 1].ry = e;
  };
  band('pelvis', 'hips', y0, y1, 0.17, 0.12, 0, 0.8); band('belly', 'spine', y1, y2, 0.15, 0.11, 0.8, 0.8); band('chest', 'upperChest', y2, y3 + 0.03 * u, 0.17, 0.12, 0.8, 0);

  for (const p of parts.slice(1)) {
    const P = p.pts, r0 = p.r0 * u;
    if (p === head) {
      const xs = [], ys = [], zs = [];
      for (let i = 0; i < P.length; i += 3) { xs.push(Math.abs(P[i])); ys.push(P[i + 1]); zs.push(P[i + 2]); }
      const rx = pct(xs, 0.97), top = pct(ys, 0.995), bot = pct(ys, 0.03), zf = pct(zs, 0.98), zb = pct(zs, 0.02), rz = (zf - zb) / 2, cz = (zf + zb) / 2, e = Math.min(rx, (top - bot) / 2);
      cap('head', 'head', V(0, bot + e, cz), V(0, top - e, cz), rx, rz); out[out.length - 1].ry = e; out[out.length - 1].box = [bot, top, zb, zf];
      continue;
    }
    const end = rest[B[p.from]].clone().sub(rest[p.b]);
    if (/^hand/.test(p.name)) end.multiplyScalar(1.5);
    if (/^foot/.test(p.name)) { // level along the sole
      const ank = rest[p.b].y, h = Math.max(0.035 * u, ank * 0.5), len = Math.max(end.z * 1.3, 0.12 * u);
      cap(p.name, p.bone, V(0, h - ank, -0.02 * u), V(0, h - ank, len - h), 0.048 * u, h, 0.05 * u, h * 0.8); out[out.length - 1].b2.y -= h * 0.2; continue;
    }
    const L = end.length(), d = end.clone().divideScalar(L);
    // section axes: x across, z through the depth (or the thickness of a hand or foot)
    const [ex, ez] = section(d);
    const cx = [[], []];
    for (let i = 0; i < P.length; i += 3) {
      v.set(P[i], P[i + 1], P[i + 2]); const t = v.dot(d) / L; if (t < 0.05 || t > 1.05) continue;
      const k = t < 0.5 ? 0 : 1; cx[k].push(v.dot(ex), v.dot(ez));
    }
    const fit = (k) => {
      const a = cx[k]; if (a.length < 24) return [0, 0, r0, r0 * (/^hand/.test(p.name) ? 0.5 : 1)];
      const X = [], Z = []; for (let i = 0; i < a.length; i += 2) { X.push(a[i]); Z.push(a[i + 1]); }
      const x0 = pct(X, 0.04), x1 = pct(X, 0.96), z0 = pct(Z, 0.04), z1 = pct(Z, 0.96);
      const lim = (r) => Math.min(Math.max(r, r0 * 0.4), r0 * 1.8);
      return [(x0 + x1) / 2, (z0 + z1) / 2, lim((x1 - x0) / 2), lim((z1 - z0) / 2)];
    };
    const A0 = fit(0), A1 = fit(1);
    const a = d.clone().multiplyScalar(L * 0.1).addScaledVector(ex, A0[0]).addScaledVector(ez, A0[1]);
    const b = d.clone().multiplyScalar(L * 0.92).addScaledVector(ex, A1[0]).addScaledVector(ez, A1[1]);
    cap(p.name, p.bone, a, b, A0[2], A0[3], A1[2], A1[3]);
  }
  for (const c of out) {
    const d = c.b2.clone().sub(c.a); c.len = Math.max(d.length(), 1e-4); c.d = d.divideScalar(c.len);
    [c.ex, c.ez] = section(c.d); c.ry ??= Math.min(c.rx, c.rz);
  }
  return out;
}

function section(d) {
  // the second axis lies as near the body's depth (or, for limbs lying along it, its height) as it can
  const ref = Math.abs(d.z) > 0.7 || Math.abs(d.x) > 0.7 ? V(0, 1, 0) : V(0, 0, 1);
  const ez = ref.addScaledVector(d, -ref.dot(d)).normalize(), ex = V().crossVectors(d, ez).normalize();
  return [ex, ez];
}

// Signed distance from a point in the part's own space; `q` receives the nearest surface point and `nrm` its normal.
const w = V(), c = V();
function sdf(C, p, q, nrm) {
  w.subVectors(p, C.a); const t = w.dot(C.d), s = Math.min(1, Math.max(0, t / C.len));
  const rx = C.rx + (C.rx2 - C.rx) * s, rz = C.rz + (C.rz2 - C.rz) * s, ry = C.ry;
  c.copy(C.a).addScaledVector(C.d, s * C.len); w.subVectors(p, c);
  const x = w.dot(C.ex) / rx, y = w.dot(C.d) / ry, z = w.dot(C.ez) / rz, k = Math.sqrt(x * x + y * y + z * z);
  // gradient of the ellipsoid
  let gx = x / rx, gy = y / ry, gz = z / rz; const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= gl; gy /= gl; gz /= gl;
  const dist = k < 1e-6 ? -Math.min(rx, rz) : (k * (k - 1)) / gl;
  if (q) {
    const m = k < 1e-6 ? 0 : 1 / k;
    q.copy(c).addScaledVector(C.ex, x * m * rx).addScaledVector(C.d, y * m * ry).addScaledVector(C.ez, z * m * rz);
    nrm.set(0, 0, 0).addScaledVector(C.ex, gx).addScaledVector(C.d, gy).addScaledVector(C.ez, gz);
  }
  return dist;
}

const M = new THREE.Matrix4(), lp = V(), lq = V(), ln = V(), one = V(1, 1, 1), tq = new THREE.Quaternion(), tp = V();

export class Proxy {
  constructor(fig) {
    this.fig = fig; this.space = 'world';
    const a = fig.asset; this.parts = (a.proxy ||= measure(fig));
    this.by = Object.fromEntries(this.parts.map((p) => [p.name, p]));
    this.capsules = this.parts.map((p) => ({ name: p.name, bone: p.bone, a: p.a, b: p.b2, r: p.r, rx: (p.rx + p.rx2) / 2, rz: (p.rz + p.rz2) / 2 }));
    this.mats = this.parts.map(() => new THREE.Matrix4()); this.invs = this.parts.map(() => new THREE.Matrix4());
    this.marks = this.landmarks();
  }
  // Brings the parts to where the bones are now. Queries do this themselves unless `held` is set.
  sync() {
    const f = this.fig, body = this.space === 'body';
    if (!body) f.root.updateWorldMatrix(true, false);
    this.k = body ? 1 : f.scale;
    this.parts.forEach((p, i) => {
      const b = f.bones[p.b];
      if (body) { f.chain(p.b, tq, tp); this.mats[i].compose(tp, tq, one); }
      else { f.syncWorld(b); this.mats[i].copy(b.matrixWorld); }
      this.invs[i].copy(this.mats[i]).invert();
    });
    return this;
  }
  // Holds the pose for a run of queries: proxy.hold(() => { ... }).
  hold(fn) { this.sync(); this.held = true; try { return fn(this); } finally { this.held = false; } }
  pick(only) {
    if (!only) return null;
    const s = new Set(); for (const n of [].concat(only)) for (const m of GROUPS[n] || [n]) s.add(m); return s;
  }
  nearest(p, only, full) {
    if (!this.held) this.sync();
    const S = this.pick(only); let best = Infinity, bi = -1; const q = full ? V() : null, n = full ? V() : null;
    for (let i = 0; i < this.parts.length; i++) {
      const C = this.parts[i]; if (S && !S.has(C.name)) continue;
      lp.copy(p).applyMatrix4(this.invs[i]); const d = sdf(C, lp, full ? lq : null, ln);
      if (d < best) { best = d; bi = i; if (full) { q.copy(lq); n.copy(ln); } }
    }
    if (bi < 0) return null;
    if (!full) return best * this.k;
    const C = this.parts[bi];
    return { d: best * this.k, point: q.applyMatrix4(this.mats[bi]), normal: n.transformDirection(this.mats[bi]), part: C.name, bone: C.bone };
  }
  distance(p, only) { return this.nearest(p, only, false) ?? Infinity; }
  closest(p, only) { return this.nearest(p, only, true); }
  // Moves p out of the body, keeping r clear of it. Returns p.
  push(p, r = 0, only) {
    const run = () => { for (let i = 0; i < 3; i++) { const h = this.closest(p, only); if (!h || h.d >= r - 1e-4) break; p.copy(h.point).addScaledVector(h.normal, r); } return p; };
    return this.held ? run() : this.hold(run);
  }
  raycast(from, dir, max = 5, only) {
    const run = () => {
      const d = dir.clone().normalize(), p = V(); let t = 0;
      for (let i = 0; i < 96 && t <= max; i++) {
        p.copy(from).addScaledVector(d, t); const s = this.distance(p, only);
        if (s < 0.002) { const h = this.closest(p, only); return { t, point: h.point, normal: h.normal, part: h.part, bone: h.bone }; }
        t += Math.max(s * 0.9, 0.002);
      }
      return null;
    };
    return this.held ? run() : this.hold(run);
  }
  // Lowest point of the body, or of some parts, along `up` (world Y by default).
  lowest(only, up = V(0, 1, 0)) {
    if (!this.held) this.sync();
    const S = this.pick(only); let best = Infinity, out = null;
    this.parts.forEach((C, i) => {
      if (S && !S.has(C.name)) return;
      const dn = ln.copy(up).transformDirection(this.invs[i]).negate();
      for (const s of [0, 1]) {
        const rx = s ? C.rx2 : C.rx, rz = s ? C.rz2 : C.rz, x = dn.dot(C.ex) * rx, y = dn.dot(C.d) * C.ry, z = dn.dot(C.ez) * rz, l = Math.hypot(x, y, z) || 1;
        const q = V().copy(s ? C.b2 : C.a).addScaledVector(C.ex, (x / l) * rx).addScaledVector(C.d, (y / l) * C.ry).addScaledVector(C.ez, (z / l) * rz).applyMatrix4(this.mats[i]);
        const h = q.dot(up); if (h < best) { best = h; out = { point: q, part: C.name }; }
      }
    });
    return out;
  }

  landmarks() {
    const f = this.fig, B = f.B, m = {}, u = f.rest[0].y / 0.98, by = this.by;
    const mid = (n) => by[n].a.clone().lerp(by[n].b2, 0.5);
    const put = (n, bone, p) => { m[n] = { bone, p }; };
    const ch = by.chest, be = by.belly, pe = by.pelvis, hd = by.head;
    put('chest', ch.bone, mid('chest').add(V(0, 0, ch.rz))); put('back', ch.bone, mid('chest').add(V(0, -0.05 * u, -ch.rz)));
    put('belly', be.bone, mid('belly').add(V(0, 0, be.rz))); put('seat', pe.bone, pe.a.clone().add(V(0, -pe.ry, -pe.rz * 0.3)));
    put('crown', 'head', V(0, hd.box[1], hd.a.z)); put('chin', 'head', V(0, f.mouthOff.y - 0.045 * u, f.mouthOff.z - 0.01 * u)); put('mouth', 'head', f.mouthOff.clone());
    for (const s of 'LR') {
      const sg = s === 'L' ? 1 : -1, ua = by['upperArm' + s], th = by['thigh' + s], sh = by['shin' + s], ft = by['foot' + s];
      put('palm' + s, 'hand' + s, f.gripPoint ? f.gripPoint('hand' + s, V()) : V(sg * 0.08 * u, -0.02, 0));
      put('shoulder' + s, ua.bone, V(0, ua.rz * 0.9, 0)); put('elbow' + s, 'foreArm' + s, V(0, 0, -by['foreArm' + s].rx * 0.9));
      put('knee' + s, sh.bone, V(0, 0, Math.max(sh.rz, th.rz2) * 0.9));
      const ank = f.rest[B['foot' + s]].y; put('sole' + s, ft.bone, V(0, -ank, ft.b2.z * 0.5));
    }
    return m;
  }
  boneOf(name) { return this.marks[name]?.bone; }
  local(name, out = V()) { const k = this.marks[name]; return k ? out.copy(k.p) : null; }
  at(name, out = V()) {
    const k = this.marks[name]; if (!k) return null; const f = this.fig, b = f.B[k.bone];
    if (this.space === 'body') { f.chain(b, tq, tp); M.compose(tp, tq, one); } else { f.root.updateWorldMatrix(true, false); f.syncWorld(f.bones[b]); M.copy(f.bones[b].matrixWorld); }
    return out.copy(k.p).applyMatrix4(M);
  }
}
