// A soft key for each person, taken from the light already in the scene and turned to
// fall across the face from one side. It adds most where the scene leaves faces dark.
import * as THREE from '../three.js';
import { T } from '../../../core/tuning.js';
import { clamp, damp } from '../../../core/util.js';

// Filled in by the renderer: sun direction and colour, ambient level, lamps, exposure, camera.
export const STAGE = { sun: new THREE.Vector3(0, 1, 0), sunC: new THREE.Color(0, 0, 0), amb: new THREE.Color(0.3, 0.3, 0.3), exposure: 1, indoor: false, lamps: [], cam: new THREE.Vector3(), on: false, field: null };
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const _c = new THREE.Color(), _d = new THREE.Vector3(), _f = new THREE.Color();

export function keyLight(a, u, dt) {
  const S = STAGE; if (!S.on) return;
  const fx = Math.sin(a.yaw + a.lookA), fz = Math.cos(a.yaw + a.lookA), y = a.y + 1.6;
  // what already reaches the face
  const facing = Math.max(0, (S.sun.x * fx + S.sun.z * fz) * 0.8 + S.sun.y * 0.2);
  let have = lum(S.field ? S.field(a.x, y, a.z, _f) : S.amb) + lum(S.sunC) * (0.25 + 0.75 * facing) / Math.PI * (S.indoor ? 0.8 : 1);
  let best = lum(S.sunC) / Math.PI * (S.indoor ? 0.3 : 1), bx = S.sun.x, bz = S.sun.z; _c.copy(S.sunC);
  for (const L of S.lamps) {
    if (L.intensity <= 0) continue;
    _d.set(L.position.x - a.x, L.position.y - y, L.position.z - a.z); const d2 = _d.lengthSq(); if (d2 > L.distance * L.distance) continue;
    _d.normalize(); const e = L.intensity / (d2 + 0.9) / Math.PI * lum(L.color);
    have += e * (0.3 + 0.7 * Math.max(0, _d.x * fx + _d.z * fz));
    if (e > best) { best = e; bx = _d.x; bz = _d.z; _c.copy(L.color); }
  }
  // keep to the side the light comes from, 40 to 70 degrees off the face
  const rel = Math.atan2(bx * fz - bz * fx, bx * fx + bz * fz);
  if (!a.keySide || Math.abs(rel) > 0.5 && Math.abs(rel) < 2.6) a.keySide = rel < 0 ? -1 : 1;
  const want = a.keySide * clamp(Math.abs(rel), 0.7, 1.2);
  a.keyA = a.keyA === undefined || !dt ? want : damp(a.keyA, want, 2, dt);
  const ang = a.yaw + a.lookA + a.keyA; u.uKeyD.value.set(Math.sin(ang), 0.45, Math.cos(ang)).normalize();
  // lift faces toward a readable level without flattening well-lit ones
  const goal = 0.3 / Math.max(S.exposure, 0.5), need = clamp(goal - have, 0, goal * 0.8) + goal * 0.08;
  u.uCap.value = Math.max((S.field && S.indoor ? 0.75 : 1.1) / Math.max(S.exposure, 0.5), S.indoor ? 0 : lum(S.sunC) * 1.3);
  const k = need * Math.PI * T.faceKeyK * (a.keyK ?? 1);
  a.keyL = a.keyL === undefined || !dt ? k : damp(a.keyL, k, 3, dt);
  const l = lum(_c); if (l < 1e-4) _c.copy(S.amb); _c.multiplyScalar(1 / Math.max(lum(_c), 1e-4)).lerp(WHITE, 0.35);
  u.uKeyC.value.copy(_c).multiplyScalar(a.keyL);
}
const WHITE = new THREE.Color(1, 1, 1);
