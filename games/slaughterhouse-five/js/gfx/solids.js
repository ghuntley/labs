// Boxes with their outer edges found and softened. Plain arithmetic, so that it can be tested without a renderer.
// Faces and their edges follow Batch.box: each face is [origin, u, v]; edges run -u, +u, -v, +v.

export const FACES = ['f', 'b', 'r', 'l', 't', 'd'];
// The face across each edge.
const ACROSS = { f: ['l', 'r', 'd', 't'], b: ['r', 'l', 'd', 't'], r: ['f', 'b', 'd', 't'], l: ['b', 'f', 'd', 't'], t: ['l', 'r', 'f', 'b'], d: ['l', 'r', 'b', 'f'] };
export const FAR = 1000;

export function facesOf({ x, y = 0, z, w, h, d, ry = 0 }) {
  const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2;
  const R = (a, b, e) => [a * c + e * s, b, -a * s + e * c];
  const P = (a, b, e) => { const r = R(a, b, e); return [x + r[0], y + r[1], z + r[2]]; };
  return { f: [P(-hw, 0, hd), R(w, 0, 0), [0, h, 0]], b: [P(hw, 0, -hd), R(-w, 0, 0), [0, h, 0]], r: [P(hw, 0, hd), R(0, 0, -d), [0, h, 0]],
    l: [P(-hw, 0, -hd), R(0, 0, d), [0, h, 0]], t: [P(-hw, h, hd), R(w, 0, 0), R(0, 0, -d)], d: [P(-hw, 0, -hd), R(w, 0, 0), R(0, 0, d)] };
}
const len = v => Math.hypot(v[0], v[1], v[2]);
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const add = (...vs) => vs.reduce((a, v) => [a[0] + v[0], a[1] + v[1], a[2] + v[2]], [0, 0, 0]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = v => mul(v, 1 / (len(v) || 1));
export const thickness = (b, k) => (k === 'f' || k === 'b' ? b.d : k === 'l' || k === 'r' ? b.w : b.h);

export function inside(b, x, y, z, e = 0) {
  if (y < (b.y || 0) - e || y > (b.y || 0) + b.h + e) return false;
  const dx = x - b.x, dz = z - b.z, c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0);
  return Math.abs(dx * c - dz * s) <= b.w / 2 + e && Math.abs(dx * s + dz * c) <= b.d / 2 + e;
}

/** Tells whether a point lies within anything solid of a set: other boxes, the ground, or beyond the walls of a room. */
export function occupancy(boxes, { ground = null, room = null } = {}) {
  const list = boxes.filter(b => Math.min(b.w, b.h, b.d) > 0.015).map(b => ({ b, r: Math.hypot(b.w, b.d) / 2 + 0.2 }));
  return (x, y, z, self) => {
    if (room && (x < room.x0 || x > room.x1 || z < room.z0 || z > room.z1 || y < 0 || (room.ceil && y > room.h))) return true;
    if (ground && y < ground(x, z) - 0.01) return true;
    for (const o of list) if (o.b !== self && Math.abs(x - o.b.x) < o.r && Math.abs(z - o.b.z) < o.r && inside(o.b, x, y, z)) return true;
    return false;
  };
}

/**
 * Which edges of each face stand free. Returns { face: [e0, e1, e2, e3] } with 0 buried, 1 free along part of its length, 2 free throughout.
 */
export function exposure(b, solid = () => false) {
  const F = facesOf(b), skip = b.skip || '', out = {};
  for (const k of FACES) {
    if (skip.includes(k)) continue;
    const [o, u, v] = F[k], lu = len(u), lv = len(v), du = mul(u, 1 / lu), dv = mul(v, 1 / lv), n = unit(cross(u, v));
    const e = Math.min(0.04, Math.max(0.012, Math.min(b.w, b.h, b.d) * 0.3));
    out[k] = [0, 1, 2, 3].map(j => {
      const other = ACROSS[k][j];
      if (skip.includes(other) && other !== 'd') return 0;
      const start = j === 1 ? add(o, u) : j === 3 ? add(o, v) : o, along = j < 2 ? v : u, L = j < 2 ? lv : lu;
      const outw = j === 0 ? mul(du, -1) : j === 1 ? du : j === 2 ? mul(dv, -1) : dv;
      const cnt = Math.max(3, Math.min(9, Math.ceil(L / 1.5))); let free = 0;
      for (let i = 0; i < cnt; i++) {
        const p = add(start, mul(along, (i + 0.5) / cnt));
        const beyond = add(p, mul(outw, e), mul(n, -e)), before = add(p, mul(outw, e), mul(n, e)), lip = add(p, mul(outw, -e), mul(n, e));
        if (!solid(...beyond, b) && !solid(...before, b) && !solid(...lip, b)) free++;
      }
      if (skip.includes(other)) return free === cnt ? 1 : 0;
      return free === cnt ? 2 : free > 0 ? 1 : 0;
    });
  }
  return out;
}

