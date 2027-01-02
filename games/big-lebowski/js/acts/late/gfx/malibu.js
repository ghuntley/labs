// A shattering mug, passing traffic and wiggling toes.
import { bag, Debris, keyLight } from './common.js';

export default function (S, g) {
  const B = bag(S); let bits = null, traffic = [];
  return {
    load() {
      if (g.sc.id === 'chief') { bits = new Debris(S, 30, '#2a2a30', 0.02); B.add(bits.mesh); }
      if (g.sc.id === 'roadside') traffic = ['sedan', 'car2', 'sedan2'].map((m, i) => ({ c: B.add(S.kit.carMesh(m, true)), x: 200 - i * 150, z: i % 2 ? -5.6 : -2, v: 18 + i * 3 }));
    },
    cue(name, p) { if (name === 'shatter') bits?.burst(p, 24, { speed: 1.5, up: 1.5, life: 8 }); },
    update(dt) {
      bits?.update(dt);
      for (const t of traffic) { t.x -= t.v * dt; if (t.x < -240) t.x = 240; t.c.position.set(t.x, 0, t.z); t.c.rotation.y = -Math.PI / 2; }
      const f = S.obj('feet'); if (f) { f.rotation.z = Math.sin(g.time * 5) * 0.08; f.scale.set(1 + Math.sin(g.time * 7) * 0.02, 1 + Math.sin(g.time * 9) * 0.06, 1); }
    },
    after() { keyLight(S, g); },
    dispose() { B.free(); },
  };
}
