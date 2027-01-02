// Measures the mouth of one of the new heads as weights move it: gap between the lips, width, how far the lips
// come forward and how much of the teeth shows. All in millimetres.
import { mod } from '../harness.mjs';
const { resolve, blend } = await mod('cast/look/rig.js');

export function gauge(H) {
  const R = H.rig, T = R.tmpl, n = R.n, w = new Float32Array(H.list.length), D = new Float32Array(n * 3);
  const pose = W => { resolve(H, W, null, w); blend(H, w, D, null); return D; };
  const jaw = pose({ jawOpen: 1 }).slice(), close = pose({ jawOpen: 1, mouthClose: 1 }).slice();
  const tongue = pose({ tongueUp: 1 }).slice(), smile = pose({ mouthSmileL: 1 }).slice();
  const skin = [...new Set(R.skin.src)], mouth = [...new Set(R.mouth.src)];
  const X = i => T[i * 3], Y = i => T[i * 3 + 1], Z = i => T[i * 3 + 2];
  // the seam of the lips: where sealing lifts the lower lip most
  let seam = skin[0], best = 0;
  for (const i of skin) { const v = close[i * 3 + 1] - jaw[i * 3 + 1]; if (Math.abs(X(i)) < 0.004 && v > best) { best = v; seam = i; } }
  const sy = Y(seam), sz = Z(seam);
  const near = skin.filter(i => Math.abs(X(i)) < 0.004 && Math.abs(Y(i) - sy) < 0.012 && Z(i) > sz - 0.012);
  const lower = near.filter(i => jaw[i * 3 + 1] < -0.025), upper = near.filter(i => jaw[i * 3 + 1] > -0.012 && Y(i) > sy - 0.004);
  let corner = skin[0]; best = 0;
  for (const i of skin) { const v = smile[i * 3] + smile[i * 3 + 1] * 0.5; if (Math.abs(Y(i) - sy) < 0.01 && v > best) { best = v; corner = i; } }
  const front = mouth.filter(i => Math.abs(X(i)) < 0.008 && Math.hypot(tongue[i * 3], tongue[i * 3 + 1], tongue[i * 3 + 2]) < 1e-5 && Z(i) > sz - 0.03);
  const up = front.filter(i => Math.abs(jaw[i * 3 + 1]) < 1e-4), dn = front.filter(i => jaw[i * 3 + 1] < -0.01);
  const tipU = up.reduce((a, i) => (Y(i) < Y(a) ? i : a), up[0]), tipD = dn.reduce((a, i) => (Y(i) > Y(a) ? i : a), dn[0]);
  const P = H.P, y = i => P[i * 3 + 1] + D[i * 3 + 1], z = i => P[i * 3 + 2] + D[i * 3 + 2], x = i => P[i * 3] + D[i * 3];
  pose({}); const x0 = x(corner), z0 = Math.max(...upper.map(z));
  const mm = v => +(v * 1000).toFixed(1);
  return W => {
    pose(W);
    const u = Math.min(...upper.map(y)), l = Math.max(...lower.map(y));
    return { gap: mm(u - l), wide: mm(2 * (x(corner) - x0)), fwd: mm(Math.max(...upper.map(z)) - z0),
      teeth: mm(Math.max(0, u - Math.max(l, y(tipU)))), under: mm(Math.max(0, Math.min(u, y(tipD)) - l)), bite: mm(y(tipU) - y(tipD)) };
  };
}
