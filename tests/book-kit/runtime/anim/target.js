import * as THREE from '../three.js';
const _tv = new THREE.Vector3();

// Resolve any target into a world position.
export function targetPos(t, out, part = 'head') {
  if (t == null) return null;
  if (typeof t === 'function') t = t();
  if (t == null) return null;
  if (Array.isArray(t) || ArrayBuffer.isView(t)) { out[0] = t[0]; out[1] = t[1]; out[2] = t[2]; return out; }
  if (t.isVector3) { out[0] = t.x; out[1] = t.y; out[2] = t.z; return out; }
  if (t.sk && t.figure) t = t.figure;                       // an animator
  if (t.bones && t.root) {
    const b = t.bone(part) || t.bones[0]; b.updateWorldMatrix(true, false);
    _tv.set(0, part === 'head' ? 0.09 * (t.height || 1.75) / 1.75 : 0, 0).applyMatrix4(b.matrixWorld);
    out[0] = _tv.x; out[1] = _tv.y; out[2] = _tv.z; return out;
  }
  if (t.figure?.bones) return targetPos(t.figure, out, part);
  const o = t.isObject3D ? t : t.root?.isObject3D ? t.root : null;
  if (o) { o.getWorldPosition(_tv); out[0] = _tv.x; out[1] = _tv.y; out[2] = _tv.z; return out; }
  if (t.pos) return targetPos(t.pos, out, part);
  if (t.x !== undefined) { out[0] = t.x; out[1] = t.y; out[2] = t.z; return out; }
  return null;
}
export const figureOf = t => (!t ? null : t.bones && t.root ? t : t.figure?.bones ? t.figure : t.on ? figureOf(t.on) : null);

