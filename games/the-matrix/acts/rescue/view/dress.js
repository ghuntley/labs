// Builds the clutter and stains laid out by ../clutter.js. All clutter of a set is one mesh:
// each vertex carries its colour, roughness and metalness.
import { THREE, rng, mapsFor, extend, Decals, rockGeo } from './kit.js';
import { scatter, density, DRESS, KINDS } from '../clutter.js';
import { MARK, BREAKUP } from '../surfaces.js';

// Box with chamfered edges, standing on y = 0.
export function chamferBox(w, h, d, e = Math.min(w, h, d) * 0.12) {
  const H = [w / 2, h / 2, d / 2], P = [], N = [];
  const at = (a, g) => H.map((v, k) => g[k] * (k === a ? v : v - e));
  const nrm = (a, g) => [0, 1, 2].map(k => (k === a ? g[a] : 0));
  const tri = (...c) => {
    const [p, q, r] = c.map(([a, g]) => at(a, g)), u = q.map((v, i) => v - p[i]), v = r.map((v, i) => v - p[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) c = [c[0], c[2], c[1]];
    for (const [a, g] of c) { const o = at(a, g); P.push(o[0], o[1] + H[1], o[2]); N.push(...nrm(a, g)); }
  };
  const quad = (a, b, c, f) => { tri(a, b, c); tri(a, c, f); };
  const S = [-1, 1];
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3, G = (i, j, k) => { const g = [0, 0, 0]; g[a] = i; g[u] = j; g[v] = k; return g; };
    for (const i of S) {
      quad([a, G(i, -1, -1)], [a, G(i, 1, -1)], [a, G(i, 1, 1)], [a, G(i, -1, 1)]);
      for (const j of S) quad([a, G(i, j, -1)], [a, G(i, j, 1)], [u, G(i, j, 1)], [u, G(i, j, -1)]);
    }
  }
  for (const i of S) for (const j of S) for (const k of S) tri([0, [i, j, k]], [1, [i, j, k]], [2, [i, j, k]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return g;
}

const lathe = (prof, n = 12) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), n);
const cyl = (r, h, n = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n).translate(0, h / 2, 0);
const box = (w, h, d, e) => chamferBox(w, h, d, e ?? Math.min(0.01, Math.min(w, h, d) * 0.2));
const hoop = (r, t, n = 16) => new THREE.TorusGeometry(r, t, 5, n).rotateX(Math.PI / 2);
const M = (color, rough = 0.7, metal = 0) => ({ color, rough, metal });

