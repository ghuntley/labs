// Hands each figure the light around it.
import { U, LITE } from '../materials.js';
import { ENV } from './shade.js';

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function applyLight(f, c, L) {
  const u = f.u, sh = u.uSH.value, KD = u.uKD.value, KC = u.uKC.value;
  u.uLoc.value.set(c[0], c[1], c[2]);
  if (!L) { f.lit = false; legacyLight(f); return; }
  f.lit = true;
  for (let i = 0; i < 4; i++) sh[i].set(L.sh[i * 3], L.sh[i * 3 + 1], L.sh[i * 3 + 2]);
  let k = 0;
  for (let i = 0; i < 4; i++) {
    const q = L.keys[i];
    if (q) { KD[i].fromArray(q.dir); KC[i].fromArray(q.col); k += lum(q.col[0], q.col[1], q.col[2]) * 0.25 / Math.PI; } else KC[i].set(0, 0, 0);
  }
  let best = 0, bd = 1e9; const p = f.root.position, n = ENV.uProbeA.value.w;
  for (let i = 0; i < n; i++) { const q = ENV.uProbeP.value[i], d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = i; } }
  u.uBK.value.set(1, best, 1, k);
  const s = L.sh;
  if (L.rim) u.uRimC.value.fromArray(L.rim); else u.uRimC.value.set(s[0] * 0.1, s[1] * 0.1, s[2] * 0.1);
}

// Without baked light: build a simple rig from the flat colour and key direction given.
export function legacyLight(f) {
  const u = f.u, c = u.uLoc.value, k = u.uKey.value, sh = u.uSH.value, F = U.uFill.value, R = U.uRim.value;
  const kl = k.length(), amb = LITE.on ? LITE.amb.value : null;
  const r = c.x + F.x + (amb ? amb.x * 3 : 0.25), g = c.y + F.y + (amb ? amb.y * 3 : 0.25), b = c.z + F.z + (amb ? amb.z * 3 : 0.28);
  const soft = kl > 0.01 ? 0.6 : 0.75;
  sh[0].set(r * soft, g * soft, b * soft); sh[1].set(0, 0, 0); sh[2].set(r * 0.25, g * 0.25, b * 0.25); sh[3].set(0, 0, 0);
  if (kl > 0.01) u.uKD.value[0].copy(k).divideScalar(kl); else u.uKD.value[0].set(0.45, 0.6, 0.65).normalize();
  u.uKC.value[0].set(r * 1.6, g * 1.6, b * 1.6);
  if (!LITE.on && LITE.sun.value.lengthSq() > 0) { u.uKD.value[1].copy(LITE.sunD.value); u.uKC.value[1].copy(LITE.sun.value).multiplyScalar(0.7); } else u.uKC.value[1].set(0, 0, 0);
  u.uKC.value[2].set(0, 0, 0); u.uKC.value[3].set(0, 0, 0);
  u.uRimC.value.set(R.x * R.w, R.y * R.w, R.z * R.w);
  u.uBK.value.set(1, 0, 1, 0);
}
