// Draws whatever bowling state the simulation keeps in g.state.lanes. Same hooks as a scene's graphics module.
import { THREE, lit, mesh } from '../app/kit.js';
import { LANE } from './lane.js';

export default function () {
  const live = {};
  const pinGeo = new THREE.LatheGeometry([[0, 0], [0.03, 0], [0.06, 0.11], [0.05, 0.18], [0.024, 0.26], [0.032, 0.33], [0.02, 0.375], [0, 0.381]].map(p => new THREE.Vector2(...p)), 12);
  const ballGeo = new THREE.SphereGeometry(LANE.ballR, 20, 14), white = lit('#f2eee6', { roughness: 0.25 });
  return {
    update(dt, S, g) {
      const L = g.state.lanes || {};
      for (const k in L) {
        const st = L[k]; let v = live[k];
        if (!v) {
          v = live[k] = { root: new THREE.Group(), pins: st.pins.map(() => mesh(pinGeo, white)), ball: mesh(ballGeo, lit(st.ball.color, { roughness: 0.15 })) };
          v.root.position.set(st.O.x, st.O.y, st.O.z); v.root.rotation.y = st.O.ry; v.root.add(v.ball, ...v.pins); S.add(v.root);
        }
        v.ball.visible = st.ball.on; v.ball.position.set(-st.ball.x, LANE.ballR, st.ball.d); v.ball.rotation.x = st.ball.d / LANE.ballR;
        st.pins.forEach((p, i) => { const m = v.pins[i]; m.visible = p.on; m.position.set(-p.x, p.down * 0.05, p.d + p.down * 0.3); m.rotation.set(p.down * 1.5, 0, (i % 2 ? 1 : -1) * p.down * 0.5); });
      }
      for (const k in live) if (!L[k]) { live[k].root.removeFromParent(); delete live[k]; }
    },
  };
}
