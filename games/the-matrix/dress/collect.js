// Gathers the render geometry of a built set into a Soup.
import * as THREE from '../vendor/three.module.min.js';
import { Soup, F } from './soup.js';
import { classify } from './surface.js';
import { TUNE } from './tuning.js';

const SKIP = /(^|[:_\s])(crowd|crowd\d*|sky|skyline|backdrop|vista|far|city|fin-fx|fx|rain|fog|haze|traffic\d*)$/i;
const TOGGLE = /^(show|hide)_/;
const DYNAMIC = /(^|[:_])(door|leaf|gate|lift|elevator|rotor|fan|car|truck|train|heli|curtain|drape|cloth|flag)s?(\d|_|$)/i;

// Mean colour of a texture, read once from a tiny copy.
const means = new WeakMap();
let probe = null;
function texMean(t) {
  if (!t) return null;
  if (means.has(t)) return means.get(t);
  let out = null;
  try {
    const img = t.image;
    let d = null;
    if (img?.data && img.width) {
      const n = img.width * img.height, k = img.data.length / n;
      if (k >= 3 && (img.data instanceof Uint8Array || img.data instanceof Uint8ClampedArray)) {
        d = []; const st = Math.max(1, Math.floor(n / 256));
        for (let i = 0; i < n; i += st) d.push(img.data[i * k], img.data[i * k + 1], img.data[i * k + 2], 255);
      }
    } else if (img?.width && globalThis.document) {
      if (!probe) { const c = document.createElement('canvas'); c.width = c.height = 8; probe = c.getContext('2d', { willReadFrequently: true }); }
      if (probe) { probe.clearRect(0, 0, 8, 8); probe.drawImage(img, 0, 0, 8, 8); d = probe.getImageData(0, 0, 8, 8).data; }
    }
    if (d) {
      const s = [0, 0, 0]; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 100) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; n++; }
      if (n) out = s.map(v => { v /= n * 255; return t.colorSpace === THREE.SRGBColorSpace ? Math.pow(v, 2.2) : v; });
    }
  } catch { out = null; }
  means.set(t, out);
  return out;
}

const _m = new THREE.Matrix4(), _i = new THREE.Matrix4(), _b = new THREE.Box3(), _box = new THREE.Box3(), _v = new THREE.Vector3();

export function worldBox(o) {
  const b = new THREE.Box3();
  o.updateWorldMatrix(true, true);
  o.traverse(n => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    const m = [].concat(n.material)[0]; if (!m || m.isShaderMaterial || (m.transparent && m.blending === THREE.AdditiveBlending)) return;
    if (n.isInstancedMesh) { if (!n.boundingBox) n.computeBoundingBox(); _b.copy(n.boundingBox); }
    else { if (!n.geometry.boundingBox) n.geometry.computeBoundingBox(); _b.copy(n.geometry.boundingBox); }
    b.union(_b.applyMatrix4(n.matrixWorld));
  });
  return b.isEmpty() ? null : [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
}

const PLAIN = /^(position|normal|uv|uv1|uv2|uv3|color|tangent|_.*)$/;
// Repeated props that a set culls or swaps by distance itself. Before the first frame such a mesh
// still holds every placement. Pools for effects, crowds and traffic do not look like this.
export function culledProps(n) {
  const u = n.userData || {}, g = n.geometry, m = [].concat(n.material)[0];
  if (!n.isInstancedMesh || !n.visible || !m || u.noGI || u.noAO || u.tick || u.update || m.transparent || m.isMeshBasicMaterial || m.isShaderMaterial) return false;
  if (u.dress === 'props') return n.count > 0;
  if (!n.count || n.count !== n.instanceMatrix.count || n.count > 1000) return false;
  if (!Object.keys(g.attributes).every(k => PLAIN.test(k))) return false;
  if (!g.boundingBox) g.computeBoundingBox();
  g.boundingBox.getSize(_v);
  const big = Math.max(_v.x, _v.y, _v.z), small = Math.min(_v.x, _v.y, _v.z);
  return big >= 0.3 && big <= 12 && small > 0.02;
}

const matcher = list => {
  const L = [].concat(list || []).filter(Boolean);
  if (!L.length) return () => false;
  return o => L.some(x => (x === o ? true : x instanceof RegExp ? x.test(o.name) : typeof x === 'string' && (o.name === x || o.name === 'tr:' + x || (x.endsWith('*') && o.name.startsWith(x.slice(0, -1))))));
};

