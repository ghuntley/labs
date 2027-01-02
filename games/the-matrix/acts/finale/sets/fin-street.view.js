import { stage } from '../view/set.js';
import { halos } from '../view/kit.js';
import { crowd } from '../view/crowd.js';

export async function build(ctx) {
  const { R, root, q } = ctx, sun = [-0.5, 0.75, 0.45];
  const S = await stage(ctx, 'street', {
    env: { env: 0.4, hemi: 1.2, sky: 0xc4d8d0, ground: 0x44443c, fog: [0xaab8b0, 0.0045], sun: { dir: sun, color: 0xfff2dc, intensity: 2.8, at: [-5, 0, -40], r: 70 } },
    sky: { top: 0x7890a0, hor: 0xc4ccc4, sun, cloud: 0.75 }, halo: 0.15,
  });
  root.add(halos(S.M.data('bulbs').map(p => [...p, 0.9, [0.3, 0.22, 0.12]])));
  for (let i = 0; i < 4; i++) { const f = S.props['fruit' + i]; if (f) f.userData.fx = { surface: 'wood', chunks: 14 }; }
  const Y = 0.12;
  const C = crowd([
    { a: [7, Y, -30], b: [7, Y, -93], w: 2.0, n: 30 }, { a: [13, Y, -30], b: [13, Y, -93], w: 2.0, n: 30 },
    { a: [8.5, Y, -29], b: [11.5, Y, -36], w: 3, n: 8 }, { a: [8.5, Y, -77], b: [11.5, Y, -93], w: 4, n: 14 }, { a: [8, Y, -53], b: [12, Y, -56.5], w: 2, n: 5 },
    { a: [5.9, Y, -31], b: [5.9, Y, -92], w: 0.3, n: 14, still: true, yaw: -Math.PI / 2 }, { a: [14.1, Y, -31], b: [14.1, Y, -78], w: 0.3, n: 11, still: true, yaw: Math.PI / 2 },
    { a: [-90, Y, 8.6], b: [80, Y, 8.6], w: 1.2, n: 26 }, { a: [-90, Y, -10.5], b: [80, Y, -10.5], w: 1.5, n: 26 },
  ], { density: Math.max(0.3, q.crowd ?? 1), shadow: q.detail > 2 });
  root.add(C.object);
  const avoid = [];
  return S.view({
    update(dt, rdt, g, F) {
      avoid.length = 0; if (g.player) avoid.push(g.player.pos);
      for (const a of g.actors.values()) if (a.data.chaser) avoid.push(a.pos);
      C.panic = F.panic || 0; C.object.visible = !F.noCrowd; C.update(dt, avoid);
    },
  });
}
