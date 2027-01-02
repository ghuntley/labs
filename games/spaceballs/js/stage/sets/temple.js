// Yogurt's temple.
import * as THREE from '../../gfx/three.js';
import { built } from '../world.js';

export default built('temple', {}, (S, B) => {
  const night = B.variant === 'night';
  if (night) S.glow(3, 0.25, 0.5, 0.65, 1);
  // warm light spills out of the shop as the door rises
  const spill = B.light(9, 2.2, 1, 0xffc890, 0, 12, false, { pri: 0.5 });
  return {
    props: { gate: S.prop('gate', (dt, p, P) => { const k = p.st.open || 0; P.main.position.y = P.main.userData.rest.y + k * 4.3; spill.i = 14 * k; }) },
    reset() { spill.i = 0; },
  };
});

// The crockery Yogurt juggles in training.
let n = 0;
export function urn(V, p) {
  const S = V.B?.out?.built; if (!S) return null;
  const i = n++, o = S.loose(`urn${i % 2}`, { x: p.x, y: p.y + 0.5, z: p.z }, 1.6, [[1, 0.8, 0.65], [0.9, 0.75, 0.62], [0.8, 0.7, 0.6]][i % 3]);
  if (!o) return null;
  const root = new THREE.Group(); o.scale.setScalar(p.size?.[1] || 1); o.rotation.y = i * 1.7; root.add(o);
  return { root, update(dt) { o.rotation.y += dt * 0.6; }, dispose: o.userData.dispose };
}