// o: {box, props: Map(obj -> prop), moving: Set(ids), skip, dynamic, static, maxTris}
export function collect(root, o = {}) {
  root.updateMatrixWorld(true);
  const box = o.box; _box.set(_v.set(box[0], box[1], box[2]), new THREE.Vector3(box[3], box[4], box[5]));
  const skip = matcher(o.skip), dyn = matcher(o.dynamic), stat = matcher(o.static);
  const soup = new Soup(16384);
  const surfOf = new Map(), owners = [], items = [], props = [];
  let total = 0;

  const walk = (n, vis, owner) => {
    const u = n.userData || {};
    if (u.dress === true || u.fx === true || u.sky || u.character === true || u.mxChar || n.isSkinnedMesh || n.isBone) return;
    if (n.isInstancedMesh && n.geometry?.attributes?.part && n.geometry.attributes.seed) return;
    if (n !== root && (skip(n) || (n.name && SKIP.test(n.name) && !stat(n)))) return;
    if (u.dress === 'skip') return;
    const pr = o.props?.get(n);
    if (pr && !stat(n)) {
      const b = worldBox(n);
      const moving = !!(pr.breakable || o.moving?.has(pr.id) || u.swing || u.rig?.swing || u.rig?.slide || u.update || pr.temp || !pr.visible);
      const rec = { id: pr.id, kind: pr.kind, obj: n, box: b, moving, prop: pr, index: owners.push(null) - 1 };
      owners[rec.index] = rec; props.push(rec); owner = rec;
    } else if (!owner && n !== root && !stat(n) && (TOGGLE.test(n.name) || dyn(n) || u.update || u.tick || u.swing || u.dress === 'moving' || (typeof u.dress === 'object' && u.dress?.moving))) {
      owner = { id: n.name, kind: 'node', obj: n, box: worldBox(n), moving: true, index: owners.push(null) - 1, node: true };
      owners[owner.index] = owner;
    } else if (!owner && n !== root && !n.visible && !stat(n)) {
      // hidden now, so probably shown later
      owner = { id: n.name, kind: 'node', obj: n, box: worldBox(n), moving: true, index: owners.push(null) - 1, node: true, hidden: true };
      owners[owner.index] = owner;
    } else if (!owner && n !== root && n.name && !stat(n) && !n.isMesh && DYNAMIC.test(n.name) && !/static|mesh|inst/.test(n.name)) {
      const b = worldBox(n);
      if (b && b[3] - b[0] < 30 && b[5] - b[2] < 30) { owner = { id: n.name, kind: 'node', obj: n, box: b, moving: true, index: owners.push(null) - 1, node: true }; owners[owner.index] = owner; }
    }
    if ((u.dress === false || u.noDress) && !owner) owner = { id: n.name, kind: 'off', obj: n, off: true, index: owners.push(null) - 1 };
    vis = vis && n.visible;
    if (n.isMesh && n.geometry?.attributes?.position && !n.isBatchedMesh) {
      const g = n.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      const mats = [].concat(n.material);
      const m0 = mats[0];
      const culled = n.frustumCulled === false && n.isInstancedMesh && vis && !owner && culledProps(n);
      const usable = m0 && !m0.isShaderMaterial && (culled || !(n.frustumCulled === false && (n.isInstancedMesh || u.noGI || m0.transparent)));
      if (usable && !(g.morphAttributes?.position?.length)) {
        const cnt = Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3);
        if (n.isInstancedMesh) {
          if (!n.boundingBox || culled) n.computeBoundingBox();
          if (_b.copy(n.boundingBox).applyMatrix4(n.matrixWorld).intersectsBox(_box)) {
            const car = /car|bus|taxi|truck|traffic|vehicle/i.test(n.name + (u.inst || ''));
            let own = owner;
            if ((car || culled) && !own) { own = { id: n.name, kind: 'node', obj: n, moving: false, vehicle: true, index: owners.push(null) - 1, node: true }; owners[own.index] = own; }
            for (let i = 0; i < Math.min(n.count, 2000); i++) {
              n.getMatrixAt(i, _i); _m.multiplyMatrices(n.matrixWorld, _i);
              if (!_b.copy(g.boundingBox).applyMatrix4(_m).intersectsBox(_box)) continue;
              items.push({ n, g, mats, m: _m.clone(), owner: own, vis, cnt, inst: true }); total += cnt;
            }
          }
        } else if (_b.copy(g.boundingBox).applyMatrix4(n.matrixWorld).intersectsBox(_box)) {
          items.push({ n, g, mats, m: n.matrixWorld.clone(), owner, vis, cnt }); total += cnt;
        }
      }
    }
    for (const c of n.children) walk(c, vis, owner);
  };
  walk(root, true, null);

  // Over budget, dense meshes keep only their larger triangles.
  const budget = o.maxTris || TUNE.maxTris;
  let minArea = 0;
  if (total > budget) minArea = 0.0004 * Math.min(40, (total / budget) ** 2);

  const decoded = new Map();
  const decode = g => {
    let d = decoded.get(g); if (d) return d;
    const a = g.attributes.position, P = new Float32Array(a.count * 3);
    if (!a.isInterleavedBufferAttribute && !a.normalized && a.array instanceof Float32Array && a.itemSize === 3) P.set(a.array.subarray(0, a.count * 3));
    else for (let i = 0; i < a.count; i++) { P[i * 3] = a.getX(i); P[i * 3 + 1] = a.getY(i); P[i * 3 + 2] = a.getZ(i); }
    d = { P, I: g.index ? g.index.array : null }; decoded.set(g, d); return d;
  };
  const base = new Map();
  const info = (m, g) => {
    let s = base.get(m);
    if (!s) {
      let albedo = null;
      if (!m.userData?.mx && m.color && !m.isShaderMaterial) {
        const t = m.map ? texMean(m.map) : null;
        albedo = [m.color.r, m.color.g, m.color.b].map((v, i) => Math.min(0.9, v * (t ? t[i] : m.map ? 0.4 : 1)));
        const c = m.vertexColors && g.attributes.color;
        if (c && c.count) {
          const acc = [0, 0, 0], st = Math.max(1, Math.floor(c.count / 200)); let k = 0;
          for (let i = 0; i < c.count; i += st) { acc[0] += c.getX(i); acc[1] += c.getY(i); acc[2] += c.getZ(i); k++; }
          albedo = albedo.map((v, i) => v * Math.min(1.5, acc[i] / k));
        }
      }
      s = classify(m, { albedo }); s.mat = m; base.set(m, s);
    }
    return s;
  };
  const surfFor = (m, g, it) => {
    const s = info(m, g);
    if (!s.flags) return -1;
    let pomOff = false; for (let p = it.n; p && p !== root; p = p.parent) if (p.userData?.pom !== undefined) { pomOff = p.userData.pom === false || p.userData.pom === 0; break; }
    const key = (it.owner ? it.owner.index : -1) + (it.vis ? 'v' : 'h') + (pomOff ? 'p' : '');
    let per = surfOf.get(m); if (!per) surfOf.set(m, per = new Map());
    let id = per.get(key);
    if (id === undefined) {
      let r = s;
      if (it.owner || !it.vis || pomOff) {
        r = { ...s };
        if (pomOff) r.relief = 0;
        if (it.owner) {
          r.owner = it.owner;
          r.flags &= ~F.DECAL;
          if (it.owner.moving || it.owner.off || it.owner.vehicle || !o.onProps) r.flags |= F.NOSTAND;
          if (it.owner.moving) r.flags |= F.MOVING;
          if (it.owner.vehicle) r.flags |= F.THING;
        }
        if (!it.vis) { r.flags = (r.flags & F.SOLID) ? F.HIDDEN | F.MOVING : 0; }
      }
      if (!r.flags || soup.surfs.length > 65000) id = -1; else id = soup.surface(r);
      per.set(key, id);
    }
    return id;
  };

  const [x0, y0, z0, x1, y1, z1] = box;
  for (const it of items) {
    const { g, mats } = it, { P, I } = decode(g), e = it.m.elements;
    const W = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      W[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    const mirrored = it.m.determinant() < 0;
    const count = I ? I.length : P.length / 3;
    const groups = Array.isArray(it.n.material) ? g.groups : [{ start: 0, count, materialIndex: 0 }];
    const dr = g.drawRange || { start: 0, count: Infinity };
    const cull = minArea && it.cnt > 1500 ? minArea : 0;
    for (const gr of groups) {
      const m = mats[gr.materialIndex]; if (!m) continue;
      const s = surfFor(m, g, it); if (s < 0) continue;
      const flip = mirrored !== (m.side === 1);
      const end = Math.min(count, gr.start + gr.count, dr.start + dr.count);
      for (let k = Math.max(gr.start, dr.start); k + 2 < end; k += 3) {
        const a = (I ? I[k] : k) * 3; let b = (I ? I[k + 1] : k + 1) * 3, c = (I ? I[k + 2] : k + 2) * 3;
        const ax = W[a], ay = W[a + 1], az = W[a + 2], bx = W[b], by = W[b + 1], bz = W[b + 2], cx = W[c], cy = W[c + 1], cz = W[c + 2];
        if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1) || (az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1) || (ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) continue;
        if (cull) {
          const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          if (nx * nx + ny * ny + nz * nz < cull * cull * 4) continue;
        }
        if (flip) soup.tri(ax, ay, az, cx, cy, cz, bx, by, bz, s); else soup.tri(ax, ay, az, bx, by, bz, cx, cy, cz, s);
      }
    }
  }
  soup.build([x0, z0, x1, z1]);
  return { soup, props, owners, source: total };
}

// Instanced background people under root.
export function crowds(root) {
  const out = [];
  root.traverse(n => {
    if (n.userData?.crowdEach) { out.push(n); return; }
    if (!n.isInstancedMesh || !n.instanceMatrix) return;
    const a = n.geometry?.attributes || {};
    if (n.parent?.userData?.character === true || n.userData.character === true || a.iAnim || (a.part && a.seed) || /crowd/i.test(n.name)) out.push(n);
  });
  return out;
}
export function eachPerson(list, fn) {
  for (const n of list) {
    if (n.userData?.crowdEach) { if (n.parent?.visible === false) continue; const e = n.matrixWorld.elements; n.userData.crowdEach((x, y, z) => fn(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14])); continue; }
    if (!n.visible || n.parent?.visible === false) continue;
    const A = n.instanceMatrix.array, e = n.matrixWorld.elements;
    for (let i = 0; i < n.count; i++) {
      const o = i * 16; if (A[o + 5] === 0) continue;
      const x = A[o + 12], y = A[o + 13], z = A[o + 14]; if (y < -900) continue;
      fn(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    }
  }
}
