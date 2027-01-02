import { stage } from './kit.js';

export async function build(ctx) {
  const S = await stage(ctx, 'neb-mess');
  S.bind('bowl', 'bowl');
  S.ambient({ sky: 0xa8d0e0, ground: 0x30383a, hemi: 1.1, env: 0.5, bg: 0x05080c, fog: [0x101c22, 0.025] });
  S.light([0, 2.4, 0.3], 0xd0ecff, 14, 10, { target: [0, 0, 0], angle: 1.2, shadow: true });
  S.light([-1.5, 2.3, -0.5], 0xc0e0ff, 6, 7); S.light([1.5, 2.3, 0.5], 0xc0e0ff, 6, 7); S.light([0, 2.2, 3.5], 0xa8d8f0, 6, 8); S.light([0, 2, -3], 0xffe0c0, 4, 6);
  for (const x of [-1.2, 1.2]) S.sprite([x, 2.45, 0], 0xcfe6ff, 2.4, 0.18);
  S.blob([0, 0, 0], 6, 3, 0.6);
  return S.done();
}
