// Builds the clutter and decals that clutter.js lays out.
import * as THREE from './three.js';
import { tex } from './assets.js';
import { patch, settings, shadeMaterial } from './materials.js';
import { Survey, dress, region, themeOf, DECAL_GRID } from '../clutter.js';

const mats = {};
function decalMat(baked) {
  return (mats[baked] ||= (async () => {
    const [map, normalMap] = await Promise.all([tex('tex/decals.webp', { repeat: false }), settings.maps ? tex('tex/decals_n.webp', { srgb: false, repeat: false }) : null]);
    const m = new THREE.MeshStandardMaterial({ map, normalMap, transparent: true, depthWrite: false, roughness: normalMap ? 1 : 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    return patch(m, 'decal' + (baked ? 'B' : ''), { baked, color: 'if (diffuseColor.a < .01) discard; diffuseColor.rgb *= 1. - uWet * .3;' });
  })());
}

const SKIP = /^(leaf|vine|banner)$/, WILD = /^(far|pine|oak|maple|bare|palm|tuft|scrub|bush|flowers|hedge|pod|bunting|meatRow)/;

export function survey(L, lib) {
  if (!themeOf(L)) return null;
  const [x0, z0, x1, z1] = region(L), S = new Survey(x0, z0, x1, z1, L.indoor ? 0.2 : 0.5);
  const ceil = L.id === 'tower' ? 16 : 2.3, M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  for (const it of L.items) {
    if (it.out || it.tag) continue;
    if (it.prim) {
      if (it.h < 0.05) continue;
      const g = new THREE.BoxGeometry(it.w, it.h, it.d); M.compose(p.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.ry), s.setScalar(1));
      S.add(g.attributes.position.array, g.index.array, it.m, M.elements, null, ceil, false); g.dispose(); continue;
    }
    const md = lib[it.m]; if (!md || WILD.test(it.m)) continue;
    const reach = Math.max(md.box.max.x - md.box.min.x, md.box.max.z - md.box.min.z) * it.s;
    if (reach > 150 || it.x + reach < x0 || it.x - reach > x1 || it.z + reach < z0 || it.z - reach > z1) continue;
    M.compose(p.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.ry), s.setScalar(it.s));
    for (const part of md.parts) if (!SKIP.test(part.name)) S.add(part.geo.attributes.position.array, part.geo.index.array, part.name, it.room ? null : M.elements, part.geo.attributes.bake?.array, ceil);
  }
  return S;
}

export function decalGeometry(list, height) {
  const P = [], N = [], T = [], B = [], I = [], [cols, rows] = DECAL_GRID, e = 0.004;
  for (const d of list) {
    const u0 = (d.k % cols) / cols, v0 = 1 - (Math.floor(d.k / cols) + 1) / rows, n = d.drape ? 4 : 1, o = P.length / 3, c = Math.cos(d.ry), s = Math.sin(d.ry);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / n, a = (u - 0.5) * d.size, b = (v - 0.5) * d.size;
      if (d.nx !== undefined) { P.push(d.x + d.nz * a + d.nx * 0.012, d.y + b, d.z - d.nx * a + d.nz * 0.012); N.push(d.nx, 0, d.nz); }
      else {
        const x = d.x + a * c + b * s, z = d.z + a * s - b * c;
        P.push(x, d.drape ? height(x, z) + 0.03 : d.y + 0.008, z); N.push(0, 1, 0);
      }
      T.push(u0 + (e + u * (1 - 2 * e)) / cols, v0 + (e + v * (1 - 2 * e)) / rows);
      B.push(...(d.light || [0.3, 0.3, 0.3]));
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = o + j * (n + 1) + i; I.push(k, k + 1, k + n + 2, k, k + n + 2, k + n + 1); }
  }
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
  g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N, 3)); g.setAttribute('uv', f(T, 2)); g.setAttribute('bake', f(B, 3));
  g.setIndex(I); g.computeBoundingSphere();
  return g;
}

// Soft darkening where things meet the ground, for when screen-space occlusion is off.
let blobMat = null;
export function contactBlobs(list) {
  blobMat ||= shadeMaterial(0.5);
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat, list.length), M = new THREE.Matrix4(), R = new THREE.Matrix4();
  list.forEach((b, i) => im.setMatrixAt(i, M.makeScale(b.w, 1, b.d).premultiply(R.makeRotationY(b.ry)).setPosition(b.x, b.y + 0.02, b.z)));
  im.userData.own = true; im.renderOrder = 1; im.computeBoundingSphere();
  return im;
}

// Daylight falling through the windows of a room.
export function windowShafts(md) {
  const part = md.parts.find(p => p.name === 'pane'); if (!part) return [];
  const P = part.geo.attributes.position.array, I = part.geo.index.array, C = part.geo.attributes.color.array, boxes = [];
  for (let t = 0; t < I.length; t += 3) {
    const b = new THREE.Box3(); for (let k = 0; k < 3; k++) b.expandByPoint(new THREE.Vector3().fromArray(P, I[t + k] * 3));
    b.expandByScalar(0.15);
    const hit = boxes.find(o => o.b.intersectsBox(b));
    if (hit) hit.b.union(b); else boxes.push({ b, c: new THREE.Color().fromArray(C, I[t] * 4) });
  }
  for (let i = 0; i < boxes.length; i++) for (let j = boxes.length - 1; j > i; j--) if (boxes[i].b.intersectsBox(boxes[j].b)) { boxes[i].b.union(boxes[j].b); boxes.splice(j, 1); }
  return boxes.map(({ b, c }) => {
    const s = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3()), w = Math.max(s.x, s.z);
    const n = s.x < s.z ? new THREE.Vector3(-Math.sign(m.x), 0, 0) : new THREE.Vector3(0, 0, -Math.sign(m.z));
    return { a: m.clone().addScaledVector(n, 0.1).setY(m.y + s.y * 0.15), b: m.clone().addScaledVector(n, m.y * 1.3 + 0.5).setY(0), r: Math.min(1.6, w * 0.55), w, c };
  }).filter(s => s.w > 1 && s.a.y < 6).sort((p, q) => q.w - p.w).slice(0, 4);
}

export async function dressing(L, lib, density) {
  const S = survey(L, lib); if (!S) return null;
  const out = dress(L, S, density);
  if (out.decals.length) {
    const baked = out.decals.some(d => d.light);
    const m = new THREE.Mesh(decalGeometry(out.decals, L.surface || L.height), await decalMat(baked));
    m.receiveShadow = true; m.renderOrder = 1; m.userData.own = true; out.mesh = m;
  }
  return out;
}
