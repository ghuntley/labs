// Bystanders and crowds.
import { dress } from '../cast.js';

// Bodies a scene's crowd needs loaded.
export const crowdBodies = (L, b) => L.crowd.map(c => dress(c.model, b).body);

export function makeCrowd(v, r) {
  const budget = Math.min(1, Math.max(0.3, v.R.q.density)), out = [];
  v.L.crowd.forEach((c, i) => {
    if (!c.keep && (i * 0.618) % 1 >= budget) return;
    const f = v.figure(c.model, { seed: r() * 10, shadow: !v.lite, crowd: true, ...(c.ghost ? { ghost: c.ghost, aura: 0x80c0ff } : {}) });
    if (f) out.push({ ...c, f, acc: 0 });
  });
  return out;
}
export function placeCrowd(v, dt, t) {
  const cam = v.R.cam.position, L = v.L;
  for (const e of v.crowd) {
    const d = Math.hypot(e.x - cam.x, e.z - cam.z); e.f.root.visible = d < 80 && d > 0.7; if (!e.f.root.visible) continue;
    e.acc += dt; if (e.acc < (d > 25 ? 0.1 : 0.04) && e.f.init) continue;
    e.f.root.position.set(e.x, e.y ?? L.ground(e.x, e.z), e.z); e.f.root.rotation.y = e.yaw;
    e.f.update(e.acc, { speed: 0, pose: e.pose, seat: e.seat, talk: e.talk && Math.sin(t * 0.7 + e.x) > 0, crowd: e }); e.acc = 0;
  }
}
