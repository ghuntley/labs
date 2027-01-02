import { setup, done, placeAll, part, bindProp, damp } from '../art/stage.js';
import { vista } from '../art/vista.js';
import { standIn, halos, flame, Decals } from '../art/dress.js';

export async function build(ctx) {
  const S = await setup(ctx, 'arr-dining');
  const P = placeAll(S.kit, S.root, n => !n.startsWith('prop_') && n !== 'mess');
  await vista(S, { mood: 'dusk', y: -25, dir: 0, spread: 1.2 });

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

  S.light([0, 5, 0], '#ffc890', 60, 22, { haze: 0.2 });
  S.light([0, 3.5, -6.5], '#ffc088', 25, 12, { haze: 0 });
  S.light([0, 3.5, 6.5], '#ffc088', 25, 12, { haze: 0 });
  S.light([0, 1.5, -9], '#ff8030', 50, 14, { flicker: 0.3 });
  for (const [x, z] of [[-5, -5], [5, 5], [-5, 5], [5, -5]]) S.light([x, 6.2, z], '#ffb870', 30, 16);
  S.light([0, 5, 10], '#8090d0', 25, 12, { haze: 0 });
  S.light([10.5, 3.5, 0], '#ffd8a0', 25, 9); S.light([-10.5, 3.5, 0], '#c8b0a0', 12, 9);
  for (const x of [-0.9, 0.9]) await flame(S, [x, 0.15, -10.3], 1.4, 1.6);
  const gl = [[-5, 6.8, -5, 2.4], [5, 6.8, 5, 2.4], [-5, 6.8, 5, 2.4], [5, 6.8, -5, 2.4], [0, 1.2, -10, 3.5, '#ff8030'], [-2.2, 4.7, -10, 1], [2.2, 4.7, -10, 1]];
  for (const u of [-5.9, -2.6, 2.6, 5.9]) gl.push([-7.6, 3.8, -u, 0.9], [7.6, 3.8, u, 0.9]);
  for (const [x, z] of [[-0.85, 3.6], [0.85, -3.0], [-0.85, 0.8]]) gl.push([x, 1.02, z, 0.4, '#ff8a40']);
  halos(S, gl, { k: 0.3, flicker: 0.08 });
  const D = new Decals(); D.add('shadow', [0, 0.02, 0], 4, 10, 'up', 0, 0.6).add('scorch', [0, 3.0, -9.68], 3.5, 1.2, 0, 0, 0.3); await D.build(S);
  await standIn(S);
  return done(S, { cache: true, doors: { doors: { double: true, swing: -1 }, kdoors: { double: true, swing: -1 } } });
}
