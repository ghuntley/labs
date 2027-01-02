// Pure helpers shared by the training chapters and their views.

const EMPTY = Object.freeze({});
// Beat-scoped channel of view parameters. Views read it every frame; it resets with each beat and set change.
export function ch(g, o) {
  if (!g.tv || g.tv.gen !== g.gen || g.tv.world !== g.world) g.tv = { gen: g.gen, world: g.world, v: {} };
  if (o) Object.assign(g.tv.v, o);
  return g.tv.v;
}
export const peek = g => (g?.tv && g.tv.gen === g.gen && g.tv.world === g.world ? g.tv.v : EMPTY);
