import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { shaft } from '../view/kit.js';

export async function build(ctx) {
  const { R, root, def } = ctx, sun = [0.5, 0.8, -0.4];
  const S = await stage(ctx, 'tenement', {
    env: { env: 0.3, hemi: 0.55, sky: 0xd0dcb8, ground: 0x3a3a2c, fog: [0xa8b4a8, 0.005], sun: { dir: sun, color: 0xfff2dc, intensity: 2.6, at: [30, 4, 5], r: 40 } },
    sky: { top: 0x7890a0, hor: 0xc4ccc4, sun, cloud: 0.7 }, lights: l => ({ ...l, intensity: l.intensity * 0.8, ...(l.tag === 'tv' ? { flicker: 'tv' } : {}) }), pool: 7, halo: 0.2,
  });
  const A = def.anchors, Y = A.hall[1], w = A.kwin;
  for (const x of [21.5, 18]) root.add(shaft([x, Y + 2.2, 14.8], [x - 0.3, Y, 11.5], 1.6, 2.4, 0xf4f4dc, 0.07));
  root.add(shaft([w[0] + 1, Y + 2.2, w[2]], [w[0] - 3, Y, w[2]], 1.4, 2.2, 0xe8f0e8, 0.07));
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