// Each recipe calls add(geometry, material, x, y, z, ry, rx, rz).
const MAKE = {
  grit(add, r) { for (let i = 0; i < 7; i++) { const s = r.range(0.008, 0.028); add(rockGeo(i + 1).scale(s, s * 0.8, s), M(r.pick([0x6e706a, 0x8a8a82, 0x55564f]), 0.95), r.range(-0.28, 0.28), s * 0.3, r.range(-0.28, 0.28), r() * 6); } },
  leaf(add, r) {
    for (let i = 0; i < 4; i++) {
      const g = new THREE.BufferGeometry(), s = r.range(0.03, 0.05);
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -s, -s * 0.6, s * 0.25, 0, 0, 0, s, 0, 0, -s, 0, 0, s, s * 0.6, s * 0.25, 0], 3)); g.computeVertexNormals();
      add(g, M(r.pick([0x5a4630, 0x6e5a34, 0x4a4430]), 0.8), r.range(-0.22, 0.22), 0.006, r.range(-0.22, 0.22), r() * 6);
    }
  },
  butt(add, r) { for (let i = 0; i < 3; i++) add(cyl(0.004, 0.03, 5).rotateZ(Math.PI / 2), M(i % 2 ? 0xb8b4a8 : 0xa07a48, 0.9), r.range(-0.14, 0.14), 0.006, r.range(-0.14, 0.14), r() * 6); },
  paper(add, r) { for (let i = 0; i < 2; i++) { const g = new THREE.PlaneGeometry(0.21, 0.29, 1, 3).rotateX(-Math.PI / 2), p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, Math.abs(p.getZ(k)) ** 2 * 0.8); g.computeVertexNormals(); add(g, M(0x8e908a, 0.85), i * 0.12, 0.006 + i * 0.004, i * 0.08, r() * 6); } },
  offcut(add, r) { add(box(r.range(0.3, 0.6), 0.03, 0.08, 0.004), M(0x6e604c, 0.9), 0, 0, 0); add(box(0.2, 0.004, 0.14, 0.001), M(0x8a8e8c, 0.45, 1), 0.1, 0.03, 0.05, 0.7); },
  can(add, r) { add(lathe([[0, 0], [0.028, 0], [0.033, 0.012], [0.033, 0.105], [0.027, 0.12], [0, 0.118]], 10), M(r.pick([0x8a2a24, 0x2c4a6a, 0x9a9c98]), 0.35, 1)); },
  bucket(add, r) {
    const c = r.pick([0x8a8c86, 0x3c4c5a, 0x7a6a3a]);
    add(lathe([[0, 0], [0.13, 0], [0.16, 0.34], [0.168, 0.35], [0.155, 0.35], [0.125, 0.02], [0, 0.02]], 14), M(c, 0.55));
    add(new THREE.TorusGeometry(0.165, 0.005, 4, 12, Math.PI), M(0x8a8c8c, 0.4, 1), 0, 0.32, 0, 0, 1.9);
  },
  coil(add, r) { const c = r.pick([0x2a2a2a, 0x6a4c2c, 0x5e5a4c]); for (let i = 0; i < 4; i++) add(hoop(0.24 - (i % 2) * 0.03, 0.016), M(c, 0.6), r.range(-0.01, 0.01), 0.016 + i * 0.024, r.range(-0.01, 0.01)); },
  toolbox(add, r) {
    const c = r.pick([0x5e2a24, 0x2e3a44, 0x6a5c30]);
    add(box(0.5, 0.16, 0.22), M(c, 0.45)); add(box(0.51, 0.06, 0.23), M(c, 0.45), 0, 0.165, 0);
    add(box(0.2, 0.02, 0.03), M(0x1a1a1a, 0.6), 0, 0.25, 0); for (const s of [-1, 1]) { add(box(0.02, 0.03, 0.02), M(0x1a1a1a), s * 0.09, 0.225, 0); add(box(0.04, 0.05, 0.01), M(0xa0a0a0, 0.35, 1), s * 0.16, 0.14, 0.115); }
  },
  pallet(add, r) {
    for (let i = 0; i < 3; i++) add(box(0.08, 0.1, 1.0), M(0x4e483e, 0.95), -0.45 + i * 0.45, 0, 0);
    for (let i = 0; i < 6; i++) add(box(1.0, 0.022, 0.12, 0.004), M(r.pick([0x625a4c, 0x5a5448, 0x6a6254]), 0.95), 0, 0.1, -0.44 + i * 0.176);
  },
  block(add, r) {
    const m = M(0x7c7c76, 0.95);
    for (const s of [-1, 1]) add(box(0.4, 0.2, 0.03, 0.006), m, 0, 0, s * 0.085);
    for (const x of [-0.185, 0, 0.185]) add(box(0.03, 0.2, 0.14, 0.004), m, x, 0, 0);
    if (r() < 0.5) add(box(0.4, 0.05, 0.4, 0.008), M(0x8a8a84, 0.95), 0, 0.2, 0, 0.3);
  },
  cone(add) { add(box(0.32, 0.03, 0.32), M(0x6a4428, 0.6)); add(cyl(0.12, 0.47, 12, 0.025), M(0x84502c, 0.5), 0, 0.03, 0); add(cyl(0.083, 0.1, 12, 0.063), M(0x9a9a94, 0.4), 0, 0.23, 0); },
  pipe(add) { for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 10).rotateZ(Math.PI / 2), M(0x8e9290, 0.45, 1), i * 0.05, i === 2 ? 0.11 : 0.04, i === 2 ? 0 : i * 0.085 - 0.04); },
  bin(add) { add(lathe([[0, 0], [0.12, 0], [0.15, 0.33], [0.155, 0.34], [0.145, 0.34], [0.115, 0.01], [0, 0.01]], 16), M(0x2a2e2e, 0.5)); add(rockGeo(4, 1).scale(0.05, 0.06, 0.05), M(0xb4b6ae, 0.9), 0.03, 0.2, 0); add(cyl(0.13, 0.01, 12), M(0x8a8c86, 0.9), 0, 0.17, 0); },
  files(add, r) {
    const n = r() < 0.5 ? 1 : 2;
    for (let i = 0; i < n; i++) { const a = i * 0.2; add(box(0.4, 0.24, 0.32, 0.006), M(0x6e6656, 0.9), 0, i * 0.27, 0, a); add(box(0.41, 0.04, 0.33, 0.005), M(0x7a7466, 0.85), 0, i * 0.27 + 0.23, 0, a); add(box(0.14, 0.07, 0.004, 0.001), M(0x9a9a94, 0.8), Math.sin(a) * 0.161, i * 0.27 + 0.1, Math.cos(a) * 0.161, a); }
  },
  briefcase(add) { add(box(0.44, 0.32, 0.11, 0.015), M(0x1e1a18, 0.45)); add(new THREE.TorusGeometry(0.05, 0.01, 5, 10, Math.PI), M(0x1e1a18, 0.45), 0, 0.32, 0); for (const s of [-1, 1]) add(box(0.04, 0.03, 0.115, 0.003), M(0xa08a50, 0.3, 1), s * 0.13, 0.27, 0); },
  extinguisher(add) {
    add(lathe([[0, 0], [0.07, 0], [0.075, 0.02], [0.075, 0.4], [0.05, 0.46], [0.02, 0.48], [0, 0.48]], 14), M(0x8a1a14, 0.3));
    add(cyl(0.077, 0.14, 14), M(0xb8b8b0, 0.6), 0, 0.18, 0); add(box(0.04, 0.06, 0.04), M(0x8a8a8a, 0.35, 1), 0, 0.47, 0); add(box(0.12, 0.015, 0.025), M(0x1a1a1a, 0.5), 0.03, 0.53, 0);
    add(cyl(0.01, 0.3, 6), M(0x1a1a1a, 0.6), 0.095, 0.2, 0);
  },
  trays(add, r) { for (let i = 0; i < 6; i++) add(box(0.5, 0.05, 0.36, 0.012), M(i % 2 ? 0x4a4e50 : 0x55595a, 0.5), r.range(-0.01, 0.01), i * 0.055, 0); add(box(0.44, 0.004, 0.3, 0.001), M(0x2a2c2e, 0.6), 0, 0.325, 0); },
  stanchion(add) {
    const m = M(0xa8acaa, 0.3, 1);
    add(lathe([[0, 0], [0.17, 0], [0.17, 0.015], [0.05, 0.05], [0.03, 0.06], [0.03, 0.92], [0.04, 0.93], [0.04, 0.97], [0, 0.98]], 14), m);
  },
  urn(add) { add(lathe([[0, 0], [0.15, 0], [0.15, 0.02], [0.13, 0.04], [0.13, 0.66], [0.15, 0.68], [0.15, 0.7], [0.12, 0.7], [0.1, 0.66], [0, 0.66]], 16), M(0x9a9e9c, 0.35, 1)); add(cyl(0.11, 0.01, 12), M(0x8a8478, 1), 0, 0.665, 0); },
  sign(add) { for (const s of [-1, 1]) add(box(0.3, 0.6, 0.015, 0.004), M(0x8a7a38, 0.5), 0, 0, s * 0.13, 0, -s * 0.2); add(box(0.16, 0.16, 0.004, 0.001), M(0x1a1a1a, 0.6), 0, 0.3, 0.08, 0, -0.2); },
};

