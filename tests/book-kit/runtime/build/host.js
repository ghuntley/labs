// Derives a dressing layout from a host scene: floor extent, obstacles and usable tops.
import * as THREE from '../three.js';

export function fromHost(root, desc = {}) {
  root.updateMatrixWorld(true);
  const boxes = [], all = new THREE.Box3();
  root.traverse(o => {
    if (!o.isMesh || !o.visible || o.isSkinnedMesh || o.userData.dress === false || o.userData.build) return;
    const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return;
    boxes.push(b); all.union(b);
  });
  if (all.isEmpty()) return {};
  let fp = desc.footprint, y = desc.y, height = desc.height;
  const area = b => (b.max.x - b.min.x) * (b.max.z - b.min.z);
  const floor = boxes.filter(b => b.max.y - b.min.y < 0.6).sort((a, b) => area(b) - area(a))[0];
  if (y === undefined) y = floor ? floor.max.y : all.min.y;
  if (!fp) { const f = floor || all; fp = [f.min.x, f.min.z, f.max.x, f.max.z]; }
  if (height === undefined) { const c = boxes.filter(b => b.min.y > y + 2 && area(b) > 4).sort((a, b) => a.min.y - b.min.y)[0]; height = c ? c.min.y - y : Math.min(4, Math.max(2.4, all.max.y - y)); }
  const blocks = [...(desc.blocks || [])], existing = [...(desc.existing || [])];
  const fa = Array.isArray(fp[0]) ? 1e9 : (fp[2] - fp[0]) * (fp[3] - fp[1]);
  for (const b of boxes) {
    if (b === floor || area(b) > fa * 0.5 || b.max.y < y + 0.08 || b.min.y > y + 1.8) continue;
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z, h = b.max.y - y;
    if (Math.max(w, d) < 0.15) continue;
    blocks.push([b.min.x, b.min.z, b.max.x, b.max.z]);
    if (h > 0.35 && h < 1.3 && Math.min(w, d) > 0.3 && Math.max(w, d) < 4) existing.push({ pos: [(b.min.x + b.max.x) / 2, y, (b.min.z + b.max.z) / 2], size: [w, h, d], yaw: 0, top: h });
  }
  return { footprint: fp, y, height, blocks, existing };
}
