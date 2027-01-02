import { stage, THREE, TX, instances, lightning, stormSky, drift, fxFallback } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-desert');
  const con = await S.load('construct', null);
  const chair = con.getObjectByName('armchair'); S.nodes.armchair = chair;
  S.bind('armchair', 'armchair', c => S.blob([0, 0, 0], 1.6, 1.6, 0.7, c));
  S.ambient({ sky: 0x7a8c94, ground: 0x1c1a18, hemi: 0.9, env: 0.3, fog: [0x34403f, 0.0042], sun: { dir: [0.4, 0.5, 0.8], color: 0xa8c0c0, i: 1.1, r: 22 } });
  const sky = stormSky(S, { mid: 0x34403f });
  S.light([-3, 4, 4], 0xb0c4d0, 12, 16);
  const fl = S.light([0, 60, 80], 0xa0c8ff, 4000, 400, { fixed: true }); fl?.set(0);
  const L = lightning(S, { sky, light: fl, where: c => [(c.boltX || 0) + (Math.random() - .5) * 60, 260, -20, 280 + Math.random() * 80, 1.6] });
  const r = TX.rng(9), sets = [[], [], [], []], ribs = [];
  const n = S.q.detail ? 55 : 25;
  for (let i = 0; i < n; i++) {
    const a = (r() - 0.5) * 2.6, d = 200 + r() * 330, x = Math.sin(a) * d, z = Math.cos(a) * d + 40, t = i % 4, s = 0.8 + r() * 0.9;
    sets[t].push({ p: [x, -45, z], yaw: r() * 3, s: [s, s * (0.8 + r() * 0.6), s], rz: (r() - .5) * 0.12, rx: (r() - .5) * 0.1 });
  }
  sets[2].push({ p: [-60, -40, 230], s: 1.3, yaw: 0.4 }, { p: [90, -40, 260], s: 1.1, yaw: 1 });
  sets.forEach((l, i) => instances(S, 'ruin' + i, l));
  for (let i = 0; i < 6; i++) ribs.push({ p: [(r() - .5) * 300, -60, 60 + r() * 80], yaw: r() * 3, s: 0.8 + r() * 0.6 });
  instances(S, 'ribs', ribs);
  S.haze([[0, -40, 90, 160], [-100, -30, 140, 180], [120, -30, 150, 180], [0, 0, 260, 300]], 0x5a6a70, 0.3);
  if (fxFallback(S.V)) drift(S, 500, 0x8a8a88, 0.04);
  let next = 6;
  S.on(dt => { next -= dt; if (next < 0) { next = 5 + Math.random() * 7; L.strike((Math.random() - .5) * 400, 260, -20, 320, 1.4); } });
  return S.done();
}
