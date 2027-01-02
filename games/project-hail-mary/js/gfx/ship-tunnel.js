// The tunnel between the two ships: a round tube of poured grey-and-tan xenonite,
// cut away toward the camera, with lattice and handholds on Rocky's side.
import * as THREE from 'three';
import { fbm2 } from './kit.js';
import { clearGlass, XFRAME, XDARK, XLITE } from './xeno.js';
import { rng, TAU } from '../util.js';

const PI = Math.PI;
const geo = (P, N, U, C, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); if (!N) g.computeVertexNormals(); return g; };

/** A strip swept along an arc in the yz plane. prof: [[dx, dr], ...]; angles from +z upward. */
function hoop(k, key, x, cy, R, a0, a1, prof, o = {}) {
  const seg = Math.max(4, Math.ceil((a1 - a0) * R / 0.25)), P = [], N = [], U = [], I = [];
  for (let j = 0; j < prof.length - 1; j++) {
    const [x0, r0] = prof[j], [x1, r1] = prof[j + 1], L = Math.hypot(x1 - x0, r1 - r0) || 1e-6, nx = -(r1 - r0) / L, nr = (x1 - x0) / L, b = P.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (a1 - a0) * i / seg, c = Math.cos(a), s = Math.sin(a);
      P.push(x + x0, cy + s * (R + r0), c * (R + r0), x + x1, cy + s * (R + r1), c * (R + r1)); N.push(nx, s * nr, c * nr, nx, s * nr, c * nr); U.push(a * R / 1.5, j * 0.1, a * R / 1.5, j * 0.1 + 0.1);
      if (i < seg) { const q = b + i * 2; I.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    }
  }
  const g = geo(P, N, U, null, I); fixWinding(g);
  k.add(key, g, { uv: 'keep', ao: false, loose: true, ...o });
}
function fixWinding(g) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) { a.fromBufferAttribute(P, I[i]); b.fromBufferAttribute(P, I[i + 1]).sub(a); c.fromBufferAttribute(P, I[i + 2]).sub(a); if (b.cross(c).dot(n.fromBufferAttribute(N, I[i])) < 0) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; }
}

