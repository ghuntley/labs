// A coarse fingerprint of a place's static geometry, so that a grid baked for an older set is not trusted blindly.
export const SKIP = /^(crowd|extras|decal|shaft|contact|fx:|person:|bounds|clutter:)/;

export function signature(root, THREE) {
  const box = new THREE.Box3(), s = new THREE.Vector3(); let area = 0;
  const walk = o => {
    if (!o.visible || o.userData.bake === false || SKIP.test(o.name)) return;
    const g = o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry, m = g && [].concat(o.material)[0];
    if (m?.isMeshStandardMaterial && !m.transparent && o.castShadow) {
      if (!g.boundingBox) g.computeBoundingBox();
      box.copy(g.boundingBox).applyMatrix4(o.matrixWorld).getSize(s);
      const a = s.x * s.y + s.y * s.z + s.x * s.z; if (a > 0 && a < 5000) area += a;
    }
    for (const c of o.children) walk(c);
  };
  root.updateMatrixWorld(true); walk(root);
  return Math.round(area);
}

// The same for the collision layout, which is identical on every tier.
export function layout(def) {
  let h = 0x811c9dc5;
  for (const s of def.solids || []) {
    if (s.ghost) continue;
    for (const v of s.box || s.post || s.ramp || []) h = Math.imul(h ^ Math.round(v * 10), 0x01000193);
  }
  return h >>> 0;
}
