import { setup, done } from '../art/stage.js';
import { sky } from '../art/land.js';
import { standIn } from '../art/dress.js';
import { forestRoad, snowRoad, desertRoad } from '../art/roads.js';
import { ROADS } from './arr-ride.js';

export async function build(ctx) {
  const S = await setup(ctx, 'wilds'), v = S.variant || 'forest', r = ROADS[v];
  await sky(S);
  // Keep the stretch used by the side-on tracking shot open.
  if (v === 'forest') await forestRoad(S, r, { seed: 88, clear: [[-50, 20, 16]] });
  if (v === 'snow') await snowRoad(S, r, { seed: 91 });
  if (v === 'desert') await desertRoad(S, r, { seed: 95, clear: [[-130, -30, 24]] });
  await standIn(S);
  return done(S);
}
