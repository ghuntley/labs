// The king's study and the high window room.
import { setup, done, door, halos } from './base.js';
import { TOWER } from '../stages/tower.js';

export async function build(ctx) {
  const S = await setup(ctx, 'tower'), { R } = S;
  door(S, 'door', [['door_l', 1], ['door_r', -1]], 1.7);
  const H = [];
  const L = (p, c, i, r, o = {}, h = 0) => { S.light(p, c, i, r, o); if (h) H.push([...p, h, c]); };
  // study
  L([-3.6, 1.0, 13], '#ff8030', 14, 11, { flicker: 0.35, priority: 2 }, 1.4);
  L([0, 3.6, 12.5], '#ffb868', 16, 11, { flicker: 0.08 });
  L([-1.25, 1.5, 14.1], '#ffb060', 2.5, 4, { flicker: 0.2, priority: 2 }, 0.35);
  L([0.6, 2.6, 13.4], '#ffd0a0', 5, 6, { priority: 1.5, haze: 0 });
  // gallery
  L([0, 3.6, 3], '#ffb060', 10, 9, { flicker: 0.1 }, 0.8);
  L([1.5, 2.5, 1], '#ffb868', 4, 5, { flicker: 0.15 });
  // window room: cool dusk through the window, warm candles inside
  L([0.5, 3.2, -9.3], '#8a9ae8', 14, 10, { priority: 2, haze: 0.2 });
  L([3.8, 2.2, -5.5], '#ffa858', 14, 10, { flicker: 0.15, priority: 1.5 }, 0.8);
  L([-3.5, 2.6, -8], '#ffb070', 8, 8, { flicker: 0.12 });
  L([0, 2.4, -8.2], '#ffd8b8', 2.5, 5, { priority: 2.5, haze: 0 });
  // the revels below
  for (const x of [-18, 0, 18]) L([x, TOWER.drop + 9, -34], '#ffc088', 220, 40, { haze: 0.1 });
  for (let i = -9; i <= 9; i += 3) for (const z of [-45.5, -24.5]) H.push([i * 3, TOWER.drop + 5, z, 3, '#ffa850']);
  S.add(halos(R, H, { k: 0.3 }));
  S.decals([{ kind: 'scorch', pos: [-4.84, 1.2, 13], normal: [1, 0, 0], size: 1.6, opacity: 0.6 }, { kind: 'grime', pos: [0, 0, -2.8], size: 2.5, opacity: 0.4 }, { kind: 'cracks', pos: [4.99, 4.3, -7.5], normal: [-1, 0, 0], size: 1.5, opacity: 0.5 }]);
  return done(S);
}
