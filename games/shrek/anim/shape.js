// Measures a body's bulk from its skinned meshes, so poses can rest on the floor and hands stay outside the trunk.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './pose.js';

const cache = new Map(), v = new THREE.Vector3(), m4 = new THREE.Matrix4();
const N = 12;

// Tails, wings, capes and braids give way, so they don't count as bulk. Skirts count in part.
const LOOSE = /^(tail|wing|cape|cloak|braid|hair|plume|feather|ribbon|veil|train|scarf)/i, SKIRT = /^(sk\d|skirt)/i;
// Which rig bone a helper or extra bone hangs from.
function owner(b, names) { for (let o = b; o; o = o.parent) { if (names.has(o)) return names.get(o); if (LOOSE.test(o.name)) return null; if (SKIRT.test(o.name)) return 'skirt'; } return null; }

// Returns { y0, y1, rows: [[halfWidth, front, back]...], wide, back, front, seat, headBack, top, arm } in the space of the hips' parent, or null.
export function measureShape(fig, S, key) {
  if (key && cache.has(key)) return cache.get(key);
  const names = new Map(Object.entries(fig.bones).filter(([n]) => /^(hips|spine|chest2?|neck|head|clav[LR]|arm[LR]|fore[LR]|hand[LR]|thigh[LR]|shin[LR]|foot[LR])$/.test(n)).map(([n, b]) => [b, n]));
  const space = fig.bones.hips.parent || fig.root;
  const y0 = S.hipY - S.leg * 0.3, y1 = S.J[B.armL].y + S.arm * 0.1, rows = Array.from({ length: N }, () => [0, -Infinity, Infinity]);
  const hz = S.J[0].z, head = S.J[B.head], armY = S.J[B.armL].y;
  let top = 0, headBack = Infinity, armR = 0, seat = Infinity, n = 0, skirt = false;
  const cloth = Array.from({ length: N }, () => [0, -Infinity, Infinity]);
  fig.root.traverse(o => {
    if (!o.isSkinnedMesh || !o.skeleton) return;
    const g = o.geometry, P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight; if (!P || !I || !W) return;
    const own = o.skeleton.bones.map(b => owner(b, names));
    // Bind-space vertex -> space of the hips' parent, through the first bone's bind transform.
    const hi = o.skeleton.bones.indexOf(fig.bones.hips);
    if (hi >= 0) m4.makeTranslation(S.J[0].x, S.J[0].y, S.J[0].z).multiply(o.skeleton.boneInverses[hi]).multiply(o.bindMatrix);
    else { space.updateWorldMatrix(true, false); m4.copy(space.matrixWorld).invert().multiply(o.matrixWorld); }
    const step = Math.max(1, Math.floor(P.count / 6000));
    for (let i = 0; i < P.count; i += step) {
      let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k); if (w > bw) { bw = w; best = I.getComponent(i, k); } }
      const b = own[best]; if (!b) continue;
      v.fromBufferAttribute(P, i).applyMatrix4(m4); n++;
      if (b === 'head' || b === 'neck') { if (Math.abs(v.x) < S.headR * 0.6) { top = Math.max(top, v.y); if (v.y > head.y) headBack = Math.min(headBack, v.z); } continue; }
      if (/^(arm|fore)/.test(b)) { if (b === 'armL' && v.x > S.shoulder + S.upper * 0.3 && v.x < S.shoulder + S.upper * 0.8) armR = Math.max(armR, Math.hypot(v.y - armY, v.z - S.J[B.armL].z)); continue; }
      if (/^(hand|shin|foot)/.test(b)) continue;
      if (v.y < y0 || v.y >= y1) continue;
      if (/thigh/.test(b) && v.y < S.hipY - S.leg * 0.2) continue;
      const ri = Math.floor((v.y - y0) / (y1 - y0) * N), r = b === 'skirt' ? cloth[ri] : rows[ri]; if (b === 'skirt') skirt = true;
      r[0] = Math.max(r[0], Math.abs(v.x));
      if (Math.abs(v.x) < Math.max(S.stance * 1.3, S.shoulder * 0.7)) { r[1] = Math.max(r[1], v.z - hz); r[2] = Math.min(r[2], v.z - hz); }
      if (Math.abs(v.x) < S.stance * 1.5 && v.z < hz && /hips|spine/.test(b)) seat = Math.min(seat, v.y);
    }
  });
  if (n < 200) return null;
  if (skirt) {
    // Cloth holds the hands off a little but flattens under the body's weight.
    const belly = fig.body?.belly, lim = Math.max(S.torso, S.leg);
    const W = (belly?.[0] ?? lim * 0.2) * 1.35, D = (belly?.[1] ?? lim * 0.13) * 1.35;
    cloth.forEach((c, i) => { if (!(c[1] > c[2])) return; const r = rows[i]; r[0] = Math.max(r[0], Math.min(c[0], W)); r[1] = Math.max(r[1], Math.min(c[1], D)); r[2] = Math.min(r[2], Math.max(c[2], -D)); });
  }
  const ok = rows.filter(r => r[1] > r[2]); if (ok.length < 4) return null;
  for (let i = 0; i < N; i++) if (!(rows[i][1] > rows[i][2])) { let j = i; for (let d = 1; d < N; d++) { if (rows[i + d]?.[1] > rows[i + d]?.[2]) { j = i + d; break; } if (rows[i - d]?.[1] > rows[i - d]?.[2]) { j = i - d; break; } } rows[i] = [...rows[j]]; }
  // Capes and skirts can mislead: bound everything by the skeleton.
  const lim = Math.max(S.torso, S.leg) * 0.9;
  for (const r of rows) { r[0] = Math.min(r[0], Math.max(S.shoulder * 1.5, lim * 0.6)); r[1] = Math.min(r[1], lim); r[2] = Math.max(r[2], -lim * 0.8); }
  const core = rows.filter((_, i) => { const y = y0 + (i + 0.5) / N * (y1 - y0); return y > S.hipY - S.leg * 0.15 && y < armY; });
  const out = { y0, y1, rows, skirt, front: Math.max(...core.map(r => r[1])), back: -Math.min(...core.map(r => r[2])), wide: Math.max(...core.map(r => r[0])),
    seat: Math.min(S.leg * 0.4, -Math.min(...core.map(r => r[2])) * 0.85 + 0.02 * S.leg, Number.isFinite(seat) ? Math.max(S.leg * 0.1, S.J[0].y - seat) : S.leg * 0.12),
    headBack: Number.isFinite(headBack) ? Math.max(0, hz - headBack) : S.headR, top: top || head.y + S.headR * 1.6, arm: Math.min(armR || S.arm * 0.1, S.arm * 0.3) };
  if (key) cache.set(key, out);
  return out;
}
