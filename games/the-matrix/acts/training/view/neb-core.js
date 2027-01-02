import { stage } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, 'neb-core');
  const v = S.variant, alarm = v === 'alarm' || v === 'wrecked', dark = v === 'dark', night = v === 'night';
  const wreck = S.node('wreck'); if (wreck) wreck.visible = v === 'wrecked';
  S.bind('jackchair', 'jackchair', c => S.blob([0, 0, 0], 1.3, 2.4, 0.7, c));
  S.blob([0, 0, 0], 5, 5, 0.8); S.blob([0, 0, -6.6], 3.7, 2, 0.7);
  const base = dark ? 0.12 : night ? 0.35 : alarm ? 0.55 : 1;
  const key = alarm ? 0xff5a40 : 0xbcd8ff;
  if (alarm) { S.tintGlow('tube', 0xff4a30); S.tintGlow('cyan', 0xff8040); }
  S.ambient({ sky: alarm ? 0x884444 : 0x7f9cc0, ground: 0x1a2028, hemi: 0.7, env: 0.4, bg: 0x05080c, fog: [alarm ? 0x140606 : 0x0a121c, 0.035] });
  S.light([0, 3.7, 4.6], key, 26, 14, { target: [0, 0, 3], angle: 1.1, shadow: true });
  S.light([0, 2.2, -5.4], 0x50b0ff, 10, 7, { fixed: !dark });
  S.light([4.8, 3.7, -1], key, 18, 12);
  S.light([-4.8, 3.7, -1], key, 18, 12);
  S.light([-3.5, 3.7, 4], key, 12, 10);
  S.light([3, 3.7, -5], key, 12, 10);
  S.light([5.2, 3.2, 5.0], key, 10, 9);
  const beacons = [];
  if (alarm) for (const [x, z] of [[-6, -6], [6, 6]]) beacons.push(S.light([x, 3.5, z], 0xff2010, 20, 14, { fixed: true, force: true }));
  if (v === 'wrecked') { S.light([-4, 4.5, 2], 0xff7030, 25, 10, { fixed: true, force: true, flicker: 1 }); S.shaft([-4, 5.5, 2], [-4.4, 0, 2.3], 2, 3.5, 0xff8040, 0.12); }
  const glows = [];
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4, x = Math.sin(a) * 4.6, z = Math.cos(a) * 4.6; glows.push(S.sprite([x, 3.85, z], key, 2.2, 0.22)); if (S.q.detail && i % 2 === 0) glows.push(S.shaft([x, 3.9, z], [x, 0, z], 1.2, 3.4, key, 0.05)); }
  const scr = S.sprite([0, 2, -6.5], 0x40a0ff, 5, 0.18);
  const bs = [[-6.8, -6.8], [6.8, 6.8], [-6.8, 6.8], [6.8, -6.8]].map(([x, z]) => S.sprite([x, 3.6, z], 0xff2010, 2.5, 0));
  if (S.emis.beacon) S.emis.beacon.userData.fixed = true;
  S.motes([0, 2.5, 0], [12, 5, 12], 260, key, 0.015, 0.5);
  S.haze([[3, 3.5, 3, 6], [-3, 3.8, -2, 6], [0, 4, -4, 6]], alarm ? 0x552222 : 0x334455, 0.12);
  const flashK = S.V.settings?.flash ?? 1;
  let cur = base;
  const apply = p => { S.setPower(p); for (const g of glows) (g.userData.mat || g.material).opacity = g.userData.o * p; };
  S.onReset(() => { cur = base; apply(cur); });
  S.on((dt, rdt, g, c) => {
    const want = c.power ?? base; cur = dt ? cur + (want - cur) * Math.min(1, dt * 6) : want; apply(cur);
    const al = c.alarm ?? (alarm ? 1 : 0), pulse = al * (0.35 + 0.65 * flashK * (0.5 + 0.5 * Math.sin(S.t * 5)));
    S.glow('beacon', 0.05 + pulse * 1.5); bs.forEach((b, i) => { b.material.opacity = pulse * 0.6; });
    beacons.forEach((b, i) => b?.set(0.3 + 0.7 * flashK * (0.5 + 0.5 * Math.sin(S.t * 5 + i * 3))));
    for (const e of S.lights) if (e.flicker) e.set(0.8 + 0.2 * Math.sin(S.t * 13) * Math.sin(S.t * 7.3) * flashK);
    const sp = S.g.props.get('screens'), sk = (c.screens ?? (dark ? 0.1 : 1)) * (sp && sp.state < 0 ? 0 : 1) * (0.97 + 0.03 * Math.sin(S.t * 31));
    if (S.mats.screen) { S.mats.screen.color.setScalar(1.3 * sk); if (c.code) S.mats.screen.color.setRGB(0.5 * sk, 1.6 * sk, 0.7 * sk); }
    scr.material.opacity = 0.18 * sk;
  });
  apply(base);
  return S.done();
}
