import { stage } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-infirmary');
  S.ambient({ sky: 0x7aa4c0, ground: 0x1c2226, hemi: 0.5, env: 0.3, bg: 0x05080c, fog: [0x0a1620, 0.04] });
  S.tintGlow('lamp', 0xc8e4ee); if (S.emis.warm) { S.emis.warm.userData.k *= 0.6; S.tintGlow('warm', 0xffc090); }
  // Cold light over the table and under the winch. The walls fall away, with a few small warm accents.
  const accent = { priority: 0.7, volumetric: 0, bounce: 0 }, skin = { only: 'chars', volumetric: 0, bounce: 0, fxShare: 0, userData: { twin: true } };
  const key = S.light([0, 2.7, 0.2], 0xc8e0ea, 12, 8, { target: [0, 0, 0.2], angle: 0.95, shadow: true, beam: false, fxShare: 0.3 });
  S.light([0, 1.35, 0.6], 0xeeeae6, 1.4, 3, skin);
  S.light([1.5, 2.5, 0.3], 0xf2eeea, 2.2, 5, skin);
  S.light([2.2, 2.4, 1.8], 0x90c4d8, 2.5, 6); S.light([1.5, 2.4, -2.2], 0x90c4d8, 2, 5);
  S.light([-3, 1.8, 0], 0x60bcd4, 6, 5, { fxShare: 0.3 });
  S.light([0, 1.6, -2.4], 0x70b8d0, 4, 4, { fxShare: 0.3, volumetric: 0.3 });
  S.light([-2.6, 1.85, -3.0], 0xa8d4e4, 1.6, 3);
  S.light([3.6, 2.2, -1.3], 0xffc898, 0.7, 2, accent);
  S.light([-1.5, 2.1, 3.1], 0xffc898, 0.7, 2, accent);
  S.light([10, 3.8, 1.5], 0xb0d4e2, 30, 10, { target: [10, 0, 0], angle: 0.9, fxShare: 0.3 });
  S.light([12, 2.8, -3.5], 0xffc898, 0.5, 1.8, accent);
  S.light([13.5, 2.5, 0], 0xffc898, 0.5, 1.8, accent);
  S.light([8, 2.6, 3.3], 0x90c6da, 8, 7, { fxShare: 0.3 });
  S.light([8.5, 3.0, -2.2], 0x88c0d6, 10, 7, { fxShare: 0.3 });
  S.light([12, 3.0, -1.8], 0x88c0d6, 10, 7, { fxShare: 0.3 });
  S.light([10.5, 2.2, 3.0], 0x70b0d8, 10, 6, { target: [11, 1.2, 4], angle: 1.1, penumbra: 1, only: 'world', fxShare: 0.2 });
  S.shotLight({ key: 1.05, rim: 1.1, color: '#c8e0f0', rimColor: '#70b8e0', zone: p => (p[0] > 5 ? { key: 0.85, rim: 1.3, color: '#a8d0f0', rimColor: '#60b0f0', angle: 75 } : null) });
  S.light([12.5, 2.6, 2.5], 0xf2eeea, 6, 8, skin);
  const gl = [-1, -0.3, 0.4, 1.1].map(z => S.sprite([0, 2.8, z], 0xc8e4ec, 2.0, 0.2));
  S.shaft([10, 4.5, 0], [10, 0, 0], 1.5, 4, 0x98c8dc, 0.08);
  const over = S.beam([0, 2.8, 0.05], [0, 0.8, 0.05], { size: [1.5, 2.1], side: [1, 0, 0], spread: 1.2, color: 0xc0dce8, intensity: 0.25, fixed: true });
  S.beam([-2.6, 1.97, -3.3], [-2.6, 0.9, -3.1], { size: [1.1, 0.2], side: [1, 0, 0], spread: 1.8, color: 0xa8d4e4, intensity: 0.35 });
  S.beam([8, 3, 3.8], [8.4, 0, 2.6], { r0: 0.12, radius: 1.0, color: 0x80c0d8, intensity: 0.35 });
  S.blob([0, 0, 0], 1.8, 3, 0.7);
  const needles = S.node('needles'), har = S.node('harness');
  S.motes([10, 2, 0], [6, 4, 6], 150, 0xa0d0e0, 0.015, 0.5);
  S.on((dt, rdt, g, c) => {
    needles.visible = (c.needles || 0) > 0.05; needles.scale.set(1, 1, Math.max(0.01, c.needles || 0));
    S.glow('needle', 0.3 + (c.charge || 0) * (1 + Math.sin(S.t * 20) * 0.3));
    har.visible = !!c.winch; har.position.set(10, c.winchY ?? 4.5, 0.22);
    const d = c.days ? 0.7 + 0.15 * c.days : 1; key?.set(d); over?.set(d); for (const s of gl) s.material.opacity = 0.08 * d;
  });
  return S.done();
}
