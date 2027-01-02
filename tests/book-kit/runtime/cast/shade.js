// Backend-neutral parts of character shading: the scattering table, per-face light metering and state packing.
import * as THREE from '../three.js';
import { evalSH, luminance, makeSample } from '../core/lighting.js';
import { clamp } from '../core/util.js';
import { T } from './tuning.js';

// Pre-integrated diffuse response of skin (Penner). x: N.L from -1 to 1, y: curvature from flat to tight.
export const LUT_W = 64, LUT_H = 32;
export function scatterTable(strength = 1) {
  // six-gaussian fit of measured skin diffusion (d'Eon and Luebke), variances in mm^2
  // widened, with a share of the broad lobes lent to green and blue, as real-time skin usually needs to read at all
  const G = [[0.0064, 0.233, 0.455, 0.649], [0.0484, 0.1, 0.336, 0.344], [0.187, 0.118, 0.198, 0], [0.567, 0.113, 0.007, 0.007], [1.99, 0.358, 0.004, 0.004], [7.41, 0.078, 0, 0]]
    .map(([v, r, g, b]) => [v * 4, r, g * 0.65 + r * 0.35, b * 0.8 + r * 0.2]);
  // the profile integrated across the ring, so each gaussian keeps its share
  const prof = (r, c) => { let s = 0; for (const g of G) { const v = g[0] * strength * strength; s += g[c + 1] * Math.exp(-r * r / (2 * v)) / Math.sqrt(2 * Math.PI * v); } return s; };
  const out = new Uint8Array(LUT_W * LUT_H * 4), N = 48;
  for (let j = 0; j < LUT_H; j++) {
    const curv = (j + 0.5) / LUT_H, R = 1 / (0.03 + curv * 0.15);   // radius in mm, 33 down to 5.5
    const w = [];
    for (let i = -N; i <= N; i++) { const a = i / N * Math.PI, d = 2 * R * Math.sin(Math.abs(a) / 2); w.push([a, prof(d, 0), prof(d, 1), prof(d, 2)]); }
    // keep most of the level where light falls straight on, or lit skin turns green
    const peak = [0, 1, 2].map(c => { let s = 0, t = 0; for (const e of w) { s += Math.max(0, Math.cos(e[0])) * e[c + 1]; t += e[c + 1]; } return 1 + (s / t - 1) * 0.8; });
    for (let i = 0; i < LUT_W; i++) {
      const th = Math.acos(clamp((i + 0.5) / LUT_W * 2 - 1, -1, 1));
      for (let c = 0; c < 3; c++) {
        let s = 0, t = 0; for (const e of w) { s += Math.max(0, Math.cos(th + e[0])) * e[c + 1]; t += e[c + 1]; }
        out[(j * LUT_W + i) * 4 + c] = Math.round(clamp(s / t / peak[c]) * 255);
      }
      out[(j * LUT_W + i) * 4 + 3] = 255;
    }
  }
  return out;
}

export const STATE_SLOTS = { wet: [0, 0], sweat: [0, 1], dirt: [0, 2], frost: [0, 3], pallor: [1, 0], flush: [1, 1], hologram: [1, 2], dissolve: [1, 3], flash: [2, 0], fade: [2, 1], glow: [3, 0], shimmer: [3, 1], tint: [3, 2], eyeTint: [3, 3], eyeGlow: [4, 0], pupil: [4, 1], bruise: [4, 2], mono: [4, 3], glitch: [5, 0] };

const _f = new THREE.Vector3(), _c = new THREE.Vector3(), _k = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = [0, 0, 0];

export const makeMeter = () => ({ gain: 1, level: 1, amb: [0.3, 0.3, 0.3], total: [1, 1, 1], key: new THREE.Vector3(0, 1, 0), keyCol: [0, 0, 0], fillDir: new THREE.Vector3(0, 0, 1), fill: [0, 0, 0], rim: [0, 0, 0], sample: makeSample(), fresh: true });

