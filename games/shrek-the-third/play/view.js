// Gameplay presentation: telegraphs, trails, course gates. PLACEHOLDER.
import * as THREE from '../vendor/three.module.min.js';
import { spline, local, yawTo } from '../core/math.js';
import { DRAW } from './draw.js';
export async function createPlayView(V) {
  let marks = null, owner = null;
  const ring = new THREE.TorusGeometry(1.6, 0.15, 8, 24), good = new THREE.MeshBasicMaterial({ color: 0xffc830 }), bad = new THREE.MeshStandardMaterial({ color: 0x8a3020 }), rock = new THREE.DodecahedronGeometry(1.2);
  const clear = () => { marks?.removeFromParent(); marks = owner = null; };
  return {
    draw: DRAW, async preload() {}, event(e, g) {}, clear,
    update(g, dt) {
      const s = g.ui.activity;
      if (s !== owner) { clear(); if (s?.marks && s.pts) { owner = s; marks = new THREE.Group(); for (const m of s.marks) { const c = spline(s.pts, m.u), y = yawTo(c, spline(s.pts, m.u + 0.01)), o = new THREE.Mesh(m.bad ? rock : ring, m.bad ? bad : good); o.position.fromArray(local(c, y, m.x, m.y + 1.2, 0)); o.rotation.y = y; marks.add(o); } V.scene.add(marks); } }
      if (marks) s.marks.forEach((m, i) => { marks.children[i].visible = !m.done; });
      V.fx.shots?.(g.play?.shots, g);
    },
  };
}
