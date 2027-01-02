import { stage } from './kit.js';

// Bulkhead lamps placed in build_core.py: [x, y, z, yaw].
const Q = Math.PI / 4;
const BULBS = [[-7.82, 2.2, 0, 2 * Q], [8, 2.45, -0.7, -2 * Q], [2.2, 2.45, 8, 4 * Q], [-7.27, 2.45, -7.27, Q], [8, 2.45, 4.4, -2 * Q], [-4.8, 2.45, 8, 4 * Q], [6.3, 2.4, -8, 0], [-2.6, 2.3, -8, 0], [8, 2.45, -5.4, -2 * Q]];

export async function build(ctx) {
  const S = await stage(ctx, 'neb-core');
  const v = S.variant, alarm = v === 'alarm' || v === 'wrecked', dark = v === 'dark', night = v === 'night';
  const wreck = S.node('wreck'); if (wreck) wreck.visible = v === 'wrecked';
  S.bind('jackchair', 'jackchair', c => S.blob([0, 0, 0], 1.3, 2.4, 0.7, c));
  S.blob([0, 0, 0], 5, 5, 0.8); S.blob([0, 0, -6.6], 3.7, 2, 0.7);
  const base = dark ? 0.12 : night ? 0.35 : alarm ? 0.55 : 1;
  // The alarm, wrecked and dark variants keep the stock palette other acts were lit against.
  const lived = !alarm && !dark;
  const key = alarm ? 0xff5a40 : dark ? 0xbcd8ff : 0xd0e4ec, cool = lived ? 0x90c6d6 : key, bulb = 0xffc898, crt = lived ? 0x60bcd4 : 0x50b0ff;
  if (alarm) { S.tintGlow('tube', 0xff4a30); S.tintGlow('lamp', 0xff4a30); S.tintGlow('cyan', 0xff8040); }
  if (dark) { S.tintGlow('tube', 0xcfe6ff); S.tintGlow('lamp', 0xcfe6ff); S.tintGlow('cyan', 0x50c8ff); }
  if (lived) { S.tintGlow('lamp', 0xc8e4ee); if (S.emis.warm) { S.emis.warm.userData.k *= 0.6; S.tintGlow('warm', 0xffc090); } }
  S.ambient({ sky: alarm ? 0x884444 : lived ? 0x6a94a0 : 0x7f9c98, ground: lived ? 0x1c2226 : 0x2a221c, hemi: 0.7, env: 0.4, bg: 0x05080c, fog: [alarm ? 0x140606 : 0x0c1a1c, 0.035] });
  S.light([0, 3.7, 4.6], key, lived ? 24 : 26, lived ? 12 : 14, { target: [0, 0, 3], angle: lived ? 1.0 : 1.1, shadow: true });
  S.light([0, 2.2, -5.4], crt, 10, 7, { fixed: !dark });
  S.light([4.8, 3.7, -1], lived ? 0xc0dce8 : key, lived ? 14 : 18, lived ? 11 : 12);
  S.light([-4.8, 3.7, -1], lived ? 0xa8d2e2 : key, lived ? 14 : 18, lived ? 11 : 12);
  S.light([-3.5, 3.7, 4], lived ? 0xb4d8e6 : key, lived ? 10 : 12, 10);
  S.light([3, 3.7, -5], lived ? 0xa8d2e2 : key, lived ? 14 : 12, 10);
  S.light([5.2, 3.2, 5.0], lived ? 0xb4d8e6 : key, lived ? 9 : 10, 9);
  const glows = [];
  if (lived) {
    // Warm practicals stay small accents close to their fittings: the bench and three bulkhead lamps.
    S.light([-0.5, 2.2, 7.3], 0xffd8b4, 0.9, 2.2, { volumetric: 0, bounce: 0 });
    for (const [x, y, z, yaw] of BULBS.slice(0, 3)) {
      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      S.light([x + dx * 0.4, y - 0.1, z + dz * 0.4], bulb, 0.6, 2, { priority: 0.7, volumetric: 0, bounce: 0 });
    }
    for (const [x, y, z, yaw] of BULBS) glows.push(S.sprite([x + Math.sin(yaw) * 0.15, y, z + Math.cos(yaw) * 0.15], bulb, 0.5, 0.22));
    // Cool bounce off the deck around the chairs, which the overhead key leaves in shade.
    S.light([2.6, 3.2, 2.4], 0xa0cce0, 5, 8, { only: 'world', volumetric: 0 });
    // A little neutral light on the people around the chairs, which leaves the walls dark.
    // `twin` lets a guest act's own shot lighting (betrayal/view/rig.js) stand them down.
    const skin = { only: 'chars', volumetric: 0, bounce: 0, fxShare: 0, userData: { twin: true } };
    S.light([0, 3.4, -3.2], 0xf4f0ec, 6, 8, skin);
    S.light([0, 3.4, 3.4], 0xf4f0ec, 5, 8, skin);
    // Teal spill from the monitors ringing the core.
    for (let i = 0; i < 3; i++) { const a = 0.5 + i * 2.094; S.light([Math.sin(a) * 2.3, 2.3, Math.cos(a) * 2.3], crt, 7, 6, { priority: 0.8 }); }
  }
  const beacons = [];
  if (alarm) for (const [x, z] of [[-6, -6], [6, 6]]) beacons.push(S.light([x, 3.5, z], 0xff2010, 20, 14, { fixed: true, force: true }));
  if (v === 'wrecked') { S.light([-4, 4.5, 2], 0xff7030, 25, 10, { fixed: true, force: true, flicker: 1 }); S.shaft([-4, 5.5, 2], [-4.4, 0, 2.3], 2, 3.5, 0xff8040, 0.12); }
  for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4, x = Math.sin(a) * 4.6, z = Math.cos(a) * 4.6, c = i % 2 ? cool : key; glows.push(S.sprite([x, 3.85, z], c, 2.2, 0.22)); if (S.q.detail && i % 2 === 0) glows.push(S.shaft([x, 3.9, z], [x, 0, z], 1.2, 3.4, c, 0.05)); }
  if (lived) {
    // Cool light falling around the core and from the overhead tubes.
    S.beam([0, 5.6, 0], [0, 0, 0], { r0: 1.6, radius: 3.2, color: 0x90c8dc, intensity: 0.3, noise: 0.7 });
    for (const i of [1, 5, 3]) { const a = Math.PI / 8 + i * Math.PI / 4, x = Math.sin(a) * 4.6, z = Math.cos(a) * 4.6; S.beam([x, 3.85, z], [x, 0, z], { r0: 0.5, radius: 1.3, color: cool, intensity: 0.25, noise: 0.6 }); }
  }
  const scr = S.sprite([0, 2, -6.5], lived ? 0x60b8d4 : 0x40a0ff, 5, 0.18);
  const bs = [[-6.8, -6.8], [6.8, 6.8], [-6.8, 6.8], [6.8, -6.8]].map(([x, z]) => S.sprite([x, 3.6, z], 0xff2010, 2.5, 0));
  if (S.emis.beacon) S.emis.beacon.userData.fixed = true;
  S.motes([0, 2.5, 0], [12, 5, 12], 260, key, 0.015, 0.5);
  S.haze([[3, 3.5, 3, 6], [-3, 3.8, -2, 6], [0, 4, -4, 6]], alarm ? 0x552222 : lived ? 0x28404a : 0x334544, 0.12);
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