/**
 * Emits a box. sink.grid(face, o, u, v, n, edges) draws a flat face; edges = { d: [4 distances at the face's own border or null], clip, thick }.
 * sink.tri(points[3], normals[3], face) draws chamfers.
 */
export function emitBox(b, exp, { bevel = 0, cut = false }, sink) {
  const F = facesOf(b), skip = b.skip || '';
  const info = {};
  for (const k of FACES) { const [o, u, v] = F[k]; info[k] = { o, u, v, lu: len(u), lv: len(v), du: unit(u), dv: unit(v), n: unit(cross(u, v)) }; }
  const bw = Math.min(bevel, Math.min(b.w, b.h, b.d) * 0.25);
  const back = (k, j) => { const o = ACROSS[k][j]; return ACROSS[o].indexOf(k); };
  const cham = (k, j) => bw > 0.0015 && !skip.includes(k) && !skip.includes(ACROSS[k][j]) && exp[k]?.[j] === 2 && exp[ACROSS[k][j]]?.[back(k, j)] === 2;
  const corner = {};   // key -> list of [point, normal]
  const ckey = p => p.map(c => Math.round(c * 500)).join();
  for (const k of FACES) {
    if (skip.includes(k)) continue;
    const I = info[k], ins = [0, 1, 2, 3].map(j => (cham(k, j) ? bw : 0));
    I.ins = ins;
    I.at = (su, sv) => add(I.o, mul(I.du, su ? I.lu - ins[1] : ins[0]), mul(I.dv, sv ? I.lv - ins[3] : ins[2]));
    const ex = exp[k] || [0, 0, 0, 0];
    let clip = 0; if (cut) for (let j = 0; j < 4; j++) if (ex[j] === 2 && !ins[j]) clip |= 1 << j;
    if (clip && !b.ry) clip |= 16;   // 16: faces share one world mapping, so corners can be carved from both sides
    sink.grid(k, I.at(0, 0), mul(I.du, I.lu - ins[0] - ins[1]), mul(I.dv, I.lv - ins[2] - ins[3]), I.n, { d: ex.map((e, j) => (e ? ins[j] : null)), clip, thick: cut ? Math.min(b.w, b.h, b.d) : thickness(b, k) });
    if (bw > 0.0015) for (const su of [0, 1]) for (const sv of [0, 1]) {
      const key = ckey(add(I.o, mul(I.u, su), mul(I.v, sv))); (corner[key] ||= []).push([I.at(su, sv), I.n, k]);
    }
  }
  if (bw <= 0.0015) return;
  const tri = (p, n, k) => { const g = cross(add(p[1], mul(p[0], -1)), add(p[2], mul(p[0], -1))); if (len(g) < 1e-10) return; const m = add(...n); if (g[0] * m[0] + g[1] * m[1] + g[2] * m[2] < 0) sink.tri([p[0], p[2], p[1]], [n[0], n[2], n[1]], k); else sink.tri(p, n, k); };
  const ends = [[0, 0, 0, 1], [1, 0, 1, 1], [0, 0, 1, 0], [0, 1, 1, 1]];
  for (const k of FACES) for (let j = 0; j < 4; j++) {
    const o = ACROSS[k][j]; if (FACES.indexOf(o) < FACES.indexOf(k) || !cham(k, j)) continue;
    const A = info[k], B = info[o], [a0, a1, b0, b1] = ends[j], jj = back(k, j), [c0, c1, d0, d1] = ends[jj];
    const p0 = A.at(a0, a1), p1 = A.at(b0, b1); let q0 = B.at(c0, c1), q1 = B.at(d0, d1);
    if (len(add(p0, mul(q0, -1))) > len(add(p0, mul(q1, -1)))) [q0, q1] = [q1, q0];
    tri([p0, p1, q1], [A.n, A.n, B.n], k); tri([p0, q1, q0], [A.n, B.n, B.n], k);
  }
  for (const key in corner) { const c = corner[key]; if (c.length === 3) tri(c.map(e => e[0]), c.map(e => e[1]), c[0][2]); }
}
