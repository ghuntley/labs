import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { halos, shaft } from '../view/kit.js';
import { mist } from '../view/atmos.js';
import { sleeper } from '../view/sleeper.js';

export async function build(ctx) {
  const { R, root, q, def } = ctx;
  const S = await stage(ctx, 'subway', {
    env: { bg: 0x050807, env: 0.25, hemi: 0.55, sky: 0xb8d4c4, ground: 0x24261e, fog: [0x0a1210, 0.016] },
    lights: l => ({ ...l, intensity: l.intensity * 1.3 }),
    extra: [{ pos: [-5.2, 2.6, -12.2], color: '#d8e0c0', intensity: 9, range: 8, halo: 0 }], pool: 8, halo: 0.22,
  });
  const { M } = S;
  root.add(halos(M.data('tun').map(p => [...p, 3, [0.5, 0.3, 0.15]]), { fog: 0.008 }));
  if (q.detail > 0) S.add(mist([-4, 0.5, -40, 8, 4, 34], 26, { size: [6, 10], color: 0x8aa8a0, k: 0.12, drift: [0, 0, 0.4] }));
  root.add(shaft([-0.8, 9, 50], [-0.8, 1, 37], 4, 5, 0xd8f0e8, 0.12));

  // train: four cars behind the nose
  const train = new THREE.Group(), c0 = M.node('car0'), c1 = M.node('car1');
  c0.removeFromParent(); c1.removeFromParent();
  for (let i = 0; i < 4; i++) { const c = i === 0 ? c0 : i === 1 ? c1 : c1.clone(); c.position.set(0, 0, -7.5 - i * 15.6); train.add(c); }
  const lampH = halos([[0, 1.6, 0.3, 3, [1, 0.9, 0.7]], [0, 1.6, 0.4, 10, [0.15, 0.13, 0.1]], [-1, 3.3, 0.1, 0.8, [1, 0.1, 0.05]], [1, 3.3, 0.1, 0.8, [0.1, 1, 0.3]]]); lampH.frustumCulled = false; train.add(lampH);
  const beam = shaft([0, 1.6, 0.2], [0, 1.0, 30], 0.4, 7, 0xfff0d0, 0.12); train.add(beam);
  const head = new THREE.SpotLight(0xfff0d0, 0, 90, 0.35, 0.6, 1.2); head.position.set(0, 1.6, 0.5); head.target.position.set(0, 0.5, 30); train.add(head, head.target);
  const spill = [];
  for (let i = 0; i < (q.detail > 0 ? 3 : 1); i++) { const l = new THREE.PointLight(0x60e8d8, 0, 14, 1.5); l.position.set(-2.6, 2.4, -6 - i * 18); train.add(l); spill.push(l); }
  root.add(train); S.props.train = train;

  const bed = sleeper(ctx.V, root);
  let lastZ = null;
  return S.view({
    dispose() { bed.dispose(); },
    update(dt, rdt, g, F) {
      bed.update(dt, g, F);
      const on = train.visible, z = train.position.z;
      const sp = lastZ === null || !dt ? 0 : Math.abs(z - lastZ) / dt; lastZ = z;
      head.intensity = on ? 260 : 0;
      const near = on && z > def.track.z0 - 10 && z - 62 < def.track.z1 + 10;
      spill.forEach((l, i) => { l.intensity = near ? 12 * (sp > 3 ? 0.6 + 0.4 * Math.sin(z * 1.9 + i) : 1) : 0; });
      beam.visible = on && z < 20;
      const hs = S.props.handset?.userData.rig.piv; if (hs) hs.rotation.z = F.ring && Math.sin(S.t * 3.2) > -0.2 ? Math.sin(S.t * 80) * 0.08 : 0;
    },
  });
}
