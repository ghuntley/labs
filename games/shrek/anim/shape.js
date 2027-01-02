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

// A finer skin of the trunk and shoulders for resting other bodies on: front and back depth over a grid of
// (x, y) in bind space, mirrored about the middle, and the height of the shoulders across x.
const hulls = new Map();
export function measureHull(fig, S, key) {
  if (key && hulls.has(key)) return hulls.get(key);
  const NX = 8, NY = 16, armY = S.J[B.armL].y, az = S.J[B.armL].z;
  const x1 = Math.max(S.shoulder * 1.25, S.wide), y0 = S.hipY - S.leg * 0.15, y1 = armY + S.armR * 1.6 + S.arm * 0.05;
  const F = new Float32Array(NX * NY).fill(-Infinity), K = new Float32Array(NX * NY).fill(Infinity), top = new Float32Array(NX).fill(-Infinity);
  const names = new Map(Object.entries(fig.bones).filter(([n]) => /^(hips|spine|chest2?|neck|head|clav[LR]|arm[LR]|fore[LR]|hand[LR]|thigh[LR]|shin[LR]|foot[LR])$/.test(n)).map(([n, b]) => [b, n]));
  let n = 0;
  fig.root.traverse(o => {
    if (!o.isSkinnedMesh || !o.skeleton) return;
    const g = o.geometry, P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight; if (!P || !I || !W) return;
    const hi = o.skeleton.bones.indexOf(fig.bones.hips); if (hi < 0) return;
    const own = o.skeleton.bones.map(b => owner(b, names));
    m4.makeTranslation(S.J[0].x, S.J[0].y, S.J[0].z).multiply(o.skeleton.boneInverses[hi]).multiply(o.bindMatrix);
    const step = Math.max(1, Math.floor(P.count / 12000));
    for (let i = 0; i < P.count; i += step) {
      let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k); if (w > bw) { bw = w; best = I.getComponent(i, k); } }
      const b = own[best]; if (!b || /^(head|neck|fore|hand|shin|foot|skirt)/.test(b)) continue;
      v.fromBufferAttribute(P, i).applyMatrix4(m4);
      const x = Math.abs(v.x); if (x >= x1 || v.y < y0 || v.y >= y1) continue;
      if (b[0] === 'a' && (x > S.shoulder + S.armR * 0.6 || v.y < armY - S.armR * 0.5)) continue;
      const cx = Math.floor(x / x1 * NX), cy = Math.floor((v.y - y0) / (y1 - y0) * NY), c = cy * NX + cx;
      if (v.z > F[c]) F[c] = v.z; if (v.z < K[c]) K[c] = v.z;
      if (Math.abs(v.z - az) < S.armR * 1.5 + S.arm * 0.1 && v.y > top[cx]) top[cx] = v.y;
      n++;
    }
  });
  const known = n > 300;
  for (let cx = 0; cx < NX; cx++) {
    if (!(top[cx] > armY)) top[cx] = armY + S.armR;
    for (let cy = 0; cy < NY; cy++) {
      const c = cy * NX + cx, y = y0 + (cy + 0.5) / NY * (y1 - y0), x = (cx + 0.5) / NX * x1;
      const [w, f, b] = S.row(Math.min(y, armY)), k = Math.sqrt(Math.max(0.08, 1 - (x / Math.max(w, x1 * 0.8)) ** 2)), mid = (f + b) / 2 + S.J[0].z, r = (f - b) / 2 * k;
      if (!known || !(F[c] > K[c] + r * 0.3)) {
        // Borrow from a neighbour below before guessing.
        const d = c - NX;
        if (known && cy && F[d] > K[d]) { const m = (F[d] + K[d]) / 2, q = (F[d] - K[d]) * 0.35; F[c] = m + q; K[c] = m - q; } else { F[c] = mid + r; K[c] = mid - r; }
      }
    }
  }
  const at = (A, x, y) => {
    const fx = Math.min(NX - 1, Math.max(0, Math.abs(x) / x1 * NX - 0.5)), fy = Math.min(NY - 1, Math.max(0, (y - y0) / (y1 - y0) * NY - 0.5));
    const i = Math.min(NX - 2, Math.floor(fx)), j = Math.min(NY - 2, Math.floor(fy)), u = fx - i, w = fy - j, c = j * NX + i;
    return (A[c] * (1 - u) + A[c + 1] * u) * (1 - w) + (A[c + NX] * (1 - u) + A[c + NX + 1] * u) * w;
  };
  const out = {
    x1, y0, y1,
    front: (x, y) => at(F, x, y), back: (x, y) => at(K, x, y),
    top(x) { const f = Math.min(NX - 1, Math.max(0, Math.abs(x) / x1 * NX - 0.5)), i = Math.min(NX - 2, Math.floor(f)); return top[i] + (top[i + 1] - top[i]) * (f - i); },
  };
  if (key) hulls.set(key, out);
  return out;
}

// The barrel of a four-legged body: its middle, half width and half depth, and length, in the space of its root at rest.
export function measureBarrel(fig, key) {
  if (key && hulls.has('b' + key)) return hulls.get('b' + key);
  const bones = fig.bones || {}, J = fig.J; let out = null;
  if (bones.hips && bones.chest && J?.hips && J?.chest) {
    const core = new Set(Object.entries(bones).filter(([n]) => /^(hips|spine\d*|chest)$/.test(n)).map(([, b]) => b));
    const z0 = Math.min(J.hips.z, J.chest.z), z1 = Math.max(J.hips.z, J.chest.z), len = z1 - z0 || 0.5;
    let w = 0, lo = Infinity, hi = -Infinity, n = 0;
    fig.root.traverse(o => {
      if (!o.isSkinnedMesh || !o.skeleton) return;
      const g = o.geometry, P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight; if (!P || !I || !W) return;
      const i0 = o.skeleton.bones.indexOf(bones.hips); if (i0 < 0) return;
      const own = o.skeleton.bones.map(b => { for (let q = b; q; q = q.parent) { if (core.has(q)) return true; if (/^(tail|neck|f1|b1|wing)/.test(q.name)) return false; } return false; });
      m4.makeTranslation(J.hips.x, J.hips.y, J.hips.z).multiply(o.skeleton.boneInverses[i0]).multiply(o.bindMatrix);
      const step = Math.max(1, Math.floor(P.count / 8000));
      for (let i = 0; i < P.count; i += step) {
        let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const q = W.getComponent(i, k); if (q > bw) { bw = q; best = I.getComponent(i, k); } }
        if (!own[best]) continue;
        v.fromBufferAttribute(P, i).applyMatrix4(m4);
        if (v.z < z0 + len * 0.2 || v.z > z1 - len * 0.2) continue;
        w = Math.max(w, Math.abs(v.x)); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); n++;
      }
    });
    if (n > 50) {
      const mid = (J.hips.y + J.chest.y) / 2;
      out = { w: Math.min(w, len * 0.6), up: Math.min(hi - mid, len * 0.6), down: Math.min(mid - lo, len * 0.7), len };
    }
  }
  if (key) hulls.set('b' + key, out);
  return out;
}
