import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';

export async function build(ctx) {
  const { R, root, def } = ctx, sun = [0.5, 0.8, -0.4];
  const S = await stage(ctx, 'tenement', {
    env: { env: 0.3, hemi: 0.55, sky: 0xd0dcb8, ground: 0x3a3a2c, fog: [0xa8b4a8, 0.005], sun: { dir: sun, color: 0xfff2dc, intensity: 2.6, at: [30, 4, 5], r: 40 } },
    sky: { top: 0x7890a0, hor: 0xc4ccc4, sun, cloud: 0.7 }, lights: l => ({ ...l, intensity: l.intensity * 0.8, ...(l.tag === 'tv' ? { flicker: 'tv' } : {}) }), pool: 7, halo: 0.2,
  });
  const A = def.anchors, Y = A.hall[1], w = A.kwin;
  const B = S.beams, day = { color: 0xf4f4dc, intensity: 2.2, density: 0.3, spread: 1.3, soft: 0.6, falloff: 1.2, noise: 0.5, near: 14 };
  for (const x of [21.5, 18]) B.add({ ...day, pos: [x, Y + 1.75, 14.85], target: [x - 0.5, Y - 0.2, 11.2], size: [1.7, 1.7], card: 0.07 });
  B.add({ ...day, color: 0xe8f0e8, pos: [w[0] + 1.05, Y + 1.5, w[2]], target: [w[0] - 3.2, Y - 0.4, w[2] + 0.3], size: [1.4, 2.0], intensity: 1.6, card: 0.07 });
  B.add({ ...day, pos: [25.9, Y + 1.75, 7.6], target: [20.5, Y - 0.3, 7.6], size: [1.05, 1.5], intensity: 3, near: 24, card: 0.1 });
  for (const y of [2.2, 3.9, 7.3]) B.add({ ...day, pos: [0, y, -0.4], target: [0.3, y - 2.0, 3.6], size: [1.15, 1.5], intensity: 2.2, near: 12 });
  B.add({ ...day, type: 'cone', pos: [20, Y + 2.5, 4.65], target: [20, Y, 4.65], r0: 0.08, radius: 1.3, color: 0xffc890, intensity: 2, soft: 0.9, near: 8 });
  B.add({ ...day, type: 'cone', pos: [16.5, Y + 1.4, 13.85], target: [16.5, Y, 13.85], r0: 0.2, radius: 0.9, color: 0xffc080, intensity: 2, soft: 0.9, near: 10 });
  let fill = null;
  if (S.isBare) { fill = new THREE.PointLight(0xfff0d8, 0, 10, 1.4); root.add(fill); }
  return S.view({
    update(dt) {
      if (S.isBare) S.dimLights('tv', 0.7 + 0.3 * Math.sin(S.t * 7) * Math.sin(S.t * 2.3));
      if (fill) {
        const c = R.camera.position, inside = c.x < w[0] + 1.1 && c.z > -1 && c.z < 16;
        fill.intensity = inside ? 2 : 0; fill.position.set(c.x, c.y + 0.8, c.z); S.env.hemi.intensity = inside ? 0.5 : 1.3;
      }
    },
  });
}
