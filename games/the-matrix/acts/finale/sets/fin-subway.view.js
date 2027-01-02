import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { halos } from '../view/kit.js';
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
  const B = S.beams;
  // daylight down the exit stairs, broken by the bars of the gate
  B.add({ type: 'blinds', pos: [-0.8, 8.2, 50.8], target: [-0.8, 0.5, 36], size: [3.6, 5.4], side: [0, 0.89, -0.46], slats: 7, open: 0.75, spread: 1.1, color: 0xd8f0e8, intensity: 1.8, density: 0.16, soft: 0.4, falloff: 1.2, noise: 0.6, noiseScale: 0.8, near: 40, card: 0.12 });
  B.add({ pos: [-0.8, 8.0, 50.5], target: [-0.8, 1.5, 38], size: [5, 3.2], spread: 1.1, color: 0xd8f0e8, intensity: 0.8, density: 0.12, soft: 0.7, falloff: 1.4, near: 40, card: 0 });

  // train: four cars behind the nose
  const train = new THREE.Group(), c0 = M.node('car0'), c1 = M.node('car1');
  c0.removeFromParent(); c1.removeFromParent();
  for (let i = 0; i < 4; i++) { const c = i === 0 ? c0 : i === 1 ? c1 : c1.clone(); c.position.set(0, 0, -7.5 - i * 15.6); train.add(c); }
  const lampH = halos([[0, 1.6, 0.3, 3, [1, 0.9, 0.7]], [0, 1.6, 0.4, 10, [0.15, 0.13, 0.1]], [-1, 3.3, 0.1, 0.8, [1, 0.1, 0.05]], [1, 3.3, 0.1, 0.8, [0.1, 1, 0.3]]]); lampH.frustumCulled = false; train.add(lampH);
  const beam = B.add({ type: 'cone', follow: train, pos: [0, 1.6, 0.2], target: [0, 1.0, 30], r0: 0.2, radius: 3.5, color: 0xfff0d0, intensity: 3, aniso: 0.5, density: 0.12, soft: 0.7, falloff: 1.2, rank: -1, card: 0.12 });
  beam.show(false);
  // pools under the lamps along the colonnade and the platform
  for (let z = -33; z < 30; z += 6) {
    B.add({ type: 'cone', pos: [2.4, 3.2, z], target: [2.4, 0, z], r0: 0.3, radius: 1.7, color: 0xffdcae, intensity: 7, density: 0.3, soft: 0.85, falloff: 1.1, rank: 5, near: 22, card: 0 });
    if ((z + 33) % 12 === 0) B.add({ type: 'cone', pos: [-1.6, 4.2, z], target: [-1.6, 0, z], r0: 0.5, radius: 2.0, color: 0xd0ece4, intensity: 4, density: 0.25, soft: 0.85, falloff: 1.1, rank: 6, near: 20, card: 0 });
  }
  B.add({ type: 'cone', pos: [-3.9, 2.25, 30.5], target: [-3.9, 0, 30.5], r0: 0.4, radius: 0.8, color: 0xc8ffe8, intensity: 4, soft: 0.8, rank: 4, near: 16, card: 0 });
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
      beam.show(on && z < 20);
      const hs = S.props.handset?.userData.rig.piv; if (hs) hs.rotation.z = F.ring && Math.sin(S.t * 3.2) > -0.2 ? Math.sin(S.t * 80) * 0.08 : 0;
    },
  });
}
