import { stage } from './kit.js';

// Prop `door`: state 0 open (slid aside), 1 closed.
export async function build(ctx) {
  const S = await stage(ctx, 'neb-quarters');
  const night = S.variant === 'night', base = night ? 0.6 : 1;
  S.ambient({ sky: 0x9aa8a0, ground: 0x22241e, hemi: 0.8, env: 0.35, bg: 0x05080c, fog: [0x0a0e10, 0.04] });
  S.light([-1.6, 1.8, 0.8], 0xffb878, 5, 6);
  if (night) S.light([0.3, 1.9, 0.6], 0xc8d8f0, 3, 5, { fixed: true, only: 'chars' });
  S.light([0.8, 2.3, -0.3], 0xb8d0d8, 5, 7, { target: [-0.5, 0, -0.5], angle: 1.2, shadow: true });
  S.light([-4, 2.0, 3.4], 0xa8c8ff, 6, 9); S.light([4, 2.0, 3.4], 0xa8c8ff, 6, 9);
  S.sprite([-1.85, 1.75, 0.8], 0xffb070, 0.9, 0.4);
  const gl = [-8, -4, 0, 4, 8].map(x => S.sprite([x, 2.0, 4.05], 0xa8c8ff, 1.0, 0.3));
  S.blob([-1.3, 0, -0.5], 1.5, 2.6, 0.7); S.blob([1.3, 0, -1.3], 0.8, 0.8, 0.5);
  const door = S.pivot('door'), leaf = door?.children[0], x0 = leaf?.position.x;
  S.motes([0, 1.3, 0], [3.5, 2.4, 3.5], 80, 0xffe0c0, 0.01, 0.4);
  let cur = base;
  const apply = p => { S.setPower(p); for (const g of gl) g.material.opacity = g.userData.o * p; };
  S.onReset(() => { cur = base; apply(cur); });
  S.on((dt, rdt, g, c) => { const w = c.power ?? base; cur = dt ? cur + (w - cur) * Math.min(1, dt * 5) : w; apply(cur); });
  apply(base);
  return S.done({ onProp(p) { if (p.id === 'door' && leaf) leaf.position.x = x0 - (1 - Math.min(1, Math.max(0, p.state))) * 1.15; } });
}
