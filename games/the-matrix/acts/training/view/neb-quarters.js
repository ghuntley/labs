import { stage } from './kit.js';

// Prop `door`: state 0 open (slid aside), 1 closed.
export async function build(ctx) {
  const S = await stage(ctx, 'neb-quarters');
  const night = S.variant === 'night', base = night ? 0.6 : 1;
  S.ambient({ sky: 0x9aa8a0, ground: 0x22241e, hemi: 0.8, env: 0.35, bg: 0x05080c, fog: [0x0a0e10, 0.04] });
  // Warm lamp over the bunk and a strip under the shelf; cooler light from above and along the corridor.
  S.light([-1.6, 1.8, 0.8], 0xffcc9c, 4, 6);
  S.light([0.4, 1.35, -1.6], 0xffdcb8, 1.2, 3.5, { priority: 0.7 });
  if (night) S.light([0.3, 1.9, 0.6], 0xe8e8ec, 3, 5, { fixed: true, only: 'chars' });
  S.light([0.8, 2.3, -0.3], 0xb4d4dc, 6, 7, { target: [-0.5, 0, -0.5], angle: 1.2, shadow: true });
  const warmX = x => Math.abs(x) === 4;
  S.light([-4, 2.0, 3.6], 0xffdcb8, 4, 6); S.light([4, 2.0, 3.6], 0xffdcb8, 4, 6);
  S.light([0, 2.0, 3.6], 0xa0d0e0, 5, 8);
  for (const x of [-8, 8]) S.light([x, 2.0, 3.6], 0xa8d4e0, 4, 7, { priority: 0.7 });
  S.sprite([-1.85, 1.75, 0.8], 0xffb070, 0.9, 0.4);
  const gl = [-8, -4, 0, 4, 8].map(x => S.sprite([x, 2.0, 4.05], warmX(x) ? 0xffc088 : 0xa8d4e0, 1.0, 0.3));
  S.blob([-1.3, 0, -0.5], 1.5, 2.6, 0.7); S.blob([1.3, 0, -1.3], 0.8, 0.8, 0.5);
  // Light through the ceiling grille and from the lamps along the corridor.
  S.beam([0.8, 2.56, -0.6], [-0.3, 0, -0.5], { size: [0.7, 0.6], spread: 1.8, color: 0xb4d4dc, intensity: 0.45, soft: 0.6, noise: 0.7 });
  for (const x of [0, -4, 4, -8, 8]) S.beam([x, 2.0, 4.05], [x, 0, 3.2], { r0: 0.08, radius: 0.8, color: warmX(x) ? 0xffc088 : 0xa8d4e0, intensity: 0.4 });
  S.beam([-1.85, 1.75, 0.8], [-1.2, 0.4, 0.4], { r0: 0.08, radius: 0.6, color: 0xffc088, intensity: 0.3 });
  const door = S.pivot('door'), leaf = door?.children[0], x0 = leaf?.position.x;
  S.motes([0, 1.3, 0], [3.5, 2.4, 3.5], 80, 0xffe0c0, 0.01, 0.4);
  let cur = base;
  const apply = p => { S.setPower(p); for (const g of gl) g.material.opacity = g.userData.o * p; };
  S.onReset(() => { cur = base; apply(cur); });
  S.on((dt, rdt, g, c) => { const w = c.power ?? base; cur = dt ? cur + (w - cur) * Math.min(1, dt * 5) : w; apply(cur); });
  apply(base);
  return S.done({ onProp(p) { if (p.id === 'door' && leaf) leaf.position.x = x0 - (1 - Math.min(1, Math.max(0, p.state))) * 1.15; } });
}
