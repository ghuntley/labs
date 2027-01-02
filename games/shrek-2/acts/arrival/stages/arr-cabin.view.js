import * as THREE from '../../../vendor/three.module.min.js';
import { setup, done, placeAll, Geo, part, many } from '../art/stage.js';
import { sky, range, treeline } from '../art/land.js';
import { plant } from '../art/flora.js';
import { hillsideSign } from '../art/kingdom.js';
import { GOLDEN } from '../lib/kit.js';
import { smooth } from '../../../core/math.js';

const SPAN = 120;

export async function build(ctx) {
  const S = await setup(ctx, ['arr-cabin', 'city']);
  placeAll(S.kit, S.root);
  await sky(S);
  // The world slides away northward behind the carriage.
  const G = new Geo(); G.m('grass', '#6a9a3c').box(0, -1.6, -200, 900, 0.5, 900).m('dirt', '#a88a60').box(0, -1.12, -150, 7, 0.05, 400);
  S.add(await G.build({ shadow: false }));
  const world = new THREE.Group(); S.add(world);
  const r = S.rand, list = (n, a, b, s0, s1) => Array.from({ length: n }, (_, i) => [(i % 2 ? 1 : -1) * r.range(a, b), -1.1, 20 - r() * SPAN, r.range(s0, s1)]);
  
  for (const [kind, l, o] of [['oak', list(26, 8, 60, 0.9, 1.5), {}], ['bush', list(30, 5, 30, 0.8, 1.6), { lo: true }], ['grass', list(200, 4, 25, 1.5, 3), {}], ['flowers', list(80, 4, 20, 1.5, 2.5), {}]]) {
    const g = await plant(S, kind, l, { shadow: false, ...o }), g2 = g.clone(); g2.position.z = -SPAN; world.add(g, g2);
  }
  const tl = treeline(S, { r: 260, h: 22, y: -2, color: '#3a5a2e', top: '#5a7a3a' });
  const rg = range(S, { r: 500, depth: 250, h: 140, y: -5, color: '#5a7a80', base: '#4a6a48', sharp: 1.2 });

  // The kingdom, revealed at the end of the road.
  const before = new Set(S.root.children);
  S.lamps(0.1);
  const K = new Geo(), hill = new THREE.SphereGeometry(1, 32, 12, 0, 6.283, 0, 1.6);
  K.m('grass', '#4e7a3c').add(hill.clone().scale(150, 45, 80).translate(-10, -15, -340)).add(hill.clone().scale(260, 150, 100).translate(110, -20, -510)).add(hill.scale(220, 110, 100).translate(-220, -20, -560));
  S.add(await K.build({ shadow: false }));
  const far = [[], [], []];
  for (let i = 0; i < 90; i++) { const x = r.range(-160, 160), z = r.range(-290, -150); if (Math.abs(x) < 10) continue; far[i % 3].push([x, -1.5, z, r() * 3, r.range(0.8, 1.2)]); }
  far.forEach((l, i) => many(S, 'lib_far' + i, l, { kit: S.kits[1], shadow: false }));
  await plant(S, 'oak', Array.from({ length: 80 }, () => [r.range(-200, 200), -1, r.range(-300, -120), r.range(1.2, 2)]).filter(p => Math.abs(p[0]) > 8), { lo: true, shadow: false });
  await plant(S, 'cypress', Array.from({ length: 16 }, (_, i) => [(i % 2 ? 6 : -6), -1.1, -40 - (i >> 1) * 12, 0.8]), { lo: true, shadow: false });
  const pal = S.add(part(S.kits[1], 'palace_far', { shadow: false })); pal.position.set(-10, 26, -320); pal.scale.setScalar(1.1);
  const hs = S.add(hillsideSign(S, 110, 0.3)); hs.position.set(105, 88, -430); hs.rotation.y = -0.2;
  const kingdom = new THREE.Group(); for (const c of S.root.children.filter(c => !before.has(c))) kingdom.add(c);
  kingdom.visible = false; S.add(kingdom);

  let off = 0, speed = 9;
  S.hooks.vista = on => {
    kingdom.visible = !!on; world.visible = tl.visible = rg.visible = !on; speed = on ? 0 : 9;
    if (on) S.g?.light('golden', GOLDEN, 1);
  };
  S.tick(dt => { off = (off + dt * speed) % SPAN; world.position.z = -off; });
  S.light([0, 2.6, 1.8], '#fff0e0', 10, 8, { always: true, haze: 0 });
  S.light([0, 2.2, -2.2], '#e0ecff', 5, 6, { always: true, haze: 0 });
  return done(S);
}
