import { stage } from './kit.js';

// Pools under the overhead battens, in the order build_core.py lists them: [intensity, cone].
const KEYS = [[48, 0.85], [42, 0.85], [36, 0.8], [40, 0.85], [30, 0.8], [30, 0.8], [24, 0.8]];

export async function build(ctx) {
  const S = await stage(ctx, 'neb-core');
  const v = S.variant, alarm = v === 'alarm' || v === 'wrecked', dark = v === 'dark', night = v === 'night';
  S.model.traverse(c => { if (c.isMesh && c.material.name === 'plaque') c.position.x += 0.006; });
  const wreck = S.node('wreck'); if (wreck) wreck.visible = v === 'wrecked';
  S.bind('jackchair', 'jackchair', c => S.blob([0, 0, 0], 1.3, 2.4, 0.7, c));
  // Thin cable costs more in shadow maps than it shows.
  S.model.traverse(c => { if (c.isMesh && c.material.name === 'lib_rubber') c.castShadow = false; });
  S.blob([0, 0, 0], 4.6, 4.6, 0.8); S.blob([0, 0, -6.6], 3.7, 2, 0.7);
  const base = dark ? 0.12 : night ? 0.35 : alarm ? 0.55 : 1;
  // The alarm, wrecked and dark variants keep the stock palette and spread of light other acts were lit against.
  const lived = !alarm && !dark;
  const key = alarm ? 0xff5a40 : dark ? 0xbcd8ff : 0xe4ecee, crt = lived ? 0x78c0d4 : 0x50b0ff;
  if (alarm) for (const [n, c] of [['tube', 0xff4a30], ['lamp', 0xff4a30], ['cyan', 0xff8040], ['back', 0xff4020]]) S.tintGlow(n, c);
  if (dark) for (const [n, c] of [['tube', 0xcfe6ff], ['lamp', 0xcfe6ff], ['cyan', 0x50c8ff]]) S.tintGlow(n, c);
  S.ambient({ sky: alarm ? 0x884444 : lived ? 0x6a94a0 : 0x7f9c98, ground: lived ? 0x1c2226 : 0x2a221c, hemi: 0.7, env: 0.4, bg: 0x05080c, fog: [alarm ? 0x140606 : 0x0c1a1c, 0.035] });
  const guests = [];
  const marks = S.marks(), keys = marks.filter(m => m[0] === 'key'), bays = marks.filter(m => m[0] === 'bay');
  S.light([0, 2.0, -6.3], crt, lived ? 12 : 10, lived ? 6 : 7, { fixed: !dark, volumetric: 0.3, fxShare: 0.4 });
  if (lived) {
    // Each batten throws its own pool; the deck between them falls away.
    keys.forEach(([, x, y, z, tx, ty, tz], i) => {
      const [k, a] = KEYS[i] || [14, 0.7];
      S.light([x, y - 0.1, z], i % 2 ? 0xd4e2e8 : key, k, 9, { target: [tx, ty, tz], angle: a, penumbra: 0.75, shadow: i < 4, radius: 0.3, volumetric: 0.5, fxShare: 0.3, priority: i < 4 ? 1.5 : 1 });
    });
    // Spill from the lit louvres along the hull.
    bays.forEach(([, x, y, z, tx, ty, tz]) => { S.light([x, y, z], 0xa0c8d8, 12, 7, { target: [tx, ty, tz], angle: 0.9, penumbra: 1, volumetric: 0.6, fxShare: 0.2, priority: 0.7 }); });
    // Light inside the scaffold and spill from its monitors.
    S.light([0, 5.2, 0], 0xa0c4d4, 14, 7, { target: [0, 0, 0], angle: 0.5, penumbra: 0.8, volumetric: 0.8, fxShare: 0.2, beam: false });
    // Grazing light down the hull, so the walls keep some shape behind people.
    for (const [x, z] of [[0, 1], [1, 0], [-1, 0]]) S.light([x * 6.6, 3.6, z * 6.6], 0xb0c8d4, 14, 7, { target: [x * 7.8, 0.5, z * 7.8], angle: 1.1, penumbra: 1, only: 'world', volumetric: 0.2, fxShare: 0.1, priority: 0.8 });
    for (let i = 0; i < 3; i++) { const a = 0.5 + i * 2.094; S.light([Math.sin(a) * 2.2, 2.1, Math.cos(a) * 2.2], crt, 8, 5, { priority: 0.8, volumetric: 0.2, fxShare: 0.3 }); }
    S.light([-7.0, 2.2, 0.3], 0xc0dcec, 1.8, 3, { contact: false, volumetric: 0, bounce: 0, fxShare: 0 });
    S.light([-0.5, 2.3, 7.4], 0xc8e0e8, 4, 3.5, { volumetric: 0, bounce: 0, fxShare: 0 });
    // A little neutral light on the people around the chairs. `twin` lets shot lighting stand it down.
    const skin = { only: 'chars', volumetric: 0, bounce: 0, fxShare: 0, userData: { twin: true } };
    S.light([0, 3.4, -3.2], 0xe8eef0, 5, 8, skin);
    S.light([0, 3.4, 3.4], 0xe8eef0, 4, 8, skin);
    if (!night) {
      // Acts without shot lighting of their own relied on the broad lamps this deck once had. Give their
      // people that reach back, from the same places, without lifting the walls.
      for (const [x, y, z, k] of [[4.8, 3.0, -1.6, 12], [-4.8, 3.0, -1, 10], [2.4, 2.8, -5.6, 12], [-2.6, 3.0, 4.6, 8], [4.6, 3.0, 4.4, 8]]) {
        const e = S.light([x, y, z], 0xd8e6ee, k, 8, { ...skin, priority: 1.2 });
        if (e) guests.push(e);
      }
      S.relight({ fill: { key: 0.3, rim: 0.7, color: '#e8eef0', rimColor: '#80c4dc' } }, (c, g) => !!g?.reframed && g.reframed === g.chapter);
    }
    keys.slice(0, 4).forEach(([, x, y, z, tx, ty, tz]) => S.beam([x, y, z], [tx, ty, tz], { r0: 0.5, radius: 1.6, color: 0xa8d0e0, intensity: 0.16, noise: 0.7 }));
    S.shotLight(night ? { key: 0.75, rim: 0.9, color: '#b8e0e8', rimColor: '#60c0d8', from: [0, 2, -7] } : { key: 1.05, rim: 1, color: '#e4ecee', rimColor: '#80c4dc' });
  } else {
    S.light([0, 3.7, 4.6], key, 26, 14, { target: [0, 0, 3], angle: 1.1, shadow: true });
    S.light([4.8, 3.7, -1], key, 18, 12); S.light([-4.8, 3.7, -1], key, 18, 12);
    S.light([-3.5, 3.7, 4], key, 12, 10); S.light([3, 3.7, -5], key, 12, 10); S.light([5.2, 3.2, 5.0], key, 10, 9);
  }
  const beacons = [];
  if (alarm) for (const [x, z] of [[-6, -6], [6, 6]]) beacons.push(S.light([x, 3.5, z], 0xff2010, 20, 14, { fixed: true, force: true }));
  if (v === 'wrecked') { S.light([-4, 4.5, 2], 0xff7030, 25, 10, { fixed: true, force: true, flicker: 1 }); S.shaft([-4, 5.5, 2], [-4.4, 0, 2.3], 2, 3.5, 0xff8040, 0.12); }
  const bs = [[-6.8, -6.8], [6.8, 6.8], [-6.8, 6.8], [6.8, -6.8]].map(([x, z]) => S.sprite([x, 3.6, z], 0xff2010, 2.5, 0));
  if (S.emis.beacon) S.emis.beacon.userData.fixed = true;
  S.motes([0, 2.5, 0], [12, 5, 12], 260, key, 0.015, 0.5);
  const flashK = S.V.settings?.flash ?? 1;
  let cur = base;
  const apply = p => S.setPower(p);
  S.onReset(() => { cur = base; apply(cur); });
  S.on((dt, rdt, g, c) => {
    const want = c.power ?? base; cur = dt ? cur + (want - cur) * Math.min(1, dt * 6) : want; apply(cur);
    if (g?.reframed && g.reframed === g.chapter) for (const e of guests) e.set(0);
    const al = c.alarm ?? (alarm ? 1 : 0), pulse = al * (0.35 + 0.65 * flashK * (0.5 + 0.5 * Math.sin(S.t * 5)));
    S.glow('beacon', 0.05 + pulse * 1.5); bs.forEach(b => { b.material.opacity = pulse * 0.6; b.visible = pulse > 0.01; });
    beacons.forEach((b, i) => b?.set(0.3 + 0.7 * flashK * (0.5 + 0.5 * Math.sin(S.t * 5 + i * 3))));
    for (const e of S.lights) if (e.flicker) e.set(0.8 + 0.2 * Math.sin(S.t * 13) * Math.sin(S.t * 7.3) * flashK);
    const sp = S.g.props.get('screens'), sk = (c.screens ?? (dark ? 0.1 : 1)) * (sp && sp.state < 0 ? 0 : 1);
    const m = S.mats.screen;
    if (m) { m.color.setScalar((lived ? 0.6 : 1.3) * sk); if (m.userData.u) m.userData.u.scCode.value = c.code ? 1 : 0; else if (c.code) m.color.setRGB(0.5 * sk, 1.6 * sk, 0.7 * sk); }
  });
  apply(base);
  return S.done();
}
