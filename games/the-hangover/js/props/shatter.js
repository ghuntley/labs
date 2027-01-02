// Breaking things apart: glass bursts into shards, furniture splits into tumbling pieces of its own mesh.
import * as THREE from '../../vendor/three.js';
import { PT } from './tuning.js';

const _v = new THREE.Vector3(), _c = new THREE.Color();

// Average colour of a mesh, for the bits it leaves.
function colourOf(root) {
  if (root.userData.color) return new THREE.Color(root.userData.color);
  let out = null;
  root.traverse(m => {
    if (out || !m.isMesh || !m.visible) return;
    const a = m.geometry.attributes._col || m.geometry.attributes.color;
    if (a && m.userData.group !== 'decal' && m.userData.group !== 'glass') {
      let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < a.count; i += Math.max(1, a.count >> 6)) { r += a.getX(i); g += a.getY(i); b += a.getZ(i); n++; }
      out = new THREE.Color().setRGB(r / n, g / n, b / n, m.geometry.attributes._col ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace);
    } else if (m.material?.color) out = m.material.color.clone();
  });
  return out || new THREE.Color(0x8a8078);
}

function guess(root) {
  if (root.userData.stuff) return root.userData.stuff;
  let s = null; const name = (root.userData.item || root.name || '').toLowerCase();
  if (/bottle|glass|champagne|beer|vase|window|mirror/.test(name)) return 'glass';
  if (/chip/.test(name)) return 'chips'; if (/card/.test(name)) return 'cards'; if (/paper|cash/.test(name)) return 'paper';
  root.traverse(m => { if (s || !m.isMesh) return; const n = (m.material?.name || '') + (m.material?.userData?.surface || ''); if (/glass/.test(n) || m.material?.transparent) s = 'glass'; else if (/wood|parquet/.test(n)) s = 'wood'; else if (/metal|steel|chrome|iron/.test(n)) s = 'metal'; else if (/stone|concrete|brick|marble|plaster/.test(n)) s = 'stone'; });
  return s || 'wood';
}

// Splits the visible meshes of `root` into up to n clusters of triangles, in world space.
function split(root, box, n, rnd) {
  const seeds = []; for (let i = 0; i < n; i++) seeds.push(new THREE.Vector3(box.min.x + rnd() * (box.max.x - box.min.x), box.min.y + rnd() * (box.max.y - box.min.y), box.min.z + rnd() * (box.max.z - box.min.z)));
  const parts = seeds.map(() => ({ box: new THREE.Box3(), groups: [] }));
  const meshes = []; let total = 0;
  root.traverseVisible(m => { if (m.isMesh && !m.isSkinnedMesh && !m.isInstancedMesh && !Array.isArray(m.material) && m.geometry.attributes.position) { meshes.push(m); total += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; } });
  if (!total || total > 40000) return [];
  const nm = new THREE.Matrix3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mid = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index, cnt = I ? I.count : P.count;
    const keys = Object.keys(g.attributes).filter(k => k !== 'position' && k !== 'normal' && !g.attributes[k].isInterleavedBufferAttribute && g.attributes[k].itemSize <= 4);
    nm.getNormalMatrix(m.matrixWorld);
    const bins = seeds.map(() => []);
    const at = i => (I ? I.getX(i) : i);
    for (let i = 0; i + 2 < cnt; i += 3) {
      a.fromBufferAttribute(P, at(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P, at(i + 1)).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(P, at(i + 2)).applyMatrix4(m.matrixWorld);
      mid.copy(a).add(b).add(c).divideScalar(3);
      let best = 0, bd = Infinity; for (let k = 0; k < n; k++) { const d = mid.distanceToSquared(seeds[k]); if (d < bd) { bd = d; best = k; } }
      bins[best].push(at(i), at(i + 1), at(i + 2)); parts[best].box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    }
    bins.forEach((L, k) => {
      if (!L.length) return;
      const o = new THREE.BufferGeometry(), pos = new Float32Array(L.length * 3), nor = N ? new Float32Array(L.length * 3) : null;
      L.forEach((i, j) => { _v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).toArray(pos, j * 3); if (N) _v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize().toArray(nor, j * 3); });
      o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (nor) o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); else o.computeVertexNormals();
      for (const key of keys) { const s = g.attributes[key], z = s.itemSize, d = new s.array.constructor(L.length * z); L.forEach((i, j) => { for (let e = 0; e < z; e++) d[j * z + e] = s.array[i * z + e]; }); o.setAttribute(key, new THREE.BufferAttribute(d, z, s.normalized)); }
      parts[k].groups.push({ geo: o, mat: m.material, group: m.userData.group });
    });
  }
  return parts.filter(p => p.groups.length);
}

