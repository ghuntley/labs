// Fewer draw calls for scenery repeated many times, such as the street blocks passing the car:
// signs and shop windows share one atlas, and glowing trims share one vertex-coloured material.
import { THREE, canvasTex } from './core.js';

const v3 = new THREE.Vector3();

/** Merge meshes into one geometry in the space of `root`. `fill(mesh, i, out)` writes uv and colour. */
function merge(root, list, fill) {
  let nv = 0, ni = 0;
  for (const o of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), C = new Float32Array(nv * 3), I = new Uint32Array(ni);
  const inv = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), out = { uv: [0, 0], c: [1, 1, 1] };
  let v = 0, k = 0;
  for (const o of list) {
    const g = o.geometry, a = g.attributes; M.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < a.position.count; i++) {
      v3.fromBufferAttribute(a.position, i).applyMatrix4(M).toArray(P, (v + i) * 3);
      v3.fromBufferAttribute(a.normal, i).transformDirection(M).toArray(N, (v + i) * 3);
      fill(o, i, out); UV.set(out.uv, (v + i) * 2); C.set(out.c, (v + i) * 3);
    }
    const n = g.index ? g.index.count : a.position.count;
    for (let i = 0; i < n; i++) I[k++] = v + (g.index ? g.index.getX(i) : i);
    v += a.position.count;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  return g;
}

/** Shelf-pack images into a square-ish atlas. Returns cells in pixels. */
function pack(items, W, pad) {
  let x = 0, y = 0, row = 0; const cells = new Map();
  for (const it of [...items].sort((a, b) => b.h - a.h)) {
    if (x + it.w + pad > W) { x = 0; y += row + pad; row = 0; }
    cells.set(it.m, [x, y, it.w, it.h]); x += it.w + pad; row = Math.max(row, it.h);
  }
  return { cells, H: 2 ** Math.ceil(Math.log2(y + row + pad)) };
}

/** Batch the signs and glows inside each of `roots`. Returns the release. */
export function batchSigns(roots, q) {
  const groups = roots.map(r => {
    r.updateMatrixWorld(true); const signs = [], glows = [];
    r.traverse(o => {
      if (!o.isMesh || !o.visible) return; const m = o.material;
      if (m.userData.kind === 'd' && !m.transparent && m.map?.image?.width > 1) signs.push(o);
      else if (m.userData.kind === 'e') glows.push(o);
    });
    return { r, signs, glows };
  });
  const mats = [...new Set(groups.flatMap(g => g.signs.map(o => o.material)))], made = [], geos = [];
  const put = (r, list, geo, mat) => {
    const o = new THREE.Mesh(geo, mat); o.userData.noGI = true; o.receiveShadow = list[0].receiveShadow; r.add(o); geos.push(geo);
    for (const s of list) s.removeFromParent();
  };
  if (mats.length > 1) {
    const k = q.detail < 2 || q.handheld ? 0.5 : 1, W = 1024 * k, pad = 4;
    const items = mats.map(m => { const im = m.map.image, s = Math.min(k, (W - pad) / im.width); return { m, w: Math.round(im.width * s), h: Math.round(im.height * s) }; });
    const { cells, H } = pack(items, W, pad);
    const top = Math.max(1, ...mats.map(m => (m.emissiveMap ? m.emissiveIntensity : 0)));
    const draw = (c, m, f) => { const [x, y, w, h] = cells.get(m); c.drawImage(m.map.image, x - 2, y - 2, w + 4, h + 4); c.drawImage(m.map.image, x, y, w, h); f?.(x, y, w, h); };
    const map = canvasTex(W, H, c => { for (const m of mats) draw(c, m); });
    const glow = canvasTex(W, H, c => {
      c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
      for (const m of mats) if (m.emissiveMap) draw(c, m, (x, y, w, h) => { c.fillStyle = `rgba(0,0,0,${1 - (m.emissiveIntensity / top) ** (1 / 2.2)})`; c.fillRect(x - 2, y - 2, w + 4, h + 4); });
    });
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: top, roughness: 0.6, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    mat.name = 'd_atlas'; mat.userData.kind = 'd'; mat.userData.finish = false; made.push(mat);
    for (const { r, signs } of groups) if (signs.length) put(r, signs, merge(r, signs, (o, i, out) => {
      const [x, y, w, h] = cells.get(o.material), a = o.geometry.attributes;
      out.uv[0] = (x + a.uv.getX(i) * w) / W; out.uv[1] = (y + a.uv.getY(i) * h) / H;
      const lit = o.material.vertexColors && a.color;
      out.c[0] = lit ? a.color.getX(i) : 1; out.c[1] = lit ? a.color.getY(i) : 1; out.c[2] = lit ? a.color.getZ(i) : 1;
    }), mat);
  }
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true }); glowMat.name = 'glow'; glowMat.userData.glow = true; glowMat.userData.kind = 'e'; made.push(glowMat);
  for (const { r, glows } of groups) if (glows.length > 1) put(r, glows, merge(r, glows, (o, i, out) => { o.material.color.toArray(out.c); }), glowMat);
  return () => {
    for (const g of geos) g.dispose();
    for (const m of made) { for (const t of [m.map, m.emissiveMap]) if (t) { t.dispose(); t.image.width = t.image.height = 1; } m.dispose(); }
  };
}
