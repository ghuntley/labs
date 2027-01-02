import { stage } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, 'neb-mess');
  S.bind('bowl', 'bowl');
  S.ambient({ sky: 0x80b8c8, ground: 0x202a2c, hemi: 0.8, env: 0.35, bg: 0x05080c, fog: [0x0c1c22, 0.03] });
  S.light([0, 2.4, 0.3], 0xc0e8ff, 12, 10, { target: [0, 0, 0], angle: 1.2, shadow: true });
  S.light([-1.5, 2.3, -0.5], 0xa8dcff, 5, 7); S.light([1.5, 2.3, 0.5], 0xa8dcff, 5, 7); S.light([0, 2.2, 3.5], 0x90d0e8, 5, 8); S.light([0, 2, -3], 0xffe0c0, 4, 6);
  for (const x of [-1.2, 1.2]) S.sprite([x, 2.45, 0], 0xcfe6ff, 2.4, 0.18);
  S.blob([0, 0, 0], 6, 3, 0.6);
  return S.done();
}
