// Outside the Prison Ball.
import { built } from '../world.js';

export default built('yard', {}, (S, B) => {
  const spill = B.light(0, 2, 16.5, 0xffe4c8, 0, 12, false, { pri: 0.5 });
  return {
    props: {
      door: S.prop('door', (dt, p, P) => {
        const k = p.st.open || 0; P.l.position.x = P.l.userData.rest.x - k * 1.95; P.r.position.x = P.r.userData.rest.x + k * 1.95;
        spill.i = 10 * k; S.glow(3, 1, 1 - k, k, 0.1);
      }),
    },
    reset() { spill.i = 0; },
  };
});
