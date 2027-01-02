// Surface test yard: brick corner, cobbles, worn steel pillar, wet floor, panelled sci-fi wall.
// ?mode=plain  plain normal mapping (no relief, ageing or anti-tiling)    ?mode=nopom  relief off only
// ?shot=wide|corner|cobbles|pillar|wet|scifi|curve
import * as THREE from '../runtime/three.js';
import { setup, box, cyl, merge, prism, rect, ibeam, light, mirror, look } from './surface-lib.js';

export const SHOTS = {
  wide:    [[3.6, 1.6, 5.4], [0.0, 1.0, -0.8], 55],
  corner:  [[-1.6, 1.3, 0.48], [-0.1, 1.16, -0.1], 50],
  cobbles: [[-2.2, 0.45, 3.8], [-2.9, 0.05, 1.0], 50],
  pillar:  [[2.45, 1.3, 2.25], [1.6, 0.95, 1.3], 45],
  wet:     [[4.4, 0.7, 3.8], [2.8, 0.2, -1.4], 50],
  scifi:   [[1.3, 1.45, -1.45], [4.6, 1.2, -2.8], 55],
  curve:   [[-2.45, 1.1, 3.0], [-3.25, 0.95, 1.5], 45],
};

export default async (engine, P) => {
  const S = await setup(engine, P);
  const mode = P.get('mode') || 'full';
  const ids = ['brick_red', 'cobble_grey', 'metal_painted', 'concrete_floor', 'scifi_wall', 'concrete_worn', 'metal_steel', 'hull_panel', 'concrete_wall'];
  await S.load(ids);
  const mod = mode === 'plain' ? { relief: 0, wear: 0, dirt: 0, dust: 0, streak: 0, imperfect: 0, macro: 0, tiling: 'none', bevel: 0 } : mode === 'nopom' ? { relief: 0 } : {};
  const root = new THREE.Group(); engine.scene.add(root);
  const extra = P.has('o') ? JSON.parse(P.get('o')) : {};
  const add = (g, id, o = {}, po) => { const m = S.mesh(g, id, { ...o, ...mod, ...extra }, po); root.add(m); return m; };

  await light(engine, { hdri: P.get('hdri') || 'qwantani_late_afternoon_puresky', sun: [0.62, 0.5, 0.6], intensity: 4.0, color: [1, 0.9, 0.78], sky: 0.85, exposure: 1.0, range: 11 });

  // ground: cobbles on the left, wet concrete yard on the right
  const cob = add(box(-14, -0.3, -12, 0.9, 0, 12), 'cobble_grey', { dirt: 0.35 });
  const wet = add(box(0.9, -0.3, -12, 16, 0, 12), P.get('floor') || 'concrete_floor', { wet: +(P.get('wet') || 0.72), dirt: 0.3, rain: P.has('rain') ? 1 : 0 });
  cob.castShadow = wet.castShadow = false;

  // brick building corner with a low wall running off it under a stone coping
  const brick = { wear: 0.45, dirt: 0.5 };
  const trim = { recolor: [0.3, 0.28, 0.24], wear: 0.6, dirt: 0.5, macro: 0.8 };
  add(prism(rect(-8, -7, 0, 0), -0.6, 5.4, { u0: 0.06 }), 'brick_red', brick);
  add(prism(rect(-8.05, -7.05, 0.05, 0.05), 3.3, 3.45), 'concrete_wall', trim);
  add(prism(rect(-5.6, 2.4, -5.1, 4.6), -0.6, 1.05, { u0: 1.1 }), 'brick_red', brick);
  add(prism(rect(-5.64, 2.36, -5.06, 4.64), 1.05, 1.12), 'concrete_wall', trim);
  // round brick pier, for curved silhouettes
  add(cyl(0.4, 2.0, -3.3, -0.6, 1.5, 64, 2.7), 'brick_red', brick);   // two repeats round the pier
  add(cyl(0.44, 0.08, -3.3, 1.4, 1.5, 64), 'concrete_wall', trim);

  // worn painted steel: an I-beam on a base plate with collars, and a pipe beside it
  const paint = { recolor: [0.06, 0.11, 0.105], wear: 0.7, dirt: 0.5, dust: 0.4 };
  add(prism(ibeam(1.6, 1.3, 0.3, 0.3, 0.03, 0.035), 0.03, 3.6), 'metal_painted', paint);
  add(merge([prism(rect(1.36, 1.06, 1.84, 1.54, 0.03), 0, 0.03), prism(rect(1.43, 1.13, 1.77, 1.47, 0.015), 0.85, 0.97), prism(rect(1.43, 1.13, 1.77, 1.47, 0.015), 2.3, 2.36)]), 'metal_painted', paint);
  const bolts = [];
  for (const [x, z] of [[1.41, 1.11], [1.79, 1.11], [1.41, 1.49], [1.79, 1.49]]) bolts.push(cyl(0.018, 0.03, x, 0.03, z, 6));
  for (const x of [1.5, 1.7]) { const b = cyl(0.014, 0.02, 0, 0, 0, 6); b.rotateX(Math.PI / 2); b.translate(x, 0.91, 1.47); bolts.push(b); }
  add(merge(bolts), 'metal_steel', { wear: 0.5, dirt: 0.5 });
  add(merge([cyl(0.08, 3.2, 2.3, 0, 0.8, 40), cyl(0.11, 0.05, 2.3, 0.6, 0.8, 40), cyl(0.11, 0.05, 2.3, 1.9, 0.8, 40)]), 'metal_painted', { recolor: [0.26, 0.12, 0.025], wear: 0.7, dirt: 0.5 });

  // sci-fi block
  const sci = { wear: 0.4, dirt: 0.35 };
  add(prism(rect(1.0, -7, 10.6, -2.8), 0, 2.4), 'scifi_wall', sci);
  add(prism(rect(0.9, -7.1, 10.7, -2.7), 2.4, 4.4), 'hull_panel', { wear: 0.4 });
  add(prism(rect(5.2, -1.6, 6.4, -0.6), 0, 1.0), 'hull_panel', { wear: 0.5, dirt: 0.4, scale: 0.6 });
  add(prism(rect(3.6, -2.8, 4.1, -2.3), 0, 0.6), 'concrete_wall', { wear: 0.5, dirt: 0.4 });
  // enclosing walls so the yard does not end in empty sky
  add(prism(rect(15, -12, 15.6, 12), 0, 3.2), 'concrete_wall', { dirt: 0.5 });
  add(prism(rect(-14, -7.6, 16, -7), 0, 6), 'concrete_worn', { dirt: 0.5 });

  if (P.has('dbg')) S.set({ debug: +P.get('dbg') });
  if (P.has('g')) S.set(JSON.parse(P.get('g')));
  const refl = mirror(engine, S, [cob, wet]);
  await S.settle();
  // a shot may carry live edits for look development: name@{"g":{globals},"o":{overrides},"id":"brick_red"}
  const shot = n => {
    const [v, ed] = n.split('@');
    if (ed) {
      const { g, o, id } = JSON.parse(ed);
      if (g) S.set(g);
      if (o) for (const m of root.children) if (m.material.userData.kit && (!id || m.material.name === id)) for (const k in o) m.material.userData.kit.set(k, o[k]);
    }
    const c = v.split(',').map(Number); look(engine, ...(c.length >= 6 ? [c.slice(0, 3), c.slice(3, 6), c[6] || 50] : SHOTS[v] || SHOTS.wide)); engine.update(0); refl();
  };
  shot(P.get('shot') || 'wide');
  return { shot, S };
};
