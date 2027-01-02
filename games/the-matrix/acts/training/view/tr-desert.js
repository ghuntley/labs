import { stage, TX, instances, lightning, stormSky, drift, fxFallback } from './kit.js';
import { tvScreen } from './tv.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-desert', { rt: { tv: tvScreen } });
  await S.load('construct', null);
  S.bind('armchair', 'armchair', c => S.blob([0, 0, 0], 1.6, 1.6, 0.7, c));
  S.bind('tv', 'tv', c => S.blob([0, 0, 0], 1.8, 1.3, 0.7, c));
  S.ambient({ sky: 0x6a8a94, ground: 0x181a1a, hemi: 0.9, env: 0.3, fog: [0x2c3c40, 0.0036], sun: { dir: [0.2, 0.45, 0.9], color: 0x90c0c8, i: 1.3, r: 26 } });
  const sky = stormSky(S, { mid: 0x2c3c40 });
  S.light([-3, 4, 5], 0xb0c8d4, 14, 16);
  const fl = S.light([0, 60, 80], 0xa0d8ff, 4000, 400, { fixed: true }); fl?.set(0);
  const L = lightning(S, { sky, light: fl, where: c => [(c.boltX || 0) + (Math.random() - .5) * 60, 260, -20, 280 + Math.random() * 80, 1.6] });
  const r = TX.rng(9), sets = [[], [], [], []], ribs = [];
  const n = S.q.detail ? 48 : 22;
  for (let i = 0; i < n; i++) {
    const a = (r() - 0.5) * 2.6, d = 220 + r() * 330, x = Math.sin(a) * d, z = Math.cos(a) * d + 40, t = Math.abs(a) < 0.25 && i % 2 === 0 ? 3 : i % 4, s = 0.8 + r() * 0.7;
    sets[t].push({ p: [x, -45, z], yaw: r() * 3, s: [s, s * (0.8 + r() * 0.5), s], rz: (r() - .5) * 0.12, rx: (r() - .5) * 0.1 });
  }
  sets[2].push({ p: [-75, -40, 240], s: 1.2, yaw: 0.4 }, { p: [110, -40, 270], s: 1.0, yaw: 1 });
  sets.forEach((l, i) => instances(S, 'ruin' + i, l));
  for (let i = 0; i < 6; i++) ribs.push({ p: [(r() - .5) * 300, -60, 70 + r() * 80], yaw: r() * 3, s: 0.8 + r() * 0.6 });
  instances(S, 'ribs', ribs);
  S.haze([[0, -40, 100, 160], [-100, -30, 150, 180], [120, -30, 160, 180], [0, 0, 280, 300]], 0x4a646a, 0.3);
  if (fxFallback(S.V)) drift(S, 500, 0x8a8a88, 0.04);
  let next = 6;
  S.on((dt, rdt, g, c) => {
    sky.burn.value = c.burn || 0;
    next -= dt; if (next < 0) { next = 5 + Math.random() * 7; L.strike((Math.random() - .5) * 400, 260, -20, 320, 1.4); }
  });
  return S.done();
}
