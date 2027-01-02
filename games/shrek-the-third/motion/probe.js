// Finds the visible surfaces around a character, which colliders only approximate.
import * as THREE from '../vendor/three.module.min.js';

const M = new THREE.Matrix4(), IM = new THREE.Matrix4(), INV = new THREE.Matrix4(), BOX = new THREE.Box3(), LB = new THREE.Box3();
const cache = [];
export const clearProbes = () => { cache.length = 0; };

function solid(n, root) {
  if (!n.isMesh || n.isSkinnedMesh || !n.geometry?.attributes?.position || n.geometry.isInstancedBufferGeometry) return false;
  if (n.name?.startsWith('decal') || /^crowd/.test(n.name || '')) return false;
  for (let p = n; p && p !== root; p = p.parent) if (p.userData.grass || p.userData.noScan || p.name?.startsWith('backdrop:') || p.name?.startsWith('fig:')) return false;
  const m = Array.isArray(n.material) ? n.material[0] : n.material;
  if (!m || m.visible === false || m.transparent || m.isShaderMaterial || m.isMeshBasicMaterial || m.blending !== THREE.NormalBlending) return false;
  if (m.name === 'leaf' || m.name === 'crowd' || m.alphaTest > 0 || m.userData?.s3shade?.p?.kind === 'foliage' || m.userData?.lib === 'leaves' || m.userData?.s3shade?.fig) return false;
  return true;
}

function gather(g, mat, box, out) {
  if (!g.boundingBox) g.computeBoundingBox();
  BOX.copy(g.boundingBox).applyMatrix4(mat); if (!BOX.intersectsBox(box)) return;
  LB.copy(box).applyMatrix4(INV.copy(mat).invert());
  const x0 = LB.min.x, y0 = LB.min.y, z0 = LB.min.z, x1 = LB.max.x, y1 = LB.max.y, z1 = LB.max.z;
  const P = g.attributes.position, I = g.index, ia = I ? I.array : null, n = I ? I.count : P.count, e = mat.elements;
  const f = !P.isInterleavedBufferAttribute && P.array instanceof Float32Array && P.itemSize === 3 ? P.array : null;
  const t = new Float64Array(9);
  for (let i = 0; i + 2 < n; i += 3) {
    for (let k = 0; k < 3; k++) { const j = ia ? ia[i + k] : i + k; if (f) { t[k * 3] = f[j * 3]; t[k * 3 + 1] = f[j * 3 + 1]; t[k * 3 + 2] = f[j * 3 + 2]; } else { t[k * 3] = P.getX(j); t[k * 3 + 1] = P.getY(j); t[k * 3 + 2] = P.getZ(j); } }
    if ((t[0] < x0 && t[3] < x0 && t[6] < x0) || (t[0] > x1 && t[3] > x1 && t[6] > x1) || (t[2] < z0 && t[5] < z0 && t[8] < z0) || (t[2] > z1 && t[5] > z1 && t[8] > z1) || (t[1] < y0 && t[4] < y0 && t[7] < y0) || (t[1] > y1 && t[4] > y1 && t[7] > y1)) continue;
    for (let k = 0; k < 9; k += 3) { const x = t[k], y = t[k + 1], z = t[k + 2]; out.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); }
  }
}

// Triangles of the set within `r` of a point. Neighbours share one gathering.
export function around(root, p, r, h) {
  for (const c of cache) if (c.root === root && c.kids === root.children.length && c.box.min.x <= p[0] - r && c.box.max.x >= p[0] + r && c.box.min.z <= p[2] - r && c.box.max.z >= p[2] + r && c.box.min.y <= p[1] && c.box.max.y >= p[1] + h) return c;
  const pad = r + 5, box = new THREE.Box3(new THREE.Vector3(p[0] - pad, p[1] - 0.5, p[2] - pad), new THREE.Vector3(p[0] + pad, p[1] + h + 0.5, p[2] + pad)), out = [];
  root.updateMatrixWorld(true);
  root.traverseVisible(n => {
    if (!solid(n, root)) return;
    if (n.isInstancedMesh) { for (let i = 0; i < n.count; i++) { n.getMatrixAt(i, IM); gather(n.geometry, M.multiplyMatrices(n.matrixWorld, IM), box, out); } }
    else gather(n.geometry, n.matrixWorld, box, out);
  });
  const c = { root, kids: root.children.length, box, T: Float32Array.from(out) };
  cache.push(c); if (cache.length > 4) cache.shift();
  return c;
}

// Nearest hit along a ray: { t, n: [x,y,z], p: [x,y,z] } or null. Both faces count.
export function cast(c, o, d, max) {
  const T = c.T, [ox, oy, oz] = o, [dx, dy, dz] = d; let best = max, hit = -1;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], ay = T[i + 1], az = T[i + 2], ux = T[i + 3] - ax, uy = T[i + 4] - ay, uz = T[i + 5] - az, vx = T[i + 6] - ax, vy = T[i + 7] - ay, vz = T[i + 8] - az;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
    if (det > -1e-10 && det < 1e-10) continue;
    const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) * inv; if (t > 1e-4 && t < best) { best = t; hit = i; }
  }
  if (hit < 0) return null;
  const i = hit, ux = T[i + 3] - T[i], uy = T[i + 4] - T[i + 1], uz = T[i + 5] - T[i + 2], vx = T[i + 6] - T[i], vy = T[i + 7] - T[i + 1], vz = T[i + 8] - T[i + 2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, s = (nx * dx + ny * dy + nz * dz > 0 ? -1 : 1) / l;
  return { t: best, n: [nx * s, ny * s, nz * s], p: [ox + dx * best, oy + dy * best, oz + dz * best] };
}
