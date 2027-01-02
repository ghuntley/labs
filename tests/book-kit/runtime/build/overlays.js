// Soft contact shadows under props and worn paths on floors. One draw call each.
import * as THREE from '../three.js';
import { TUNING } from './tuning.js';

let blob = null, strip = null;
function tex(n, f) {
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = Math.max(0, Math.min(1, f((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1))); const i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = a * 255; }
  const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function overlay(engine, map, opacity) {
  const p = { color: 0x000000, map, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 };
  let m;
  if (engine.backend === 'gl') m = new THREE.MeshBasicMaterial(p);
  else { m = engine.material('unlit', p); Object.assign(m, { transparent: true, opacity, depthWrite: false, map }); m.color?.setRGB(0, 0, 0); }
  m.userData.kitSkip = true; return m;
}
function finish(pos, uv, idx, mat, name) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, mat); m.name = name; m.renderOrder = 1; m.userData.kit = { noShadow: true, noGI: true, noReflect: true }; m.userData.dress = false;
  m.userData.dispose = () => { m.removeFromParent(); g.dispose(); mat.dispose(); }; return m;
}

export function contactShadows(engine, placed) {
  blob ||= tex(64, (x, y) => { const d = Math.pow(Math.pow(Math.abs(x), 4) + Math.pow(Math.abs(y), 4), 0.25); return 1 - sm(0.55, 1, d); });
  const pos = [], uv = [], idx = [], v = new THREE.Vector3();
  for (const { info, M } of placed) {
    if ((info.mount || 'floor') !== 'floor' || info.solid === false || !info.bounds) continue;
    const b = info.bounds, s = TUNING.contactSpreadM + Math.min(0.15, (b[4] - b[1]) * 0.08), i = pos.length / 3;
    for (const [x, z, u, w] of [[b[0] - s, b[2] - s, 0, 0], [b[0] - s, b[5] + s, 0, 1], [b[3] + s, b[5] + s, 1, 1], [b[3] + s, b[2] - s, 1, 0]]) { v.set(x, 0.004, z).applyMatrix4(M); pos.push(v.x, v.y, v.z); uv.push(u, w); }
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  return idx.length ? finish(pos, uv, idx, overlay(engine, blob, TUNING.contactOpacity), 'contact') : null;
}

export function wearPaths(engine, paths, y = 0) {
  strip ||= tex(64, (x, z) => { const n = Math.sin(x * 23 + z * 7) * Math.sin(z * 17 - x * 5) * 0.12; return (1 - sm(0.1, 1, Math.abs(x) + n)) * (1 - sm(0.6, 1, Math.abs(z))); });
  const pos = [], uv = [], idx = [];
  for (const p of paths) {
    const pts = (p.points || p.path || []).filter(Array.isArray), w = (p.width || 1) * 0.45;
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.3) continue;
      const dx = (bx - ax) / L, dz = (bz - az) / L, e = w * 0.8, i = pos.length / 3, yy = (p.y ?? y) + 0.003;
      for (const [t, s, u, q] of [[-e, -1, 0, 0], [-e, 1, 1, 0], [L + e, 1, 1, 1], [L + e, -1, 0, 1]]) { pos.push(ax + dx * t - dz * s * w, yy, az + dz * t + dx * s * w); uv.push(u, q); }
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  return idx.length ? finish(pos, uv, idx, overlay(engine, strip, TUNING.wearOpacity), 'wear') : null;
}
