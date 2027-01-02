// The outer wall and moat.
import { setup, done, chainRun, resurface, THREE, smooth, clamp } from './base.js';
import { flames, kindle } from './fire.js';
import { borrow } from './borrow.js';
import { fbm } from '../../../core/math.js';
import { MOAT, CATAPULTS, ROCKS, CAUSEWAY, terrain } from '../stages/moat.js';

export async function build(ctx) {
  const S = await setup(ctx, 'moat'), { R, rand } = S, M = MOAT;
  const B = await borrow(S, { kits: ['nature', 'kingdom'], lit: 1, pane: 1.1, mats: { wildscan: { cap: [0.35, 0] } } });

  // the paved approach and the country either side
  const ground = (x, z) => (z < M.span + 0.5 ? -0.3 : terrain(x, z));
  const far = (x, z, d) => (z < M.span ? -12 : terrain(x, z) + Math.min(60, d * 0.15));
  const T = S.add(R.terrain({ bounds: [-160, M.span + 0.6, 160, 330], height: ground, extend: 500, cell: 3, outer: far,
    layers: [{ material: 'grass', tint: '#3a4a30', scale: 1.5 }, { material: 'forest_floor', tint: '#4a4034', noise: { scale: 30, threshold: 0.5 } },
      { material: 'dirt', tint: '#5a5048', mask: (x, z) => 1 - smooth((Math.abs(x) - CAUSEWAY - 6 - 5 * fbm(x / 9, z / 9, 2, 3)) / 6) },
      { material: 'cobble', mask: x => (Math.abs(x) < CAUSEWAY + 0.4 ? 1 : 0), soft: 0.5 }] }));
  await resurface(R, T, { 3: { tex: 'setts', size: 6, tint: '#6e6a68', pom: 0.04, rough: 0.7 } });
  await B.P.hummocks(B.host, T, { k: 0.6, size: 14, layers: [1, 0.8, 0.5, 0], drift: 0.5 });
  S.add(R.water({ kind: 'moat', pos: [0, M.water, M.span / 2], size: [500, M.span + 2], depth: 4, color: '#0e1a24', shallow: '#26384a', waves: 0.012, chop: 0.1, scale: 1.6, rough: 0.15, scum: 0.02, foam: 0.1 }));

  // drawbridge and its chains
  const leaf = S.part('bridge'), links = S.part('links');
  const chains = [-1, 1].map(s => ({ c: S.add(chainRun(links, 0.92, 24, 1.1)), s }));
  links.removeFromParent();
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  S.bind('bridge', leaf, v => {
    const t = (1 - v) * Math.PI / 2; leaf.rotation.x = -t;
    for (const { c, s } of chains) c.set(a.set(s * 4.3, 18.0, 0.3), b.set(s * 4.3, 0.5 * Math.cos(t) + 15 * Math.sin(t), 15 * Math.cos(t) - 0.5 * Math.sin(t)), 0.25 * v);
  });
  S.bind('vat', 'vat', v => { S.parts.vat.rotation.x = v * 1.25; });
  S.bind('winchwheel', 'winch', v => { S.parts.winch.rotation.x = v; });

  // fires
  const air = kindle(S, { k: 1.4, halo: 0.3, light: 0.8 });
  const pit = []; for (let i = 0; i < 7; i++) pit.push([rand.range(-1.4, 1.4), M.wallH + 0.1, -2 + rand.range(-0.8, 0.8), 1.1, rand.range(0.8, 1.3)]);
  S.add(flames(R, pit, { k: 1.2 }));
  S.light([0, M.wallH + 0.8, -0.5], '#ff7020', 40, 14, { flicker: 0.3, priority: 1.5 });
  air.push({ kind: 'vapour', pos: [0, M.wallH + 4, -2], color: '#c8d0e0', size: 1.4, k: 0.12, n: 10, rise: 5, spread: 1.6, speed: 0.25 });

  const cat = S.part('catapult'), arm = S.part('catarm'), wreck = S.part('wreck');
  for (const p of [cat, arm, wreck]) p.removeFromParent();
  const engines = CATAPULTS.map((p, i) => {
    const g = new THREE.Group(), body = cat.clone(), am = arm.clone(); g.add(body, am); g.position.fromArray(p); S.add(g);
    const w = wreck.clone(); w.position.fromArray(p); w.visible = false; S.add(w);
    const burn = S.add(flames(R, [[p[0], p[1], p[2], 2.6, 3.2], [p[0] + 1, p[1], p[2] + 0.6, 1.6, 2.2], [p[0] - 1.1, p[1], p[2] - 0.5, 1.5, 1.8]], { k: 1.2 }));
    const glow = S.light([p[0], p[1] + 2.5, p[2]], '#ff7020', 0, 20, { flicker: 0.35, priority: 1.5 });
    const smoke = B.plumes([{ pos: [p[0], p[1] + 2, p[2]], color: '#3a3a44', size: 2.5, rise: 22, drift: [14, 4], n: 12 }], { opacity: 0.5, speed: 0.08 });
    S.bind('cat' + i, g, v => { am.rotation.x = v * 1.75; });
    return { g, w, burn, glow, smoke };
  });
  S.tick(() => { for (const e of engines) { const on = !e.g.visible; e.w.visible = e.burn.visible = on; e.glow.intensity = on ? 70 : 0; if (e.smoke) e.smoke.visible = on; } });

  // woods on the flanks and rocks in the field
  const F = B.P, W = B.scatter(7), r = W.r, OAK = { ...F.lodTree(S, 'oak_lo', 70), shadow: false }, FIR = { ...F.lodTree(S, 'fir_lo', 70), shadow: false };
  const leafC = () => W.tint('#b8c8b0', 0.15);
  W.spread(170, [-170, 24, 170, 330], (x, z) => {
    if ((Math.abs(x) < 52 && z < 215) || Math.abs(x) < 30) return;
    const y = terrain(x, z) - 0.4, near = Math.abs(x) < 80 && z < 230, k = r.range(0.9, 1.5);
    if (r() < 0.5) W.add(near ? 'oak' + ((r() * 3) | 0) : 'oak_lo', x, y, z, k, { ...(near ? OAK : F.FAR), c: leafC() });
    else W.add(near ? 'fir' + ((r() * 2) | 0) : 'fir_lo', x, y, z, k, { ...(near ? FIR : F.FAR), c: leafC() });
  });
  const around = (x, z, d) => { const an = r() * 6.28; return [x + Math.sin(an) * d, z + Math.cos(an) * d]; };
  for (const [x, z, rr] of ROCKS) {
    W.add('rock' + ((r() * 3) | 0), x, -0.6, z, rr * 1.2);
    for (let i = 0; i < 4; i++) { const [px, pz] = around(x, z, rr * 1.2); W.add('rock3', px, -0.3, pz, rr * r.range(0.25, 0.45)); }
    for (let i = 0; i < 6; i++) { const [px, pz] = around(x, z, rr * 1.5); W.add(r.pick(['bush0', 'bush1', 'bush3']), px, -0.2, pz, r.range(1, 1.8), { ...F.SMALL, c: leafC() }); }
  }
  W.spread(200, [-75, 22, 75, 215], (x, z) => { if (Math.abs(x) > 36) W.add(r.pick(['bush0', 'bush1', 'bush3', 'bush4']), x, terrain(x, z) - 0.2, z, r.range(1.2, 2.4), { ...F.SMALL, c: leafC() }); });
  W.spread(40, [-70, 22, 70, 210], (x, z) => { if (Math.abs(x) > 40) W.add('rock' + ((r() * 4) | 0), x, terrain(x, z) - 0.4, z, r.range(1, 2.5), F.SMALL); });
  W.spread(120, [-90, 17.5, 90, 21], (x, z) => { if (Math.abs(x) > CAUSEWAY + 2) W.add(r.pick(['reeds', 'grass1', 'fern0']), x, 0, z, r.range(1.5, 2.5), { ...F.SMALL, c: leafC() }); });
  await W.flush();
  S.cover('grass', [[-70, 20, -CAUSEWAY - 4, 220], [CAUSEWAY + 4, 20, 70, 220]], { scale: [1.2, 2], density: 0.3, max: 6000, range: 90, color: '#46583a' });

  // the kingdom behind the wall
  const hill = (x, z) => 16 * smooth((-z - 70) / 70) * (1 - smooth((Math.abs(x) - 60) / 80)) + Math.max(0, -z - 260) * 0.4 * fbm(x / 120, z / 120, 3, 4) + 18 * smooth((Math.abs(x) - 200) / 200) * fbm(x / 90, z / 90, 2, 6);
  S.add(R.terrain({ bounds: [-320, -360, 320, -9], height: (x, z) => hill(x, z) - 0.05, cell: 12, extend: 400, outer: (x, z) => (z > -9 ? -14 : hill(x, z)),
    layers: [{ material: 'grass', tint: '#34402c', scale: 3 }, { material: 'cobble', tint: '#5a5654', mask: (x, z) => (Math.abs(x) < 8 && z > -170 ? 1 : 0) }] }));
  await B.one('kingdom/palace_far', 0, hill(0, -140) - 1, -140, 0, 1.25, { shadow: false });
  const town = [];
  for (let i = 0; i < (S.level < 2 ? 60 : 130); i++) {
    const x = rand.range(-230, 230), z = rand.range(-260, -58);
    if (Math.abs(x) < 16 || (Math.abs(x) < 85 && z < -130) || z > -30 - Math.max(0, Math.abs(x) - 120) * 0.6) continue;
    town.push(['kingdom/lib_far' + (i % 5), x, hill(x, z) - 0.5, z, rand.range(-0.4, 0.4) + (i % 2) * 1.57, rand.range(0.8, 1.3)]);
  }
  await B.many(town);
  const groves = [], dens = ctx.q.density ?? 1;
  for (let i = 0; i < 260 * dens; i++) { const x = rand.range(-420, 420), z = rand.range(-420, -70); if (Math.abs(x) < 90 && z > -230) continue; groves.push([x, hill(x, z), z, rand.range(10, 18), rand() < 0.4]); }
  for (let i = 0; i < 200 * dens; i++) { const x = (i % 2 ? 1 : -1) * rand.range(150, 450), z = rand.range(40, 500); groves.push([x, far(x, z, Math.max(0, Math.abs(x) - 160)), z, rand.range(14, 24), rand() < 0.5]); }
  B.A.woodland(B.host, groves, { colors: ['#3e5234', '#34482e', '#4a5a36'] });
  B.A.range(B.host, { r: 700, depth: 300, h: 90, y: -10, sharp: 1, color: '#3a4658', base: '#222c38', seed: 8 });
  air.push({ pos: [0, 40, -130], color: '#ff9a40', size: 80, k: 0.12 });

  // light: firelight pools on the stone, moonlight gathers on the gate, the moat and passage lie in shade
  S.light([0, 8, -52], '#ffb060', 200, 40);
  S.light([5, 13, -14], '#ffa050', 40, 16, { flicker: 0.25, priority: 1.4, haze: 0.2 });
  S.light([4, 6, -22], '#ffb070', 35, 22, { priority: 1.3, haze: 0.2 });
  const field = B.field({ box: [-60, -8, -60, 60, 36, 40], cell: 2, gain: 1.1,
    blocks: [[-80, -10, -9.5, -5.5, 19.5, -0.5], [5.5, -10, -9.5, 80, 19.5, -0.5]],
    sources: [{ pos: [0, 6, -50], color: '#ffb060', power: 1.2, range: 20 }, { pos: [4, 5, -22], color: '#ffb070', power: 0.3, range: 16, soft: true }, { pos: [2.4, 13, -13], color: '#ffa050', power: 0.8, range: 9 },
      ...CATAPULTS.map(p => ({ pos: [p[0], p[1] + 2.6, p[2] - 5], color: '#8050ff', power: 0.6, range: 6 }))],
    key: (x, y, z) => clamp((0.55 + 0.6 * (1 - smooth((Math.abs(x) - 10) / 40))) * (0.45 + 0.55 * smooth((y + 5) / 8)) * (1 - 0.35 * smooth((y - 28) / 10)) * (0.85 + 0.3 * fbm(x / 15, y / 15 + z / 15, 2, 5)), 0, 2),
    amb: (x, y, z) => (Math.abs(x) < 5.5 && z < 0 && z > -10 && y < 15 ? 0.55 : 1) * (0.5 + 0.5 * smooth((y + 6) / 8)) * (z < -10 && y < 14 ? 0.6 + 0.4 * smooth(Math.min(28 - Math.abs(x), -10 - z, z + 42) / 8) : 1),
  });
  if (field) for (const o of [S.M.root, B.placed, ...engines.flatMap(e => [e.g, e.w]), ...chains.map(c => c.c)]) if (o) field.apply(o);
  B.air(air);
  S.vol({ kind: 'fog', pos: [0, M.water, M.span / 2], size: [160, 2.5, 16], density: 0.1, color: '#6070a0' });

  const D = [];
  for (let i = 0; i < (S.level < 2 ? 5 : 14); i++) D.push({ kind: 'scorch', pos: [rand.range(-20, 20), 0, rand.range(30, 180)], size: rand.range(5, 10), opacity: 0.6 });
  for (let i = 0; i < 10; i++) D.push({ kind: i % 2 ? 'grime' : 'puddle', pos: [rand.range(-22, 22), 0.03, rand.range(-40, -13)], size: rand.range(2, 5), opacity: 0.45 });
  for (let i = 0; i < 8; i++) D.push({ kind: 'grime', pos: [(i % 2 ? 1 : -1) * rand.range(18, 46), M.wallH + 0.01, rand.range(-8, -2)], size: rand.range(2, 4), opacity: 0.5 });
  S.decals(D);
  return done(S, { cache: true });
}