/** Returns helpers: at(x, angle, inset) and the floor height. Angle 0 faces the camera, PI is the back wall. */
export function tunnelShell(k, R, cy, L) {
  const a0 = 1.05, a1 = TAU - 1.2, fine = k.detail > 0;
  const at = (x, a, ins = 0) => [x, cy + Math.sin(a) * (R - ins), Math.cos(a) * (R - ins)];
  // the poured wall, slightly uneven
  const nx = Math.round(L * 2 / (fine ? 0.25 : 0.7)), na = fine ? 40 : 20, P = [], U = [], C = [], I = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= na; j++) {
    const x = -L + 2 * L * i / nx, a = a0 + (a1 - a0) * j / na, n = fbm2(x * 0.9 + 3, a * 1.6);
    const bulge = 0.03 * Math.sin(((x + L) / 1.4) * PI) ** 2;
    P.push(...at(x, a, (n - 0.5) * 0.06 - bulge)); U.push(x / 3, a * R / 3);
    const warm = Math.min(1, Math.max(0, x / 4)), v = 0.92 + 0.15 * n - 0.25 * Math.max(0, 1 - Math.min(j, na - j) / 4);
    C.push(v * (1 + warm * 0.08), v, v * (1 - warm * 0.1));
    if (i < nx && j < na) { const q = i * (na + 1) + j; I.push(q, q + na + 1, q + 1, q + 1, q + na + 1, q + na + 2); }
  }
  const g = geo(P, null, U, C, I);
  { const N = g.attributes.normal, m = Math.floor(na / 2); if (N.getZ(m) < 0) { for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } fixWinding(g); }
  k.add('xenocast', g, { uv: 'keep', ao: false, cast: false, shape: { kind: 'sheet' } });
  // thickness at the cut edges
  for (const [a, s] of [[a0, -1], [a1, 1]]) {
    const E = [], EN = [], EU = [], EI = [];
    for (let i = 0; i <= 2; i++) { const x = -L + L * i; E.push(...at(x, a, 0.02), ...at(x, a, -0.16)); for (let q = 0; q < 2; q++) EN.push(0, Math.cos(a) * s, -Math.sin(a) * s); EU.push(x / 1.5, 0, x / 1.5, 0.1); if (i < 2) EI.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2); }
    const e = geo(E, EN, EU, null, EI); fixWinding(e); k.add('#4a423a:cast', e, { uv: 'keep', ao: false, loose: true, cast: false });
  }
  // hoops where sections were joined
  for (let x = -L + 1.4; x < L - 0.5; x += 1.4) if (Math.abs(x) > 0.1) hoop(k, XDARK, x, cy, R, a0, a1, [[-0.09, 0.04], [-0.06, -0.05], [-0.03, -0.07], [0.03, -0.07], [0.06, -0.05], [0.09, 0.04]], { cast: false });
  // the heavy collar that holds the divider
  hoop(k, XFRAME, 0, cy, R, a0, a1, [[-0.2, 0.04], [-0.16, -0.1], [-0.08, -0.14], [0.08, -0.14], [0.16, -0.1], [0.2, 0.04]], { cast: false });
  if (fine) for (let a = a0 + 0.15; a < a1; a += 0.3) for (const s of [-1, 1]) { const [x, y, z] = at(s * 0.12, a, 0.13); k.add(XLITE, new THREE.CylinderGeometry(0.025, 0.03, 0.04, 6), { x, y, z, rx: -a, loose: true, ao: false, cast: false }); }
  // end walls
  const disc = (x, key, dir) => { const d = new THREE.CircleGeometry(R + 0.15, 40).rotateY(dir * PI / 2); const uv = d.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * R * 2 / 3, uv.getY(i) * R * 2 / 3); k.add(key, d, { x, y: cy, uv: 'keep', ao: false, shape: { kind: 'sheet' } }); };
  disc(-L, '#8c9298:hull', 1); disc(L, 'xenocast:#8a8078', -1);
  hoop(k, '#5a5048:cast', -L + 0.1, cy, R, a0, a1, [[-0.1, 0.05], [-0.1, -0.2], [0.05, -0.22], [0.2, -0.1], [0.25, 0.05]]);
  // the way into the Blip-A: a dark five-sided opening
  const door = []; for (let i = 0; i < 5; i++) { const a = PI / 2 + i * TAU / 5; door.push([Math.cos(a) * R * 0.62, Math.sin(a) * R * 0.62]); }
  k.wallShape('#120e0c:matte', door, L - 0.03, cy, 0, 0.04, { ry: PI / 2, ao: false });
  for (let i = 0; i < 5; i++) { const [p, q] = [door[i], door[(i + 1) % 5]]; k.beam(XFRAME, [L - 0.1, cy + p[1], -p[0]], [L - 0.1, cy + q[1], -q[0]], 0.07, { seg: 6, loose: true }); }
  return { at, a0, a1, floorY: cy - R + 0.02 };
}

/** Rails, lattice and handles on Rocky's half. */
export function lattice(k, T, R, x0, x1, seed = 3) {
  const r = rng(seed), fine = k.detail > 0, rails = [1.7, 2.5, 3.3, 4.1];
  for (const a of rails) {
    k.beam(XLITE, T.at(x0, a, 0.16), T.at(x1, a, 0.16), 0.022, { seg: 8, loose: true });
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.round((x1 - x0) / 1.2)) k.beam(XFRAME, T.at(x, a, 0.16), T.at(x, a, -0.02), 0.02, { seg: 6, loose: true });
  }
  if (!fine) return;
  // a woven panel of struts between two rails
  for (const [s, e, i] of [[x0 + 1.6, x0 + 3.4, 1], [x1 - 2.2, x1 - 0.6, 2]]) {
    if (e > x1) continue;
    const A = rails[i], B = rails[i + 1], n = 6;
    for (let j = 0; j < n; j++) { const u = s + (e - s) * j / n, v = s + (e - s) * (j + 1) / n; k.beam(XFRAME, T.at(u, A, 0.12), T.at(v, B, 0.12), 0.012, { seg: 5, loose: true }); k.beam(XFRAME, T.at(v, A, 0.12), T.at(u, B, 0.12), 0.012, { seg: 5, loose: true }); }
  }
  for (let i = 0; i < 9; i++) {
    const x = r.r(x0, x1), a = r.r(1.4, 4.4), d = 0.14, along = r() < 0.5;
    const p = along ? T.at(x - d, a, 0) : T.at(x, a - d / R, 0), q = along ? T.at(x + d, a, 0) : T.at(x, a + d / R, 0), p2 = along ? T.at(x - d, a, 0.1) : T.at(x, a - d / R, 0.1), q2 = along ? T.at(x + d, a, 0.1) : T.at(x, a + d / R, 0.1);
    k.add(XLITE, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p, p2, q2, q].map(v => new THREE.Vector3(...v)), false, 'catmullrom', 0.2), 10, 0.016, 6), { ao: false, loose: true });
  }
}

