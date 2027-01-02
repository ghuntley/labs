// Geometry helpers for the webgpu test scenes: bevelled boxes, lathes, arches, merged per material with UVs in metres.
import * as THREE from '../runtime/three.js';

export class Batch {
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; this.color = [1, 1, 1]; }
  get M() { return this.stack[this.stack.length - 1]; }
  at(x, y, z, ry, fn, s = 1) {
    const m = new THREE.Matrix4().makeRotationY(ry || 0).scale(new THREE.Vector3(s, s, s)).setPosition(x, y, z);
    this.stack.push(this.M.clone().multiply(m)); fn(); this.stack.pop();
  }
  xf(m, fn) { this.stack.push(this.M.clone().multiply(m)); fn(); this.stack.pop(); }
  add(mat, g, { uv = 'box', m = null, cast = true, color = this.color, swap = false } = {}) {
    const key = mat.uuid + (cast ? 'c' : 'n');
    let P = this.parts.get(key); if (!P) this.parts.set(key, P = { mat, cast, pos: [], nrm: [], uv: [], col: [], idx: [] });
    const W = m ? this.M.clone().multiply(m) : this.M, N3 = new THREE.Matrix3().getNormalMatrix(W);
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv, base = P.pos.length / 3, v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(W); w.fromBufferAttribute(n, i).applyMatrix3(N3).normalize();
      P.pos.push(v.x, v.y, v.z); P.nrm.push(w.x, w.y, w.z); P.col.push(color[0], color[1], color[2]);
      let a, b;
      if (uv === 'keep' && t) { a = t.getX(i); b = t.getY(i); }
      else {
        const ax = Math.abs(w.x), ay = Math.abs(w.y), az = Math.abs(w.z);
        if (ay >= ax && ay >= az) { a = v.x; b = w.y > 0 ? v.z : -v.z; }
        else if (ax >= az) { a = w.x > 0 ? -v.z : v.z; b = -v.y; }
        else { a = w.z > 0 ? v.x : -v.x; b = -v.y; }
      }
      if (swap) P.uv.push(b, -a); else P.uv.push(a, b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) P.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) P.idx.push(base + i);
    return this;
  }
  // box centred at x,y,z with chamfered edges
  box(mat, w, h, d, x, y, z, bev = 0.01, o = {}) { return this.add(mat, bevelBox(w, h, d, bev), { ...o, m: new THREE.Matrix4().makeTranslation(x, y, z) }); }
  // box from min/max corners
  span(mat, x0, y0, z0, x1, y1, z1, bev = 0.01, o) { return this.box(mat, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, bev, o); }
  lathe(mat, prof, x, y, z, seg = 32, o = {}) { return this.add(mat, lathe(prof, seg), { uv: 'keep', ...o, m: new THREE.Matrix4().makeTranslation(x, y, z) }); }
  cyl(mat, r0, r1, h, x, y, z, seg = 20, o = {}) { return this.lathe(mat, [[0, 0], [r0, 0], [r0, 0], [r1, h], [r1, h], [0, h]], x, y, z, seg, o); }
  rod(mat, a, b, r, seg = 8, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const m = new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
    return this.add(mat, lathe([[r, 0], [r, L]], seg), { uv: 'keep', ...o, m });
  }
  ball(mat, r, x, y, z, o = {}, sy = 1) { return this.add(mat, new THREE.SphereGeometry(r, o.seg || 24, (o.seg || 24) / 2), { ...o, m: new THREE.Matrix4().makeScale(1, sy, 1).setPosition(x, y, z) }); }
  build(parent) {
    const out = [];
    for (const P of this.parts.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.nrm, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(P.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(P.col, 3)); g.setIndex(P.idx);
      const m = new THREE.Mesh(g, P.mat); m.castShadow = P.cast; m.receiveShadow = true; m.name = P.mat.name; parent.add(m); out.push(m);
    }
    this.parts.clear(); return out;
  }
}

const cache = new Map();
export function bevelBox(w, h, d, b) {
  b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  const key = [w, h, d, b].map(x => x.toFixed(4)).join(); if (cache.has(key)) return cache.get(key);
  let g;
  if (b <= 0.0005) g = new THREE.BoxGeometry(w, h, d);
  else {
    // 3 segments per axis; outer rings pulled onto a rounded edge
    g = new THREE.BoxGeometry(2, 2, 2, 3, 3, 3); const p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2];
    for (let i = 0; i < p.count; i++) {
      const c = [p.getX(i), p.getY(i), p.getZ(i)], q = c.map(x => Math.abs(x) > 0.9 ? Math.sign(x) : 0), s = c.map(Math.sign);
      const l = Math.hypot(...q) || 1, nn = q.map(x => x / l);
      p.setXYZ(i, ...[0, 1, 2].map(k => s[k] * (H[k] - b) + nn[k] * b)); n.setXYZ(i, ...nn);
    }
  }
  cache.set(key, g); return g;
}

