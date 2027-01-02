import { setup, box, cyl, ball, light, look } from './surface-lib.js';
export default async (engine, P) => {
  const S = await setup(engine, P);
  const id = P.get('id') || 'brick_red';
  await S.load([id, 'cobble_grey']);
  await light(engine, { hdri: 'kloofendal_48d_partly_cloudy_puresky', sun: [-0.6, 0.45, 0.5] });
  const o = P.has('flat') ? { relief: 0 } : {};
  const add = (g, i, ov = o) => { const m = S.mesh(g, i, ov); engine.scene.add(m); return m; };
  add(box(-6, -0.2, -6, 6, 0, 6), 'cobble_grey');
  add(box(-1, 0, -1, 0.5, 1.2, 0.5), id);
  add(cyl(0.3, 1.6, 1.3, 0, 0, 48, S.info(id).sizeM), id);
  add(ball(0.35, -0.2, 1.55, -0.2, S.info(id).sizeM), id);
  if (P.has('dbg')) S.set({ debug: +P.get('dbg') });
  look(engine, [1.6, 1.3, 3.2], [0.4, 0.8, 0]);
  await S.settle();
  return { shot(n) { if (n==='d') look(engine,[1.0,1.35,1.1],[0.5,1.1,0.5],40); if (n==='e') look(engine,[0.9,1.0,2.5],[0.3,1.0,0.5],40); if (n === 'b') look(engine, [1.2, 0.9, 1.3], [0.5, 0.9, 0.5]); if (n === 'c') look(engine, [2.2, 1.0, 1.2], [1.3, 1.0, 0]); } };
};
