// Hunters in the dark forest.
// Methods mixed into View.
import * as THREE from '../../gfx/three.js';
import { own } from '../../gfx/props.js';
import { glowMat, cu } from '../../gfx/scenery.js';
import { craft } from '../../gfx/space.js';
import { T } from '../../tuning.js';

export const FOREST = {
  makeForest() {
    const m = this.g.m;
    const cone = () => own(new THREE.CircleGeometry(1, 24, -Math.PI / 2 - T.hunterConeRad, T.hunterConeRad * 2).rotateX(-Math.PI / 2), glowMat('void main(){ float r=length(vP.xz); gl_FragColor=vec4(uC*(1.-r)*(.5+.5*step(.5,fract(r*8.-uTime*.5)))*uA,1.); }', cu(0xff4020, 0.5)), this.root, 5);
    this.hunters = m.hunters.map(h => ({ h, o: craft(this, 'hunter', 1.1), c: cone() }));
    this.victims = [m.camper, m.prey].map(h => { const o = craft(this, 'hunter', 1.1); o.position.set(h.x, h.y, h.z); o.rotation.y = h.yaw; return { h, o }; });
  },
  forestUpdate(dt, t) {
    const g = this.g;
    for (const { h, o, c } of this.hunters) {
      o.position.set(h.x, h.y, h.z); o.rotation.y = h.yaw;
      c.position.set(h.x, h.y + 0.4, h.z); c.rotation.y = h.yaw; c.scale.setScalar(T.hunterSightM * 0.8); c.visible = !this.noMarks && g.phase === 'play'; c.material.uniforms.uA.value = 0.25 + h.alert * 0.6;
      const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      for (const s of [-0.045, 0.045]) this.glows.add(h.x + fx * 0.23 + fz * s, h.y + 1.835, h.z + fz * 0.23 - fx * s, 0.045 + h.alert * 0.16, 0xff3020, 3 + h.alert * 2);
    }
    for (const { h, o } of this.victims) o.visible = !h.gone;
    const mk = g.task('mark');
    if (!g.m.prey.gone) { const q = g.m.prey; this.glows.add(q.x, q.y + 2.6, q.z, 0.5 + mk.k * 2, mk.k > 0 ? 0xff4030 : 0x6080c0, 1 + mk.k * 3); if (mk.k > 0) this.beams.add(q.x, q.y, q.z, q.x, q.y + 60, q.z, 0.3 * mk.k, 0xff4030, 3); }
  },
};
