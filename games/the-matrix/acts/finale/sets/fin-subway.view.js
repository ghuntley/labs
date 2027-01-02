import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { halos, texMaterial } from '../view/kit.js';
import { mist } from '../view/atmos.js';
import { sleeper } from '../view/sleeper.js';

export async function build(ctx) {
  const { root, q, def } = ctx;
  const S = await stage(ctx, 'subway', {
    env: { bg: 0x050807, env: 0.25, hemi: 0.55, sky: 0xb8d4c4, ground: 0x24261e, fog: [0x0a1210, 0.016] },
    // phones keep only the shadow of the light down the stairs
    lights: l => (q.handheld && l.shadow && l.tag !== 'stair' ? { ...l, shadow: false } : l),
    pool: 8, halo: 0.3,
  });
  const { M } = S;
  root.add(halos(M.data('tun').map(p => [...p, 2.4, [0.45, 0.24, 0.1]]), { fog: 0.01 }));
  if (q.detail > 0) S.add(mist([-7, 0.5, -40, 8, 3.6, 34], 20, { size: [6, 10], color: 0x8aa8a0, k: 0.07, drift: [0, 0, 0.4] }));
  const B = S.beams;
  // daylight down the exit stairs, broken by the bars of the gate
  const day = B.add({ type: 'blinds', pos: [-1.4, 8.2, 50.8], target: [-1.4, 0.5, 36], size: [3.6, 5.4], side: [0, 0.89, -0.46], slats: 7, open: 0.75, spread: 1.1, color: 0xd8f0e8, intensity: 0.7, density: 0.12, soft: 0.55, falloff: 1.2, noise: 0.6, noiseScale: 0.8, near: 40, card: 0.1 });

  // train: four cars behind the nose
  const train = new THREE.Group(), c0 = M.node('car0'), c1 = M.node('car1');
  c0.removeFromParent(); c1.removeFromParent();
  for (let i = 0; i < 4; i++) { const c = i === 0 ? c0 : i === 1 ? c1 : c1.clone(); c.position.set(0, 0, -7.5 - i * 15.6); train.add(c); }
  // sliding doors on the platform side of the lead car
  const doors = [['doorsA', 1], ['doorsB', -1]].map(([n, s]) => ({ d: M.node(n), s })).filter(o => o.d);
  for (const o of doors) { o.d.removeFromParent(); c0.add(o.d); o.at = o.d.position.clone(); }
  const lampH = halos([[0, 1.6, 0.35, 2.4, [2.2, 1.6, 0.9]], [0, 1.6, 0.45, 6, [0.5, 0.32, 0.15]], [0, 1.6, 0.5, 14, [0.1, 0.06, 0.03]], [-1.05, 3.3, 0.15, 0.6, [1.2, 0.1, 0.05]], [1.05, 3.3, 0.15, 0.6, [0.1, 1.0, 0.3]]]); lampH.frustumCulled = false; train.add(lampH);
  const beam = B.add({ type: 'cone', follow: train, pos: [0, 1.6, 0.2], target: [0, 1.0, 34], r0: 0.18, radius: 2.6, color: 0xffd8a0, intensity: 1.6, aniso: 0.3, density: 0.08, soft: 0.8, falloff: 1.4, rank: -1, card: 0.08 });
  beam.show(false);
  // haze under each lit fitting
  const haze = M.data('pools').map(([x, y, z, tx]) => B.add({ type: 'cone', pos: [x, y, z], target: [tx, 0, z], r0: 0.4, radius: 2.2, color: x > 0 ? 0xffdcae : 0xe4eccc, intensity: 3, density: 0.2, soft: 1, falloff: 1.3, rank: 5, near: 24, card: 0 }));
  const head = new THREE.SpotLight(0xffe0b0, 0, 80, 0.3, 0.7, 1.2); head.position.set(0, 1.6, 0.5); head.target.position.set(0, 0.8, 30); train.add(head, head.target);
  const spill = [];
  // light from the windows falling on the platform, kept off the bodywork
  for (let i = 0; i < (q.detail > 0 ? 3 : 1); i++) { const l = new THREE.SpotLight(0x70e0e8, 0, 9, 0.9, 0.9, 1.4); l.position.set(-2.6, 3.2, -6 - i * 18); l.target.position.set(-4.5, 0, -6 - i * 18); train.add(l, l.target); spill.push(l); }
  // light inside the lead car, seen through its windows
  const cabin = new THREE.PointLight(0xb0f0e0, 0, 9, 1.2); cabin.position.set(0.2, 3.0, -4.5); train.add(cabin);
  // bounce off the rails onto the cab front
  const cab = new THREE.PointLight(0xffd8b0, 0, 7, 1.5); cab.position.set(-1.5, 1.2, 3); train.add(cab);
  root.add(train); S.props.train = train;

  const bed = sleeper(ctx.V, root, 'oldman', M.hold(await texMaterial(ctx.R, 'swool', { double: 1, color: '#b4b0a8', bump: 0.8 })));
  const hoards = new Set(); let hoardK = 1;
  M.root.traverse(n => { if (n.material?.userData?.tex === 'ssign' && n.material.userData.own) hoards.add(n.material); });
  let lastZ = null, open = 0;
  return S.view({
    dispose() { bed.dispose(); },
    reset() { open = 0; },
    update(dt, rdt, g, F) {
      bed.update(dt, g, F);
      day.set(S.cue.beam ?? 1);
      const hz = S.cue.haze ?? 1; for (const b of haze) b.set(hz);
      const hk2 = S.cue.head ?? 1; lampH.material.uniforms.k.value = hk2; beam.set(S.cue.shaft ?? 1);
      // a shot may turn the hoardings down
      const hk = S.cue.hoard ?? 1; if (hk !== hoardK) { hoardK = hk; for (const m of hoards) m.emissiveIntensity = m.userData.emit_k * hk; S.glow('tube', hk); }
      const on = train.visible, z = train.position.z;
      const sp = lastZ === null || !dt ? 0 : Math.abs(z - lastZ) / dt; lastZ = z;
      head.intensity = on ? 120 : 0;
      const near = on && z > def.track.z0 - 10 && z - 62 < def.track.z1 + 10;
      spill.forEach((l, i) => { l.intensity = near ? 14 * (sp > 3 ? 0.6 + 0.4 * Math.sin(z * 1.9 + i) : 1) : 0; });
      cabin.intensity = near ? 10 : 0; cab.intensity = near ? 8 : 0;
      beam.show(on && z < 20);
      const want = F.doors ? 1 : 0; open += Math.sign(want - open) * Math.min(Math.abs(want - open), dt * 1.4);
      const e = open * open * (3 - 2 * open);
      for (const o of doors) { o.d.position.z = o.at.z + o.s * 0.68 * e; o.d.position.x = o.at.x + Math.min(1, e * 6) * 0.05; }
      const hs = S.props.handset?.userData.rig.piv; if (hs) hs.rotation.z = F.ring && Math.sin(S.t * 3.2) > -0.2 ? Math.sin(S.t * 80) * 0.08 : 0;
    },
  });
}
