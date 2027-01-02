// The outer wall and moat.
import { setup, done, instances, halos, THREE } from './base.js';
import { MOAT, CATAPULTS, terrain } from '../stages/moat.js';

export async function build(ctx) {
  const S = await setup(ctx, 'moat'), { R, rand } = S, M = MOAT;

  // country south of the moat
  const ground = (x, z) => (z < M.span + 0.5 ? -0.3 : terrain(x, z));
  S.add(R.terrain({ bounds: [-160, M.span + 0.6, 160, 330], height: ground, extend: 500, cell: 3,
    outer: (x, z, d) => (z < M.span ? -12 : terrain(x, z) + Math.min(60, d * 0.15)),
    layers: [{ material: 'grass', tint: '#4a6a34', scale: 1.5 }, { material: 'forest_floor', noise: { scale: 30, threshold: 0.55 } },
      { material: 'cobble', path: [[0, M.span], [0, 120], [6, 200], [20, 330]], width: 13, wobble: 0.4, scale: 1.4 }, { material: 'rock', slope: 32 }] }));
  S.add(R.water({ kind: 'moat', pos: [0, M.water, M.span / 2], size: [400, M.span + 2], depth: 4, color: '#1c3450', shallow: '#3a5a70', waves: 0.06, scum: 0.03 }));

  // drawbridge and its chains
  const leaf = S.part('bridge'), chainMat = R.material('iron', { tint: '#3a3a3c' });
  const chains = [-1, 1].map(s => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 6).translate(0, 0.5, 0), chainMat); c.castShadow = true; S.add(c); return { c, s }; });
  const Y = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
  S.bind('bridge', leaf, v => {
    const t = (1 - v) * Math.PI / 2; leaf.rotation.x = -t;
    for (const { c, s } of chains) {
      a.set(s * 4.3, 17.6, 0.3); b.set(s * 4.3, 0.4 * Math.cos(t) + 15 * Math.sin(t), 15 * Math.cos(t) - 0.4 * Math.sin(t));
      c.position.copy(a); b.sub(a); c.scale.y = b.length(); c.quaternion.setFromUnitVectors(Y, b.normalize());
    }
  });
  S.bind('vat', 'vat', v => { S.parts.vat.rotation.x = v * 1.25; });
  S.bind('winchwheel', 'winch', v => { S.parts.winch.rotation.x = v; });

  const cat = S.part('catapult'), arm = S.part('catarm'); cat.removeFromParent(); arm.removeFromParent();
  CATAPULTS.forEach((p, i) => {
    const g = new THREE.Group(), body = cat.clone(), am = arm.clone(); g.add(body, am); g.position.fromArray(p); S.add(g);
    S.bind('cat' + i, g, v => { am.rotation.x = v * 1.75; });
  });

  // woods on the flanks
  const kinds = { oak: [], oak2: [], pine: [], shrub: [], boulder: [] }, n = Math.round(200 * (0.4 + 0.6 * (ctx.q.density ?? 1)));
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, back = i % 5 === 0, x = back ? rand.range(-120, 120) : s * rand.range(54, 150), z = back ? rand.range(215, 320) : rand.range(24, 260);
    if (back && Math.abs(x - 10) < 14) continue;
    kinds[rand.pick(['oak', 'oak2', 'pine', 'pine'])].push([x, terrain(x, z) - 0.4, z, rand() * 6.28, rand.range(0.9, 1.7)]);
  }
  for (let i = 0; i < 70; i++) { const s = i % 2 ? 1 : -1, x = s * rand.range(44, 70), z = rand.range(22, 210); kinds[i % 4 ? 'shrub' : 'boulder'].push([x, terrain(x, z) - 0.2, z, rand() * 6.28, rand.range(0.7, 1.8)]); }
  for (const k in kinds) { const p = S.part(k); S.add(instances(p, kinds[k], { shadow: false })); p.removeFromParent(); }
  S.cover('grass', [-60, 20, 60, 220], { scale: [1.2, 2], density: 0.35, max: 9000, range: 80, avoid: [[-8, 0, 8, 240]] });
  S.cover('reeds', [[-80, 17, -9, 19], [9, 17, 80, 19]], { scale: 1.5, density: 0.6 });

  // lights
  const H = [];
  const fire = (p, i = 60, r = 26, o) => { S.light(p, '#ff9040', i, r, { flicker: 0.3, ...o }); H.push([...p, 3, '#ff8a30']); };
  for (const s of [-1, 1]) {
    fire([s * 6.3, 6.5, 2.6], 120, 30, { priority: 2 }); fire([s * 6.5, 6.4, M.span + 1], 100, 30, { priority: 1.5 });
    fire([s * 4.6, 22, -8.5], 60, 22); fire([s * 3.8, 5, -5], 50, 16); fire([s * 6, 2.4, -39], 60, 22); fire([s * 14, 2.4, -26], 60, 22);
    fire([s * 7, 5.5, -11], 50, 20);
  }
  for (const [x, y] of CATAPULTS) fire([x + Math.sign(x) * 5, y + 2, -8], 60, 22);
  S.light([0, 8, -52], '#ffb060', 200, 40);
  S.add(halos(R, H, { k: 0.4 }));
  S.vol({ kind: 'fog', pos: [0, M.water, M.span / 2], size: [160, 2.5, 16], density: 0.12, color: '#6070a0' });

  const D = [];
  for (let i = 0; i < 10; i++) D.push({ kind: 'scorch', pos: [rand.range(-35, 35), 0, rand.range(30, 170)], size: rand.range(4, 8), opacity: 0.5 });
  for (let i = 0; i < 8; i++) { const x = (i % 2 ? 1 : -1) * rand.range(19, 45); D.push({ kind: i % 3 ? 'grime' : 'cracks', pos: [x, rand.range(3, 14), 0.02], normal: [0, 0, 1], size: rand.range(4, 8), opacity: 0.6 }); }
  S.decals(D);
  return done(S, { cache: true });
}