export function shatter(fx, phys, obj, o = {}) {
  const root = obj?.root && !obj.isObject3D ? obj.root : obj;
  if (!root?.isObject3D) return [];
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root);
  const live = phys.bodies.find(b => b.obj === root), vel = new THREE.Vector3();
  if (o.vel) vel.fromArray(o.vel.toArray ? o.vel.toArray() : o.vel); else if (live) vel.copy(live.v);
  if (live) phys.remove(live, true);
  const stuff = o.stuff || o.kind || guess(root), col = o.color !== undefined ? new THREE.Color(o.color) : colourOf(root);
  if (box.isEmpty()) return [];
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()), big = Math.max(size.x, size.y, size.z);
  const force = o.force ?? 1, pos = o.at ? [].concat(o.at.toArray ? o.at.toArray() : o.at) : c.toArray();
  fx.init(); if (fx.lightT <= 0) fx.relight(pos);
  const C = fx.ctx(pos, { scale: Math.min(2.5, Math.max(0.4, big)), color: col });
  const spread = (kind, n, sz, colors, speed = 3) => {
    for (let i = fx.n(n); i--;) {
      const x = fx.r(box.min.x, box.max.x), y = fx.r(box.min.y, box.max.y), z = fx.r(box.min.z, box.max.z);
      _v.set(x - pos[0], (y - pos[1]) * 0.5 + 0.3 * big, z - pos[2]).normalize().multiplyScalar(fx.r(0.3, 1) * speed * force).add(vel);
      fx.bits.add(kind, x, y, z, _v.x, _v.y + fx.r(0, 1.5) * force, _v.z, fx.r(sz[0], sz[1]), colors ? fx.pick(colors) : _c.copy(col).multiplyScalar(fx.r(0.7, 1.2)), fx.r(5, 8), fx.rnd);
    }
  };
  const out = [];
  const pieces = (n, k = 1) => {
    const parts = split(root, box, Math.round(n * ((fx.detail ?? 2) < 2 ? 0.6 : 1)), fx.rnd);
    for (const p of parts) {
      const mid = p.box.getCenter(new THREE.Vector3()), g = new THREE.Group(); g.position.copy(mid); g.name = 'shard';
      for (const q of p.groups) { q.geo.translate(-mid.x, -mid.y, -mid.z); const m = new THREE.Mesh(q.geo, q.mat); m.castShadow = m.receiveShadow = true; m.userData.group = q.group; g.add(m); }
      fx.R.scene.add(g);
      const v = mid.clone().sub(_v.fromArray(pos)); v.y = Math.abs(v.y) * 0.5 + 0.2; v.normalize().multiplyScalar(fx.r(1, 3) * force * k).add(vel);
      const sz = p.box.getSize(new THREE.Vector3());
      out.push(phys.add(g, { vel: v, spin: [fx.r(-6, 6), fx.r(-6, 6), fx.r(-6, 6)], stuff, size: [sz.x * 0.8, sz.y * 0.8, sz.z * 0.8], life: o.life ?? PT.debrisLifeSec, ghost: true, own: () => { for (const q of p.groups) q.geo.dispose(); } }));
    }
    return parts.length;
  };
  switch (stuff) {
    case 'glass':
      spread('glass', 30 + big * 30, [0.012, Math.min(0.08, 0.02 + big * 0.1)], null, 2.5);
      fx.burst('glass', { pos, scale: 0.3, color: col });
      if (big > 1) pieces(o.pieces ?? 8);
      break;
    case 'chips': spread('chip', 40, [0.04, 0.045], ['#c8202a', '#1e7a3a', '#202024', '#2a50b0', '#e8e4dc'], 1.5); break;
    case 'cards': spread('card', 24, [0.063, 0.063], ['#ffffff'], 1.2); break;
    case 'paper': spread('paper', 12, [0.08, 0.16], null, 2); break;
    case 'pop': fx.burst('pop', { pos: [c.x, box.max.y - 0.2, c.z], color: col }); break;
    case 'soft': fx.burst('feathers', { pos, scale: C.s }); fx.burst('puff', { pos, scale: C.s }); break;
    default: {
      const n = pieces(o.pieces ?? Math.min(12, 5 + Math.round(big * 5)));
      if (stuff === 'wood') spread('splinter', n ? 16 : 30, [0.06, 0.25], null, 3);
      else if (stuff === 'metal') { spread('metal', n ? 10 : 24, [0.04, 0.14], null, 3); fx.burst('sparks', { pos, scale: 0.6 }); }
      else spread('rock', n ? 14 : 30, [0.03, Math.min(0.2, 0.06 + big * 0.06)], null, 3);
      fx.burst('dust', { pos: [c.x, box.min.y, c.z], scale: Math.min(1.5, C.s * 0.7) });
    }
  }
  if (!o.keep) root.visible = false;
  return out;
}
