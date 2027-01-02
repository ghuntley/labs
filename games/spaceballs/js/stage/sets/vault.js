// The self-destruct room.
import * as THREE from '../../gfx/three.js';
import { built, alarmed, ease } from '../world.js';
import { energy, columns, halo } from '../glow.js';

// gfx's own balance for this room steps aside once the set is marked fresh, so carry it here
export default built('vault', { look: { play: 0.7 }, lit: { meter: { key: 0.07 }, level: 0.95, lampSat: 0.5, shotLight: { play: 0.6 } } }, (S, B) => {
  const red = ease(5);
  const green = B.light(0, 2, 7.2, 0x30ff50, 0, 10, false, { pri: 0.5 });
  const bars = () => {
    const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
    const list = [], aura = [];
    for (let k = 0; k < 7; k++) { const x = -2.4 + k * 0.8, top = 1.25 + Math.sqrt(3.3 ** 2 - x * x) - 0.1; list.push([x, 0, top, 0, 0.09]); aura.push([x, 0, top, 0, 0.2]); }
    const a = new THREE.Mesh(columns(list), energy(0x10e020, 1.1)), b = new THREE.Mesh(columns(aura), energy(0x10ff20, 0.22));
    // columns hang from the arch and draw upward as the barrier opens
    for (const m of [a, b]) { m.renderOrder = 10; g.add(m); }
    return {
      root,
      update(dt, p) { const k = 1 - (p.st.open ?? 1); g.visible = k > 0.02; g.scale.y = Math.max(0.01, k); g.position.y = 4.4 * (1 - k); green.i = 10 * k; },
      dispose() { green.i = 0; for (const m of [a, b]) { m.geometry.dispose(); m.material.dispose(); } },
    };
  };
  let glowB = null;
  const button = S.prop('button', (dt, p, P, V) => {
    const on = p.st.on ? 1 : 0; P.main.position.z = P.main.userData.rest.z - on * 0.04;
    if (glowB) { glowB.visible = !!on; glowB.material.uniforms.uK.value = 1.2 + Math.sin(V.time * 10) * 0.6 * (V.opts?.flash ?? 1); }
  });
  return {
    props: {
      door: S.prop('door', (dt, p, P) => { const k = (p.st.open || 0) * 1.15; P.l.position.x = P.l.userData.rest.x - k; P.r.position.x = P.r.userData.rest.x + k; }),
      locker: S.prop('locker', (dt, p, P) => { P.dent.visible = !!p.st.dent; P.whole.visible = !p.st.dent; }),
      button: (V, p) => { const o = button(V, p); glowB = halo(0xff2010, 0.35); glowB.position.set(0, 0.14, 0); o.root.add(glowB); const d = o.dispose; o.dispose = () => { glowB.geometry.dispose(); glowB.material.dispose(); glowB = null; d(); }; return o; },
      bars,
    },
    reset() { red.reset(); green.i = 0; },
    update(dt, g) {
      const a = red(alarmed(g) || S.st(g, 'button').on ? 1 : 0, dt), fl = B.V.opts?.flash ?? 1, pulse = 1 - 0.3 * fl * (0.5 + 0.5 * Math.sin(S.t * 4.2));
      const k = 1 + (pulse * 1.5 - 1) * a;
      S.tint.setRGB(k, k * (1 - 0.93 * a), k * (1 - 0.96 * a));
      S.glow(1, 1 - 0.55 * a, 1, 1 - 0.9 * a, 1 - 0.95 * a); S.glow(2, 1 - 0.5 * a, 1, 1 - 0.8 * a, 1 - 0.9 * a);
      for (const l of S.lamps) l.color = a > 0.5 ? 0xff2010 : l.c0;
    },
  };
});