// Measures the light on one face. `pos` is the centre of the head, `fwd` where the face points.
// look: the engine's { rim, fill } for characters, or null.
export function meter(m, engine, sample, pos, fwd, tone, dt, look) {
  const env = engine.env, cam = engine.camera;
  cam.getWorldPosition(_c).sub(pos).normalize();
  _f.copy(fwd).lerp(_c, 0.4).addScaledVector(fwd, 0.01).normalize();
  evalSH(sample.sh, _f.x, _f.y, _f.z, _e);
  const tot = [_e[0], _e[1], _e[2]]; let best = 0; _k.set(0, 0, 0); const kc = [0, 0, 0];
  const add = (x, y, z, r, g, b) => {
    const t = clamp((x * _f.x + y * _f.y + z * _f.z) * 0.5 + 0.5), w = 0.03 + 0.77 * t * t * (1.4 - 0.4 * t);
    tot[0] += r * w; tot[1] += g * w; tot[2] += b * w;
    const l = luminance(r, g, b); if (l > best) { best = l; _k.set(x, y, z); kc[0] = r; kc[1] = g; kc[2] = b; }
  };
  const si = (env.sunIntensity || 0) * (sample.sun ?? 1);
  if (si > 0) add(env.sunDir.x, env.sunDir.y, env.sunDir.z, env.sunColor.r * si, env.sunColor.g * si, env.sunColor.b * si);
  for (const k of sample.keys || []) { const d = k.dir; if (d.isVector3) add(d.x, d.y, d.z, ...k.col); else add(d[0], d[1], d[2], k.col[0], k.col[1], k.col[2]); }
  if (best <= 0) _k.set(luminance(sample.sh[3], sample.sh[4], sample.sh[5]), luminance(sample.sh[6], sample.sh[7], sample.sh[8]) + 0.01, luminance(sample.sh[9], sample.sh[10], sample.sh[11]));
  if (_k.lengthSq() < 1e-10) _k.set(0, 1, 0); _k.normalize();

  const ex = env.exposureNow || engine.impl?.exposure || 1, level = luminance(tot[0], tot[1], tot[2]);
  const on = look ? 1 : 0, strength = T.meterStrength * (look ? clamp((look.limit ?? 1)) : T.meterHost);
  // one gentle gain for the whole face; deeper skin is given a little more, as on a film set
  const x = Math.max(level * ex, 1e-4) / T.meterTarget;
  const even = clamp(Math.pow(0.3 / Math.max(tone, 0.03), T.meterEven), 0.95, 1.35);
  const gain = 1 + (clamp(Math.pow(x, -strength), T.meterMinGain, T.meterMaxGain) * (1 + (even - 1) * Math.min(1, strength * 2)) - 1) * (strength > 0 ? 1 : 0);
  const k = m.fresh || engine.fixedStep ? 1 : 1 - Math.exp(-T.lightBlendPerS * dt); m.fresh = false;
  m.gain += (gain - m.gain) * k; m.level += (level - m.level) * k;
  for (let i = 0; i < 3; i++) { m.amb[i] += (_e[i] - m.amb[i]) * k; m.total[i] += (tot[i] - m.total[i]) * k; m.keyCol[i] = kc[i]; }
  m.key.copy(_k);
  // soft fill from beside the camera, in the colour of the light already there, only as strong as needed
  cam.getWorldQuaternion(_q); m.fillDir.set(-0.45, 0.4, 0.8).normalize().applyQuaternion(_q);
  const need = clamp(1.3 - x, 0.25, 1.2), fl = (look ? look.fill / 0.15 : T.meterHost) * T.fill * need;
  const base = Math.max(level, 0.25 / ex), inv = 1 / Math.max(level, 1e-4);
  for (let i = 0; i < 3; i++) m.fill[i] = base * fl * (0.4 + 0.6 * clamp(tot[i] * inv, 0, 3));
  const rl = (look ? look.rim / 0.3 : T.meterHost) * T.rim;
  _d.copy(_f).negate(); const back = evalSH(sample.sh, _d.x, _d.y + 0.3, _d.z, [0, 0, 0]);
  for (let i = 0; i < 3; i++) m.rim[i] = Math.min((sample.rim ? sample.rim[i] : back[i] * rl), T.rimCap * Math.max(level, 0.3 / ex) * 2) * (on || T.meterHost ? 1 : 0);
  return m;
}
