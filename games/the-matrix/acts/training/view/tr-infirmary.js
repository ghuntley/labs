import { stage } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, 'tr-infirmary');
  S.ambient({ sky: 0x8aa8d0, ground: 0x2a1a18, hemi: 0.5, env: 0.3, bg: 0x05080c, fog: [0x0a121c, 0.04] });
  const key = S.light([0, 2.7, 0.2], 0xd0e6ec, 6, 9, { target: [0, 0, 0.2], angle: 1.1, shadow: true, beam: false });
  S.light([0, 1.35, 0.6], 0xe8e8e8, 1.4, 3, { only: 'chars' });
  S.light([1.5, 2.5, 0.3], 0xffe8d4, 2.2, 5);
  S.light([-3, 1.8, 0], 0x70c4dc, 5, 6);
  S.light([-2.6, 1.85, -2.9], 0xffd4ac, 3, 5);
  for (const [x, y, z] of [[3.5, 2.2, -1.3], [2.6, 2.1, 3.0], [-1.5, 2.1, 3.0], [2.6, 2.1, -3.0]]) S.light([x, y, z], 0xffcc9c, 2.6, 4.5, { priority: 0.7 });
  S.light([10, 3.8, 1.5], 0xb0d6e2, 22, 10, { target: [10, 0, 0], angle: 0.9 });
  S.light([12, 2.4, -3.0], 0xffc898, 6, 7);
  S.light([10, 2.4, -3.4], 0xffcc9c, 4, 6, { priority: 0.7 });
  S.light([13.4, 2.4, 0], 0xffcc9c, 4, 6, { priority: 0.7 });
  S.light([8, 2.6, 3.3], 0x98cce0, 5, 7);
  S.light([12.5, 2.6, 2.5], 0xf0e4d8, 6, 8, { only: 'chars' });
  const gl = [-1, -0.3, 0.4, 1.1].map(z => S.sprite([0, 2.8, z], 0xd8ecee, 2.2, 0.2));
  S.shaft([10, 4.5, 0], [10, 0, 0], 1.5, 4, 0xa8d0dc, 0.08);
  const over = S.beam([0, 2.8, 0.05], [0, 0.8, 0.05], { size: [1.5, 2.1], side: [1, 0, 0], spread: 1.2, color: 0xd0e6ec, intensity: 0.6, fixed: true });
  S.beam([-2.6, 1.97, -3.3], [-2.6, 0.9, -3.1], { size: [1.1, 0.2], side: [1, 0, 0], spread: 1.8, color: 0xffd4ac, intensity: 0.8 });
  for (const [p, t] of [[[12, 3, -3.8], [11.6, 0, -2.6]], [[8, 3, 3.8], [8.4, 0, 2.6]], [[13.8, 2.6, 0], [12.6, 0, 0]], [[10, 2.6, -3.8], [10, 0, -2.6]]]) S.beam(p, t, { r0: 0.12, radius: 1.0, color: p[2] > 3 ? 0x98cce0 : 0xffc898, intensity: 0.7 });
  S.blob([0, 0, 0], 1.8, 3, 0.7);
  const needles = S.node('needles'), har = S.node('harness');
  S.motes([10, 2, 0], [6, 4, 6], 150, 0xa0d0e0, 0.015, 0.5);
  S.on((dt, rdt, g, c) => {
    needles.visible = (c.needles || 0) > 0.05; needles.scale.set(1, 1, Math.max(0.01, c.needles || 0));
    S.glow('needle', 0.3 + (c.charge || 0) * (1 + Math.sin(S.t * 20) * 0.3));
    har.visible = !!c.winch; har.position.set(10, c.winchY ?? 4.5, 0.22);
    const d = c.days ? 0.7 + 0.15 * c.days : 1; key?.set(d); over?.set(d); for (const s of gl) s.material.opacity = 0.2 * d;
  });
  return S.done();
}
