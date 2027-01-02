// City lights swimming beyond the diner glass, and a key light for the night.
import { bag, rnd, glow, keyLight } from './common.js';

export default function (S, g) {
  const B = bag(S), lights = [];
  return {
    load() {
      if (g.sc.set !== 'diner') return;
      const cols = ['#ffb050', '#ff4030', '#60c0ff', '#ffe0a0', '#ff60a0', '#80ff90'];
      for (let i = 0; i < (S.v.q.mat > 1 ? 40 : 16); i++) {
        const s = B.add(glow(cols[i % cols.length], 0.8 + Math.random() * 1.6, 0.5 + Math.random() * 0.6));
        s.position.set(rnd(14), 0.6 + Math.random() * 3, 12 + Math.random() * 14); s.userData.v = i % 3 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 4); lights.push(s);
      }
    },
    update(dt) { for (const s of lights) { s.position.x += s.userData.v * dt; if (Math.abs(s.position.x) > 20) s.position.x *= -0.95; } },
    after() { keyLight(S, g); },
    dispose() { B.free(); },
  };
}