function finish(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 rm; varying vec2 vRm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRm = rm;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRm;')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * vRm.x / ${BREAKUP.coat.toFixed(2)}, 0.05, 1.0);`)
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRm.y;');
}

// Box-projected UVs in metres.
export function metreUV(g, tile = 1) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ay >= ax && ay >= az ? [p.getX(i), -p.getZ(i)] : ax >= az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / tile; uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// One geometry for a list of placed items.
export function clutterGeometry(items, links = []) {
  const P = [], N = [], C = [], U = [], RM = [], col = new THREE.Color(), base = new THREE.Matrix4(), loc = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), t = new THREE.Vector3();
  const add = (geo, m, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(loc.compose(t.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one).premultiply(base));
    const p = g.attributes.position, n = g.attributes.normal; col.set(m.color);
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i), ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      P.push(px, py, pz); N.push(nx, ny, nz); C.push(col.r, col.g, col.b); RM.push(m.rough, m.metal);
      if (ay >= ax && ay >= az) U.push(px * 2, pz * 2); else if (ax >= az) U.push(pz * 2, py * 2); else U.push(px * 2, py * 2);
    }
  };
  items.forEach((it, i) => {
    base.compose(t.set(it.x, it.y, it.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.yaw), new THREE.Vector3(it.s, it.s, it.s));
    MAKE[it.kind](add, rng(i * 7 + 3 + Math.floor(it.v * 1000)));
  });
  base.identity();
  for (const [a, b] of links) {   // belts between stanchions
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    add(new THREE.BoxGeometry(l, 0.05, 0.006), M(0x1c2428, 0.8), (a.x + b.x) / 2, a.y + 0.92, (a.z + b.z) / 2, Math.atan2(-(b.z - a.z), b.x - a.x));
  }
  const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('color', F(C, 3)); g.setAttribute('uv', F(U, 2)); g.setAttribute('rm', F(RM, 2));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

// Dress a set. Returns a group (empty on the minimal tier). o.offset shifts everything into a parent's frame.
export async function dress(R, id, def, o = {}) {
  const grp = new THREE.Group(); grp.name = 'clutter';
  const { items, stains } = scatter(id, def, density(R.q));
  if (o.offset) grp.position.set(-o.offset[0], -o.offset[1], -o.offset[2]);
  if (items.length) {
    const [, n, r] = await mapsFor(R, 'coat');
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: n, roughnessMap: r, roughness: r ? 1 : BREAKUP.coat });
    m.normalScale.set(0.4, 0.4); m.name = 'clutter'; m.userData.finish = { kind: 'plastic' };
    const posts = items.filter(i => i.kind === 'stanchion');
    const mesh = new THREE.Mesh(clutterGeometry(items, posts.slice(1).map((p, i) => [posts[i], p])), extend(m, 'rsClutter', finish));
    mesh.receiveShadow = true; mesh.castShadow = R.q.detail > 2 && items.some(i => !KINDS[i.kind].flat);
    grp.add(mesh);
  }
  if (stains.length) {
    const d = await Decals.make(R, stains.length, { opacity: DRESS[id].faint ?? 0.6 }, 'marks');
    for (const s of stains) d.add(MARK[s.mark], [s.x, s.y + 0.008, s.z], [0, 1, 0], s.size, s.rot);
    d.geo.computeBoundingSphere(); d.mesh.frustumCulled = true; grp.add(d.mesh);
  }
  return grp;
}
