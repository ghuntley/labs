// Jerome's waiting room.
import { stage, swap } from './kit.js';
import { potionMat } from './mats.js';

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'reception', lamp: 0.9, lightK: 0.8 });
  const ic = S.props.intercom, glow = potionMat({ vc: false, color: '#ff70d0', glow: 0.2 });
  swap(ic, 'potion', glow);
  const lamp = S.light({ pos: [0.8, 1.5, -1.8], color: '#ff70d0', intensity: 0.01, range: 4 });
  ic.userData.update = (dt, d, p) => {
    const on = p.state > 0.5 ? 1 : 0, k = on * (0.7 + 0.3 * Math.sin(S.t * 18));
    glow.userData.K.value = 0.2 + k * 3; lamp.intensity = 0.01 + k * 5;
    ic.children.forEach(c => { c.position.x = on ? Math.sin(S.t * 60) * 0.006 : 0; });
  };
  S.onEnd(() => glow.dispose());
  return S.done({ cache: true });
}