// prof: [[r, y], ...]; repeated points make hard edges. UVs in metres.
export function lathe(prof, seg = 32) {
  const pos = [], nrm = [], uv = [], idx = []; let v = 0; const R = Math.max(...prof.map(p => p[0]));
  const segN = i => { const a = prof[i], b = prof[i + 1], dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy); return l < 1e-7 ? null : [dy / l, -dr / l]; };
  for (let i = 0; i < prof.length; i++) {
    const a = i > 0 ? segN(i - 1) : null, b = i < prof.length - 1 ? segN(i) : null;
    let n = a && b ? [a[0] + b[0], a[1] + b[1]] : a || b || [1, 0]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l];
    if (i > 0) v += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]);
    for (let j = 0; j <= seg; j++) { const t = j / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pos.push(prof[i][0] * c, prof[i][1], prof[i][0] * s); nrm.push(n[0] * c, n[1], n[0] * s); uv.push(t * R, -v); }
  }
  for (let i = 0; i < prof.length - 1; i++) { if (!segN(i)) continue; for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// A wall slab in the xy plane (x 0..w, y 0..h, thickness t along z) pierced by round-headed openings [{x, w, y0, y1}].
export function archWall(w, h, t, holes, bev = 0.02) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, h); s.lineTo(0, h); s.closePath();
  for (const o of holes) { const p = new THREE.Path(), r = o.w / 2; p.moveTo(o.x - r, o.y0); p.lineTo(o.x - r, o.y1); p.absarc(o.x, o.y1, r, Math.PI, 0, true); p.lineTo(o.x + r, o.y0); p.closePath(); s.holes.push(p); }
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 2, curveSegments: 20 });
}
// Moulding following an arch opening.
export function archRing(w, y0, y1, band, depth) {
  const r = w / 2, s = new THREE.Shape();
  s.moveTo(-r - band, y0); s.lineTo(-r - band, y1); s.absarc(0, y1, r + band, Math.PI, 0, true); s.lineTo(r + band, y0); s.lineTo(r, y0); s.lineTo(r, y1); s.absarc(0, y1, r, 0, Math.PI, false); s.lineTo(-r, y0); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 20 });
}
// Semicircular rib spanning x, springing at y=0.
export function rib(span, thick, depth) {
  const r = span / 2, s = new THREE.Shape(); s.absarc(0, 0, r + thick, 0, Math.PI, false); s.lineTo(-r, 0); s.absarc(0, 0, r, Math.PI, 0, true); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 28 }); g.translate(0, 0, -depth / 2); return g;
}

// Inward-facing elliptical barrel along z.
export function vaultGeo(rx, ry, len, seg = 40) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI, x = Math.cos(a) * rx, y = Math.sin(a) * ry, n = new THREE.Vector3(-Math.cos(a) / rx, -Math.sin(a) / ry, 0).normalize();
    for (const z of [-len / 2, len / 2]) { pos.push(x, y, z); nrm.push(n.x, n.y, 0); uv.push(z, a * rx); }
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
// Capped half cylinder lying along x, dome up.
export function halfPipe(r, len) {
  const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI, false); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -len / 2); g.rotateY(Math.PI / 2); return g;
}
// Solid spandrel over an elliptical arch: fills from the arch curve up to `top`. Centred on x=0, springing at y=0.
export function spandrel(span, rise, top, depth, pier = 0.5) {
  const r = span / 2, s = new THREE.Shape();
  s.moveTo(-r - pier, 0); s.lineTo(-r, 0); s.absellipse(0, 0, r, rise, Math.PI, 0, true); s.lineTo(r + pier, 0); s.lineTo(r + pier, top); s.lineTo(-r - pier, top); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 24 }); g.translate(0, 0, -depth / 2); return g;
}
export function archBand(span, rise, band, depth) {
  const r = span / 2, s = new THREE.Shape();
  s.moveTo(r + band, 0); s.absellipse(0, 0, r + band, rise + band, 0, Math.PI, false); s.lineTo(-r, 0); s.absellipse(0, 0, r, rise, Math.PI, 0, true); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 24 }); g.translate(0, 0, -depth / 2); return g;
}
