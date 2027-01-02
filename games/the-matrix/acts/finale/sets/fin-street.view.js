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
  const o = { density: Math.min(0.85, Math.max(0.4, q.crowd ?? 1)), shadow: q.detail > 2, cast: ctx.V.cast };
  const M = crowd([
    { a: [6.8, Y, -30], b: [6.8, Y, -93], w: 1.6, n: 34 }, { a: [13.2, Y, -30], b: [13.2, Y, -93], w: 1.6, n: 34 },
    { a: [8.5, Y, -28], b: [11.5, Y, -38], w: 4, n: 12 }, { a: [8.5, Y, -75], b: [11.5, Y, -93], w: 5, n: 16 }, { a: [8, Y, -53], b: [12, Y, -56.5], w: 3, n: 8 },
    { a: [6.0, Y, -31], b: [6.0, Y, -92], w: 0.3, n: 18, still: true, yaw: -Math.PI / 2 }, { a: [14.0, Y, -31], b: [14.0, Y, -78], w: 0.3, n: 14, still: true, yaw: Math.PI / 2 },
  ], { ...o, kind: 'market' });
  const A = crowd([
    { a: [-70, Y, 8.6], b: [60, Y, 8.6], w: 1.0, n: 30 }, { a: [-40, Y, 10.6], b: [55, Y, 10.6], w: 1.2, n: 24 }, { a: [-70, Y, -10], b: [60, Y, -10], w: 2.4, n: 40 },
    { a: [-36, Y, 9.6], b: [-12, Y, 9.6], w: 2.6, n: 14 }, { a: [-14, Y, -9.6], b: [16, Y, -9.6], w: 2.6, n: 16 }, { a: [26, Y, 9.6], b: [50, Y, 9.6], w: 2.6, n: 12 },
    { a: [-14, 0.02, -6.5], b: [-14, 0.02, 6.5], w: 3.5, n: 14 }, { a: [30, 0.02, -6.5], b: [30, 0.02, 6.5], w: 3.5, n: 12 },
  ], { ...o, density: Math.min(0.85, Math.max(0.6, q.crowd ?? 1)), kind: 'city', seed: 8 });
  root.add(M.object, A.object);
  const avoid = [];
  return S.view({
    dispose() { M.dispose(); A.dispose(); },
    update(dt, rdt, g, F) {
      avoid.length = 0; if (g.player) avoid.push(g.player.pos);
      for (const a of g.actors.values()) if (a.data.chaser) avoid.push(a.pos);
      // only the crowd on this side of the passage is drawn
      const z = R.camera.position.z;
      M.object.visible = !F.noCrowd && (z < -14 || Math.abs(R.camera.position.x - 10) < 12); A.object.visible = !F.noCrowd && z > -24;
      for (const C of [M, A]) if (C.object.visible) { C.panic = F.panic || 0; C.clear = F.clear || null; C.update(dt, avoid); }
    },
  });
}
