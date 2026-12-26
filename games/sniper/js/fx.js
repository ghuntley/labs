import * as T from '../vendor/three-0.170.0.module.min.js';
import { glowTexture, mesh, sphere, v } from './kit.js';

// A bounded pool: muzzle fire, hanging smoke, sparks and short-lived tracers.
export function particles(scene) {
  const map = glowTexture(),
    lamp = new T.PointLight(0xffa13b, 0, 11);
  scene.add(lamp);
  const pool = Array.from({ length: 64 }, () => {
    const s = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, transparent: true }));
    scene.add(s);
    s.visible = false;
    return { s, vel: v(), life: 0 };
  });
  const traces = Array.from({ length: 9 }, () => {
    const s = mesh(scene, sphere, new T.MeshBasicMaterial({ color: 0xffc87c, transparent: true, depthWrite: false }));
    s.visible = false;
    return s;
  });
  let cursor = 0,
    next = 0;
  function puff(pos, vel, size, color, life, smoke = false) {
    const obj = pool[cursor++ % pool.length];
    obj.s.position.copy(pos);
    obj.s.material.color.set(color);
    obj.s.material.blending = smoke ? T.NormalBlending : T.AdditiveBlending;
    obj.s.material.rotation = Math.random() * 6;
    obj.vel.copy(vel);
    Object.assign(obj, { size, smoke, life, total: life });
  }
  function fire(pos, large = false) {
    lamp.position.copy(pos);
    lamp.intensity = large ? 230 : 24;
    puff(pos, v(), large ? 12 : 1.2, 0xffaa42, large ? 0.56 : 0.18);
    for (let i = 0; i < (large ? 38 : 7); i++) {
      const vel = v(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(large ? 7 : 0.88);
      puff(
        pos,
        vel,
        large ? 2.8 : 0.38,
        i % 2 ? 0xf37324 : large ? 0x39302b : 0xcdc8ba,
        (large ? 1.76 : 0.57) * (0.44 + Math.random()),
        i % 2 === 0
      );
    }
  }
  return {
    fire,
    tracer(a, b) {
      const s = traces[next++ % traces.length];
      s.visible = true;
      s.material.opacity = 1;
      const d = v().subVectors(b, a);
      s.position.copy(a).addScaledVector(d, 0.5);
      s.scale.set(0.018, 0.018, d.length() * 0.5);
      s.lookAt(b);
    },
    dust(pos) {
      for (let i = 0; i < 9; i++)
        puff(pos, v(Math.random() - 0.5, Math.random(), Math.random() - 0.5), 0.52, 0xbca887, 0.65, true);
    },
    update(dt, reducedMotion = false) {
      lamp.intensity = reducedMotion ? 0 : lamp.intensity * Math.exp(-dt * 16);
      for (const obj of pool) {
        obj.life -= dt;
        const s = obj.s;
        // Keep smoke, dust and tracer information, not the additive flare.
        s.visible = obj.life > 0 && (!reducedMotion || obj.smoke);
        if (!s.visible) continue;
        const k = obj.life / obj.total;
        s.position.addScaledVector(obj.vel, dt);
        s.scale.setScalar(obj.size * (2 - k));
        s.material.opacity = Math.min(1, k * (obj.smoke ? 0.72 : 1.8));
      }
      for (const s of traces)
        if (s.visible) {
          s.material.opacity -= dt * 6;
          s.visible = s.material.opacity > 0;
        }
    },
  };
}