/** A wall of sample hexagons, each of its own recipe, with one clear window in the middle. */
export function hexWall(k, R, cy) {
  const P = [], N = [], U = [], C = [], I = [], r = rng(5), s = 0.3;
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
    const z = (i + (j & 1) * 0.5) * s * 1.732, y = j * s * 1.5; if (Math.hypot(z, y) > R - 0.05) continue;
    if (i === 0 && j === 0) continue;
    const cell = r.i(16), u0 = (cell % 4) / 4, v0 = 1 - (Math.floor(cell / 4) + 1) / 4, t = 0.04 + r() * 0.04, b = P.length / 3, rot = r() * TAU;
    const ring = (rad, x, tilt) => { for (let q = 0; q < 6; q++) { const a = PI / 6 + q * TAU / 6, dz = Math.cos(a), dy = Math.sin(a); P.push(-x, cy + y + dy * rad, z + dz * rad); const n = new THREE.Vector3(-1 + tilt, dy * tilt, dz * tilt).normalize(); N.push(n.x, n.y, n.z); U.push(u0 + 0.125 + Math.cos(a + rot) * 0.11 * rad / s, v0 + 0.125 + Math.sin(a + rot) * 0.11 * rad / s); const v = tilt ? 0.7 : 1; C.push(v, v, v); } };
    ring(s * 0.9, t, 0); ring(s * 0.99, t - 0.025, 0.6); ring(s * 0.99, -0.05, 1);
    P.push(-t, cy + y, z); N.push(-1, 0, 0); U.push(u0 + 0.125, v0 + 0.125); C.push(1, 1, 1);
    for (let q = 0; q < 6; q++) { const w = (q + 1) % 6; I.push(b + 18, b + q, b + w); for (const o of [0, 6]) I.push(b + o + q, b + o + 6 + q, b + o + 6 + w, b + o + q, b + o + 6 + w, b + o + w); }
  }
  const g = geo(P, N, U, C, I); fixWinding(g);
  k.add('xenoset', g, { uv: 'keep', ao: false, loose: true, relief: 0.6 });
  const w = new THREE.Mesh(new THREE.CircleGeometry(s, 6).rotateZ(PI / 6).rotateY(-PI / 2), clearGlass('#c0d0d0', 0.05)); w.position.set(0, cy, 0); w.userData.ownGeo = w.userData.ownMat = true; w.renderOrder = 5; k.root.add(w);
}

/** The clear divider. */
export function divider(k, R, cy) {
  const P = [], N = [], S = [], n = 40;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; for (const [q, rr] of [[a, R], [b, R], [a, 0]]) { P.push(0, cy + Math.sin(q) * rr, Math.cos(q) * rr); N.push(-1, 0, 0); S.push((R - 0.14 - rr) * 1.5, 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aSeam', new THREE.Float32BufferAttribute(S, 2));
  const m = new THREE.Mesh(g, clearGlass('#d8d0c0', 0.012, { seams: true, refl: 0.25, haze: 0.5 })); m.renderOrder = 5; m.userData.ownGeo = m.userData.ownMat = true; k.root.add(m);
  return m;
}

/** A work lamp taped to the wall, aimed along +x. */
export function workLamp(k, x, y, z, ry = 0) {
  k.at(x, y, z, ry, () => {
    k.box('#3a3e44:enamel', 0, -0.1, 0, 0.16, 0.2, 0.26, { bev: 0.02, loose: true });
    k.box('glow:#fff0d8:4', 0.082, -0.07, 0, 0.01, 0.14, 0.2);
    for (const s of [-1, 1]) k.box('#c8a020:enamel', 0, -0.12, s * 0.14, 0.05, 0.24, 0.02, { loose: true });
    k.box('#c8a020:enamel', 0, 0.12, 0, 0.05, 0.03, 0.3, { loose: true });
    k.box('#9a9a94:matte', -0.02, -0.03, 0, 0.2, 0.06, 0.32, { loose: true, rx: 0.2 }); // duct tape
  });
}
