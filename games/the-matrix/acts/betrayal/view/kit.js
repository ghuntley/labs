// Helpers shared by the area modules in view/areas/.
import { THREE, proto, beam } from './core.js';

export const grp = (...c) => { const g = new THREE.Group(); for (const o of c) g.add(o); return g; };

export function phone(K, kind, V) {
  const g = grp(proto(K, kind)), h = proto(K, 'k_handset'); h.position.set(0, 0.1, -0.05); g.add(h);
  let t = 0; const end = new THREE.Vector3();
  g.userData.update = (dt, d, p) => { t += dt; h.visible = p.state < 1.5 && !(kind === 'k_rotary' && p.state >= 1); const ring = kind !== 'k_rotary' && p.state > 0.5 && p.state < 1.5 && (t % 2.4) < 1; h.position.y = 0.1 + (ring ? Math.abs(Math.sin(t * 90)) * 0.006 : 0); h.rotation.z = ring ? Math.sin(t * 70) * 0.04 : 0;
    // Tie a lifted handset's cord back to its base.
    if (!h.visible && V?.figs) for (const f of V.figs.values()) { const o = f.held.handR; if (o?.id === 'handset' && o.obj && f.fig.root.position.distanceTo(g.position) < 2) o.obj.userData.cordEnd = end.set(p.pos[0], p.pos[1] + 0.05, p.pos[2]); }
  };
  return g;
}

// A light shaft: volumetric where the renderer can draw one, crossed cards otherwise.
// `o.card` is the strength of the cards where it differs from that of the volume.
export function shaft(S, a, b, w, h, color, k, { card = k, ...o } = {}) {
  if (!S.fb && S.q.vol > 0) return S.R.addVolume({ type: 'shaft', pos: a, target: b, size: [w, h], color, intensity: k * S.dim, ...o });
  if (o.side) w = h; return beam(S.root, a, b, w, w * 1.6, color, 0.12 * card * S.dim);
}
export const haze = (S, d) => (!S.fb && S.q.vol > 0 ? S.R.addVolume({ type: 'fog', ...d }) : null);
