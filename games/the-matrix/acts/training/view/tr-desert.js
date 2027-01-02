import { stage, TX, instances, lightning, stormSky, drift, fxFallback } from './kit.js';
import { tvScreen } from './tv.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-desert', { rt: { tv: tvScreen } });
  await S.load('construct', null);
  S.bind('armchair', 'armchair', c => S.blob([0, 0, 0], 1.6, 1.6, 0.7, c));
  S.bind('tv', 'tv', c => S.blob([0, 0, 0], 1.8, 1.3, 0.7, c));
  S.ambient({ sky: 0x6a8a94, ground: 0x181a1a, hemi: 0.9, env: 0.3, fog: [0x2c3c40, 0.0036], sun: { dir: [0.2, 0.45, 0.9], color: 0x90c0c8, i: 1.3, r: 26 } });
  const sky = stormSky(S, { dir: [0.12, 0.17, 1], gap: [0.42, 0.1] });
  // Soft key over the chairs and the lip of the ledge, so faces read against the storm.
  S.light([1.5, 5, 4], 0xb0c8dc, 80, 16, { target: [0, 0.6, 0.2], angle: 0.6, beam: false, volumetric: 0 });
  S.light([-3.5, 3, 2.5], 0x90b0c8, 20, 10, { volumetric: 0 });
  S.light([0, 4, -4], 0x80b8d8, 30, 10, { volumetric: 0 });
  S.light([3, 4, 13], 0xa0c4dc, 30, 14, { volumetric: 0 });
  S.light([-2, 3.5, 6.5], 0xb8c8d8, 10, 10, { only: 'chars' });
  const fl = S.fb ? S.light([0, 60, 80], 0xa0d8ff, 4000, 400, { fixed: true }) : null; fl?.set(0);
  const L = lightning(S, { sky, light: fl, where: c => [(c.boltX || 0) + (Math.random() - .5) * 60, 260, -20, 280 + Math.random() * 80, 1.6] });
  const r = TX.rng(9), sets = [[], [], [], []], ribs = [];
  const n = [14, 24, 36, 48, 56][S.q.detail ?? 2] ?? 48;
  for (let i = 0; i < n; i++) {
    const a = (r() - 0.5) * 2.6, d = 200 + r() * 330, x = Math.sin(a) * d, z = Math.cos(a) * d + 40, t = Math.abs(a - 0.12) < 0.3 ? (i % 2 ? 3 : 1) : i % 4, s = 0.8 + r() * 0.7;
    sets[t].push({ p: [x, -45, z], yaw: r() * 3, s: [s * 1.3, s * (0.6 + r() * 0.4), s * 1.3], rz: (r() - .5) * 0.12, rx: (r() - .5) * 0.1 });
  }
  sets[2].push({ p: [-95, -40, 260], s: [1.4, 0.9, 1.4], yaw: 0.4 }, { p: [150, -40, 280], s: [1.3, 0.8, 1.3], yaw: 1 });
  sets.forEach((l, i) => instances(S, 'ruin' + i, l));
  for (let i = 0; i < 6; i++) { const x = (r() - .5) * 300; ribs.push({ p: [Math.abs(x) < 50 ? x + 100 : x, -65, 70 + r() * 80], yaw: r() * 3, s: 0.8 + r() * 0.6 }); }
  instances(S, 'ribs', ribs);
  // Cold light breaking through the storm over the ruins.
  // They start far above the frame, so no ray shows where it begins. Each is broad and optically
  // thin, or its core saturates into a hard-edged stripe. None stands east of x = 60, where the
  // low shot on Morpheus at the edge would catch it in the corner of the frame.
  const rays = [[20, 300, 34], [-40, 330, 26], [60, 320, 28], [-95, 300, 30]]
    .map(([x, z, r]) => S.beam([x + 160, 340, z + 60], [x, -70, z], { r0: r * 0.6, radius: r, color: 0x70b8d0, intensity: 6, raw: true, density: 0.005, falloff: 0.5, soft: 1, noise: 0.25, noiseScale: 0.03, fixed: true })).filter(Boolean);
  S.haze([[0, -60, 110, 140], [-110, -55, 150, 160], [120, -55, 160, 160]], 0x1e3036, 0.25);
  if (fxFallback(S.V)) drift(S, 500, 0x8a8a88, 0.04);
  let next = 6;
  S.on((dt, rdt, g, c) => {
    sky.burn.value = c.burn || 0; for (const b of rays) b.set(1 - (c.burn || 0));
    next -= dt; if (next < 0) { next = 5 + Math.random() * 7; L.strike((Math.random() - .5) * 400, 260, -20, 320, 1.4); }
  });
  return S.done();
}
