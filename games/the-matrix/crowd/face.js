// Life in a face: a resting expression, blinks, small shifts of the eyes and speech. Pure.
import { TUNE } from './tuning.js';

const h = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// lids, smile, brows, jaw for what someone is doing
const MOOD = {
  laugh: [0.25, 1, 0.3, 0.4], cheer: [0.1, 0.9, 0.6, 0.55], clap: [0.1, 0.6, 0.2, 0], wave: [0, 0.6, 0.4, 0.1], talk: [0, 0.25, 0.2, 0], listen: [0, 0.2, 0.1, 0],
  dance: [0.2, 0.3, 0, 0.1], dance2: [0.1, 0.5, 0.3, 0.2], flee: [-0.25, -0.8, 0.9, 0.55], cower: [0.5, -0.9, 0.6, 0.3], nervous: [-0.1, -0.5, 0.5, 0.1],
  lookup: [-0.15, 0, 0.6, 0.3], think: [0.15, -0.2, -0.5, 0], read: [0.2, 0, -0.2, 0], text: [0.25, 0, 0, 0], hurry: [0.05, -0.25, -0.4, 0], run: [0, -0.2, -0.2, 0.3],
  phone: [0, 0.1, 0.1, 0], dine: [0.05, 0.2, 0.1, 0],
};
const SPEAKS = new Set(['talk', 'phone', 'dine', 'cheer']);
const NONE = [0, 0, 0, 0];

/** A resting expression for one person. */
export function resting(r) {
  const u = r();
  return { lid: TUNE.lidRest + r.range(-0.06, 0.1), smile: u < 0.25 ? r.range(0.2, 0.55) : u < 0.45 ? r.range(-0.5, -0.15) : r.range(-0.1, 0.15), brow: r.range(-0.5, 0.4), lop: r.range(-0.35, 0.35), seed: r() * 100 };
}

/** Write lids, smile, brows, jaw and then eye yaw, pitch into out[at..]. With `dt`, moods ease in and out. */
export function express(out, at, F, t, clip, over, look, dt) {
  if (over === 'talk') clip = 'talk';
  const G = MOOD[over === 'phone' ? 'phone' : over === 'text' ? 'text' : clip] || NONE, s = F.seed;
  let M = G;
  if (dt !== undefined) {
    const C = F.now ||= [G[0], G[1], G[2], G[3], G === NONE ? 1 : 0.4], k = dt < 0 ? 1 : 1 - Math.exp(-TUNE.moodEaseHz * dt);
    for (let i = 0; i < 4; i++) C[i] += (G[i] - C[i]) * k;
    C[4] += ((G === NONE ? 1 : 0.4) - C[4]) * k; M = C;
  }
  // blink every few seconds
  const per = TUNE.blinkEverySec * (0.7 + 0.6 * h(s)), x = t / per + s, i = Math.floor(x), ph = (x - i) * per - h(i + s) * per * 0.5;
  const b = ph > 0 && ph < TUNE.blinkSec ? Math.sin(ph / TUNE.blinkSec * Math.PI) : 0;
  // eyes dart between points of interest
  const g = t / TUNE.saccadeSec + s * 3, j = Math.floor(g), f = Math.min(1, (g - j) * TUNE.saccadeSec / 0.06);
  const amp = look && look.w > 0.3 ? 0.3 : 1;
  const yaw = (h(j - 1 + s) + (h(j + s) - h(j - 1 + s)) * f - 0.5) * 0.5 * amp, pitch = (h(j + 6.3 + s) + (h(j + 7.3 + s) - h(j + 6.3 + s)) * f - 0.5) * 0.16 * amp + (G === MOOD.text || G === MOOD.read ? 0.15 : 0);
  let jaw = M[3], brow = F.brow + M[2];
  if (SPEAKS.has(clip) || over === 'phone') {
    const on = h(Math.floor(t / 2.3 + s)) < (clip === 'dine' ? 0.3 : 0.7) ? 1 : 0;
    jaw += on * Math.max(0, Math.sin(t * 13 + s) * 0.5 + Math.sin(t * 7.1 + s * 2) * 0.4) * 0.7;
    brow += on * 0.25 * Math.sin(t * 1.7 + s);
  }
  const rest = Math.min(0.8, F.lid + M[0] + Math.max(0, pitch) * 0.8);
  out[at] = rest + (1 - rest) * b;
  out[at + 1] = Math.max(-1, Math.min(1, F.smile * (M[4] ?? (M === NONE ? 1 : 0.4)) + M[1]));
  out[at + 2] = Math.max(-1, Math.min(1, brow));
  out[at + 3] = Math.min(1, jaw);
  out[at + 4] = yaw; out[at + 5] = pitch;
}
