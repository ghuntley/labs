import { setup, done, placeAll } from '../art/stage.js';
import { sky, water, waterfall, range } from '../art/land.js';
import { plant, leaves } from '../art/flora.js';
import { standIn } from '../art/dress.js';
import { roadside, countryRoad, rainRoad, snowRoad } from '../art/roads.js';
import { ROADS, GORGE } from './arr-road.js';
import { smooth } from '../../../core/math.js';

async function falls(S, r) {
  placeAll(S.kit, S.root);
  const D = roadside(S, r, { seed: 586, clear: [[-190, -90, 40]] });
  const dry = (x, z) => D.H(x, z) > -1;
  await D.ground([{ set: 'grass', color: '#5e8a40', scale: 6 }, { set: 'dirt', color: '#9a8464', scale: 5 }, { set: 'rock', color: '#7a7a80', scale: 10 }],
    { road: (x, z, e) => (dry(x, z) ? 1 - smooth((e + 0.8) / 1.6) : 0), third: (x, z, y, ny, e) => (y < -1.5 || y > 25 ? 1 : e > 2 ? smooth((0.85 - ny) * 5) : 0) });
  const zc = (GORGE[0] + GORGE[1]) / 2, xc = r.X(zc);
  await water(S, { kind: 'river', pos: [xc + 60, -28, zc], size: [240, 70], depth: 4, flow: [3, 0], foam: 0.8 });
  for (const [dz, w, h] of [[-14, 14, 88], [4, 22, 92], [20, 10, 86]]) await waterfall(S, { pos: [xc - 36, -28, zc + dz], w, h, yaw: Math.PI / 2, lean: 0.08 });
  await waterfall(S, { pos: [xc - 12, -28, GORGE[0] + 6], w: 10, h: 28, yaw: 0, lean: 0.1 });
  S.volume({ kind: 'fog', pos: [xc - 20, -28, zc], size: [40, 14, 60], density: 1.2, color: '#e0ecf4' });
  await D.woods('pine', 120, 5, 60, [1, 1.6], { ok: dry });
  await D.woods('oak', 50, 5, 50, [1, 1.5], { ok: dry, side: 1 });
  await plant(S, 'fern', D.along(300, 0.5, 20, [1, 2], { ok: dry, low: 1 }));
  await plant(S, 'bush', D.along(50, 2, 20, [1, 1.8], { ok: dry }), { lo: true });
  S.kit = S.kits[1];
  D.props('mossrock', D.along(30, 2, 20, [0.7, 2], { ok: dry, sink: 0.4 }));
  D.cover('grass', { density: 0.4, max: 1500, mask: (x, z) => dry(x, z) && D.edge(x, z) > 0.5 && D.edge(x, z) < 20 });
  // ivy trailing from the parapets
  await leaves(S, ({ L, V3, lin, r: q }) => {
    for (let i = 0; i < S.n(40, 12); i++) {
      const z = q.range(GORGE[0], GORGE[1]), s = i % 2 ? 1 : -1, len = q.range(1, 4), x = r.X(z) + s * 6, y = r.Y(z) + 1;
      L.card(V3(x, y - len / 2, z), V3(0, 0, q.range(0.6, 1.2)), V3(0, len / 2, 0), 'willow', lin('#3e5a30', q.range(0.7, 1.1)), { n: V3(s, 0.3, 0).normalize(), w: (p, sy) => (sy < 0 ? 0.8 : 0) });
    }
  }, { shadow: false });
  range(S, { r: 550, depth: 300, h: 280, y: -40, center: [0, -150], color: '#6a7488', base: '#4a6a50', snow: '#f4f6ff', snowAt: 0.55, sharp: 1.7 });
}

export async function build(ctx) {
  const v = ctx.variant || 'country', S = await setup(ctx, v === 'falls' ? ['arr-road', 'wilds'] : 'wilds'), r = ROADS[v];
  await sky(S);
  if (v === 'country') await countryRoad(S, r, { seed: 539, clear: [[-240, -180, 22]] });
  if (v === 'rain') await rainRoad(S, r, { seed: 572 });
  if (v === 'snow') await snowRoad(S, r, { seed: 578, ledge: true });
  if (v === 'falls') await falls(S, r);
  await standIn(S);
  return done(S);
}
