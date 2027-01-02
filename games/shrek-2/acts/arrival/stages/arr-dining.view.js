import { setup, done, placeAll, part, bindProp, damp, many } from '../art/stage.js';
import { vista, outdoors } from '../art/vista.js';
import { standIn, halos, flame, shaft, Decals } from '../art/dress.js';

export async function build(ctx) {
  const S = await setup(ctx, 'arr-dining');
  const P = placeAll(S.kit, S.root, n => !n.startsWith('prop_') && !n.startsWith('lib_') && n !== 'mess');
  const chandeliers = S.kit.extras.chandeliers.slice(0, S.level < 2 ? 2 : 4);
  many(S, 'lib_chandelier', chandeliers, { shadow: false });
  outdoors(S, P.loggia, { sky: '#5870c8', ground: '#1a1830', k: 0.12, key: '#8098f0', keyK: 0.14, dir: [-0.5, 0.5, 0.7], keep: 0.1 });
  await vista(S, { mood: 'night', y: -40, dir: 0, spread: 1.0, fill: 0.05, dim: 0.25, count: 160, near: 120 });

  const feast = bindProp(S, 'feast'), mess = part(S.kit, 'mess'); mess.visible = false; feast.add(mess);
  feast.userData.set = s => { mess.visible = s > 0.25; };

  // The end chairs slide aside when their diners stand up to fight.
  const chairs = [[P.chair_n, -4.62, -1], [P.chair_s, 4.45, 1]].map(([o, z, s]) => ({ o, z, s, t: 0 }));
  S.tick((dt, t, g) => {
    for (const c of chairs) {
      let seated = false, near = false;
      for (const a of g.actors.values()) if (a.visible && Math.abs(a.pos[0]) < 2 && Math.abs(a.pos[2] - c.z) < 1.2) { near = true; if (a.data.seat) seated = true; }
      const want = near && !seated ? 1 : seated ? 0 : c.t;
      c.t = damp(c.t, want, 6, dt); c.o.position.set(3.2 * c.t, 0, c.z + c.s * 1.8 * c.t); c.o.rotation.y = c.t * 0.8 * c.s;
    }
  });

  // Candlelight pools over the table, the hearth glows behind Shrek and dusk spills in behind Harold.
  S.light([0, 5.5, -1.5], '#ffcc9c', 80, 16, { target: [0, 0.9, -1.5], angle: 0.75, haze: 0.1, shadow: true });
  S.light([0, 5, 3], '#ffcc9c', 55, 14, { target: [0, 0.9, 3], angle: 0.75, haze: 0 });
  S.light([0, 1.3, -8.9], '#ff8a40', 34, 11, { kind: 'fire', flicker: 0.3, haze: 0.3 });
  S.light([0, 3.5, 10.5], '#7890e8', 22, 11, { kind: 'window', haze: 0.15 });
  S.light([-6.6, 3.9, -2], '#ffc088', 14, 9, { haze: 0.2 }); S.light([6.6, 3.9, 2], '#ffc088', 14, 9, { haze: 0.2 });
  S.light([10.5, 3.5, 0], '#ffd8a8', 20, 8); S.light([-10.5, 3.5, 0], '#d8c0b0', 10, 8);
  shaft(S, [0, 5.5, 12], [0, 0, 6.5], 2.2, 2.8, '#7088e0', 0.035);
  for (const x of [-0.6, 0.6]) await flame(S, [x, 0.15, -10.45], 1.3, 1.3);
  halos(S, [...S.kit.extras.glows.filter(([x, y, z]) => y < 6 || chandeliers.some(c => c[0] === x && c[2] === z)), [0, 0.9, -10.1, 3.2, '#ff8030']], { k: 0.22, flicker: 0.08 });
  const D = new Decals(); D.add('shadow', [0, 0.02, 0], 4, 10, 'up', 0, 0.6).add('scorch', [0, 2.5, -9.7], 3.5, 0.8, 0, 0, 0.25); await D.build(S);
  await standIn(S);
  return done(S, { cache: true, doors: { doors: { double: true, swing: -1 }, kdoors: { double: true, swing: -1 } } });
}
