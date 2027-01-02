// The Muffin Man's bakery.
import { setup, done, door, own, instances, halos, THREE, clamp, damp, smooth } from './base.js';
import { flames, embers } from './fire.js';
import { wash } from './wash.js';
import { BAKE, terrain } from '../stages/bakery.js';

export async function build(ctx) {
  const S = await setup(ctx, 'bakery'), { R, rand, M } = S, [vx, vz] = BAKE.vat;

  // country around the knoll
  S.add(R.terrain({ bounds: [-70, -80, 70, 90], height: (x, z) => terrain(x, z) - 0.03, cell: 2, extend: 400, outer: (x, z) => terrain(x, z),
    layers: [{ material: 'grass', tint: '#3c4e34' }, { material: 'forest_floor', noise: { scale: 18, threshold: 0.58 } },
      { material: 'cobble', tint: '#5e5e64', path: [[0, 6], [0, 20], [-0.5, 30], [0, 36], [6, 60], [20, 100], [30, 140]], width: 2.8, wobble: 0.3 }, { material: 'rock', slope: 34 }] }));
  const trees = { oak: [], fir: [] }, n = Math.round(150 * (0.5 + 0.5 * (ctx.q.density ?? 1)));
  for (let i = 0; i < n; i++) {
    const a = rand() * 6.283, r = rand.range(34, 130), x = Math.sin(a) * r, z = Math.cos(a) * r * 1.1;
    if ((Math.abs(x) < 24 && z > -42 && z < 42) || (z > 30 && Math.abs(x - (z - 36) * 0.3) < 7)) continue;
    trees[rand() < 0.55 ? 'oak' : 'fir'].push([x, terrain(x, z) - 0.5, z, rand() * 6.28, rand.range(0.8, 1.6)]);
  }
  trees.oak2 = [[-17, 0, 12, 1, 1.1], [-19, 0, 28, 2, 1.2], [17, 0, 24, 3, 1.2], [-21, 0, -6, 4, 1.2], [4, 0, -42, 5, 1.3], [-8, 0, -41, 2, 1.1]];
  for (const k in trees) { const p = S.part(k); S.add(instances(p, trees[k], { shadow: k === 'oak2' })); p.removeFromParent(); }
  const grass = S.cover('grass', [-30, -40, 34, 60], { density: 0.4, max: 6000, range: 50, scale: [0.7, 1.3], color: '#4a5e3c', avoid: [[-12, -20, 17, -3], [-5, -4, 5, 6.6]] });
  S.cover('flowers', [[-10, 7, -3, 14], [3, 7, 10, 14]], { density: 0.15, max: 200 });
  const sails = S.part('sails'); S.tick((dt, t) => { sails.rotation.z = t * 0.35; });
  // The hall is far bigger inside than the mill outside suggests, so only one of them stands at a time.
  const inside = ['hall', 'ceiling'].map(n => S.part(n)), outside = [S.part('mill'), sails, grass];

  // doors and moving parts
  door(S, 'door', [['door_l', 1], ['door_r', -1]], 1.7);

  const dough = S.part('dough'), dm = own(R, M, 'dough'), raw = new THREE.Color('#f0e2c4'), spiced = new THREE.Color('#b0703a');
  let tint = 0;
  S.bind('dough', dough, (v, d, p, o, dt) => {
    tint = dt ? damp(tint, d.tint || 0, 4, dt) : d.tint || 0;
    dm.color.copy(raw).lerp(spiced, tint);
    o.visible = v > 0.01; const k = 0.88 + 0.12 * clamp(v * 1.4);
    o.scale.set(k, 1, k); o.position.y = 0.6 - 0.7 * (1 - clamp(v));
    o.rotation.y = d.swirl || 0;
  });
  S.bind('spoon', 'spoon', (v, d, p, o) => { o.rotation.y = p.rot[1]; });

  const tray = S.part('tray'), man = S.part('man'), drops = [0, 1, 2].map(i => S.part('drop' + i));
  tray.attach(man); for (const d of drops) tray.attach(d);
  S.bind('tray', tray, v => {
    man.visible = v > 0.02; const k = Math.max(0.01, Math.min(1, v / 0.5)), w = 0.4 + 0.6 * k; man.scale.set(w, k, w);
    drops.forEach((d, i) => { const q = Math.max(0, Math.min(1.3, (v - 0.5) * 6 - i)); d.visible = q > 0.02; d.scale.setScalar(Math.max(q, 0.01)); });
  }, { fixed: false });

  const leaves = [[S.part('oven_l'), -1], [S.part('oven_r'), 1]], oven = S.add(new THREE.Group());
  for (const [l] of leaves) oven.attach(l);
  const bellows = S.part('bellows');
  const fire = S.light([0, 4, BAKE.oven + 3], '#ff7a30', 120, 30, { flicker: 0.25, priority: 3, haze: 0.6 });
  const swap = (name, m) => { const old = S.lamps[name]; if (!old) return; M.root.traverse(n => { if (n.material === old) n.material = m; }); S.lamps[name] = m; old.dispose(); };
  swap('oven', embers(R, 2.0, { scale: 0.35 })); swap('hearth', embers(R, 2.2, { scale: 1.2 }));
  const F = [], nf = S.level > 1 ? 1 : 0.5;
  for (let i = 0; i < 10 * nf; i++) F.push([-5 + 10 * (i + rand()) / (10 * nf), 0, BAKE.oven - rand.range(5.6, 6.5), rand.range(2.5, 4), rand.range(3.5, 7)]);
  for (let i = 0; i < 10 * nf; i++) F.push([(i % 2 ? 1 : -1) * 5.5, 0, BAKE.oven - rand.range(2, 5.5), rand.range(1.6, 2.4), rand.range(2.5, 4.5)]);
  const blaze = S.add(flames(R, F, { speed: 0.7 }));
  const hearth = S.add(flames(R, [[-0.5, 0.6, -8.55, 0.9, 1.2], [0, 0.6, -8.6, 1.1, 1.5], [0.5, 0.6, -8.55, 0.9, 1.1]], { speed: 1.2 }));
  outside.push(hearth);
  const halo = S.add(halos(R, [[0, 4.5, BAKE.oven + 0.5, 9, '#ff6a20']], { k: 0.3 }));

  // firelight on the floor before the oven, lamplight under each wheel, darkness in the roof
  const WHEELS = [[-7, -11.5], [7, -11.5], [-7.5, -21.5], [7.5, -21.5]];
  const near = (x, z, cx, cz, r0, r1) => 1 - smooth((Math.hypot(x - cx, z - cz) - r0) / (r1 - r0));
  const lit = wash(R, { area: [-16, -36, 32, 44], res: 96, gain: 0.7, color: '#ffc898', fade: [6, 15, 0.4], spot: [0.9, 0.36, 0.1, 0], soft: 0.0, top: 6,
    key: (x, z) => (z > -4 ? 1 : 0.5 + 0.5 * Math.max(near(x, z, vx, vz, 4, 13), near(x, z, 0, BAKE.oven + 4, 4, 12))),
    lamps: [...WHEELS.map(([x, z]) => [x, 4, z, 9, 0.8]), [0, 3, BAKE.oven + 1, 12, 1], [-11, 3, -16, 6, 0.4], [11, 3, -16, 6, 0.4], [0.5, 2.5, 3, 6, 0.6], [0.5, 2.5, -1.5, 6, 0.6]] });
  for (const p of inside) lit.apply(p);
  for (const p of [tray, S.part('spoon'), bellows, ...leaves.map(l => l[0])]) lit.apply(p);
  S.cleanups.push(lit.dispose);
  let heat = 0.3, pump = 0;
  S.bind('oven', oven, (v, d, p, o, dt) => {
    for (const [l, s] of leaves) l.rotation.y = s * v * 1.75;
    const want = d.heat ?? 0.3; heat = dt ? damp(heat, want, 5, dt) : want;
    const k = 0.5 + heat * 1.2;
    S.glow('oven', k);
    fire.intensity = (50 + 160 * v) * k; lit.spot(0, BAKE.oven + 2, 13, (0.25 + 0.75 * v) * Math.min(1.2, k)); halo.material.uniforms.uK.value = (0.06 + 0.25 * v) * k;
    blaze.userData.set(v > 0.02 ? 0.7 + heat * 0.5 : 0, 0.7 + heat * 0.6);
    pump = d.pump ? pump + dt * 9 : 0; bellows.scale.y = d.pump ? 0.75 + 0.3 * Math.sin(pump) : dt ? damp(bellows.scale.y, 1, 6, dt) : 1;
  });

  // lights
  let H = [], list; const laneL = [], hallL = [fire]; list = laneL;
  const L = (p, c, i, r, o = {}, h = 0) => { list.push(S.light(p, c, i, r, o)); if (h) H.push([...p, h, c]); };
  L([1.65, 2.8, 7.1], '#ffa850', 12, 12, { flicker: 0.12, priority: 2 }, 1.0);
  for (const s of [-1, 1]) L([s * 2.85, 2, 7.6], '#ff9a48', 7, 8, { priority: 1.2 });
  L([-3.5, 4.5, 24.5], '#a0b8ff', 12, 10, { priority: 1, haze: 0 });
  L([0, 1.5, -7.5], '#ff8030', 14, 10, { flicker: 0.3 }, 1.6);
  outside.push(S.add(halos(R, H, { k: 0.3 }))); H = [];
  for (const z of [-1.5, 3]) S.light([0.5, 3.3, z], '#ffc070', 26, 11, { flicker: 0.1, priority: 1.5, through: true });
  S.light([2.5, 2.6, 1], '#ffc878', 12, 8, { priority: 1.2, through: true });
  list = hallL;
  for (const [x, z] of WHEELS) L([x, 8, z], '#ffcc98', 100, 22, { flicker: 0.08, priority: 2, haze: 0.4 }, 2.6);
  L([vx, 7, vz + 2], '#ffd0a0', 40, 16, { priority: 1.5, haze: 0 });
  for (const s of [-1, 1]) L([s * 10, 4.5, -16], '#ffc080', 30, 14, { haze: 0 });
  inside.push(S.add(halos(R, H, { k: 0.25 })), halo);
  for (const z of [-11.7, -21.6]) { const v = S.vol({ kind: 'shaft', pos: [-13.8, 11, z], to: [-5, 0, z + 3], radius: 1.3, radius2: 2.4, color: '#8098e0', density: 0.35, intensity: 0.5 }); if (v?.object) inside.push(v.object); }

  const D = [{ kind: 'scorch', pos: [0, 0.01, BAKE.oven + 1.5], size: 9, opacity: 0.5 }, { kind: 'scorch', pos: [0, 12.5, BAKE.oven + 0.02], normal: [0, 0, 1], size: 6, opacity: 0.5 }];
  for (let i = 0; i < 8; i++) { const a = rand() * 6.28, r = rand.range(3.8, 7); D.push({ kind: 'stain', pos: [vx + Math.sin(a) * r, 0.01, vz + Math.cos(a) * r], size: rand.range(1.5, 3), color: '#e8e0d0', opacity: 0.35 }); }
  for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; D.push({ kind: i % 3 ? 'grime' : 'cracks', pos: [s * rand.range(4, 12), rand.range(2, 6), -4.31], normal: [0, 0, -1], size: rand.range(2, 4), opacity: 0.6 }); }
  if (S.level > 0) { const d = S.add(R.decal(D)); if (d) inside.push(d); }
  const moving = [dough, S.part('spoon'), tray, oven, bellows];
  let was = null;
  S.tick((dt, t, g) => {
    const inn = !!g.lightOver?.interior;
    if (inn !== was) { was = inn; for (const o of inside) o.visible = inn; for (const o of outside) o.visible = !inn; for (const l of hallL) l.visible = inn; for (const l of laneL) l.visible = !inn; }
    if (!inn) { for (const o of moving) o.visible = false; blaze.visible = false; lit.spot(0, 0, 1, 0); } else bellows.visible = true;
  });
  return done(S, { cache: true });
}
