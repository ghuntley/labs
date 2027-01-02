import { stage } from '../view/set.js';
import { sunfall } from '../view/beams.js';
import { halos } from '../view/kit.js';
import { crowd, crowdLod } from '../view/crowd.js';
import { viewer, scatter, trimFigures } from '../view/lod.js';

// The set is three spaces joined by covered passages: the avenue (z > -12), the market (z < -26)
// and the yard (x > 25). Each is drawn only while it can be seen.
const where = (x, z) => (z > -12 ? 'ave' : z > -26 ? 'gate' : x < 17 ? 'mkt' : x < 25 ? 'side' : 'yard');

// Does any sight line from (c, o) cross both openings of a passage? Openings span [a0, a1] across
// the passage at depths d0 and d1 along it; c is across, o along.
function through(c, o, a0, a1, d0, d1) {
  const s = Math.sign(d1 - d0), t0 = (d0 - o) * s, t1 = (d1 - o) * s;
  if (t0 < 0.5) return true;
  const lo = Math.max((a0 - c) / t0, (a0 - c) / t1), hi = Math.min((a1 - c) / t0, (a1 - c) / t1);
  return lo < hi;
}

export async function build(ctx) {
  const { R, root, q } = ctx, sun = [-0.5, 0.75, 0.45];
  const S = await stage(ctx, 'street', {
    env: { env: 0.4, hemi: 1.2, sky: 0xc4d8d0, ground: 0x44443c, fog: [0xaab8b0, 0.0045], sun: { dir: sun, color: 0xfff2dc, intensity: 2.8, at: [-5, 0, -40], r: 70 } },
    sky: { top: 0x7890a0, hor: 0xc4ccc4, sun, cloud: 0.75 }, halo: 0.15,
  });
  // Sunlight falling through the gaps between the canopies over the market and into the mouth of the passage.
  const sunDir = ctx.def.env.sun.dir;
  for (const [z, l] of [[-44.2, 4], [-54.7, 4.5], [-65.7, 4.5], [-80, 6]]) { const pos = [8.5, 6.2, z]; S.beams.add({ pos, target: sunfall(pos, sunDir), size: [6, l], spread: 1.1, color: 0xfff0d8, intensity: 2, density: 0.12, soft: 0.7, falloff: 0.7, noise: 0.7, noiseScale: 0.6, aniso: 0.35, near: 40, card: 0 }); }
  S.beams.add({ pos: [10, 2.2, -26], target: [10, 0.6, -19], size: [5.5, 3.6], spread: 1.1, color: 0xf0f0e0, intensity: 0.6, density: 0.12, soft: 0.7, near: 30, card: 0 });
  // lamps in the passages and over the door in the yard
  for (const [x, y, z] of [[10, 4.1, -19], [21, 3.1, -84]]) S.beams.add({ type: 'cone', pos: [x, y, z], target: [x, 0, z], r0: 0.5, radius: 1.8, color: 0xe0f0e8, intensity: 2, soft: 0.85, near: 20, card: 0 });
  S.beams.add({ type: 'cone', pos: [31.7, 3.0, -78], target: [31.0, 0, -78], r0: 0.1, radius: 1.4, color: 0xffd8a0, intensity: 3, soft: 0.8, near: 20, card: 0 });
  const bulbs = halos(S.M.data('bulbs').map(p => [...p, 0.9, [0.3, 0.22, 0.12]])); root.add(bulbs);
  for (let i = 0; i < 4; i++) { const f = S.props['fruit' + i]; if (f) f.userData.fx = { surface: 'wood', chunks: 14 }; }

  // Shadow casters stay on everywhere, since buildings in one space shade the next.
  const zone = n => [S.M.node('zone_' + n)].filter(Boolean);
  const Z = { ave: zone('ave'), mkt: [...zone('mkt'), bulbs], yard: zone('yard') };
  const V = viewer(R.camera), near = [8, 12, 16, 20, 26][q.detail] ?? 14;
  const stalls = [0, 1, 2].filter(i => S.M.inst['stall' + i]).map(i => scatter(S.M.inst['stall' + i], S.M.inst[`stall${i}_far`], { near, r: 2.4 }));
  const trim = trimFigures(ctx.V, q);

  const Y = 0.12;
  const o = { density: Math.min(0.85, Math.max(0.4, q.crowd ?? 1)), shadow: q.detail > 2, cast: ctx.V.cast, cam: R.camera, lod: crowdLod(q) };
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
  const avoid = [], on = { ave: true, gate: true, mkt: true, side: true, yard: true };
  const sees = p => on[where(p[0], p[2])];
  return S.view({
    dispose() { M.dispose(); A.dispose(); },
    update(dt, rdt, g, F) {
      avoid.length = 0; if (g.player) avoid.push(g.player.pos);
      for (const a of g.actors.values()) if (a.data.chaser) avoid.push(a.pos);
      V.update();
      const { x, y, z } = R.camera.position, at = where(x, z), high = y > 10;
      // generous margins keep the openings' edges covered
      const gate = at === 'gate' || (at === 'ave' ? through(x, z, 6, 14, -12, -26) && V.sees(10, 2, -12, 6) : at === 'mkt' && through(x, z, 6, 14, -26, -12) && V.sees(10, 2, -26, 6));
      const side = at === 'side' || (at === 'mkt' ? through(z, x, -87, -81, 17, 25) && V.sees(17, 1.6, -84, 5) : at === 'yard' && through(z, x, -87, -81, 25, 17) && V.sees(25, 1.6, -84, 5));
      on.ave = high || at === 'ave' || gate; on.mkt = high || at === 'mkt' || gate || side; on.yard = high || at === 'yard' || side;
      on.gate = on.ave || on.mkt; on.side = on.mkt || on.yard;
      for (const k in Z) for (const n of Z[k]) n.visible = on[k];
      for (const s of stalls) s.update(V, on.mkt);
      trim(g, sees);
      M.object.visible = !F.noCrowd && on.mkt; A.object.visible = !F.noCrowd && on.ave;
      for (const C of [M, A]) if (C.object.visible) { C.panic = F.panic || 0; C.clear = F.clear || null; C.update(dt, avoid); }
    },
  });
}
