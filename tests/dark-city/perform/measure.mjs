// Measures how bodies meet the surfaces around them. Runs in Node and in the browser.
import * as THREE from '../../../games/dark-city/js/vendor/three.js';

const V = () => new THREE.Vector3();
const r2 = v => (v == null || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);

// Queries in the frame of a figure's root, in metres.
export function frameOf(f, patch) {
  f.root.updateWorldMatrix(true, false);
  const e = f.root.matrixWorld.elements, ox = e[12], oy = e[13], oz = e[14], yaw = Math.atan2(e[8], e[10]), c = Math.cos(yaw), s = Math.sin(yaw);
  const W = (x, z) => [ox + x * c + z * s, oz - x * s + z * c];
  const L = p => { const dx = p.x - ox, dz = p.z - oz; return [dx * c - dz * s, p.y - oy, dx * s + dz * c]; };
  return {
    W, L, oy,
    // height of the surface under (x, z)
    down(x, z, top, bot) { const [wx, wz] = W(x, z), y = patch.down(wx, wz, oy + top, oy + bot); return y == null ? null : y - oy; },
    // distance along a level ray
    along(x, y, z, dx, dz, max) { const [wx, wz] = W(x, z), h = patch.ray(wx, oy + y, wz, dx * c + dz * s, 0, -dx * s + dz * c, max); return h ? h.t : null; },
    bone(n) { return L(f.bone(n, V())); },
  };
}

// The lowest point of some parts of the body, in the root's frame.
export function lowest(f, F, parts) {
  const P = f.proxy; if (P?.lowest) { P.space = 'world'; const l = P.lowest(parts); if (l) return F.L(l.point); }
  const h = F.bone('hips'); return [h[0], h[1] - 0.105, h[2]];
}

// Gaps (positive) and penetration (negative) in metres for one posed figure.
export function measure(f, patch) {
  const F = frameOf(f, patch), c = f.cur, out = {};
  const hip = F.bone('hips');
  if (c?.seat) {
    const seat = lowest(f, F, ['pelvis']);
    const hs = [[0, 0], [0.07, 0], [-0.07, 0], [0, 0.07], [0, -0.07]].map(([x, z]) => F.down(hip[0] + x, hip[2] + z, hip[1] + 0.3, 0.1)).filter(v => v != null).sort((a, b) => a - b);
    out.seatH = hs.length >= 2 ? r2(hs[hs.length >> 1]) : null;
    out.seat = out.seatH == null ? null : r2(seat[1] - out.seatH);
    const back = F.along(hip[0], hip[1] + 0.3, hip[2], 0, -1, 0.8); out.back = r2(back);
    const front = F.along(hip[0], hip[1] + 0.15, hip[2], 0, 1, 1.0); out.front = r2(front);
  } else if (c?.lie || f.curName === 'sitGround' || f.curName === 'recline' || f.curName === 'sitBath') {
    const low = lowest(f, F, ['pelvis', 'belly', 'chest']);
    const g = F.down(hip[0], hip[2], hip[1] + 0.4, -0.8); out.ground = r2(g); out.rest = g == null ? null : r2(low[1] - g);
  }
  // feet
  if (!c?.lie && !c?.air) {
    const ank = f.rest[f.B.footL].y * f.scale;
    out.feet = ['L', 'R'].map(sd => { const p = F.bone('foot' + sd), g = F.down(p[0], p[2], p[1] + 0.35, -0.8); return g == null ? null : r2(p[1] - ank - g); });
  }
  // hands over whatever lies beneath them
  out.hands = ['L', 'R'].map(sd => { const p = F.bone('hand' + sd), g = F.down(p[0], p[2], p[1] + 0.25, p[1] - 0.5); return g == null ? null : r2(p[1] - g); });
  // the nearest surface ahead at each height
  out.ahead = [0.6, 0.8, 1.0, 1.2, 1.4].map(d => r2(F.down(0, d * 0.5, 1.5, 0.3)));
  return out;
}
