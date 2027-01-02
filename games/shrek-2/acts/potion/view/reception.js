// Jerome's waiting room.
import { stage, swap } from './kit.js';
import { potionMat } from './mats.js';
import { ROOM } from '../stages/reception.js';
import { smooth } from '../../../core/math.js';

const { x: X, z0, z1, h: H } = ROOM;
const edge = (x, z) => Math.min(X - Math.abs(x), z - z0, z1 - z);
// The key gathers over the desk and falls off toward the corners and the ceiling.
const field = {
  box: [-X - 0.3, -0.3, z0 - 0.3, X + 0.3, H + 0.3, z1 + 0.3], cell: 0.5, gain: 1,
  key: (x, y, z) => (0.6 + 0.7 * (1 - smooth((Math.hypot(x, z + 1.6) - 1.8) / 4.5))) * (1 - 0.45 * smooth((y - 3.6) / 1.4)),
  amb: (x, y, z) => (0.72 + 0.28 * smooth(edge(x, z) / 2.5)) * (1 - 0.25 * smooth((y - 3.5) / 1.5)),
};

export async function build(ctx) {
  const S = await stage(ctx, { kit: 'reception', lamp: 0.8, lightK: 0.8, field, mats: { potion: { glow: 0.5, glass: true } } });
  const ic = S.props.intercom, glow = potionMat({ vc: false, color: '#ff70d0', glow: 0.2 });
  swap(ic, 'potion', glow);
  const [ix, , iz] = ctx.def.props.intercom.pos;
  const lamp = S.light({ pos: [ix, 1.5, iz], color: '#ff70d0', intensity: 0.01, range: 4 });
  ic.userData.update = (dt, d, p) => {
    const on = p.state > 0.5 ? 1 : 0, k = on * (0.7 + 0.3 * Math.sin(S.t * 18));
    glow.userData.K.value = 0.2 + k * 3; lamp.intensity = 0.01 + k * 5;
    ic.children.forEach(c => { c.position.x = on ? Math.sin(S.t * 60) * 0.006 : 0; });
  };
  S.onEnd(() => glow.dispose());
  return S.done({ cache: true });
}
