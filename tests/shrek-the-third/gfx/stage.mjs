// Helper for showcase scripts run by tools/shot.mjs --script.
// stage(C, { look, env, floor, build(ctx), run(g), cast }) builds a throwaway set in the page.
export async function stage(C, o = {}) {
  const { SETS } = await import('/games/shrek-the-third/core/registry.js');
  const id = 'showcase';
  SETS[id] = { id, look: o.look || 'day', ambience: 'none', bounds: o.bounds || [-60, -10, -60, 60, 80, 60], floor: o.floor === undefined ? 0 : o.floor, floorMat: o.floorMat || 'grass',
    terrain: o.terrain, water: o.water, marks: { start: [0, 0, 0, 0], center: [0, 0, 0, 0], ...(o.marks || {}) }, colliders: o.colliders || [], props: o.props || {}, emitters: o.emitters || [],
    env: o.env || {}, kit: o.kit || [], view: async () => ({ build: async ctx => (await o.build?.(ctx)) || {} }) };
  await C.stage({ set: id, cast: o.cast || [], props: o.kit || [], run: async g => { await o.run?.(g); } });
  return C.g;
}
export function cam(C, pos, look, fov = 50, extra = {}) { C.g.cam.shot({ pos, look, fov, aperture: 0, ...extra }); }
