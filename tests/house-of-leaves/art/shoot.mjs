// Photographs the cast and the country with the game's own renderer, for the pictures
// that hang on its walls. Needs the repo served at BASE and playwright-core.
//   PLAYWRIGHT=/path/to/playwright-core/index.mjs CHROME=... node shoot.mjs http://localhost:8000 /tmp/hol/shots
import fs from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright-core');
const [base = 'http://localhost:8000', out = '/tmp/hol/shots'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

// name: [map, look, anchor, people [[who, dx, dz, turn, pose]], camera [dx, y, dz], target [dx, y, dz], fov]
const H = ['home', ['lawn']], W = b => ['wild', b, 4, { clear: 9 }];
const one = (who, map = H, look = 'day', at = 'lawn', h = 1.55, d = 1.5) => [map, look, at, [[who, 0, 0, 0.25]], [0.15, h, d], [0, h - 0.12, 0], 0.5];
const SHOTS = {
  p0: one('karen'), p1: one('navy', W('woods'), 'overcast', 1, 1.65), p2: one('tom', W('field'), 'golden', 1, 1.62),
  p3: one('chad', H, 'day', 'lawn', 1.32, 1.3), p4: one('daisy', W('yard'), 'day', 1, 1.12, 1.2), p5: one('old', W('autumn'), 'golden', 1, 1.6),
  p6: one('mother', W('beach'), 'overcast', 1, 1.55), p7: one('reston', H, 'day', 'front', 1.25, 1.5),
  p8: [H, 'day', 'lawn', [['navy', -0.3, 0, 0.3], ['karen', 0.3, 0.05, -0.3]], [0, 1.55, 2.3], [0, 1.4, 0], 0.55],
  p9: [W('yard'), 'golden', 1, [['chad', -0.3, 0, 0.2], ['daisy', 0.3, 0.1, -0.2]], [0, 1.2, 2.3], [0, 1.1, 0], 0.55],
  p10: [H, 'day', 'lawn', [['hillary', 0, 0, 0.5]], [0.2, 0.75, 1.9], [0, 0.55, 0], 0.55],
  p11: [H, 'day', 'front', [['navy', -0.6, 0, 0.2], ['karen', 0.6, 0, -0.2], ['chad', -0.25, 0.6, 0.1], ['daisy', 0.3, 0.6, -0.1]], [0, 1.4, 3.6], [0, 1.1, 0], 0.6],
  p12: one('man2', W('field'), 'overcast', 1, 1.62), p13: one('woman', W('autumn'), 'day', 1, 1.55),
  p14: [W('beach'), 'golden', 1, [['tom', -0.4, 0, 0.4], ['navy', 0.4, -0.1, -0.4]], [0, 1.5, 3], [0, 1.3, 0], 0.6],
  p15: [H, 'day', 'lawn', [['retriever', 0, 0, -0.5]], [-0.2, 0.75, 1.9], [0, 0.55, 0], 0.55],
  // houses, for the Polaroids
  h0: [H, 'overcast', 'front', [], [-6, 1.6, 8], [-10, 4, -14], 0.9],
  h1: [['wild', 'field', 3, { props: [['farmhouse', 1, 0, -18]] }], 'day', 1, [], [6, 1.6, 4], [0, 4, -18], 0.8],
  h2: [['wild', 'woods', 3, { props: [['cabin', 1, 0, -12, 20]] }], 'overcast', 1, [], [-3, 1.6, 2], [0, 2.5, -12], 0.8],
  h3: [['wild', 'autumn', 3, { props: [['farmhouse_dark', 1, 0, -18, -25]] }], 'dusk', 1, [], [-5, 1.6, 4], [0, 4, -18], 0.8],
  h4: [['wild', 'field', 3, { props: [['barn', 1, 0, -20, 30]] }], 'golden', 1, [], [0, 1.6, 6], [0, 4, -20], 0.85],
  h5: [['street', 'town', 4], 'overcast', 1, [], [-6, 1.6, 4], [14, 3.5, -4], 0.9],
  h6: [['wild', 'winter', 3, { props: [['cabin', 1, 0, -12, -20]] }], 'overcast', 1, [], [4, 1.6, 3], [0, 2.5, -12], 0.8],
  h7: [['wild', 'swamp', 3, { props: [['hut', 1, 0, -12, 10]] }], 'dusk', 1, [], [0, 1.6, 2], [0, 2.2, -12], 0.8],
  // press photographs
  n0: [W('desert'), 'overcast', 1, [['man3', 0.8, 0, -0.6, 'crouch']], [0, 1.2, 3.5], [0, 1, 0], 0.7],
  n1: [W('ashland'), 'storm', 1, [['man', -1, 0, 0.5], ['man2', 1.5, -3, 2.5]], [0, 1.5, 5], [0, 1.3, 0], 0.7],
  n2: [['wild', 'field', 3, { props: [['trunk', 1, 0.9, 0, 20]] }], 'overcast', 1, [['colonist', 0, 0, 0.4, 'crouch']], [0.3, 1.1, 3], [0.4, 0.8, 0], 0.7],
  n3: [['street', 'nyc', 4], 'storm', 1, [['suit', 0, 0, 2.8], ['woman2', 1.2, -2, 3]], [0, 1.6, 5], [0, 1.8, -6], 0.8],
  // country, to be painted
  l0: [W('autumn'), 'golden', 1, [['doe', 1.3, -1.5, 1.3], ['retriever', -1.6, 0.5, 1.3], ['hillary', -1.2, -1, 1.4]], [0, 1.3, 5], [0, 1.3, -3], 0.8],
  l1: [W('alaska'), 'overcast', 1, [], [-4, 3, 6], [14, 4, -10], 0.9],
  l2: [['wild', 'field', 3, { props: [['farmhouse', 1, 8, -30, -20]] }], 'golden', 1, [], [0, 2.5, 8], [0, 5, -30], 0.9],
  l3: [['wild', 'winter', 3, { props: [['cabin', 1, -6, -22, 25]] }], 'golden', 1, [], [0, 3, 8], [0, 5, -30], 0.9],
  // what the house cameras see
  c0: [['home', ['living'], { hall: 10 }], 'interior', 'living', [], [1.5, 2.8, 3.5], [-4, 0.8, -2], 1.1],
  c1: [['home', ['kitchen']], 'interior', 'kitchen', [], [3, 2.8, -2.4], [-2, 0.6, 3], 1.1],
  c2: [['home', ['kids']], 'interior', 'kids', [['chad', 0, 0, 0.5]], [3, 2.8, 3], [-1, 0.6, -1], 1.1],
  c3: [['home', ['hallMid'], { hall: 14 }], 'dark', 'hallMid', [], [0, 2.0, 4], [0, 1.2, -6], 1.0],
};

const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 512, height: 512 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(`${base}/games/house-of-leaves/?trailer=1&q=medium`);
await p.waitForFunction(() => window.__TRAILER__, null, { timeout: 120000 });
for (const [name, s] of Object.entries(SHOTS)) {
  if (fs.existsSync(`${out}/${name}.png`)) continue;
  await p.evaluate(async ([name, [map, look, at, people, eye, to, fov]]) => {
    const A = window.__TRAILER__, [kind, ...args] = map;
    const scene = { key: 'shoot-' + kind + JSON.stringify(args), who: 'navy', look, map: A.D[kind](...args), weather: '', mods: { noSupply: true }, steps: [A.D.wait('Wait', at, 999, { r: 0.01 })], cast: people.map(([w]) => [w, at]) };
    await A.setup({ scene, idle: true, clean: true, warm: 0.3, prep: (g, A) => {
      const a = A.anchor(g.L, at), y = g.L.floor(a.x, a.z);
      g.npcs.forEach((n, i) => { const [, dx, dz, t, pose] = people[i]; Object.assign(n, { x: a.x + dx, z: a.z + dz, y: g.L.floor(a.x + dx, a.z + dz), yaw: t, st: pose || 'move' }); });
      g.p.x = a.x + eye[0]; g.p.z = a.z + eye[2]; g.p.y = y; g.p.yaw = Math.atan2(to[0] - eye[0], to[2] - eye[2]);
      A.view.hideHero = true; A.view.weather = null;
      A.view.override = () => ({ eye: [a.x + eye[0], y + eye[1], a.z + eye[2]], at: [a.x + to[0], y + to[1], a.z + to[2]], fov, focus: [a.x, y, a.z] });
    } });
    A.step(1 / 30); A.step(1 / 30);
  }, [name, s]);
  await p.screenshot({ path: `${out}/${name}.png` });
}
await b.close();
